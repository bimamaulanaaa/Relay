package inbox

import (
	"database/sql"
	"encoding/json"
	"fmt"
	"log"
	"net/http"
	"strings"

	"github.com/gin-gonic/gin"
	"github.com/bimamaulanaaa/WHY/backend/internal/broker"
	"github.com/bimamaulanaaa/WHY/backend/internal/database"
	"github.com/bimamaulanaaa/WHY/backend/internal/gateway_wa"
	"path/filepath"
	"time"
)

type Handler struct{}

func NewHandler() *Handler {
	return &Handler{}
}

func (h *Handler) ListConversations(c *gin.Context) {
	tenantID := c.GetString("tenant_id")
	schema := database.FormatTenantSchema(tenantID)
	channelID := c.Query("channel_id")
	search := c.Query("search")
	
	// Hide conversations whose channel was disconnected — otherwise the
	// "All Channels" view keeps showing chats from removed/replaced channels
	// even though the channel selector dropdown no longer lists them.
	query := `
		SELECT c.id::text as id, c.external_id, c.status, c.contact_name, c.contact_phone, c.contact_avatar, c.last_message, c.last_message_at, c.unread_count, ch.type as channel_type, ch.id::text as channel_id, ch.name as channel_name
		FROM ` + schema + `.conversations c
		JOIN public.channels ch ON c.channel_id = ch.id AND ch.tenant_id = $1 AND ch.status = 'CONNECTED'
	`

	var conditions []string
	args := []interface{}{tenantID}
	argIdx := 2

	if channelID != "" {
		conditions = append(conditions, fmt.Sprintf("c.channel_id = $%d", argIdx))
		args = append(args, channelID)
		argIdx++
	}
	if search != "" {
		conditions = append(conditions, fmt.Sprintf("(c.contact_name ILIKE $%d OR c.contact_phone ILIKE $%d)", argIdx, argIdx))
		args = append(args, "%"+search+"%")
		argIdx++
	}
	
	if len(conditions) > 0 {
		query += " WHERE " + conditions[0]
		for i := 1; i < len(conditions); i++ {
			query += " AND " + conditions[i]
		}
	}
	
	query += " ORDER BY c.last_message_at DESC NULLS LAST"
	
	rows, err := database.DB.Queryx(query, args...)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch conversations"})
		return
	}
	defer rows.Close()

	var conversations []map[string]interface{}
	for rows.Next() {
		res := make(map[string]interface{})
		rows.MapScan(res)
		conversations = append(conversations, res)
	}

	c.JSON(http.StatusOK, conversations)
}

func (h *Handler) GetConversation(c *gin.Context) {
	tenantID := c.GetString("tenant_id")
	convID := c.Param("id")
	schema := database.FormatTenantSchema(tenantID)

	queryMsg := `
		SELECT id::text as id, direction, msg_type, content, media_url, status, timestamp
		FROM ` + schema + `.messages 
		WHERE conversation_id=$1 
		ORDER BY timestamp ASC
	`

	rows, err := database.DB.Queryx(queryMsg, convID)
	if err != nil && err != sql.ErrNoRows {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch messages"})
		return
	}
	defer rows.Close()

	var messages []map[string]interface{}
	for rows.Next() {
		res := make(map[string]interface{})
		rows.MapScan(res)
		messages = append(messages, res)
	}

	// Reset unread_count
	_, _ = database.DB.Exec("UPDATE "+schema+".conversations SET unread_count=0 WHERE id=$1", convID)

	c.JSON(http.StatusOK, gin.H{"messages": messages})
}

type SendReq struct {
	Content  string `json:"content"`
	MsgType  string `json:"msg_type"`
	MediaURL string `json:"media_url"`
}

// allowedInboxExt is the extension allowlist for chat-attachment uploads.
var allowedInboxExt = map[string]bool{
	".jpg": true, ".jpeg": true, ".png": true, ".gif": true, ".webp": true,
	".mp4": true, ".mov": true, ".webm": true, ".mp3": true, ".m4a": true,
	".ogg": true, ".pdf": true,
}

const maxInboxUploadBytes = 25 * 1024 * 1024 // 25 MB

func (h *Handler) UploadFile(c *gin.Context) {
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxInboxUploadBytes)

	file, err := c.FormFile("file")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "No file uploaded or file too large"})
		return
	}
	if file.Size > maxInboxUploadBytes {
		c.JSON(http.StatusRequestEntityTooLarge, gin.H{"error": "File exceeds 25MB limit"})
		return
	}

	ext := strings.ToLower(filepath.Ext(file.Filename))
	if !allowedInboxExt[ext] {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Unsupported file type"})
		return
	}

	filename := fmt.Sprintf("%d%s", time.Now().UnixNano(), ext)

	dest := filepath.Join("./uploads", filename)
	if err := c.SaveUploadedFile(file, dest); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to save file"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"url": "/uploads/" + filename})
}

type StartConvReq struct {
	Phone     string `json:"phone" binding:"required"`
	ChannelID string `json:"channel_id" binding:"required"`
	Name      string `json:"name"`
}

func (h *Handler) StartConversation(c *gin.Context) {
	tenantID := c.GetString("tenant_id")
	schema := database.FormatTenantSchema(tenantID)

	var req StartConvReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	contactName := req.Name
	if contactName == "" {
		contactName = req.Phone
	}

	var convID string
	err := database.DB.QueryRow(`
		INSERT INTO `+schema+`.conversations (external_id, channel_id, contact_id, contact_phone, contact_name, status)
		VALUES ($1, $2, $3, $4, $5, 'OPEN')
		ON CONFLICT (external_id, channel_id) DO UPDATE SET updated_at = CURRENT_TIMESTAMP
		RETURNING id
	`, req.Phone+"@s.whatsapp.net", req.ChannelID, req.Phone, req.Phone, contactName).Scan(&convID)

	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to start conversation"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"success": true, "conversation_id": convID})
}

type UpdateConvReq struct {
	ContactName string `json:"contact_name"`
	Status      string `json:"status"`
}

func (h *Handler) UpdateConversation(c *gin.Context) {
	tenantID := c.GetString("tenant_id")
	convID := c.Param("id")
	schema := database.FormatTenantSchema(tenantID)

	var req UpdateConvReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	var updates []string
	var args []interface{}
	argIdx := 1

	if req.ContactName != "" {
		updates = append(updates, fmt.Sprintf("contact_name = $%d, is_name_manual = true", argIdx))
		args = append(args, req.ContactName)
		argIdx++
	}

	if req.Status != "" {
		updates = append(updates, fmt.Sprintf("status = $%d", argIdx))
		args = append(args, req.Status)
		argIdx++
	}

	if len(updates) == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Nothing to update"})
		return
	}

	args = append(args, convID)
	query := fmt.Sprintf("UPDATE %s.conversations SET %s, updated_at = CURRENT_TIMESTAMP WHERE id = $%d", schema, strings.Join(updates, ", "), argIdx)

	_, err := database.DB.Exec(query, args...)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to update conversation"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"success": true})
}

func (h *Handler) SendMessage(c *gin.Context) {
	tenantID := c.GetString("tenant_id")
	convID := c.Param("id")
	schema := database.FormatTenantSchema(tenantID)

	var req SendReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	var conv struct {
		ExternalID  string `db:"external_id"`
		ChannelID   string `db:"channel_id"`
	}
	err := database.DB.Get(&conv, "SELECT external_id, channel_id FROM "+schema+".conversations WHERE id=$1", convID)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Conversation not found"})
		return
	}

	var channel struct {
		Type   string `db:"type"`
		Config []byte `db:"config"`
	}
	_ = database.DB.Get(&channel, "SELECT type, config FROM public.channels WHERE id=$1", conv.ChannelID)

	var config map[string]string
	if len(channel.Config) > 0 {
		json.Unmarshal(channel.Config, &config)
	}

	// waMessageID is the id WhatsApp gave the sent message. Storing it as the
	// row's external_id is what keeps GoWA's webhook echo of this same message
	// from being saved as a second OUTBOUND row.
	var waMessageID string
	if channel.Type == "WHATSAPP_UNOFFICIAL" {
		deviceID := config["device_id"]
		if deviceID == "" {
			deviceID = "tenant-" + tenantID // fallback
		}
		waMessageID, err = gateway_wa.SendMessage(conv.ExternalID, req.Content, req.MediaURL, deviceID)
		if err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to send to GoWA"})
			return
		}
	}

	// Save Outbound Message
	msgID, err := broker.RecordOutbound(schema, broker.OutboundMessage{
		ConversationID: convID,
		ExternalID:     waMessageID,
		MsgType:        req.MsgType,
		Content:        req.Content,
		MediaURL:       req.MediaURL,
	})
	if err != nil {
		log.Printf("[SendMessage] DB Error: %v", err)
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to save message"})
		return
	}

	// GoWA's echo of this reply is dropped as a duplicate, so the echo does not
	// move the chat up the list or reach other open inboxes; this does. A
	// failure here is only logged: the message is sent and stored, and an
	// error would make the operator send it to the customer again.
	if err := broker.AnnounceOutbound(tenantID, schema, msgID, broker.OutboundMessage{
		ConversationID: convID,
		MsgType:        req.MsgType,
		Content:        req.Content,
		MediaURL:       req.MediaURL,
	}); err != nil {
		log.Printf("[SendMessage] Failed to update conversation %s after send: %v", convID, err)
	}

	// message_id lets the client give its optimistic bubble the stored row's
	// id. The new_message event above, and the echo's event when the echo is
	// processed before this insert, carry that same id, so the client can
	// recognise either as this message instead of showing it a second time.
	c.JSON(http.StatusOK, gin.H{"success": true, "message_id": msgID})
}
