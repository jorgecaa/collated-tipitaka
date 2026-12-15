// Package relaycancel cancels in-flight relay requests from an explicit token, since Fiber v2's
// request context is not cancelled when a browser disconnects. The client sends X-Request-Token
// (or _rt in a relay URL) with a request and POSTs the same token to /cancel-request when it
// abandons the request. The relay handlers bind their request context to the token; cancelling it
// ends the wait and, through relaycache's waiter count, cancels the upstream fetch when nobody
// else waits for it.
package relaycancel

import (
	"context"
	"strings"
	"sync"
	"time"

	"github.com/gofiber/fiber/v2"
)

const (
	// Header: request header carrying the token
	Header = "X-Request-Token"
	// Query: query parameter carrying the token (the first page of a frame, which cannot set a header)
	Query = "_rt"
	// Path: endpoint on the reader's origin that cancels a token
	Path = "/cancel-request"

	maxTokenLen       = 128
	maxCanceledTokens = 4096
	defaultTTL        = 2 * time.Minute
)

// Registry maps request tokens to the cancellation functions of their active requests.
type Registry struct {
	mu       sync.Mutex
	active   map[string]map[uint64]context.CancelFunc
	canceled map[string]time.Time
	seq      uint64
	ttl      time.Duration
}

// New: a registry that remembers a cancelled token for ttl, so a request arriving just after its
// cancellation is cancelled at once too
func New(ttl time.Duration) *Registry {
	return &Registry{active: map[string]map[uint64]context.CancelFunc{}, canceled: map[string]time.Time{}, ttl: ttl}
}

// Default: the registry shared by the relays and the cancel endpoint
var Default = New(defaultTTL)

// validToken: a bounded printable token without spaces
func validToken(token string) bool {
	if token == "" || len(token) > maxTokenLen {
		return false
	}
	return !strings.ContainsAny(token, " \t\r\n")
}

// Token reads the cancellation token of a request from its header or, for a frame page, its query
func Token(c *fiber.Ctx) string {
	token := strings.TrimSpace(c.Get(Header))
	if token == "" {
		token = strings.TrimSpace(c.Query(Query))
	}
	if !validToken(token) {
		return ""
	}
	return token
}

// Bind derives a context that Cancel(token) cancels; release must be called when the request is
// done. A token already cancelled gives an already cancelled context.
func (r *Registry) Bind(parent context.Context, token string) (context.Context, func()) {
	if !validToken(token) {
		return parent, func() {}
	}
	if parent == nil {
		parent = context.Background()
	}
	r.mu.Lock()
	now := time.Now()
	r.pruneLocked(now)
	if at, ok := r.canceled[token]; ok && now.Sub(at) <= r.ttl {
		r.mu.Unlock()
		ctx, cancel := context.WithCancel(parent)
		cancel()
		return ctx, func() {}
	}
	ctx, cancel := context.WithCancel(parent)
	r.seq++
	id := r.seq
	if r.active[token] == nil {
		r.active[token] = map[uint64]context.CancelFunc{}
	}
	r.active[token][id] = cancel
	r.mu.Unlock()
	return ctx, func() {
		r.mu.Lock()
		cancel()
		if funcs := r.active[token]; funcs != nil {
			delete(funcs, id)
			if len(funcs) == 0 {
				delete(r.active, token)
			}
		}
		r.mu.Unlock()
	}
}

// Cancel cancels every active request bearing token and remembers the cancellation briefly
func (r *Registry) Cancel(token string) {
	if !validToken(token) {
		return
	}
	r.mu.Lock()
	defer r.mu.Unlock()
	now := time.Now()
	r.pruneLocked(now)
	if funcs := r.active[token]; funcs != nil {
		for id, cancel := range funcs {
			cancel()
			delete(funcs, id)
		}
		delete(r.active, token)
	}
	if len(r.canceled) >= maxCanceledTokens {
		var oldest string
		var at time.Time
		for t, when := range r.canceled {
			if oldest == "" || when.Before(at) {
				oldest, at = t, when
			}
		}
		delete(r.canceled, oldest)
	}
	r.canceled[token] = now
}

func (r *Registry) pruneLocked(now time.Time) {
	for token, at := range r.canceled {
		if now.Sub(at) > r.ttl {
			delete(r.canceled, token)
		}
	}
}

// Bind: Default.Bind
func Bind(parent context.Context, token string) (context.Context, func()) {
	return Default.Bind(parent, token)
}

// CancelToken: Default.Cancel
func CancelToken(token string) {
	Default.Cancel(token)
}

// HandleCancel answers POST /cancel-request: the body (or ?token=) is the token to cancel
func HandleCancel(c *fiber.Ctx) error {
	if c.Method() != fiber.MethodPost {
		return c.SendStatus(fiber.StatusMethodNotAllowed)
	}
	token := strings.TrimSpace(string(c.Body()))
	if token == "" {
		token = strings.TrimSpace(c.Query("token"))
	}
	Default.Cancel(token)
	c.Set(fiber.HeaderCacheControl, "no-store")
	return c.SendStatus(fiber.StatusNoContent)
}
