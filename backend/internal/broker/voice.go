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
	b = append(b, "\n\n=== HOW YOU WRITE ===\n"...)
	b = append(b, "Match this operator's voice EXACTLY — their tone, greetings, sign-offs, message length, and vocabulary. Do NOT paraphrase into a more formal style. When facts are needed (prices, policies, dates, numbers), take them ONLY from the Knowledge Base above — never invent one just to keep the voice.\n\n"...)
	for _, p := range pairs {
		b = append(b, "Customer: "...)
		b = append(b, p.In...)
		b = append(b, "\nYou: "...)
		b = append(b, p.Out...)
		b = append(b, "\n---\n"...)
	}
	return string(b)
}
