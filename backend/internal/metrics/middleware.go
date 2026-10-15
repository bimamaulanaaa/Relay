package metrics

import (
	"net/http"
	"time"

	"github.com/gin-gonic/gin"
)

// wsRoute is the inbox websocket. Its handler returns only when the socket
// closes, so its "duration" is how long a browser tab stayed open, which
// would swamp every latency panel, and it is not a request in flight.
const wsRoute = "/ws"

// GinMiddleware records relay_http_requests_total, the request duration
// histogram and the in-flight gauge for every request the router sees,
// unmatched ones included (Gin runs global middleware before its 404).
//
// The route label is the route template (c.FullPath(), e.g.
// "/conversations/:id"), never the raw path: the path carries ids, and a
// scanner probing random URLs would create a series per URL.
func GinMiddleware() gin.HandlerFunc {
	return func(c *gin.Context) {
		route := c.FullPath()
		if route == "" {
			route = "unmatched"
		}
		method := methodLabel(c.Request.Method)
		ws := route == wsRoute

		if !ws {
			httpInFlight.Inc()
		}
		start := time.Now()
		finished := false
		defer func() {
			if !ws {
				httpInFlight.Dec()
			}
			status := c.Writer.Status()
			if !finished {
				// A handler panicked. Gin's Recovery, which runs outside this
				// middleware, answers it with a 500 once we return, so the
				// status written so far is not the one the client gets.
				status = http.StatusInternalServerError
			}
			httpRequests.WithLabelValues(method, route, statusClass(status)).Inc()
			if !ws {
				httpDuration.WithLabelValues(method, route).Observe(time.Since(start).Seconds())
			}
		}()

		c.Next()
		finished = true
	}
}

// methodLabel keeps the method label to the methods the API uses, so a
// request with a made-up method cannot mint a series of its own.
func methodLabel(m string) string {
	switch m {
	case http.MethodGet, http.MethodPost, http.MethodPut, http.MethodPatch,
		http.MethodDelete, http.MethodHead, http.MethodOptions:
		return m
	}
	return "OTHER"
}

// statusClass buckets a status code. A 1xx can only be the websocket's 101
// Switching Protocols, a success, so it counts as 2xx.
func statusClass(code int) string {
	switch {
	case code >= 500:
		return "5xx"
	case code >= 400:
		return "4xx"
	case code >= 300:
		return "3xx"
	default:
		return "2xx"
	}
}
