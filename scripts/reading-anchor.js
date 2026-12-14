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
    for (let dy = 9; dy < Math.min(box.height, 120); dy += 8) {
        const y = box.top + dy;
        const under = document.elementsFromPoint ? document.elementsFromPoint(x, y) : [document.elementFromPoint(x, y)];
        for (const el of under) {
            if (!el || !pane.contains(el)) continue;
            const line = el.closest('div[line-ind]');
            if (line) return { line, offset: line.getBoundingClientRect().top - box.top };
        }
    }
    return null;
}

// the anchors of the panes, taken before a change of layout
export function holdReading(panes = document.querySelectorAll('.tab-content')) {
    const held = [];
    Array.prototype.forEach.call(panes, pane => {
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
    });
}

// change() run with the reading position of the panes kept
export function keepReading(change, panes) {
    const held = holdReading(panes);
    const result = change();
    restoreReading(held);
    return result;
}

// The same for a change that gives every line another height (the size of the text): the line at the
// top keeps its place, or, where the reading had gone into it, the same part of it. The lines near the
// view are laid out only in the next frames (content-visibility), which moves the line again, so it is
// put back until it has been still for some frames or the reader scrolls. A change that comes before
// that (the size button pressed again) starts from the same place.
const SCROLLS = ['wheel', 'touchstart', 'mousedown', 'keydown'];
let settling = null;   // {held, stop}
export function keepReadingThrough(change) {
    const before = settling;
    if (before) before.stop();
    const held = before ? before.held : holdScrollers();
    change();
    const restore = () => held.reduce((moved, { pane, line, offset, part }) => {
        if (!line.getClientRects().length) return moved;
        const box = line.getBoundingClientRect();
        const by = box.top - pane.getBoundingClientRect().top - (part === null ? offset : -part * box.height);
        if (Math.abs(by) < 1) return moved;
        const from = pane.scrollTop;
        pane.scrollTop += by;
        return moved || pane.scrollTop !== from;   // at the end of the text it can not move
    }, false);
    restore();
    let frame = 0, frames = 300, still = 0;
    const stop = () => {
        cancelAnimationFrame(frame);
        SCROLLS.forEach(type => document.removeEventListener(type, scrolled, true));
        settling = null;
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
// the anchors of what scrolls: each pane, or on a phone the screen that holds the texts one after another
function holdScrollers() {
    const scrollers = new Set(Array.prototype.map.call(document.querySelectorAll('.tab-content'), pane => pane.closest('.mobile-reader-scroll') || pane));
    return holdReading([...scrollers]).map(anchor => Object.assign(anchor,
        { part: anchor.offset < 0 ? -anchor.offset / anchor.line.getBoundingClientRect().height : null }));
}
