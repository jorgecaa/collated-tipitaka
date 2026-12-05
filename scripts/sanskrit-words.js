"use strict";

// The words of DPD's Sanskrit fields that a double click looks up in the Monier-Williams, each in
// a span.sanskrit-word (not styled); the rest of the field (+, brackets, commas, a note in round
// brackets, a root's class and meaning) is not looked up.
// Which words those are follows mw.js (sanskritWords), which reads the field as DPD writes it:
//   akṛta (na + kṛta) [kṛ]      the word, its members in round brackets, its root in square ones
//   na + parikṣīṇa [parikṣi]    members only
//   acelaka (bsk)               a note in round brackets (no +): not a word
// and a root field: "√kṣi 1, 5, 9 (destroy)", where only the roots (after √) are words.

const escapeHtml = text => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// runs of letters: what is not a space or one of the signs DPD writes between the words
const WORD = /[^\s+[\](),<>;√]+/g;
// the words in spans, the rest as text (escaped piece by piece: "&lt;" is not a word)
function wrap(text) {
    let html = '', last = 0;
    text.replace(WORD, (word, at) => {
        html += escapeHtml(text.slice(last, at)) + `<span class="sanskrit-word">${escapeHtml(word)}</span>`;
        last = at + word.length;
        return word;
    });
    return html + escapeHtml(text.slice(last));
}

// the Sanskrit field of an entry, as HTML
export function sanskritFieldHtml(text) {
    text = String(text);
    let html = '', last = 0;
    text.replace(/\([^)]*\)/g, (group, at) => {
        html += wrap(text.slice(last, at));
        // members (with +) are words; anything else in round brackets is a note
        html += group.includes('+') ? wrap(group) : escapeHtml(group);
        last = at + group.length;
        return group;
    });
    return html + wrap(text.slice(last));
}

// the Sanskrit root field of an entry or a root, as HTML
export function sanskritRootHtml(text) {
    const parts = String(text).split(/(√[^\s+[\](),<>;√]+)/);
    return parts.map((part, i) => i % 2 ? `√<span class="sanskrit-word">${escapeHtml(part.slice(1))}</span>` : escapeHtml(part)).join('');
}
