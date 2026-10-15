package broker

import (
	"encoding/json"
	"fmt"
	"log"
	"strings"

	"github.com/bimamaulanaaa/WHY/backend/internal/database"
	"github.com/bimamaulanaaa/WHY/backend/internal/llm"
)

// agentImage is the broker-side view of an `agent_images` row — only the
// fields we need to (a) advertise the image to the LLM via the tool description
// and (b) actually send it on dispatch.
type agentImage struct {
	ID       string `db:"id"`
	FilePath string `db:"file_path"`
	Caption  string `db:"caption"`
}

const sendImageToolName = "send_image"

// loadAgentImages fetches all images attached to an agent in the tenant schema.
// Returns nil when none exist — callers should skip adding the tool in that
// case so the LLM doesn't see a no-op option.
func loadAgentImages(tenantSchema, agentID string) []agentImage {
	if tenantSchema == "" || agentID == "" {
		return nil
	}
	query := `SELECT id::text, file_path, caption FROM ` + tenantSchema + `.agent_images WHERE agent_id = $1 ORDER BY created_at ASC`
	var rows []agentImage
	if err := database.DB.Select(&rows, query, agentID); err != nil {
		log.Printf("[Broker] loadAgentImages(%s): %v", agentID, err)
		return nil
	}
	return rows
}

// buildSendImageTool returns the `send_image` tool definition with every
// available image enumerated in the description. This is how the LLM "sees"
// what's available — there's no embedding lookup yet, the model just picks
// the best match from the listed captions.
func buildSendImageTool(images []agentImage) llm.Tool {
	var sb strings.Builder
	sb.WriteString("Send an image from the knowledge base to the customer's chat. ")
	sb.WriteString("Use when a visual aid would answer the customer's question better than text ")
	sb.WriteString("(product photo, screenshot, diagram, document scan, etc.). ")
	sb.WriteString("Pick the image whose caption best matches what the customer needs. ")
	sb.WriteString("If no image fits, do not call this tool.\n\nAvailable images:\n")
	for _, img := range images {
		sb.WriteString("- ")
		sb.WriteString(img.ID)
		sb.WriteString(": ")
		sb.WriteString(img.Caption)
		sb.WriteString("\n")
	}

	return llm.Tool{
		Type: "function",
		Function: struct {
			Description string `json:"description"`
			Name        string `json:"name"`
			Parameters  any    `json:"parameters"`
		}{
			Name:        sendImageToolName,
			Description: sb.String(),
			Parameters: map[string]interface{}{
				"type": "object",
				"properties": map[string]interface{}{
					"image_id": map[string]interface{}{
						"type":        "string",
						"description": "ID of the image to send. Must match one of the IDs listed in this tool's description.",
					},
					"text": map[string]interface{}{
						"type":        "string",
						"description": "Optional short message to send alongside the image (e.g. 'Here's the product you asked about').",
					},
				},
				"required": []string{"image_id"},
			},
		},
	}
}

// executeSendImageTool fires the actual outbound image message during an LLM
// tool-call loop. It (a) resolves the image id within the agent's scope, (b)
// calls SendOutboundWA with a `/uploads/...` URL — gateway_wa.SendMessage knows
// how to multipart-upload that path to GoWA — and (c) records an OUTBOUND
// row + publishes the websocket event so the operator inbox stays in sync.
//
// Returns a JSON string consumed by the LLM as the tool result. The model
// uses that to decide whether to follow up with text or stop. sent reports
// whether the image actually went out, for the reply metrics.
func executeSendImageTool(
	tenantID, tenantSchema, convID, agentID, agentName string,
	customerPhone, deviceID, jsonArguments string,
) (result string, sent bool) {
	// Without an outbound transport or a customer to send to, the tool is a no-op.
	// This is the path sub-agents in orchestration mode hit (depth > 0).
	if SendOutboundWA == nil || customerPhone == "" {
		return `{"sent": false, "error": "outbound channel not available in this context"}`, false
	}

	var args struct {
		ImageID string `json:"image_id"`
		Text    string `json:"text"`
	}
	if err := json.Unmarshal([]byte(jsonArguments), &args); err != nil {
		log.Printf("[AI:%s] send_image: bad arguments: %v", tenantID, err)
		return `{"sent": false, "error": "invalid arguments"}`, false
	}
	if args.ImageID == "" {
		return `{"sent": false, "error": "image_id is required"}`, false
	}

	// Scope the lookup to the agent so the LLM can't hallucinate an id from
	// another agent inside the same tenant schema.
	var img agentImage
	err := database.DB.Get(&img,
		"SELECT id::text, file_path, caption FROM "+tenantSchema+".agent_images WHERE id = $1 AND agent_id = $2",
		args.ImageID, agentID)
	if err != nil {
		log.Printf("[AI:%s] send_image: image %s not found for agent %s: %v", tenantID, args.ImageID, agentID, err)
		return `{"sent": false, "error": "image not found"}`, false
	}

	// gateway_wa.SendMessage detects the `/uploads/` prefix and resolves it to
	// the on-disk file before posting multipart to GoWA. The file_path stored
	// in the DB is already relative (e.g. "uploads/agent-images/<...>.png"),
	// so prefix it with "/" to get the URL form the gateway expects.
	mediaURL := "/" + img.FilePath
	// The caption is LLM-written too, so it gets the same Markdown cleanup as
	// a text reply; the converted text is what gets stored and broadcast below.
	caption := formatForWhatsApp(args.Text)
	waMessageID, err := SendOutboundWA(customerPhone, caption, mediaURL, deviceID)
	if err != nil {
		log.Printf("[AI:%s] send_image: SendOutboundWA failed: %v", tenantID, err)
		return fmt.Sprintf(`{"sent": false, "error": %q}`, err.Error()), false
	}

	// Persist as an OUTBOUND row so the inbox/UI sees it. Use msg_type=IMAGE
	// and stash the URL in media_url; content carries the optional caption
	// text. The agent id marks it as an AI reply like the text replies, and
	// the WhatsApp id keeps the gateway's echo of this image from becoming a
	// second row whose gateway media URL does not load in the browser.
	msgID, dbErr := RecordOutbound(tenantSchema, OutboundMessage{
		ConversationID: convID,
		ExternalID:     waMessageID,
		MsgType:        "IMAGE",
		Content:        caption,
		MediaURL:       mediaURL,
		AgentID:        agentID,
	})
	if dbErr != nil {
		log.Printf("[AI:%s] send_image: failed to save image row for conv %s: %v", tenantID, convID, dbErr)
	}

	// Bump conversation last_message so the inbox sort order reflects the send.
	lastMsg := caption
	if lastMsg == "" {
		lastMsg = "[image] " + img.Caption
	}
	_, _ = database.DB.Exec(
		`UPDATE `+tenantSchema+`.conversations SET last_message=$1, last_message_at=CURRENT_TIMESTAMP WHERE id=$2`,
		lastMsg, convID)

	// Live-update the operator inbox. message_id lets it drop this event if
	// the gateway's echo of the same image reached it first.
	payload, _ := json.Marshal(map[string]interface{}{
		"type":            "new_message",
		"tenant_id":       tenantID,
		"conversation_id": convID,
		"message_id":      msgID,
		"sender_name":     agentName,
		"content":         caption,
		"direction":       "OUTBOUND",
		"msg_type":        "IMAGE",
		"media_url":       mediaURL,
	})
	database.Redis.Publish(database.Ctx, "ws_broadcast_"+tenantID, string(payload))

	log.Printf("[AI:%s] send_image: sent image %s to %s (caption: %q)", tenantID, img.ID, customerPhone, img.Caption)
	return fmt.Sprintf(`{"sent": true, "image_id": %q}`, img.ID), true
}
