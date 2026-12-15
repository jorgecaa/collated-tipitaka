"use strict";

import { isAbortError, abortError, fetchOptions } from './request-manager.js';

// The Monier-Williams Sanskrit-English Dictionary (1899), shown in the MW tab of the dictionary
// panel. Its entries come from the server (GET /mw/entries, server/mw), which reads the local
// database built by tools/mw/build.py. It is a Sanskrit dictionary: a word of the text is looked
// up by the Sanskrit that DPD gives for its entries (the grammar card's answer), as DPD writes it:
//   dharma [dhṛ]                       the word, its root in square brackets
//   akṛtavidha (akṛta + vidha)         the word, its members in round brackets
//   na + kalaha [galh]                 only the members
//   akārṣṭa, akuruta [kṛ]              several words
//   akṛtapuṇyatā < akṛtapuṇya          the word and the one it comes from
//   acelaka (bsk)                      a note in round brackets, left out
// The whole words are looked up first; when none is a headword, the members (longer than two
// letters: na, a, vi… are prefixes); when none of them is, the roots. A word DPD does not know is
// looked up as it is, as a Sanskrit word typed in the search box.

// the words to look up, in the order they are tried: [[whole words], [members], [roots]]
export function sanskritWords(sanskritFields) {
    const whole = [], members = [], roots = [];
    const add = (list, word) => { word = word.trim(); if (word && !list.includes(word)) list.push(word); };
    sanskritFields.forEach(field => {
        let text = field.replace(/\[([^\]]*)\]/g, (_m, root) => { add(roots, root); return ' '; });
        text = text.replace(/\(([^)]*)\)/g, (_m, inside) => {
            if (inside.includes('+')) inside.split('+').forEach(m => add(members, m));
            return ' ';
        });
        text.split(/[,<]/).forEach(part => {
            if (part.includes('+')) part.split('+').forEach(m => add(members, m));
            else add(whole, part);
        });
    });
    return [whole, members.filter(m => m.length > 2 && !whole.includes(m)), roots];
}

// the entries of the first group of words that has any: {entries: [{word, headword, html}, …]},
// or {failed: answer} when the server could not answer (no database, an error)
export async function mwEntries(groups, options = {}) {
    const signal = options.signal;
    if (signal && signal.aborted) throw abortError();
    const words = [].concat(...groups);
    if (!words.length) return { entries: [] };
    let resp, answer;
    try {
        resp = await fetch(`/mw/entries?q=${encodeURIComponent(words.join(','))}`, fetchOptions(signal));
        answer = await resp.json().catch(() => null);
    } catch (e) {
        if (isAbortError(e)) throw e;
        answer = null;
    }
    if (signal && signal.aborted) throw abortError();
    if (!resp || !resp.ok || !answer) return { entries: [], failed: answer || {} };
    for (const group of groups) {
        const entries = answer.entries.filter(e => group.includes(e.word));
        if (entries.length) return { entries };
    }
    return { entries: [] };
}
