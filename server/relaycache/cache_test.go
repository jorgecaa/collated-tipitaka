package relaycache

import (
	"context"
	"errors"
	"sync/atomic"
	"testing"
	"time"
)

type fetchResult struct {
	a       *Answer
	cookies []string
	err     error
}

func testAnswer(status int, body string) *Answer {
	return &Answer{Status: status, Body: []byte(body)}
}

func waitFor(t *testing.T, what string, cond func() bool) {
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

func pendingWaiters(c *Cache, key string) int {
	c.mu.Lock()
	defer c.mu.Unlock()
	if p := c.pending[key]; p != nil {
		return p.waiters
	}
	return 0
}

func TestFetchContextSharesOneGetAndCancelsOnlyTheWaiter(t *testing.T) {
	c := New(1<<20, time.Hour)
	started := make(chan context.Context, 1)
	release := make(chan struct{})
	var calls atomic.Int32
	get := func(ctx context.Context) (*Answer, []string, error) {
		calls.Add(1)
		started <- ctx
		<-release
		return testAnswer(200, "ok"), []string{"a=b"}, nil
	}
	ctx1, cancel1 := context.WithCancel(context.Background())
	done1 := make(chan fetchResult, 1)
	go func() {
		a, cookies, err := c.FetchContext(ctx1, "k", 0, get)
		done1 <- fetchResult{a, cookies, err}
	}()
	upstreamCtx := <-started
	done2 := make(chan fetchResult, 1)
	go func() {
		a, cookies, err := c.FetchContext(context.Background(), "k", 0, get)
		done2 <- fetchResult{a, cookies, err}
	}()
	waitFor(t, "two waiters", func() bool { return pendingWaiters(c, "k") == 2 })

	cancel1()
	first := <-done1
	if !errors.Is(first.err, context.Canceled) {
		t.Fatalf("cancelled waiter got %v, want context.Canceled", first.err)
	}
	if upstreamCtx.Err() != nil {
		t.Fatalf("upstream cancelled while another waiter remained: %v", upstreamCtx.Err())
	}
	close(release)
	second := <-done2
	if second.err != nil || string(second.a.Body) != "ok" {
		t.Fatalf("second waiter got %+v, want ok", second)
	}
	if second.cookies != nil {
		t.Fatalf("cookies of the first caller given to another waiter: %v", second.cookies)
	}
	if calls.Load() != 1 {
		t.Fatalf("get called %d times, want 1", calls.Load())
	}
	if got := c.Get("k"); got == nil || string(got.Body) != "ok" {
		t.Fatalf("completed answer not cached: %+v", got)
	}
}

func TestFetchContextCancelsUpstreamWhenLastWaiterLeaves(t *testing.T) {
	c := New(1<<20, time.Hour)
	started := make(chan context.Context, 1)
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan error, 1)
	go func() {
		_, _, err := c.FetchContext(ctx, "k", 0, func(up context.Context) (*Answer, []string, error) {
			started <- up
			<-up.Done()
			return nil, nil, up.Err()
		})
		done <- err
	}()
	upstreamCtx := <-started
	cancel()
	if err := <-done; !errors.Is(err, context.Canceled) {
		t.Fatalf("cancelled waiter got %v, want context.Canceled", err)
	}
	waitFor(t, "upstream cancellation", func() bool { return upstreamCtx.Err() == context.Canceled })
	c.mu.Lock()
	_, stillPending := c.pending["k"]
	c.mu.Unlock()
	if stillPending {
		t.Fatal("cancelled fetch left pending")
	}
	if got := c.Get("k"); got != nil {
		t.Fatalf("cancelled fetch was cached: %+v", got)
	}

	var calls atomic.Int32
	answer, _, err := c.FetchContext(context.Background(), "k", 0, func(context.Context) (*Answer, []string, error) {
		calls.Add(1)
		return testAnswer(200, "new"), nil, nil
	})
	if err != nil || string(answer.Body) != "new" || calls.Load() != 1 {
		t.Fatalf("new fetch after cancellation got %+v, err %v, calls %d", answer, err, calls.Load())
	}
}

func TestFetchContextGraceAllowsReturnOrCancels(t *testing.T) {
	c := New(1<<20, time.Hour)
	started := make(chan context.Context, 1)
	release := make(chan struct{})
	var calls atomic.Int32
	get := func(up context.Context) (*Answer, []string, error) {
		calls.Add(1)
		started <- up
		<-release
		return testAnswer(200, "cached"), nil, nil
	}
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan error, 1)
	go func() {
		_, _, err := c.FetchContext(ctx, "return", 50*time.Millisecond, get)
		done <- err
	}()
	upstreamCtx := <-started
	cancel()
	if err := <-done; !errors.Is(err, context.Canceled) {
		t.Fatalf("cancelled waiter got %v", err)
	}
	if upstreamCtx.Err() != nil {
		t.Fatal("upstream cancelled before grace")
	}
	// return within grace: same fetch completes and is cached
	second := make(chan fetchResult, 1)
	go func() {
		a, cookies, err := c.FetchContext(context.Background(), "return", 50*time.Millisecond, get)
		second <- fetchResult{a, cookies, err}
	}()
	waitFor(t, "returning waiter", func() bool { return pendingWaiters(c, "return") == 1 })
	if upstreamCtx.Err() != nil {
		t.Fatal("upstream cancelled although a waiter returned during grace")
	}
	close(release)
	res := <-second
	if res.err != nil || string(res.a.Body) != "cached" || calls.Load() != 1 {
		t.Fatalf("returning waiter got %+v, calls %d", res, calls.Load())
	}

	// nobody returns: cancelled after grace and not cached
	started2 := make(chan context.Context, 1)
	ctx2, cancel2 := context.WithCancel(context.Background())
	done2 := make(chan error, 1)
	go func() {
		_, _, err := c.FetchContext(ctx2, "gone", 15*time.Millisecond, func(up context.Context) (*Answer, []string, error) {
			started2 <- up
			<-up.Done()
			return nil, nil, up.Err()
		})
		done2 <- err
	}()
	upstream2 := <-started2
	cancel2()
	if err := <-done2; !errors.Is(err, context.Canceled) {
		t.Fatalf("cancelled waiter got %v", err)
	}
	if upstream2.Err() != nil {
		t.Fatal("upstream cancelled before grace elapsed")
	}
	waitFor(t, "grace cancellation", func() bool { return upstream2.Err() == context.Canceled })
	if got := c.Get("gone"); got != nil {
		t.Fatalf("cancelled fetch was cached: %+v", got)
	}
}

func TestFetchContextLateAnswerAfterCancelIsNotCached(t *testing.T) {
	c := New(1<<20, time.Hour)
	started := make(chan context.Context, 1)
	release := make(chan struct{})
	finished := make(chan struct{})
	ctx, cancel := context.WithCancel(context.Background())
	done := make(chan error, 1)
	go func() {
		_, _, err := c.FetchContext(ctx, "k", 0, func(up context.Context) (*Answer, []string, error) {
			started <- up
			<-release
			close(finished)
			return testAnswer(200, "late"), nil, nil // ignores cancellation
		})
		done <- err
	}()
	<-started
	cancel()
	if err := <-done; !errors.Is(err, context.Canceled) {
		t.Fatalf("cancelled waiter got %v", err)
	}
	close(release)
	<-finished
	waitFor(t, "old fetch removed", func() bool { return c.Get("k") == nil })
	time.Sleep(5 * time.Millisecond)
	if got := c.Get("k"); got != nil {
		t.Fatalf("late answer of a cancelled fetch was cached: %+v", got)
	}
}

func TestFetchContextNeverCachesErrorsOrStartsCancelledContext(t *testing.T) {
	c := New(1<<20, time.Hour)
	var calls atomic.Int32
	get := func(context.Context) (*Answer, []string, error) {
		calls.Add(1)
		return nil, nil, errors.New("upstream failed")
	}
	if _, _, err := c.FetchContext(context.Background(), "bad", 0, get); err == nil {
		t.Fatal("expected error")
	}
	if got := c.Get("bad"); got != nil {
		t.Fatalf("error cached: %+v", got)
	}
	if _, _, err := c.FetchContext(context.Background(), "bad", 0, get); err == nil {
		t.Fatal("expected error on retry")
	}
	if calls.Load() != 2 {
		t.Fatalf("get called %d times, want 2", calls.Load())
	}

	ctx, cancel := context.WithCancel(context.Background())
	cancel()
	var started bool
	if _, _, err := c.FetchContext(ctx, "never", 0, func(context.Context) (*Answer, []string, error) {
		started = true
		return testAnswer(200, "unexpected"), nil, nil
	}); !errors.Is(err, context.Canceled) {
		t.Fatalf("cancelled context returned %v, want context.Canceled", err)
	}
	if started {
		t.Fatal("get started for an already cancelled context")
	}
}
