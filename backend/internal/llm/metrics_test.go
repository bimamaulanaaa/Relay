package llm

import (
	"context"
	"fmt"
	"io"
	"net/http"
	"testing"
	"time"

	"github.com/prometheus/client_golang/prometheus"
)

// metricValue reads one counter (or a histogram's sample count) from the
// default registry, 0 when the series does not exist yet.
func metricValue(t *testing.T, name string, labels map[string]string) float64 {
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
			if h := m.GetHistogram(); h != nil {
				return float64(h.GetSampleCount())
			}
			return m.GetCounter().GetValue()
		}
	}
	return 0
}

// metricsChain is a test chain whose entries carry provider names no other
// test uses, so the counters it moves are its own.
func metricsChain(t *testing.T, clock *fakeClock, prefix string, ps ...*fakeProvider) *Chain {
	t.Helper()
	ch := newTestChain(t, clock, &logSink{}, testChainOpts{attempt: 300 * time.Millisecond, total: 3 * time.Second, reserve: time.Second, minAttempt: 50 * time.Millisecond}, ps...)
	for i := range ch.entries {
		ch.entries[i].Provider = fmt.Sprintf("%s_%d", prefix, i)
	}
	return ch
}

func attempts(t *testing.T, provider, outcome string) float64 {
	return metricValue(t, "relay_llm_requests_total", map[string]string{"provider": provider, "outcome": outcome})
}

func TestAttemptOutcomeLabels(t *testing.T) {
	cases := []struct {
		name    string
		first   func(int, http.ResponseWriter, *http.Request)
		outcome string
	}{
		{"429", status(429), "rate_limited"},
		{"408", status(408), "timeout"},
		{"500", status(500), "error"},
		{"401", status(401), "error"},
		{"hang", hang, "timeout"},
		{"no choices", func(_ int, w http.ResponseWriter, _ *http.Request) {
			io.WriteString(w, `{"choices":[]}`)
		}, "error"},
	}
	for i, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			prefix := fmt.Sprintf("mt_outcome%d", i)
			first := newFakeProvider(t, tc.first)
			second := newFakeProvider(t, okReply("from second"))
			ch := metricsChain(t, &fakeClock{}, prefix, first, second)

			if _, err := ch.Complete(context.Background(), userMsg("halo"), nil); err != nil {
				t.Fatalf("Complete: %v", err)
			}
			if got := attempts(t, prefix+"_0", tc.outcome); got != 1 {
				t.Errorf("first entry %s = %v, want 1", tc.outcome, got)
			}
			if got := attempts(t, prefix+"_1", "ok"); got != 1 {
				t.Errorf("second entry ok = %v, want 1", got)
			}
			// Both attempts went out, so both have a duration.
			for _, p := range []string{prefix + "_0", prefix + "_1"} {
				if got := metricValue(t, "relay_llm_request_duration_seconds", map[string]string{"provider": p}); got != 1 {
					t.Errorf("%s duration samples = %v, want 1", p, got)
				}
			}
			// replyJSON reports 11 prompt and 7 completion tokens.
			if got := metricValue(t, "relay_llm_tokens_total", map[string]string{"provider": prefix + "_1", "kind": "prompt"}); got != 11 {
				t.Errorf("prompt tokens = %v, want 11", got)
			}
			if got := metricValue(t, "relay_llm_tokens_total", map[string]string{"provider": prefix + "_1", "kind": "completion"}); got != 7 {
				t.Errorf("completion tokens = %v, want 7", got)
			}
		})
	}
}

func TestCooldownSkipCounted(t *testing.T) {
	first := newFakeProvider(t, func(call int, w http.ResponseWriter, r *http.Request) {
		if call == 1 {
			status(429)(call, w, r)
			return
		}
		okReply("from first")(call, w, r)
	})
	second := newFakeProvider(t, okReply("from second"))
	clock := &fakeClock{t: time.Unix(1_700_000_000, 0)}
	ch := metricsChain(t, clock, "mt_cool", first, second)
	ch.cooldown = time.Minute

	ch.Complete(context.Background(), userMsg("1"), nil) // first 429s and cools down
	clock.Advance(10 * time.Second)
	if res, _ := ch.Complete(context.Background(), userMsg("2"), nil); res.Message.Content != "from second" {
		t.Fatalf("request 2 answered %q, want the second entry", res.Message.Content)
	}

	if got := attempts(t, "mt_cool_0", "skipped_cooldown"); got != 1 {
		t.Errorf("first entry skipped_cooldown = %v, want 1 (passed over on request 2)", got)
	}
	if got := attempts(t, "mt_cool_0", "rate_limited"); got != 1 {
		t.Errorf("first entry rate_limited = %v, want 1", got)
	}
	if got := attempts(t, "mt_cool_1", "ok"); got != 2 {
		t.Errorf("second entry ok = %v, want 2", got)
	}
	// A skip sends nothing: only request 1's attempt has a duration.
	if got := metricValue(t, "relay_llm_request_duration_seconds", map[string]string{"provider": "mt_cool_0"}); got != 1 {
		t.Errorf("first entry duration samples = %v, want 1", got)
	}
}

func TestCoolingEntryBehindTheAnswerIsNotASkip(t *testing.T) {
	first := newFakeProvider(t, okReply("from first"))
	second := newFakeProvider(t, okReply("from second"))
	clock := &fakeClock{t: time.Unix(1_700_000_000, 0)}
	ch := metricsChain(t, clock, "mt_behind", first, second)
	ch.startCooldown(1)

	if res, _ := ch.Complete(context.Background(), userMsg("halo"), nil); res.Message.Content != "from first" {
		t.Fatalf("answered %q, want the first entry", res.Message.Content)
	}
	if got := attempts(t, "mt_behind_1", "skipped_cooldown"); got != 0 {
		t.Errorf("second entry skipped_cooldown = %v, want 0: the first entry answered, it would not have been asked", got)
	}
}

func TestChainFailureCounted(t *testing.T) {
	before := metricValue(t, "relay_llm_chain_failures_total", nil)
	a := newFakeProvider(t, status(503))
	b := newFakeProvider(t, status(429))
	ch := metricsChain(t, &fakeClock{}, "mt_fail", a, b)

	if _, err := ch.Complete(context.Background(), userMsg("halo"), nil); err == nil {
		t.Fatal("want an error when every entry fails")
	}
	if got := metricValue(t, "relay_llm_chain_failures_total", nil) - before; got != 1 {
		t.Errorf("chain failures grew by %v, want 1", got)
	}
	if got := attempts(t, "mt_fail_0", "error"); got != 1 {
		t.Errorf("first entry error = %v, want 1", got)
	}
	if got := attempts(t, "mt_fail_1", "rate_limited"); got != 1 {
		t.Errorf("second entry rate_limited = %v, want 1", got)
	}

	// An empty chain fails every request too, and the alert must see it.
	before = metricValue(t, "relay_llm_chain_failures_total", nil)
	empty := newTestChain(t, &fakeClock{}, &logSink{}, testChainOpts{})
	empty.Complete(context.Background(), userMsg("halo"), nil)
	if got := metricValue(t, "relay_llm_chain_failures_total", nil) - before; got != 1 {
		t.Errorf("chain failures grew by %v for an empty chain, want 1", got)
	}
}
