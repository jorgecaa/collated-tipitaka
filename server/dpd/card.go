package dpd

// The grammar card: the entries of a word form with their grammatical fields, answered from the
// local extraction of DPD (server-data/db/dpd-card.db, built by tools/dpd/build.py), so that
// a card shown on every word the mouse rests on does not query dpdict.net.

import (
	"encoding/json"
	"fmt"
	"regexp"
	"strings"
	"sync"

	"github.com/gofiber/fiber/v2"
	"github.com/jmoiron/sqlx"
	"github.com/pnfo/tipitaka-go/server/backend"
)

const cardDB = "db/dpd-card.db"
const spanishCardDB = "db/dpd-card-es.db"

func cardDatabase(c *fiber.Ctx) string {
	if c.Query("lang") == "es" && spanishURL != "" {
		return spanishCardDB
	}
	return cardDB
}

// Entry: one DPD entry of the form, with the parsings of the form that belong to it
type Entry struct {
	ID                   int      `db:"id" json:"id"`
	Lemma                string   `db:"lemma_1" json:"lemma"`
	Pos                  string   `db:"pos" json:"pos"`
	Grammar              string   `db:"grammar" json:"grammar"`
	DerivedFrom          string   `db:"derived_from" json:"derived_from"`
	Neg                  string   `db:"neg" json:"neg"`
	Verb                 string   `db:"verb" json:"verb"`
	Trans                string   `db:"trans" json:"trans"`
	PlusCase             string   `db:"plus_case" json:"plus_case"`
	Meaning              string   `db:"meaning_1" json:"meaning"`
	MeaningEnglish       string   `db:"meaning_en" json:"meaning_en,omitempty"`
	MeaningLit           string   `db:"meaning_lit" json:"meaning_lit"`
	Meaning2             string   `db:"meaning_2" json:"meaning_2"`
	RootKey              string   `db:"root_key" json:"root_key"`
	RootSign             string   `db:"root_sign" json:"root_sign"`
	RootBase             string   `db:"root_base" json:"root_base"`
	Construction         string   `db:"construction" json:"construction"`
	Derivative           string   `db:"derivative" json:"derivative"`
	Suffix               string   `db:"suffix" json:"suffix"`
	CompoundType         string   `db:"compound_type" json:"compound_type"`
	CompoundConstruction string   `db:"compound_construction" json:"compound_construction"`
	Antonym              string   `db:"antonym" json:"antonym"`
	Synonym              string   `db:"synonym" json:"synonym"`
	Variant              string   `db:"variant" json:"variant"`
	Commentary           string   `db:"commentary" json:"commentary"`
	Notes                string   `db:"notes" json:"notes"`
	Sanskrit             string   `db:"sanskrit" json:"sanskrit"`
	RootGroup            string   `db:"root_group" json:"root_group"` // of the root (roots table)
	RootMeaning          string   `db:"root_meaning" json:"root_meaning"`
	SanskritRoot         string   `db:"sanskrit_root" json:"sanskrit_root"`
	SanskritRootClass    string   `db:"sanskrit_root_class" json:"sanskrit_root_class"`
	SanskritRootMeaning  string   `db:"sanskrit_root_meaning" json:"sanskrit_root_meaning"`
	Forms                []string `db:"-" json:"forms"`
}

// "nandī 1.01" → "nandī": the lemma as the parsings of a form name it
var lemmaNumber = regexp.MustCompile(`\s+[\d.]+$`)

// the part of speech of an entry as the parsings group it: nouns and verbs by their kind
var posGroups = map[string]string{
	"masc": "noun", "fem": "noun", "nt": "noun", "abstr": "noun", "card": "card", "ordin": "ordin",
	"pr": "verb", "aor": "verb", "fut": "verb", "opt": "verb", "imp": "verb", "cond": "verb", "perf": "verb", "imperf": "verb",
}

// the most forms one request may ask for (POST /dpd/cards), and the longest form
const (
	maxForms   = 200
	maxFormLen = 512 // bytes, as the panel's maxQueryLen: the longest key of DPD has 280
)

// what the card queries need to know of the extraction once: its DPD release and whether it has
// the roots table. Read on first use of each connection: a new extraction put in its place (once a
// month, tools/dpd/update.sh) comes with a new connection (server/backend), read again.
type cardMetadata struct {
	db       *sqlx.DB
	version  string
	hasRoots bool
}

var (
	cardMetaMu sync.Mutex
	cardMeta   = make(map[string]cardMetadata)
)

func cardInfo(name string, db *sqlx.DB) (string, bool, error) {
	cardMetaMu.Lock()
	defer cardMetaMu.Unlock()
	info := cardMeta[name]
	if info.db != db {
		var version string
		if err := db.Get(&version, "SELECT value FROM info WHERE key = 'dpd_release_version'"); err != nil {
			return "", false, err
		}
		var hasRoots bool
		_ = db.Get(&hasRoots, "SELECT count(*) > 0 FROM sqlite_master WHERE name = 'roots'")
		info = cardMetadata{db, version, hasRoots}
		cardMeta[name] = info
	}
	return info.version, info.hasRoots, nil
}

// HandleCard answers GET /dpd/card?q=form with {entries, grammar, version}; no entries when DPD does
// not know the form. grammar: DPD's parsings of the form, [[lemma, part of speech, parsing], …].
func HandleCard(c *fiber.Ctx) error {
	q := strings.TrimSpace(c.Query("q"))
	if q == "" {
		return errorAnswer(c, fiber.StatusBadRequest, "Missing q", "bad-request", nil)
	}
	name := cardDatabase(c)
	db, err := backend.GetDB(name)
	if err != nil {
		return cardMissing(c, err)
	}
	version, hasRoots, err := cardInfo(name, db)
	if err != nil {
		return cardMissing(c, err)
	}
	cards, grammar, err := lookUpForms(db, []string{q}, hasRoots)
	if err != nil {
		return errorAnswer(c, fiber.StatusInternalServerError, err.Error(), "dpd-card-failed", nil)
	}
	c.Set(fiber.HeaderCacheControl, "public, max-age=86400")
	return c.JSON(fiber.Map{"entries": cards[q], "grammar": grammar[q], "version": version})
}

// HandleCards answers POST /dpd/cards {"forms": [form, …]} with {cards: {form: entries}, grammar:
// {form: parsings}, version}, parsings as in HandleCard:
// the cards of the words around the one the mouse rests on, asked for together, so that the next
// words need no request of their own (a request is a round trip to the server, long for distant
// readers). A form DPD does not know has no entries. At most maxForms forms.
func HandleCards(c *fiber.Ctx) error {
	var body struct {
		Forms []string `json:"forms"`
	}
	if err := json.Unmarshal(c.Body(), &body); err != nil {
		return errorAnswer(c, fiber.StatusBadRequest, "Malformed request", "bad-request", nil)
	}
	forms := make([]string, 0, len(body.Forms))
	seen := map[string]bool{}
	for _, f := range body.Forms {
		f = strings.TrimSpace(f)
		if f != "" && len(f) <= maxFormLen && !seen[f] {
			seen[f] = true
			forms = append(forms, f)
		}
	}
	if len(forms) == 0 || len(forms) > maxForms {
		return errorAnswer(c, fiber.StatusBadRequest, fmt.Sprintf("Between 1 and %d forms", maxForms), "bad-request", nil)
	}
	name := cardDatabase(c)
	db, err := backend.GetDB(name)
	if err != nil {
		return cardMissing(c, err)
	}
	version, hasRoots, err := cardInfo(name, db)
	if err != nil {
		return cardMissing(c, err)
	}
	cards, grammar, err := lookUpForms(db, forms, hasRoots)
	if err != nil {
		return errorAnswer(c, fiber.StatusInternalServerError, err.Error(), "dpd-card-failed", nil)
	}
	return c.JSON(fiber.Map{"cards": cards, "grammar": grammar, "version": version})
}

// lookUpForms: the entries of each form, in DPD's order, with the parsings of the form that belong
// to each, and all the parsings of each form known (DPD's grammar table of the word); two queries
// whatever the number of forms
func lookUpForms(db *sqlx.DB, forms []string, hasRoots bool) (map[string][]Entry, map[string][][]string, error) {
	cards := make(map[string][]Entry, len(forms))
	grammar := make(map[string][][]string)
	for _, f := range forms {
		cards[f] = []Entry{}
	}
	query, args, err := sqlx.In("SELECT form, headwords, grammar FROM forms WHERE form IN (?)", forms)
	if err != nil {
		return nil, nil, err
	}
	var rows []struct {
		Form      string `db:"form"`
		Headwords string `db:"headwords"`
		Grammar   string `db:"grammar"`
	}
	if err := db.Select(&rows, db.Rebind(query), args...); err != nil {
		return nil, nil, err
	}
	type found struct {
		ids      []int
		parsings [][]string // [lemma, part of speech, parsing]
	}
	known := make(map[string]found, len(rows))
	var allIDs []int
	for _, r := range rows {
		var f found
		if err := json.Unmarshal([]byte(r.Headwords), &f.ids); err != nil || len(f.ids) == 0 {
			continue
		}
		_ = json.Unmarshal([]byte(r.Grammar), &f.parsings) // some forms have no parsing
		known[r.Form] = f
		if len(f.parsings) > 0 {
			grammar[r.Form] = f.parsings
		}
		allIDs = append(allIDs, f.ids...)
	}
	if len(allIDs) == 0 {
		return cards, grammar, nil
	}
	// with the fields of their roots; an extraction built before the roots were added has none
	selectEntries := `SELECT h.*, coalesce(r.root_group, '') AS root_group, coalesce(r.root_meaning, '') AS root_meaning,
		coalesce(r.sanskrit_root, '') AS sanskrit_root, coalesce(r.sanskrit_root_class, '') AS sanskrit_root_class,
		coalesce(r.sanskrit_root_meaning, '') AS sanskrit_root_meaning
		FROM headwords h LEFT JOIN roots r ON r.root = h.root_key WHERE h.id IN (?)`
	if !hasRoots {
		selectEntries = `SELECT *, '' AS root_group, '' AS root_meaning, '' AS sanskrit_root, '' AS sanskrit_root_class,
			'' AS sanskrit_root_meaning FROM headwords h WHERE h.id IN (?)`
	}
	query, args, err = sqlx.In(selectEntries, allIDs)
	if err != nil {
		return nil, nil, err
	}
	var entries []Entry
	if err := db.Select(&entries, db.Rebind(query), args...); err != nil {
		return nil, nil, err
	}
	byID := make(map[int]Entry, len(entries))
	for _, e := range entries {
		byID[e.ID] = e
	}
	for form, f := range known {
		list := make([]Entry, 0, len(f.ids))
		for _, id := range f.ids { // in DPD's order
			e, ok := byID[id]
			if !ok {
				continue
			}
			e.Forms = formsOf(e, f.parsings)
			list = append(list, e)
		}
		cards[form] = list
	}
	return cards, grammar, nil
}

// the parsings of the form that belong to the entry: same lemma and, where they tell them apart,
// the same part of speech: first those that start with it (masc acc sg for a masc noun), then
// those of its group (nandi the noun, nandi the aorist), then any of the lemma
func formsOf(e Entry, parsings [][]string) []string {
	lemma := lemmaNumber.ReplaceAllString(e.Lemma, "")
	group := posGroups[e.Pos]
	if group == "" {
		group = e.Pos
	}
	own, sameGroup, sameLemma := []string{}, []string{}, []string{}
	for _, p := range parsings {
		if len(p) < 3 || p[0] != lemma {
			continue
		}
		sameLemma = append(sameLemma, p[2])
		if p[1] == group {
			sameGroup = append(sameGroup, p[2])
			if strings.HasPrefix(p[2], e.Pos+" ") {
				own = append(own, p[2])
			}
		}
	}
	if len(own) > 0 {
		return own
	} else if len(sameGroup) > 0 {
		return sameGroup
	}
	return sameLemma
}

func cardMissing(c *fiber.Ctx, err error) error {
	return errorAnswer(c, fiber.StatusServiceUnavailable, "grammar card data not available: "+err.Error(),
		"dpd-card-missing", nil)
}
