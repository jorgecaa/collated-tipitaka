// The app's texts as the commentary links need them: every file of public/text with its
// hierarchy (mūla, aṭṭhakathā, ṭīkā), the book it belongs to in the tree, and its lines with
// type, paragraph number and Roman text.
//
// Shared by build.mjs and verify.mjs. It only reads the texts and the tree.

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { TextProcessor, Script } from '../../scripts/pali-script.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
export const APP = path.join(HERE, '..', '..');

// tree key → hierarchy; anuṭīkā (fta) and anya (fe) texts are outside the three hierarchies
const HIERARCHY_OF_KEY = { fm: 'm', fa: 'a', ft: 't' };
export const HIERARCHIES = ['m', 'a', 't'];

// the title lines of the reader (scripts/file-display.js): a section is a title and what follows
export const TITLE_TYPES = new Set(['cha', 'tit', 'sub']);
// the lines that are text (in DPR they are its <p>)
export const TEXT_TYPES = new Set(['bod', 'gax', 'gae', 'uni', 'ind', 'cen']);

// letters of a Roman text: lower case, no digits, punctuation or spaces
export const letters = roman => roman.toLowerCase().normalize('NFC').replace(/ṁ/g, 'ṃ').replace(/[^a-zāīūṃṅñṭḍṇḷ]/g, '');

// app line → [type, number, text without notes and tags]
function parts(line) {
    const m = line.match(/^(\w+):(?:([^:]*):)?(.*)$/);
    if (!m) return ['', '', ''];
    // a number field is digits (with a range or a dot); otherwise the colon belonged to the text
    const [type, num, rest] = /^[\d.-]*$/.test(m[2] || '') ? [m[1], m[2] || '', m[3]] : [m[1], '', `${m[2]}:${m[3]}`];
    return [type, num, rest.replace(/<n>[\s\S]*?<\/n>/g, ' ').replace(/<[^>]*>/g, ' ')];
}

// files: Map(fileId → { id, hier, book, pos, lines: [{ type, num, roman }] }), lines 0-based here
// (line i is the reader's line-ind i + 1); order: file ids in tree order
export function readCorpus({ withText = true } = {}) {
    const tree = JSON.parse(fs.readFileSync(path.join(APP, 'public', 'json', 'full-tree.json'), 'utf8'));
    const files = new Map(), order = [];
    let books = 0;
    const walk = (node, book) => {
        for (const [k, id] of Object.entries(node)) {
            if (!/^f/.test(k) || files.has(id)) continue;
            files.set(id, { id, hier: HIERARCHY_OF_KEY[k] || null, book, pos: order.length });
            order.push(id);
        }
        const own = ++books;
        (node.c || []).forEach(child => walk(child, own));
    };
    tree.forEach(node => walk(node, 0));
    for (const f of files.values()) {
        const file = path.join(APP, 'public', 'text', `${f.id}.txt`);
        f.lines = !fs.existsSync(file) ? [] : fs.readFileSync(file, 'utf8').split(/\r?\n/).map(line => {
            const [type, num, text] = parts(line);
            return { type, num, roman: withText ? TextProcessor.basicConvert(text, Script.RO) : '' };
        });
    }
    return { files, order };
}

// the paragraph number as a number: "201" → 201, "201-203" → 201; NaN without one
export const numberOf = line => parseInt(line.num, 10);

// the section a line is in: the title line at or above it (0-based), or -1 before the first title
export function sectionOf(file, i) {
    for (let j = i; j >= 0; j--) if (TITLE_TYPES.has(file.lines[j].type)) return j;
    return -1;
}

// the line a place is shown from: the title right above a paragraph that opens a section, so that
// the reader opens the section with its title; otherwise the paragraph itself (0-based)
export const shownLine = (file, i) => i > 0 && TITLE_TYPES.has(file.lines[i - 1].type) && !TITLE_TYPES.has(file.lines[i].type) ? i - 1 : i;

// the bold words of a line of the app file: in the commentaries they are the words commented
export function boldOf(fileId, i, raw) {
    const out = [];
    for (const [, b] of (raw[i] || '').matchAll(/<b>([\s\S]*?)<\/b>/g)) out.push(TextProcessor.basicConvert(b.replace(/<[^>]*>/g, ' '), Script.RO));
    return out;
}

// the raw lines of an app file (with their tags), read when needed
const rawCache = new Map();
export function rawLines(fileId) {
    if (!rawCache.has(fileId)) rawCache.set(fileId, fs.readFileSync(path.join(APP, 'public', 'text', `${fileId}.txt`), 'utf8').split(/\r?\n/));
    return rawCache.get(fileId);
}
