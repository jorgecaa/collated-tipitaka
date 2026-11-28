"use strict";

// The Pali Text Society's Pali-English Dictionary, shown in the PED tab of the dictionary panel.
// A local copy in public/ped/ (tools/ped/fetch.py): index.json, the headwords of each file of
// entries, downloaded once, tells whether the PED has a word, so that a lookup that does not open
// the PED tab downloads nothing more; the entries come, when the tab shows them, from the file of
// about 16 kB that holds them. Its headwords are lemmas: a word of the text is looked up as it is
// and by the lemmas DPD gives for it (the grammar card's answer). When none of them is a headword,
// the headwords spelt alike are taken: the PED and DPD often differ in the length of a vowel, a
// retroflex consonant or ṅ for ṃ (pathavī, PED paṭhavī). Such a match may be another word (ahata,
// PED āhata), so the panel says it is one.

import { getJSON } from './dom.js';

// spelt alike: long vowels as short, retroflex consonants as dental, ṅ as ṃ
const ALIKE = { 'ā': 'a', 'ī': 'i', 'ū': 'u', 'ṭ': 't', 'ḍ': 'd', 'ṇ': 'n', 'ḷ': 'l', 'ṅ': 'ṃ' };
const alike = word => word.replace(/[āīūṭḍṇḷṅ]/g, ch => ALIKE[ch]);
// the initials spelt alike: a headword spelt alike must start with one of them
const INITIALS = { a: ['a', 'ā'], i: ['i', 'ī'], u: ['u', 'ū'], t: ['t', 'ṭ'], d: ['d', 'ḍ'], l: ['l', 'ḷ'] };

let index = null;   // promise of {files: headword → [numbers of its files], spelt: alike key → [headwords]}
const files = new Map();   // number → promise of the entries of that file

function headwordIndex() {
    if (!index) {
        index = getJSON('./ped/index.json').then(chunks => {
            const where = new Map(), spelt = new Map();
            chunks.forEach((headwords, n) => headwords.forEach(h => {
                if (!where.has(h)) {
                    where.set(h, []);
                    const key = alike(h);
                    if (!spelt.has(key)) spelt.set(key, []);
                    spelt.get(key).push(h);   // in the order of the dictionary
                }
                where.get(h).push(n);
            }));
            return { files: where, spelt };
        }, () => { index = null; return null; });   // asked again by the next lookup
    }
    return index;
}

function entriesFile(n) {
    if (!files.has(n)) {
        files.set(n, getJSON(`./ped/entries-${n}.json`).catch(() => { files.delete(n); return []; }));
    }
    return files.get(n);
}

// the headwords for words (the word and its lemmas), from the index alone: {headwords, alike}
// with alike true when they are the headwords spelt alike, none of words being a headword
export async function pedHeadwords(words) {
    const idx = await headwordIndex();
    if (!idx) return { headwords: [], alike: false };
    const found = words.filter((w, i) => idx.files.has(w) && words.indexOf(w) == i);
    if (found.length) return { headwords: found, alike: false };
    const headwords = [];
    for (const word of words) {
        const key = alike(word), initials = INITIALS[key.slice(0, 1)] || [key.slice(0, 1)];
        for (const initial of initials) {
            (idx.spelt.get(key) || []).filter(h => h.slice(0, 1) == initial && !headwords.includes(h)).forEach(h => headwords.push(h));
        }
    }
    return { headwords, alike: true };
}

// their entries, in the order of the headwords: {entries: [{t, d}, …], alike}
export async function pedEntries({ headwords, alike: isAlike }) {
    const idx = await headwordIndex(), entries = [];
    for (const h of headwords) {
        for (const n of (idx && idx.files.get(h)) || []) {
            (await entriesFile(n)).filter(e => e.t == h && !entries.includes(e)).forEach(e => entries.push(e));
        }
    }
    return { entries, alike: isAlike };
}
