// Package editionscans serves the scanned pages of the national editions that the apparatus
// popup shows next to their readings (tools/edition-scans/build.py prepares the data):
//
//	GET /edition-scans/pts/<book>/<volume>/<page>.jpg   Pali Text Society: local images
//	GET /edition-scans/bjt/<file>/<page>                Buddha Jayanti: relayed from pitaka.lk
//	GET /edition-scans/se/<volume>/<page>.jpg          Thai Royal: local images
//	GET /edition-scans/ke/<volume>/<page>.png           Cambodian: local images
//
// The BJT pages are fetched from pitaka.lk through this server, so that the reader stays on one
// origin, and kept (server/relaycache), in memory and on disk in server-data/cache/bjt/, so that
// only the first reader to open a page waits for pitaka.lk, also after a restart.
package editionscans

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/gofiber/fiber/v2"
	"github.com/pnfo/tipitaka-go/server/relaycache"
)

// the largest page relayed; the BJT pages are about 40-110 KB
const maxImage = 8 << 20

// the BJT pages kept in memory at most, and for how long: a printed page does not change
const (
	cacheBytes = 32 << 20
	cacheTTL   = 365 * 24 * time.Hour
)

// DefaultDiskBytes: what the files of the BJT cache take at most, unless -bjt-cache-mb says
// otherwise; the least recently used pages are removed first once it is passed
const DefaultDiskBytes = 1 << 30

var pages = relaycache.New(cacheBytes, cacheTTL)

type bjtBook struct {
	BookID int    `json:"bookId"`
	Prefix string `json:"prefijo"`
	Offset int    `json:"desfase"`
}

var (
	bjtURL   string // "https://pitaka.lk/bjt/newbooks/{bookId}/{prefijo}{pagina:03d}.jpg"
	bjtBooks map[string]bjtBook
	client   = &http.Client{Timeout: 30 * time.Second}
)

// Init reads the BJT rules from dir/bjt.json; the PTS images are served from dir/pts.
func Init(dir string) error {
	data, err := os.ReadFile(filepath.Join(dir, "bjt.json"))
	if err != nil {
		return err
	}
	var rules struct {
		URL   string             `json:"url"`
		Books map[string]bjtBook `json:"books"`
	}
	if err := json.Unmarshal(data, &rules); err != nil {
		return err
	}
	bjtURL, bjtBooks = rules.URL, rules.Books
	return nil
}

// UseCacheDir keeps the BJT pages in dir, in at most maxBytes; without it (an error) they are
// kept only in memory.
func UseCacheDir(dir string, maxBytes int64) error {
	return pages.UseDir(dir, maxBytes)
}

// PtsDir: where the PTS images are, under the data directory given to Init
func PtsDir(dir string) string {
	return filepath.Join(dir, "pts")
}

// SeDir: where the pages of the Thai Royal scans are, under the data directory given to Init
func SeDir(dir string) string {
	return filepath.Join(dir, "se")
}

// KeDir: where the pages of the Cambodian scans are, under the data directory given to Init
func KeDir(dir string) string {
	return filepath.Join(dir, "ke")
}

func errorAnswer(c *fiber.Ctx, status int, text, code string) error {
	return c.Status(status).JSON(fiber.Map{"error": text, "code": code})
}

// HandleBjt answers GET /edition-scans/bjt/:file/:page with that page of the BJT scan.
func HandleBjt(c *fiber.Ctx) error {
	book, ok := bjtBooks[c.Params("file")]
	page, err := strconv.Atoi(c.Params("page"))
	if !ok || err != nil || page+book.Offset < 1 {
		return errorAnswer(c, fiber.StatusNotFound, "no such BJT page", "scan-missing")
	}
	n := page + book.Offset
	url := strings.NewReplacer("{bookId}", strconv.Itoa(book.BookID), "{prefijo}", book.Prefix,
		"{pagina:03d}", fmt.Sprintf("%03d", n)).Replace(bjtURL)
	if a := pages.Get(url); a != nil {
		return sendPage(c, a, true)
	}
	// fetched once for all who ask for the page at the same time, whatever happens to the first
	// request; codes: what the reader shows when it fails
	var code string
	a, _, err := pages.Fetch(url, func() (*relaycache.Answer, []string, error) {
		req, err := http.NewRequestWithContext(context.Background(), http.MethodGet, url, nil)
		if err != nil {
			code = "scan-unreachable"
			return nil, nil, err
		}
		resp, err := client.Do(req)
		if err != nil {
			code = "scan-unreachable"
			return nil, nil, err
		}
		defer resp.Body.Close()
		if resp.StatusCode != http.StatusOK {
			code = "scan-missing"
			return nil, nil, fmt.Errorf("%s answered %d", url, resp.StatusCode)
		}
		body, err := io.ReadAll(io.LimitReader(resp.Body, maxImage))
		if err != nil {
			code = "scan-unreachable"
			return nil, nil, err
		}
		return &relaycache.Answer{Status: http.StatusOK, Header: map[string]string{"Content-Type": resp.Header.Get("Content-Type")}, Body: body}, nil, nil
	})
	if err != nil {
		if code == "" { // another request's fetch failed
			code = "scan-unreachable"
		}
		return errorAnswer(c, fiber.StatusBadGateway, err.Error(), code)
	}
	return sendPage(c, a, false)
}

// sendPage answers with a BJT page, which the browser may keep a week
func sendPage(c *fiber.Ctx, a *relaycache.Answer, hit bool) error {
	c.Set(fiber.HeaderContentType, a.Header["Content-Type"])
	c.Set(fiber.HeaderCacheControl, "public, max-age=604800") // a printed page does not change
	if hit {
		c.Set("X-Relay-Cache", "hit")
	} else {
		c.Set("X-Relay-Cache", "miss")
	}
	return c.Send(a.Body)
}
