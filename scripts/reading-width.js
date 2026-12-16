"use strict";

// A minimum width for the text being read. The scan panel and the commentary panel go beside the
// text while that leaves each text column at least MIN_REM wide; the commentary goes under it when
// the text would be narrower (.tab-contents.stacked). The scan panel never goes above or below the
// text: it stays beside it at every width (a lock, also in layout.css). A panel that opens (or is
// open at startup) can hide the tree to make room. Opening a commentary always
// folds it. The tree comes back when the last panel closes, if it
// would then be beside the text (not over it) and the reader has not used the tree button since. Checked
// when a panel opens or closes and whenever the room for the texts changes (the window, the tree,
// the dictionary panel). The line being read stays in place across the change (reading-anchor.js).

import { keepReading } from './reading-anchor.js';
import { vManager } from './util.js';

const MIN_REM = 28;   // about 60 characters of the text at its usual size

const shown = el => !!el && el.getClientRects().length > 0;

let treeHidden = false;   // the tree was hidden by a panel opening, and comes back when they close

const scanOpen = contents => shown(contents.querySelector(':scope > #scan-panel'));

// the width each text column would have beside the panels, with extra px more room
function besideWidth(contents, extra = 0) {
    const scan = scanOpen(contents);
    const related = shown(contents.querySelector(':scope > #related-panel'));
    const texts = Array.prototype.filter.call(contents.children,
        el => el.classList.contains('tab-content') && getComputedStyle(el).display != 'none').length || 1;
    return (contents.clientWidth + extra) * (scan ? 0.5 : 1) / (texts + (related ? 1 : 0));
}

const panelsOpen = contents => scanOpen(contents)
    || shown(contents.querySelector(':scope > #related-panel'));

// opening: a panel has just opened (it may hide the tree); foldTree: it hides the tree whenever it
// is shown (a commentary or subcommentary)
export function fitPanels(opening = false, foldTree = false) {
    const contents = document.querySelector('#text-view-area .tab-contents');
    if (!contents || !shown(contents)) return;
    const min = MIN_REM * parseFloat(getComputedStyle(document.documentElement).fontSize);
    const tree = document.querySelector('.pitaka-tree-container');
    const panels = panelsOpen(contents);
    if (opening && foldTree && panels && shown(tree)) {
        const inFlow = getComputedStyle(tree).position != 'absolute';
        vManager.hideTree();
        treeHidden = treeHidden || inFlow;   // back when the panels close, only into the flow
    } else if (opening && panels && besideWidth(contents) < min && shown(tree) && getComputedStyle(tree).position != 'absolute'
        && besideWidth(contents, tree.offsetWidth) >= min) {   // the tree beside the text, not over it
        vManager.hideTree();
        treeHidden = true;
    } else if (treeHidden && !panels) {
        treeHidden = false;
        // only into the flow beside the text; in a window where it would cover the text it stays hidden
        // (the position is that of the window's width even while the tree is hidden)
        if (getComputedStyle(tree).position != 'absolute') vManager.showTree();
    }
    // under the text only while a panel is shown: never the scan panel, which stays beside the text
    const stacked = panels && !scanOpen(contents) && besideWidth(contents) < min;
    if (stacked != contents.classList.contains('stacked')) {
        keepReading(() => contents.classList.toggle('stacked', stacked), contents.querySelectorAll('.tab-content'));
    }
}

export function initReadingWidth() {
    let frame = 0;
    const later = () => {   // once per frame, however many changes come
        if (!frame) frame = requestAnimationFrame(() => { frame = 0; fitPanels(); });
    };
    window.addEventListener('resize', later);
    // the room changes without the window too (the tree shown or hidden, the dictionary panel resized)
    if (window.ResizeObserver) {
        const observer = new ResizeObserver(later);
        observer.observe(document.querySelector('#contents-area'));
    }
    // and with the number of texts side by side (a tab opened or closed in columns)
    new MutationObserver(later).observe(document.querySelector('#text-view-area .tab-contents'), { childList: true });
    // the reader showing or hiding the tree decides about it: the tree no longer comes back by itself
    document.querySelector('#tree-toggle').addEventListener('click', () => { treeHidden = false; });
    // a panel open at startup (kept from the last visit) is placed as when it opens
    fitPanels(true);
}
