// Builds the parallels of the texts (data/parallels.json), which the reader lists under the strip that
// names the text being read (scripts/parallels.js), from SuttaCentral's table of parallels
// (server/sc-data/relationship/parallels.json of a copy of github.com/suttacentral/suttacentral),
// which is only read.
//
// The table is a list of groups {parallels: [uid, …]}; ~ marks a partial parallel, and #… a passage of
// the text. As in SuttaCentral (generate_relationship_edges in arangoload.py), each whole member of a
// group has the others as its parallels, and the partial ones as its partial parallels; a partial member
// gets none from that group. The groups of mentions and retellings are not parallels and are left out.
//
// The same number may be another sutta in the two numberings (the third nipāta of the Aṅguttaranikāya
// is one behind from 3.48 on), so a unit of the reader is joined to the text of its number only when
// their titles agree (sameTitle). The units that do not pass and whose number has parallels are kept
// apart: the reader says that they are under review, and docs/parallels/WITHHELD.tsv lists them with the
// number under which SuttaCentral has that title nearby, if any. The parallels in Pāḷi are left out: the
// list is of the texts in other languages (Jorge, 2026-12-14).
//
// Output: {source, books, texts, units, withheld}
//   books     the books covered, as the ids of the reader write them
//   texts     [ref, title, English title or '', language, uid or '' (no page there),
//             1 when it has an English version there, else 0]; in each list those with one come first
//   units     {id of the reader: [[part, [[text, partial (0|1)], …]], …]}; part '' is the whole unit, §
//             its passages, all together, and else the text of the table that holds the unit or is a part of
//             it (SN 12.4–9, Dhp 21). SuttaCentral's numbers of the passages are left out: they are not those of
//             the reader, which has no use for them (Jorge, 2026-12-14)
//   withheld  [id, …]
// and data/parallel-units.json, [id, …]: the units whose button does something, those with parallels and
// the ones withheld, a small file that the reader takes at the start to disable the button on the others
//
// Usage: node tools/parallels/build.mjs PATH/TO/suttacentral

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

// the books of the reader's units and SuttaCentral's code for each
export const BOOKS = { DN: 'dn', MN: 'mn', SN: 'sn', AN: 'an', Khp: 'kp', Dhp: 'dhp', Ud: 'ud', Iti: 'iti', Snp: 'snp',
    Vv: 'vv', Pv: 'pv', Thag: 'thag', Thig: 'thig', 'Tha-ap': 'tha-ap', 'Thī-ap': 'thi-ap', Bv: 'bv', Cp: 'cp', Ja: 'ja',
    'Nidd I': 'mnd', 'Nidd II': 'cnd', Ps: 'ps', Mil: 'mil' };
// the order of the languages in the list
const LANGUAGES = ['lzh', 'san', 'pgd', 'pra', 'xct', 'xto', 'uig', 'kho'];

const plain = text => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const ORDINAL = /^(pathama|dutiya|tatiya|catuttha|pancama|chattha|sattama|atthama|navama|dasama)/;

// the names a title gives: itself without what is in brackets, what is in brackets, and its first sutta
// («Pañcattayasuttaṃ pañcāyatanasutta (ka.)»), reduced to their letters and without the word for the kind
// of text
function namesOf(title) {
    const text = plain(title).replace(/^(mil|ne|pe|thig) [\d.]+ /, '');
    const out = new Set();
    const add = part => {
        const name = part.replace(/[^a-z]/g, '')
            .replace(/(suttantam|suttanta|suttam|sutta|vaggo|vagga|vatthum?|jatakam|jataka|gathayo|gatha|apadanam|apadana|niddeso|niddesa)$/, '')
            .replace(/(am|o|m)$/, m => m === 'o' || m === 'am' ? 'a' : '');
        if (name.length > 2) out.add(name);
    };
    add(text.replace(/\(.*?\)|\[.*?\]/g, ' '));
    for (const m of text.matchAll(/[([](.*?)[)\]]/g)) add(m[1]);
    const first = text.match(/^\S*sutta(m|nta|ntam)?(?=\s)/);
    if (first) add(first[0]);
    return [...out];
}

// how alike two words are, 0 to 1, by the letters to change (Levenshtein)
function likeness(a, b) {
    let row = Array.from({ length: b.length + 1 }, (_, i) => i);
    for (let i = 1; i <= a.length; i++) {
        const next = [i];
        for (let j = 1; j <= b.length; j++) {
            next[j] = Math.min(row[j] + 1, next[j - 1] + 1, row[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        }
        row = next;
    }
    return 1 - row[b.length] / Math.max(a.length, b.length, 1);
}

// whether two titles name the same text: 'equal', 'alike' (a spelling apart, with the same ordinal:
// paṭhama and dutiya are different suttas) or ''
export function sameTitle(a, b) {
    let best = '';
    for (const x of namesOf(a)) {
        for (const y of namesOf(b)) {
            if (x === y) return 'equal';
            if (x === 'a' + y || y === 'a' + x) continue;   // a negation: Yonisomanasikāra, Ayonisomanasikāra
            if (((x.match(ORDINAL) || [''])[0]) === ((y.match(ORDINAL) || [''])[0]) && likeness(x, y) >= 0.8) best = 'alike';
        }
    }
    return best;
}

// «sn12.4-9» → {book: 'sn12.', from: 4, to: 9}; null when the uid does not end in a number
export function rangeOf(uid) {
    const m = uid.match(/^(.*?)(\d+)(?:-(\d+))?$/);
    return m && { book: m[1], from: Number(m[2]), to: Number(m[3] || m[2]) };
}

// {from, to, passage, partial} of each pair of a group
export function pairsOf(members) {
    const read = member => {
        const [uid, ...rest] = member.replace(/^~/, '').split('#');
        return { uid, passage: rest.length > 0, partial: member.startsWith('~') };
    };
    const all = members.map(read), out = [];
    all.forEach((from, i) => {
        if (from.partial) return;
        all.forEach((to, j) => { if (i !== j) out.push({ from, to }); });
    });
    return out;
}

function build(sc) {
    const DATA = path.join(sc, 'server', 'sc-data');
    const json = (...parts) => JSON.parse(fs.readFileSync(path.join(...parts), 'utf8'));
    const walk = dir => fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry =>
        entry.isDirectory() ? walk(path.join(dir, entry.name)) : entry.name.endsWith('.json') ? [path.join(dir, entry.name)] : []);

    // the titles: «mn-name:14.mn14» → the uid after the first dot
    const readNames = dir => {
        const names = new Map();
        for (const file of walk(dir)) {
            for (const [key, name] of Object.entries(json(file))) {
                names.set(key.slice(key.indexOf('.', key.indexOf(':')) + 1), name.trim());
            }
        }
        return names;
    };
    const names = readNames(path.join(DATA, 'sc_bilara_data/root/misc/site/name'));
    const english = readNames(path.join(DATA, 'sc_bilara_data/translation/en/sujato/name'));
    const acronyms = new Map(json(DATA, 'structure/text_extra_info.json').map(info => [info.uid, info.acronym]));
    acronyms.set('ea4.6', 'EA 4.6');   // «EA 4.1–10» there, the name of its whole chapter

    const expansion = new Map(json(DATA, 'misc/uid_expansion.json').map(entry => [entry.uid, entry.acronym]));

    // the texts with an English version, in either of its two forms: <uid>.html, and segments, <uid>_translation-en-….json
    const inEnglish = new Set();
    const collectEnglish = (dir, pattern) => fs.readdirSync(dir, { withFileTypes: true }).forEach(entry => {
        if (entry.isDirectory()) return collectEnglish(path.join(dir, entry.name), pattern);
        const m = entry.name.match(pattern);
        if (m) inEnglish.add(m[1]);
    });
    collectEnglish(path.join(DATA, 'html_text/en'), /^(.+)\.html$/);
    collectEnglish(path.join(DATA, 'sc_bilara_data/translation/en'), /^([a-z][^_]*)_translation-en-/);

    // published at SuttaCentral after the local copy was taken: the Udānavarga, its 33 chapters (compared with
    // github.com/suttacentral/sc-data on 2026-12-14, the only difference among the texts of the list)
    for (let chapter = 1; chapter <= 33; chapter++) inEnglish.add(`uv${chapter}`);

    // the language of a text: that of its collection or of the nearest one that holds it
    const rootLang = new Map();
    for (const { root_lang_iso: iso, contains } of json(DATA, 'structure/super_root_lang.json')) contains.forEach(uid => rootLang.set(uid, iso));
    const langOfCollection = new Map(), textLang = new Map();
    const descend = (node, lang) => {
        if (Array.isArray(node)) return node.forEach(child => descend(child, lang));
        if (typeof node === 'string') { langOfCollection.set(node, rootLang.get(node) || lang); return; }
        for (const [uid, children] of Object.entries(node)) {
            const own = rootLang.get(uid) || lang;
            langOfCollection.set(uid, own);
            descend(children, own);
        }
    };
    descend(json(DATA, 'structure/tree/super-tree.json'), '');
    const uids = new Set();
    for (const file of walk(path.join(DATA, 'structure/tree'))) {
        if (file.endsWith('super-tree.json')) continue;
        const lang = langOfCollection.get(path.basename(file, '-tree.json'));
        const collect = node => {
            if (typeof node === 'string') { uids.add(node); textLang.set(node, lang); } else if (Array.isArray(node)) node.forEach(collect);
            else for (const [uid, children] of Object.entries(node)) { uids.add(uid); textLang.set(uid, lang); collect(children); }
        };
        collect(json(file));
    }
    const collections = [...langOfCollection.keys()].sort((a, b) => b.length - a.length);
    const langOf = uid => textLang.get(uid) || langOfCollection.get(collections.find(c => uid.startsWith(c) && !/^[a-z]/.test(uid.slice(c.length)))) || '';
    // the ranges that have a page of their own, for a number that has none (dhp23 is in dhp21-32)
    const ranges = new Map();
    for (const uid of uids) {
        const range = /-\d+$/.test(uid) && rangeOf(uid);
        if (range) (ranges.get(range.book) || ranges.set(range.book, []).get(range.book)).push({ ...range, uid });
    }
    const pageOf = uid => {
        if (uids.has(uid)) return uid;
        const own = rangeOf(uid);
        const found = own && (ranges.get(own.book) || []).find(r => r.from <= own.from && r.to >= own.to);
        return found ? found.uid : '';
    };

    // the texts a uid stands for: a range with no page of its own whose numbers all have one (sa3-6) is each of
    // them, so that each opens and says whether it has an English version; any other uid is itself
    const membersOf = uid => {
        const range = !uids.has(uid) && rangeOf(uid);
        if (!range || range.to <= range.from) return [uid];
        const members = Array.from({ length: range.to - range.from + 1 }, (_, i) => range.book + (range.from + i));
        return members.every(member => uids.has(member)) ? members : [uid];
    };

    // the units of the reader, joined to the text of the same number when the titles agree
    const readerUnits = json(ROOT, 'data', 'reference-units.json');
    const units = [];
    for (const [fileId, list] of Object.entries(readerUnits)) {
        for (const [line, id, title] of list) {
            const book = Object.keys(BOOKS).sort((a, b) => b.length - a.length).find(b => id.startsWith(b + ' '));
            if (!book) continue;
            const uid = BOOKS[book] + id.slice(book.length + 1).toLowerCase();
            const name = names.get(uid) || '';
            const unit = { id, uid, fileId, line, title, name, agrees: name && title ? sameTitle(title, name) : '' };
            units.push(unit);
        }
    }
    // the pairs by the text they start from, under each number of its range
    const groups = json(DATA, 'relationship/parallels.json').filter(group => group.parallels);
    const starting = new Map();   // book → [{from, to, pairs}]
    const bySource = new Map();
    for (const group of groups) {
        for (const pair of pairsOf(group.parallels)) {
            if ((langOf(pair.to.uid) || langOf(pageOf(pair.to.uid))) === 'pli') continue;
            const { uid } = pair.from;
            if (!bySource.has(uid)) {
                const source = { uid, range: rangeOf(uid), pairs: [] };
                bySource.set(uid, source);
                if (source.range) (starting.get(source.range.book) || starting.set(source.range.book, []).get(source.range.book)).push(source);
            }
            bySource.get(uid).pairs.push(pair);
        }
    }

    const texts = [], textIndex = new Map();
    const refLabel = uid => {
        const known = acronyms.get(uid);
        if (known) return known.split('//')[0].replace(/(\d)-(?=\d)/g, '$1–');
        const own = rangeOf(uid), page = pageOf(uid);
        const parent = page && acronyms.get(page);   // Dhp 21–32 → Dhp 23
        if (parent && own) return `${parent.split('//')[0].replace(/[\d.]+(?:[-–]\d+)?$/, '')}${(uid.match(/[\d.]+(?:-\d+)?$/) || [''])[0].replace('-', '–')}`;
        // pli-tv-bu-vb-pc85 → Pli Tv Bu Vb Pc 85, by the names of its parts, as SuttaCentral writes it
        if (/^[a-z\d.-]+$/.test(uid)) {
            return uid.split('-').map(part => {
                const [, word, number] = part.match(/^([a-z]*)(.*)$/);
                return [word && (expansion.get(word) || word[0].toUpperCase() + word.slice(1)), number].filter(Boolean).join(' ');
            }).join(' ').replace(/(\d) (?=\d)/g, '$1–');
        }
        return uid;
    };
    const textOf = uid => {
        if (!textIndex.has(uid)) {
            const page = pageOf(uid);
            textIndex.set(uid, texts.length);
            texts.push([refLabel(uid), names.get(uid) || names.get(page) || '', english.get(uid) || english.get(page) || '', langOf(uid) || langOf(page), page, page && inEnglish.has(page) ? 1 : 0]);
        }
        return textIndex.get(uid);
    };
    const order = t => { const i = LANGUAGES.indexOf(texts[t][3]); return i < 0 ? LANGUAGES.length : i; };
    const collator = new Intl.Collator('en', { numeric: true });

    const out = {}, withheld = [], report = [];
    for (const unit of units) {
        const range = rangeOf(unit.uid);
        const sources = range ? (starting.get(range.book) || []).filter(s => s.range.from <= range.to && s.range.to >= range.from) : [];
        if (!sources.length) continue;
        if (!unit.agrees) {
            withheld.push(unit.id);
            // where SuttaCentral has that title, up to five numbers away
            const near = [];
            for (let n = range.from - 5; n <= range.from + 5; n++) {
                const name = names.get(range.book + n);
                if (n !== range.from && name && unit.title && sameTitle(unit.title, name) === 'equal') near.push(range.book + n);
            }
            report.push([unit.id, unit.title, unit.name, near.join(' ')]);
            continue;
        }
        const passages = new Map();
        for (const source of sources.sort((a, b) => a.range.from - b.range.from || b.range.to - a.range.to)) {
            for (const { from, to } of source.pairs) {
                const label = source.uid !== unit.uid ? refLabel(source.uid) : from.passage ? '§' : '';
                if (!passages.has(label)) passages.set(label, new Map());
                const found = passages.get(label);
                if (to.uid === source.uid) continue;   // another passage of the same text
                for (const uid of membersOf(to.uid)) {
                    // whole in one group and partial in another: whole
                    if (!found.has(uid) || (found.get(uid)[1] && !to.partial)) found.set(uid, [textOf(uid), to.partial ? 1 : 0]);
                }
            }
        }
        // a parallel of the whole unit is not repeated among those of its passages
        const whole = passages.get(''), some = passages.get('§');
        if (whole && some) for (const uid of whole.keys()) some.delete(uid);
        const list = [...passages].filter(([, found]) => found.size).map(([label, found]) => [label, [...found.values()]
            .sort((a, b) => texts[b[0]][5] - texts[a[0]][5] || order(a[0]) - order(b[0]) || a[1] - b[1] || collator.compare(texts[a[0]][0], texts[b[0]][0]))]);
        // the whole unit first, then its parts in order, and its passages
        const rank = label => label === '' ? 0 : label === '§' ? 2 : 1;
        list.sort((a, b) => rank(a[0]) - rank(b[0]) || collator.compare(a[0], b[0]));
        if (list.length) out[unit.id] = list;
    }

    const commit = execFileSync('git', ['-C', DATA, 'log', '-1', '--format=%h %cs'], { encoding: 'utf8' }).trim();
    fs.writeFileSync(path.join(ROOT, 'data', 'parallels.json'), JSON.stringify({
        source: `github.com/suttacentral/sc-data, relationship/parallels.json (${commit})`, books: Object.keys(BOOKS), texts, units: out, withheld }) + '\n');
    fs.writeFileSync(path.join(ROOT, 'data', 'parallel-units.json'), JSON.stringify([...Object.keys(out), ...withheld]) + '\n');
    const docs = path.join(ROOT, 'docs', 'parallels');
    fs.mkdirSync(docs, { recursive: true });
    fs.writeFileSync(path.join(docs, 'WITHHELD.tsv'), [['unit', 'title in the reader', 'SuttaCentral title of that number', 'SuttaCentral numbers with the title of the reader'], ...report]
        .map(row => row.join('\t')).join('\n') + '\n');

    const perBook = {};
    for (const unit of units) {
        const book = perBook[unit.id.replace(/ [\d.-]+$/, '')] ||= { units: 0, joined: 0, shown: 0, withheld: 0 };
        book.units++;
        if (unit.agrees) book.joined++;
        if (out[unit.id]) book.shown++;
    }
    withheld.forEach(id => perBook[id.replace(/ [\d.-]+$/, '')].withheld++);
    console.table(perBook);
    console.log('titles alike, not equal:\n' + units.filter(u => u.agrees === 'alike').map(u => `  ${u.id}\t${u.title}\t${u.name}`).join('\n'));
    const langs = {};
    texts.forEach(text => { langs[text[3] || '?'] = (langs[text[3] || '?'] || 0) + 1; });
    console.log('texts', texts.length, langs, 'without a page', texts.filter(t => !t[4]).length, 'in English', texts.filter(t => t[5]).length);
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
    if (!process.argv[2]) { console.error('Usage: node tools/parallels/build.mjs PATH/TO/suttacentral'); process.exit(1); }
    build(process.argv[2]);
}
