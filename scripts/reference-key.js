"use strict";

// The key of a reference in the reference index (data/reference-index.json, built by
// tools/reference-index/build.mjs from the table of foureditions): the number of a text in the VRI
// edition, as the table writes it (its id: SN 22.59, Vin I.1, Dhp 1-20, Nidd II 1) and as a reader
// may write it. The build of the index and the go-to box of the tree (scripts/tree-goto.js) both
// make a key with this, so that they agree on what is the same reference. Changing it changes the
// keys: the index must be rebuilt.

// the books of the table, as the steps below write them; the longest is tried first (snp before sn)
const BOOKS = ['sn', 'an', 'dn', 'mn', 'vin', 'snp', 'dhp', 'khp', 'ud', 'iti', 'vv', 'pv', 'cp', 'ja',
    'thag', 'thig', 'tha-ap', 'thi-ap', 'bv', 'mil', 'nidd', 'ps', 'nett', 'pet', 'dhs', 'vibh', 'dhatuk',
    'kv', 'yam', 'patth'].sort((a, b) => b.length - a.length);
// how a reference is cited in its own case, read as another book: Sn is the Suttanipāta (SN, sn: the
// Saṃyutta Nikāya), and one letter stands for a nikāya when a number follows (either case)
const ALIASES = [['d', 'dn'], ['m', 'mn'], ['s', 'sn'], ['a', 'an']];
const ROMAN = { i: 1, ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9, x: 10 };
// the volume of the Vinaya and the Abhidhamma books, in Roman numerals, right after the book
const VOLUME = /^(viii|vii|vi|iv|iii|ii|ix|i|x)(?=[.\d]|$)/;

// text: a reference as written. Returns its key (sn22.59, vin1.1, snp1.2, dhp1-20), or null when it
// does not begin with the code of a book. Spaces, case and diacritics are not significant; a Roman
// volume is read as a number (Vin I.1 = Vin 1.1).
export function referenceKey(text) {
    let key = String(text).trim().replace(/\s+/g, '').replace(/[\u2013\u2014]/g, '-').replace(/[.,;:]+$/, '');
    // Sn cited as such is the Suttanipāta; SN and sn are the Saṃyutta Nikāya
    if (key.startsWith('Sn') && /^\d/.test(key.slice(2))) key = 'Snp' + key.slice(2);
    key = key.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
    for (const [from, to] of ALIASES) {
        if (key.startsWith(from) && /^\d/.test(key.slice(from.length))) {
            key = to + key.slice(from.length);
            break;
        }
    }
    const book = BOOKS.find(code => key.startsWith(code));
    if (!book) return null;
    const rest = key.slice(book.length), volume = rest.match(VOLUME);
    return book + (volume ? ROMAN[volume[1]] + rest.slice(volume[1].length).replace(/^(?=\d)/, '.') : rest);
}
