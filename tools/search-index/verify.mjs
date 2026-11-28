// Checks the search against a plain scan of the texts (docs/search/DESIGN.md, section 10).
//
//   node tools/search-index/verify.mjs [http://127.0.0.1:8402]
//
// For a fixed list of queries, counts the places where they match by reading every text word by
// word, and compares the count with the total the running server answers (POST /search). The scan
// splits the words with its own rule, written here again from the tokenizer's description, and not
// with the index's code; only the Sinhala → Roman conversion is the reader's (TextProcessor).
// The readings of the other editions are counted from the apparatus without Kᵉ
// (public-apparatus.mjs), as the index has them: the words of each distinct reading of each note, once per note.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { TextProcessor } from '../../scripts/pali-script.js';
import { publicApparatus } from '../collation-import/public-apparatus.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const server = (process.argv[2] || 'http://127.0.0.1:8402').replace(/\/$/, '');

// [query sent to the server, how the scan tests one word (Roman) or a sequence of words]
const queries = [
    [{ q: 'bhikkhusaṅghena', exact: true }, w => w == 'bhikkhusaṅghena'],
    [{ q: 'nibbānaṃ', exact: true }, w => w == 'nibbānaṃ'],
    [{ q: 'dhamm', exact: false }, w => w.startsWith('dhamm')],
    [{ q: 'bhagava*' }, w => /^bhagava.*$/.test(w)],
    [{ q: 'su?a' }, w => /^su.a$/.test(w)],
    [{ q: 'sa(b|v)yañjan.*', mode: 'regex' }, w => /^sa(b|v)yañjan.*$/.test(w)],
    [{ q: 'saṃ.*', mode: 'regex' }, w => /^saṃ.*$/.test(w)],
    [{ q: '.*ssa', mode: 'regex' }, w => /^.*ssa$/.test(w)],
    [{ q: '[^aeiouāīū]*ttha', mode: 'regex' }, w => /^[^aeiouāīū]*ttha$/.test(w)],
    [{ q: 'nibbana', exact: true, fold: true }, (w, f) => f == 'nibbana'],
    [{ q: 'evaṃ me sutaṃ', exact: true, phrase: true }, null, ['evaṃ', 'me', 'sutaṃ']],
    // same letters, written here again from their description (server/search/equiv.go)
    [{ q: 'sabyañjanaṃ', exact: true, equiv: ['bv'] }, w => w.replace(/v/g, 'b') == 'sabyañjanaṃ'],
    [{ q: 'upasampadā', exact: true, equiv: ['pb'] }, w => w.replace(/p/g, 'b') == 'ubasambadā'],
    [{ q: 'sati', exact: true, equiv: ['gem'] }, w => w.replace(/([kgṅcjñṭḍṇtdnpbmyrlvshḷ])\1+/g, '$1') == 'sati'],
    [{ q: 'kanha', exact: true, equiv: ['retro'] }, w => w.replace(/[ṭḍṇḷ]/g, c => ({ ṭ: 't', ḍ: 'd', ṇ: 'n', ḷ: 'l' })[c]) == 'kanha'],
    [{ q: 'nibbana', exact: true, equiv: ['long'] }, w => w.replace(/[āīū]/g, c => ({ ā: 'a', ī: 'i', ū: 'u' })[c]) == 'nibbana'],
    [{ q: 'brahmana', exact: true, equiv: ['retro'], pair: ['ā', 'a'] }, w => w.replace(/ā/g, 'a').replace(/ṇ/g, 'n') == 'brahmana'],
];

// [query, the editions it searches, how the scan tests one word of a reading]
const readingQueries = [
    [{ q: 'savyañjanaṃ', exact: true }, null, w => w == 'savyañjanaṃ'],
    [{ q: 'sārāṇīyaṃ', exact: true, wit: ['Se'] }, ['Se'], w => w == 'sārāṇīyaṃ'],
    [{ q: 'bhagavāti', exact: true, wit: ['Ce', 'Ee'] }, ['Ce', 'Ee'], w => w == 'bhagavāti'],
    [{ q: 'pañca.*', mode: 'regex' }, null, w => /^pañca.*$/.test(w)],
];
// the words of a reading: lower case, the circumflex vowels long, without apostrophes, split at
// spaces, hyphens and ellipses
const long = { 'â': 'ā', 'î': 'ī', 'û': 'ū', 'ê': 'e', 'ô': 'o' };
const readingWords = r => r.normalize('NFC').toLowerCase().replace(/ṁ/g, 'ṃ').replace(/[âîûêô]/g, c => long[c])
    .replace(/['’‘]/g, '').split(/[\s…-]+/).filter(Boolean);

// the words of a text: the notes, dandas and abbreviation sign, ASCII letters, digits and
// punctuation are taken out; the rest is split at white space, hyphens, ellipses and §
function words(text) {
    const kept = text.replace(/<n>.+?<\/n>/g, '').replace(/[।॥॰]/g, '').replace(/[A-Za-z0-9.?,!;'"‘’“”–<>=:\\/[\]+()]/g, '');
    return kept.split(/[-…§\s]+/).filter(w => w.length);
}
const roman = new Map();
const toRoman = sinh => {
    let r = roman.get(sinh);
    if (r === undefined) {
        r = TextProcessor.basicConvert(sinh, 'ro').replace(/[‌‍]/g, '').normalize('NFC').toLowerCase();
        roman.set(sinh, r);
    }
    return r;
};
const fold = w => w.normalize('NFD').replace(/[̀-ͯ]/g, '');

const counts = queries.map(() => 0);
const files = fs.readdirSync(path.join(root, 'public/text')).filter(f => f.endsWith('.txt'));
for (const file of files) {
    const list = words(fs.readFileSync(path.join(root, 'public/text', file), 'utf8')).map(toRoman);
    queries.forEach(([, test, phrase], i) => {
        if (phrase) {
            for (let j = 0; j + phrase.length <= list.length; j++) {
                if (phrase.every((p, k) => list[j + k] == p)) counts[i]++;
            }
        } else {
            list.forEach(w => { if (test(w, fold(w))) counts[i]++; });
        }
    });
}

const readingCounts = readingQueries.map(() => 0);
const withApparatus = JSON.parse(fs.readFileSync(path.join(root, 'public/json/apparatus-files.json'), 'utf8'));
for (const file of withApparatus) {
    const apparatus = publicApparatus(JSON.parse(fs.readFileSync(path.join(root, 'public/apparatus', file + '.json'), 'utf8')));
    for (const entries of Object.values(apparatus)) {
        for (const entry of entries) {
            readingQueries.forEach(([, wit, test], i) => {
                const distinct = new Set();
                for (const [witness, reading] of entry[5]) {
                    const edition = witness.split('-')[0];
                    if (reading && (!wit || wit.includes(edition)) && edition != 'Ke') distinct.add(readingWords(reading).join(' '));
                }
                distinct.forEach(r => r.split(' ').forEach(w => { if (w && test(w)) readingCounts[i]++; }));
            });
        }
    }
}

let failed = 0;
const all = queries.map(([query], i) => [query, counts[i]])
    .concat(readingQueries.map(([query], i) => [Object.assign({ layer: 'readings' }, query), readingCounts[i]]));
for (const [query, count] of all) {
    const body = Object.assign({ mode: 'words', exact: false, fold: false, phrase: false, size: 1 }, query);
    const res = await fetch(server + '/search', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
    const answer = await res.json();
    const ok = answer.total === count;
    if (!ok) failed++;
    const label = JSON.stringify(query.q) + (query.layer ? ` readings${query.wit ? ' ' + query.wit.join('+') : ''}` : '');
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${label.padEnd(32)} scan ${String(count).padStart(8)}  server ${String(answer.total ?? answer.code).padStart(8)}${answer.formsTruncated ? ' (forms cut)' : ''}`);
}
console.log(failed ? `${failed} of ${all.length} queries differ` : `all ${all.length} queries agree`);
process.exit(failed ? 1 : 0);
