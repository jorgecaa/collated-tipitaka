"use strict";

// The PTS volume that the P page marks of a commentary name. A commentary has no apparatus to read it
// from (editionVolumes in note-tag.js), so it is given here by the text: the letters of its fileId
// ("fa0" → "fa") and the volume number of the mark. A commentary's book is its root text's with "-a"
// ("DN-a": the Sumaṅgalavilāsinī). The Jātaka's, printed with its root text, is not here.
// Only the volumes whose scans there are (tools/edition-scans/commentaries.py builds them).
const THREE = { 1: 'I', 2: 'II', 3: 'III' };
const COMMENTARIES = [
    [['fa', 'fb', 'fc'], 'DN-a', THREE],
    [['ga', 'gb', 'gc'], 'MN-a', { ...THREE, 4: 'IV', 5: 'V' }],
    [['ha', 'hb', 'hc', 'hd', 'he'], 'SN-a', THREE],
    [['ja'], 'Khp-a', { 0: '0' }],
    [['jb'], 'Dhp-a', { 1: 'I' }],
    [['jg'], 'Pv-a', { 0: '0' }],
    [['ji'], 'Thig-a', { 0: '0' }],
    [['4a'], 'Dhs-a', { 0: '0' }],
    [['4d'], 'Pp-a', { 0: '0' }],
    [['4e'], 'Kv-a', { 0: '0' }],
    [['4f'], 'Yam-a', { 0: '0' }],
];
const BY_TEXT = new Map();
COMMENTARIES.forEach(([texts, book, volumes]) => texts.forEach(text => BY_TEXT.set(text, { book, volumes })));

// "fa8", 2 → "DN-a:II"; "" for a text or a volume without scans
export function commentaryVolume(fileId, volume) {
    const text = /^(\d[a-z]|[a-z]+)\d+$/.exec(fileId || '');
    const found = text && BY_TEXT.get(text[1]);
    const number = found && found.volumes[volume];
    return number ? `${found.book}:${number}` : '';
}

// The marks of the Kathāvatthu's commentary number the pages of another printing than the one scanned
// (Minayeff's, 1889): [first mark, what is added to a mark from there on to have its scanned page]. Each
// mark's first words were looked for in the OCR of the pages (2026-12-18); where a page turns at the
// mark it may be the page beside.
const KV_PAGES = [
    [1, 0], [2, -1], [9, -2], [16, -3], [30, -2], [41, -1], [57, -2], [62, -1], [73, 0], [74, -1], [76, 0],
    [88, -1], [89, 0], [104, 1], [118, 0], [121, 1], [123, 0], [124, 1], [127, 0], [130, -1], [135, 0], [136, -1],
    [140, 0], [148, -1], [154, -2], [159, -1], [160, -2], [164, -1], [165, -2], [168, -1], [170, -2], [172, -1], [173, -2],
    [180, -3], [185, -2], [186, -3], [190, -2], [191, -3], [195, -2], [196, -3], [199, -2], [200, -3],
];

// the page of the scans where a mark of a volume ("Kv-a:0") leads
export function commentaryPage(volume, page) {
    if (volume != 'Kv-a:0') return page;
    const found = KV_PAGES.filter(([first]) => first <= page).pop();
    return found ? page + found[1] : page;
}

// the books whose pages are scans only, without a transcription
export const isCommentary = book => /-a$/.test(book);
