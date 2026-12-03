/**
 * Created by janaka on 2018/08/02.
 */
import { PT, PT_HTML, PT_REFRESH } from './settings.js';
import { t, UT } from './i18n.js';
import { titleStorage, TSE } from './search-common.js';
import { Util } from './util.js';
import { byTouch } from './apparatus-popup.js';
import { treeHeadings } from './tree-units.js';
import { qs, qsa, create, append, remove, fromHtml, on, show, hide, slide, getJSON } from './dom.js';

// the children of el that match selector, as an array
const childrenOf = (el, selector) => Array.prototype.filter.call(el.children, child => child.matches(selector));
// the names of the headings of a file (the text of their entries in the title index), by their li
const headingNames = new WeakMap();
// the group of the tree (a ul next to its divider) that holds li, unfolded; its group may be folded
function unfoldGroup(li) {
    const groupUl = li.closest('.pitaka-tree > ul');
    if (!groupUl) return;
    const divider = groupUl.previousElementSibling && groupUl.previousElementSibling.matches('.tree-divider') ? groupUl.previousElementSibling : null;
    if (!divider || !divider.classList.contains('open')) {
        if (divider) divider.classList.add('open');
        show(groupUl);
    }
}

const treeJsonFileURL = './json/full-tree.json';
// title index entries that are headings inside a file (the other types are the tree's own parents)
const headingTypes = new Set(['cha', 'tit', 'sub']);

class PitakaTree {
    constructor(elem) {
        this.root = elem;
        this.treeJson = {};
        this.collections = [];
        this.fileIdToColl = {};
    }
    initialize(tabs, { renderDesktop = true } = {}) {
        this.appTabs = tabs;
        // asked for by the head of the page (scripts/startup-prefetch.js); again here if that failed
        const startup = window.tipitakaStartup && window.tipitakaStartup.tree;
        const request = () => getJSON(treeJsonFileURL);
        return (startup ? startup.catch(request) : request()).then(data => {
            this.treeJson = data;
            this.createCollections(this.treeJson, -1);
            this.dataReady = true;
            if (renderDesktop) this.renderDesktop();
            console.log(`Tree loaded. num collections: ${this.collections.length}, num fileIds: ${Object.keys(this.fileIdToColl).length}`);
            // (expanding the sutta nikaya by default was tried: click the second item of the first list)
        }).catch(error => {
            console.error('full-tree.json failed:', error);
            append(this.root, create('p', { class: 'tree-error', role: 'alert' }, UT('tree.load-failed')));
            throw error;
        });
    }

    // Mobile navigates the JSON directly. Build the desktop's entire DOM tree only when it is shown.
    renderDesktop() {
        if (this.desktopRendered || !this.dataReady) return;
        this.desktopRendered = true;
        append(this.root, PitakaTree.divider('tree.pali-canon', true), this.createSubtree(this.treeJson, ['m'], 'tree-mul'));
        append(this.root, PitakaTree.divider('tree.commentary'), hide(this.createSubtree(this.treeJson, ['a'], 'tree-att')));
        append(this.root, PitakaTree.divider('tree.subcommentary'), hide(this.createSubtree(this.treeJson, ['t', 'ta'], 'tree-tik')));
        append(this.root, PitakaTree.divider('tree.other'), hide(this.createSubtree(this.treeJson[3].c, ['e'], 'tree-e')));
        this.registerClick();
        this.registerKeys();
        this.markFilesWithHeadings();
        if (this.currentFileId) this.showCurrent(false);
    }
    /*getFilesForParent() {
        qsa('#tree-e > li').forEach(li => {
            const ids = [];
            qsa('li[file-id]', li).forEach(f => ids.push(f.getAttribute('file-id')));
            console.log(ids);
        });
    }*/

    // the band above each of the four groups of the tree; clicking it folds or unfolds the group
    static divider(label, open = false) {
        const name = UT(label);
        name.setAttribute('data-i18n', label); // re-translated when the interface language changes
        return create('div', { class: open ? 'tree-divider open' : 'tree-divider', role: 'treeitem', tabindex: '-1' }, name);
    }
    toggleGroup(divider) {
        divider.classList.toggle('open');
        const next = divider.nextElementSibling;
        if (next && next.matches('ul')) slide(next);
    }

    // the lists of a group of the tree, built as one HTML string (about 9000 elements: one by one
    // with DOM calls they took most of the startup's main-thread time)
    createSubtree(jsonRoot, nameAttrs, idAttr, leafAttr) {
        return fromHtml(this.subtreeHtml(jsonRoot, nameAttrs, idAttr, leafAttr));
    }
    subtreeHtml(jsonRoot, nameAttrs, idAttr, leafAttr) {
        let html = idAttr ? `<ul id="${idAttr}" role="group">` : '<ul role="group">';
        jsonRoot.forEach(child => {
            if (child.c) { //parent
                for (let nameAttr of nameAttrs) {
                    if (child[nameAttr]) {
                        html += `<li class="parent" role="none"><a role="treeitem" tabindex="-1">${PT_HTML(child[nameAttr])}</a>`
                            + `${this.subtreeHtml(child.c, nameAttrs, '', nameAttr)}</li>`;
                    }
                }
            } else if (child[`f${leafAttr}`]) { // leaf
                const fileId = String(child[`f${leafAttr}`]).replace(/[^\w-]/g, '');
                html += `<li file-id="${fileId}" role="none"><a role="treeitem" tabindex="-1">${PT_HTML(child[leafAttr])}</a></li>`;
            }
        });
        return html + '</ul>';
    }

    addCollection(node, parentCollId) {
        const collId = this.collections.length;
        const coll = { id: collId, p: parentCollId, n: [] };
        Object.keys(node).forEach(nameAttr => { // copy over name attrs
            if (nameAttr != 'c' && !nameAttr.startsWith('f')) {
                const fileId = node[`f${nameAttr}`];
                if (fileId) { // leaf
                    coll.n.push([nameAttr, node[nameAttr], fileId]);
                    this.fileIdToColl[fileId] = collId;
                } else { // parent
                    coll.n.push([nameAttr, node[nameAttr]]);
                }
            }
        });
        this.collections.push(coll);
        return collId;
    }
    createCollections(jsonRoot, parentCollId) {
        jsonRoot.forEach(child => {
            if (child.c) { // parent - create node and recurse
                this.createCollections(child.c, this.addCollection(child, parentCollId));
            } else { // leaf
                this.addCollection(child, parentCollId);
            }
        });
    }

    changeScript() {
        PT_REFRESH(this.root);
    }

    registerClick() {
        on(this.root, 'click', '.tree-divider', (e, divider) => this.toggleGroup(divider));
        // tabs: the + on the item under the mouse opens it in a tab of its own, like Ctrl or the middle button
        on(this.root, 'click', '.tree-new-tab', (e, button) => {
            e.stopImmediatePropagation(); // the click does not reach the item's own handler below
            this.openItem(button.closest('li'), true);
        });
        on(this.root, 'click', 'li > a', (e, a) => { // delegate to new ajax elements(li > a) as well
            const li = a.parentElement;
            // only the leaves open a text; a folder (with children) only folds or unfolds
            if (li.classList.contains('parent')) {
                this.toggleBranch(li);
            } else if (li.getAttribute('file-id') && li.classList.contains('branch')) { // a file: with headings it unfolds them, without them it opens
                this.toggleHeadings(li);
            } else if (li.classList.contains('heading') && li.classList.contains('branch')) { // a heading: with sub-headings it unfolds them, else opens its section
                this.toggleBranch(li);
            } else {
                this.openItem(li, Util.wantsNewTab(e));
            }
        });
        on(this.root, 'mousedown', 'li > a', e => e.button == 1 && e.preventDefault()); // no autoscroll
        on(this.root, 'auxclick', 'li > a', (e, a) => e.button == 1 && this.openItem(a.parentElement, true));
        // a touch screen has no pointer resting on an item, so no +: a long press on a text opens it in a
        // tab of its own instead of the browser's menu (in the tabbed view, as the + does)
        on(this.root, 'contextmenu', 'li > a', (e, a) => {
            if (!byTouch() || this.appTabs.curTCView != 'tabbed' || !this.opensText(a.parentElement)) return;
            e.preventDefault();
            this.openItem(a.parentElement, true);
        });
        // a pointer coming to a file with headings: the title index they need starts downloading
        const firstVisit = on(this.root, 'mouseenter', 'li.branch[file-id] > a', () => {
            this.root.removeEventListener('mouseover', firstVisit);
            titleStorage.load().catch(() => {});
        });
        on(this.root, 'mouseenter', 'li > a', (e, a) => {
            if (this.appTabs.curTCView == 'tabbed' && this.opensText(a.parentElement)) append(a, this.newTabButton);
            else remove(this.newTabButton);
        });
        this.newTabButton = create('i', { class: 'icon tree-new-tab icon-plus', title: t('tree.open-new-tab'),
            'data-i18n-title': 'tree.open-new-tab' });
    }
    // The tree for the keyboard (WAI-ARIA Authoring Practices, Tree View): one item is reached with
    // Tab (the current text's, else the first); Up and Down move through the items shown, Right
    // unfolds an item or goes to its first child, Left folds it or goes to its parent, Home and End
    // go to the first and last item, Enter and Space do what a click does (Ctrl+Enter: a tab of its
    // own). Of the some 9000 items, only the one with the focus gets its state (aria-expanded,
    // aria-level), when it gets it, so that building the tree stays as fast as before.
    registerKeys() {
        this.root.setAttribute('role', 'tree');
        this.root.setAttribute('aria-label', t('nav.tree-view'));
        this.root.setAttribute('data-i18n-label', 'nav.tree-view'); // re-named when the language changes
        const items = () => qsa('.tree-divider, li > a', this.root).filter(el => el.getClientRects().length);
        const isOpen = item => item.matches('.tree-divider') ? item.classList.contains('open') : item.parentElement.classList.contains('active');
        const folds = item => item.matches('.tree-divider') || item.parentElement.matches('.parent, .branch')
            || (item.parentElement.hasAttribute('file-id') && titleStorage.branchFiles && titleStorage.branchFiles.has(item.parentElement.getAttribute('file-id')));
        const describe = item => {
            if (folds(item)) item.setAttribute('aria-expanded', String(isOpen(item)));
            else item.removeAttribute('aria-expanded');
            let level = 1;
            for (let up = item.parentElement; up && up !== this.root; up = up.parentElement) if (up.tagName == 'UL') level++;
            item.setAttribute('aria-level', String(level));
        };
        const focusItem = item => {
            if (!item) return;
            qsa('[tabindex="0"]', this.root).forEach(el => el.setAttribute('tabindex', '-1'));
            item.setAttribute('tabindex', '0');
            describe(item);
            item.focus();
        };
        this.focusItem = focusItem;
        // the item reached with Tab: the first, until the reader moves
        const first = qs('.tree-divider', this.root);
        if (first) first.setAttribute('tabindex', '0');
        this.root.addEventListener('focusin', e => { if (e.target.matches('.tree-divider, li > a')) describe(e.target); });
        this.root.addEventListener('click', e => {   // the item clicked is the one Tab comes back to, with its new state
            const item = e.target.closest && e.target.closest('.tree-divider, li > a');
            if (item) setTimeout(() => { if (document.activeElement === item) focusItem(item); else describe(item); }, 0);
        });
        this.root.addEventListener('keydown', e => {
            const item = e.target;
            if (!item.matches || !item.matches('.tree-divider, li > a') || e.altKey || e.metaKey) return;
            const list = items(), i = list.indexOf(item);
            const toggle = () => { item.click(); setTimeout(() => describe(item), 300); };
            switch (e.key) {
                case 'ArrowDown': focusItem(list[i + 1]); break;
                case 'ArrowUp': focusItem(list[i - 1]); break;
                case 'Home': focusItem(list[0]); break;
                case 'End': focusItem(list[list.length - 1]); break;
                case 'ArrowRight':
                    if (!folds(item)) break;
                    if (!isOpen(item)) toggle();
                    else if (list[i + 1] && (item.matches('.tree-divider') || item.parentElement.contains(list[i + 1]))) focusItem(list[i + 1]);
                    break;
                case 'ArrowLeft':
                    if (folds(item) && isOpen(item)) toggle();
                    else if (!item.matches('.tree-divider')) {
                        const parentLi = item.parentElement.parentElement.closest('li');
                        if (parentLi && this.root.contains(parentLi)) focusItem(childrenOf(parentLi, 'a')[0]);
                        else {   // a top item of a group: its band
                            const group = item.closest('.pitaka-tree > ul');
                            focusItem(group && group.previousElementSibling);
                        }
                    }
                    break;
                case 'Enter': case ' ':
                    if (e.ctrlKey && !item.matches('.tree-divider')) this.openItem(item.parentElement, true);
                    else toggle();
                    break;
                default: return;
            }
            e.preventDefault();
        });
    }
    // a file without headings, or a heading without sub-headings
    opensText(li) {
        return !li.classList.contains('branch') && (li.hasAttribute('file-id') || li.classList.contains('heading'));
    }
    openItem(li, inNewTab) {
        if (!this.opensText(li)) return;
        if (li.getAttribute('file-id')) this.openFile(li.getAttribute('file-id'), {}, '', inNewTab);
        else this.openFile(li.closest('li[file-id]').getAttribute('file-id'), { section: Number(li.getAttribute('line')) }, headingNames.get(li), inNewTab);
    }
    openFile(fileId, highlight = {}, title = '', inNewTab = false) {
        const coll = this.getCollection(fileId);
        const newT = PitakaTree.filterCollection(coll, fileId);
        this.appTabs.newTab(fileId, title || newT[1], coll, highlight, { inNewTab });
    }

    // the promise of the headings of a file the tree shows: its title index entries except the
    // file's own title and the parts of a sutta (treeHeadings); lines: the lines of its text.
    // The index is downloaded the first time (search-common.js)
    async getHeadings(fileId, lines) {
        await titleStorage.load();
        if (!this.headings) {
            this.headings = new Map();
            titleStorage.data.forEach(entry => {
                const file = entry[TSE.file];
                if (!headingTypes.has(entry[TSE.type])) return;
                if (!this.headings.has(file)) this.headings.set(file, []);
                this.headings.get(file).push(entry);
            });
        }
        return treeHeadings(fileId, this.headings.get(fileId) || [], lines);
    }
    // files with headings unfold them instead of opening; known without the title index
    // (titleStorage.branchFiles, computed from it when the reader is built)
    markFilesWithHeadings() {
        qsa('li[file-id]', this.root).filter(li => titleStorage.branchFiles.has(li.getAttribute('file-id'))).forEach(li => li.classList.add('branch'));
    }
    // the headings as nested lists: each one goes under its closest parent that is a heading of the same file.
    // lines: the lines of the text file, where the number of a heading is (type:number:name), as the reader shows it
    createHeadingsSubtree(headings, lines) {
        const ul = create('ul', { role: 'group' }), liById = new Map();
        headings.forEach(entry => {
            const parts = (lines[entry[TSE.lineInd] - 1] || '').split(':');
            const num = parts.length > 2 && headingTypes.has(parts[0]) ? parts[1] : '';
            const li = create('li', { class: 'heading', line: entry[TSE.lineInd], role: 'none' },
                create('a', { role: 'treeitem', tabindex: '-1' }, PT(num ? `${num}. ${entry[TSE.name]}` : entry[TSE.name])));
            headingNames.set(li, entry[TSE.name]);
            const parentLi = liById.get(entry[TSE.parents][entry[TSE.parents].length - 1]);
            if (parentLi) {
                if (!parentLi.classList.contains('branch')) {
                    parentLi.classList.add('branch');
                    append(parentLi, create('ul', { role: 'group' }));
                }
                childrenOf(parentLi, 'ul').forEach(sub => append(sub, li));
            } else {
                append(ul, li);
            }
            liById.set(entry[TSE.id], li);
        });
        return ul;
    }
    async toggleHeadings(fileLi) {
        if (!childrenOf(fileLi, 'ul').length) { // rendered the first time the file is opened
            const fileId = fileLi.getAttribute('file-id');
            if (fileLi.classList.contains('loading')) return;
            fileLi.classList.add('loading'); // the title index may still be on its way
            childrenOf(fileLi, '.tree-error').forEach(remove);
            // the title index, and the text for the heading numbers and for what is a sutta, asked for together
            const text = Promise.resolve(Util.fetchText(fileId)).then(data => data.split(/\r?\n/), e => {
                console.error(`Failed to load text file ${fileId} for the heading numbers:`, e); // shown without numbers
                return [];
            });
            let headings, lines;
            try {
                [, lines] = await Promise.all([titleStorage.load(), text]);
                headings = await this.getHeadings(fileId, lines);
            } catch (e) {
                console.error(`Title index not loaded, no headings for ${fileId}:`, e); // tried again on the next click
                append(fileLi, create('div', { class: 'tree-error', role: 'alert' }, t('tree.headings-failed')));
                return;
            } finally {
                fileLi.classList.remove('loading');
            }
            if (!headings.length || childrenOf(fileLi, 'ul').length) return;
            append(fileLi, this.createHeadingsSubtree(headings, lines));
            this.toggleBranch(fileLi);
            // the file of the active tab: its open section is now in the tree, and is marked instead
            if (fileId == this.currentFileId && this.currentSection) this.showCurrent(false);
            return;
        }
        this.toggleBranch(fileLi);
    }
    getCollection(fileId) {
        return this.collections[this.fileIdToColl[fileId]];
    }
    // filter Collection by nameAttr or fileId - can be a static func
    static filterCollection(coll, val) {
        return coll.n.filter(v => v[0] == val || v[2] == val)[0];
    }
    toggleBranch(li) {
        li.classList.toggle('active');
        childrenOf(li, 'ul').forEach(ul => slide(ul));
    }
    showBranch(li, animate = true) {
        li.classList.add('active');
        childrenOf(li, 'ul').forEach(ul => { if (animate) slide(ul, true); else show(ul); });
    }
    // keep: branches that stay open, those above the file whose branch is opened (openBranch)
    collapse(animate = true, keep = []) {
        qsa('li.parent.active', this.root).forEach(li => {
            if (keep.includes(li)) return; // open already: closed and opened again at once, it would end up closed
            li.classList.remove('active');
            childrenOf(li, 'ul').forEach(ul => { if (animate) slide(ul, false); else hide(ul); });
        });
    }
    // the text of the active tab (fileId, and section: the line of the title of the section it shows,
    // 0 for the whole file): its branch unfolded, the other branches left as they are; its item
    // marked as the current page (aria-current, as in the W3C navigation tree example) and scrolled
    // into the tree's view when it is outside it
    markCurrent(fileId, section = 0) {
        if (fileId == this.currentFileId && section == this.currentSection) return;
        this.currentFileId = fileId;
        this.currentSection = section;
        this.showCurrent(true);
    }
    // the item marked: the open section, when the file's headings are in the tree (they are built the
    // first time the file is unfolded, see toggleHeadings), else the file; scroll: brought into view
    showCurrent(scroll) {
        qsa('li.current-text', this.root).forEach(old => {
            old.classList.remove('current-text');
            childrenOf(old, 'a').forEach(a => a.removeAttribute('aria-current'));
        });
        const fileLi = this.currentFileId ? qs(`li[file-id="${this.currentFileId}"]`, this.root) : null;
        if (!fileLi) return;
        // the section, or the sutta it is part of: the last heading of the tree that is not after it
        const sectionLi = this.currentSection ? qsa('li.heading', fileLi)
            .filter(li => Number(li.getAttribute('line')) <= this.currentSection).pop() : null;
        const li = sectionLi || fileLi;
        li.classList.add('current-text');
        childrenOf(li, 'a').forEach(a => a.setAttribute('aria-current', 'page'));
        // Tab comes into the tree on the current text, unless the keyboard is already in the tree
        if (!this.root.contains(document.activeElement)) {
            qsa('[tabindex="0"]', this.root).forEach(el => el.setAttribute('tabindex', '-1'));
            childrenOf(li, 'a').forEach(a => a.setAttribute('tabindex', '0'));
        }
        unfoldGroup(fileLi);
        // unfolded at once, not sliding, so that the item's place is known for the scroll: the tree's
        // own branches, and for a section its file and the headings above it
        for (let up = li.parentElement; up; up = up.parentElement) {
            if (up.tagName != 'LI' || up.classList.contains('active')) continue;
            up.classList.add('active');
            childrenOf(up, 'ul').forEach(ul => show(ul));
        }
        const container = this.root; // the tree scrolls under the go-to box of its tab
        if (!scroll || !container.getClientRects().length) return; // the tree is hidden
        const box = container.getBoundingClientRect(), item = childrenOf(li, 'a')[0].getBoundingClientRect();
        if (item.top < box.top || item.bottom > box.bottom) {
            container.scrollTop += item.top - box.top - (box.height - item.height) / 2; // in the middle
        }
    }
    // animate: false at startup, where nobody asked for it: a sliding branch moves the tree on each
    // frame of its 200 ms (measured: some 20 layout shifts)
    openBranch(fileId, animate = true) {
        const fileLi = qs(`li[file-id="${fileId}"]`, this.root);
        if (!fileLi) return;
        // the branches above the file, from the one that holds it: they are not collapsed with the
        // others (see collapse), and are shown below
        const above = [];
        for (let up = fileLi.parentElement; up; up = up.parentElement) if (up.tagName == 'LI') above.push(up);
        this.collapse(animate, above); // collapse all other branches first
        unfoldGroup(fileLi);
        for (const up of above) this.showBranch(up, animate);
    }
}

export { PitakaTree };
