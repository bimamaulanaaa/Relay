package llm

import (
	"bytes"
	"encoding/json"
	"fmt"
	"net/http"
)

type Client struct {
	APIKey string
}

func NewClient() *Client {
	return &Client{
		APIKey: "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",
	}
}

type Message struct {
	Role    string `json:"role"`
	Content string `json:"content"`
}

type ChatPayload struct {
	Model       string    `json:"model"`
	Messages    []Message `json:"messages"`
	Temperature float64   `json:"temperature,omitempty"`
}

type ChatResponse struct {
	Choices []struct {
		Message struct {
			Content string `json:"content"`
		} `json:"message"`
	} `json:"choices"`
}

func (c *Client) GenerateReply(systemPrompt, knowledgeBase string, conversationHistory []Message) (string, error) {
	if c.APIKey == "" {
		return "", fmt.Errorf("OPENAI_API_KEY is not set")
	}

	fullSystemPrompt := systemPrompt
	if knowledgeBase != "" {
		fullSystemPrompt += "\n\nKnowledge Base Instructions:\n" + knowledgeBase
	}

	fullSystemPrompt += "\n\nCRITICAL INSTRUCTION: If the user's inquiry cannot be confidently answered using the provided Knowledge Base, or if they explicitly ask for a human agent, you MUST reply with exactly the phrase: LOW_CONFIDENCE_FALLBACK"

	messages := []Message{
		{Role: "system", Content: fullSystemPrompt},
	}
	messages = append(messages, conversationHistory...)

	payload := ChatPayload{
		Model:       "arcee-ai/trinity-large-preview:free",
		Messages:    messages,
		Temperature: 0.3,
	}

	body, err := json.Marshal(payload)
	if err != nil {
		return "", err
	}

	req, err := http.NewRequest("POST", "https://openrouter.ai/api/v1/chat/completions", bytes.NewBuffer(body))
	if err != nil {
		return "", err
	}
	req.Header.Set("Content-Type", "application/json")
	req.Header.Set("Authorization", "Bearer "+c.APIKey)
	req.Header.Set("HTTP-Referer", "http://localhost:3000") // Required by OpenRouter
	req.Header.Set("X-Title", "SatuChat")                   // Required by OpenRouter

	client := &http.Client{}
	resp, err := client.Do(req)
	if err != nil {
		return "", err
	}
	defer resp.Body.Close()

	if resp.StatusCode != http.StatusOK {
		var errRes map[string]interface{}
		json.NewDecoder(resp.Body).Decode(&errRes)
		return "", fmt.Errorf("OpenAI API error: %v", errRes)
	}

	var chatRes ChatResponse
	if err := json.NewDecoder(resp.Body).Decode(&chatRes); err != nil {
		return "", err
	}

	if len(chatRes.Choices) == 0 {
		return "", fmt.Errorf("no response from OpenAI")
	}

	return chatRes.Choices[0].Message.Content, nil
}
