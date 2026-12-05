"use strict";

// The words of DPD's Sanskrit fields that a double click looks up in the Monier-Williams, each in
// a span.sanskrit-word (not styled); the rest of the field (+, brackets, commas, a note in round
// brackets, a root's class and meaning) is not looked up.
// Which words those are follows mw.js (sanskritWords), which reads the field as DPD writes it:
//   akṛta (na + kṛta) [kṛ]      the word, its members in round brackets, its root in square ones
//   na + parikṣīṇa [parikṣi]    members only
//   acelaka (bsk)               a note in round brackets (no +): not a word
// and a root field: "√kṣi 1, 5, 9 (destroy)", where only the roots (after √) are words.

import { sanskritWordIn } from './sanskrit-script.js';

const escapeHtml = text => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// runs of letters: what is not a space or one of the signs DPD writes between the words
const WORD = /[^\s+[\](),<>;√]+/g;
// a word in its span: in the script, with its Roman form for the MW (data-roman), which has its
// headwords in Roman letters
function wordHtml(word, script) {
    const shown = sanskritWordIn(word, script);
    return shown == word ? `<span class="sanskrit-word">${escapeHtml(word)}</span>`
        : `<span class="sanskrit-word" data-roman="${escapeHtml(word).replace(/"/g, '&quot;')}">${escapeHtml(shown)}</span>`;
}

// the words in spans, the rest as text (escaped piece by piece: "&lt;" is not a word)
function wrap(text, script) {
    let html = '', last = 0;
    text.replace(WORD, (word, at) => {
        html += escapeHtml(text.slice(last, at)) + wordHtml(word, script);
        last = at + word.length;
        return word;
    });
    return html + escapeHtml(text.slice(last));
}

// the Sanskrit field of an entry, as HTML; script: the one its words are shown in (sanskrit-script.js)
export function sanskritFieldHtml(text, script = 'ro') {
    text = String(text);
    let html = '', last = 0;
    text.replace(/\([^)]*\)/g, (group, at) => {
        html += wrap(text.slice(last, at), script);
        // members (with +) are words; anything else in round brackets is a note
        html += group.includes('+') ? wrap(group, script) : escapeHtml(group);
        last = at + group.length;
        return group;
    });
    return html + wrap(text.slice(last), script);
}

// the Sanskrit root field of an entry or a root, as HTML; its class and meaning as written
export function sanskritRootHtml(text, script = 'ro') {
    const parts = String(text).split(/(√[^\s+[\](),<>;√]+)/);
    return parts.map((part, i) => i % 2 ? `√${wordHtml(part.slice(1), script)}` : escapeHtml(part)).join('');
}
