// Package search answers POST /search from the search index, server-data/db/search.db, built by
// tools/search-index/build.mjs (docs/search/DESIGN.md). The distinct words (forms) are kept in
// memory, ordered by their Roman form, so that a word, a prefix or a regular expression is matched
// against the vocabulary and not against the running text; where each form is (its postings) and
// the words of each file (for the context of the hits) are read from the file when asked for.
package search

import (
	"container/list"
	"encoding/json"
	"fmt"
	"sort"
	"strings"
	"sync"

	"github.com/jmoiron/sqlx"
	"github.com/pnfo/tipitaka-go/server/backend"
)

const dbName = "db/search.db"

// strings stores many strings in one, with the offset where each one starts (one more offset at
// the end), so that a million forms take two allocations instead of a million
type packed struct {
	data string
	off  []uint32
}

func (s *packed) at(i int) string { return s.data[s.off[i]:s.off[i+1]] }

type builder struct {
	b   strings.Builder
	off []uint32
}

func (b *builder) add(s string) {
	b.off = append(b.off, uint32(b.b.Len()))
	b.b.WriteString(s)
}

func (b *builder) done() packed {
	b.off = append(b.off, uint32(b.b.Len()))
	return packed{data: b.b.String(), off: b.off}
}

// index is one build of search.db: its forms in memory, and the connection it was read from
type index struct {
	build string
	db    *sqlx.DB
	forms packed   // Roman form, in byte order
	folds packed   // Roman form without diacritics
	sinhs packed   // the word as the texts have it (Sinhala)
	freq  []uint32 // places in the text and in the readings
	files []string // file id of each file number (book order)
	paras bool     // the files table has the paragraph number of each line (an older index has not)
	units bool     // and the headings of each file that the reader's tree shows

	// the readings of the other editions (the readings table): the file, the offsets of the base
	// words each one replaces and the editions that print it; empty for an index without them
	rdFile, rdFirst, rdLast []int32
	rdWit                   []uint8

	mu        sync.Mutex
	mappedLRU *list.List              // forms mapped by equivalences (equiv.go)
	cache     map[int32]*list.Element // decoded files, least recently used last
	lru       *list.List
	cached    int
}

// fileWords is a file's words (form number + 1 at each offset, 0 for an empty word) and the first
// offset of each of its lines
type fileWords struct {
	id     int32
	tokens []int32
	lines  []int32
	paras  []string // the VRI paragraph number of each line ("" unknown)
	units  []unit   // the headings the reader's tree shows, in text order
}

// unit is a heading of a file that the reader's tree shows (scripts/tree-units.js): down to the
// independent units of the text (the suttas), not their parts
type unit struct {
	line   int    // where it is
	id     int    // its entry in the title index
	num    string // the number the tree puts before its name
	parent int    // the position of the unit it is under, -1 for none
}

const filesKept = 64 // decoded files kept between queries

var (
	current *index
	loadMu  sync.Mutex
)

// Init starts reading the index in the background, so that the first query does not wait for it.
func Init() {
	go func() { _, _ = getIndex() }()
}

// getIndex gives the index of the search.db in place, reading it again when it was replaced
func getIndex() (*index, error) {
	db, err := backend.GetDB(dbName)
	if err != nil {
		return nil, err
	}
	var build string
	if err := db.Get(&build, "SELECT value FROM info WHERE key = 'build'"); err != nil {
		return nil, err
	}
	loadMu.Lock()
	defer loadMu.Unlock()
	// the same build in a replaced file still needs the new connection: the old one is closed soon
	if current != nil && current.build == build && current.db == db {
		return current, nil
	}
	idx, err := load(db, build)
	if err != nil {
		return nil, err
	}
	current = idx
	return idx, nil
}

func load(db *sqlx.DB, build string) (*index, error) {
	var n int
	if err := db.Get(&n, "SELECT count(*) FROM forms"); err != nil {
		return nil, err
	}
	// an index built before the readings has no rfreq column and no readings table
	var hasReadings int
	if err := db.Get(&hasReadings, "SELECT count(*) FROM sqlite_master WHERE name = 'readings'"); err != nil {
		return nil, err
	}
	freqColumn := "freq"
	if hasReadings > 0 {
		freqColumn = "freq + rfreq"
	}
	rows, err := db.Query("SELECT form, fold, sinh, " + freqColumn + " FROM forms ORDER BY id")
	if err != nil {
		return nil, err
	}
	defer rows.Close()
	var forms, folds, sinhs builder
	forms.off, folds.off, sinhs.off = make([]uint32, 0, n+1), make([]uint32, 0, n+1), make([]uint32, 0, n+1)
	freq := make([]uint32, 0, n)
	for rows.Next() {
		var form, fold, sinh string
		var f uint32
		if err := rows.Scan(&form, &fold, &sinh, &f); err != nil {
			return nil, err
		}
		forms.add(form)
		folds.add(fold)
		sinhs.add(sinh)
		freq = append(freq, f)
	}
	if err := rows.Err(); err != nil {
		return nil, err
	}
	var files []string
	if err := db.Select(&files, "SELECT file FROM files ORDER BY id"); err != nil {
		return nil, err
	}
	var hasParas, hasUnits int
	if err := db.Get(&hasParas, "SELECT count(*) FROM pragma_table_info('files') WHERE name = 'paras'"); err != nil {
		return nil, err
	}
	if err := db.Get(&hasUnits, "SELECT count(*) FROM pragma_table_info('files') WHERE name = 'units'"); err != nil {
		return nil, err
	}
	idx := &index{build: build, db: db, forms: forms.done(), folds: folds.done(), sinhs: sinhs.done(),
		freq: freq, files: files, paras: hasParas > 0, units: hasUnits > 0, cache: make(map[int32]*list.Element), lru: list.New()}
	if !idx.sorted() {
		return nil, fmt.Errorf("search.db: the forms are not in byte order")
	}
	if hasReadings > 0 {
		if err := idx.loadReadings(); err != nil {
			return nil, err
		}
	}
	return idx, nil
}

func (idx *index) loadReadings() error {
	rows, err := idx.db.Query("SELECT id, file, first, last, wit FROM readings ORDER BY id")
	if err != nil {
		return err
	}
	defer rows.Close()
	for rows.Next() {
		var id, file, first, last int32
		var wit uint8
		if err := rows.Scan(&id, &file, &first, &last, &wit); err != nil {
			return err
		}
		if int(id) != len(idx.rdFile) {
			return fmt.Errorf("search.db: the readings are not numbered from 0")
		}
		idx.rdFile = append(idx.rdFile, file)
		idx.rdFirst = append(idx.rdFirst, first)
		idx.rdLast = append(idx.rdLast, last)
		idx.rdWit = append(idx.rdWit, wit)
	}
	return rows.Err()
}

// the editions of the readings, by their bit in readings.wit (WITNESSES in build.mjs)
var witnesses = []string{"Ce", "Ee", "Se", "Ms", "Ke"}

func witMask(names []string) uint8 {
	if len(names) == 0 {
		return 0xff
	}
	var m uint8
	for _, n := range names {
		for i, w := range witnesses {
			if n == w {
				m |= 1 << uint(i)
			}
		}
	}
	return m
}

func witNames(m uint8) []string {
	var out []string
	for i, w := range witnesses {
		if m&(1<<uint(i)) != 0 {
			out = append(out, w)
		}
	}
	return out
}

// sorted: the forms are in byte order (equal forms may follow each other)
func (idx *index) sorted() bool {
	for i := 1; i < len(idx.freq); i++ {
		if idx.forms.at(i-1) > idx.forms.at(i) {
			return false
		}
	}
	return true
}

func (idx *index) size() int { return len(idx.freq) }

// lowerBound: the first form not before s
func (idx *index) lowerBound(s string) int {
	return sort.Search(idx.size(), func(i int) bool { return idx.forms.at(i) >= s })
}

// file gives the words of a file, decoded once and kept for the next queries
func (idx *index) file(id int32) (*fileWords, error) {
	idx.mu.Lock()
	if el, ok := idx.cache[id]; ok {
		idx.lru.MoveToFront(el)
		idx.mu.Unlock()
		return el.Value.(*fileWords), nil
	}
	idx.mu.Unlock()
	var row struct {
		Tokens []byte `db:"tokens"`
		Lines  []byte `db:"lines"`
		Paras  string `db:"paras"`
		Units  string `db:"units"`
	}
	columns := "tokens, lines"
	if idx.paras {
		columns += ", paras"
	}
	if idx.units {
		columns += ", units"
	}
	if err := idx.db.Get(&row, "SELECT "+columns+" FROM files WHERE id = ?", id); err != nil {
		return nil, err
	}
	fw := &fileWords{id: id, tokens: decodeVarints(row.Tokens, false), lines: decodeVarints(row.Lines, true)}
	if row.Paras != "" {
		fw.paras = strings.Split(row.Paras, "\n")
	}
	if row.Units != "" {
		var raw [][]interface{}
		if err := json.Unmarshal([]byte(row.Units), &raw); err != nil {
			return nil, err
		}
		for _, r := range raw {
			if len(r) != 4 {
				continue
			}
			line, _ := r[0].(float64)
			id, _ := r[1].(float64)
			num, _ := r[2].(string)
			parent, _ := r[3].(float64)
			fw.units = append(fw.units, unit{line: int(line), id: int(id), num: num, parent: int(parent)})
		}
	}
	idx.mu.Lock()
	defer idx.mu.Unlock()
	if _, ok := idx.cache[id]; !ok {
		idx.cache[id] = idx.lru.PushFront(fw)
		for idx.lru.Len() > filesKept {
			last := idx.lru.Back()
			idx.lru.Remove(last)
			delete(idx.cache, last.Value.(*fileWords).id)
		}
	}
	return fw, nil
}

// decodeVarints reads unsigned varints; deltas: each one is added to the one before
func decodeVarints(b []byte, deltas bool) []int32 {
	out := make([]int32, 0, len(b))
	var v, shift uint32
	var prev int32
	for _, c := range b {
		v |= uint32(c&0x7f) << shift
		if c&0x80 != 0 {
			shift += 7
			continue
		}
		n := int32(v)
		if deltas {
			n += prev
			prev = n
		}
		out = append(out, n)
		v, shift = 0, 0
	}
	return out
}

// unitsAt: the headings the tree shows above a line, from the top: the last one at or before it
// and those it is under
func (fw *fileWords) unitsAt(line int) []HitUnit {
	at := -1
	for i, u := range fw.units {
		if u.line > line {
			break
		}
		at = i
	}
	var out []HitUnit
	for i := at; i >= 0 && i < len(fw.units) && len(out) < len(fw.units); i = fw.units[i].parent {
		out = append([]HitUnit{{ID: fw.units[i].id, Num: fw.units[i].num}}, out...)
	}
	return out
}

// para: the VRI paragraph number of a line (1-based), "" when unknown
func (fw *fileWords) para(line int) string {
	if line < 1 || line > len(fw.paras) {
		return ""
	}
	return fw.paras[line-1]
}

// line: the line (1-based) of an offset of the file
func (fw *fileWords) line(offset int32) int {
	// the last line whose first offset is not after it (lines without words share their offset
	// with the next line, which is the one that has the word)
	return sort.Search(len(fw.lines), func(i int) bool { return fw.lines[i] > offset })
}
