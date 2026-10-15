package llm

import (
	"bytes"
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	"net/url"
	"os"
	"regexp"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/bimamaulanaaa/WHY/backend/internal/metrics"
)

const (
	// defaultChainSpec is what runs when LLM_CHAIN is unset or unusable: the
	// single OpenRouter model every reply used before the chain existed, so
	// shipping this code without the env change changes nothing.
	defaultChainSpec = "openrouter:openai/gpt-4o-mini"

	defaultAttemptTimeout = 25 * time.Second
	// defaultTotalTimeout matches the old single-call http timeout, so a
	// customer never waits longer for a reply (or an escalation) than before.
	defaultTotalTimeout = 60 * time.Second
	// defaultLastReserve is held back from earlier attempts so the final entry
	// (normally the paid fallback) always gets a fair shot at answering. "Final"
	// means the last one not cooling down; see Complete.
	defaultLastReserve = 15 * time.Second
	// defaultMinAttempt: a middle entry offered less time than this is skipped
	// rather than started — it would almost certainly time out and put itself
	// in cooldown for nothing; the time is better left to the last entry.
	defaultMinAttempt = 5 * time.Second
	defaultCooldown   = 60 * time.Second

	temperature = 0.2

	// Replies are a few KB; the cap only guards against a misbehaving proxy.
	maxResponseBytes = 8 << 20
)

// Entry is one provider:model step of the chain.
type Entry struct {
	Provider string
	Model    string

	baseURL string
	keyEnv  string
	key     string
	headers map[string]string
}

// String is "provider:model". It, not the default struct formatting, is what
// %v and %+v print, so logging an Entry can never print its key.
func (e Entry) String() string { return e.Provider + ":" + e.Model }

// GoString keeps %#v from dumping the key field too.
func (e Entry) GoString() string { return "llm.Entry(" + e.String() + ")" }

// Usage is the token accounting the provider reported, when it reports any.
type Usage struct {
	PromptTokens     int `json:"prompt_tokens"`
	CompletionTokens int `json:"completion_tokens"`
	TotalTokens      int `json:"total_tokens"`
}

// Result is one answered chat completion and which entry answered it.
type Result struct {
	Message      Message
	Entry        Entry
	Usage        Usage
	FinishReason string
	// Latency covers the whole chain walk, failed attempts included — the
	// time the customer actually waited.
	Latency time.Duration
	// NotUsed explains every other entry that has something to report:
	// "provider:model (HTTP 429)", "provider:model (cooling down)", ...
	NotUsed []string
}

// Chain tries its entries in order until one returns a usable reply.
type Chain struct {
	entries []Entry

	attemptTimeout time.Duration
	totalTimeout   time.Duration
	lastReserve    time.Duration
	minAttempt     time.Duration
	cooldown       time.Duration

	client *http.Client
	now    func() time.Time // cooldown clock, swapped in tests
	logf   func(format string, args ...any)

	mu        sync.Mutex
	coolUntil []time.Time // by entry index; zero = not cooling
}

// sharedHTTPClient has no Timeout of its own: every request carries a context
// deadline instead, which also covers reading the body.
var sharedHTTPClient = &http.Client{}

func newChain(entries []Entry) *Chain {
	return &Chain{
		entries:        entries,
		attemptTimeout: defaultAttemptTimeout,
		totalTimeout:   defaultTotalTimeout,
		lastReserve:    defaultLastReserve,
		minAttempt:     defaultMinAttempt,
		cooldown:       defaultCooldown,
		client:         sharedHTTPClient,
		now:            time.Now,
		logf:           log.Printf,
		coolUntil:      make([]time.Time, len(entries)),
	}
}

var (
	defaultChainOnce sync.Once
	defaultChain     *Chain
)

// DefaultChain is the process-wide chain every Client uses. It is built once
// so all requests share one cooldown table, and so configuration problems are
// logged once rather than on every reply.
func DefaultChain() *Chain {
	defaultChainOnce.Do(func() {
		defaultChain = LoadChain()
		// Start every entry's counters at zero so the alerts' increase()
		// sees the first failure or paid reply after a restart.
		for _, e := range defaultChain.entries {
			metrics.LLMInit(e.Provider, e.Model)
		}
	})
	return defaultChain
}

// LoadChain builds a fresh chain (with its own cooldown table) from the
// environment: LLM_CHAIN, the providers' key env vars,
// LLM_ATTEMPT_TIMEOUT_SECONDS and LLM_COOLDOWN_SECONDS.
func LoadChain() *Chain { return loadChain(os.Getenv, log.Printf) }

func loadChain(getenv func(string) string, logf func(string, ...any)) *Chain {
	var entries []Entry
	if spec := strings.TrimSpace(getenv("LLM_CHAIN")); spec != "" {
		var problems []string
		entries, problems = parseChain(spec, getenv)
		for _, p := range problems {
			logf("[LLM] LLM_CHAIN: %s", p)
		}
		if len(entries) == 0 {
			logf("[LLM] LLM_CHAIN has no usable entry, falling back to %s", defaultChainSpec)
		}
	}
	if len(entries) == 0 {
		var problems []string
		entries, problems = parseChain(defaultChainSpec, getenv)
		for _, p := range problems {
			logf("[LLM] default chain: %s", p)
		}
	}

	ch := newChain(entries)
	ch.logf = logf
	ch.attemptTimeout = envSeconds(getenv, logf, "LLM_ATTEMPT_TIMEOUT_SECONDS", defaultAttemptTimeout, false)
	ch.cooldown = envSeconds(getenv, logf, "LLM_COOLDOWN_SECONDS", defaultCooldown, true)

	if len(entries) == 0 {
		logf("[LLM] no usable chat provider: every reply will fail and escalate until a key is set")
	} else {
		names := make([]string, len(entries))
		for i, e := range entries {
			names[i] = e.String()
		}
		logf("[LLM] chat chain: %s (per attempt %s, overall %s, cooldown %s)",
			strings.Join(names, " -> "), ch.attemptTimeout, ch.totalTimeout, ch.cooldown)
	}
	return ch
}

// parseChain turns "provider:model,provider:model" into entries, returning a
// human-readable note for every entry it had to skip. Notes name the key's
// env var, never its value.
func parseChain(spec string, getenv func(string) string) ([]Entry, []string) {
	var entries []Entry
	var problems []string
	for _, raw := range strings.Split(spec, ",") {
		raw = strings.TrimSpace(raw)
		if raw == "" {
			continue
		}
		// Split on the first colon only: model ids carry colons of their own
		// (OpenRouter's "...:free" variants).
		name, model, ok := strings.Cut(raw, ":")
		name = strings.ToLower(strings.TrimSpace(name))
		model = strings.TrimSpace(model)
		if !ok || name == "" || model == "" {
			problems = append(problems, fmt.Sprintf("skipping %q: want provider:model", raw))
			continue
		}
		p, known := providers[name]
		if !known {
			problems = append(problems, fmt.Sprintf("skipping %q: unknown provider %q", raw, name))
			continue
		}
		key := strings.TrimSpace(getenv(p.keyEnv))
		if key == "" {
			problems = append(problems, fmt.Sprintf("skipping %q: %s is empty", raw, p.keyEnv))
			continue
		}
		entries = append(entries, Entry{
			Provider: name,
			Model:    model,
			baseURL:  p.baseURL,
			keyEnv:   p.keyEnv,
			key:      key,
			headers:  p.headers,
		})
	}
	return entries, problems
}

func envSeconds(getenv func(string) string, logf func(string, ...any), name string, def time.Duration, allowZero bool) time.Duration {
	raw := strings.TrimSpace(getenv(name))
	if raw == "" {
		return def
	}
	n, err := strconv.Atoi(raw)
	if err != nil || n < 0 || (n == 0 && !allowZero) {
		logf("[LLM] ignoring %s=%q (want a whole number of seconds), using %s", name, raw, def)
		return def
	}
	return time.Duration(n) * time.Second
}

// Entries returns the chain's entries in order.
func (ch *Chain) Entries() []Entry {
	return append([]Entry(nil), ch.entries...)
}

// AttemptTimeout is the most time an entry gets when it is not the last one.
func (ch *Chain) AttemptTimeout() time.Duration { return ch.attemptTimeout }

// Single returns a chain of just entry i, with the same timeouts and a fresh
// cooldown table, for checking one provider:model in isolation.
func (ch *Chain) Single(i int) *Chain {
	one := newChain([]Entry{ch.entries[i]})
	one.attemptTimeout, one.totalTimeout = ch.attemptTimeout, ch.totalTimeout
	one.lastReserve, one.minAttempt, one.cooldown = ch.lastReserve, ch.minAttempt, ch.cooldown
	one.client, one.now, one.logf = ch.client, ch.now, ch.logf
	return one
}

// attemptFailure is why one entry produced no usable reply. reason is safe to
// log: a status code or a short classification, never a response body
// (providers echo request details, sometimes a masked key, in error bodies).
// outcome is the same failure as a metric label.
type attemptFailure struct {
	reason   string
	cooldown bool
	outcome  metrics.LLMOutcome
}

// Complete sends messages to the first entry that is not cooling down, moving
// down the chain on any failure, and returns the first usable reply. Each
// entry is tried at most once per call. When every entry fails the error
// lists each one's reason, so callers can keep treating err != nil as "the
// LLM is unavailable" and escalate.
func (ch *Chain) Complete(ctx context.Context, messages []Message, tools []Tool) (Result, error) {
	start := time.Now()
	if len(ch.entries) == 0 {
		err := errors.New("no LLM provider configured: set LLM_CHAIN and its keys, or OPENROUTER_API_KEY")
		ch.logf("[LLM] %v", err)
		metrics.LLMChainFailure()
		return Result{}, err
	}

	ctx, cancel := context.WithTimeout(ctx, ch.totalTimeout)
	defer cancel()
	deadline, _ := ctx.Deadline()

	// No max_tokens, same as before the chain. A reasoning model that runs
	// away is already bounded by the per-attempt timeout, after which the next
	// entry answers. A cap would not do better: most providers count hidden
	// reasoning tokens against max_tokens, so one low enough to matter cuts
	// legitimate long outputs (the agent-builder wizard's draft) mid-sentence.
	// A finish_reason of "length" is logged, and cmd/llmcheck flags it.
	payload := ChatPayload{Messages: messages, Temperature: temperature, Tools: tools}
	order, cooling := ch.attemptOrder()

	notes := make([]string, len(ch.entries))
	for i, c := range cooling {
		if c {
			notes[i] = "cooling down"
		}
	}
	tried := make([]bool, len(ch.entries))

	// finalPos is the attempt that gets all the time left: the last entry
	// that is not cooling down, normally the paid fallback. Measuring the
	// reserve against the end of order instead would hand it to a cooling
	// entry parked at the back, and cap the healthy fallback in front of it
	// at attemptTimeout — so one cooling free entry could turn a slow but
	// good reply into an escalation. Cooling entries after finalPos only run
	// on whatever it leaves. With every entry cooling, finalPos is simply the
	// last one.
	finalPos := len(order) - 1
	for pos, idx := range order {
		if !cooling[idx] {
			finalPos = pos
		}
	}

	for pos, idx := range order {
		e := ch.entries[idx]
		// The cooling tail after finalPos is a chain of its own: its last
		// entry likewise takes all that remains.
		isLast := pos == finalPos || pos == len(order)-1

		// The last entry gets whatever time is left; the others are capped so
		// that at least lastReserve remains for it.
		budget := time.Until(deadline)
		if !isLast {
			budget = min(ch.attemptTimeout, budget-ch.lastReserve)
			if budget < ch.minAttempt {
				notes[idx] = "skipped, no time left"
				continue
			}
		}
		if budget <= 0 || ctx.Err() != nil {
			notes[idx] = "skipped, no time left"
			continue
		}

		payload.Model = e.Model
		body, err := json.Marshal(payload)
		if err != nil {
			// Same messages for every entry, so no other entry would fare better.
			metrics.LLMChainFailure()
			return Result{}, fmt.Errorf("encode chat request: %w", err)
		}

		tried[idx] = true
		sent := time.Now()
		res, fail := ch.attempt(ctx, e, budget, body)
		outcome := metrics.LLMOK
		if fail != nil {
			outcome = fail.outcome
			if outcome == "" {
				// A failure that forgot its outcome must not mint an empty
				// label value outside the enum.
				outcome = metrics.LLMError
			}
		}
		metrics.LLMAttempt(e.Provider, e.Model, outcome, time.Since(sent))
		if fail == nil {
			metrics.LLMTokens(e.Provider, res.Usage.PromptTokens, res.Usage.CompletionTokens)
			recordCooldownSkips(ch.entries, cooling, tried, idx)
			ch.clearCooldown(idx)
			res.Latency = time.Since(start)
			res.NotUsed = collectNotes(ch.entries, notes, idx)
			line := fmt.Sprintf("[LLM] reply from %s in %s", e, res.Latency.Round(10*time.Millisecond))
			if res.FinishReason == "length" {
				line += " (hit the provider's length limit, reply may be truncated)"
			}
			if len(res.NotUsed) > 0 {
				line += "; not used: " + strings.Join(res.NotUsed, ", ")
			}
			ch.logf("%s", line)
			return res, nil
		}
		notes[idx] = fail.reason
		if fail.cooldown {
			ch.startCooldown(idx)
		}
	}

	recordCooldownSkips(ch.entries, cooling, tried, -1)
	metrics.LLMChainFailure()
	summary := strings.Join(collectNotes(ch.entries, notes, -1), ", ")
	if summary == "" {
		summary = "overall deadline reached"
	}
	ch.logf("[LLM] no reply after %s; %s", time.Since(start).Round(10*time.Millisecond), summary)
	return Result{}, fmt.Errorf("all LLM providers failed: %s", summary)
}

// attemptOrder lists entry indexes to try: entries not cooling down in chain
// order, then the cooling ones, also in chain order. Cooling entries go to the
// back of the line instead of being dropped, so they cost nothing while a
// healthy entry answers, yet are still tried when the healthy ones fail — and
// when every entry is cooling down they are all tried. Complete gives the
// last healthy entry, not the cooling tail, the uncapped final attempt, so a
// cooldown never takes time away from a healthy entry either.
func (ch *Chain) attemptOrder() (order []int, cooling []bool) {
	now := ch.now()
	ch.mu.Lock()
	defer ch.mu.Unlock()
	cooling = make([]bool, len(ch.entries))
	var later []int
	for i := range ch.entries {
		if now.Before(ch.coolUntil[i]) {
			cooling[i] = true
			later = append(later, i)
			continue
		}
		order = append(order, i)
	}
	return append(order, later...), cooling
}

func (ch *Chain) startCooldown(i int) {
	if ch.cooldown <= 0 {
		return
	}
	until := ch.now().Add(ch.cooldown)
	ch.mu.Lock()
	ch.coolUntil[i] = until
	ch.mu.Unlock()
}

// clearCooldown lets an entry that just answered (as a last resort) go back
// to its normal place in line on the next request.
func (ch *Chain) clearCooldown(i int) {
	ch.mu.Lock()
	ch.coolUntil[i] = time.Time{}
	ch.mu.Unlock()
}

// recordCooldownSkips counts the entries a request passed over because they
// were cooling down: a cooling entry it never got to try that comes, in chain
// order, before the one that answered (answered < 0: none did). A cooling
// entry behind the one that answered would not have been asked anyway.
func recordCooldownSkips(entries []Entry, cooling, tried []bool, answered int) {
	for i, e := range entries {
		if answered >= 0 && i >= answered {
			return
		}
		if cooling[i] && !tried[i] {
			metrics.LLMCooldownSkip(e.Provider, e.Model)
		}
	}
}

func collectNotes(entries []Entry, notes []string, except int) []string {
	var out []string
	for i, n := range notes {
		if n != "" && i != except {
			out = append(out, fmt.Sprintf("%s (%s)", entries[i], n))
		}
	}
	return out
}

func (ch *Chain) attempt(ctx context.Context, e Entry, budget time.Duration, body []byte) (Result, *attemptFailure) {
	actx, cancel := context.WithTimeout(ctx, budget)
	defer cancel()

	// timedOut classifies a failure that happened because this attempt's
	// clock (or the overall one) ran out, wherever in the exchange it struck.
	// Only a timeout on the full attemptTimeout (or more) starts a cooldown.
	// A budget the chain itself cut shorter, to keep the reserve or because
	// earlier entries used up the overall deadline, says nothing about the
	// provider's health, and cooling it would push a healthy fallback to the
	// back of the line for every request in the next minute.
	timedOut := func() *attemptFailure {
		if errors.Is(ctx.Err(), context.Canceled) {
			return &attemptFailure{reason: "cancelled", outcome: metrics.LLMError}
		}
		return &attemptFailure{
			reason:   fmt.Sprintf("timed out after %s", budget.Round(100*time.Millisecond)),
			cooldown: budget >= ch.attemptTimeout,
			outcome:  metrics.LLMTimeout,
		}
	}

	req, err := http.NewRequestWithContext(actx, http.MethodPost, e.baseURL+"/chat/completions", bytes.NewReader(body))
	if err != nil {
		return Result{}, &attemptFailure{reason: "bad request URL", outcome: metrics.LLMError}
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+e.key)
	for k, v := range e.headers {
		req.Header.Set(k, v)
	}

	resp, err := ch.client.Do(req)
	if err != nil {
		if actx.Err() != nil {
			return Result{}, timedOut()
		}
		return Result{}, &attemptFailure{reason: "network error: " + networkErrorText(err), outcome: metrics.LLMError}
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		// Drain a little so the connection can be reused; the body itself is
		// never logged.
		_, _ = io.Copy(io.Discard, io.LimitReader(resp.Body, 64<<10))
		return Result{}, statusFailure(resp.StatusCode, e)
	}

	var cr ChatResponse
	if err := json.NewDecoder(io.LimitReader(resp.Body, maxResponseBytes)).Decode(&cr); err != nil {
		if actx.Err() != nil {
			return Result{}, timedOut()
		}
		return Result{}, &attemptFailure{reason: "200 with an unreadable body", outcome: metrics.LLMError}
	}
	if len(cr.Choices) == 0 {
		return Result{}, &attemptFailure{reason: "200 with no choices", outcome: metrics.LLMError}
	}

	choice := cr.Choices[0]
	msg := choice.Message
	// Reasoning arrives either inline as <think> blocks, stripped here, or in
	// provider-specific fields (reasoning, reasoning_content) that Message has
	// no slot for, so decoding already drops them. tool_calls pass untouched.
	msg.Content = stripThinking(msg.Content)
	if msg.Role == "" {
		// The broker appends this message to the history it sends next; an
		// empty role there would get the follow-up request rejected.
		msg.Role = "assistant"
	}
	if strings.TrimSpace(msg.Content) == "" && len(msg.ToolCalls) == 0 {
		return Result{}, &attemptFailure{reason: "200 with an empty reply", outcome: metrics.LLMError}
	}
	return Result{Message: msg, Entry: e, Usage: cr.Usage, FinishReason: choice.FinishReason}, nil
}

// statusFailure maps a non-200 status to a fallback reason. Every non-200
// moves on to the next entry, because each provider fails independently: a
// 400 may be one provider rejecting a field (tools, say) another accepts, a
// 401/402/404 is about this key or model alone. Only throttling and server
// trouble start a cooldown — those are what tend to repeat for a while.
func statusFailure(code int, e Entry) *attemptFailure {
	f := &attemptFailure{reason: fmt.Sprintf("HTTP %d", code), outcome: metrics.LLMError}
	switch {
	case code == http.StatusUnauthorized || code == http.StatusForbidden:
		f.reason += ", key rejected or expired: check " + e.keyEnv
	case code == http.StatusNotFound:
		f.reason += ", model not found"
	case code == http.StatusRequestTimeout || code == http.StatusTooManyRequests || code >= 500:
		f.cooldown = true
	}
	switch code {
	case http.StatusTooManyRequests:
		f.outcome = metrics.LLMRateLimited
	case http.StatusRequestTimeout:
		// The provider gave up waiting on its side: a timeout all the same.
		f.outcome = metrics.LLMTimeout
	}
	return f
}

// networkErrorText drops the request URL that *url.Error prefixes, keeping
// just the cause ("dial tcp: lookup ...: no such host").
func networkErrorText(err error) string {
	var ue *url.Error
	if errors.As(err, &ue) {
		return ue.Err.Error()
	}
	return err.Error()
}

var (
	thinkBlockRe    = regexp.MustCompile(`(?is)<think>.*?</think>`)
	thinkUnclosedRe = regexp.MustCompile(`(?is)<think>.*$`)
	thinkOrphanRe   = regexp.MustCompile(`(?is)^.*</think>`)
)

// stripThinking removes a reasoning model's inline <think>…</think> output,
// which must never reach a customer. Content without the tags is returned
// byte-for-byte unchanged.
func stripThinking(s string) string {
	out := thinkBlockRe.ReplaceAllString(s, "")
	// A reply cut off mid-reasoning has an opening tag and no close: all of
	// it from the tag on is reasoning.
	out = thinkUnclosedRe.ReplaceAllString(out, "")
	// Some chat templates open the block inside the prompt, so the reply
	// carries only the closing tag: everything before it is reasoning.
	out = thinkOrphanRe.ReplaceAllString(out, "")
	if out == s {
		return s
	}
	// The answer usually follows the closing tag after a blank line or two.
	return strings.TrimSpace(out)
}
