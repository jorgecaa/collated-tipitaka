// Builds the reference index (data/reference-index.json): for each unit of the table of correspondences
// of foureditions (its data/derived/foureditions.tsv), the place where the unit starts in the reader's
// texts (public/text), under the key of its id (scripts/reference-key.js):
//   [fileId, section, line]
//   section  the 1-based line of the title of the unit, where a section is opened at; 0 when the
//            unit has no title of its own (then its line is opened instead)
//   line     the 1-based line of the unit's first paragraph
// The cst_ref of the table (s0303m:59) names the VRI file and the number of the unit's first
// paragraph, which is not a line of the reader's text by itself:
//   - the paragraphs of verse are gax: lines, the others bod: lines;
//   - in fifteen books the numbers start again in each chapter (Jātaka, Apadāna, Dhammapada…): the
//     page of the Myanmar edition tells them apart (page_myanmar in the table, the <pb M=…/> marks
//     of the text; a page may change inside a line);
//   - some references are the table's own and are not printed in the text: a number within a group
//     the text prints as a range (bod:617-621:); chapter.paragraph in the Khuddakapāṭha and the
//     Nettippakaraṇa (vri.py of foureditions, NUMBER_BY_CHAPTER); paragraph.part, where a title
//     within the paragraph opens a part of it (the Vinaya, the Milindapañha…: PART_BY_TITLE); 0, the
//     text before the first paragraph of a chapter; or the file alone. A title of the table that is
//     a title of the text places the last three.
// A unit that cannot be placed is left out and listed. Every number that a folded group of the table
// holds (AN 1.1-10: AN 1.1, AN 1.5…) leads to where the group starts, unless a row of its own holds
// that number.
// Some references of the table are not where the VRI prints the unit (docs/reference-index/REPORT.md,
// section 8): CORRECTED gives the reference the text has, by the id of the row. A group the VRI prints one
// paragraph per number (EACH_PARAGRAPH) leads each of its numbers to that paragraph.
//
// Usage: node tools/reference-index/build.mjs FOUREDITIONS_DIR

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BOOKS, appFiles } from '../collation-import/build.mjs';
import { TextProcessor, Script } from '../../scripts/pali-script.js';
import { referenceKey } from '../../scripts/reference-key.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const TEXT = path.join(HERE, '..', '..', 'public', 'text');
const OUT = path.join(HERE, '..', '..', 'data', 'reference-index.json');
// where each unit of a text starts, with its reference and its title, for the strip above the text
// that says what is being read (scripts/location-strip.js): {fileId: [[line, id, title], …]}, by line
const UNITS_OUT = path.join(HERE, '..', '..', 'data', 'reference-units.json');

const BY_CHAPTER = new Set(['s0501m', 's0519m']); // the Khuddakapāṭha and the Nettippakaraṇa
const BODY = new Set(['bod', 'gax', 'gae', 'ind', 'uni']); // paragraph lines, as note-tag.js reads them
const TITLE = new Set(['cha', 'tit', 'sub']);              // title lines, as the reader folds them
const SINHALA_RUN = /[ം-ෟ]+/g;
const PAGE_MARK = /<pb\s+M=(?:"([^"]*)"|([^\s>/]+))/g;
const FOLDED = /^(.*?)(\d+)-(\d+)$/; // an id that holds a group: AN 1.1-10, Dhp 1-20
const FOLD_LIMIT = 300;

// References of the table that are not where the VRI prints the unit (docs/reference-index/REPORT.md,
// section 8), by the id of the row:
//   n     the number of the unit's first paragraph, in the file the table names
//   note  the words of the line (cen) with which the VRI abbreviates the chapter of the row, in the file
//         where the reference of the table lies. The VRI prints no title over such a line: the unit is
//         opened at the line
const CORRECTED = {
    // chapters 9-11 of the Indriyasaṃyutta: the table gives them the paragraphs of the chapters printed after
    'SN 48.83-92': { note: 'appamādavaggo vitthāretabbo' },
    'SN 48.93-104': { note: 'balakaraṇīyavaggo vitthāretabbo' },
    'SN 48.105-114': { note: 'esanāvaggo vitthāretabbo' },
    // SuttaCentral's numbers of two peyyāla, taken as paragraphs: the series start at ¶623 and ¶653
    'AN 7.615-644': { n: 623 },
    'AN 7.645-1124': { n: 653 },
    // one paragraph late: the paragraph of the table is the first of the next kathā
    'Kv I.69': { n: 546 },
    'Kv I.79': { n: 616 },
};

// Groups the VRI prints one paragraph per number, which the table refers to by one paragraph: each
// number after the first opens at the paragraph of its number, without a title of its own (checked
// against SuttaCentral's text: REPORT.md, sections 5.2 and 8)
const EACH_PARAGRAPH = new Set(['AN 1.82-97', 'AN 5.303-307']);

// [type, number, text] of a line, as the reader splits it (FileDisplay.lineToParts)
function parts(line) {
    const fields = line.split(':');
    return [fields[0], fields.length > 2 ? fields[1] : '', fields[fields.length - 1]];
}
// the paragraphs a line numbers (one number, or the first and the last of a range), else null
function rangeOf(type, number) {
    if (!BODY.has(type) || !number) return null;
    const numbers = number.split(/[-,]/).filter(s => /^\d+$/.test(s)).map(Number).filter(n => n > 0);
    return numbers.length ? [numbers[0], numbers[numbers.length - 1]] : null;
}
// a page of the Myanmar edition as one number: 2.55 and .13 (volume 0), as the table's 2.0054 and 0.0013
function pageNumber(text) {
    const [volume, page] = text.split('.');
    return (Number(volume) || 0) * 10000 + Number(page || 0);
}
// a title as words alone, for the table's and the text's to be compared
const plain = text => text.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]/g, '');
// a line of the text as words alone: its Sinhala script made Roman, then plain
const wordsOf = text => plain(text.replace(/<[^>]*>/g, ' ').replace(SINHALA_RUN, run => TextProcessor.basicConvert(run, Script.RO)));
// one is the other, or part of it: also without the last vowel ("Niddesavāra", "Niddesavāro"), and
// with a letter the text writes twice read as one ("paṭhamāniyata", "paṭhamaaniyata")
const forms = text => [text, text.replace(/[aeiou]$/, '')].flatMap(form => [form, form.replace(/(.)\1+/g, '$1')]);
const sameTitle = (a, b) => !!a && !!b && forms(a).some(left => forms(b).some(right =>
    Math.min(left.length, right.length) >= 4 && (left.includes(right) || right.includes(left))));

// the lines of the files of a book, in reading order: { fileId, line, type, range, before, after,
// tail, title, words } (before and after: the page in force before the line and after its own page marks;
// tail: whether text follows its last mark, so that the line is on the page the mark names; title:
// plain, for a title line; words: plain, for a line typed cen, which may be named as a correction).
// byNumber: the paragraph lines that number each paragraph; headings: the title lines.
// files: [fileId, text]
export function bookOf(files) {
    const book = { records: [], byNumber: new Map(), headings: [] };
    let page = null; // carried from one file to the next
    for (const [fileId, text] of files) {
        const lines = text.replace(/\r/g, '').split('\n');
        const carried = page, after = [];
        lines.forEach(line => {
            for (const match of line.matchAll(PAGE_MARK)) page = pageNumber(match[1] ?? match[2]);
            after.push(page);
        });
        lines.forEach((line, i) => {
            const [type, number, text] = parts(line);
            const lastMark = line.lastIndexOf('<pb');
            const record = { fileId, line: i + 1, type, number, range: rangeOf(type, number),
                before: i ? after[i - 1] : carried, after: after[i],
                tail: lastMark < 0 || !!line.slice(lastMark).replace(/^<pb[^>]*>/, '').trim(), title: null, words: null, at: book.records.length };
            if (TITLE.has(type)) {
                record.title = wordsOf(text);
                book.headings.push(record);
            } else if (type == 'cen') record.words = wordsOf(text);
            if (record.range) {
                for (let n = record.range[0]; n <= record.range[1]; n++) {
                    if (!book.byNumber.has(n)) book.byNumber.set(n, []);
                    book.byNumber.get(n).push(record);
                }
            }
            book.records.push(record);
        });
    }
    return book;
}

const onPage = (record, page) => page != null && (record.before == page || record.after == page);
const pageOf = record => record.before ?? record.after;
const distance = (record, page) => {
    const at = pageOf(record);
    return at == null || page == null ? Infinity : Math.abs(at - page);
};
// the first paragraph line after the record at position at, in its file
function firstBody(book, at) {
    const { fileId } = book.records[at];
    for (let i = at + 1; i < book.records.length && book.records[i].fileId == fileId; i++) {
        if (BODY.has(book.records[i].type)) return book.records[i];
    }
    return null;
}
// the title of the unit that starts at target, with the title of the table, and where it was found:
//   named   a title of the text that is the title of the table: the nearest one in the block of
//           titles and lines without a number right above the target; else up to TITLE_ABOVE lines
//           higher, over numbered paragraphs too (a group of paragraphs under one title; the frame
//           lines, typed cen, that the Vinaya puts before a rule); else right below, up to the next
//           numbered paragraph (the table's paragraph is then the last one of the unit before)
//   above   no title of the unit's: the nearest title when at most one line lies between
//   none    no title at all: the unit is opened at its line
const TITLE_ABOVE = 12;
export function sectionOf(book, target, title) {
    const records = book.records;
    let nearest = null, between = 0, i;
    for (i = target.at - 1; i >= 0 && records[i].fileId == target.fileId; i--) {
        const record = records[i];
        if (TITLE.has(record.type)) {
            if (sameTitle(record.title, title)) return { section: record, matched: true };
            if (!nearest) nearest = record;
        } else if (nearest || record.range || !BODY.has(record.type)) break; // a numbered paragraph ends the block
        else between++;
    }
    for (; i >= 0 && target.at - i <= TITLE_ABOVE && records[i].fileId == target.fileId; i--) {
        if (TITLE.has(records[i].type) && sameTitle(records[i].title, title)) return { section: records[i], matched: true };
    }
    for (i = target.at + 1; i < records.length && i - target.at <= TITLE_ABOVE && records[i].fileId == target.fileId; i++) {
        const record = records[i];
        if (record.range) break;
        if (TITLE.has(record.type) && sameTitle(record.title, title)) return { section: record, matched: true };
    }
    return { section: nearest && between <= 1 ? nearest : null, matched: false };
}

// the paragraph numbered n. Where several are (a numbering that starts again in each chapter), the
// one on the page of the table; else, as many candidates as rows with the same reference, each row
// its own in order. method: paragraph, page or order
function paragraph(book, n, row, peers) {
    let candidates = book.byNumber.get(n) || [];
    if (candidates.length <= 1) return { target: candidates[0] || null, method: 'paragraph' };
    if (row.page != null) {
        const same = candidates.filter(record => onPage(record, row.page));
        if (same.length == 1) return { target: same[0], method: 'page' };
        if (same.length) candidates = same;
    }
    const k = peers.indexOf(row);
    if (peers.length == candidates.length) return { target: candidates[k], method: 'order' };
    if (row.page != null) return { target: candidates.slice().sort((a, b) => distance(a, row.page) - distance(b, row.page))[0], method: 'page' };
    return { target: candidates[Math.min(k, candidates.length - 1)], method: 'order' };
}
// the part of a paragraph that a title opens within it: from the paragraph to the next numbered one,
// a title of the table, and the text under it
function partOf(book, hit, title) {
    for (let i = hit.at + 1; i < book.records.length; i++) {
        const record = book.records[i];
        if (record.fileId != hit.fileId || record.range) break;
        if (TITLE.has(record.type) && sameTitle(record.title, title)) {
            return { target: firstBody(book, i), section: record, method: 'part', matched: true };
        }
    }
    return null;
}
// chapter.paragraph of a book whose paragraphs are numbered within the chapters: from the chapter's
// title, the paragraph the chapter numbers k (0: the text right under the title); the paragraphs of
// a chapter may go on in the next files, until the next numbered chapter
function inChapter(book, n, k) {
    const digits = String(n), numberOf = record => record.number.replace(/\D/g, '');
    const chapter = book.headings.find(record => record.type != 'sub' && numberOf(record) == digits);
    if (!chapter) return null;
    for (let i = chapter.at + 1; i < book.records.length; i++) {
        const record = book.records[i];
        if (k == 0 && record.fileId == chapter.fileId && BODY.has(record.type)) {
            return { target: record, section: chapter, method: 'chapter', matched: true };
        }
        if (record.type == 'cha' && numberOf(record) && numberOf(record) != digits) break;
        if (record.range && record.range[0] == k) return { target: record, method: 'chapter' };
    }
    return null;
}
// a unit whose reference the table made up: the title of the text that is the title of the table,
// the nearest to the page of the table, and the text under it
function byTitle(book, row) {
    const found = row.title ? book.headings.filter(record => sameTitle(record.title, row.title)) : [];
    if (!found.length) return null;
    const heading = found.slice().sort((a, b) => distance(a, row.page) - distance(b, row.page))[0];
    const target = firstBody(book, heading.at);
    return target && { target, section: heading, method: 'title', matched: true };
}
// the first line on the page of the Myanmar edition that the table gives: the first one that starts
// on it, or whose own page mark is followed by its text (not the mark that ends the page before)
function byPage(book, row) {
    if (row.page == null) return null;
    const target = book.records.find(record => record.before == row.page || (record.tail && record.after == row.page))
        || book.records.find(record => record.before != null && record.before > row.page);
    return target && { target, method: 'page' };
}

// row: { cst (the table's cst_ref), page (its page_myanmar as pageNumber gives it, or null), title
// (plain) }; peers: the rows of the book with the same cst, in the table's order. Returns where the
// unit starts: { fileId, section, line, method, matched }, or null when it cannot be placed
export function placeUnit(row, peers, book) {
    const [code, ref = ''] = row.cst.split(':');
    const [base, part] = ref.split('.');
    const n = Number((base || '').split('-')[0]), k = part != null ? Number(part) : null; // a group: its first
    let hit = null;
    if (n > 0) {
        if (BY_CHAPTER.has(code) && k != null) hit = inChapter(book, n, k);
        else {
            hit = paragraph(book, n, row, peers);
            if (hit.target && k > 0) hit = partOf(book, hit.target, row.title) || hit;
        }
    }
    if (!hit || !hit.target) hit = byTitle(book, row) || byPage(book, row);
    if (!hit || !hit.target) return null;
    let { section, matched = false } = hit;
    if (!section) {
        // a line the table points at that is a title is the unit's own
        if (TITLE.has(hit.target.type)) section = hit.target;
        else ({ section, matched } = sectionOf(book, hit.target, row.title));
    }
    return { fileId: hit.target.fileId, section: section ? section.line : 0, line: hit.target.line, method: hit.method, matched };
}

// the numbers a folded group holds, with their keys: [number, key]. The first number of the range is
// always one (SN 48.93 opens where SN 48.93-104 does, unless a row of its own holds that number); the
// others up to FOLD_LIMIT. Nothing when the id holds one number, or a range that is backwards
function foldedNumbers(id) {
    const fold = id.match(FOLDED);
    if (!fold || Number(fold[3]) <= Number(fold[2])) return [];
    const first = Number(fold[2]), last = Number(fold[3]), end = last - first > FOLD_LIMIT ? first : last;
    const numbers = [];
    for (let n = first; n <= end; n++) {
        const key = referenceKey(fold[1] + n);
        if (key) numbers.push([n, key]);
    }
    return numbers;
}
// the keys of a folded group (AN 1.1-10)
export function foldedKeys(id) {
    return foldedNumbers(id).map(([, key]) => key);
}

// the line (cen) that reads as a correction says, in the file where the reference of the table lies:
// there the VRI abbreviates the chapter of the row. The build stops when the file has no such line, or
// more than one: the text has changed
function byNote(book, fileId, words) {
    const found = book.records.filter(record => record.fileId == fileId && record.words == plain(words));
    if (found.length != 1) throw new Error(`${fileId}: ${found.length || 'no'} line${found.length == 1 ? '' : 's'} read${found.length == 1 ? 's' : ''} "${words}"`);
    return { fileId, section: 0, line: found[0].line, method: 'note', matched: false };
}

// where a row starts in its book: where its reference says, or where CORRECTED says. row: as readTable
// makes it, with code (its VRI file); peers: the rows with the same reference
export function placeRow(row, peers, book) {
    const fix = CORRECTED[row.id];
    if (!fix) return placeUnit(row, peers, book);
    const code = row.code || row.cst.split(':')[0];
    if (fix.n) return placeUnit({ ...row, cst: `${code}:${fix.n}` }, [row], book);
    const table = placeUnit(row, peers, book); // the file the reference of the table lies in
    return table && byNote(book, table.fileId, fix.note);
}

// a group the VRI prints one paragraph per number (EACH_PARAGRAPH), placed at hit: where each number
// of the group starts, [key, [fileId, 0, line]]: at the paragraph of its number, opened at the line,
// since it has no title of its own. A number the text does not print as a paragraph of its own, or
// whose paragraph lies before the group (a numbering that starts again), is left out: it leads to where
// the group starts, as the numbers of other groups do
export function spreadPlaces(row, hit, book) {
    if (!EACH_PARAGRAPH.has(row.id) || !hit) return [];
    const code = row.code || row.cst.split(':')[0];
    const at = place => book.records.findIndex(record => record.fileId == place.fileId && record.line == place.line);
    const start = at(hit);
    return foldedNumbers(row.id).flatMap(([n, key]) => {
        const one = placeUnit({ ...row, cst: `${code}:${n}`, page: null }, [row], book);
        return one && one.method == 'paragraph' && at(one) > start ? [[key, [one.fileId, 0, one.line]]] : [];
    });
}

// the rows of the table: id, book, title (plain), cst, code (its VRI file), page, order
function readTable(dir) {
    const lines = fs.readFileSync(path.join(dir, 'data', 'derived', 'foureditions.tsv'), 'utf8').split(/\r?\n/);
    const column = name => lines[0].split('\t').indexOf(name);
    const at = { id: column('id'), book: column('book'), title: column('title'), cst: column('cst_ref'), page: column('page_myanmar') };
    return lines.slice(1).filter(line => line.trim()).map((line, order) => {
        const fields = line.split('\t');
        const cst = fields[at.cst], page = fields[at.page];
        return { id: fields[at.id], book: fields[at.book], title: plain(fields[at.title]), name: (fields[at.title] || '').trim(), cst,
            code: cst.split(':')[0], page: page ? pageNumber(page) : null, order };
    });
}

function build(dir) {
    const rows = readTable(dir);
    const groups = new Map(); // collated file → its rows
    const without = []; // rows the table gives no VRI file for
    rows.forEach(row => {
        if (BOOKS[row.code]) groups.set(row.code, (groups.get(row.code) || []).concat(row));
        else without.push(row.id);
    });
    const refs = {}, units = {}, spread = new Map(), duplicates = [], report = {}, unplaced = [], untitled = [];
    for (const code of Object.keys(BOOKS)) {   // in the order of the texts
        const group = groups.get(code);
        if (!group) continue;
        const book = bookOf(appFiles(BOOKS[code], fs.readdirSync(TEXT)).map(name => [name.slice(0, -4), fs.readFileSync(path.join(TEXT, name), 'utf8')]));
        group.forEach(row => {
            const peers = group.filter(other => other.cst == row.cst);
            const hit = placeRow(row, peers, book);
            const count = report[row.book] || (report[row.book] = { placed: 0, methods: {}, sections: { named: 0, above: 0, none: 0 } });
            if (!hit) { unplaced.push(row.id); return; }
            count.placed++;
            count.methods[hit.method] = (count.methods[hit.method] || 0) + 1;
            count.sections[hit.matched ? 'named' : hit.section ? 'above' : 'none']++;
            if (!hit.section) untitled.push(row.id);
            // the unit starts at its title, or at its line when it has none
            (units[hit.fileId] || (units[hit.fileId] = [])).push([hit.section || hit.line, row.id, row.name]);
            const key = referenceKey(row.id);
            if (key in refs) duplicates.push(row.id);
            else refs[key] = [hit.fileId, hit.section, hit.line];
            spreadPlaces(row, hit, book).forEach(([other, place]) => { if (!(other in refs)) spread.set(other, place); });
        });
    }
    let folded = 0;
    const own = {}; // group id → its numbers that lead to the paragraph of their number
    rows.forEach(row => foldedNumbers(row.id).forEach(([, key]) => {   // the numbers a folded group holds
        const group = referenceKey(row.id);
        if (group in refs && !(key in refs)) {
            refs[key] = spread.get(key) || refs[group];
            if (spread.has(key)) own[row.id] = (own[row.id] || 0) + 1;
            folded++;
        }
    }));
    const unused = [...Object.keys(CORRECTED), ...EACH_PARAGRAPH].filter(id => !rows.some(row => row.id == id));
    for (const list of Object.values(units)) list.sort((a, b) => a[0] - b[0]);
    return { rows, without, refs, units, duplicates, report, unplaced, untitled, folded, own, unused };
}

const list = (ids, most = 12) => `${ids.slice(0, most).join(', ')}${ids.length > most ? ` … (${ids.length})` : ''}`;

function print({ rows, without, duplicates, report, unplaced, untitled, folded, own, unused }) {
    const placed = Object.values(report).reduce((sum, count) => sum + count.placed, 0);
    const spread = Object.values(own).reduce((sum, n) => sum + n, 0);
    console.log(`${rows.length} rows in the table: ${placed} placed, ${unplaced.length} not placed, ${without.length} with no reference in the table (left out); ${folded} numbers of folded groups: ${folded - spread} lead to where their group starts, ${spread} to the paragraph of their number`);
    const width = Math.max(...Object.keys(report).map(book => book.length));
    for (const [book, { placed, methods, sections }] of Object.entries(report)) {
        console.log(`${book.padEnd(width)}  ${String(placed).padStart(5)}  by ${Object.entries(methods).map(([method, n]) => `${method} ${n}`).join(', ')};  title: ${sections.named} named, ${sections.above} right above, ${sections.none} none`);
    }
    if (unplaced.length) console.log(`\nNot placed (${unplaced.length}): ${list(unplaced, 60)}`);
    if (without.length) console.log(`\nNo reference in the table (${without.length}): ${list(without, 30)}`);
    if (untitled.length) console.log(`\nNo title of their own, opened at their line (${untitled.length}): ${list(untitled, 40)}`);
    if (duplicates.length) console.log(`\nIds with the key of another (${duplicates.length}): ${duplicates.join(', ')}`);
    const each = rows.filter(row => EACH_PARAGRAPH.has(row.id)).map(row => `${row.id} ${own[row.id] || 0} of ${foldedNumbers(row.id).length}`);
    if (each.length) console.log(`\nNumbers of a group at the paragraph of their number: ${each.join('; ')}`);
    if (unused.length) console.log(`\nCorrections without a row in the table (${unused.length}): ${unused.join(', ')}`);
}

function main() {
    const dir = process.argv[2];
    if (!dir) throw new Error('usage: node tools/reference-index/build.mjs FOUREDITIONS_DIR');
    const built = build(dir);
    const json = JSON.stringify({ source: "foureditions, data/derived/foureditions.tsv: each unit's id and the line of public/text where it starts",
        refs: built.refs });
    fs.writeFileSync(OUT, json + '\n');
    const unitsJson = JSON.stringify(built.units);
    fs.writeFileSync(UNITS_OUT, unitsJson + '\n');
    print(built);
    console.log(`Wrote ${path.relative(process.cwd(), OUT)} (${(json.length / 1024).toFixed(0)} kB, ${Object.keys(built.refs).length} keys)`);
    console.log(`Wrote ${path.relative(process.cwd(), UNITS_OUT)} (${(unitsJson.length / 1024).toFixed(0)} kB, ${Object.values(built.units).reduce((n, l) => n + l.length, 0)} units in ${Object.keys(built.units).length} files)`);
}

if (process.argv[1] && path.resolve(process.argv[1]) == fileURLToPath(import.meta.url)) main();
