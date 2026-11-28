// Package mw answers the MW tab of the reader's dictionary panel: the entries of the
// Monier-Williams Sanskrit-English Dictionary (1899), from server-data/db/mw.db, built by
// tools/mw/build.py from the export of the Cologne Digital Sanskrit Dictionaries. The database is
// CC BY-NC-SA 3.0 and is not committed; without it the tab stays unavailable.
package mw

import (
	"bytes"
	"compress/zlib"
	"database/sql"
	"io"
	"strings"

	"github.com/gofiber/fiber/v2"
	"github.com/pnfo/tipitaka-go/server/backend"
)

const mwDB = "db/mw.db"

// the most words one query may ask for
const maxWords = 40

// Entry: the entry of a headword, found by one of the words asked for
type Entry struct {
	Word     string `json:"word"`
	Headword string `json:"headword"`
	HTML     string `json:"html"`
}

// errorAnswer: the error in English (logs, tools) and as a code for the reader (server.<code>)
func errorAnswer(c *fiber.Ctx, status int, text, code string) error {
	return c.Status(status).JSON(fiber.Map{"error": text, "code": code})
}

// HandleEntries answers GET /mw/entries?q=word,word,… (Sanskrit in IAST) with {entries}: the entry
// of each word that is a headword or a spelling of one, in the order asked, each headword once.
func HandleEntries(c *fiber.Ctx) error {
	var words []string
	for _, w := range strings.Split(c.Query("q"), ",") {
		if w = strings.TrimSpace(w); w != "" && len(words) < maxWords {
			words = append(words, w)
		}
	}
	if len(words) == 0 {
		return errorAnswer(c, fiber.StatusBadRequest, "Missing q", "bad-request")
	}
	db, err := backend.GetDB(mwDB)
	if err == nil {
		err = db.Ping()
	}
	var tables int
	if err == nil {
		err = db.Get(&tables, "SELECT count(*) FROM sqlite_master WHERE name IN ('words', 'entries')")
	}
	if err != nil || tables != 2 {
		text := "Monier-Williams data not available"
		if err != nil {
			text += ": " + err.Error()
		}
		return errorAnswer(c, fiber.StatusServiceUnavailable, text, "mw-missing")
	}
	c.Set(fiber.HeaderCacheControl, "public, max-age=86400")

	entries := []Entry{}
	seen := map[string]bool{}
	for _, w := range words {
		var found struct {
			Headword string `db:"headword"`
			HTML     []byte `db:"html"`
		}
		err := db.Get(&found, `SELECT e.headword, e.html FROM words w JOIN entries e ON e.headword = w.headword
			WHERE w.word = ?`, strings.ToLower(w))
		if err == sql.ErrNoRows || (err == nil && seen[found.Headword]) {
			continue
		} else if err != nil {
			return errorAnswer(c, fiber.StatusInternalServerError, err.Error(), "mw-failed")
		}
		html, err := inflate(found.HTML)
		if err != nil {
			return errorAnswer(c, fiber.StatusInternalServerError, err.Error(), "mw-failed")
		}
		seen[found.Headword] = true
		entries = append(entries, Entry{Word: w, Headword: found.Headword, HTML: html})
	}
	return c.JSON(fiber.Map{"entries": entries})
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
