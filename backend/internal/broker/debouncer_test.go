package broker

import (
	"sync"
	"testing"
	"time"
)

func newTestDebouncer() *debouncer {
	return &debouncer{keys: make(map[string]*keyState)}
}

// runLog records which runs started, in order, and whether any two for the
// same key overlapped.
type runLog struct {
	mu      sync.Mutex
	order   []string
	active  int
	overlap bool
	started chan string
}

func newRunLog() *runLog { return &runLog{started: make(chan string, 16)} }

// run returns a fn that logs itself and blocks until release is closed (or
// returns at once for a nil release). superseded, when non-nil, receives what
// the debouncer reported for key just before the fn returned.
func (l *runLog) run(d *debouncer, key, name string, release <-chan struct{}, superseded *bool) func() {
	return func() {
		l.mu.Lock()
		l.order = append(l.order, name)
		l.active++
		if l.active > 1 {
			l.overlap = true
		}
		l.mu.Unlock()
		l.started <- name

		if release != nil {
			<-release
		}
		if superseded != nil {
			*superseded = d.Superseded(key)
		}

		l.mu.Lock()
		l.active--
		l.mu.Unlock()
	}
}

func (l *runLog) wantStart(t *testing.T, want string) {
	t.Helper()
	select {
	case got := <-l.started:
		if got != want {
			t.Fatalf("run %q started, want %q", got, want)
		}
	case <-time.After(2 * time.Second):
		t.Fatalf("run %q never started", want)
	}
}

func (l *runLog) wantNoStart(t *testing.T, within time.Duration) {
	t.Helper()
	select {
	case got := <-l.started:
		t.Fatalf("run %q started while an earlier run for the key was still executing", got)
	case <-time.After(within):
	}
}

func waitIdle(t *testing.T, d *debouncer) {
	t.Helper()
	deadline := time.Now().Add(2 * time.Second)
	for {
		d.mu.Lock()
		n := len(d.keys)
		d.mu.Unlock()
		if n == 0 {
			return
		}
		if time.Now().After(deadline) {
			t.Fatalf("debouncer still tracks %d key(s)", n)
		}
		time.Sleep(5 * time.Millisecond)
	}
}

func TestDebouncerQueuesRunThatComesDueDuringAnother(t *testing.T) {
	d := newTestDebouncer()
	l := newRunLog()
	release := make(chan struct{})
	var firstSuperseded, secondSuperseded bool

	d.Schedule("conv", 10*time.Millisecond, l.run(d, "conv", "first", release, &firstSuperseded))
	l.wantStart(t, "first")
	if d.Superseded("conv") {
		t.Error("Superseded before any newer message")
	}

	// The customer writes again while first is still waiting on the LLM.
	d.Schedule("conv", 10*time.Millisecond, l.run(d, "conv", "second", nil, &secondSuperseded))
	l.wantNoStart(t, 150*time.Millisecond)

	close(release)
	l.wantStart(t, "second")
	waitIdle(t, d)

	if !firstSuperseded {
		t.Error("first run was not told a newer message arrived while it ran")
	}
	if secondSuperseded {
		t.Error("second run reported superseded, but nothing arrived during it")
	}
	if l.overlap {
		t.Error("two runs for the same key overlapped")
	}
}

func TestDebouncerNewWindowReplacesQueuedRun(t *testing.T) {
	d := newTestDebouncer()
	l := newRunLog()
	release := make(chan struct{})

	d.Schedule("conv", 10*time.Millisecond, l.run(d, "conv", "first", release, nil))
	l.wantStart(t, "first")
	d.Schedule("conv", 10*time.Millisecond, l.run(d, "conv", "second", nil, nil))
	time.Sleep(50 * time.Millisecond) // second's window closes; it queues
	// A third message reopens the window before first finishes.
	d.Schedule("conv", 150*time.Millisecond, l.run(d, "conv", "third", nil, nil))

	close(release)
	l.wantStart(t, "third")
	waitIdle(t, d)

	l.mu.Lock()
	defer l.mu.Unlock()
	if got := l.order; len(got) != 2 || got[1] != "third" {
		t.Errorf("runs = %v, want [first third]: the queued run is covered by the newer window", got)
	}
}

func TestDebouncerKeysRunIndependently(t *testing.T) {
	d := newTestDebouncer()
	l := newRunLog()
	release := make(chan struct{})
	defer close(release)

	d.Schedule("a", 10*time.Millisecond, l.run(d, "a", "a", release, nil))
	l.wantStart(t, "a")
	other := newRunLog()
	d.Schedule("b", 10*time.Millisecond, other.run(d, "b", "b", nil, nil))
	other.wantStart(t, "b")
}

func TestDebouncerFlush(t *testing.T) {
	d := newTestDebouncer()
	l := newRunLog()
	release := make(chan struct{})

	// "busy" has a run in flight and a newer message still in its window;
	// "idle" only has a message in its window.
	d.Schedule("busy", 10*time.Millisecond, l.run(d, "busy", "busy-1", release, nil))
	l.wantStart(t, "busy-1")
	d.Schedule("busy", time.Hour, l.run(d, "busy", "busy-2", nil, nil))
	d.Schedule("idle", time.Hour, l.run(d, "idle", "idle", nil, nil))

	flushed := make(chan struct{})
	go func() {
		d.Flush()
		close(flushed)
	}()
	l.wantStart(t, "idle")
	l.wantNoStart(t, 100*time.Millisecond) // busy-2 waits for busy-1
	select {
	case <-flushed:
		t.Fatal("Flush returned while a run was still executing")
	default:
	}

	close(release)
	l.wantStart(t, "busy-2")
	select {
	case <-flushed:
	case <-time.After(2 * time.Second):
		t.Fatal("Flush never returned")
	}
	waitIdle(t, d)
}
