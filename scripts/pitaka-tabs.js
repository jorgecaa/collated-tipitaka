"use strict";

import { PT, PT_REFRESH, appSettings } from './settings.js';
import { t, UT } from './i18n.js';
import { FileDisplay } from './file-display.js';
import { Util, vManager } from './util.js';
import { qs, qsa, create, append, empty, remove, insertBefore, insertAfter, on, isVisible, hide, show, toggle, offset } from './dom.js';
import { Collection } from './note-tag.js';
import { scanPanel } from './scan-panel.js';
import { keepReading } from './reading-anchor.js';
import { escapeLayer, LAYER } from './layers.js';
import { fitPanels } from './reading-width.js';
import { onLocation, sectionsOf, topLine } from './location-strip.js';

export class PitakaTabs {
    constructor(elem, tree) {
        this.root = elem;
        this.appTree = tree;
        this.tabs = new Map(); // arry of head and content, in the order of the row
        this.files = new Map();
        this.views = new Map(); // what each tab shows: {fileId, title, highlight}, to keep and reopen it
        this.relatedPositions = new Map();
        this.closed = []; // the views of the last closed tabs, the latest at the end
        this.previewTabId = ''; // the tab that shows the search results, reused by the next one (openPreview)
        this.special = new Map(); // tabs that show no text, by id: their kind ('search': the hits, showSpecial)
        this.activeTabId = ''; // keep track of active tab
        this.heads = qs('div.tab-heads', this.root);
        this.contents = qs('div.tab-contents', this.root);
        this.commentaryButton = qs('#commentary-toggle');
        this.subcommentaryToggle = qs('#subcommentary-toggle');
        this.leftCommentary = hide(create('section', { class: 'related-panel related-primary' }));
        append(this.contents, this.leftCommentary);
        this.relatedPanel = hide(create('section', { class: 'related-panel', id: 'related-panel' }));
        append(this.contents, this.relatedPanel);
        const closeButton = () => create('button', {
            type: 'button', class: 'button related-close', title: t('tab.close'),
            'data-i18n-title': 'tab.close', 'data-i18n-label': 'tab.close', 'aria-label': t('tab.close')
        }, create('i', { class: 'icon icon-x', 'aria-hidden': 'true' }));
        const relatedClose = closeButton();
        append(this.relatedPanel, relatedClose);
        relatedClose.addEventListener('click', () => {
            // in a commentary with its subcommentary, closing the right pane leaves the commentary in a tab
            if (this.related?.leftCommentary) this.promoteRelated(this.related.leftCommentary);
            else { this.closeRelated(); this.save(); }
        });
        this.leftClose = closeButton();
        this.leftClose.classList.add('pane-close-left');
        append(this.contents, this.leftClose);
        this.leftClose.addEventListener('click', () => { if (this.related) this.promoteRelated(this.related); });
        // one row of tabs: they narrow down to a minimum width, then the row scrolls sideways
        this.strip = create('div', { class: 'tab-strip', role: 'tablist', 'aria-label': t('tab.list-open'),
            'data-i18n-label': 'tab.list-open' });
        append(this.heads, this.strip);
        // the square trash button at the right of the tab row: closes every tab after confirmation
        this.closeAllButton = create('button', { type: 'button', class: 'button tab-close-all-button',
            title: t('tab.close-all-title'), 'data-i18n-title': 'tab.close-all-title', 'data-i18n-label': 'tab.close-all-title' },
            create('i', { class: 'icon icon-trash-2', 'aria-hidden': 'true' }));
        append(this.heads, this.closeAllButton);
        this.closeAllButton.addEventListener('click', () => this.confirmCloseAll());
        // the open tabs and the recently closed ones, in a button next to the tree toggle of the top bar
        this.listButton = create('button', { type: 'button', class: 'button tab-list-button', title: t('tab.list'),
            'data-i18n-title': 'tab.list', 'data-i18n-label': 'tab.list',
            'aria-expanded': 'false', 'aria-controls': 'tab-list' },
            create('i', { class: 'icon icon-history', 'aria-hidden': 'true' }),
            create('span', { class: 'bar-label UT', 'data-i18n': 'tab.history' }, t('tab.history')), create('span', { class: 'tab-count' }));
        this.tabList = hide(create('div', { class: 'tab-list', id: 'tab-list', role: 'menu', 'aria-label': t('tab.list'),
            'data-i18n-label': 'tab.list' }));
        const listWrap = create('div', { class: 'tab-list-wrap' });
        append(listWrap, this.listButton, this.tabList);
        const treeToggle = qs('#tree-toggle');
        if (treeToggle) insertBefore(listWrap, treeToggle.nextSibling);
        else append(this.heads, listWrap);
        this.tabMenu = hide(create('div', { class: 'tab-menu', role: 'menu' })); // right click on a tab
        append(this.heads, this.tabMenu);
        this.setTCView(appSettings.get('tabViewFormat')); // default view
        this.registerEvents();
    }
    // the scan button with a commentary (or subcommentary) beside the text: that text opens in a tab
    // of its own, at the line being read in it, and its scan beside it; the panel beside closes
    openBesideWithScan() {
        const related = this.related;
        const display = related?.display;
        const collection = display?.loaded && this.appTree.getCollection(related.fileId);
        if (!collection) return false;
        const left = related.leftCommentary;
        // remember the split to put it back when the scan closes
        const split = {
            owner: related.owner,
            left: left ? { fileId: left.fileId, title: left.title, collection: left.display.collection.collObj } : null,
            right: { fileId: related.fileId, title: related.title, collection: display.collection.collObj },
        };
        const { line } = display.readingPosition();
        const highlight = display.highlight;
        this.closeRelated();
        if (this.curTCView == 'disabled') this.useTabs();
        this.newTab(related.fileId, related.title, collection, highlight, { line, inNewTab: true });
        const openedTab = this.activeTabId;
        scanPanel.setVisible(true);
        scanPanel.returnTo = () => this.restoreBesideSplit(split, openedTab);
        return true;
    }
    // closes the scan's temporary tab and puts back the reader's split (commentary beside the text,
    // or subcommentary beside the commentary)
    async restoreBesideSplit(split, openedTab) {
        if (!this.tabs.has(split.owner) || !this.tabs.has(openedTab)) return;
        if (this.activeTabId !== openedTab) return;
        this.removeTab(openedTab);
        if (!this.tabs.has(split.owner)) return;
        this.showTab(split.owner);
        const part = info => () => Promise.resolve({ title: info.title, highlight: {}, line: 0, offset: 0 });
        if (split.left) {
            await this.openRelated(this.files.get(split.owner), split.left.fileId, split.left.title,
                split.left.collection, part(split.left));
            if (!this.tabs.has(split.owner)) return;
        }
        if (split.right) {
            const source = split.left ? this.related?.display : this.files.get(split.owner);
            if (source) await this.openRelated(source, split.right.fileId, split.right.title,
                split.right.collection, part(split.right));
        }
    }
    // a click on a paragraph number of a text with its commentary (or a commentary with its
    // subcommentary) beside it: both texts go to that paragraph, each with it at the top of its pane
    // (Jorge, 2026-12-12); the paragraph numbers are those of the root text, in both. The number
    // is still text: dragging over it, or a double click, selects it (registerEvents).
    alignParagraphs(span) {
        const related = this.related;
        const right = related?.display;
        const left = related?.leftCommentary?.display || (related && this.files.get(related.owner));
        if (!left?.loaded || !right?.loaded) return;
        const from = left.root.contains(span) ? left : right.root.contains(span) ? right : null;
        const line = span.closest('div[line-ind]');
        if (!from || !line) return;
        const to = from === left ? right : left;
        const place = Collection.paragraphAt(from.data.split(/\r?\n/), Number(line.getAttribute('line-ind')) - 1);
        if (!place) return;
        const { lineToOpen } = Collection.findParagraph(to.data.split(/\r?\n/), ...place);
        const target = lineToOpen && childrenOf(to.root, `[line-ind="${lineToOpen}"]`)[0];
        from.scrollToDiv(line);
        if (!target) return;
        to.linkHandler.openDivToShowLine(target);
        to.scrollToDiv(target);
    }
    registerEvents() {
        // One click aligns (Jorge, 2026-12-13; the pointer is a hand there, text-styles.css). It waits
        // for a possible second click: the texts move, and that click would fall on another word. A
        // number selected by dragging is left alone.
        on(this.contents, 'click', '.hangnum', (e, span) => {
            clearTimeout(this.alignTimer);
            if (e.detail > 1 || !window.getSelection().isCollapsed) return;
            this.alignTimer = setTimeout(() => this.alignParagraphs(span), 250);
        });
        on(this.contents, 'dblclick', '.hangnum', (_e, span) => {
            clearTimeout(this.alignTimer);
            this.alignParagraphs(span);
        });
        scanPanel.openBeside = () => this.openBesideWithScan();
        this.commentaryButton.addEventListener('click', e =>
            this.files.get(this.activeTabId)?.collection.openRelatedText(this.commentaryKind || 'a', Util.wantsNewTab(e)));
        if (this.subcommentaryToggle) this.subcommentaryToggle.addEventListener('click', e => {
            if (this.related?.leftCommentary) return; // the subcommentary is open already
            const commentary = this.related?.isCommentary ? this.related.display : null;
            if (commentary) commentary.collection.openRelatedText('t', Util.wantsNewTab(e));
            else this.files.get(this.activeTabId)?.collection.openRelatedText('t', Util.wantsNewTab(e));
        });
        this.listButton.addEventListener('click', () => this.toggleTabList());
        on(this.tabList, 'click', '.tab-list-item', (e, item) => {
            // chosen from the keyboard (Enter or Space: a click without a pointer, detail 0)
            const keyboard = !e.detail && this.tabList.contains(document.activeElement);
            if (item.classList.contains('disabled')) return;
            this.hideTabList();
            if (item.classList.contains('tab-list-clean')) {
                this.confirmCleanHistory();
                if (keyboard) this.listButton.focus();
            } else if (item.hasAttribute('tab-id')) this.showTab(item.getAttribute('tab-id'));
            else this.reopenTab(Number(item.getAttribute('closed-ind')));
            if (keyboard && this.tabs.has(this.activeTabId)) this.tabs.get(this.activeTabId)[0].focus();   // not lost on the page
        });
        on(this.tabList, 'input', '.tab-list-filter', (e, input) => this.filterTabList(input.value));
        on(this.tabList, 'keydown', '.tab-list-filter', e => {
            if (e.key == 'Enter') {
                const item = childrenOf(this.tabList, '.tab-list-item').find(isVisible);
                if (item) item.click();
            }
        });
        document.body.addEventListener('mousedown', e => {
            if (!e.target.closest('.tab-list, .tab-list-button')) this.hideTabList();
            if (!e.target.closest('.tab-menu')) hide(this.tabMenu);
        });
        escapeLayer(LAYER.TAB_MENU, () => isVisible(this.tabList) || isVisible(this.tabMenu), () => this.closeMenus(true));
        this.registerKeys();
        // the mouse wheel scrolls the row of tabs sideways
        this.strip.addEventListener('wheel', e => {
            const strip = this.strip;
            if (strip.scrollWidth <= strip.clientWidth || !e.deltaY) return;
            strip.scrollLeft += e.deltaMode == 1 ? e.deltaY * 20 : e.deltaY; // lines or pixels
            e.preventDefault();
        });
        window.addEventListener('resize', () => this.keepActiveInSight());

        // the reading position of every tab is kept when the page is left (reload, language change)
        window.addEventListener('pagehide', () => this.save());
        onLocation(() => this.nameTabs());
        document.addEventListener('visibilitychange', () => document.hidden && this.save());
        on(this.heads, 'click', '.tab-head', (e, head) => {
            if (e.target.closest('.close-icon, .keep-icon')) return; // handled below, as the inner element first
            this.showTab(head.getAttribute('tab-id'));
        });
        // a double click keeps the preview tab: the next search result opens in another one
        on(this.heads, 'dblclick', '.tab-head', (e, head) => this.keepPreview(head.getAttribute('tab-id')));
        on(this.heads, 'click', '.keep-icon', (e, icon) => {
            this.keepPreview(icon.parentElement.getAttribute('tab-id'));
            e.stopPropagation();
        });
        on(this.heads, 'click', '.close-icon', (e, icon) => {
            this.removeTab(icon.parentElement.getAttribute('tab-id'));
            e.stopPropagation();
        });
        // the middle button closes a tab, as in the browsers (mousedown: no autoscroll)
        on(this.heads, 'mousedown', '.tab-head', e => e.button == 1 && e.preventDefault());
        on(this.heads, 'auxclick', '.tab-head', (e, head) => e.button == 1 && this.removeTab(head.getAttribute('tab-id')));
        on(this.heads, 'contextmenu', '.tab-head', (e, head) => {
            e.preventDefault();
            this.openTabMenu(head.getAttribute('tab-id'), e.pageX, e.pageY);
        });
        on(this.heads, 'click', '.tab-menu-item:not(.disabled)', (e, item) => {
            const tabId = this.tabMenu.getAttribute('tab-id'), keyboard = this.tabMenu.contains(document.activeElement);
            hide(this.tabMenu);
            this.closeTabs(tabId, item.getAttribute('action'));
            if (keyboard && this.tabs.has(this.activeTabId)) this.tabs.get(this.activeTabId)[0].focus();   // not lost on the page
        });
        // a tab is dragged to another place in the row
        on(this.heads, 'dragstart', '.tab-head', (e, head) => {
            this.draggedId = head.getAttribute('tab-id');
            e.dataTransfer.effectAllowed = 'move';
            e.dataTransfer.setData('text', ''); // without data, Firefox does not drag
        });
        on(this.heads, 'dragover', '.tab-head', (e, head) => {
            if (!this.draggedId) return;
            e.preventDefault();
            const after = PitakaTabs.isAfterMiddle(head, e);
            this.clearDropMarks();
            if (head.getAttribute('tab-id') != this.draggedId) head.classList.add(after ? 'drop-after' : 'drop-before');
        });
        on(this.heads, 'drop', '.tab-head', (e, head) => {
            e.preventDefault();
            if (this.draggedId) this.moveTab(this.draggedId, head.getAttribute('tab-id'), PitakaTabs.isAfterMiddle(head, e));
        });
        on(this.heads, 'dragend', '.tab-head', () => {
            this.draggedId = '';
            this.clearDropMarks();
        });
    }
    clearDropMarks() {
        childrenOf(this.strip, '.tab-head').forEach(head => head.classList.remove('drop-before', 'drop-after'));
    }
    showTab(tabId) {
        if (!this.tabs.has(tabId)) return false;
        if (this.related && this.related.owner != tabId) this.closeRelated();
        this.tabs.forEach(tab => tab.forEach(elem => elem.classList.remove('active')));
        this.tabs.get(tabId).forEach(elem => elem.classList.add('active'));
        this.tabs.forEach(([head], id) => {   // the active tab is the one Tab reaches (WAI-ARIA Tabs)
            head.setAttribute('aria-selected', String(id == tabId));
            head.setAttribute('tabindex', id == tabId ? '0' : '-1');
        });
        this.activeTabId = tabId;
        this.updateCommentaryButton();
        // the tree follows the active tab (when the last visit's tabs are reopened, only the one left active)
        if (!this.restoring) this.markInTree(tabId);
        this.keepActiveInSight();
        if (this.files.has(tabId)) {
            this.files.get(tabId).applyPendingLine(); // a restored tab is placed once it is visible
            scanPanel.onTextScroll(this.related?.leftCommentary?.display || this.files.get(tabId));
        }
        this.save();
        return true;
        //document.title = title;
    }
    // the text of a tab marked in the tree: its file, and the section it shows if it shows one
    markInTree(tabId) {
        if (this.special.has(tabId)) return; // the tree keeps the text marked before
        const view = this.views.get(tabId);
        this.appTree.markCurrent(view?.fileId, view?.highlight?.section || 0);
    }
    updateCommentaryButton() {
        const active = this.files.get(this.activeTabId);
        const commentary = active && active.collection.relatedText('a');
        // only a commentary tab enables the Subcommentary button
        const own = active && active.collection.collObj.n.find(([, , id]) => id === active.fileId);
        const commentaryActive = !!own && own[0].startsWith('a');
        const subcommentary = commentaryActive && active.collection.relatedText('t');
        const target = commentaryActive ? subcommentary : commentary;
        const kind = commentaryActive ? 't' : 'a';
        this.commentaryKind = kind;
        const labelKey = commentaryActive ? 'tree.subcommentary' : 'tree.commentary';
        const titleKey = commentaryActive ? 'text.go-subcommentary' : 'text.read-commentary';
        const label = qs('.bar-label', this.commentaryButton);
        if (label) {
            if (label.getAttribute('data-i18n') != labelKey) label.setAttribute('data-i18n', labelKey);
            if (label.textContent != t(labelKey)) label.textContent = t(labelKey);
        }
        if (this.commentaryButton.getAttribute('data-i18n-title') != titleKey) {
            this.commentaryButton.setAttribute('data-i18n-title', titleKey);
            this.commentaryButton.setAttribute('title', t(titleKey));
        }
        const pressed = !!target && (this.related?.fileId === target[2]
            || this.related?.leftCommentary?.fileId === target[2]);
        this.commentaryButton.disabled = commentaryActive ? false : !commentary;
        this.commentaryButton.classList.toggle('active', pressed);
        this.commentaryButton.setAttribute('aria-pressed', String(pressed));
        // the Subcommentary button is shown while Commentary is pressed; disabled when none exists
        if (this.subcommentaryToggle) {
            const subSource = this.related?.leftCommentary?.display || this.related?.display || active;
            const hasSub = !!subSource?.collection?.relatedText('t');
            const showSub = pressed && kind == 'a'
                && (!!this.related?.leftCommentary || !!this.related?.display);
            this.subcommentaryToggle.hidden = !showSub;
            this.subcommentaryToggle.disabled = !hasSub;
            const subTitleKey = hasSub ? 'text.go-subcommentary' : 'text.no-subcommentary';
            if (this.subcommentaryToggle.getAttribute('data-i18n-title') != subTitleKey) {
                this.subcommentaryToggle.setAttribute('data-i18n-title', subTitleKey);
                this.subcommentaryToggle.setAttribute('title', t(subTitleKey));
            }
            this.subcommentaryToggle.setAttribute('data-i18n-label', subTitleKey);
            this.subcommentaryToggle.setAttribute('aria-label', t(subTitleKey));
            this.subcommentaryToggle.setAttribute('aria-pressed', String(!!showSub && !!this.related?.leftCommentary));
        }
        // the scans follow a text: none while a commentary is beside it or the search results are shown
        const special = this.special.has(this.activeTabId);
        scanPanel.setBlocked(!!this.related || special, !!this.related && !special);
    }
    async openRelated(source, fileId, title, collection, findPart) {
        const owner = source === this.related?.display ? this.related.owner : source.root.getAttribute('tab-id');
        if (!this.tabs.has(owner)) return;
        if (owner != this.activeTabId) this.showTab(owner);
        const key = JSON.stringify([this.views.get(owner).fileId, fileId]);
        if (this.related?.key === key) {
            this.closeRelated();
            this.save();
            return;
        }

        if (this.related?.leftCommentary) {
            const returning = this.related.leftCommentary.key === key;
            this.backToText();
            if (returning) return;
        }
        const previous = this.relatedPositions.get(key);
        // Find the matching paragraph while the source is still visible at its current position.
        const part = previous || findPart().catch(() => ({ title, highlight: {} }));

        this.keepRelatedPosition();
        const [kind] = collection.n.find(([, , id]) => id === fileId);
        const isCommentary = kind.startsWith('a');
        const current = this.related;
        const leftCommentary = !isCommentary && current?.isCommentary && current.display === source ? current : null;
        const related = this.related = { owner, key, fileId, isCommentary, leftCommentary };
        const main = this.files.get(owner);
        this.updateCommentaryButton();
        keepReading(() => {
            if (leftCommentary) {
                // Remember the mūla even if the panes are resized while it is hidden.
                const { line, offset } = main.readingPosition();
                main.pendingLine = main.readLine = line;
                main.pendingOffset = main.readOffset = offset;
                this.moveCommentary(leftCommentary.display, this.leftCommentary);
                show(this.leftCommentary);
                this.contents.classList.add('with-subcommentary');
            } else {
                remove(current?.display?.root);
            }
            this.contents.classList.add('with-related');
            show(this.relatedPanel);
            fitPanels(true, true);
        }, [main.root]);
        leftCommentary?.display.applyPendingLine();

        const { title: readingTitle, highlight, text, line, offset } = await part;
        if (this.related !== related) return;
        related.title = readingTitle;
        const body = create('div', { class: 'tab-content active' });
        append(this.relatedPanel, body);
        const display = related.display = new FileDisplay(body, this, fileId, collection, highlight);
        this.updateCommentaryButton();
        display.pendingLine = display.readLine = line || 0;
        display.pendingOffset = display.readOffset = offset || 0;
        await display.load({ text, settleBeforePositioning: true });
        if (this.related === related) this.save();
    }
    keepRelatedPosition() {
        for (const related of [this.related, this.related?.leftCommentary]) {
            const display = related?.display;
            if (display?.loaded) {
                this.relatedPositions.set(related.key, {
                    title: related.title, highlight: display.highlight, ...display.readingPosition()
                });
            }
        }
    }
    moveCommentary(display, pane) {
        const { line, offset } = display.readingPosition();
        display.pendingLine = line;
        display.pendingOffset = offset;
        append(pane, display.root);
    }
    backToText() {
        const split = this.related;
        const commentary = split?.leftCommentary;
        if (!commentary) return;
        this.keepRelatedPosition();
        remove(split.display?.root);
        this.moveCommentary(commentary.display, this.relatedPanel);
        this.related = commentary;
        this.revealMainText();
        fitPanels();
        commentary.display.applyPendingLine();
        this.files.get(commentary.owner)?.applyPendingLine();
        this.updateCommentaryButton();
        scanPanel.onTextScroll(commentary.display);
        this.save();
    }
    revealMainText() {
        hide(this.leftCommentary);
        this.contents.classList.remove('with-subcommentary');
    }
    // closes the split and leaves the pane not closed (a related commentary or subcommentary) in a tab of its own
    promoteRelated(related) {
        const display = related?.display;
        if (!display) return;
        const collection = display.collection.collObj;
        const highlight = Object.assign({}, display.highlight || {});
        const place = display.loaded ? display.readingPosition() : {};
        this.closeRelated();
        this.newTab(related.fileId, related.title, collection, highlight, { line: place.line || 0 });
        this.save();
    }
    closeRelated() {
        this.keepRelatedPosition();
        remove(this.related?.display?.root);
        remove(this.related?.leftCommentary?.display.root);
        this.related = null;
        this.updateCommentaryButton();
        keepReading(() => {
            this.revealMainText();
            hide(this.relatedPanel);
            this.contents.classList.remove('with-related');
            fitPanels();
        });
        const active = this.files.get(this.activeTabId);
        if (active) {
            active.applyPendingLine();
            scanPanel.onTextScroll(active);
        }
    }
    removeTab(tabId, force = false) {
        // the last text can be closed too: the text area goes back to the start page
        const special = this.special.has(tabId);
        if (!this.tabs.has(tabId)) return false;
        if (!special) this.rememberClosed(tabId);
        if (this.related && this.related.owner == tabId) this.closeRelated();
        // closing the active tab activates its right neighbour, or the left one when it was the last
        const ids = [...this.tabs.keys()], i = ids.indexOf(tabId);
        const neighbour = ids[i + 1] || ids[i - 1];
        this.discardTab(tabId);
        if (this.activeTabId == tabId) { // if deleting the active tab
            if (neighbour) this.showTab(neighbour);
            else {
                this.activeTabId = '';
                this.updateCommentaryButton();
            }
        }
        this.updateTabCount();
        this.save();
    }
    // keeps the view of a text tab among the recently closed ones, for the History button
    rememberClosed(tabId) {
        if (!this.files.has(tabId) || !this.views.has(tabId)) return;
        this.closed.push(this.viewToKeep(tabId));
        if (this.closed.length > maxClosed) this.closed.shift();
    }
    // takes a tab out of the row, without keeping it among the closed ones
    discardTab(tabId) {
        this.tabs.get(tabId).forEach(elem => remove(elem));
        this.tabs.delete(tabId);
        this.files.delete(tabId);
        this.views.delete(tabId);
        this.special.delete(tabId);
    }
    // from the menu of a tab: 'close' it, close the 'others' or those to its 'right'
    closeTabs(tabId, action) {
        const ids = [...this.tabs.keys()], i = ids.indexOf(tabId);
        if (action == 'close') return this.removeTab(tabId);
        if (action == 'keep') return this.keepPreview(tabId);
        const toClose = action == 'others' ? ids.filter(id => id != tabId) : ids.slice(i + 1);
        if (toClose.includes(this.activeTabId)) this.showTab(tabId);
        toClose.forEach(id => this.removeTab(id));
    }
    // asks before clearing the list of recently closed tabs
    confirmCleanHistory() {
        if (!this.closed.length) return;
        let dialog = document.getElementById('clear-history-dialog');
        if (!dialog) {
            dialog = create('dialog', { id: 'clear-history-dialog', 'aria-labelledby': 'clear-history-title' });
            document.body.appendChild(dialog);
            dialogPolyfill.registerDialog(dialog);
        }
        const button = (text, cls, action) => {
            const b = create('button', { type: 'button', class: cls }, text);
            b.addEventListener('click', () => { dialog.close(); if (action) action(); });
            return b;
        };
        const cancel = button(t('tab.cancel'), '', null);
        empty(dialog).appendChild(create('div', { class: 'rp-form' },
            create('h2', { class: 'rp-title', id: 'clear-history-title' }, t('tab.clean-history')),
            create('p', {}, t('tab.clean-history-text')),
            create('div', { class: 'rp-buttons' }, cancel,
                button(t('tab.clean-history'), 'rp-send', () => this.cleanHistory()))));
        dialog.showModal();
        cancel.focus();
    }
    // empties the list of recently closed tabs
    cleanHistory() {
        this.closed = [];
        this.save();
    }
    // asks before closing every open tab
    confirmCloseAll() {
        if (!this.tabs.size) return;
        let dialog = document.getElementById('close-tabs-dialog');
        if (!dialog) {
            dialog = create('dialog', { id: 'close-tabs-dialog', 'aria-labelledby': 'close-tabs-title' });
            document.body.appendChild(dialog);
            dialogPolyfill.registerDialog(dialog);
        }
        const button = (text, cls, action) => {
            const b = create('button', { type: 'button', class: cls }, text);
            b.addEventListener('click', () => { dialog.close(); if (action) action(); });
            return b;
        };
        const cancel = button(t('tab.cancel'), '', null);
        empty(dialog).appendChild(create('div', { class: 'rp-form' },
            create('h2', { class: 'rp-title', id: 'close-tabs-title' }, t('tab.close-all-title')),
            create('p', {}, t('tab.close-all-text')),
            create('div', { class: 'rp-buttons' }, cancel,
                button(t('tab.close-all-confirm'), 'rp-send', () => this.closeAllTabs()))));
        dialog.showModal();
        cancel.focus();
    }
    // closes every open tab, the last one too: the text area goes back to the start page; the
    // texts stay among the recently closed ones
    closeAllTabs() {
        const ids = [...this.tabs.keys()].filter(id => id != this.activeTabId);
        if (this.tabs.has(this.activeTabId)) ids.push(this.activeTabId);
        ids.forEach(id => this.removeTab(id, true));
    }
    hideTabList() {
        hide(this.tabList);
        this.listButton.setAttribute('aria-expanded', 'false');
    }
    // the list and the tab menu closed; focus: the focus, if it was in them, back to what opened them
    closeMenus(focus = false) {
        const inList = this.tabList.contains(document.activeElement), inMenu = this.tabMenu.contains(document.activeElement);
        const tabId = this.tabMenu.getAttribute('tab-id');
        this.hideTabList();
        hide(this.tabMenu);
        if (focus && inList) this.listButton.focus();
        if (focus && inMenu && this.tabs.has(tabId)) this.tabs.get(tabId)[0].focus();
    }
    // The keyboard (WAI-ARIA Authoring Practices, Tabs and Menu): in the row of tabs, Left and Right
    // go to the previous and next tab and show it, Home and End to the first and last, Delete closes
    // the tab, Shift+F10 or the context menu key opens its menu; in the list of tabs and the tab menu,
    // Up and Down move, Enter and Space choose, Escape closes (layers.js) and Tab leaves
    registerKeys() {
        this.strip.addEventListener('keydown', e => {
            const head = e.target.closest && e.target.closest('.tab-head');
            if (!head || e.altKey || e.ctrlKey || e.metaKey) return;
            const heads = childrenOf(this.strip, '.tab-head'), i = heads.indexOf(head);
            const go = to => { const next = heads[(to + heads.length) % heads.length]; this.showTab(next.getAttribute('tab-id')); next.focus(); };
            if (e.key == 'ArrowRight') go(i + 1);
            else if (e.key == 'ArrowLeft') go(i - 1);
            else if (e.key == 'Home') go(0);
            else if (e.key == 'End') go(heads.length - 1);
            else if (e.key == 'Delete') {
                this.removeTab(head.getAttribute('tab-id'));
                const active = this.tabs.get(this.activeTabId);
                if (active) active[0].focus();
            } else if (e.key == 'ContextMenu' || (e.key == 'F10' && e.shiftKey)) {
                const box = head.getBoundingClientRect();
                this.openTabMenu(head.getAttribute('tab-id'), box.left + window.pageXOffset, box.bottom + window.pageYOffset);
            } else return;
            e.preventDefault();
        });
        [this.tabList, this.tabMenu].forEach(menu => menu.addEventListener('keydown', e => {
            const items = childrenOf(menu, '.tab-list-item, .tab-menu-item').filter(el => isVisible(el) && !el.classList.contains('disabled'));
            const i = items.indexOf(document.activeElement);
            const go = to => items.length && items[(to + items.length) % items.length].focus();
            if (e.key == 'ArrowDown') go(i + 1);
            else if (e.key == 'ArrowUp') go(i < 0 ? items.length - 1 : i - 1);
            else if (e.key == 'Home') go(0);
            else if (e.key == 'End') go(items.length - 1);
            else if ((e.key == 'Enter' || e.key == ' ') && i >= 0) items[i].click();
            else if (e.key == 'Tab') { this.closeMenus(); return; }
            else return;
            e.preventDefault();
        }));
    }
    openTabMenu(tabId, pageX, pageY) {
        const ids = [...this.tabs.keys()], last = ids.indexOf(tabId) == ids.length - 1;
        const item = (action, key, disabled) => {
            const el = UT(key);
            el.classList.add('tab-menu-item');
            el.classList.toggle('disabled', !!disabled);
            el.setAttribute('action', action);
            el.setAttribute('role', 'menuitem');
            el.setAttribute('tabindex', '-1');
            if (disabled) el.setAttribute('aria-disabled', 'true');
            return el;
        };
        empty(this.tabMenu).setAttribute('tab-id', tabId);
        if (tabId == this.previewTabId) append(this.tabMenu, item('keep', 'tab.keep'));
        append(this.tabMenu,
            item('close', 'tab.close', ids.length <= 1),
            item('others', 'tab.close-others', ids.length <= 1),
            item('right', 'tab.close-right', last));
        // at the mouse, inside the window
        const headsOffset = offset(this.heads);
        this.hideTabList();
        this.tabMenu.style.left = '0px';
        this.tabMenu.style.top = '0px';
        show(this.tabMenu);
        const left = Math.min(pageX, document.documentElement.clientWidth - this.tabMenu.getBoundingClientRect().width - 4) - headsOffset.left;
        this.tabMenu.style.left = `${Math.max(0, left)}px`;
        this.tabMenu.style.top = `${pageY - headsOffset.top}px`;
        const first = childrenOf(this.tabMenu, '.tab-menu-item:not(.disabled)')[0];
        if (first) first.focus();
    }
    static isAfterMiddle(head, e) {
        const box = head.getBoundingClientRect();
        return e.clientX > box.left + box.width / 2;
    }
    // a dragged tab is put before or after another one; its text moves with it (in columns, its column)
    moveTab(tabId, targetId, after) {
        if (tabId == targetId || !this.tabs.has(tabId) || !this.tabs.has(targetId)) return;
        const [head, content] = this.tabs.get(tabId), [targetHead, targetContent] = this.tabs.get(targetId);
        if (after) { insertAfter(head, targetHead); insertAfter(content, targetContent); }
        else { insertBefore(head, targetHead); insertBefore(content, targetContent); }
        this.followRowOrder();
        this.save();
    }
    // the maps follow the order of the tabs in the row, which is the order kept and used to choose a neighbour
    followRowOrder() {
        const ids = childrenOf(this.strip, '.tab-head').map(head => head.getAttribute('tab-id'));
        [this.tabs, this.files, this.views].forEach(map => {
            const entries = ids.filter(id => map.has(id)).map(id => [id, map.get(id)]);
            map.clear();
            entries.forEach(([id, value]) => map.set(id, value));
        });
    }
    // the active tab is always in sight in the row
    keepActiveInSight() {
        if (this.tabs.has(this.activeTabId)) this.scrollToHead(this.tabs.get(this.activeTabId)[0]);
    }
    scrollToHead(head) {
        const strip = this.strip;
        if (head.offsetLeft < strip.scrollLeft) strip.scrollLeft = head.offsetLeft;
        else if (head.offsetLeft + head.offsetWidth > strip.scrollLeft + strip.clientWidth) {
            strip.scrollLeft = head.offsetLeft + head.offsetWidth - strip.clientWidth;
        }
    }
    // every open tab with its whole title, the active one marked; then the closed ones, the latest first
    toggleTabList() {
        if (isVisible(this.tabList)) return this.hideTabList();
        hide(this.tabMenu);
        empty(this.tabList);
        // with many tabs, a box to find one by its title
        const filter = this.tabs.size > filterFrom ?
            create('input', { class: 'tab-list-filter', type: 'text', placeholder: t('tab.filter') }) : null;
        if (filter) append(this.tabList, filter);
        const heading = key => {
            const el = UT(key);
            el.classList.add('tab-list-heading');
            return el;
        };
        append(this.tabList, heading('tab.list-open'));
        this.tabs.forEach(([head], tabId) => {
            append(this.tabList, create('div', { class: tabId == this.activeTabId ? 'tab-list-item active' : 'tab-list-item', 'tab-id': tabId,
                role: 'menuitem', tabindex: '-1' },
                childrenOf(head, '.coll-icon, .tab-icon').map(icon => icon.cloneNode(true)),
                qsa('.head-label > .PT, .head-label > .tab-label', head).map(label => label.cloneNode(true))));
        });
        if (this.closed.length) append(this.tabList, heading('tab.list-closed'));
        for (let i = this.closed.length - 1; i >= 0; i--) {
            const view = this.closed[i];
            append(this.tabList, create('div', { class: 'tab-list-item', 'closed-ind': i, role: 'menuitem', tabindex: '-1' },
                PitakaTabs.getCollIcon(view.fileId, this.appTree.getCollection(view.fileId)), PT(tabTitle(view.title))));
        }
        const clean = create('div', { class: 'tab-list-item tab-list-clean', role: 'menuitem', tabindex: '-1' },
            create('i', { class: 'icon icon-trash-2', 'aria-hidden': 'true' }),
            UT('tab.clean-history'));
        if (!this.closed.length) {
            clean.classList.add('disabled');
            clean.setAttribute('aria-disabled', 'true');
        }
        append(this.tabList, clean);
        show(this.tabList);
        this.listButton.setAttribute('aria-expanded', 'true');
        if (filter) filter.focus();
        else (childrenOf(this.tabList, '.tab-list-item.active')[0] || childrenOf(this.tabList, '.tab-list-item:not(.disabled)')[0] || this.listButton).focus();
    }
    // the titles are compared without diacritics or case, in the script they are shown in
    filterTabList(text) {
        const query = foldText(text);
        childrenOf(this.tabList, '.tab-list-item:not(.tab-list-clean)').forEach(item => {
            const label = childrenOf(item, '.PT, .tab-label').map(el => el.textContent).join('');
            toggle(item, foldText(label).includes(query));
        });
    }
    reopenTab(ind) {
        const view = this.closed.splice(ind, 1)[0];
        if (view) this.openView(view);
    }
    // opens a kept view in a tab of its own: a closed tab, or a tab of the last visit;
    // restore keeps the active tab in Single
    openView(view, restore = false) {
        const coll = this.appTree.getCollection(view.fileId);
        if (coll) this.newTab(view.fileId, view.title, coll, view.highlight,
            { line: view.line, restore, inNewTab: true });
    }
    // the text being read: that of the active tab, or the commentary that took its place beside its
    // subcommentary; none on the tab of the search results
    displayBeingRead() {
        return this.related?.leftCommentary?.display || this.files.get(this.activeTabId);
    }
    // a place of a text, {fileId, line, offset} (bookmarks.js): in the tab that shows that text, else
    // opened as the tree opens it; inNewTab: in a tab of its own, also when that text is open already
    openPlace({ fileId, line, offset }, inNewTab = false) {
        const collection = this.appTree.getCollection(fileId);
        if (!collection) return;
        vManager.showPane('text');
        const open = !inNewTab && [...this.views].find(([id, view]) => view.fileId == fileId && this.files.has(id));
        if (open) {
            if (this.related?.leftCommentary) this.closeRelated();   // it would hide the text
            this.showTab(open[0]);
        } else {
            const title = collection.n.find(entry => entry[2] === fileId)[1];
            if (inNewTab) {
                if (this.curTCView == 'disabled') this.useTabs();
                this.createTab(fileId, title, collection, {});
                this.updateTabCount();
            } else this.newTab(fileId, title, collection, {});
        }
        this.placeAt(line, offset);
    }
    // the text of the active tab at a line; one still loading is placed when it is there
    placeAt(line, offset) {
        const display = this.files.get(this.activeTabId);
        if (!display) return;
        display.pendingLine = line;
        display.pendingOffset = offset;
        display.applyPendingLine();
    }
    // options: line - the line to be read at, once the tab is shown; restore - do not replace in Single;
    newTab(fileId, title, collection, highlight = {}, options = {}) {
        if (this.mobile?.active && !this.restoring) return this.mobile.openText(fileId, title, collection, highlight, options.line);
        vManager.showPane('text');
        // the same text opened from the same place: go to its tab instead of opening it twice
        const key = viewKey(fileId, highlight);
        const same = [...this.views].find(([_1, view]) => viewKey(view.fileId, view.highlight) == key);
        if (same) {
            this.showTab(same[0]);
            // it was read on into another sutta, and has its name: back to the place asked for
            const display = this.files.get(same[0]), place = highlight.section || highlight.lineToOpen || 1;
            if (!this.restoring && !options.line && display.loaded && !display.pendingLine) {
                const read = this.sectionAt(display, display.lineBeingRead()), asked = this.sectionAt(display, place);
                if (read && asked && read[0] != asked[0]) this.placeAt(place);
            }
            return true;
        }
        // by default the new text takes the place of the active tab (same tab), which can be reopened;
        // Ctrl/Cmd, the middle button or options.inNewTab gives it a tab of its own (in Single, tabbed
        // is turned on for it)
        if (options.inNewTab && this.curTCView == 'disabled') this.useTabs();
        const replaced = !options.inNewTab && !options.restore && !this.special.has(this.activeTabId) ? this.activeTabId : '';
        this.createTab(fileId, title, collection, highlight, options.line, replaced || undefined);
        if (replaced) this.removeTab(replaced);
        this.updateTabCount();
        return true;
    }
    // A search result (search-client.js) is shown in the preview tab, which the next result reuses, so
    // that the text being read stays in its own tab; Single view becomes tabbed for it. The preview
    // tab is made the first time after the active one. own (Ctrl or middle click): in a tab of its own;
    // line: the line of the hit, shown once the text is loaded
    openPreview(fileId, title, collection, highlight, own = false, line = 0) {
        if (this.mobile?.active) return this.mobile.openText(fileId, title, collection, highlight, line);
        vManager.showPane('text');
        if (this.curTCView == 'disabled') this.useTabs();
        const key = viewKey(fileId, highlight);
        const same = [...this.views].find(([_1, view]) => viewKey(view.fileId, view.highlight) == key);
        if (same) { // the hit is open already: its tab, back at the hit
            this.showTab(same[0]);
            const display = this.files.get(same[0]);
            if (line && display) {
                display.pendingLine = line;
                display.applyPendingLine();
            }
            return true;
        }
        let tabId;
        if (own) {
            tabId = this.createTab(fileId, title, collection, highlight, line);
        } else if (this.tabs.has(this.previewTabId)) {
            this.navigateTab(this.previewTabId, { fileId, title, highlight, line });
            tabId = this.activeTabId;
        } else {
            const next = this.tabs.has(this.activeTabId) ? this.tabs.get(this.activeTabId)[0].nextElementSibling : null;
            tabId = this.createTab(fileId, title, collection, highlight, line, next ? next.getAttribute('tab-id') : undefined);
        }
        if (!own) this.markPreview(tabId);
        this.updateTabCount();
        this.save();
        return true;
    }
    // A tab that shows no text, one of each kind: 'search', the hits of the search (search-client.js),
    // which keeps its content. The first time it is made after the active tab; Single view becomes
    // tabbed for it. icon and label: elements for its head; title: its tooltip; activate: shown (when
    // false, only a tab that is open already is updated). Returns whether the tab is open.
    showSpecial(kind, icon, label, title, content, activate = true) {
        if (this.mobile?.active && kind == 'search') return this.mobile.showResults(content, title, activate);
        let tabId = [...this.special].find(([_1, k]) => k == kind)?.[0];
        if (!tabId) {
            if (!activate) return false;
            if (this.curTCView == 'disabled') this.useTabs();
            tabId = getNewTabId();
            const closeIcon = create('span', { class: 'icon close-icon icon-x icon-fw', title: t('tab.close'),
            'data-i18n-title': 'tab.close', 'aria-hidden': 'true' });
            const head = create('div', { class: `tab-head special-tab ${kind}-tab-head`, draggable: 'true', role: 'tab', id: `tab-head-${tabId}`,
                'aria-controls': `tab-panel-${tabId}`, 'aria-selected': 'false', tabindex: '-1' },
                icon, create('span', { class: 'head-label' }), closeIcon);
            const body = create('div', { class: `tab-content special-tab-content ${kind}-tab-content`, role: 'tabpanel',
                id: `tab-panel-${tabId}`, 'aria-labelledby': `tab-head-${tabId}` });
            const next = this.tabs.has(this.activeTabId) ? this.tabs.get(this.activeTabId)[0].nextElementSibling : null;
            if (next) { insertBefore(head, next); insertBefore(body, this.tabs.get(next.getAttribute('tab-id'))[1]); }
            else { append(this.strip, head); append(this.contents, body); }
            [head, body].forEach(el => {
                el.setAttribute('view', this.curTCView);
                el.setAttribute('tab-id', tabId);
            });
            this.tabs.set(tabId, [head, body]);
            this.special.set(tabId, kind);
            this.followRowOrder();
            this.updateTabCount();
        }
        const [head, body] = this.tabs.get(tabId);
        const headLabel = qs('.head-label', head);
        append(empty(headLabel), label);
        headLabel.setAttribute('title', title);
        if (content.parentElement !== body) append(body, content);
        if (activate) {
            vManager.showPane('text');
            this.showTab(tabId);
        }
        return true;
    }
    // the view becomes tabbed, as if chosen in the menu
    useTabs() {
        appSettings.set('tabViewFormat', 'tabbed');
        this.setTCView('tabbed');
        qsa('#tab-view-select .option').forEach(option => option.classList.toggle('active', option.getAttribute('value') == 'tabbed'));
    }
    markPreview(tabId) {
        const head = this.tabs.get(tabId)[0];
        head.classList.add('preview');
        const keep = create('span', { class: 'icon keep-icon icon-pin icon-fw', role: 'button', title: t('tab.keep-title'), 'aria-label': t('tab.keep') });
        insertBefore(keep, qs('.close-icon', head));
        this.previewTabId = tabId;
    }
    // the preview tab becomes an ordinary one: the next search result opens in another tab
    keepPreview(tabId) {
        if (!tabId || tabId != this.previewTabId || !this.tabs.has(tabId)) return;
        const head = this.tabs.get(tabId)[0];
        head.classList.remove('preview');
        remove(qs('.keep-icon', head));
        this.previewTabId = '';
    }
    // a tab at the end of the row, or in the place of another one (before), made the active one
    createTab(fileId, title, collection, highlight, line, before) {
        const tabId = getNewTabId();
        const ptTitle = PT(tabTitle(title));
        const headLabel = create('span', { class: 'head-label', title: ptTitle.textContent }, ptTitle); // the whole title
        const closeIcon = create('span', { class: 'icon close-icon icon-x icon-fw', title: t('tab.close'),
            'data-i18n-title': 'tab.close', 'aria-hidden': 'true' });
        const collIcon = PitakaTabs.getCollIcon(fileId, collection);
        const headDiv = create('div', { class: 'tab-head', draggable: 'true', role: 'tab', id: `tab-head-${tabId}`,
            'aria-controls': `tab-panel-${tabId}`, 'aria-selected': 'false', tabindex: '-1' }, collIcon, headLabel, closeIcon);
        const contentDiv = create('div', { class: 'tab-content', role: 'tabpanel', id: `tab-panel-${tabId}`, 'aria-labelledby': `tab-head-${tabId}` });
        if (before) { insertBefore(headDiv, this.tabs.get(before)[0]); insertBefore(contentDiv, this.tabs.get(before)[1]); }
        else { append(this.strip, headDiv); append(this.contents, contentDiv); }
        [headDiv, contentDiv].forEach(el => { // set view attr for both head and contents
            el.setAttribute('view', this.curTCView);
            el.setAttribute('file-id', fileId);
            el.setAttribute('tab-id', tabId);
        });
        const fileDisplay = new FileDisplay(contentDiv, this, fileId, collection, highlight);
        fileDisplay.pendingLine = fileDisplay.readLine = line || 0;
        fileDisplay.load().then(() => {
            if (this.activeTabId === tabId) this.updateCommentaryButton();
        });
        this.tabs.set(tabId, [headDiv, contentDiv]);
        this.files.set(tabId, fileDisplay);
        this.views.set(tabId, { fileId, title, highlight });
        if (before) this.followRowOrder();
        this.showTab(tabId); // make this the active tab
        return tabId;
    }
    // tabs: a tab shows another view in its place
    navigateTab(tabId, view) {
        const coll = this.appTree.getCollection(view.fileId);
        if (!coll || !this.tabs.has(tabId)) return false;
        this.rememberClosed(tabId);
        this.createTab(view.fileId, view.title, coll, view.highlight, view.line, tabId);
        this.discardTab(tabId);
        this.save();
        return true;
    }
    updateTabCount() {
        qs('.tab-count', this.listButton).textContent = this.tabs.size > 1 ? String(this.tabs.size) : '';
        if (this.closeAllButton) this.closeAllButton.disabled = this.tabs.size === 0;
        // with no tab open the area shows the start page, the logo (.home-view); not before restore(),
        // so that the logo does not flash before the kept tabs
        if (this.restored) this.root.classList.toggle('no-tabs', this.tabs.size == 0);
    }
    // the section (the sutta) of a line of a text: [its first line, its title]; null while it is not known
    sectionAt(display, line) {
        if (!display.sections) display.sections = sectionsOf(display.fileId, display.data.split(/\r?\n/));
        const sections = display.sections;
        return (sections && (sections.filter(([first]) => first <= line).pop() || sections[0])) || null;
    }
    // the tabs of the texts in sight take the name of the sutta being read as they are scrolled (Jorge, 2026-12-14)
    nameTabs() {
        this.files.forEach((display, tabId) => {
            if (!display.loaded || display.pendingLine || !isVisible(display.root)) return;
            const line = topLine(display.root);
            const section = line && this.sectionAt(display, Number(line.getAttribute('line-ind')));
            const view = this.views.get(tabId);
            if (!section || !section[1] || view.title == section[1]) return;
            view.title = section[1];   // kept with the tab, for the next visit and the closed ones
            const label = qs('.head-label', this.tabs.get(tabId)[0]), name = PT(tabTitle(view.title));
            if (label.textContent == name.textContent) return;
            append(empty(label), name);
            label.setAttribute('title', name.textContent);
        });
    }
    // what a tab shows and where it is being read
    viewToKeep(tabId) {
        return Object.assign({ line: this.files.get(tabId).lineBeingRead() }, this.views.get(tabId));
    }
    // the open tabs, the active one and the closed ones are kept for the next visit
    save() {
        // Until desktop restoration, saving an empty hidden tab set would overwrite its last visit.
        if (!this.restored) return;
        this.keepRelatedPosition();
        const ids = [...this.tabs.keys()].filter(id => this.files.has(id)); // the texts: the search keeps its own in the address
        const state = {
            open: ids.map(id => this.viewToKeep(id)), active: ids.indexOf(this.activeTabId), closed: this.closed,
            related: [...this.relatedPositions]
        };
        try { localStorage.setItem('tabs', JSON.stringify(state)); } catch (e) { /* kept for this visit only */ }
    }
    // reopens the tabs of the last visit (the tree must be loaded, to find the collection of each text)
    restore() {
        let state = null;
        try { state = JSON.parse(localStorage.getItem('tabs')); } catch (e) { /* nothing kept */ }
        this.restored = true;
        if (!state) return this.updateTabCount();
        this.relatedPositions = new Map(state.related || []);
        this.closed = (state.closed || []).filter(view => this.appTree.getCollection(view.fileId));
        let active = '';
        this.restoring = true;
        try {
            (state.open || []).forEach((view, i) => {
                this.openView(view, true);
                if (i == state.active) active = this.activeTabId;
            });
        } finally {
            this.restoring = false;
        }
        if (active) this.showTab(active);
        else if (this.activeTabId) this.markInTree(this.activeTabId);
        this.updateTabCount();
    }
    changeScript() { // the interface language (and the script with it) changed without a reload
        this.tabs.forEach(([head]) => PT_REFRESH(head)); // the titles of the tabs
        this.files.forEach(fd => fd.changeScript()); // each text, back at the line it was read at
        this.mobile?.changeScript();
        for (const display of [this.related?.display, this.related?.leftCommentary?.display]) {
            if (display) display.changeScript();
        }
    }
    changeTextFormat() { // abbre and pageTags - cause text rerender
        this.files.forEach(fd => fd.refresh());
        this.mobile?.changeTextFormat();
        for (const display of [this.related?.display, this.related?.leftCommentary?.display]) {
            if (!display?.loaded) continue;
            const { line, offset } = display.readingPosition();
            display.pendingLine = line;
            display.pendingOffset = offset;
            display.refresh();
            display.applyPendingLine();
        }
    }
    reloadApparatus(files) {
        const displays = [...this.files.values(), this.related?.display, this.related?.leftCommentary?.display];
        displays.forEach(fd => { if (fd && files.includes(fd.fileId)) fd.reloadApparatus(); });
        this.mobile?.reloadApparatus(files);
    }
    getNumTabs() {
        return this.tabs.size;
    }
    static getCollIcon(fileId, collection) {
        const entry = collection && collection.n && collection.n.find(val => val[2] == fileId);
        const kind = entry ? entry[0].charAt(0).toLowerCase() : 'm';
        // commentary (aṭṭhakathā) shows A, subcommentary (ṭīkā and anuṭīkā) shows T
        const cls = kind == 'a' ? 'A' : kind == 't' ? 'T' : kind == 'e' ? 'E' : 'M';
        const key = collectionNames.get(cls) || 'tab.collection-m';
        return create('span', { class: `${cls} coll-icon`, title: t(key), 'data-i18n-title': key }, cls);
    }
    setTCView(newView) {
        this.curTCView = newView;
        // Single shows only the active tab; the others are kept, and come back in tabs or columns
        childrenOf(this.strip, '.tab-head').concat(childrenOf(this.contents, '.tab-content'), [this.heads, this.contents])
            .forEach(el => el.setAttribute('view', this.curTCView));
        fitPanels();   // columns share the room with the panels
        // the texts keep their places, also those shown again (reading-anchor.js); one never shown goes to its line
        this.files.forEach(display => display.applyPendingLine());
        this.keepActiveInSight();
        if (this.files.has(this.activeTabId)) {
            scanPanel.onTextScroll(this.related?.leftCommentary?.display || this.files.get(this.activeTabId));
        }
    }
    /*getNewTabId() { // if multi view is disabled replace the active tab
        return this.curTCView == 'disabled' ? this.activeTabId : `id-${Math.floor(Math.random() * 1000000)}`;
    }*/
}
// the letter before each tab title: the collection of the text (the anuṭīkā files, 'ta', show T too);
// the root texts (M) do not show it
const collectionNames = new Map([
    ['M', 'tab.collection-m'], ['A', 'tab.collection-a'], ['T', 'tab.collection-t'], ['E', 'tab.collection-e'],
]);
const tabTitle = title => title.replace(/^\(?\d[\(\)\d+\s\-\.]*/, ''); // without the leading number
// the children of el that match selector, as an array
const childrenOf = (el, selector) => Array.prototype.filter.call(el.children, child => child.matches(selector));
const maxClosed = 10; // closed tabs that can be reopened
const filterFrom = 8; // more open tabs than this: the list has a box to find them
const foldText = text => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
// the same view: the same file opened at the same place (section, line, search hit)
const viewKey = (fileId, highlight) => fileId + JSON.stringify(Object.keys(highlight).sort()
    .filter(k => highlight[k]).map(k => [k, highlight[k]]));
const getNewTabId = () => `id-${Math.floor(Math.random() * 1000000)}`;

function printDebug(str, len) {
    for (let i = 0; i < len; i++) {
        const val = str.charCodeAt(i);
        console.log(val + "   " + ("0000" + (+val).toString(16)).substr(-4));
    }
}
