package gateway_wa

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"sync"
	"time"

	"github.com/bimamaulanaaa/WHY/backend/internal/database"
)

// statusClient is for the background device count only. Its short timeout
// keeps one hung device from eating the whole refresh.
var statusClient = &http.Client{Timeout: 5 * time.Second}

// deviceCheckParallel is how many /app/status calls run at once. A hung
// GoWA costs each call its full 5s, so checking one at a time would run a
// handful of numbers past the refresh deadline.
const deviceCheckParallel = 4

// CountDevices reports how many paired WhatsApp numbers GoWA has connected
// right now, and how many it does not, for the relay_wa_devices gauge.
//
// "Paired" is what the plan gate counts: a CONNECTED channel with a phone on
// file. Numbers the owner disconnected on purpose (status DISCONNECTED) are
// not counted at all, and a QR scan still in progress has no phone yet. A
// channel without a stored device_id uses "tenant-<id>", as every send does.
//
// Each number is then checked live with GoWA's /app/status, the same check
// the channels page shows (connected = is_connected && is_logged_in). The
// stored CONNECTED flag alone stays set when WhatsApp drops a session on its
// own, which is exactly the disconnect worth alerting on. As on that page, a
// number GoWA cannot answer for counts as disconnected.
//
// Read-only: unlike GetStatus it never updates the channel row or starts a
// history sync. An error means the count is not trustworthy (the channel
// list could not be read, or ctx ran out before every number was checked),
// and the caller keeps the last value.
func CountDevices(ctx context.Context) (connected, disconnected int, err error) {
	// The last condition drops a row with neither a device_id nor a tenant:
	// its NULL would fail the scan and freeze the gauge for every number.
	var deviceIDs []string
	err = database.DB.SelectContext(ctx, &deviceIDs, `
		SELECT COALESCE(NULLIF(config->>'device_id', ''), 'tenant-' || tenant_id::text)
		FROM public.channels
		WHERE type='WHATSAPP_UNOFFICIAL' AND status='CONNECTED'
		  AND config->>'phone' IS NOT NULL
		  AND COALESCE(NULLIF(config->>'device_id', ''), tenant_id::text) IS NOT NULL`)
	if err != nil {
		return 0, 0, fmt.Errorf("list channels: %w", err)
	}
	return countConnected(ctx, deviceIDs, deviceConnected)
}

// countConnected checks every device, a few at a time.
func countConnected(ctx context.Context, deviceIDs []string, check func(context.Context, string) bool) (connected, disconnected int, err error) {
	var (
		mu  sync.Mutex
		wg  sync.WaitGroup
		sem = make(chan struct{}, deviceCheckParallel)
	)
	for _, id := range deviceIDs {
		wg.Add(1)
		sem <- struct{}{}
		go func(id string) {
			defer func() { <-sem; wg.Done() }()
			up := check(ctx, id)
			mu.Lock()
			if up {
				connected++
			} else {
				disconnected++
			}
			mu.Unlock()
		}(id)
	}
	wg.Wait()

	// A check cut short by our own deadline says nothing about the device.
	// Counting it as disconnected would page someone about a drop that never
	// happened, so the whole pass is discarded instead.
	if err := ctx.Err(); err != nil {
		return 0, 0, fmt.Errorf("checking %d devices: %w", len(deviceIDs), err)
	}
	return connected, disconnected, nil
}

// deviceConnected asks GoWA whether one device's WhatsApp session is up.
func deviceConnected(ctx context.Context, deviceID string) bool {
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, gowaBaseURL+"/app/status", nil)
	if err != nil {
		return false
	}
	req.Header.Set("X-Device-Id", deviceID)

	resp, err := statusClient.Do(req)
	if err != nil {
		return false
	}
	defer resp.Body.Close()

	var data struct {
		Results struct {
			IsConnected bool `json:"is_connected"`
			IsLoggedIn  bool `json:"is_logged_in"`
		} `json:"results"`
	}
	if err := json.NewDecoder(io.LimitReader(resp.Body, 1<<20)).Decode(&data); err != nil {
		return false
	}
	return data.Results.IsConnected && data.Results.IsLoggedIn
}
