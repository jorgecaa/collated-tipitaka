"use strict";

// Sanskrit in Roman letters (as DPD writes it: kṛṣṇa, śvaśrū, saṃtuṣ) in the reader's script, for
// the Sanskrit rows of the grammar card. The reader's converter (pali-script.js) knows the Pāḷi
// letters and, in Sinhala and Devanagari only, those of Sanskrit; the other scripts get here the
// letters they have for Sanskrit. A word with a letter its script has no letter for (Lao has no ṛ,
// Thai and Myanmar no ai and au here) stays in Roman letters, whole.

import { TextProcessor, Script } from './pali-script.js';

// the English words and abbreviations DPD writes among the Pāḷi and Sanskrit words of the card's
// rows (outside brackets) that are spelt with Pāḷi letters: kept in Roman letters, not converted.
// Found by comparing those rows with an English word list (2026-12): "añjeti or añjati", "pr",
// "adj", "masc", "anudaka and anodaka", "see oḍḍeti", "… but (V"
export const ENGLISH_WORDS = new Set(['or', 'and', 'see', 'but', 'pr', 'adj', 'masc']);

// Sinhala's Sanskrit letters in the other scripts: ś ṣ, the vowel ṛ ṝ (on its own, and its sign
// after a consonant), the diphthongs ai au (on their own, and their signs)
const EXTRA = {
    [Script.THAI]: { 'ශ': 'ศ', 'ෂ': 'ษ', 'ඍ': 'ฤ', 'ෘ': 'ฤ', 'ඎ': 'ฤๅ', 'ෲ': 'ฤๅ' },
    [Script.LAOS]: { 'ශ': 'ຨ', 'ෂ': 'ຩ' },
    [Script.MY]: { 'ශ': 'ၐ', 'ෂ': 'ၑ', 'ඍ': 'ၒ', 'ෘ': 'ၖ', 'ඎ': 'ၓ', 'ෲ': 'ၗ' },
    [Script.KM]: { 'ශ': 'ឝ', 'ෂ': 'ឞ', 'ඍ': 'ឫ', 'ෘ': '្ឫ', 'ඎ': 'ឬ', 'ෲ': '្ឬ',
        'ඓ': 'ឰ', 'ෛ': 'ៃ', 'ඖ': 'ឳ', 'ෞ': 'ៅ' },
    [Script.BENG]: { 'ශ': 'শ', 'ෂ': 'ষ', 'ඍ': 'ঋ', 'ෘ': 'ৃ', 'ඎ': 'ৠ', 'ෲ': 'ৄ',
        'ඓ': 'ঐ', 'ෛ': 'ৈ', 'ඖ': 'ঔ', 'ෞ': 'ৌ' },
};
const SANSKRIT_ONLY = /[ශෂඍෘඎෲඓෛඖෞ]/;
// an independent ṛ ṝ ai au after a consonant is its sign (the converter knows the signs of Pāḷi only)
const SIGN = { 'ඍ': 'ෘ', 'ඎ': 'ෲ', 'ඓ': 'ෛ', 'ඖ': 'ෞ' };

// one word of Roman letters in Sinhala, or null if it has a letter the table does not know
function toSinhala(word) {
    // the converter's Roman ṣ is written ş; ṁ is ṃ
    const si = TextProcessor.convertFrom(word.replace(/ṣ/g, 'ş'), Script.RO)
        .replace(/([ක-ෆ])්([ඍඎඓඖ])/g, (_, conso, vowel) => conso + SIGN[vowel]);
    return /[a-zA-Zāīūṛṝṅñṭḍṇḷṃṁśṣşḥ]/.test(si) ? null : si;
}

// a word of Sanskrit in the script, or the word as it is when that cannot be done
export function sanskritWordIn(word, script) {
    if (script == Script.RO || ENGLISH_WORDS.has(word) || !/^[a-zāīūṛṝṅñṭḍṇḷṃṁśṣḥ]+$/.test(word)) return word;
    const si = toSinhala(word);
    if (si === null) return word;
    if (script == Script.SI) return TextProcessor.beautify(si, script);
    if (script == Script.HI || !SANSKRIT_ONLY.test(si)) return TextProcessor.convert(si, script);
    const extra = EXTRA[script];
    if (!extra) return word;
    let out = '';
    for (const ch of si) {
        if (!SANSKRIT_ONLY.test(ch)) out += TextProcessor.basicConvert(ch, script);
        else if (extra[ch]) out += extra[ch];
        else return word;   // a letter this script has none for
    }
    return /undefined/.test(out) ? word : TextProcessor.beautify(out, script);
}
