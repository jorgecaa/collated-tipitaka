// Build server-data/db/pali-myanmar.db, the Pāḷi–Myanmar dictionaries of the panel's tabs
// Pāḷi–Myanmar (Tipiṭaka), Hoke Sein, Dhātvattha and Roots (server/palimyanmar, scripts/pali-myanmar.js), from the
// database of github.com/pndaza/pali-myanmar-dictionary (its README links it: dict.db). That
// repository states no licence; the data is not committed and is published with its origin cited.
//
// dict.db has one table, define (zword: headword in Zawgyi, uword: the same in Unicode, content:
// the entry in Zawgyi, book), holding four works (Book.java of that repository names them):
//   1 tip    Tipiṭaka Pāḷi-Myanmar Dictionary (တိပိ)
//   2 hok    U Hoke Sein's Pāḷi-Myanmar Dictionary (ဟုတ်စိန်)
//   3 dvt    Dhātvattha (ဓာတွတ္ထ)
//   4 dhatu  the roots (ဓာတု), with their senses: the Roots tab, looked up by the roots DPD gives
//            for a word, by their names in the traditional lists (server/palimyanmar)
//
// Each entry is written as HTML: the content converted from Zawgyi to Unicode by Rabbit
// (rabbit-node, MIT; the converter pndaza's app uses), with the Zawgyi kinzi sign (U+1064, written
// after the consonant it precedes, which neither Rabbit nor uword converts) made the Unicode
// kinzi; escaped, its first line in bold, its lines kept. Its keys are the headword in Roman script
// (TextProcessor, the reader's own converter), made as the Pāli–Sinhala dictionaries' keys are
// (tools/pali-sinhala/build.mjs): alternatives (a, b; a=b; a–b), an optional part in brackets,
// a phrase as one word and its first word; with the key spelt alike (long vowels as short,
// retroflex as dental, ṅ as ṃ) that the server falls back on.
//
// Usage: node tools/pali-myanmar/build.mjs PATH/TO/dict.db
// It writes a temporary file and renames it into place: a running server opens the new one
// by itself (server/backend).

import fs from 'fs';
import path from 'path';
import zlib from 'zlib';
import { createRequire } from 'module';
import { fileURLToPath } from 'url';
import { DatabaseSync } from 'node:sqlite';
import { TextProcessor, Script } from '../../scripts/pali-script.js';

const Rabbit = createRequire(import.meta.url)('rabbit-node');
const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, '..', '..', 'server-data', 'db', 'pali-myanmar.db');
const BOOKS = { 1: 'tip', 2: 'hok', 3: 'dvt', 4: 'dhatu' };
const PALI = /^[aāiīuūeoṃṅñṭḍṇḷkgcjtdnpbmyrlvsh]+$/;
const ALIKE = { 'ā': 'a', 'ī': 'i', 'ū': 'u', 'ṭ': 't', 'ḍ': 'd', 'ṇ': 'n', 'ḷ': 'l', 'ṅ': 'ṃ' };
export const alike = word => word.replace(/[āīūṭḍṇḷṅ]/g, ch => ALIKE[ch]);

// the Zawgyi kinzi (U+1064, after the consonant and its vowel signs) as the Unicode one, before them
const kinzi = s => s.replace(/([က-အ])([ါ-ှ]*)ၤ/g, 'င်္$1$2');
const unicode = zawgyi => kinzi(Rabbit.zg2uni(zawgyi.replace(/﻿/g, '')));
const roman = s => TextProcessor.convert(TextProcessor.convertFromMixed(kinzi(s)), Script.RO).toLowerCase();
const escapeHtml = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// the entry as HTML: its first line (the headword and its gender) in bold, a blank line a new paragraph
export function entryHtml(content) {
    const paragraphs = content.replace(/\r/g, '').trim().split(/\n\s*\n/);
    return paragraphs.map((p, i) => {
        const lines = p.split('\n').map(l => escapeHtml(l.trim())).filter(Boolean);
        if (!lines.length) return '';
        return i == 0 ? `<p><b>${lines.join('<br>')}</b></p>` : `<p>${lines.join('<br>')}</p>`;
    }).join('');
}

// the Roman keys of a headword, in order, each once
export function keys(headwordRoman) {
    const found = [];
    const add = k => { if (PALI.test(k) && !found.includes(k)) found.push(k); };
    headwordRoman.replace(/­/g, '').split(/\s*(?:=|,|–|\s-\s)\s*/).forEach(alternative => {
        const clean = alternative.replace(/[.\d'’-]+/g, ' ').replace(/\s+/g, ' ').trim();
        const forms = /\(/.test(clean) ? [clean.replace(/\([^)]*\)?/g, ''), clean.replace(/[()]/g, '')] : [clean];
        forms.forEach(form => {
            const words = form.split(' ').filter(Boolean);
            if (!words.length) return;
            add(words.join(''));
            add(words[0]);
        });
    });
    return found;
}

function main() {
    const source = process.argv[2];
    if (!source) { console.error('Usage: node tools/pali-myanmar/build.mjs PATH/TO/dict.db'); process.exit(1); }
    const input = new DatabaseSync(source, { readOnly: true });
    const tmp = OUT + '.tmp';
    fs.rmSync(tmp, { force: true });
    fs.mkdirSync(path.dirname(OUT), { recursive: true });
    const db = new DatabaseSync(tmp);
    db.exec(`PRAGMA journal_mode = OFF; PRAGMA synchronous = OFF;
        CREATE TABLE entries (id INTEGER PRIMARY KEY, book TEXT NOT NULL, headword TEXT NOT NULL, html BLOB NOT NULL);
        CREATE TABLE keys (book TEXT NOT NULL, key TEXT NOT NULL, alike TEXT NOT NULL, entry INTEGER NOT NULL);
        CREATE TABLE source (repository TEXT, books TEXT, built TEXT);`);
    const addEntry = db.prepare('INSERT INTO entries (id, book, headword, html) VALUES (?, ?, ?, ?)');
    const addKey = db.prepare('INSERT INTO keys (book, key, alike, entry) VALUES (?, ?, ?, ?)');
    const counts = {}, keyless = {};
    db.exec('BEGIN');
    for (const row of input.prepare('SELECT _id, zword, uword, content, book FROM define ORDER BY _id').iterate()) {
        const book = BOOKS[row.book];
        if (!book) continue;
        const headword = kinzi(row.uword);
        addEntry.run(row._id, book, headword, zlib.deflateSync(Buffer.from(entryHtml(unicode(row.content)))));
        const ks = keys(roman(row.uword));
        ks.forEach(k => addKey.run(book, k, alike(k), row._id));
        counts[book] = (counts[book] || 0) + 1;
        if (!ks.length) (keyless[book] = keyless[book] || []).push(headword);
    }
    db.prepare('INSERT INTO source VALUES (?, ?, ?)').run('https://github.com/pndaza/pali-myanmar-dictionary',
        JSON.stringify(counts), new Date().toISOString().slice(0, 10));
    db.exec(`COMMIT;
        CREATE INDEX keys_key ON keys (book, key);
        CREATE INDEX keys_alike ON keys (book, alike);
        VACUUM;`);
    db.close();
    // checks before it replaces the one in use: every work there, and a few common words found
    const check = new DatabaseSync(tmp, { readOnly: true });
    for (const [book, word] of [['tip', 'dhamma'], ['hok', 'dhamma'], ['dvt', 'gacchati'], ['tip', 'bhikkhu']]) {
        const n = check.prepare('SELECT count(*) AS n FROM keys WHERE book = ? AND key = ?').get(book, word).n;
        if (!n) { console.error(`check failed: ${word} not in ${book}`); process.exit(1); }
    }
    check.close();
    fs.renameSync(tmp, OUT);
    for (const book of Object.keys(counts)) {
        console.log(`${book}: ${counts[book]} entries; ${(keyless[book] || []).length} without a Pāḷi key${keyless[book] ? ': ' + keyless[book].join(' | ') : ''}`);
    }
    console.log(`${OUT}: ${(fs.statSync(OUT).size / 1048576).toFixed(1)} MB`);
}

if (process.argv[1] && fileURLToPath(import.meta.url) == path.resolve(process.argv[1])) main();
