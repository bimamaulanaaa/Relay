package llm

// provider is one OpenAI-compatible chat-completions endpoint that LLM_CHAIN
// entries can name. The key itself is read from keyEnv when the chain is
// built, so it never has to appear in LLM_CHAIN or in a log line.
type provider struct {
	baseURL string // without the trailing /chat/completions
	keyEnv  string
	headers map[string]string
}

// providers is the registry LLM_CHAIN draws from. Adding a backend (e.g.
// "groq": https://api.groq.com/openai/v1 with GROQ_API_KEY) is one entry here,
// plus passing its key env through both docker-compose files.
//
// The two NVIDIA entries are the same endpoint under different keys: each key
// has its own free-tier rate limit, so the chain can fall from one to the other.
var providers = map[string]provider{
	"openrouter": {
		baseURL: "https://openrouter.ai/api/v1",
		keyEnv:  "OPENROUTER_API_KEY",
		// OpenRouter attributes traffic to an app by these two headers; they
		// are optional and other providers don't expect them.
		headers: map[string]string{
			"HTTP-Referer": "https://relayai.solutions",
			"X-Title":      "Relay",
		},
	},
	"nvidia_a": {
		baseURL: "https://integrate.api.nvidia.com/v1",
		keyEnv:  "NVIDIA_API_KEY_A",
	},
	"nvidia_b": {
		baseURL: "https://integrate.api.nvidia.com/v1",
		keyEnv:  "NVIDIA_API_KEY_B",
	},
}
