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
import { treeHeadings } from './tree-units.js';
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
const listeners = [];       // told each time the place read may have changed (bookmarks.js)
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

// whether something of a line can be read below the top edge of the pane: not when only the space under
// its last row, or the feet of its letters, is left there (Jorge, 2026-12-14)
function isReadable(line, top) {
    if (line.getBoundingClientRect().bottom - top > 80) return true;
    const range = document.createRange();
    range.selectNodeContents(line);
    return Array.prototype.some.call(range.getClientRects(), row => row.width > 0 && row.bottom - top > row.height * 0.4);
}

// the line div shown at the top of a text pane: the first one under its top edge that can be read
export function topLine(pane) {
    const box = pane.getBoundingClientRect();
    const x = box.left + box.width / 2;
    let passed = null;       // a line that only touches the edge, taken when there is no other
    for (let dy = 4; dy < Math.min(box.height, 120); dy += 12) {
        // all the elements there: the list of parallels or a popup may lie over the text
        for (const hit of document.elementsFromPoint(x, box.top + dy)) {
            const line = hit.closest('div[line-ind]');
            if (!line || line === passed || !pane.contains(line)) continue;
            if (isReadable(line, box.top)) return line;
            passed = line;
        }
    }
    return passed;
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
function placeName(fileId, at, titleOf) {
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

// The unit (the sutta) of a place, as the strip names it, for the bookmarks: {fileId, line, kind}, the
// text and line where it starts. That of a commentary (kind a) or subcommentary (kind t) is the unit
// of the root text it comments. titleLine: the line of the title above the place (0: none), which
// is the unit where the table has none (kind ''). null while the tables are being downloaded.
export function unitOf(fileId, at, titleLine) {
    if (!units) return null;
    const unitIn = (file, line, titled) => {
        const list = units[file] || [];
        return list.filter(entry => entry[0] <= line).pop() || (titled ? null : list[0]);
    };
    const kind = (kindOf(fileId) || '').charAt(0);
    if (kind === 'a' || kind === 't') {
        if (!links) { loadLinks(); return null; }
        const place = linked(fileId, at, 'm');
        const unit = place && unitIn(place[0], place[1], false);
        if (unit) return { fileId: place[0], line: unit[0], kind };
    }
    const own = unitIn(fileId, at, titleLine > 0);
    return { fileId, line: own ? own[0] : titleLine, kind: '' };
}
// its name in the interface language and the reader's script; title: that printed above the place
export function unitName(unit, title) {
    const name = placeName(unit.fileId, unit.line, () => unit.kind ? '' : title);
    return unit.kind ? t(unit.kind === 'a' ? 'location.commentary-of' : 'location.subcommentary-of', { title: name }) : name;
}

function label(pane) {
    const line = topLine(pane);
    if (!line) return '';
    const fileId = pane.getAttribute('file-id');
    const at = Number(line.getAttribute('line-ind'));
    const own = placeName(fileId, at, () => titleAbove(line));
    const kind = kindOf(fileId) || '';
    const commentary = kind.startsWith('a'), sub = kind.startsWith('t');
    if (!commentary && !sub) return own;
    if (!links) { loadLinks(); return ''; }
    const place = linked(fileId, at, commentary ? 'm' : 'a');
    const name = !place ? own : commentary ? placeName(place[0], place[1], () => otherTitle(place[0], place[1]))
        : otherTitle(place[0], place[1]);
    if (name === null) return '';   // the other text's titles are being read: asked again then
    if (!name) return own;
    return t(commentary ? 'location.commentary-of' : 'location.subcommentary-of', { title: name });
}

// the pane the strip names. A commentary with its subcommentary beside it takes the place of the root
// text, on the left: the strip names that commentary ("Commentary on …")
function shownPane() {
    const left = qs('#text-view-area .tab-contents > .related-primary > .tab-content');
    return left && left.getClientRects().length ? left : qs('#text-view-area .tab-contents > .tab-content.active');
}
// the text panes visible side by side, in their visual order
function visiblePanes() {
    const contents = qs('#text-view-area .tab-contents');
    if (!contents) return [];
    const visible = pane => pane && pane.getClientRects().length > 0 && getComputedStyle(pane).display != 'none';
    const left = qs('#text-view-area .tab-contents > .related-primary > .tab-content');
    const right = qs('#text-view-area .tab-contents > #related-panel > .tab-content');
    const tabs = Array.prototype.filter.call(contents.children, el => el.classList.contains('tab-content'));
    return [left, ...tabs, right].filter(visible);
}

// The unit being read, {fileId, line, id}, or the root text's unit that the commentary being read
// comments, for the list of parallels (parallels.js); id '' where the table has none. On the tab of a
// parallel, the unit it was opened from. null while the tables are being downloaded; undefined when no
// text is shown.
export function currentUnit() {
    const pane = shownPane();
    if (isParallel(pane)) return parallel ? parallel.source : undefined;
    const line = pane && topLine(pane);
    if (!line) return undefined;
    const unit = unitOf(pane.getAttribute('file-id'), Number(line.getAttribute('line-ind')), titleAbove(line) ? 1 : 0);
    if (!unit) return null;
    const entry = (units[unit.fileId] || []).filter(known => known[0] <= unit.line).pop();
    return { fileId: unit.fileId, line: unit.line, id: entry ? entry[1] : '' };
}

// the title of a unit that currentUnit gave, in Sinhala as the titles of the tabs are (PT); '' when it has none
export function titleOfUnit(unit) {
    const entry = ((unit && units && units[unit.fileId]) || []).filter(known => known[0] <= unit.line).pop();
    return entry && entry[2] ? TextProcessor.convertFrom(entry[2], Script.RO) : '';
}

// The sections of a text that name its tab as it is read, [[line, title in Sinhala], …] in the order of
// the text: the units of the table (the suttas), with the headings before the first one; in a text
// with none (the commentaries), the headings that the tree shows, down to the suttas and not to their
// parts. lines: those of its file. null while the units are being downloaded.
export function sectionsOf(fileId, lines) {
    if (!units) return null;
    const headings = [];
    lines.forEach((line, i) => {
        const m = TITLE_LINE.exec(line);
        const title = m && m[2].replace(/<n>.*?<\/n>/g, '').replace(/<[^>]*>/g, '').replace(/[*$]/g, '').trim();
        if (title) headings.push(['', title, m[1], '', fileId, i + 1]);
    });
    const list = units[fileId] || [];
    if (!list.length) {
        const own = headings.find(entry => entry[2] == 'cha'), shown = treeHeadings(fileId, headings, lines);
        return headings.filter(entry => entry == own || shown.includes(entry)).map(entry => [entry[5], entry[1]]);
    }
    const above = line => (headings.filter(entry => entry[5] <= line).pop() || [])[1] || '';
    return headings.filter(entry => entry[5] < list[0][0]).map(entry => [entry[5], entry[1]])
        .concat(list.map(([line, , title]) => [line, title ? TextProcessor.convertFrom(title, Script.RO) : above(line)]));
}

// The tab of a parallel (suttacentral.js) is named by its title and reference and by the unit it is a
// parallel of: "苦陰 (MA 100) · Parallel of Cūḷadukkhakkhandha Sutta (MN 14)"
let parallel = null;        // {ref, title ('' when it has none), source: the unit, as currentUnit gives it}
const isParallel = pane => !!pane && pane.classList.contains('parallel-tab-content');
export function nameParallel(shown) {
    parallel = shown;
    soon();
}
function parallelName() {
    if (!parallel) return '';
    const title = parallel.title ? `${parallel.title} (${parallel.ref})` : parallel.ref;
    return t('location.parallel-of', { title, source: placeName(parallel.source.fileId, parallel.source.line, () => '') });
}

function update() {
    frame = 0;
    if (!strip) return;
    const contents = qs('#text-view-area .tab-contents');
    const panes = visiblePanes();
    // when the screen is split into text panes side by side (commentary or subcommentary beside the
    // text, or columns), the strip is split in halves, each naming the text of its pane
    const split = panes.length > 1 && !(contents && contents.classList.contains('stacked'));
    const texts = split ? panes.map(pane => isParallel(pane) ? parallelName() : label(pane) || ' ')
        : [(() => { const pane = shownPane(); return isParallel(pane) ? parallelName() : pane ? label(pane) : ''; })() || ' '];
    const spans = Array.prototype.slice.call(strip.children);
    if (spans.length === texts.length && spans.every(span => span.classList.contains('location-pane'))) {
        texts.forEach((text, i) => { if (spans[i].textContent !== text) spans[i].textContent = text; });
    } else {
        strip.textContent = '';
        texts.forEach(text => strip.appendChild(create('span', { class: 'location-pane' }, text)));
    }
    strip.classList.toggle('split', split);
    strip.setAttribute('script', appSettings.get('paliScript'));
    listeners.forEach(listener => listener());
}
const soon = () => { if (!frame) frame = requestAnimationFrame(update); };

export function onLocation(listener) { listeners.push(listener); }

// returns the promise of the names of the units
export function initLocationStrip(kind) {
    if (kind) kindOf = kind;
    const contents = qs('#text-view-area .tab-contents');
    if (!contents) return Promise.resolve();
    strip = qs('#location-name');
    // scroll does not bubble: listened to in the capture phase for every pane
    // and once more when it stops: lines that come near the view are laid out then, with other heights
    // than the estimated ones (content-visibility), which changes the line at the top without a scroll
    let settled = 0;
    contents.addEventListener('scroll', () => {
        soon();
        clearTimeout(settled);
        settled = setTimeout(soon, 250);
    }, { capture: true, passive: true });
    // another tab, a text built or rebuilt, a title opened or closed
    new MutationObserver(soon).observe(contents, { subtree: true, childList: true, attributes: true, attributeFilter: ['class', 'style'] });
    window.addEventListener('resize', soon);
    document.addEventListener('ui-language-change', soon);
    return loadUnits();
}
