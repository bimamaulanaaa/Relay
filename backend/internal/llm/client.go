package llm

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
	"os"
	"time"
)

type Client struct {
	APIKey string
}

func NewClient() *Client {
	return &Client{
		APIKey: os.Getenv("OPENROUTER_API_KEY"),
	}
}

type Message struct {
	Role       string `json:"role"`
	Content    string `json:"content"`
	ToolCallID string `json:"tool_call_id,omitempty"`
	Name       string `json:"name,omitempty"`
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
		Message Message `json:"message"`
	} `json:"choices"`
}

func (c *Client) GenerateReply(systemPrompt, knowledgeBase string, conversationHistory []Message, tools []Tool, skipFallback ...bool) (Message, error) {
	if c.APIKey == "" {
		return Message{}, fmt.Errorf("OPENROUTER_API_KEY is not set")
	}

	fullSystemPrompt := systemPrompt
	if knowledgeBase != "" {
		fullSystemPrompt += "\n\nKnowledge Base Instructions:\n" + knowledgeBase
	}

	// Only add the fallback instruction if not explicitly skipped
	addFallback := true
	if len(skipFallback) > 0 && skipFallback[0] {
		addFallback = false
	}
	if addFallback {
		fullSystemPrompt += "\n\nCRITICAL INSTRUCTION: If the user's inquiry cannot be confidently answered using the provided Knowledge Base, or if they explicitly ask for a human agent, you MUST reply with exactly the phrase: LOW_CONFIDENCE_FALLBACK"
	}

	messages := []Message{
		{Role: "system", Content: fullSystemPrompt},
	}
	messages = append(messages, conversationHistory...)

	payload := ChatPayload{
		Model:       "openai/gpt-4o-mini",
		Messages:    messages,
		Temperature: 0.3,
		Tools:       tools,
	}

	body, err := json.Marshal(payload)
	if err != nil {
		return Message{}, err
	}

	req, err := http.NewRequest("POST", "https://openrouter.ai/api/v1/chat/completions", bytes.NewBuffer(body))
	if err != nil {
		return Message{}, err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+c.APIKey)
	req.Header.Set("HTTP-Referer", "http://localhost:3000") // Required by OpenRouter
	req.Header.Set("X-Title", "WHY")                   // Required by OpenRouter

	client := &http.Client{Timeout: 60 * time.Second}
	resp, err := client.Do(req)
	if err != nil {
		return Message{}, err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		var errRes map[string]interface{}
		json.NewDecoder(resp.Body).Decode(&errRes)
		return Message{}, fmt.Errorf("OpenAI API error: %v", errRes)
	}

	var chatRes ChatResponse
	if err := json.NewDecoder(resp.Body).Decode(&chatRes); err != nil {
		return Message{}, err
	}

	if len(chatRes.Choices) == 0 {
		return Message{}, fmt.Errorf("no response from OpenAI")
	}

	return chatRes.Choices[0].Message, nil
}
