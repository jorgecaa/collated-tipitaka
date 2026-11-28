"use strict";

// Escape closes one thing at a time: the open layer on top (a stack of layers, as in the WAI-ARIA
// dialog and menu patterns), not every popup, menu and pane at once. Each layer says how high it
// is, whether it is open and how it closes; a pinned popup counts as closed here, since it closes
// only with its own button, so Escape goes on to the layer below it. An open <dialog> takes
// Escape itself, and a handler that has already used the key (preventDefault) keeps it.

export const LAYER = {
    PANE: 10,       // Help and the other panes over the text
    TREE: 15,       // the tree over the text, on medium screens
    MENU: 20,       // the menu and the language menu
    TAB_MENU: 30,   // the list of tabs and a tab's menu
    POPUP: 40,      // the apparatus popup and the grammar card
    SCAN: 50,       // the scanned page beside a popup
};

const layers = [];

// rank: one of LAYER; isOpen(): whether Escape would close it now; close(): closes it
export function escapeLayer(rank, isOpen, close) {
    layers.push({ rank, isOpen, close });
}

document.addEventListener('keydown', e => {
    if ((e.key != 'Escape' && e.key != 'Esc') || e.defaultPrevented) return;
    if (document.querySelector('dialog[open]')) return;
    let top = null;
    layers.forEach(layer => { if ((!top || layer.rank > top.rank) && layer.isOpen()) top = layer; });
    if (!top) return;
    e.preventDefault();
    top.close();
});
