package broker

import (
	"encoding/json"

	"github.com/bimamaulanaaa/WHY/backend/internal/llm"
)

// escalateToolName is the function-call tool the LLM uses to hand the
// conversation to a human. Switching from a literal sentinel string
// (`LOW_CONFIDENCE_FALLBACK`) to a tool call makes escalation reliable —
// RLHF'd models follow tool schemas much more strictly than they follow
// "reply with exactly this phrase" instructions.
const escalateToolName = "escalate_to_human"

// buildEscalateTool returns the tool definition. Description repeats the
// triggering rules so they show up in the model's tool-selection pass
// even if the system prompt is truncated or de-emphasised.
func buildEscalateTool() llm.Tool {
	return llm.Tool{
		Type: "function",
		Function: struct {
			Description string `json:"description"`
			Name        string `json:"name"`
			Parameters  any    `json:"parameters"`
		}{
			Name: escalateToolName,
			Description: "Hand the conversation off to a human operator. Call this tool — and produce NO text reply — whenever the customer asks about: " +
				"order status, refunds, returns, exchanges, shipments, invoices, account-specific information (login, password, balance), custom pricing, " +
				"or whenever they explicitly ask for a human/agent/manager, or for ANY question whose answer is not in the Knowledge Base. " +
				"Do NOT suggest emailing support, calling a number, or visiting another channel — the system handles the handoff silently.",
			Parameters: map[string]interface{}{
				"type": "object",
				"properties": map[string]interface{}{
					"reason": map[string]interface{}{
						"type":        "string",
						"description": "Short reason for the escalation (e.g. 'asked about order #1234', 'requested human agent'). Logged for the operator.",
					},
				},
				"required": []string{},
			},
		},
	}
}

// EscalateTool is the production escalate_to_human definition, exported so
// cmd/llmcheck sends models exactly the tool customers' replies are offered.
func EscalateTool() llm.Tool {
	return buildEscalateTool()
}

// parseEscalateReason extracts the optional `reason` field from the tool
// call arguments. Returns a safe default when args are missing or malformed
// so the operator always gets *some* context in the escalation alert.
func parseEscalateReason(jsonArguments string) string {
	var args struct {
		Reason string `json:"reason"`
	}
	_ = json.Unmarshal([]byte(jsonArguments), &args)
	if args.Reason == "" {
		return "LLM called escalate_to_human (no reason given)"
	}
	return args.Reason
}
