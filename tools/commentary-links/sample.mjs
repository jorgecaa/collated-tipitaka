// Draw a random sample of the commentary links for a person to review, with both passages.
//
// The sample is uniform over the links that claim a passage (methods d, r, n, t; not e, which
// only says where the other text is around a section), in every direction between mūla,
// aṭṭhakathā and ṭīkā. With a fixed seed it is the same sample every run. If a review of N links
// finds no wrong one, the error rate of those links is below 3 / N with 95 % confidence
// (300 links: below 1 %).
//
// Usage: node tools/commentary-links/sample.mjs OUT.json [N] [SEED]
// OUT.json = [{ id, dir, method, source: { file, line, title, lines }, target: { … } }]
//   lines: the passage in Roman script, bold kept as <b>…</b>, page marks and notes removed

import fs from 'fs';
import { readCorpus, TITLE_TYPES, TEXT_TYPES, rawLines } from './corpus.mjs';
import { OUT } from './build.mjs';
import { TextProcessor, Script } from '../../scripts/pali-script.js';

const [outFile, n = '300', seedArg = '20261101'] = process.argv.slice(2);
if (!outFile) { console.error('usage: node tools/commentary-links/sample.mjs OUT.json [N] [SEED]'); process.exit(1); }
const SOURCE_LINES = 6, TARGET_LINES = 8, LINE_CHARS = 600;
const NAMES = { m: 'mūla', a: 'aṭṭhakathā', t: 'ṭīkā' };

const { files } = readCorpus({ withText: false });
const table = JSON.parse(fs.readFileSync(OUT, 'utf8')).files;

const links = [];
for (const [id, secs] of Object.entries(table)) {
    const h = files.get(id).hier;
    if (!h) continue;
    for (const [sec, ls] of Object.entries(secs))
        for (const [o, [tf, tl, method]] of Object.entries(ls))
            if (method != 'e' && files.get(tf).hier) links.push({ dir: `${h}→${o}`, method, from: [id, +sec], to: [tf, tl] });
}

let seed = +seedArg;
const random = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
for (let i = links.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [links[i], links[j]] = [links[j], links[i]]; }

// a raw app line → Roman, bold kept, page marks and notes removed
const clean = raw => {
    const text = raw.replace(/^\w+:(?:[\d.-]*:)?/, '').replace(/<n>[\s\S]*?<\/n>/g, '').replace(/<pb [^>]*\/>/g, '')
        .replace(/<(?!\/?b>)[^>]*>/g, '').replace(/\s+/g, ' ').trim();
    const roman = TextProcessor.basicConvert(text, Script.RO);
    return roman.length > LINE_CHARS ? roman.slice(0, LINE_CHARS).replace(/<b>[^<]*$/, '') + ' …' : roman;
};
// the passage from a 1-based line: its title (the line itself or the nearest above) and its first lines
function passage(fileId, line, count) {
    const f = files.get(fileId), raw = rawLines(fileId);
    let t = line - 1;
    while (t >= 0 && !TITLE_TYPES.has(f.lines[t].type)) t--;
    const lines = [];
    for (let i = line - 1; i < f.lines.length && lines.length < count; i++) {
        if (i > line - 1 && TITLE_TYPES.has(f.lines[i].type) && lines.length) break;
        if (TEXT_TYPES.has(f.lines[i].type) || TITLE_TYPES.has(f.lines[i].type)) lines.push(TITLE_TYPES.has(f.lines[i].type) ? `## ${clean(raw[i])}` : clean(raw[i]));
    }
    return { file: fileId, line, title: t >= 0 ? clean(raw[t]) : '', lines };
}

const sample = links.slice(0, +n).map((l, i) => ({
    id: `s${String(i + 1).padStart(3, '0')}`, dir: l.dir, names: l.dir.split('→').map(h => NAMES[h]), method: l.method,
    source: passage(l.from[0], Math.max(1, l.from[1]), SOURCE_LINES),
    target: passage(l.to[0], l.to[1], TARGET_LINES),
}));
fs.writeFileSync(outFile, JSON.stringify(sample));
const by = k => sample.reduce((m, s) => m.set(s[k], (m.get(s[k]) || 0) + 1), new Map());
console.log(`${sample.length} of ${links.length} links; by method ${JSON.stringify(Object.fromEntries(by('method')))}; by direction ${JSON.stringify(Object.fromEntries(by('dir')))}`);
