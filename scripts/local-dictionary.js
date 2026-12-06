"use strict";

// A dictionary of the panel kept as files of the reader (the PED, ped.js; the Pāli–Sinhala
// dictionaries, pali-sinhala.js): <base>/index.json, the keys of each file of entries, downloaded
// once, tells whether the dictionary has a word, so that a lookup that does not open its tab
// downloads nothing more; the entries come, when the tab shows them, from the file that holds
// them (<base>/entries-<n>.json). An entry is found by its keys (k) or, without them, by its
// headword (t). The keys are lemmas in Roman script: a word of the text is looked up as it is and
// by the lemmas DPD gives for it (the grammar card's answer). When none of them is a key, the keys
// spelt alike are taken: dictionaries often differ in the length of a vowel, a retroflex
// consonant or ṅ for ṃ (pathavī, PED paṭhavī). Such a match may be another word (ahata, PED
// āhata), so the panel says it is one.

import { getJSON } from './dom.js';

// spelt alike: long vowels as short, retroflex consonants as dental, ṅ as ṃ
const ALIKE = { 'ā': 'a', 'ī': 'i', 'ū': 'u', 'ṭ': 't', 'ḍ': 'd', 'ṇ': 'n', 'ḷ': 'l', 'ṅ': 'ṃ' };
const alike = word => word.replace(/[āīūṭḍṇḷṅ]/g, ch => ALIKE[ch]);
// the initials spelt alike: a key spelt alike must start with one of them
const INITIALS = { a: ['a', 'ā'], i: ['i', 'ī'], u: ['u', 'ū'], t: ['t', 'ṭ'], d: ['d', 'ḍ'], l: ['l', 'ḷ'] };
const keysOf = entry => entry.k || [entry.t];

// lemmaForms: for a dictionary whose headwords follow another convention than DPD's lemmas, the
// forms of a lemma to look up besides it (applied to every word: a word of the text never ends
// in the stems it rewrites, but one typed in the search box may be a lemma)
export function localDictionary(base, lemmaForms = null) {
    let index = null;   // promise of {files: key → [numbers of its files], spelt: alike key → [keys]}
    const files = new Map();   // number → promise of the entries of that file

    function keyIndex() {
        if (!index) {
            index = getJSON(`${base}/index.json`).then(chunks => {
                const where = new Map(), spelt = new Map();
                chunks.forEach((keys, n) => keys.forEach(h => {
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
            files.set(n, getJSON(`${base}/entries-${n}.json`).catch(() => { files.delete(n); return []; }));
        }
        return files.get(n);
    }

    // the keys for words (the word and its lemmas), from the index alone: {headwords, alike}
    // with alike true when they are the keys spelt alike, none of words being a key
    async function headwords(given) {
        const words = !lemmaForms ? given : given.reduce((all, w) => {
            [w].concat(lemmaForms(w)).forEach(f => { if (!all.includes(f)) all.push(f); });
            return all;
        }, []);
        const idx = await keyIndex();
        if (!idx) return { headwords: [], alike: false };
        const found = words.filter((w, i) => idx.files.has(w) && words.indexOf(w) == i);
        if (found.length) return { headwords: found, alike: false };
        const spelt = [];
        for (const word of words) {
            const key = alike(word), initials = INITIALS[key.slice(0, 1)] || [key.slice(0, 1)];
            for (const initial of initials) {
                (idx.spelt.get(key) || []).filter(h => h.slice(0, 1) == initial && !spelt.includes(h)).forEach(h => spelt.push(h));
            }
        }
        return { headwords: spelt, alike: true };
    }

    // their entries, in the order of the keys, each once: {entries: [entry, …], alike}
    async function entries({ headwords: keys, alike: isAlike }) {
        const idx = await keyIndex(), found = [];
        for (const h of keys) {
            for (const n of (idx && idx.files.get(h)) || []) {
                (await entriesFile(n)).filter(e => keysOf(e).includes(h) && !found.includes(e)).forEach(e => found.push(e));
            }
        }
        return { entries: found, alike: isAlike };
    }

    return { headwords, entries };
}
