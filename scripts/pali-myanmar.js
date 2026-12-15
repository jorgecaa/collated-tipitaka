"use strict";

// The Pāḷi–Myanmar dictionaries of the panel: the Tipiṭaka Pāḷi-Myanmar Dictionary, U Hoke Sein's,
// the Dhātvattha and the roots (dhatu: looked up by the roots DPD gives for the word, which the
// server finds by their names in the traditional lists of roots), from the database of github.com/pndaza/pali-myanmar-dictionary, answered by
// the server (GET /pali-myanmar/lookup, server/palimyanmar) from server-data/db/pali-myanmar.db
// (tools/pali-myanmar/build.mjs). They are looked up as the local dictionaries are
// (local-dictionary.js): {headwords, entries}, the first only the keys (a lookup that does not
// open the tab asks for no entry), the word and its lemmas in DPD, and the lemmas in the form of
// the Burmese tradition too, which is that of the Sinhala one (bhagavantu, satthu, kārī). An
// entry is {h: headword in Myanmar script, d: its text as HTML, in Myanmar}.
//
// The Pāḷi–Thai Dictionary of Buddhist Terms (pth) is answered alike, from its own database (GET
// /pali-thai/lookup, tools/pali-thai/build.mjs): {h: the Thai term, d: its Thai and English
// definitions as HTML}; it is looked up by the word and its lemmas in DPD only.

import { sinhalaForms } from './pali-sinhala.js';
import { isAbortError, abortError, fetchOptions } from './request-manager.js';

function serverDictionary(book, lemmaForms = sinhalaForms, route = '/pali-myanmar/lookup') {
    async function ask(words, withEntries, signal) {
        if (signal && signal.aborted) throw abortError();
        const q = encodeURIComponent(words.join(','));
        let resp, answer;
        try {
            resp = await fetch(`${route}?d=${book}&q=${q}${withEntries ? '&entries=1' : ''}`, fetchOptions(signal));
            answer = await resp.json().catch(() => null);
        } catch (e) {
            if (isAbortError(e)) throw e;
            answer = null;
        }
        if (signal && signal.aborted) throw abortError();
        if (!resp || !resp.ok || !answer) return { keys: [], alike: false, entries: [], failed: answer || {} };
        return answer;
    }

    async function headwords(given, options = {}) {
        const signal = options.signal;
        const words = given.reduce((all, w) => {
            [w].concat(lemmaForms(w)).forEach(f => { if (!all.includes(f)) all.push(f); });
            return all;
        }, []);
        if (!words.length) return { headwords: [], alike: false };
        const found = await ask(words, false, signal);
        return { headwords: found.keys, alike: found.alike, failed: found.failed };
    }

    async function entries({ headwords: keys, alike }, options = {}) {
        if (!keys.length) return { entries: [], alike };
        const found = await ask(keys, true, options.signal);
        return { entries: found.entries || [], alike };
    }

    return { headwords, entries };
}

export const paliMyanmar = {
    tip: serverDictionary('tip'), hok: serverDictionary('hok'), dvt: serverDictionary('dvt'),
    dhatu: serverDictionary('dhatu', () => []),
};

export const paliThai = serverDictionary('pth', () => [], '/pali-thai/lookup');
