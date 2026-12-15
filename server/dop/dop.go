// Package dop shows A Dictionary of Pāli (Margaret Cone, Pali Text Society) in the DoP tab of the
// reader's dictionary panel, as gandhari.org publishes it, inside a frame.
//
// gandhari.org asks for its files with absolute paths (/main/plugins/dev/…) and paths relative to
// the page (../dev/php/…), so it cannot be relayed under a path of the reader: it is relayed whole
// on a host name of its own, given by -dop-url (dop.localhost here; a subdomain such as
// dop.example.org on a public server, with its DNS entry and certificate). Every request with that
// host goes to gandhari.org; its pages get embed/embed.css and embed/embed.js, adapted from
// ../testgandhari (which does the same with nginx), that remove its menus and open it at the word
// asked for: <dop-url>/dictionary?section=dop&q=word. Being another origin, gandhari.org's scripts
// cannot reach the reader's storage.
//
// The answers of gandhari.org to GET are kept (cache.go, server/relaycache), in memory and on disk in
// server-data/cache/dop/, so that only the first reader to look up a word waits for gandhari.org,
// also after a restart; the browser may keep them for a day.
//
// GET /dop/config, on the reader's host, answers {url}: the address of the relay.
package dop

import (
	"bytes"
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

const upstream = "https://gandhari.org"

// the largest answer relayed: a longer one is refused, not cut and kept as if it were whole
const maxBody = 32 << 20

// at most this many requests to gandhari.org at a time; a request that waits longer than
// slotWait for its turn is answered 503, so that the relay cannot be used to flood the site
const (
	maxConcurrent = 6
	slotWait      = 20 * time.Second
)

var slots = make(chan struct{}, maxConcurrent)

// the reader's own cookies, which the browser also sends to the relay (cookies are kept by host,
// not by port) and which gandhari.org must not receive
var readerCookies = map[string]bool{"tipitaka_country": true}

// Only the paths the dictionary of gandhari.org uses are relayed (measured 2026-12-06: its page,
// the files of its page and the loaders its scripts call); anything else, such as the paths that
// scanners try (/wp-login.php, /.env, …), is answered 404 here and never reaches gandhari.org, which
// would otherwise see those probes coming from this server's address. Of its loaders, those that
// write (imageUploader, updatecatalog) or concern its users (userLoader) are left out.
var (
	allowedPaths    = map[string]bool{"/dictionary": true, "/favicon.ico": true}
	allowedPrefixes = []string{"/main/plugins/dev/", "/dev/resources/"}
	allowedLoaders  = map[string]bool{
		"searchLoader.php": true, "lemmaLoader.php": true, "resourceLoader.php": true,
		"bibliographyLoader.php": true, "bibliographyEntryLoader.php": true, "propernounLoader.php": true,
		"lemmaLinker.php": true, "optionsLoader.php": true, "itemLoader.php": true,
		"sequenceLoader.php": true, "catalogEntryLoader.php": true, "viewerLoader.php": true,
	}
)

// Allowed: whether a request for p (the path, without the query) is relayed to gandhari.org
func Allowed(p string) bool {
	p = path.Clean("/" + p) // "//main/…" and "/a/../b" as the site would read them
	if allowedPaths[p] {
		return true
	}
	if dir, file := path.Split(p); dir == "/dev/php/" {
		return allowedLoaders[file]
	}
	for _, prefix := range allowedPrefixes {
		if strings.HasPrefix(p, prefix) {
			return true
		}
	}
	return false
}

// errBusy: no turn came in time
var errBusy = fmt.Errorf("gandhari.org is busy")

// cancelGrace: time an upstream fetch may still finish into the cache after its last waiter left
var cancelGrace = 1500 * time.Millisecond

// relayRequest: what fetch needs from a Fiber request, copied before the fetch can outlive the
// handler that started it
type relayRequest struct {
	method, uri                                                string
	accept, acceptLanguage, contentType, requestedWith, cookie string
	body                                                       []byte
}

func snapshot(c *fiber.Ctx) relayRequest {
	return relayRequest{
		method: c.Method(), uri: withoutTokenQuery(string(c.Request().RequestURI())),
		accept: c.Get("Accept"), acceptLanguage: c.Get("Accept-Language"),
		contentType: c.Get("Content-Type"), requestedWith: c.Get("X-Requested-With"),
		cookie: cookieHeader(c.Get("Cookie")), body: append([]byte(nil), c.Body()...),
	}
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

//go:embed embed/embed.css
var embedCSS []byte

//go:embed embed/embed.js
var embedJS []byte

var (
	publicURL = "" // the relay as the browser reaches it, e.g. https://dop.example.org
	relayHost = "" // its host name, with the port when the address names one (a port of the reader's own host)
	client    = &http.Client{
		Timeout: 30 * time.Second,
		// a redirect goes back to the browser, rewritten to the relay
		CheckRedirect: func(*http.Request, []*http.Request) error { return http.ErrUseLastResponse },
	}
)

// Init sets the address of the relay (empty turns the DoP tab off), the directory where its cache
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
	// with a port of its own (https://example.org:8443, where no subdomain can be had) the relay is told
	// from the reader by the port too; without one, by the host name alone
	relayHost = strings.ToLower(u.Hostname())
	if u.Port() != "" {
		relayHost = strings.ToLower(u.Host)
	}
	return nil
}

// errorAnswer: the error in English (logs, tools) and as a code for the reader (server.<code>)
func errorAnswer(c *fiber.Ctx, status int, text, code string) error {
	return c.Status(status).JSON(fiber.Map{"error": text, "code": code})
}

// HandleConfig answers GET /dop/config with {url}: where the DoP tab's frame opens.
func HandleConfig(c *fiber.Ctx) error {
	if publicURL == "" {
		return errorAnswer(c, fiber.StatusServiceUnavailable, "DoP relay turned off (-dop-url)", "dop-missing")
	}
	return c.JSON(fiber.Map{"url": publicURL})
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
	ctx, release := relaycancel.Bind(c.Context(), relaycancel.Token(c))
	defer release()

	switch c.Method() {
	case fiber.MethodGet:
	case fiber.MethodHead, fiber.MethodPost: // gandhari.org's own scripts post to it
		a, cookies, err := fetch(ctx, snapshot(c))
		if err != nil {
			return failed(c, err)
		}
		return send(c, a, cookies, false)
	default:
		return c.SendStatus(fiber.StatusMethodNotAllowed)
	}
	// a GET is answered from the cache, or fetched once for all who ask for it at the same time
	key := cacheKey(c)
	if a := pages.Get(key); a != nil {
		return send(c, a, nil, true)
	}
	req := snapshot(c)
	a, cookies, err := pages.FetchContext(ctx, key, cancelGrace, func(fetchCtx context.Context) (*answer, []string, error) {
		return fetch(fetchCtx, req)
	})
	if err != nil {
		if errors.Is(err, context.Canceled) {
			return nil
		}
		return failed(c, err)
	}
	return send(c, a, cookies, false)
}

// failed answers a request gandhari.org did not answer; the details go to the log, not to the client
func failed(c *fiber.Ctx, err error) error {
	if err == errBusy {
		return c.Status(fiber.StatusServiceUnavailable).SendString("gandhari.org is busy; try again shortly")
	}
	log.Printf("dop: %v", err)
	return c.Status(fiber.StatusBadGateway).SendString("gandhari.org could not be reached")
}

// cookieHeader is the Cookie header of the request without the reader's own cookies
func cookieHeader(v string) string {
	var kept []string
	for _, part := range strings.Split(v, ";") {
		name := strings.TrimSpace(part)
		if i := strings.IndexByte(name, '='); i >= 0 {
			name = name[:i]
		}
		if name != "" && !readerCookies[name] {
			kept = append(kept, strings.TrimSpace(part))
		}
	}
	return strings.Join(kept, "; ")
}

// fetch asks gandhari.org for uri with the request's headers: its answer and the cookies it sets
func fetch(ctx context.Context, r relayRequest) (*answer, []string, error) {
	if !strings.HasPrefix(r.uri, "/") {
		return nil, nil, fmt.Errorf("expected a path on the dictionary origin")
	}
	var body io.Reader
	if len(r.body) > 0 {
		body = bytes.NewReader(r.body)
	}
	req, err := http.NewRequestWithContext(ctx, r.method, upstream+r.uri, body)
	if err != nil {
		return nil, nil, err
	}
	for _, h := range []string{"Accept", "Accept-Language", "Content-Type", "X-Requested-With"} {
		v := map[string]string{"Accept": r.accept, "Accept-Language": r.acceptLanguage, "Content-Type": r.contentType,
			"X-Requested-With": r.requestedWith}[h]
		if v != "" {
			req.Header.Set(h, v)
		}
	}
	if r.cookie != "" {
		req.Header.Set("Cookie", r.cookie)
	}
	timer := time.NewTimer(slotWait)
	defer timer.Stop()
	select {
	case slots <- struct{}{}:
		defer func() { <-slots }()
	case <-timer.C:
		return nil, nil, errBusy
	case <-ctx.Done():
		return nil, nil, ctx.Err()
	}
	// uncompressed, so that the page can take the injected files
	req.Header.Set("Accept-Encoding", "identity")
	resp, err := client.Do(req)
	if err != nil {
		return nil, nil, err
	}
	defer resp.Body.Close()
	data, err := io.ReadAll(io.LimitReader(resp.Body, maxBody+1))
	if err != nil {
		return nil, nil, err
	}
	if len(data) > maxBody {
		return nil, nil, fmt.Errorf("%s answered more than %d bytes", r.uri, maxBody)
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
	return a, resp.Header.Values("Set-Cookie"), nil
}

// send answers the browser with a, which it may keep for a day when it can be cached
func send(c *fiber.Ctx, a *answer, cookies []string, hit bool) error {
	for h, v := range a.Header {
		c.Set(h, v)
	}
	for _, v := range cookies {
		c.Response().Header.Add("Set-Cookie", v)
	}
	if c.Method() == fiber.MethodGet && a.Status == http.StatusOK {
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

// the host of a request as relayHost is written: with its port when relayHost has one
func requestHost(host string) string {
	if strings.Contains(relayHost, ":") {
		return strings.ToLower(host)
	}
	return hostOnly(host)
}

func hostOnly(host string) string {
	if h, _, err := net.SplitHostPort(host); err == nil {
		host = h
	}
	return strings.ToLower(host)
}
