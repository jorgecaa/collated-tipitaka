import test from 'node:test';
import assert from 'node:assert/strict';
import { bookOf, placeUnit, placeRow, spreadPlaces, foldedKeys } from '../tools/reference-index/build.mjs';

// a row of the table as the build reads it: the reference, the page of the Myanmar edition as one
// number (null when the table has none) and the title, plain
const ref = (cst, page, title) => ({ cst, page, title });
// the same with what a correction needs: the id of the row and the code of its VRI file
const tableRow = (id, cst, title) => ({ id, code: cst.split(':')[0], cst, page: null, title });
// where the row is placed in the book; peers: the rows with the same reference
const where = (row, book, peers = [row]) => placeUnit(row, peers, book);
// a book whose files are given as arrays of lines
const book = files => bookOf(files.map(([fileId, lines]) => [fileId, lines.join('\n')]));

const sutta = book([['x1', [
    'cha:1:Vaggo',
    'sub:7:Anattalakkhanasuttam',
    'bod:59:ekam <pb M=2.55/> samayam',
]]]);

test('a paragraph under its title: the title is the section, the paragraph the line', () => {
    // the page of the table is the one in force before the line; the line's own mark is the next page
    assert.deepEqual(where(ref('s0303m:59', 20054, 'anattalakkhanasuttam'), sutta),
        { fileId: 'x1', section: 2, line: 3, method: 'paragraph', matched: true });
});

test('the page in force is carried into the next file', () => {
    const [first, second] = book([['x1', ['bod:1:a <pb M=.150/>']], ['x2', ['cha:2:X']]]).records;
    assert.equal(first.before, null);
    assert.equal(first.after, 150);
    assert.equal(second.before, 150);
    assert.equal(second.after, 150);
});

test('a paragraph the text prints within a group', () => {
    const group = book([['x1', ['sub:5:Rupappaccupalakkhanadisuttapancakam', 'bod:617-621:savatthi']]]);
    assert.deepEqual(where(ref('s0303m:618', null, 'rupappaccupalakkhanadisuttapancakam'), group),
        { fileId: 'x1', section: 1, line: 2, method: 'paragraph', matched: true });
});

test('the title of the sutta, not the title of its part', () => {
    const dn = book([['x1', ['cha:2:Samannaphalasuttam', 'sub:Rajamaccakatha', 'bod:150:evam me']]]);
    assert.deepEqual(where(ref('s0101m:150', 10044, 'samannaphalasuttam'), dn),
        { fileId: 'x1', section: 1, line: 3, method: 'paragraph', matched: true });
});

test('the title of a group of paragraphs, above the paragraphs', () => {
    const group = book([['x1', ['sub:1-11:Maradisuttaekadasakam', 'bod:182:a', 'bod:183:b', 'bod:184:c']]]);
    assert.deepEqual(where(ref('s0303m:184', null, 'maradisuttaekadasakam'), group),
        { fileId: 'x1', section: 1, line: 4, method: 'paragraph', matched: true });
});

test('a title the text writes with a letter twice', () => {
    const rule = book([['x1', ['cha:3:Aniyatakandam', 'tit:1:Pathamaaniyatasikkhapadam', 'cen:ime kho', 'cen:uddesam', 'bod:443:tena']]]);
    assert.deepEqual(where(ref('vin01m:443', 284, 'pathamaniyatasikkhapadam'), rule),
        { fileId: 'x1', section: 2, line: 5, method: 'paragraph', matched: true });
});

test("the table's paragraph is the last one of the unit before: the title right below", () => {
    const snp = book([['x1', ['gax:74:raganca', 'gax:75:bhajanti', 'cen:khaggavisāṇasuttaṃ', 'sub:4:Kasibhāradvājasuttam', 'bod:evam']]]);
    assert.deepEqual(where(ref('s0505m:75', null, 'kasibharadvajasuttam'), snp),
        { fileId: 'x1', section: 4, line: 2, method: 'paragraph', matched: true });
});

test('the verses are paragraphs too', () => {
    const verses = book([['x1', ['cha:1:Yamakavaggo', 'gax:1:manopubbaṅgamā <pb M=.13/>', 'gae:dhammā', 'gax:2:asacco']]]);
    assert.deepEqual(where(ref('s0502m:1', 13, 'yamakavaggo'), verses),
        { fileId: 'x1', section: 1, line: 2, method: 'paragraph', matched: true });
});

test('a numbering that starts again in each chapter: the page of the table tells the paragraphs apart', () => {
    const buddhavaṃsa = book([
        ['x1', ['cha:1:Ratanacankamanakandam', 'gax:1:brahmā <pb M=2.299/>']],
        ['x2', ['cha:1:Sumedhapatthanakatha', 'gax:1:sumedho <pb M=2.306/>']],
    ]);
    assert.deepEqual(where(ref('s0511m:1', 20299, 'ratanacankamanakandam'), buddhavaṃsa),
        { fileId: 'x1', section: 1, line: 2, method: 'page', matched: true });
    assert.deepEqual(where(ref('s0511m:1', 20306, 'sumedhapatthanakatha'), buddhavaṃsa),
        { fileId: 'x2', section: 1, line: 2, method: 'page', matched: true });
});

test('without pages, as many paragraphs as rows with the same reference: each row its own, in order', () => {
    const chapters = book([['x1', ['cha:1:First', 'gax:1:a']], ['x2', ['cha:1:Second', 'gax:1:b']]]);
    const first = ref('s0511m:1', null, 'one'), second = ref('s0511m:1', null, 'two');
    assert.deepEqual(where(first, chapters, [first, second]), { fileId: 'x1', section: 1, line: 2, method: 'order', matched: false });
    assert.deepEqual(where(second, chapters, [first, second]), { fileId: 'x2', section: 1, line: 2, method: 'order', matched: false });
});

test('a part of a paragraph that a title opens within it', () => {
    const vinaya = book([['x1', [
        'sub:44:Anapucchaavaranavatthu',
        'bod:108:tena kho pana',
        'cen:anapucchaavaranavatthu nitthitam.',
        'sub:45:Apalalavatthu',
        'bod:tena kho pana chabbaggiya',
        'cen:apalalavatthu nitthitam.',
        'sub:46:Kantakasamaneravatthu',
        'bod:tena kho panayasmato',
        'bod:109:tena kho pana annataro',
    ]]]);
    assert.deepEqual(where(ref('vin02m2:108.1', 118, 'apalalavatthu'), vinaya),
        { fileId: 'x1', section: 4, line: 5, method: 'part', matched: true });
    assert.deepEqual(where(ref('vin02m2:108.2', 119, 'kantakasamaneravatthu'), vinaya),
        { fileId: 'x1', section: 7, line: 8, method: 'part', matched: true });
    // no title of the part within the paragraph: the paragraph itself
    assert.deepEqual(where(ref('vin02m2:108.3', 119, 'no such title'), vinaya),
        { fileId: 'x1', section: 1, line: 2, method: 'paragraph', matched: false });
});

test('0, the text before the first paragraph of a chapter: a title of the text that is the title of the table', () => {
    const rules = book([
        ['x1', ['cha:1:Parajikakandam', 'bod:26:atha kho <pb M=.150/>']],
        ['x2', ['cha:2:Sanghadisesakandam', 'tit:1:Sukkavissatthisikkhapadam', 'bod:1:tena <pb M=.151/>']],
    ]);
    assert.deepEqual(where(ref('vin01m:0', 150, 'sukkavissatthisikkhapadam'), rules),
        { fileId: 'x2', section: 2, line: 3, method: 'title', matched: true });
});

test('chapter.paragraph: the paragraph the chapter numbers so, from its title', () => {
    const khuddaka = book([
        ['x1', ['cha:1:Saranattayam', 'bod:namo']],
        ['x2', ['cha:2:Dasasikkhapadam', 'bod:1:panatipata', 'bod:2:adinnadanam']],
    ]);
    assert.deepEqual(where(ref('s0501m:2.1', 1, 'dasasikkhapadam'), khuddaka),
        { fileId: 'x2', section: 1, line: 2, method: 'chapter', matched: true });
    // paragraph 0: the text right under the title of the chapter
    assert.deepEqual(where(ref('s0501m:1.0', 1, 'saranattayam'), khuddaka),
        { fileId: 'x1', section: 1, line: 2, method: 'chapter', matched: true });
});

test('the paragraphs of a chapter, numbered as printed, go on in the next files', () => {
    const nett = book([
        ['x1', ['cha:3:Niddesavaro', 'bod:4:a', 'bod:1:b']],
        ['x2', ['cha:Nayasamutthanam', 'bod:5:c']],
        ['x3', ['cha:4:Next', 'bod:5:d']],
    ]);
    assert.deepEqual(where(ref('s0519m:3.4', null, ''), nett), { fileId: 'x1', section: 1, line: 2, method: 'chapter', matched: false });
    assert.deepEqual(where(ref('s0519m:3.5', null, ''), nett), { fileId: 'x2', section: 1, line: 2, method: 'chapter', matched: false });
    // the next numbered chapter ends them
    assert.equal(where(ref('s0519m:3.6', null, ''), nett), null);
});

test('the file alone: the first line on the page of the table', () => {
    // the mark that ends a line is the end of the page before it
    const pages = book([['x1', ['cha:1:Vaggo', 'sub:1:Suttam', 'bod:1:evam', 'bod:2:atha <pb M=.121/>', 'bod:3:after']]]);
    assert.deepEqual(where(ref('s0305m', 121, 'nothing'), pages), { fileId: 'x1', section: 0, line: 5, method: 'page', matched: false });
});

test('a line the table points at that is a title is the unit\u2019s own', () => {
    const milinda = book([['x1', ['bod:1:a', '<pb M=.342/>']], ['x2', ['cha:5:Anumanapanho', 'bod:1:b']]]);
    assert.deepEqual(where(ref('s0518m:0', 342, 'nothing'), milinda), { fileId: 'x2', section: 1, line: 1, method: 'page', matched: false });
});

test('no title of the unit: the nearest one when one line lies between, none beyond', () => {
    const one = book([['x1', ['sub:1:Title', 'bod:unnumbered', 'gax:1:x']]]);
    assert.deepEqual(where(ref('s0301m:1', null, 'another'), one), { fileId: 'x1', section: 1, line: 3, method: 'paragraph', matched: false });
    const two = book([['x1', ['sub:1:Title', 'bod:unnumbered', 'bod:unnumbered', 'gax:1:x']]]);
    assert.deepEqual(where(ref('s0301m:1', null, 'another'), two), { fileId: 'x1', section: 0, line: 4, method: 'paragraph', matched: false });
});

test('what cannot be placed is not', () => {
    assert.equal(where(ref('s0303m:9999', null, 'no such title'), sutta), null);
});

test('the numbers a folded group holds', () => {
    // the first number of the range included, unless a row of its own holds it (the build's rule)
    assert.deepEqual(foldedKeys('AN 1.1-10'), ['an1.1', 'an1.2', 'an1.3', 'an1.4', 'an1.5', 'an1.6', 'an1.7', 'an1.8', 'an1.9', 'an1.10']);
    assert.deepEqual(foldedKeys('Dhp 1-20').slice(0, 3), ['dhp1', 'dhp2', 'dhp3']);
    assert.deepEqual(foldedKeys('MN 10'), []);
    assert.deepEqual(foldedKeys('AN 1.10-1'), []);
    // a range over the limit folds its first number only
    assert.deepEqual(foldedKeys('AN 11.1-400'), ['an11.1']);
});

test('a reference of the table one paragraph late: the paragraph of the kathā of the row', () => {
    const kathā = book([['x1', [
        'tit:8:Aṭṭhamavaggo',
        'sub:(83) 11:Kammahetukathā', // the VRI spells the name with u, the table with a
        'bod:546:kammahetu',
        'tit:9:Navamavaggo',
        'sub:(84) 1:Ānisaṃsadassāvīkathā',
        'bod:547:ānisaṃsa',
    ]]]);
    // the table gives ¶547, the first paragraph of the next kathā
    const row = tableRow('Kv I.69', 'x:547', 'kammahetakathā');
    assert.equal(placeUnit(row, [row], kathā).line, 6);
    // its title is right above the paragraph, so the section is that one
    assert.deepEqual(placeRow(row, [row], kathā), { fileId: 'x1', section: 2, line: 3, method: 'paragraph', matched: false });
    // a row without a correction: where its reference says
    const next = tableRow('Kv I.70', 'x:547', 'ānisaṃsadassāvikathā');
    assert.equal(placeRow(next, [next], kathā).line, 6);
});

test('SuttaCentral\u2019s numbers taken as paragraphs: the series where it starts', () => {
    const peyyāla = book([['x1', ['bod:96-622:a', 'bod:623:b', 'bod:626-652:c', 'bod:653-1132:d']]]);
    const row = tableRow('AN 7.645-1124', 'x:645', 'dosādi peyyāla');
    // 645 lies in the block of ¶626-652, the series before
    assert.equal(placeUnit(row, [row], peyyāla).line, 3);
    assert.equal(placeRow(row, [row], peyyāla).line, 4);
});

test('a chapter the VRI abbreviates: its note is the place, without a title of its own', () => {
    const saṃyutta = book([['x1', [
        'tit:8:Gaṅgāpeyyālavaggo',
        'bod:552:a',
        'cen:gaṅgāpeyyālavaggo aṭṭhamo',
        'cen:appamādavaggo vitthāretabbo',
        'gax:tathāgataṃ',
        'tit:12:Oghavaggo',
        'sub:1-10:Oghādisuttadasakaṃ',
        'bod:587-596:pañcimāni',
    ]]]);
    // the table gives the paragraphs of chapter 12
    const row = tableRow('SN 48.83-92', 'x:587', 'oghādisuttadasakaṃ');
    assert.equal(placeUnit(row, [row], saṃyutta).line, 8);
    assert.deepEqual(placeRow(row, [row], saṃyutta), { fileId: 'x1', section: 0, line: 4, method: 'note', matched: false });
    // the text no longer has the line, or has it twice: the build stops
    assert.throws(() => placeRow(row, [row], book([['x1', ['tit:12:Oghavaggo', 'bod:587-596:a']]])), /x1: no lines read "appamādavaggo vitthāretabbo"/);
    assert.throws(() => placeRow(row, [row], book([['x1', ['bod:587:a', 'cen:appamādavaggo vitthāretabbo', 'cen:appamādavaggo vitthāretabbo']]])),
        /x1: 2 lines read "appamādavaggo vitthāretabbo"/);
});

test('a group printed one paragraph per number: each number opens at the paragraph of its number', () => {
    const lines = ['cha:9:Pamādādivaggo', 'bod:81:vuddhi'];
    for (let n = 82; n <= 97; n++) lines.push(`bod:${n}:sutta ${n}`);
    const an = book([['x1', lines]]);
    const row = tableRow('AN 1.82-97', 'x:81', 'pamādādivagga');
    const spread = spreadPlaces(row, placeRow(row, [row], an), an);
    assert.deepEqual(spread.slice(0, 3), [['an1.82', ['x1', 0, 3]], ['an1.83', ['x1', 0, 4]], ['an1.84', ['x1', 0, 5]]]);
    assert.deepEqual(spread[spread.length - 1], ['an1.97', ['x1', 0, 18]]);
    assert.equal(spread.length, 16);
    // a group that is not in the list, or was not placed: nothing
    const other = tableRow('AN 1.98-139', 'x:98', 'nothing');
    assert.deepEqual(spreadPlaces(other, placeRow(other, [other], an), an), []);
    assert.deepEqual(spreadPlaces(row, null, an), []);
    // a paragraph the book numbers twice: the one before the group is not taken
    const twice = book([['x1', ['cha:1:First', 'bod:83:early', 'cha:9:Pamādādivaggo', 'bod:81:vuddhi', 'bod:82:a', 'bod:83:b', 'bod:84:c']]]);
    assert.deepEqual(spreadPlaces(row, placeRow(row, [row], twice), twice), [['an1.82', ['x1', 0, 5]], ['an1.84', ['x1', 0, 7]]]);
});
