"use strict";

// Dictionary panel: the entries for the word double-clicked or selected in the reader, or typed
// in its own search box, in one of its dictionaries, one tab each:
//   DPD  the Digital Pāḷi Dictionary. It looks and behaves like the DPD browser extension,
//        rewritten for the reader (the extension's code is CC BY-NC-SA). Its data comes from the
//        server's own extraction of DPD (GET /dpd/entry?q=<word in Roman script>, replaced each
//        month), laid out by dpd-entry.js; the large sections (inflections, families, frequency,
//        the tables of a root) are asked for when they are opened (GET /dpd/part). A server
//        without the extraction answers 503 dpd-panel-missing (one older than it, 404), and the tab asks dpdict.net
//        through the server (GET /dpd/search_json → {summary_html, dpd_html}); in those pages the
//        play buttons are removed, as the reader has no audio (the IPA stays).
//   Buddhadatta, Sumaṅgala  the two Pāli–Sinhala dictionaries, from their local copy
//        (pali-sinhala.js): looked up as the PED.
//   Tipiṭaka, Hoke Sein, Dhātvattha  three Pāḷi–Myanmar dictionaries, from the server's local
//        database (pali-myanmar.js): looked up as the PED.
//   Pāḷi–Thai  Noppon Suwanpanich's Dictionary of Buddhist Terms (Thai and English), from the
//        server's local database (pali-myanmar.js, paliThai): looked up as the PED.
//   Roots  the Pāḷi roots with their senses in Myanmar, from the same database: looked up by the
//        roots DPD gives for the word.
//   PED  the Pali Text Society's Pali-English Dictionary, from its local copy (ped.js): the
//        entries of the word itself and of the lemmas DPD gives for it.
//   MW   the Monier-Williams Sanskrit-English Dictionary, from the server's local database
//        (mw.js): the entries of the Sanskrit DPD gives for the word.
//   DoP  A Dictionary of Pāli (Margaret Cone), gandhari.org in a frame, relayed by the server
//        (dop.js), opened at the first lemma DPD gives for the word, or at the word itself.
//   CPD  A Critical Pāli Dictionary, cpd.uni-koeln.de in a frame, relayed by the server (cpd.js) in
//        the same way and opened at the same lemma.
// At most MAX_TABS of them are tabs, chosen in the settings (DPD always); until the reader
// chooses, those of the interface language (DEFAULT_TABS). A word chosen in the reader's text
// outside the panel opens in DPD, whatever tab is open; this and pressing a tab are the only
// events that change the active tab: the back and forward arrows walk the words shown in the
// tab open and never change it. A word double-clicked in the entry shown in the panel is looked up
// in the active dictionary tab, and a word of a DoP or CPD frame in that same frame's tab; the
// lemma comes from DPD. A word typed in the search box is looked up in the tab open
// (Jorge, 2026-12-14). A dictionary without the word stays active and says the word does not
// appear in the dictionary (Jorge, 2026-12-15).
// The DPD tab asks the local Spanish edition through the relay when the interface is in Spanish.

import { appSettings, PT } from './settings.js';
import { t, UT, uiLanguage, serverMessage } from './i18n.js';
import { cleanWord, toRoman, watchSelections } from './dpd-word.js';
import { grammarCard } from './grammar-card.js';
import { pedHeadwords, pedEntries } from './ped.js';
import { paliSinhala } from './pali-sinhala.js';
import { paliMyanmar, paliThai } from './pali-myanmar.js';
import { sanskritWords, mwEntries } from './mw.js';
import { dopPage } from './dop.js';
import { cpdPage } from './cpd.js';
import { renderAnswer, suggestionsHtml } from './dpd-entry.js';
import { inflectionPattern, localizeDpdTables } from './dpd-tables.js';
import { paliInflections, paliText } from './pali-fields.js';
import { qs, qsa, create, append, fromHtml, empty, remove, show, hide, toggle } from './dom.js';
import { setDictionaryHtml } from './dictionary-html.js';
import { escapeLayer, LAYER } from './layers.js';
import { RequestManager, makeAbortController, isAbortError, abortError, fetchOptions, cancellableFetch, newRequestToken, sendCancel } from './request-manager.js';

const HISTORY_SIZE = 50;        // per dictionary tab
const MIN_WIDTH = 360;          // px, on windows at least MIN_WIDTH_FROM wide: room for MAX_TABS tabs
const MIN_WIDTH_FROM = 1020;
const MAX_WIDTH = 0.8;          // of the window
const NARROW = 340, NARROWEST = 260; // px of the panel: the header rearranges below these
// Beside the text the panel leaves it at least TEXT_REM wide (as the other panels, reading-width.js);
// on a window where even the narrowest panel would not leave that, the panel goes to the bottom of
// the window, the whole width, as a sheet (phones), BOTTOM_HEIGHT of the window high until the
// reader drags its top edge, between BOTTOM_MIN and BOTTOM_MAX of it
const TEXT_REM = 28;
const BOTTOM_HEIGHT = 0.45, BOTTOM_MIN = 0.2, BOTTOM_MAX = 0.8;
const rem = () => parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
// the interface size chosen in the options (index.js changeUiSize), as a factor: the panel's text
// size and the widths that go with it are multiplied by it
const uiScale = () => rem() / 16;
const FONT_SIZES = [12, 24];
// the panel's text size until the reader chooses one: smaller on laptops (windows up to LAPTOP px
// wide), where the panel is then narrower too (its least width goes with its text size)
const LAPTOP = 1600, LAPTOP_FONT = 14, FONT = 16;
const forFont = (px, font) => Math.round(px * font / FONT);

// the dictionaries of the panel, their tabs in this order. The names of the English ones are
// proper names, not interface text; those of the dictionaries of a language other than English
// are in the catalogs (dpd.name-<key> for the tab and the short name, dpd.title-<key>), so that a
// reader who does not read Roman script can tell them. The dictionaries of a language go between DPD and the PED; the MW tab goes
// right after the PED tab; any other dictionary added later goes after MW.
const PALI_SINHALA_SITE = 'https://github.com/pnfo/pali-sinhala-dictionary';
const PALI_MYANMAR_SITE = 'https://github.com/pndaza/pali-myanmar-dictionary';
const PALI_THAI_SITE = 'http://www.nkgen.com/buddhist/buddhist.htm';
const DICTIONARIES = {
    dpd: { tab: 'DPD', title: 'Digital Pāḷi Dictionary', site: 'https://dpdict.net' },
    bud: { get tab() { return t('dpd.name-bud'); }, get title() { return t('dpd.title-bud'); }, get short() { return this.tab; },
        site: PALI_SINHALA_SITE },
    sum: { get tab() { return t('dpd.name-sum'); }, get title() { return t('dpd.title-sum'); }, get short() { return this.tab; },
        site: PALI_SINHALA_SITE },
    tip: { get tab() { return t('dpd.name-tip'); }, get title() { return t('dpd.title-tip'); }, get short() { return this.tab; },
        site: PALI_MYANMAR_SITE, myanmar: true },
    hok: { get tab() { return t('dpd.name-hok'); }, get title() { return t('dpd.title-hok'); }, get short() { return this.tab; },
        site: PALI_MYANMAR_SITE, myanmar: true },
    dvt: { get tab() { return t('dpd.name-dvt'); }, get title() { return t('dpd.title-dvt'); }, get short() { return this.tab; },
        site: PALI_MYANMAR_SITE, myanmar: true },
    dhatu: { get tab() { return t('dpd.name-dhatu'); }, get title() { return t('dpd.title-dhatu'); }, get short() { return this.tab; },
        site: PALI_MYANMAR_SITE, myanmar: true },
    pth: { get tab() { return t('dpd.name-pth'); }, get title() { return t('dpd.title-pth'); }, get short() { return this.tab; },
        site: PALI_THAI_SITE, thai: true },
    ped: { tab: 'PED', title: 'PTS Pāli-English Dictionary', short: 'PTS PED', site: 'https://bhaddacak.github.io/ptsped' },
    mw: { tab: 'MW', title: 'MW Sanskrit-English Dictionary', short: 'Monier-Williams',
        site: 'https://www.sanskrit-lexicon.uni-koeln.de' },
    dop: { tab: 'DoP', title: 'A Dictionary of Pāli', short: 'DoP', site: 'https://gandhari.org/dictionary?section=dop' },
    cpd: { tab: 'CPD', title: 'A Critical Pāli Dictionary', short: 'CPD', site: 'https://cpd.uni-koeln.de' },
};
// the tabs: at most MAX_TABS, DPD always; until the reader chooses them, those of the interface
// language: in Myanmar and Thai the dictionaries of that language next to DPD (in Thai in the place
// of the CPD, which covers a- to k- only); in Sinhala DPD, the PED, the two Pāli–Sinhala
// dictionaries, the DoP and the CPD
const MAX_TABS = 6;
const DEFAULT_TABS = { si: ['dpd', 'ped', 'bud', 'sum', 'dop', 'cpd'], my: ['dpd', 'tip', 'hok', 'dvt', 'ped'], th: ['dpd', 'pth', 'ped', 'mw', 'dop'],
    other: ['dpd', 'ped', 'mw', 'dop', 'cpd'] };
// the dictionaries found by the word and its lemmas in a local copy: their lookup and the
// messages of their tab
const LOCAL = {
    ped: { lookup: { headwords: pedHeadwords, entries: pedEntries } },
    bud: { lookup: paliSinhala.bud },
    sum: { lookup: paliSinhala.sum },
    tip: { lookup: paliMyanmar.tip },
    hok: { lookup: paliMyanmar.hok },
    dvt: { lookup: paliMyanmar.dvt },
    pth: { lookup: paliThai },
    // looked up by the roots of the word, not by the word and its lemmas
    dhatu: { lookup: paliMyanmar.dhatu, roots: true },
};
const MW_LICENSE = 'https://creativecommons.org/licenses/by-nc-sa/3.0/';
// the credit at the foot of the DPD tab when its entries come from the server's own extraction:
// the dictionary's name and author and its licence, as DPD gives them, in the line dpd.credit
// the foot of the tab cites DPD as its author asks (dpdict.net, How to Cite): author, title, version, address
const DPD_CITATION = { author: 'Bodhirasa Bhikkhu', dictionary: 'Digital Pāḷi Dictionary', url: 'https://www.dpdict.net/' };
// the version used is always cited, with the DOI of the dictionary (Jorge, 2026-12-14)
const DPD_DOI = 'https://doi.org/10.5281/zenodo.22979413';
const DPD_LICENSE_NAME = 'CC BY-NC-SA 4.0';
const DPD_LICENSE = 'https://creativecommons.org/licenses/by-nc-sa/4.0/';
const DPD_SPANISH = { title: 'Diccionario Digital Pāḷi', short: 'DPD en español',
    site: 'https://github.com/jorgecaa/dpd-db-es' };
const bareLemma = lemma => lemma.replace(/\s+[\d.]+$/, '');   // "nandī 1.01" → "nandī"

const defaultOptions = {
    fontSize: 0,        // 0: not chosen, FONT (LAPTOP_FONT on laptops)
    niggahita: false,   // ṃ like the reader's text; on: ṁ
    grammar: false,     // grammar sections open when an entry is shown
    example: false,     // example sections open when an entry is shown
    oneButton: true,    // opening a section closes the others
    sandhi: true,       // the apostrophes that mark sandhi
    variants: false,    // the variant readings DPD gives for a word (its block)
};

// theme → colours; 'auto' takes them from the reader. The light theme keeps the frequency
// colours of the stylesheet; the others derive them from their primary colour. ink and gray: the
// text in the primary hue and the gray text, where those colours would be too light on the
// background to read (WCAG 1.4.3: at least 4.5:1; the light blue of DPD gives 2.2:1, its gray 3.6:1)
const DPD_FONT = '"Inter", sans-serif';
const THEMES = {
    light: { bg: 'hsl(198, 100%, 95%)', text: 'hsl(198, 100%, 5%)', primary: 'hsl(198, 100%, 50%)', font: DPD_FONT, ownFreq: true,
        ink: 'hsl(205, 100%, 33%)', gray: 'hsl(0, 0%, 40%)' },   // 5.8:1 and 5.2:1
    dark: { bg: 'hsl(198, 100%, 5%)', text: 'hsl(198, 100%, 95%)', primary: 'hsl(198, 100%, 50%)', font: DPD_FONT, dark: true },
};
const THEME_KEYS = [['auto', 'dpd.theme-auto'], ['light', 'dpd.theme-light'], ['dark', 'dpd.theme-dark']];

// not Pāḷi, so a double click on them looks nothing up: the meaning of a DPD entry, in bold (in the entries
// laid out here and in DPD's own pages), the panel's start screen (How to use) and the hint under its search box
const DPD_MEANING = '.dpd.summary b, .dpd-info, .dpd-hint, .dpd-es-acknowledgement, .dpd table.grammar th, .dpd table.grammar_dict th, .dpd-footer, .dpd-visit, [id^="feedback_"], .dpd-no-lookup';
// The Grammar section of a DPD entry: which words of each row a double click looks up (Jorge, 2026-12-14).
// pali: all but what is in round brackets (compound: those too); root: the word after √; base: that and the
// words after >; construction: all but [ ] and the prefixes; sanskrit: all but round brackets; any other row
// (meaning, source, IPA, grammar, phonetic change, derivative, stem, notes…): none. The rows of the reader's
// own layout carry their key (data-field, dpd-entry.js); those of DPD's Spanish pages are known by their label.
const GRAMMAR_FIELDS = {
    'dpd.field-lemma': 'pali', 'card.derived-from': 'pali', 'card.compound': 'compound', 'card.antonym': 'pali',
    'card.synonym': 'pali', 'card.variant': 'pali', 'dpd.field-variant-phonetic': 'pali', 'dpd.field-variant-text': 'pali',
    'card.commentary': 'pali', 'dpd.field-root-family': 'root', 'card.root': 'root', 'dpd.field-base': 'base',
    'card.construction': 'construction', 'card.sanskrit': 'sanskrit',
};
const GRAMMAR_LABELS = {
    'Lema': 'pali', 'Derivado de': 'pali', 'Compuesto': 'compound', 'Antónimo': 'pali', 'Sinónimo': 'pali',
    'Variante': 'pali', 'Variante fonética': 'pali', 'Variante textual': 'pali', 'Comentario': 'pali', '√ In Sandhi': 'pali',
    'Familia de raíz': 'root', 'Raíz': 'root', 'Raíz sánscrita': 'root', 'Base': 'base', 'Construcción': 'construction',
    'Sánscrito': 'sanskrit',
};
const PREFIXES = new Set(['ati', 'adhi', 'anu', 'apa', 'api', 'abhi', 'ava', 'ā', 'u', 'ud', 'upa', 'du', 'dur', 'ni', 'nī',
    'nir', 'pa', 'pati', 'paṭi', 'parā', 'pari', 'vi', 'saṃ', 'sam', 'su', 'o']);
const GRAMMAR_WORD = /[^\s\d+\-–—>.,;:!?'’‘“”"()[\]√<>/=･·*…]+/g;
// The grammar of the form (DPD's grammar dictionary): only the word in its heading and the lemmas of its table
// are looked up, not the rest of the heading nor the part of speech and parsing (Jorge, 2026-12-14)
function markGrammarDict(container) {
    const noLookup = text => create('span', { class: 'dpd-no-lookup' }, text);
    qsa('h3[id^="grammar: "]', container).forEach(head => {   // DPD's pages: "gramática: mano"
        const word = head.id.slice('grammar: '.length), text = head.textContent, at = text.lastIndexOf(word);
        if (at < 0) return head.classList.add('dpd-no-lookup');
        append(empty(head), noLookup(text.slice(0, at)), word, noLookup(text.slice(at + word.length)));
    });
    qsa('h3[id^="dpd-grammar-"]', container).forEach(head => Array.prototype.filter.call(head.childNodes, node => node.nodeType == 3)
        .forEach(node => head.replaceChild(noLookup(node.nodeValue), node)));
    qsa('table.grammar_dict tbody tr', container).forEach(row => {
        const cells = qsa('td', row), link = cells.filter(cell => qs('.dpd-search-word', cell));
        const word = link.length ? link[0] : cells[cells.length - 1];
        cells.forEach(cell => { if (cell !== word) cell.classList.add('dpd-no-lookup'); });
    });
}

function markGrammarLookups(container) {
    qsa('[id^="grammar_"] table.grammar tr, [id^="dpd-entry-"][id$="-grammar"] table.grammar tr', container).forEach(row => {
        const head = qs('th', row), cell = qs('td', row);
        if (!head || !cell) return;
        const kind = GRAMMAR_FIELDS[row.getAttribute('data-field')] || GRAMMAR_LABELS[head.textContent.trim()];
        if (!kind) return cell.classList.add('dpd-no-lookup');
        // the ranges of the words looked up in the cell's text
        const text = cell.textContent, open = [];
        let m, paren = 0, square = 0, at = 0;
        const depth = upTo => { for (; at < upTo; at++) { const c = text[at];
            paren += c == '(' ? 1 : c == ')' ? -1 : 0; square += c == '[' ? 1 : c == ']' ? -1 : 0; } };
        GRAMMAR_WORD.lastIndex = 0;
        while ((m = GRAMMAR_WORD.exec(text))) {
            depth(m.index);
            const before = text.slice(0, m.index).replace(/\s+$/, ''), last = before.slice(-1);
            const ok = kind == 'root' ? text[m.index - 1] == '√' && paren <= 0
                : kind == 'base' ? (text[m.index - 1] == '√' || last == '>') && paren <= 0
                : kind == 'construction' ? paren <= 0 && square <= 0 && !PREFIXES.has(m[0])
                : kind == 'compound' ? true : paren <= 0;
            if (ok) open.push([m.index, m.index + m[0].length]);
        }
        // the rest of the text wrapped in span.dpd-no-lookup (DPD_MEANING)
        let offset = 0;
        const nodes = [];
        (function walk(node) { node.nodeType == 3 ? nodes.push(node) : Array.prototype.forEach.call(node.childNodes, walk); })(cell);
        nodes.forEach(node => {
            const start = offset, value = node.nodeValue, parts = [];
            offset += value.length;
            let pos = 0;
            open.forEach(([a, b]) => {
                const from = Math.max(a - start, 0), to = Math.min(b - start, value.length);
                if (to <= from) return;
                if (from > pos) parts.push([value.slice(pos, from), false]);
                parts.push([value.slice(from, to), true]);
                pos = to;
            });
            if (pos < value.length) parts.push([value.slice(pos), false]);
            if (parts.length == 1 && parts[0][1]) return;
            const pieces = parts.filter(([piece]) => piece).map(([piece, looked]) =>
                looked || !piece.trim() ? document.createTextNode(piece) : create('span', { class: 'dpd-no-lookup' }, piece));
            pieces.forEach(piece => node.parentNode.insertBefore(piece, node));
            remove(node);
        });
    });
}

// the families of a root, word, compound, idiom or set: only the words of the first column are
// looked up; in the heading above a family, only its word or root, in bold, is looked up
// (Jorge, 2026-12-15)
function markFamilyLookups(container) {
    qsa('table.family, table.root_family', container).forEach(table => {
        qsa('tr', table).forEach(row => Array.prototype.forEach.call(row.children, (cell, i) => {
            if (i > 0) cell.classList.add('dpd-no-lookup');
        }));
        const parent = table.parentElement;
        const head = parent && parent.matches('p.heading') ? parent
            : table.previousElementSibling && table.previousElementSibling.matches('p.heading') ? table.previousElementSibling : null;
        if (head) markFamilyHeading(head, table);
    });
}

function markFamilyHeading(head, table) {
    const nodes = [];
    (function walk(node) {
        if (node === table) return;
        node.nodeType == 3 ? nodes.push(node) : Array.prototype.forEach.call(node.childNodes, walk);
    })(head);
    nodes.forEach(node => {
        if (!node.nodeValue.trim()) return;
        const bold = node.parentNode && node.parentNode.tagName == 'B' ? node.parentNode.textContent.trim() : '';
        if (bold && !/^\d[\d,.]*$/.test(bold)) return;   // the word or root, not the count
        node.parentNode.insertBefore(create('span', { class: 'dpd-no-lookup' }, node.nodeValue), node);
        remove(node);
    });
}

// the declension or conjugation of an entry: in DPD's pages and in the reader's own layout (dpd-entry.js)
const INFLECTIONS = '[id^="declension_"], [id^="conjugation_"], [id^="dpd-entry-"][id$="-inflections"]';

// Pāḷi alphabetical order, for sorting the columns of the grammar dictionary
const PALI_ORDER = ['√', 'a', 'ā', 'i', 'ī', 'u', 'ū', 'e', 'o', 'k', 'kh', 'g', 'gh', 'ṅ', 'c', 'ch', 'j', 'jh', 'ñ',
    'ṭ', 'ṭh', 'ḍ', 'ḍh', 'ṇ', 't', 'th', 'd', 'dh', 'n', 'p', 'ph', 'b', 'bh', 'm', 'y', 'r', 'l', 'v', 's', 'h', 'ḷ', 'ṃ'];
const PALI_RANK = new Map(PALI_ORDER.map((letter, i) => [letter, String(i).padStart(2, '0')]));
const PALI_LETTER = new RegExp(PALI_ORDER.slice().sort((a, b) => b.length - a.length).join('|'), 'g');
const paliSortKey = word => word.toLowerCase().replace(PALI_LETTER, letter => PALI_RANK.get(letter));

// ---------- colours ----------

function parseColor(color) { // → [r, g, b] 0–255, as the browser computes it
    const probe = create('i');
    probe.style.color = color;
    document.body.appendChild(probe);
    const rgb = (window.getComputedStyle(probe).color.match(/\d+(\.\d+)?/g) || [0, 0, 0]).map(Number);
    remove(probe);
    return rgb.slice(0, 3);
}
function toHsl([r, g, b]) {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), l = (max + min) / 2;
    let h = 0, s = 0;
    if (max != min) {
        const d = max - min;
        s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
        h = max == r ? (g - b) / d + (g < b ? 6 : 0) : max == g ? (b - r) / d + 2 : (r - g) / d + 4;
        h /= 6;
    }
    return [Math.round(h * 360), Math.round(s * 100), Math.round(l * 100)];
}
const hsl = (h, s, l, a) => a === undefined ? `hsl(${h}, ${s}%, ${l}%)` : `hsla(${h}, ${s}%, ${l}%, ${a})`;
function contrastText(color) { // black or white, whichever reads better on color
    const [r, g, b] = parseColor(color);
    if (r < 30 && g < 30 && b < 30) return '#ffffff';
    return 0.2126 * r / 255 + 0.7152 * g / 255 + 0.0722 * b / 255 > 0.35 ? '#000000' : '#ffffff';
}
function isTransparent(color) {
    return color == 'transparent' || /^rgba\(.*,\s*0\)$/.test(color);
}

// the reader's own colours: background and text of the page, primary from its links
function readerColors() {
    let el = document.body, bg = window.getComputedStyle(el).backgroundColor;
    while (isTransparent(bg) && el.parentElement) {
        el = el.parentElement;
        bg = window.getComputedStyle(el).backgroundColor;
    }
    if (isTransparent(bg)) bg = '#ffffff';
    const body = window.getComputedStyle(document.body);
    // the reader's accent, brown with white text (common-styles.css), in place of its black and white
    const root = window.getComputedStyle(document.documentElement);
    const accent = root.getPropertyValue('--accent-bg').trim(), accentText = root.getPropertyValue('--accent-text').trim();
    const [, , lightness] = toHsl(parseColor(bg));
    if (accent) return { bg, text: body.color, primary: accent, onPrimary: accentText || '#ffffff',
        font: body.fontFamily, dark: lightness < 50 };
    // else the colour of the first link; if it is a gray, an element marked as primary or accent
    const link = document.querySelector('a');
    let primary = link ? window.getComputedStyle(link).color : THEMES.light.primary;
    const isGray = color => toHsl(parseColor(color))[1] < 10;
    if (isGray(primary)) {
        const marked = document.querySelector('.primary, .bg-primary, .text-primary, [class*="primary"], [class*="accent"]');
        if (marked) {
            const style = window.getComputedStyle(marked);
            const color = isTransparent(style.backgroundColor) ? style.color : style.backgroundColor;
            if (!isGray(color)) primary = color;
        }
    }
    return { bg, text: body.color, primary, font: body.fontFamily, dark: lightness < 50 };
}

// ---------- the panel ----------

class DpdPanel {
    constructor() {
        this.options = Object.assign({}, defaultOptions, appSettings.get('dpd') || {});
        this.histories = {};    // per dictionary tab: {items, index} of the words shown in it
        this.current = null;    // the word item shown, the same in every tab
        this.searchSeq = 0;
        this.localDpd = null;   // false once the server says it has no extraction of DPD: dpdict.net then
        this.requests = new RequestManager();   // shared lookups and sections, cancelled with the view
        this.viewController = null;
        this.viewSignal = null;
        this.viewDict = null;         // the tab of the active view
        this.viewPending = false;     // the active view still awaits its answer
        this.pendingParts = 0;        // large sections of the active view still loading
        this.viewInterrupted = false; // hidden while waiting: when shown again, ask again
        this.tabStates = {};          // dictionary key → {state, text, word} of its last lookup
        this.nextItemId = 0;
        this.dict = 'dpd';      // the tab chosen for the word shown: a word of the page starts in DPD, a typed one in this tab (search)
    }

    // the reader's choice of tabs, one per interface language: {language: [keys in their order]}.
    // A choice kept before there was one per language (an array) becomes that of the language in use.
    tabChoices() {
        let chosen = appSettings.get('dpdTabs');
        if (Array.isArray(chosen)) {
            chosen = { [uiLanguage]: chosen };
            appSettings.set('dpdTabs', chosen);
        }
        return chosen && typeof chosen == 'object' ? chosen : {};
    }
    // the tabs of the interface language, in this order, kept as the reader's choice for it
    saveTabChoice(keys) {
        appSettings.set('dpdTabs', Object.assign({}, this.tabChoices(), { [uiLanguage]: keys.filter(key => DICTIONARIES[key]).slice(0, MAX_TABS) }));
    }

    // the dictionaries that are tabs, in their order: the reader's choice for the interface language
    // (the reader orders them by dragging them, enableTabDrag), else the defaults of that language;
    // DPD is always one
    tabKeys() {
        const chosen = this.tabChoices()[uiLanguage];
        const keys = (Array.isArray(chosen) && chosen.length ? chosen : DEFAULT_TABS[uiLanguage] || DEFAULT_TABS.other)
            .filter((key, i, all) => DICTIONARIES[key] && all.indexOf(key) == i);
        return (keys.includes('dpd') ? keys : ['dpd'].concat(keys)).slice(0, MAX_TABS);
    }
    hasTab(key) { return this.tabKeys().includes(key); }

    // the tabs, built again when they change; the active dictionary is DPD when it is no longer a tab
    buildTabs() {
        if (!this.hasTab(this.dict)) this.dict = 'dpd';
        const tabs = empty(qs('.dpd-tabs', this.root));
        // six tabs: with less side room each, so that they fit in a row
        this.root.classList.toggle('dpd-many-tabs', this.tabKeys().length > 5);
        this.tabKeys().forEach(key => {
            const tab = create('button', { type: 'button', role: 'tab', class: 'dpd-tab', dict: key }, DICTIONARIES[key].tab);
            tab.addEventListener('click', event => {
                // the click that ends a drag opens nothing
                if (this.dragEnded) { this.dragEnded = false; event.preventDefault(); return; }
                this.setDictionary(key);
            });
            tab.disabled = this.enabled === false;
            tabs.appendChild(tab);
        });
        this.showDictionary();
        this.updateHistoryButtons();
        document.dispatchEvent(new CustomEvent('dpd-tabs-change'));
    }
    // the tabs are ordered by dragging them: pressed and moved sideways (mouse or touch), a tab follows
    // the pointer, a line shows where it will go, and on release it goes there and the order is kept.
    // A press that does not move is a click. Written with mouse and touch events: Chrome 51 has no
    // pointer events, and HTML5 drag and drop does not work by touch.
    enableTabDrag() {
        const bar = qs('.dpd-tabs', this.root);
        const START = 6;    // px the pointer moves before a press becomes a drag
        let drag = null;    // {tab, x, y, moving, marker, index}
        const point = event => event.touches ? event.touches[0] || event.changedTouches[0] : event;
        const tabsOf = () => qsa('.dpd-tab', bar);
        // the place the tab would go: the number of the other tabs whose middle is left of x
        const placeAt = x => tabsOf().filter(t => t != drag.tab).filter(t => {
            const r = t.getBoundingClientRect();
            return r.left + r.width / 2 < x;
        }).length;
        const begin = event => {
            const tab = event.target.closest && event.target.closest('.dpd-tab');
            if (!tab || tab.disabled || (event.type == 'mousedown' && event.button != 0)) return;
            const p = point(event);
            drag = { tab, x: p.clientX, y: p.clientY, moving: false };
        };
        const move = event => {
            if (!drag) return;
            const p = point(event);
            const dx = p.clientX - drag.x, dy = p.clientY - drag.y;
            if (!drag.moving) {
                if (Math.abs(dx) < START || Math.abs(dx) < Math.abs(dy)) {
                    if (Math.abs(dy) >= START) drag = null;   // a vertical move: a scroll, not a drag
                    return;
                }
                drag.moving = true;
                drag.tab.classList.add('dragging');
                drag.marker = create('span', { class: 'dpd-tab-drop' });
                bar.appendChild(drag.marker);
            }
            if (event.cancelable) event.preventDefault();
            drag.tab.style.transform = `translateX(${dx}px)`;
            // the line: before the tab that would follow, else after the last
            drag.index = placeAt(p.clientX);
            const others = tabsOf().filter(t => t != drag.tab), box = bar.getBoundingClientRect();
            const edge = drag.index < others.length ? others[drag.index].getBoundingClientRect().left - 2
                : others[others.length - 1].getBoundingClientRect().right + 1;
            drag.marker.style.left = `${edge - box.left}px`;
        };
        const end = () => {
            if (!drag) return;
            const done = drag;
            drag = null;
            if (!done.moving) return;
            done.tab.classList.remove('dragging');
            done.tab.style.transform = '';
            done.marker.parentNode.removeChild(done.marker);
            this.dragEnded = true;
            setTimeout(() => { this.dragEnded = false; }, 0);
            // the tab moved where it was dropped, as it is (its state, unavailable or shown, kept)
            const others = tabsOf().filter(t => t != done.tab);
            bar.insertBefore(done.tab, others[done.index] || null);
            this.saveTabChoice(tabsOf().map(t => t.getAttribute('dict')));
            document.dispatchEvent(new CustomEvent('dpd-tabs-change'));
        };
        bar.addEventListener('mousedown', begin);
        bar.addEventListener('touchstart', begin, { passive: true });
        document.addEventListener('mousemove', move);
        document.addEventListener('touchmove', move, { passive: false });
        document.addEventListener('mouseup', end);
        document.addEventListener('touchend', end);
        document.addEventListener('touchcancel', end);
    }

    // the reader's choice of tabs (the settings): the tabs kept stay in their order, a new one goes last
    setTabs(keys) {
        const kept = this.tabKeys().filter(key => key == 'dpd' || keys.includes(key));
        this.saveTabs(kept.concat(keys.filter(key => !kept.includes(key))));
    }
    // the tabs in this order, kept as the reader's choice; the active dictionary stays active when
    // it is still a tab (the build makes it DPD otherwise) and the word shown is rendered in it
    saveTabs(keys) {
        this.saveTabChoice(keys);
        this.buildTabs();
        if (this.current) {
            if (!qs(':scope > .dpd-info', this.content)) this.showEntries();
        } else if (qs(':scope > .dpd-info', this.content)) this.showInfo();
    }

    init() {
        this.root = fromHtml(`<div id="dpd-panel">
            <div class="dpd-resize"></div>
            <div class="dpd-head">
                <button type="button" class="dpd-hide-button dpd-tip"><i class="icon icon-chevrons-right"></i><span class="dpd-tip-text"></span></button>
                <div class="dpd-top">
                    <a class="dpd-brand dpd-tip" href="https://dpdict.net" target="_blank" rel="noopener">
                        <i class="icon icon-book"></i>
                        <span class="dpd-title"><span class="dpd-title-full"></span><span class="dpd-title-short"></span></span>
                        <span class="dpd-tip-text"></span>
                    </a>
                    <span class="dpd-actions">
                        <button type="button" class="dpd-back-button dpd-tip" disabled><i class="icon icon-arrow-left"></i><span class="dpd-tip-text"></span></button>
                        <button type="button" class="dpd-forward-button dpd-tip" disabled><i class="icon icon-arrow-right"></i><span class="dpd-tip-text"></span></button>
                        <button type="button" class="dpd-info-button dpd-tip"><i class="icon icon-info"></i><span class="dpd-tip-text"></span></button>
                        <button type="button" class="dpd-theme-button dpd-tip"><i class="icon icon-palette"></i><span class="dpd-tip-text"></span></button>
                        <button type="button" class="dpd-settings-button dpd-tip"><i class="icon icon-settings"></i><span class="dpd-tip-text"></span></button>
                    </span>
                </div>
                <div class="dpd-tabs" role="tablist"></div>
                <div class="dpd-search">
                    <input type="text" autocomplete="off" spellcheck="false">
                    <button type="button" class="dpd-search-go dpd-tip"><i class="icon icon-search"></i><span class="dpd-tip-text"></span></button>
                </div>
                <div class="dpd-hint"></div>
                <div class="dpd-status"></div>
            </div>
            <div class="dpd-content"></div>
            <div class="dpd-license"></div>
            <div class="dpd-es-acknowledgement" lang="es" hidden>
                Agradezco al proyecto <a href="https://dpd-espanol.pages.dev/" target="_blank" rel="noopener">Diccionario Pāli — DPD en Español</a>
                por las traducciones que usé como base.
            </div>
        </div>`);
        document.body.appendChild(this.root);
        // hidden, the panel leaves a strip on the right edge of the window that shows it again
        this.rail = fromHtml(`<button type="button" id="dpd-rail"><span aria-hidden="true">«</span></button>`);
        document.body.appendChild(this.rail);
        this.content = qs('.dpd-content', this.root);
        this.license = qs('.dpd-license', this.root);
        this.input = qs('.dpd-search input', this.root);
        this.status = qs('.dpd-status', this.root);

        // interface texts; again when the interface language changes without a reload
        this.applyTexts();
        document.addEventListener('ui-language-change', () => {
            this.applyTexts();
            // the tabs of the language (the reader's choice for it, else its defaults); when they are
            // the same, only their names change to the new language, and each keeps its state
            const tabs = qsa('.dpd-tab', this.root);
            if (this.tabKeys().join() != tabs.map(tab => tab.getAttribute('dict')).join()) this.buildTabs();
            else {
                tabs.forEach(tab => { tab.textContent = DICTIONARIES[tab.getAttribute('dict')].tab; });
                this.showDictionary();
                document.dispatchEvent(new CustomEvent('dpd-tabs-change'));
            }
            if (!this.current && qs(':scope > .dpd-info', this.content)) this.showInfo();
            else if (this.current && !qs(':scope > .dpd-info', this.content)) this.showEntries();
        });

        // the tabs of the dictionaries
        this.buildTabs();
        this.enableTabDrag();

        // header
        qs('.dpd-info-button', this.root).addEventListener('click', () => this.showCredits());
        // back and forward through the words looked up, shown again from what was kept of them (Jorge, 2026-12-14)
        qs('.dpd-back-button', this.root).addEventListener('click', () => this.goHistory(-1));
        qs('.dpd-forward-button', this.root).addEventListener('click', () => this.goHistory(1));
        qs('.dpd-theme-button', this.root).addEventListener('click', e => this.toggleMenu(e, 'theme'));
        qs('.dpd-settings-button', this.root).addEventListener('click', e => this.toggleMenu(e, 'settings'));
        qs('.dpd-hide-button', this.root).addEventListener('click', () => this.setVisible(false));
        this.rail.addEventListener('click', () => this.setVisible(true));
        // Ctrl+Shift+P (P or p) brings the dictionary up even when it was hidden: the panel beside
        // the text, or its screen where the panel cannot be docked (the mobile reader listens for it)
        document.addEventListener('keydown', e => {
            if (!e.ctrlKey || !e.shiftKey || e.altKey || e.metaKey) return;
            if (String(e.key).toLowerCase() != 'p' && e.code != 'KeyP') return;
            e.preventDefault();
            this.show();
        });
        qs('.dpd-search-go', this.root).addEventListener('click', () => this.searchTyped());
        this.input.addEventListener('input', () => { this.input.value = velthuis(this.input.value); });
        this.input.addEventListener('keydown', e => { e.stopPropagation(); if (e.key == 'Enter') this.searchTyped(); });
        this.input.addEventListener('keyup', e => e.stopPropagation());
        this.input.addEventListener('keypress', e => e.stopPropagation());
        this.content.addEventListener('click', e => this.onContentClick(e));
        this.setupPopup();
        this.setupResize();
        window.addEventListener('resize', () => { this.applyOptions(); this.applyWidth(); });
        // in the window's own orientation change too (some phones send no resize for it at once)
        window.addEventListener('orientationchange', () => setTimeout(() => this.applyWidth(), 300));

        // a word of the entry shown in the panel is looked up in the active dictionary tab (its
        // lemma comes from DPD); a word chosen in the text outside the panel opens in DPD, the only
        // lookup that changes the active tab without pressing the tabs
        watchSelections(this.root, (text, target) => {
            if (!this.enabled || !this.canShow()) return;
            // the meaning of a DPD entry, the start screen and the hint are not Pāḷi (DPD_MEANING)
            if (target && target.closest(DPD_MEANING) && this.root.contains(target)) return;
            // in a declension or conjugation only the forms of its table (Jorge, 2026-12-14)
            if (target && target.closest(INFLECTIONS) && !target.closest('table.inflection td') && this.root.contains(target)) return;
            const inContent = target && this.content.contains(target) && this.dict != 'dop' && this.dict != 'cpd';
            return inContent ? this.search(text, this.dict, false) : this.search(text, 'dpd', false);
        });

        // a word double-clicked inside the DoP or CPD frame is looked up in that same tab
        window.addEventListener('message', event => this.onFrameWord(event));
        this.applyTheme();
        // 'auto' takes the reader's colours, which change with its theme (scripts/theme.js)
        document.addEventListener('themechange', () => this.applyTheme());
        this.applyOptions();
        this.setEnabled(appSettings.get('dpdEnabled') !== false, true); // enabled until it is disabled
        this.setVisible(appSettings.get('dpdPanel') !== false); // shown until it is hidden
    }

    // The texts of the panel: at init and again when the interface language has changed in place.
    // The how-to-use pane, when it is the one shown, is built again.
    applyTexts() {
        this.rail.setAttribute('title', t('dpd.show'));
        this.rail.setAttribute('aria-label', t('dpd.show'));
        qs('.dpd-info-button .dpd-tip-text', this.root).textContent = DPD_CITATION.dictionary;
        qs('.dpd-back-button .dpd-tip-text', this.root).textContent = t('dpd.back');
        qs('.dpd-forward-button .dpd-tip-text', this.root).textContent = t('dpd.forward');
        qs('.dpd-back-button', this.root).setAttribute('aria-label', t('dpd.back'));
        qs('.dpd-forward-button', this.root).setAttribute('aria-label', t('dpd.forward'));
        qs('.dpd-theme-button .dpd-tip-text', this.root).textContent = t('dpd.change-theme');
        qs('.dpd-settings-button .dpd-tip-text', this.root).textContent = t('dpd.settings');
        qs('.dpd-hide-button .dpd-tip-text', this.root).textContent = t('dpd.hide');
        qs('.dpd-search-go .dpd-tip-text', this.root).textContent = t('dpd.search');
        this.input.setAttribute('placeholder', t('dpd.placeholder'));
        this.input.setAttribute('aria-label', t('dpd.search'));
        qs('.dpd-tabs', this.root).setAttribute('aria-label', t('dpd.dictionaries'));
        const hint = qs('.dpd-hint', this.root);
        empty(hint);
        append(hint, this.hintLine('dpd.hint-double-click', 'dpd.double-click'), create('br'),
            this.hintLine('dpd.hint-drag', 'dpd.drag'));
        if (qs(':scope > .dpd-info', this.content)) this.showInfo();
    }

    setVisible(v, remember = true) {        this.visible = v;
        if (remember) appSettings.set('dpdPanel', v);
        document.body.classList.toggle('dpd-open', v);
        document.body.classList.toggle('dpd-hidden', !v);
        if (!v) {
            if (this.viewPending || this.pendingParts > 0) {
                this.viewInterrupted = true;
                this.abortView();
            }
            document.body.style.paddingRight = '';
            this.sizeApp(0);
            this.closeMenus();
            window.dispatchEvent(new CustomEvent('dpd:layout'));
            return;
        }
        this.applyWidth();
        if (this.viewInterrupted) { this.viewInterrupted = false; this.showEntries(); }
        else if (!this.current && !this.content.children.length) this.showInfo(); // a first look
    }

    // The panel is docked beside the text in the desktop layout only: the mobile reader shows the
    // dictionary as a screen of its own (mobile-reader.js) and hides the docked one.
    canShow() {
        return !document.body.classList.contains('mobile-ui');
    }

    // Ctrl+Shift+P: bring the dictionary up, docked beside the text or, where the layout cannot
    // dock it (the mobile reader), as a screen of its own
    show() {
        if (this.canShow()) return this.setVisible(true);
        document.dispatchEvent(new CustomEvent('dpd-show'));
    }

    // the red item at the foot of the settings menu disables the panel: words double-clicked or
    // selected on the page, or a click on a grammar card, no longer look anything up, and its
    // search box and tabs are off; the same item, then green, enables it again. The choice is kept.
    setEnabled(on, starting = false) {
        this.enabled = on;
        appSettings.set('dpdEnabled', on);
        this.root.classList.toggle('dpd-disabled', !on);
        this.input.disabled = !on;
        qs('.dpd-search-go', this.root).disabled = !on;
        qsa('.dpd-tab', this.root).forEach(tab => { tab.disabled = !on; });
        if (!on) {
            this.searchSeq++;   // an answer still coming is not shown
            this.abortView();
            this.viewPending = false;
            this.viewInterrupted = false;
            this.closeMenus();
            this.setStatus('');
            hide(empty(this.license));
            this.setContent(create('p', { class: 'dpd-disabled-note' }, t('dpd.disabled-note')));
        } else if (!starting) {
            if (this.current) this.showEntries(); else this.showInfo();
        }
    }

    // before the panel is disabled, a short dialog says what that does and asks to confirm
    confirmDisable() {
        let dialog = document.getElementById('dpd-disable-dialog');
        if (!dialog) {
            dialog = create('dialog', { id: 'dpd-disable-dialog', 'aria-labelledby': 'dpd-disable-title' });
            document.body.appendChild(dialog);
            dialogPolyfill.registerDialog(dialog);
        }
        const button = (text, cls, action) => {
            const b = create('button', { type: 'button', class: cls }, text);
            b.addEventListener('click', () => { dialog.close(); if (action) action(); });
            return b;
        };
        const cancel = button(t('dpd.cancel'), '');
        empty(dialog).appendChild(create('div', { class: 'rp-form' },
            create('h2', { class: 'rp-title', id: 'dpd-disable-title' }, t('dpd.disable-title')),
            create('p', {}, t('dpd.disable-text')),
            create('div', { class: 'rp-buttons' }, cancel,
                button(t('dpd.disable-confirm'), 'rp-send dpd-disable-confirm', () => this.setEnabled(false)))));
        dialog.showModal();
        cancel.focus();
    }

    // the note at the top of the DoP tab that invites the reader to the dictionary's own
    // website, at the word shown: "… consult {title} on its own website, {site}.", the title of the
    // dictionary in italics and its website a link
    visitNote(title, url, label) {
        const note = create('div', { class: 'dpd-visit' });
        t('dpd.visit-site').split(/(\{title\}|\{site\})/).forEach(part => {
            if (part == '{title}') note.appendChild(create('cite', {}, title));
            else if (part == '{site}') note.appendChild(create('a', { href: url, target: '_blank', rel: 'noopener' }, label));
            else if (part) note.appendChild(document.createTextNode(part));
        });
        return note;
    }

    // a hint line with its key words in bold: "{action} anywhere … to search"
    hintLine(key, actionKey) {
        const parts = t(key).split('{action}');
        const line = create('span', {}, parts[0]);
        if (parts.length > 1) append(line, create('b', {}, t(actionKey)), document.createTextNode(parts[1]));
        return line;
    }

    // ---------- width ----------

    // the width the panel takes when asked for width (none, before the reader drags its edge: its
    // least, MIN_WIDTH or NARROWEST); beside the text, never so wide that the text is left narrower
    // than TEXT_REM
    clampWidth(width) {
        const win = window.innerWidth;
        width = width || 0;
        if (win >= MIN_WIDTH_FROM) width = Math.max(width, this.minWidth());
        width = Math.min(width, win - TEXT_REM * rem());
        return Math.round(Math.max(NARROWEST, Math.min(width, win * MAX_WIDTH)));
    }
    // at the bottom: the window too narrow for the panel beside a text of TEXT_REM
    atBottom() {
        return window.innerWidth - NARROWEST < TEXT_REM * rem();
    }
    // the height the panel takes at the bottom (none: BOTTOM_HEIGHT of the window)
    clampHeight(height) {
        const win = window.innerHeight;
        height = height || win * BOTTOM_HEIGHT;
        return Math.round(Math.min(Math.max(height, win * BOTTOM_MIN), win * BOTTOM_MAX));
    }
    // the reader's part of the window, above the panel at the bottom (below: px it leaves out)
    sizeApp(below) {
        const app = document.getElementById('app');
        if (!app) return;
        if (!below) { app.style.height = ''; return; }
        app.style.height = `calc(100vh - ${below}px)`;
        app.style.height = `calc(100dvh - ${below}px)`;   // ignored where dvh is unknown: the line above stays
    }

    // width: the one dragged to, kept in the settings; until the reader changes it, its least
    // width (minWidth, or NARROWEST where the window is narrow)
    applyWidth(width) {
        if (width === undefined) {
            const kept = Number(appSettings.get('dpdWidth'));
            width = kept > 0 ? kept : this.minWidth();
        }
        const bottom = this.atBottom();
        document.body.classList.toggle('dpd-bottom', bottom);
        if (bottom) {
            const height = this.height = this.clampHeight(Number(appSettings.get('dpdHeight')));
            this.root.style.width = '';
            this.root.style.height = `${height}px`;
            document.body.style.paddingRight = '';
            if (this.visible) this.sizeApp(height);
            else this.sizeApp(0);
            this.root.classList.toggle('dpd-narrow', window.innerWidth <= NARROW);
            this.root.classList.toggle('dpd-narrowest', window.innerWidth <= NARROWEST);
            window.dispatchEvent(new CustomEvent('dpd:layout'));   // the popups move out from under it
            return;
        }
        this.root.style.height = '';
        this.sizeApp(0);
        width = this.width = this.clampWidth(width);
        // written on the two boxes it sizes, not as a variable of the whole page: a variable is
        // inherited, so changing it restyled every element of the text
        this.root.style.width = `${width}px`;
        if (this.visible) document.body.style.paddingRight = `${width}px`;
        this.root.classList.toggle('dpd-narrow', width <= forFont(NARROW, this.shownFontSize()));
        this.root.classList.toggle('dpd-narrowest', width <= NARROWEST);
    }
    // the text size shown: the one chosen, else FONT, or LAPTOP_FONT on laptops
    fontSize() {
        return this.options.fontSize || (window.innerWidth <= LAPTOP ? LAPTOP_FONT : FONT);
    }
    // the size the panel's text is drawn at: fontSize() times the interface size
    shownFontSize() {
        return this.fontSize() * uiScale();
    }
    // the least width beside the text, in proportion to the text size
    minWidth() {
        return forFont(MIN_WIDTH, this.shownFontSize());
    }

    setupResize() {
        // while dragging, a line shows where the edge will be, and the panel takes that width when
        // the mouse is released (as editors resize their panes: each new width lays the whole text
        // out again, too slow to follow the mouse); Escape leaves the width as it was. The line
        // is moved by a transform, which needs no layout.
        // At the bottom of the window (phones) the top edge is dragged up and down instead, with a
        // larger handle; the finger drags as the mouse does (touch events: Chrome 51 has no pointer events).
        let cover = null, guide = null, dragWidth = 0, frame = 0, rows = false;
        const place = () => {
            frame = 0;
            guide.style.transform = rows ? `translateY(${window.innerHeight - this.clampHeight(dragWidth) - 1}px)`
                : `translateX(${window.innerWidth - this.clampWidth(dragWidth) - 1}px)`;
        };
        const stop = apply => {
            if (!cover) return;
            cancelAnimationFrame(frame);
            frame = 0;
            remove(cover);
            cover = guide = null;
            document.body.style.userSelect = document.body.style.webkitUserSelect = '';
            if (apply && dragWidth && rows && this.clampHeight(dragWidth) != this.height) {
                appSettings.set('dpdHeight', this.clampHeight(dragWidth));
                this.applyWidth();
            } else if (apply && dragWidth && !rows && this.clampWidth(dragWidth) != this.width) {
                this.applyWidth(dragWidth);
                appSettings.set('dpdWidth', this.width);
            }
            dragWidth = 0;
        };
        const start = e => {
            e.preventDefault();
            rows = document.body.classList.contains('dpd-bottom');
            // a cover over the whole window keeps the drag going over the text and catches
            // a release outside the panel
            cover = fromHtml(`<div class="dpd-resize-cover${rows ? ' rows' : ''}"><div class="dpd-resize-guide"></div></div>`);
            document.body.appendChild(cover);
            guide = cover.firstChild;
            dragWidth = rows ? this.height : this.width;
            place();
            document.body.style.userSelect = document.body.style.webkitUserSelect = 'none';
        };
        const move = (x, y) => {
            const size = rows ? window.innerHeight - y : window.innerWidth - x;
            if (rows || (size >= this.minWidth() && size < window.innerWidth * MAX_WIDTH)) {
                dragWidth = size;
                if (!frame) frame = requestAnimationFrame(place);
            }
        };
        const handle = qs('.dpd-resize', this.root);
        handle.addEventListener('mousedown', start);
        handle.addEventListener('touchstart', start, { passive: false });
        document.addEventListener('mousemove', e => {
            if (!cover) return;
            if (e.buttons === 0) { stop(true); return; } // released where no mouseup reached us
            move(e.clientX, e.clientY);
        });
        document.addEventListener('touchmove', e => {
            if (!cover || !e.touches.length) return;
            e.preventDefault();   // the finger resizes, the page does not scroll
            move(e.touches[0].clientX, e.touches[0].clientY);
        }, { passive: false });
        document.addEventListener('mouseup', () => stop(true));
        document.addEventListener('touchend', () => stop(true));
        document.addEventListener('touchcancel', () => stop(false));
        // before any other use of Escape (layers.js): during a drag it only cancels the drag
        window.addEventListener('keydown', e => {
            if (e.key == 'Escape' && cover) { e.preventDefault(); stop(false); }
        }, true);
        window.addEventListener('blur', () => stop(true));
    }

    // ---------- dictionaries ----------

    // the one way the active dictionary changes: this.dict is the single state, showDictionary paints it
    // and dpd-tabs-change keeps the mobile reader's list of tabs in step (Jorge, 2026-12-15)
    setActiveDictionary(key) {
        if (!DICTIONARIES[key]) return;
        const changed = key != this.dict;
        this.dict = key;
        this.showDictionary();
        this.updateHistoryButtons();
        if (changed) document.dispatchEvent(new CustomEvent('dpd-tabs-change'));
    }

    setDictionary(key) {
        const tab = qs(`.dpd-tab[dict=${key}]`, this.root);
        if (!tab || key == this.dict) return;
        this.closeMenus();
        this.setActiveDictionary(key);
        if (this.current) this.showEntries();   // the same word, in the other dictionary
        else if (qs(':scope > .dpd-info', this.content)) this.showInfo();   // start screen of the tab
    }

    // the tab and the name of the active dictionary, painted from this.dict, the only state of the tab
    showDictionary() {
        const shown = this.dict;
        const spanish = shown == 'dpd' && uiLanguage == 'es';
        const d = spanish ? DPD_SPANISH : DICTIONARIES[shown];
        qsa('.dpd-tab', this.root).forEach(tab => {
            const active = tab.getAttribute('dict') == shown;
            tab.classList.toggle('active', active);
            tab.setAttribute('aria-selected', String(active));
        });
        qs('.dpd-title-full', this.root).textContent = d.title;
        qs('.dpd-title-short', this.root).textContent = d.short || t('dpd.short-title');
        qs('.dpd-brand', this.root).setAttribute('href', d.site);
        qs('.dpd-brand .dpd-tip-text', this.root).textContent = t('dpd.open-site', { site: d.site.replace(/^https:\/\//, '') });
        qs('.dpd-es-acknowledgement', this.root).hidden = !spanish;
        this.root.setAttribute('dictionary', shown);
        this.paintStatus();
    }

    // marks a tab as lacking an entry for the word shown, a visual cue only: the tab stays selectable
    // and its content says why (null: available, or the word is there)
    setTab(key, why) {
        const tab = qs(`.dpd-tab[dict=${key}]`, this.root), missing = !!why;
        if (!tab) return;
        tab.classList.toggle('unavailable', missing);
        if (why) tab.setAttribute('title', why); else tab.removeAttribute('title');
    }

    // the word of a history item and the lemmas DPD gives for it, each once
    // the roots DPD gives for the word of a history item (√gam), and the word itself: a root typed
    // in the search box, as the traditional lists write it (gamu)
    rootsOf(item, signal) {
        return grammarCard.lookUp(item.query, null, { signal }).then(card => {
            const roots = card ? card.entries.map(e => e.root_key).filter(Boolean) : [];
            return roots.filter((r, i) => roots.indexOf(r) == i).concat([item.query.replace(/^√/, '')]);
        });
    }

    wordAndLemmas(item, signal) {
        return grammarCard.lookUp(item.query, null, { signal }).then(card => {
            const lemmas = card ? card.entries.map(e => bareLemma(e.lemma)) : [];
            return [item.query].concat(lemmas.filter((l, i) => l != item.query && lemmas.indexOf(l) == i));
        });
    }

    // the one headword a site in a frame (DoP, CPD) is opened at: the word itself when it is a lemma of
    // DPD (dhamma, not its other lemma dhammā), else the first lemma DPD gives for it; null when
    // DPD does not know the word
    lemmaOf(item, signal) {
        return grammarCard.lookUp(item.query, null, { signal }).then(card => {
            const lemmas = card ? card.entries.map(e => bareLemma(e.lemma)) : [];
            if (!lemmas.length) return null;
            return lemmas.includes(item.query) ? item.query : lemmas[0];
        });
    }

    // a completed value for the requesting view; rejected if its signal is already aborted
    completed(value, signal) {
        return signal && signal.aborted ? Promise.reject(abortError()) : Promise.resolve(value);
    }
    checkAbort(signal) { if (signal && signal.aborted) throw abortError(); }

    // the keys of the word of a history item in a local dictionary (LOCAL), found once in its
    // index: {headwords, alike}; only completed results are kept on the item, pending work is abortable
    localOf(item, key, signal) {
        const found = item.local_ || (item.local_ = {});
        if (found[key] !== undefined) return this.completed(found[key], signal);
        return this.requests.subscribe(`item:${item.id}:head:${key}`, async innerSignal => {
            const words = LOCAL[key].roots ? await this.rootsOf(item, innerSignal) : await this.wordAndLemmas(item, innerSignal);
            const result = await LOCAL[key].lookup.headwords(words, { signal: innerSignal });
            this.checkAbort(innerSignal);
            found[key] = result;
            return result;
        }, { signal, cache: false });
    }
    // their entries, downloaded once, when its tab shows them: {entries, alike}
    localEntriesOf(item, key, signal) {
        const found = item.localEntries || (item.localEntries = {});
        if (found[key] !== undefined) return this.completed(found[key], signal);
        return this.requests.subscribe(`item:${item.id}:entries:${key}`, async innerSignal => {
            const local = await this.localOf(item, key, innerSignal);
            const result = await LOCAL[key].lookup.entries(local, { signal: innerSignal });
            this.checkAbort(innerSignal);
            found[key] = result;
            return result;
        }, { signal, cache: false });
    }

    // the DoP page of the word of a history item, found once: {url} or {failed}; it opens at its
    // lemma (lemmaOf; its headwords are lemmas)
    dopOf(item, signal) {
        if (item.dop !== undefined) return this.completed(item.dop, signal);
        return this.requests.subscribe(`item:${item.id}:dop`, async innerSignal => {
            const lemma = await this.lemmaOf(item, innerSignal);
            const result = lemma ? await dopPage(lemma, { signal: innerSignal }) : { missing: true };
            this.checkAbort(innerSignal);
            item.dop = result;
            return result;
        }, { signal, cache: false });
    }
    // the CPD page of the word of a history item, found once, at the same lemma: {url} or {failed}
    cpdOf(item, signal) {
        if (item.cpd !== undefined) return this.completed(item.cpd, signal);
        return this.requests.subscribe(`item:${item.id}:cpd`, async innerSignal => {
            const lemma = await this.lemmaOf(item, innerSignal);
            const result = lemma ? await cpdPage(lemma, { signal: innerSignal }) : { missing: true };
            this.checkAbort(innerSignal);
            item.cpd = result;
            return result;
        }, { signal, cache: false });
    }

    // the MW entries of the word of a history item, looked up once: {entries, sanskrit, failed}
    // with sanskrit the Sanskrit DPD gives for it, which the words looked up come from
    mwOf(item, signal) {
        if (item.mw !== undefined) return this.completed(item.mw, signal);
        return this.requests.subscribe(`item:${item.id}:mw`, async innerSignal => {
            const card = await grammarCard.lookUp(item.query, null, { signal: innerSignal });
            const fields = card ? card.entries.map(e => e.sanskrit).filter((s, i, all) => s && all.indexOf(s) == i) : [];
            // DPD does not know the word: as it is, as Sanskrit typed in the search box
            // a Sanskrit word (chosen in a Sanskrit field) as it is too
            const groups = !item.sanskrit && card && card.entries.length ? sanskritWords(fields) : [[item.query], [], []];
            const found = await mwEntries(groups, { signal: innerSignal });
            this.checkAbort(innerSignal);
            const result = Object.assign(found, { sanskrit: item.sanskrit ? '' : fields.join('; ') });
            item.mw = result;
            return result;
        }, { signal, cache: false });
    }

    // ---------- searching ----------

    searchTyped() {
        const q = this.input.value.trim();
        if (q) this.search(q, this.dict, false);
    }

    // dict: the tab to open the word in: DPD, whatever tab is open, for a word of the page; 'mw' for
    // a Sanskrit one, looked up as it is; the tab open for a typed word, taken as Pāḷi (sanskrit false)
    search(text, dict = 'dpd', sanskrit = dict == 'mw') {
        // a Sanskrit field is in Roman letters already, some of which Pāḷi has not (ś, ṛ); a root
        // is written with √, a headword of the MW without it
        const word = sanskrit ? cleanWord(text.replace(/√/g, '')) : cleanWord(toRoman(cleanWord(text)));
        if (!word) return;
        if (dict != this.dict) {
            this.closeMenus();
            this.setActiveDictionary(dict);
        }
        if (!this.visible && this.canShow()) this.setVisible(true); // a lookup opens it again
        this.input.value = word;
        const history = this.historyOf(dict);
        const items = history.items.slice(0, history.index + 1);   // a lookup drops the entries after the one shown
        const last = items[items.length - 1];
        let item;
        if (last && last.query == word && last.sanskrit == sanskrit) {
            item = last;   // the same word looked up again in the tab: no duplicate entry
        } else {
            item = { query: word, sanskrit, id: ++this.nextItemId };   // its DPD answer, PED and MW entries and DoP page are kept here once they come
            items.push(item);
            if (items.length > HISTORY_SIZE) items.shift();
        }
        history.items = items;
        history.index = items.length - 1;
        const shown = item === this.current && dict == this.dict;
        this.current = item;
        this.updateHistoryButtons();
        // the same word shown again in a DoP or CPD frame: a new frame would only reload its page
        if (shown && (dict == 'dop' || dict == 'cpd')) return;
        this.showEntries();
    }

    // the history of a dictionary tab: the words shown in it, in order, and the one shown
    historyOf(key = this.dict) {
        if (!this.histories[key]) this.histories[key] = { items: [], index: -1 };
        return this.histories[key];
    }

    // the word shown is the current lookup of the tab open: the one already there when it is the
    // same word and Sanskrit (as when switching tab), else a new entry, and the entries after it drop
    rememberShown(item) {
        const history = this.historyOf();
        const current = history.items[history.index];
        if (current && current.query == item.query && current.sanskrit == item.sanskrit) {
            this.current = current;
            return current;
        }
        const items = history.items.slice(0, history.index + 1);
        items.push(item);
        if (items.length > HISTORY_SIZE) items.shift();
        history.items = items;
        history.index = items.length - 1;
        this.current = item;
        this.updateHistoryButtons();
        return item;
    }

    // the word before or after the one shown (step -1 or 1) in the history of the tab open; the
    // tab never changes
    goHistory(step) {
        const history = this.historyOf();
        const index = history.index + step;
        if (index < 0 || index >= history.items.length) return;
        history.index = index;
        const item = history.items[index];
        this.current = item;
        this.input.value = item.query;
        this.updateHistoryButtons();
        this.showEntries();
    }

    updateHistoryButtons() {
        const history = this.historyOf();
        qs('.dpd-back-button', this.root).disabled = history.index <= 0;
        qs('.dpd-forward-button', this.root).disabled = history.index >= history.items.length - 1;
    }

    // the controller of one view: it aborts the view's requests when the view changes or is hidden
    beginView() {
        this.abortView();
        this.viewController = makeAbortController();
        this.viewSignal = this.viewController.signal;
        return this.viewSignal;
    }
    abortView() {
        if (!this.viewController) return;
        this.viewController.abort();
        this.viewController = null;
        this.viewSignal = null;
        const key = this.viewDict;
        if (key && this.tabStates[key] && this.tabStates[key].state == 'loading') {
            this.tabStates[key] = Object.assign({}, this.tabStates[key], { state: 'idle', text: '' });
            if (key == this.dict) this.paintStatus();
        }
        this.viewDict = null;
    }

    // the entries of the word shown, in the active dictionary; a dictionary without
    // the word stays active and shows its empty state (Jorge, 2026-12-15)
    async showEntries() {
        if (!this.current) return;
        const item = this.rememberShown(this.current);
        const word = item.query, dict = this.dict;
        const signal = this.beginView();
        this.viewDict = dict;
        const seq = ++this.searchSeq; // a slower earlier answer must not replace a newer one
        this.viewPending = true;
        try {
            // the tabs of the local dictionaries and the MW are marked while it is not known whether
            // they have the word; a dictionary that is not a tab is not looked up
            const local = {};
            Object.keys(LOCAL).filter(key => this.hasTab(key)).forEach(key => {
                this.setTab(key, this.missingText(key, word));
                const promise = this.localOf(item, key, signal).then(found => {
                    if (seq == this.searchSeq) this.setTab(key, found.headwords.length ? null
                        : found.failed ? serverMessage(found.failed, 0) : this.missingText(key, word));
                    return found;
                });
                promise.catch(() => {});
                local[key] = promise;
            });
            this.setTab('mw', t('dpd.mw-missing', { word }));
            const none = Promise.resolve({ entries: [] });
            const mw = !this.hasTab('mw') ? none : this.mwOf(item, signal).then(found => {
                if (seq == this.searchSeq) this.setTab('mw', found.entries.length ? null
                    : found.failed ? serverMessage(found.failed, 0) : t('dpd.mw-missing', { word }));
                return found;
            });
            mw.catch(() => {});
            const dop = !this.hasTab('dop') ? none : this.dopOf(item, signal).then(found => {
                if (seq == this.searchSeq) this.setTab('dop', found.failed ? serverMessage(found.failed, 0) : null);
                return found;
            });
            dop.catch(() => {});
            const cpd = !this.hasTab('cpd') ? none : this.cpdOf(item, signal).then(found => {
                if (seq == this.searchSeq) this.setTab('cpd', found.failed ? serverMessage(found.failed, 0) : null);
                return found;
            });
            cpd.catch(() => {});
            if (dict == 'dop' || dict == 'cpd') {
                this.setStatus(t('dpd.loading'), true);
                let found;
                try {
                    found = await (dict == 'dop' ? dop : cpd);
                } catch (err) {
                    if (isAbortError(err)) return;
                    throw err;
                }
                if (signal.aborted || seq != this.searchSeq) return;
                if (found.url) return dict == 'dop' ? this.showDop(found) : this.showCpd(found);
                return this.showEmpty(dict, word, found);
            }
            // the entries of a local dictionary only for its tab: the other lookups need just its index
            const entriesOf = LOCAL[dict] && local[dict]
                ? () => local[dict].then(found => found.headwords.length ? this.localEntriesOf(item, dict, signal) : found)
                : dict == 'mw' ? () => mw : null;
            if (entriesOf) {
                this.setStatus(t('dpd.loading'), true);
                let found;
                try {
                    found = await entriesOf();
                } catch (err) {
                    if (isAbortError(err)) return;
                    throw err;
                }
                if (signal.aborted || seq != this.searchSeq) return;
                if (found.entries && found.entries.length) {
                    if (dict == 'ped') return this.showPed(word, found);
                    if (LOCAL[dict]) return this.showPaliSinhala(dict, word, found);
                    return this.showMw(found);
                }
                return this.showEmpty(dict, word, found);
            }
            if (dict != 'dpd') return this.showEmpty(dict, word, {});
            // the Digital Pāḷi Dictionary
            this.showDictionary();
            const spanish = uiLanguage == 'es';
            const relayResult = spanish ? 'dpdEs' : 'dpd';
            if (item[relayResult]) { this.setStatus(''); this.render(item[relayResult]); return; }
            if (!spanish && item.local) { this.renderLocal(item.local); return; }
            this.setStatus(t('dpd.loading'), true);
            this.closePopup();
            empty(this.content);
            hide(empty(this.license));
            let answer, resp;
            if (!spanish && this.localDpd !== false) {   // the server's own extraction of DPD
                try {
                    resp = await fetch(`/dpd/entry?q=${encodeURIComponent(word)}`, fetchOptions(signal));
                    answer = await resp.json().catch(() => null);
                } catch (e) {
                    if (isAbortError(e)) return;
                    answer = null;
                }
                if (signal.aborted || seq != this.searchSeq) return;
                if (resp && resp.ok && answer) {
                    this.localDpd = true;
                    item.local = answer;
                    this.renderLocal(answer);
                    return;
                }
                // no extraction on this server (503 dpd-panel-missing), or a server older than it (404)
                const missing = resp && (resp.status == 404 || (resp.status == 503 && answer && answer.code == 'dpd-panel-missing'));
                if (!missing) {
                    this.setStatus(t('dpd.failed', { reason: serverMessage(answer, resp ? resp.status : 0) }));
                    return;
                }
                this.localDpd = false;   // dpdict.net, from now on
            }
            try {
                resp = await cancellableFetch(`/dpd/search_json?q=${encodeURIComponent(word)}${spanish ? '&lang=es' : ''}`, null, signal);
                answer = await resp.json().catch(() => null);
            } catch (e) {
                if (isAbortError(e)) return;
                answer = null;
            }
            if (signal.aborted || seq != this.searchSeq) return;
            if (!resp || !resp.ok || !answer) {
                this.setStatus(t('dpd.failed', { reason: serverMessage(answer, resp ? resp.status : 0) }));
                return;
            }
            if (!answer.summary_html && !answer.dpd_html) {
                this.setStatus(t('dpd.no-results', { word }), false, 'empty');
                return;
            }
            this.setStatus('');
            item[relayResult] = answer.dpd_html || answer.summary_html;   // DPD's summary repeats the entries: only without them
            this.render(item[relayResult]);
        } catch (err) {
            if (isAbortError(err)) return;
            if (seq == this.searchSeq) this.showLookupError(err);
        } finally {
            if (seq == this.searchSeq) this.viewPending = false;
        }
    }

    // the PED entries of the word and of its lemmas in DPD
    showPed(word, { entries, alike }) {
        this.showDictionary();
        this.setStatus('');
        const results = create('div', { class: 'ped-results' }, create('div', { class: 'dpd-crosscheck' }, t('dpd.ped-verify-mw')));
        // not the word nor its lemmas: headwords spelt alike, which may be other words
        if (alike) results.appendChild(create('div', { class: 'ped-alike' }, t('dpd.ped-alike', { word })));
        entries.forEach(e => results.appendChild(setDictionaryHtml(create('div', { class: 'ped-entry' }), e.d)));
        externalLinks(results, 'noopener');
        this.setContent(results);
        this.setLicense(create('div', { class: 'license-line' }, t('dpd.ped-credit'), ' · ',
            create('a', { href: 'https://buddhadust.net/backmatter/indexes/idx_downloads.htm', target: '_blank', rel: 'noopener' },
                t('menu.rights'))));
        this.applyNiggahita();
    }

    // the tab of a local dictionary without the word: why
    missingText(key, word) {
        if (key == 'dhatu') return t('dpd.roots-missing', { word, dictionary: DICTIONARIES[key].short });
        return key == 'ped' ? t('dpd.ped-missing', { word }) : t('dpd.ps-missing', { word, dictionary: DICTIONARIES[key].short });
    }

    // the entries of a Pāli–Sinhala dictionary for the word and its lemmas in DPD: the headword
    // as the dictionary prints it, in the reader's script, and the definition in Sinhala
    showPaliSinhala(key, word, { entries, alike }) {
        if (DICTIONARIES[key].myanmar) return this.showPaliMyanmar(key, word, { entries, alike });
        if (DICTIONARIES[key].thai) return this.showPaliThai(key, word, { entries, alike });
        this.showDictionary();
        this.setStatus('');
        const results = create('div', { class: 'ps-results' });
        if (alike) results.appendChild(create('div', { class: 'ped-alike' }, t('dpd.ps-alike', { word, dictionary: DICTIONARIES[key].short })));
        entries.forEach(e => {
            const entry = create('div', { class: 'ps-entry' }, create('b', { class: 'ps-headword' }, PT(e.h)), ' ');
            entry.appendChild(setDictionaryHtml(create('span', { class: 'ps-definition', lang: 'si' }), e.d));
            results.appendChild(entry);
        });
        this.setContent(results);
        this.setLicense(create('div', { class: 'license-line' }, t('dpd.ps-credit', { dictionary: DICTIONARIES[key].title }), ' ',
            create('a', { href: PALI_SINHALA_SITE, target: '_blank', rel: 'noopener' }, PALI_SINHALA_SITE.replace(/^https:\/\//, ''))));
    }

    // the entries of a Pāḷi–Myanmar dictionary for the word and its lemmas in DPD, as the
    // dictionary prints them: the headword and its gender in bold, the text in Myanmar
    showPaliMyanmar(key, word, { entries, alike }) {
        this.showDictionary();
        this.setStatus('');
        const results = create('div', { class: 'ps-results' });
        if (alike) results.appendChild(create('div', { class: 'ped-alike' }, t('dpd.ps-alike', { word, dictionary: DICTIONARIES[key].short })));
        entries.forEach(e => results.appendChild(setDictionaryHtml(create('div', { class: 'ps-entry pm-entry', lang: 'my' }), e.d)));
        this.setContent(results);
        this.setLicense(create('div', { class: 'license-line' }, t('dpd.pm-credit', { dictionary: DICTIONARIES[key].title }), ' ',
            create('a', { href: PALI_MYANMAR_SITE, target: '_blank', rel: 'noopener' }, PALI_MYANMAR_SITE.replace(/^https:\/\//, ''))));
    }

    // the entries of the Pāḷi–Thai dictionary for the word and its lemmas in DPD, as the dictionary
    // gives them: the Thai term in bold, its Thai definitions and their English
    showPaliThai(key, word, { entries, alike }) {
        this.showDictionary();
        this.setStatus('');
        const results = create('div', { class: 'ps-results' });
        if (alike) results.appendChild(create('div', { class: 'ped-alike' }, t('dpd.ps-alike', { word, dictionary: DICTIONARIES[key].short })));
        entries.forEach(e => results.appendChild(setDictionaryHtml(create('div', { class: 'ps-entry pt-entry', lang: 'th' }), e.d)));
        this.setContent(results);
        this.setLicense(create('div', { class: 'license-line' }, t('dpd.pt-credit', { dictionary: DICTIONARIES[key].title }), ' ',
            create('a', { href: PALI_THAI_SITE, target: '_blank', rel: 'noopener' }, PALI_THAI_SITE.replace(/^https?:\/\//, ''))));
    }

    // the MW entries of the Sanskrit DPD gives for the word, under that Sanskrit
    showMw({ entries, sanskrit }) {
        this.showDictionary();
        this.setStatus('');
        const results = create('div', { class: 'mw-results' }, create('div', { class: 'dpd-crosscheck' }, t('dpd.mw-verify-ped')));
        if (sanskrit) results.appendChild(create('div', { class: 'mw-sanskrit' }, t('dpd.mw-sanskrit', { sanskrit })));
        entries.forEach(e => results.appendChild(setDictionaryHtml(create('div', { class: 'mw-entry' }), e.html)));
        externalLinks(results, 'noopener');
        this.setContent(results);
        this.setLicense(create('div', { class: 'license-line' }, t('dpd.mw-credit') + ' ',
            create('a', { href: MW_LICENSE, target: '_blank', rel: 'license noopener' }, MW_LICENSE)));
    }

    // the active dictionary has no entry for the word: the tab stays active, says why and offers
    // to open the word in DPD; a lookup failure is said in the tab too, not in another one
    showEmpty(key, word, found = {}) {
        this.showDictionary();
        this.setTabState(key, found.failed ? 'error' : 'empty');
        const message = found.missing ? t('dpd.not-in-dictionary', { word })
            : found.failed ? serverMessage(found.failed, 0)
            : key == 'mw' ? t('dpd.mw-missing', { word })
            : key == 'dop' || key == 'cpd' ? t('dpd.no-results', { word })
            : this.missingText(key, word);
        const results = create('div', { class: 'dpd-empty' }, create('p', { class: 'dpd-empty-message' }, message));
        this.setContent(results);
        hide(empty(this.license));
    }

    // a frame request bears a cancellation token: when this view is abandoned, the server cancels
    // the frame's requests too (the token goes in the URL and embed.js sends it with its scripts' requests)
    frameUrl(url, signal) {
        const token = newRequestToken();
        const cancel = () => sendCancel(token);
        if (signal) {
            if (signal.aborted) cancel();
            else signal.addEventListener('abort', cancel);
        }
        return `${url}${url.includes('?') ? '&' : '?'}_rt=${encodeURIComponent(token)}`;
    }

    // a word double-clicked in the DoP or CPD frame: look it up in the same active dictionary,
    // adding it to that tab's history so back and forward follow the frame's lookups
    onFrameWord(event) {
        const data = event.data;
        if (!data || typeof data != 'object' || data.type != 'tipitaka-frame-word' || Object.keys(data).length > 2) return;
        const frame = qs('iframe.dop-frame', this.root);
        if (!frame || event.source !== frame.contentWindow || frame.getAttribute('data-dict') != this.dict) return;
        if (this.dict != 'dop' && this.dict != 'cpd') return;
        if (!this.enabled) return;
        const word = typeof data.word == 'string' ? data.word.trim() : '';
        if (!word || /\s/.test(word)) return;
        this.search(word, this.dict, false);
    }

    // the DoP in a frame, at the lemma of the word
    showDop({ url, site }) {
        this.showDictionary();
        this.setStatus('');
        this.setContent(this.visitNote('A Dictionary of Pāli', site, 'gandhari.org'),
            create('iframe', { class: 'dop-frame', src: this.frameUrl(url, this.viewSignal), title: DICTIONARIES.dop.title, 'data-dict': 'dop' }));
        this.setLicense(create('div', { class: 'license-line' }, t('dpd.dop-credit')));
    }

    // the CPD in a frame, at the lemma of the word (the same frame as the DoP's)
    showCpd({ url, site }) {
        this.showDictionary();
        this.setStatus('');
        this.setContent(this.visitNote('A Critical Pāli Dictionary', site, 'cpd.uni-koeln.de'),
            create('iframe', { class: 'dop-frame', src: this.frameUrl(url, this.viewSignal), title: DICTIONARIES.cpd.title, 'data-dict': 'cpd' }));
        this.setLicense(create('div', { class: 'license-line' }, t('dpd.cpd-credit')));
    }

    // the status of the active dictionary tab: loading only while its own query waits, error only
    // when its query fails; switching tab paints the state of that tab (Jorge, 2026-12-15)
    setStatus(text, loading = false, state = '') {
        this.setTabState(this.dict, state || (loading ? 'loading' : text ? 'error' : 'ready'), text || '');
    }

    setTabState(key, state, text = '') {
        this.tabStates[key] = { state, text, word: this.current ? this.current.query : '' };
        if (key == this.dict) this.paintStatus();
    }

    paintStatus() {
        if (!this.status || !this.root) return;
        const state = this.tabStates[this.dict] || { state: 'idle', text: '' };
        const loading = state.state == 'loading';
        this.status.textContent = state.text;
        toggle(this.status, !!state.text);
        this.status.classList.toggle('dpd-loading', loading);
        qs('.dpd-search-go', this.root).classList.toggle('dpd-loading', loading);
        const active = qs('.dpd-tab.active', this.root);
        qsa('.dpd-tab', this.root).forEach(tab => tab.setAttribute('aria-busy', String(tab === active && loading)));
        this.root.setAttribute('aria-busy', String(loading));
    }

    // an unexpected failure of the active lookup: it stays in its tab, never as another tab's state
    showLookupError(err) {
        const reason = err && err.message ? err.message : serverMessage(err && err.answer, err && err.status || 0);
        this.showDictionary();
        this.closePopup();
        empty(this.content);
        hide(empty(this.license));
        this.setStatus(t('dpd.failed', { reason }), false, 'error');
    }

    // the content of the panel replaced by nodes, scrolled to the top
    setContent(...nodes) {
        this.closePopup();
        append(empty(this.content), ...nodes);
        this.content.scrollTop = 0;
    }
    // the licence line at the foot of the panel replaced by a node, shown
    setLicense(node) {
        append(empty(this.license), node);
        show(this.license);
    }

    // ---------- the entries ----------

    // an answer of the server's own extraction (GET /dpd/entry), laid out by dpd-entry.js
    renderLocal(answer) {
        const found = renderAnswer(answer);
        const credit = create('div', { class: 'license-line' },
            t('dpd.credit', { ...DPD_CITATION, version: answer.version || '', license: DPD_LICENSE_NAME }) + ' ',
            create('a', { href: DPD_LICENSE, target: '_blank', rel: 'license noopener' }, DPD_LICENSE));
        if (!found) {
            this.setStatus(t('dpd.no-results', { word: answer.query }), false, 'empty');
            this.closePopup();
            append(empty(this.content), setDictionaryHtml(create('div', { class: 'dpd-results' }), suggestionsHtml(answer.query, answer.suggestions)));
            hide(empty(this.license));
            return;
        }
        this.setStatus('');
        const results = setDictionaryHtml(create('div', { class: 'dpd-results' }), found);
        externalLinks(results, 'noopener');
        markApostrophes(results);
        markGrammarLookups(results);
        markGrammarDict(results);
        markFamilyLookups(results);
        this.setLicense(credit);
        this.setContent(results);
        this.applyNiggahita();
        this.applySectionDefaults();
        this.markVariants();
        this.setupSorting();
    }

    // the HTML of a large section, asked for once (GET /dpd/part); shared by its consumers and
    // cancelled with the view
    part(address, signal) {
        return this.requests.subscribe(`part:${address}`, innerSignal =>
            fetch(`/dpd/part?${address}`, fetchOptions(innerSignal)).then(resp => resp.ok ? resp.text()
                : resp.json().catch(() => null).then(answer => Promise.reject({ status: resp.status, answer }))),
            { signal });
    }

    // a section of the server's extraction opened for the first time: its content, asked for now
    loadPart(section) {
        const address = section.getAttribute('data-part');
        if (!address || section.getAttribute('data-loaded')) return;
        const signal = this.viewSignal;
        section.setAttribute('data-loaded', 'loading');
        append(empty(section), create('p', { class: 'dpd-part-loading' }, t('dpd.loading')));
        this.pendingParts++;
        Promise.all(address.split('|').map(a => this.part(a, signal))).then(parts => {
            this.pendingParts = Math.max(0, this.pendingParts - 1);
            if (signal && signal.aborted) { section.removeAttribute('data-loaded'); return; }
            const box = setDictionaryHtml(create('div'), parts.join(''));
            const script = appSettings.get('paliScript');   // before its heading is translated:
            paliInflections(box, script, name => inflectionPattern(name, word => paliText(word, script)));
            localizeDpdTables(box);
            markApostrophes(box);
            markFamilyLookups(box);
            externalLinks(box, 'noopener');
            empty(section);
            while (box.firstChild) section.appendChild(box.firstChild);
            section.setAttribute('data-loaded', 'yes');
            this.applyNiggahita();
        }, failure => {
            this.pendingParts = Math.max(0, this.pendingParts - 1);
            if (isAbortError(failure)) {
                section.removeAttribute('data-loaded');
                return;
            }
            const { status = 0, answer = null } = failure && typeof failure == 'object' ? failure : {};
            section.removeAttribute('data-loaded');
            append(empty(section), create('p', {}, t('dpd.failed', { reason: serverMessage(answer, status) })));
        });
    }

    render(html) {
        const box = setDictionaryHtml(create('div'), html);
        localizeDpdTables(box);
        markApostrophes(box);
        const results = box;
        results.className = 'dpd-results';
        qsa('a.dpd-button.play', results).forEach(remove);
        markGrammarLookups(results);
        markGrammarDict(results);
        markFamilyLookups(results);
        // the grammar of the form (its heading and its table), DPD's last block, first (Jorge, 2026-12-14)
        qsa('h3[id^="grammar: "]', results).reverse().forEach(head => {
            const table = head.nextElementSibling;
            if (head.parentNode !== results) return;
            if (table && table.querySelector('table.grammar_dict')) results.insertBefore(table, results.firstChild);
            results.insertBefore(head, results.firstChild);
        });
        // DPD's declension, conjugation and frequency open in a popup, as in the entries of dpd-entry.js
        qsa('[id^="declension_"], [id^="conjugation_"], [id^="frequency_"]', results)
            .forEach(box => box.classList.add('dpd-popup-section'));
        externalLinks(results, 'noopener');
        // DPD's licence line stays at the foot of the panel, outside the scrolling entries
        const license = qsa('.license-line', results);
        license.forEach(remove);
        license.forEach(line => externalLinks(line, 'license noopener'));
        append(empty(this.license), license);
        toggle(this.license, license.length > 0);
        this.setContent(results);
        this.applyNiggahita();
        this.applySectionDefaults();
        this.markVariants();
        this.setupSorting();
    }

    onContentClick(e) {
        const link = e.target.closest('a');
        if (!link) return;
        if (link.matches('.dpd-search-word')) {   // a word in the entries: looked up in the active tab
            e.preventDefault();
            this.search(link.getAttribute('data-word'), this.dict, false);
            return;
        }
        if (link.matches('.dpd-button[data-target]')) {
            e.preventDefault();
            this.toggleSection(link);
            return;
        }
        const href = link.getAttribute('href') || '';
        if (href[0] == '#') { // a link to another part of the answer: there, inside the panel (the address stays as it is)
            e.preventDefault();
            let id;
            try { id = decodeURIComponent(href.slice(1)); } catch (_) { return; }
            const target = dictionaryTarget(this.content, id);
            if (target) target.scrollIntoView();
        }
    }

    toggleSection(button) {
        const target = button.getAttribute('data-target');
        const section = dictionaryTarget(this.content, target) || dictionaryTarget(this.popupBody, target);
        if (!section) return;
        if (section.classList.contains('dpd-popup-section')) {
            if (!this.popup.hidden && this.popupBody.contains(section)) return this.closePopup();
            return this.openPopup(section, button.textContent.trim());
        }
        if (this.options.oneButton) {
            qsa('.dpd-button[data-target]', this.content).filter(b => b !== button).forEach(b => b.classList.remove('active'));
            qsa('.content', this.content).filter(c => c !== section && !c.matches('.summary')).forEach(c => c.classList.add('hidden'));
        }
        section.classList.toggle('hidden');
        button.classList.toggle('active');
        if (!section.classList.contains('hidden')) this.loadPart(section);
    }

    // The declension (conjugation) and frequency of an entry open in a popup over the page, not unfolded in
    // the entry (Jorge, 2026-12-14): its section is moved into the popup and put back in its place when it
    // closes (its button ×, Escape, a click outside it, or a new answer in the panel). Inside the panel's
    // root, so its words are looked up and its links followed as in the entries.
    setupPopup() {
        this.popup = fromHtml(`<div class="dpd-popup" role="dialog" hidden><div class="dpd-popup-head"><span class="dpd-popup-title"></span>`
            + `<button type="button" class="dpd-popup-close"><i class="icon icon-x" aria-hidden="true"></i></button></div>`
            + `<div class="dpd-popup-body"></div></div>`);
        const close = qs('.dpd-popup-close', this.popup);
        close.title = t('tab.close');
        close.setAttribute('aria-label', t('tab.close'));
        close.addEventListener('click', () => this.closePopup());
        this.popupBody = qs('.dpd-popup-body', this.popup);
        this.popupBody.addEventListener('click', e => this.onContentClick(e));
        this.root.appendChild(this.popup);
        escapeLayer(LAYER.POPUP, () => !this.popup.hidden, () => this.closePopup());
        document.addEventListener('mousedown', e => {
            // a button that opens a popup decides on click: a click on the one already open closes it
            if (!this.popup.hidden && !this.popup.contains(e.target) && !e.target.closest('.dpd-button[data-target]')) this.closePopup();
        }, true);
    }

    openPopup(section, title) {
        this.closePopup();
        this.popupPlace = section.parentNode ? document.createComment('popup') : null;
        if (this.popupPlace) section.parentNode.insertBefore(this.popupPlace, section);
        qs('.dpd-popup-title', this.popup).textContent = title;
        this.popupBody.appendChild(section);
        section.classList.remove('hidden');
        this.popup.hidden = false;
        this.popupBody.scrollTop = 0;
        if (section.getAttribute('data-part')) this.loadPart(section);
    }

    // The citation of DPD itself in the popup (author, title, version, DOI and licence); the version
    // is the release of the server's extraction (GET /dpd/version), so an update needs no change here
    showCredits() {
        const version = create('span', {}, t('dpd.loading'));
        const citation = create('p', { class: 'dpd-citation' }, `${DPD_CITATION.author}. `, create('i', {}, DPD_CITATION.dictionary),
            '. ', version, ' ', create('a', { href: DPD_DOI, target: '_blank', rel: 'noopener' }, DPD_DOI));
        const box = create('div', { class: 'dpd-credits' }, citation,
            create('p', {}, `${t('dpd.cite-license')}: `, create('a', { href: DPD_LICENSE, target: '_blank', rel: 'license noopener' }, DPD_LICENSE_NAME)));
        this.openPopup(box, DPD_CITATION.dictionary);
        if (!this.dpdVersion) {
            this.dpdVersion = fetch('/dpd/version').then(resp => resp.ok ? resp.json() : null)
                .then(answer => answer && answer.version || null, () => null);
        }
        this.dpdVersion.then(release => {
            if (release) version.textContent = `Version ${release}.`;
            else {
                this.dpdVersion = null;   // asked again next time
                version.textContent = '';
                citation.appendChild(create('span', { class: 'dpd-citation-unknown' }, ` (${t('dpd.cite-unknown')})`));
            }
        });
    }

    closePopup() {
        if (!this.popup || this.popup.hidden) return;
        this.popup.hidden = true;
        const section = this.popupBody.firstChild;
        if (section) {
            section.classList.add('hidden');
            if (this.popupPlace && this.popupPlace.parentNode) this.popupPlace.parentNode.replaceChild(section, this.popupPlace);
            else remove(section);
        }
        this.popupPlace = null;
    }

    // grammar and example sections start open or closed as set; the buttons still toggle them
    applySectionDefaults() {
        [['grammar', this.options.grammar], ['example', this.options.example]].forEach(([name, open]) => {
            qsa(`[name="${name}-button"]`, this.content).forEach(el => el.classList.toggle('active', open));
            qsa(`[name="${name}-div"]`, this.content).forEach(el => el.classList.toggle('hidden', !open));
        });
    }

    // the block of variant readings, hidden unless the setting shows them
    // (ids: dpd-variants-<word> from the local extraction, "variants: <word>" from dpdict.net)
    // A word DPD knows only by its variant readings keeps them shown, as DPD's app (which always
    // shows them) would: else the panel would be empty.
    markVariants() {
        const heads = qsa('h3[id^="dpd-variants-"], h3[id^="variants: "]', this.content);
        if (heads.length == qsa('h3[id]', this.content).length) return;   // also none
        heads.forEach(head => {
            head.classList.add('dpd-variants');
            const next = head.nextElementSibling;
            if (next && next.matches('div')) next.classList.add('dpd-variants');
        });
    }

    applyNiggahita() {
        const [from, to] = this.options.niggahita ? ['ṃ', 'ṁ'] : ['ṁ', 'ṃ'];
        eachText(this.content, node => {
            if (node.nodeValue.indexOf(from) >= 0) node.nodeValue = node.nodeValue.split(from).join(to);
        });
    }

    // the columns of the grammar dictionary sort on click: up, down, as it came
    setupSorting() {
        qsa('table.grammar_dict', this.content).forEach(table => {
            const tbody = qs('tbody', table);
            const headers = qsa('th', table).filter(th => !th.matches('#col5'));
            const bodyRows = () => tbody ? Array.prototype.filter.call(tbody.children, row => row.matches('tr')) : [];
            const original = bodyRows();
            const label = th => th.textContent.replace(/[⇅▲▼]/g, '').trim();
            headers.forEach(th => {
                th.style.cursor = 'pointer';
                th.textContent = `${label(th)} ⇅`;
                th.addEventListener('click', e => {
                e.stopPropagation();
                const order = { '': 'asc', asc: 'desc', desc: '' }[sortOrder.get(th) || ''];
                let rows = original.slice();
                if (order) {
                    const col = th.cellIndex, pali = th.id == 'col1' || th.id == 'col6';
                    const value = row => {
                        // a word shown in the reader's script is sorted by its Roman form, kept by its link
                        const cell = row.cells[col], link = cell && cell.querySelector('a.dpd-search-word');
                        const text = link ? link.getAttribute('data-word') : cell ? cell.textContent.trim() : '';
                        return pali ? paliSortKey(text) : text;
                    };
                    rows = bodyRows().sort((a, b) =>
                        (order == 'asc' ? 1 : -1) * value(a).localeCompare(value(b)));
                }
                if (tbody) append(tbody, rows);
                headers.forEach(h => { sortOrder.set(h, ''); h.textContent = `${label(h)} ⇅`; });
                sortOrder.set(th, order);
                th.textContent = `${label(th)} ${{ asc: '▲', desc: '▼', '': '⇅' }[order]}`;
                });
            });
        });
    }

    showInfo() {
        const info = this.dict == 'dpd'
            ? create('div', { class: 'dpd-info' },
                create('h3', {}, t('dpd.how-to-use')),
                create('p', {}, create('b', {}, t('dpd.info-internet-title')), create('br'),
                    t(uiLanguage != 'es' && this.localDpd === false ? 'dpd.info-internet' : 'dpd.info-local')),
                create('p', {}, create('b', {}, t('dpd.info-search-title')), create('br'),
                    '• ', this.hintLine('dpd.hint-double-click', 'dpd.double-click'), create('br'),
                    '• ', this.hintLine('dpd.hint-drag', 'dpd.drag')),
                create('p', {}, create('b', {}, t('dpd.info-hide-title')), create('br'), t(this.atBottom() ? 'dpd.info-hide-bottom' : 'dpd.info-hide')))
            : create('div', { class: 'dpd-info' },
                create('h3', {}, t('dpd.how-to-use')),
                create('p', {}, t('dpd.start-dictionary', { dictionary: DICTIONARIES[this.dict].title })));
        this.abortView();
        this.viewPending = false;
        this.setContent(info);
        hide(empty(this.license));
        this.tabStates = {};
        this.searchSeq++;   // no word: an answer still coming is not shown, and all tabs are open
        Object.keys(DICTIONARIES).forEach(key => this.setTab(key, null));
        this.showDictionary();
        this.paintStatus();
    }

    // ---------- options ----------

    setOption(name, value) {
        this.options[name] = value;
        appSettings.set('dpd', this.options);
        this.applyOptions();
        if (name == 'grammar' || name == 'example') this.applySectionDefaults();
    }

    applyOptions() {
        this.root.style.fontSize = `${this.shownFontSize()}px`;
        this.root.classList.toggle('dpd-no-sandhi', !this.options.sandhi);
        this.root.classList.toggle('dpd-no-variants', !this.options.variants);
        this.applyNiggahita();
    }

    applyTheme() {
        const key = appSettings.get('dpdTheme') || 'auto';
        const theme = THEMES[key] || readerColors();
        const [h, s, l] = toHsl(parseColor(theme.primary));
        const primary = hsl(h, s, l), primaryAlt = hsl((h + 7) % 360, s, Math.max(0, l - 10));
        const primaryText = hsl((h + 7) % 360, Math.max(0, s - 21), Math.max(0, l - 2));
        const style = this.root.style;
        style.setProperty('--dpd-bg', theme.bg);
        style.setProperty('--dpd-text', theme.text);
        style.setProperty('--dpd-primary', primary);
        style.setProperty('--dpd-primary-alt', primaryAlt);
        style.setProperty('--dpd-primary-text', primaryText);
        style.setProperty('--dpd-button-text', theme.onPrimary || contrastText(primaryAlt));
        style.setProperty('--dpd-tip-text', theme.onPrimary || contrastText(primary));
        // the reader's brown is for backgrounds and lines: text keeps the text colour
        if (theme.onPrimary || theme.ink) style.setProperty('--dpd-ink', theme.ink || theme.text);
        else style.removeProperty('--dpd-ink');
        if (theme.gray) style.setProperty('--dpd-gray', theme.gray);
        else style.removeProperty('--dpd-gray');
        // frequency heat map: from clear to full in the primary colour
        for (let i = 0; i <= 10; i++) {
            if (theme.ownFreq) style.removeProperty(`--dpd-freq${i}`);
            else style.setProperty(`--dpd-freq${i}`, hsl(h, s, 50, i / 10));
        }
        this.root.style.fontFamily = theme.font || DPD_FONT;
        this.root.classList.toggle('dpd-dark', !!theme.dark);
    }

    // ---------- menus ----------

    closeMenus() {
        qsa('.dpd-menu', this.root).forEach(remove);
        if (this.menuListener) document.removeEventListener('click', this.menuListener);
        this.menuListener = null;
    }

    toggleMenu(e, which) {
        e.stopPropagation();
        const open = qs(`.dpd-${which}-menu`, this.root);
        this.closeMenus();
        if (open) return;
        const menu = which == 'theme' ? this.themeMenu() : this.settingsMenu();
        menu.classList.add('dpd-menu', `dpd-${which}-menu`);
        this.root.appendChild(menu);
        // a click anywhere else closes it
        this.menuListener = ev => { if (!menu.contains(ev.target)) this.closeMenus(); };
        document.addEventListener('click', this.menuListener);
    }

    themeMenu() {
        const current = appSettings.get('dpdTheme') || 'auto';
        const menu = create('div');
        THEME_KEYS.forEach(([key, label]) => {
            const item = create('div', {}, t(label));
            item.classList.toggle('active', key == current);
            item.addEventListener('click', () => { appSettings.set('dpdTheme', key); this.applyTheme(); this.closeMenus(); });
            menu.appendChild(item);
        });
        return menu;
    }

    settingsMenu() {
        const menu = create('div', {}, create('h3', {}, t('dpd.settings')));
        const size = create('span', {}, `${this.fontSize()}px`);
        const step = d => {
            const v = this.fontSize() + d;
            if (v < FONT_SIZES[0] || v > FONT_SIZES[1]) return;
            this.setOption('fontSize', v);
            size.textContent = `${v}px`;
        };
        const minus = create('button', { type: 'button' }, '-'), plus = create('button', { type: 'button' }, '+');
        minus.addEventListener('click', () => step(-1));
        plus.addEventListener('click', () => step(+1));
        menu.appendChild(create('div', { class: 'dpd-setting' }, create('span', {}, t('dpd.font-size')),
            create('span', { class: 'dpd-font-size' }, minus, size, plus)));
        [['niggahita', 'dpd.option-niggahita'], ['grammar', 'dpd.option-grammar'], ['example', 'dpd.option-example'],
            ['oneButton', 'dpd.option-one-button'], ['sandhi', 'dpd.option-sandhi'],
            ['variants', 'dpd.option-variants']].forEach(([name, label]) => {
            const box = create('input', { type: 'checkbox' });
            box.checked = !!this.options[name];
            box.addEventListener('change', () => this.setOption(name, box.checked));
            menu.appendChild(create('div', { class: 'dpd-setting' }, UT(label),
                create('label', { class: 'dpd-switch' }, box, create('span'))));
        });
        // the dictionaries that are tabs: DPD always, at most MAX_TABS
        menu.appendChild(create('h3', {}, t('dpd.tabs-title')));
        menu.appendChild(create('div', { class: 'dpd-setting-note' }, t('dpd.tabs-limit', { count: MAX_TABS })));
        const boxes = Object.keys(DICTIONARIES).map(key => {
            const box = create('input', { type: 'checkbox', value: key });
            box.checked = this.hasTab(key);
            menu.appendChild(create('div', { class: 'dpd-setting' }, create('span', {}, DICTIONARIES[key].title),
                create('label', { class: 'dpd-switch' }, box, create('span'))));
            return box;
        });
        const limit = () => {
            const count = boxes.filter(b => b.checked).length;
            boxes.forEach(b => { b.disabled = b.value == 'dpd' || (!b.checked && count >= MAX_TABS); });
        };
        boxes.forEach(box => box.addEventListener('change', () => {
            limit();
            this.setTabs(boxes.filter(b => b.checked).map(b => b.value));
        }));
        limit();
        // at the foot of the menu: disable the dictionary (red) or enable it again (green)
        const power = create('button', { type: 'button', class: 'dpd-power-item',
            title: t(this.enabled ? 'dpd.disable-tip' : 'dpd.enable-tip') }, t(this.enabled ? 'dpd.disable' : 'dpd.enable'));
        power.addEventListener('click', () => {
            this.closeMenus();
            if (this.enabled) this.confirmDisable(); else this.setEnabled(true);
        });
        menu.appendChild(power);
        return menu;
    }
}

// typing Velthuis in the search box gives the Pāḷi letters
// the sort order of a column header of the grammar dictionary: 'asc', 'desc' or '' (as it came)
const sortOrder = new WeakMap();

function dictionaryTarget(root, id) {
    return id && qsa('[id]', root).find(element => element.id === id);
}

// the links of root that leave the reader open in another window
function externalLinks(root, rel) {
    qsa('a[href^="http"]', root).forEach(a => { a.setAttribute('target', '_blank'); a.setAttribute('rel', rel); });
}

function velthuis(text) {
    return text.replace(/aa/g, 'ā').replace(/ii/g, 'ī').replace(/uu/g, 'ū').replace(/"n/g, 'ṅ').replace(/~n/g, 'ñ')
        .replace(/\.t/g, 'ṭ').replace(/\.d/g, 'ḍ').replace(/\.n/g, 'ṇ').replace(/\.m/g, 'ṃ').replace(/\.l/g, 'ḷ')
        .replace(/\.h/g, 'ḥ');
}

function eachText(root, fn) {
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT, null, false);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach(fn);
}

// each sandhi apostrophe in its own element, so that a setting can hide them all
function markApostrophes(root) {
    eachText(root, node => {
        if (node.nodeValue.indexOf("'") < 0) return;
        const pieces = node.nodeValue.split("'");
        const frag = document.createDocumentFragment();
        pieces.forEach((piece, i) => {
            if (i) frag.appendChild(create('span', { class: 'dpd-apostrophe' }, "'"));
            if (piece) frag.appendChild(document.createTextNode(piece));
        });
        node.parentNode.replaceChild(frag, node);
    });
}

export const dpdPanel = new DpdPanel();
