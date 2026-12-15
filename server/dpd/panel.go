package dpd

// The DPD tab of the dictionary panel, answered from the local extraction of DPD
// (server-data/db/dpd-panel.db, built by tools/dpd/build.py and replaced each month by
// tools/dpd/update.sh) instead of dpdict.net. The server sends DPD's data, not pages: the reader
// lays the entries out itself (scripts/dpd-panel.js). The large parts of an entry, which DPD keeps
// as ready HTML (its inflection and frequency tables, its families, the tables of a root), come
// apart, when the reader opens them (GET /dpd/part), so that a word sends tens of kB instead of
// up to 2 MB.
//
//   GET /dpd/entry?q=word  {version, query, words: [what DPD says of the word], entries: [its
//                          entries, in Pāḷi order], roots: [its roots], suggestions: [words
//                          spelt alike, when DPD does not know it]}
//   GET /dpd/part?kind=…   one large part, as HTML: inflections or frequency (&id=entry), family
//                          (&type=root|word|compound|idiom|set&key=…), root-info or root-matrix (&root=…)
//
// Both carry the DPD release as their ETag: kept a day by the browser, then asked again, and
// answered 304 while the release is the same.

import (
	"bytes"
	"compress/zlib"
	"database/sql"
	"encoding/json"
	"errors"
	"io"
	"sort"
	"strconv"
	"strings"
	"sync"

	"github.com/gofiber/fiber/v2"
	"github.com/jmoiron/sqlx"
	"github.com/pnfo/tipitaka-go/server/backend"
)

const (
	panelDB        = "db/dpd-panel.db"
	maxQueryLen    = 512 // bytes: the longest key of DPD's lookup table has 280 (release v0.4.20261026)
	maxSuggestions = 10
)

// what DPD says of a word (the lookup table), each a JSON text, sent as it is
var lookupColumns = []string{"headwords", "roots", "deconstructor", "variant", "see", "spelling", "grammar",
	"help", "abbrev", "abbrev_other", "epd", "rpd", "other"}

var familyKinds = map[string]bool{"root": true, "word": true, "compound": true, "idiom": true, "set": true}

// the release of the extraction, read once for each connection (a new extraction comes with a
// new one, server/backend)
var (
	panelMetaMu sync.Mutex
	panelMeta   struct {
		db      *sqlx.DB
		version string
	}
)

func panelVersion(db *sqlx.DB) (string, error) {
	panelMetaMu.Lock()
	defer panelMetaMu.Unlock()
	if panelMeta.db != db {
		var version string
		if err := db.Get(&version, "SELECT value FROM info WHERE key = 'dpd_release_version'"); err != nil {
			return "", err
		}
		panelMeta.db, panelMeta.version = db, version
	}
	return panelMeta.version, nil
}

// PanelAvailable: whether the panel's extraction is there (else the reader asks dpdict.net,
// through the relay)
func PanelAvailable() bool {
	db, err := backend.GetDB(panelDB)
	if err != nil {
		return false
	}
	_, err = panelVersion(db)
	return err == nil
}

// panelDBFor: the extraction and its release, or an answer saying it is not there
func panelDBFor(c *fiber.Ctx) (*sqlx.DB, string, error) {
	db, err := backend.GetDB(panelDB)
	if err == nil {
		var version string
		if version, err = panelVersion(db); err == nil {
			return db, version, nil
		}
	}
	return nil, "", errorAnswer(c, fiber.StatusServiceUnavailable, "DPD panel data not available: "+err.Error(),
		"dpd-panel-missing", nil)
}

// fresh: the headers of an answer of this release; true if the browser has it already (304 sent)
func fresh(c *fiber.Ctx, version string) bool {
	etag := `"dpd-` + version + `"`
	c.Set(fiber.HeaderETag, etag)
	c.Set(fiber.HeaderCacheControl, "public, max-age=86400")
	if c.Get(fiber.HeaderIfNoneMatch) == etag {
		c.Status(fiber.StatusNotModified)
		return true
	}
	return false
}

func inflate(b []byte) ([]byte, error) {
	if len(b) == 0 {
		return nil, nil
	}
	r, err := zlib.NewReader(bytes.NewReader(b))
	if err != nil {
		return nil, err
	}
	defer r.Close()
	return io.ReadAll(r)
}

// the word as DPD looks it up: no apostrophes, ṃ for ṁ
func cleanQuery(q string) string {
	return strings.TrimSpace(strings.ReplaceAll(strings.ReplaceAll(q, "'", ""), "ṁ", "ṃ"))
}

// ---------- Pāḷi order ----------

var paliLetters = []string{"√", "a", "ā", "i", "ī", "u", "ū", "e", "o", "k", "kh", "g", "gh", "ṅ", "c", "ch", "j", "jh", "ñ",
	"ṭ", "ṭh", "ḍ", "ḍh", "ṇ", "t", "th", "d", "dh", "n", "p", "ph", "b", "bh", "m", "y", "r", "l", "v", "s", "h", "ḷ", "ṃ"}

var paliRank = func() map[string]string {
	m := make(map[string]string, len(paliLetters))
	for i, l := range paliLetters {
		m[l] = string(rune(0xE000 + i)) // private-use characters: after every other character, in this order
	}
	return m
}()

// the Pāḷi letters, the longer first (kh before k), for paliSortKey
var paliByLength = func() []string {
	l := append([]string(nil), paliLetters...)
	sort.SliceStable(l, func(i, j int) bool { return len([]rune(l[i])) > len([]rune(l[j])) })
	return l
}()

// paliSortKey: the word with each Pāḷi letter replaced by its rank; other characters as they are
func paliSortKey(word string) string {
	var b strings.Builder
	w := strings.ToLower(word)
	for len(w) > 0 {
		matched := false
		for _, l := range paliByLength {
			if strings.HasPrefix(w, l) {
				b.WriteString(paliRank[l])
				w = w[len(l):]
				matched = true
				break
			}
		}
		if !matched {
			r := []rune(w)[0]
			b.WriteRune(r)
			w = w[len(string(r)):]
		}
	}
	return b.String()
}

// ---------- GET /dpd/entry ----------

type word map[string]any

// HandleVersion answers GET /dpd/version: {version}, the DPD release of the extraction, which the
// panel cites in its credits (DPD asks that the version used be cited)
func HandleVersion(c *fiber.Ctx) error {
	db, version, err := panelDBFor(c)
	if db == nil {
		return err
	}
	if fresh(c, version) {
		return nil
	}
	return c.JSON(fiber.Map{"version": version})
}

// HandleEntry answers GET /dpd/entry?q=word
func HandleEntry(c *fiber.Ctx) error {
	q := cleanQuery(c.Query("q"))
	if q == "" || len(q) > maxQueryLen {
		return errorAnswer(c, fiber.StatusBadRequest, "Missing or too long q", "bad-request", nil)
	}
	db, version, err := panelDBFor(c)
	if db == nil {
		return err
	}
	if fresh(c, version) {
		return nil
	}
	words, err := lookUpWord(db, q)
	if err != nil {
		return errorAnswer(c, fiber.StatusInternalServerError, err.Error(), "dpd-panel-failed", nil)
	}
	answer := fiber.Map{"version": version, "query": q, "words": words, "entries": []any{}, "roots": []any{}}
	if len(words) == 0 {
		suggestions, err := suggest(db, q)
		if err != nil {
			return errorAnswer(c, fiber.StatusInternalServerError, err.Error(), "dpd-panel-failed", nil)
		}
		answer["suggestions"] = suggestions
		return c.JSON(answer)
	}
	var ids []int
	var roots []string
	for _, w := range words {
		ids = append(ids, intList(w["headwords"])...)
		roots = append(roots, stringList(w["roots"])...)
	}
	if answer["entries"], err = entriesOf(db, ids); err == nil {
		answer["roots"], err = rootsOf(db, roots)
	}
	if err != nil {
		return errorAnswer(c, fiber.StatusInternalServerError, err.Error(), "dpd-panel-failed", nil)
	}
	return c.JSON(answer)
}

// lookUpWord: the rows of the lookup table for q, as DPD looks a word up (a match regardless of
// case): q itself and q with a final full stop (the abbreviations), and the keys that differ from
// them only in case (grammar and Grammar), each once; the keys spelt as q first, then the others
// in the order of their keys. (DPD gives them in the order of the rows of its own table, which
// the extraction does not keep.)
func lookUpWord(db *sqlx.DB, q string) ([]word, error) {
	cols := "key, " + strings.Join(lookupColumns, ", ")
	lower := strings.ToLower(q)
	return lookupRows(db, "SELECT "+cols+" FROM lookup WHERE key IN (?, ?, ?, ?) OR key IN "+
		"(SELECT key FROM lower WHERE lower IN (?, ?)) ORDER BY key NOT IN (?, ?), key",
		q, q+".", lower, lower+".", lower, lower+".", q, q+".")
}

func lookupRows(db *sqlx.DB, query string, args ...any) ([]word, error) {
	rows, err := db.Query(query, args...)
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	words := []word{}
	for rows.Next() {
		values := make([]sql.NullString, len(lookupColumns)+1)
		dest := make([]any, len(values))
		for i := range values {
			dest[i] = &values[i]
		}
		if err := rows.Scan(dest...); err != nil {
			return nil, err
		}
		w := word{"key": values[0].String}
		for i, col := range lookupColumns {
			if v := values[i+1].String; v != "" && json.Valid([]byte(v)) {
				w[col] = json.RawMessage(v)
			}
		}
		words = append(words, w)
	}
	return words, rows.Err()
}

func intList(v any) []int {
	var out []int
	if raw, ok := v.(json.RawMessage); ok {
		_ = json.Unmarshal(raw, &out)
	}
	return out
}

func stringList(v any) []string {
	var out []string
	if raw, ok := v.(json.RawMessage); ok {
		_ = json.Unmarshal(raw, &out)
	}
	return out
}

// suggest: words DPD knows that begin like q, each with entries; with fewer letters of q while
// there are none (down to three)
func suggest(db *sqlx.DB, q string) ([]string, error) {
	runes := []rune(strings.ToLower(q))
	for n := len(runes); n >= 3; n-- {
		prefix := string(runes[:n])
		var keys []string
		err := db.Select(&keys, `SELECT key FROM lookup WHERE key >= ? AND key < ? AND headwords IS NOT NULL
			ORDER BY length(key), key LIMIT ?`, prefix, prefix+"\U0010FFFF", maxSuggestions)
		if err != nil || len(keys) > 0 {
			return keys, err
		}
	}
	return []string{}, nil
}

// entriesOf: the entries, each once, in Pāḷi order, with the families DPD has for each and
// whether they have an inflection and a frequency table
func entriesOf(db *sqlx.DB, ids []int) ([]map[string]any, error) {
	entries := []map[string]any{}
	if len(ids) == 0 {
		return entries, nil
	}
	query, args, err := sqlx.In(`SELECT id, fields, inflections IS NOT NULL, frequency IS NOT NULL FROM headwords WHERE id IN (?)`, ids)
	if err != nil {
		return nil, err
	}
	rows, err := db.Query(db.Rebind(query), args...)
	if err != nil {
		return nil, err
	}
	type family struct{ kind, key string }
	var wanted []family
	for rows.Next() {
		var id int
		var packed []byte
		var inflections, frequency bool
		if err := rows.Scan(&id, &packed, &inflections, &frequency); err != nil {
			rows.Close()
			return nil, err
		}
		fields, err := inflate(packed)
		if err != nil {
			rows.Close()
			return nil, err
		}
		e := map[string]any{}
		if err := json.Unmarshal(fields, &e); err != nil {
			rows.Close()
			return nil, err
		}
		e["id"], e["has_inflections"], e["has_frequency"] = id, inflections, frequency
		e["families"] = candidateFamilies(e)
		for kind, keys := range e["families"].(map[string][]string) {
			for _, k := range keys {
				wanted = append(wanted, family{kind, k})
			}
		}
		entries = append(entries, e)
	}
	rows.Close()
	if err := rows.Err(); err != nil {
		return nil, err
	}
	// the families that DPD has, of those the entries name
	have := map[family]bool{}
	for start := 0; start < len(wanted); start += 400 {
		part := wanted[start:min(start+400, len(wanted))]
		var b strings.Builder
		args := make([]any, 0, 2*len(part))
		for i, f := range part {
			if i > 0 {
				b.WriteString(",")
			}
			b.WriteString("(?,?)")
			args = append(args, f.kind, f.key)
		}
		found, err := db.Query("SELECT kind, key FROM families WHERE (kind, key) IN (VALUES "+b.String()+")", args...)
		if err != nil {
			return nil, err
		}
		for found.Next() {
			var f family
			if err := found.Scan(&f.kind, &f.key); err == nil {
				have[f] = true
			}
		}
		found.Close()
	}
	for _, e := range entries {
		families := map[string][]string{}
		for kind, keys := range e["families"].(map[string][]string) {
			for _, k := range keys {
				if have[family{kind, k}] {
					families[kind] = append(families[kind], k)
				}
			}
		}
		e["families"] = families
	}
	// the class and meaning of each entry's root, shown with it (√gam･1 a (go))
	rootFields := map[string]map[string]any{}
	for _, e := range entries {
		name, _ := e["root_key"].(string)
		if name == "" {
			continue
		}
		if _, done := rootFields[name]; !done {
			rootFields[name] = nil
			var packed []byte
			if err := db.Get(&packed, "SELECT fields FROM roots WHERE root = ?", name); err == nil {
				if fields, err := inflate(packed); err == nil {
					var r map[string]any
					if json.Unmarshal(fields, &r) == nil {
						rootFields[name] = r
					}
				}
			} else if !errors.Is(err, sql.ErrNoRows) {
				return nil, err
			}
		}
		if r := rootFields[name]; r != nil {
			e["root_group"], e["root_meaning"] = r["root_group"], r["root_meaning"]
		}
	}
	sort.SliceStable(entries, func(i, j int) bool {
		a, _ := entries[i]["lemma_1"].(string)
		b, _ := entries[j]["lemma_1"].(string)
		return paliSortKey(a) < paliSortKey(b)
	})
	return entries, nil
}

// candidateFamilies: the families an entry names, by kind, as DPD finds them: the compound and
// idiom families of its lemma when it names none
func candidateFamilies(e map[string]any) map[string][]string {
	str := func(k string) string { s, _ := e[k].(string); return s }
	split := func(s, sep string) []string {
		var out []string
		for _, p := range strings.Split(s, sep) {
			if p = strings.TrimSpace(p); p != "" {
				out = append(out, p)
			}
		}
		return out
	}
	lemma := lemmaNumber.ReplaceAllString(str("lemma_1"), "")
	families := map[string][]string{}
	if fr := str("family_root"); fr != "" && str("root_key") != "" {
		families["root"] = []string{str("root_key") + " " + fr}
	}
	if fw := str("family_word"); fw != "" {
		families["word"] = []string{fw}
	}
	if families["compound"] = split(str("family_compound"), " "); len(families["compound"]) == 0 {
		families["compound"] = []string{lemma}
	}
	if families["idiom"] = split(str("family_idioms"), " "); len(families["idiom"]) == 0 {
		families["idiom"] = []string{lemma}
	}
	families["set"] = split(str("family_set"), ";")
	// each family once (DPD names some twice, "añña añña"), the first time it is named
	for kind, keys := range families {
		seen := map[string]bool{}
		unique := keys[:0]
		for _, k := range keys {
			if !seen[k] {
				seen[k] = true
				unique = append(unique, k)
			}
		}
		families[kind] = unique
	}
	return families
}

// rootsOf: the roots, each once, without their two tables (asked for apart), with whether they
// have them and the keys of their root families, in Pāḷi order
func rootsOf(db *sqlx.DB, names []string) ([]map[string]any, error) {
	roots := []map[string]any{}
	seen := map[string]bool{}
	for _, name := range names {
		if seen[name] {
			continue
		}
		seen[name] = true
		var packed []byte
		if err := db.Get(&packed, "SELECT fields FROM roots WHERE root = ?", name); err != nil {
			if errors.Is(err, sql.ErrNoRows) {
				continue
			}
			return nil, err
		}
		fields, err := inflate(packed)
		if err != nil {
			return nil, err
		}
		r := map[string]any{}
		if err := json.Unmarshal(fields, &r); err != nil {
			return nil, err
		}
		_, info := r["root_info"]
		_, matrix := r["root_matrix"]
		delete(r, "root_info")
		delete(r, "root_matrix")
		r["has_info"], r["has_matrix"] = info, matrix
		var families []string
		if err := db.Select(&families, "SELECT key FROM families WHERE root = ? AND kind = 'root'", name); err != nil {
			return nil, err
		}
		sort.SliceStable(families, func(i, j int) bool { return paliSortKey(families[i]) < paliSortKey(families[j]) })
		r["families"] = families
		roots = append(roots, r)
	}
	return roots, nil
}

// ---------- GET /dpd/part ----------

// HandlePart answers GET /dpd/part with one large part of an entry or a root, as DPD writes it
func HandlePart(c *fiber.Ctx) error {
	db, version, err := panelDBFor(c)
	if db == nil {
		return err
	}
	var packed []byte
	field := ""
	switch kind := c.Query("kind"); kind {
	case "inflections", "frequency":
		id, convErr := strconv.Atoi(c.Query("id"))
		if convErr != nil {
			return errorAnswer(c, fiber.StatusBadRequest, "Bad id", "bad-request", nil)
		}
		err = db.Get(&packed, "SELECT "+kind+" FROM headwords WHERE id = ?", id)
	case "family":
		if !familyKinds[c.Query("type")] || c.Query("key") == "" {
			return errorAnswer(c, fiber.StatusBadRequest, "Bad family", "bad-request", nil)
		}
		err = db.Get(&packed, "SELECT html FROM families WHERE kind = ? AND key = ?", c.Query("type"), c.Query("key"))
	case "root-info", "root-matrix":
		field = strings.Replace(kind, "-", "_", 1)
		err = db.Get(&packed, "SELECT fields FROM roots WHERE root = ?", c.Query("root"))
	default:
		return errorAnswer(c, fiber.StatusBadRequest, "Unknown kind", "bad-request", nil)
	}
	if errors.Is(err, sql.ErrNoRows) {
		return errorAnswer(c, fiber.StatusNotFound, "No such part", "dpd-part-missing", nil)
	} else if err != nil {
		return errorAnswer(c, fiber.StatusInternalServerError, err.Error(), "dpd-panel-failed", nil)
	}
	if fresh(c, version) {
		return nil
	}
	html, err := inflate(packed)
	if err == nil && field != "" {
		var r map[string]any
		if err = json.Unmarshal(html, &r); err == nil {
			text, _ := r[field].(string)
			html = []byte(text)
		}
	}
	if err != nil {
		return errorAnswer(c, fiber.StatusInternalServerError, err.Error(), "dpd-panel-failed", nil)
	}
	// The panel fetches this as text and sanitizes it before rendering.
	// Direct navigation must not create a document on the reader's origin.
	c.Set(fiber.HeaderContentType, fiber.MIMETextPlainCharsetUTF8)
	return c.Send(html)
}
