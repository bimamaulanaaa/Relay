package dashboard

import (
	"net/http"
	"strconv"

	"github.com/gin-gonic/gin"
	"github.com/bimamaulanaaa/WHY/backend/internal/database"
)

type Handler struct{}

func NewHandler() *Handler { return &Handler{} }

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
	period := strconv.Itoa(periodDays) // safe to interpolate

	// 1. Total chats per day for the period
	var dailyChats []struct {
		Date  string `db:"date" json:"date"`
		Count int    `db:"count" json:"count"`
	}
	database.DB.Select(&dailyChats, `
		SELECT TO_CHAR(created_at, 'YYYY-MM-DD') as date, COUNT(*) as count
		FROM `+schema+`.conversations
		WHERE created_at >= NOW() - INTERVAL '`+period+` days'
		GROUP BY date ORDER BY date
	`)

	// 2. Total unique customers
	var totalCustomers int
	database.DB.Get(&totalCustomers, `SELECT COUNT(DISTINCT contact_id) FROM `+schema+`.conversations`)

	// 3. Total conversations
	var totalConversations int
	database.DB.Get(&totalConversations, `SELECT COUNT(*) FROM `+schema+`.conversations`)

	// 4. Channel distribution
	var channelDist []struct {
		Type  string `db:"type" json:"type"`
		Count int    `db:"count" json:"count"`
	}
	database.DB.Select(&channelDist, `
		SELECT ch.type, COUNT(c.id) as count
		FROM `+schema+`.conversations c
		JOIN public.channels ch ON c.channel_id = ch.id
		GROUP BY ch.type
	`)

	// 5. Peak hours heatmap (hour of day × day of week)
	var peakHours []struct {
		Hour    int `db:"hour" json:"hour"`
		Weekday int `db:"weekday" json:"weekday"`
		Count   int `db:"count" json:"count"`
	}
	database.DB.Select(&peakHours, `
		SELECT 
			EXTRACT(HOUR FROM created_at)::int as hour,
			EXTRACT(DOW FROM created_at)::int as weekday,
			COUNT(*) as count
		FROM `+schema+`.messages
		WHERE direction = 'INBOUND'
		GROUP BY hour, weekday
		ORDER BY weekday, hour
	`)

	// 6. First Response Time (avg seconds between first inbound and first outbound)
	var avgResponseSeconds float64
	database.DB.Get(&avgResponseSeconds, `
		SELECT COALESCE(AVG(EXTRACT(EPOCH FROM (out_time - in_time))), 0)
		FROM (
			SELECT 
				conv_id,
				MIN(CASE WHEN direction='INBOUND' THEN timestamp END) as in_time,
				MIN(CASE WHEN direction='OUTBOUND' THEN timestamp END) as out_time
			FROM (
				SELECT m.conversation_id as conv_id, m.direction, m.timestamp
				FROM `+schema+`.messages m
			) t
			GROUP BY conv_id
			HAVING MIN(CASE WHEN direction='INBOUND' THEN timestamp END) IS NOT NULL
			   AND MIN(CASE WHEN direction='OUTBOUND' THEN timestamp END) IS NOT NULL
		) frt
		WHERE out_time > in_time
	`)

	c.JSON(http.StatusOK, gin.H{
		"period_days":          period,
		"total_conversations":  totalConversations,
		"total_customers":      totalCustomers,
		"avg_response_seconds": avgResponseSeconds,
		"daily_chats":          dailyChats,
		"channel_distribution": channelDist,
		"peak_hours":           peakHours,
	})
}
