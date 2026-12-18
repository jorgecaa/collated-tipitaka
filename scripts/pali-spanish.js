import { getJSON } from './dom.js';

// Off until the licence of the 2009 dictionary is known to allow publishing it (Jorge, 2026-12-18): the
// Spanish card shows no row of it and its file is not asked for. To turn it on again, also empty
// HELD_BACK in vite.config.js, which keeps the file out of the build.
const ENABLED = false;

let dictionary;

export function preloadPaliSpanish() {
    if (!ENABLED) return Promise.resolve(null);
    if (!dictionary) {
        dictionary = getJSON('/json/pali-espanol-2009.json').catch(() => null);
    }
    return dictionary;
}

export async function paliSpanishSenses(lemma) {
    const entries = await preloadPaliSpanish();
    const key = lemma.normalize('NFC').toLowerCase().replace(/ṁ/g, 'ṃ');
    const senses = entries && Object.prototype.hasOwnProperty.call(entries, key) ? entries[key] : [];
    return senses.length ? [{ grammar: '', senses }] : [];
}
