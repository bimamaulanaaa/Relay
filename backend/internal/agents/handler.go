package agents

import (
	"encoding/json"
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/bimamaulanaaa/WHY/backend/internal/billing"
	"github.com/bimamaulanaaa/WHY/backend/internal/database"
)

type Handler struct{}

func NewHandler() *Handler {
	return &Handler{}
}

type AgentReq struct {
	Name          string `json:"name" binding:"required"`
	Description   string `json:"description"`
	SystemPrompt  string `json:"system_prompt"`
	KnowledgeBase string `json:"knowledge_base"`
	Status        *bool  `json:"status"`
}

func (h *Handler) List(c *gin.Context) {
	tenantID := c.GetString("tenant_id")
	schema := database.FormatTenantSchema(tenantID)

	query := `SELECT id::text, name, description, system_prompt, knowledge_base, status FROM ` + schema + `.ai_agents ORDER BY created_at DESC`
	rows, err := database.DB.Queryx(query)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
		return
	}
	defer rows.Close()

	var agents []map[string]interface{}
	for rows.Next() {
		res := make(map[string]interface{})
		rows.MapScan(res)
		
		// Some drivers return []byte for strings
		for k, v := range res {
			if b, ok := v.([]byte); ok {
				res[k] = string(b)
			}
		}

		agents = append(agents, res)
	}

	if agents == nil {
		agents = []map[string]interface{}{}
	}

	c.JSON(http.StatusOK, agents)
}

func (h *Handler) Create(c *gin.Context) {
	tenantID := c.GetString("tenant_id")
	schema := database.FormatTenantSchema(tenantID)

	var req AgentReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// Plan gate: refuse when the tenant is already at their agent cap.
	plan := billing.CurrentPlan(c.Request.Context(), tenantID)
	if plan.MaxAgents >= 0 {
		var count int
		_ = database.DB.Get(&count, "SELECT COUNT(*) FROM "+schema+".ai_agents")
		if count >= plan.MaxAgents {
			c.JSON(http.StatusPaymentRequired, gin.H{
				"error":         "plan_limit_reached",
				"message":       "Your plan allows a maximum of " + strconv.Itoa(plan.MaxAgents) + " agent(s). Upgrade to add more.",
				"current_plan":  plan.ID,
				"required_plan": billing.NextPlanID(plan.ID),
			})
			return
		}
	}

	status := true
	if req.Status != nil {
		status = *req.Status
	}

	query := `
        INSERT INTO ` + schema + `.ai_agents (name, description, system_prompt, knowledge_base, status)
        VALUES ($1, $2, $3, $4, $5) RETURNING id::text
    `
	var id string
	err := database.DB.QueryRow(query, req.Name, req.Description, req.SystemPrompt, req.KnowledgeBase, status).Scan(&id)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to create agent"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"success": true, "id": id})
}

func (h *Handler) Update(c *gin.Context) {
	tenantID := c.GetString("tenant_id")
	agentID := c.Param("id")
	schema := database.FormatTenantSchema(tenantID)

	var req AgentReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	status := true
	if req.Status != nil {
		status = *req.Status
	}

	query := `
        UPDATE ` + schema + `.ai_agents
        SET name = $1, description = $2, system_prompt = $3, knowledge_base = $4, status = $5, updated_at = CURRENT_TIMESTAMP
        WHERE id = $6
    `
	_, err := database.DB.Exec(query, req.Name, req.Description, req.SystemPrompt, req.KnowledgeBase, status, agentID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to update agent"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"success": true})
}

func (h *Handler) Delete(c *gin.Context) {
	tenantID := c.GetString("tenant_id")
	agentID := c.Param("id")
	schema := database.FormatTenantSchema(tenantID)

	query := `DELETE FROM ` + schema + `.ai_agents WHERE id = $1`
	_, err := database.DB.Exec(query, agentID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to delete agent"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"success": true})
}

type IntegrationReq struct {
	Type            string                 `json:"type" binding:"required"`
	Name            string                 `json:"name" binding:"required"`
	Credentials     map[string]interface{} `json:"credentials"`
	Config          map[string]interface{} `json:"config"`
	ToolName        string                 `json:"tool_name" binding:"required"`
	ToolDescription string                 `json:"tool_description" binding:"required"`
	ToolParameters  map[string]interface{} `json:"tool_parameters"`
	Permissions     string                 `json:"permissions"`
}

func (h *Handler) ListIntegrations(c *gin.Context) {
	tenantID := c.GetString("tenant_id")
	agentID := c.Param("id")
	schema := database.FormatTenantSchema(tenantID)

	query := `SELECT id::text, type, name, credentials, config, tool_name, tool_description, tool_parameters, permissions, status FROM ` + schema + `.ai_integrations WHERE agent_id = $1 ORDER BY created_at DESC`
	rows, err := database.DB.Queryx(query, agentID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Database error"})
		return
	}
	defer rows.Close()

	var integrations []map[string]interface{}
	for rows.Next() {
		var id, typeStr, name, toolName, toolDesc, permissions string
		var credsBytes, configBytes, paramsBytes []byte
		var status bool
		if err := rows.Scan(&id, &typeStr, &name, &credsBytes, &configBytes, &toolName, &toolDesc, &paramsBytes, &permissions, &status); err == nil {
			var creds, config, params map[string]interface{}
			_ = json.Unmarshal(credsBytes, &creds)
			_ = json.Unmarshal(configBytes, &config)
			_ = json.Unmarshal(paramsBytes, &params)
			integrations = append(integrations, map[string]interface{}{
				"id":               id,
				"type":             typeStr,
				"name":             name,
				"credentials":      creds,
				"config":           config,
				"tool_name":        toolName,
				"tool_description": toolDesc,
				"tool_parameters":  params,
				"permissions":      permissions,
				"status":           status,
			})
		}
	}

	if integrations == nil {
		integrations = []map[string]interface{}{}
	}

	c.JSON(http.StatusOK, integrations)
}

func (h *Handler) CreateIntegration(c *gin.Context) {
	tenantID := c.GetString("tenant_id")
	agentID := c.Param("id")
	schema := database.FormatTenantSchema(tenantID)

	var req IntegrationReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}

	// Plan gate: custom tools (HTTP requests, Google integrations, etc.) are
	// Pro+. Google-specific integrations get an additional gate below since
	// they're a subset of "http tools" in Relay's model.
	plan := billing.CurrentPlan(c.Request.Context(), tenantID)
	if !plan.HTTPTools {
		c.JSON(http.StatusPaymentRequired, gin.H{
			"error":         "plan_feature_locked",
			"message":       "Custom tools are available on Pro and Business plans.",
			"current_plan":  plan.ID,
			"required_plan": billing.PlanPro,
		})
		return
	}

	if req.Permissions == "" {
		req.Permissions = "read_only"
	}

	credsBytes, _ := json.Marshal(req.Credentials)
	configBytes, _ := json.Marshal(req.Config)
	paramsBytes, _ := json.Marshal(req.ToolParameters)

	query := `
        INSERT INTO ` + schema + `.ai_integrations (agent_id, type, name, credentials, config, tool_name, tool_description, tool_parameters, permissions)
        VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) RETURNING id::text
    `
	var id string
	err := database.DB.QueryRow(query, agentID, req.Type, req.Name, credsBytes, configBytes, req.ToolName, req.ToolDescription, paramsBytes, req.Permissions).Scan(&id)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to create integration"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"success": true, "id": id})
}

func (h *Handler) DeleteIntegration(c *gin.Context) {
	tenantID := c.GetString("tenant_id")
	agentID := c.Param("id")
	integrationID := c.Param("integrationId")
	schema := database.FormatTenantSchema(tenantID)

	query := `DELETE FROM ` + schema + `.ai_integrations WHERE id = $1 AND agent_id = $2`
	_, err := database.DB.Exec(query, integrationID, agentID)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to delete integration"})
		return
	}

	c.JSON(http.StatusOK, gin.H{"success": true})
}
