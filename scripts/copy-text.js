"use strict";

// What is copied from the text being read. By default only the Pāli text: the page marks, notes,
// apparatus entries, scan page dividers and translations shown among the words are left out, and
// the number of a paragraph, and that of its sub-paragraph in the margin, is followed by a space
// ("4. Atha kho…", not "4.Atha kho…"), each line
// of the text on a line of its own. The lines not shown (those of a closed section) are left out.
// A selection that starts and ends in translations copies the translations instead, each on a
// line of its own and with its own line breaks. The menu's Copy setting 'references' leaves the
// browser's own copy, with everything shown.

import { appSettings } from './settings.js';
import { locale, t } from './i18n.js';
import { LinkHandler } from './note-tag.js';

// what is shown among the words of the text but is not part of it
const NOT_TEXT = 'pb, n, .page-divider, .line-translation, .translation-credit, .translation-ai-note, .coll-buttons, button';
const NUMBER = '.sub-num, .hangnum, .titnum';
const LINE = 'div[line-ind]';
const TRANSLATION = '.line-translation';

const escapeHtml = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const elementOf = node => node.nodeType == Node.ELEMENT_NODE ? node : node.parentElement;

// the text of one line: spaces as they read, the number apart from the words
function lineText(root) {
    Array.prototype.forEach.call(root.querySelectorAll(NOT_TEXT), el => el.parentNode && el.parentNode.removeChild(el));
    Array.prototype.forEach.call(root.querySelectorAll(NUMBER), el => el.appendChild(document.createTextNode(' ')));
    return root.textContent.replace(/\s+/g, ' ').trim();
}

// the text of one translation: spaces as they read within each of its lines
function translationText(root) {
    Array.prototype.forEach.call(root.querySelectorAll('br'), br => br.parentNode.replaceChild(document.createTextNode('\n'), br));
    return root.textContent.split('\n').map(part => part.replace(/\s+/g, ' ').trim()).filter(Boolean).join('\n');
}

// the elements matching selector that the range touches and that are shown, in order (in the
// columns view, the lines of the first text, then those of the second)
function shownIn(range, selector) {
    const root = elementOf(range.commonAncestorContainer);
    const around = root.closest(selector);
    const touched = around ? [around] : Array.prototype.filter.call(root.querySelectorAll(selector), el => range.intersectsNode(el));
    return touched.filter(el => el.getClientRects().length);
}

// a copy of the part of el that the range selects
function selectedPart(range, el) {
    const part = document.createRange();
    part.selectNodeContents(el);
    if (el.contains(range.startContainer)) part.setStart(range.startContainer, range.startOffset);
    if (el.contains(range.endContainer)) part.setEnd(range.endContainer, range.endOffset);
    const holder = document.createElement('div');
    holder.appendChild(part.cloneContents());
    return holder;
}

export function initCopyText() {
    document.addEventListener('copy', e => {
        const format = appSettings.get('copyFormat');
        if (format == 'references') return;
        const selection = window.getSelection();
        if (!selection || !selection.rangeCount || selection.isCollapsed || !e.clipboardData) return;
        const range = selection.getRangeAt(0);
        const start = elementOf(range.startContainer), end = elementOf(range.endContainer);
        // only a selection within the text being read; the panels and popups copy as the browser does
        if (!start || !end || !start.closest('.tab-content') || !end.closest('.tab-content')) return;
        const translations = start.closest(TRANSLATION) && end.closest(TRANSLATION);
        const passages = [];
        let passage = null;
        for (const el of shownIn(range, translations ? TRANSLATION : LINE)) {
            const text = (translations ? translationText : lineText)(selectedPart(range, el));
            if (!text) continue;
            const file = el.closest('.tab-content').getAttribute('file-id');
            if (!passage || passage.file !== file) {
                passage = { file, line: el.closest(LINE).getAttribute('line-ind'), lines: [] };
                passages.push(passage);
            }
            passage.lines.push(text);
        }
        if (!passages.length) return;
        const attributed = format === 'attribution';
        const plain = [], html = [];
        for (const { file, line, lines } of passages) {
            plain.push(lines.join('\n'));
            html.push(lines.map(text => `<p>${escapeHtml(text).replace(/\n/g, '<br>')}</p>`).join(''));
            if (attributed && file) {
                const credit = t(translations ? 'copy.translation-credit' : 'copy.pali-credit');
                const url = LinkHandler.createLink(file, line, appSettings.get('paliScript'));
                const link = translations ? `${url}&lang=${encodeURIComponent(locale())}` : url;
                plain.push(`${credit}\n${link}`);
                html.push(`<p>${escapeHtml(credit)}<br><a href="${escapeHtml(link).replace(/"/g, '&quot;')}">${escapeHtml(link)}</a></p>`);
            }
        }
        e.clipboardData.setData('text/plain', plain.join(attributed ? '\n\n' : '\n'));
        e.clipboardData.setData('text/html', html.join(''));
        e.preventDefault();
    });
}
