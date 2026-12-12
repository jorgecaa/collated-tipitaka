// Checks the commentaries' scans (tools/commentary-scans/build.py) against their texts, in two parts:
// - the text: for every M mark of every text in server-data/commentary-scans/vri_index.json, the
//   Roman transcription of the page of that number (the folder's _pages.json, "transcription") must hold most
//   of the words that follow the mark in the reader's text; so the VRI's page is the printed page;
// - the image: the page each image is named by must be the number its Burmese header reads, as
//   build.py found it (the folder's _pages.json, "headers": agree, differ, unread).
//
// Usage: node tools/commentary-scans/verify.mjs PATH/TO/atthakatha-side-by-side

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { TextProcessor, Script } from '../../scripts/pali-script.js';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const OUT = path.join(ROOT, 'server-data', 'commentary-scans');
const WORDS = 8, NEEDED = 0.6;   // the words after a mark, of more than 3 letters; the share found

// the transcription's font writes some Pāli letters with other characters
const FONT = { 'È': 'a', 'Ê': 'i', '|': 'u', 'Ó': 'n', 'Ô': 't', 'Ñ': 'm', 'Ò': 'n', 'Ä': 'l', 'É': 'd', '~': 'n' };
const fold = s => s.replace(/[ÈÊ|ÓÔÑÒÄÉ~]/g, c => FONT[c]).normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase().replace(/[^a-z]+/g, ' ').trim();

function main() {
    // the folders of the PDFs (atthakatha-side-by-side, tika-side-by-side): the texts of a folder whose
    // PDF is in none of them are left out
    const sources = process.argv.slice(2);
    if (!sources.length) throw new Error('usage: node tools/commentary-scans/verify.mjs PATH/TO/atthakatha-side-by-side [PATH/TO/tika-side-by-side]');
    const pdfOf = name => sources.map(s => path.join(s, name)).find(p => fs.existsSync(p));
    const index = JSON.parse(fs.readFileSync(path.join(OUT, 'vri_index.json'), 'utf8'));
    const sheets = new Map();   // folder → { pages, texts }
    const folder = name => {
        if (!sheets.has(name)) {
            const rec = JSON.parse(fs.readFileSync(path.join(OUT, name, '_pages.json'), 'utf8'));
            const pdf = pdfOf(rec.source);
            if (!pdf) { sheets.set(name, null); return null; }
            const text = execFileSync('pdftotext', ['-layout', pdf, '-'], { maxBuffer: 1 << 28 }).toString('utf8');
            const raw = text.split('\f');
            const byNumber = {};   // the transcription's page number (as build.py numbered it) → its text
            for (const [n, sheet] of Object.entries(rec.transcription)) byNumber[+n] = fold(raw[sheet - 1] || '');
            sheets.set(name, { pages: rec.pages, byNumber, headers: rec.headers });
        }
        return sheets.get(name);
    };
    const report = {};
    for (const [file, { volumes }] of Object.entries(index.files)) {
        const text = fs.readFileSync(path.join(ROOT, 'public', 'text', `${file}.txt`), 'utf8');
        const fixes = index.errata[file] || {};
        let position = 0;
        for (const m of text.matchAll(/<pb M=(\d*)\.(\d+)\/>/g)) {
            const page = fixes[position] ?? +m[2];
            position++;
            const name = volumes[m[1]];
            if (!folder(name)) continue;
            const count = report[name] || (report[name] = { marks: 0, found: 0, noImage: 0, other: [] });
            count.marks++;
            const { pages, byNumber } = folder(name);
            if (!pages[String(page).padStart(4, '0')]) count.noImage++;
            const after = text.slice(m.index + m[0].length, m.index + 700).replace(/<n>.*?<\/n>/gs, '')
                .replace(/<[^>]*>/g, '').replace(/^[a-z]+:(\d+:)?/gm, '');
            const words = fold(TextProcessor.convert(after, Script.RO)).split(' ').filter(w => w.length > 3).slice(0, WORDS);
            const page_text = byNumber[page] || '';
            if (words.filter(w => page_text.includes(w)).length >= Math.ceil(words.length * NEEDED)) count.found++;
            else count.other.push(`${file} ${m[1]}.${page}`);
        }
    }
    let marks = 0, found = 0, noImage = 0;
    const heads = { agree: 0, differ: 0, unread: 0 };
    for (const [name, c] of Object.entries(report).sort()) {
        marks += c.marks; found += c.found; noImage += c.noImage;
        const h = sheets.get(name).headers || {};
        heads.agree += h.agree || 0; heads.differ += (h.differ || []).length; heads.unread += h.unread || 0;
        console.log(`${name.padEnd(32)} ${String(c.found).padStart(4)} of ${String(c.marks).padStart(4)} found, ${c.noImage} without image;`
            + ` headers ${h.agree} agree, ${(h.differ || []).length} differ ${JSON.stringify((h.differ || []).slice(0, 5))}, ${h.unread} unread`
            + (c.other.length ? `; not found: ${c.other.slice(0, 6).join(', ')}${c.other.length > 6 ? ` … (${c.other.length})` : ''}` : ''));
    }
    console.log(`\nText: ${found} of ${marks} marks found on the transcription of their page (${(100 * found / marks).toFixed(1)} %); ${noImage} marks whose page has no image`);
    console.log(`Images: header read as their number ${heads.agree}, as another ${heads.differ}, not read ${heads.unread}`);
}

main();
