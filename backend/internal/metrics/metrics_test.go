package metrics

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"
	"time"

	"github.com/gin-gonic/gin"
	"github.com/prometheus/client_golang/prometheus"
	"github.com/prometheus/client_golang/prometheus/testutil"
	dto "github.com/prometheus/client_model/go"
)

// The metrics are package globals on the default registry, so every test
// works on deltas and on labels no other test uses.

// series returns the collected metric of c whose labels include want, or nil.
func series(t *testing.T, c prometheus.Collector, want map[string]string) *dto.Metric {
	t.Helper()
	ch := make(chan prometheus.Metric, 256)
	go func() {
		c.Collect(ch)
		close(ch)
	}()
	var found *dto.Metric
	for m := range ch {
		var out dto.Metric
		if err := m.Write(&out); err != nil {
			t.Fatalf("write metric: %v", err)
		}
		got := map[string]string{}
		for _, lp := range out.GetLabel() {
			got[lp.GetName()] = lp.GetValue()
		}
		match := true
		for k, v := range want {
			if got[k] != v {
				match = false
				break
			}
		}
		if match && found == nil {
			found = &out
		}
	}
	return found
}

func requestCount(t *testing.T, method, route, class string) float64 {
	t.Helper()
	m := series(t, httpRequests, map[string]string{"method": method, "route": route, "status_class": class})
	if m == nil {
		return 0
	}
	return m.GetCounter().GetValue()
}

func durationCount(t *testing.T, method, route string) uint64 {
	t.Helper()
	m := series(t, httpDuration, map[string]string{"method": method, "route": route})
	if m == nil {
		return 0
	}
	return m.GetHistogram().GetSampleCount()
}

func testRouter(onWS func()) *gin.Engine {
	gin.SetMode(gin.TestMode)
	// Same order as gin.Default() followed by r.Use(GinMiddleware()):
	// Recovery sits outside the metrics middleware.
	r := gin.New()
	r.Use(gin.RecoveryWithWriter(io.Discard))
	r.Use(GinMiddleware())
	r.GET("/mtest/items/:id", func(c *gin.Context) { c.String(http.StatusOK, "ok") })
	r.POST("/mtest/items/:id", func(c *gin.Context) { c.Status(http.StatusCreated) })
	r.GET("/mtest/fail", func(c *gin.Context) { c.Status(http.StatusServiceUnavailable) })
	r.GET("/mtest/bad", func(c *gin.Context) { c.Status(http.StatusBadRequest) })
	r.GET("/mtest/moved", func(c *gin.Context) { c.Redirect(http.StatusFound, "/elsewhere") })
	r.GET("/mtest/panic", func(c *gin.Context) { panic("boom") })
	r.GET(wsRoute, func(c *gin.Context) {
		onWS()
		c.Status(http.StatusOK)
	})
	return r
}

func serve(r *gin.Engine, method, path string) int {
	w := httptest.NewRecorder()
	r.ServeHTTP(w, httptest.NewRequest(method, path, nil))
	return w.Code
}

func TestMiddlewareUsesRouteTemplate(t *testing.T) {
	r := testRouter(func() {})
	before := requestCount(t, "GET", "/mtest/items/:id", "2xx")
	beforeDur := durationCount(t, "GET", "/mtest/items/:id")

	serve(r, "GET", "/mtest/items/123")
	serve(r, "GET", "/mtest/items/628123456789")

	if got := requestCount(t, "GET", "/mtest/items/:id", "2xx") - before; got != 2 {
		t.Errorf("requests for the route template grew by %v, want 2", got)
	}
	if got := durationCount(t, "GET", "/mtest/items/:id") - beforeDur; got != 2 {
		t.Errorf("duration observations grew by %d, want 2", got)
	}
	for _, raw := range []string{"/mtest/items/123", "/mtest/items/628123456789"} {
		if m := series(t, httpRequests, map[string]string{"route": raw}); m != nil {
			t.Errorf("raw path %q became a route label", raw)
		}
	}
}

func TestMiddlewareLabelsUnmatched(t *testing.T) {
	r := testRouter(func() {})
	before := requestCount(t, "GET", "unmatched", "4xx")

	if code := serve(r, "GET", "/mtest/no/such/page/42"); code != http.StatusNotFound {
		t.Fatalf("status = %d, want 404", code)
	}
	if got := requestCount(t, "GET", "unmatched", "4xx") - before; got != 1 {
		t.Errorf("unmatched 4xx grew by %v, want 1", got)
	}
	if m := series(t, httpRequests, map[string]string{"route": "/mtest/no/such/page/42"}); m != nil {
		t.Error("an unmatched path became a route label")
	}
}

func TestMiddlewareStatusClass(t *testing.T) {
	r := testRouter(func() {})
	cases := []struct {
		method, path, route, class string
	}{
		{"POST", "/mtest/items/9", "/mtest/items/:id", "2xx"},
		{"GET", "/mtest/moved", "/mtest/moved", "3xx"},
		{"GET", "/mtest/bad", "/mtest/bad", "4xx"},
		{"GET", "/mtest/fail", "/mtest/fail", "5xx"},
		// The handler wrote nothing before panicking; Recovery answers 500.
		{"GET", "/mtest/panic", "/mtest/panic", "5xx"},
	}
	for _, tc := range cases {
		t.Run(tc.path, func(t *testing.T) {
			before := requestCount(t, tc.method, tc.route, tc.class)
			serve(r, tc.method, tc.path)
			if got := requestCount(t, tc.method, tc.route, tc.class) - before; got != 1 {
				t.Errorf("%s %s: %s count grew by %v, want 1", tc.method, tc.path, tc.class, got)
			}
		})
	}
}

func TestMiddlewareSkipsWebsocketDuration(t *testing.T) {
	inFlightDuringWS := -1.0
	r := testRouter(func() { inFlightDuringWS = testutil.ToFloat64(httpInFlight) })
	baseline := testutil.ToFloat64(httpInFlight)
	before := requestCount(t, "GET", wsRoute, "2xx")

	serve(r, "GET", wsRoute)

	if got := requestCount(t, "GET", wsRoute, "2xx") - before; got != 1 {
		t.Errorf("/ws requests grew by %v, want 1 (it is still counted)", got)
	}
	if m := series(t, httpDuration, map[string]string{"route": wsRoute}); m != nil {
		t.Errorf("/ws was observed in the duration histogram (%d samples)", m.GetHistogram().GetSampleCount())
	}
	if inFlightDuringWS != baseline {
		t.Errorf("in-flight during /ws = %v, want %v: an open socket is not a request in flight", inFlightDuringWS, baseline)
	}
}

func TestMiddlewareInFlightReturnsToBaseline(t *testing.T) {
	r := testRouter(func() {})
	baseline := testutil.ToFloat64(httpInFlight)
	serve(r, "GET", "/mtest/items/1")
	serve(r, "GET", "/mtest/panic")
	serve(r, "GET", "/mtest/nowhere")
	if got := testutil.ToFloat64(httpInFlight); got != baseline {
		t.Errorf("in-flight = %v after requests finished, want %v", got, baseline)
	}
}

func TestMethodLabel(t *testing.T) {
	for _, m := range []string{"GET", "POST", "PUT", "PATCH", "DELETE", "HEAD", "OPTIONS"} {
		if got := methodLabel(m); got != m {
			t.Errorf("methodLabel(%q) = %q", m, got)
		}
	}
	for _, m := range []string{"PROPFIND", "get", "X-ANYTHING", ""} {
		if got := methodLabel(m); got != "OTHER" {
			t.Errorf("methodLabel(%q) = %q, want OTHER", m, got)
		}
	}
}

func TestStatusClass(t *testing.T) {
	for code, want := range map[int]string{
		101: "2xx", 200: "2xx", 204: "2xx", 299: "2xx",
		301: "3xx", 304: "3xx",
		400: "4xx", 401: "4xx", 404: "4xx", 429: "4xx",
		500: "5xx", 502: "5xx", 503: "5xx",
	} {
		if got := statusClass(code); got != want {
			t.Errorf("statusClass(%d) = %q, want %q", code, got, want)
		}
	}
}

func TestAIReplyObservesDurationOnlyWhenSent(t *testing.T) {
	samples := func() uint64 {
		m := series(t, aiReplyDuration, nil)
		return m.GetHistogram().GetSampleCount()
	}
	before := samples()
	sentBefore := testutil.ToFloat64(aiReplies.WithLabelValues(string(ReplySent)))
	failedBefore := testutil.ToFloat64(aiReplies.WithLabelValues(string(ReplyFailed)))

	AIReply(ReplySent, 3*time.Second)
	AIReply(ReplyFailed, 40*time.Second)
	AIReply(ReplyQuotaExceeded, 0)

	if got := samples() - before; got != 1 {
		t.Errorf("duration samples grew by %d, want 1 (only the sent reply)", got)
	}
	if got := testutil.ToFloat64(aiReplies.WithLabelValues(string(ReplySent))) - sentBefore; got != 1 {
		t.Errorf("sent grew by %v, want 1", got)
	}
	if got := testutil.ToFloat64(aiReplies.WithLabelValues(string(ReplyFailed))) - failedBefore; got != 1 {
		t.Errorf("failed grew by %v, want 1", got)
	}
}

func TestLLMTokensSkipsMissingUsage(t *testing.T) {
	const provider = "mtest_provider"
	LLMInit(provider, "mtest/model")
	LLMTokens(provider, 0, 0)
	LLMTokens(provider, 120, 30)
	LLMTokens(provider, 5, 0)
	if got := testutil.ToFloat64(llmTokens.WithLabelValues(provider, "prompt")); got != 125 {
		t.Errorf("prompt tokens = %v, want 125", got)
	}
	if got := testutil.ToFloat64(llmTokens.WithLabelValues(provider, "completion")); got != 30 {
		t.Errorf("completion tokens = %v, want 30", got)
	}
}

func TestLLMCooldownSkipSendsNothing(t *testing.T) {
	const provider = "mtest_cool"
	LLMCooldownSkip(provider, "mtest/model")
	if got := testutil.ToFloat64(llmRequests.WithLabelValues(provider, "mtest/model", string(LLMSkippedCooldown))); got != 1 {
		t.Errorf("skipped_cooldown = %v, want 1", got)
	}
	if m := series(t, llmDuration, map[string]string{"provider": provider}); m != nil {
		t.Error("a skipped entry was observed in the duration histogram")
	}
}

func TestFixedLabelsStartAtZero(t *testing.T) {
	// increase() in the alerts needs these to exist before the first event.
	for _, want := range []map[string]string{
		{"result": string(NotifyVerifyError)},
	} {
		if series(t, billingNotify, want) == nil {
			t.Errorf("relay_billing_notify_total%v is not pre-created", want)
		}
	}
	if series(t, webhookEvents, map[string]string{"result": string(WebhookRejected)}) == nil {
		t.Error("relay_wa_webhook_events_total{result=rejected} is not pre-created")
	}
	if series(t, messages, map[string]string{"direction": "outbound", "sender": string(SenderSystem)}) == nil {
		t.Error("relay_messages_total{outbound,system} is not pre-created")
	}
}

func TestStateRefresherKeepsLastValueOnError(t *testing.T) {
	now := time.Unix(1_700_000_000, 0)
	var logged []string
	devErr := error(nil)
	tenErr := error(nil)
	r := &stateRefresher{
		src: StateSource{
			WADevices: func(ctx context.Context) (int, int, error) {
				if _, ok := ctx.Deadline(); !ok {
					t.Error("device count ran without a deadline")
				}
				return 3, 1, devErr
			},
			Tenants: func(context.Context) (int, error) { return 7, tenErr },
		},
		now:  func() time.Time { return now },
		logf: func(f string, a ...any) { logged = append(logged, fmt.Sprintf(f, a...)) },
	}

	r.refresh(context.Background())
	if got := testutil.ToFloat64(waDevices.WithLabelValues("connected")); got != 3 {
		t.Fatalf("connected = %v, want 3", got)
	}
	if got := testutil.ToFloat64(waDevices.WithLabelValues("disconnected")); got != 1 {
		t.Fatalf("disconnected = %v, want 1", got)
	}
	if got := testutil.ToFloat64(tenants); got != 7 {
		t.Fatalf("tenants = %v, want 7", got)
	}

	// Both sources fail: the gauges keep their values, one log line each.
	r.src.WADevices = func(context.Context) (int, int, error) { return 0, 0, errors.New("gowa down") }
	tenErr = errors.New("db down")
	r.refresh(context.Background())
	if got := testutil.ToFloat64(waDevices.WithLabelValues("connected")); got != 3 {
		t.Errorf("connected = %v after a failed refresh, want the last value 3", got)
	}
	if got := testutil.ToFloat64(tenants); got != 7 {
		t.Errorf("tenants = %v after a failed refresh, want the last value 7", got)
	}
	if len(logged) != 2 {
		t.Fatalf("logged %d lines, want 2: %q", len(logged), logged)
	}

	// Failing again within the minute logs nothing more.
	now = now.Add(30 * time.Second)
	r.refresh(context.Background())
	if len(logged) != 2 {
		t.Errorf("logged %d lines within a minute, want still 2: %q", len(logged), logged)
	}

	now = now.Add(31 * time.Second)
	r.refresh(context.Background())
	if len(logged) != 4 {
		t.Errorf("logged %d lines after a minute, want 4: %q", len(logged), logged)
	}
	if !strings.Contains(strings.Join(logged, "\n"), "gowa down") {
		t.Errorf("log lines %q do not carry the error", logged)
	}
}

func TestServerServesOnlyMetrics(t *testing.T) {
	t.Setenv("METRICS_ADDR", "127.0.0.1:0")
	// StartServer listens on its own goroutine; exercise its handler directly
	// so the test needs no free port.
	srv := StartServer()
	defer srv.Close()

	for path, want := range map[string]int{"/metrics": http.StatusOK, "/": http.StatusNotFound, "/health": http.StatusNotFound} {
		w := httptest.NewRecorder()
		srv.Handler.ServeHTTP(w, httptest.NewRequest("GET", path, nil))
		if w.Code != want {
			t.Errorf("GET %s = %d, want %d", path, w.Code, want)
		}
		if path == "/metrics" && !strings.Contains(w.Body.String(), "relay_http_requests_in_flight") {
			t.Error("/metrics does not include relay metrics")
		}
	}
}
