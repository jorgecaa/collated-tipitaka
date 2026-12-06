"use strict";

// The two Pāli–Sinhala dictionaries of the panel, Buddhadatta's and the Sumaṅgala, from
// github.com/pnfo/pali-sinhala-dictionary (by permission), copied into public/pali-sinhala/ by
// tools/pali-sinhala/build.mjs and looked up as local-dictionary.js says: an entry is
// {h: headword as the dictionary prints it, in Sinhala script, k: its Roman keys, d: definition
// in Sinhala as HTML}.

import { localDictionary } from './local-dictionary.js';

export const paliSinhala = {
    bud: localDictionary('./pali-sinhala/buddhadatta'),
    sum: localDictionary('./pali-sinhala/sumangala'),
};
