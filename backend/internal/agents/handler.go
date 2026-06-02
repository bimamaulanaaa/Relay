package agents

import (
	"net/http"

	"github.com/gin-gonic/gin"
	"github.com/bimamaulanaaa/WHY/backend/internal/database"
)

type Handler struct{}

func NewHandler() *Handler {
	return &Handler{}
}

type AgentReq struct {
	Name          string `json:"name" binding:"required"`
	SystemPrompt  string `json:"system_prompt"`
	KnowledgeBase string `json:"knowledge_base"`
	Status        *bool  `json:"status"`
}

func (h *Handler) List(c *gin.Context) {
	tenantID := c.GetString("tenant_id")
	schema := database.FormatTenantSchema(tenantID)

	query := `SELECT id::text, name, system_prompt, knowledge_base, status FROM ` + schema + `.ai_agents ORDER BY created_at DESC`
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

	status := true
	if req.Status != nil {
		status = *req.Status
	}

	query := `
        INSERT INTO ` + schema + `.ai_agents (name, system_prompt, knowledge_base, status)
        VALUES ($1, $2, $3, $4) RETURNING id::text
    `
	var id string
	err := database.DB.QueryRow(query, req.Name, req.SystemPrompt, req.KnowledgeBase, status).Scan(&id)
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
        SET name = $1, system_prompt = $2, knowledge_base = $3, status = $4, updated_at = CURRENT_TIMESTAMP
        WHERE id = $5
    `
	_, err := database.DB.Exec(query, req.Name, req.SystemPrompt, req.KnowledgeBase, status, agentID)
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
