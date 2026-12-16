// A single-window reader for phones and tablets. Desktop components keep their own state.
import { PT, PT_REFRESH } from './settings.js';
import { t, uiLanguage, uiLanguageList, setUiLanguage, setUiLanguageAuto } from './i18n.js';
import { append, create, empty, qs } from './dom.js';
import { FileDisplay, apparatusData } from './file-display.js';
import { grammarCard } from './grammar-card.js';
import { apparatusPopup } from './apparatus-popup.js';
import { editionScan } from './edition-scan.js';
import { scanPanel } from './scan-panel.js';
import { dpdPanel } from './dpd-panel.js';
import { titleStorage, TSE } from './search-common.js';
import { Util } from './util.js';
import { corpusFileSequences } from './corpus-order.js';

// The docked panels (the dictionary) need a window wide enough for them, so below 64em the
// single-window reader replaces the desktop layout. A coarse pointer does not make a phone by
// itself: a touch laptop or a tablet wider than 64em keeps the desktop layout and its panels.
const BREAKPOINT = '(max-width: 64em)';
const PRESS_MS = 400;
const HISTORY_KEY = 'mobileReadingHistory';
const MAX_HISTORY = 100;
const MAX_LOADED_FILES = 4;
const SAVE_POSITION_MS = 500; // after the last scroll, the place reached is kept in the history
const button = (label, action, cls = '') => {
    const b = create('button', { type: 'button', class: cls });
    b.textContent = label;
    b.addEventListener('click', action);
    return b;
};
const named = (key, action, cls = '') => {
    const b = button(t(key), action, cls);
    b.setAttribute('data-i18n', key);
    return b;
};
const iconButton = (symbol, key, action, cls = '') => {
    const b = button(symbol, action, cls);
    b.setAttribute('aria-label', t(key));
    b.setAttribute('title', t(key));
    b.setAttribute('data-i18n-label', key);
    b.setAttribute('data-i18n-title', key);
    return b;
};

// Move existing controls into a window without losing their listeners or desktop position.
function borrow(element, destination) {
    const parent = element.parentNode, next = element.nextSibling, display = element.style.display;
    destination.appendChild(element);
    element.style.display = '';
    return () => {
        if (next && next.parentNode === parent) parent.insertBefore(element, next);
        else parent.appendChild(element);
        element.style.display = display;
    };
}

export class MobileReader {
    constructor(tree, tabs, treeReady, onDesktop) {
        this.tree = tree;
        this.tabs = tabs;
        this.treeReady = treeReady;
        this.onDesktop = onDesktop;
        this.stack = [];
        this.sequence = null; // built only when a text is opened
        this.session = String(Date.now()) + Math.random();
        this.media = window.matchMedia(BREAKPOINT);
        this.root = create('div', { id: 'mobile-reader' });
        this.header = create('header', { class: 'mobile-header' });
        this.menuButton = iconButton('☰', 'nav.menu', () => this.openMenu(), 'mobile-header-button');
        this.backButton = iconButton('‹', 'mobile.back', () => this.back(), 'mobile-header-button mobile-back');
        this.brand = create('span', { class: 'mobile-brand', 'data-i18n': 'nav.title' }, t('nav.title'));
        this.beta = create('span', { class: 'mobile-beta', 'data-i18n': 'nav.beta' }, t('nav.beta'));
        // the reference box in one touch from any screen, as the desktop keeps it above the tree
        this.gotoButton = iconButton('', 'tree.goto', () => this.openGoto(), 'mobile-header-button mobile-goto-button');
        this.gotoButton.appendChild(create('i', { class: 'icon icon-arrow-right', 'aria-hidden': 'true' }));
        append(this.header, this.menuButton, this.backButton, this.brand, this.beta, this.gotoButton);
        this.toolbar = create('nav', { class: 'mobile-toolbar', 'aria-label': t('mobile.reading-controls'), 'data-i18n-label': 'mobile.reading-controls' });
        this.translationButton = named('nav.translation', () => {
            qs('#translation-toggle').click();
            this.translationButton.setAttribute('aria-pressed', qs('#translation-toggle').getAttribute('aria-pressed'));
        }, 'mobile-action');
        this.commentaryButton = named('tree.commentary', () => this.openCommentary(), 'mobile-action');
        this.subNumbersButton = iconButton('§', 'nav.line-numbering', () => {
            qs('#subnum-toggle').click();
            this.subNumbersButton.setAttribute('aria-pressed', qs('#subnum-toggle').getAttribute('aria-pressed'));
        }, 'mobile-action');
        this.subNumbersButton.setAttribute('aria-pressed', 'false');
        append(this.toolbar,
            iconButton('❮', 'mobile.previous-page', () => this.page(-1), 'mobile-page'),
            iconButton('❯', 'mobile.next-page', () => this.page(1), 'mobile-page'),
            named('search.placeholder', () => this.openSearch(), 'mobile-action'),
            this.translationButton,
            this.subNumbersButton,
            this.commentaryButton,
            named('nav.scan', () => this.openReadingScan(), 'mobile-action'),
            iconButton('A−', 'nav.text-smaller', () => qs('#text-smaller').click(), 'mobile-size'),
            iconButton('A+', 'nav.text-larger', () => qs('#text-larger').click(), 'mobile-size')
        );
        this.body = create('main', { class: 'mobile-body' });
        this.status = create('div', { class: 'mobile-status', role: 'status', 'aria-live': 'polite' });
        append(this.root, this.header, this.toolbar, this.body, this.status);
        document.body.appendChild(this.root);
        this.push(this.home(), false);
        this.onResize = () => this.setActive(this.media.matches);
        if (this.media.addEventListener) this.media.addEventListener('change', this.onResize);
        else this.media.addListener(this.onResize);
        this.setActive(this.media.matches);
        // Ctrl+Shift+P, where the panel cannot be docked: its screen in the mobile reader
        document.addEventListener('dpd-show', () => {
            if (!this.active || this.current().type === 'dictionary') return;
            this.openDictionary();
        });
        document.addEventListener('ui-language-change', () => {
            PT_REFRESH(this.root);
            this.updateHeader();
            const select = qs('.mobile-language select', this.root);
            if (select && select.value !== 'auto') select.value = uiLanguage;
        });
        document.addEventListener('keydown', e => {
            if (this.active && e.key === 'Escape' && this.stack.length > 1) {
                e.preventDefault();
                e.stopImmediatePropagation();
                this.back();
            }
        }, true);
        document.addEventListener('keydown', e => {
            const screen = this.current();
            if (!this.active || screen?.type !== 'reading' || e.key !== 'Enter' || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
            const target = e.target;
            if (target.closest && target.closest('input, textarea, select, button, a[href], [contenteditable], dialog')) return;
            const selection = window.getSelection();
            if (!selection || selection.isCollapsed || /\s/.test(String(selection).trim())) return;
            const node = selection.anchorNode;
            const word = node && (node.nodeType === Node.ELEMENT_NODE ? node : node.parentElement).closest('w');
            if (word && screen.scroll.contains(word)) { e.preventDefault(); this.openCard(word, screen); }
        });
        // closing the browser or changing to another app: the place reached is kept
        window.addEventListener('pagehide', () => this.savePosition());
        document.addEventListener('visibilitychange', () => document.hidden && this.savePosition());
        // the text to continue is offered at once; once the tree is there, only if it still exists
        this.treeReady.then(() => this.updateContinue(), () => {});
        window.addEventListener('popstate', e => {
            if (!this.active || e.state?.mobileSession === this.session || this.stack.length < 2) return;
            this.pop();
            // One history entry represents the whole stack. Reinsert it while there are more
            // windows, so browser/Android Back also closes one window at a time.
            if (this.stack.length > 1) this.rememberBackButton();
        });
    }

    setActive(on) {
        if (this.active === on) return;
        this.savePosition();
        this.active = on;
        document.body.classList.toggle('mobile-ui', on);
        document.documentElement.classList.remove('mobile-starting');
        if (on) {
            apparatusPopup.hideNow();
            grammarCard.hideNow();
            editionScan.close(true);
        } else {
            this.deactivating = true;
            while (this.stack.length > 1) this.pop();
            this.deactivating = false;
        }
        this.updateHeader();
        if (!on && this.onDesktop) this.onDesktop();
    }

    waitForTree(action) {
        const s = this.screen('loading', '', 'dpd.loading');
        s.el.setAttribute('role', 'status');
        this.push(s);
        this.treeReady.then(() => {
            if (this.current() !== s) return;
            this.pop();
            action();
        }, () => {
            if (this.current() !== s) return;
            s.el.setAttribute('role', 'alert');
            s.el.textContent = t('tree.load-failed');
        });
        return true;
    }

    screen(type, title = '', key = '') {
        const el = create('section', { class: `mobile-screen mobile-${type}` });
        if (!['reading', 'scan', 'home', 'menu'].includes(type) && (title || key)) {
            const heading = create('h2', { class: 'mobile-screen-title' });
            if (key) {
                heading.setAttribute('data-i18n', key);
                heading.textContent = t(key);
            } else if (type === 'tree' || type === 'card') heading.appendChild(PT(title));
            else heading.textContent = title;
            el.appendChild(heading);
        }
        return { type, title, key, el };
    }

    push(screen, remember = true) {
        const current = this.current();
        this.savePosition(); // while the text can still be measured
        if (current) current.el.hidden = true;
        this.stack.push(screen);
        this.body.appendChild(screen.el);
        if (remember && this.active && history.state?.mobileSession !== this.session) this.rememberBackButton();
        this.updateHeader();
        return screen;
    }
    pop() {
        if (this.stack.length < 2) return;
        this.savePosition();
        const screen = this.stack.pop();
        screen.cleanup?.();
        screen.el.remove();
        if (!this.deactivating && screen.type === 'reading' && !this.stack.some(item => item.type === 'reading')) {
            const url = new URL(location.href);
            if (url.searchParams.has('a')) {
                url.searchParams.delete('a');
                if (history.replaceState) history.replaceState(history.state, '', url.href);
            }
        }
        this.current().el.hidden = false;
        if (this.stack.length === 1) this.updateContinue();
        this.updateHeader();
    }
    back() {
        if (this.stack.length < 2) return;
        if (history.state?.mobileSession === this.session) history.back();
        else this.pop();
    }
    rememberBackButton() {
        if (history.pushState) history.pushState(Object.assign({}, history.state, { mobileSession: this.session }), '', location.href);
    }
    current() { return this.stack[this.stack.length - 1]; }
    reset() {
        while (this.stack.length > 1) this.pop();
    }
    updateHeader() {
        const screen = this.current();
        if (!screen) return;
        this.backButton.hidden = this.stack.length < 2;
        this.gotoButton.hidden = screen.type === 'goto';
        this.header.setAttribute('aria-label', screen.key ? t(screen.key) : screen.title || t('nav.title'));
        this.toolbar.hidden = screen.type !== 'reading';
        if (screen.type === 'reading') {
            const fd = this.currentDisplay(screen);
            const commentary = fd?.collection.relatedText('a');
            const own = fd && fd.collection.collObj.n.find(([, , id]) => id === fd.fileId);
            const commentaryActive = !!own && own[0].startsWith('a');
            this.commentaryKind = commentaryActive ? 't' : 'a';
            const labelKey = commentaryActive ? 'tree.subcommentary' : 'tree.commentary';
            if (this.commentaryButton.getAttribute('data-i18n') != labelKey) {
                this.commentaryButton.setAttribute('data-i18n', labelKey);
                this.commentaryButton.textContent = t(labelKey);
            }
            this.commentaryButton.disabled = commentaryActive ? false : !commentary;
            this.translationButton.setAttribute('aria-pressed', qs('#translation-toggle').getAttribute('aria-pressed') || 'false');
            this.subNumbersButton.setAttribute('aria-pressed', qs('#subnum-toggle').getAttribute('aria-pressed') || 'false');
        }
    }

    row(label, action, isPali = false) {
        const b = button('', action, 'mobile-row');
        if (isPali) b.appendChild(PT(label));
        else b.appendChild(create('span', {}, label));
        b.appendChild(create('span', { class: 'mobile-chevron', 'aria-hidden': 'true' }, '›'));
        return b;
    }
    menuRows(screen, fromMenu = false) {
        const add = (key, fn, cls = '') => {
            const row = this.row(t(key), () => { if (fromMenu) this.reset(); fn(); });
            row.firstChild.setAttribute('data-i18n', key);
            if (cls) row.classList.add(cls);
            screen.el.appendChild(row);
        };
        // going to a reference first and in bold: the quickest way to a text
        add('tree.goto', () => this.openGoto(), 'mobile-row-main');
        add('tree.pali-canon', () => this.openCollection(['m'], 'tree.pali-canon'));
        add('tree.commentary', () => this.openCollection(['a'], 'tree.commentary'));
        add('tree.subcommentary', () => this.openCollection(['t', 'ta'], 'tree.subcommentary'));
        add('tree.other', () => this.openCollection(['e'], 'tree.other'));
        add('search.placeholder', () => this.openSearch());
        add('dpd.dictionaries', () => this.openDictionary());
        add('mobile.history', () => this.openHistory());
        add('mobile.settings', () => this.openSettings());
    }
    home() {
        const s = this.screen('home');
        append(s.el,
            create('img', { src: './images/logo-home.png', alt: '', width: 186, height: 240 }),
            create('span', { class: 'home-title', 'data-i18n': 'nav.title' }, t('nav.title')));
        this.updateContinue(s);
        return s;
    }
    // under the logo, the text read last, opened at the place reached; nothing for a first visit
    updateContinue(home = this.stack[0]) {
        const old = qs('.mobile-continue', home.el);
        if (old) old.remove();
        const item = (this.tree.dataReady ? this.readHistory() : this.storedHistory())[0];
        home.el.classList.toggle('can-continue', !!item);
        if (!item) return;
        const b = button('', () => this.openView(item), 'mobile-continue');
        append(b, create('span', { class: 'mobile-continue-label', 'data-i18n': 'mobile.continue' }, t('mobile.continue')),
            create('span', { class: 'mobile-continue-title' }, PT(item.title)));
        home.el.appendChild(b);
    }
    openMenu() {
        if (this.current().type === 'menu') return this.back();
        const s = this.screen('menu', '', 'nav.menu');
        this.menuRows(s, true);
        this.push(s);
    }

    openCollection(attrs, key) {
        if (!this.tree.dataReady) return this.waitForTree(() => this.openCollection(attrs, key));
        this.openTree(attrs[0] === 'e' ? this.tree.treeJson[3].c : this.tree.treeJson, attrs, '', key);
    }
    openTree(nodes, attrs, title = '', key = '') {
        const s = this.screen('tree', title, key);
        nodes.forEach(node => attrs.forEach(attr => {
            if (!node[attr]) return;
            const fileId = node['f' + attr];
            if (node.c) s.el.appendChild(this.row(node[attr], () => this.openTree(node.c, attrs, node[attr]), true));
            else if (fileId) s.el.appendChild(this.row(node[attr], () => this.openTreeFile(fileId, node[attr]), true));
        }));
        this.push(s);
    }
    async openTreeFile(fileId, title) {
        if (!titleStorage.branchFiles.has(fileId)) return this.openText(fileId, title, this.tree.getCollection(fileId));
        const s = this.screen('tree', title);
        s.el.appendChild(create('p', { class: 'mobile-message' }, t('dpd.loading')));
        this.push(s);
        try {
            const lines = (await Util.fetchText(fileId)).split(/\r?\n/);
            const entries = await this.tree.getHeadings(fileId, lines);
            if (!document.documentElement.contains(s.el)) return;
            const heading = qs('.mobile-screen-title', s.el);
            s.el.textContent = '';
            if (heading) s.el.appendChild(heading);
            const byParent = new Map(), ids = new Set(entries.map(entry => entry[TSE.id]));
            entries.forEach(entry => {
                const parent = entry[TSE.parents].slice().reverse().find(id => ids.has(id)) || 0;
                if (!byParent.has(parent)) byParent.set(parent, []);
                byParent.get(parent).push(entry);
            });
            const fill = (screen, parent) => {
                (byParent.get(parent) || []).forEach(entry => {
                    const open = () => this.openText(fileId, entry[TSE.name], this.tree.getCollection(fileId), { section: entry[TSE.lineInd] });
                    const sub = byParent.get(entry[TSE.id]);
                    screen.el.appendChild(this.row(entry[TSE.name], () => {
                        if (!sub || !sub.length) return open();
                        const child = this.screen('tree', entry[TSE.name]);
                        child.el.appendChild(this.row(t('mobile.read-text'), open));
                        fill(child, entry[TSE.id]);
                        this.push(child);
                    }, true));
                });
            };
            s.el.appendChild(this.row(t('mobile.read-text'), () => this.openText(fileId, title, this.tree.getCollection(fileId))));
            fill(s, 0);
        } catch (e) {
            console.error('Mobile headings:', e);
            const heading = qs('.mobile-screen-title', s.el);
            s.el.textContent = '';
            if (heading) s.el.appendChild(heading);
            s.el.appendChild(create('p', { class: 'mobile-message', role: 'alert' }, t('tree.headings-failed')));
            s.el.appendChild(this.row(t('mobile.read-text'), () => this.openText(fileId, title, this.tree.getCollection(fileId))));
        }
    }

    openText(fileId, title, collection, highlight = {}, line = 0, nested = false, offset = undefined) {
        if (!this.tree.dataReady) return this.waitForTree(() => this.openText(fileId, title,
            collection || this.tree.getCollection(fileId), highlight, line, nested, offset));
        if (!collection) return false;
        if (!this.sequence) this.sequence = corpusFileSequences(this.tree.treeJson);
        // Another text reached from a text replaces it; Back closes the reader.
        if (this.current().type === 'reading' && !nested) this.pop();
        const s = this.screen('reading', title);
        s.el.classList.add('tab-contents');
        s.scroll = create('div', { class: 'mobile-reader-scroll', tabindex: '0' });
        s.el.appendChild(s.scroll);
        s.displays = [];
        s.segments = [];
        s.next = fileId;
        s.cleanup = () => { s.cancelled = true; s.displays.forEach(fd => fd.dispose()); };
        this.push(s);
        s.view = { fileId, title, highlight };
        this.remember(Object.assign({ line, offset }, s.view));
        this.bindWordPress(s);
        s.scroll.addEventListener('scroll', () => {
            clearTimeout(s.saveTimer);
            s.saveTimer = setTimeout(() => this.savePosition(s), SAVE_POSITION_MS);
            this.restoreNearby(s);
            this.trimReading(s);
            const current = this.currentDisplay(s);
            if (current && s.lastReadFile !== current.fileId) {
                s.lastReadFile = current.fileId;
                if (this.current() === s) this.updateHeader();
            }
            this.maybeContinue(s);
        }, { passive: true });
        this.addFile(s, fileId, title, highlight, line, offset);
        return true;
    }
    // keeps the place reached in the text on the screen, as the first of the history: that of the
    // text opened, or of the one after it that the reading has come to. Hidden or still loading, a
    // text has no place to keep.
    savePosition(s = this.current()) {
        if (!s || s.type !== 'reading' || s.cancelled) return;
        const fd = this.currentDisplay(s);
        if (!fd || !fd.loaded) return;
        const { line, offset } = fd.readingPosition();
        if (!line) return;
        const { fileId } = fd;
        const title = fileId !== s.view.fileId && this.tree.getCollection(fileId).n.find(entry => entry[2] === fileId)?.[1];
        if (fileId !== s.view.fileId && !title) return;
        this.remember(Object.assign({}, title ? { fileId, title, highlight: {} } : s.view, { line, offset: Math.round(offset) }));
    }
    async addFile(s, fileId, title, highlight = {}, line = 0, offset = undefined) {
        if (s.loading || s.cancelled) return;
        s.loading = true;
        const root = create('div', { class: 'tab-content active' });
        s.scroll.appendChild(root);
        const fd = new FileDisplay(root, this.tabs, fileId, this.tree.getCollection(fileId), highlight);
        const segment = { fileId, title, root, fd, loading: true };
        s.segments.push(segment);
        if (line) [fd.pendingLine, fd.pendingOffset] = [line, offset];
        s.displays.push(fd);
        await fd.load();
        if (s.cancelled) return;
        if (!fd.loaded) {
            segment.loading = false;
            s.loading = false;
            s.next = null; // the error in the text remains visible; do not skip a missing file
            return;
        }
        await fd.whenBuilt();
        if (s.cancelled) return;
        segment.loading = false;
        if (this.current() === s) this.updateHeader();
        s.next = this.sequence.get(fileId) || null;
        s.loading = false;
        this.trimReading(s);
        this.maybeContinue(s);
    }
    // Keep long reading sessions bounded. A measured spacer retains the position of each distant
    // file; approaching it again reloads the real text in place, so scrolling back still works.
    trimReading(s) {
        if (this.current() !== s || s.displays.length <= MAX_LOADED_FILES) return;
        const viewport = s.scroll.getBoundingClientRect(), margin = s.scroll.clientHeight * 2;
        for (const segment of s.segments) {
            if (s.displays.length <= MAX_LOADED_FILES) break;
            if (!segment.fd || segment.loading) continue;
            const rect = segment.root.getBoundingClientRect();
            if (rect.bottom >= viewport.top - margin && rect.top <= viewport.bottom + margin) continue;
            const height = segment.root.offsetHeight;
            if (!height) continue;
            const placeholder = create('div', { class: 'mobile-file-placeholder', 'aria-hidden': 'true' });
            placeholder.style.height = `${height}px`;
            segment.root.parentNode.replaceChild(placeholder, segment.root);
            segment.fd.dispose();
            s.displays = s.displays.filter(fd => fd !== segment.fd);
            segment.fd = null;
            segment.root = placeholder;
        }
    }
    async restoreNearby(s) {
        if (this.current() !== s || s.restoring || s.cancelled) return;
        const viewport = s.scroll.getBoundingClientRect(), margin = s.scroll.clientHeight * 2;
        const segment = s.segments.find(item => {
            if (item.fd || item.loading) return false;
            const box = item.root.getBoundingClientRect();
            return box.bottom >= viewport.top - margin && box.top <= viewport.bottom + margin;
        });
        if (!segment) return;
        s.restoring = segment.loading = true;
        const placeholder = segment.root;
        const root = create('div', { class: 'tab-content active mobile-file-restoring' });
        s.scroll.appendChild(root);
        const fd = new FileDisplay(root, this.tabs, segment.fileId, this.tree.getCollection(segment.fileId), {});
        segment.fd = fd;
        s.displays.push(fd);
        await fd.load();
        if (fd.loaded) await fd.whenBuilt();
        if (s.cancelled) return;
        if (!fd.loaded) {
            fd.dispose();
            root.remove();
            s.displays = s.displays.filter(item => item !== fd);
            segment.fd = null;
            placeholder.removeAttribute('aria-hidden');
            placeholder.setAttribute('role', 'alert');
            placeholder.textContent = t('text.load-failed', { file: segment.fileId });
            segment.loading = s.restoring = false;
            return;
        }
        const before = placeholder.getBoundingClientRect();
        const priorScroll = s.scroll.scrollTop;
        root.classList.remove('mobile-file-restoring');
        placeholder.parentNode.replaceChild(root, placeholder);
        const change = root.offsetHeight - before.height;
        if (before.bottom <= viewport.top) s.scroll.scrollTop = priorScroll + change;
        else if (before.top < viewport.top && before.height) {
            s.scroll.scrollTop = priorScroll + change * (viewport.top - before.top) / before.height;
        }
        segment.root = root;
        segment.loading = s.restoring = false;
        this.trimReading(s);
        this.restoreNearby(s);
    }
    maybeContinue(s) {
        if (this.current() !== s || s.loading || !s.next || s.cancelled) return;
        const el = s.scroll;
        if (el.scrollHeight - el.scrollTop - el.clientHeight < el.clientHeight * 1.25) {
            const next = s.next;
            s.next = null;
            this.addFile(s, next.id, next.title);
        }
    }
    page(direction) {
        const s = this.current();
        if (!s || s.type !== 'reading') return;
        s.displays.forEach(fd => { fd.userScrolled = true; });
        s.scroll.scrollTop += direction * Math.max(1, s.scroll.clientHeight * 0.85);
        this.maybeContinue(s);
    }
    currentDisplay(screen = this.current()) {
        if (!screen || screen.type !== 'reading') return null;
        const top = screen.scroll.getBoundingClientRect().top;
        const segment = screen.segments.find(item => item.root.getBoundingClientRect().bottom > top);
        return segment && !segment.loading ? segment.fd : null;
    }
    async openCommentary() {
        const reading = this.current(), fd = this.currentDisplay(reading);
        const entry = fd?.collection.relatedText(this.commentaryKind || 'a');
        if (!entry) return;
        const [, title, fileId] = entry;
        try {
            const part = await fd.collection.correspondingPart(fileId, title);
            if (this.current() === reading) this.openText(fileId, part.title, fd.collection.collObj, part.highlight, 0, true);
        } catch (e) { console.error('Mobile commentary:', e); }
    }
    openReadingScan() {
        const fd = this.currentDisplay();
        if (!fd) return;
        // Once this window is shown the reading is hidden, so capture its page first.
        const mark = scanPanel.markBeingRead(fd);
        const s = this.screen('reading-scan', '', 'nav.scan');
        const previous = scanPanel.visible, pinned = scanPanel.pinned;
        scanPanel.setPinned(true);
        const restore = borrow(scanPanel.root, s.el);
        s.cleanup = () => { restore(); scanPanel.setVisible(previous); scanPanel.setPinned(pinned); };
        this.push(s);
        scanPanel.setVisible(true);
        if (mark) scanPanel.showMark(fd, mark, true);
        else scanPanel.message('scan.no-marks');
        requestAnimationFrame(() => scanPanel.viewer.resize());
    }
    changeScript() {
        this.stack.filter(s => s.type === 'reading').forEach(s => s.displays.forEach(fd => fd.changeScript()));
    }
    changeTextFormat() {
        this.stack.filter(s => s.type === 'reading').forEach(s => s.displays.forEach(fd => fd.refresh()));
    }
    reloadApparatus(files) {
        this.stack.filter(s => s.type === 'reading').forEach(s => s.displays.forEach(fd => {
            if (files.includes(fd.fileId)) fd.reloadApparatus();
        }));
    }

    bindWordPress(screen) {
        const area = screen.scroll;
        let timer, start, fired = false, lastTouch = 0;
        const clear = () => { clearTimeout(timer); timer = null; };
        area.addEventListener('touchstart', e => {
            const word = e.target.closest('w, .collated-gap');
            if (!word || e.touches.length !== 1) return;
            lastTouch = Date.now(); fired = false;
            start = { x: e.touches[0].clientX, y: e.touches[0].clientY, word };
            clear();
            timer = setTimeout(() => { fired = true; this.openCard(word, screen); }, PRESS_MS);
        }, { passive: true });
        area.addEventListener('touchmove', e => {
            if (!start || !e.touches.length) return;
            if (Math.abs(e.touches[0].clientX - start.x) > 10 || Math.abs(e.touches[0].clientY - start.y) > 10) { clear(); start = null; }
        }, { passive: true });
        area.addEventListener('touchcancel', () => { clear(); start = null; }, { passive: true });
        area.addEventListener('touchend', () => {
            clear();
            if (start && !fired && start.word.classList.contains('collated')) this.openCard(start.word, screen);
            start = null;
        }, { passive: true });
        area.addEventListener('contextmenu', e => {
            if (e.target.closest('w, .collated-gap') && fired) e.preventDefault();
        });
        area.addEventListener('click', e => {
            if (Date.now() - lastTouch < 1000) return;
            if (fired) { fired = false; return; }
            const word = e.target.closest('w.collated, .collated-gap');
            if (word) this.openCard(word, screen);
        });
        area.addEventListener('mousedown', e => {
            if (Date.now() - lastTouch < 1000 || e.button !== 0) return;
            const word = e.target.closest('w');
            if (!word) return;
            start = { x: e.clientX, y: e.clientY, word };
            fired = false;
            clear();
            timer = setTimeout(() => { fired = true; this.openCard(word, screen); }, PRESS_MS);
        });
        area.addEventListener('mousemove', e => {
            if (start && (Math.abs(e.clientX - start.x) > 10 || Math.abs(e.clientY - start.y) > 10)) { clear(); start = null; }
        });
        area.addEventListener('mouseup', () => { clear(); start = null; });
        area.addEventListener('mouseleave', () => { clear(); start = null; });
    }
    async openCard(word, screen) {
        const entries = apparatusData.get(word) || [];
        const display = screen.displays.find(fd => fd.root.contains(word));
        if (!display) return;
        const request = this.cardRequest = {};
        let cardScreen = null;
        if (entries.length) cardScreen = this.showCard(word, display, entries);
        let card = null;
        try { card = await grammarCard.cardFor(word, true); }
        catch (e) { console.error('Mobile grammar card:', e); }
        if (this.cardRequest !== request || !document.documentElement.contains(word)) return;
        if (cardScreen) {
            if (card && this.stack.includes(cardScreen)) cardScreen.details.appendChild(card);
            return;
        }
        if (this.current() !== screen) return;
        if (!card) {
            this.status.textContent = t('mobile.no-card');
            clearTimeout(this.statusTimer);
            this.statusTimer = setTimeout(() => { this.status.textContent = ''; }, 2200);
            return;
        }
        this.showCard(word, display, entries, card);
    }
    showCard(word, display, entries, card = null) {
        const s = this.screen('card', word.textContent);
        const details = create('div', { class: 'mobile-card-details' });
        s.details = details;
        if (card) details.appendChild(card);
        s.el.appendChild(details);
        if (entries.length) {
            const { heads, variants } = apparatusPopup.buildSections(entries, display.script, display.fileId);
            variants.querySelectorAll('.ap-scan').forEach(sigla => {
                sigla.setAttribute('role', 'button');
                sigla.setAttribute('tabindex', '0');
                sigla.setAttribute('aria-label', sigla.getAttribute('title') || t('mobile.scan'));
            });
            variants.addEventListener('click', e => {
                const sigla = e.target.closest('.ap-scan');
                if (sigla) this.openScan(sigla, s, word);
            });
            variants.addEventListener('keydown', e => {
                const sigla = e.target.closest('.ap-scan');
                if (sigla && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); this.openScan(sigla, s, word); }
            });
            s.el.appendChild(heads);   // the lemma, which the rows no longer give
            s.el.appendChild(variants);
        }
        this.push(s);
        return s;
    }
    openScan(sigla, card, word) {
        const s = this.screen('scan', '', 'mobile.scan');
        const modes = editionScan.modes, buttons = [editionScan.textButton, editionScan.scanButton];
        const syncTabs = () => buttons.forEach(button => button.setAttribute('aria-selected', button.getAttribute('aria-pressed')));
        s.cleanup = () => {
            buttons.forEach(button => {
                button.removeEventListener('click', syncTabs);
                button.removeAttribute('role');
                button.removeAttribute('aria-selected');
                button.disabled = false;
            });
            modes.removeAttribute('role');
            modes.style.display = '';
            editionScan.scanButton.style.display = '';
            editionScan.close(true);
            restore();
        };
        this.push(s);
        const restore = borrow(editionScan.root, s.el);
        editionScan.open(sigla, card.el, word);
        modes.style.display = '';
        modes.setAttribute('role', 'tablist');
        buttons.forEach(button => { button.setAttribute('role', 'tab'); button.addEventListener('click', syncTabs); });
        editionScan.scanButton.style.display = '';
        editionScan.scanButton.disabled = !editionScan.scanUrl;
        editionScan.textButton.disabled = !editionScan.textUrl;
        syncTabs();
        requestAnimationFrame(() => editionScan.viewer.resize());
    }

    storedHistory() {
        try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]'); }
        catch (e) { return []; }
    }
    readHistory() {
        return this.storedHistory().filter(item => this.tree.getCollection(item.fileId));
    }
    // a text of the history, at the place reached in it
    openView(item) {
        return this.openText(item.fileId, item.title, this.tree.dataReady ? this.tree.getCollection(item.fileId) : null,
            item.highlight || {}, item.line, false, item.offset);
    }
    remember(view) {
        const list = this.readHistory().filter(item => item.fileId !== view.fileId || JSON.stringify(item.highlight || {}) !== JSON.stringify(view.highlight || {}));
        list.unshift(view);
        try { localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, MAX_HISTORY))); } catch (e) { /* optional */ }
    }
    openHistory() {
        if (!this.tree.dataReady) return this.waitForTree(() => this.openHistory());
        const s = this.screen('history', '', 'mobile.history');
        const items = this.readHistory();
        if (!items.length) s.el.appendChild(create('p', { class: 'mobile-message' }, t('mobile.history-empty')));
        items.forEach(item => s.el.appendChild(this.row(item.title, () => this.openView(item), true)));
        this.push(s);
    }
    openSearch() {
        if (!this.tree.dataReady) return this.waitForTree(() => this.openSearch());
        const s = this.screen('search', '', 'search.placeholder');
        const pane = qs('#side-pane-search');
        const restore = borrow(pane, s.el);
        pane.style.display = 'block';
        s.cleanup = restore;
        this.push(s);
    }
    // the box of the tree tab that goes to a text by its reference (tree-goto.js), on a screen of its
    // own; the text it opens comes above it, so that Back returns to the box
    openGoto() {
        // the box is open below the text it opened: back to it, not a second one
        if (this.stack.some(item => item.type === 'goto')) {
            while (this.current().type !== 'goto') this.pop();
        } else {
            const s = this.screen('goto', '', 'tree.goto');
            s.cleanup = borrow(qs('#goto-form'), s.el);
            this.push(s);
        }
        // ready to type: focused within the touch, so that the phone opens its keyboard
        const input = qs('#goto-query');
        input.focus();
        input.select();
    }
    showResults(content, title, activate) {
        const old = this.stack.find(s => s.type === 'results');
        if (old) return true;
        if (!activate) return false;
        const s = this.screen('results', title);
        s.el.classList.add('mobile-results-scroll');
        s.el.appendChild(content);
        s.cleanup = () => content.remove();
        this.push(s);
        return true;
    }
    openDictionary() {
        const s = this.screen('dictionary', '', 'dpd.dictionaries');
        const select = create('select', { 'aria-label': t('dpd.dictionaries'), class: 'mobile-dictionary-select' });
        // the tabs of the panel, by the names of its tabs; the active dictionary is always an option,
        // also when it is not one of the tabs (a Sanskrit word in the MW)
        const fill = () => {
            empty(select);
            const keys = dpdPanel.tabKeys();
            if (!keys.includes(dpdPanel.dict)) keys.push(dpdPanel.dict);
            keys.forEach(key => {
                const tab = qs(`.dpd-tab[dict=${key}]`, dpdPanel.root);
                const label = tab ? tab.textContent : qs('.dpd-title-short', dpdPanel.root).textContent;
                select.appendChild(create('option', { value: key }, label));
            });
            select.value = dpdPanel.dict;
        };
        fill();
        document.addEventListener('dpd-tabs-change', fill);
        select.addEventListener('change', () => {
            dpdPanel.setDictionary(select.value);
            select.value = dpdPanel.dict;   // shows the tab that really stayed active
        });
        s.el.appendChild(select);
        const restore = borrow(dpdPanel.root, s.el);
        s.cleanup = () => { document.removeEventListener('dpd-tabs-change', fill); restore(); };
        this.push(s);
    }
    openSettings() {
        const s = this.screen('settings', '', 'mobile.settings');
        const language = create('label', { class: 'mobile-language' }, create('span', { 'data-i18n': 'nav.language-menu-title' }, t('nav.language-menu-title')));
        const select = create('select', { 'aria-label': t('nav.language-menu-title'), 'data-i18n-label': 'nav.language-menu-title' });
        select.appendChild(create('option', { value: 'auto', 'data-i18n': 'mobile.automatic' }, t('mobile.automatic')));
        uiLanguageList().forEach(([code, name]) => select.appendChild(create('option', { value: code }, name)));
        try { select.value = localStorage.getItem('uiLanguage') || 'auto'; } catch (e) { select.value = 'auto'; }
        select.addEventListener('change', () => select.value === 'auto' ? setUiLanguageAuto() : setUiLanguage(select.value));
        language.appendChild(select);
        s.el.appendChild(language);
        const restore = borrow(qs('#options-dialog .options-content'), s.el);
        s.cleanup = restore;
        this.push(s);
    }
}
