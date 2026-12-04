package search

import (
	"container/list"
	"encoding/json"
	"errors"
	"log"
	"sync"
	"time"

	"github.com/gofiber/fiber/v2"
)

const (
	perMinute  = 30       // queries per address per minute
	cacheBytes = 64 << 20 // answers kept in memory
)

// Handle answers POST /search: a JSON Request, a JSON Result. Errors carry a code the reader shows
// as server.<code>; the English error is for the logs.
func Handle(c *fiber.Ctx) error {
	var req Request
	if err := json.Unmarshal(c.Body(), &req); err != nil {
		return c.Status(fiber.StatusBadRequest).JSON(fiber.Map{"error": err.Error(), "code": "bad-request"})
	}
	if req.Mode != "regex" {
		req.Mode = "words"
	}
	if req.Sort != "left" && req.Sort != "right" {
		req.Sort = "book"
	}
	if req.Layer != "readings" && req.Layer != "both" {
		req.Layer = "text"
	}
	if !limiter.allow(c.IP()) {
		return c.Status(fiber.StatusTooManyRequests).JSON(fiber.Map{"error": "too many queries", "code": "search-too-many"})
	}
	idx, err := getIndex()
	if err != nil {
		log.Printf("search index: %v", err)
		return c.Status(fiber.StatusServiceUnavailable).JSON(fiber.Map{"error": err.Error(), "code": "search-index-missing"})
	}
	key, _ := json.Marshal(req)
	cacheKey := idx.build + string(key)
	c.Set(fiber.HeaderContentType, fiber.MIMEApplicationJSON)
	if body, ok := answers.get(cacheKey); ok {
		return c.Send(body)
	}
	res, err := idx.run(&req)
	if err != nil {
		var qe *queryError
		if errors.As(err, &qe) {
			answer := fiber.Map{"error": qe.msg, "code": qe.code}
			if qe.params != nil {
				answer["params"] = qe.params
			}
			return c.Status(qe.status).JSON(answer)
		}
		log.Printf("search: %v", err) // the words searched are not written to the log
		return c.Status(fiber.StatusInternalServerError).JSON(fiber.Map{"error": err.Error(), "code": "search-failed"})
	}
	body, err := json.Marshal(res)
	if err != nil {
		return err
	}
	answers.put(cacheKey, body)
	return c.Send(body)
}

// limiter counts the queries of each address in the current minute
type rateLimiter struct {
	mu     sync.Mutex
	minute int64
	counts map[string]int
}

var limiter = &rateLimiter{counts: make(map[string]int)}

func (l *rateLimiter) allow(ip string) bool {
	l.mu.Lock()
	defer l.mu.Unlock()
	if m := time.Now().Unix() / 60; m != l.minute {
		l.minute, l.counts = m, make(map[string]int)
	}
	l.counts[ip]++
	return l.counts[ip] <= perMinute
}

// answerCache keeps the answers, the least recently used going first beyond cacheBytes; the key
// starts with the index build, so a new index does not answer from the old one
type answerCache struct {
	mu    sync.Mutex
	items map[string]*list.Element
	lru   *list.List
	bytes int
}

type cached struct {
	key  string
	body []byte
}

var answers = &answerCache{items: make(map[string]*list.Element), lru: list.New()}

func (a *answerCache) get(key string) ([]byte, bool) {
	a.mu.Lock()
	defer a.mu.Unlock()
	if el, ok := a.items[key]; ok {
		a.lru.MoveToFront(el)
		return el.Value.(*cached).body, true
	}
	return nil, false
}

func (a *answerCache) put(key string, body []byte) {
	a.mu.Lock()
	defer a.mu.Unlock()
	if _, ok := a.items[key]; ok || len(body) > cacheBytes/8 {
		return
	}
	a.items[key] = a.lru.PushFront(&cached{key, body})
	a.bytes += len(key) + len(body)
	for a.bytes > cacheBytes {
		last := a.lru.Back()
		a.lru.Remove(last)
		item := last.Value.(*cached)
		delete(a.items, item.key)
		a.bytes -= len(item.key) + len(item.body)
	}
}
