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
// The title is shown in the reader's script; in Roman, the word sutta stands apart and capitalised,
// as the English editions write it ("Cūḷadukkhakkhandhasuttaṃ" → "Cūḷadukkhakkhandha Sutta").

import unitsUrl from '../data/reference-units.json?url';
import { TextProcessor, Script } from './pali-script.js';
import { appSettings } from './settings.js';
import { create, qs } from './dom.js';

let units = null;            // fileId → its units, once downloaded
let loading = null;
const loadUnits = () => loading || (loading = fetch(unitsUrl).then(r => r.ok ? r.json() : {})
    .catch(() => ({})).then(json => { units = json; update(); }));

let strip = null, frame = 0;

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

function label(pane) {
    const line = topLine(pane);
    if (!line) return '';
    const at = Number(line.getAttribute('line-ind'));
    const list = (units && units[pane.getAttribute('file-id')]) || [];
    let unit = null;
    for (const entry of list) {   // a few hundred at most, in the order of the text
        if (entry[0] > at) break;
        unit = entry;
    }
    // above the first unit (the headings of the book, of the chapter): the first unit, that follows
    if (!unit && list.length && !titleAbove(line)) unit = list[0];
    if (!unit) return titleAbove(line);
    const title = unit[2] ? displayTitle(unit[2]) : titleAbove(line);
    return title ? `${title} (${unit[1]})` : unit[1];
}

function update() {
    frame = 0;
    if (!strip) return;
    const pane = qs('#text-view-area .tab-contents > .tab-content.active');
    const text = pane ? label(pane) : '';
    strip.textContent = text || ' ';   // the strip keeps its height while nothing is known
    strip.setAttribute('script', appSettings.get('paliScript'));
}
const soon = () => { if (!frame) frame = requestAnimationFrame(update); };

export function initLocationStrip() {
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
