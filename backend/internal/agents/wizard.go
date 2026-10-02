package agents

import (
	"context"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"path/filepath"
	"regexp"
	"strings"
	"time"

	"github.com/bimamaulanaaa/WHY/backend/internal/knowledge"
	"github.com/bimamaulanaaa/WHY/backend/internal/llm"
	"github.com/gin-gonic/gin"
)

// WizardChat drives a chat-based agent-creation flow as an alternative to the
// manual form. The frontend posts the full message history each turn (the
// endpoint is stateless); we ask the LLM to either keep interviewing the
// operator or, once it has enough info, emit a <DRAFT>...</DRAFT> JSON block.
// When that block appears we strip it from the visible reply, parse it, and
// return done=true so the UI can prefill the regular create/edit form.
//
// The wizard never collects API keys, tokens, or other credentials in chat —
// it only records which integrations the operator *wants* (suggested_integrations)
// and a free-text channel hint. The actual credential entry / OAuth happens in
// the existing secure form UI after the draft hands off. While integrations
// are unavailable (integrationsAvailable) the wizard doesn't raise them at all
// and suggested_integrations is always empty.

type wizardMessage struct {
	Role    string `json:"role"`
	Content string `json:"content"`
}

type wizardReq struct {
	Messages []wizardMessage `json:"messages"`
}

type wizardDraft struct {
	Name                  string   `json:"name"`
	Description           string   `json:"description"`
	SystemPrompt          string   `json:"system_prompt"`
	KnowledgeBase         string   `json:"knowledge_base"`
	SuggestedIntegrations []string `json:"suggested_integrations"`
	SuggestedChannelHint  string   `json:"suggested_channel_hint"`
}

type wizardResp struct {
	Reply string       `json:"reply"`
	Draft *wizardDraft `json:"draft"`
	Done  bool         `json:"done"`
}

// integrationsAvailable gates tool integrations, which the UI still shows as
// "coming soon". While false the wizard must not suggest them, so
// sanitizeIntegrations drops whatever the model returns. When flipping it,
// also restore the tools guidance in wizardSystemPrompt.
const integrationsAvailable = false

// validIntegrationIDs mirrors the provider catalog in
// frontend/src/lib/integrationProviders.ts plus the HTTP_REQUEST custom tile.
// Unknown values from the model are silently dropped so a hallucinated provider
// can't reach the UI's switch.
var validIntegrationIDs = map[string]bool{
	"GMAIL":         true,
	"GOOGLE_SHEETS": true,
	"GOOGLE_DOCS":   true,
	"HTTP_REQUEST":  true,
}

const wizardSystemPrompt = `You are a friendly, open-minded setup assistant inside Relay — a WhatsApp tool where businesses build AI agents that auto-reply to their WhatsApp contacts. Help the user design ANY kind of agent they want: customer support, sales, bookings, FAQ, lead qualification, a personal concierge, an internal helper — whatever they describe. Do not assume it must be a customer-service bot.

Follow the user's lead. There is NO fixed script and NO required list of questions. Adapt to what they tell you:
- If they already describe what they want in detail, go straight to drafting — don't interrogate them.
- If they're vague or just say "I want an agent", ask what they're trying to achieve and let them steer.
- Ask follow-up questions ONLY when something genuinely important for the agent is missing, and keep them natural. Mix in more than one question if it flows better; you don't have to ask exactly one at a time.
- Respect their preferences. If they want a specific personality, language, behavior, rules, or scope, honor it rather than forcing your own structure.

Things that USUALLY make a good agent (gather what's relevant, skip what isn't): what the agent is for, the business/context, who it talks to, the tone/personality, any key facts or rules it must follow, and which language the agent should reply to its customers in. Unless the user has already made it clear, ASK which language (or languages) the agent should use when replying to customers — this is separate from the language YOU are chatting in. The user may attach documents or images to enrich the agent. When the user attaches a document, its extracted text is given to you inline in a section marked "[Attached document: <name>]" — READ it and use its contents to understand the business and to draft a better agent (fold the key facts into the knowledge_base). Images can't be read here (the agent sends them by caption later); just acknowledge them. All attached files are also uploaded to the agent automatically after this chat.

Tool integrations (sending email, Google Sheets or Docs, connecting to other apps or systems) are coming soon to Relay and are NOT available yet. Never suggest, offer, or promise them, and never ask whether the agent needs them. If the user asks for something that would need one (e.g. saving orders to a spreadsheet, emailing a summary, checking stock in another system), say briefly that integrations are coming soon, then keep designing the agent without it — and don't write instructions into the agent that depend on one.

Have a real, thorough conversation. Don't rush to finish — the operator stays in control and will click a "Create Agent" button themselves when they're satisfied, so there is no penalty for continuing to discuss and refine. After you've drafted the agent, KEEP going if the user has more to add or wants changes: acknowledge their feedback and emit an UPDATED <DRAFT> block reflecting the latest changes each turn the draft meaningfully changes. Ask "Anything you'd like to adjust, or shall we go with this?" rather than declaring the process over.

Reply in the same language the user writes in (Indonesian if they write Indonesian, English if they write English, etc.). Keep messages friendly and concise.

CRITICAL — NEVER ask the operator to paste, type, or share any API key, token, password, secret, client ID, or credential in this chat. If a user volunteers a secret (e.g. pastes something that looks like a key or token), you MUST immediately and explicitly tell them: stop — do not share keys or passwords here, and treat that one as compromised and rotate it. Say this before continuing; never repeat or echo the secret back.

Do NOT use the words "system prompt", "temperature", "LLM", "model", "RAG", "embeddings", or "API key" with the operator. Keep it plain.

When (and ONLY when) you have enough to draft a useful agent, end your final message with a fenced block exactly like this:

<DRAFT>
{
  "name": "Short agent name (max 40 chars)",
  "description": "One-sentence description of what this agent specializes in (used for routing)",
  "system_prompt": "The full instruction the AI will follow, written in second person, tailored to whatever the user asked for (role, personality, scope, language, rules). Fold in whatever relevant details they gave and instruct it to never invent facts it doesn't know. Do NOT add any instruction about escalation, handing off to a human, or a fallback phrase — the platform enforces that automatically and separately; just focus on the agent's persona and knowledge.",
  "knowledge_base": "A short plain-text paragraph of the key facts the user gave you. Empty string if none.",
  "suggested_integrations": [],
  "suggested_channel_hint": "Short description of which WhatsApp channel they mentioned, or empty string."
}
</DRAFT>

Rules for the draft:
- suggested_integrations must always be [] — tool integrations are not available yet.
- Never put credentials, URLs with secrets, or tokens anywhere in the draft.
- The text BEFORE the <DRAFT> block must be a friendly natural-language summary that also invites more changes, like "Here's a first draft of your agent — you can click Create Agent whenever you're happy, or tell me what to adjust." Do not mention JSON or the word DRAFT in that text.
- Emit the <DRAFT> block once you have enough to build something useful, and RE-EMIT an updated block whenever the user asks for changes afterward. The operator clicks "Create Agent" themselves, so a draft is never final — treat each one as a work-in-progress they can keep refining. Never emit a partial or empty draft.`

var draftBlockRe = regexp.MustCompile(`(?s)<DRAFT>\s*(\{.*?\})\s*</DRAFT>`)

func (h *Handler) WizardChat(c *gin.Context) {
	var req wizardReq
	if err := c.ShouldBindJSON(&req); err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": err.Error()})
		return
	}
	if len(req.Messages) == 0 {
		c.JSON(http.StatusBadRequest, gin.H{"error": "messages required"})
		return
	}

	history := make([]llm.Message, 0, len(req.Messages))
	for _, m := range req.Messages {
		role := m.Role
		if role != "user" && role != "assistant" {
			role = "user"
		}
		history = append(history, llm.Message{Role: role, Content: m.Content})
	}

	client := llm.NewClient()
	// skipFallback=true: the escalation-rules header is meant for customer-facing
	// replies, not for our setup bot, so don't prepend it.
	reply, err := client.GenerateReply(wizardSystemPrompt, "", history, nil, true)
	if err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "AI is unavailable right now. Please try again in a moment."})
		return
	}

	resp := wizardResp{Reply: reply.Content}

	if match := draftBlockRe.FindStringSubmatch(reply.Content); len(match) == 2 {
		var d wizardDraft
		if err := json.Unmarshal([]byte(match[1]), &d); err == nil && strings.TrimSpace(d.SystemPrompt) != "" {
			d.SuggestedIntegrations = sanitizeIntegrations(d.SuggestedIntegrations)
			resp.Draft = &d
			resp.Done = true
			resp.Reply = strings.TrimSpace(draftBlockRe.ReplaceAllString(reply.Content, ""))
			if resp.Reply == "" {
				resp.Reply = "All set — I've drafted the agent for you. Review it on the next screen and tweak anything you want before saving."
			}
		}
	}

	c.JSON(http.StatusOK, resp)
}

const maxWizardParseBytes = 5 * 1024 * 1024 // 5 MB

var wizardParseExt = map[string]bool{
	".pdf": true, ".txt": true, ".md": true,
	".doc": true, ".docx": true, ".html": true, ".htm": true,
	".csv": true, ".xlsx": true, ".pptx": true,
}

// WizardParse extracts the text of a single document the operator attached in
// the setup chat so the wizard AI can actually read it. The file is parsed in a
// scratch dir and deleted immediately; nothing is persisted here (the real
// upload to the agent's knowledge base happens after the draft is saved). The
// extracted text is truncated so a huge file can't blow up the chat context.
func (h *Handler) WizardParse(c *gin.Context) {
	c.Request.Body = http.MaxBytesReader(c.Writer, c.Request.Body, maxWizardParseBytes)

	file, err := c.FormFile("file")
	if err != nil {
		c.JSON(http.StatusBadRequest, gin.H{"error": "File is required or too large"})
		return
	}
	if file.Size > maxWizardParseBytes {
		c.JSON(http.StatusRequestEntityTooLarge, gin.H{"error": "File exceeds 5MB limit"})
		return
	}

	ext := strings.ToLower(filepath.Ext(file.Filename))
	if !wizardParseExt[ext] {
		c.JSON(http.StatusBadRequest, gin.H{"error": "Unsupported file type"})
		return
	}

	tmpDir := "uploads/wizard_tmp"
	os.MkdirAll(tmpDir, os.ModePerm)
	tmpPath := filepath.Join(tmpDir, fmt.Sprintf("wiz_%d%s", time.Now().UnixNano(), ext))
	if err := c.SaveUploadedFile(file, tmpPath); err != nil {
		c.JSON(http.StatusInternalServerError, gin.H{"error": "Failed to save file"})
		return
	}
	defer os.Remove(tmpPath)

	ctx, cancel := context.WithTimeout(c.Request.Context(), 90*time.Second)
	defer cancel()

	text, err := knowledge.ParseFileToText(ctx, tmpPath)
	if err != nil {
		c.JSON(http.StatusBadGateway, gin.H{"error": "Could not read that document right now."})
		return
	}

	const maxChars = 12000
	text = strings.TrimSpace(text)
	truncated := false
	if len(text) > maxChars {
		text = text[:maxChars]
		truncated = true
	}

	c.JSON(http.StatusOK, gin.H{"text": text, "truncated": truncated})
}

func sanitizeIntegrations(in []string) []string {
	if !integrationsAvailable {
		return []string{}
	}
	seen := map[string]bool{}
	out := make([]string, 0, len(in))
	for _, v := range in {
		id := strings.ToUpper(strings.TrimSpace(v))
		if validIntegrationIDs[id] && !seen[id] {
			seen[id] = true
			out = append(out, id)
		}
	}
	return out
}
