package broker

import (
	"log"
	"time"

	"github.com/bimamaulanaaa/WHY/backend/internal/database"
)

type HistoricalMessage struct {
	ExternalID string
	Direction  string
	Content    string
	Timestamp  time.Time
	MsgType    string
	MediaURL   string
}

// InsertHistoricalSync bulk inserts historical chats and messages from GoWA
func InsertHistoricalSync(tenantID, channelID, contactID, contactName, contactAvatar string, msgs []HistoricalMessage) error {
	if len(msgs) == 0 {
		return nil
	}

	schema := database.FormatTenantSchema(tenantID)
	
	// Since history contains older messages, we find the newest one to be the conversation's last_message
	var newest HistoricalMessage
	for _, m := range msgs {
		if newest.Timestamp.IsZero() || m.Timestamp.After(newest.Timestamp) {
			newest = m
		}
	}

	tx, err := database.DB.Beginx()
	if err != nil {
		log.Printf("Failed to begin tx for history sync: %v", err)
		return err
	}
	defer tx.Rollback()

	// 1. Upsert Conversation (Do not overwrite last_message if it's already newer)
	var convID string
	queryConv := `
		INSERT INTO ` + schema + `.conversations 
		(external_id, channel_id, contact_id, contact_name, contact_phone, contact_avatar, last_message, last_message_at, unread_count)
		VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 0)
		ON CONFLICT (external_id, channel_id) 
		DO UPDATE SET 
			contact_name = CASE WHEN ` + schema + `.conversations.is_name_manual = true THEN ` + schema + `.conversations.contact_name ELSE EXCLUDED.contact_name END,
			contact_phone = EXCLUDED.contact_phone,
			contact_avatar = EXCLUDED.contact_avatar
		RETURNING id
	`
	err = tx.QueryRow(queryConv, contactID, channelID, contactID, contactName, contactID, contactAvatar, newest.Content, newest.Timestamp).Scan(&convID)
	if err != nil {
		log.Printf("Failed to upsert historical conv for %s: %v", contactID, err)
		return err
	}

	// Only update last_message if the historical message is NEWER than what's currently in DB
	tx.Exec(`
		UPDATE `+schema+`.conversations 
		SET last_message=$1, last_message_at=$2
		WHERE id=$3 AND (last_message_at IS NULL OR last_message_at < $2)
	`, newest.Content, newest.Timestamp, convID)

	// 2. Insert Messages (ignore duplicates)
	for _, m := range msgs {
		var exists bool
		err := tx.QueryRow(`SELECT EXISTS(SELECT 1 FROM `+schema+`.messages WHERE external_id=$1 AND conversation_id=$2)`, m.ExternalID, convID).Scan(&exists)
		if err == nil && !exists {
			queryMsg := `
				INSERT INTO ` + schema + `.messages
				(conversation_id, external_id, direction, msg_type, content, media_url, timestamp)
				VALUES ($1, $2, $3, $4, $5, $6, $7)
			`
			tx.Exec(queryMsg, convID, m.ExternalID, m.Direction, m.MsgType, m.Content, m.MediaURL, m.Timestamp)
		}
	}

	if err := tx.Commit(); err != nil {
		log.Printf("Failed to commit history sync: %v", err)
		return err
	}
	return nil
}
