package settings

import (
	"encoding/json"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/bimamaulanaaa/WHY/backend/internal/database"
)

type Handler struct{}

func NewHandler() *Handler {
	return &Handler{}
}

type ChannelConfigReq struct {
	Type          string `json:"type" binding:"required"`
	PhoneNumberID string `json:"phone_number_id"`
	AccessToken   string `json:"access_token" binding:"required"`
}

// SaveChannelConfig upserts the official channel configuration
func (h *Handler) SaveChannelConfig(c *gin.Context) {
	tenantID := c.GetString("tenant_id")
	var req ChannelConfigReq

	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	configObj := map[string]string{
		"access_token": req.AccessToken,
	}

	configBytes, _ := json.Marshal(configObj)
	name := req.Type

	_, err := database.DB.Exec(`
		INSERT INTO public.channels (tenant_id, name, type, status, config)
		VALUES ($1, $2, $3, 'CONNECTED', $4)
		ON CONFLICT (tenant_id, type) DO UPDATE
		SET status = 'CONNECTED',
			config = EXCLUDED.config,
			updated_at = CURRENT_TIMESTAMP
	`, tenantID, name, req.Type, string(configBytes))

	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to save configuration"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"success": true})
}

