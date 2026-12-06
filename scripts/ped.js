"use strict";

// The Pali Text Society's Pali-English Dictionary, shown in the PED tab of the dictionary panel.
// A local copy in public/ped/ (tools/ped/fetch.py), looked up as local-dictionary.js says: its
// entries are {t: headword, d: definition as HTML}, of about 16 kB a file compressed.

import { localDictionary } from './local-dictionary.js';

const ped = localDictionary('./ped');
export const pedHeadwords = ped.headwords;
export const pedEntries = ped.entries;
