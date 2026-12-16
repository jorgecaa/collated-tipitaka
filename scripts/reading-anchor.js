"use strict";

// Scroll anchoring for the text panes: the line at the top of a pane stays where it is on the
// screen while something changes the layout around it (translations coming in or hidden, a panel
// opening beside the text, the tree changing its width), the technique of the browsers' own
// scroll anchoring (CSS overflow-anchor), which Chrome has only from version 56 and which does not
// cover a pane whose width changes.

// the line div at the top of pane (a .tab-content) and its distance from the pane's top; null when
// the pane is hidden or shows no line there
function anchorOf(pane) {
    if (!pane.getClientRects().length) return null;
    const box = pane.getBoundingClientRect();
    const x = box.left + Math.min(box.width / 2, 200);
    // some pixels down: what is left there of a line above is not being read (LEFTOVER in file-display.js);
    // and further where that point falls in the space between two lines
    let leftover = null;
    for (let dy = 9; dy < Math.min(box.height, 120); dy += 8) {
        const y = box.top + dy;
        const under = document.elementsFromPoint ? document.elementsFromPoint(x, y) : [document.elementFromPoint(x, y)];
        for (const el of under) {
            if (!el || !pane.contains(el)) continue;
            const line = el.closest('div[line-ind]');
            if (!line) continue;
            const rect = line.getBoundingClientRect(), anchor = { line, offset: rect.top - box.top };
            if (rect.bottom - box.top > 20) return anchor;
            leftover = leftover || anchor;   // only the space under its last row: the next line is being read
        }
    }
    return leftover;
}

// the anchors of the panes, taken before a change of layout
export function holdReading(panes = document.querySelectorAll('.tab-content')) {
    const held = [];
    scrollersOf(panes).forEach(pane => {
        const anchor = anchorOf(pane);
        if (anchor) held.push(Object.assign({ pane }, anchor));
    });
    return held;
}

// the panes scrolled back so that each anchor line is where it was
export function restoreReading(held) {
    held.forEach(({ pane, line, offset }) => {
        if (!line.getClientRects().length) return;
        const moved = line.getBoundingClientRect().top - pane.getBoundingClientRect().top - offset;
        if (Math.abs(moved) >= 1) pane.scrollTop += moved;
        // what came into the lines changed their heights: the part of the line read is another
        const place = places.get(pane);
        if (place) place.scrolled = -1;
        keepPlace(pane);
    });
}

// change() run with the reading position of the panes kept
export function keepReading(change, panes) {
    const held = holdReading(panes);
    const result = change();
    restoreReading(held);
    return result;
}

// The same for a change that gives every line another height (the size of the text, its width): the line
// at the top keeps its place, or, where the reading had gone into it, the same part of it. The lines near
// the view are laid out only in the next frames (content-visibility), which moves the line again, so it is
// put back until it has been still for some frames or the reader scrolls. A change that comes before
// that (the size button pressed again, the window dragged on) starts from the same place.
const SCROLLS = ['wheel', 'touchstart', 'mousedown', 'keydown'];
let settling = null;   // {held, again(), stop()}
export function keepReadingThrough(change) {
    const held = settling ? settling.held : holdScrollers();
    change();
    settle(held);
}
// A deliberate jump to a place (a page divider): stops a pending keepReadingThrough and takes the
// place at the top of the pane as the one kept, so that neither the settling nor a width change
// puts back the line that was being read before the jump.
export function jumpReading(pane) {
    if (settling) settling.stop();
    const place = places.get(pane);
    if (!place) return;
    const anchor = partAnchor(pane);
    if (!anchor) return;
    Object.assign(place, { width: pane.clientWidth, ind: anchor.line.getAttribute('line-ind'),
        offset: anchor.offset, part: anchor.part, scrolled: pane.scrollTop });
}
// The same for what is added under the text of each line or taken from there (the translations): the line
// keeps its distance from the top, since the part of it read is no longer the same; one read in what is
// taken away ends with the last rows of its text in view.
const LAST_ROWS = 40;
export function keepReadingInPlace(change) {
    const held = settling ? settling.held : holdScrollers().map(anchor => Object.assign(anchor, {
        offset: anchor.line.getBoundingClientRect().top - anchor.pane.getBoundingClientRect().top, part: null, fixed: true }));
    change();
    held.forEach(anchor => {
        if (anchor.fixed) anchor.offset = Math.max(anchor.offset, LAST_ROWS - anchor.line.getBoundingClientRect().height);
    });
    settle(held, 30);
}
// puts the panes back at their places until they are still, for so many frames at most
function settle(held, frames = 300) {
    if (settling) settling.stop();
    const restore = () => held.reduce((moved, { pane, line, offset, part }) => {
        if (!line.getClientRects().length) return moved;
        const box = line.getBoundingClientRect();
        const by = box.top - pane.getBoundingClientRect().top - (part === null ? offset : -part * box.height);
        if (Math.abs(by) < 1) return moved;
        const from = pane.scrollTop;
        pane.scrollTop += by;
        const place = places.get(pane);
        if (place) place.scrolled = pane.scrollTop;   // not the reader's scrolling
        return moved || pane.scrollTop !== from;   // at the end of the text it can not move
    }, false);
    restore();
    let frame = 0, still = 0;
    const stop = () => {
        cancelAnimationFrame(frame);
        SCROLLS.forEach(type => document.removeEventListener(type, scrolled, true));
        settling = null;
        held.forEach(({ pane, fixed }) => {   // the part of the line read is another
            const place = fixed && places.get(pane);
            if (!place) return;
            place.scrolled = -1;
            keepPlace(pane);
        });
    };
    // not the press on the size button itself, which comes again
    const scrolled = e => { if (held.some(({ pane }) => pane.contains(e.target))) stop(); };
    const again = () => {
        still = restore() ? 0 : still + 1;
        if (still >= 10 || !frames--) stop();
        else frame = requestAnimationFrame(again);
    };
    SCROLLS.forEach(type => document.addEventListener(type, scrolled, true));
    settling = { held, stop };
    frame = requestAnimationFrame(again);
}
// what scrolls: each pane, or on a phone the screen that holds the texts one after another
function scrollersOf(panes) {
    return [...new Set(Array.prototype.map.call(panes, pane => pane.closest('.mobile-reader-scroll') || pane))];
}
function holdScrollers() {
    return scrollersOf(document.querySelectorAll('.tab-content')).map(pane => placeOf(pane) || partAnchor(pane)).filter(Boolean);
}
function partAnchor(pane) {
    const anchor = anchorOf(pane);
    return anchor && Object.assign(anchor, { pane, part: anchor.offset < 0 ? -anchor.offset / anchor.line.getBoundingClientRect().height : null });
}

// The place read in each text is kept as the reader scrolls, so that it can be put back when the width
// of its pane has changed, whatever changed it (the window, the dictionary panel, the tree, a panel
// beside the text, the zoom), and when a text that was hidden is shown again: its lines may have other
// heights than when it was read (Jorge, 2026-12-14).
const places = new WeakMap();   // pane → {width, scrolled: where the reading is kept for, ind: its line, offset, part, placing}
// the place kept of a pane in which the reader has not scrolled since: {pane, line, offset, part}
function placeOf(pane) {
    const place = places.get(pane);
    if (!place || !place.ind || pane.scrollTop !== place.scrolled || !pane.getClientRects().length) return null;
    return heldPlace(pane, place);
}
function heldPlace(pane, place) {
    const line = pane.querySelector(`div[line-ind="${place.ind}"]`);   // looked up: the text may have been rebuilt
    return line && line.getClientRects().length ? { pane, line, offset: place.offset, part: place.part } : null;
}
function keepPlace(pane) {
    const place = places.get(pane);
    // of another width than the last one seen: the lines have moved and the place is still to be put back
    if (!place || place.placing || !pane.clientWidth || pane.clientWidth !== place.width) return;
    if (pane.scrollTop === place.scrolled || (settling && settling.held.some(held => held.pane === pane))) return;
    const anchor = partAnchor(pane);
    if (!anchor) return;
    place.ind = anchor.line.getAttribute('line-ind');
    place.offset = anchor.offset;
    place.part = anchor.part;
    place.scrolled = pane.scrollTop;
}
const widths = window.ResizeObserver && new ResizeObserver(entries => {
    const moved = [];
    entries.forEach(({ target: pane }) => {
        const place = places.get(pane), width = pane.clientWidth;
        if (!place || width === place.width) return;   // only its height
        place.width = width;
        if (!width || place.placing || !place.ind) return;
        const held = heldPlace(pane, place);
        if (held) moved.push(held);
    });
    if (!moved.length) return;
    const others = settling ? settling.held.filter(({ pane }) => !moved.some(held => held.pane === pane)) : [];
    settle(others.concat(moved));
});
// a pane (a .tab-content that scrolls) whose place is kept from now on
export function watchReading(pane) {
    if (!widths) return;
    places.set(pane, { width: 0, scrolled: 0, ind: '', offset: 0, part: null, placing: false });
    let later = 0;
    pane.addEventListener('scroll', () => {
        const place = places.get(pane);
        if (pane.scrollTop === place.scrolled) return;   // put back, not scrolled
        keepPlace(pane);
        // and once more when it stops: the lines that came into view are laid out only then
        clearTimeout(later);
        later = setTimeout(() => {
            if (settling || place.placing || pane.clientWidth !== place.width) return;
            place.scrolled = -1;
            keepPlace(pane);
        }, 100);
    }, { passive: true });
    widths.observe(pane);
}
// a text being brought to a line (scrollToDiv in file-display.js) is not put back meanwhile; at the end
// the place it was brought to is the one read
export function setPlacing(pane, placing) {
    const place = places.get(pane);
    if (!place) return;
    place.placing = placing;
    if (placing) return;
    place.width = pane.clientWidth;
    place.scrolled = -1;
    keepPlace(pane);
}
