package broker

import (
	"database/sql"
	"encoding/json"
	"errors"
	"log"
	"strings"
	"sync"
	"time"

	"github.com/bimamaulanaaa/WHY/backend/internal/database"
	"github.com/bimamaulanaaa/WHY/backend/internal/metrics"
	"github.com/jmoiron/sqlx"
	"github.com/lib/pq"
)

// OutboundMessage is a message Relay itself sent to a customer: an operator
// reply typed in the inbox, an AI reply, or an image the AI chose to send.
type OutboundMessage struct {
	ConversationID string
	// ExternalID is the WhatsApp message id the gateway returned for the send,
	// "" when it returned none.
	ExternalID string
	MsgType    string
	Content    string
	MediaURL   string
	// AgentID is the AI agent that wrote the message, "" for operator replies.
	AgentID string
}

// echoMatchWindow bounds how far back an echo without a recorded id may look
// for the Relay row it belongs to. GoWA echoes within a second or two; the
// slack covers a slow gateway without letting a message the owner types on
// the phone much later claim an unrelated row.
const echoMatchWindow = "2 minutes"

// errAlreadyStored reports that the message being processed is already in the
// messages table under its WhatsApp id: a webhook delivered twice, or the
// echo of a send whose id Relay recorded. Callers drop it quietly.
var errAlreadyStored = errors.New("message already stored")

// relaySendMemory is how long NoteRelaySend remembers an id. GoWA echoes
// within seconds; the slack only covers a slow gateway.
const relaySendMemory = 10 * time.Minute

// relaySends holds the WhatsApp ids of the messages Relay sent recently, so
// the message metric can tell GoWA's echo of one from a message the owner
// typed on the phone. The database cannot always tell: an escalation alert
// is never stored, so its echo has no row to collide with, and an echo can
// be processed before RecordOutbound commits. Those sends are already
// counted where they are made, and counting the echo too would count them
// twice. Nothing but the metric reads this.
var relaySends = struct {
	sync.Mutex
	ids       map[string]time.Time
	lastSweep time.Time
}{ids: map[string]time.Time{}}

// NoteRelaySend remembers that Relay itself sent the message with this
// WhatsApp id. gateway_wa.SendMessage calls it for every send, the one place
// all of them (AI replies, images, inbox replies, escalation alerts) pass.
func NoteRelaySend(externalID string) {
	id := strings.TrimSpace(externalID)
	if id == "" {
		return
	}
	now := time.Now()
	relaySends.Lock()
	defer relaySends.Unlock()
	// Sweeping at most once per memory window keeps the map to a few
	// windows' worth of sends without a goroutine of its own.
	if now.Sub(relaySends.lastSweep) > relaySendMemory {
		for k, at := range relaySends.ids {
			if now.Sub(at) > relaySendMemory {
				delete(relaySends.ids, k)
			}
		}
		relaySends.lastSweep = now
	}
	relaySends.ids[id] = now
}

// sentByRelay reports whether NoteRelaySend saw this id recently.
func sentByRelay(externalID string) bool {
	id := strings.TrimSpace(externalID)
	if id == "" {
		return false
	}
	relaySends.Lock()
	at, ok := relaySends.ids[id]
	relaySends.Unlock()
	return ok && time.Since(at) <= relaySendMemory
}

// countStoredMessage counts a webhook message ProcessInboundMessage just
// stored. Redelivered webhooks and echoes that matched Relay's row return
// before the store, so they never get here. A from-me message that does is
// a human reply the owner typed in WhatsApp on the phone, unless Relay sent
// it itself (see relaySends).
func countStoredMessage(msg UnifiedMessage) {
	switch {
	case msg.Direction == "INBOUND":
		metrics.MessageInbound()
	case !sentByRelay(msg.ExternalID):
		metrics.MessageOutbound(metrics.SenderHuman)
	}
}

// RecordOutbound stores a message Relay sent and returns the row id.
//
// GoWA echoes every sent message back through the webhook under the same
// WhatsApp id, and nothing guarantees the echo is processed after this insert
// commits. So this upserts on (conversation_id, external_id): when the echo
// got there first, Relay's values replace what the echo could not know.
// agent_id is what the dashboard uses to tell AI replies from operator ones;
// Relay's /uploads media_url loads in the browser where the echo's gateway URL
// does not, and msg_type travels with it so the pair stays consistent. The
// echo's content is kept unless it is empty (an image echo carries none).
func RecordOutbound(tenantSchema string, m OutboundMessage) (string, error) {
	// Every send Relay makes to a customer (AI text, AI image, inbox reply)
	// is recorded here, so this is where it is counted. Before the insert:
	// the message has already gone out, whether or not the row saves.
	sender := metrics.SenderHuman
	if m.AgentID != "" {
		sender = metrics.SenderAI
	}
	metrics.MessageOutbound(sender)

	query := `
		INSERT INTO ` + tenantSchema + `.messages AS m
			(conversation_id, external_id, direction, msg_type, content, media_url, agent_id, timestamp)
		VALUES ($1, NULLIF($2::text, ''), 'OUTBOUND', $3, $4, NULLIF($5::text, ''), NULLIF($6::text, '')::uuid, CURRENT_TIMESTAMP)
		ON CONFLICT (conversation_id, external_id) DO UPDATE SET
			agent_id  = COALESCE(EXCLUDED.agent_id, m.agent_id),
			media_url = COALESCE(EXCLUDED.media_url, m.media_url),
			msg_type  = CASE WHEN EXCLUDED.media_url IS NOT NULL THEN EXCLUDED.msg_type ELSE m.msg_type END,
			content   = CASE WHEN COALESCE(m.content, '') = '' THEN EXCLUDED.content ELSE m.content END
		RETURNING id::text
	`
	var id string
	err := database.DB.QueryRow(query,
		m.ConversationID, strings.TrimSpace(m.ExternalID), normalizeMsgType(m.MsgType),
		m.Content, m.MediaURL, m.AgentID,
	).Scan(&id)
	return id, err
}

// AnnounceOutbound moves the conversation to the top of the inbox with m as its
// preview, and publishes new_message so every open inbox shows m without a
// refetch. Call it after RecordOutbound: the gateway's echo of m is dropped as
// a duplicate (see ProcessInboundMessage), so the echo no longer does either.
// msgID is the stored row's id, which lets an inbox recognise the event for a
// bubble it already shows. The event still goes out when the conversation
// update fails, since the message itself is stored and sent.
func AnnounceOutbound(tenantID, tenantSchema, msgID string, m OutboundMessage) error {
	_, bumpErr := database.DB.Exec(
		`UPDATE `+tenantSchema+`.conversations SET last_message=$1, last_message_at=CURRENT_TIMESTAMP WHERE id=$2`,
		outboundPreview(m), m.ConversationID)

	payload, _ := json.Marshal(map[string]interface{}{
		"type":            "new_message",
		"tenant_id":       tenantID,
		"conversation_id": m.ConversationID,
		"message_id":      msgID,
		"content":         m.Content,
		"direction":       "OUTBOUND",
		"msg_type":        normalizeMsgType(m.MsgType),
		"media_url":       m.MediaURL,
	})
	pubErr := database.Redis.Publish(database.Ctx, "ws_broadcast_"+tenantID, string(payload)).Err()
	return errors.Join(bumpErr, pubErr)
}

// outboundPreview is the conversation list line for m. A photo without a
// caption is stored as "[image]", the form the AI image tool already writes,
// which the inbox shows as a localized "Photo". Any other caption-less media
// stays empty, which the inbox shows as a localized attachment label: the
// backend has no viewer language to pick a word in.
func outboundPreview(m OutboundMessage) string {
	if strings.TrimSpace(m.Content) == "" && normalizeMsgType(m.MsgType) == "IMAGE" {
		return "[image]"
	}
	return m.Content
}

// claimRelayEcho folds the gateway's echo of a message Relay sent into the row
// Relay already wrote, for sends where the gateway returned no message id (an
// older GoWA, or a reply shape we could not parse). Without an id the echo
// cannot collide on the unique key, so it is matched instead: an OUTBOUND row
// in the same conversation that still has no external_id, of the same type,
// with the same text (any caption for media), written within echoMatchWindow.
// The oldest such row takes the echo's id, so the echo is not stored again and
// any later redelivery collides on the key like every other duplicate.
//
// Relay's row is otherwise left alone, so its agent_id and media_url survive.
// A from-me message with no matching row (the owner typing in the WhatsApp
// app on the phone) is not claimed and is stored as a normal OUTBOUND row.
//
// Returns true when msg was claimed. Returns errAlreadyStored when a row with
// msg's id appeared concurrently.
func claimRelayEcho(tx *sqlx.Tx, tenantSchema, channelID string, msg UnifiedMessage) (bool, error) {
	if !isEchoCandidate(msg) {
		return false, nil
	}

	// FOR UPDATE OF m locks only the message row: SKIP LOCKED would otherwise
	// also skip it while a concurrent webhook holds the conversation row. Two
	// echoes of two identical sends ("ok", "ok") each take a different row.
	// The NOT EXISTS keeps a redelivered echo from stamping its id onto a
	// second row once a first one already carries it.
	query := `
		UPDATE ` + tenantSchema + `.messages SET external_id = $3
		WHERE id = (
			SELECT m.id
			FROM ` + tenantSchema + `.messages m
			JOIN ` + tenantSchema + `.conversations c ON c.id = m.conversation_id
			WHERE c.external_id = $1 AND c.channel_id = $2
			  AND m.direction = 'OUTBOUND'
			  AND m.external_id IS NULL
			  AND m.created_at > NOW() - INTERVAL '` + echoMatchWindow + `'
			  AND COALESCE(m.msg_type, 'TEXT') = $4::text
			  AND ($4::text <> 'TEXT' OR btrim(m.content) = btrim($5::text))
			  AND NOT EXISTS (
				SELECT 1 FROM ` + tenantSchema + `.messages d
				WHERE d.conversation_id = m.conversation_id AND d.external_id = $3
			  )
			ORDER BY m.created_at ASC
			LIMIT 1
			FOR UPDATE OF m SKIP LOCKED
		)
		RETURNING id::text
	`
	var rowID string
	err := tx.QueryRow(query, msg.SenderID, channelID, msg.ExternalID, normalizeMsgType(msg.ContentType), msg.Content).Scan(&rowID)
	switch {
	case err == nil:
		log.Printf("[Broker] Echo %s matched Relay's outbound row %s; not stored again", msg.ExternalID, rowID)
		return true, nil
	case errors.Is(err, sql.ErrNoRows):
		return false, nil
	case isUniqueViolation(err):
		return false, errAlreadyStored
	default:
		return false, err
	}
}

// isEchoCandidate reports whether msg could be the gateway echoing a message
// Relay sent: only from-me messages are echoes, and without a WhatsApp id
// there is nothing to stamp onto Relay's row.
func isEchoCandidate(msg UnifiedMessage) bool {
	return msg.Direction == "OUTBOUND" && strings.TrimSpace(msg.ExternalID) != ""
}

// normalizeMsgType maps a message type to the stored form, so Relay's rows and
// the gateway's echoes compare equal ("" and "text" are both TEXT).
func normalizeMsgType(t string) string {
	t = strings.ToUpper(strings.TrimSpace(t))
	if t == "" {
		return "TEXT"
	}
	return t
}

func isUniqueViolation(err error) bool {
	var pqErr *pq.Error
	return errors.As(err, &pqErr) && pqErr.Code == "23505"
}
