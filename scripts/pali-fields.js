"use strict";

// DPD's Pāḷi, which DPD writes in Roman script, in the reader's script: the rows of the grammar
// card (grammar-card.js) and of the Grammar section of the panel's DPD tab (dpd-entry.js), and the
// forms of DPD's inflection tables (dpd-panel.js).

import { paliIn } from './reading-diff.js';
import { TextProcessor } from './pali-script.js';
import { ENGLISH_WORDS } from './sanskrit-script.js';

// text as HTML, as the browser writes a text node
const escapeHtml = value => String(value == null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/ /g, '&nbsp;');

// DPD fields carry a little markup (bold in constructions and commentaries): keep only that
export function dpdHtml(text) {
    return escapeHtml(text).replace(/&lt;(\/?)(b|i|br\s*\/?)&gt;/g, '<$1$2>');
}

const PALI_WORD = /^[a-zāīūṅñṭḍṇḷṃṁ]+$/;
const CAPITAL = /^[A-ZĀĪŪṄÑṬḌṆḶṂ][a-zāīūṅñṭḍṇḷṃṁ]+$/;   // a sentence's first word ("Iti", "So")
// A Pāḷi row in the script: each word of Pāḷi letters converted (a capital only at its start: the
// scripts have no capitals); what is in round brackets (English meanings, sources: "(MNa)",
// "(AN 1.189)"; with brackets, converted too), the tags, the signs (√ + > and the * of a suffix:
// *aka), the ellipses, the numbers, a few English words (ENGLISH_WORDS) and any other word (an abbreviation, Sanskrit ś ṛ ṣ, which the
// Pāḷi scripts lack) as written.
export function paliFieldHtml(text, script, brackets = false) {
    if (script == 'ro') return dpdHtml(text);
    return String(text).split(brackets ? /(<\/?(?:b|i|br\s*\/?)>)/ : /(\([^)]*\)|<\/?(?:b|i|br\s*\/?)>)/)
        .map((part, i) => dpdHtml(i % 2 ? part : paliText(part, script))).join('');
}
// the words of a plain text, as paliFieldHtml converts them
export function paliText(text, script) {
    if (script == 'ro') return text;
    return text.replace(/[^\s\d+\-–>.,;:!?'’"()[\]√<>/=･·*…]+/g, word => ENGLISH_WORDS.has(word) ? word
        : PALI_WORD.test(word) ? paliIn(word, script)
        : CAPITAL.test(word) ? paliIn(word.toLowerCase(), script) : word);
}

export function scriptDigits(html, script) {
    if (script == 'ro') return html;
    return html.replace(/(^|>)([^<]*)/g, (all, start, text) =>
        start + text.replace(/\d/g, digit => TextProcessor.basicConvert(digit, script)));
}

// the signs that belong to the letter before them in the scripts of the reader (vowel signs,
// viramas, anusvāra, tone marks): a bold ending may not start at one of them
const MARK = /[\u0900-\u0903\u093a-\u094f\u0951-\u0957\u0962\u0963\u0981-\u0983\u09bc-\u09d7\u09e2\u09e3\u0d82\u0d83\u0dca-\u0ddf\u0df2\u0df3\u0e31\u0e34-\u0e3a\u0e47-\u0e4e\u0eb1\u0eb4-\u0ebc\u0ec8-\u0ecd\u102b-\u103e\u1056-\u1059\u105e-\u1060\u1062-\u1064\u1067-\u106d\u1071-\u1074\u1082-\u108d\u108f\u109a-\u109d\u17b4-\u17d3\u17dd\u200c\u200d]/;
// the signs that make a conjunct of the letter before and the next (the viramas of Devanagari and
// Bengali, the Myanmar and Khmer stacking signs): bold may not split a conjunct. The Sinhala,
// Thai and Lao viramas and the Myanmar asat are written apart, and a syllable may start after them.
const JOINER = /[\u094d\u09cd\u1039\u17d2]/;

// a form of an inflection table, DPD's stem and its ending in bold (bhikkh<b>u</b>), in the script:
// the form is converted whole, because a stem and an ending converted apart are not the form in a
// script whose vowels are signs of the letter before them (bhikkh + u: භික්ඛ් + උ, not භික්ඛු);
// then the ending is bold from the first letter that differs from the stem's, taken back to the
// start of its syllable
export function inflectedForm(stem, ending, script) {
    const whole = paliIn(stem + ending, script);
    if (!ending) return escapeHtml(whole);
    const alone = paliIn(stem, script);
    let i = 0;
    while (i < whole.length && i < alone.length && whole[i] == alone[i]) i++;
    while (i > 0 && (MARK.test(whole[i] || '') || JOINER.test(whole[i - 1]))) i--;
    return escapeHtml(whole.slice(0, i)) + (i < whole.length ? `<b>${escapeHtml(whole.slice(i))}</b>` : '');
}

// the forms of DPD's inflection tables in root (td: text and <b> endings, forms apart by <br>),
// and the words of the heading of each table ("<b>bhikkhu</b> is <b>u masc</b> declension (like
// <b>bhikkhu</b>)": the first and the third in the script, the second, DPD's name of the pattern,
// translated by pattern: inflectionPattern of dpd-tables.js, given by the panel, so that this module
// needs no catalog). Run before the heading is translated (dpd-tables.js), which may reorder its words.
export function paliInflections(root, script, pattern = text => text) {
    Array.prototype.forEach.call(root.querySelectorAll('p.heading'), heading => {
        const next = heading.nextElementSibling;
        if (!next || !next.matches('table.inflection')) return;
        const words = heading.querySelectorAll('b');
        [words[0], words[2]].forEach(word => { if (word) word.textContent = paliText(word.textContent, script); });
        if (words[1]) words[1].textContent = pattern(words[1].textContent);
    });
    if (script == 'ro') return;
    Array.prototype.forEach.call(root.querySelectorAll('table.inflection td'), cell => {
        const forms = [[]];
        Array.prototype.forEach.call(cell.childNodes, node => {
            if (node.nodeName == 'BR') forms.push([]);
            else forms[forms.length - 1].push(node);
        });
        cell.innerHTML = forms.map(nodes => {
            const stem = nodes.filter(n => n.nodeType == 3).map(n => n.textContent).join('');
            const ending = nodes.filter(n => n.nodeType == 1).map(n => n.textContent).join('');
            return stem.trim() || ending.trim() ? inflectedForm(stem.trim(), ending.trim(), script) : '';
        }).join('<br>');
    });
}
