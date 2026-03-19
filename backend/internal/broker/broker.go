package broker

import (
	"encoding/json"
	"fmt"
	"log"

	"github.com/satuchat/backend/internal/database"
)

type UnifiedMessage struct {
	ChannelType string `json:"channel_type"`
	ExternalID  string `json:"external_id"`
	Direction   string `json:"direction"`
	SenderID    string `json:"sender_id"`
	SenderName  string `json:"sender_name"`
	ContentType string `json:"content_type"`
	Content     string `json:"content"`
	MediaURL    string `json:"media_url"`
	// TenantID is optional — supplied when known (e.g. via device_id mapping)
	TenantID  string `json:"tenant_id"`
	DeviceID  string `json:"device_id"`
}

// EnsureChannel upserts a channel record and returns (channelID, tenantID, error)
func EnsureChannel(tenantID, channelType, deviceID string) (string, error) {
	if tenantID == "" {
		return "", fmt.Errorf("tenantID required")
	}
	name := channelType + " (" + deviceID + ")"
	var channelID string
	err := database.DB.QueryRow(`
		INSERT INTO public.channels (tenant_id, name, type, status, config)
		VALUES ($1, $2, $3, 'CONNECTED', $4)
		ON CONFLICT (tenant_id, type) DO UPDATE
		  SET status = 'CONNECTED',
		      config = EXCLUDED.config,
		      updated_at = CURRENT_TIMESTAMP
		RETURNING id
	`, tenantID, name, channelType, fmt.Sprintf(`{"device_id":"%s"}`, deviceID)).Scan(&channelID)
	if err != nil {
		// Fallback: fetch existing
		err2 := database.DB.QueryRow(`
			SELECT id FROM public.channels WHERE tenant_id=$1 AND type=$2 LIMIT 1
		`, tenantID, channelType).Scan(&channelID)
		if err2 != nil {
			return "", err2
		}
	}
	return channelID, nil
}

// DisconnectChannel marks a channel as DISCONNECTED
func DisconnectChannel(tenantID, channelType string) {
	_, _ = database.DB.Exec(`
		UPDATE public.channels SET status='DISCONNECTED' WHERE tenant_id=$1 AND type=$2
	`, tenantID, channelType)
}

// ProcessInboundMessage normalizes incoming webhook data and saves it
func ProcessInboundMessage(msg UnifiedMessage) error {
	var channel struct {
		ID       string `db:"id"`
		TenantID string `db:"tenant_id"`
	}

	if msg.TenantID != "" && msg.DeviceID != "" {
		// Direct route: we know the tenant
		chanID, err := EnsureChannel(msg.TenantID, msg.ChannelType, msg.DeviceID)
		if err != nil {
			log.Printf("EnsureChannel error: %v", err)
			return err
		}
		channel.ID = chanID
		channel.TenantID = msg.TenantID
	} else if msg.DeviceID != "" {
		// Route by device ID inside JSON config (Useful for WA Official / IG multi-tenant)
		err := database.DB.Get(&channel, `
			SELECT id, tenant_id FROM public.channels 
			WHERE type=$1 AND config->>'device_id' = $2 AND status='CONNECTED' 
			LIMIT 1
		`, msg.ChannelType, msg.DeviceID)
		if err != nil {
			log.Printf("No connected channel found for %s and device_id %s: %v", msg.ChannelType, msg.DeviceID, err)
			return err
		}
	} else {
		// Fallback: find connected channel by type (Single-tenant default)
		err := database.DB.Get(&channel, `
			SELECT id, tenant_id FROM public.channels 
			WHERE type=$1 AND status='CONNECTED' 
			LIMIT 1
		`, msg.ChannelType)
		if err != nil {
			log.Printf("No connected channel found for %s: %v", msg.ChannelType, err)
			return err
		}
	}

	tenantSchema := database.FormatTenantSchema(channel.TenantID)

	tx, err := database.DB.Beginx()
	if err != nil {
		return err
	}
	defer tx.Rollback()

	// Upsert Conversation
	var convID string
	queryConv := `
		INSERT INTO ` + tenantSchema + `.conversations 
		(external_id, channel_id, contact_id, contact_name, last_message, last_message_at, unread_count)
		VALUES ($1, $2, $3, $4, $5, CURRENT_TIMESTAMP, 1)
		ON CONFLICT (external_id, channel_id) 
		DO UPDATE SET 
			last_message=$5, 
			last_message_at=CURRENT_TIMESTAMP, 
			unread_count=` + tenantSchema + `.conversations.unread_count + 1
		RETURNING id
	`
	err = tx.QueryRow(queryConv, msg.SenderID, channel.ID, msg.SenderID, msg.SenderName, msg.Content).Scan(&convID)
	if err != nil {
		log.Printf("Failed to upsert conv: %v", err)
		return err
	}

	// Insert Message
	queryMsg := `
		INSERT INTO ` + tenantSchema + `.messages
		(conversation_id, external_id, direction, msg_type, content, media_url, timestamp)
		VALUES ($1, $2, $3, $4, $5, $6, CURRENT_TIMESTAMP)
		RETURNING id
	`
	var msgID string
	err = tx.QueryRow(queryMsg, convID, msg.ExternalID, msg.Direction, msg.ContentType, msg.Content, msg.MediaURL).Scan(&msgID)
	if err != nil {
		log.Printf("Failed to insert msg: %v", err)
		return err
	}

	if err := tx.Commit(); err != nil {
		return err
	}

	// Publish to Redis for WebSocket distribution
	payload, _ := json.Marshal(map[string]interface{}{
		"type":            "new_message",
		"tenant_id":       channel.TenantID,
		"conversation_id": convID,
		"message_id":      msgID,
		"sender_name":     msg.SenderName,
		"content":         msg.Content,
	})
	database.Redis.Publish(database.Ctx, "ws_broadcast_"+channel.TenantID, string(payload))
	return nil
}
