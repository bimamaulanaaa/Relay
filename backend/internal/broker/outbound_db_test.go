package broker

import (
	"encoding/json"
	"fmt"
	"os"
	"testing"
	"time"

	"github.com/bimamaulanaaa/WHY/backend/internal/database"
	"github.com/jmoiron/sqlx"
	"github.com/redis/go-redis/v9"
)

// The echo dedupe lives in SQL (upsert precedence, row locking, the match
// window), so these tests need a real Postgres. They run only when
// RELAY_TEST_DATABASE_URL points at a disposable database, and work in a
// throwaway schema that is dropped afterwards.
func echoTestDB(t *testing.T) (schema, convID, channelID, phone string) {
	t.Helper()
	dsn := os.Getenv("RELAY_TEST_DATABASE_URL")
	if dsn == "" {
		t.Skip("RELAY_TEST_DATABASE_URL not set")
	}
	db, err := sqlx.Connect("postgres", dsn)
	if err != nil {
		t.Fatalf("connect: %v", err)
	}
	prev := database.DB
	database.DB = db

	schema = fmt.Sprintf("relay_echo_test_%d", time.Now().UnixNano())
	// Same columns and keys as the tenant tables in database/schema.go.
	ddl := fmt.Sprintf(`
		CREATE SCHEMA %[1]s;
		CREATE TABLE %[1]s.conversations (
			id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
			external_id VARCHAR(255) NOT NULL,
			channel_id UUID NOT NULL,
			contact_id VARCHAR(255) NOT NULL,
			last_message TEXT,
			last_message_at TIMESTAMP WITH TIME ZONE,
			UNIQUE(external_id, channel_id)
		);
		CREATE TABLE %[1]s.messages (
			id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
			conversation_id UUID NOT NULL REFERENCES %[1]s.conversations(id) ON DELETE CASCADE,
			external_id VARCHAR(255),
			direction VARCHAR(50) NOT NULL,
			msg_type VARCHAR(50) DEFAULT 'TEXT',
			content TEXT NOT NULL,
			media_url TEXT,
			status VARCHAR(50) DEFAULT 'SENT',
			agent_id UUID,
			timestamp TIMESTAMP WITH TIME ZONE,
			created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
			UNIQUE(conversation_id, external_id)
		);`, schema)
	if _, err := db.Exec(ddl); err != nil {
		t.Fatalf("create schema: %v", err)
	}
	t.Cleanup(func() {
		_, _ = db.Exec("DROP SCHEMA " + schema + " CASCADE")
		database.DB = prev
		db.Close()
	})

	phone = "628123456789"
	if err := db.QueryRow(`SELECT gen_random_uuid()::text`).Scan(&channelID); err != nil {
		t.Fatalf("channel id: %v", err)
	}
	if err := db.QueryRow(
		`INSERT INTO `+schema+`.conversations (external_id, channel_id, contact_id) VALUES ($1, $2, $1) RETURNING id::text`,
		phone, channelID,
	).Scan(&convID); err != nil {
		t.Fatalf("conversation: %v", err)
	}
	return schema, convID, channelID, phone
}

type storedMsg struct {
	ID         string  `db:"id"`
	ExternalID *string `db:"external_id"`
	MsgType    string  `db:"msg_type"`
	Content    string  `db:"content"`
	MediaURL   *string `db:"media_url"`
	AgentID    *string `db:"agent_id"`
}

func listMessages(t *testing.T, schema, convID string) []storedMsg {
	t.Helper()
	var rows []storedMsg
	if err := database.DB.Select(&rows,
		`SELECT id::text, external_id, msg_type, content, media_url, agent_id::text FROM `+schema+`.messages WHERE conversation_id=$1 ORDER BY created_at, id`,
		convID); err != nil {
		t.Fatalf("list messages: %v", err)
	}
	return rows
}

// claim runs claimRelayEcho in its own transaction, the way the webhook does.
func claim(t *testing.T, schema, channelID string, msg UnifiedMessage) (bool, error) {
	t.Helper()
	tx, err := database.DB.Beginx()
	if err != nil {
		t.Fatalf("begin: %v", err)
	}
	defer tx.Rollback()
	claimed, err := claimRelayEcho(tx, schema, channelID, msg)
	if err == nil {
		if cerr := tx.Commit(); cerr != nil {
			t.Fatalf("commit: %v", cerr)
		}
	}
	return claimed, err
}

func echo(phone, id, msgType, content string) UnifiedMessage {
	return UnifiedMessage{Direction: "OUTBOUND", SenderID: phone, ExternalID: id, ContentType: msgType, Content: content}
}

func str(p *string) string {
	if p == nil {
		return "<nil>"
	}
	return *p
}

func TestRecordOutboundAfterEcho(t *testing.T) {
	schema, convID, _, _ := echoTestDB(t)
	var agentID string
	_ = database.DB.QueryRow(`SELECT gen_random_uuid()::text`).Scan(&agentID)

	// The echo of an AI image got stored first, with the gateway's URL.
	if _, err := database.DB.Exec(
		`INSERT INTO `+schema+`.messages (conversation_id, external_id, direction, msg_type, content, media_url, timestamp)
		 VALUES ($1, 'IMG1', 'OUTBOUND', 'IMAGE', '', 'http://gowa/statics/media/x.jpg', CURRENT_TIMESTAMP)`, convID); err != nil {
		t.Fatal(err)
	}
	echoRow := listMessages(t, schema, convID)[0]

	id, err := RecordOutbound(schema, OutboundMessage{
		ConversationID: convID, ExternalID: "IMG1", MsgType: "IMAGE",
		Content: "Ini fotonya", MediaURL: "/uploads/agent-images/a.png", AgentID: agentID,
	})
	if err != nil {
		t.Fatalf("RecordOutbound: %v", err)
	}
	rows := listMessages(t, schema, convID)
	if len(rows) != 1 || id != echoRow.ID {
		t.Fatalf("want the echo's row updated in place, got id %s and rows %+v", id, rows)
	}
	r := rows[0]
	if str(r.AgentID) != agentID || str(r.MediaURL) != "/uploads/agent-images/a.png" || r.MsgType != "IMAGE" || r.Content != "Ini fotonya" {
		t.Errorf("Relay's values should win: agent=%s media=%s type=%s content=%q", str(r.AgentID), str(r.MediaURL), r.MsgType, r.Content)
	}

	// Text the echo already carried is kept; an operator reply has no agent.
	if _, err := database.DB.Exec(
		`INSERT INTO `+schema+`.messages (conversation_id, external_id, direction, msg_type, content, timestamp)
		 VALUES ($1, 'TXT1', 'OUTBOUND', 'TEXT', 'halo', CURRENT_TIMESTAMP)`, convID); err != nil {
		t.Fatal(err)
	}
	if _, err := RecordOutbound(schema, OutboundMessage{ConversationID: convID, ExternalID: "TXT1", Content: "halo"}); err != nil {
		t.Fatalf("RecordOutbound: %v", err)
	}
	if rows := listMessages(t, schema, convID); len(rows) != 2 || rows[1].Content != "halo" || rows[1].AgentID != nil || rows[1].MediaURL != nil {
		t.Errorf("text echo row should stay as it was, got %+v", rows)
	}
}

func TestClaimRelayEcho(t *testing.T) {
	schema, convID, channelID, phone := echoTestDB(t)
	record := func(msgType, content, mediaURL string) string {
		id, err := RecordOutbound(schema, OutboundMessage{ConversationID: convID, MsgType: msgType, Content: content, MediaURL: mediaURL})
		if err != nil {
			t.Fatalf("RecordOutbound: %v", err)
		}
		return id
	}

	// No id from the gateway: the echo takes over Relay's row.
	tes := record("TEXT", "tes", "")
	if ok, err := claim(t, schema, channelID, echo(phone, "E1", "TEXT", "tes")); !ok || err != nil {
		t.Fatalf("echo of 'tes' should be claimed, got %v %v", ok, err)
	}
	// A redelivery of that echo must not stamp the id onto another row.
	record("TEXT", "tes", "")
	if ok, err := claim(t, schema, channelID, echo(phone, "E1", "TEXT", "tes")); ok || err != nil {
		t.Errorf("redelivered echo should not claim a second row, got %v %v", ok, err)
	}

	// Two identical sends, two echoes: each takes its own row.
	record("TEXT", "ok", "")
	record("TEXT", "ok", "")
	for _, id := range []string{"E2", "E3"} {
		if ok, err := claim(t, schema, channelID, echo(phone, id, "TEXT", "ok")); !ok || err != nil {
			t.Fatalf("echo %s should be claimed, got %v %v", id, ok, err)
		}
	}

	// An image matches on type alone, and keeps Relay's media URL.
	img := record("IMAGE", "", "/uploads/123.jpg")
	if ok, err := claim(t, schema, channelID, echo(phone, "E4", "IMAGE", "")); !ok || err != nil {
		t.Fatalf("image echo should be claimed, got %v %v", ok, err)
	}

	// The owner typing on the phone: nothing to match, stored as usual.
	if ok, err := claim(t, schema, channelID, echo(phone, "E5", "TEXT", "dari hp")); ok || err != nil {
		t.Errorf("phone-typed message should not be claimed, got %v %v", ok, err)
	}
	// Same text but a different type is a different message.
	record("TEXT", "foto", "")
	if ok, err := claim(t, schema, channelID, echo(phone, "E6", "IMAGE", "foto")); ok || err != nil {
		t.Errorf("image echo should not claim a text row, got %v %v", ok, err)
	}
	// Too old to be an echo.
	old := record("TEXT", "lama", "")
	_, _ = database.DB.Exec(`UPDATE `+schema+`.messages SET created_at = NOW() - INTERVAL '5 minutes' WHERE id=$1`, old)
	if ok, err := claim(t, schema, channelID, echo(phone, "E7", "TEXT", "lama")); ok || err != nil {
		t.Errorf("row older than the window should not be claimed, got %v %v", ok, err)
	}
	// Another conversation's row is never claimed.
	if ok, err := claim(t, schema, channelID, echo("628999", "E8", "TEXT", "foto")); ok || err != nil {
		t.Errorf("echo from another chat should not be claimed, got %v %v", ok, err)
	}

	byID := map[string]storedMsg{}
	for _, r := range listMessages(t, schema, convID) {
		byID[r.ID] = r
	}
	if got := str(byID[tes].ExternalID); got != "E1" {
		t.Errorf("'tes' row external_id = %s, want E1", got)
	}
	if r := byID[img]; str(r.ExternalID) != "E4" || str(r.MediaURL) != "/uploads/123.jpg" {
		t.Errorf("image row = %+v, want E4 with Relay's media URL", r)
	}
	var okIDs []string
	for _, r := range byID {
		if r.Content == "ok" {
			okIDs = append(okIDs, str(r.ExternalID))
		}
	}
	if len(okIDs) != 2 || okIDs[0] == okIDs[1] || okIDs[0] == "<nil>" || okIDs[1] == "<nil>" {
		t.Errorf("identical sends should get distinct ids, got %v", okIDs)
	}
}

// inboxEvents points database.Redis at RELAY_TEST_REDIS_URL and subscribes to
// the tenant's inbox channel, the way an open inbox does.
func inboxEvents(t *testing.T, tenantID string) <-chan *redis.Message {
	t.Helper()
	url := os.Getenv("RELAY_TEST_REDIS_URL")
	if url == "" {
		t.Skip("RELAY_TEST_REDIS_URL not set")
	}
	opts, err := redis.ParseURL(url)
	if err != nil {
		t.Fatalf("redis url: %v", err)
	}
	client := redis.NewClient(opts)
	prev := database.Redis
	database.Redis = client
	sub := client.Subscribe(database.Ctx, "ws_broadcast_"+tenantID)
	// Receive waits for the subscription to be confirmed, so no event
	// published after this returns can be missed.
	if _, err := sub.Receive(database.Ctx); err != nil {
		t.Fatalf("subscribe: %v", err)
	}
	t.Cleanup(func() {
		sub.Close()
		database.Redis = prev
		client.Close()
	})
	return sub.Channel()
}

// An operator reply's echo is dropped as a duplicate, so AnnounceOutbound is
// what moves the chat up the list and tells the other open inboxes.
func TestAnnounceOutbound(t *testing.T) {
	schema, convID, _, _ := echoTestDB(t)
	tenantID := fmt.Sprintf("announce-test-%d", time.Now().UnixNano())
	events := inboxEvents(t, tenantID)

	// The chat last moved an hour ago, on the customer's message.
	if _, err := database.DB.Exec(
		`UPDATE `+schema+`.conversations SET last_message='halo kak', last_message_at=NOW() - INTERVAL '1 hour' WHERE id=$1`,
		convID); err != nil {
		t.Fatal(err)
	}

	send := func(m OutboundMessage) string {
		t.Helper()
		id, err := RecordOutbound(schema, m)
		if err != nil {
			t.Fatalf("RecordOutbound: %v", err)
		}
		if err := AnnounceOutbound(tenantID, schema, id, m); err != nil {
			t.Fatalf("AnnounceOutbound: %v", err)
		}
		return id
	}
	conversation := func() (last string, fresh bool) {
		t.Helper()
		if err := database.DB.QueryRow(
			`SELECT COALESCE(last_message, ''), last_message_at > NOW() - INTERVAL '1 minute' FROM `+schema+`.conversations WHERE id=$1`,
			convID).Scan(&last, &fresh); err != nil {
			t.Fatalf("conversation: %v", err)
		}
		return last, fresh
	}
	next := func() map[string]interface{} {
		t.Helper()
		select {
		case msg := <-events:
			var ev map[string]interface{}
			if err := json.Unmarshal([]byte(msg.Payload), &ev); err != nil {
				t.Fatalf("event payload: %v", err)
			}
			return ev
		case <-time.After(3 * time.Second):
			t.Fatal("no new_message event published")
			return nil
		}
	}

	tes := send(OutboundMessage{ConversationID: convID, ExternalID: "W1", Content: "tes"})
	if last, fresh := conversation(); last != "tes" || !fresh {
		t.Errorf("conversation should move to the reply, got last_message=%q fresh=%v", last, fresh)
	}
	ev := next()
	for k, want := range map[string]string{
		"type": "new_message", "tenant_id": tenantID, "conversation_id": convID,
		"message_id": tes, "direction": "OUTBOUND", "msg_type": "TEXT", "content": "tes",
	} {
		if got, _ := ev[k].(string); got != want {
			t.Errorf("text event %s = %q, want %q", k, got, want)
		}
	}

	// A photo without a caption: the list says Photo, the bubble has no text.
	photo := send(OutboundMessage{ConversationID: convID, ExternalID: "W2", MsgType: "IMAGE", MediaURL: "/uploads/1.jpg"})
	if last, _ := conversation(); last != "[image]" {
		t.Errorf("photo preview = %q, want [image]", last)
	}
	ev = next()
	for k, want := range map[string]string{
		"message_id": photo, "msg_type": "IMAGE", "media_url": "/uploads/1.jpg", "content": "",
	} {
		if got, _ := ev[k].(string); got != want {
			t.Errorf("photo event %s = %q, want %q", k, got, want)
		}
	}
}
