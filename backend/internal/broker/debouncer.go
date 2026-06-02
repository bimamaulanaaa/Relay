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
type pending struct {
	timer *time.Timer
	fn    func()
}

type debouncer struct {
	mu      sync.Mutex
	pending map[string]*pending
}

var aiReplyDebouncer = &debouncer{
	pending: make(map[string]*pending),
}

func (d *debouncer) Schedule(key string, delay time.Duration, fn func()) {
	d.mu.Lock()
	defer d.mu.Unlock()

	if p, ok := d.pending[key]; ok {
		p.timer.Stop()
	}
	p := &pending{fn: fn}
	p.timer = time.AfterFunc(delay, func() {
		d.mu.Lock()
		delete(d.pending, key)
		d.mu.Unlock()
		fn()
	})
	d.pending[key] = p
}

// Flush cancels every pending timer and runs its fn synchronously. Used during
// graceful shutdown so customers waiting on an AI reply don't get stranded
// when the process exits. Returns after every fn has finished.
func (d *debouncer) Flush() {
	d.mu.Lock()
	pendings := make([]*pending, 0, len(d.pending))
	for _, p := range d.pending {
		p.timer.Stop()
		pendings = append(pendings, p)
	}
	d.pending = make(map[string]*pending)
	d.mu.Unlock()

	var wg sync.WaitGroup
	for _, p := range pendings {
		wg.Add(1)
		go func(fn func()) {
			defer wg.Done()
			fn()
		}(p.fn)
	}
	wg.Wait()
}

// FlushPending is the package-level entrypoint used by main.go at shutdown.
func FlushPending() {
	aiReplyDebouncer.Flush()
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
