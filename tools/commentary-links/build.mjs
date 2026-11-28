// The commentary links of the reader: for every section of a mūla, aṭṭhakathā or ṭīkā text, where
// the same passage is in the other two hierarchies.
//
// A section is what the reader calls one: a title line (cha, tit, sub) and what follows it, up to
// the next title. Links come from two sources, in this order:
//   d  the Digital Pali Reader's tables (dpr.mjs), placed in the app's texts; a DPR row joins a
//      section of each hierarchy, so it gives a link in every direction among them;
//   n  the paragraph numbers, for the sections DPR leaves without a link: the aṭṭhakathā and the
//      ṭīkā number their paragraphs with the number of the mūla paragraph they comment. A section
//      whose paragraphs start at N goes with the first paragraph of the other text, in the same
//      book of the tree, numbered from N up to where the next section starts, and lying between
//      the places of the nearest linked sections before and after it (numbers restart in some
//      books); when there is none the other text has nothing on this section of its own. Where
//      the numbers restart inside those bounds (a list numbered 1, 2, … and then each of its
//      expositions numbered again), the number does not tell which and gives no link. Nor does a
//      passage named only after later sections of the same file or the next two (a pucchā linked by its verse
//      number to the commentary of a later pucchā's niddesa): a passage does not comment a
//      section before the one it is named after, so the numbers do not match there.
// When a section holds several DPR sections, its link is the earliest of their places.
//   r  a DPR place is often the start of a longer passage of the other text (the commentary of a
//      whole sutta, for every section of the sutta): when that passage holds a paragraph numbered
//      in the section's range, the link goes to that paragraph instead.
//   t  a section whose place is in a section of the other text with another name, when exactly one
//      of the nearby sections (TITLE_WINDOW titles on each side) has its name (without number and
//      endings as -suttaṃ, -kathā, -vaṇṇanā), goes to that one: DPR's sections and the app's are
//      sometimes one apart. Failing one, a single later section nearby whose name begins the
//      other's or begins with it (at least TITLE_PREFIX letters). Names repeat (suddhikasuttaṃ in
//      every saṃyutta, vinītavatthu in every rule), so the section tried must be in the same file
//      as the place, with no title of a higher level between them, and must not be the place of
//      another section of the same name. Failing a nearby one, the section of its name in the book
//      of the other text, when the name is found only once among the titles of each of the two
//      hierarchies in the whole corpus, the section is not placed before the section before it nor
//      after the one after it, and the name of its place does not begin like its own; this also
//      links a section left without a link so far.
// Then, for the sections still without a link:
//   (same method as its source)  a section with no text of its own (a title right above another
//      title, or the lines before the first title of a file) starts where the next section starts,
//      and takes its link;
//   e  any other takes the place of the section that encloses it (the nearest earlier title of a
//      higher level along the book), or else of the nearest earlier section that has one: the
//      other text has nothing on it of its own, or nothing that could be placed, and the link only
//      says where the other text is around it.
//
// The output is committed with the project; it names DPR, the source of its d and r links, in its
// "source" field.
//
// Output: server-data/commentary-links.json =
//   { source, methods, files: { "<fileId>": { "<section>": { "<hier>": [fileId, line, method] } } } }
//   section  1-based line of the section's title (the reader's line-ind); 0 for the lines before
//            the first title of the file
//   hier     m (mūla), a (aṭṭhakathā), t (ṭīkā): the other two hierarchies
//   line     1-based line the passage is shown from: the title right above its first paragraph
//            when the paragraph opens a section, otherwise the paragraph
//   method   d, r, n, t or e, as above
// The section a reader's line is in is the largest section number not above that line.
//
// Usage: node tools/commentary-links/build.mjs PATH/TO/digitalpalireader

import fs from 'fs';
import path from 'path';
import { APP, HIERARCHIES, TITLE_TYPES, TEXT_TYPES, readCorpus, numberOf, sectionOf, shownLine, letters } from './corpus.mjs';
import { placeDpr } from './dpr.mjs';

export const OUT = path.join(APP, 'server-data', 'commentary-links.json');

// the name of a section without its number and its usual endings, so that the titles of a passage in
// the three hierarchies compare equal: sabbāsavasuttaṃ, sabbāsavasuttavaṇṇanā → sabbāsavasutt;
// '' when too short to tell anything
const TITLE_WINDOW = 8;   // titles tried on each side of the linked place
const TITLE_PREFIX = 8;   // letters a name must have to count as the beginning of another
const FILE_MIN = 4;       // named sections a file must have to be matched with another by their names
export function titleStem(roman) {
    const s = letters(roman.replace(/^[\d\s.()-]+/, '')).replace(/(vaṇṇanā|kathā|niddeso|niddesa)+$/, '').replace(/[aāiīuūeoṃ]+$/, '');
    return s.length >= 5 ? s : '';
}

// the sections of a file: [{ title (0-based line, -1 before the first title), from, to, num }],
// num the first paragraph number in it (NaN if none)
export function sectionsOf(file) {
    const out = [];
    let cur = { title: -1, from: 0 };
    const close = to => {
        cur.to = to;
        cur.num = NaN;
        for (let i = cur.from; i < to; i++) if (TEXT_TYPES.has(file.lines[i].type) && !isNaN(numberOf(file.lines[i]))) { cur.num = numberOf(file.lines[i]); break; }
        if (to > cur.from || cur.title >= 0) out.push(cur);
    };
    file.lines.forEach((l, i) => {
        if (!TITLE_TYPES.has(l.type)) return;
        close(i);
        cur = { title: i, from: i + 1 };
    });
    close(file.lines.length);
    return out;
}

function main() {
    const dprDir = process.argv[2];
    if (!dprDir) { console.error('usage: node tools/commentary-links/build.mjs PATH/TO/digitalpalireader'); process.exit(1); }
    const corpus = readCorpus();
    const { files, order } = corpus;
    const dpr = placeDpr(dprDir, corpus);

    // links: fileId → Map(section title line → { hier: { file, line, pos, method } })
    const links = new Map();
    const setLink = (fromFile, section, hier, target, replace = false) => {
        if (!links.has(fromFile)) links.set(fromFile, new Map());
        const secs = links.get(fromFile);
        if (!secs.has(section)) secs.set(section, {});
        const cur = secs.get(section)[hier];
        // the earliest place wins among those of one method; DPR before the numbers
        if (replace || !cur || (cur.method == target.method && (target.pos < cur.pos || (target.pos == cur.pos && target.line < cur.line))))
            secs.get(section)[hier] = target;
    };
    const target = (fileId, line, method) => {
        const f = files.get(fileId);
        return { file: fileId, line: shownLine(f, line), pos: f.pos, method };
    };

    // 1. DPR: every placed pair of a row, in both directions. A pair is taken from the tables keyed by
    // either of its two hierarchies; the third table's row (reltik for a mūla–aṭṭhakathā pair) only
    // for a section those leave without a link, since the tables sometimes disagree
    const placeOf = (coord, hier) => { const it = coord && dpr.places.get(`${coord}|${hier}`); return it && it.place ? it.place : null; };
    let dprPairs = 0;
    for (const third of [false, true]) {
        const before = third && new Map([...links].map(([f, secs]) => [f, new Map([...secs].map(([s, hs]) => [s, new Set(Object.keys(hs))]))]));
        for (const h of HIERARCHIES) {
            const others = HIERARCHIES.filter(x => x != h);
            for (const [k, v] of dpr.tables[h].rows) {
                const row = [[h, placeOf(k, h)], ...v.split('#').map((c, i) => [others[i], placeOf(c, others[i])])].filter(([, p]) => p);
                for (const [h1, p1] of row) for (const [h2, p2] of row) {
                    if (h1 == h2 || (h1 != h && h2 != h) != third) continue;
                    const section = sectionOf(files.get(p1.file), p1.line);
                    if (third && before.get(p1.file) && before.get(p1.file).get(section) && before.get(p1.file).get(section).has(h2)) continue;
                    setLink(p1.file, section, h2, target(p2.file, p2.line, 'd'));
                    dprPairs++;
                }
            }
        }
    }

    // the sections of each book and hierarchy, in book order (a book's sections may run over several
    // files), and the numbered text lines of each
    const LEVEL = { cha: 3, tit: 2, sub: 1 };
    const seqs = new Map();       // "book|hier" → [{ file, pos, title, level, empty, num, to }]
    const numbered = new Map();   // "book|hier" → [{ file, pos, line, num }]
    for (const id of order) {
        const f = files.get(id);
        if (!f.hier) continue;
        const k = `${f.book}|${f.hier}`;
        if (!seqs.has(k)) { seqs.set(k, []); numbered.set(k, []); }
        for (const s of sectionsOf(f)) {
            const empty = s.title < 0 || !f.lines.slice(s.from, s.to).some(l => TEXT_TYPES.has(l.type) && l.type != 'cen');
            seqs.get(k).push({ file: id, pos: f.pos, title: s.title, level: s.title < 0 ? 4 : LEVEL[f.lines[s.title].type], empty, num: s.num, to: s.to });
        }
        f.lines.forEach((l, i) => { if (TEXT_TYPES.has(l.type) && !isNaN(numberOf(l))) numbered.get(k).push({ file: id, pos: f.pos, line: i, num: numberOf(l) }); });
    }
    const bookHas = new Set(seqs.keys());
    // the titles of each book and hierarchy, with their stems
    const titleCache = new Map();
    const titlesOf = k => {
        if (!titleCache.has(k)) titleCache.set(k, order.filter(id => `${files.get(id).book}|${files.get(id).hier}` == k)
            .flatMap(id => files.get(id).lines.map((l, i) => TITLE_TYPES.has(l.type) ? { file: id, line: i, level: LEVEL[l.type], stem: titleStem(l.roman) } : null).filter(Boolean)));
        return titleCache.get(k);
    };
    // how many titles of a hierarchy, in the whole corpus, have a stem
    const stemCounts = new Map();
    for (const id of order) {
        const f = files.get(id);
        if (!f.hier) continue;
        const m = stemCounts.get(f.hier) || stemCounts.set(f.hier, new Map()).get(f.hier);
        f.lines.forEach(l => { if (TITLE_TYPES.has(l.type)) { const s = titleStem(l.roman); if (s) m.set(s, (m.get(s) || 0) + 1); } });
    }
    const stemCount = (hier, stem) => (stemCounts.get(hier) && stemCounts.get(hier).get(stem)) || 0;
    const linkOf = (sec, o) => links.get(sec.file) && links.get(sec.file).get(sec.title) && links.get(sec.file).get(sec.title)[o];
    const before = (p, q) => p.pos < q.pos || (p.pos == q.pos && p.line < q.line);
    const fileMoves = [];   // the files matched by their names (2a)
    const missing = new Map();   // "dir: reason" → count, of the sections the numbers could not link
    const miss = (dir, reason) => { const k = `${dir}: ${reason}`; missing.set(k, (missing.get(k) || 0) + 1); };

    for (const [k, seq] of seqs) {
        const [book, h] = k.split('|');
        for (const o of HIERARCHIES) {
            if (o == h || !bookHas.has(`${book}|${o}`)) continue;
            const dir = `${h}→${o}`, other = numbered.get(`${book}|${o}`);

            // 2. paragraph numbers: the other text's first paragraph numbered from the section's
            // first number up to the next section's, between the places of the nearest linked
            // sections before and after it (DPR's, and those made here)
            const dprAfter = new Array(seq.length);   // the place of the nearest later DPR-linked section
            for (let i = seq.length - 1, next = null; i >= 0; i--) { dprAfter[i] = next; const l = linkOf(seq[i], o); if (l) next = l; }
            const dprBefore = new Array(seq.length);   // and of the nearest earlier one
            for (let i = 0, prev = null; i < seq.length; i++) { dprBefore[i] = prev; const l = linkOf(seq[i], o); if (l) prev = l; }
            // the sections of this text a passage of the other text is named after
            const names = (a, b) => { let n = 0; while (n < a.length && a[n] == b[n]) n++; return n >= Math.max(TITLE_PREFIX, 0.6 * Math.min(a.length, b.length)); };
            const stems = seq.map(x => x.title >= 0 ? titleStem(files.get(x.file).lines[x.title].roman) : '');
            const namedAfter = (fileId, line) => {
                const f = files.get(fileId), t = sectionOf(f, line), st = t >= 0 ? titleStem(f.lines[t].roman) : '';
                if (!st) return [];
                return seq.map((x, j) => j).filter(j => stems[j] && names(stems[j], st));
            };
            const rank = new Map();   // file → its place among this text's files of the book
            for (const x of seq) if (!rank.has(x.file)) rank.set(x.file, rank.size);
            let lo = null;
            seq.forEach((sec, i) => {
                const have = linkOf(sec, o);
                if (have) {
                    // a DPR place may be the start of a longer passage of the other text (the
                    // commentary of a whole sutta): the paragraph numbered in the section's range,
                    // inside that passage (before the next place along the book), is more precise
                    if (have.method == 'd' && !isNaN(sec.num)) {
                        const next = seq.slice(i + 1).find(x => x.num > sec.num);
                        const end = next ? next.num : Infinity;
                        const later = seq.slice(i + 1).map(x => linkOf(x, o)).find(l => l && before(have, l));
                        const cand = other.find(p => p.num >= sec.num && p.num < end && !before(p, have) && (!later || before(p, later)));
                        if (cand && before(have, cand)) setLink(sec.file, sec.title, o, target(cand.file, cand.line, 'r'), true);
                    }
                    lo = linkOf(sec, o);
                    return;
                }
                if (isNaN(sec.num)) { if (!sec.empty) miss(dir, 'section without a numbered paragraph'); return; }
                const next = seq.slice(i + 1).find(x => x.num > sec.num);
                const end = next ? next.num : Infinity;
                let hi = dprAfter[i], from = lo;
                if (from && hi && before(hi, from)) from = null;   // the neighbours disagree: keep the later one
                const inRange = other.filter(p => p.num >= sec.num && p.num < end && (!from || !before(p, from)) && (!hi || !before(hi, p)));
                const cand = inRange[0];
                if (!cand) { miss(dir, `no paragraph of the ${o} text numbered in its range, between its neighbours' places`); return; }
                // numbered more than once: a number going down, or the first number again after other
                // numbers of the other text
                const at0 = other.indexOf(cand);
                let run = at0;
                while (run + 1 < other.length && other[run + 1].num == cand.num) run++;
                // judged between the DPR places only: the places found by number may already be wrong
                const lo2 = dprBefore[i], hi2 = dprAfter[i] && (!lo2 || !before(dprAfter[i], lo2)) ? dprAfter[i] : null;
                const wide = other.filter(p => p.num >= sec.num && p.num < end && (!lo2 || !before(p, lo2)) && (!hi2 || !before(hi2, p)));
                const first = wide.length ? other.indexOf(wide[0]) : at0;
                let run2 = first;
                while (run2 + 1 < other.length && other[run2 + 1].num == other[first].num) run2++;
                if (inRange.some((p, j) => j && p.num < inRange[j - 1].num) || inRange.some(p => p.num == cand.num && other.indexOf(p) > run)
                    || wide.some((p, j) => j && p.num < wide[j - 1].num) || wide.some(p => p.num == other[first].num && other.indexOf(p) > run2)) { miss(dir, `the ${o} text numbers its range more than once between its neighbours' places`); return; }
                const named = namedAfter(cand.file, cand.line);
                if (named.length && named.every(j => j > i) && named.some(j => rank.get(seq[j].file) - rank.get(sec.file) <= 2)) { miss(dir, `the passage found by number is named after later sections`); return; }
                setLink(sec.file, sec.title, o, target(cand.file, cand.line, 'n'));
                lo = linkOf(sec, o);
            });

            // 2a. files: a file of this text whose sections are mostly linked into a file of the other
            // text holding few of their names, while one other file of the other text in the book holds
            // at least half of them (DPR's rows for the sattakanipāta of the Aṅguttara are a whole vagga
            // off): each of its sections goes to the one section of its name in that file. Only names
            // found once in the book count, in each of the two texts (the Paṭṭhāna repeats hetupaccayo,
            // adhipatipaccayo, … from volume to volume), and the match must hold the other way too (that
            // file's names are found most in this one). A file with no link at all is matched the same
            // way. Its sections whose name is not in that file and still linked into the first one lose
            // their link
            const sectionAt = t => seq.find(x => x.file == t.file && x.title == t.line);
            const prefix = (x, y) => x.length >= TITLE_PREFIX && y.length >= TITLE_PREFIX && (x.startsWith(y) || y.startsWith(x));
            const alike = (x, y) => x == y || prefix(x, y);
            const byFile = k => {
                const m = new Map();
                for (const t of titlesOf(k)) if (t.stem) (m.get(t.file) || m.set(t.file, []).get(t.file)).push(t);
                return m;
            };
            const titlesByFile = byFile(`${book}|${o}`), ownByFile = byFile(`${book}|${h}`);
            // the titles of a file whose name is found only once in its book, and the one title of such a
            // name in a file of the other text, found only once in that book too
            const ownAll = [].concat(...ownByFile.values()), otherAll = [].concat(...titlesByFile.values());
            const bookOf = file => ownByFile.has(file) ? ownAll : otherAll;
            const once = t => bookOf(t.file).filter(r => alike(r.stem, t.stem)).length == 1;
            const single = list => list.filter(once);
            const one = (list, s) => { const t = (list || []).filter(t => alike(t.stem, s.stem)); return t.length == 1 && once(t[0]) ? t[0] : null; };
            const shared = (a, b) => single(a).filter(s => one(b, s)).length;
            for (const [fileId, own] of ownByFile) {
                const secs = single(own);
                if (secs.length < FILE_MIN) continue;
                const into = new Map();
                for (const s of secs) { const l = linkOf(sectionAt(s), o); if (l) into.set(l.file, (into.get(l.file) || 0) + 1); }
                const g = [...into].sort((a, b) => b[1] - a[1])[0];
                if (g && shared(own, titlesByFile.get(g[0])) * 4 >= secs.length) continue;
                const best = [...titlesByFile].map(([f, list]) => [f, shared(own, list)]).sort((a, b) => b[1] - a[1]);
                if (!best.length || best[0][1] * 2 < secs.length || (best[1] && best[1][1] == best[0][1]) || (g && best[0][0] == g[0])) continue;
                // and the other way: that file's names are found most in this one
                const back = [...ownByFile].map(([f, list]) => [f, shared(titlesByFile.get(best[0][0]), list)]).sort((a, b) => b[1] - a[1]);
                if (back[0][0] != fileId || (back[1] && back[1][1] == back[0][1])) continue;
                for (const s of secs) { const t = one(titlesByFile.get(best[0][0]), s); if (t) setLink(fileId, s.line, o, target(t.file, t.line, 't'), true); }
                // a section of this file still linked into the file of few names (its name is not in the
                // other: spelt otherwise, or commented with another sutta) loses that link and is placed
                // like the sections without one
                if (g) for (const x of seq) if (x.file == fileId && linkOf(x, o) && linkOf(x, o).file == g[0]) delete links.get(fileId).get(x.title)[o];
                fileMoves.push(`${dir} ${fileId}: ${g ? g[0] : 'no link'} → ${best[0][0]} (${best[0][1]} of ${secs.length} names)`);
            }

            // 2b. titles: a section whose linked place is in a section of another name moves to the
            // one section of its name among the nearby sections of the other text
            const taken = new Map();   // "file|title line" of the other text → stems of the sections placed there
            for (const sec of seq) {
                const have = linkOf(sec, o);
                if (!have || sec.title < 0) continue;
                const key = `${have.file}|${sectionOf(files.get(have.file), have.line)}`;
                (taken.get(key) || taken.set(key, new Set()).get(key)).add(titleStem(files.get(sec.file).lines[sec.title].roman));
            }
            let prev = null, next = null;   // the places of the nearest earlier and later sections with a link
            const byTitle = sec => {
                const have = linkOf(sec, o), stem = sec.title >= 0 ? titleStem(files.get(sec.file).lines[sec.title].roman) : '';
                if (!stem) return;
                const ts = titlesOf(`${book}|${o}`);
                // the only section of its name anywhere in the book of the other text, when this text's
                // book also has only this one: DPR's rows are sometimes a whole vagga off (the
                // sattakanipāta of the Aṅguttara), out of reach of the nearby sections, or leave a vagga out
                // (names that repeat elsewhere in the corpus, as paccanīyānulomaṃ in every volume of the
                // Paṭṭhāna, are left alone), and not before the place of the section before: a name found
                // once in each hierarchy may still be another passage (the paccanīyānulomaṃ of the
                // uppannattika and the ṭīkā's of the kusalattika), nor after the place of the section after
                const unique = () => {
                    const all = ts.filter(t => t.stem == stem);
                    if (all.length != 1 || stemCount(h, stem) != 1 || stemCount(o, stem) != 1 || (taken.get(`${all[0].file}|${all[0].line}`) || new Set()).has(stem)) return null;
                    const p = target(all[0].file, all[0].line);
                    return (prev && before(p, prev)) || (next && before(next, p)) ? null : all[0];
                };
                if (!have) { const u = unique(); if (u) setLink(sec.file, sec.title, o, target(u.file, u.line, 't')); return; }
                const tf = files.get(have.file), tSec = sectionOf(tf, have.line);
                if (tSec >= 0 && titleStem(tf.lines[tSec].roman) == stem) return;
                const at = ts.findIndex(t => t.file == have.file && t.line == tSec);
                if (at < 0) return;
                // a section that may be tried: in the place's file, no higher title in between, not the
                // place of another section of this name
                const reach = j => {
                    const t = ts[j];
                    if (t.file != have.file || (taken.get(`${t.file}|${t.line}`) || new Set()).has(stem)) return false;
                    for (let k = Math.min(j, at) + 1; k < Math.max(j, at); k++) if (ts[k].level > t.level) return false;
                    return !(j > at ? false : ts[at].level > t.level);
                };
                const window = (a, b) => ts.slice(a, b).map((t, j) => ({ ...t, j: a + j }));
                const near = window(Math.max(0, at - TITLE_WINDOW), at + TITLE_WINDOW + 1).filter(t => t.stem == stem && reach(t.j));
                if (near.length == 1) { setLink(sec.file, sec.title, o, target(near[0].file, near[0].line, 't'), true); return; }
                // failing an equal name, one that begins the other (vinītavatthu, vinītavatthuuddānagāthā),
                // only further on inside the passage the place starts
                const ahead = window(at + 1, at + TITLE_WINDOW + 1).filter(t => prefix(t.stem, stem) && reach(t.j));
                if (!near.length && ahead.length == 1) { setLink(sec.file, sec.title, o, target(ahead[0].file, ahead[0].line, 't'), true); return; }
                // failing both, the only section of its name in the book, unless the place's name and this
                // one begin alike (sikkhāpadasuttavaṇṇanā for sikkhāpadasuttādivaṇṇanā, whose own name is
                // in another vagga)
                const st = tSec >= 0 ? titleStem(tf.lines[tSec].roman) : '';
                const u = !near.length && !(st && prefix(st, stem)) && unique();
                if (u) setLink(sec.file, sec.title, o, target(u.file, u.line, 't'), true);
            };
            seq.forEach((sec, i) => {
                const j = seq.findIndex((x, k) => k > i && linkOf(x, o));
                next = j < 0 ? null : linkOf(seq[j], o);
                byTitle(sec);
                if (linkOf(sec, o)) prev = linkOf(sec, o);
            });

            // 3. a section without text of its own starts where the next one starts
            for (let i = seq.length - 2; i >= 0; i--) {
                const next = linkOf(seq[i + 1], o);
                if (seq[i].empty && !linkOf(seq[i], o) && next) setLink(seq[i].file, seq[i].title, o, { ...next });
            }

            // 4. any other: the place of its enclosing section, or else of the nearest earlier section
            const enclosing = [];   // enclosing[level] = the latest section of that level
            let previous = null;
            for (const sec of seq) {
                if (!linkOf(sec, o)) {
                    const up = enclosing.slice(sec.level + 1).reverse().find(x => x && linkOf(x, o));
                    const from = up ? linkOf(up, o) : previous;
                    if (from) setLink(sec.file, sec.title, o, { ...from, method: 'e' });
                }
                enclosing[sec.level] = sec;
                enclosing.length = sec.level + 1;
                if (linkOf(sec, o)) previous = linkOf(sec, o);
            }
        }
    }

    // output, in the reader's numbering (1-based lines, sections by their title line)
    const out = {};
    for (const id of order) {
        if (!links.has(id)) continue;
        const secs = [...links.get(id)].sort((a, b) => a[0] - b[0]);
        out[id] = Object.fromEntries(secs.map(([title, hs]) => [title + 1,
            Object.fromEntries(Object.entries(hs).sort().map(([h, t]) => [h, [t.file, t.line + 1, t.method]]))]));
    }
    fs.mkdirSync(path.dirname(OUT), { recursive: true });
    fs.writeFileSync(OUT, JSON.stringify({
        source: { project: 'Digital Pali Reader (github.com/digitalpalireader/digitalpalireader)', licence: 'CC BY-NC-SA 4.0',
            commit: dpr.commit, tables: dpr.tableFiles },
        methods: { d: 'Digital Pali Reader table', r: 'Digital Pali Reader table, refined by paragraph numbers', n: 'paragraph numbers', t: 'section of the same name nearby', e: 'place of the enclosing or nearest earlier section (no passage of its own)' },
        files: out,
    }));

    // report
    const items = [...dpr.places.values()];
    const count = (list, f) => list.reduce((m, x) => m.set(f(x), (m.get(f(x)) || 0) + 1), new Map());
    console.log(`DPR commit ${dpr.commit || '?'}`);
    for (const h of HIERARCHIES) console.log(`  ${dpr.tableFiles[HIERARCHIES.indexOf(h)]}: ${dpr.tables[h].rows.size} rows, ${dpr.tables[h].duplicates.length} keys repeated with another value`);
    console.log(`  coordinates: ${items.length}, placed ${items.filter(it => it.place).length} (by order among equal openings: ${items.filter(it => it.byOrder).length})`);
    for (const [r, n] of count(items.filter(it => !it.place), it => it.error)) console.log(`    not placed, ${r}: ${n}`);
    console.log('sections with a link, by direction (d = DPR, r = DPR refined by number, n = paragraph numbers, t = same name nearby, e = enclosing section):');
    const final = new Map();   // dir → { total, d, n, e }
    for (const [k, seq] of seqs) {
        const [book, h] = k.split('|');
        for (const o of HIERARCHIES) {
            if (o == h || !bookHas.has(`${book}|${o}`)) continue;
            const c = final.get(`${h}→${o}`) || final.set(`${h}→${o}`, { total: 0, d: 0, r: 0, n: 0, t: 0, e: 0 }).get(`${h}→${o}`);
            for (const sec of seq) { c.total++; const l = linkOf(sec, o); if (l) c[l.method]++; }
        }
    }
    for (const dir of [...final.keys()].sort()) {
        const c = final.get(dir), linked = c.d + c.r + c.n + c.t + c.e;
        console.log(`  ${dir}: ${c.total} sections in books that have the other text; linked ${linked} (${(100 * linked / c.total).toFixed(1)} %): d ${c.d}, r ${c.r}, n ${c.n}, t ${c.t}, e ${c.e}; without a link ${c.total - linked}`);
        for (const [k2, n] of [...missing].filter(([k2]) => k2.startsWith(dir + ':')).sort((a, b) => b[1] - a[1])) console.log(`      not linked by the numbers, ${k2.slice(dir.length + 2)}: ${n}`);
    }
    for (const m of fileMoves) console.log(`  linked by the names of another file: ${m}`);
    console.log(`→ ${path.relative(process.cwd(), OUT)} (${Object.keys(out).length} files)`);
}

if (process.argv[1] && path.resolve(process.argv[1]) == path.resolve(new URL(import.meta.url).pathname)) main();
