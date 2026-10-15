package billing

import (
	"io"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/prometheus/client_golang/prometheus"
)

// counter reads one counter from the default registry, 0 when the series
// does not exist yet.
func counter(t *testing.T, name string, labels map[string]string) float64 {
	t.Helper()
	families, err := prometheus.DefaultGatherer.Gather()
	if err != nil {
		t.Fatalf("gather: %v", err)
	}
	for _, f := range families {
		if f.GetName() != name {
			continue
		}
	next:
		for _, m := range f.GetMetric() {
			got := map[string]string{}
			for _, lp := range m.GetLabel() {
				got[lp.GetName()] = lp.GetValue()
			}
			for k, v := range labels {
				if got[k] != v {
					continue next
				}
			}
			return m.GetCounter().GetValue()
		}
	}
	return 0
}

func checkouts(t *testing.T, plan, result string) float64 {
	return counter(t, "relay_billing_checkout_total", map[string]string{"plan": plan, "result": result})
}

func notifies(t *testing.T, result string) float64 {
	return counter(t, "relay_billing_notify_total", map[string]string{"result": result})
}

func post(h gin.HandlerFunc, contentType, body string) int {
	gin.SetMode(gin.TestMode)
	w := httptest.NewRecorder()
	c, _ := gin.CreateTestContext(w)
	c.Request = httptest.NewRequest(http.MethodPost, "/", strings.NewReader(body))
	c.Request.Header.Set("Content-Type", contentType)
	h(c)
	return w.Code
}

func TestPlanLabel(t *testing.T) {
	for in, want := range map[string]string{
		"starter":                 "starter",
		"pro":                     "pro",
		"business":                "business",
		"":                        "unknown",
		"PRO":                     "unknown",
		"pro; DROP TABLE tenants": "unknown",
		"628123456789":            "unknown",
	} {
		if got := planLabel(in); got != want {
			t.Errorf("planLabel(%q) = %q, want %q", in, got, want)
		}
	}
}

func TestCheckoutMetrics(t *testing.T) {
	NewHandler() // pre-creates the per-plan series
	if counter(t, "relay_billing_checkout_total", map[string]string{"plan": "pro", "result": "gateway_error"}) != 0 {
		t.Fatal("pro/gateway_error should start at zero")
	}

	unconfigured := &Handler{}
	before := checkouts(t, "unknown", "unconfigured")
	if code := post(unconfigured.Checkout, "application/json", `{"plan":"pro"}`); code != http.StatusServiceUnavailable {
		t.Fatalf("unconfigured checkout = %d, want 503", code)
	}
	if got := checkouts(t, "unknown", "unconfigured") - before; got != 1 {
		t.Errorf("unconfigured grew by %v, want 1", got)
	}

	h := &Handler{Client: &Client{}}
	cases := []struct {
		body, plan string
	}{
		{`not json`, "unknown"},
		{`{"plan":"starter"}`, "starter"}, // free plan: not purchasable
		{`{"plan":"enterprise-628123456789"}`, "unknown"},
	}
	for _, tc := range cases {
		before := checkouts(t, tc.plan, "bad_request")
		if code := post(h.Checkout, "application/json", tc.body); code != http.StatusBadRequest {
			t.Fatalf("checkout %s = %d, want 400", tc.body, code)
		}
		if got := checkouts(t, tc.plan, "bad_request") - before; got != 1 {
			t.Errorf("checkout %s: %s/bad_request grew by %v, want 1", tc.body, tc.plan, got)
		}
	}
	if counter(t, "relay_billing_checkout_total", map[string]string{"plan": "enterprise-628123456789"}) != 0 {
		t.Error("a requested plan name became a label")
	}
}

const testRef = "relay-0b7f6c1e-3d2a-4c5b-9e8f-112233445566-pro-1760000000"

func TestNotifyMetrics(t *testing.T) {
	// A fake iPaymu: trx "down" fails the check, the others report a status.
	ipaymu := httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		raw, _ := io.ReadAll(r.Body)
		switch {
		case strings.Contains(string(raw), `"down"`):
			w.WriteHeader(http.StatusBadGateway)
		case strings.Contains(string(raw), `"pending"`):
			io.WriteString(w, `{"Status":200,"Data":{"Status":0,"StatusDesc":"Pending"}}`)
		default:
			io.WriteString(w, `{"Status":200,"Data":{"Status":7,"StatusDesc":"something new"}}`)
		}
	}))
	defer ipaymu.Close()
	h := &Handler{Client: &Client{BaseURL: ipaymu.URL, HTTP: ipaymu.Client()}}

	cases := []struct {
		name     string
		h        *Handler
		body     string
		result   string
		wantHTTP int
	}{
		{"not our reference", h, `{"reference_id":"someone-else-1","trx_id":"1"}`, "ignored", http.StatusOK},
		{"no trx id", h, `{"reference_id":"` + testRef + `"}`, "ignored", http.StatusOK},
		{"billing unconfigured", &Handler{}, `{"reference_id":"` + testRef + `","trx_id":"1"}`, "verify_error", http.StatusServiceUnavailable},
		{"iPaymu check fails", h, `{"reference_id":"` + testRef + `","trx_id":"down"}`, "verify_error", http.StatusInternalServerError},
		{"pending", h, `{"reference_id":"` + testRef + `","trx_id":"pending"}`, "pending", http.StatusOK},
		{"unknown status", h, `{"reference_id":"` + testRef + `","trx_id":"odd"}`, "unknown", http.StatusOK},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			before := notifies(t, tc.result)
			if code := post(tc.h.Notify, "application/json", tc.body); code != tc.wantHTTP {
				t.Fatalf("notify = %d, want %d", code, tc.wantHTTP)
			}
			if got := notifies(t, tc.result) - before; got != 1 {
				t.Errorf("%s grew by %v, want 1", tc.result, got)
			}
		})
	}
}
