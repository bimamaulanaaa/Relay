package dashboard

import (
	"net/http"
	"strconv"

	"github.com/bimamaulanaaa/WHY/backend/internal/database"
	"github.com/gin-gonic/gin"
)

type Handler struct{}

func NewHandler() *Handler { return &Handler{} }

// GetStats returns the six core operational metrics shown on the revamped
// dashboard. All time-windowed queries use a single `period` parameter
// (default 7d, clamped 1..365). Everything else is "right now".
//
// Response shape is the contract with frontend/src/app/dashboard/page.tsx —
// keep this and the React file in sync.
func (h *Handler) GetStats(c *gin.Context) {
	tenantID := c.GetString("tenant_id")
	schema := database.FormatTenantSchema(tenantID)
	if schema == "" {
		c.JSON(http.StatusUnauthorized, gin.H{"error": "Invalid tenant"})
		return
	}

	periodDays, err := strconv.Atoi(c.DefaultQuery("period", "7"))
	if err != nil || periodDays < 1 || periodDays > 365 {
		periodDays = 7
	}
	period := strconv.Itoa(periodDays) // safe to interpolate — bounded int

	// --- 1. AI HANDLING RATE ---
	// A conversation counts as "AI-handled" if it had ≥1 INBOUND message in the
	// period AND has no escalation row. "Escalated" = at least one escalation
	// recorded against it (the new escalations table). Conversations with only
	// OUTBOUND messages are excluded (broadcasts shouldn't skew the rate).
	var aiHandling struct {
		AIOnly     int `db:"ai_only"     json:"ai_only_conversations"`
		Escalated  int `db:"escalated"   json:"escalated_conversations"`
		Total      int `db:"total"       json:"total_conversations"`
	}
	_ = database.DB.Get(&aiHandling, `
		WITH active_convs AS (
			SELECT DISTINCT c.id
			FROM `+schema+`.conversations c
			JOIN `+schema+`.messages m ON m.conversation_id = c.id
			WHERE m.direction = 'INBOUND'
			  AND m.timestamp >= NOW() - INTERVAL '`+period+` days'
		)
		SELECT
			COUNT(*) FILTER (WHERE NOT escalated) AS ai_only,
			COUNT(*) FILTER (WHERE escalated)     AS escalated,
			COUNT(*)                              AS total
		FROM (
			SELECT
				ac.id,
				EXISTS(SELECT 1 FROM `+schema+`.escalations e WHERE e.conversation_id = ac.id) AS escalated
			FROM active_convs ac
		) sub
	`)
	var aiHandlingRate float64
	if aiHandling.Total > 0 {
		aiHandlingRate = float64(aiHandling.AIOnly) / float64(aiHandling.Total)
	}

	// --- 2. ESCALATIONS ---
	// Count + trend (daily) + top reasons.
	var escalationsCount int
	_ = database.DB.Get(&escalationsCount, `
		SELECT COUNT(*) FROM `+schema+`.escalations
		WHERE escalated_at >= NOW() - INTERVAL '`+period+` days'
	`)
	var escalationsTrend []struct {
		Date  string `db:"date"  json:"date"`
		Count int    `db:"count" json:"count"`
	}
	_ = database.DB.Select(&escalationsTrend, `
		SELECT TO_CHAR(escalated_at, 'YYYY-MM-DD') AS date, COUNT(*) AS count
		FROM `+schema+`.escalations
		WHERE escalated_at >= NOW() - INTERVAL '`+period+` days'
		GROUP BY date ORDER BY date
	`)
	if escalationsTrend == nil {
		escalationsTrend = []struct {
			Date  string `db:"date"  json:"date"`
			Count int    `db:"count" json:"count"`
		}{}
	}
	var escalationsTopReasons []struct {
		Reason string `db:"reason" json:"reason"`
		Count  int    `db:"count"  json:"count"`
	}
	_ = database.DB.Select(&escalationsTopReasons, `
		SELECT reason, COUNT(*) AS count
		FROM `+schema+`.escalations
		WHERE escalated_at >= NOW() - INTERVAL '`+period+` days'
		GROUP BY reason ORDER BY count DESC LIMIT 10
	`)
	if escalationsTopReasons == nil {
		escalationsTopReasons = []struct {
			Reason string `db:"reason" json:"reason"`
			Count  int    `db:"count"  json:"count"`
		}{}
	}

	// --- 3. OPEN CONVERSATIONS ---
	// Right-now snapshot (not period-bounded) grouped by channel.
	// `unread_total` here is the sum across open conversations, not a deduped
	// inbox count — matches the inbox left-rail badge that operators look at.
	var openByChannel []struct {
		ChannelID   string `db:"channel_id"   json:"channel_id"`
		ChannelName string `db:"channel_name" json:"channel_name"`
		Open        int    `db:"open"         json:"open"`
		Unread      int    `db:"unread"       json:"unread"`
	}
	_ = database.DB.Select(&openByChannel, `
		SELECT
			c.channel_id::text AS channel_id,
			COALESCE(ch.name, '(deleted)') AS channel_name,
			COUNT(*)                              AS open,
			COALESCE(SUM(c.unread_count), 0)::int AS unread
		FROM `+schema+`.conversations c
		LEFT JOIN public.channels ch ON ch.id = c.channel_id
		WHERE c.status = 'OPEN'
		GROUP BY c.channel_id, ch.name
		ORDER BY open DESC
	`)
	if openByChannel == nil {
		openByChannel = []struct {
			ChannelID   string `db:"channel_id"   json:"channel_id"`
			ChannelName string `db:"channel_name" json:"channel_name"`
			Open        int    `db:"open"         json:"open"`
			Unread      int    `db:"unread"       json:"unread"`
		}{}
	}
	var openTotal, unreadTotal int
	for _, r := range openByChannel {
		openTotal += r.Open
		unreadTotal += r.Unread
	}

	// --- 4. RESPONSE TIME ---
	// Median + p90 in seconds between an INBOUND message and the next OUTBOUND
	// from an AI agent on the same conversation. `agent_id IS NOT NULL` is the
	// AI-vs-operator filter; if the broker forgets to stamp agent_id the row
	// silently drops out — fail-closed by design (better to miss data than to
	// average operator-typed replies into the AI's response-time metric).
	var responseTime struct {
		Median float64 `db:"median" json:"median_seconds"`
		P90    float64 `db:"p90"    json:"p90_seconds"`
		N      int     `db:"n"      json:"sample_size"`
	}
	_ = database.DB.Get(&responseTime, `
		WITH pairs AS (
			SELECT EXTRACT(EPOCH FROM (
				(SELECT MIN(m2.timestamp)
				 FROM `+schema+`.messages m2
				 WHERE m2.conversation_id = m1.conversation_id
				   AND m2.direction = 'OUTBOUND'
				   AND m2.agent_id IS NOT NULL
				   AND m2.timestamp > m1.timestamp
				) - m1.timestamp)
			)::float AS dt
			FROM `+schema+`.messages m1
			WHERE m1.direction = 'INBOUND'
			  AND m1.timestamp >= NOW() - INTERVAL '`+period+` days'
		)
		SELECT
			COALESCE(percentile_cont(0.5) WITHIN GROUP (ORDER BY dt), 0) AS median,
			COALESCE(percentile_cont(0.9) WITHIN GROUP (ORDER BY dt), 0) AS p90,
			COUNT(dt)::int AS n
		FROM pairs WHERE dt IS NOT NULL AND dt > 0
	`)

	// --- 5. CONNECTED DEVICES ---
	// One row per WhatsApp channel for this tenant. last_activity_at is the
	// most recent message timestamp (inbound or outbound) — surfaces silent
	// disconnections faster than just trusting the CONNECTED status flag.
	var devices []struct {
		ChannelID      string  `db:"channel_id"       json:"channel_id"`
		Name           string  `db:"name"             json:"name"`
		DeviceID       *string `db:"device_id"        json:"device_id"`
		Status         string  `db:"status"           json:"status"`
		LastActivityAt *string `db:"last_activity_at" json:"last_activity_at"`
	}
	_ = database.DB.Select(&devices, `
		SELECT
			ch.id::text AS channel_id,
			ch.name,
			ch.config->>'device_id' AS device_id,
			ch.status,
			(SELECT MAX(m.timestamp)::text
			 FROM `+schema+`.messages m
			 JOIN `+schema+`.conversations c ON c.id = m.conversation_id
			 WHERE c.channel_id = ch.id) AS last_activity_at
		FROM public.channels ch
		WHERE ch.tenant_id = $1
		ORDER BY ch.status DESC, ch.name ASC
	`, tenantID)
	if devices == nil {
		devices = []struct {
			ChannelID      string  `db:"channel_id"       json:"channel_id"`
			Name           string  `db:"name"             json:"name"`
			DeviceID       *string `db:"device_id"        json:"device_id"`
			Status         string  `db:"status"           json:"status"`
			LastActivityAt *string `db:"last_activity_at" json:"last_activity_at"`
		}{}
	}

	// --- 6. TOOL USAGE ---
	// Top tools by call count. send_image, escalate_to_human, ask_other_agent,
	// and any ai_integrations the operator wired up all show up here under
	// the same tool_name the LLM sees, so the panel reads as "what's the AI
	// actually using." Limit 12 keeps it sensible.
	var toolUsage []struct {
		ToolName  string `db:"tool_name"  json:"tool_name"`
		Count     int    `db:"count"      json:"count"`
		Succeeded int    `db:"succeeded"  json:"succeeded"`
		Failed    int    `db:"failed"     json:"failed"`
	}
	_ = database.DB.Select(&toolUsage, `
		SELECT
			tool_name,
			COUNT(*)::int                              AS count,
			COUNT(*) FILTER (WHERE succeeded)::int     AS succeeded,
			COUNT(*) FILTER (WHERE NOT succeeded)::int AS failed
		FROM `+schema+`.tool_calls
		WHERE called_at >= NOW() - INTERVAL '`+period+` days'
		GROUP BY tool_name
		ORDER BY count DESC LIMIT 12
	`)
	if toolUsage == nil {
		toolUsage = []struct {
			ToolName  string `db:"tool_name"  json:"tool_name"`
			Count     int    `db:"count"      json:"count"`
			Succeeded int    `db:"succeeded"  json:"succeeded"`
			Failed    int    `db:"failed"     json:"failed"`
		}{}
	}

	c.JSON(http.StatusOK, gin.H{
		"period_days": periodDays,
		"ai_handling": gin.H{
			"rate":                   aiHandlingRate,
			"ai_only_conversations":  aiHandling.AIOnly,
			"escalated_conversations": aiHandling.Escalated,
			"total_conversations":    aiHandling.Total,
		},
		"escalations": gin.H{
			"count":       escalationsCount,
			"trend":       escalationsTrend,
			"top_reasons": escalationsTopReasons,
		},
		"open_conversations": gin.H{
			"total":         openTotal,
			"unread_total":  unreadTotal,
			"by_channel":    openByChannel,
		},
		"response_time": responseTime,
		"devices":       devices,
		"tool_usage":    toolUsage,
	})
}
