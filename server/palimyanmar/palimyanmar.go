// Package palimyanmar answers the Pāḷi–Myanmar tabs of the reader's dictionary panel (Tipiṭaka,
// Hoke Sein, Dhātvattha): their entries, from server-data/db/pali-myanmar.db, built by
// tools/pali-myanmar/build.mjs from the database of github.com/pndaza/pali-myanmar-dictionary.
// That repository states no licence: the file is not committed; without it the tabs say the
// dictionary is not installed.
package palimyanmar

import (
	"bytes"
	"compress/zlib"
	"io"
	"strings"

	"github.com/gofiber/fiber/v2"
	"github.com/pnfo/tipitaka-go/server/backend"
)

const dbPath = "db/pali-myanmar.db"

// the most words one query may ask for, and the most entries one answer gives
const maxWords, maxEntries = 40, 60

// the dictionaries that are tabs (the roots, dhatu, are not)
var books = map[string]bool{"tip": true, "hok": true, "dvt": true}

// Entry: an entry, its headword in Myanmar script and its text as HTML, in Myanmar
type Entry struct {
	Headword string `json:"h"`
	HTML     string `json:"d"`
}

var alikeOf = strings.NewReplacer("ā", "a", "ī", "i", "ū", "u", "ṭ", "t", "ḍ", "d", "ṇ", "n", "ḷ", "l", "ṅ", "ṃ")

func errorAnswer(c *fiber.Ctx, status int, text, code string) error {
	return c.Status(status).JSON(fiber.Map{"error": text, "code": code})
}

// HandleLookup answers GET /pali-myanmar/lookup?d=tip&q=word,word,… (Roman script) with
// {keys, alike}: the words that are keys of the dictionary, in the order asked; when none is,
// the keys spelt alike (long vowels as short, retroflex as dental, ṅ as ṃ) and alike true.
// With entries=1 it adds {entries}: those of the keys, in the order of the keys, each once.
func HandleLookup(c *fiber.Ctx) error {
	book := c.Query("d")
	if !books[book] {
		return errorAnswer(c, fiber.StatusBadRequest, "Unknown dictionary", "bad-request")
	}
	var words []string
	for _, w := range strings.Split(c.Query("q"), ",") {
		if w = strings.ToLower(strings.TrimSpace(w)); w != "" && len(words) < maxWords {
			words = append(words, w)
		}
	}
	if len(words) == 0 {
		return errorAnswer(c, fiber.StatusBadRequest, "Missing q", "bad-request")
	}
	db, err := backend.GetDB(dbPath)
	if err == nil {
		err = db.Ping()
	}
	var tables int
	if err == nil {
		err = db.Get(&tables, "SELECT count(*) FROM sqlite_master WHERE name IN ('keys', 'entries')")
	}
	if err != nil || tables != 2 {
		text := "Pali-Myanmar data not available"
		if err != nil {
			text += ": " + err.Error()
		}
		return errorAnswer(c, fiber.StatusServiceUnavailable, text, "pali-myanmar-missing")
	}
	failed := func(err error) error {
		return errorAnswer(c, fiber.StatusInternalServerError, err.Error(), "pali-myanmar-failed")
	}

	keys, seen := []string{}, map[string]bool{}
	for _, w := range words {
		var n int
		if err := db.Get(&n, "SELECT count(*) FROM keys WHERE book = ? AND key = ?", book, w); err != nil {
			return failed(err)
		}
		if n > 0 && !seen[w] {
			seen[w] = true
			keys = append(keys, w)
		}
	}
	alike := false
	if len(keys) == 0 {
		alike = true
		for _, w := range words {
			var found []string
			if err := db.Select(&found, "SELECT DISTINCT key FROM keys WHERE book = ? AND alike = ? ORDER BY entry",
				book, alikeOf.Replace(w)); err != nil {
				return failed(err)
			}
			for _, k := range found {
				if !seen[k] {
					seen[k] = true
					keys = append(keys, k)
				}
			}
		}
	}
	c.Set(fiber.HeaderCacheControl, "public, max-age=86400")
	if c.Query("entries") != "1" {
		return c.JSON(fiber.Map{"keys": keys, "alike": alike})
	}

	entries, taken := []Entry{}, map[int]bool{}
	for _, k := range keys {
		var rows []struct {
			ID       int    `db:"id"`
			Headword string `db:"headword"`
			HTML     []byte `db:"html"`
		}
		if err := db.Select(&rows, `SELECT e.id, e.headword, e.html FROM keys k JOIN entries e ON e.id = k.entry
			WHERE k.book = ? AND k.key = ? ORDER BY e.id`, book, k); err != nil {
			return failed(err)
		}
		for _, r := range rows {
			if taken[r.ID] || len(entries) >= maxEntries {
				continue
			}
			html, err := inflate(r.HTML)
			if err != nil {
				return failed(err)
			}
			taken[r.ID] = true
			entries = append(entries, Entry{Headword: r.Headword, HTML: html})
		}
	}
	return c.JSON(fiber.Map{"keys": keys, "alike": alike, "entries": entries})
}

func inflate(data []byte) (string, error) {
	r, err := zlib.NewReader(bytes.NewReader(data))
	if err != nil {
		return "", err
	}
	defer r.Close()
	text, err := io.ReadAll(r)
	return string(text), err
}
