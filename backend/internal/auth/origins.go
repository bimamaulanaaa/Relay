package auth

import (
	"os"
	"strings"
)

// AllowedOrigins parses ALLOWED_ORIGINS into a slice. Falls back to
// http://localhost:8081 in dev when the var is unset so the local stack still
// works without configuration.
func AllowedOrigins() []string {
	raw := os.Getenv("ALLOWED_ORIGINS")
	if raw == "" {
		return []string{"http://localhost:8081"}
	}
	parts := strings.Split(raw, ",")
	out := make([]string, 0, len(parts))
	for _, p := range parts {
		if s := strings.TrimSpace(p); s != "" {
			out = append(out, s)
		}
	}
	return out
}

// IsAllowedOrigin reports whether origin matches the configured allowlist.
func IsAllowedOrigin(origin string) bool {
	if origin == "" {
		return false
	}
	for _, a := range AllowedOrigins() {
		if a == origin {
			return true
		}
	}
	return false
}
