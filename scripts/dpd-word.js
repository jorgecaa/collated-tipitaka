"use strict";

// The word to look up in the dictionary panel: what a double click or a drag selection picks
// on the page, cleaned and converted to Roman script, which is what dpdict.net expects.
//
// Behaviour kept from the DPD browser extension, where each point fixed a real case:
// - the selection grows to the whole word but never crosses a space, and keeps a closing
//   quote with what follows it (jhānan”ti), while an opening quote or a digit stops it;
// - an em dash separates words (upakkileso’ti—iti), it is not removed and glued;
// - a double click that returns the word twice over (dhammadhamma) gives it once.

import { TextProcessor, Script } from './pali-script.js';

const PUNCTUATION = /[-'‘’“”".,;:!?()[\]{}\\/·‧∙⋅・0-9]/g;
const STOP = /[ \t\n\r.,;:!?()[\]{}\\/*&%$#@+=<>♦—0-9]/;
const SPACE = /[ \t\n\r]/;
const DRAG_MIN = 5; // px the mouse has to move for a selection to count as a drag

export function cleanWord(word) {
    let cleaned = word.replace(/—/g, ' ').replace(PUNCTUATION, '')
        .replace(/\s+/g, ' ').trim().toLowerCase();
    if (cleaned.length >= 6 && cleaned.length % 2 == 0 && cleaned.indexOf(' ') < 0) {
        const half = cleaned.length / 2;
        if (cleaned.slice(0, half) == cleaned.slice(half)) cleaned = cleaned.slice(0, half);
    }
    return cleaned;
}

// in Roman script, whatever script the text is shown in
export function toRoman(text) {
    return TextProcessor.convert(TextProcessor.convertFromMixed(text), Script.RO).trim();
}

const isStop = ch => !ch || STOP.test(ch);
const isSpace = ch => !ch || SPACE.test(ch);
const isInline = el => window.getComputedStyle(el).display == 'inline';

// the next (or previous) text node inside the same block; null at a block edge or a <br>
function neighbourText(node, forward) {
    let current = node;
    while (current) {
        const next = forward ? current.nextSibling : current.previousSibling;
        if (!next) {
            current = current.parentElement;
            if (current && !isInline(current)) return null;
            continue;
        }
        current = next;
        if (current.nodeType == Node.TEXT_NODE) return current;
        if (current.nodeType == Node.ELEMENT_NODE) {
            if (!isInline(current) || current.tagName == 'BR') return null;
            const walker = document.createTreeWalker(current, NodeFilter.SHOW_TEXT, null, false);
            const text = forward ? walker.firstChild() : walker.lastChild();
            if (text) return text;
        }
    }
    return null;
}

// grows the selection to the whole word under it
function expandToWord(selection) {
    if (!selection.rangeCount) return;
    const range = selection.getRangeAt(0);
    if (range.startContainer != range.endContainer) return; // spans several nodes: kept as it is
    let startNode = range.startContainer, endNode = startNode;
    if (startNode.nodeType != Node.TEXT_NODE) return;
    let start = range.startOffset, end = range.endOffset;

    // the browser's double click may take the space after the word
    while (start < end && isSpace(startNode.nodeValue[start])) start++;
    while (end > start && isSpace(endNode.nodeValue[end - 1])) end--;

    for (;;) {
        const text = startNode.nodeValue;
        while (start > 0 && !isStop(text[start - 1])) start--;
        if (start > 0) break;
        const prev = neighbourText(startNode, false);
        const last = prev && prev.nodeValue ? prev.nodeValue[prev.nodeValue.length - 1] : '';
        if (!last || isStop(last) || isSpace(last)) break;
        startNode = prev;
        start = prev.nodeValue.length;
    }
    for (;;) {
        const text = endNode.nodeValue;
        while (end < text.length && !isStop(text[end])) end++;
        if (end < text.length) break;
        const next = neighbourText(endNode, true);
        const first = next && next.nodeValue ? next.nodeValue[0] : '';
        if (!first || isStop(first) || isSpace(first)) break;
        endNode = next;
        end = 0;
    }
    try {
        selection.setBaseAndExtent(startNode, start, endNode, end);
    } catch (e) {
        console.error('Could not expand the selection to a word', e);
    }
}

// controls of the reader and of the panel never start a lookup; nor do the translations under
// the paragraphs (E-Piṭaka) and their notices: no dictionary here has words in those languages;
// nor the sub-paragraph numbers in the margin, text that is selected to be copied, not a word, nor
// the paragraph numbers (a double click on one aligns the text and its commentary: pitaka-tabs.js)
// the parts of the grammar card and the apparatus popup that are not Pāḷi, so a double click on them
// looks nothing up: the labels of the card's rows, the meanings (DPD's, its English, the NCPED's or the
// Pāli–Spanish), the literal meaning, the root's name and meaning, the notes, the Grammar row and its
// table; the sigla, counts and notes of the apparatus, and the foot of both (Jorge, 2026-12-14)
const NOT_PALI = '.gc-rows td:first-child, .gc-meaning, .gc-meaning-en, .gc-literal, .gc-ncped, .gc-pali-spanish, '
    + '.gc-root-head, .gc-notes, .gc-grammar, .gc-foot, '
    + '.ap-sigla, .ap-attestation, .ap-silence, .ap-in-full, .ap-num, .ap-title, .ap-strip, .ap-notes';
function isControl(target) {
    return /^(INPUT|TEXTAREA|SELECT|BUTTON)$/.test(target.tagName) ||
        !!target.closest('button, a.button, .dpd-search, .dpd-menu') ||
        !!target.closest('.line-translation, .translation-ai-note, .translation-credit, .sub-num, .hangnum') ||
        !!target.closest(NOT_PALI) ||
        isParallelNotIndic(target);
}

// The parallels (their list, and the tab with the text of one) look nothing up but their Sanskrit and
// Prakrit (Gāndhārī among them), marked by their lang: not the Chinese, Tibetan or English, nor a
// reference, a note or a heading (Jorge, 2026-12-14)
const INDIC = /^(san|pra|pgd)$/;
function isParallelNotIndic(target) {
    if (!target.closest('#parallels-list, .parallel-page')) return false;
    const marked = target.closest('[lang]');
    return !marked || !INDIC.test(marked.getAttribute('lang')) || !!target.closest('.parallel-ref');
}

// A word picked in a shortened reading of the apparatus popup ("-paccaya-", "° pesuñña…"): its
// whole word in the reading (data-full), the one that holds the letters picked; the first word for a
// pick with no letters of its own ("°")
function fullWord(text, target) {
    const holder = target && target.closest && target.closest('[data-full]');
    if (!holder) return text;
    const words = holder.getAttribute('data-full').split(/\s+/).filter(Boolean);
    const core = text.replace(/[-°\s]/g, '');
    return (core && words.find(w => w.includes(core))) || words[0] || text;
}

/**
 * Calls onWord(text, target) for a double click, or a drag that selects one word, anywhere on the
 * page, with target the element the mouse was on. A drag inside the panel is left alone: there it
 * selects text to copy.
 */
export function watchSelections(panelRoot, onWord) {
    let downX = 0, downY = 0;
    document.body.addEventListener('mousedown', e => { downX = e.clientX; downY = e.clientY; });
    document.body.addEventListener('mouseup', e => {
        if (isControl(e.target) || panelRoot.contains(e.target)) return;
        if (Math.abs(e.clientX - downX) <= DRAG_MIN && Math.abs(e.clientY - downY) <= DRAG_MIN) return;
        if (!window.getSelection().toString().trim()) return;
        setTimeout(() => { // the selection is final once this mouseup has been handled
            const text = window.getSelection().toString().trim();
            // one word only: a longer selection is text being selected to copy, not a lookup
            // (a phrase is looked up by typing it in the panel's search box)
            if (text && !/\s/.test(text)) onWord(fullWord(text, e.target), e.target);
        }, 10);
    });
    document.body.addEventListener('dblclick', e => {
        if (isControl(e.target)) return;
        const selection = window.getSelection();
        expandToWord(selection);
        const text = selection.toString().trim();
        if (text && !/^[⇅▲▼]$/.test(text)) onWord(fullWord(text, e.target), e.target); // the sort arrows of a table header
    });
}
