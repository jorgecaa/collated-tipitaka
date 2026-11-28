// The Digital Pali Reader's correspondence tables between mūla, aṭṭhakathā and ṭīkā
// (_dprhtml/js/relmul.js, relatt.js, reltik.js), placed in the app's texts.
//
// A DPR table says, for a section of one hierarchy, which sections of the other two go with it:
//   relm['d^0^0^0^0^0^1'] = 'd^0^2^0^0^1^0#d^0^3^0^1^0^0'     (mūla → aṭṭhakathā # ṭīkā)
// A coordinate is [nikāya, book, h0, h1, h2, h3, h4]: the book is the file
// tipitaka/my/<nikāya><book + 1><m|a|t>.xml, and the five indices go down its <h0>…<h4> headings.
// "*" stands for a coarser level and is read as 0, as DPR itself does (the first child starts
// where its parent starts).
//
// Each coordinate is placed by the opening of its section (its first paragraph, joined to the next
// ones when short), looked up in the app's text lines. The app book of each DPR book is the tree
// node holding the lines its sections match only once; among equal openings in that book, the one
// with the section's paragraph number, else the first after the section placed before (at its very
// place only when it is the same section at another level).

import fs from 'fs';
import path from 'path';
import { execSync } from 'child_process';
import { HIERARCHIES, TEXT_TYPES, letters, numberOf } from './corpus.mjs';

const TABLES = { m: 'relmul', a: 'relatt', t: 'reltik' };   // the table keyed by each hierarchy
const KEY_CHARS = 32;     // letters of an opening compared
const MIN_CHARS = 12;     // a shorter opening says too little to be placed

const key = text => letters(text).slice(0, KEY_CHARS);

function readTable(dpr, hier) {
    const src = fs.readFileSync(path.join(dpr, '_dprhtml', 'js', `${TABLES[hier]}.js`), 'utf8');
    const rows = new Map(), duplicates = [];
    for (const [, k, v] of src.matchAll(/\['([^']+)'\]\s*=\s*'([^']*)'/g)) {
        if (rows.has(k) && rows.get(k) != v) duplicates.push({ key: k, kept: v, dropped: rows.get(k) });
        rows.set(k, v);   // the last one wins, as in DPR
    }
    return { rows, duplicates };
}

// DPR paragraph → Roman text without its markup: [NN] type, ^b^…^eb^ bold, ^a^…^ea^ page
// marks, {…} notes
const dprText = para => para.replace(/^\s*\[\d+\]/, '').replace(/\^a\^.*?\^ea\^/g, ' ')
    .replace(/\{[^}]*\}/g, ' ').replace(/\^e?b\^/g, '');

// the tree of <h0>…<h4> of a DPR book, each node with the index of its first paragraph
function readBook(dpr, books, nikaya, book, hier) {
    const id = `${nikaya}^${book}^${hier}`;
    if (books.has(id)) return books.get(id);
    const file = path.join(dpr, 'tipitaka', 'my', `${nikaya}${+book + 1}${hier}.xml`);
    if (!fs.existsSync(file)) { books.set(id, null); return null; }
    const roots = [], stack = [], paras = [], nums = [];
    const re = /<(\/?)h([0-4])>|<p>([\s\S]*?)<\/p>|<h([0-4])n>([\s\S]*?)<\/h\d+n>/g;
    for (const [, close, level, para, tlevel, title] of fs.readFileSync(file, 'utf8').matchAll(re)) {
        if (title !== undefined) {
            if (stack[+tlevel]) stack[+tlevel].title = title.trim();
        } else if (para !== undefined) {
            for (const node of stack) if (node && node.first === undefined) node.first = paras.length;
            paras.push(dprText(para));
            nums.push((para.match(/^\s*(?:\[\d+\])?\s*(\d+)(?:-\d+)?\^b\^/) || [])[1] || '');
        } else if (!close) {
            const node = { children: [], first: undefined, title: '' };
            const parent = +level ? stack[+level - 1] : null;
            if (+level && !parent) throw new Error(`${file}: <h${level}> outside an <h${level - 1}>`);
            (parent ? parent.children : roots).push(node);
            stack[+level] = node;
            stack.length = +level + 1;
        }
    }
    const result = { file: path.basename(file), roots, paras, nums };
    books.set(id, result);
    return result;
}

// the opening of a coordinate's section, or the reason it has none
function sectionOf(dpr, books, coord, hier) {
    const [nikaya, book, ...indices] = coord.split('^');
    const bk = readBook(dpr, books, nikaya, book, hier);
    if (!bk) return { error: 'no DPR book file' };
    let nodes = bk.roots, node = null;
    const down = [];   // the nodes gone down through, and whether by "*"
    for (const x of indices) {
        node = nodes[x == '*' ? 0 : +x];
        if (!node) return { error: 'no such section in the DPR book' };
        down.push({ node, star: x == '*' });
        nodes = node.children;
    }
    // a first child reached by "*" may be a heading with no text of its own (paccayacatukkaṃ right
    // above hetupaccayo): the section then starts where the nearest such parent's text starts
    for (let j = down.length - 1; node.first === undefined && j > 0 && down[j].star; j--) node = down[j - 1].node;
    if (node.first === undefined) return { error: 'section without paragraphs' };
    let text = '';
    for (let i = node.first; i < bk.paras.length && key(text).length < KEY_CHARS; i++) text += ' ' + bk.paras[i];
    return { book: `${nikaya}^${book}^${hier}`, dprFile: bk.file, text, num: bk.nums[node.first], title: node.title };
}

// the app's text lines keyed by their opening (joined to the next text lines when short)
function indexCorpus(corpus) {
    const index = new Map();   // key → [[fileId, line], …]
    for (const id of corpus.order) {
        const f = corpus.files.get(id);
        const text = f.lines.map((l, i) => [i, l]).filter(([, l]) => TEXT_TYPES.has(l.type)).map(([i, l]) => [i, letters(l.roman)]);
        text.forEach(([line], j) => {
            let k = '';
            for (let i = j; i < text.length && k.length < KEY_CHARS; i++) k = (k + text[i][1]).slice(0, KEY_CHARS);
            if (k.length < MIN_CHARS) return;
            if (!index.has(k)) index.set(k, []);
            index.get(k).push([id, line]);
        });
    }
    return index;
}

// returns { tables, places: Map("coord|hier" → item), commit }: an item has its place
// { file, line } (0-based line of the section's first paragraph) or the reason it has none
export function placeDpr(dpr, corpus) {
    const tables = Object.fromEntries(HIERARCHIES.map(h => [h, readTable(dpr, h)]));
    const index = indexCorpus(corpus);
    const books = new Map();

    const items = new Map();
    const add = (coord, hier) => {
        if (!coord || items.has(`${coord}|${hier}`)) return;
        const it = { coord, hier, ...sectionOf(dpr, books, coord, hier) };
        if (!it.error) {
            const k = key(it.text);
            if (k.length < MIN_CHARS) it.error = 'opening too short to be placed';
            else {
                // in a file of the same hierarchy; failing that, in a file outside the three (the
                // tree's anya texts, as the Visuddhimagga, which DPR also relates)
                const all = index.get(k) || [];
                const same = all.filter(([f]) => corpus.files.get(f).hier == hier);
                it.candidates = same.length ? same : all.filter(([f]) => !corpus.files.get(f).hier);
            }
            if (!it.error && !it.candidates.length) it.error = 'opening not found in the app texts';
        }
        items.set(`${coord}|${hier}`, it);
    };
    for (const h of HIERARCHIES) {
        const others = HIERARCHIES.filter(x => x != h);
        for (const [k, v] of tables[h].rows) { add(k, h); v.split('#').forEach((c, i) => add(c, others[i])); }
    }

    // the app book of each DPR book: tree nodes found by the sections matched only once (a node
    // found once is a chance match when the book has others found more often)
    const votes = new Map();
    for (const it of items.values()) {
        if (it.error || it.candidates.length != 1) continue;
        if (!votes.has(it.book)) votes.set(it.book, new Map());
        const v = votes.get(it.book), b = corpus.files.get(it.candidates[0][0]).book;
        v.set(b, (v.get(b) || 0) + 1);
    }
    const bookOf = new Map([...votes].map(([b, v]) => {
        const most = Math.max(...v.values());
        return [b, new Set([...v].filter(([, n]) => n > 1 || most == 1).map(([g]) => g))];
    }));
    // a DPR book none of whose sections is found only once (a volume of the Paṭṭhāna, whose openings
    // repeat) is the tree node all its sections are found in, when there is one
    const unvoted = new Map();
    for (const it of items.values()) {
        if (it.error || bookOf.has(it.book)) continue;
        const s = unvoted.get(it.book) || unvoted.set(it.book, new Set()).get(it.book);
        for (const [f] of it.candidates) s.add(corpus.files.get(f).book);
    }
    for (const [b, s] of unvoted) if (s.size == 1) bookOf.set(b, s);

    const seq = coord => coord.split('^').slice(2).map(x => x == '*' ? 0 : +x);
    const cmp = (a, b) => { const x = seq(a.coord), y = seq(b.coord); for (let i = 0; i < 5; i++) if (x[i] != y[i]) return x[i] - y[i]; return 0; };
    const byBook = new Map();
    for (const it of items.values()) if (!it.error) (byBook.get(it.book) || byBook.set(it.book, []).get(it.book)).push(it);
    const pos = ([f, l]) => [corpus.files.get(f).pos, l];
    const notBefore = (c, last) => !last || pos(c)[0] > last[0] || (pos(c)[0] == last[0] && pos(c)[1] >= last[1]);
    for (const [book, list] of byBook) {
        const groups = bookOf.get(book) || new Set();
        list.sort(cmp);
        let last = null, lastSeq = '';
        for (const it of list) {
            const inBook = it.candidates.filter(([f]) => groups.has(corpus.files.get(f).book));
            if (!inBook.length) { it.error = 'found only outside the app book of its DPR book'; continue; }
            const sameNumber = inBook.filter(([f, l]) => it.num && numberOf(corpus.files.get(f).lines[l]) == +it.num);
            const pool = sameNumber.length ? sameNumber : inBook;
            // a section starts where the previous one starts only when it is the same section read at
            // another level (d^0^4^0 and d^0^4^*); a sibling's equal opening further on is its own
            const same = seq(it.coord).join() == lastSeq;
            const pick = pool.length == 1 ? pool[0]
                : (!same && pool.find(c => notBefore(c, last) && (!last || pos(c)[0] != last[0] || pos(c)[1] != last[1]))) || pool.find(c => notBefore(c, last));
            if (!pick) { it.error = 'several equal openings, none after the previous section'; continue; }
            it.place = { file: pick[0], line: pick[1] };
            it.byOrder = pool.length > 1;
            last = pos(pick);
            lastSeq = seq(it.coord).join();
        }
    }

    let commit = '';
    try { commit = execSync('git rev-parse HEAD', { cwd: dpr }).toString().trim(); } catch (e) { /* not a git copy */ }
    return { tables, places: items, commit, tableFiles: Object.values(TABLES).map(t => `_dprhtml/js/${t}.js`) };
}
