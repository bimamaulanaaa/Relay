package tenant

import (
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/bimamaulanaaa/WHY/backend/internal/database"
)

type Handler struct{}

func NewHandler() *Handler {
	return &Handler{}
}

// List Channels for the given tenant
func (h *Handler) List(c *gin.Context) {
	tenantID := c.GetString("tenant_id")

	type Channel struct {
		ID        string  `json:"id" db:"id"`
		Name      string  `json:"name" db:"name"`
		Type      string  `json:"type" db:"type"`
		Status    string  `json:"status" db:"status"`
		AIAgentID *string `json:"ai_agent_id" db:"ai_agent_id"` // Pointer for nullable UIUD
		DeviceID  *string `json:"device_id" db:"device_id"`
	}

	channels := []Channel{}
	err := database.DB.Select(&channels, "SELECT id::text, name, type, status, ai_agent_id::text, config->>'device_id' as device_id FROM public.channels WHERE tenant_id=$1 ORDER BY created_at DESC", tenantID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch channels"})
		return
	}

	c.JSON(http.StatusOK, channels)
}

// Assign AI Agent to a channel
func (h *Handler) AssignAgent(c *gin.Context) {
	tenantID := c.GetString("tenant_id")
	channelID := c.Param("id")

	var req struct {
		AIAgentID *string `json:"ai_agent_id"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request body"})
		return
	}

	// Make sure the channel belongs to the tenant
	var count int
	err := database.DB.Get(&count, "SELECT count(*) FROM public.channels WHERE id=$1 AND tenant_id=$2", channelID, tenantID)
	if err != nil || count == 0 {
		c.JSON(http.StatusNotFound, gin.H{"error": "Channel not found"})
		return
	}

	query := "UPDATE public.channels SET ai_agent_id = $1 WHERE id = $2"
	var agentIDInterface interface{}
	if req.AIAgentID != nil && *req.AIAgentID != "" {
		agentIDInterface = *req.AIAgentID
	}

	_, err = database.DB.Exec(query, agentIDInterface, channelID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to update channel agent"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"success": true})
}
