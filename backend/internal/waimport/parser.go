// Package waimport parses a WhatsApp chat export (.txt without media) into
// turn-pairs suitable for few-shot voice cloning.
//
// The export format varies by locale — the timestamp can be
//
//	[10/07/26, 14:32:05]
//	[10/07/2026, 14:32]
//	10/07/26, 14:32 -
//	10/07/2026, 2:32 pm -
//
// The regex here matches any of those and extracts the sender + message,
// then subsequent lines without a timestamp are appended to the previous
// message (WhatsApp lets messages span multiple lines).
//
// Everything that isn't from a real person is dropped: system announcements
// ("Messages and calls are end-to-end encrypted"), joins/leaves, call logs,
// and media placeholders (<Media omitted>, image omitted, etc.).
//
// The parser exposes two flows:
//
//   - Senders: returns the set of names + a per-sender message count. The UI
//     uses this so the operator can pick which sender is "themselves".
//   - PairsForSelf: returns [(other's turn → self's next turn)] pairs after
//     the operator has picked their name. Consecutive messages from the same
//     sender are collapsed into one "turn".
package waimport

import (
	"bufio"
	"bytes"
	"errors"
	"math/rand"
	"regexp"
	"strings"
)

// Message is one atomic entry from the export.
type Message struct {
	Sender string
	Text   string
}

// Turn is one side of the conversation, concatenated when the same sender
// posts several messages in a row.
type Turn struct {
	Sender string
	Text   string
}

// Pair is what the LLM gets as a few-shot example: an incoming message from
// somebody else followed by the operator's own reply.
type Pair struct {
	In  string `json:"in"`
	Out string `json:"out"`
}

// SenderStat is one row of the "who is who" dropdown the UI shows before the
// operator picks themselves.
type SenderStat struct {
	Name  string `json:"name"`
	Count int    `json:"count"`
}

// headerRe matches the start of a new message. It's deliberately loose —
// WhatsApp locales differ on: the bracket around the timestamp, the comma
// between date and time, the "am/pm" suffix, and the "-" separator. We match
// enough of a pattern to trigger new-message detection, then split on the
// FIRST ": " after the header to get sender + message.
var headerRe = regexp.MustCompile(`^\s*\[?(\d{1,2}[./-]\d{1,2}[./-]\d{2,4})[,]?\s+\d{1,2}[.:]\d{2}(?:[.:]\d{2})?(?:\s?[APap][Mm])?\]?\s*[-]?\s*`)

// invisibleCharRe removes Unicode formatting characters (LTR/RTL marks, zero-
// width spaces, BOM, etc.) that WhatsApp inserts before its own system lines
// and media placeholders. If we don't strip these up front, `^Missed voice
// call` and the timestamp regex both silently miss lines that visually look
// identical to normal ones. Applied to every raw line before matching.
var invisibleCharRe = regexp.MustCompile(`[\x{200B}-\x{200F}\x{202A}-\x{202E}\x{2060}\x{FEFF}]`)

func stripInvisible(s string) string {
	return invisibleCharRe.ReplaceAllString(s, "")
}

// systemMessagePatterns are lines that are definitely NOT the operator or a
// counterparty — WhatsApp's own system announcements. Matched anywhere in the
// message body once we've stripped the timestamp.
var systemMessagePatterns = []*regexp.Regexp{
	regexp.MustCompile(`(?i)messages? and calls? are end-to-end encrypted`),
	regexp.MustCompile(`(?i)pesan dan panggilan .* end-to-end`),
	regexp.MustCompile(`(?i)^you (created|added|removed|changed|left|joined)`),
	regexp.MustCompile(`(?i)^.* (created|added|removed|changed|left|joined) `),
	regexp.MustCompile(`(?i)^missed (voice|video) call`),
	regexp.MustCompile(`(?i)^voice call,\s+\d`),
	regexp.MustCompile(`(?i)^video call,\s+\d`),
	regexp.MustCompile(`(?i)^panggilan (suara|video)`),
}

// mediaPatterns are placeholders WhatsApp writes when media was stripped by
// the "Without Media" export, plus call-log entries. All matched case-
// insensitively and with the invisible LTR/RTL marks already stripped by
// stripInvisible(). Nothing here carries voice signal — a line matching any
// of these is dropped entirely.
var mediaPatterns = []*regexp.Regexp{
	regexp.MustCompile(`(?i)<media omitted>`),
	regexp.MustCompile(`(?i)^image omitted$`),
	regexp.MustCompile(`(?i)^video omitted$`),
	regexp.MustCompile(`(?i)^video note omitted$`),
	regexp.MustCompile(`(?i)^audio omitted$`),
	regexp.MustCompile(`(?i)^sticker omitted$`),
	regexp.MustCompile(`(?i)^document omitted$`),
	regexp.MustCompile(`(?i)^gif omitted$`),
	regexp.MustCompile(`(?i)^contact card omitted$`),
	regexp.MustCompile(`(?i)<file dilampirkan:`),
	regexp.MustCompile(`(?i)this message was deleted`),
	regexp.MustCompile(`(?i)pesan ini dihapus`),
	regexp.MustCompile(`(?i)^null$`),

	// Call log entries: WhatsApp writes these in the export whenever there's a
	// voice/video call, missed call, or "silenced" call while do-not-disturb
	// is on. They add zero style signal but massive noise, so drop all of them.
	regexp.MustCompile(`(?i)^voice call[.,]`),
	regexp.MustCompile(`(?i)^video call[.,]`),
	regexp.MustCompile(`(?i)^missed voice call`),
	regexp.MustCompile(`(?i)^missed video call`),
	regexp.MustCompile(`(?i)^silenced voice call`),
	regexp.MustCompile(`(?i)^silenced video call`),
	regexp.MustCompile(`(?i)pinned a message`),
}

// ErrEmpty is returned when the export contains zero usable messages.
var ErrEmpty = errors.New("no messages found in export")

// Parse turns raw export bytes into a stream of Message entries. Multi-line
// messages are joined; system + media lines are dropped.
func Parse(raw []byte) ([]Message, error) {
	scanner := bufio.NewScanner(bytes.NewReader(raw))
	// WhatsApp exports can have long lines — bump the buffer past the default 64 KB.
	scanner.Buffer(make([]byte, 0, 1024*1024), 1024*1024)

	var out []Message
	var cur *Message

	flush := func() {
		if cur == nil {
			return
		}
		text := strings.TrimSpace(cur.Text)
		if text == "" || isNoise(text) {
			cur = nil
			return
		}
		out = append(out, Message{Sender: cur.Sender, Text: text})
		cur = nil
	}

	for scanner.Scan() {
		// Strip invisible formatting chars first — WhatsApp inserts U+200E
		// before system lines and media placeholders. Without this, both the
		// header regex and the noise filter silently miss lines that visually
		// look identical to real ones (see stripInvisible).
		line := stripInvisible(scanner.Text())
		if loc := headerRe.FindStringIndex(line); loc != nil {
			// New message — flush the previous one first.
			flush()
			rest := line[loc[1]:]
			// After the header, WhatsApp writes "Sender Name: message body".
			// System messages have no ": " and land on the sender side, so
			// treat those as noise.
			idx := strings.Index(rest, ": ")
			if idx < 0 {
				continue
			}
			body := strings.TrimSpace(rest[idx+2:])
			cur = &Message{
				Sender: strings.TrimSpace(rest[:idx]),
				Text:   body,
			}
		} else if cur != nil {
			// Continuation of the previous message.
			cur.Text += "\n" + line
		}
	}
	flush()
	if err := scanner.Err(); err != nil {
		return nil, err
	}
	if len(out) == 0 {
		return nil, ErrEmpty
	}
	return out, nil
}

func isNoise(s string) bool {
	for _, p := range systemMessagePatterns {
		if p.MatchString(s) {
			return true
		}
	}
	for _, p := range mediaPatterns {
		if p.MatchString(s) {
			return true
		}
	}
	return false
}

// Senders returns the distinct sender names in the export together with how
// many messages each one contributed. The list is sorted by count desc so
// the UI can show the operator's most likely name first.
func Senders(msgs []Message) []SenderStat {
	counts := map[string]int{}
	for _, m := range msgs {
		counts[m.Sender]++
	}
	stats := make([]SenderStat, 0, len(counts))
	for name, c := range counts {
		stats = append(stats, SenderStat{Name: name, Count: c})
	}
	// Sort descending by count. Small N, so a bubble is fine, but stable sort
	// avoids surprises.
	for i := 1; i < len(stats); i++ {
		for j := i; j > 0 && stats[j-1].Count < stats[j].Count; j-- {
			stats[j-1], stats[j] = stats[j], stats[j-1]
		}
	}
	return stats
}

// PairsForSelf groups consecutive same-sender messages into turns, then
// walks the timeline emitting (other's turn, self's next turn) pairs. Turns
// where the operator opened the conversation with no preceding incoming
// message are skipped — few-shot needs both sides.
func PairsForSelf(msgs []Message, self string) []Pair {
	if self == "" || len(msgs) == 0 {
		return nil
	}
	turns := collapseTurns(msgs)

	var pairs []Pair
	for i := 1; i < len(turns); i++ {
		prev, cur := turns[i-1], turns[i]
		if cur.Sender == self && prev.Sender != self {
			in := trimForFewShot(prev.Text)
			out := trimForFewShot(cur.Text)
			// Skip trivial pairs. A "ok"/"iya"/"ya" reply gives no style
			// signal and would just eat prompt budget. Same logic for the
			// incoming side — if the customer wrote only "?" it's not a
			// useful example.
			if len(strings.TrimSpace(in)) < 5 || len(strings.TrimSpace(out)) < 5 {
				continue
			}
			pairs = append(pairs, Pair{In: in, Out: out})
		}
	}
	return pairs
}

// collapseTurns concatenates consecutive same-sender messages with a newline
// separator so a burst of short messages ("iya", "sebentar", "oke") becomes
// one turn.
func collapseTurns(msgs []Message) []Turn {
	var turns []Turn
	for _, m := range msgs {
		if n := len(turns); n > 0 && turns[n-1].Sender == m.Sender {
			turns[n-1].Text += "\n" + m.Text
			continue
		}
		turns = append(turns, Turn{Sender: m.Sender, Text: m.Text})
	}
	return turns
}

// SamplePairs picks up to n pairs at random. Passing a nil rand.Rand uses
// the global source — good enough here; we don't need cryptographic randomness
// for training-example selection.
func SamplePairs(pairs []Pair, n int, r *rand.Rand) []Pair {
	if len(pairs) <= n {
		return pairs
	}
	if r == nil {
		// Rand of nil uses default source which is fine for non-security use.
		r = rand.New(rand.NewSource(1)) // deterministic default; caller can override
	}
	// Fisher-Yates on a copy of indices, then slice.
	idx := make([]int, len(pairs))
	for i := range idx {
		idx[i] = i
	}
	for i := len(idx) - 1; i > 0; i-- {
		j := r.Intn(i + 1)
		idx[i], idx[j] = idx[j], idx[i]
	}
	out := make([]Pair, n)
	for i := 0; i < n; i++ {
		out[i] = pairs[idx[i]]
	}
	return out
}

// trimForFewShot caps each message at 500 chars so a runaway paragraph can't
// blow the token budget for every LLM call afterwards. Cuts on a word boundary
// where possible.
func trimForFewShot(s string) string {
	const max = 500
	if len(s) <= max {
		return s
	}
	cut := s[:max]
	if sp := strings.LastIndex(cut, " "); sp > max-80 {
		cut = cut[:sp]
	}
	return cut + "…"
}
