// Package cpd shows A Critical Pāli Dictionary in the CPD tab of the reader's dictionary panel, as
// the University of Cologne publishes it (cpd.uni-koeln.de), inside a frame, the way server/dop
// shows the DoP. The site asks for its files with absolute paths, so it is relayed whole on an
// origin of its own, given by -cpd-url (cpd.localhost here; on a public server a subdomain, or a
// port of the reader's own host such as https://example.org:8444). Its pages get embed/embed.css
// and embed/embed.js, which remove its logo, help and foot and open it at the word asked for:
// <cpd-url>/search?q=word.
//
// The CPD is a small academic site, so the relay asks it as little as it can:
//   - only GET and HEAD are relayed, and only for the paths its search uses (Allowed);
//   - every answer is kept a month (cache.go, server/relaycache: in memory and on disk in
//     server-data/cache/cpd/), so a word is asked for once, by the first reader, also after a
//     restart; the page of the search, the same for every word, is asked for once;
//   - at most 2 requests are made to it at a time and they start at least half a second apart; a
//     request that cannot start within 20 s is answered 503 without reaching it.
//
// GET /cpd/config, on the reader's host, answers {url}: the address of the relay.
package cpd

import (
	"context"
	_ "embed"
	"errors"
	"fmt"
	"io"
	"log"
	"net"
	"net/http"
	"net/url"
	"path"
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/pnfo/tipitaka-go/server/relaycancel"
)

const upstream = "https://cpd.uni-koeln.de"

// the largest answer relayed
const maxBody = 16 << 20

// the pace of the requests to cpd.uni-koeln.de
const (
	maxConcurrent = 2
	minInterval   = 500 * time.Millisecond
	maxWait       = 20 * time.Second
)

//go:embed embed/embed.css
var embedCSS []byte

//go:embed embed/embed.js
var embedJS []byte

var (
	publicURL = "" // the relay as the browser reaches it
	relayHost = "" // its host name, with the port when the address names one
	client    = &http.Client{
		Timeout:       30 * time.Second,
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
	}

	slots    = make(chan struct{}, maxConcurrent) // requests to the CPD under way
	paceGate = make(chan struct{}, 1)             // held while a request waits its turn in the pace
	nextAt   time.Time                            // when the next request to the CPD may start

	errBusy = errors.New("too many requests waiting for cpd.uni-koeln.de")
)

// cancelGrace: CPD is paced and limited, so the upstream fetch is cancelled as soon as its last
// waiter leaves
var cancelGrace time.Duration

// Init sets the address of the relay (empty turns the CPD tab off), the directory where its cache
// is kept and how many bytes its files may take.
func Init(address, cacheDir string, cacheBytes int64) error {
	publicURL = strings.TrimRight(address, "/")
	if publicURL == "" {
		return nil
	}
	if err := pages.UseDir(cacheDir, cacheBytes); err != nil {
		return fmt.Errorf("cache kept only in memory: %w", err)
	}
	u, err := url.Parse(publicURL)
	if err != nil {
		return err
	}
	relayHost = strings.ToLower(u.Hostname())
	if u.Port() != "" {
		relayHost = strings.ToLower(u.Host)
	}
	return nil
}

// HandleConfig answers GET /cpd/config with {url}: where the CPD tab's frame opens.
func HandleConfig(c *fiber.Ctx) error {
	if publicURL == "" {
		return c.Status(fiber.StatusServiceUnavailable).JSON(fiber.Map{
			"error": "CPD relay turned off (-cpd-url)", "code": "cpd-missing"})
	}
	return c.JSON(fiber.Map{"url": publicURL})
}

// Only the paths the CPD's search uses are relayed (measured 2026-12-06: the search page, its query,
// its scripts, styles, fonts and images, and its help, which its pages link to); anything else, such
// as the paths that scanners try (/wp-login.php, /.env, …), is answered 404 here and never reaches
// the CPD, which would otherwise see those probes coming from this server's address.
var (
	allowedPaths    = map[string]bool{"/": true, "/search": true, "/query": true, "/favicon.ico": true}
	allowedPrefixes = []string{"/css/", "/js/", "/images/", "/bower_components/", "/intro/"}
)

// Allowed: whether a request for p (the path, without the query) is relayed to the CPD
func Allowed(p string) bool {
	p = path.Clean("/" + p) // "//css/…" and "/a/../b" as the site would read them
	if allowedPaths[p] {
		return true
	}
	for _, prefix := range allowedPrefixes {
		if strings.HasPrefix(p, prefix) {
			return true
		}
	}
	return false
}

// Relay answers every request whose host is the relay's, and passes the others on. It goes before
// the security headers of the reader, which would forbid the frame.
func Relay(c *fiber.Ctx) error {
	// Route by the Host sent by the front proxy, never by X-Forwarded-Host.
	if relayHost == "" || requestHost(string(c.Request().Header.Host())) != relayHost {
		return c.Next()
	}
	switch c.Path() {
	case "/_embed/embed.css":
		c.Set(fiber.HeaderContentType, "text/css; charset=utf-8")
		c.Set(fiber.HeaderCacheControl, "no-cache")
		return c.Send(embedCSS)
	case "/_embed/embed.js":
		c.Set(fiber.HeaderContentType, "text/javascript; charset=utf-8")
		c.Set(fiber.HeaderCacheControl, "no-cache")
		return c.Send(embedJS)
	}
	if !Allowed(c.Path()) {
		return c.SendStatus(fiber.StatusNotFound)
	}
	if c.Method() != fiber.MethodGet && c.Method() != fiber.MethodHead {
		return c.SendStatus(fiber.StatusMethodNotAllowed)
	}
	ctx, release := relaycancel.Bind(c.Context(), relaycancel.Token(c))
	defer release()
	key := cacheKey(c)
	if a := pages.Get(key); a != nil {
		return send(c, a, true)
	}
	uri := withoutTokenQuery(string(c.Request().RequestURI()))
	if c.Path() == "/search" {
		uri = key // the page of the search without the word, which embed.js reads in the browser
	}
	accept := c.Get("Accept")
	a, _, err := pages.FetchContext(ctx, key, cancelGrace, func(fetchCtx context.Context) (*answer, []string, error) {
		a, err := fetch(fetchCtx, uri, accept)
		return a, nil, err
	})
	if err == errBusy {
		c.Set(fiber.HeaderRetryAfter, "10")
		return c.Status(fiber.StatusServiceUnavailable).SendString("cpd.uni-koeln.de is busy; try again shortly")
	}
	if err != nil {
		if errors.Is(err, context.Canceled) {
			return nil
		}
		log.Printf("cpd: %v", err)
		return c.Status(fiber.StatusBadGateway).SendString("cpd.uni-koeln.de could not be reached")
	}
	return send(c, a, false)
}

// wait for a slot and for the pace, both cancellable by ctx; a request cancelled before it
// reaches the site releases its slot and does not consume its turn in the pace
func acquire(ctx context.Context) (release func(), err error) {
	timer := time.NewTimer(maxWait)
	defer timer.Stop()
	select {
	case slots <- struct{}{}:
	case <-timer.C:
		return nil, errBusy
	case <-ctx.Done():
		return nil, ctx.Err()
	}
	releaseSlot := func() { <-slots }
	select {
	case paceGate <- struct{}{}:
	case <-ctx.Done():
		releaseSlot()
		return nil, ctx.Err()
	}
	start := nextAt
	if start.Before(time.Now()) {
		start = time.Now()
	}
	if d := time.Until(start); d > 0 {
		timer := time.NewTimer(d)
		select {
		case <-timer.C:
		case <-ctx.Done():
			timer.Stop()
			<-paceGate
			releaseSlot()
			return nil, ctx.Err()
		}
	}
	if err := ctx.Err(); err != nil {
		<-paceGate
		releaseSlot()
		return nil, err
	}
	nextAt = time.Now().Add(minInterval)
	<-paceGate
	return releaseSlot, nil
}

// fetch asks the CPD for uri, at the pace above
func fetch(ctx context.Context, uri, accept string) (*answer, error) {
	if !strings.HasPrefix(uri, "/") {
		return nil, fmt.Errorf("expected a path on the dictionary origin")
	}
	release, err := acquire(ctx)
	if err != nil {
		return nil, err
	}
	defer release()
	req, err := http.NewRequestWithContext(ctx, http.MethodGet, upstream+uri, nil)
	if err != nil {
		return nil, err
	}
	if accept != "" {
		req.Header.Set("Accept", accept)
	}
	req.Header.Set("Accept-Encoding", "identity") // uncompressed, so that the page can take the injected files
	req.Header.Set("User-Agent", "collated-tipitaka relay of the CPD tab (cached; https://github.com/jorgecaa/collated-tipitaka)")
	resp, err := client.Do(req)
	if err != nil {
		return nil, err
	}
	defer resp.Body.Close()
	data, err := io.ReadAll(io.LimitReader(resp.Body, maxBody+1))
	if err != nil {
		return nil, err
	}
	if len(data) > maxBody { // refused, not cut and kept as if it were whole
		return nil, fmt.Errorf("%s answered more than %d bytes", uri, maxBody)
	}
	a := &answer{Status: resp.StatusCode, Header: map[string]string{}, Body: data}
	for _, h := range []string{"Content-Type", "Last-Modified", "ETag"} {
		if v := resp.Header.Get(h); v != "" {
			a.Header[h] = v
		}
	}
	if loc := resp.Header.Get("Location"); loc != "" {
		a.Header["Location"] = strings.Replace(loc, upstream, publicURL, 1)
	}
	if strings.HasPrefix(resp.Header.Get("Content-Type"), "text/html") {
		page := strings.Replace(string(data), "</head>", `<link rel="stylesheet" href="/_embed/embed.css"></head>`, 1)
		page = strings.Replace(page, "</body>", `<script src="/_embed/embed.js"></script></body>`, 1)
		a.Body = []byte(page)
	}
	return a, nil
}

// send answers the browser with a, which it may keep for a day when it is a success
func send(c *fiber.Ctx, a *answer, hit bool) error {
	for h, v := range a.Header {
		c.Set(h, v)
	}
	if a.Status == http.StatusOK {
		c.Set(fiber.HeaderCacheControl, "public, max-age=86400")
	}
	c.Set(fiber.HeaderXContentTypeOptions, "nosniff")
	if hit {
		c.Set("X-Relay-Cache", "hit")
	} else {
		c.Set("X-Relay-Cache", "miss")
	}
	return c.Status(a.Status).Send(a.Body)
}

// withoutTokenQuery removes the panel's cancellation token from the path sent to the upstream
func withoutTokenQuery(uri string) string {
	at := strings.IndexByte(uri, '?')
	if at < 0 {
		return uri
	}
	q, err := url.ParseQuery(uri[at+1:])
	if err != nil {
		return uri
	}
	q.Del(relaycancel.Query)
	if enc := q.Encode(); enc != "" {
		return uri[:at+1] + enc
	}
	return uri[:at]
}

// the host of a request as relayHost is written: with its port when relayHost has one
func requestHost(host string) string {
	if strings.Contains(relayHost, ":") {
		return strings.ToLower(host)
	}
	if h, _, err := net.SplitHostPort(host); err == nil {
		host = h
	}
	return strings.ToLower(host)
}
