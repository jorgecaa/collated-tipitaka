"use strict";

// The two Pāli–Sinhala dictionaries of the panel, Buddhadatta's and the Sumaṅgala, from
// github.com/pnfo/pali-sinhala-dictionary (by permission), copied into public/pali-sinhala/ by
// tools/pali-sinhala/build.mjs and looked up as local-dictionary.js says: an entry is
// {h: headword as the dictionary prints it, in Sinhala script, k: its Roman keys, d: definition
// in Sinhala as HTML}.

import { localDictionary } from './local-dictionary.js';

// DPD gives a lemma by its stem (bhagavant, manas, rājan, satthar, kārin); these dictionaries, as
// the Sinhala grammatical tradition, by another form (bhagavantu, mana, rāja, satthu, kārī), and
// have no headword ending in -ant, -ar or -in: a lemma is looked up in that form too
const STEMS = [[/ant$/, 'antu'], [/as$/, 'a'], [/an$/, 'a'], [/ar$/, 'u'], [/in$/, 'ī']];
export const sinhalaForms = lemma => STEMS.filter(([end]) => end.test(lemma)).map(([end, to]) => lemma.replace(end, to));

export const paliSinhala = {
    bud: localDictionary('./pali-sinhala/buddhadatta', sinhalaForms),
    sum: localDictionary('./pali-sinhala/sumangala', sinhalaForms),
};
