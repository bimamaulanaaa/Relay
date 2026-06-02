package auth

import (
	"net/http"
	"sync"
	"time"

	"github.com/gin-gonic/gin"
)

// rateLimiter is an in-memory token-bucket per (route, client-ip). Suitable
// for a single-process deployment; replace with Redis-backed limiter when
// horizontally scaled.
type bucket struct {
	tokens     float64
	lastRefill time.Time
}

type rateLimiter struct {
	mu       sync.Mutex
	buckets  map[string]*bucket
	capacity float64
	// refillPerSec is the steady-state allowance — tokens regenerate at this
	// rate per second.
	refillPerSec float64
}

func newRateLimiter(capacity, refillPerSec float64) *rateLimiter {
	return &rateLimiter{
		buckets:      make(map[string]*bucket),
		capacity:     capacity,
		refillPerSec: refillPerSec,
	}
}

func (r *rateLimiter) allow(key string) bool {
	r.mu.Lock()
	defer r.mu.Unlock()
	now := time.Now()
	b := r.buckets[key]
	if b == nil {
		b = &bucket{tokens: r.capacity, lastRefill: now}
		r.buckets[key] = b
	}
	elapsed := now.Sub(b.lastRefill).Seconds()
	b.tokens += elapsed * r.refillPerSec
	if b.tokens > r.capacity {
		b.tokens = r.capacity
	}
	b.lastRefill = now
	if b.tokens < 1 {
		return false
	}
	b.tokens--
	return true
}

// authLimiter is shared across the auth endpoints: 5 requests burst, refilled
// at 1 per 6 seconds (~10/min sustained per IP). Tight enough to slow
// credential stuffing while leaving room for honest retries.
var authLimiter = newRateLimiter(5, 1.0/6.0)

// AuthRateLimit guards login/register/google endpoints. Keyed by route+IP
// so a slow-burn attempt against one endpoint does not consume budget for
// another.
func AuthRateLimit() gin.HandlerFunc {
	return func(c *gin.Context) {
		key := c.FullPath() + "|" + c.ClientIP()
		if !authLimiter.allow(key) {
			c.AbortWithStatusJSON(http.StatusTooManyRequests, gin.H{"error": "Too many requests, slow down"})
			return
		}
		c.Next()
	}
}
