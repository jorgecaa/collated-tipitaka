"use strict";

// The strip between the tabs and the text that says where the reader is: the unit being read, its
// title and its number in the VRI edition, centred, "Cūḷadukkhakkhandha Sutta (MN 14)", updated
// as the text is scrolled and the tabs change (Jorge, 2026-12-11). Drawn like the dedication.
//
// The units come from the reference index's build (tools/reference-index/build.mjs):
// data/reference-units.json, {fileId: [[line, id, title], …]}, the line where each unit of the table
// of foureditions starts (its title, or its first line when it has none), its id and its title in
// Roman script. The unit read is the last one that starts at or before the first line shown. A
// unit with no title, and a text with no unit (the commentaries), are named by the title above the
// first line shown, as the text prints it; with no unit, without a number. Above the first unit of
// a text and below no title, the first unit is named.
//
// A commentary names the root text's unit it comments, "Commentary on Sabbāsava Sutta (MN 2)", and a
// subcommentary the commentary's section it comments, "Subcommentary on Sabbāsavasuttavaṇṇanā"
// (Jorge, 2026-12-12): the section read is followed to its place in the other text by the
// commentary links (server-data/commentary-links.json, tools/commentary-links/build.mjs; downloaded
// the first time a commentary is read), and that place named as the strip names it in that text;
// the root text by its unit (and number), the commentary by the title above it, read from its text
// file. Without a link (the anuṭīkā have none) it names its own title. The kind of a text (m root,
// a commentary, t or ta subcommentary) comes from the tree (kindOf, given by index.js).
//
// The title is shown in the reader's script; in Roman, the word sutta stands apart and capitalised,
// as the English editions write it ("Cūḷadukkhakkhandhasuttaṃ" → "Cūḷadukkhakkhandha Sutta").

import unitsUrl from '../data/reference-units.json?url';
import linksUrl from '../server-data/commentary-links.json?url';
import { TextProcessor, Script } from './pali-script.js';
import { appSettings } from './settings.js';
import { create, qs } from './dom.js';
import { t } from './i18n.js';

let units = null;            // fileId → its units, once downloaded
let loading = null;
const loadUnits = () => loading || (loading = fetch(unitsUrl).then(r => r.ok ? r.json() : {})
    .catch(() => ({})).then(json => { units = json; update(); }));

// the commentary links (fileId → {section line: {m|a|t: [fileId, line, method]}}), once downloaded
let links = null, linksLoading = null;
const loadLinks = () => linksLoading || (linksLoading = fetch(linksUrl).then(r => r.ok ? r.json() : {})
    .catch(() => ({})).then(json => { links = json.files || {}; soon(); }));

// the titles of other texts, read from their files: fileId → [[line, title in Sinhala], …]
const titles = new Map();
const TITLE_LINE = /^(cha|tit|sub):(?:\d+:)?(.*)$/;
function loadTitles(fileId) {
    if (titles.has(fileId)) return titles.get(fileId);
    titles.set(fileId, null);
    fetch(`/text/${fileId}.txt`).then(r => r.ok ? r.text() : '').catch(() => '').then(text => {
        const list = [];
        text.split('\n').forEach((line, i) => {
            const m = TITLE_LINE.exec(line);
            if (m) list.push([i + 1, m[2].replace(/<n>.*?<\/n>/g, '').replace(/<[^>]*>/g, '').trim()]);
        });
        titles.set(fileId, list);
        soon();
    });
    return null;
}
// the title at or above a line of another text, in the reader's script; null while its file loads
function otherTitle(fileId, line) {
    const list = loadTitles(fileId);
    if (!list) return null;
    let found = '';
    for (const [at, title] of list) {
        if (at > line) break;
        found = title;
    }
    return found ? displayTitle(TextProcessor.convert(found, Script.RO)) : '';
}

let strip = null, frame = 0;
let kindOf = () => '';       // fileId → its kind in its collection: m (root text), a, t, ta …

// the title of a unit as the reader's script writes it
function displayTitle(title) {
    const script = appSettings.get('paliScript');
    if (script === Script.RO) {
        const named = title.normalize('NFC').replace(/^(.+?)suttaṃ?$/, (all, stem) => `${stem} Sutta`);
        return named.charAt(0).toUpperCase() + named.slice(1);
    }
    return TextProcessor.convert(TextProcessor.convertFrom(title, Script.RO), script);
}

// the line div shown at the top of a text pane: the one under a point just inside its top edge
function topLine(pane) {
    const box = pane.getBoundingClientRect();
    const x = box.left + box.width / 2;
    for (let dy = 4; dy < Math.min(box.height, 120); dy += 12) {
        const hit = document.elementFromPoint(x, box.top + dy);
        const line = hit && hit.closest && hit.closest('div[line-ind]');
        if (line && pane.contains(line)) return line;
    }
    return null;
}

// the title printed above a line (or the line itself when it is a title), as the text shows it
function titleAbove(line) {
    for (let el = line; el; el = el.previousElementSibling) {
        if (el.hasAttribute('tt')) {
            const text = qs('.line-text', el);
            return text ? text.textContent.trim() : '';
        }
    }
    return '';
}

// the name of a place of a text: its unit and number, else the title above it; titleOf gives the
// title above a line, from the page shown or from the file
function placeLabel(fileId, at, titleOf) {
    const list = (units && units[fileId]) || [];
    let unit = null;
    for (const entry of list) {   // a few hundred at most, in the order of the text
        if (entry[0] > at) break;
        unit = entry;
    }
    // above the first unit (the headings of the book, of the chapter): the first unit, that follows
    if (!unit && list.length && !titleOf()) unit = list[0];
    if (!unit) return titleOf();
    const title = unit[2] ? displayTitle(unit[2]) : titleOf();
    if (title === null) return null;
    return title ? `${title} (${unit[1]})` : unit[1];
}

// the place of the other text that the section of a line comments: [fileId, line] or null
function linked(fileId, at, hier) {
    const sections = links && links[fileId];
    if (!sections) return null;
    let section = -1;   // the section of the line: the largest section line not above it
    for (const key in sections) {
        const n = Number(key);
        if (n <= at && n > section) section = n;
    }
    return section >= 0 && sections[section][hier] || null;
}

function label(pane) {
    const line = topLine(pane);
    if (!line) return '';
    const fileId = pane.getAttribute('file-id');
    const at = Number(line.getAttribute('line-ind'));
    const own = placeLabel(fileId, at, () => titleAbove(line));
    const kind = kindOf(fileId) || '';
    const commentary = kind.startsWith('a'), sub = kind.startsWith('t');
    if (!commentary && !sub) return own;
    if (!links) { loadLinks(); return ''; }
    const place = linked(fileId, at, commentary ? 'm' : 'a');
    const name = !place ? own : commentary ? placeLabel(place[0], place[1], () => otherTitle(place[0], place[1]))
        : otherTitle(place[0], place[1]);
    if (name === null) return '';   // the other text's titles are being read: asked again then
    if (!name) return own;
    return t(commentary ? 'location.commentary-of' : 'location.subcommentary-of', { title: name });
}

function update() {
    frame = 0;
    if (!strip) return;
    // a commentary with its subcommentary beside it takes the place of the root text, on the left: the
    // strip names that commentary ("Commentary on …")
    const left = qs('#text-view-area .tab-contents > .related-primary > .tab-content');
    const pane = left && left.getClientRects().length ? left
        : qs('#text-view-area .tab-contents > .tab-content.active');
    const text = pane ? label(pane) : '';
    strip.textContent = text || ' ';   // the strip keeps its height while nothing is known
    strip.setAttribute('script', appSettings.get('paliScript'));
}
const soon = () => { if (!frame) frame = requestAnimationFrame(update); };

export function initLocationStrip(kind) {
    if (kind) kindOf = kind;
    const contents = qs('#text-view-area .tab-contents');
    if (!contents) return;
    strip = create('div', { id: 'location-strip', class: 'PT', 'aria-live': 'polite' }, ' ');
    contents.parentNode.insertBefore(strip, contents);
    // scroll does not bubble: listened to in the capture phase for every pane
    contents.addEventListener('scroll', soon, { capture: true, passive: true });
    // another tab, a text built or rebuilt, a title opened or closed
    new MutationObserver(soon).observe(contents, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'style'] });
    window.addEventListener('resize', soon);
    document.addEventListener('ui-language-change', soon);
    loadUnits();
}
