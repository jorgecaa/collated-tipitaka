"use strict";

// The bookmarks (Jorge, 2026-12-13): the suttas kept by the reader in this browser, each with the
// paragraph being read when it was kept.
//
// The unit is the sutta, the one named by the strip over the text (location-strip.js), not the
// paragraph: one bookmark for each. The star at the left of the strip is white; a press keeps the
// sutta and the place in it, the line at the top of the text and how far into it the reading is,
// and turns it yellow. It is yellow all through that sutta, and a press then takes the bookmark away.
//
// The bookmark goes along with the reading (follow): as the reader scrolls on from the place kept,
// the place kept is the one reached. Whoever comes to the sutta another way (the tree, a search, a
// link) does not move it, until they scroll to the place kept.
//
// The Bookmarks button, right of the tree's, shows them as a list in the sidebar, on a tab of its
// own beside the tree and the search (side-tabs.js): the newest first, each with the name and
// number of its sutta, and the paragraph kept, as the margin numbers it (§ 33.1). A click opens
// the text there, as the tree opens a text; Ctrl or the middle button, in a tab of its own.
//
// Kept in localStorage: {fileId, line, offset, num, unit, title}, unit being where the sutta starts
// (unitOf in location-strip.js) and title, in Sinhala script as the texts are, the one printed above
// the place. Read again before each change, so that two windows do not lose each other's.

import { create, append, empty, qs, qsa, isVisible } from './dom.js';
import { appSettings, PT } from './settings.js';
import { TextProcessor, Script } from './pali-script.js';
import { subParagraphLabels } from './file-display.js';
import { t } from './i18n.js';
import { Util, vManager } from './util.js';
import { sideTabs } from './side-tabs.js';
import { onLocation, topLine, unitName, unitOf } from './location-strip.js';

const KEY = 'readerBookmarks';   // not 'bookmarks', the key of an old version, which settings.js clears
const TITLES = new Set(['cha', 'tit', 'sub', 'nik', 'boo', 'ssh']);   // the types of the lines that are titles

function read() {
    try {
        const list = JSON.parse(localStorage.getItem(KEY));
        return Array.isArray(list) ? list.filter(b => b && b.fileId && b.line > 0 && b.unit) : [];
    } catch (e) { return []; }
}
// the same sutta of the same text: its commentary is kept apart
const same = (a, b) => a.fileId == b.fileId && a.unit.fileId == b.unit.fileId && a.unit.line == b.unit.line;

// the words of a line of a text file, without its type, its number, its notes and its tags
function plainLine(raw = '') {
    return raw.replace(/^[a-z]+:(?:\d[\d-]*:)?/, '').replace(/<n>.*?<\/n>/g, '').replace(/<[^>]*>/g, '')
        .replace(/[*$]/g, '').replace(/\s+/g, ' ').trim();
}
// the number of a line as the margin shows it (33.1); in a text without those numbers, or on a line
// that has none, its paragraph (33); on a title, that of the first paragraph under it
function numberOf(lines, counts, line) {
    const labels = subParagraphLabels(lines, counts, Script.RO);
    if (labels[line - 1]) return labels[line - 1];
    const parts = i => /^([a-z]+):(?:(\d[\d-]*):)?/.exec(lines[i]) || [];
    for (let i = line - 1; i >= 0 && !TITLES.has(parts(i)[1]); i--) {
        if (parts(i)[2]) return parts(i)[2];
    }
    for (let i = line; i < lines.length; i++) {
        if (labels[i] || parts(i)[2]) return labels[i] || parts(i)[2];
    }
    return '';
}
const unitKey = unit => `${unit.fileId}:${unit.line}`;

export const bookmarks = {
    // treeReady: the promise of the tree once loaded (its collections are known then)
    init(appTree, appTabs, treeReady) {
        this.appTree = appTree;
        this.appTabs = appTabs;
        this.sidebar = qs('#pitaka-tree-panel');
        this.list = qs('#bookmark-list');
        this.empty = qs('#bookmarks-empty');
        this.button = qs('#bookmarks-toggle');
        this.star = qs('#bookmark-star');
        this.star.addEventListener('click', () => this.toggleHere());
        this.following = null;   // the place reached, not written yet
        window.addEventListener('pagehide', () => this.saveFollowed());
        onLocation(() => this.updateStar());

        this.button.addEventListener('mousedown', e => e.stopPropagation()); // not a press outside the sidebar, which hides it where it overlays
        this.button.addEventListener('click', () => this.toggleList());
        // what closing the list goes back to: the tab shown before it, or the sidebar hidden
        this.tabBefore = sideTabs.current == 'search' ? 'search' : 'tree';
        this.openedHidden = false;
        sideTabs.onChange(name => {
            if (name != 'bookmarks') { this.tabBefore = name; this.openedHidden = false; }
            this.updateButton();
        });
        if (window.MutationObserver) new MutationObserver(() => this.updateButton()).observe(this.sidebar, { attributes: true, attributeFilter: ['style'] });
        this.updateButton();

        const opens = e => {
            const item = e.target.closest('.bookmark');
            if (!item || (e.type == 'auxclick' && e.button != 1)) return;
            this.saveFollowed();   // before the text is moved
            const bookmark = this.shown[Number(item.getAttribute('index'))];
            if (e.target.closest('.bookmark-remove')) this.remove(bookmark);
            else if (e.target.closest('.bookmark-open')) this.open(bookmark, e.button == 1 || Util.wantsNewTab(e));
        };
        this.list.addEventListener('click', opens);
        this.list.addEventListener('auxclick', opens);
        document.addEventListener('ui-language-change', () => this.render());
        // changed in another window of the reader
        window.addEventListener('storage', e => { if (e.key == KEY || e.key === null) this.changed(); });
        treeReady.then(() => this.render(), () => {});
        this.render();
    },
    save(list) {
        try {
            localStorage.setItem(KEY, JSON.stringify(list));
        } catch (e) {
            Util.showToast(t('bookmarks.failed'));
        }
        this.changed();
    },
    changed() {
        this.render();
        this.updateStar();
    },
    remove(bookmark) {
        this.save(read().filter(b => !same(b, bookmark)));
    },

    // ---------- the star ----------

    // the place read: the line the strip names, the title above it (or the line itself when it is a
    // title) and its sutta; null while that is not known
    place(display) {
        const top = topLine(display.root);
        if (!top) return null;
        let title = top;
        while (title && !title.hasAttribute('tt')) title = title.previousElementSibling;
        const line = Number(top.getAttribute('line-ind')), titleLine = title ? Number(title.getAttribute('line-ind')) : 0;
        const unit = unitOf(display.fileId, line, titleLine);
        return unit && { fileId: display.fileId, line, titleLine, unit, top };
    },
    updateStar() {
        const display = this.appTabs.displayBeingRead();
        const shown = !!(display && display.loaded && isVisible(display.root));
        this.star.style.visibility = shown ? '' : 'hidden';   // the search results, a text being loaded
        const place = shown && this.place(display);
        const kept = place && this.shown.find(b => same(b, place));
        if (place) this.follow(display, place, kept);
        const on = !!kept, key = on ? 'bookmarks.remove' : 'bookmarks.add';
        if (this.star.getAttribute('aria-pressed') != String(on)) this.star.setAttribute('aria-pressed', String(on));
        this.star.setAttribute('title', t(key));
        this.star.setAttribute('aria-label', t(key));
    },
    // the bookmark of the sutta read goes along with the reading, once the reading is at the place kept
    follow(display, place, kept) {
        if (display.placed) { display.placed = false; display.lineBefore = 0; display.marked = ''; }
        const { line } = place, before = display.lineBefore || line;
        display.lineBefore = line;
        if (!kept) return;
        if (Math.min(before, line) <= kept.line && kept.line <= Math.max(before, line)) display.marked = unitKey(place.unit);
        if (display.marked != unitKey(place.unit) || !display.userScrolled || !isVisible(this.star)) return;
        const bookmark = this.bookmarkAt(display, place);
        if (bookmark.line == kept.line && bookmark.offset == kept.offset && !this.following) return;
        if (this.following && !same(this.following.bookmark, bookmark)) this.saveFollowed();
        this.following = { bookmark, display, titleLine: place.titleLine };
        clearTimeout(this.followTimer);
        this.followTimer = setTimeout(() => this.saveFollowed(), 400);   // once the scrolling stops
    },
    saveFollowed() {
        clearTimeout(this.followTimer);
        if (!this.following) return;
        const { bookmark, display, titleLine } = this.following;
        this.following = null;
        this.describe(bookmark, display, titleLine);
        const list = read(), index = list.findIndex(b => same(b, bookmark));
        if (index < 0) return;   // removed meanwhile, here or in another window
        list[index] = bookmark;  // where it was in the list
        this.save(list);
    },
    // the paragraph and the title of its place, as the list shows them
    describe(bookmark, display, titleLine) {
        const lines = display.data.split(/\r?\n/);
        bookmark.num = numberOf(lines, display.subCounts, bookmark.line);
        bookmark.title = titleLine ? plainLine(lines[titleLine - 1]) : '';
    },
    bookmarkAt(display, { fileId, line, unit, top }) {
        const offset = Math.max(0, display.root.getBoundingClientRect().top - top.getBoundingClientRect().top);
        return { fileId, line, offset: Math.round(offset), num: '', unit, title: '' };
    },
    toggleHere() {
        this.saveFollowed();
        const display = this.appTabs.displayBeingRead();
        if (!display || !display.loaded) return;
        const place = this.place(display);
        if (!place) return;
        const kept = this.shown.find(b => same(b, place));
        if (kept) return this.remove(kept);
        const bookmark = this.bookmarkAt(display, place);
        this.describe(bookmark, display, place.titleLine);
        display.marked = unitKey(bookmark.unit);
        this.save([bookmark].concat(read().filter(b => !same(b, bookmark))));
    },

    // ---------- the list ----------

    render() {
        this.shown = read();
        const focused = qsa('button', this.list).indexOf(document.activeElement);
        empty(this.list);
        this.shown.forEach((b, index) => {
            const name = unitName(b.unit, b.title ? PT(b.title).textContent : '') || this.fileTitle(b.fileId);
            const remove = create('button', { type: 'button', class: 'bookmark-remove', title: t('bookmarks.remove'), 'aria-label': t('bookmarks.remove') },
                create('i', { class: 'icon icon-x', 'aria-hidden': 'true' }));
            const label = PT('');
            label.textContent = name;
            if (b.num) append(label, ' ', create('span', { class: 'bookmark-num' },
                `\u00a7\u202f${TextProcessor.basicConvert(String(b.num), appSettings.get('paliScript'))}`));
            label.classList.add('bookmark-name');
            const open = create('button', { type: 'button', class: 'bookmark-open' }, label);
            append(this.list, create('li', { class: 'bookmark', index }, open, remove));
        });
        if (focused >= 0) (qsa('button', this.list)[focused] || this.button).focus();   // the list written again under the keyboard
        this.empty.hidden = this.shown.length > 0;
    },
    // the name of the file in the tree, for a line above every title
    fileTitle(fileId) {
        const coll = this.appTree.dataReady && this.appTree.getCollection(fileId);
        const entry = coll && coll.n.find(v => v[2] === fileId);
        return entry ? PT(entry[1]).textContent : '';
    },
    open(bookmark, inNewTab) {
        if (!this.appTree.dataReady || !this.appTree.getCollection(bookmark.fileId)) return;
        this.appTabs.openPlace(bookmark, inNewTab);
        // where the sidebar covers the text it is hidden, so that the text is seen
        if (getComputedStyle(this.sidebar).position == 'absolute') vManager.hideTree();
    },

    // ---------- the button: the sidebar on its Bookmarks tab; again, the sidebar hidden ----------

    listShown() {
        return isVisible(this.sidebar) && sideTabs.current == 'bookmarks';
    },
    toggleList() {
        // closes the list alone, not the sidebar with the tree (that is the tree's button), unless
        // the sidebar was hidden and this button showed it
        if (this.listShown()) return this.openedHidden ? vManager.hideTree() : sideTabs.select(this.tabBefore);
        const hidden = !isVisible(this.sidebar);
        if (hidden) vManager.showTree();   // first: shown, the sidebar is on the tree
        sideTabs.select('bookmarks');
        this.openedHidden = hidden;
    },
    updateButton() {
        const shown = this.listShown();
        this.button.classList.toggle('active', shown);
        this.button.setAttribute('aria-expanded', String(shown));
    },
};
