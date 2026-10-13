package llm

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/http/httptest"
	"reflect"
	"strings"
	"sync"
	"sync/atomic"
	"testing"
	"time"
)

const testKey = "sk-test-DO-NOT-LOG-1234567890"

// fakeClock drives cooldowns; the request deadlines run on the real clock.
type fakeClock struct {
	mu sync.Mutex
	t  time.Time
}

func (c *fakeClock) Now() time.Time {
	c.mu.Lock()
	defer c.mu.Unlock()
	return c.t
}

func (c *fakeClock) Advance(d time.Duration) {
	c.mu.Lock()
	c.t = c.t.Add(d)
	c.mu.Unlock()
}

// logSink collects everything the chain logs so tests can assert on it.
type logSink struct {
	mu    sync.Mutex
	lines []string
}

func (l *logSink) logf(format string, args ...any) {
	l.mu.Lock()
	l.lines = append(l.lines, fmt.Sprintf(format, args...))
	l.mu.Unlock()
}

func (l *logSink) String() string {
	l.mu.Lock()
	defer l.mu.Unlock()
	return strings.Join(l.lines, "\n")
}

// fakeProvider is one OpenAI-compatible endpoint whose behaviour each test
// scripts per call (1-based).
type fakeProvider struct {
	srv  *httptest.Server
	hits atomic.Int32

	mu     sync.Mutex
	bodies []map[string]any
	auth   []string
	hdrs   []http.Header
}

func newFakeProvider(t *testing.T, handle func(call int, w http.ResponseWriter, r *http.Request)) *fakeProvider {
	t.Helper()
	p := &fakeProvider{}
	p.srv = httptest.NewServer(http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
		call := int(p.hits.Add(1))
		raw, _ := io.ReadAll(r.Body)
		var body map[string]any
		_ = json.Unmarshal(raw, &body)
		p.mu.Lock()
		p.bodies = append(p.bodies, body)
		p.auth = append(p.auth, r.Header.Get("Authorization"))
		p.hdrs = append(p.hdrs, r.Header.Clone())
		p.mu.Unlock()
		if r.URL.Path != "/v1/chat/completions" {
			http.NotFound(w, r)
			return
		}
		handle(call, w, r)
	}))
	t.Cleanup(p.srv.Close)
	return p
}

func (p *fakeProvider) calls() int { return int(p.hits.Load()) }

// request returns what the nth (0-based) call carried.
func (p *fakeProvider) request(n int) (body map[string]any, auth string, hdr http.Header) {
	p.mu.Lock()
	defer p.mu.Unlock()
	return p.bodies[n], p.auth[n], p.hdrs[n]
}

func replyJSON(content string) string {
	return fmt.Sprintf(`{"choices":[{"message":{"role":"assistant","content":%q},"finish_reason":"stop"}],"usage":{"prompt_tokens":11,"completion_tokens":7,"total_tokens":18}}`, content)
}

func okReply(content string) func(int, http.ResponseWriter, *http.Request) {
	return func(_ int, w http.ResponseWriter, _ *http.Request) {
		w.Header().Set("Content-Type", "application/json")
		io.WriteString(w, replyJSON(content))
	}
}

func status(code int) func(int, http.ResponseWriter, *http.Request) {
	return func(_ int, w http.ResponseWriter, _ *http.Request) {
		// Error bodies can echo request details; the chain must never log them.
		w.WriteHeader(code)
		io.WriteString(w, `{"error":{"message":"echoed: Bearer `+testKey+` BODY-MARKER"}}`)
	}
}

// hang blocks until the client gives up on the request.
func hang(_ int, _ http.ResponseWriter, r *http.Request) {
	<-r.Context().Done()
}

type testChainOpts struct {
	attempt, total, reserve, minAttempt time.Duration
}

func newTestChain(t *testing.T, clock *fakeClock, sink *logSink, opts testChainOpts, ps ...*fakeProvider) *Chain {
	t.Helper()
	entries := make([]Entry, len(ps))
	for i, p := range ps {
		entries[i] = Entry{
			Provider: fmt.Sprintf("p%d", i),
			Model:    fmt.Sprintf("vendor/model-%d:free", i),
			baseURL:  p.srv.URL + "/v1",
			keyEnv:   fmt.Sprintf("KEY_%d", i),
			key:      testKey,
		}
	}
	ch := newChain(entries)
	ch.attemptTimeout, ch.totalTimeout = 2*time.Second, 5*time.Second
	ch.lastReserve, ch.minAttempt = time.Second, 100*time.Millisecond
	if opts.attempt > 0 {
		ch.attemptTimeout, ch.totalTimeout = opts.attempt, opts.total
		ch.lastReserve, ch.minAttempt = opts.reserve, opts.minAttempt
	}
	ch.now = clock.Now
	ch.logf = sink.logf
	return ch
}

func userMsg(s string) []Message { return []Message{{Role: "user", Content: s}} }

func TestCompleteUsesFirstEntryWhenHealthy(t *testing.T) {
	first := newFakeProvider(t, okReply("from first"))
	second := newFakeProvider(t, okReply("from second"))
	sink := &logSink{}
	ch := newTestChain(t, &fakeClock{}, sink, testChainOpts{}, first, second)

	tool := Tool{Type: "function"}
	tool.Function.Name = "escalate_to_human"
	res, err := ch.Complete(context.Background(), userMsg("halo"), []Tool{tool})
	if err != nil {
		t.Fatalf("Complete: %v", err)
	}
	if res.Message.Content != "from first" || res.Entry.Provider != "p0" {
		t.Fatalf("answered by %s with %q, want p0 with %q", res.Entry, res.Message.Content, "from first")
	}
	if first.calls() != 1 || second.calls() != 0 {
		t.Fatalf("calls first=%d second=%d, want 1 and 0", first.calls(), second.calls())
	}
	if res.Usage.TotalTokens != 18 || res.FinishReason != "stop" {
		t.Errorf("usage=%+v finish=%q, want total 18 and stop", res.Usage, res.FinishReason)
	}

	body, auth, _ := first.request(0)
	if body["model"] != "vendor/model-0:free" {
		t.Errorf("model sent = %v", body["model"])
	}
	if body["temperature"] != 0.2 {
		t.Errorf("temperature sent = %v, want 0.2", body["temperature"])
	}
	if _, ok := body["max_tokens"]; ok {
		t.Errorf("max_tokens sent, want none")
	}
	if tools, _ := body["tools"].([]any); len(tools) != 1 {
		t.Errorf("tools sent = %v, want the one tool", body["tools"])
	}
	if auth != "Bearer "+testKey {
		t.Errorf("Authorization header not set from the entry key")
	}
	if !strings.Contains(sink.String(), "reply from p0:vendor/model-0:free") {
		t.Errorf("log should name the answering entry, got:\n%s", sink)
	}
}

func TestCompleteSendsProviderHeaders(t *testing.T) {
	p := newFakeProvider(t, okReply("ok"))
	ch := newTestChain(t, &fakeClock{}, &logSink{}, testChainOpts{}, p)
	ch.entries[0].headers = providers["openrouter"].headers

	if _, err := ch.Complete(context.Background(), userMsg("hi"), nil); err != nil {
		t.Fatalf("Complete: %v", err)
	}
	_, _, h := p.request(0)
	if h.Get("HTTP-Referer") != "https://relayai.solutions" || h.Get("X-Title") != "Relay" {
		t.Errorf("OpenRouter headers = Referer %q, X-Title %q", h.Get("HTTP-Referer"), h.Get("X-Title"))
	}
}

func TestCompleteFallsBack(t *testing.T) {
	cases := []struct {
		name         string
		first        func(int, http.ResponseWriter, *http.Request)
		wantReason   string
		wantCooldown bool
	}{
		{"400 schema rejection", status(400), "HTTP 400", false},
		{"401 bad key", status(401), "key rejected or expired: check KEY_0", false},
		{"402 out of credit", status(402), "HTTP 402", false},
		{"403 forbidden", status(403), "key rejected or expired", false},
		{"404 model gone", status(404), "model not found", false},
		{"408", status(408), "HTTP 408", true},
		{"409", status(409), "HTTP 409", false},
		{"425", status(425), "HTTP 425", false},
		{"429 rate limited", status(429), "HTTP 429", true},
		{"500", status(500), "HTTP 500", true},
		{"502", status(502), "HTTP 502", true},
		{"503", status(503), "HTTP 503", true},
		{"per-attempt timeout", hang, "timed out", true},
		{"200 with no choices", func(_ int, w http.ResponseWriter, _ *http.Request) {
			io.WriteString(w, `{"choices":[]}`)
		}, "no choices", false},
		{"200 with an error object", func(_ int, w http.ResponseWriter, _ *http.Request) {
			io.WriteString(w, `{"error":{"message":"upstream failed"}}`)
		}, "no choices", false},
		{"choice with no content and no tool calls", func(_ int, w http.ResponseWriter, _ *http.Request) {
			io.WriteString(w, `{"choices":[{"message":{"role":"assistant","content":null}}]}`)
		}, "empty reply", false},
		{"only reasoning, no answer", okReply("<think>the user wants hours</think>\n\n"), "empty reply", false},
		{"whitespace-only content", okReply("  \n "), "empty reply", false},
		{"unparseable body", func(_ int, w http.ResponseWriter, _ *http.Request) {
			io.WriteString(w, `<html>gateway</html>`)
		}, "unreadable body", false},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			first := newFakeProvider(t, tc.first)
			second := newFakeProvider(t, okReply("from second"))
			clock := &fakeClock{t: time.Unix(1_700_000_000, 0)}
			sink := &logSink{}
			ch := newTestChain(t, clock, sink, testChainOpts{attempt: 300 * time.Millisecond, total: 3 * time.Second, reserve: time.Second, minAttempt: 50 * time.Millisecond}, first, second)

			res, err := ch.Complete(context.Background(), userMsg("halo"), nil)
			if err != nil {
				t.Fatalf("Complete: %v", err)
			}
			if res.Message.Content != "from second" {
				t.Fatalf("content = %q, want the second entry's reply", res.Message.Content)
			}
			if first.calls() != 1 || second.calls() != 1 {
				t.Fatalf("calls first=%d second=%d, want exactly one each (no retry of the same entry)", first.calls(), second.calls())
			}
			if len(res.NotUsed) != 1 || !strings.Contains(res.NotUsed[0], tc.wantReason) {
				t.Errorf("NotUsed = %v, want one note containing %q", res.NotUsed, tc.wantReason)
			}
			if !strings.Contains(sink.String(), tc.wantReason) {
				t.Errorf("reply log should explain the skip (%q), got:\n%s", tc.wantReason, sink)
			}
			if logs := sink.String(); strings.Contains(logs, testKey) || strings.Contains(logs, "BODY-MARKER") {
				t.Errorf("log leaked the key or an error body:\n%s", logs)
			}

			// A second request shows whether the first entry went into cooldown.
			ch.Complete(context.Background(), userMsg("halo lagi"), nil)
			cooled := first.calls() == 1
			if cooled != tc.wantCooldown {
				t.Errorf("first entry cooled down = %v, want %v", cooled, tc.wantCooldown)
			}
		})
	}
}

func TestCompleteFallsBackOnNetworkError(t *testing.T) {
	dead := newFakeProvider(t, okReply("unreachable"))
	dead.srv.Close() // connection refused from here on
	second := newFakeProvider(t, okReply("from second"))
	ch := newTestChain(t, &fakeClock{}, &logSink{}, testChainOpts{}, dead, second)

	res, err := ch.Complete(context.Background(), userMsg("halo"), nil)
	if err != nil {
		t.Fatalf("Complete: %v", err)
	}
	if res.Message.Content != "from second" {
		t.Fatalf("content = %q", res.Message.Content)
	}
	if len(res.NotUsed) != 1 || !strings.Contains(res.NotUsed[0], "network error") {
		t.Errorf("NotUsed = %v, want a network error note", res.NotUsed)
	}
	if strings.Contains(res.NotUsed[0], dead.srv.URL) {
		t.Errorf("network note should drop the URL: %v", res.NotUsed)
	}
}

func TestCompleteErrorsWhenEveryEntryFails(t *testing.T) {
	a := newFakeProvider(t, status(500))
	b := newFakeProvider(t, status(401))
	c := newFakeProvider(t, okReply(""))
	sink := &logSink{}
	ch := newTestChain(t, &fakeClock{}, sink, testChainOpts{}, a, b, c)

	res, err := ch.Complete(context.Background(), userMsg("halo"), nil)
	if err == nil {
		t.Fatalf("want an error when every entry fails, got reply %+v", res.Message)
	}
	if res.Message.Content != "" || len(res.Message.ToolCalls) != 0 {
		t.Errorf("failed Complete returned a message: %+v", res.Message)
	}
	for _, want := range []string{"p0:vendor/model-0:free (HTTP 500)", "HTTP 401", "empty reply"} {
		if !strings.Contains(err.Error(), want) {
			t.Errorf("error %q should mention %q", err, want)
		}
	}
	for _, leak := range []string{testKey, "BODY-MARKER"} {
		if strings.Contains(err.Error(), leak) || strings.Contains(sink.String(), leak) {
			t.Errorf("error or log leaked %q", leak)
		}
	}
	if a.calls() != 1 || b.calls() != 1 || c.calls() != 1 {
		t.Errorf("calls = %d/%d/%d, want each entry tried once", a.calls(), b.calls(), c.calls())
	}
}

func TestGenerateReplyKeepsErrorContract(t *testing.T) {
	failing := newFakeProvider(t, status(503))
	ch := newTestChain(t, &fakeClock{}, &logSink{}, testChainOpts{}, failing)
	msg, err := NewClientWithChain(ch).GenerateReply("persona", "kb", userMsg("halo"), nil)
	if err == nil || msg.Content != "" {
		t.Fatalf("GenerateReply = (%+v, %v), want an empty message and an error", msg, err)
	}

	// A chain with no usable entry (no keys at all) still fails like the old
	// "OPENROUTER_API_KEY is not set" path did, so callers escalate.
	empty := loadChain(func(string) string { return "" }, (&logSink{}).logf)
	if _, err := NewClientWithChain(empty).GenerateReply("persona", "", userMsg("halo"), nil); err == nil {
		t.Fatal("want an error from a chain with no entries")
	}
}

func TestCooldownSkipsEntryForAllRequests(t *testing.T) {
	first := newFakeProvider(t, func(call int, w http.ResponseWriter, r *http.Request) {
		if call == 1 {
			status(429)(call, w, r)
			return
		}
		okReply("from first")(call, w, r)
	})
	second := newFakeProvider(t, okReply("from second"))
	clock := &fakeClock{t: time.Unix(1_700_000_000, 0)}
	sink := &logSink{}
	ch := newTestChain(t, clock, sink, testChainOpts{}, first, second)
	ch.cooldown = 60 * time.Second

	if res, _ := ch.Complete(context.Background(), userMsg("1"), nil); res.Message.Content != "from second" {
		t.Fatalf("request 1 answered %q, want the second entry after a 429", res.Message.Content)
	}

	clock.Advance(59 * time.Second)
	res, err := ch.Complete(context.Background(), userMsg("2"), nil)
	if err != nil || res.Message.Content != "from second" {
		t.Fatalf("request 2 = %q, %v; want the second entry while the first cools down", res.Message.Content, err)
	}
	if first.calls() != 1 {
		t.Fatalf("cooling entry was called again (calls=%d)", first.calls())
	}
	if len(res.NotUsed) != 1 || !strings.Contains(res.NotUsed[0], "cooling down") {
		t.Errorf("NotUsed = %v, want the first entry noted as cooling down", res.NotUsed)
	}

	clock.Advance(2 * time.Second)
	res, err = ch.Complete(context.Background(), userMsg("3"), nil)
	if err != nil || res.Message.Content != "from first" {
		t.Fatalf("request 3 = %q, %v; want the first entry back after the cooldown", res.Message.Content, err)
	}
	if first.calls() != 2 {
		t.Errorf("first entry calls = %d, want 2", first.calls())
	}
}

func TestEveryEntryCoolingStillTriesInOrder(t *testing.T) {
	var order []string
	var mu sync.Mutex
	record := func(name string, h func(int, http.ResponseWriter, *http.Request)) func(int, http.ResponseWriter, *http.Request) {
		return func(call int, w http.ResponseWriter, r *http.Request) {
			mu.Lock()
			order = append(order, name)
			mu.Unlock()
			h(call, w, r)
		}
	}
	a := newFakeProvider(t, record("a", status(503)))
	b := newFakeProvider(t, record("b", func(call int, w http.ResponseWriter, r *http.Request) {
		if call == 1 {
			status(429)(call, w, r)
			return
		}
		okReply("from b")(call, w, r)
	}))
	clock := &fakeClock{t: time.Unix(1_700_000_000, 0)}
	ch := newTestChain(t, clock, &logSink{}, testChainOpts{}, a, b)

	if _, err := ch.Complete(context.Background(), userMsg("1"), nil); err == nil {
		t.Fatal("request 1 should fail: both entries errored")
	}

	clock.Advance(10 * time.Second) // both still cooling
	res, err := ch.Complete(context.Background(), userMsg("2"), nil)
	if err != nil || res.Message.Content != "from b" {
		t.Fatalf("request 2 = %q, %v; want cooling entries tried rather than failing outright", res.Message.Content, err)
	}
	if got := strings.Join(order, ","); got != "a,b,a,b" {
		t.Errorf("call order = %s, want a,b,a,b", got)
	}

	// b answered, so its cooldown is lifted; a's still runs, so b goes first.
	clock.Advance(time.Second)
	if res, _ := ch.Complete(context.Background(), userMsg("3"), nil); res.Message.Content != "from b" {
		t.Fatalf("request 3 = %q", res.Message.Content)
	}
	if a.calls() != 2 {
		t.Errorf("a calls = %d, want it still skipped while cooling", a.calls())
	}
}

func TestCoolingEntryIsLastResortWhenHealthyOnesFail(t *testing.T) {
	a := newFakeProvider(t, func(call int, w http.ResponseWriter, r *http.Request) {
		if call == 1 {
			status(500)(call, w, r)
			return
		}
		okReply("from a")(call, w, r)
	})
	b := newFakeProvider(t, func(call int, w http.ResponseWriter, r *http.Request) {
		if call == 1 {
			okReply("from b")(call, w, r)
			return
		}
		status(400)(call, w, r)
	})
	clock := &fakeClock{t: time.Unix(1_700_000_000, 0)}
	ch := newTestChain(t, clock, &logSink{}, testChainOpts{}, a, b)

	ch.Complete(context.Background(), userMsg("1"), nil) // a 500s and cools, b answers
	clock.Advance(5 * time.Second)
	res, err := ch.Complete(context.Background(), userMsg("2"), nil)
	if err != nil || res.Message.Content != "from a" {
		t.Fatalf("request 2 = %q, %v; want cooling a tried after b failed", res.Message.Content, err)
	}
}

// slowReply answers after d, or gives up quietly when the client does first.
func slowReply(d time.Duration, content string) func(int, http.ResponseWriter, *http.Request) {
	return func(call int, w http.ResponseWriter, r *http.Request) {
		select {
		case <-time.After(d):
			okReply(content)(call, w, r)
		case <-r.Context().Done():
		}
	}
}

func TestCoolingEntryDoesNotCapHealthyFallback(t *testing.T) {
	a := newFakeProvider(t, status(429))
	b := newFakeProvider(t, func(call int, w http.ResponseWriter, r *http.Request) {
		if call == 1 {
			okReply("from b")(call, w, r)
			return
		}
		status(429)(call, w, r)
	})
	// c, the paid fallback, needs longer than the per-attempt timeout.
	c := newFakeProvider(t, slowReply(400*time.Millisecond, "from c"))
	clock := &fakeClock{t: time.Unix(1_700_000_000, 0)}
	opts := testChainOpts{attempt: 200 * time.Millisecond, total: 1500 * time.Millisecond, reserve: 300 * time.Millisecond, minAttempt: 50 * time.Millisecond}
	ch := newTestChain(t, clock, &logSink{}, opts, a, b, c)

	if res, _ := ch.Complete(context.Background(), userMsg("1"), nil); res.Message.Content != "from b" {
		t.Fatalf("request 1 answered %q, want b after a's 429", res.Message.Content)
	}

	// a cools at the back of the line, so the order is b, c, a. c is the last
	// healthy entry and must get the whole remaining budget, not the capped
	// per-attempt slice a middle entry gets.
	clock.Advance(10 * time.Second)
	res, err := ch.Complete(context.Background(), userMsg("2"), nil)
	if err != nil || res.Message.Content != "from c" {
		t.Fatalf("request 2 = %q, %v; want the paid fallback to answer while a free entry cools", res.Message.Content, err)
	}
	if a.calls() != 1 {
		t.Errorf("cooling a calls = %d, want it left alone once c answered", a.calls())
	}
}

func TestCappedTimeoutDoesNotStartCooldown(t *testing.T) {
	hangThenAnswer := func(content string) func(int, http.ResponseWriter, *http.Request) {
		return func(call int, w http.ResponseWriter, r *http.Request) {
			if call == 1 {
				hang(call, w, r)
				return
			}
			okReply(content)(call, w, r)
		}
	}
	a := newFakeProvider(t, hangThenAnswer("from a"))
	b := newFakeProvider(t, hangThenAnswer("from b"))
	c := newFakeProvider(t, hangThenAnswer("from c"))
	clock := &fakeClock{t: time.Unix(1_700_000_000, 0)}
	// a times out on its full 400ms; b and c on the 300ms the chain cut them to.
	opts := testChainOpts{attempt: 400 * time.Millisecond, total: time.Second, reserve: 300 * time.Millisecond, minAttempt: 50 * time.Millisecond}
	ch := newTestChain(t, clock, &logSink{}, opts, a, b, c)

	if _, err := ch.Complete(context.Background(), userMsg("1"), nil); err == nil {
		t.Fatal("request 1 should fail: every entry hung")
	}

	// Only a cooled down, so b is first in line again.
	clock.Advance(time.Second)
	res, err := ch.Complete(context.Background(), userMsg("2"), nil)
	if err != nil || res.Message.Content != "from b" {
		t.Fatalf("request 2 = %q, %v; want b, whose short timeout should not have cooled it", res.Message.Content, err)
	}
	if a.calls() != 1 {
		t.Errorf("a calls = %d, want it cooling after timing out on a full attempt", a.calls())
	}
}

func TestOverallDeadline(t *testing.T) {
	var mu sync.Mutex
	spans := map[string]time.Duration{}
	timed := func(name string) func(int, http.ResponseWriter, *http.Request) {
		return func(_ int, _ http.ResponseWriter, r *http.Request) {
			start := time.Now()
			<-r.Context().Done()
			mu.Lock()
			spans[name] = time.Since(start)
			mu.Unlock()
		}
	}
	a := newFakeProvider(t, timed("a"))
	b := newFakeProvider(t, timed("b"))
	c := newFakeProvider(t, timed("c"))
	opts := testChainOpts{attempt: 400 * time.Millisecond, total: time.Second, reserve: 300 * time.Millisecond, minAttempt: 50 * time.Millisecond}
	ch := newTestChain(t, &fakeClock{}, &logSink{}, opts, a, b, c)

	start := time.Now()
	_, err := ch.Complete(context.Background(), userMsg("halo"), nil)
	elapsed := time.Since(start)
	if err == nil {
		t.Fatal("want an error when every entry hangs")
	}
	if elapsed > opts.total+300*time.Millisecond {
		t.Errorf("chain took %s, want it bounded by the %s overall deadline", elapsed, opts.total)
	}
	if a.calls() != 1 || b.calls() != 1 || c.calls() != 1 {
		t.Fatalf("calls = %d/%d/%d, want every entry tried once", a.calls(), b.calls(), c.calls())
	}

	// Wait for the server handlers to record their spans.
	deadline := time.Now().Add(2 * time.Second)
	for {
		mu.Lock()
		n := len(spans)
		mu.Unlock()
		if n == 3 || time.Now().After(deadline) {
			break
		}
		time.Sleep(10 * time.Millisecond)
	}
	mu.Lock()
	defer mu.Unlock()
	// a: the full 400ms; b: capped at 1s-400ms-300ms reserve = 300ms; c: the rest, at least the reserve.
	if spans["a"] < 350*time.Millisecond || spans["a"] > 600*time.Millisecond {
		t.Errorf("first attempt ran %s, want about the 400ms per-attempt timeout", spans["a"])
	}
	if spans["b"] > 500*time.Millisecond {
		t.Errorf("middle attempt ran %s, want it capped to leave the last entry its reserve", spans["b"])
	}
	if spans["c"] < 250*time.Millisecond {
		t.Errorf("last attempt got %s, want at least about the 300ms reserve", spans["c"])
	}
}

func TestMiddleEntrySkippedWhenNoTimeLeft(t *testing.T) {
	a := newFakeProvider(t, hang)
	b := newFakeProvider(t, okReply("never asked"))
	c := newFakeProvider(t, okReply("from c"))
	// After a's 500ms, 500ms remain: b would get 500-450 = 50ms, under the
	// 100ms minimum, so it is skipped and c gets the whole 500ms.
	opts := testChainOpts{attempt: 500 * time.Millisecond, total: time.Second, reserve: 450 * time.Millisecond, minAttempt: 100 * time.Millisecond}
	ch := newTestChain(t, &fakeClock{}, &logSink{}, opts, a, b, c)

	res, err := ch.Complete(context.Background(), userMsg("halo"), nil)
	if err != nil || res.Message.Content != "from c" {
		t.Fatalf("Complete = %q, %v; want the last entry to answer", res.Message.Content, err)
	}
	if b.calls() != 0 {
		t.Errorf("middle entry was called with no time left")
	}
	if !strings.Contains(strings.Join(res.NotUsed, ","), "no time left") {
		t.Errorf("NotUsed = %v, want the middle entry noted as skipped for time", res.NotUsed)
	}
}

func TestToolCallsPreservedAndReasoningDropped(t *testing.T) {
	const resp = `{"choices":[{"message":{"role":"assistant",
		"content":"<think>order status, so escalate</think>",
		"reasoning_content":"Customer asks about order KS-1, rule 1 applies.",
		"reasoning":"same, other vendor",
		"tool_calls":[
			{"id":"call_9f2","type":"function","function":{"name":"escalate_to_human","arguments":"{\"reason\":\"order KS-1 status\"}"}},
			{"id":"call_a01","type":"function","function":{"name":"send_image","arguments":"{\"image_id\":\"7\",\"text\":\"Ini fotonya\"}"}}
		]},"finish_reason":"tool_calls"}]}`
	p := newFakeProvider(t, func(_ int, w http.ResponseWriter, _ *http.Request) { io.WriteString(w, resp) })
	ch := newTestChain(t, &fakeClock{}, &logSink{}, testChainOpts{}, p)

	res, err := ch.Complete(context.Background(), userMsg("pesanan KS-1 dimana?"), nil)
	if err != nil {
		t.Fatalf("Complete: %v", err)
	}
	want := make([]ToolCall, 2)
	want[0].ID, want[0].Type = "call_9f2", "function"
	want[0].Function.Name, want[0].Function.Arguments = "escalate_to_human", `{"reason":"order KS-1 status"}`
	want[1].ID, want[1].Type = "call_a01", "function"
	want[1].Function.Name, want[1].Function.Arguments = "send_image", `{"image_id":"7","text":"Ini fotonya"}`
	if !reflect.DeepEqual(res.Message.ToolCalls, want) {
		t.Errorf("tool calls = %+v, want %+v", res.Message.ToolCalls, want)
	}
	if res.Message.Content != "" {
		t.Errorf("content = %q, want the think block stripped", res.Message.Content)
	}

	// The message goes back into the history verbatim on the next turn; it
	// must not carry reasoning along.
	out, _ := json.Marshal(res.Message)
	if strings.Contains(string(out), "reasoning") || strings.Contains(string(out), "think") {
		t.Errorf("re-sent assistant message carries reasoning: %s", out)
	}
}

func TestStripThinking(t *testing.T) {
	cases := []struct{ name, in, want string }{
		{"no tags untouched", "  Halo Kak!\n", "  Halo Kak!\n"},
		{"block then answer", "<think>\nuser asks hours\n</think>\n\nBuka jam 08.00, Kak.", "Buka jam 08.00, Kak."},
		{"uppercase tags", "<THINK>x</THINK>Jawaban", "Jawaban"},
		{"two blocks", "<think>a</think>Satu <think>b</think>dua", "Satu dua"},
		{"cut off mid-reasoning", "<think>still reasoning when the limit hit", ""},
		{"answer then unclosed", "Jawaban.<think>more", "Jawaban."},
		{"orphan closing tag", "reasoning the template opened\n</think>\nTotalnya Rp230.000", "Totalnya Rp230.000"},
		{"only a think block", "<think>nothing to say</think>", ""},
		{"multiline block", "<think>line1\nline2\n</think>ok", "ok"},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := stripThinking(tc.in); got != tc.want {
				t.Errorf("stripThinking(%q) = %q, want %q", tc.in, got, tc.want)
			}
		})
	}
}

func envFrom(m map[string]string) func(string) string {
	return func(k string) string { return m[k] }
}

func entryNames(es []Entry) []string {
	out := make([]string, len(es))
	for i, e := range es {
		out[i] = e.String()
	}
	return out
}

func TestParseChain(t *testing.T) {
	env := envFrom(map[string]string{
		"NVIDIA_API_KEY_A":   "nvapi-a",
		"NVIDIA_API_KEY_B":   "nvapi-b",
		"OPENROUTER_API_KEY": "sk-or",
	})
	cases := []struct {
		name         string
		spec         string
		want         []string
		wantProblems []string
	}{
		{
			"owner's order",
			"nvidia_a:nvidia/nemotron-3-super-120b-a12b,nvidia_b:z-ai/glm-5.3-flash,openrouter:google/gemini-2.5-flash-lite",
			[]string{"nvidia_a:nvidia/nemotron-3-super-120b-a12b", "nvidia_b:z-ai/glm-5.3-flash", "openrouter:google/gemini-2.5-flash-lite"},
			nil,
		},
		{
			"model ids with colons split on the first one only",
			"openrouter:meta-llama/llama-3.3-70b-instruct:free, nvidia_a:org/model:v2:beta",
			[]string{"openrouter:meta-llama/llama-3.3-70b-instruct:free", "nvidia_a:org/model:v2:beta"},
			nil,
		},
		{
			"spaces, blanks and case",
			"  NVIDIA_B : z-ai/glm-5.3-flash ,, ,openrouter:openai/gpt-4o-mini, ",
			[]string{"nvidia_b:z-ai/glm-5.3-flash", "openrouter:openai/gpt-4o-mini"},
			nil,
		},
		{
			"bad entries skipped, good ones kept",
			"groq:llama-3.3-70b,nvidia_a,openrouter:,:gpt-4o,openrouter:google/gemini-2.5-flash-lite",
			[]string{"openrouter:google/gemini-2.5-flash-lite"},
			[]string{`unknown provider "groq"`, `"nvidia_a": want provider:model`, `"openrouter:": want provider:model`, `":gpt-4o": want provider:model`},
		},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			got, problems := parseChain(tc.spec, env)
			if names := entryNames(got); !reflect.DeepEqual(names, tc.want) {
				t.Errorf("entries = %v, want %v", names, tc.want)
			}
			if len(problems) != len(tc.wantProblems) {
				t.Fatalf("problems = %q, want %d of them", problems, len(tc.wantProblems))
			}
			for i, want := range tc.wantProblems {
				if !strings.Contains(problems[i], want) {
					t.Errorf("problem %d = %q, want it to mention %s", i, problems[i], want)
				}
			}
		})
	}

	got, _ := parseChain("nvidia_b:z-ai/glm-5.3-flash", env)
	if got[0].baseURL != "https://integrate.api.nvidia.com/v1" || got[0].key != "nvapi-b" {
		t.Errorf("nvidia_b resolved to %s with the wrong key or URL", got[0].baseURL)
	}
}

func TestParseChainSkipsEntriesWithoutKey(t *testing.T) {
	env := envFrom(map[string]string{"NVIDIA_API_KEY_A": "nvapi-a", "NVIDIA_API_KEY_B": "  "})
	got, problems := parseChain("nvidia_a:m1,nvidia_b:m2,openrouter:m3", env)
	if names := entryNames(got); !reflect.DeepEqual(names, []string{"nvidia_a:m1"}) {
		t.Errorf("entries = %v, want only nvidia_a:m1", names)
	}
	joined := strings.Join(problems, "\n")
	for _, want := range []string{"NVIDIA_API_KEY_B is empty", "OPENROUTER_API_KEY is empty"} {
		if !strings.Contains(joined, want) {
			t.Errorf("problems %q should mention %q", problems, want)
		}
	}
}

func TestLoadChainDefaultsToGPT4oMini(t *testing.T) {
	cases := []struct {
		name string
		env  map[string]string
	}{
		{"LLM_CHAIN unset", map[string]string{"OPENROUTER_API_KEY": "sk-or"}},
		{"LLM_CHAIN blank", map[string]string{"LLM_CHAIN": "  ", "OPENROUTER_API_KEY": "sk-or"}},
		{"every entry invalid", map[string]string{"LLM_CHAIN": "groq:x,nvidia_a:y", "OPENROUTER_API_KEY": "sk-or"}},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			sink := &logSink{}
			ch := loadChain(envFrom(tc.env), sink.logf)
			if names := entryNames(ch.Entries()); !reflect.DeepEqual(names, []string{"openrouter:openai/gpt-4o-mini"}) {
				t.Fatalf("entries = %v, want the old single gpt-4o-mini model", names)
			}
			if ch.attemptTimeout != 25*time.Second || ch.totalTimeout != 60*time.Second || ch.cooldown != 60*time.Second {
				t.Errorf("timeouts = %s/%s/%s, want 25s/60s/60s", ch.attemptTimeout, ch.totalTimeout, ch.cooldown)
			}
			if strings.Contains(sink.String(), "sk-or") {
				t.Errorf("startup log leaked the key:\n%s", sink)
			}
		})
	}
}

func TestLoadChainLogsConfigWithoutKeys(t *testing.T) {
	sink := &logSink{}
	ch := loadChain(envFrom(map[string]string{
		"LLM_CHAIN":                   "nvidia_a:nvidia/nemotron-3-super-120b-a12b,nvidia_b:z-ai/glm-5.3-flash,mystery:x,openrouter:google/gemini-2.5-flash-lite",
		"NVIDIA_API_KEY_A":            testKey,
		"OPENROUTER_API_KEY":          testKey,
		"LLM_ATTEMPT_TIMEOUT_SECONDS": "20",
		"LLM_COOLDOWN_SECONDS":        "0",
	}), sink.logf)

	want := []string{"nvidia_a:nvidia/nemotron-3-super-120b-a12b", "openrouter:google/gemini-2.5-flash-lite"}
	if names := entryNames(ch.Entries()); !reflect.DeepEqual(names, want) {
		t.Errorf("entries = %v, want %v", names, want)
	}
	if ch.attemptTimeout != 20*time.Second || ch.cooldown != 0 {
		t.Errorf("attempt=%s cooldown=%s, want 20s and disabled", ch.attemptTimeout, ch.cooldown)
	}
	logs := sink.String()
	for _, want := range []string{"NVIDIA_API_KEY_B is empty", `unknown provider "mystery"`, "chat chain: nvidia_a:"} {
		if !strings.Contains(logs, want) {
			t.Errorf("startup log should mention %q, got:\n%s", want, logs)
		}
	}
	if strings.Contains(logs, testKey) {
		t.Errorf("startup log leaked a key:\n%s", logs)
	}
	if got := fmt.Sprintf("%v %+v %#v %s", ch.entries[0], ch.entries[0], ch.entries[0], ch.entries[0]); strings.Contains(got, testKey) {
		t.Errorf("formatting an Entry printed its key: %s", got)
	}
}

func TestLoadChainIgnoresBadDurations(t *testing.T) {
	sink := &logSink{}
	ch := loadChain(envFrom(map[string]string{
		"OPENROUTER_API_KEY":          "sk-or",
		"LLM_ATTEMPT_TIMEOUT_SECONDS": "0",
		"LLM_COOLDOWN_SECONDS":        "soon",
	}), sink.logf)
	if ch.attemptTimeout != defaultAttemptTimeout || ch.cooldown != defaultCooldown {
		t.Errorf("attempt=%s cooldown=%s, want the defaults", ch.attemptTimeout, ch.cooldown)
	}
	if !strings.Contains(sink.String(), "ignoring LLM_ATTEMPT_TIMEOUT_SECONDS") || !strings.Contains(sink.String(), "ignoring LLM_COOLDOWN_SECONDS") {
		t.Errorf("bad durations should be logged, got:\n%s", sink)
	}
}

func TestBuildMessagesMatchesProductionOrder(t *testing.T) {
	msgs := BuildMessages("PERSONA", "KB FACTS", userMsg("halo"), true)
	if len(msgs) != 2 || msgs[0].Role != "system" || msgs[1].Content != "halo" {
		t.Fatalf("messages = %+v", msgs)
	}
	sys := msgs[0].Content
	order := []string{"TOP-PRIORITY RULES", "=== AGENT PERSONA ===\nPERSONA", "=== KNOWLEDGE BASE ===\nKB FACTS", "=== MESSAGE FORMAT ===", "REMINDER:"}
	last := -1
	for _, part := range order {
		i := strings.Index(sys, part)
		if i <= last {
			t.Fatalf("system prompt section %q missing or out of order", part)
		}
		last = i
	}

	bare := BuildMessages("ROUTER", "", userMsg("x"), false)
	if bare[0].Content != "ROUTER" {
		t.Errorf("router/wizard prompt = %q, want just the prompt", bare[0].Content)
	}
}
