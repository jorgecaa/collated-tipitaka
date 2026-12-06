// Copy the two Pāli–Sinhala dictionaries of github.com/pnfo/pali-sinhala-dictionary, Buddhadatta
// (buddhadatta_dict.json) and Sumaṅgala (sumangala_dict.json), into public/pali-sinhala/, for
// their tabs of the dictionary panel (scripts/pali-sinhala.js). Published by permission (the
// source states no licence; the permission is recorded in the README).
//
// The source is an array of [headword, definition] (Sumaṅgala adds a number, not kept), the
// headwords in Sinhala script and the definitions in Sinhala, marked with <r c1>…</r> (gender),
// <r 0>…</r> (other grammar), <r 2>, <r 4> (Sumaṅgala) and <br>. Each dictionary is written as
// the PED is (tools/ped/fetch.py): its entries, in the order of the source, in files of about
// 48 kB (entries-<n>.json, an array of {h, k, d}: h the headword as the dictionary prints it,
// k the Roman keys it is found by, d the definition as HTML: the text escaped, an <r> a
// span.ps-gram, <br> kept), and index.json, the keys of each of those files ([[key, …], …]),
// which the reader downloads once to know whether the dictionary has a word.
//
// The keys: the panel looks a word up in Roman script (as the PED), so each headword is turned
// into Roman (TextProcessor, the reader's own converter) after a few letters the reader's
// converter does not take are written as it writes them (ේ ෝ as ෙ ො, the prenasalized ඟ ඬ ඳ ඹ
// as ṅg ṇḍ nd mb, and රැ රෑ, which the source writes for රු රූ: බ්රෑහෙති is brūheti, the PED's
// anubrūheti and bruvant are its අනුබ්රෑහෙති and බ්රැවන්ත). A headword may hold more than a word: alternatives (a=b, a - b, a, b), an
// optional part in brackets (akaniṭṭha(ka): akaniṭṭha and akaniṭṭhaka), a phrase (appeva nāma:
// that and appevanāma; a hyphen or an apostrophe parts words as a space does) or a grammatical label left after it (kakudha pu: kakudha); each gives a
// key. A key with a letter that is not Pāḷi is dropped (a headword with none is listed, and its
// entry is still in the file, only not found by a key).
//
// Usage: node tools/pali-sinhala/build.mjs [--from DIR]
//   downloads the two files from the commit below, or reads them from DIR.

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { TextProcessor, Script } from '../../scripts/pali-script.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.join(HERE, '..', '..', 'public', 'pali-sinhala');
const REPO = 'pnfo/pali-sinhala-dictionary';
const COMMIT = '634f2da4814316e40ba5d05184ee7eb50d0d0173';   // 2026-11-02
const DICTIONARIES = [['buddhadatta', 'buddhadatta_dict.json'], ['sumangala', 'sumangala_dict.json']];
const CHUNK = 48 * 1024;
const PALI = /^[aāiīuūeoṃṅñṭḍṇḷkgcjtdnpbmyrlvsh]+$/;

const escapeHtml = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// the definition as HTML: the source's own markup is <r …>…</r> and <br>, the rest is text
function definitionHtml(text) {
    return text.split(/(<r [^>]*>|<\/r>|<br\s*\/?>)/).map(piece => {
        if (/^<r /.test(piece)) return '<span class="ps-gram">';
        if (piece == '</r>') return '</span>';
        if (/^<br/.test(piece)) return '<br>';
        return escapeHtml(piece);
    }).join('');
}

const normalize = s => s.replace(/[‌‍]/g, '').replace(/ේ/g, 'ෙ').replace(/ෝ/g, 'ො')
    .replace(/ඟ/g, 'ඞ්ග').replace(/ඬ/g, 'ණ්ඩ').replace(/ඳ/g, 'න්ද').replace(/ඹ/g, 'ම්බ')
    .replace(/රැ/g, 'රු').replace(/රෑ/g, 'රූ');
const roman = s => TextProcessor.convert(normalize(s), Script.RO).toLowerCase();

// the Roman keys of a headword, in order, each once
function keys(headword) {
    const found = [];
    const add = k => { if (PALI.test(k) && !found.includes(k)) found.push(k); };
    roman(headword).split(/\s*(?:=|,|\s-\s)\s*/).forEach(alternative => {
        const clean = alternative.replace(/[.\d'’-]+/g, ' ').replace(/\s+/g, ' ').trim();
        // an optional part in brackets: without it, and with it
        const forms = /\(/.test(clean)
            ? [clean.replace(/\([^)]*\)?/g, ''), clean.replace(/[()]/g, '')]
            : [clean];
        forms.forEach(form => {
            const words = form.split(' ').filter(Boolean);
            if (!words.length) return;
            add(words.join(''));       // a phrase, written as one word
            add(words[0]);             // its first word: a headword with a label after it
        });
    });
    return found;
}

async function source(dir, file) {
    if (dir) return JSON.parse(fs.readFileSync(path.join(dir, file), 'utf8'));
    const url = `https://raw.githubusercontent.com/${REPO}/${COMMIT}/${file}`;
    const resp = await fetch(url);
    if (!resp.ok) throw new Error(`${url}: ${resp.status}`);
    return resp.json();
}

async function main() {
    const at = process.argv.indexOf('--from');
    const dir = at > 0 ? process.argv[at + 1] : null;
    const summary = {};
    for (const [name, file] of DICTIONARIES) {
        const rows = await source(dir, file);
        const target = path.join(OUT, name);
        fs.rmSync(target, { recursive: true, force: true });
        fs.mkdirSync(target, { recursive: true });
        const chunks = [[]], index = [[]];
        let size = 0, keyless = [];
        rows.forEach(([headword, definition]) => {
            const entry = { h: headword, k: keys(headword), d: definitionHtml(definition) };
            if (!entry.k.length) keyless.push(headword);
            const bytes = Buffer.byteLength(JSON.stringify(entry));
            if (size && size + bytes > CHUNK) { chunks.push([]); index.push([]); size = 0; }
            chunks[chunks.length - 1].push(entry);
            entry.k.forEach(k => { const last = index[index.length - 1]; if (!last.includes(k)) last.push(k); });
            size += bytes;
        });
        chunks.forEach((chunk, n) => fs.writeFileSync(path.join(target, `entries-${n}.json`), JSON.stringify(chunk)));
        fs.writeFileSync(path.join(target, 'index.json'), JSON.stringify(index));
        summary[name] = { entries: rows.length, files: chunks.length, keys: index.reduce((n, k) => n + k.length, 0), keyless: keyless.length };
        console.log(`${name}: ${rows.length} entries, ${chunks.length} files, ${summary[name].keys} keys; ${keyless.length} headwords without a Pāḷi key:`);
        if (keyless.length) console.log('  ' + keyless.join(' | '));
    }
    fs.writeFileSync(path.join(OUT, 'source.json'), JSON.stringify({
        repository: `https://github.com/${REPO}`, commit: COMMIT, summary,
    }, null, 1) + '\n');
}

main().catch(e => { console.error(e.message); process.exit(1); });
