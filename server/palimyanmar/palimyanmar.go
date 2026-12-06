// Package palimyanmar answers the tabs of the reader's dictionary panel whose dictionaries are kept
// in a database of the server, of the same form (entries, and their Roman keys): the Pāḷi–Myanmar
// ones (Tipiṭaka, Hoke Sein, Dhātvattha, and the roots, dhatu), from server-data/db/pali-myanmar.db,
// built by tools/pali-myanmar/build.mjs from the database of github.com/pndaza/pali-myanmar-dictionary,
// and the Pāḷi–Thai one (pth), from server-data/db/pali-thai.db, built by tools/pali-thai/build.mjs
// from Noppon Suwanpanich's Dictionary of Buddhist Terms. Neither states a licence: the files are
// not committed; without one its tabs say the dictionary is not installed.
package palimyanmar

import (
	"bytes"
	"compress/zlib"
	"encoding/json"
	"io"
	"regexp"
	"strings"

	"github.com/gofiber/fiber/v2"
	"github.com/pnfo/tipitaka-go/server/backend"
)

// DPD's roots, with their names in the traditional lists of roots (tools/dpd/build.py)
const dpdPanelPath = "db/dpd-panel.db"

// the most words one query may ask for, and the most entries one answer gives
const maxWords, maxEntries = 40, 60

// a database of dictionaries: its file, the dictionaries (books) it answers and its error codes
// (server.<code> in the reader's catalogs; written whole, so that npm run i18n:check finds them)
type source struct {
	path            string
	books           map[string]bool
	missing, failed string
}

// HandleLookup answers the Pāḷi–Myanmar tabs (GET /pali-myanmar/lookup)
var HandleLookup = lookup(source{"db/pali-myanmar.db", map[string]bool{"tip": true, "hok": true, "dvt": true, "dhatu": true},
	"pali-myanmar-missing", "pali-myanmar-failed"})

// HandleThaiLookup answers the Pāḷi–Thai tab (GET /pali-thai/lookup)
var HandleThaiLookup = lookup(source{"db/pali-thai.db", map[string]bool{"pth": true}, "pali-thai-missing", "pali-thai-failed"})

// Entry: an entry, its headword in Myanmar script and its text as HTML, in Myanmar
type Entry struct {
	Headword string `json:"h"`
	HTML     string `json:"d"`
}

var alikeOf = strings.NewReplacer("ā", "a", "ī", "i", "ū", "u", "ṭ", "t", "ḍ", "d", "ṇ", "n", "ḷ", "l", "ṅ", "ṃ")

func errorAnswer(c *fiber.Ctx, status int, text, code string) error {
	return c.Status(status).JSON(fiber.Map{"error": text, "code": code})
}

// lookup answers GET …/lookup?d=tip&q=word,word,… (Roman script) with {keys, alike}: the words
// that are keys of the dictionary, in the order asked; when none is, the keys spelt alike (long
// vowels as short, retroflex as dental, ṅ as ṃ) and alike true. With entries=1 it adds {entries}:
// those of the keys, in the order of the keys, each once.
func lookup(src source) fiber.Handler {
	return func(c *fiber.Ctx) error { return answer(c, src) }
}

func answer(c *fiber.Ctx, src source) error {
	book := c.Query("d")
	if !src.books[book] {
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
	db, err := backend.GetDB(src.path)
	if err == nil {
		err = db.Ping()
	}
	var tables int
	if err == nil {
		err = db.Get(&tables, "SELECT count(*) FROM sqlite_master WHERE name IN ('keys', 'entries')")
	}
	if err != nil || tables != 2 {
		text := "Dictionary data not available (" + src.path + ")"
		if err != nil {
			text += ": " + err.Error()
		}
		return errorAnswer(c, fiber.StatusServiceUnavailable, text, src.missing)
	}
	failed := func(err error) error {
		return errorAnswer(c, fiber.StatusInternalServerError, err.Error(), src.failed)
	}

	// the roots tab is keyed by the roots as the traditional lists write them (gamu, acca): a root
	// of DPD (√gam, √acc 1) is looked up by the names DPD gives it in those lists
	if book == "dhatu" {
		words = traditionalNames(words)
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

// "gamu", "dukha (8)", "dukkha 1", "hiṃsa, hisi": the names of a list, without their numbers
var listNumber = regexp.MustCompile(`\s*(\(\d+\)|\d+)\s*$`)

// the words with each root of DPD (√…) replaced by its names in the Dhātupāṭha, the Dhātumañjūsā
// and the Dhātumālā (DPD's roots table); a root DPD does not have, or a server without DPD's
// extraction, gives the root without its √; the other words stay
func traditionalNames(words []string) []string {
	db, err := backend.GetDB(dpdPanelPath)
	out := []string{}
	add := func(name string) {
		name = strings.ToLower(strings.TrimSpace(listNumber.ReplaceAllString(name, "")))
		if name == "" || name == "-" {
			return
		}
		for _, n := range out {
			if n == name {
				return
			}
		}
		out = append(out, name)
	}
	for _, w := range words {
		if !strings.HasPrefix(w, "√") {
			add(w)
			continue
		}
		found := false
		if err == nil {
			var packed [][]byte
			if db.Select(&packed, "SELECT fields FROM roots WHERE root = ? OR root LIKE ? ORDER BY root", w, w+" %") == nil {
				for _, p := range packed {
					var fields map[string]any
					text, err := inflate(p)
					if err != nil || json.Unmarshal([]byte(text), &fields) != nil {
						continue
					}
					for _, list := range []string{"dhatupatha_root", "dhatumanjusa_root", "dhatumala_root"} {
						if names, ok := fields[list].(string); ok {
							for _, name := range strings.Split(names, ",") {
								add(name)
								found = true
							}
						}
					}
				}
			}
		}
		if !found {
			add(strings.TrimPrefix(listNumber.ReplaceAllString(w, ""), "√"))
		}
	}
	return out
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
