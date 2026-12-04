// Package editionscans serves the scanned pages of the national editions that the apparatus
// popup shows next to their readings (tools/edition-scans/build.py prepares the data):
//
//	GET /edition-scans/pts/<book>/<volume>/<page>.jpg   Pali Text Society: local images
//	GET /edition-scans/bjt/<file>/<page>                Buddha Jayanti: a redirection to pitaka.lk
//	GET /edition-scans/se/<volume>/<page>.jpg          Thai Royal: local images
//	GET /edition-scans/ke/<volume>/<page>.png           Cambodian: local images
//
// The BJT pages are not relayed: the reader's browser takes each one from pitaka.lk itself, with
// the reader's own address, so that pitaka.lk sees its readers and not one address asking for
// every page (2026-12-04). This server only turns a page key into pitaka.lk's address.
package editionscans

import (
	"encoding/json"
	"fmt"
	"os"
	"path/filepath"
	"strconv"
	"strings"

	"github.com/gofiber/fiber/v2"
)

type bjtBook struct {
	BookID int    `json:"bookId"`
	Prefix string `json:"prefijo"`
	Offset int    `json:"desfase"`
}

var (
	bjtURL   string // "https://pitaka.lk/bjt/newbooks/{bookId}/{prefijo}{pagina:03d}.jpg"
	bjtBooks map[string]bjtBook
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

// HandleBjt answers GET /edition-scans/bjt/:file/:page with a redirection to that page of the BJT
// scan at pitaka.lk, which the browser may keep a week (a printed page does not change).
func HandleBjt(c *fiber.Ctx) error {
	book, ok := bjtBooks[c.Params("file")]
	page, err := strconv.Atoi(c.Params("page"))
	if !ok || err != nil || page+book.Offset < 1 {
		return errorAnswer(c, fiber.StatusNotFound, "no such BJT page", "scan-missing")
	}
	n := page + book.Offset
	url := strings.NewReplacer("{bookId}", strconv.Itoa(book.BookID), "{prefijo}", book.Prefix,
		"{pagina:03d}", fmt.Sprintf("%03d", n)).Replace(bjtURL)
	c.Set(fiber.HeaderCacheControl, "public, max-age=604800")
	return c.Redirect(url, fiber.StatusFound)
}
