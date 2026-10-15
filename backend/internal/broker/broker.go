package broker

import (
	"bytes"
	"database/sql"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"log"
	"net/http"
	neturl "net/url"
	"os"
	"regexp"
	"strings"
	"time"

	"github.com/bimamaulanaaa/WHY/backend/internal/database"
	"github.com/bimamaulanaaa/WHY/backend/internal/integrations"
	"github.com/bimamaulanaaa/WHY/backend/internal/knowledge"
	"github.com/bimamaulanaaa/WHY/backend/internal/llm"
	"github.com/bimamaulanaaa/WHY/backend/internal/metrics"
	"github.com/lib/pq"
)

var tmplVarRe = regexp.MustCompile(`\{\{\s*([a-zA-Z0-9_\.]+)\s*\}\}`)

// substituteTemplate replaces {{name}} placeholders in s with values from vars,
// returning the resulting string and the set of keys that were consumed.
func substituteTemplate(s string, vars map[string]interface{}) (string, map[string]bool) {
	consumed := map[string]bool{}
	out := tmplVarRe.ReplaceAllStringFunc(s, func(match string) string {
		sub := tmplVarRe.FindStringSubmatch(match)
		if len(sub) < 2 {
			return match
		}
		key := sub[1]
		if v, ok := vars[key]; ok {
			consumed[key] = true
			return fmt.Sprintf("%v", v)
		}
		return ""
	})
	return out, consumed
}

// SendOutboundWA sends through the WhatsApp gateway and returns the WhatsApp
// message id of the sent message ("" when the gateway reports none). Callers
// pass that id to RecordOutbound so the gateway's echo is not stored twice.
var SendOutboundWA func(phone string, text string, mediaURL string, deviceID string) (string, error)

type UnifiedMessage struct {
	ChannelType string `json:"channel_type"`
	ExternalID  string `json:"external_id"`
	Direction   string `json:"direction"`
	SenderID    string `json:"sender_id"`
	SenderName  string `json:"sender_name"`
	ContentType string `json:"content_type"`
	Content     string `json:"content"`
	MediaURL      string `json:"media_url"`
	ContactAvatar string `json:"contact_avatar"`
	// TenantID is optional — supplied when known (e.g. via device_id mapping)
	TenantID string `json:"tenant_id"`
	DeviceID string `json:"device_id"`
}

// EnsureChannel upserts a channel record and returns channelID
func EnsureChannel(tenantID, channelType, deviceID, displayName string) (string, error) {
	if tenantID == "" {
		return "", fmt.Errorf("tenantID required")
	}

	if displayName == "" {
		displayName = "WhatsApp"
	}
	var channelID string

	// Check if exists by device_id
	err := database.DB.QueryRow(`
		SELECT id FROM public.channels 
		WHERE tenant_id=$1 AND type=$2 AND config->>'device_id'=$3
		LIMIT 1
	`, tenantID, channelType, deviceID).Scan(&channelID)

	if err == nil && channelID != "" {
		// Update existing — also update name if provided
		_, _ = database.DB.Exec(`
			UPDATE public.channels SET status='CONNECTED', name=$1 WHERE id=$2
		`, displayName, channelID)
		return channelID, nil
	}

	// Not found, Insert.
	// New channels start in test_mode with an empty allowed_numbers list so the
	// AI won't reply to anyone until the operator explicitly opts numbers in —
	// this is the guardrail against WhatsApp banning the newly-paired number.
	defaultConfig, _ := json.Marshal(map[string]interface{}{
		"device_id":       deviceID,
		"test_mode":       true,
		"allowed_numbers": []string{},
	})
	err = database.DB.QueryRow(`
		INSERT INTO public.channels (tenant_id, name, type, status, config)
		VALUES ($1, $2, $3, 'CONNECTED', $4)
		RETURNING id
	`, tenantID, displayName, channelType, string(defaultConfig)).Scan(&channelID)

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

// InboundOutcome is what ProcessInboundMessage did with a message that it
// returned no error for. The webhook counts it.
type InboundOutcome int

const (
	// InboundStored: a new message, now in the inbox.
	InboundStored InboundOutcome = iota + 1
	// InboundDuplicate: already stored. GoWA delivered the webhook twice, or
	// it is the echo of a message Relay sent itself.
	InboundDuplicate
	// InboundIgnored: dropped on purpose (the sender is on the channel's
	// excluded list).
	InboundIgnored
)

func ProcessInboundMessage(msg UnifiedMessage) (InboundOutcome, error) {
	var channel struct {
		ID                string  `db:"id"`
		TenantID          string  `db:"tenant_id"`
		AIAgentID         *string `db:"ai_agent_id"`
		Type              string  `db:"type"`
		Config            []byte  `db:"config"`
		OrchestrationMode bool    `db:"orchestration_mode"`
	}

	if msg.TenantID != "" && msg.DeviceID != "" {
		// Direct route: we know the tenant
		chanID, err := EnsureChannel(msg.TenantID, msg.ChannelType, msg.DeviceID, "")
		if err != nil {
			log.Printf("EnsureChannel error: %v", err)
			return 0, err
		}
		// Retrieve full details since EnsureChannel only returned id
		err = database.DB.Get(&channel, "SELECT id, tenant_id, ai_agent_id, type, config, orchestration_mode FROM public.channels WHERE id=$1", chanID)
		if err != nil {
			return 0, err
		}
	} else if msg.DeviceID != "" {
		// Route by exact device ID first (High precision)
		err := database.DB.Get(&channel, `
			SELECT id, tenant_id, ai_agent_id, type, config, orchestration_mode FROM public.channels 
			WHERE type=$1 AND config->>'device_id' = $2 AND status='CONNECTED' 
			LIMIT 1
		`, msg.ChannelType, msg.DeviceID)
		
		if err != nil {
			// Fallback: Route by phone number (Lower precision)
			log.Printf("[Broker] No direct device_id match for %s, trying phone fallback...", msg.DeviceID)
			err = database.DB.Get(&channel, `
				SELECT id, tenant_id, ai_agent_id, type, config, orchestration_mode FROM public.channels 
				WHERE type=$1 AND config->>'phone' = $2 AND status='CONNECTED' 
				LIMIT 1
			`, msg.ChannelType, msg.DeviceID)
		}

		if err != nil {
			log.Printf("[Broker] CRITICAL: No connected channel found for %s with identifier %s: %v", msg.ChannelType, msg.DeviceID, err)
			return 0, err
		}
		log.Printf("[Broker] Routed message from device %s to tenant %s", msg.DeviceID, channel.TenantID)
	} else {
		// Fallback: find connected channel by type (Single-tenant default)
		err := database.DB.Get(&channel, `
			SELECT id, tenant_id, ai_agent_id, type, config, orchestration_mode FROM public.channels 
			WHERE type=$1 AND status='CONNECTED' 
			LIMIT 1
		`, msg.ChannelType)
		if err != nil {
			log.Printf("No connected channel found for %s: %v", msg.ChannelType, err)
			return 0, err
		}
	}

	// EXCLUDE LIST CHECK
	if len(channel.Config) > 0 {
		var cfg map[string]interface{}
		if err := json.Unmarshal(channel.Config, &cfg); err == nil {
			if exList, ok := cfg["excluded_numbers"].([]interface{}); ok {
				for _, num := range exList {
					if fmt.Sprintf("%v", num) == msg.SenderID {
						log.Printf("[Broker] Ignoring message from excluded number %s", msg.SenderID)
						return InboundIgnored, nil
					}
				}
			}
		}
	}


	tenantSchema := database.FormatTenantSchema(channel.TenantID)

	tx, err := database.DB.Beginx()
	if err != nil {
		return 0, err
	}
	defer tx.Rollback()

	// A from-me message may be the gateway echoing a message Relay sent. When
	// it matches Relay's row, that row already holds the message, and the code
	// that sent it bumps the conversation and tells the inbox itself (the AI
	// and image replies inline, inbox replies through AnnounceOutbound): stop
	// here so the echo adds no row and no second new_message event.
	claimed, err := claimRelayEcho(tx, tenantSchema, channel.ID, msg)
	if errors.Is(err, errAlreadyStored) {
		return InboundDuplicate, nil
	}
	if err != nil {
		log.Printf("Failed to match outbound echo: %v", err)
		return 0, err
	}
	if claimed {
		if err := tx.Commit(); err != nil {
			return 0, err
		}
		return InboundDuplicate, nil
	}

	// Upsert Conversation
	var convID string
	queryConv := `
		INSERT INTO ` + tenantSchema + `.conversations 
		(external_id, channel_id, contact_id, contact_name, contact_phone, contact_avatar, last_message, last_message_at, unread_count)
		VALUES ($1, $2, $3, $4, $3, $5, $6, CURRENT_TIMESTAMP, CASE WHEN $7 = 'OUTBOUND' THEN 0 ELSE 1 END)
		ON CONFLICT (external_id, channel_id) 
		DO UPDATE SET 
			contact_name = CASE WHEN ` + tenantSchema + `.conversations.is_name_manual = true THEN ` + tenantSchema + `.conversations.contact_name ELSE EXCLUDED.contact_name END,
			contact_phone = EXCLUDED.contact_phone,
			contact_avatar = CASE WHEN EXCLUDED.contact_avatar <> '' THEN EXCLUDED.contact_avatar ELSE ` + tenantSchema + `.conversations.contact_avatar END,
			last_message=$6, 
			last_message_at=CURRENT_TIMESTAMP, 
			unread_count=CASE WHEN $7 = 'OUTBOUND' THEN ` + tenantSchema + `.conversations.unread_count ELSE ` + tenantSchema + `.conversations.unread_count + 1 END
		RETURNING id
	`
	err = tx.QueryRow(queryConv, msg.SenderID, channel.ID, msg.SenderID, msg.SenderName, msg.ContactAvatar, msg.Content, msg.Direction).Scan(&convID)
	if err != nil {
		log.Printf("Failed to upsert conv: %v", err)
		return 0, err
	}

	// Insert Message
	queryMsg := `
		INSERT INTO ` + tenantSchema + `.messages
		(conversation_id, external_id, direction, msg_type, content, media_url, timestamp)
		VALUES ($1, $2, $3, $4, $5, $6, CURRENT_TIMESTAMP)
		ON CONFLICT (conversation_id, external_id) DO NOTHING
		RETURNING id
	`
	var msgID string
	err = tx.QueryRow(queryMsg, convID, msg.ExternalID, msg.Direction, msg.ContentType, msg.Content, msg.MediaURL).Scan(&msgID)
	if errors.Is(err, sql.ErrNoRows) {
		// ON CONFLICT DO NOTHING returned no row: this WhatsApp id is already
		// stored. GoWA delivers some webhooks more than once, and the echo of
		// a send whose id Relay recorded lands here too, where the code that
		// sent it bumps the conversation and tells the inbox. Not an
		// error, and returning without commit rolls back the conversation
		// bump above so the duplicate neither raises unread_count nor
		// re-notifies the inbox.
		return InboundDuplicate, nil
	}
	if err != nil {
		log.Printf("Failed to insert msg: %v", err)
		return 0, err
	}

	if err := tx.Commit(); err != nil {
		return 0, err
	}

	// Counted once the row is committed, so a redelivered webhook or an echo
	// (both returned above) is never counted twice.
	countStoredMessage(msg)

	// Publish to Redis for WebSocket distribution. msg_type and media_url ride
	// along so the inbox renders a photo as a photo before the next refetch,
	// the same as Relay's own outbound events do.
	payload, _ := json.Marshal(map[string]interface{}{
		"type":            "new_message",
		"tenant_id":       channel.TenantID,
		"conversation_id": convID,
		"message_id":      msgID,
		"sender_name":     msg.SenderName,
		"content":         msg.Content,
		"direction":       msg.Direction,
		"msg_type":        msg.ContentType,
		"media_url":       msg.MediaURL,
		"avatar":          msg.ContactAvatar,
	})
	database.Redis.Publish(database.Ctx, "ws_broadcast_"+channel.TenantID, string(payload))

	// Test-mode allowlist check. During onboarding the channel is set to
	// test_mode=true with a small list of allowed_numbers (the user's
	// personal phone, etc) so the AI can be exercised safely without
	// replying to every random contact. The message is still stored, but
	// the AI is not triggered for non-allowlisted senders.
	aiAllowed := true
	if len(channel.Config) > 0 {
		var cfg map[string]interface{}
		if err := json.Unmarshal(channel.Config, &cfg); err == nil {
			if testMode, _ := cfg["test_mode"].(bool); testMode {
				allowed := false
				if list, ok := cfg["allowed_numbers"].([]interface{}); ok {
					for _, n := range list {
						if fmt.Sprintf("%v", n) == msg.SenderID {
							allowed = true
							break
						}
					}
				}
				if !allowed {
					log.Printf("[Broker] Test mode active; skipping AI for non-allowlisted sender %s", msg.SenderID)
					aiAllowed = false
				}
			}
		}
	}

	// Schedule AI Auto-Reply (debounced per conversation so rapid-fire user
	// messages collapse into a single LLM call). The actual user text used
	// for RAG/trigger is rebuilt from DB at fire time, so it captures every
	// inbound message that arrived during the wait window.
	// Plan quota: stop generating replies once the tenant has used the
	// conversations their plan includes. Checked here, before the debouncer, so
	// an over-quota workspace costs us no LLM calls at all.
	if msg.Direction == "INBOUND" && aiAllowed && aiQuotaExceeded(channel.TenantID) {
		aiAllowed = false
		// Counted only when a reply would otherwise have been scheduled. It is
		// per message, not per debounced run: the run never exists.
		if channel.OrchestrationMode || (channel.AIAgentID != nil && *channel.AIAgentID != "") {
			metrics.AIReply(metrics.ReplyQuotaExceeded, 0)
		}
	}

	if msg.Direction == "INBOUND" && aiAllowed {
		tenantID := channel.TenantID
		channelID := channel.ID
		channelType := channel.Type
		senderID := msg.SenderID

		if channel.OrchestrationMode {
			// Optional scoping: if config carries orchestration_agent_ids, the
			// router only picks among that subset. Empty/absent => all agents.
			allowedAgentIDs := parseOrchestrationAgentIDs(channel.Config)
			log.Printf("[Broker] Scheduling orchestrated reply for tenant %s, conv %s (debounce %s, scoped=%d agents)", tenantID, convID, aiDebounceDelay(), len(allowedAgentIDs))
			aiReplyDebouncer.Schedule(convID, aiDebounceDelay(), func() {
				// The reply clock starts after the debounce window: that wait
				// is deliberate, not the AI being slow.
				start := time.Now()
				userMessage := fetchInboundBatch(tenantID, convID)
				result := processOrchestration(tenantID, convID, userMessage, channelID, senderID, channelType, allowedAgentIDs)
				metrics.AIReply(result, time.Since(start))
			})
		} else if channel.AIAgentID != nil && *channel.AIAgentID != "" {
			agentID := *channel.AIAgentID
			log.Printf("[Broker] Scheduling AI auto-reply for tenant %s, conv %s, agent %s (debounce %s)", tenantID, convID, agentID, aiDebounceDelay())
			aiReplyDebouncer.Schedule(convID, aiDebounceDelay(), func() {
				start := time.Now()
				userMessage := fetchInboundBatch(tenantID, convID)
				result := processAIAutoReply(tenantID, convID, agentID, userMessage, channelID, senderID, channelType)
				metrics.AIReply(result, time.Since(start))
			})
		}
	}

	return InboundStored, nil
}

// processAIAutoReply runs one single-agent reply and returns how it ended,
// which the caller counts.
func processAIAutoReply(tenantID, convID, agentID, userMessage, channelID, customerPhone, channelType string) metrics.ReplyResult {
	tenantSchema := database.FormatTenantSchema(tenantID)

	// 1. Fetch Agent
	var agent struct {
		Name           string `db:"name"`
		SystemPrompt   string `db:"system_prompt"`
		KnowledgeBase  string `db:"knowledge_base"`
		Status         bool   `db:"status"`
	}
	err := database.DB.Get(&agent, "SELECT name, system_prompt, knowledge_base, status FROM "+tenantSchema+".ai_agents WHERE id=$1", agentID)
	if err != nil {
		log.Printf("[AI:%s] Failed to fetch agent %s: %v", tenantID, agentID, err)
		return metrics.ReplyFailed
	}
	if !agent.Status {
		log.Printf("[AI:%s] Agent %s is disabled", tenantID, agentID)
		return metrics.ReplyDropped
	}


	// 2. Fetch Conversation Context (last 10 messages)
	type DBMessage struct {
		Direction string `db:"direction"`
		Content   string `db:"content"`
		MsgType   string `db:"msg_type"`
		MediaURL  string `db:"media_url"`
	}
	var dbMsgs []DBMessage
	err = database.DB.Select(&dbMsgs, "SELECT direction, COALESCE(content,'') AS content, COALESCE(msg_type,'') AS msg_type, COALESCE(media_url,'') AS media_url FROM "+tenantSchema+".messages WHERE conversation_id=$1 ORDER BY timestamp DESC LIMIT 10", convID)
	if err != nil {
		log.Printf("[AI:%s] Failed to fetch context for conv %s: %v", tenantID, convID, err)
		return metrics.ReplyFailed
	}
	log.Printf("[AI:%s] Context fetched: %d messages", tenantID, len(dbMsgs))

	var llmMessages []llm.Message
	for i := len(dbMsgs) - 1; i >= 0; i-- {
		role := "user"
		content := dbMsgs[i].Content
		if dbMsgs[i].Direction == "OUTBOUND" {
			role = "assistant"
		} else {
			content = formatInboundForLLM(dbMsgs[i].MsgType, dbMsgs[i].Content, dbMsgs[i].MediaURL)
		}
		llmMessages = append(llmMessages, llm.Message{Role: role, Content: content})
	}

	// 2.2 RAG Retrieval Engine
	orKey := os.Getenv("OPENROUTER_API_KEY")
	if orKey != "" && userMessage != "" {
		emb, err := knowledge.GetOpenAIEmbedding(userMessage, orKey)
		if err == nil {
			var strVals []string
			for _, v := range emb {
				strVals = append(strVals, fmt.Sprintf("%f", v))
			}
			vectorStr := "[" + strings.Join(strVals, ",") + "]"

			ragQuery := `
				SELECT dc.content 
				FROM ` + tenantSchema + `.document_chunks dc
				JOIN ` + tenantSchema + `.documents d ON d.id = dc.document_id
				WHERE d.agent_id = $1
				ORDER BY dc.embedding <=> $2 
				LIMIT 4
			`
			var ragChunks []string
			err = database.DB.Select(&ragChunks, ragQuery, agentID, vectorStr)
			
			if err == nil && len(ragChunks) > 0 {
				agent.KnowledgeBase += "\n\n--- RELEVANT KNOWLEDGE BASE SECTIONS FOR CURRENT QUERY ---\n"
				for i, chunk := range ragChunks {
					agent.KnowledgeBase += fmt.Sprintf("\n[Section %d]:\n%s\n", i+1, chunk)
				}
			}
		}
	}

	// 2.5 Fetch Integrations (dynamic HTTP tools)
	type integrationRow struct {
		Type            string `db:"type"`
		Name            string `db:"name"`
		Credentials     []byte `db:"credentials"`
		Config          []byte `db:"config"`
		ToolName        string `db:"tool_name"`
		ToolDescription string `db:"tool_description"`
		ToolParameters  []byte `db:"tool_parameters"`
		Permissions     string `db:"permissions"`
	}
	var integrationRows []integrationRow
	_ = database.DB.Select(&integrationRows, "SELECT type, name, credentials, config, tool_name, tool_description, tool_parameters, permissions FROM "+tenantSchema+".ai_integrations WHERE agent_id=$1 AND status=true", agentID)

	var tools []llm.Tool
	integrationMap := make(map[string]integrationRow)
	for _, integ := range integrationRows {
		if integ.ToolName == "" {
			continue
		}
		var params interface{}
		if len(integ.ToolParameters) > 0 {
			_ = json.Unmarshal(integ.ToolParameters, &params)
		}
		if params == nil {
			params = map[string]interface{}{"type": "object", "properties": map[string]interface{}{}}
		}
		tools = append(tools, llm.Tool{
			Type: "function",
			Function: struct {
				Description string `json:"description"`
				Name        string `json:"name"`
				Parameters  any    `json:"parameters"`
			}{
				Description: integ.ToolDescription,
				Name:        integ.ToolName,
				Parameters:  params,
			},
		})
		integrationMap[integ.ToolName] = integ
	}

	// 2.6 Image knowledge — expose `send_image` tool when the agent has any
	// images uploaded. The LLM picks one by id based on caption matching.
	agentImages := loadAgentImages(tenantSchema, agentID)
	if len(agentImages) > 0 {
		tools = append(tools, buildSendImageTool(agentImages))
	}

	// 2.7 Always expose escalate_to_human so the agent can hand off cleanly
	// for order/account/refund questions or "talk to a human" requests.
	// This replaces the brittle LOW_CONFIDENCE_FALLBACK sentinel-string path
	// where the LLM frequently "improved" the sentinel into a friendly
	// "contact support@..." reply that never triggered the operator alert.
	tools = append(tools, buildEscalateTool())

	// 2.8 Resolve the WA device id once, up front, so the send_image tool can
	// fire mid-loop without re-querying. The final text reply at the end of
	// the loop uses the same value.
	var actualDeviceID string
	_ = database.DB.QueryRow("SELECT config->>'device_id' FROM public.channels WHERE id=$1", channelID).Scan(&actualDeviceID)
	if actualDeviceID == "" {
		actualDeviceID = "tenant-" + tenantID // fallback
	}

	// 3. Broadcast "typing" indicator
	typingPayload, _ := json.Marshal(map[string]interface{}{
		"type":            "typing",
		"tenant_id":       tenantID,
		"conversation_id": convID,
		"agent_name":      agent.Name,
	})
	database.Redis.Publish(database.Ctx, "ws_broadcast_"+tenantID, string(typingPayload))

	// 4. Inference
	llmClient := llm.NewClient()
	
	var finalReply string
	for i := 0; i < 5; i++ { // Allow up to 5 loops for tool handling
		replyMsg, err := llmClient.GenerateReply(agent.SystemPrompt, agent.KnowledgeBase, llmMessages, tools)
		// Checked before acting on the result, error included, so a dropped
		// run neither sends, escalates nor runs a tool.
		if replySuperseded(tenantID, convID) {
			return metrics.ReplyDropped
		}
		if err != nil {
			log.Printf("[AI:%s] LLM Error: %v", tenantID, err)
			escalateToHuman(tenantID, channelID, convID, customerPhone, channelType, metrics.EscalationLLMError, "Single Agent mode - LLM API failure")
			return metrics.ReplyEscalated
		}

		if len(replyMsg.ToolCalls) > 0 {
			log.Printf("[AI:%s] LLM requested %d tool call(s)", tenantID, len(replyMsg.ToolCalls))
			llmMessages = append(llmMessages, replyMsg)

			// OpenAI protocol: an assistant message carrying N tool_calls MUST
			// be followed by N tool messages keyed by tool_call_id. Skipping
			// any (e.g. only dispatching ToolCalls[0]) causes the next
			// /chat/completions call to fail with 400 invalid_request_error
			// — "tool_call_ids did not have response messages". Dispatch every
			// call in order, appending exactly one tool message per id.
			shouldReturn := false
			escalated, imageSent := false, false
			for _, tc := range replyMsg.ToolCalls {
				log.Printf("[AI:%s]   tool[%s]: %s(%s)", tenantID, tc.ID, tc.Function.Name, tc.Function.Arguments)

				var toolResult string
				switch {
				case tc.Function.Name == escalateToolName:
					// Fire escalation and flag for early return after the rest
					// of the tool messages are appended (otherwise the
					// in-memory llmMessages history is left dangling, but
					// since we never reuse it after return that's fine).
					reason := parseEscalateReason(tc.Function.Arguments)
					log.Printf("[AI:%s] escalate_to_human called for conv %s: %s", tenantID, convID, reason)
					escalateToHuman(tenantID, channelID, convID, customerPhone, channelType, metrics.EscalationTool, "Single Agent mode - "+reason)
					toolResult = `{"escalated": true}`
					shouldReturn = true
					escalated = true
				case tc.Function.Name == sendImageToolName:
					var sent bool
					toolResult, sent = executeSendImageTool(tenantID, tenantSchema, convID, agentID, agent.Name, customerPhone, actualDeviceID, tc.Function.Arguments)
					imageSent = imageSent || sent
					logToolCall(tenantSchema, convID, sendImageToolName, true)
					// The image already goes out with its own caption (the tool's
					// `text` arg). Returning here prevents the LLM's follow-up turn
					// from sending a near-identical "Here's the image..." text reply
					// as a duplicate message.
					shouldReturn = true
				default:
					if integ, ok := integrationMap[tc.Function.Name]; ok {
						// resolveOAuthCreds swaps auth_type:"google_oauth"
						// for a fresh bearer token from the tenant's Google
						// connection. Pass-through for any other auth type.
						resolvedCreds := resolveOAuthCreds(tenantID, integ.Credentials)
						toolResult = executeHTTPTool(integ.Config, resolvedCreds, tc.Function.Arguments)
						logToolCall(tenantSchema, convID, tc.Function.Name, true)
					} else {
						logToolCall(tenantSchema, convID, tc.Function.Name, false)
						toolResult = `{"error": "unknown tool"}`
					}
				}

				llmMessages = append(llmMessages, llm.Message{
					Role:       "tool",
					Content:    toolResult,
					ToolCallID: tc.ID,
					Name:       tc.Function.Name,
				})
			}

			if shouldReturn {
				// Escalation already notified the operator; suppress the AI's
				// follow-up text reply to the customer entirely.
				switch {
				case escalated:
					return metrics.ReplyEscalated
				case imageSent:
					return metrics.ReplySent
				default:
					// send_image was called but the image never went out.
					return metrics.ReplyFailed
				}
			}
			continue
		}

		finalReply = replyMsg.Content
		break
	}

	if finalReply == "" {
		log.Printf("[AI:%s] LLM returned empty final reply", tenantID)
		return metrics.ReplyFailed
	}

	// 4. Low Confidence Fallback
	if finalReply == "LOW_CONFIDENCE_FALLBACK" {
		log.Printf("[AI:%s] LLM returned LOW_CONFIDENCE_FALLBACK for conv %s, escalating to human", tenantID, convID)
		escalateToHuman(tenantID, channelID, convID, customerPhone, channelType, metrics.EscalationOther, "Single Agent mode - question outside knowledge base")
		return metrics.ReplyEscalated
	}

	// Convert once, before both the send and the insert, so the inbox shows
	// exactly what the customer received.
	finalReply = formatForWhatsApp(finalReply)
	if finalReply == "" {
		log.Printf("[AI:%s] Reply for conv %s was empty after WhatsApp formatting", tenantID, convID)
		return metrics.ReplyFailed
	}

	log.Printf("[AI:%s] LLM Reply Generated for conv %s: %s", tenantID, convID, finalReply)

	// 5. Send Auto-Reply
	if channelType == "WHATSAPP_UNOFFICIAL" && SendOutboundWA != nil {
		log.Printf("[AI:%s] Sending auto-reply to %s via WA (device: %s)", tenantID, customerPhone, actualDeviceID)
		waMessageID, err := SendOutboundWA(customerPhone, finalReply, "", actualDeviceID)
		if err == nil {
			// Stamp the AI agent's id on the OUTBOUND row so the dashboard can
			// tell AI replies apart from operator-typed ones when computing
			// the median AI response time.
			msgID, dbErr := RecordOutbound(tenantSchema, OutboundMessage{
				ConversationID: convID,
				ExternalID:     waMessageID,
				MsgType:        "TEXT",
				Content:        finalReply,
				AgentID:        agentID,
			})
			if dbErr != nil {
				log.Printf("[AI:%s] Failed to save auto-reply for conv %s: %v", tenantID, convID, dbErr)
			}
			database.DB.Exec(`UPDATE `+tenantSchema+`.conversations SET last_message=$1, last_message_at=CURRENT_TIMESTAMP WHERE id=$2`, finalReply, convID)

			// message_id lets the inbox drop this event if the gateway's echo
			// of the same message reached it first.
			payload, _ := json.Marshal(map[string]interface{}{
				"type":            "new_message",
				"tenant_id":       tenantID,
				"conversation_id": convID,
				"message_id":      msgID,
				"sender_name":     agent.Name,
				"content":         finalReply,
				"direction":       "OUTBOUND",
				"msg_type":        "TEXT",
			})
			database.Redis.Publish(database.Ctx, "ws_broadcast_"+tenantID, string(payload))
			log.Printf("[AI:%s] Auto-reply sent and saved for conv %s", tenantID, convID)
			return metrics.ReplySent
		}
		log.Printf("[AI:%s] Failed to send auto-reply to %s: %v", tenantID, customerPhone, err)
		return metrics.ReplyFailed
	}
	log.Printf("[AI:%s] Auto-reply skipped: channelType=%s, SendOutboundWA=%v", tenantID, channelType, SendOutboundWA != nil)
	return metrics.ReplyFailed
}

// =============================================================================
// AGENT ORCHESTRATION
// =============================================================================

type agentInfo struct {
	ID            string `db:"id"`
	Name          string `db:"name"`
	Description   string `db:"description"`
	SystemPrompt  string `db:"system_prompt"`
	KnowledgeBase string `db:"knowledge_base"`
}

// parseOrchestrationAgentIDs extracts the optional orchestration_agent_ids
// array from a channel's config JSONB. An empty/absent list means "orchestrate
// among all active agents" (backward compatible with pre-scoping channels).
func parseOrchestrationAgentIDs(config []byte) []string {
	if len(config) == 0 {
		return nil
	}
	var cfg map[string]interface{}
	if err := json.Unmarshal(config, &cfg); err != nil {
		return nil
	}
	raw, ok := cfg["orchestration_agent_ids"].([]interface{})
	if !ok {
		return nil
	}
	ids := make([]string, 0, len(raw))
	for _, v := range raw {
		if s, ok := v.(string); ok && s != "" {
			ids = append(ids, s)
		}
	}
	return ids
}

// processOrchestration runs one orchestrated reply (router, then the picked
// specialist) and returns how it ended, which the caller counts.
func processOrchestration(tenantID, convID, userMessage, channelID, customerPhone, channelType string, allowedAgentIDs []string) metrics.ReplyResult {
	tenantSchema := database.FormatTenantSchema(tenantID)

	// 1. Fetch active agents for this tenant. When the channel scopes
	// orchestration to a subset, filter to just those agent IDs.
	var agents []agentInfo
	var err error
	if len(allowedAgentIDs) > 0 {
		err = database.DB.Select(&agents, "SELECT id::text, name, COALESCE(description,'') as description, COALESCE(system_prompt,'') as system_prompt, COALESCE(knowledge_base,'') as knowledge_base FROM "+tenantSchema+".ai_agents WHERE status = true AND id::text = ANY($1)", pq.Array(allowedAgentIDs))
	} else {
		err = database.DB.Select(&agents, "SELECT id::text, name, COALESCE(description,'') as description, COALESCE(system_prompt,'') as system_prompt, COALESCE(knowledge_base,'') as knowledge_base FROM "+tenantSchema+".ai_agents WHERE status = true")
	}
	if err != nil || len(agents) == 0 {
		log.Printf("[Orchestrator:%s] No active agents found: %v", tenantID, err)
		return metrics.ReplyFailed
	}

	log.Printf("[Orchestrator:%s] Found %d active agents", tenantID, len(agents))

	// 2. Fetch conversation context
	type DBMessage struct {
		Direction string `db:"direction"`
		Content   string `db:"content"`
		MsgType   string `db:"msg_type"`
		MediaURL  string `db:"media_url"`
	}
	var dbMsgs []DBMessage
	database.DB.Select(&dbMsgs, "SELECT direction, COALESCE(content,'') AS content, COALESCE(msg_type,'') AS msg_type, COALESCE(media_url,'') AS media_url FROM "+tenantSchema+".messages WHERE conversation_id=$1 ORDER BY timestamp DESC LIMIT 10", convID)

	var conversationHistory []llm.Message
	for i := len(dbMsgs) - 1; i >= 0; i-- {
		role := "user"
		content := dbMsgs[i].Content
		if dbMsgs[i].Direction == "OUTBOUND" {
			role = "assistant"
		} else {
			content = formatInboundForLLM(dbMsgs[i].MsgType, dbMsgs[i].Content, dbMsgs[i].MediaURL)
		}
		conversationHistory = append(conversationHistory, llm.Message{Role: role, Content: content})
	}

	// 3. Build router prompt automatically from agent names + descriptions
	routerPrompt := buildRouterPrompt(agents)

	// 4. Call LLM to route the message
	llmClient := llm.NewClient()
	routerMessages := []llm.Message{
		{Role: "user", Content: userMessage},
	}

	routerReply, err := llmClient.GenerateReply(routerPrompt, "", routerMessages, nil, true)
	if replySuperseded(tenantID, convID) {
		return metrics.ReplyDropped
	}
	if err != nil {
		log.Printf("[Orchestrator:%s] Router LLM error: %v", tenantID, err)
		escalateToHuman(tenantID, channelID, convID, customerPhone, channelType, metrics.EscalationLLMError, "Orchestration mode - Router LLM API failure")
		return metrics.ReplyEscalated
	}

	targetAgentName := strings.TrimSpace(routerReply.Content)
	log.Printf("[Orchestrator:%s] Router selected agent: '%s'", tenantID, targetAgentName)

	// 5. Find the matching agent
	var targetAgent *agentInfo
	for i := range agents {
		if strings.EqualFold(agents[i].Name, targetAgentName) {
			targetAgent = &agents[i]
			break
		}
	}

	// Fuzzy match: if exact match fails, try contains
	if targetAgent == nil {
		for i := range agents {
			if strings.Contains(strings.ToLower(targetAgentName), strings.ToLower(agents[i].Name)) ||
				strings.Contains(strings.ToLower(agents[i].Name), strings.ToLower(targetAgentName)) {
				targetAgent = &agents[i]
				break
			}
		}
	}

	if targetAgent == nil {
		log.Printf("[Orchestrator:%s] No agent matched '%s', escalating to human", tenantID, targetAgentName)
		// Escalate: use the first agent as a general fallback
		targetAgent = &agents[0]
		log.Printf("[Orchestrator:%s] Falling back to first agent '%s'", tenantID, targetAgent.Name)
	}

	log.Printf("[Orchestrator:%s] Routing to agent '%s' (ID: %s)", tenantID, targetAgent.Name, targetAgent.ID)

	// 6. Execute the specialist agent with RAG + inter-agent tool.
	// Resolve the WA device id once so send_image (if the agent has images) can
	// fire mid-loop without re-querying the channels table.
	var orchDeviceID string
	_ = database.DB.QueryRow("SELECT config->>'device_id' FROM public.channels WHERE id=$1", channelID).Scan(&orchDeviceID)
	if orchDeviceID == "" {
		orchDeviceID = "tenant-" + tenantID
	}
	finalReply, stop := executeSpecialistAgent(tenantID, tenantSchema, targetAgent, agents, conversationHistory, userMessage, 0, convID, customerPhone, orchDeviceID)
	// The specialist returns "" when it stopped for this reason too, which
	// must not read as "could not answer" and escalate.
	if replySuperseded(tenantID, convID) {
		return metrics.ReplyDropped
	}

	if finalReply == imageSentSentinel {
		// The specialist already delivered an image (with caption) to the
		// customer; nothing more to send and no escalation needed.
		log.Printf("[Orchestrator:%s] Specialist answered with an image, reply already sent", tenantID)
		if !stop.imageSent {
			// send_image was called but the image never went out.
			return metrics.ReplyFailed
		}
		return metrics.ReplySent
	}

	if finalReply == "" || finalReply == "LOW_CONFIDENCE_FALLBACK" {
		log.Printf("[Orchestrator:%s] Specialist returned empty or fallback, escalating to human", tenantID)
		kind := stop.escalation
		if kind == "" {
			kind = metrics.EscalationOther
		}
		escalateToHuman(tenantID, channelID, convID, customerPhone, channelType, kind, "Orchestration mode - agent could not answer")
		return metrics.ReplyEscalated
	}

	// 7. Send the reply
	return sendOrchestrationReply(tenantID, tenantSchema, convID, channelID, customerPhone, channelType, targetAgent.ID, targetAgent.Name, finalReply)
}

// escalateToHuman sends a WhatsApp notification to the configured fallback
// number. kind is the reason as a metric label; reason is the operator-facing
// text.
func escalateToHuman(tenantID, channelID, convID, customerPhone, channelType string, kind metrics.EscalationReason, reason string) {
	// Always record the escalation up front — even when SendOutboundWA is
	// nil or no fallback_number is configured we still want the dashboard
	// to see that the AI gave up on this conversation. Otherwise the
	// AI-handling-rate panel paints a falsely rosy picture.
	logEscalation(database.FormatTenantSchema(tenantID), convID, "", reason)
	metrics.AIEscalation(kind)

	if channelType != "WHATSAPP_UNOFFICIAL" || SendOutboundWA == nil {
		log.Printf("[Escalation:%s] Cannot escalate: channelType=%s", tenantID, channelType)
		return
	}

	// Get the fallback number from channel config
	var configBytes []byte
	_ = database.DB.QueryRow("SELECT config FROM public.channels WHERE id=$1", channelID).Scan(&configBytes)

	var cfg map[string]interface{}
	var fallbackNumber string
	if len(configBytes) > 0 {
		json.Unmarshal(configBytes, &cfg)
		if fn, ok := cfg["fallback_number"].(string); ok && fn != "" {
			fallbackNumber = fn
		}
	}

	if fallbackNumber == "" {
		log.Printf("[Escalation:%s] No fallback_number configured for channel %s, skipping human notification", tenantID, channelID)
		return
	}

	// Get device_id for sending
	var deviceID string
	_ = database.DB.QueryRow("SELECT config->>'device_id' FROM public.channels WHERE id=$1", channelID).Scan(&deviceID)
	if deviceID == "" {
		deviceID = "tenant-" + tenantID
	}

	// Send alert to the human operator
	alertMsg := fmt.Sprintf("🚨 *ESCALATION ALERT*\n\nA customer needs human assistance.\n\n📱 Customer: %s\n📋 Reason: %s\n💬 Conversation ID: %s\n\nPlease check the inbox and respond manually.", customerPhone, reason, convID)

	_, err := SendOutboundWA(fallbackNumber, alertMsg, "", deviceID)
	if err != nil {
		log.Printf("[Escalation:%s] Failed to notify fallback number %s: %v", tenantID, fallbackNumber, err)
	} else {
		metrics.MessageOutbound(metrics.SenderSystem)
		log.Printf("[Escalation:%s] ✅ Human operator notified at %s", tenantID, fallbackNumber)
	}
}

// resolveOAuthCreds swaps an `auth_type:"google_oauth"` credentials blob for a
// regular bearer one by looking up the tenant's connected Google account and
// refreshing the access token if it's near expiry. Anything else passes through
// unchanged. Failure is fail-closed: an empty bearer token reaches Google and
// surfaces as a 401 in the tool result instead of a silent stale token.
func resolveOAuthCreds(tenantID string, raw []byte) []byte {
	if len(raw) == 0 {
		return raw
	}
	var m map[string]interface{}
	if err := json.Unmarshal(raw, &m); err != nil {
		return raw
	}
	if t, _ := m["auth_type"].(string); t != "google_oauth" {
		return raw
	}
	token, err := integrations.GoogleAccessTokenForTenant(tenantID)
	if err != nil {
		log.Printf("[oauth/google] resolve for tenant %s failed: %v", tenantID, err)
		token = ""
	}
	resolved, _ := json.Marshal(map[string]string{
		"auth_type": "bearer",
		"token":     token,
	})
	return resolved
}

// executeHTTPTool builds and fires an HTTP request based on integration config.
// Config fields (all optional unless noted):
//
//	url            (required) full URL; may contain {{name}} placeholders
//	method         GET / POST / PUT / PATCH / DELETE (default GET)
//	query_params   { k: v } — static query params always appended (value may
//	               contain {{name}} placeholders)
//	headers        { k: v } — static request headers (values may contain
//	               {{name}} placeholders)
//	body_type      "none" | "json" | "form" | "raw"  (default depends on method)
//	body_template  raw body string with {{name}} placeholders (used when set
//	               and body_type=json or "")
//	body_fields    { k: v } — static body fields merged with LLM args when
//	               body_type is json or form
//	body_raw       raw body string (used when body_type=raw)
//	body_raw_content_type   content-type for raw body (default text/plain)
//	body_transform optional special encoder (e.g. "gmail_send")
//
// Credential auth types (`creds.auth_type`):
//
//	bearer    -> Authorization: Bearer <token>
//	api_key   -> custom header (header_name + header_value)
//	basic     -> HTTP Basic Auth (username + password)
//	query     -> credential appended as query param (param_name + param_value)
func executeHTTPTool(configBytes []byte, credsBytes []byte, llmArguments string) string {
	var config map[string]interface{}
	var creds map[string]interface{}
	_ = json.Unmarshal(configBytes, &config)
	_ = json.Unmarshal(credsBytes, &creds)

	url, _ := config["url"].(string)
	method, _ := config["method"].(string)
	if method == "" {
		method = "GET"
	}
	method = strings.ToUpper(method)
	if url == "" {
		return `{"error": "No URL configured for this tool"}`
	}

	// Parse LLM args (best-effort)
	args := map[string]interface{}{}
	if llmArguments != "" {
		_ = json.Unmarshal([]byte(llmArguments), &args)
	}

	// Substitute {{name}} placeholders inside the URL using LLM args.
	url, consumedByURL := substituteTemplate(url, args)

	// Strip args already used by URL templating so they don't leak into
	// the query string or JSON body.
	remainingArgs := map[string]interface{}{}
	for k, v := range args {
		if !consumedByURL[k] {
			remainingArgs[k] = v
		}
	}

	// ---- Determine body type (n8n-style: none/json/form/raw) ----
	bodyType, _ := config["body_type"].(string)
	bodyType = strings.ToLower(bodyType)
	bodyTransform, _ := config["body_transform"].(string)
	bodyTemplate, _ := config["body_template"].(string)
	hasBody := method == "POST" || method == "PUT" || method == "PATCH"
	if bodyType == "" {
		if hasBody {
			bodyType = "json"
		} else {
			bodyType = "none"
		}
	}
	if bodyType == "none" {
		hasBody = false
	}

	// Static body fields (config.body_fields) get merged with LLM args before
	// JSON/form encoding. LLM args win on key collision.
	mergedBodyFields := map[string]interface{}{}
	if fields, ok := config["body_fields"].(map[string]interface{}); ok {
		for k, v := range fields {
			if s, ok := v.(string); ok {
				rendered, _ := substituteTemplate(s, args)
				mergedBodyFields[k] = rendered
			} else {
				mergedBodyFields[k] = v
			}
		}
	}
	for k, v := range remainingArgs {
		mergedBodyFields[k] = v
	}

	// ---- Build body ----
	var reqBody io.Reader
	contentType := ""

	if hasBody {
		switch {
		case bodyTransform == "gmail_send":
			to := fmt.Sprintf("%v", remainingArgs["to"])
			subject := fmt.Sprintf("%v", remainingArgs["subject"])
			textBody := fmt.Sprintf("%v", remainingArgs["body"])
			rawMime := fmt.Sprintf("To: %s\r\nSubject: %s\r\nContent-Type: text/plain; charset=\"UTF-8\"\r\n\r\n%s", to, subject, textBody)
			encoded := base64.URLEncoding.EncodeToString([]byte(rawMime))
			payload, _ := json.Marshal(map[string]string{"raw": encoded})
			reqBody = bytes.NewReader(payload)
			contentType = "application/json"
		case bodyType == "raw":
			rawStr, _ := config["body_raw"].(string)
			rendered, _ := substituteTemplate(rawStr, args)
			reqBody = bytes.NewBufferString(rendered)
			if ct, ok := config["body_raw_content_type"].(string); ok && ct != "" {
				contentType = ct
			} else {
				contentType = "text/plain"
			}
		case bodyType == "form":
			form := neturl.Values{}
			for k, v := range mergedBodyFields {
				form.Set(k, fmt.Sprintf("%v", v))
			}
			reqBody = bytes.NewBufferString(form.Encode())
			contentType = "application/x-www-form-urlencoded"
		case bodyTemplate != "":
			rendered, _ := substituteTemplate(bodyTemplate, remainingArgs)
			reqBody = bytes.NewBufferString(rendered)
			contentType = "application/json"
		default: // json
			payload, _ := json.Marshal(mergedBodyFields)
			reqBody = bytes.NewReader(payload)
			contentType = "application/json"
		}
	}

	// ---- Assemble query string ----
	// 1. Static query_params from config (k-v with {{name}} substitution)
	// 2. LLM args (only for GET/DELETE/HEAD — for body-bearing methods they
	//    already went into the body via mergedBodyFields)
	// 3. Auth type "query" appends one more param at the very end.
	extraQuery := neturl.Values{}
	if qp, ok := config["query_params"].(map[string]interface{}); ok {
		for k, v := range qp {
			rendered, _ := substituteTemplate(fmt.Sprintf("%v", v), args)
			extraQuery.Set(k, rendered)
		}
	}
	if !hasBody {
		for k, v := range remainingArgs {
			extraQuery.Set(k, fmt.Sprintf("%v", v))
		}
	}
	if encoded := extraQuery.Encode(); encoded != "" {
		separator := "?"
		if strings.Contains(url, "?") {
			separator = "&"
		}
		url += separator + encoded
	}

	// Query-string auth runs last so it lands on the final URL regardless of
	// what precedes it.
	if authType, _ := creds["auth_type"].(string); authType == "query" {
		paramName, _ := creds["param_name"].(string)
		paramValue, _ := creds["param_value"].(string)
		if paramName != "" {
			separator := "?"
			if strings.Contains(url, "?") {
				separator = "&"
			}
			qa := neturl.Values{}
			qa.Set(paramName, paramValue)
			url += separator + qa.Encode()
		}
	}

	req, err := http.NewRequest(method, url, reqBody)
	if err != nil {
		return fmt.Sprintf(`{"error": "Failed to create request: %s"}`, err.Error())
	}

	if contentType != "" {
		req.Header.Set("Content-Type", contentType)
	}

	// Inject auth headers from credentials
	if authType, ok := creds["auth_type"].(string); ok {
		switch authType {
		case "bearer":
			if token, ok := creds["token"].(string); ok {
				req.Header.Set("Authorization", "Bearer "+token)
			}
		case "api_key":
			if headerName, ok := creds["header_name"].(string); ok {
				if headerValue, ok := creds["header_value"].(string); ok {
					req.Header.Set(headerName, headerValue)
				}
			}
		case "basic":
			if user, ok := creds["username"].(string); ok {
				if pass, ok := creds["password"].(string); ok {
					req.SetBasicAuth(user, pass)
				}
			}
		}
	}

	// Inject custom headers from config (with {{name}} substitution)
	if headers, ok := config["headers"].(map[string]interface{}); ok {
		for k, v := range headers {
			rendered, _ := substituteTemplate(fmt.Sprintf("%v", v), args)
			req.Header.Set(k, rendered)
		}
	}

	log.Printf("[HTTPTool] %s %s", method, url)

	client := &http.Client{Timeout: 15 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return fmt.Sprintf(`{"error": "HTTP request failed: %s"}`, err.Error())
	}
	defer resp.Body.Close()

	body, _ := io.ReadAll(resp.Body)

	// Truncate response to 2000 chars to avoid token overflow
	result := string(body)
	if len(result) > 2000 {
		result = result[:2000] + "... (truncated)"
	}

	log.Printf("[HTTPTool] Response %d: %s", resp.StatusCode, result[:min(len(result), 200)])

	return result
}

func buildRouterPrompt(agents []agentInfo) string {
	prompt := `You are an intelligent message router. Your ONLY job is to read the user's message and pick the best agent from the list below.

Available agents:
`
	for _, a := range agents {
		desc := a.Description
		if desc == "" {
			desc = "General purpose agent"
		}
		prompt += fmt.Sprintf("- %s: %s\n", a.Name, desc)
	}

	prompt += `
INSTRUCTIONS:
- You MUST reply with ONLY the agent name from the list above. Nothing else.
- You MUST ALWAYS pick one agent. NEVER refuse. NEVER say you cannot.
- NEVER reply with "LOW_CONFIDENCE_FALLBACK" or any other phrase.
- If unsure, pick the most general agent from the list.
- Output ONLY the agent name, exactly as written above. No quotes, no explanation.`

	return prompt
}

// imageSentSentinel is returned by executeSpecialistAgent when the specialist
// already delivered its answer as an image (with caption) via send_image, so
// the caller must NOT send a duplicate text reply nor treat it as a failure.
const imageSentSentinel = "__IMAGE_ALREADY_SENT__"

// specialistStop is what executeSpecialistAgent reports beside its reply, for
// the reply and escalation metrics only. The zero value means nothing to
// report: a normal reply, or "" for a run that was superseded or ran out of
// tool rounds.
type specialistStop struct {
	// escalation is set when the specialist gave up: it called
	// escalate_to_human, or every LLM provider failed.
	escalation metrics.EscalationReason
	// imageSent: send_image actually delivered the image. With the
	// imageSentSentinel reply but imageSent false, the send failed.
	imageSent bool
}

// executeSpecialistAgent runs one specialist's tool loop. When called at
// depth=0 (the agent the router picked), convID/customerPhone/deviceID are
// populated so the `send_image` tool can deliver to the actual customer.
// Recursive sub-calls (depth>0) pass empty strings — sub-agents answer back
// to the parent, not to the customer, so send_image is suppressed.
func executeSpecialistAgent(tenantID, tenantSchema string, agent *agentInfo, allAgents []agentInfo, conversationHistory []llm.Message, userMessage string, depth int, convID, customerPhone, deviceID string) (string, specialistStop) {
	log.Printf("[Orchestrator:%s] Executing specialist '%s' (depth: %d)", tenantID, agent.Name, depth)

	// RAG retrieval for this specific agent
	orKey := os.Getenv("OPENROUTER_API_KEY")
	kb := agent.KnowledgeBase
	if orKey != "" && userMessage != "" {
		emb, err := knowledge.GetOpenAIEmbedding(userMessage, orKey)
		if err == nil {
			var strVals []string
			for _, v := range emb {
				strVals = append(strVals, fmt.Sprintf("%f", v))
			}
			vectorStr := "[" + strings.Join(strVals, ",") + "]"

			ragQuery := `
				SELECT dc.content 
				FROM ` + tenantSchema + `.document_chunks dc
				JOIN ` + tenantSchema + `.documents d ON d.id = dc.document_id
				WHERE d.agent_id = $1
				ORDER BY dc.embedding <=> $2 
				LIMIT 4
			`
			var ragChunks []string
			err = database.DB.Select(&ragChunks, ragQuery, agent.ID, vectorStr)
			if err == nil && len(ragChunks) > 0 {
				kb += "\n\n--- RELEVANT KNOWLEDGE BASE SECTIONS ---\n"
				for i, chunk := range ragChunks {
					kb += fmt.Sprintf("\n[Section %d]:\n%s\n", i+1, chunk)
				}
			}
		}
	}

	// Build tools: add send_image + escalate_to_human when the specialist is
	// actually talking to a customer (depth == 0). Sub-agents at depth > 0
	// answer back to the parent specialist, not to the customer, so they
	// shouldn't have either tool.
	var tools []llm.Tool
	if customerPhone != "" {
		if imgs := loadAgentImages(tenantSchema, agent.ID); len(imgs) > 0 {
			tools = append(tools, buildSendImageTool(imgs))
		}
		tools = append(tools, buildEscalateTool())
	}

	// Build tools: add ask_other_agent if depth < 2
	if depth < 2 && len(allAgents) > 1 {
		// Build the enum of other agent names
		var otherNames []string
		for _, a := range allAgents {
			if a.ID != agent.ID {
				otherNames = append(otherNames, a.Name)
			}
		}
		if len(otherNames) > 0 {
			tools = append(tools, llm.Tool{
				Type: "function",
				Function: struct {
					Description string `json:"description"`
					Name        string `json:"name"`
					Parameters  any    `json:"parameters"`
				}{
					Description: "Ask another specialist agent a question when you need information outside your expertise. Available agents: " + strings.Join(otherNames, ", "),
					Name:        "ask_other_agent",
					Parameters: map[string]interface{}{
						"type": "object",
						"properties": map[string]interface{}{
							"agent_name": map[string]interface{}{
								"type":        "string",
								"description": "The name of the agent to ask",
							},
							"question": map[string]interface{}{
								"type":        "string",
								"description": "The question to ask the other agent",
							},
						},
						"required": []string{"agent_name", "question"},
					},
				},
			})
		}
	}

	// LLM Inference loop (max 3 iterations for tool handling)
	llmClient := llm.NewClient()
	messages := make([]llm.Message, len(conversationHistory))
	copy(messages, conversationHistory)


	var finalReply string
	for i := 0; i < 3; i++ {
		replyMsg, err := llmClient.GenerateReply(agent.SystemPrompt, kb, messages, tools)
		// Sub-agents run with convID "" and are never superseded themselves;
		// the specialist that asked them checks after its own next call.
		if convID != "" && replySuperseded(tenantID, convID) {
			return "", specialistStop{}
		}
		if err != nil {
			log.Printf("[Orchestrator:%s] LLM error for agent '%s': %v", tenantID, agent.Name, err)
			return "", specialistStop{escalation: metrics.EscalationLLMError}
		}

		// Handle tool calls. See processAIAutoReply for the protocol note: an
		// assistant message with N tool_calls MUST be followed by N tool
		// messages keyed by tool_call_id, else the next /chat/completions POST
		// returns 400.
		if len(replyMsg.ToolCalls) > 0 {
			log.Printf("[Orchestrator:%s] Agent '%s' requested %d tool call(s)", tenantID, agent.Name, len(replyMsg.ToolCalls))
			messages = append(messages, replyMsg)

			// Multi-tool-call protocol: append exactly one tool message per id.
			// Specialists in orchestration mode don't get HTTP integration
			// tools (those live in single-agent mode only), so no
			// resolveOAuthCreds wrapping here.
			escalated := false
			imageCalled, imageSent := false, false
			for _, tc := range replyMsg.ToolCalls {
				log.Printf("[Orchestrator:%s]   tool[%s]: %s", tenantID, tc.ID, tc.Function.Name)

				var toolResult string
				switch {
				case tc.Function.Name == escalateToolName:
					// Specialist escalation: bail to the legacy sentinel so
					// processOrchestration's "couldn't answer" path fires
					// escalateToHuman exactly once with channel context.
					reason := parseEscalateReason(tc.Function.Arguments)
					log.Printf("[Orchestrator:%s] Agent '%s' called escalate_to_human: %s", tenantID, agent.Name, reason)
					toolResult = `{"escalated": true}`
					escalated = true
				case tc.Function.Name == sendImageToolName:
					var sent bool
					toolResult, sent = executeSendImageTool(tenantID, tenantSchema, convID, agent.ID, agent.Name, customerPhone, deviceID, tc.Function.Arguments)
					logToolCall(tenantSchema, convID, sendImageToolName, true)
					// The image ships with its own caption; flag so we return
					// before the LLM emits a duplicate "Here's the image..." text.
					imageCalled = true
					imageSent = imageSent || sent
				case tc.Function.Name == "ask_other_agent":
					logToolCall(tenantSchema, convID, "ask_other_agent", true)
					var args struct {
						AgentName string `json:"agent_name"`
						Question  string `json:"question"`
					}
					json.Unmarshal([]byte(tc.Function.Arguments), &args)

					var subAgent *agentInfo
					for j := range allAgents {
						if strings.EqualFold(allAgents[j].Name, args.AgentName) {
							subAgent = &allAgents[j]
							break
						}
					}

					if subAgent != nil {
						log.Printf("[Orchestrator:%s] Inter-agent call: '%s' → '%s' question: '%s'", tenantID, agent.Name, subAgent.Name, args.Question)
						subMessages := []llm.Message{{Role: "user", Content: args.Question}}
						toolResult, _ = executeSpecialistAgent(tenantID, tenantSchema, subAgent, allAgents, subMessages, args.Question, depth+1, "", "", "")
						if toolResult == "" || toolResult == "LOW_CONFIDENCE_FALLBACK" {
							toolResult = "The agent could not provide an answer to this question."
						}
					} else {
						toolResult = fmt.Sprintf("Agent '%s' was not found.", args.AgentName)
					}
				default:
					toolResult = `{"error": "unknown tool"}`
				}

				messages = append(messages, llm.Message{
					Role:       "tool",
					Content:    toolResult,
					ToolCallID: tc.ID,
					Name:       tc.Function.Name,
				})
			}

			if escalated {
				return "LOW_CONFIDENCE_FALLBACK", specialistStop{escalation: metrics.EscalationTool}
			}
			if imageCalled {
				return imageSentSentinel, specialistStop{imageSent: imageSent}
			}
			continue
		}

		finalReply = replyMsg.Content
		break
	}

	return finalReply, specialistStop{}
}

// sendOrchestrationReply sends the specialist's text reply and returns how
// that went, as processOrchestration's result.
func sendOrchestrationReply(tenantID, tenantSchema, convID, channelID, customerPhone, channelType, agentID, agentName, reply string) metrics.ReplyResult {
	// Convert once, before both the send and the insert, so the inbox shows
	// exactly what the customer received.
	reply = formatForWhatsApp(reply)
	if reply == "" {
		log.Printf("[Orchestrator:%s] Reply for conv %s was empty after WhatsApp formatting", tenantID, convID)
		return metrics.ReplyFailed
	}

	// Broadcast typing indicator
	typingPayload, _ := json.Marshal(map[string]interface{}{
		"type":            "typing",
		"tenant_id":       tenantID,
		"conversation_id": convID,
		"agent_name":      agentName,
	})
	database.Redis.Publish(database.Ctx, "ws_broadcast_"+tenantID, string(typingPayload))

	if channelType == "WHATSAPP_UNOFFICIAL" && SendOutboundWA != nil {
		var actualDeviceID string
		_ = database.DB.QueryRow("SELECT config->>'device_id' FROM public.channels WHERE id=$1", channelID).Scan(&actualDeviceID)
		if actualDeviceID == "" {
			actualDeviceID = "tenant-" + tenantID
		}

		log.Printf("[Orchestrator:%s] Sending orchestrated reply via WA (device: %s)", tenantID, actualDeviceID)
		waMessageID, err := SendOutboundWA(customerPhone, reply, "", actualDeviceID)
		if err == nil {
			// Stamp the orchestrating specialist's agent_id so dashboard's
			// median-response-time and per-agent stats can group by agent.
			msgID, dbErr := RecordOutbound(tenantSchema, OutboundMessage{
				ConversationID: convID,
				ExternalID:     waMessageID,
				MsgType:        "TEXT",
				Content:        reply,
				AgentID:        agentID,
			})
			if dbErr != nil {
				log.Printf("[Orchestrator:%s] Failed to save orchestrated reply for conv %s: %v", tenantID, convID, dbErr)
			}
			database.DB.Exec(`UPDATE `+tenantSchema+`.conversations SET last_message=$1, last_message_at=CURRENT_TIMESTAMP WHERE id=$2`, reply, convID)

			// message_id lets the inbox drop this event if the gateway's echo
			// of the same message reached it first.
			payload, _ := json.Marshal(map[string]interface{}{
				"type":            "new_message",
				"tenant_id":       tenantID,
				"conversation_id": convID,
				"message_id":      msgID,
				"sender_name":     agentName + " (Orchestrated)",
				"content":         reply,
				"direction":       "OUTBOUND",
				"msg_type":        "TEXT",
			})
			database.Redis.Publish(database.Ctx, "ws_broadcast_"+tenantID, string(payload))
			log.Printf("[Orchestrator:%s] Orchestrated reply sent for conv %s", tenantID, convID)
			return metrics.ReplySent
		}
		log.Printf("[Orchestrator:%s] Failed to send orchestrated reply: %v", tenantID, err)
		return metrics.ReplyFailed
	}
	log.Printf("[Orchestrator:%s] Orchestrated reply skipped: channelType=%s, SendOutboundWA=%v", tenantID, channelType, SendOutboundWA != nil)
	return metrics.ReplyFailed
}
