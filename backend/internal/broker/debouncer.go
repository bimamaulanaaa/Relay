package broker

import (
	"database/sql"
	"fmt"
	"log"
	"os"
	"strconv"
	"strings"
	"sync"
	"time"

	"github.com/bimamaulanaaa/WHY/backend/internal/database"
)

// formatInboundForLLM renders a single inbound message into the text the LLM
// will see. For non-TEXT messages with a media URL we explicitly surface the
// URL so the model can hand it to a tool (OCR, image classification, etc.).
func formatInboundForLLM(msgType, content, mediaURL string) string {
	mt := strings.ToUpper(strings.TrimSpace(msgType))
	if mt != "" && mt != "TEXT" && mediaURL != "" {
		head := fmt.Sprintf("[Customer sent a %s. Media URL: %s]", mt, mediaURL)
		if strings.TrimSpace(content) != "" {
			return head + "\nCaption: " + content
		}
		return head
	}
	return content
}

// debouncer coalesces rapid-fire calls keyed by a string (typically conversation_id).
// Each call cancels any pending invocation for the same key and reschedules.
// fn runs on its own goroutine when the timer fires.
//
// Runs for one key never overlap. A reply run rebuilds its input from every
// inbound message since the last OUTBOUND, so a second run started while the
// first is still waiting on the LLM would answer the first run's messages
// again, and the customer would get two replies (or two escalations). An LLM
// call through the provider chain can take far longer than the debounce
// window, so this is not rare. Instead, a timer that fires during a run queues
// its fn to start when that run finishes, and the running one can see, via
// Superseded, that it should drop its answer.
type pending struct {
	timer *time.Timer
	fn    func()
}

type keyState struct {
	pending *pending // the open debounce window, nil when none

	// running is non-nil while a run for the key executes, and is closed
	// once it and any run queued behind it have finished.
	running chan struct{}
	queued  func() // came due during the current run; starts right after it
	// superseded: Schedule was called during the current run, i.e. the
	// customer sent another message while it was working.
	superseded bool
}

type debouncer struct {
	mu   sync.Mutex
	keys map[string]*keyState
}

var aiReplyDebouncer = &debouncer{
	keys: make(map[string]*keyState),
}

func (d *debouncer) Schedule(key string, delay time.Duration, fn func()) {
	d.mu.Lock()
	defer d.mu.Unlock()

	k := d.keys[key]
	if k == nil {
		k = &keyState{}
		d.keys[key] = k
	}
	if k.pending != nil {
		k.pending.timer.Stop()
	}
	if k.running != nil {
		k.superseded = true
	}
	// A run queued behind the current one is dropped too: the window this
	// message opens decides when the next run starts, as it would have
	// without a run in progress, and that run answers everything.
	k.queued = nil
	p := &pending{fn: fn}
	p.timer = time.AfterFunc(delay, func() { d.fire(key, p) })
	k.pending = p
}

func (d *debouncer) fire(key string, p *pending) {
	d.mu.Lock()
	defer d.mu.Unlock()
	k := d.keys[key]
	if k == nil || k.pending != p {
		// Replaced or flushed after this timer had already fired: whoever
		// replaced it runs the newer fn, which rebuilds the same input anyway.
		return
	}
	k.pending = nil
	d.startLocked(key, k, p.fn)
}

// startLocked starts fn for key, or queues it behind the run already
// executing for key. d.mu must be held.
func (d *debouncer) startLocked(key string, k *keyState, fn func()) {
	if k.running != nil {
		k.queued = fn
		return
	}
	k.running = make(chan struct{})
	go d.drain(key, k, fn)
}

// drain runs fn, then whatever was queued for key while it ran, one at a time.
func (d *debouncer) drain(key string, k *keyState, fn func()) {
	for fn != nil {
		fn()
		d.mu.Lock()
		fn, k.queued = k.queued, nil
		k.superseded = false
		if fn == nil {
			close(k.running)
			k.running = nil
			if k.pending == nil {
				delete(d.keys, key)
			}
		}
		d.mu.Unlock()
	}
}

// Superseded reports whether the customer sent another message while the run
// now executing for key was in progress. A run for that message is pending or
// queued, and will start once the current one returns.
func (d *debouncer) Superseded(key string) bool {
	d.mu.Lock()
	defer d.mu.Unlock()
	k := d.keys[key]
	return k != nil && k.running != nil && k.superseded
}

// Flush cancels every pending timer and runs its fn now (after the run already
// executing for its key, if there is one). Used during graceful shutdown so
// customers waiting on an AI reply don't get stranded when the process exits.
// Returns once every run in progress or started here has finished.
func (d *debouncer) Flush() {
	d.mu.Lock()
	var waits []chan struct{}
	for key, k := range d.keys {
		if p := k.pending; p != nil {
			p.timer.Stop()
			k.pending = nil
			d.startLocked(key, k, p.fn)
		}
		if k.running != nil {
			waits = append(waits, k.running)
		}
	}
	d.mu.Unlock()

	for _, done := range waits {
		<-done
	}
}

// FlushPending is the package-level entrypoint used by main.go at shutdown.
func FlushPending() {
	aiReplyDebouncer.Flush()
}

// replySuperseded is checked by a reply run after every LLM call, before it
// sends, escalates or runs a tool. When it is true the run drops its answer:
// it has sent nothing, so the run queued behind it still finds every message
// since the last OUTBOUND, the earlier ones included, and answers them all in
// one reply.
func replySuperseded(tenantID, convID string) bool {
	if !aiReplyDebouncer.Superseded(convID) {
		return false
	}
	log.Printf("[AI:%s] Customer wrote again while the reply for conv %s was being generated; dropping it, the next run answers both", tenantID, convID)
	return true
}

// aiDebounceDelay returns the configured wait window before the AI replies.
// Override via AI_DEBOUNCE_SECONDS env. Default: 8s. Set to 0 to disable batching.
func aiDebounceDelay() time.Duration {
	if s := os.Getenv("AI_DEBOUNCE_SECONDS"); s != "" {
		if n, err := strconv.Atoi(s); err == nil && n >= 0 {
			return time.Duration(n) * time.Second
		}
	}
	return 8 * time.Second
}

// fetchInboundBatch returns all INBOUND messages received since the last
// OUTBOUND reply, joined with newlines. Used to build the RAG / trigger
// payload after debouncing has collected a burst of user messages.
func fetchInboundBatch(tenantID, convID string) string {
	schema := database.FormatTenantSchema(tenantID)

	var lastOutbound sql.NullTime
	_ = database.DB.QueryRow(
		`SELECT MAX(timestamp) FROM `+schema+`.messages WHERE conversation_id=$1 AND direction='OUTBOUND'`,
		convID,
	).Scan(&lastOutbound)

	type row struct {
		Content  string `db:"content"`
		MsgType  string `db:"msg_type"`
		MediaURL string `db:"media_url"`
	}
	var rows []row
	var err error
	if lastOutbound.Valid {
		err = database.DB.Select(&rows,
			`SELECT COALESCE(content,'') AS content, COALESCE(msg_type,'') AS msg_type, COALESCE(media_url,'') AS media_url FROM `+schema+`.messages WHERE conversation_id=$1 AND direction='INBOUND' AND timestamp > $2 ORDER BY timestamp ASC`,
			convID, lastOutbound.Time)
	} else {
		err = database.DB.Select(&rows,
			`SELECT COALESCE(content,'') AS content, COALESCE(msg_type,'') AS msg_type, COALESCE(media_url,'') AS media_url FROM `+schema+`.messages WHERE conversation_id=$1 AND direction='INBOUND' ORDER BY timestamp ASC`,
			convID)
	}
	if err != nil {
		log.Printf("[Debounce:%s] fetchInboundBatch error for conv %s: %v", tenantID, convID, err)
		return ""
	}
	parts := make([]string, 0, len(rows))
	for _, r := range rows {
		parts = append(parts, formatInboundForLLM(r.MsgType, r.Content, r.MediaURL))
	}
	return strings.Join(parts, "\n")
}
