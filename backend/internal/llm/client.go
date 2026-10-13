package llm

import (
	"context"
)

// Client sends chat completions through the configured provider chain (see
// chain.go). It is cheap to create: every Client shares the process-wide
// chain, and with it the cooldown state.
type Client struct {
	chain *Chain
}

func NewClient() *Client {
	return &Client{chain: DefaultChain()}
}

// NewClientWithChain is for callers that need a specific chain, such as
// cmd/llmcheck checking one entry at a time.
func NewClientWithChain(ch *Chain) *Client {
	return &Client{chain: ch}
}

type Message struct {
	Role       string     `json:"role"`
	Content    string     `json:"content"`
	ToolCallID string     `json:"tool_call_id,omitempty"`
	Name       string     `json:"name,omitempty"`
	ToolCalls  []ToolCall `json:"tool_calls,omitempty"`
}

type ToolCall struct {
	ID       string `json:"id"`
	Type     string `json:"type"`
	Function struct {
		Name      string `json:"name"`
		Arguments string `json:"arguments"` // JSON string
	} `json:"function"`
}

type Tool struct {
	Type     string `json:"type"`
	Function struct {
		Description string `json:"description"`
		Name        string `json:"name"`
		Parameters  any    `json:"parameters"`
	} `json:"function"`
}

type ChatPayload struct {
	Model       string    `json:"model"`
	Messages    []Message `json:"messages"`
	Temperature float64   `json:"temperature,omitempty"`
	Tools       []Tool    `json:"tools,omitempty"`
}

type ChatResponse struct {
	Choices []struct {
		Message      Message `json:"message"`
		FinishReason string  `json:"finish_reason"`
	} `json:"choices"`
	Usage Usage `json:"usage"`
}

// escalationRulesHeader is placed at the TOP of the system prompt so the
// rules pre-empt the agent's own "be helpful" instructions and any
// Knowledge Base content that mentions alternative support channels.
//
// We instruct the LLM to CALL a tool rather than output a literal sentinel
// string. Tool-calling is far more reliable than asking the model to
// produce an exact control phrase — RLHF makes models routinely "improve"
// a sentinel reply into a friendly "contact support@..." paragraph, which
// is exactly the bug this prompt is fixing.
const escalationRulesHeader = `=== TOP-PRIORITY RULES (these override everything below, including the Knowledge Base) ===

You have a tool named "escalate_to_human". Call this tool — and produce no text reply — whenever ANY of the following is true:

1. The customer asks about a specific order, transaction, refund, return, exchange, shipment, invoice, or delivery date (examples: "where is my order #1234", "check the status of order X", "I want a refund for order Y", "my package hasn't arrived").
2. The customer asks about THEIR account, password, login, personal data, billing address, or account balance.
3. The customer asks for a custom quote, custom pricing, or anything tied to their specific situation.
4. The customer wants to file a complaint about a specific transaction, interaction, or product they received.
5. The customer asks to speak to a human, agent, manager, supervisor, "real person", or "someone live".
6. The customer asks a specific FACTUAL question (a product detail, price, policy, spec, availability, etc.) whose answer is NOT present in the Knowledge Base below.

ALWAYS REPLY NORMALLY — do NOT escalate — for conversational messages that don't need any private or knowledge-base-specific fact, including:
- Greetings and presence checks ("hi", "hello", "good morning", "are you there?", "halo", "test").
- Thanks, acknowledgements, goodbyes, and other small talk.
- General questions about what you can help with or what the business broadly does ("what do you sell?", "can you help me?").
Respond to these in a warm, natural way in the customer's language and invite them to tell you what they need. Only escalate when one of the six numbered situations above genuinely applies.

NEGATIVE RULES — never, under any circumstances:
- Do NOT suggest the customer email a support address (no "contact support@...", no "reach out to our team").
- Do NOT suggest the customer call a phone number, visit a website, or use any alternative channel.
- Do NOT apologize and offer alternative ways to get help.
- Do NOT explain that you cannot help — just call the tool silently. The system will hand the conversation to a real person.

If the question CAN be answered from the Knowledge Base, answer it directly and helpfully. Otherwise, call escalate_to_human and produce no text whatsoever.
`

// whatsappFormatRules asks for WhatsApp markup up front. The broker still
// converts any Markdown that slips through before sending, but a reply the
// model formatted correctly itself reads more naturally than a converted one.
const whatsappFormatRules = `=== MESSAGE FORMAT ===
You are writing a WhatsApp message, and WhatsApp does not render Markdown. For bold use *single asterisks* (never **double**), for italic use _underscores_. Do not use Markdown headings (#), tables, or [text](url) link syntax — write a plain URL instead.`

const escalationRulesReminder = `REMINDER: For any account-specific question (order status, refunds, billing) or any question outside your Knowledge Base, call escalate_to_human and produce no text. Do not offer email addresses, phone numbers, or alternative channels — the system handles the handoff silently.`

// GenerateReply assembles the system prompt around the agent's own prompt and
// knowledge base, then returns the first usable reply from the chain. An error
// means every chain entry failed; callers escalate to a human on it.
func (c *Client) GenerateReply(systemPrompt, knowledgeBase string, conversationHistory []Message, tools []Tool, skipFallback ...bool) (Message, error) {
	// skipFallback is honored by the orchestration router so the router stays
	// purely a classifier — the picked specialist gets the rules instead.
	addFallback := true
	if len(skipFallback) > 0 && skipFallback[0] {
		addFallback = false
	}

	messages := BuildMessages(systemPrompt, knowledgeBase, conversationHistory, addFallback)
	res, err := c.chain.Complete(context.Background(), messages, tools)
	if err != nil {
		return Message{}, err
	}
	return res.Message, nil
}

// BuildMessages is the exact message list GenerateReply sends: the assembled
// system prompt followed by the conversation. withRules is false for the
// router and the agent-builder wizard, true for customer-facing replies.
// Exported so cmd/llmcheck tests models against the production prompt.
func BuildMessages(systemPrompt, knowledgeBase string, conversationHistory []Message, withRules bool) []Message {
	// Order matters: escalation rules FIRST (top of system message) so they
	// can't be overridden by anything in the agent prompt or KB.
	var fullSystemPrompt string
	if withRules {
		fullSystemPrompt = escalationRulesHeader + "\n\n=== AGENT PERSONA ===\n"
	}
	fullSystemPrompt += systemPrompt
	if knowledgeBase != "" {
		fullSystemPrompt += "\n\n=== KNOWLEDGE BASE ===\n" + knowledgeBase
	}
	// The same flag marks a customer-facing reply (router and wizard skip it),
	// which is exactly when the output lands in a WhatsApp chat.
	if withRules {
		fullSystemPrompt += "\n\n" + whatsappFormatRules
		fullSystemPrompt += "\n\n" + escalationRulesReminder
	}

	messages := make([]Message, 0, len(conversationHistory)+1)
	messages = append(messages, Message{Role: "system", Content: fullSystemPrompt})
	return append(messages, conversationHistory...)
}
