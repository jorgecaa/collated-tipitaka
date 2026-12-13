"use strict";

// Where a lemma of the apparatus differs from its readings, so the popup can underline just those
// letters of the lemma (viññāṇasmiṃ anapekkho against viññāṇasmim anapekho: the kk). Only the
// readings that are the same word written otherwise count: those sharing at least half of their
// letters with the lemma (SIMILAR); a reading that is another word marks nothing, and nor does one
// that only adds words. Both are Roman: the letters are compared there (kh is one letter), then
// each piece is shown in the reader's script. A final m and a final ṃ are the same letter: the PTS
// edition writes the niggahita at the end of a word as m. In the other scripts a consonant cluster
// and its vowel are one glyph group (kkho), so the underline covers whole syllables there.

import { TextProcessor, Script } from './pali-script.js';

const LETTERS = /[kgcjṭḍtdpb]h|[a-zāīūṅñṭḍṇḷṃṁ]|[^a-zāīūṅñṭḍṇḷṃṁ]+/gi;
const VOWEL = /^[aāiīueo]$/i;
const NIGGAHITA = /^[ṃṁ]$/i;
const LETTER = /^[a-zāīūṅñṭḍṇḷṃṁ]/i;
const SIMILAR = 0.5;      // 2 × common letters / letters of both: from here on, the same word

const lettersOf = text => text.match(LETTERS) || [];

// the apostrophes of sandhi (sarāmi’ti), however typed, shown as one sign: '
const APOSTROPHES = /['\u2018\u2019\u02bc\u2032`\u00b4]/g;
export const plainApostrophes = text => text.replace(APOSTROPHES, "'");

function editionWords(text) {
    // The source may hyphenate compounds and wrap words across printed lines.
    const word = /[a-zāīūṅñṭḍṇḷṃṁ\u0300-\u036f]+(?:(?:['\u2018\u2019\u02bc\u2032\u0060\u00b4]|[-\u00ad\u2010\u2011](?:[ \t]*\r?\n[ \t]*)?)[a-zāīūṅñṭḍṇḷṃṁ\u0300-\u036f]+)*/gi;
    const words = [];
    for (let match; (match = word.exec(text));) {
        const form = plainApostrophes(match[0]).normalize('NFC').toLowerCase()
            .replace(/[-'\s\u00ad\u2010\u2011]/g, '').replace(/ṁ|m$/g, 'ṃ');
        words.push({ form, start: match.index, end: word.lastIndex });
    }
    return words;
}

// Ranges in the unmodified edition text, limited to whole words of the recorded reading.
export function editionReadingSpans(text, reading) {
    const query = editionWords(reading).map(word => word.form);
    if (!query.length) return [];
    const words = editionWords(text), spans = [];
    for (let i = 0; i + query.length <= words.length;) {
        if (query.every((form, j) => words[i + j].form === form)) {
            spans.push([words[i].start, words[i + query.length - 1].end]);
            i += query.length;
        } else {
            i++;
        }
    }
    return spans;
}

// The printed clause of each witness, including any editorial verb. What follows «‖» are the
// readings the note shows but does not cite (the unreliable ones, bare: foureditions 2026-12-11,
// «‖ Sᵉ apaharite; Cᵉ omits»): clauses of their own, not part of the clause before the mark.
const SIGLUM = { 'Bᵉ': 'Be', 'Cᵉ': 'Ce', 'Eᵉ': 'Ee', 'Sᵉ': 'Se', 'Kᵉ': 'Ke', 'Mᵉ': 'Ms' };
export function visibleClauses(text) {
    const out = {};
    for (const clause of text.replace(/^[^\]]*\] /, '').split(/; | ?‖ ?/).filter(Boolean)) {
        const tokens = clause.split(' '), witnesses = [];
        while (tokens.length && SIGLUM[tokens[0]]) witnesses.push(SIGLUM[tokens.shift()]);
        const reading = tokens.join(' ').replace(/\s+(throughout|similarly throughout.*)$/, '');
        for (const witness of witnesses) out[witness] = reading;
    }
    return out;
}

// The witnesses whose clause is «inserts …pe…»: since foureditions 2026-12-12 the collation gives them
// the same silence as an omission, `absent`, and only the note tells that they print …pe… there.
export function abbreviationInserted(text) {
    const clauses = visibleClauses(text.replace(/^\d+ /, ''));
    return Object.keys(clauses).filter(wit => /^inserts? …pe…$/.test(clauses[wit]));
}

const EDGES = /^[^a-zāīūṅñṭḍṇḷṃṁ]+|[^a-zāīūṅñṭḍṇḷṃṁ]+$/gi;   // quotes and punctuation around a word

// The collation drops the apostrophes of the VRI text (sarāmi’ti → sarāmiti): the lemma takes back
// those inside its words from the words of the text it is on (in Roman), when they are the same
// letters; otherwise it stays as it is.
export function lemmaWithApostrophes(lemma, textWords) {
    const lemmaWords = (lemma || '').split(' ');
    if (!lemma || lemmaWords.length !== textWords.length) return lemma;
    return lemmaWords.map((word, k) => {
        const core = plainApostrophes(textWords[k].replace(EDGES, ''));
        if (!core.includes("'") || core.replace(/'/g, '').toLowerCase() !== word.toLowerCase()) return word;
        let at = 0;
        return Array.from(core, ch => ch === "'" ? ch : word[at++]).join('');
    }).join(' ');
}

// the letters as compared: lower case, ṁ as ṃ, and a final m as ṃ
function compared(letters) {
    return letters.map((l, k) => {
        const c = l.toLowerCase().replace(/ṁ/g, 'ṃ');
        return c == 'm' && (k + 1 == letters.length || !LETTER.test(letters[k + 1])) ? 'ṃ' : c;
    });
}

// for each letter of the lemma, whether it differs from the reading (longest common subsequence);
// where the lemma only lacks letters, its letter at that point is marked, unless what the reading
// adds there is whole words. Nothing is marked if the reading is another word.
function differing(lemmaLetters, readingLetters) {
    const a = compared(lemmaLetters), b = compared(readingLetters);
    const n = a.length, m = b.length;
    const lcs = Array.from({ length: n + 1 }, () => new Array(m + 1).fill(0));
    for (let i = n - 1; i >= 0; i--) {
        for (let j = m - 1; j >= 0; j--) {
            lcs[i][j] = a[i] == b[j] ? lcs[i + 1][j + 1] + 1 : Math.max(lcs[i + 1][j], lcs[i][j + 1]);
        }
    }
    const lemma = new Array(n).fill(false);
    // between two matched letters
    let inLemma = false, inReading = false, words = false;
    const closeGap = i => {
        if (inReading && !inLemma && !words) {
            const at = i < n && LETTER.test(lemmaLetters[i]) ? i : i - 1;   // the letter at i, or the one before
            if (at >= 0) lemma[at] = true;
        }
        inLemma = inReading = words = false;
    };
    let i = 0, j = 0, common = 0;
    while (i < n || j < m) {
        if (i < n && j < m && a[i] == b[j]) { closeGap(i); if (LETTER.test(a[i])) common++; i++; j++; }
        else if (j < m && (i == n || lcs[i][j + 1] >= lcs[i + 1][j])) { words = words || !LETTER.test(b[j]); j++; inReading = true; }
        else { lemma[i++] = true; inLemma = true; }
    }
    closeGap(n);
    // another word: nothing to mark
    const letterCount = l => l.filter(x => LETTER.test(x)).length;
    if (2 * common < SIMILAR * (letterCount(a) + letterCount(b))) return lemma.fill(false);
    return lemma;
}

// the units underlined as a whole: letters in Roman, syllables in the other scripts
function units(letters, marks, script) {
    if (script == Script.RO) return letters.map((text, k) => ({ text, differs: marks[k] }));
    const out = [];
    let cur = null;
    letters.forEach((text, k) => {
        const open = cur && !cur.closed;
        if (!LETTER.test(text)) { out.push(cur = { text, differs: marks[k], closed: true }); return; }
        if (NIGGAHITA.test(text) && cur && cur.vowel && !cur.niggahita) {
            cur.text += text; cur.differs = cur.differs || marks[k]; cur.niggahita = true; return;
        }
        if (!open) out.push(cur = { text: '', differs: false });
        cur.text += text; cur.differs = cur.differs || marks[k];
        if (VOWEL.test(text)) { cur.closed = true; cur.vowel = true; }
    });
    return out;
}

// Pāli from the apparatus (Roman) in the reader's script. Pāli has no diphthongs ai and au: an a
// before i or u ends its syllable (sa-upādisesā, kilesa-iṇaṃ), so the two are converted apart; the
// converter, which knows the Sanskrit ai and au, would otherwise write one vowel (or none: Thai).
export function paliIn(text, script) {
    if (script == Script.RO) return text;
    return text.replace(/a(?=[iu])/g, 'a\u0000').split('\u0000')
        .map(part => TextProcessor.convert(TextProcessor.convertFrom(part, Script.RO), script)).join('');
}

// text in the reader's script, in pieces: [[text, differs], …]
function pieces(text, letters, marks, script) {
    if (!marks.includes(true)) return [[paliIn(text, script), false]];
    const runs = [];
    for (const u of units(letters, marks, script)) {
        const last = runs[runs.length - 1];
        if (last && last.differs == u.differs) last.text += u.text;
        else runs.push({ text: u.text, differs: u.differs });
    }
    // each piece converted in its context: the converted text up to its end, minus that up to
    // its start
    const out = [];
    let roman = '', shown = '';
    for (const r of runs) {
        roman += r.text;
        const upTo = paliIn(roman, script);
        if (!upTo.startsWith(shown)) return [[paliIn(text, script), false]];  // not separable here
        out.push([upTo.slice(shown.length), r.differs]);
        shown = upTo;
    }
    return out;
}

// the lemma, with the letters where it differs from any of the readings
export function lemmaPieces(lemma, readings, script) {
    lemma = plainApostrophes(lemma);
    const letters = lettersOf(lemma);
    const marks = new Array(letters.length).fill(false);
    for (const reading of readings) {
        differing(letters, lettersOf(plainApostrophes(reading))).forEach((d, k) => { if (d) marks[k] = true; });
    }
    // an apostrophe is not a difference: the other editions do not write them
    letters.forEach((l, k) => { if (/^'+$/.test(l)) marks[k] = false; });
    return pieces(lemma, letters, marks, script);
}
