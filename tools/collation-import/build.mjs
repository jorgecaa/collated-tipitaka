// Build the critical apparatus of the Vinaya, the four nikāyas, the Khuddaka Nikāya and the Abhidhamma for the reader, from
// the collated VRI edition of the foureditions project (tipitaka-collated/*.mul.xml).
//
// Those files are the VRI Roman XML unchanged plus added marks and notes:
//   <seg type="collation" n="2">anubandhā</seg><note type="collation" n="2" agree3="Ce" agree2="Ee" …>
//   B¹ C¹ anubaddhā; Cᵉ Eᵉ anubaddhā throughout</note>
// the lemma marked by <seg>, its note right after it. A lemma that does not fit in a <seg>
// is written at the start of the note ("lemma] …"); an "inserts …pe…" note has no lemma.
// Full readings come from <app>/<rdg> when present, otherwise from the data file written with it
// (informes/notas-del-xml.json in foureditions, keyed "<unit>|<n>"); only the witnesses the
// note accepts with double or triple concordance of foureditions' verification routes
// (its `agree3` and `agree2` attributes; `proved` in files written before 2026-11-11) are
// taken from it. Concordance is agreement between methods that share sources of error, not
// proof.
//
// Every note is anchored to a word of the app's text (public/text/*.txt, Sinhala script):
// both word streams come from VRI, so they are aligned word by word, and the note goes to
// the app word that matches the word it follows in the collated file. Where the two texts
// differ (a letter, a word divided at the end of a line, two written together), the note
// goes to the app word in which that word ends (`align`); a word the app's text does not
// have places none, and is said among the "not placed".
//
// Output: public/apparatus/<fileId>.json, including the Cambodian readings and page references =
//   {"<line>": [[word, lemmaWords, n, text, lemma, readings, pages, facs, details?], …]}
//   line        1-based line of the text file (the reader's line-ind)
//   word        0-based index of the lemma's last word among the line's Sinhala words
//               (the <w> elements of the reader), not counting words inside VRI notes <n>
//   lemmaWords  how many words the lemma covers (they end at `word`)
//   n, text     the entry number in its unit and the entry as printed, preceded by n
//   lemma       the lemma (Roman script; empty for "inserts …pe…")
//   readings    [[witness, reading, silence, freq?, note?], …]: the concordant witnesses (Se, Ee,
//               Ce, Ke, Ms, Ee-vl…), their reading or silence and optional frequency and DoP note;
//               concordant are those of `agree3`/`agree2`, and of `declared` (a form declared
//               beforehand: the opening «Sāvatthinidānaṃ» as each edition writes it); also the
//               unreliable ones (`<rdg … unreliable="true"/>`: a reading or omission the collation
//               set aside, carried by the note, foureditions 2026-12-09), listed in `unreliable`;
//               the note's text lists them again, bare, after «‖» (foureditions 2026-12-11)
//   details     {baseFreq?, concord?, concordFreq?, unknown?, notes?, inFull?}: inFull lists the witnesses
//               whose reading is the passage written in full where the base abbreviates (`<rdg full="true">`,
//               foureditions 2026-12-11); concord lists the witnesses that agree
//               with the base lemma and concordFreq gives their individual frequencies.
//               unknown is [[witness, cause, like?], …] for witnesses without an asserted reading.
//               spelling is {witness: form} for those of unknown whose difference creates no
//               variant: spelling or word division (`Ee:spelling`), a long or short vowel or a
//               retroflex (`Ee:vowel`), a title of its own (`Ee:heading`); the form the edition
//               prints, from the note (`unknown-reading`), else the collation's record (`apartan`),
//               shown with its witness.
//               pageText is {witness: text} for those of unknown said `variant` because the
//               witness's printed page was read there (`unknown-reading="Ke:…|Ce:…"`,
//               foureditions' verification/silence.py): the text it reads, shown with its witness.
//               Standalone DoP notes are [[witnesses, text], …].
//               Standalone entries have n = null and no numbered footnote.
//   pages       the four VRI paginations at that point: [M, V, P, T] ("1.1"; "" if absent)
//   facs        the page each edition's reading is on, as the note gives it (only those it has):
//               {Ee: "pts:MN:I:1", Ce: "bjt:mn-1:2"}, the scanned pages of the PTS and the BJT;
//               Se: the page of the Thai text of tipitaka.rte (Canonical/, no scans), with the
//               reading's words when the collation checked them: "se:25:324#21" (volume 25, page
//               324, word 21), "se:25:324#21-23", "se:25:324#30..25:325#2" (the reading's `at`), else
//               "se:25:324" (the note's page, in the volume of its unit);
//               Ke: the page of the Cambodian edition (scans), the reading's page when the collation
//               checked it ("Kh 20:1#30" → "ke:20:1"), else the note's ("20.1"); "ke:20:1?" when the
//               edition does not print that page's number and the collation inferred it
//
// Also writes public/json/apparatus-files.json (see apparatus-index.mjs).
//
// Usage: node build.mjs COLLATED_DIR [READINGS_JSON]
// Compact XML exports require READINGS_JSON; structured exports carry their own readings.
import fs from 'fs';
import path from 'path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'url';
import { TextProcessor, Script } from '../../scripts/pali-script.js';
import { visibleClauses } from '../../scripts/reading-diff.js';
import { writeApparatusIndex } from './apparatus-index.mjs';
import { vriFrequency, vriPages } from './vri-frequency.mjs';

export { visibleClauses };

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TEXT = path.join(HERE, '..', '..', 'public', 'text');
const OUT = path.join(HERE, '..', '..', 'public', 'apparatus');

// collated file → prefix of its app files (checked against the text import plan). A book of the
// app may come in several collated files (Apadāna, Jātaka): they share its prefix and are read
// one after the other, in this order.
export const BOOKS = {
    'vin01m': '1a', 'vin02m1': '1b', 'vin02m2': '1c', 'vin02m3': '1d', 'vin02m4': '1e',
    's0101m': 'aa', 's0102m': 'ab', 's0103m': 'ac', 's0201m': 'ba', 's0202m': 'bb', 's0203m': 'bc',
    's0301m': 'ca', 's0302m': 'cb', 's0303m': 'cc', 's0304m': 'cd', 's0305m': 'ce',
    's0401m': 'da', 's0402m1': 'db', 's0402m2': 'dc', 's0402m3': 'dd', 's0403m1': 'de',
    's0403m2': 'df', 's0403m3': 'dg', 's0404m1': 'dh', 's0404m2': 'di', 's0404m3': 'dj', 's0404m4': 'dk',
    's0501m': 'ea', 's0502m': 'eb', 's0503m': 'ec', 's0504m': 'ed', 's0505m': 'ee', 's0506m': 'ef',
    's0507m': 'eg', 's0508m': 'eh', 's0509m': 'ei', 's0510m1': 'ej', 's0510m2': 'ej', 's0511m': 'ek',
    's0512m': 'el', 's0513m': 'em', 's0514m': 'em', 's0515m': 'en', 's0516m': 'eo', 's0517m': 'ep',
    's0518m': 'er', 's0519m': 'eq', 's0520m': 'es',
    'abh01m': '2a', 'abh02m': '2b', 'abh03m1': '2c', 'abh03m2': '2d', 'abh03m3': '2e',
    'abh03m4': '2f', 'abh03m5': '2f', 'abh03m6': '2f',
    'abh03m7': '2g', 'abh03m8': '2g', 'abh03m9': '2g', 'abh03m10': '2g', 'abh03m11': '2g',
};
// the collated files of the app book a collated file belongs to
export const booksOf = book => Object.keys(BOOKS).filter(b => BOOKS[b] == BOOKS[book]);
// one collated file per app book: the first of each
export const firstBooks = () => Object.keys(BOOKS).filter(b => booksOf(b)[0] == b);
const ROMAN_WORD = /[a-zāīūṅñṭḍṇḷṃṁ]+/g;
const SINHALA_RUN = /[ം-ෟ]+/g;     // same range the reader wraps in <w>

const norm = w => w.toLowerCase().replace(/ṁ/g, 'ṃ');
const unescape = s => s.replace(/&(#x[0-9a-f]+|#\d+|lt|gt|quot|apos|amp);/gi, (entity, key) => {
    if (key[0] == '#') return String.fromCodePoint(key[1].toLowerCase() == 'x'
        ? parseInt(key.slice(2), 16) : parseInt(key.slice(1), 10));
    return { lt: '<', gt: '>', quot: '"', apos: "'", amp: '&' }[key] ?? entity;
});
const attributes = source => Object.fromEntries([...source.matchAll(/([^\s=<>]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)]
    .map(([, key, double, single]) => [key, unescape(double ?? single)]));

function readXml(file) {
    const bytes = fs.readFileSync(file);
    const encoding = bytes[0] == 0xfe && bytes[1] == 0xff ? 'utf-16be'
        : (bytes[0] == 0xff && bytes[1] == 0xfe) || bytes[1] == 0 ? 'utf-16le' : 'utf-8';
    return new TextDecoder(encoding, { fatal: true }).decode(bytes);
}

// Exceptions to `infull`. An edition with that cause prints in full what the base abbreviates beside
// the lemma, so it has the lemma's words and the reader puts it on the base's row. Where the base's
// …pe… is inside the lemma and the edition writes it out, it does not read as the base: what it prints
// is given here, by "<unit>|<witness>|<lemma>". The 99 lemmas that could hold an abbreviation were
// compared with the editions' digital texts (2026-12-12): this is the only one.
export const EXPANDED = {
    'SN 22.82|Ce|rūpupādānakkhandho viññāṇupādānakkhandhoti':        // bjt:sn-3-1-2:170
        'rūpupādānakkhandho vedanupādānakkhandho saññupādānakkhandho saṅkhārupādānakkhandho viññāṇupādānakkhandhoti',
};
const expandedUsed = new Set();

// The generator writes UTF-16; accept UTF-8 exports too.
export function collatedStream(file, data = {}) {
    return parseCollatedXml(readXml(file), data);
}

export function corpusFrequency(dir) {
    const hash = createHash('sha256');
    function* pages() {
        for (const book of Object.keys(BOOKS)) {
            const file = path.join(dir, `${book}.mul.xml`);
            if (!fs.existsSync(file)) continue;
            const xml = readXml(file);
            const start = xml.search(/<body\b/);
            if (start < 0) throw new Error(`${file} has no <body>`);
            for (const page of vriPages(xml.slice(start), unescape)) {
                hash.update(page.join(' ')).update('\n');
                yield page;
            }
        }
    }
    const count = vriFrequency(pages());
    return { count, revision: hash.digest('hex') };
}

// words of the collated file, and the notes anchored after them
// The reading shown in the popup is the edition's printed form, not the collation's (which drops
// apostrophes and hyphens, and joins what elision splits: "c’ eva" → "ceva"). Its source, in this
// order: the printed token of the copy (`raw`), else the note's visible clause for that witness;
// each cleaned of what is not Pāli but the spelling's auxiliary signs: letters, spaces, apostrophes
// (written '), hyphens and the abbreviation sign (º written °), in lower case, the niggahīta as ṃ — note calls, paragraph numbers, quotes, brackets and markup out — and
// kept only if it has the same letters as the collation's reading (`sameLetters`); else the
// collation's reading.
const LATIN = '\\p{Script=Latin}\\u0300-\\u036f';
const AUX = 'º°';                      // the abbreviation sign, kept (º written °)
const APOS = '\u0001', HYPHEN = '\u0002', PE = '\u0003', DOTS = '\u0004';
export function printedForm(text, wit) {
    let s = text.normalize('NFC').replace(/<[^>]*>|\$[^$]*\$/g, ' ').toLowerCase().replace(/ṁ/g, 'ṃ');
    // the edition's abbreviation marks, written …pe… and … as in the notes (-pe-, .pe., --pe--, a
    // loose PTS pe)
    s = s.replace(/(^|\s)(?:-{1,2}|\.|…)pe(?:-{1,2}|\.|…)(?=\s|$)/g, `$1${PE}`);
    // the PTS also marks it with a run of dots (. . ., ..): its mark, as the notes write it
    if (wit == 'Ee') s = s.replace(/(^|\s)pe(?=\s|$)/g, `$1${PE}`).replace(/(^|\s)\.(?:\s?\.)+(?=\s|$)/g, `$1${PE}`);
    s = s.replace(/(^|\s)(?:…|\.{3})(?=\s|$)/g, `$1${DOTS}`);
    // an apostrophe between two letters is elision in the BJT and the PTS (mā’pi, c'eva); in the
    // Mahāsaṅgīti, the Thai and the Khmer it closes a quote (hotī’ti) and goes below
    if (wit == 'Ce' || wit == 'Ee') s = s.replace(new RegExp(`(?<=[${LATIN}])[’'](?=[${LATIN}])`, 'gu'), APOS);
    // in the PTS, ' beside a letter is elision (GRETIL writes quotes otherwise), and so is ’
    // after a letter and before the next word (bhasitam-p’ etaṃ)
    // (and before a hyphen: phālit’-upāhanā; and at a word's start: ’mhi), a note call glued to it aside
    if (wit == 'Ee') s = s.replace(new RegExp(`(?<=[${LATIN}’'])\\d+`, 'gu'), '')
        .replace(new RegExp(`(?<=[${LATIN}])'|'(?=[${LATIN}])|(?<=[${LATIN}])’(?=-?[${LATIN}]|\\s+[${LATIN}])|(?<=^|\\s)’(?=[${LATIN}])`, 'gu'), APOS);
    s = s.replace(new RegExp(`(?<=[${LATIN}${APOS}${AUX}])-(?=[${LATIN}${AUX}])`, 'gu'), HYPHEN);
    // what is not Pāli goes, the spelling's signs aside (apostrophe, hyphen, º): between two
    // letters (a quote: hotī”ti) it joins them; anything else is a space
    s = s.replace(new RegExp(`(?<=[${LATIN}${APOS}])[^${LATIN}${APOS}${HYPHEN}${AUX}${PE}${DOTS}\\s]+(?=[${LATIN}])`, 'gu'), '');
    s = s.replace(new RegExp(`[^${LATIN}${APOS}${HYPHEN}${AUX}${PE}${DOTS}]+`, 'gu'), ' ').trim();
    return s.replace(new RegExp(APOS, 'g'), "'").replace(new RegExp(HYPHEN, 'g'), '-').replace(/º/g, '°')
        .replace(new RegExp(PE, 'g'), '…pe…').replace(new RegExp(DOTS, 'g'), '…');
}
// the letters of a reading, as a key: no diacritics, no case, one nasal
const letters = t => t.replace(/…pe…|…/g, '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()
    .replace(/[^a-z]/g, '').replace(/[mn]/g, 'n');
export const sameLetters = (a, b) => !!a && letters(a) == letters(b);
export function shownReading(reading, raw, visible, wit) {
    if (!reading) return reading;
    for (const source of [raw, visible]) {
        if (!source || /^-|-$/.test(source)) continue;     // a visible reading cut with a hyphen
        const printed = printedForm(source, wit);
        if (sameLetters(printed, reading)) return printed;
        // an addition: the reading is the word before and what is added ("bhikkhū bhagavā"),
        // the clause says what is added as printed ("inserts …pe… bhagavā")
        const added = source.match(/^inserts? (.+)$/);
        if (added) {
            const words = reading.split(' '), tail = printedForm(added[1], wit);
            for (let k = 1; k < words.length; k++)
                if (sameLetters(tail, words.slice(k).join(' '))) return [...words.slice(0, k), tail].join(' ');
        }
    }
    return reading;
}

export function parseCollatedXml(xml, data = {}) {
    const start = xml.search(/<body\b/);
    if (start < 0) throw new Error('Collated XML has no <body>');
    // an empty element is not a word boundary: the app's text drops it and joins the letters on
    // each side (Vin VIII.38: upakkamitvā<hi rend="bold"></hi>asuciṃ is one word there)
    const body = xml.slice(start).replace(/<hi\b[^>]*><\/hi>/g, '');
    const words = [], notes = [];
    // the attributes of the last tag asked about, parsed once: a note is asked for up to ten
    let lastSource = null, lastAttributes = null;
    const attr = (s, a) => {
        if (s !== lastSource) { lastSource = s; lastAttributes = attributes(s); }
        return lastAttributes[a] || '';
    };
    const pages = { M: '', V: '', P: '', T: '' };       // VRI pagination at this point
    let unit = '', lemmas = {};                         // lemmas of the unit's <seg>s, by n
    let seVolume = '';                                  // the unit's volume of the Thai text: "25"
    let msUnit = '';                                    // the unit's SuttaCentral identifier
    const open = [];                                    // <seg>s being read
    const re = /<note\b([^>]*)>([\s\S]*?)<\/note>|<seg\b([^>]*)>|<\/seg>|<pb\b([^>]*)>|<[^>]+>|[^<]+/g;
    for (const m of body.matchAll(re)) {
        if (m[1] !== undefined) {                       // a note: VRI's own, or ours
            const attrs = m[1];
            if (attr(attrs, 'type') == 'collation-unit') {
                // a quarantined unit has no notes, and its unit note can stand between
                // another unit's note and that unit's text: it does not change the unit
                if (attr(attrs, 'status') != 'quarantine') {
                    unit = attr(attrs, 'unit'); lemmas = {};
                    msUnit = attr(attrs, 'sc');
                    seVolume = (attr(attrs, 'Se').match(/^(\d+)-[^:]*\.txt:/) || [])[1] || '';   // "25-Khp-Dhp-Ud-Iti-Sn.txt:8-15 …"
                }
                continue;
            }
            if (attr(attrs, 'type') == 'collation-dop') {
                const witnesses = attr(attrs, 'wit').split(/\s+/).filter(Boolean);
                const text = unescape(m[2].replace(/<[^>]*>/g, '')).trim();
                const after = words.length - 1;
                if (after >= 0 && witnesses.length && text) {
                    notes.push({ after, n: null, text: '', lemma: words[after], lemmaWords: 1, readings: [],
                        pages: ['M', 'V', 'P', 'T'].map(ed => pages[ed]), facs: {}, notes: [[witnesses, text]] });
                }
                continue;
            }
            if (attr(attrs, 'type') != 'collation') continue;   // VRI note: not text
            const n = +attr(attrs, 'n');
            const appMatch = m[2].match(/<app\b([^>]*)>([\s\S]*?)<\/app>/);
            const app = attributes(appMatch?.[1] || '');
            const text = unescape(m[2].replace(/<app\b[^>]*>[\s\S]*?<\/app>/g, '').replace(/<[^>]*>/g, '')).trim();
            let lemma = '', lemmaWords = 1;
            if (lemmas[n]) ({ lemma, lemmaWords } = lemmas[n]);
            else {
                const written = text.match(/^([^\]]*)\] /);   // lemma that did not fit in a <seg>
                if (written) {
                    lemma = written[1];
                    lemmaWords = Math.max(1, (norm(lemma).match(ROMAN_WORD) || []).length);
                }
            }
            if (Object.hasOwn(app, 'lemma')) {
                lemma = app.lemma;
                // the lemma attribute is in collation form (no apostrophes nor hyphens, words
                // joined: "vadesīti" for "vadesī’ti"): the <seg> says how many words of the text it covers
                if (!lemmas[n]) lemmaWords = Math.max(1, (norm(lemma).match(ROMAN_WORD) || []).length);
            } else if (Object.hasOwn(app, 'after')) {
                lemma = '';
                lemmaWords = 1;
            }
            // also the editions whose reading entered by a form declared beforehand (`declared`: the
            // opening «Sāvatthinidānaṃ» as each edition writes it), not by concordance
            const concordant = new Set(['agree3', 'agree2', 'proved', 'declared']
                .flatMap(k => attr(attrs, k).split(/\s+/)).filter(Boolean));
            const entry = data[`${unit}|${n}`] || {};
            const witnesses = new Map(Object.entries(entry.lecturas || {}).map(([wit, r]) => [wit,
                r.clase == 'silencio' ? [wit, '', entry.pe ? 'abbreviates' : 'omits'] : [wit, r.lectura, '']]));
            // XML is authoritative, including explicit silence; the sidecar supports compact exports.
            let seAt = '';   // the words of the Thai reading, where the collation checked them
            let kePage = '';  // the Cambodian page of the reading, where the collation checked it: "20:1"
            let msAt = '';
            const visible = visibleClauses(text);
            const unreliable = new Set();
            const expanded = [];           // the clauses of EXPANDED
            const inFull = new Set();      // a reading written in full where the base abbreviates (`full="true"`)
            const unreliableFacs = {};
            for (const rdg of (appMatch?.[2] || '').matchAll(/<rdg\b([^>]*)(?:\/>|>[\s\S]*?<\/rdg>)/g)) {
                const r = attributes(rdg[1]);
                for (const wit of (r.wit || '').split(/\s+/).filter(Boolean)) {
                    if (wit == 'Se' && /^\d+:\d+#/.test(r.at || '')) seAt = r.at;
                    if (wit == 'Ke') kePage = ((r.at || '').match(/^Kh (\d+:\d+)#/) || [])[1] || kePage;
                    if (wit == 'Ms') msAt = r.at || '';
                    if (r.unreliable === 'true') unreliable.add(wit);
                    if (r.full === 'true') inFull.add(wit);
                    // the page an unreliable reading is on, where the note cites no page of its edition
                    // (foureditions 2026-12-09: «dice que la imagen del escaneo no está disponible»)
                    if (r.unreliable === 'true' && r.facs) unreliableFacs[wit] = r.facs;
                    const reading = [wit, shownReading(r.reading || '', r.raw, visible[wit], wit), r.silence || ''];
                    const freq = /^\d+$/.test(r.freq || '') ? Number(r.freq) : null;
                    if (r.note) reading.push(freq, r.note);
                    else if (freq !== null) reading.push(freq);
                    witnesses.set(wit, reading);
                }
            }
            for (const [, wit] of attr(attrs, 'unknown').matchAll(/(?:^|\s)(Ce|Ee|Ke|Se|Ms):infull(?=\s|$)/g)) {
                const key = `${unit}|${wit}|${lemma}`;
                if (!Object.hasOwn(EXPANDED, key)) continue;
                expandedUsed.add(key);
                witnesses.set(wit, [wit, EXPANDED[key], '']);
                concordant.add(wit);
                inFull.add(wit);
                expanded.push([wit, `${wit[0]}ᵉ ${EXPANDED[key]} in full`]);
            }
            const readings = [...witnesses]
                .filter(([wit]) => concordant.has(wit) || unreliable.has(wit))
                .sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0)
                .map(([, reading]) => reading);
            const concord = lemma ? [...new Set(attr(attrs, 'concord').split(/\s+/))]
                .filter(wit => wit && wit !== 'Be') : [];
            const concordCounts = [...attr(attrs, 'concord-freq').matchAll(/(?:^|\s)([^\s:]+):(\d+)(?=\s|$)/g)]
                // also the witnesses the collation reads as the base (`unknown="Ee:base"`)
                .filter(([, wit]) => concord.includes(wit) || new RegExp(`(?:^|\\s)${wit}:base(?=\\s|$)`).test(attr(attrs, 'unknown')))
                .map(([, wit, freq]) => [wit, Number(freq)]);
            const unknown = [...attr(attrs, 'unknown').matchAll(
                /(?:^|\s)(Ce|Ee|Ke|Se|Ms):(unreached|abbreviated-passage|abbreviates|omits-checked|omits-heading|omits|variant|spelling|vowel|base|infull|heading|absent|unavailable)(?:-like-(Be|Ce|Ee|Ke|Se|Ms))?(?=\s|$)/g)]
                .map(([, wit, cause, like]) => like ? [wit, cause, like] : [wit, cause])
                .filter(([wit]) => !expanded.some(([w]) => w === wit));
            // the form the note gives a witness whose difference creates no variant (spelling,
            // vowel, own title: `unknown-reading`, foureditions 2026-12-08)
            const formOf = Object.fromEntries(attr(attrs, 'unknown-reading').split('|')
                .map(part => part.match(/^(Ce|Ee|Ke|Se|Ms):(.+)$/s))
                .filter(m => m && m[2].trim()).map(([, wit, text]) => [wit, text.trim()]));
            // else the reading of a witness that differs from the base only in spelling or word
            // division, kept in the collation's record (`apartan`, else `lecturas`)
            const spelling = Object.fromEntries(unknown.filter(([, cause]) => FORM_CAUSES.includes(cause))
                .map(([wit, cause]) => [wit, formOf[wit] || (cause === 'spelling' && (entry.apartan?.[wit]?.que?.lectura
                    || (entry.lecturas?.[wit]?.clase == 'lectura' && entry.lecturas[wit].lectura)
                    // text of its own the collation did not make a reading (`callan: otro`)
                    || entry.callan_texto?.[wit]
                    // set aside where only the review table says what the note said
                    || data[SPELLING_REPORT]?.get(`${unit}|${wit}|${lemma}`))) || ''])
                .filter(([, reading]) => reading));
            // the text a witness reads where its printed page was read (`unknown-reading`), for
            // the witnesses `unknown` says `variant` of
            const variantWits = new Set(unknown.filter(([, cause]) => cause === 'variant').map(([wit]) => wit));
            const pageText = Object.fromEntries(attr(attrs, 'unknown-reading').split('|')
                .map(part => part.match(/^(Ce|Ee|Ke|Se|Ms):(.+)$/s))
                .filter(m => m && variantWits.has(m[1]) && m[2].trim())
                .map(([, wit, text]) => [wit, text.trim()]));
            const facs = {};
            for (const ed of ['Ee', 'Ce']) if (attr(attrs, `${ed}-facs`)) facs[ed] = attr(attrs, `${ed}-facs`);
            for (const [wit, key] of Object.entries(unreliableFacs)) if (!facs[wit]) facs[wit] = key;
            const sePage = (attr(attrs, 'Se').match(/^\d+\.(\d+)$/) || [])[1];   // "0.324": its page
            if (seAt) facs.Se = `se:${seAt}`;
            else if (seVolume && sePage) facs.Se = `se:${+seVolume}:${+sePage}`;   // "01-Mahavibhanga-1.txt": volume 1, as the pages are stored
            const kePageOfNote = (attr(attrs, 'Ke').match(/^(\d+)\.(\d+)$/) || []).slice(1).map(Number).join(':');   // "20.1"
            const ke = kePage || kePageOfNote;
            if (ke) facs.Ke = `ke:${ke}${ke == kePageOfNote && attr(attrs, 'Ke-page') == 'inferred' ? '?' : ''}`;
            const msRef = readings.some(([wit]) => wit === 'Ms')
                ? (msAt || attr(attrs, 'Ms') || msUnit).split(':')[0]
                // also where the collation reads it as the base or says why it has no reading, so
                // that its siglum opens its text (Jorge, 2026-12-11: every edition opens its page)
                : concord.includes('Ms') || unknown.some(([wit]) => wit === 'Ms') ? msUnit : '';
            if (/^[a-z][a-z0-9.-]*$/.test(msRef)) facs.Ms = `ms:${msRef}`;
            notes.push({ after: words.length - 1, n, text: [`${n} ${text}`, ...expanded.map(([, clause]) => clause)].join('; '), lemma, readings,
                         pages: ['M', 'V', 'P', 'T'].map(ed => app[`page-${ed}`] || pages[ed]), facs, lemmaWords,
                         ...(concord.length && { concord }),
                         ...(unreliable.size && { unreliable: [...unreliable].sort() }),
                         ...(inFull.size && { inFull: [...inFull].sort() }),
                         ...(unknown.length && { unknown }),
                         ...(Object.keys(spelling).length && { spelling }),
                         ...(Object.keys(pageText).length && { pageText }),
                         ...(concordCounts.length && { concordFreq: Object.fromEntries(concordCounts) }) });
        } else if (m[3] !== undefined) {
            open.push({ type: attr(m[3], 'type'), n: +attr(m[3], 'n'), start: words.length, text: '' });
        } else if (m[0] == '</seg>') {
            const seg = open.pop();
            if (seg && seg.type == 'collation') {
                lemmas[seg.n] = { lemma: seg.text.trim().replace(/\s+/g, ' '),
                                  lemmaWords: Math.max(1, words.length - seg.start) };
            }
        } else if (m[4] !== undefined) {
            const ed = attr(m[4], 'ed');
            if (ed in pages) pages[ed] = attr(m[4], 'n').replace(/^(\d+)\.0*(\d)/, '$1.$2');
        } else if (m[0][0] != '<') {
            const chunk = unescape(m[0]);
            for (const seg of open) seg.text += chunk;
            for (const w of norm(chunk).match(ROMAN_WORD) || []) words.push(w);
        }
    }
    return { words, notes };
}

// the app files of a book among the given file names, in reading order: by the number after the
// prefix, not the first number of the name (the Vinaya and Abhidhamma prefixes, 1b and 2g, start
// with a digit)
export function appFiles(prefix, names) {
    const number = f => +f.slice(prefix.length).match(/\d+/)[0];
    return names.filter(f => new RegExp(`^${prefix}\\d+\\.txt$`).test(f)).sort((a, b) => number(a) - number(b));
}

// words of the app files of a book, each with its place (file, line, word in line)
function appStream(prefix) {
    const files = appFiles(prefix, fs.readdirSync(TEXT));
    const words = [], places = [];
    for (const f of files) {
        const lines = fs.readFileSync(path.join(TEXT, f), 'utf8').replace(/\r/g, '').split('\n');
        lines.forEach((line, i) => {
            const text = line.replace(/<n>[\s\S]*?<\/n>/g, ' ');
            let k = 0;
            for (const run of text.match(SINHALA_RUN) || []) {
                const roman = norm(TextProcessor.basicConvert(run, Script.RO));
                const ws = roman.match(ROMAN_WORD) || [];
                words.push(ws.join(''));                // one reader word = one Sinhala run
                places.push([f.replace('.txt', ''), i + 1, k++]);
            }
        });
    }
    return { words, places };
}

// Where the two word streams differ, a word of the collated file still has its place in the
// app's text: both are the VRI, and differ there by a letter (the two copies read kulūpako
// and kūlūpako), by a word divided at the end of a line (ekaccaasassatikā / ekacca +
// asassatikā) or by two written together (amusmiṃ ca / amusmiñca). Until 2026-11-26 a pair
// that was not equal was left without a place, and the notes hung from that word were not
// placed: 77 in the whole corpus.

// align two nearly identical word lists
// Returns for each index of `a`: `end`, the index in `b` of the reader's word where it ends
// (where its note goes), and `first`, the one where it begins: with what is between, the words
// the underline covers. A word the reader's text does not have keeps -1.
export function align(a, b) {
    const end = new Int32Array(a.length).fill(-1), first = new Int32Array(a.length).fill(-1);
    let i = 0, j = 0;
    while (i < a.length && j < b.length) {
        if (a[i] === b[j]) { end[i] = first[i] = j; i++; j++; continue; }
        // a gap ends where three equal words begin again: the nearest, and on the diagonal
        // first (a word changed in the copy); then, further, a passage the reader's text
        // lacks or has in more
        let di = -1, dj = -1;
        for (let s = 1; s <= 8 && di < 0; s++)
            for (let k = 0; k <= s && di < 0; k++)
                if (equalRun(a, b, i + k, j + s - k, 3)) { di = k; dj = s - k; }
        for (let d = 1; d <= 60 && di < 0; d++)
            for (const [x, y] of [[d, 0], [0, d], [d, d]])
                if (equalRun(a, b, i + x, j + y, 3)) { di = x; dj = y; break; }
        if (di < 0) { i++; j++; continue; }         // no end of the gap in sight: nothing is placed
        gap(a, i, di, b, j, dj, first, end);
        i += di; j += dj;
    }
    gap(a, i, a.length - i, b, j, b.length - j, first, end);
    return { end, first };
}

const equalRun = (a, b, i, j, n) => {
    for (let k = 0; k < n; k++) if (a[i + k] !== b[j + k]) return false;
    return true;
};

// Between the words of a gap, on both sides: a letter of no word, never matched
const SEP = '\u0001';

// The words of a gap (`di` of the collated file, `dj` of the reader's text) between two
// places that agree
function gap(a, i, di, b, j, dj, first, end) {
    if (di <= 0 || dj <= 0) return;                 // on one side alone: the other text has no
    if (di === dj) {                                // place for them. As many on both sides:
        for (let k = 0; k < di; k++) end[i + k] = first[i + k] = j + k;   // place by place
        return;
    }
    // Otherwise letter by letter, the longest common subsequence: a word of the collated file
    // begins in the reader's word that holds its first letter and ends in the one that holds
    // its last (one of ours divided at the end of a line: two of the reader's; two of ours
    // written together: one)
    const x = a.slice(i, i + di).join(SEP), y = b.slice(j, j + dj).join(SEP);
    if (x.length * y.length > 4e6) return;          // not a difference of spelling or division
    const n = x.length, m = y.length, W = m + 1;
    const theirs = new Int32Array(m);
    for (let q = 0, k = 0; q < m; q++) theirs[q] = k += y[q] === SEP;
    const best = new Uint32Array((n + 1) * W);      // of x from p and y from q
    for (let p = n - 1; p >= 0; p--)
        for (let q = m - 1; q >= 0; q--)
            best[p * W + q] = x[p] === y[q] && x[p] !== SEP ? best[(p + 1) * W + q + 1] + 1
                : Math.max(best[(p + 1) * W + q], best[p * W + q + 1]);
    let p = 0, q = 0;
    for (let k = 0; k < di; k++) {
        const stop = p + a[i + k].length;           // the letters of the word
        let lo = -1, hi = -1;
        while (p < stop && q < m) {
            if (y[q] === SEP) { q++; continue; }
            if (x[p] === y[q]) { if (lo < 0) lo = q; hi = q; p++; q++; }
            else if (best[(p + 1) * W + q] >= best[p * W + q + 1]) p++;
            else q++;
        }
        if (lo >= 0) { first[i + k] = j + theirs[lo]; end[i + k] = j + theirs[hi]; }
        p++;                                        // the separator after the word
    }
}

// The new style of foureditions (tipitaka-new_style) leaves out the readings the collation could not
// confirm and their mark, but keeps the edition in `unknown`, as `absent` or `variant`, like one that
// lacks the unit. Nothing unconfirmed goes into the apparatus (Jorge, 2026-12-13): the editions the
// published XML (`published`: the same notes, at the same words, with `unreliable`) marks at that note
// are taken out, and so is every `variant` without a text, a reading set aside of which none is given.
export function withoutUnconfirmed(notes, published) {
    const key = note => `${note.after}|${note.n}`;
    const marked = new Map(published.filter(note => note.unreliable).map(note => [key(note), note.unreliable]));
    return notes.map(note => {
        if (!note.unknown) return note;
        const unconfirmed = marked.get(key(note)) || [];
        const unknown = note.unknown.filter(([wit, cause]) => !unconfirmed.includes(wit)
            && (cause !== 'variant' || note.pageText?.[wit]));
        return { ...note, unknown: unknown.length ? unknown : undefined };
    });
}

// the words and notes of several collated files read one after the other
function joinedStream(dir, books, data, published) {
    const words = [], notes = [];
    for (const book of books) {
        const col = collatedStream(path.join(dir, `${book}.mul.xml`), data);
        if (published) {
            const whole = collatedStream(path.join(published, `${book}.mul.xml`));
            if (whole.words.join(' ') !== col.words.join(' ')) throw new Error(`${book}: the published XML has another base text`);
            col.notes = withoutUnconfirmed(col.notes, whole.notes);
        }
        for (const note of col.notes) notes.push({ ...note, after: note.after >= 0 ? note.after + words.length : -1 });
        for (const w of col.words) words.push(w);
    }
    return { words, notes };
}

// build the apparatus of the app book a collated file belongs to (from all its collated files):
// write its files, remove the ones left without entries.
// Returns the counts and the ids of the files written or removed.
export function buildBook(dir, book, data, frequency = corpusFrequency(dir).count, published = '') {
    const prefix = BOOKS[book], books = booksOf(book);
    book = books.join('+');
    fs.mkdirSync(OUT, { recursive: true });
    const col = joinedStream(dir, books, data, published);
    const app = appStream(prefix);
    const { end: map, first } = align(col.words, app.words);
    const out = {}, lost = [];
    let placed = 0, lemmaOk = 0;
    for (const note of col.notes) {
        const j = note.after >= 0 ? map[note.after] : -1;
        if (j < 0) { lost.push(`${book} n=${note.n} after «${col.words[note.after]}»`); continue; }
        placed++;
        const [file, line, word] = app.places[j];
        // the lemma must end on this word and stay within the line. In the app's text it may
        // take fewer words (two of ours written together) or more (one of ours divided at a
        // line's end): from the word where its first word begins to the one where its last ends
        let len = note.lemmaWords;
        const k = note.after - note.lemmaWords + 1;
        if (k >= 0 && first[k] >= 0 && first[k] <= j) len = j - first[k] + 1;
        len = Math.min(len, word + 1);
        let ok = true;
        for (let k = 0; k < note.lemmaWords; k++) {
            if (col.words[note.after - k] !== app.words[j - k]) ok = false;
        }
        if (ok) lemmaOk++;
        const entry = [word, len, note.n, note.text, note.lemma, note.readings, note.pages, note.facs];
        const baseFreq = frequency(note.lemma);
        if (baseFreq !== undefined || note.concord || note.unknown || note.notes || note.unreliable || note.inFull) {
            entry.push({ baseFreq, concord: note.concord, concordFreq: note.concordFreq,
                unknown: note.unknown, spelling: note.spelling, pageText: note.pageText,
                unreliable: note.unreliable, inFull: note.inFull, notes: note.notes });
        }
        ((out[file] ??= {})[line] ??= []).push(entry);
    }
    const files = Object.keys(out);
    for (const [file, lines] of Object.entries(out)) {
        fs.writeFileSync(path.join(OUT, `${file}.json`), JSON.stringify(lines));
    }
    // a file of the book that has no entry any more must not keep the old ones
    const own = new RegExp(`^(${prefix}\\d+)\\.json$`);
    for (const f of fs.readdirSync(OUT)) {
        const m = f.match(own);
        if (m && !out[m[1]]) { fs.unlinkSync(path.join(OUT, f)); files.push(m[1]); }
    }
    console.log(`${book} → ${prefix}: ${col.notes.length} entries, words ${col.words.length} / ${app.words.length}`);
    return { total: col.notes.length, placed, lemmaOk, lost, files };
}

export const readReadings = file => file ? JSON.parse(fs.readFileSync(file, 'utf8')) : {};

// The review table beside the collated XML (REVISION-MANUAL.tsv): of the claims set aside as
// spelling only, the reading the note gave, by "<unit>|<witness>|<lemma>"; a key whose rows give
// two readings is left out. Kept in the readings object under this symbol.
export const SPELLING_REPORT = Symbol('spelling report');
// the card causes whose witness's form the note gives (`unknown-reading`): no variant is made
const FORM_CAUSES = ['spelling', 'vowel', 'heading'];
const EDITION_SIGLUM = { 'PTS': 'Ee', 'cingalesa (BJT)': 'Ce', 'tailandesa': 'Se', 'Ke': 'Ke', 'Ms': 'Ms' };
const SPELLING_REASONS = ['grafía', 'unión o división', 'sandhi de elisión', 'diferencia de forma'];
export function readSpellingReport(dir) {
    const file = path.join(dir, 'REVISION-MANUAL.tsv');
    const out = new Map();
    if (!fs.existsSync(file)) return out;
    const [head, ...lines] = fs.readFileSync(file, 'utf8').split(/\r?\n/);
    const col = Object.fromEntries(head.split('\t').map((name, i) => [name, i]));
    const seen = new Map();
    for (const line of lines) {
        const c = line.split('\t');
        const wit = EDITION_SIGLUM[c[col['Edición']]];
        if (!wit || !SPELLING_REASONS.some(r => (c[col['Por qué']] || '').startsWith(r))) continue;
        const reading = (c[col['Qué dice la nota']] || '').replace(/^(?:[BCEKSM][ᵉ¹²]\s+)+/, '').trim();
        if (!reading || /^(?:omits?|in full|inserts?)\b/.test(reading)) continue;
        const key = `${c[col['Unidad']]}|${wit}|${c[col['Lema (palabras de la VRI)']]}`;
        if (!seen.has(key)) seen.set(key, new Set());
        seen.get(key).add(reading);
    }
    for (const [key, readings] of seen) if (readings.size === 1) out.set(key, [...readings][0]);
    return out;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const dir = process.argv[2];
    if (!dir) throw new Error('usage: node build.mjs COLLATED_DIR [READINGS_JSON [PUBLISHED_DIR]]');
    const data = readReadings(process.argv[3]);
    data[SPELLING_REPORT] = readSpellingReport(dir);
    const { count: frequency } = corpusFrequency(dir);
    let total = 0, placed = 0, lemmaOk = 0;
    const lost = [];
    for (const book of firstBooks()) {
        const r = buildBook(dir, book, data, frequency, process.argv[4]);
        total += r.total; placed += r.placed; lemmaOk += r.lemmaOk; lost.push(...r.lost);
    }
    console.log(`entries ${total}, placed ${placed}, lemma matches the text ${lemmaOk}, not placed ${lost.length}`);
    for (const l of lost.slice(0, 20)) console.log('  not placed:', l);
    for (const key of Object.keys(EXPANDED)) if (!expandedUsed.has(key)) console.log('  exception not used (EXPANDED):', key);
    writeApparatusIndex();
}
