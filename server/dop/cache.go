package dop

import (
	"net/url"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/pnfo/tipitaka-go/server/relaycache"
)

// what the cache holds in memory at most, and for how long it keeps an answer: A Dictionary of
// Pāli changes seldom, and the answers for a word (searchLoader, lemmaLoader) are as fixed as the
// files of the page
const (
	cacheBytes = 128 << 20
	cacheTTL   = 7 * 24 * time.Hour
)

// DefaultDiskBytes: what the files of the cache take at most, unless -dop-cache-mb says otherwise.
// Like the max_size of nginx's proxy_cache, a bound on the disk with the least recently used
// answers removed first once it is passed.
const DefaultDiskBytes = 1 << 30

// the cache in memory, backed by one file per answer in the directory given to Init, so that it
// outlasts restarts and deployments (server/relaycache)
var pages = relaycache.New(cacheBytes, cacheTTL)

// answer: what gandhari.org answered, its pages already with the injected files
type answer = relaycache.Answer

// cacheKey: the address asked for, except the page of the dictionary, which gandhari.org sends
// the same whatever the word (embed.js reads ?q= and ?t= in the browser)
func cacheKey(c *fiber.Ctx) string {
	p := c.Path()
	q, _ := url.ParseQuery(string(c.Request().URI().QueryString()))
	q.Del("_rt") // the request token does not change the answer
	if p == "/dictionary" {
		q.Del("q")
		q.Del("t")
	}
	if enc := q.Encode(); enc != "" {
		return p + "?" + enc
	}
	return p
}
