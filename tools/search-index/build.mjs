// Builds the search index, server-data/db/search.db, from the texts (public/text/<fileId>.txt).
//
//   node tools/search-index/build.mjs [--out server-data/db/search.db]
//
// The words are counted with the reader's own tokenizer (scripts/search-tokenizer.js), so that
// the offsets the server answers are the ones the highlight finds; their Roman form is made with
// the reader's TextProcessor. The index is written to a temporary file, checked, and only then
// renamed into place; the server opens the new file by itself (server/backend). See
// docs/search/DESIGN.md.
//
// Tables:
//   info(key, value)                       build, texts, tokenizer, counts
//   forms(id, form, fold, sinh, freq)      the distinct words, ordered by their Roman form (bytes)
//   files(id, file, tokens, lines, paras)  in book order; tokens: the form of each offset (varint
//                                          id + 1, 0 for an empty word); lines: the first offset of
//                                          each line (varint deltas), line 1 first; paras: the VRI
//                                          paragraph number of each line ("12", "12-15"; the line's
//                                          own, else that of the last numbered line before it; ""
//                                          before the first), one per line, joined by newlines;
//                                          units: the headings of the file that the reader's tree
//                                          shows (scripts/tree-units.js: down to the suttas, not their
//                                          parts), JSON [[line, title id, number, parent]…] in text
//                                          order, parent the position of the one it is under (-1)
//   postings(form, data)                   where each form is: (file delta, count, offset deltas)…,
//                                          all varints
//   readings(id, file, first, last, line, wit, text)
//                                          the readings of the other editions (the apparatus as the
//                                          reader publishes it, public-apparatus.mjs): one row per
//                                          note and distinct reading, in book order; first..last: the
//                                          offsets of the base words it replaces; wit: the editions
//                                          that print it (bits of WITNESSES); text: its words (Sinhala)
//   rpostings(form, data)                  where each form is in the readings: (reading id delta,
//                                          index of the word in the reading)…, varints
//
// forms.freq counts the base text, forms.rfreq the readings; a form only in the readings has an
// empty row in postings.

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { DatabaseSync } from 'node:sqlite';
import { TextProcessor } from '../../scripts/pali-script.js';
import { searchTokens, tokenizerFilterRegex, tokenizerSplitRegex } from '../../scripts/search-tokenizer.js';
import { publicApparatus } from '../collation-import/public-apparatus.mjs';
import { treeHeadings } from '../../scripts/tree-units.js';

const TOKENIZER_VERSION = '1';
// the editions of the readings, as bits; the server and the reader use the same ones
export const WITNESSES = { Ce: 1, Ee: 2, Se: 4, Ms: 8, Ke: 16 };
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const args = process.argv.slice(2);
const outArg = args.indexOf('--out');
const outPath = path.resolve(root, outArg >= 0 ? args[outArg + 1] : 'server-data/db/search.db');
const textDir = path.join(root, 'public/text');
const treePath = path.join(root, 'public/json/full-tree.json');
const apparatusDir = path.join(root, 'public/apparatus');
const titleIndexPath = path.join(root, 'data/title-search-index.json');

// the heading entries of each file in the order of the text, as the tree takes them
// (PitakaTree.getHeadings): [id, name, type, parents, file, line]
function headingsByFile() {
    const byFile = new Map();
    for (const entry of JSON.parse(fs.readFileSync(titleIndexPath, 'utf8'))) {
        if (!['cha', 'tit', 'sub'].includes(entry[2])) continue;
        if (!byFile.has(entry[4])) byFile.set(entry[4], []);
        byFile.get(entry[4]).push(entry);
    }
    return byFile;
}

// the headings of a file that the tree shows, with the number the tree puts before them
// (PitakaTree.createHeadingsSubtree) and the one each is under: [[line, id, number, parent]…]
function treeUnits(fileId, entries, lines) {
    const kept = treeHeadings(fileId, entries || [], lines);
    const position = new Map();
    return kept.map((entry, i) => {
        const parts = (lines[entry[5] - 1] || '').split(':');
        const number = parts.length > 2 && ['cha', 'tit', 'sub'].includes(parts[0]) ? parts[1] : '';
        const parentId = entry[3][entry[3].length - 1];
        position.set(entry[0], i);
        return [Number(entry[5]), entry[0], number, position.has(parentId) ? position.get(parentId) : -1];
    });
}

// the Roman form of a Sinhala word: lower case, NFC, without the zero-width joiners that some
// conjuncts carry in Sinhala
export const romanForm = sinh => TextProcessor.basicConvert(sinh, 'ro').replace(/[‌‍]/g, '').normalize('NFC').toLowerCase();
// without diacritics: ā→a, ṃ→m, ñ→n, ṭ→t…
export const foldForm = form => form.normalize('NFD').replace(/[̀-ͯ]/g, '');

// the files in the order of the reader's tree (the same walk as PitakaTree.createSubtree); the
// files the tree does not have go after, by name
function bookOrder(files) {
    const tree = JSON.parse(fs.readFileSync(treePath, 'utf8'));
    const order = new Map();
    const walk = (nodes, attrs, leaf) => nodes.forEach(n => {
        if (n.c) attrs.forEach(attr => n[attr] && walk(n.c, attrs, attr));
        else if (leaf && n['f' + leaf] && !order.has(n['f' + leaf])) order.set(n['f' + leaf], order.size);
    });
    walk(tree, ['m'], '');
    walk(tree, ['a'], '');
    walk(tree, ['t', 'ta'], '');
    if (tree.length > 3) walk(tree[3].c, ['e'], '');
    const natural = new Intl.Collator('en', { numeric: true });
    return files.slice().sort((a, b) => {
        const pa = order.has(a) ? order.get(a) : Infinity, pb = order.has(b) ? order.get(b) : Infinity;
        return pa != pb ? pa - pb : natural.compare(a, b);
    });
}

// the words of a file with the line (1-based, as the reader numbers them) where each one is
function tokensWithLines(text) {
    const parts = text.replace(tokenizerFilterRegex, '').split(/([-…§\s\r\n]+)/);
    const words = [], lines = [];
    let line = 1;
    for (let i = 0; i < parts.length; i += 2) {
        words.push(parts[i]);
        lines.push(line);
        if (i + 1 < parts.length) line += (parts[i + 1].match(/\n/g) || []).length;
    }
    return { words, lines, lineCount: text.split(/\r?\n/).length };
}

// the token (offset) of each character of a text, -1 for the characters the tokenizer drops or
// splits at: the same steps as searchTokens, keeping the places
function tokenOfChars(text) {
    const dropped = new Uint8Array(text.length);
    for (const m of text.matchAll(tokenizerFilterRegex)) dropped.fill(1, m.index, m.index + m[0].length);
    const tok = new Int32Array(text.length).fill(-1);
    const separator = new RegExp(`^${tokenizerSplitRegex.source.replace(/\+$/, '')}$`);
    let t = 0, inSeparator = false;
    for (let i = 0; i < text.length; i++) {
        if (dropped[i]) continue;
        if (separator.test(text[i])) {
            if (!inSeparator) { t++; inSeparator = true; }
        } else {
            inSeparator = false;
            tok[i] = t;
        }
    }
    return { tok, count: t + 1 };
}

// the words of a reading as printed (Roman): lower case, the PTS's circumflex vowels as long ones,
// its elision apostrophe dropped (as the tokenizer drops it in the base text), split at spaces,
// hyphens and ellipses
const circumflex = { 'â': 'ā', 'î': 'ī', 'û': 'ū', 'ê': 'e', 'ô': 'o' };
function readingWords(reading) {
    return reading.normalize('NFC').toLowerCase().replace(/ṁ/g, 'ṃ').replace(/[âîûêô]/g, c => circumflex[c])
        .replace(/[^\p{L}\p{M}\s…-]/gu, '').split(/[\s…-]+/).filter(Boolean);
}

// The readings of a file's apparatus, attached to the offsets of the base words of their note.
// An apparatus entry names its last base word by its number among the words of its line (the
// runs of Sinhala letters outside the notes, as FileDisplay.addApparatus counts them) and how
// many words it covers; the offsets are those of the tokens those words are in.
function fileReadings(text, apparatus) {
    const { tok, count } = tokenOfChars(text);
    if (count != searchTokens(text).length) throw new Error('the places of the words do not give the tokenizer\'s words');
    const lineStart = [0];
    for (let i = 0; i < text.length; i++) if (text[i] == '\n') lineStart.push(i + 1);
    const out = [];
    let unplaced = 0;
    for (const [line, entries] of Object.entries(publicApparatus(apparatus))) {
        const from = lineStart[line - 1], to = line < lineStart.length ? lineStart[line] : text.length;
        const segment = text.slice(from, to);
        const inNote = new Uint8Array(segment.length);
        for (const m of segment.matchAll(/<n>.+?<\/n>/g)) inNote.fill(1, m.index, m.index + m[0].length);
        const words = [];
        for (const m of segment.matchAll(/[ം-ෟ]+/g)) if (!inNote[m.index]) words.push(from + m.index);
        for (const [k, len, , , , readings] of entries) {
            if (words[k] === undefined) { unplaced++; continue; }
            const first = tok[words[Math.max(0, k - len + 1)]], last = tok[words[k]];
            if (first < 0 || last < first) { unplaced++; continue; }
            const byText = new Map();
            for (const [witness, reading] of readings) {
                const bit = WITNESSES[witness.split('-')[0]];
                const ws = reading ? readingWords(reading) : [];
                if (!bit || !ws.length) continue;    // an omission, or an edition not searched
                const key = ws.join(' ');
                byText.set(key, (byText.get(key) || 0) | bit);
            }
            byText.forEach((wit, key) => out.push({ first, last, line: Number(line), wit, words: key.split(' ') }));
        }
    }
    out.sort((a, b) => a.first - b.first || a.last - b.last);
    return { readings: out, unplaced };
}

class Varints {
    constructor() { this.bytes = []; }
    push(n) {
        while (n >= 0x80) { this.bytes.push((n & 0x7f) | 0x80); n = Math.floor(n / 128); }
        this.bytes.push(n);
    }
    buffer() { return Buffer.from(this.bytes); }
}

function build() {
    const started = Date.now();
    const files = bookOrder(fs.readdirSync(textDir).filter(f => f.endsWith('.txt')).map(f => f.slice(0, -4)));
    const headings = headingsByFile();

    // first pass: the words of every file, and the distinct forms
    const fileData = [];
    const formIndex = new Map(); // Sinhala word → its number in the order of first appearance
    const sinhForms = [];
    const formOf = sinh => {
        let id = formIndex.get(sinh);
        if (id === undefined) { id = sinhForms.length; formIndex.set(sinh, id); sinhForms.push(sinh); }
        return id;
    };
    const withApparatus = new Set(JSON.parse(fs.readFileSync(path.join(root, 'public/json/apparatus-files.json'), 'utf8')));
    const allReadings = [];   // in book order
    let tokenCount = 0, unplaced = 0;
    for (const file of files) {
        const text = fs.readFileSync(path.join(textDir, file + '.txt'), 'utf8');
        const { words, lines, lineCount } = tokensWithLines(text);
        const expected = searchTokens(text).length;
        if (words.length != expected) throw new Error(`${file}: ${words.length} words with lines, ${expected} by the tokenizer`);
        const ids = new Int32Array(words.length);
        words.forEach((w, i) => {
            if (!w) { ids[i] = -1; return; }
            ids[i] = formOf(w);
            tokenCount++;
        });
        if (withApparatus.has(file)) {
            const apparatus = JSON.parse(fs.readFileSync(path.join(apparatusDir, file + '.json'), 'utf8'));
            const found = fileReadings(text, apparatus);
            unplaced += found.unplaced;
            found.readings.forEach(r => {
                r.file = fileData.length;
                r.ids = r.words.map(w => formOf(TextProcessor.convertFromMixed(w)));
                allReadings.push(r);
            });
        }
        // the first offset of each line
        const lineStarts = new Int32Array(lineCount);
        let next = 0;
        for (let l = 1; l <= lineCount; l++) {
            while (next < lines.length && lines[next] < l) next++;
            lineStarts[l - 1] = next;
        }
        // the paragraph of each line: the number after its type ("bod:12:"), carried to the lines
        // after it that have none
        let para = '';
        const paras = text.split(/\r?\n/).map(lineText => {
            const m = /^[a-z]+:(\d+(?:-\d+)?):/.exec(lineText);
            if (m) para = m[1];
            return para;
        });
        const units = treeUnits(file, headings.get(file), text.split(/\r?\n/));
        fileData.push({ file, ids, lineStarts, paras, units });
    }

    // the forms ordered by their Roman form, as bytes (the order of Go's strings), then by Sinhala
    const forms = sinhForms.map((sinh, first) => {
        const form = romanForm(sinh);
        return { sinh, form, fold: foldForm(form), key: Buffer.from(form + '\u0000' + sinh), first, freq: 0 };
    });
    forms.sort((a, b) => Buffer.compare(a.key, b.key));
    const idOf = new Int32Array(forms.length);
    forms.forEach((f, id) => { idOf[f.first] = id; });

    // second pass: the positions of each form, gathered by form (file and offset arrays)
    const counts = new Int32Array(forms.length);
    fileData.forEach(({ ids }) => ids.forEach(id => { if (id >= 0) counts[idOf[id]]++; }));
    // the readings of each form: [reading id, word index]…
    const inReadings = Array.from({ length: forms.length }, () => null);
    allReadings.forEach((r, rid) => r.ids.forEach((id, j) => {
        const f = idOf[id];
        (inReadings[f] ||= []).push(rid, j);
        forms[f].rfreq = (forms[f].rfreq || 0) + 1;
    }));
    const starts = new Int32Array(forms.length + 1);
    for (let i = 0; i < forms.length; i++) { starts[i + 1] = starts[i] + counts[i]; forms[i].freq = counts[i]; }
    const posFile = new Int32Array(tokenCount), posOffset = new Int32Array(tokenCount);
    const fill = starts.slice(0, forms.length);
    fileData.forEach(({ ids }, fileId) => ids.forEach((id, offset) => {
        if (id < 0) return;
        const p = fill[idOf[id]]++;
        posFile[p] = fileId;
        posOffset[p] = offset;
    }));

    const tmpPath = outPath + '.tmp';
    fs.mkdirSync(path.dirname(outPath), { recursive: true });
    if (fs.existsSync(tmpPath)) fs.unlinkSync(tmpPath);
    const db = new DatabaseSync(tmpPath);
    db.exec(`PRAGMA journal_mode = OFF; PRAGMA synchronous = OFF; PRAGMA page_size = 8192;
        CREATE TABLE info (key TEXT PRIMARY KEY, value TEXT NOT NULL);
        CREATE TABLE forms (id INTEGER PRIMARY KEY, form TEXT NOT NULL, fold TEXT NOT NULL, sinh TEXT NOT NULL, freq INTEGER NOT NULL, rfreq INTEGER NOT NULL);
        CREATE TABLE files (id INTEGER PRIMARY KEY, file TEXT NOT NULL UNIQUE, tokens BLOB NOT NULL, lines BLOB NOT NULL, paras TEXT NOT NULL, units TEXT NOT NULL);
        CREATE TABLE postings (form INTEGER PRIMARY KEY, data BLOB NOT NULL);
        CREATE TABLE readings (id INTEGER PRIMARY KEY, file INTEGER NOT NULL, first INTEGER NOT NULL, last INTEGER NOT NULL, line INTEGER NOT NULL, wit INTEGER NOT NULL, text TEXT NOT NULL);
        CREATE TABLE rpostings (form INTEGER PRIMARY KEY, data BLOB NOT NULL);`);
    db.exec('BEGIN');
    const insForm = db.prepare('INSERT INTO forms VALUES (?, ?, ?, ?, ?, ?)');
    forms.forEach((f, id) => insForm.run(id, f.form, f.fold, f.sinh, f.freq, f.rfreq || 0));
    const insReading = db.prepare('INSERT INTO readings VALUES (?, ?, ?, ?, ?, ?, ?)');
    allReadings.forEach((r, rid) => insReading.run(rid, r.file, r.first, r.last, r.line, r.wit, r.ids.map(id => sinhForms[id]).join(' ')));
    const insRPosting = db.prepare('INSERT INTO rpostings VALUES (?, ?)');
    inReadings.forEach((list, f) => {
        if (!list) return;
        const data = new Varints();
        let prev = 0;
        for (let i = 0; i < list.length; i += 2) { data.push(list[i] - prev); data.push(list[i + 1]); prev = list[i]; }
        insRPosting.run(f, data.buffer());
    });
    const insFile = db.prepare('INSERT INTO files VALUES (?, ?, ?, ?, ?, ?)');
    fileData.forEach(({ file, ids, lineStarts, paras, units }, fileId) => {
        const tokens = new Varints();
        ids.forEach(id => tokens.push(id < 0 ? 0 : idOf[id] + 1));
        const lines = new Varints();
        lineStarts.forEach((s, i) => lines.push(s - (i ? lineStarts[i - 1] : 0)));
        insFile.run(fileId, file, tokens.buffer(), lines.buffer(), paras.join('\n'), JSON.stringify(units));
    });
    const insPosting = db.prepare('INSERT INTO postings VALUES (?, ?)');
    for (let id = 0; id < forms.length; id++) {
        const data = new Varints();
        let prevFile = 0;
        for (let p = starts[id]; p < starts[id + 1];) {
            const file = posFile[p];
            let end = p;
            while (end < starts[id + 1] && posFile[end] == file) end++;
            data.push(file - prevFile);
            data.push(end - p);
            let prev = 0;
            for (let q = p; q < end; q++) { data.push(posOffset[q] - prev); prev = posOffset[q]; }
            prevFile = file;
            p = end;
        }
        insPosting.run(id, data.buffer());
    }
    const lastCommit = dir => {
        try { return execFileSync('git', ['log', '-1', '--format=%H', '--', dir], { cwd: root }).toString().trim(); } catch (e) { return ''; }
    };
    const texts = lastCommit('public/text'), apparatusCommit = lastCommit('public/apparatus');
    const insInfo = db.prepare('INSERT INTO info VALUES (?, ?)');
    const build = new Date().toISOString();
    [['build', build], ['texts', texts], ['tokenizer', TOKENIZER_VERSION], ['files', String(files.length)],
        ['tokens', String(tokenCount)], ['forms', String(forms.length)], ['apparatus', apparatusCommit],
        ['readings', String(allReadings.length)], ['witnesses', JSON.stringify(WITNESSES)]].forEach(([k, v]) => insInfo.run(k, v));
    db.exec('COMMIT');
    db.close();

    check(tmpPath, files, tokenCount, forms.length, fileData, allReadings.length);
    fs.renameSync(tmpPath, outPath);
    const mb = (fs.statSync(outPath).size / 1048576).toFixed(1);
    console.log(`${outPath}: ${files.length} files, ${tokenCount} words, ${forms.length} forms, ${allReadings.length} readings (${unplaced} notes not placed), ${mb} MB, build ${build} (${((Date.now() - started) / 1000).toFixed(0)} s)`);
}

// the written file has every text, every word and every position, and a few common words are there
function check(file, files, tokenCount, formCount, fileData, readingCount) {
    const db = new DatabaseSync(file, { readOnly: true });
    const one = sql => Object.values(db.prepare(sql).get())[0];
    const fail = msg => { db.close(); throw new Error(`check failed: ${msg}`); };
    if (one('SELECT count(*) FROM files') != files.length) fail('files missing');
    if (one('SELECT count(*) FROM forms') != formCount) fail('forms missing');
    if (one('SELECT sum(freq) FROM forms') != tokenCount) fail('frequencies do not add up to the words');
    if (one('SELECT count(*) FROM postings') != formCount) fail('postings missing');
    if (one('SELECT count(*) FROM readings') != readingCount) fail('readings missing');
    if (one('SELECT sum(rfreq) FROM forms') != one("SELECT sum(length(text) - length(replace(text, ' ', '')) + 1) FROM readings")) fail('reading frequencies do not add up to their words');
    // the offsets of a file decoded from its tokens are the words of the tokenizer
    const sample = fileData[Math.floor(fileData.length / 2)];
    const row = db.prepare('SELECT tokens FROM files WHERE file = ?').get(sample.file);
    let n = 0;
    for (let i = 0; i < row.tokens.length; i++) if (!(row.tokens[i] & 0x80)) n++;
    if (n != sample.ids.length) fail(`${sample.file}: ${n} offsets, ${sample.ids.length} words`);
    for (const word of ['bhikkhu', 'dhammaṃ', 'evaṃ', 'bhagavā']) {
        if (!(one(`SELECT count(*) FROM forms WHERE form = '${word}'`) > 0)) fail(`no form ${word}`);
    }
    db.close();
}

build();
