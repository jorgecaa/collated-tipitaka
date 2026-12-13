"use strict";

// Popup with the critical apparatus of the four editions, shown while the mouse is over an
// underlined (collated) word. The entries come from public/apparatus/<fileId>.json, attached
// to the words by FileDisplay.addApparatus as [n, text, lemma, readings, pages, facs, details].

import { lemmaPieces, paliIn, plainApostrophes, visibleClauses } from './reading-diff.js';
import { t, SOURCE_LANGUAGE, uiLanguage } from './i18n.js';
import { appSettings } from './settings.js';
import { append, create, empty, hide as hideElement, insertBefore, isVisible, on, prepend, qs, qsa, remove, show as showElement } from './dom.js';
import { editionScan, pageMedia, vriPageKey, MS_LICENSE_LABEL, SCAN_TRANSITION_DELAY } from './edition-scan.js';
import { dpdCredit, popupFoot, reportDialog } from './report-dialog.js';
import { frameBusy, frameKept, makePopupFrame, pointerNear, popupBar, resetFrame } from './popup-frame.js';
import { escapeLayer, LAYER } from './layers.js';

const SHOW_DELAY = 600;   // ms over a word before the popup opens (time to start a selection first; 500 until 2026-12-12), as the grammar card
const HIDE_DELAY = 300;   // ms after leaving, so the pointer can move into the popup

// a touch screen: a tap on a word opens its popup at once, and a tap elsewhere closes it
let lastTouch = 0;
document.addEventListener('touchstart', () => { lastTouch = Date.now(); }, true);
export const byTouch = () => Date.now() - lastTouch < 1000;   // the mouse events that follow a tap

// text being selected with the mouse, or selected: the popups do not open over it, since dragging
// across words is selecting them, not asking for them (the button held, or several words left
// selected). One word left selected, as a double click leaves it for the dictionary, does not stop them.
let pressed = false;
document.addEventListener('mousedown', e => { if (e.button == 0 && !byTouch()) pressed = true; }, true);
document.addEventListener('mouseup', () => { pressed = false; }, true);
window.addEventListener('blur', () => { pressed = false; });   // released outside the window
export const selecting = () => !byTouch() && (pressed || /\S\s+\S/.test(String(window.getSelection() || '').trim()));

// closes popup (its root element, with hideNow) on Escape, on a tap outside it and the words of the text
// (the tapped word opens its own), and when the text (or the whole page) scrolls: the popup is fixed
// and would be left away from its word
export function dismissOn(popup) {
    // these listeners run on every scroll and touch of the page: whether the popup is open is read
    // from its inline style (dom.js show and hide set it), which needs no layout, unlike :visible
    const open = () => popup.root.style.display != 'none';
    const active = () => open() || !!popup.requestedWord;
    // Keep the popup in the available reading area when the viewport or dictionary panel changes.
    const place = () => {
        if (open() && popup.word?.getClientRects().length) placePopup(popup.root, popup.word);
    };
    window.addEventListener('dpd:layout', place);
    window.addEventListener('resize', place);
    const within = (target, selector) => !!(target && target.closest && target.closest(selector));
    // Escape, when it is the open layer on top (layers.js); not when pinned
    escapeLayer(LAYER.POPUP, () => active() && !popup.pinned, () => popup.hideNow());
    // a press of the mouse outside it may start a selection: it closes, unless pinned
    document.addEventListener('mousedown', e => {
        if (e.button == 0 && !byTouch() && active() && !popup.root.contains(e.target)
            && !within(e.target, '#edition-scan, #reading-zoom')) popup.hideNow();
    }, true);
    document.addEventListener('touchstart', e => {
        if (active() && !popup.root.contains(e.target)
            && !within(e.target, 'w, .collated-gap, #edition-scan, #reading-zoom')) popup.hideNow();
    }, true);
    document.addEventListener('scroll', e => {
        const anchor = popup.requestedWord || (open() && popup.word);
        if (anchor && (e.target === document
            || (within(e.target, '.tab-content') && e.target.contains(anchor)))) popup.hideNow();
    }, { capture: true, passive: true });
}

// the card causes whose witness's form the note gives: no variant is made (foureditions `unknown`)
const FORM_CAUSES = ['spelling', 'vowel', 'heading'];
const NATIONAL = ['Ee', 'Ce', 'Se', 'Ke'];   // the national editions: their sigla and readings in blue

const WITNESSES = {       // sigla → [printed sigla, interface text key of the edition]
    'Be': ['Bᵉ', 'apparatus.witness.be'], 'Se': ['Sᵉ', 'apparatus.witness.se'], 'Ee': ['Eᵉ', 'apparatus.witness.ee'],
    'Ce': ['Cᵉ', 'apparatus.witness.ce'], 'Ke': ['Kᵉ', 'apparatus.witness.ke'],
    'Ms': ['Mᵉ', 'apparatus.witness.ms'],   // Mahāsaṅgīti: a witness, not a national edition, and without scans
};

// the causes of `unknown` whose edition has the lemma as the base has it
const AS_BASE = ['base', 'infull'];

const noteTerms = {
    omits: 'apparatus.omits', omit: 'apparatus.omit', abbreviates: 'apparatus.abbreviates',
    absent: 'apparatus.absent-reading',
    inserts: 'apparatus.inserts', insert: 'apparatus.insert', throughout: 'apparatus.throughout',
};

export function apparatusNoteText(note) {
    if (uiLanguage === SOURCE_LANGUAGE) return note;
    return note.replace(/(^|[\s;])(?:om\.(?=\s|;|$)|(omits?|abbreviates|absent|inserts?|throughout)(?=\s|[.;,)]|$))/g,
        (_, prefix, term) => prefix + t(term ? noteTerms[term] : 'apparatus.omits'));
}

// text in pieces ([[text, differs], …]) as nodes: the pieces that differ underlined
const diffNodes = pieces => pieces.map(([text, differs]) =>
    differs ? create('span', { class: 'ap-diff' }, text) : document.createTextNode(text));

function witnessLabel(wit) {
    const [base, vl] = wit.split('-');             // "Ce-vl2" → Ce + vl2
    const [sigla, editionKey] = WITNESSES[base] || [wit, ''];
    const edition = editionKey ? t(editionKey) : '';
    if (!vl) return [sigla, edition];
    return [`${sigla} ᵛ·ˡ·${vl.slice(2)}`, t('apparatus.variant-reported-by', { edition })];
}

function frequencyLabel(count) {
    if (count == null) return [];
    const description = t('apparatus.frequency', { count });
    return create('span', { class: 'ap-frequency', title: description, 'aria-label': description },
        t('apparatus.frequency-count', { count }));
}

// the bottom of the window not covered by the dictionary panel at the bottom (phones)
export function visibleBottom() {
    let bottom = window.innerHeight;
    if (!document.body.classList.contains('dpd-bottom')) return bottom;
    for (const id of ['dpd-panel', 'dpd-rail']) {
        const el = document.getElementById(id);
        if (el && el.getClientRects().length) bottom = Math.min(bottom, el.getBoundingClientRect().top);
    }
    return bottom;
}

// the right edge of the free part of the window: the dictionary panel, or the strip it leaves
// when hidden, stands over the right side
export function visibleRight() {
    let right = window.innerWidth;
    // by id, not with a ':visible' selector, which made it test every element of the
    // page (all the words of the text) on each popup
    if (document.body.classList.contains('dpd-bottom')) return right;   // the panel is under the text, not beside it
    for (const id of ['dpd-panel', 'dpd-rail']) {
        const el = document.getElementById(id);
        if (el && el.getClientRects().length) right = Math.min(right, el.getBoundingClientRect().left); // shown, as :visible
    }
    return right;
}

// The abbreviated form of a long compound in the note of the collation ("Cᵉ Sᵉ -paccaya-"), or ''
// when the reading is not one word of more than LONG_WORD letters, or its witnesses give no single
// such form: a form with a hyphen, shorter than the reading, whose letters are in it.
const LONG_WORD = 14;   // more than this many letters: a long compound (12 until 2026-12-12)
function shortForm(reading, forms) {
    const word = plainApostrophes(reading || '').trim();
    if (!word || /\s/.test(word) || word.length <= LONG_WORD) return '';
    const form = (forms[0] || '').trim();
    if (!form || forms.some(f => (f || '').trim() !== form) || /\s/.test(form) || !form.includes('-')
        || form.length >= word.length || !word.includes(form.replace(/-/g, ''))) return '';
    return form;
}

// A long compound of the base written as two words or more (its sandhi undone): the words before the
// last, the part the base shares, abbreviated by "°" ("° pesuññamusāvādānaṃ"), when the base ends
// with that last word (Jorge, 2026-12-12); '' otherwise.
function splitForm(lemma, reading) {
    const base = plainApostrophes(lemma || '').trim(), words = plainApostrophes(reading || '').trim().split(/\s+/);
    if (!base || /\s/.test(base) || base.length <= LONG_WORD || words.length < 2) return '';
    const last = words[words.length - 1];
    return base.endsWith(last) && last.length < base.length ? `° ${last}` : '';
}

// The base cut as a variant's short form cuts the variant: the letters the form leaves out before and
// after are the same in both (the shared start and end of the compound), so the base drops as many.
// '' when they are not shared.
function baseForm(lemma, variant, short) {
    const base = plainApostrophes(lemma || '').trim(), word = plainApostrophes(variant || '').trim();
    if (!base || /\s/.test(base) || base.length <= LONG_WORD) return '';
    const open = short.startsWith('-'), close = short.endsWith('-'), core = short.replace(/^-|-$/g, '');
    let same = 0;   // the letters base and variant share from the start, and from the end
    while (same < Math.min(base.length, word.length) && base[same] === word[same]) same++;
    let sameEnd = 0;
    while (sameEnd < Math.min(base.length, word.length) - same && base[base.length - 1 - sameEnd] === word[word.length - 1 - sameEnd]) sameEnd++;
    for (let at = word.indexOf(core); at >= 0; at = word.indexOf(core, at + 1)) {
        const before = at, after = word.length - at - core.length;
        if ((open ? before > 0 : before === 0) && (close ? after > 0 : after === 0)
            && before <= same && after <= sameEnd && base.length - before - after > 0) {
            return (open ? '-' : '') + base.slice(before, base.length - after) + (close ? '-' : '');
        }
    }
    return '';
}

export function wordZoomButton() {
    const label = t('scan.zoom-in');
    return create('button', { type: 'button', class: 'icon word-zoom icon-zoom-in', 'aria-label': label, title: label });
}

let zoom, activeZoom;

function hideWordZoom(root) {
    if (!activeZoom || activeZoom.root !== root) return;
    activeZoom = null;
    hideElement(zoom);
}

// Enlarge a word or reading in its original font and colour, beside the popup.
export function bindWordZoom(root, textFor) {
    if (!zoom) {
        zoom = create('div', { id: 'reading-zoom', 'aria-hidden': 'true' });
        document.body.appendChild(zoom);
        hideElement(zoom);
    }
    const hide = () => hideWordZoom(root);
    const show = button => {
        const text = textFor(button), style = getComputedStyle(text);
        const margin = 8, right = visibleRight();
        // the whole reading, also where the card shows it shortened ("-paccaya-": data-full)
        zoom.textContent = text.getAttribute('data-full') || text.textContent;
        Object.assign(zoom.style, {
            fontFamily: style.fontFamily, color: style.color,
            maxWidth: `${right - 2 * margin}px`, left: '0px', top: '0px',
        });
        showElement(zoom);
        const pop = root.getBoundingClientRect(), w = zoom.offsetWidth, h = zoom.offsetHeight;
        const left = Math.min(Math.max(margin, pop.left + (pop.width - w) / 2), right - w - margin);
        let top = pop.top - h - 6;
        if (top < margin) top = Math.max(margin, Math.min(pop.bottom + 6, visibleBottom() - h - margin));
        zoom.style.left = `${left}px`;
        zoom.style.top = `${top}px`;
        activeZoom = { root, button };
    };
    on(root, 'mouseenter', '.word-zoom', (e, button) => {
        if (!byTouch()) show(button);
    });
    const leave = (e, button) => {
        if (activeZoom && activeZoom.button === button && (e.type === 'focusout' || !byTouch())) hide();
    };
    on(root, 'mouseleave', '.word-zoom', leave);
    on(root, 'focusout', '.word-zoom', leave);
    on(root, 'click', '.word-zoom', (e, button) => {
        if (!activeZoom || activeZoom.button !== button) show(button);
        else if (byTouch() || e.detail === 0) hide();
    });
    return hide;
}

// The round "?" beside a strip's title: its message, in italics, while the mouse is on it or it has the
// keyboard's focus, and by a tap (Jorge, 2026-12-13). The message is inside the button, so that it goes
// with the card, and fixed, so that the card does not cut it: above the button, or below without room.
function helpButton(message) {
    return create('button', { type: 'button', class: 'ap-help', 'aria-label': message },
        create('i', { class: 'icon icon-circle-question-mark', 'aria-hidden': 'true' }),
        create('span', { class: 'ap-help-text', 'aria-hidden': 'true' }, message));
}

function bindHelp(root) {
    const show = button => {
        const text = qs('.ap-help-text', button), margin = 8, right = visibleRight();
        button.classList.add('ap-help-open');
        text.style.maxWidth = `${Math.min(20 * remPx(), right - 2 * margin)}px`;
        text.style.left = text.style.top = '0px';
        const at = button.getBoundingClientRect(), w = text.offsetWidth, h = text.offsetHeight;
        const top = at.top - h - 4;
        text.style.left = `${Math.max(margin, Math.min(at.left, right - w - margin))}px`;
        text.style.top = `${top >= margin ? top : at.bottom + 4}px`;
    };
    const hide = button => button.classList.remove('ap-help-open');
    on(root, 'mouseenter', '.ap-help', (e, button) => { if (!byTouch()) show(button); });
    on(root, 'mouseleave', '.ap-help', (e, button) => { if (!byTouch()) hide(button); });
    on(root, 'focusin', '.ap-help', (e, button) => { if (!byTouch()) show(button); });
    on(root, 'focusout', '.ap-help', (e, button) => hide(button));
    on(root, 'click', '.ap-help', (e, button) => {
        if (!button.classList.contains('ap-help-open')) show(button);
        else if (byTouch() || e.detail === 0) hide(button);
    });
    root.addEventListener('scroll', () => qsa('.ap-help-open', root).forEach(hide));   // the phone's card scrolls here
}

// the padding and border of root across ([width, height]): max-width and max-height leave them out
// unless it is border-box
function frameExtra(style) {
    if (style.boxSizing == 'border-box') return [0, 0];
    const sum = names => names.reduce((total, name) => total + (parseFloat(style[name]) || 0), 0);
    return [
        sum(['paddingLeft', 'paddingRight', 'borderLeftWidth', 'borderRightWidth']),
        sum(['paddingTop', 'paddingBottom', 'borderTopWidth', 'borderBottomWidth']),
    ];
}

// below the word, or above it if there is no room; always inside the free part of the window,
// narrower and shorter if it does not fit there (its content then scrolls inside)
const WIDEST = 40;   // rem: the width limit for long variant rows or tall content
const remPx = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;

// Each row of readings on one line as far as the card allows (Jorge, 2026-12-11): a reading, its
// magnifier and its count are not broken; the sigla of a row wrap first, and then a black line at
// their left says that those editions go together. Only when a reading alone is wider than the
// card do the readings wrap. Run after every layout of the card and when the reader resizes it.
// The editions of a row on several lines are grouped by a brace at their left, "{" (Jorge,
// 2026-12-12; a straight line until then): drawn by span.ap-brace, its arms and its point in four
// curved strokes (styles/text-styles.css), so that it stretches to any height without bending them.
function fitReadings(root) {
    root.classList.remove('ap-wrap-readings');
    if (root.scrollWidth > root.clientWidth + 1) root.classList.add('ap-wrap-readings');
    qsa('.ap-readings td.ap-sigla', root).forEach(cell => {
        const tops = new Set(qsa('.ap-witness', cell).map(w => Math.round(w.getBoundingClientRect().top)));
        const split = tops.size > 1;
        cell.classList.toggle('ap-sigla-split', split);
        const brace = qs(':scope > .ap-brace', cell);
        if (split && !brace) {
            cell.insertBefore(create('span', { class: 'ap-brace', 'aria-hidden': 'true' },
                create('i', { class: 'ap-brace-top' }), create('i', { class: 'ap-brace-bottom' })), cell.firstChild);
        } else if (!split && brace) remove(brace);
    });
}

// the text a word of the reader is in, or ''
const fileOf = word => word?.closest?.('.tab-content')?.getAttribute('file-id') || '';

export function placePopup(root, word) {
    hideWordZoom(root);
    const margin = 8, bottom = visibleBottom();
    // moved or resized by the reader: it stays where and as large as they left it, unless the
    // dictionary panel at the bottom (phones) covers it: then it goes up, and is shortened if it
    // is taller than the room above the panel
    if (frameKept(root)) {
        showElement(root);
        root.dispatchEvent(new CustomEvent('popup:layout', { bubbles: true }));
        const kept = root.getBoundingClientRect();
        if (bottom < window.innerHeight && kept.bottom > bottom - margin) {
            const extra = frameExtra(getComputedStyle(root))[1];
            if (kept.height > bottom - 2 * margin) root.style.maxHeight = `${bottom - 2 * margin - extra}px`;
            root.style.top = `${Math.max(margin, bottom - margin - root.offsetHeight)}px`;
        }
        return;
    }
    // its word is gone (the text built again in another script): it stays where it is
    if (!word || !document.documentElement.contains(word)) { showElement(root); return; }
    const r = word.getBoundingClientRect();
    let leftEdge = 0, right = visibleRight();
    // Standalone grammar belongs to the text under the pointer in parallel reading.
    const pane = root.id === 'grammar-card' && word.closest('.tab-contents.with-related .tab-content');
    if (pane) {
        const bounds = pane.getBoundingClientRect();
        const left = Math.max(0, bounds.left), edge = Math.min(right, bounds.right);
        if (edge - left >= 12 * remPx()) {
            leftEdge = left;
            right = edge;
        }
    }
    root.style.maxWidth = '';
    root.style.maxHeight = '';
    const style = getComputedStyle(root), [extraX, extraY] = frameExtra(style);
    const widest = parseFloat(style.maxWidth) || Infinity, tallest = parseFloat(style.maxHeight) || Infinity;
    const roomX = right - leftEdge - 2 * margin - extraX;
    const wideLimit = Math.min(roomX, WIDEST * remPx());
    let widthLimit = Math.min(widest, roomX);
    // the whole box, padding and border included, between the margins
    root.style.maxWidth = `${widthLimit}px`;
    const gap = 6;
    const roomY = bottom - 2 * margin;
    const besideWord = Math.max(r.top - margin - gap, bottom - margin - r.bottom - gap);
    const height = pane && besideWord >= 6 * remPx() ? besideWord : roomY;
    root.style.maxHeight = `${Math.min(tallest, height - extraY)}px`;
    root.style.left = '0px';
    root.style.top = '0px';
    showElement(root);
    // Let wide variant rows grow the card before their sigla and readings wrap.
    const variants = qs('.ap-variants', root);
    if (variants && wideLimit > widthLimit) {
        variants.style.width = 'max-content';
        // rounded up: a width rounded down by a fraction of a pixel wraps the row again
        widthLimit = Math.min(wideLimit, Math.max(widthLimit, Math.ceil(variants.getBoundingClientRect().width)));
        variants.style.width = '';
        root.style.maxWidth = `${widthLimit}px`;
    }
    root.dispatchEvent(new CustomEvent('popup:layout', { bubbles: true }));
    // taller than the window: wider, up to WIDEST, before it scrolls inside
    if (wideLimit > widthLimit && root.scrollHeight > root.clientHeight + 1) {
        root.style.maxWidth = `${wideLimit}px`;
        root.dispatchEvent(new CustomEvent('popup:layout', { bubbles: true }));
    }
    const w = root.offsetWidth, h = root.offsetHeight;
    const left = Math.min(Math.max(leftEdge + margin, r.left), right - w - margin);
    let top = r.bottom + gap;
    if (top + h > bottom - margin) top = Math.max(margin, Math.min(r.top - h - gap, bottom - margin - h));
    root.style.left = `${left}px`;
    root.style.top = `${top}px`;
}

class ApparatusPopup {
    constructor() {
        this.showTimer = this.hideTimer = null;
        this.section = null;    // word → promise of a section shown after the readings, or null
        this.showing = 0;       // the latest show: an earlier one still waiting is dropped
        this.pinned = false;    // the red pin: it closes only with its close button
    }

    // The grammar card joins the popup when it is ready (grammar-card.js).
    setSection(section) {
        this.section = section;
    }

    init() {
        this.root = create('div', { id: 'apparatus-popup' });
        document.body.appendChild(this.root);
        hideElement(this.root);
        const keep = () => clearTimeout(this.hideTimer);
        this.root.addEventListener('mouseenter', () => {
            keep();
            editionScan.keepPreview();
        });
        this.root.addEventListener('mouseleave', () => {
            editionScan.leave();
            this.scheduleHide();
        });
        editionScan.init({ onEnter: () => this.hideNow({ keepScan: true }) });
        on(this.root, 'mouseenter', '.ap-scan', (e, sigla) => {
            if (!byTouch()) editionScan.hover(sigla, this.root, this.word);
        });
        on(this.root, 'click', '.ap-scan', (e, sigla) => editionScan.open(sigla, this.root, this.word));
        this.hideZoom = bindWordZoom(this.root, button => button.previousElementSibling);
        // dragged by its bar, resized from its corner; the close button closes only the popup,
        // a pinned scan stays open
        makePopupFrame(this.root, {
            handle: '.pf-bar', right: visibleRight,
            onPin: pinned => { this.pinned = pinned; },
            onClose: () => this.close(),
            onEnd: () => { if (!this.root.matches(':hover')) this.scheduleHide(); },
            onResize: () => fitReadings(this.root),
        });
        // the rows fitted again after each layout and, where the browser can tell, while resized
        this.root.addEventListener('popup:layout', () => fitReadings(this.root));
        if (window.ResizeObserver) new ResizeObserver(() => { if (isVisible(this.root)) fitReadings(this.root); }).observe(this.root);
        // a font that comes after the card was sized (the icons, a bold face) widens its rows: sized again
        if (document.fonts && document.fonts.addEventListener) document.fonts.addEventListener('loadingdone', () => {
            if (isVisible(this.root) && !frameKept(this.root) && this.word) placePopup(this.root, this.word);
        });
        on(this.root, 'click', '.rp-open', () => {
            this.hideNow();
            reportDialog.open(this.word, this.entries);
        });
        dismissOn(this);
        // another interface language: what it shows, again in that language and its script
        // (settings.js has already set the script); the grammar card replaces its own section
        document.addEventListener('ui-language-change', () => this.relabel());
    }

    relabel() {
        if (!isVisible(this.root) || !this.entries) return;
        const { heads, variants } = this.buildSections(this.entries, appSettings.get('paliScript'), fileOf(this.word));
        const section = this.childOf('.gc-card');
        append(empty(this.root), popupBar(this.pinned), heads, section || [], variants, popupFoot(!!section));
    }

    // word: the hovered <w>; entries: its apparatus entries; script: the reading script; now: asked
    // for from the keyboard (the word selected and Enter), opened at once like a tap
    hover(word, entries, script, now = false) {
        if (this.pinned) return;   // pinned: it keeps what it shows
        clearTimeout(this.showTimer);
        if (!entries || !entries.length || document.body.classList.contains('apparatus-hidden')) return;
        if (!now && selecting()) return;
        // an abbreviation (…pe…) opens it only for a note on the abbreviation itself, a one-word lemma;
        // the notes of a longer lemma open from its other words
        if (word.hasAttribute && word.hasAttribute('abbr') && !entries.some(e => !/\s/.test(e[2] || ''))) return;
        const showing = ++this.showing;
        // FileDisplay shares each entry across every word of its lemma.
        const same = isVisible(this.root) && entries.length === this.entries?.length
            && entries.every((entry, index) => entry === this.entries[index]);
        // Keep the variants when moving within a lemma, but update the word's grammar.
        if (same) {
            clearTimeout(this.hideTimer);
            if (word != this.word) {
                this.word = word;
                this.replaceSection(null);
            } else if (this.childOf('.gc-card')) return;
        }
        let section = null;
        if (this.section) {
            Promise.resolve().then(() => this.section(word)).then(card => {
                if (!card || showing != this.showing) return;
                section = card;
                if (this.word === word && isVisible(this.root)) this.replaceSection(card);
            }).catch(error => console.warn('Unable to load grammar for the apparatus popup', error));
        }
        if (same) return;
        const tapped = now || byTouch();
        this.showTimer = setTimeout(() => {
            if (tapped || (word.matches(':hover') && !selecting())) this.show(word, entries, script, section);
        }, tapped ? 0 : SHOW_DELAY);
    }

    leave() {
        clearTimeout(this.showTimer);
        this.scheduleHide();
    }

    scheduleHide() {
        clearTimeout(this.hideTimer);
        // Leaving the previous word only closes its popup. The next word may already be waiting.
        this.hideTimer = setTimeout(() => {
            if (this.root.matches(':hover') || editionScan.hasPointer()) return;
            if (pointerNear(this.root)) return this.scheduleHide();   // just past its edge: looked at again
            this.hide();
        }, editionScan.isOpen() ? SCAN_TRANSITION_DELAY : HIDE_DELAY);
    }

    // hidden at once, and whatever was on its way to it dropped (the grammar card opening elsewhere)
    hideNow({ keepScan = false } = {}) {
        if (this.pinned || frameBusy()) return;
        clearTimeout(this.showTimer);
        clearTimeout(this.hideTimer);
        this.showing++;
        this.hide({ keepScan });
    }

    hide({ keepScan = false } = {}) {
        if (this.pinned || frameBusy()) return;
        hideElement(this.root);
        this.hideZoom();
        if (!keepScan) editionScan.hidePreview();
    }

    // its close button: the only way a pinned popup closes
    close() {
        this.pinned = false;
        this.hideNow();
    }

    // fileId: the text of the entries, for the page of the VRI edition (Bᵉ)
    buildSections(entries, script, fileId = '') {
        // the lemmas at the top, the grammar card in the middle, the readings by edition
        // at the foot, the base's and the variants each under a black strip; with several entries each
        // block of readings carries the number of its entry
        const heads = create('div', { class: 'ap-heads' }), variants = create('div', { class: 'ap-variants' });
        bindHelp(variants);
        for (const [n, noteText, lemma, readings, pages, facs, details] of entries) {
            // Every siglum opens its edition's page on hover (Jorge, 2026-12-11): the scan of Bᵉ
            // (the Sixth Council's, at the note's VRI page), Cᵉ, Eᵉ, Kᵉ and Sᵉ, and the text of Mᵉ
            const pageKey = wit => wit === 'Be' ? vriPageKey(fileId, pages?.[0]) : facs?.[wit] || '';
            const opensPage = (sig, wit, action, reading) => {
                const facsimile = pageKey(wit), media = pageMedia(facsimile);
                if (!facsimile || !(media.scan || media.text)) return sig;
                sig.classList.add('ap-scan');
                sig.setAttribute('edition', wit);
                sig.setAttribute('facs', facsimile);
                sig.setAttribute('scan-action', action);
                sig.setAttribute('scan-reading', reading);
                sig.setAttribute('script', script);
                if (wit !== 'Ms') sig.appendChild(create('i', { class: media.scan ? 'icon icon-eye ap-eye' : 'icon icon-book-open ap-eye' }));
                return sig;
            };
            const entry = create('div', { class: 'ap-entry' });
            variants.appendChild(entry);
            if (entries.length > 1 && n !== null) entry.appendChild(create('div', { class: 'ap-num' }, `#${n}`));
            heads.appendChild(create('div', { class: 'ap-head' },
                // the letters where the lemma differs from a reading of the same word are underlined
                create('span', { class: 'ap-lemma', script }, diffNodes(lemmaPieces(lemma, readings.filter(r => !(details?.unreliable || []).includes(r[0])).map(r => r[1]).filter(Boolean), script))),
                wordZoomButton(),
                n !== null ? create('span', { class: 'ap-num' }, `#${n}`) : [],
            ));
            const table = create('table', { class: 'ap-readings' });
            const notes = [...(details?.notes || [])];
            // witnesses whose edition abbreviates the whole passage and refers the reader to where it is
            // written (Eᵉ «repeat from Vol. I p. 163 … to p. 167»): a row of their own, not "not available"
            const referred = (details?.unknown || []).filter(([, cause]) => cause === 'abbreviated-passage')
                .map(([wit]) => wit);
            // witnesses whose edition does not contain the unit at all (the PTS Therāpadāna ends at
            // vagga 55), or whose collated text does not reach the lemma: on the row of the absent
            // readings (Jorge, 2026-12-13), not "not available"
            const absent = (details?.unknown || []).filter(([, cause]) => cause === 'absent' || cause === 'unreached')
                .map(([wit]) => wit);
            // every other witness the note says nothing of, with the cause the XML gives
            // (`unknown="Ee:base Ke:variant-like-Ce"`): one row per cause, so a witness that was
            // collated is not shown as "not available"
            const unknown = (details?.unknown
                || (details?.unavailable || []).map(wit => [wit, 'unavailable']))
                .filter(([wit]) => !referred.includes(wit) && !absent.includes(wit));
            const clauses = visibleClauses((noteText || '').replace(/^\d+\s+/, ''));
            const rows = new Map();
            if (lemma) rows.set('base', {
                reading: lemma,
                wits: [['Be', details?.baseFreq], ...(details?.concord || []).map(wit => [wit, details.concordFreq?.[wit]]),
                    // the collation reads these as the base (`unknown="Ee:base"`): with the base's sigla;
                    // so too an edition that prints in full what the base abbreviates beside the lemma
                    // (`infull`): it has the lemma's words (Jorge, 2026-12-12)
                    ...unknown.filter(([wit, cause]) => AS_BASE.includes(cause) && !(details?.concord || []).includes(wit)
                        && !readings.some(([w]) => w === wit)).map(([wit]) => [wit, details?.concordFreq?.[wit]])],
            });
            // Variant witnesses with the same reading or silence share one row; an unreliable one
            // (a reading under the collation's threshold or set aside by its verification, `unreliable`)
            // has a row of its own, in the section of the unverified variants
            const unreliable = details?.unreliable || [];
            // a reading that is the passage written in full where the base abbreviates (`inFull`)
            const inFull = details?.inFull || [];
            for (const [wit, reading, silence, freq, note] of readings) {
                const isUnreliable = unreliable.includes(wit);
                const isFull = !!reading && inFull.includes(wit);
                const key = (isUnreliable ? 'u ' : '') + (isFull ? 'f ' : '') + (reading ? `r ${reading}` : `s ${silence}`);
                if (!rows.has(key)) rows.set(key, { reading, silence, wits: [], unreliable: isUnreliable, full: isFull });
                rows.get(key).wits.push([wit, freq]);
                if (note) notes.push([[wit], note]);
            }
            // a witness whose set-aside reading is that of a cited witness (`Ke:variant-like-Ee`)
            // goes in that witness's row
            for (const [wit, , like] of unknown) {
                if (!like) continue;
                const row = like === 'Be' ? rows.get('base')
                    : [...rows.values()].find(({ wits }) => wits.some(([w]) => w === like));
                if (row && !row.wits.some(([w]) => w === wit)) row.wits.push([wit]);
            }
            const given = new Set([...rows.values()].flatMap(({ wits }) => wits.map(([wit]) => wit.split('-')[0])));
            const missing = [...new Set(absent)].filter(wit => !given.has(wit));
            if (missing.length) {
                if (!rows.has('s absent')) rows.set('s absent', { reading: '', silence: 'absent', wits: [] });
                const { wits } = rows.get('s absent');
                wits.push(...missing.map(wit => [wit]));
                wits.sort(([a], [b]) => a < b ? -1 : 1);
            }
            if (rows.size || unknown.length || referred.length || absent.length) entry.appendChild(table);
            // a long compound (one word of more than LONG_WORD letters) is shown as the note of the
            // collation abbreviates it ("-paccaya-"), when every witness of the row has that same form,
            // and the base cut where that form cuts its reading ("-ppaccaya-"); the whole reading on
            // hover, and for finding it on the page (Jorge, 2026-12-12)
            const shortOf = new Map();
            for (const [key, row] of rows) {
                const short = key !== 'base' && (shortForm(row.reading, row.wits.map(([wit]) => clauses[wit]))
                    || splitForm(lemma, row.reading));
                if (short) shortOf.set(key, short);
            }
            const baseShort = [...shortOf].filter(([, short]) => !short.startsWith('°'))
                .map(([key, short]) => baseForm(lemma, rows.get(key).reading, short))
                .find(Boolean) || '';
            const unverified = [];   // the rows of the unreliable readings, put last, under their own strip
            for (const [key, { reading, silence, wits, unreliable: isUnreliable, full: isFull }] of rows) {
                const isBase = key === 'base';
                const cell = create('td', { class: 'ap-sigla' });
                wits.forEach(([wit, freq], i) => {
                    const [sigla, edition] = witnessLabel(wit);   // the edition's name on hover
                    const base = wit.split('-')[0];
                    const isMs = wit === 'Ms';
                    const title = isMs ? `${edition} · ${MS_LICENSE_LABEL}` : edition;
                    const sig = create('span', { class: 'ap-wit', title }, sigla);
                    sig.classList.toggle('ap-national', !isBase && !isUnreliable && NATIONAL.includes(base));
                    const inserted = !isBase && clauses[wit]?.match(/^inserts?\s+(.+)$/);
                    const action = { omits: 'omit', abbreviates: 'abbreviate' }[silence]
                        || silence || (inserted || !lemma ? 'insert' : 'read');
                    opensPage(sig, base, action, silence ? '' : plainApostrophes(inserted?.[1] || reading || ''));
                    if (i) cell.appendChild(document.createTextNode(' '));
                    cell.appendChild(create('span', { class: 'ap-witness' }, sig, frequencyLabel(freq)));
                });
                // the reading in the blue of its sigla, when they are those of the national editions
                const national = !!qs('.ap-national', cell);
                // a reading that is the lemma itself, of four words or more, already written at the head
                // of the entry: "idem" instead (Jorge, 2026-12-12)
                const idem = reading && lemma && lemma.trim().split(/\s+/).length >= 4
                    && plainApostrophes(reading).trim() === plainApostrophes(lemma).trim();
                const short = !idem && (isBase ? baseShort : shortOf.get(key) || '');
                const readingCell = idem ? create('td', { class: 'ap-reading ap-idem' }, t('apparatus.idem'))
                    : reading ? create('td', { class: 'ap-reading' },
                    create('span', { class: 'ap-text', script, title: short ? paliIn(plainApostrophes(reading), script) : null,
                        // the whole reading, which a double click looks up (dpd-word.js), not its short form
                        'data-full': short ? paliIn(plainApostrophes(reading), script) : null },
                        paliIn(plainApostrophes(short || reading), script)),
                    // VRI and the national editions have a magnifier beside the reading.
                    isBase || wits.some(([wit]) => NATIONAL.includes(wit.split('-')[0])) ? wordZoomButton() : [],
                ) : create('td', { class: 'ap-silence' }, silence === 'omits' ? t('apparatus.omits')
                    : silence === 'abbreviates' ? t('apparatus.abbreviates')
                    : silence === 'absent' ? t('apparatus.absent-reading') : silence);
                if (isFull) readingCell.appendChild(create('span', { class: 'ap-in-full' }, ` ${t('apparatus.inFull')}`));
                // A v.l. is a report of another reading, not the edition's own reading.
                // an edition that abbreviates or omits (`absent`, one word for both since foureditions
                // 2026-12-12) attests no reading here: +0 (Jorge, 2026-12-12)
                const count = ['abbreviates', 'omits', 'absent'].includes(silence) ? 0
                    : new Set(wits.map(([wit]) => wit).filter(wit => !wit.includes('-'))).size;
                // an unreliable reading: all in black, its count "?" (Jorge, 2026-12-13); on hover, that it
                // may be wrong and must be checked strictly
                const description = t(isUnreliable ? 'apparatus.unreliableTitle' : 'apparatus.attestation', { count });
                if (isUnreliable) readingCell.title = description;
                const countCell = create('td', { class: 'ap-attestation',
                    title: description, 'aria-label': description }, isUnreliable ? '?' : `+${count}`);
                const tr = create('tr', { class: isBase ? 'ap-base' : isUnreliable ? 'ap-unverified' : national ? 'ap-edition' : null },
                    cell, readingCell, countCell);
                if (isUnreliable) unverified.push(tr);
                else table.appendChild(tr);
            }
            const stated = new Set([...rows.values()].flatMap(({ wits }) => wits.map(([wit]) => wit.split('-')[0])));
            // the sigla of the rows that give no reading of their own: each opens its page at the lemma
            const siglaCell = wits => create('td', { class: 'ap-sigla' }, wits.map((wit, i) => {
                const [siglum, title] = witnessLabel(wit);
                const sig = opensPage(create('span', { class: 'ap-wit', title }, siglum), wit, 'read', plainApostrophes(lemma || ''));
                return [i ? ' ' : '', create('span', { class: 'ap-witness' }, sig)];
            }));
            const passage = [...new Set(referred)].filter(wit => !stated.has(wit));
            if (passage.length) {
                // the siglum opens the page that sends the reader elsewhere, as an omission's does
                const passageCell = create('td', { class: 'ap-sigla' }, passage.map((wit, i) => {
                    const [siglum, edition] = witnessLabel(wit);
                    const sig = create('span', { class: 'ap-wit', title: edition }, siglum);
                    sig.classList.toggle('ap-national', NATIONAL.includes(wit));
                    // what to look for on the page: the PTS prints «(repeat from Vol. I p. 163 …)»
                    opensPage(sig, wit, 'abbreviate', 'repeat');
                    return [i ? ' ' : '', create('span', { class: 'ap-witness' }, sig)];
                }));
                table.appendChild(create('tr', { class: 'ap-abbreviated-passage' }, passageCell,
                    create('td', { colspan: '2' }, create('em', {}, t('apparatus.abbreviated-passage')))));
            }
            const causes = new Map();
            for (const [wit, cause, like] of unknown) {
                if (stated.has(wit) || (AS_BASE.includes(cause) && lemma)) continue;
                // the form of a difference that makes no variant (spelling, vowel, own title) is
                // shown, one row per form; so is
                // the text read on the witness's printed page where it reads otherwise (`pageText`)
                const reading = FORM_CAUSES.includes(cause) ? details?.spelling?.[wit] || ''
                    : cause === 'variant' ? details?.pageText?.[wit] || '' : '';
                const key = `${cause} ${like || ''} ${reading}`;
                if (!causes.has(key)) causes.set(key, { cause, like, reading, wits: [] });
                if (!causes.get(key).wits.includes(wit)) causes.get(key).wits.push(wit);
            }
            for (const { cause, like, reading, wits } of causes.values()) {
                // a difference that makes no variant (spelling, vowel, own title): the reading as the
                // edition prints it, dry, in the reading column, as the rows above (Jorge, 2026-12-08:
                // «en la tarjeta no van comentario, va la lectura seca»)
                if (reading && FORM_CAUSES.includes(cause)) {
                    table.appendChild(create('tr', { class: 'ap-form' }, siglaCell(wits),
                        create('td', { class: 'ap-reading' },
                            create('span', { class: 'ap-text', script }, paliIn(plainApostrophes(reading), script))),
                        create('td', {})));
                    continue;
                }
                const label = t(cause === 'unavailable' ? 'apparatus.unavailable' : `apparatus.unknown.${cause}`);
                const said = create('em', {},
                    like ? `${label} ${t('apparatus.unknown.like', { witness: witnessLabel(like)[0] })}` : label);
                table.appendChild(create('tr', { class: 'ap-unavailable' }, siglaCell(wits),
                    create('td', { colspan: '2' }, reading
                        ? [create('span', { class: 'ap-text', script }, paliIn(plainApostrophes(reading), script)), ' ', said]
                        : said)));
            }
            // the base's reading, the variants and the unverified variants, each under a strip of its own
            // (Jorge, 2026-12-13)
            const strip = (key, help = []) => create('tr', { class: 'ap-strip' }, create('td', { colspan: '3' },
                create('div', { class: 'ap-title' }, t(key), help)));
            const trs = Array.from(table.children), base = trs.find(tr => tr.matches('.ap-base'));
            const firstVariant = trs.find(tr => tr !== base);
            if (base) table.insertBefore(strip('apparatus.base-reading'), base);
            if (firstVariant) table.insertBefore(strip('apparatus.variants'), firstVariant);
            if (unverified.length) append(table, strip('apparatus.unverified', helpButton(t('apparatus.unverified-help'))), unverified);
            if (notes.length) {
                entry.appendChild(create('div', { class: 'ap-notes' },
                    create('div', { class: 'ap-notes-label' }, t('apparatus.notes')),
                    create('ul', {}, notes.map(([witnesses, note]) => create('li', {},
                        create('strong', {}, witnesses.map(wit => witnessLabel(wit)[0]).join(' ')),
                        ' ', create('span', { class: 'ap-dop-error' }, note)))),
                ));
            }
        }
        return { heads, variants };
    }

    show(word, entries, script, section) {
        if (this.pinned) return;
        const { heads, variants } = this.buildSections(entries, script, fileOf(word));
        clearTimeout(this.hideTimer);   // the hide of the word left must not take the new popup away
        editionScan.hidePreview();
        this.word = word;
        this.entries = entries;
        resetFrame(this.root);
        append(empty(this.root), popupBar(false), heads, section || [], variants, popupFoot(!!section));
        this.place(word);
    }

    place(word) {
        placePopup(this.root, word);
    }

    // the first child of the popup that matches selector, or undefined
    childOf(selector) {
        return Array.prototype.filter.call(this.root.children, c => c.matches(selector))[0];
    }

    replaceSection(section) {
        Array.prototype.filter.call(this.root.children, c => c.matches('.gc-card')).forEach(remove);
        qsa('.gc-credit', this.root).forEach(remove);
        if (section) {
            const variants = this.childOf('.ap-variants');
            if (variants) insertBefore(section, variants);
            const foot = qs('.gc-foot', this.root);
            if (foot) prepend(foot, dpdCredit());
        }
        this.place(this.word);
    }
}

export const apparatusPopup = new ApparatusPopup();
