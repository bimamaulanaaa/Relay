package metrics

import (
	"errors"
	"log"
	"net/http"
	"os"
	"time"

	"github.com/prometheus/client_golang/prometheus/promhttp"
)

const defaultAddr = ":9091"

// StartServer serves GET /metrics on METRICS_ADDR (default ":9091") from a
// listener of its own and returns the server so main can shut it down.
//
// It is separate from the public router on purpose: compose does not publish
// this port, so only containers on the compose network (Alloy) can scrape
// it, while anything routed to :3000 from the internet never sees it.
//
// A failure to listen is logged, not fatal: losing metrics must never take
// the API down with it.
func StartServer() *http.Server {
	addr := os.Getenv("METRICS_ADDR")
	if addr == "" {
		addr = defaultAddr
	}

	mux := http.NewServeMux()
	mux.Handle("GET /metrics", promhttp.Handler())

	srv := &http.Server{
		Addr:              addr,
		Handler:           mux,
		ReadHeaderTimeout: 5 * time.Second,
		ReadTimeout:       10 * time.Second,
		WriteTimeout:      30 * time.Second,
	}
	go func() {
		log.Printf("Serving metrics on %s/metrics", addr)
		if err := srv.ListenAndServe(); err != nil && !errors.Is(err, http.ErrServerClosed) {
			log.Printf("[Metrics] server on %s stopped: %v", addr, err)
		}
	}()
	return srv
}
