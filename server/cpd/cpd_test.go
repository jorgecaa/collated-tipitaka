package cpd

import (
	"context"
	"errors"
	"testing"
	"time"
)

func resetPace() {
	slots = make(chan struct{}, maxConcurrent)
	paceGate = make(chan struct{}, 1)
	nextAt = time.Time{}
}

func waitUntil(t *testing.T, what string, cond func() bool) {
	t.Helper()
	deadline := time.Now().Add(time.Second)
	for time.Now().Before(deadline) {
		if cond() {
			return
		}
		time.Sleep(time.Millisecond)
	}
	t.Fatalf("timeout waiting for %s", what)
}

func TestAcquireCancelledDuringPaceReleasesSlotAndTurn(t *testing.T) {
	resetPace()
	defer resetPace()
	nextAt = time.Now().Add(200 * time.Millisecond)
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan error, 1)
	go func() {
		release, err := acquire(ctx)
		if release != nil {
			release()
		}
		done <- err
	}()
	waitUntil(t, "acquire waiting its turn", func() bool {
		return len(slots) == 1 && len(paceGate) == 1
	})
	before := nextAt
	cancel()
	if err := <-done; !errors.Is(err, context.Canceled) {
		t.Fatalf("cancelled acquire returned %v, want context.Canceled", err)
	}
	if len(slots) != 0 || len(paceGate) != 0 {
		t.Fatalf("slot or pace gate kept: slots %d, paceGate %d", len(slots), len(paceGate))
	}
	if !nextAt.Equal(before) {
		t.Fatalf("cancelled request consumed its pace turn: nextAt %v, want %v", nextAt, before)
	}
}

func TestAcquireCancelledWaitingForSlot(t *testing.T) {
	resetPace()
	defer resetPace()
	slots <- struct{}{}
	slots <- struct{}{}
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan error, 1)
	go func() {
		release, err := acquire(ctx)
		if release != nil {
			release()
		}
		done <- err
	}()
	cancel()
	if err := <-done; !errors.Is(err, context.Canceled) {
		t.Fatalf("cancelled acquire returned %v, want context.Canceled", err)
	}
	if len(slots) != maxConcurrent || len(paceGate) != 0 {
		t.Fatalf("state after cancelled slot wait: slots %d, paceGate %d", len(slots), len(paceGate))
	}
}

func TestAcquireStartsAndAdvancesPace(t *testing.T) {
	resetPace()
	defer resetPace()
	release, err := acquire(context.Background())
	if err != nil {
		t.Fatalf("acquire: %v", err)
	}
	if len(slots) != 1 {
		t.Fatalf("slots held %d, want 1", len(slots))
	}
	if time.Until(nextAt) <= 0 {
		t.Fatalf("pace not advanced: nextAt %v", nextAt)
	}
	release()
	if len(slots) != 0 {
		t.Fatalf("slot not released: %d held", len(slots))
	}
}
