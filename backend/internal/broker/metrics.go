package broker

import (
	"log"

	"github.com/bimamaulanaaa/WHY/backend/internal/database"
)

// logToolCall records a tool dispatch for the dashboard's tool-usage panel.
// Fire-and-forget: never blocks the customer reply path. Errors are logged
// but never bubbled — losing a metric row is preferable to dropping a reply.
//
// Pass an empty convID if the call wasn't tied to a conversation (e.g. some
// future maintenance tool). Tool name should be the LLM-visible name so the
// dashboard groups it the same way the operator perceives it.
func logToolCall(tenantSchema, convID, toolName string, succeeded bool) {
	if tenantSchema == "" || toolName == "" {
		return
	}
	var convArg interface{} = nil
	if convID != "" {
		convArg = convID
	}
	_, err := database.DB.Exec(
		`INSERT INTO `+tenantSchema+`.tool_calls (conversation_id, tool_name, succeeded) VALUES ($1, $2, $3)`,
		convArg, toolName, succeeded)
	if err != nil {
		log.Printf("[Broker] logToolCall(%s): %v", toolName, err)
	}
}

// logEscalation records a human-handoff event for the dashboard's
// AI-handling-rate, escalation count/trend, and top-reasons panels.
// Fire-and-forget like logToolCall.
func logEscalation(tenantSchema, convID, agentID, reason string) {
	if tenantSchema == "" || convID == "" {
		return
	}
	var agentArg interface{} = nil
	if agentID != "" {
		agentArg = agentID
	}
	_, err := database.DB.Exec(
		`INSERT INTO `+tenantSchema+`.escalations (conversation_id, agent_id, reason) VALUES ($1, $2, $3)`,
		convID, agentArg, reason)
	if err != nil {
		log.Printf("[Broker] logEscalation: %v", err)
	}
}
