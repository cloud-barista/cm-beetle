package ratelimit

import (
	"context"
	"errors"
	"fmt"
	"strings"
	"sync"
	"testing"
	"time"
)

func TestErrLimitedAndRetryAfter(t *testing.T) {
	if got := (&ErrLimited{RetryAfter: 1500 * time.Millisecond}).Error(); !strings.Contains(got, "1.5s") {
		t.Fatalf("Error() = %q, want duration", got)
	}

	if d, ok := RetryAfter(nil); ok || d != 0 {
		t.Fatalf("RetryAfter(nil) = (%v, %v), want (0, false)", d, ok)
	}
	if d, ok := RetryAfter(errors.New("other")); ok || d != 0 {
		t.Fatalf("RetryAfter(other) = (%v, %v), want (0, false)", d, ok)
	}

	direct := &ErrLimited{RetryAfter: 2 * time.Second}
	if d, ok := RetryAfter(direct); !ok || d != 2*time.Second {
		t.Fatalf("RetryAfter(direct) = (%v, %v), want (2s, true)", d, ok)
	}

	wrapped := fmt.Errorf("upstream: %w", direct)
	if d, ok := RetryAfter(wrapped); !ok || d != 2*time.Second {
		t.Fatalf("RetryAfter(wrapped) = (%v, %v), want (2s, true)", d, ok)
	}
}

func TestRetryAfterSeconds(t *testing.T) {
	cases := []struct {
		name string
		in   time.Duration
		want int
	}{
		{name: "negative", in: -time.Second, want: 1},
		{name: "zero", in: 0, want: 1},
		{name: "sub-second", in: 250 * time.Millisecond, want: 1},
		{name: "exact", in: 3 * time.Second, want: 3},
		{name: "fractional rounds up", in: 2100 * time.Millisecond, want: 3},
	}
	for _, tc := range cases {
		t.Run(tc.name, func(t *testing.T) {
			if got := RetryAfterSeconds(tc.in); got != tc.want {
				t.Fatalf("RetryAfterSeconds(%v) = %d, want %d", tc.in, got, tc.want)
			}
		})
	}
}

func TestCooldownAllowAndEviction(t *testing.T) {
	cd := NewCooldown(40*time.Millisecond, 0, 0)
	defer cd.Stop()

	if allowed, retry := cd.Allow("k1"); !allowed || retry != 0 {
		t.Fatalf("first Allow(k1) = (%v, %v), want (true, 0)", allowed, retry)
	}
	if allowed, retry := cd.Allow("k1"); allowed || retry <= 0 {
		t.Fatalf("second Allow(k1) = (%v, %v), want (false, >0)", allowed, retry)
	}
	// Calling while limited must not consume the next slot.
	if allowed, retry := cd.Allow("k1"); allowed || retry <= 0 {
		t.Fatalf("third Allow(k1) = (%v, %v), want (false, >0)", allowed, retry)
	}
	// Independent keys do not share cooldown state.
	if allowed, retry := cd.Allow("k2"); !allowed || retry != 0 {
		t.Fatalf("Allow(k2) = (%v, %v), want (true, 0)", allowed, retry)
	}

	time.Sleep(55 * time.Millisecond)
	if allowed, retry := cd.Allow("k1"); !allowed || retry != 0 {
		t.Fatalf("Allow(k1) after interval = (%v, %v), want (true, 0)", allowed, retry)
	}

	// Verify background cleanup evicts stale entries and stops cleanly.
	cleaning := NewCooldown(20*time.Millisecond, 25*time.Millisecond, 15*time.Millisecond)
	if allowed, _ := cleaning.Allow("stale"); !allowed {
		t.Fatalf("expected initial allow on cleaning cooldown")
	}
	time.Sleep(60 * time.Millisecond)
	cleaning.mu.Lock()
	_, stillPresent := cleaning.limiters["stale"]
	cleaning.mu.Unlock()
	if stillPresent {
		t.Fatalf("expected stale entry to be evicted")
	}
	cleaning.Stop()
}

func TestCooldownConcurrent(t *testing.T) {
	cd := NewCooldown(100*time.Millisecond, 0, 0)
	defer cd.Stop()

	var wg sync.WaitGroup
	allowedCount := make(chan int, 16)
	for i := 0; i < 16; i++ {
		wg.Add(1)
		go func() {
			defer wg.Done()
			if ok, _ := cd.Allow("shared"); ok {
				allowedCount <- 1
			}
		}()
	}
	wg.Wait()
	close(allowedCount)

	total := 0
	for n := range allowedCount {
		total += n
	}
	if total != 1 {
		t.Fatalf("concurrent Allow(shared) admitted %d calls, want 1", total)
	}
}

func TestPacerWait(t *testing.T) {
	interval := 30 * time.Millisecond
	p := NewPacer(interval)
	if got := p.Interval(); got != interval {
		t.Fatalf("Interval() = %v, want %v", got, interval)
	}

	// Pre-canceled context fails immediately.
	canceled, cancel := context.WithCancel(context.Background())
	cancel()
	if err := p.Wait(canceled); !errors.Is(err, context.Canceled) {
		t.Fatalf("Wait(canceled) = %v, want context.Canceled", err)
	}

	// First call returns immediately.
	start := time.Now()
	if err := p.Wait(context.Background()); err != nil {
		t.Fatalf("first Wait() error = %v", err)
	}

	// Deadline shorter than delay returns *ErrLimited immediately without consuming the slot.
	shortCtx, shortCancel := context.WithTimeout(context.Background(), 5*time.Millisecond)
	defer shortCancel()
	err := p.Wait(shortCtx)
	if retry, ok := RetryAfter(err); !ok || retry <= 0 {
		t.Fatalf("Wait(short deadline) = %v, want *ErrLimited with positive RetryAfter", err)
	}
	if elapsed := time.Since(start); elapsed >= interval {
		t.Fatalf("Wait(short deadline) blocked for %v, expected immediate return", elapsed)
	}

	// Mid-wait cancellation returns context.Canceled.
	midCtx, midCancel := context.WithCancel(context.Background())
	go func() {
		time.Sleep(5 * time.Millisecond)
		midCancel()
	}()
	if err := p.Wait(midCtx); !errors.Is(err, context.Canceled) {
		t.Fatalf("Wait(mid-cancel) = %v, want context.Canceled", err)
	}

	// Waiting with no deadline blocks until the next slot is ready.
	if err := p.Wait(context.Background()); err != nil {
		t.Fatalf("paced Wait() error = %v", err)
	}
	if elapsed := time.Since(start); elapsed < interval-5*time.Millisecond {
		t.Fatalf("paced Wait() completed too fast: %v (interval %v)", elapsed, interval)
	}
}
