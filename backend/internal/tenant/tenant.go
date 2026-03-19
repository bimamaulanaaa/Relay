package tenant

import (
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/satuchat/backend/internal/database"
)

type Handler struct{}

func NewHandler() *Handler {
	return &Handler{}
}

// List Channels for the given tenant
func (h *Handler) List(c *gin.Context) {
	tenantID := c.GetString("tenant_id")

	type Channel struct {
		ID     string `json:"id" db:"id"`
		Name   string `json:"name" db:"name"`
		Type   string `json:"type" db:"type"`
		Status string `json:"status" db:"status"`
	}

	channels := []Channel{}
	err := database.DB.Select(&channels, "SELECT id, name, type, status FROM public.channels WHERE tenant_id=$1 ORDER BY created_at DESC", tenantID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch channels"})
		return
	}

	c.JSON(http.StatusOK, channels)
}
