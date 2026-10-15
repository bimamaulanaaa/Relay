package metrics

import (
	"context"
	"log"
	"time"
)

// StateSource reads the slow-moving gauges. Either func may be nil.
type StateSource struct {
	// WADevices counts paired WhatsApp numbers by live connection state.
	WADevices func(ctx context.Context) (connected, disconnected int, err error)
	// Tenants counts workspaces.
	Tenants func(ctx context.Context) (int, error)
}

const (
	waDevicesTimeout = 30 * time.Second
	tenantsTimeout   = 10 * time.Second
	logEvery         = time.Minute
)

// RunStateRefresher refreshes relay_wa_devices and relay_tenants right away
// and then every interval, until ctx ends. Run it on its own goroutine.
//
// The values are computed here, in the background, rather than on each
// scrape: counting devices means a GoWA call per number, and a scrape must
// stay cheap and must not hang on a slow gateway. A source that fails keeps
// its last value, and its error is logged at most once a minute.
func RunStateRefresher(ctx context.Context, interval time.Duration, src StateSource) {
	r := &stateRefresher{src: src, now: time.Now, logf: log.Printf}
	r.refresh(ctx)

	t := time.NewTicker(interval)
	defer t.Stop()
	for {
		select {
		case <-ctx.Done():
			return
		case <-t.C:
			r.refresh(ctx)
		}
	}
}

type stateRefresher struct {
	src  StateSource
	now  func() time.Time
	logf func(format string, args ...any)

	devicesLogged time.Time
	tenantsLogged time.Time
}

// refresh does one pass. Each source gets a deadline of its own so a hung
// GoWA cannot stall the tenant count, or the next pass.
func (r *stateRefresher) refresh(ctx context.Context) {
	if r.src.WADevices != nil {
		dctx, cancel := context.WithTimeout(ctx, waDevicesTimeout)
		connected, disconnected, err := r.src.WADevices(dctx)
		cancel()
		if err != nil {
			r.logThrottled(&r.devicesLogged, "[Metrics] counting WhatsApp devices: %v", err)
		} else {
			SetWADevices(connected, disconnected)
		}
	}
	if r.src.Tenants != nil {
		tctx, cancel := context.WithTimeout(ctx, tenantsTimeout)
		n, err := r.src.Tenants(tctx)
		cancel()
		if err != nil {
			r.logThrottled(&r.tenantsLogged, "[Metrics] counting tenants: %v", err)
		} else {
			SetTenants(n)
		}
	}
}

func (r *stateRefresher) logThrottled(last *time.Time, format string, args ...any) {
	now := r.now()
	if !last.IsZero() && now.Sub(*last) < logEvery {
		return
	}
	*last = now
	r.logf(format, args...)
}
