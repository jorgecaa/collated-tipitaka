// Writes public/json/page-mark-exceptions.json: the T (Thai edition) and P (PTS) page marks that the
// reader must not move before the word in front of them.
//
// In the VRI texts a page mark mostly comes after the first word of its page ("atha <pb T=1.2/> kho":
// page 2 of the Thai edition starts at "atha"), and the reader moves the T, P and M marks before that
// word (PageTag.moveBeforeWord in scripts/note-tag.js). Some marks are already at the start of their
// page. This tool finds them by comparing each mark of a text that has an apparatus with the text of
// the page it names, as the edition popup shows it (server-data/edition-scans/text, written by
// tools/edition-scans/build-text.py): the volume of the edition comes from the apparatus notes of the
// same text, as in PageTag.openPage. A mark is an exception when its page starts with the word after
// it and not with the word before it. Pages without a text, and marks found more than once in their
// file, are left out.
//
//   node tools/page-marks/build.mjs [EDITION-TEXT-DIR]
//
// Rerun it after the apparatus, the texts or the edition page texts change.

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { TextProcessor, Script } from '../../scripts/pali-script.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const textDir = path.resolve(process.argv[2] || path.join(root, 'server-data/edition-scans/text'));
const out = path.join(root, 'public/json/page-mark-exceptions.json');
if (!fs.existsSync(textDir)) {
    console.error(`no edition page texts in ${textDir}`);
    process.exit(1);
}

const norm = s => s.toLowerCase().replace(/ṁ/g, 'ṃ').replace(/[^a-zāīūṭḍṇñṅḷṃ]/g, '');
const toRoman = s => TextProcessor.convert(s.replace(/<[^>]*>/g, ' ').replace(/^[a-z]+:(\d[\d-]*:)?/gm, ' '), Script.RO);
const words = s => toRoman(s).split(/\s+/).map(norm).filter(Boolean);
const volumeOf = mark => +(mark || '').split('.')[0] || 0;

const exceptions = {};
const counts = { T: { moved: 0, kept: 0, unknown: 0 }, P: { moved: 0, kept: 0, unknown: 0 } };
let repeated = 0;
for (const name of fs.readdirSync(path.join(root, 'public/apparatus')).sort()) {
    if (!name.endsWith('.json')) continue;
    const fileId = name.slice(0, -5);
    const textFile = path.join(root, 'public/text', `${fileId}.txt`);
    if (!fs.existsSync(textFile)) continue;
    const apparatus = JSON.parse(fs.readFileSync(path.join(root, 'public/apparatus', name), 'utf8'));
    // the volume of each edition for the volumes of the marks: T → "se/25", P → "pts/MN/I"
    const volumes = { T: new Map(), P: new Map() };
    for (const entries of Object.values(apparatus)) for (const entry of entries) {
        const pages = entry[6], facs = entry[7];
        if (!pages || !facs) continue;
        const se = /^se:(\d+):/.exec(facs.Se || ''), pts = /^pts:([^:]+):([^:]+):/.exec(facs.Ee || '');
        if (se && pages[3] && !volumes.T.has(volumeOf(pages[3]))) volumes.T.set(volumeOf(pages[3]), `se/${se[1]}`);
        if (pts && pages[2] && !volumes.P.has(volumeOf(pages[2]))) volumes.P.set(volumeOf(pages[2]), `pts/${pts[1]}/${pts[2]}`);
    }
    const raw = fs.readFileSync(textFile, 'utf8');
    const text = raw.replace(/<n>.*?<\/n>/g, '');   // the marks of the notes are not shown
    const re = /<pb ([TP])=(\d*)\.(\d+)\/>/g;
    let m;
    while ((m = re.exec(text))) {
        const [mark, edition, volume, page] = m;
        const dir = volumes[edition].get(+volume || 0);
        if (!dir) continue;
        const pageFile = path.join(textDir, dir, `${+page}.txt`);
        if (!fs.existsSync(pageFile)) continue;
        // the page's first words, without its number ("[2]") and the references in brackets
        const pageText = fs.readFileSync(pageFile, 'utf8').replace(/^\[\d+\]\s*/, '').replace(/\([^)]*\)/g, ' ');
        const start = pageText.split(/\s+/).map(norm).filter(Boolean).slice(0, 3).join('');
        const before = words(text.slice(Math.max(0, m.index - 200), m.index)).pop() || '';
        const after = words(text.slice(m.index + mark.length, m.index + 300))[0] || '';
        let kind = 'unknown';
        if (start && before && start.startsWith(before) && !(after && start.startsWith(after))) kind = 'moved';
        else if (start && after && start.startsWith(after)) kind = 'kept';
        else if (start && before && start.startsWith(before + after)) kind = 'moved';
        counts[edition][kind]++;
        if (kind !== 'kept') continue;
        if (raw.split(mark).length !== 2) { repeated++; continue; }   // the reader marks the first one
        (exceptions[fileId] ||= []).push(`${edition}=${volume}.${page}`);
    }
}
fs.writeFileSync(out, JSON.stringify(exceptions) + '\n');
const total = Object.values(exceptions).reduce((n, list) => n + list.length, 0);
console.log(`T: ${counts.T.moved} moved, ${counts.T.kept} at the page start, ${counts.T.unknown} not told`);
console.log(`P: ${counts.P.moved} moved, ${counts.P.kept} at the page start, ${counts.P.unknown} not told`);
console.log(`${total} exceptions in ${Object.keys(exceptions).length} files (${repeated} left out: the mark is repeated in its file)`);
console.log(`written ${path.relative(root, out)} (${fs.statSync(out).size} bytes)`);
