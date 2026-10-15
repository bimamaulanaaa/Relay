package broker

import (
	"testing"
	"time"

	"github.com/jmoiron/sqlx"
	"github.com/prometheus/client_golang/prometheus"

	"github.com/bimamaulanaaa/WHY/backend/internal/database"
	"github.com/bimamaulanaaa/WHY/backend/internal/metrics"
)

// promCounter reads one counter from the default registry, 0 when the series
// does not exist yet.
func promCounter(t *testing.T, name string, labels map[string]string) float64 {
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

// unreachableDB points database.DB at a port nothing listens on, so every
// query fails fast instead of needing a real Postgres.
func unreachableDB(t *testing.T) {
	t.Helper()
	db, err := sqlx.Open("postgres", "host=127.0.0.1 port=1 user=x dbname=x sslmode=disable connect_timeout=1")
	if err != nil {
		t.Fatalf("open: %v", err)
	}
	prev := database.DB
	database.DB = db
	t.Cleanup(func() {
		database.DB = prev
		db.Close()
	})
}

func outbound(t *testing.T, sender string) float64 {
	return promCounter(t, "relay_messages_total", map[string]string{"direction": "outbound", "sender": sender})
}

func TestRecordOutboundCountsSenderEvenWhenSaveFails(t *testing.T) {
	unreachableDB(t)
	ai, human := outbound(t, "ai"), outbound(t, "human")

	// An AI reply carries its agent; an operator reply from the inbox does not.
	if _, err := RecordOutbound("tenant_x", OutboundMessage{ConversationID: "c", Content: "hai", AgentID: "a"}); err == nil {
		t.Fatal("want the unreachable database to fail the insert")
	}
	if _, err := RecordOutbound("tenant_x", OutboundMessage{ConversationID: "c", Content: "halo"}); err == nil {
		t.Fatal("want the unreachable database to fail the insert")
	}

	// The message had already gone out to WhatsApp, so it counts regardless.
	if got := outbound(t, "ai") - ai; got != 1 {
		t.Errorf("outbound ai grew by %v, want 1", got)
	}
	if got := outbound(t, "human") - human; got != 1 {
		t.Errorf("outbound human grew by %v, want 1", got)
	}
}

func TestEscalationCountedOnceWithItsReason(t *testing.T) {
	unreachableDB(t)
	before := promCounter(t, "relay_ai_escalations_total", map[string]string{"reason": "llm_error"})
	system := outbound(t, "system")

	// Not a WhatsApp channel: nothing can be sent, but the AI still gave up.
	escalateToHuman("t", "ch", "conv", "628123", "WEBCHAT", metrics.EscalationLLMError, "LLM API failure")

	if got := promCounter(t, "relay_ai_escalations_total", map[string]string{"reason": "llm_error"}) - before; got != 1 {
		t.Errorf("llm_error escalations grew by %v, want 1", got)
	}
	if got := outbound(t, "system") - system; got != 0 {
		t.Errorf("system messages grew by %v, want 0: no alert went out", got)
	}
}

// A stored from-me message is the owner typing on the phone, unless Relay
// sent it itself: an escalation alert's echo is never claimed by a row, and
// an AI reply's echo can be stored before RecordOutbound commits. Both are
// counted where they are sent, so the echo must not count again.
func TestStoredFromMeEchoOfRelaySendNotCountedAgain(t *testing.T) {
	inbound := promCounter(t, "relay_messages_total", map[string]string{"direction": "inbound", "sender": "customer"})
	human := outbound(t, "human")

	countStoredMessage(UnifiedMessage{Direction: "INBOUND", ExternalID: "in-1"})
	countStoredMessage(UnifiedMessage{Direction: "OUTBOUND", ExternalID: "typed-on-phone"})
	NoteRelaySend("  relay-alert-1 ")
	countStoredMessage(UnifiedMessage{Direction: "OUTBOUND", ExternalID: "relay-alert-1"})
	NoteRelaySend("")
	countStoredMessage(UnifiedMessage{Direction: "OUTBOUND", ExternalID: ""})

	if got := promCounter(t, "relay_messages_total", map[string]string{"direction": "inbound", "sender": "customer"}) - inbound; got != 1 {
		t.Errorf("inbound customer grew by %v, want 1", got)
	}
	// The phone-typed one and the id-less one (no id to recognise it by).
	if got := outbound(t, "human") - human; got != 2 {
		t.Errorf("outbound human grew by %v, want 2", got)
	}
}

func TestRelaySendForgottenAfterMemory(t *testing.T) {
	NoteRelaySend("old-send")
	relaySends.Lock()
	relaySends.ids["old-send"] = time.Now().Add(-relaySendMemory - time.Second)
	relaySends.lastSweep = time.Time{}
	relaySends.Unlock()

	if sentByRelay("old-send") {
		t.Error("an id older than relaySendMemory still reads as Relay's")
	}
	// The next note sweeps it out, so the map does not grow forever.
	NoteRelaySend("new-send")
	relaySends.Lock()
	_, kept := relaySends.ids["old-send"]
	relaySends.Unlock()
	if kept {
		t.Error("expired id survived the sweep")
	}
	if !sentByRelay("new-send") {
		t.Error("a fresh id does not read as Relay's")
	}
}

func TestSendImageToolReportsNothingSentWithoutTransport(t *testing.T) {
	prev := SendOutboundWA
	SendOutboundWA = nil
	t.Cleanup(func() { SendOutboundWA = prev })

	if _, sent := executeSendImageTool("t", "tenant_x", "conv", "agent", "Agent", "628123", "dev", `{"image_id":"i"}`); sent {
		t.Error("sent = true with no outbound transport")
	}
}
