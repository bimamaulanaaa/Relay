package gateway_wa

import (
	"errors"
	"net/http"
	"net/http/httptest"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/prometheus/client_golang/prometheus"

	"github.com/bimamaulanaaa/WHY/backend/internal/broker"
	"github.com/bimamaulanaaa/WHY/backend/internal/metrics"
)

func TestWebhookResult(t *testing.T) {
	cases := []struct {
		outcome broker.InboundOutcome
		err     error
		want    metrics.WebhookResult
	}{
		{broker.InboundStored, nil, metrics.WebhookProcessed},
		{broker.InboundDuplicate, nil, metrics.WebhookDuplicate},
		{broker.InboundIgnored, nil, metrics.WebhookIgnored},
		{0, errors.New("no connected channel"), metrics.WebhookError},
		// An error wins over whatever outcome came with it.
		{broker.InboundStored, errors.New("commit failed"), metrics.WebhookError},
		{0, nil, metrics.WebhookError},
	}
	for _, tc := range cases {
		if got := webhookResult(tc.outcome, tc.err); got != tc.want {
			t.Errorf("webhookResult(%v, %v) = %q, want %q", tc.outcome, tc.err, got, tc.want)
		}
	}
}

func rejectedCount(t *testing.T) float64 {
	t.Helper()
	families, err := prometheus.DefaultGatherer.Gather()
	if err != nil {
		t.Fatalf("gather: %v", err)
	}
	for _, f := range families {
		if f.GetName() != "relay_wa_webhook_events_total" {
			continue
		}
		for _, m := range f.GetMetric() {
			for _, lp := range m.GetLabel() {
				if lp.GetName() == "result" && lp.GetValue() == "rejected" {
					return m.GetCounter().GetValue()
				}
			}
		}
	}
	return 0
}

func TestWebhookCountsRejectedSignature(t *testing.T) {
	t.Setenv("WHATSAPP_WEBHOOK_SECRET", "test-secret")
	gin.SetMode(gin.TestMode)
	before := rejectedCount(t)

	c, _ := gin.CreateTestContext(httptest.NewRecorder())
	c.Request = httptest.NewRequest(http.MethodPost, "/webhooks/whatsapp-unofficial", strings.NewReader(`{"event":"message"}`))
	c.Request.Header.Set("X-Hub-Signature-256", "sha256=00")
	NewHandler().HandleWebhook(c)

	// c.Status only records the code; gin writes it with the (empty) body.
	if got := c.Writer.Status(); got != http.StatusUnauthorized {
		t.Fatalf("status = %d, want 401", got)
	}
	if got := rejectedCount(t) - before; got != 1 {
		t.Errorf("rejected grew by %v, want 1", got)
	}
}

func TestMediaRef(t *testing.T) {
	cases := []struct {
		name string
		raw  string
		want string
	}{
		{"missing", ``, ""},
		{"null", `null`, ""},
		{"plain path", `"statics/media/a.jpeg"`, "statics/media/a.jpeg"},
		{"object with caption (v9)", `{"path":"statics/media/b.jpeg","caption":"Cek ini"}`, "statics/media/b.jpeg"},
		{"object with url (auto-download off)", `{"url":"https://mmg.whatsapp.net/x","caption":"Cek ini"}`, "https://mmg.whatsapp.net/x"},
		{"unexpected shape", `42`, ""},
	}
	for _, c := range cases {
		if got := mediaRef([]byte(c.raw)); got != c.want {
			t.Errorf("%s: mediaRef(%s) = %q, want %q", c.name, c.raw, got, c.want)
		}
	}
}
