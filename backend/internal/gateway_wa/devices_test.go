package gateway_wa

import (
	"context"
	"sync/atomic"
	"testing"
	"time"
)

func TestCountConnectedSplitsByState(t *testing.T) {
	up := map[string]bool{"a": true, "b": false, "c": true}
	connected, disconnected, err := countConnected(context.Background(), []string{"a", "b", "c"},
		func(_ context.Context, id string) bool { return up[id] })
	if err != nil {
		t.Fatalf("err = %v", err)
	}
	if connected != 2 || disconnected != 1 {
		t.Errorf("got %d connected / %d disconnected, want 2 / 1", connected, disconnected)
	}
}

// A pass that runs out of time must not report the unchecked numbers as
// disconnected: the disconnect alert would read that as real drops.
func TestCountConnectedDiscardsAPassCutShort(t *testing.T) {
	ctx, cancel := context.WithTimeout(context.Background(), 50*time.Millisecond)
	defer cancel()
	slow := func(ctx context.Context, _ string) bool {
		<-ctx.Done()
		return false
	}
	if _, _, err := countConnected(ctx, []string{"a", "b", "c", "d", "e"}, slow); err == nil {
		t.Fatal("want an error when the deadline cut the pass short")
	}
}

func TestCountConnectedChecksInParallel(t *testing.T) {
	var inFlight, peak atomic.Int32
	check := func(context.Context, string) bool {
		n := inFlight.Add(1)
		for {
			p := peak.Load()
			if n <= p || peak.CompareAndSwap(p, n) {
				break
			}
		}
		time.Sleep(20 * time.Millisecond)
		inFlight.Add(-1)
		return true
	}
	ids := make([]string, 3*deviceCheckParallel)
	for i := range ids {
		ids[i] = string(rune('a' + i))
	}
	connected, _, err := countConnected(context.Background(), ids, check)
	if err != nil {
		t.Fatalf("err = %v", err)
	}
	if connected != len(ids) {
		t.Errorf("connected = %d, want %d", connected, len(ids))
	}
	if p := peak.Load(); p < 2 || p > deviceCheckParallel {
		t.Errorf("peak concurrent checks = %d, want 2..%d", p, deviceCheckParallel)
	}
}
