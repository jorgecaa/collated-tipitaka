package cpd

import (
	"net/url"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/pnfo/tipitaka-go/server/relaycache"
)

// what the cache holds in memory at most, and for how long it keeps an answer: the CPD is a
// finished work that changes seldom, and the fewer requests reach its site the better
const (
	cacheBytes = 64 << 20
	cacheTTL   = 30 * 24 * time.Hour
)

// DefaultDiskBytes: what the files of the cache take at most, unless -cpd-cache-mb says otherwise;
// the least recently used answers are removed first once it is passed.
const DefaultDiskBytes = 1 << 30

// the cache in memory, backed by one file per answer in the directory given to Init
var pages = relaycache.New(cacheBytes, cacheTTL)

// answer: what the CPD answered, its pages already with the injected files
type answer = relaycache.Answer

// cacheKey: the address asked for, except the page of the search, which the CPD sends the same
// whatever the word (embed.js reads ?q= in the browser)
func cacheKey(c *fiber.Ctx) string {
	p := c.Path()
	q, _ := url.ParseQuery(string(c.Request().URI().QueryString()))
	q.Del("_rt") // the request token does not change the answer
	if p == "/search" {
		q.Del("q")
	}
	if enc := q.Encode(); enc != "" {
		return p + "?" + enc
	}
	return p
}
