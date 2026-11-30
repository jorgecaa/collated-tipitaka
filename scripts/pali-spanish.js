import { getJSON } from './dom.js';

let dictionary;

export function preloadPaliSpanish() {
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
