// Package dpd relays the reader's dictionary panel to the Digital Pāḷi Dictionary (dpdict.net).
//
// Only one path is relayed: GET /dpd/search_json?q=… (the entries for a word, as HTML), each answer
// kept a day in memory and in server-data/cache/dpd/ (server/relaycache). Going
// through this server keeps the reader on one origin and lets each install choose the DPD
// server with -dpd-url, such as its own DPD webapp listening on localhost.
package dpd

import (
	"context"
	"errors"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strconv"
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/pnfo/tipitaka-go/server/relaycache"
	"github.com/pnfo/tipitaka-go/server/relaycancel"
)

// the largest answer relayed; the longest entries (dhamma) are about 2.3 MB
const maxBody = 32 << 20

var (
	baseURL    = "https://dpdict.net"
	spanishURL string
	// redirects are not followed, as in the DoP and CPD relays: the upstream must not send the server elsewhere
	client = &http.Client{
		Timeout:       30 * time.Second,
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
	}
)

// what the cache of DPD's answers holds in memory at most, and for how long it keeps one: DPD is
// revised monthly, so a day behind a new release at most
const (
	cacheBytes = 64 << 20
	cacheTTL   = 24 * time.Hour
)

// DefaultDiskBytes: what the files of the cache take at most, unless -dpd-cache-mb says otherwise;
// the least recently used answers are removed first once it is passed
const DefaultDiskBytes = 1 << 30

// DPD's answers by address, in memory and, once UseCacheDir is called, one file each on disk
var answers = relaycache.New(cacheBytes, cacheTTL)

// cancelGrace: time an upstream fetch may still finish into the cache after its last waiter left
var cancelGrace = 1500 * time.Millisecond

// UseCacheDir keeps DPD's answers in dir, in at most maxBytes; without it (an error) they are
// kept only in memory.
func UseCacheDir(dir string, maxBytes int64) error {
	return answers.UseDir(dir, maxBytes)
}

// Init sets the upstreams used by the ordinary and Spanish dictionary panels.
func Init(server, spanishServer string) {
	baseURL = strings.TrimRight(server, "/")
	spanishURL = strings.TrimRight(spanishServer, "/")
}

// errorAnswer: the error in English (logs, tools) and as a code for the reader (server.<code>)
func errorAnswer(c *fiber.Ctx, status int, text, code string, params map[string]string) error {
	return c.Status(status).JSON(fiber.Map{"error": text, "code": code, "params": params})
}

// HandleSearch answers GET /dpd/search_json?q=word with DPD's {summary_html, dpd_html}.
func HandleSearch(c *fiber.Ctx) error {
	q := strings.TrimSpace(c.Query("q"))
	if q == "" || len(q) > maxQueryLen {
		return errorAnswer(c, fiber.StatusBadRequest, "Missing or too long q", "bad-request", nil)
	}
	upstream := baseURL
	if c.Query("lang") == "es" {
		if spanishURL == "" {
			return errorAnswer(c, fiber.StatusServiceUnavailable, "Spanish DPD is not configured", "dpd-unreachable", nil)
		}
		upstream = spanishURL
	}
	return relay(c, upstream, "/search_json?q="+url.QueryEscape(q))
}

// failure: why a fetch from DPD failed, with the code and params the reader shows
type failure struct {
	text, code string
	params     map[string]string
}

func (f *failure) Error() string { return f.text }

// relay answers with what DPD answers for path, kept (server/relaycache) so that only the first
// reader to ask for a word waits for DPD
func relay(c *fiber.Ctx, upstream, path string) error {
	key := upstream + path
	if a := answers.Get(key); a != nil {
		return sendAnswer(c, a, true)
	}
	// fetched once for all who ask for the word at the same time, whatever happens to the first
	// request; the upstream fetch is cancelled when its last waiter leaves, after the grace delay
	ctx, release := relaycancel.Bind(c.Context(), relaycancel.Token(c))
	defer release()
	a, _, err := answers.FetchContext(ctx, key, cancelGrace, func(fetchCtx context.Context) (*relaycache.Answer, []string, error) {
		req, err := http.NewRequestWithContext(fetchCtx, http.MethodGet, key, nil)
		if err != nil {
			return nil, nil, &failure{err.Error(), "dpd-unreachable", nil}
		}
		resp, err := client.Do(req)
		if err != nil {
			return nil, nil, &failure{err.Error(), "dpd-unreachable", nil}
		}
		defer resp.Body.Close()
		if resp.StatusCode != http.StatusOK {
			status := strconv.Itoa(resp.StatusCode)
			return nil, nil, &failure{fmt.Sprintf("%s answered %s", upstream, status), "dpd-failed",
				map[string]string{"status": status}}
		}
		body, err := io.ReadAll(io.LimitReader(resp.Body, maxBody))
		if err != nil {
			return nil, nil, &failure{err.Error(), "dpd-unreachable", nil}
		}
		return &relaycache.Answer{Status: http.StatusOK, Body: body}, nil, nil
	})
	if err != nil {
		if errors.Is(err, context.Canceled) {
			return nil
		}
		var f *failure
		if errors.As(err, &f) {
			return errorAnswer(c, fiber.StatusBadGateway, f.text, f.code, f.params)
		}
		return errorAnswer(c, fiber.StatusBadGateway, err.Error(), "dpd-unreachable", nil)
	}
	return sendAnswer(c, a, false)
}

// sendAnswer answers with DPD's entries; DPD is revised monthly, and an hour in the browser is
// short enough to follow it
func sendAnswer(c *fiber.Ctx, a *relaycache.Answer, hit bool) error {
	// This endpoint transports JSON, even if the dictionary origin sends a
	// different content type. It must never become a reader-origin HTML page.
	c.Set(fiber.HeaderContentType, fiber.MIMEApplicationJSONCharsetUTF8)
	c.Set(fiber.HeaderCacheControl, "public, max-age=3600")
	if hit {
		c.Set("X-Relay-Cache", "hit")
	} else {
		c.Set("X-Relay-Cache", "miss")
	}
	return c.Send(a.Body)
}
