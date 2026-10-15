package tenant

import (
	"context"
	"encoding/json"
	"fmt"
	"log"
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/lib/pq"

	"github.com/bimamaulanaaa/WHY/backend/internal/database"
	fbauth "github.com/bimamaulanaaa/WHY/backend/internal/firebase"
)

// setChannelConfigKey merges a single key into a channel's config JSONB
// atomically (no read-modify-write race). The value is JSON-encoded.
func setChannelConfigKey(channelID, key string, value interface{}) error {
	raw, err := json.Marshal(value)
	if err != nil {
		return err
	}
	_, err = database.DB.Exec(
		"UPDATE public.channels SET config = jsonb_set(COALESCE(config, '{}'::jsonb), ARRAY[$1], $2::jsonb) WHERE id = $3",
		key, string(raw), channelID,
	)
	return err
}

// deleteChannelConfigKey removes a single key from a channel's config JSONB.
func deleteChannelConfigKey(channelID, key string) error {
	_, err := database.DB.Exec(
		"UPDATE public.channels SET config = config - $1 WHERE id = $2",
		key, channelID,
	)
	return err
}

// Count returns how many workspaces exist, for the relay_tenants gauge.
func Count(ctx context.Context) (int, error) {
	var n int
	err := database.DB.GetContext(ctx, &n, "SELECT count(*) FROM public.tenants")
	return n, err
}

type Handler struct{}

func NewHandler() *Handler {
	return &Handler{}
}

// List Channels for the given tenant
func (h *Handler) List(c *gin.Context) {
	tenantID := c.GetString("tenant_id")

	type Channel struct {
		ID                string  `json:"id" db:"id"`
		Name              string  `json:"name" db:"name"`
		Type              string  `json:"type" db:"type"`
		Status            string  `json:"status" db:"status"`
		AIAgentID         *string `json:"ai_agent_id" db:"ai_agent_id"`
		DeviceID          *string `json:"device_id" db:"device_id"`
		FallbackNumber    *string `json:"fallback_number" db:"fallback_number"`
		OrchestrationMode bool    `json:"orchestration_mode" db:"orchestration_mode"`
		TestMode          bool    `json:"test_mode" db:"test_mode"`
		AllowedNumbers    *string `json:"allowed_numbers" db:"allowed_numbers"`
		OrchestrationAgentIDs *string `json:"orchestration_agent_ids" db:"orchestration_agent_ids"`
	}

	channels := []Channel{}
	err := database.DB.Select(&channels, "SELECT id::text, name, type, status, ai_agent_id::text, config->>'device_id' as device_id, config->>'fallback_number' as fallback_number, orchestration_mode, COALESCE((config->>'test_mode')::boolean, false) as test_mode, config->>'allowed_numbers' as allowed_numbers, config->>'orchestration_agent_ids' as orchestration_agent_ids FROM public.channels WHERE tenant_id=$1 AND status='CONNECTED' ORDER BY created_at DESC", tenantID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to fetch channels"})
		return
	}

	c.JSON(http.StatusOK, channels)
}

// Assign AI Agent to a channel (also handles orchestration mode)
func (h *Handler) AssignAgent(c *gin.Context) {
	tenantID := c.GetString("tenant_id")
	channelID := c.Param("id")

	var req struct {
		AIAgentID *string  `json:"ai_agent_id"`
		AgentIDs  []string `json:"agent_ids"`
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

	// Config edits (orchestration_agent_ids) are merged into the JSONB below.
	setScopedAgents := func(ids []string) error {
		return setChannelConfigKey(channelID, "orchestration_agent_ids", ids)
	}
	clearScopedAgents := func() error {
		return deleteChannelConfigKey(channelID, "orchestration_agent_ids")
	}

	switch {
	// Scoped orchestration: a subset of agents was picked. orchestration_mode
	// stays true, ai_agent_id is cleared, and the chosen IDs are stored in
	// config so the broker's router only picks among them.
	case len(req.AgentIDs) > 0:
		tenantSchema := database.FormatTenantSchema(tenantID)
		if tenantSchema == "" {
			c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid tenant"})
			return
		}
		// Validate every picked agent belongs to this tenant.
		var valid int
		if verr := database.DB.Get(&valid, "SELECT count(*) FROM "+tenantSchema+".ai_agents WHERE id::text = ANY($1)", pq.Array(req.AgentIDs)); verr != nil || valid != len(req.AgentIDs) {
			c.JSON(http.StatusBadRequest, gin.H{"error": "One or more agents not found"})
			return
		}
		if _, err = database.DB.Exec("UPDATE public.channels SET ai_agent_id = NULL, orchestration_mode = true WHERE id = $1", channelID); err == nil {
			err = setScopedAgents(req.AgentIDs)
		}

	// Full orchestration across all agents.
	case req.AIAgentID != nil && *req.AIAgentID == "orchestration":
		if _, err = database.DB.Exec("UPDATE public.channels SET ai_agent_id = NULL, orchestration_mode = true WHERE id = $1", channelID); err == nil {
			err = clearScopedAgents()
		}

	// Single agent.
	case req.AIAgentID != nil && *req.AIAgentID != "":
		if _, err = database.DB.Exec("UPDATE public.channels SET ai_agent_id = $1, orchestration_mode = false WHERE id = $2", *req.AIAgentID, channelID); err == nil {
			err = clearScopedAgents()
		}

	// Human only.
	default:
		if _, err = database.DB.Exec("UPDATE public.channels SET ai_agent_id = NULL, orchestration_mode = false WHERE id = $1", channelID); err == nil {
			err = clearScopedAgents()
		}
	}

	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to update channel agent"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"success": true})
}

// Get Channel details
func (h *Handler) GetChannel(c *gin.Context) {
	tenantID := c.GetString("tenant_id")
	channelID := c.Param("id")

	var configBytes []byte
	err := database.DB.QueryRow("SELECT config FROM public.channels WHERE id=$1 AND tenant_id=$2", channelID, tenantID).Scan(&configBytes)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "Channel not found"})
		return
	}

	c.Data(http.StatusOK, "application/json", configBytes)
}

// Update Config configures channel variables like excluded_numbers
func (h *Handler) UpdateConfig(c *gin.Context) {
	tenantID := c.GetString("tenant_id")
	channelID := c.Param("id")

	// Verify ownership
	var count int
	_ = database.DB.Get(&count, "SELECT count(*) FROM public.channels WHERE id=$1 AND tenant_id=$2", channelID, tenantID)
	if count == 0 {
		c.JSON(http.StatusNotFound, gin.H{"error": "Channel not found"})
		return
	}

	var reqBody map[string]interface{}
	if err := c.ShouldBindJSON(&reqBody); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request body"})
		return
	}

	// Fetch current config
	var configBytes []byte
	_ = database.DB.QueryRow("SELECT config FROM public.channels WHERE id=$1", channelID).Scan(&configBytes)
	var currentConfig map[string]interface{}
	if len(configBytes) > 0 {
		json.Unmarshal(configBytes, &currentConfig)
	} else {
		currentConfig = make(map[string]interface{})
	}

	// Merge
	for k, v := range reqBody {
		currentConfig[k] = v
	}

	merged, _ := json.Marshal(currentConfig)
	_, err := database.DB.Exec("UPDATE public.channels SET config=$1 WHERE id=$2", string(merged), channelID)

	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to update config"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"success": true})
}

// UpdateWorkspace edits workspace name / language / timezone for the caller's
// tenant. Only fields present in the JSON body are touched — the rest stay.
func (h *Handler) UpdateWorkspace(c *gin.Context) {
	tenantID := c.GetString("tenant_id")

	var req struct {
		Name     *string `json:"name"`
		Language *string `json:"language"`
		Timezone *string `json:"timezone"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid body"})
		return
	}
	if req.Name == nil && req.Language == nil && req.Timezone == nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "nothing to update"})
		return
	}

	// Build the SET clause dynamically so we don't overwrite unspecified
	// columns with NULL. This is a tiny handler so hand-rolled SQL is fine.
	set := []string{}
	args := []interface{}{}
	i := 1
	if req.Name != nil {
		set = append(set, fmt.Sprintf("name=$%d", i)); args = append(args, *req.Name); i++
	}
	if req.Language != nil {
		set = append(set, fmt.Sprintf("language=$%d", i)); args = append(args, *req.Language); i++
	}
	if req.Timezone != nil {
		set = append(set, fmt.Sprintf("timezone=$%d", i)); args = append(args, *req.Timezone); i++
	}
	set = append(set, "updated_at=CURRENT_TIMESTAMP")
	args = append(args, tenantID)

	query := fmt.Sprintf("UPDATE public.tenants SET %s WHERE id=$%d",
		joinStrings(set, ", "), i)
	if _, err := database.DB.Exec(query, args...); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to update workspace"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"ok": true})
}

// WipeWorkspace deletes ALL conversations + messages in the caller's tenant
// schema and marks every channel as DISCONNECTED. The workspace itself, its
// agents, documents, and WhatsApp session on gowa STAY — this is the "start
// clean but keep my setup" button. Actual gowa unlinking is per-channel via
// the existing Disconnect flow.
func (h *Handler) WipeWorkspace(c *gin.Context) {
	tenantID := c.GetString("tenant_id")
	schema := database.FormatTenantSchema(tenantID)
	if schema == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid tenant"})
		return
	}

	// Order matters — messages FK conversations. `DELETE FROM conversations`
	// cascades to messages, escalations, tool_calls (see schema.go).
	if _, err := database.DB.Exec(fmt.Sprintf("DELETE FROM %s.conversations", schema)); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to wipe conversations"})
		return
	}
	// Also flag channels as disconnected so the UI doesn't lie about status.
	_, _ = database.DB.Exec("UPDATE public.channels SET status='DISCONNECTED' WHERE tenant_id=$1", tenantID)

	c.JSON(http.StatusOK, gin.H{"ok": true})
}

// DeleteWorkspace nukes everything for the caller: drops the tenant schema
// (all conversations/agents/docs/embeddings), deletes the public.tenants row
// (cascades to users via ON DELETE CASCADE), and deletes the Firebase Auth
// account so the user can register again with the same email.
//
// The WhatsApp session on the box's gowa volume is NOT explicitly unlinked
// from WhatsApp's servers — the operator's phone will still list "Relay" in
// Linked Devices until they manually remove it there (or gowa gets deleted).
func (h *Handler) DeleteWorkspace(c *gin.Context) {
	tenantID := c.GetString("tenant_id")
	userID := c.GetString("user_id")
	schema := database.FormatTenantSchema(tenantID)
	if schema == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid tenant"})
		return
	}

	// Grab the Firebase UID BEFORE deleting the user row — otherwise the FK
	// cascade wipes it and we can't ask Firebase to remove the account.
	var firebaseUID string
	_ = database.DB.Get(&firebaseUID, "SELECT firebase_uid FROM public.users WHERE id=$1", userID)

	// Drop the tenant schema first (all per-tenant tables and data).
	if _, err := database.DB.Exec(fmt.Sprintf("DROP SCHEMA IF EXISTS %s CASCADE", schema)); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to drop schema"})
		return
	}
	// Then the tenant row — CASCADE on public.users, public.channels, and
	// public.oauth_connections wipes those too.
	if _, err := database.DB.Exec("DELETE FROM public.tenants WHERE id=$1", tenantID); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to delete tenant"})
		return
	}
	// Best-effort Firebase user delete. If it fails, the local data is
	// already gone — the user just can't re-register with the same email
	// until Firebase's account is cleaned up manually or expires.
	if firebaseUID != "" && fbauth.Auth != nil {
		if err := fbauth.Auth.DeleteUser(context.Background(), firebaseUID); err != nil {
			log.Printf("tenant delete: failed to delete Firebase user %s: %v", firebaseUID, err)
		}
	}
	c.JSON(http.StatusOK, gin.H{"ok": true})
}

// joinStrings is strings.Join without pulling the strings package into this
// file just for one call.
func joinStrings(ss []string, sep string) string {
	out := ""
	for i, s := range ss {
		if i > 0 {
			out += sep
		}
		out += s
	}
	return out
}

// ToggleOrchestration enables/disables orchestration mode on a channel
func (h *Handler) ToggleOrchestration(c *gin.Context) {
	tenantID := c.GetString("tenant_id")
	channelID := c.Param("id")

	var req struct {
		OrchestrationMode bool `json:"orchestration_mode"`
	}
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Invalid request body"})
		return
	}

	var count int
	_ = database.DB.Get(&count, "SELECT count(*) FROM public.channels WHERE id=$1 AND tenant_id=$2", channelID, tenantID)
	if count == 0 {
		c.JSON(http.StatusNotFound, gin.H{"error": "Channel not found"})
		return
	}

	_, err := database.DB.Exec("UPDATE public.channels SET orchestration_mode = $1 WHERE id = $2", req.OrchestrationMode, channelID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to update orchestration mode"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"success": true})
}
