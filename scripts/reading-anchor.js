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
    const x = box.left + Math.min(box.width / 2, 200), y = box.top + 2;
    const under = document.elementsFromPoint ? document.elementsFromPoint(x, y) : [document.elementFromPoint(x, y)];
    for (const el of under) {
        if (!el || !pane.contains(el)) continue;
        const line = el.closest('div[line-ind]');
        if (line) return { line, offset: line.getBoundingClientRect().top - box.top };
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
