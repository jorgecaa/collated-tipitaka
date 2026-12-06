// Build server-data/db/pali-thai.db, the Pāḷi–Thai–English Dictionary of Buddhist Terms of the
// panel's Pāḷi–Thai tab (server/palimyanmar, scripts/pali-myanmar.js), by นพพร สุวรรณพานิช
// (Noppon Suwanpanich; source http://www.nkgen.com/buddhist/buddhist.htm), from its StarDict copy
// (BuddhistTermsPiTh-2.4.2: .idx.gz, .dict or .dict.dz, entries in XDXF markup). The copy states no
// licence (asked, 2026-12): the data is not committed.
//
// Its headwords are the Buddhist terms of the Thai language, in Thai spelling, which writes many
// Pāḷi words otherwise than the Pāḷi of the Thai script: it brings back Sanskrit letters (กุศล,
// kusala), marks a closed syllable (ธัมม, dhamma) or a silent letter (จิตต์, citta), ends a short a
// with ะ (กุละ, kula). Each entry is keyed by the Roman form of the lemmas of DPD (dpd-card.db) whose
// Thai-script Pāḷi (the reader's converter) is the headword once both are folded (fold below), with
// the key spelt alike (long vowels as short, retroflex as dental, ṅ as ṃ) that the server falls
// back on. A headword no lemma answers has no key (in 2026-12, 1,324 of 3,169: terms of Thai
// Buddhist life, นิมนต์, and Pāḷi words in their Sanskrit spelling, กรรม for kamma): read from the
// Thai, its Roman form would have a vowel in each cluster (กรรม, kararama), which Thai spelling
// does not mark, and answer no word.
//
// Usage: node tools/pali-thai/build.mjs PATH/TO/BuddhistTermsPiTh-2.4.2
// It writes a temporary file and renames it into place: a running server opens the new one by
// itself (server/backend).

import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { fileURLToPath } from 'url';
import { DatabaseSync } from 'node:sqlite';
import { TextProcessor, Script } from '../../scripts/pali-script.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..', '..');
const OUT = path.join(ROOT, 'server-data', 'db', 'pali-thai.db');
const CARD_DB = path.join(ROOT, 'server-data', 'db', 'dpd-card.db');
const BOOK = 'pth';
const ALIKE = { 'ā': 'a', 'ī': 'i', 'ū': 'u', 'ṭ': 't', 'ḍ': 'd', 'ṇ': 'n', 'ḷ': 'l', 'ṅ': 'ṃ' };
export const alike = word => word.replace(/[āīūṭḍṇḷṅ]/g, ch => ALIKE[ch]);

// Thai spelling and the Thai-script Pāḷi of the reader brought to one form: the Sanskrit sibilants
// as s (ศ ษ → ส), ṛ as r, the silent-letter mark, the closed-syllable mark (ั), the short a (ะ), the
// Pāḷi virama (ฺ), the shortener (็) and the tone marks left out, the niggahīta as ṅ
export const fold = thai => thai.replace(/[ศษ]/g, 'ส').replace(/ฤ/g, 'ร').replace(/[์ัะฺ็่้๊๋]/g, '').replace(/ํ/g, 'ง').trim();

const escapeHtml = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// an XDXF entry as HTML: the headword (k) in bold, the Thai definition, each English one (ex in a
// blockquote) in a line of its own, the part of speech (abr) in italics, a cross-reference (kref)
// as text; anything else as text
export function entryHtml(xdxf) {
    const tags = { k: ['<p class="pt-head"><b>', '</b></p>'], abr: ['<i>', '</i>'], blockquote: ['<div class="pt-en" lang="en">', '</div>'],
        b: ['<b>', '</b>'], i: ['', ''], co: ['', ''], dtrn: ['<div class="pt-def">', '</div>'], ex: ['', ''], kref: ['', ''] };
    let html = '';
    for (const part of xdxf.replace(/\r/g, '').split(/(<\/?[a-z]+[^>]*>)/)) {
        const m = part.match(/^<(\/?)([a-z]+)[^>]*>$/);
        if (m) { if (tags[m[2]]) html += tags[m[2]][m[1] ? 1 : 0]; continue; }
        html += escapeHtml(part).replace(/\n/g, ' ');
    }
    return html.replace(/\s+/g, ' ').replace(/<div class="pt-def">\s*<\/p>/g, '').trim();
}

function readStarDict(dir) {
    const base = fs.readdirSync(dir).find(f => f.endsWith('.ifo'));
    if (!base) throw new Error(`no .ifo in ${dir}`);
    const name = path.join(dir, base.replace(/\.ifo$/, ''));
    const idx = fs.existsSync(name + '.idx.gz') ? zlib.gunzipSync(fs.readFileSync(name + '.idx.gz')) : fs.readFileSync(name + '.idx');
    const data = fs.existsSync(name + '.dict.dz') ? zlib.gunzipSync(fs.readFileSync(name + '.dict.dz')) : fs.readFileSync(name + '.dict');
    const entries = [];
    for (let i = 0; i < idx.length;) {
        const j = idx.indexOf(0, i);
        const o = idx.readUInt32BE(j + 1), s = idx.readUInt32BE(j + 5);
        entries.push({ headword: idx.toString('utf8', i, j).trim(), text: data.toString('utf8', o, o + s) });
        i = j + 9;
    }
    return entries;
}

function main() {
    const source = process.argv[2];
    if (!source) { console.error('Usage: node tools/pali-thai/build.mjs PATH/TO/BuddhistTermsPiTh-2.4.2'); process.exit(1); }
    const entries = readStarDict(source);
    // DPD's lemmas by their folded Thai-script form
    const lemmas = new Map();
    const card = new DatabaseSync(CARD_DB, { readOnly: true });
    for (const r of card.prepare('SELECT lemma_1 FROM headwords').iterate()) {
        const lemma = r.lemma_1.replace(/\s+[\d.]+$/, '');
        const key = fold(TextProcessor.convert(TextProcessor.convertFromMixed(lemma), Script.THAI));
        if (!lemmas.has(key)) lemmas.set(key, new Set());
        lemmas.get(key).add(lemma);
    }
    card.close();
    const tmp = OUT + '.tmp';
    fs.rmSync(tmp, { force: true });
    fs.mkdirSync(path.dirname(OUT), { recursive: true });
    const db = new DatabaseSync(tmp);
    db.exec(`PRAGMA journal_mode = OFF; PRAGMA synchronous = OFF;
        CREATE TABLE entries (id INTEGER PRIMARY KEY, book TEXT NOT NULL, headword TEXT NOT NULL, html BLOB NOT NULL);
        CREATE TABLE keys (book TEXT NOT NULL, key TEXT NOT NULL, alike TEXT NOT NULL, entry INTEGER NOT NULL);
        CREATE TABLE source (title TEXT, author TEXT, url TEXT, entries INTEGER, built TEXT);`);
    const addEntry = db.prepare('INSERT INTO entries (id, book, headword, html) VALUES (?, ?, ?, ?)');
    const addKey = db.prepare('INSERT INTO keys (book, key, alike, entry) VALUES (?, ?, ?, ?)');
    let byLemma = 0, none = 0;
    db.exec('BEGIN');
    entries.forEach((e, n) => {
        const id = n + 1;
        addEntry.run(id, BOOK, e.headword, zlib.deflateSync(Buffer.from(entryHtml(e.text))));
        const keys = new Set(lemmas.get(fold(e.headword)) || []);
        if (keys.size) byLemma++; else none++;
        keys.forEach(k => addKey.run(BOOK, k, alike(k), id));
    });
    db.prepare('INSERT INTO source VALUES (?, ?, ?, ?, ?)').run('Pāḷi–Thai–English Dictionary of Buddhist Terms', 'นพพร สุวรรณพานิช',
        'http://www.nkgen.com/buddhist/buddhist.htm', entries.length, new Date().toISOString().slice(0, 10));
    db.exec(`COMMIT;
        CREATE INDEX keys_key ON keys (book, key);
        CREATE INDEX keys_alike ON keys (book, alike);
        VACUUM;`);
    db.close();
    // checks before it replaces the one in use: a few common terms found
    const check = new DatabaseSync(tmp, { readOnly: true });
    for (const word of ['karuṇā', 'kusala', 'kasiṇa']) {
        const n = check.prepare('SELECT count(*) AS n FROM keys WHERE book = ? AND key = ?').get(BOOK, word).n;
        if (!n) { console.error(`check failed: ${word} not found`); process.exit(1); }
    }
    check.close();
    fs.renameSync(tmp, OUT);
    console.log(`${entries.length} entries: ${byLemma} keyed by DPD's lemmas, ${none} without a key`);
    console.log(`${OUT}: ${(fs.statSync(OUT).size / 1048576).toFixed(1)} MB`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) == path.resolve(process.argv[1])) main();
