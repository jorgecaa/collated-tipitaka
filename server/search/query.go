package search

import (
	"fmt"
	"regexp"
	"sort"
	"strings"
	"time"
	"unicode/utf8"
)

// Request is the body of POST /search. The query comes in Roman script (the reader converts the
// other scripts before sending it), each word separated by spaces.
type Request struct {
	Q        string   `json:"q"`
	Mode     string   `json:"mode"`     // "words" (default): words, * and ? as wildcards; "regex": a regular expression per word
	Fold     bool     `json:"fold"`     // match without diacritics (ā = a, ṃ = m…)
	Exact    bool     `json:"exact"`    // words: the whole word; else the words that begin so
	Phrase   bool     `json:"phrase"`   // several words: one after the other
	Order    bool     `json:"order"`    // not a phrase: in the order written
	Distance int      `json:"distance"` // not a phrase: at most this many words from the first one
	Filter   []string `json:"filter"`   // collections: the letters their file ids begin with; empty: all
	Sort     string   `json:"sort"`     // "book" (default), "left", "right": by the words before or after
	Page     int      `json:"page"`     // from 0
	Size     int      `json:"size"`     // hits per page
	Context  int      `json:"context"`  // words of context on each side
	Para     bool     `json:"para"`     // the context is the hit's whole paragraph (its line), at most maxParaWords on each side
	Layer    string   `json:"layer"`    // "text" (default): the base text (Bᵉ); "readings": the readings of the other editions; "both"
	Wit      []string `json:"wit"`      // readings: the editions searched (Ce, Ee, Se, Ms); empty: all
	Equiv    []string `json:"equiv"`    // letters taken as the same: bv, pb, retro, gem (equiv.go)
	Pair     []string `json:"pair"`     // and a pair of the reader's own: [letters, letters]
}

const (
	maxTerms       = 8
	maxTermLength  = 200
	maxForms       = 50000   // forms one word may match (the most frequent are kept)
	maxOccurrences = 2000000 // places one word may match
	maxKept        = 10000   // hits kept, sorted and paged; the others are only counted
	maxSize        = 200
	defaultSize    = 50
	maxContext     = 20
	maxParaWords   = 300 // words of the paragraph on each side of a hit, with Para
	defaultContext = 8
	defaultDist    = 10
	timeLimit      = 2 * time.Second
	formsShown     = 30
)

// queryError is an answer that is not a result: its code is shown to the reader as server.<code>
type queryError struct {
	status int
	code   string
	params map[string]interface{}
	msg    string
}

func (e *queryError) Error() string { return e.msg }

func badRequest(code, msg string, params map[string]interface{}) *queryError {
	return &queryError{status: 400, code: code, params: params, msg: msg}
}

// Hit is one place where the query matched
type Hit struct {
	File string `json:"file"`
	Line int    `json:"line"`
	Para string `json:"para,omitempty"` // the VRI paragraph number of its line ("12", "12-15")
	// the headings of its file that the reader's tree shows, from the top down to the unit it is in
	Units   []HitUnit `json:"units,omitempty"`
	Offsets []int32   `json:"offsets"` // word offsets in the file, one per word of the query
	Words   []string  `json:"words"`   // the words at those offsets (Sinhala)
	Left    string    `json:"left"`    // context before, the match and after (Sinhala)
	Match   string    `json:"match"`
	Right   string    `json:"right"`
	// with Para: the paragraph goes on before Left or after Right (cut at maxParaWords)
	LeftCut  bool `json:"leftCut,omitempty"`
	RightCut bool `json:"rightCut,omitempty"`
	// the readings the query matched, when it matched in them: Offsets and Match are then the base
	// words they replace
	Readings []HitReading `json:"readings,omitempty"`
}

// HitUnit is a heading of the tree above a hit: its entry in the title index and its number
type HitUnit struct {
	ID  int    `json:"id"`
	Num string `json:"num,omitempty"`
}

// HitReading is a reading of other editions that a word of the query matched
type HitReading struct {
	Wit  []string `json:"wit"`  // the editions that print it
	Text string   `json:"text"` // its words (Sinhala)
	Base string   `json:"base"` // the base words it replaces (Sinhala)
}

// Result is the answer of POST /search
type Result struct {
	Build          string          `json:"build"`
	Total          int             `json:"total"`          // hits found
	Kept           int             `json:"kept"`           // hits sorted and paged (at most maxKept)
	FormsTruncated bool            `json:"formsTruncated"` // a word matched more than maxForms forms
	Page           int             `json:"page"`
	Size           int             `json:"size"`
	Hits           []Hit           `json:"hits"`
	Forms          [][]interface{} `json:"forms"` // [word (Sinhala), hits] of the forms matched, most frequent first
}

type termKind int

const (
	kindExact termKind = iota
	kindPrefix
	kindRegex
)

type term struct {
	text string
	kind termKind
	re   *regexp.Regexp
}

// the Roman letters with diacritics, without them (the index folds with NFD; the reader sends NFC)
var foldReplacer = strings.NewReplacer("ā", "a", "ī", "i", "ū", "u", "ṃ", "m", "ṁ", "m", "ṅ", "n", "ñ", "n",
	"ṭ", "t", "ḍ", "d", "ṇ", "n", "ḷ", "l", "ḥ", "h", "ṛ", "r", "ṝ", "r", "ś", "s", "ṣ", "s")

func normalize(s string, fold bool) string {
	s = strings.ReplaceAll(strings.ToLower(s), "ṁ", "ṃ")
	if fold {
		s = foldReplacer.Replace(s)
	}
	return s
}

var wildcards = regexp.MustCompile(`[*?%_]`)

func parseTerms(req *Request, eq *equivalence) ([]term, error) {
	words := strings.Fields(req.Q)
	if len(words) == 0 {
		return nil, badRequest("search-empty", "empty query", nil)
	}
	if len(words) > maxTerms {
		return nil, badRequest("search-too-many-words", "too many words", map[string]interface{}{"count": maxTerms})
	}
	terms := make([]term, 0, len(words))
	for _, w := range words {
		if utf8.RuneCountInString(w) > maxTermLength {
			return nil, badRequest("search-word-too-long", "word too long", map[string]interface{}{"count": maxTermLength})
		}
		w = normalize(w, req.Fold)
		if eq != nil {
			w = eq.apply(w)
		}
		if req.Mode == "regex" {
			if len(w) > 2 && strings.HasPrefix(w, "/") && strings.HasSuffix(w, "/") {
				w = w[1 : len(w)-1]
			}
			re, err := regexp.Compile("^(?:" + w + ")$")
			if err != nil {
				return nil, badRequest("search-regex-invalid", err.Error(), map[string]interface{}{"term": w})
			}
			terms = append(terms, term{text: w, kind: kindRegex, re: re})
		} else if wildcards.MatchString(w) {
			var b strings.Builder
			for _, r := range w {
				switch r {
				case '*', '%':
					b.WriteString(".*")
				case '?', '_':
					b.WriteString(".")
				default:
					b.WriteString(regexp.QuoteMeta(string(r)))
				}
			}
			terms = append(terms, term{text: w, kind: kindRegex, re: regexp.MustCompile("^(?:" + b.String() + ")$")})
		} else if req.Exact {
			terms = append(terms, term{text: w, kind: kindExact})
		} else {
			terms = append(terms, term{text: w, kind: kindPrefix})
		}
	}
	return terms, nil
}

type deadline time.Time

func (d deadline) passed() bool { return time.Now().After(time.Time(d)) }

var errTimeout = &queryError{status: 503, code: "search-timeout", msg: "the query took too long"}

// matchForms: the numbers of the forms a word matches; over the Roman forms by binary search where
// the word (or the literal start of its expression) allows it, over the folded forms or the forms
// mapped by the equivalences one by one
func (idx *index) matchForms(t term, fold bool, eq *equivalence, dl deadline) ([]int32, bool, error) {
	var found []int32
	test := func(s string) bool {
		switch t.kind {
		case kindExact:
			return s == t.text
		case kindPrefix:
			return strings.HasPrefix(s, t.text)
		}
		return t.re.MatchString(s)
	}
	if fold || eq != nil {
		list := &idx.folds
		if eq != nil {
			list = idx.mapped(eq, fold)
		}
		for i := 0; i < idx.size(); i++ {
			if i&0x3fff == 0 && dl.passed() {
				return nil, false, errTimeout
			}
			if test(list.at(i)) {
				found = append(found, int32(i))
			}
		}
	} else {
		prefix := t.text
		if t.kind == kindRegex {
			prefix, _ = t.re.LiteralPrefix()
		}
		for i := idx.lowerBound(prefix); i < idx.size(); i++ {
			s := idx.forms.at(i)
			if !strings.HasPrefix(s, prefix) || (t.kind == kindExact && s != t.text) {
				break
			}
			if i&0x3fff == 0 && dl.passed() {
				return nil, false, errTimeout
			}
			if test(s) {
				found = append(found, int32(i))
			}
		}
	}
	truncated := false
	if len(found) > maxForms {
		sort.Slice(found, func(a, b int) bool { return idx.freq[found[a]] > idx.freq[found[b]] })
		found = found[:maxForms]
		truncated = true
	}
	return found, truncated, nil
}

// occ is a place of a form: in the base text (rd 0) or in a reading (rd: its number + 1; off: the
// offset of its first base word plus the index of the word in the reading, so that the words of a
// reading follow each other as a phrase)
type occ struct{ off, form, rd int32 }

// occurrences: where the forms are, by file (offsets in order), in the files allowed, in the base
// text, in the readings of the editions of wit, or in both
func (idx *index) occurrences(forms []int32, allowed []bool, layer string, wit uint8, dl deadline) (map[int32][]occ, error) {
	byFile := make(map[int32][]occ)
	total := 0
	if layer != "text" && len(idx.rdFile) > 0 {
		if err := idx.readingOccurrences(forms, allowed, wit, byFile, &total, dl); err != nil {
			return nil, err
		}
	}
	if layer != "readings" {
		err := idx.forEachChunk("postings", forms, dl, func(form int32, data []byte) error {
			v := decodeVarints(data, false)
			file := int32(0)
			for i := 0; i < len(v); {
				file += v[i]
				count := int(v[i+1])
				i += 2
				if allowed == nil || allowed[file] {
					off := int32(0)
					for j := 0; j < count; j++ {
						off += v[i+j]
						byFile[file] = append(byFile[file], occ{off, form, 0})
					}
					total += count
				}
				i += count
			}
			if total > maxOccurrences {
				return badRequest("search-term-too-broad", "a word matches too many places", nil)
			}
			return nil
		})
		if err != nil {
			return nil, err
		}
	}
	for _, list := range byFile {
		if len(list) > 1 && !sort.SliceIsSorted(list, func(a, b int) bool { return list[a].off < list[b].off }) {
			sort.SliceStable(list, func(a, b int) bool { return list[a].off < list[b].off })
		}
	}
	return byFile, nil
}

// forEachChunk runs a query over the rows of a table for the forms, 500 at a time
func (idx *index) forEachChunk(table string, forms []int32, dl deadline, each func(form int32, data []byte) error) error {
	const chunk = 500
	for start := 0; start < len(forms); start += chunk {
		if dl.passed() {
			return errTimeout
		}
		end := start + chunk
		if end > len(forms) {
			end = len(forms)
		}
		ids := forms[start:end]
		args := make([]interface{}, len(ids))
		marks := make([]string, len(ids))
		for i, id := range ids {
			args[i], marks[i] = id, "?"
		}
		rows, err := idx.db.Query("SELECT form, data FROM "+table+" WHERE form IN ("+strings.Join(marks, ",")+")", args...)
		if err != nil {
			return err
		}
		for rows.Next() {
			var form int32
			var data []byte
			if err := rows.Scan(&form, &data); err != nil {
				rows.Close()
				return err
			}
			if err := each(form, data); err != nil {
				rows.Close()
				return err
			}
		}
		rows.Close()
	}
	return nil
}

func (idx *index) readingOccurrences(forms []int32, allowed []bool, wit uint8, byFile map[int32][]occ, total *int, dl deadline) error {
	return idx.forEachChunk("rpostings", forms, dl, func(form int32, data []byte) error {
		v := decodeVarints(data, false)
		rd := int32(0)
		for i := 0; i+1 < len(v); i += 2 {
			rd += v[i]
			if int(rd) >= len(idx.rdFile) || idx.rdWit[rd]&wit == 0 {
				continue
			}
			file := idx.rdFile[rd]
			if allowed != nil && !allowed[file] {
				continue
			}
			byFile[file] = append(byFile[file], occ{idx.rdFirst[rd] + v[i+1], form, rd + 1})
			*total++
		}
		if *total > maxOccurrences {
			return badRequest("search-term-too-broad", "a word matches too many places", nil)
		}
		return nil
	})
}

type hit struct {
	file  int32
	offs  []int32
	forms []int32
	rds   []int32 // the reading of each word (its number + 1), 0 for the base text
}

// baseOffsets: the offsets of the base words of a hit, those of its readings' notes included, in
// order and once each
func (idx *index) baseOffsets(h hit) []int32 {
	var out []int32
	for i, o := range h.offs {
		if h.rds[i] == 0 {
			out = append(out, o)
			continue
		}
		rd := h.rds[i] - 1
		for b := idx.rdFirst[rd]; b <= idx.rdLast[rd]; b++ {
			out = append(out, b)
		}
	}
	sort.Slice(out, func(a, b int) bool { return out[a] < out[b] })
	n := 0
	for i, o := range out {
		if i == 0 || o != out[n-1] {
			out[n] = o
			n++
		}
	}
	return out[:n]
}

// find: the first occurrence at or after off
func find(list []occ, off int32) int {
	return sort.Search(len(list), func(i int) bool { return list[i].off >= off })
}

// sequences: the hits of a file, given the occurrences of each word there
func sequences(req *Request, occs [][]occ, emit func(offs, forms, rds []int32)) {
	n := len(occs)
	dist := int32(req.Distance)
	offs, forms, rds := make([]int32, n), make([]int32, n), make([]int32, n)
	for _, first := range occs[0] {
		offs[0], forms[0], rds[0] = first.off, first.form, first.rd
		ok := true
		for k := 1; k < n && ok; k++ {
			list := occs[k]
			switch {
			case req.Phrase:
				// the next word at the next offset; a word of a reading only after a word of
				// the same reading or of the base text
				want := first.off + int32(k)
				ok = false
				for i := find(list, want); i < len(list) && list[i].off == want; i++ {
					if list[i].rd == 0 || list[i].rd == rds[k-1] || rds[k-1] == 0 {
						offs[k], forms[k], rds[k], ok = want, list[i].form, list[i].rd, true
						break
					}
				}
			case req.Order:
				i := find(list, offs[k-1]+1)
				ok = i < len(list) && list[i].off-first.off <= dist
				if ok {
					offs[k], forms[k], rds[k] = list[i].off, list[i].form, list[i].rd
				}
			default:
				ok = false
				for i := find(list, first.off-dist); i < len(list) && list[i].off <= first.off+dist; i++ {
					used := false
					for j := 0; j < k; j++ {
						used = used || (offs[j] == list[i].off && rds[j] == list[i].rd)
					}
					if !used {
						offs[k], forms[k], rds[k], ok = list[i].off, list[i].form, list[i].rd, true
						break
					}
				}
			}
		}
		if ok {
			emit(offs, forms, rds)
		}
	}
}

func clamp(v, low, def, high int) int {
	if v <= 0 {
		return def
	}
	if v < low {
		return low
	}
	if v > high {
		return high
	}
	return v
}

// run answers a request on an index
func (idx *index) run(req *Request) (*Result, error) {
	dl := deadline(time.Now().Add(timeLimit))
	req.Size = clamp(req.Size, 1, defaultSize, maxSize)
	req.Context = clamp(req.Context, 1, defaultContext, maxContext)
	req.Distance = clamp(req.Distance, 1, defaultDist, 99)
	if req.Page < 0 {
		req.Page = 0
	}
	eq, err := newEquivalence(req)
	if err != nil {
		return nil, err
	}
	terms, err := parseTerms(req, eq)
	if err != nil {
		return nil, err
	}
	allowed, err := idx.allowedFiles(req.Filter)
	if err != nil {
		return nil, err
	}
	wit := witMask(req.Wit)

	res := &Result{Build: idx.build, Page: req.Page, Size: req.Size, Hits: []Hit{}, Forms: [][]interface{}{}}
	perTerm := make([]map[int32][]occ, len(terms))
	for i, t := range terms {
		forms, truncated, err := idx.matchForms(t, req.Fold, eq, dl)
		if err != nil {
			return nil, err
		}
		res.FormsTruncated = res.FormsTruncated || truncated
		if len(forms) == 0 {
			return res, nil
		}
		if perTerm[i], err = idx.occurrences(forms, allowed, req.Layer, wit, dl); err != nil {
			return nil, err
		}
	}

	// the files where every word is, in book order (the file numbers are the book order)
	files := make([]int32, 0, len(perTerm[0]))
	for f := range perTerm[0] {
		every := true
		for _, m := range perTerm[1:] {
			if _, ok := m[f]; !ok {
				every = false
				break
			}
		}
		if every {
			files = append(files, f)
		}
	}
	sort.Slice(files, func(a, b int) bool { return files[a] < files[b] })

	var kept []hit
	formHits := make(map[int32]int)
	occs := make([][]occ, len(terms))
	for i, f := range files {
		if i&0xff == 0 && dl.passed() {
			return nil, errTimeout
		}
		for k := range terms {
			occs[k] = perTerm[k][f]
		}
		sequences(req, occs, func(offs, forms, rds []int32) {
			res.Total++
			for _, form := range forms {
				formHits[form]++
			}
			if len(kept) < maxKept {
				kept = append(kept, hit{file: f, offs: append([]int32(nil), offs...), forms: append([]int32(nil), forms...),
					rds: append([]int32(nil), rds...)})
			}
		})
	}
	res.Kept = len(kept)
	res.Forms = idx.topForms(formHits)

	if req.Sort == "left" || req.Sort == "right" {
		if err := idx.sortByContext(kept, req.Sort == "left"); err != nil {
			return nil, err
		}
	}
	from := req.Page * req.Size
	for i := from; i < from+req.Size && i < len(kept); i++ {
		h, err := idx.kwic(kept[i], req.Context, req.Para)
		if err != nil {
			return nil, err
		}
		res.Hits = append(res.Hits, h)
	}
	return res, nil
}

// allowedFiles: which files the collection filter lets through (nil: all)
func (idx *index) allowedFiles(filter []string) ([]bool, error) {
	if len(filter) == 0 {
		return nil, nil
	}
	for _, f := range filter {
		if f == "" || strings.ContainsAny(f, `]\^-[`) {
			return nil, badRequest("bad-request", fmt.Sprintf("bad filter %q", f), nil)
		}
	}
	re := regexp.MustCompile("^[" + strings.Join(filter, "") + "]")
	allowed := make([]bool, len(idx.files))
	for i, file := range idx.files {
		allowed[i] = re.MatchString(file)
	}
	return allowed, nil
}

func (idx *index) topForms(formHits map[int32]int) [][]interface{} {
	ids := make([]int32, 0, len(formHits))
	for id := range formHits {
		ids = append(ids, id)
	}
	sort.Slice(ids, func(a, b int) bool {
		if formHits[ids[a]] != formHits[ids[b]] {
			return formHits[ids[a]] > formHits[ids[b]]
		}
		return ids[a] < ids[b]
	})
	if len(ids) > formsShown {
		ids = ids[:formsShown]
	}
	out := make([][]interface{}, len(ids))
	for i, id := range ids {
		out[i] = []interface{}{idx.sinhs.at(int(id)), formHits[id]}
	}
	return out
}

func span(offs []int32) (int32, int32) {
	first, last := offs[0], offs[0]
	for _, o := range offs[1:] {
		if o < first {
			first = o
		}
		if o > last {
			last = o
		}
	}
	return first, last
}

// kwic: the hit with its line and its context: context words on each side, or with para the
// words of its paragraph (its line), at most maxParaWords on each side
func (idx *index) kwic(h hit, context int, para bool) (Hit, error) {
	fw, err := idx.file(h.file)
	if err != nil {
		return Hit{}, err
	}
	base := idx.baseOffsets(h)
	first, last := span(base)
	word := func(off int32) string {
		if off < 0 || int(off) >= len(fw.tokens) || fw.tokens[off] == 0 {
			return ""
		}
		return idx.sinhs.at(int(fw.tokens[off] - 1))
	}
	// the words the context may take: the whole file, or the hit's line
	start, end := int32(0), int32(len(fw.tokens))
	if para {
		context = maxParaWords
		if l := fw.line(first); l >= 1 && l <= len(fw.lines) {
			start = fw.lines[l-1]
			if l < len(fw.lines) {
				end = fw.lines[l]
			}
		}
	}
	var left, match, right []string
	o := first - 1
	for ; o >= start && len(left) < context; o-- {
		if w := word(o); w != "" {
			left = append(left, w)
		}
	}
	leftCut := para && o >= start
	for i, j := 0, len(left)-1; i < j; i, j = i+1, j-1 {
		left[i], left[j] = left[j], left[i]
	}
	for o := first; o <= last; o++ {
		if w := word(o); w != "" {
			match = append(match, w)
		}
	}
	o = last + 1
	for ; o < end && len(right) < context; o++ {
		if w := word(o); w != "" {
			right = append(right, w)
		}
	}
	rightCut := para && o < end
	// the words to highlight: the base words, those a reading replaces included
	words := make([]string, len(base))
	for i, o := range base {
		words[i] = word(o)
	}
	out := Hit{File: idx.files[h.file], Line: fw.line(first), Para: fw.para(fw.line(first)), Units: fw.unitsAt(fw.line(first)), Offsets: base, Words: words,
		Left: strings.Join(left, " "), Match: strings.Join(match, " "), Right: strings.Join(right, " "),
		LeftCut: leftCut, RightCut: rightCut}
	seen := make(map[int32]bool)
	for _, rd := range h.rds {
		if rd == 0 || seen[rd] {
			continue
		}
		seen[rd] = true
		var text string
		if err := idx.db.Get(&text, "SELECT text FROM readings WHERE id = ?", rd-1); err != nil {
			return Hit{}, err
		}
		var bw []string
		for o := idx.rdFirst[rd-1]; o <= idx.rdLast[rd-1]; o++ {
			if w := word(o); w != "" {
				bw = append(bw, w)
			}
		}
		out.Readings = append(out.Readings, HitReading{Wit: witNames(idx.rdWit[rd-1]), Text: text, Base: strings.Join(bw, " ")})
	}
	return out, nil
}

const contextKeyWords = 4

// sortByContext orders the hits by the words before them (nearest first) or after them, in the
// order of the Pali alphabet; equal contexts keep the book order
func (idx *index) sortByContext(hits []hit, left bool) error {
	keys := make([]string, len(hits))
	for i, h := range hits {
		fw, err := idx.file(h.file)
		if err != nil {
			return err
		}
		first, last := span(idx.baseOffsets(h))
		var b strings.Builder
		step, o := int32(1), last+1
		if left {
			step, o = -1, first-1
		}
		for n := 0; n < contextKeyWords && o >= 0 && int(o) < len(fw.tokens); o += step {
			if t := fw.tokens[o]; t != 0 {
				b.WriteString(paliKey(idx.forms.at(int(t - 1))))
				b.WriteByte(0)
				n++
			}
		}
		keys[i] = b.String()
	}
	order := make([]int, len(hits))
	for i := range order {
		order[i] = i
	}
	sort.SliceStable(order, func(a, b int) bool { return keys[order[a]] < keys[order[b]] })
	sorted := make([]hit, len(hits))
	for i, j := range order {
		sorted[i] = hits[j]
	}
	copy(hits, sorted)
	return nil
}

// the Pali alphabet, in its order; the aspirated consonants are one letter
var paliLetters = []string{"a", "ā", "i", "ī", "u", "ū", "e", "o", "ṃ", "k", "kh", "g", "gh", "ṅ", "c", "ch", "j", "jh", "ñ",
	"ṭ", "ṭh", "ḍ", "ḍh", "ṇ", "t", "th", "d", "dh", "n", "p", "ph", "b", "bh", "m", "y", "r", "l", "v", "s", "h", "ḷ"}

var paliRank = func() map[string]byte {
	m := make(map[string]byte, len(paliLetters))
	for i, l := range paliLetters {
		m[l] = byte(i + 1)
	}
	return m
}()

// paliKey: a key whose byte order is the Pali alphabetical order of the word
func paliKey(word string) string {
	var b strings.Builder
	for i := 0; i < len(word); {
		r, size := utf8.DecodeRuneInString(word[i:])
		letter := word[i : i+size]
		if i+size < len(word) && word[i+size] == 'h' {
			if rank, ok := paliRank[letter+"h"]; ok {
				b.WriteByte(rank)
				i += size + 1
				continue
			}
		}
		if rank, ok := paliRank[letter]; ok {
			b.WriteByte(rank)
		} else {
			b.WriteByte(64) // other letters after the Pali ones
			b.WriteRune(r)
		}
		i += size
	}
	return b.String()
}
