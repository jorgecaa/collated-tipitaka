"use strict";

// The question mark under the go-to box (scripts/tree-goto.js): a popup with the VRI notation, the
// abbreviation of each book with its name and one reference. It opens with the pointer on the mark,
// with the keyboard on it or with a tap, stays while the pointer is on it, and closes when both are
// left, with Escape or with a press elsewhere (WCAG 1.4.13, content on hover or focus).

import { qs, create, append, empty, isVisible } from './dom.js';
import { t } from './i18n.js';
import { PT, appSettings } from './settings.js';
import { TextProcessor } from './pali-script.js';
import { escapeLayer, LAYER } from './layers.js';
import { REFERENCE_GROUPS, REFERENCE_PARTS } from './reference-books.js';

const GAP = 6, EDGE = 8;

export const referenceHelp = {
    init() {
        const button = this.button = qs('#goto-notation');
        const popup = this.popup = create('div', { id: 'reference-help', role: 'tooltip' });
        popup.style.display = 'none';
        document.body.appendChild(popup);
        const later = () => { clearTimeout(this.timer); this.timer = setTimeout(() => this.hide(), 250); };
        button.addEventListener('mouseenter', () => this.show());
        button.addEventListener('mouseleave', later);
        popup.addEventListener('mouseenter', () => clearTimeout(this.timer));
        popup.addEventListener('mouseleave', later);
        button.addEventListener('focus', () => this.show());
        button.addEventListener('blur', later);
        button.addEventListener('click', () => this.show());
        const outside = e => { if (!popup.contains(e.target) && !button.contains(e.target)) this.hide(); };
        document.addEventListener('mousedown', outside, true);
        document.addEventListener('touchstart', outside, { capture: true, passive: true });
        window.addEventListener('resize', () => this.hide());
        window.addEventListener('popstate', () => this.hide());   // Back in the mobile reader
        document.addEventListener('ui-language-change', () => this.hide());
        escapeLayer(LAYER.POPUP, () => isVisible(popup), () => this.hide());
    },
    // built each time, in the language and the script of the moment
    show() {
        clearTimeout(this.timer);
        const popup = this.popup;
        if (isVisible(popup)) return;
        empty(popup);
        append(popup, create('p', { class: 'rh-title' }, t('tree.goto-notation')));
        const groups = create('div', { class: 'rh-groups' });
        REFERENCE_GROUPS.forEach(([name, books]) => {
            const list = create('dl', { class: 'rh-list' });
            books.forEach(([reference, book]) => append(list,
                create('div', { class: 'rh-row' }, create('dt', {}, reference), create('dd', {}, PT(book)))));
            append(groups, create('div', { class: 'rh-group' }, create('p', { class: 'rh-band' }, PT(name)), list));
        });
        append(popup, groups);
        const script = appSettings.get('paliScript');
        const part = ([name, number]) => [PT(name), ` ${TextProcessor.basicConvert(String(number), script)}`];
        REFERENCE_PARTS.forEach(([reference, first, second]) => append(popup,
            create('p', { class: 'rh-parts' }, create('b', {}, reference), ' = ', ...part(first), ', ', ...part(second))));
        popup.style.left = popup.style.top = '0px';
        popup.style.display = 'block';
        // under the mark, or over it where there is more room; always whole in the window
        const mark = this.button.getBoundingClientRect(), width = document.documentElement.clientWidth, height = window.innerHeight;
        const below = height - mark.bottom - GAP - EDGE, above = mark.top - GAP - EDGE;
        const under = popup.offsetHeight <= below || below >= above;
        popup.style.maxHeight = `${under ? below : above}px`;
        popup.style.left = `${Math.max(EDGE, Math.min(mark.left, width - popup.offsetWidth - EDGE))}px`;
        popup.style.top = `${under ? mark.bottom + GAP : mark.top - GAP - popup.offsetHeight}px`;
    },
    hide() {
        clearTimeout(this.timer);
        this.popup.style.display = 'none';
        this.popup.style.maxHeight = '';
    },
};
