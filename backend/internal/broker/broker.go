package broker

import (
	"encoding/json"
	"fmt"
	"log"

	"github.com/bimamaulanaaa/WHY/backend/internal/database"
	"github.com/bimamaulanaaa/WHY/backend/internal/llm"
)

var SendOutboundWA func(phone string, text string, mediaURL string, deviceID string) error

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

// EnsureChannel upserts a channel record and returns channelID
func EnsureChannel(tenantID, channelType, deviceID string) (string, error) {
	if tenantID == "" {
		return "", fmt.Errorf("tenantID required")
	}

	name := channelType + " (" + deviceID + ")"
	var channelID string

	// Check if exists by device_id
	err := database.DB.QueryRow(`
		SELECT id FROM public.channels 
		WHERE tenant_id=$1 AND type=$2 AND config->>'device_id'=$3
		LIMIT 1
	`, tenantID, channelType, deviceID).Scan(&channelID)

	if err == nil && channelID != "" {
		// Update existing
		_, _ = database.DB.Exec(`
			UPDATE public.channels SET status='CONNECTED' WHERE id=$1
		`, channelID)
		return channelID, nil
	}

	// Not found, Insert
	err = database.DB.QueryRow(`
		INSERT INTO public.channels (tenant_id, name, type, status, config)
		VALUES ($1, $2, $3, 'CONNECTED', $4)
		RETURNING id
	`, tenantID, name, channelType, fmt.Sprintf(`{"device_id":"%s"}`, deviceID)).Scan(&channelID)

	if err != nil {
		return "", err
	}
	return channelID, nil
}

// DisconnectChannel marks a channel as DISCONNECTED
func DisconnectChannel(tenantID, channelType, deviceID string) {
	_, _ = database.DB.Exec(`
		UPDATE public.channels SET status='DISCONNECTED' WHERE tenant_id=$1 AND type=$2 AND config->>'device_id'=$3
	`, tenantID, channelType, deviceID)
}

func ProcessInboundMessage(msg UnifiedMessage) error {
	var channel struct {
		ID        string  `db:"id"`
		TenantID  string  `db:"tenant_id"`
		AIAgentID *string `db:"ai_agent_id"`
		Type      string  `db:"type"`
	}

	if msg.TenantID != "" && msg.DeviceID != "" {
		// Direct route: we know the tenant
		chanID, err := EnsureChannel(msg.TenantID, msg.ChannelType, msg.DeviceID)
		if err != nil {
			log.Printf("EnsureChannel error: %v", err)
			return err
		}
		// Retrieve full details since EnsureChannel only returned id
		err = database.DB.Get(&channel, "SELECT id, tenant_id, ai_agent_id, type FROM public.channels WHERE id=$1", chanID)
		if err != nil {
			return err
		}
	} else if msg.DeviceID != "" {
		// Route by device ID inside JSON config or phone number
		err := database.DB.Get(&channel, `
			SELECT id, tenant_id, ai_agent_id, type FROM public.channels 
			WHERE type=$1 AND (config->>'device_id' = $2 OR config->>'phone' = $2) AND status='CONNECTED' 
			LIMIT 1
		`, msg.ChannelType, msg.DeviceID)
		if err != nil {
			log.Printf("No connected channel found for %s and device_id %s: %v", msg.ChannelType, msg.DeviceID, err)
			return err
		}
	} else {
		// Fallback: find connected channel by type (Single-tenant default)
		err := database.DB.Get(&channel, `
			SELECT id, tenant_id, ai_agent_id, type FROM public.channels 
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

	// Process AI Auto-Reply in background
	if channel.AIAgentID != nil && *channel.AIAgentID != "" {
		log.Printf("[Broker] Triggering AI Auto-Reply for tenant %s, conv %s, agent %s", channel.TenantID, convID, *channel.AIAgentID)
		go processAIAutoReply(channel.TenantID, convID, *channel.AIAgentID, msg.Content, channel.ID, msg.SenderID, channel.Type)
	}

	return nil
}

func processAIAutoReply(tenantID, convID, agentID, userMessage, channelID, customerPhone, channelType string) {
	tenantSchema := database.FormatTenantSchema(tenantID)

	// 1. Fetch Agent
	var agent struct {
		Name          string `db:"name"`
		SystemPrompt  string `db:"system_prompt"`
		KnowledgeBase string `db:"knowledge_base"`
		Status        bool   `db:"status"`
	}
	err := database.DB.Get(&agent, "SELECT name, system_prompt, knowledge_base, status FROM "+tenantSchema+".ai_agents WHERE id=$1", agentID)
	if err != nil {
		log.Printf("[AI:%s] Failed to fetch agent %s: %v", tenantID, agentID, err)
		return
	}
	if !agent.Status {
		log.Printf("[AI:%s] Agent %s is disabled", tenantID, agentID)
		return
	}

	// 2. Fetch Conversation Context (last 10 messages)
	type DBMessage struct {
		Direction string `db:"direction"`
		Content   string `db:"content"`
	}
	var dbMsgs []DBMessage
	err = database.DB.Select(&dbMsgs, "SELECT direction, content FROM "+tenantSchema+".messages WHERE conversation_id=$1 ORDER BY timestamp DESC LIMIT 10", convID)
	if err != nil {
		log.Printf("[AI:%s] Failed to fetch context for conv %s: %v", tenantID, convID, err)
		return
	}
	log.Printf("[AI:%s] Context fetched: %d messages", tenantID, len(dbMsgs))

	var llmMessages []llm.Message
	for i := len(dbMsgs) - 1; i >= 0; i-- {
		role := "user"
		if dbMsgs[i].Direction == "OUTBOUND" {
			role = "assistant"
		}
		llmMessages = append(llmMessages, llm.Message{Role: role, Content: dbMsgs[i].Content})
	}

	// 3. Inference
	llmClient := llm.NewClient()
	replyContent, err := llmClient.GenerateReply(agent.SystemPrompt, agent.KnowledgeBase, llmMessages)
	if err != nil {
		log.Printf("LLM Error: %v", err)
		return
	}

	// 4. Low Confidence Fallback
	if replyContent == "LOW_CONFIDENCE_FALLBACK" {
		return
	}

	// 5. Send Auto-Reply
	if channelType == "WHATSAPP_UNOFFICIAL" && SendOutboundWA != nil {
		log.Printf("[AI:%s] Sending auto-reply to %s via WA", tenantID, customerPhone)
		err = SendOutboundWA(customerPhone, replyContent, "", "tenant-"+tenantID)
		if err == nil {
			database.DB.Exec(`INSERT INTO `+tenantSchema+`.messages (conversation_id, direction, content, timestamp) VALUES ($1, 'OUTBOUND', $2, CURRENT_TIMESTAMP)`, convID, replyContent)
			database.DB.Exec(`UPDATE `+tenantSchema+`.conversations SET last_message=$1, last_message_at=CURRENT_TIMESTAMP WHERE id=$2`, replyContent, convID)

			payload, _ := json.Marshal(map[string]interface{}{
				"type":            "new_message",
				"tenant_id":       tenantID,
				"conversation_id": convID,
				"sender_name":     agent.Name,
				"content":         replyContent,
			})
			database.Redis.Publish(database.Ctx, "ws_broadcast_"+tenantID, string(payload))
			log.Printf("[AI:%s] Auto-reply sent and saved for conv %s", tenantID, convID)
		} else {
			log.Printf("[AI:%s] Failed to send auto-reply to %s: %v", tenantID, customerPhone, err)
		}
	} else {
		log.Printf("[AI:%s] Auto-reply skipped: channelType=%s, SendOutboundWA=%v", tenantID, channelType, SendOutboundWA != nil)
	}
}
