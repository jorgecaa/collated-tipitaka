// Check the commentary links (server-data/commentary-links.json) by the text alone, independently
// of how they were made: neither the DPR tables nor the paragraph numbers are used here.
//
// A commentary marks in bold the words it comments ("<b>evaṃ</b>ti …"). For a link between a
// commenting passage (aṭṭhakathā on mūla, ṭīkā on aṭṭhakathā or mūla) and a commented one, the
// test is how many of the commenting passage's bold words occur in the commented passage (from its
// place to the end of its section, or a little further when the section is short). A bare
// overlap proves little (common words occur everywhere), so the same bold words are also looked up
// at other places of the same book of the commented text: the two neighbouring sections and others
// at equal intervals through the book (fixed places, no random sample: the same link always gets the
// same verdict). A link is
//   confirmed     its overlap is at least half of the bold words and higher than at every other
//                 place tried;
//   doubtful      another place tried has a clearly higher overlap (by OTHER_MARGIN or more): the
//                 passage may be elsewhere, often in the next or the previous section;
//   inconclusive  neither: too few bold words (fewer than MIN_BOLD); the same overlap at another
//                 place (the text repeats there); a low overlap everywhere; or overlaps too close.
// The places tried never share lines with the linked passage, or they would match for that alone.
// Links of method e (no passage of its own) only say where the other text is around a section,
// and are counted but not tested.
//
// Between mūla and ṭīkā the test says little: the ṭīkā comments the aṭṭhakathā, and its bold words
// are mostly the aṭṭhakathā's. Those links are also checked for consistency through the
// aṭṭhakathā: a mūla section's ṭīkā place should be in the ṭīkā section that the aṭṭhakathā place
// of the same mūla section links to. That checks the table against itself, not against the texts.
//
// A last check, also of the table against itself, covers every link of methods d, r, n and t: one
// whose target file is not the file most of its own file's links go to, and which also falls out of
// order, before the place of the nearest earlier linked section or after that of the nearest later
// one along the book, is listed as out of place (a Kūṭadanta section linked to the Soṇadaṇḍa
// commentary, the suddhikasutta of one saṃyutta to that of another).
//
// Usage: node tools/commentary-links/verify.mjs [--examples N]
// Writes a report to stdout; nothing else.

import fs from 'fs';
import { readCorpus, letters, TITLE_TYPES, rawLines, boldOf, sectionOf } from './corpus.mjs';
import { OUT } from './build.mjs';

const MIN_BOLD = 3;         // fewer bold words decide nothing
const MAX_BOLD = 25;        // the first bold words of a passage are enough
const COMMENT_LINES = 40;   // a commenting passage: its lines up to the next title, at most these
const ROOT_MIN = 1000;      // a commented passage: its section, run on to at least these letters,
const ROOT_CHARS = 6000;    // and at most these
const SPREAD = 12;          // other places of the book tried, besides the two neighbours
const OTHER_MARGIN = 0.2;
const COMMENTS = { a: ['m'], t: ['a', 'm'] };   // which hierarchy comments which

const examples = +((process.argv.indexOf('--examples') > 0 && process.argv[process.argv.indexOf('--examples') + 1]) || 5);
const { files, order } = readCorpus();
const table = JSON.parse(fs.readFileSync(OUT, 'utf8')).files;

// the letters of each line, once
const lineLetters = new Map();
const lettersOf = id => lineLetters.get(id) || lineLetters.set(id, files.get(id).lines.map(l => letters(l.roman))).get(id);

// the bold words of a commenting passage: from its line up to the next title, at most COMMENT_LINES
function boldWords(id, line) {
    const f = files.get(id), raw = rawLines(id), out = [];
    for (let i = line, n = 0; i < f.lines.length && n < COMMENT_LINES && out.length < MAX_BOLD; i++, n++) {
        if (i > line && TITLE_TYPES.has(f.lines[i].type)) break;
        for (const b of boldOf(id, i, raw)) {
            const w = letters(b);
            // the end of a bold word is often cut by sandhi (-ṃ before ti): compare without its last letter
            if (w.length >= 5) out.push(w.slice(0, -1));
            if (out.length >= MAX_BOLD) break;
        }
    }
    return [...new Set(out)];
}

// the letters of a commented passage: from its place to the end of its section (the next title),
// running on into the next sections, also of the next files of the book, while shorter than
// ROOT_MIN letters; at most ROOT_CHARS
const bookFiles = new Map();   // "book|hier" → [fileId] in tree order
for (const id of order) { const f = files.get(id); const k = `${f.book}|${f.hier}`; (bookFiles.get(k) || bookFiles.set(k, []).get(k)).push(id); }
// → { text, from, to }: from and to as [index of the file in the book, line], to excluded
function passage(id, line) {
    const f = files.get(id), seq = bookFiles.get(`${f.book}|${f.hier}`), first = seq.indexOf(id);
    let text = '', fi = first, i = line;
    for (; fi < seq.length && text.length < ROOT_CHARS; fi++, i = 0) {
        const ls = lettersOf(seq[fi]), lines = files.get(seq[fi]).lines;
        for (; i < ls.length && text.length < ROOT_CHARS; i++) {
            if ((fi != first || i > line) && TITLE_TYPES.has(lines[i].type) && text.length >= ROOT_MIN) return { text, from: [first, line], to: [fi, i] };
            text += ls[i];
        }
        if (text.length >= ROOT_CHARS) return { text, from: [first, line], to: [fi, i] };
    }
    return { text, from: [first, line], to: [fi, 0] };
}
const lt = (a, b) => a[0] < b[0] || (a[0] == b[0] && a[1] < b[1]);
const apart = (p, q) => !lt(p.from, q.to) || !lt(q.from, p.to);   // no line in common

const overlap = (words, text) => words.filter(w => text.includes(w)).length / words.length;

// the title lines of a book of the commented text, as places to try
const titlesOf = new Map();
function titles(id) {
    const f = files.get(id), k = `${f.book}|${f.hier}`;
    if (!titlesOf.has(k)) titlesOf.set(k, bookFiles.get(k).flatMap(fid => files.get(fid).lines.map((l, i) => TITLE_TYPES.has(l.type) ? [fid, i] : null).filter(Boolean)));
    return titlesOf.get(k);
}


function check(commentFile, commentLine, rootFile, rootLine) {
    const words = boldWords(commentFile, commentLine);
    if (words.length < MIN_BOLD) return { verdict: 'inconclusive', why: 'few bold words' };
    const here = passage(rootFile, rootLine), score = overlap(words, here.text);
    const ts = titles(rootFile);
    let at = ts.findIndex(([f, i]) => files.get(f).pos > files.get(rootFile).pos || (f == rootFile && i >= rootLine));
    if (at < 0) at = ts.length;
    // the nearest sections before and after whose passages do not share lines with this one, and SPREAD
    // titles at equal intervals through the book: no chance, so a link's verdict depends only on the link
    // and the texts, never on the rest of the table
    const tried = [];
    for (let j = at - 1; j >= 0 && j >= at - 20; j--) { const p = passage(...ts[j]); if (apart(p, here)) { tried.push([ts[j], p]); break; } }
    for (let j = at; j < ts.length && j <= at + 20; j++) { const p = passage(...ts[j]); if (apart(p, here)) { tried.push([ts[j], p]); break; } }
    for (let k = 0; k < SPREAD && ts.length; k++) { const t = ts[Math.floor((k + 0.5) * ts.length / SPREAD)], p = passage(...t); if (apart(p, here)) tried.push([t, p]); }
    let best = -1, bestAt = null;
    for (const [t, p] of tried) { const s = overlap(words, p.text); if (s > best) { best = s; bestAt = t; } }
    if (best >= score + OTHER_MARGIN) return { verdict: 'doubtful', score, best, bestAt };
    if (score >= 0.5 && score > best) return { verdict: 'confirmed', score, best };
    if (score >= 0.5 && score == best) return { verdict: 'inconclusive', why: 'the same overlap elsewhere (repeated text)', score, best };
    return { verdict: 'inconclusive', why: score < 0.5 ? 'low overlap' : 'overlaps too close', score, best };
}

// every link between a commenting and a commented hierarchy, in both directions
const results = new Map();   // "dir method" → { confirmed, doubtful, inconclusive, examples }
let eLinks = 0;
for (const id of order) {
    const f = files.get(id);
    for (const [sec, links] of Object.entries(table[id] || {})) {
        for (const [h, [tf, tl, method]] of Object.entries(links)) {
            const src = { file: id, line: +sec - 1, hier: f.hier }, dst = { file: tf, line: tl - 1, hier: files.get(tf).hier || h };
            if (!src.hier) continue;   // a file outside the three hierarchies (anya)
            // which side comments which
            let comment, root;
            if ((COMMENTS[src.hier] || []).includes(dst.hier)) [comment, root] = [src, dst];
            else if ((COMMENTS[dst.hier] || []).includes(src.hier)) [comment, root] = [dst, src];
            else continue;
            if (method == 'e') { eLinks++; continue; }
            const dir = `${src.hier}→${dst.hier}`, k = `${dir} ${method}`;
            const r = check(comment.file, comment.line, root.file, root.line);
            const c = results.get(k) || results.set(k, { confirmed: 0, doubtful: 0, inconclusive: 0, examples: [] }).get(k);
            c[r.verdict]++;
            if (r.why) c[r.why] = (c[r.why] || 0) + 1;
            if (r.verdict == 'doubtful' && c.examples.length < examples)
                c.examples.push(`${id}-${sec} → ${tf}-${tl}: ${(100 * r.score).toFixed(0)} % of the bold words there, ${(100 * r.best).toFixed(0)} % at ${r.bestAt[0]}-${r.bestAt[1] + 1}`);
        }
    }
}

console.log('commentary links checked by their bold words (d = DPR, r = DPR refined by number, n = paragraph numbers, t = same name nearby):');
for (const k of [...results.keys()].sort()) {
    const c = results.get(k), n = c.confirmed + c.doubtful + c.inconclusive;
    const pc = x => `${(100 * x / n).toFixed(1)} %`;
    console.log(`  ${k}: ${n} links; confirmed ${c.confirmed} (${pc(c.confirmed)}), doubtful ${c.doubtful} (${pc(c.doubtful)}), inconclusive ${c.inconclusive} (${pc(c.inconclusive)}: few bold words ${c['few bold words'] || 0}, repeated text ${c['the same overlap elsewhere (repeated text)'] || 0}, low overlap ${c['low overlap'] || 0}, too close ${c['overlaps too close'] || 0})`);
    for (const e of c.examples) console.log(`      doubtful: ${e}`);
}
console.log(`links of method e (no passage of its own), not tested: ${eLinks}`);

// mūla → ṭīkā against mūla → aṭṭhakathā → ṭīkā
const chain = { same: 0, differ: 0, open: 0 };
for (const id of order) {
    if (files.get(id).hier != 'm') continue;
    for (const links of Object.values(table[id] || {})) {
        if (!links.t || !links.a || links.t[2] == 'e' || links.a[2] == 'e') continue;
        const [af, al] = links.a, aSec = sectionOf(files.get(af), al - 1) + 1;
        const via = table[af] && table[af][aSec] && table[af][aSec].t;
        if (!via || via[2] == 'e') { chain.open++; continue; }
        const [tf, tl] = links.t;
        const same = tf == via[0] && sectionOf(files.get(tf), tl - 1) == sectionOf(files.get(tf), via[1] - 1);
        chain[same ? 'same' : 'differ']++;
    }
}
console.log(`mūla → ṭīkā links (not e) against the way through the aṭṭhakathā: in the same ṭīkā section ${chain.same}, in another ${chain.differ}, no way through to compare ${chain.open}`);

// links to another file than most of their file's, out of order with their neighbours
const P = ([f, l]) => files.get(f).pos * 1e6 + l;
const strays = new Map();   // "dir method" → [example]
let strayTotal = 0;
for (const [k, seq] of bookFiles) {
    const h = k.split('|')[1];
    if (h == 'null') continue;
    for (const o of ['m', 'a', 't']) {
        if (o == h) continue;
        const list = [];   // [fileId, section, target] in book order
        for (const id of seq) for (const [sec, ls] of Object.entries(table[id] || {}).sort((x, y) => x[0] - y[0]))
            if (ls[o] && ls[o][2] != 'e') list.push([id, +sec, ls[o]]);
        const main = new Map();   // fileId → the target file most of its links go to
        for (const id of seq) {
            const n = new Map();
            for (const [f, , t] of list) if (f == id) n.set(t[0], (n.get(t[0]) || 0) + 1);
            main.set(id, [...n].sort((x, y) => y[1] - x[1])[0]?.[0]);
        }
        list.forEach(([f, sec, t], i) => {
            if (t[0] == main.get(f)) return;
            const prev = list.slice(0, i).reverse().find(x => x[2][0] == main.get(x[0])), next = list.slice(i + 1).find(x => x[2][0] == main.get(x[0]));
            const out = (prev && P(t) < P(prev[2])) || (next && P(t) > P(next[2]));
            if (!out) return;
            strayTotal++;
            const key = `${h}→${o} ${t[2]}`;
            const c = strays.get(key) || strays.set(key, []).get(key);
            c.push(`${f}-${sec} → ${t[0]}-${t[1]} (its file's links go to ${main.get(f)})`);
        });
    }
}
console.log(`links out of place (another file than most links of their file, and out of order with their neighbours): ${strayTotal}`);
for (const k of [...strays.keys()].sort()) {
    console.log(`  ${k}: ${strays.get(k).length}`);
    for (const e of strays.get(k).slice(0, examples)) console.log(`      ${e}`);
}
