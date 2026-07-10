package broker

// withVoiceBlock appends a HOW YOU WRITE section to an agent's system prompt
// when style_examples is non-empty. Called from processAIAutoReply and
// executeSpecialistAgent right after loading the agent row.
//
// The block goes AFTER the persona (not before) so the persona still frames
// "who you are" first, and the voice examples act as tone reinforcement. The
// escalation guardrail in llm/client.go already forbids inventing facts
// outside the knowledge base, which is the load-bearing safety property when
// voice-cloning is on — the AI will confidently invent prices in the right
// voice unless facts are strictly locked to the KB.

import (
	"encoding/json"
)

type voicePair struct {
	In  string `json:"in"`
	Out string `json:"out"`
}

func withVoiceBlock(systemPrompt string, raw []byte) string {
	if len(raw) == 0 {
		return systemPrompt
	}
	var pairs []voicePair
	if err := json.Unmarshal(raw, &pairs); err != nil || len(pairs) == 0 {
		return systemPrompt
	}

	var b []byte
	b = append(b, systemPrompt...)
	b = append(b, "\n\n=== HOW YOU WRITE (this overrides your default tone) ===\n"...)
	b = append(b, "Reply in the voice shown in the examples below. Copy their register, message length, greetings, sign-offs, slang, typos, and use of emojis. This is a hard override — even if the business role above would normally call for a more polished or formal customer-service tone, you MUST match the examples' style. If the examples are casual, be casual. If they use short bursts, use short bursts. If they say \"halooo kak\", so do you.\n\nSTYLE ≠ FACTS. Prices, policies, product names, dates, and numbers come ONLY from the Knowledge Base above — never invent one just to keep the voice. If a fact isn't in the KB, escalate as normal.\n\n"...)
	for _, p := range pairs {
		b = append(b, "Customer: "...)
		b = append(b, p.In...)
		b = append(b, "\nYou: "...)
		b = append(b, p.Out...)
		b = append(b, "\n---\n"...)
	}
	return string(b)
}
