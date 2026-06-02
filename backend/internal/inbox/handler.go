package inbox

import (
	"database/sql"
	"encoding/json"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/jmoiron/sqlx"
	"github.com/bimamaulanaaa/WHY/backend/internal/database"
	"github.com/bimamaulanaaa/WHY/backend/internal/gateway_wa"
)

type Handler struct{}

func NewHandler() *Handler {
	return &Handler{}
}

func (h *Handler) ListConversations(c *gin.Context) {
	tenantID := c.GetString("tenant_id")
	schema := database.FormatTenantSchema(tenantID)
	channelID := c.Query("channel_id")
	
	query := `
		SELECT c.id::text as id, c.external_id, c.status, c.contact_name, c.last_message, c.last_message_at, c.unread_count, ch.type as channel_type, ch.id::text as channel_id, ch.name as channel_name
		FROM ` + schema + `.conversations c
		JOIN public.channels ch ON c.channel_id = ch.id
	`
	
	var rows *sqlx.Rows
	var err error
	
	if channelID != "" {
		query += " WHERE c.channel_id = $1 "
		query += " ORDER BY c.last_message_at DESC "
		rows, err = database.DB.Queryx(query, channelID)
	} else {
		query += " ORDER BY c.last_message_at DESC "
		rows, err = database.DB.Queryx(query)
	}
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
	Content string `json:"content" binding:"required"`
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

	if channel.Type == "WHATSAPP_UNOFFICIAL" {
		deviceID := config["device_id"]
		if deviceID == "" {
			deviceID = "tenant-" + tenantID // fallback
		}
		if err := gateway_wa.SendMessage(conv.ExternalID, req.Content, "", deviceID); err != nil {
			c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to send to GoWA"})
			return
		}
	}

	// Save Outbound Message
	_, err = database.DB.Exec(`
		INSERT INTO `+schema+`.messages (conversation_id, direction, content, timestamp)
		VALUES ($1, 'OUTBOUND', $2, CURRENT_TIMESTAMP)
	`, convID, req.Content)

	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to save message"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"success": true})
}
