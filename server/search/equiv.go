package search

import (
	"container/list"
	"strings"
	"unicode"
	"unicode/utf8"
)

// Equivalences: letters that a query takes as the same, both in its words and in the forms of the
// index (the spellings the editions and the manuscripts alternate). Each one maps the letters to
// one of them, so that two forms are equivalent when their mapped forms are equal.
//
//	bv      b ~ v
//	pb      p ~ b (so ph ~ bh too)
//	retro   the dentals and the retroflexes: t ~ ṭ, d ~ ḍ, n ~ ṇ, l ~ ḷ
//	gem     a consonant ~ the same consonant doubled (t ~ tt, kh ~ kkh)
//	long    a long vowel ~ the short one: ā ~ a, ī ~ i, ū ~ u
//
// and one pair of the reader's own, letters ~ letters (Request.Pair).
var equivNames = map[string]bool{"bv": true, "pb": true, "retro": true, "gem": true, "long": true}

const maxPairLength = 8

var (
	retroReplacer = strings.NewReplacer("ṭ", "t", "ḍ", "d", "ṇ", "n", "ḷ", "l")
	longReplacer  = strings.NewReplacer("ā", "a", "ī", "i", "ū", "u")
)

// the Pali consonants in Roman script, for the doubled ones
var consonants = func() map[rune]bool {
	m := make(map[rune]bool)
	for _, r := range "kgṅcjñṭḍṇtdnpbmyrlvshḷ" {
		m[r] = true
	}
	return m
}()

type equivalence struct {
	key   string // the equivalences, as the key of the forms mapped by them
	pair  [2]string
	names map[string]bool
}

// newEquivalence reads the equivalences of a request; nil when there are none
func newEquivalence(req *Request) (*equivalence, error) {
	e := &equivalence{names: make(map[string]bool)}
	var keys []string
	for _, n := range []string{"bv", "pb", "retro", "long", "gem"} {
		for _, asked := range req.Equiv {
			if asked == n && !e.names[n] {
				e.names[n] = true
				keys = append(keys, n)
			}
		}
	}
	for _, asked := range req.Equiv {
		if !equivNames[asked] {
			return nil, badRequest("bad-request", "unknown equivalence "+asked, nil)
		}
	}
	if len(req.Pair) > 0 {
		if len(req.Pair) != 2 {
			return nil, badRequest("search-pair-invalid", "a pair has two sides", nil)
		}
		a, b := normalize(strings.TrimSpace(req.Pair[0]), false), normalize(strings.TrimSpace(req.Pair[1]), false)
		if !letters(a) || !letters(b) || a == b {
			return nil, badRequest("search-pair-invalid", "a side of the pair is not letters", nil)
		}
		// the longer side is replaced by the shorter one, so that a side inside the other is kept
		if utf8.RuneCountInString(b) > utf8.RuneCountInString(a) {
			a, b = b, a
		}
		e.pair = [2]string{a, b}
		keys = append(keys, "pair:"+a+"~"+b)
	}
	if len(keys) == 0 {
		return nil, nil
	}
	e.key = strings.Join(keys, ",")
	return e, nil
}

func letters(s string) bool {
	n := utf8.RuneCountInString(s)
	if n == 0 || n > maxPairLength {
		return false
	}
	for _, r := range s {
		if !unicode.IsLetter(r) && !unicode.IsMark(r) {
			return false
		}
	}
	return true
}

// apply maps a word (or the text of an expression) by the equivalences
func (e *equivalence) apply(s string) string {
	if e.pair[0] != "" {
		s = strings.ReplaceAll(s, e.pair[0], e.pair[1])
	}
	if e.names["bv"] {
		s = strings.ReplaceAll(s, "v", "b")
	}
	if e.names["pb"] {
		s = strings.ReplaceAll(s, "p", "b")
	}
	if e.names["retro"] {
		s = retroReplacer.Replace(s)
	}
	if e.names["long"] {
		s = longReplacer.Replace(s)
	}
	if e.names["gem"] {
		var b strings.Builder
		var prev rune = -1
		for _, r := range s {
			if r == prev && consonants[r] {
				continue
			}
			b.WriteRune(r)
			prev = r
		}
		s = b.String()
	}
	return s
}

const mappedKept = 4 // sets of mapped forms kept between queries

type mappedForms struct {
	key   string
	forms packed
}

// mapped: the forms of the index mapped by the equivalences (folded first when fold), made once
// for each set of equivalences and kept for the next queries
func (idx *index) mapped(e *equivalence, fold bool) *packed {
	key := e.key
	if fold {
		key = "fold," + key
	}
	idx.mu.Lock()
	defer idx.mu.Unlock()
	if idx.mappedLRU == nil {
		idx.mappedLRU = list.New()
	}
	for el := idx.mappedLRU.Front(); el != nil; el = el.Next() {
		if m := el.Value.(*mappedForms); m.key == key {
			idx.mappedLRU.MoveToFront(el)
			return &m.forms
		}
	}
	source := &idx.forms
	if fold {
		source = &idx.folds
	}
	var b builder
	b.off = make([]uint32, 0, idx.size()+1)
	for i := 0; i < idx.size(); i++ {
		b.add(e.apply(source.at(i)))
	}
	m := &mappedForms{key: key, forms: b.done()}
	idx.mappedLRU.PushFront(m)
	if idx.mappedLRU.Len() > mappedKept {
		idx.mappedLRU.Remove(idx.mappedLRU.Back())
	}
	return &m.forms
}
