package agents

// Voice cloning: import a WhatsApp chat export, extract style examples, and
// store them on the agent so the LLM middleware injects them as few-shot
// prompts. See internal/waimport for the parser and the doc at
// deploy/voice-agent-method.md (not committed) for the "why".
//
// Two-phase flow keeps the UX simple:
//   1. POST without self_sender  → parse, return the list of unique sender
//      names + counts so the operator can pick which one is themselves.
//   2. POST with self_sender     → re-parse (idempotent), extract pairs where
//      the operator replied to someone, sample 25 at random, persist.
// DELETE clears the column, taking the agent back to plain business-persona
// mode.
//
// Everything about the pairs is hidden from the UI ("black box") per product
// decision — the only knobs are import and remove.

import (
	"encoding/json"
	"io"
	"math/rand"
	"net/http"
	"time"

	"github.com/gin-gonic/gin"

	"github.com/bimamaulanaaa/WHY/backend/internal/billing"
	"github.com/bimamaulanaaa/WHY/backend/internal/database"
	"github.com/bimamaulanaaa/WHY/backend/internal/waimport"
)

// hard limits chosen to keep the per-request token budget bounded and the
// upload cheap on our nginx + api stack. See parser.go for per-example
// character trimming.
const (
	voiceMaxUploadBytes = 25 * 1024 * 1024 // 25 MB, matches nginx client_max_body_size
	voiceSampleSize     = 25               // few-shot examples kept per agent
	voiceLowDataWarnAt  = 20               // warn (don't refuse) below this
)

// ImportVoice handles both phases:
//   - "phase 1" (multipart form, `file` only): parse + return senders
//   - "phase 2" (`file` + `self_sender`):    parse + save 25 pairs
func (h *Handler) ImportVoice(c *gin.Context) {
	tenantID := c.GetString("tenant_id")
	agentID := c.Param("id")
	schema := database.FormatTenantSchema(tenantID)
	if schema == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid tenant"})
		return
	}

	// Plan gate: voice cloning is Pro+. Bail early before we touch the
	// upload so a Starter user gets a fast 402 instead of a long parse.
	plan := billing.CurrentPlan(c.Request.Context(), tenantID)
	if !plan.Voice {
		c.JSON(http.StatusPaymentRequired, gin.H{
			"error":         "plan_feature_locked",
			"message":       "Voice cloning is available on Pro and Business plans.",
			"current_plan":  plan.ID,
			"required_plan": billing.PlanPro,
		})
		return
	}

	// Cap the request body so a huge upload can't chew memory. Nginx also
	// enforces this via client_max_body_size; belt-and-braces here.
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, voiceMaxUploadBytes)

	file, _, err := c.Request.FormFile("file")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "file is required"})
		return
	}
	defer file.Close()

	raw, err := io.ReadAll(file)
	if err != nil {
		c.JSON(http.StatusRequestEntityTooLarge, gin.H{"error": "file too large or unreadable"})
		return
	}

	msgs, err := waimport.Parse(raw)
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "could not parse WhatsApp export: " + err.Error()})
		return
	}

	self := c.Request.FormValue("self_sender")

	// Phase 1 — no self_sender: hand back the sender list so the UI can pick.
	if self == "" {
		c.JSON(http.StatusOK, gin.H{
			"phase":        "select_sender",
			"senders":      waimport.Senders(msgs),
			"total_messages": len(msgs),
		})
		return
	}

	// Phase 2 — self_sender chosen: extract pairs, sample, save.
	pairs := waimport.PairsForSelf(msgs, self)
	if len(pairs) == 0 {
		c.JSON(http.StatusBadRequest, gin.H{
			"error": "no reply pairs found for that sender — did you pick the right name?",
		})
		return
	}

	// Random source seeded per-call — no need for security-grade randomness
	// for training-example selection.
	r := rand.New(rand.NewSource(time.Now().UnixNano()))
	sampled := waimport.SamplePairs(pairs, voiceSampleSize, r)

	sampledJSON, err := json.Marshal(sampled)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "could not serialise examples"})
		return
	}

	// Guard the SQL identifier via FormatTenantSchema above; agentID is a
	// UUID param that gin already extracted — pass it parameterised.
	_, err = database.DB.Exec(
		"UPDATE "+schema+".ai_agents SET style_examples = $1::jsonb, updated_at = CURRENT_TIMESTAMP WHERE id = $2",
		string(sampledJSON), agentID,
	)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to save voice"})
		return
	}

	// Count self-messages so the UI can show the low-data warning banner.
	selfMsgs := 0
	for _, m := range msgs {
		if m.Sender == self {
			selfMsgs++
		}
	}

	c.JSON(http.StatusOK, gin.H{
		"phase":       "saved",
		"stored":      len(sampled),
		"pairs_found": len(pairs),
		"self_messages": selfMsgs,
		"low_data":    selfMsgs < voiceLowDataWarnAt,
	})
}

// DeleteVoice wipes the style_examples column so the agent stops replying
// in the operator's voice on the next inbound message.
func (h *Handler) DeleteVoice(c *gin.Context) {
	tenantID := c.GetString("tenant_id")
	agentID := c.Param("id")
	schema := database.FormatTenantSchema(tenantID)
	if schema == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid tenant"})
		return
	}
	_, err := database.DB.Exec(
		"UPDATE "+schema+".ai_agents SET style_examples = '[]'::jsonb, updated_at = CURRENT_TIMESTAMP WHERE id = $1",
		agentID,
	)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "failed to remove voice"})
		return
	}
	c.JSON(http.StatusOK, gin.H{"ok": true})
}

// VoiceStatus tells the UI whether an agent currently has a voice loaded
// (without exposing the actual pairs — black-box per product decision).
func (h *Handler) VoiceStatus(c *gin.Context) {
	tenantID := c.GetString("tenant_id")
	agentID := c.Param("id")
	schema := database.FormatTenantSchema(tenantID)
	if schema == "" {
		c.JSON(http.StatusBadRequest, gin.H{"error": "invalid tenant"})
		return
	}
	var raw []byte
	err := database.DB.Get(&raw, "SELECT style_examples FROM "+schema+".ai_agents WHERE id=$1", agentID)
	if err != nil {
		c.JSON(http.StatusNotFound, gin.H{"error": "agent not found"})
		return
	}
	var arr []waimport.Pair
	_ = json.Unmarshal(raw, &arr)
	c.JSON(http.StatusOK, gin.H{"has_voice": len(arr) > 0, "count": len(arr)})
}
