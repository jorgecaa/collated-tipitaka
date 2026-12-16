"use strict";

// Side panel with the scans of the Myanmar Sixth Council edition.
// Shows one page at a time: only the printed area (blank margins cropped), at full width.
// Follows the reading: when the text scrolls, it moves to the page of the last M mark that
// has passed the top edge. Scrolling inside the panel never changes the page (it only moves
// around a zoomed image); the page changes with the buttons, the ¶ of an M mark, or the text.
// Data: GET /scan-ref (Go server) and images at /scans/<folder>/<0000>.png

import { appSettings } from './settings.js';
import { t, UT, serverMessage } from './i18n.js';
import { rightsLink, vManager } from './util.js';
import { ScanViewer, scanButton } from './scan-viewer.js';
import { pageFraction } from './scan-anchor.js';
import { qs, fromHtml, create, insertBefore, slide, toggle } from './dom.js';
import { pageDividers, dividerMarks } from './note-tag.js';
import { keepReadingThrough, jumpReading } from './reading-anchor.js';
import { fitPanels } from './reading-width.js';
import { bookOf } from './tree-book.js';
import { TextProcessor } from './pali-script.js';

const READING_MARGIN = 8;   // px below the top edge of the text that count as "read"
// the M marks a line div holds: for a title, first those of the pages whose divider it holds
// (PageTag.addPageDivider puts it there when the page begins with that title), in order
const marksOfLine = line => {
    const own = Array.prototype.slice.call(line.querySelectorAll('pb[M]'));
    if (!line.hasAttribute('tt')) return own;
    const above = Array.prototype.filter.call(line.children, el => el.classList.contains('page-divider'))
        .map(divider => dividerMarks.get(divider)).filter(Boolean);
    return above.concat(own);
};
const FOLLOW_INTERVAL = 100; // ms: while the text scrolls, the page being read is looked for at most this often
// a touch screen: a tap opens the scan menu; the mouse events that follow it do not count as hover
let lastTouch = 0;
document.addEventListener('touchstart', () => { lastTouch = Date.now(); }, true);

class ScanPanel {
    constructor() {
        this.cache = new Map();   // "file|m|i" → /scan-ref response
        this.volume = null;       // {folder, lastPage, missing: Set, zones: Promise}
        this.page = null;         // page shown
        this.textPage = null;     // "folder|page" matching the current reading position
        this.pending = null;
        this.range = null;        // {fd, start, end} dividers bounding the page being followed
        this.pageText = null;     // the text (FileDisplay) whose page is shown
        this.pinned = false;      // the pin: the page stays, the text no longer moves it
        this.returnTo = null;     // restores the split when a scan opened from a related text closes
    }

    init() {
        this.root = fromHtml(`<div id="scan-panel">
            <div class="scan-view"></div>
            <div class="scan-msg"></div>
            <div class="scan-menu">
                <div class="scan-menu-body" id="scan-menu-body" style="display: none">
                    <div class="scan-ref"></div>
                    <div class="scan-tools"></div>
                    <div class="scan-rights"></div>
                </div>
            </div>
        </div>`);
        qs('.scan-rights', this.root).appendChild(rightsLink());
        this.initMenu();
        qs('#text-view-area .tab-contents').appendChild(this.root);
        const tools = qs('.scan-tools', this.root);
        const tool = (icon, key, className, action) => {
            const button = scanButton(icon, key);
            button.classList.add(className);
            tools.appendChild(button);
            button.addEventListener('click', action);
        };
        tool('icon-chevron-up', 'scan.previous-page', 'scan-prev', () => this.goRelative(-1));
        tool('icon-chevron-down', 'scan.next-page', 'scan-next', () => this.goRelative(+1));
        // the pin, as in the popups: the page stays while the text is read elsewhere
        tool('icon-pin', 'scan.pin', 'scan-pin', () => this.setPinned(!this.pinned));
        this.setPinned(false);
        // the close button stays at the top-right corner, out of the folding menu
        const close = scanButton('icon-x', 'scan.close');
        close.classList.add('scan-close');
        this.root.appendChild(close);
        close.addEventListener('click', () => this.setVisible(false));
        this.view = qs('.scan-view', this.root);
        this.viewer = new ScanViewer(this.view, {
            fit: 'width',
            onResize: () => { if (this.lastText) this.onTextScroll(this.lastText); },
        });
        // the image tools go in the menu too: the page has the whole panel
        insertBefore(qs('.scan-image-tools', this.root), qs('.scan-rights', this.root));
        // the interface language changed without a reload: the message and the label, in the new one
        // (the fixed texts are re-translated by translateStatic, the panel is in the document)
        document.addEventListener('ui-language-change', () => {
            if (this.msg) this.message(this.msg.key, this.msg.params, this.msg.keep);
            if (this.volume && this.page) this.showLabel(this.page, this.labelNote);
        });

        qs('#scan-toggle').addEventListener('click', () => {
            const opening = !this.visible;
            // a text beside another (a commentary): the one beside opens in a tab of its own, with its scan
            if (this.beside && this.openBeside?.()) return;
            if (opening) vManager.showPane('text'); // the panel lives in the text view
            this.setVisible(opening);
            // opened, it starts aligned: as a click on the page divider being read (once the
            // dividers, shown only with the panel, are laid out)
            if (opening) requestAnimationFrame(() => this.alignToPage());
        });
        this.setVisible(!!appSettings.get('scanPanel'));
    }

    // The scan takes the whole panel, so that it is read side by side with the text (Jorge,
    // 2026-12-14): its name, the buttons and the rights are in a menu that unfolds downwards over it
    // from a small handle at the top edge, on hover over the handle or a click on it (a tap, a key),
    // and folds when the pointer leaves the menu, with the handle, Escape or a press outside it
    initMenu() {
        this.menu = qs('.scan-menu', this.root);
        this.menuHandle = create('button', { type: 'button', class: 'scan-menu-handle', title: t('scan.menu'), 'aria-label': t('scan.menu'),
            'data-i18n-title': 'scan.menu', 'data-i18n-label': 'scan.menu', 'aria-expanded': 'false', 'aria-controls': 'scan-menu-body' },
            create('i', { class: 'icon icon-chevron-down', 'aria-hidden': 'true' }));
        this.menu.appendChild(this.menuHandle);
        const body = qs('.scan-menu-body', this.menu);
        this.menuHandle.addEventListener('click', () => this.setMenu(!this.menuOpen));
        const hover = () => Date.now() - lastTouch > 1000;
        const keepOpen = () => clearTimeout(this.menuLeaveTimer);
        const leave = () => {
            if (!hover()) return;
            clearTimeout(this.menuLeaveTimer);
            this.menuLeaveTimer = setTimeout(() => this.setMenu(false), 250);
        };
        this.menuHandle.addEventListener('mouseenter', () => {
            if (!hover()) return;
            keepOpen();
            this.setMenu(true);
        });
        [this.menuHandle, body].forEach(el => {
            el.addEventListener('mouseenter', keepOpen);
            el.addEventListener('mouseleave', leave);
        });
        document.addEventListener('mousedown', e => { if (this.menuOpen && !this.menu.contains(e.target)) this.setMenu(false); });
        document.addEventListener('keydown', e => {
            if (e.key !== 'Escape' || !this.menuOpen) return;
            const inside = this.menu.contains(document.activeElement);
            this.setMenu(false);
            if (inside) this.menuHandle.focus();
        });
    }
    setMenu(open, duration = 200) {
        if (!!this.menuOpen === open) return;
        this.menuOpen = open;
        if (!open) clearTimeout(this.menuLeaveTimer);
        this.menu.classList.toggle('open', open);
        this.menuHandle.setAttribute('aria-expanded', String(open));
        slide(qs('.scan-menu-body', this.menu), open, { duration });
    }

    // pinned: the page shown stays, whatever the text shows; unpinned, it follows the text again
    setPinned(pinned) {
        this.pinned = pinned;
        const pin = qs('.scan-pin', this.root);
        pin.setAttribute('aria-pressed', String(pinned));
        pin.classList.toggle('pf-pinned', pinned);
        if (!pinned && this.visible && this.lastText) this.onTextScroll(this.lastText);
    }

    // blocked while a commentary or subcommentary is open beside the text (beside), or while the
    // search results are the tab shown: the Myanmar scans follow the one text being read, and there
    // two texts are, or none; the panel closes, and opens again when the block ends. Beside, the
    // button stays enabled: it opens the text beside in a tab of its own with its scan (openBeside)
    setBlocked(blocked, beside = false) {
        this.beside = blocked && beside;
        qs('#scan-toggle').disabled = blocked && !beside;
        if (blocked === !!this.blocked) return;
        this.blocked = blocked;
        if (blocked) {
            this.reopen = this.visible;
            if (this.visible) this.setVisible(false);
        } else if (this.reopen) {
            this.reopen = false;
            this.setVisible(true);
        }
    }

    setVisible(v) {
        this.visible = v;
        if (!v) this.setMenu(false, 0);
        appSettings.set('scanPanel', v);
        // beside the text, or under it when the text would be too narrow; the line being read stays
        keepReadingThrough(() => {
            toggle(this.root, v);
            this.root.parentNode.classList.toggle('with-scan', !!v);
            // opened, the tree folds away (Jorge, 2026-12-12) and comes back when it closes
            fitPanels(!!v, !!v);
        });
        qs('#scan-toggle').classList.toggle('active', !!v);
        qs('#scan-toggle').setAttribute('aria-pressed', String(!!v));
        if (v) {
            this.viewer.resize();
            if (this.lastText) this.onTextScroll(this.lastText);
        } else {
            this.viewer.stopDrag();
            const restore = this.returnTo;
            this.returnTo = null;
            if (restore) restore();
        }
    }

    // ---------- from the text ----------

    // Called by FileDisplay when the text scrolls, loads, re-renders or a title opens/closes.
    // Looking for it reads the position of many lines and marks, so while the text scrolls it is
    // done at most every FOLLOW_INTERVAL ms, the last time after the scroll ends (a throttle with
    // a trailing call), in an animation frame.
    onTextScroll(fd) {
        if (!document.documentElement.contains(fd.root) || !fd.root.getClientRects().length) return;
        this.lastText = fd;
        if (!this.visible) return;
        if (this.pending) return;
        const wait = Math.max(0, (this.lastFollow || 0) + FOLLOW_INTERVAL - Date.now());
        this.pending = setTimeout(() => requestAnimationFrame(() => this.follow()), wait);
    }

    follow() {
        this.pending = null;
        this.lastFollow = Date.now();
        const fd = this.lastText;
        if (!this.visible || !fd || this.pinned) return;
        // in the same text, the page shown stays under a message (the reader is only passing
        // through its index or a part without marks); another text's page does not
        const keep = fd === this.pageText;
        if (!this.isSuttaOpen(fd)) { // index view: scans load only once a sutta is open
            this.message('scan.open-sutta', {}, keep);
            return;
        }
        const mark = this.markBeingRead(fd);
        if (mark && this.heldMark && mark.i === this.heldMark.i) return; // still at a clicked mark: keep its page
        this.heldMark = null;
        if (mark) this.showMark(fd, mark, false);
        else this.message('scan.no-marks', {}, keep);
    }

    // Page dividers next to M marks show the Myanmar page. A few M marks in the VRI texts
    // are misprinted (scans/vri_errata.json: file → mark position → correct page); fix those.
    // spans: the lines just built, an array of elements (FileDisplay.finishLines)
    async fixDividers(fd, spans) {
        if (!this.errata) this.errata = (window.tipitakaStartup && window.tipitakaStartup.errata) || fetch('/scans/vri_errata.json').then(r => r.ok ? r.json() : {}).catch(() => ({}));
        const fixes = (await this.errata)[fd.fileId];
        if (!fixes) return;
        spans.forEach(span => Array.prototype.forEach.call(span.querySelectorAll('pb[M]'), pb => {
            const page = fixes[fd.pageMarkOf(pb).i];
            const divider = pageDividers.get(pb);
            if (page !== undefined && divider) divider.textContent = page;
        }));
    }

    // Is any sutta text visible? The index only shows the titles ([tt] lines) and the book
    // header (the lines before the first chapter); the body is collapsed.
    isSuttaOpen(fd) {
        const lines = fd.root.children;
        let first = 0; // the first chapter: the lines before it are the header
        while (first < lines.length && !(lines[first].hasAttribute('line-ind') && lines[first].classList.contains('cha'))) first++;
        if (first == lines.length) first = 0; // no chapter: no header
        for (let i = first; i < lines.length; i++) {
            const d = lines[i]; // text lines only (not the A/T buttons)
            if (d.hasAttribute('line-ind') && !d.hasAttribute('tt') && d.getClientRects().length > 0) return true;
        }
        return false;
    }

    // The last M mark before the reading point (top edge of the text), as {m, i, f, start, end}.
    // Marks inside collapsed sections have no position: they count if they come before the first
    // div visible on screen; those of the lines whose text is not built yet are known from the
    // text (FileDisplay.pageMarkBefore).
    markBeingRead(fd) {
        if (!fd.pageMarkCount()) return null;
        const limit = fd.scrollRoot.getBoundingClientRect().top + READING_MARGIN;
        const children = fd.root.children;
        let top = 0;
        while (top < children.length && !(children[top].nodeName == 'DIV' && children[top].getClientRects().length
            && children[top].getBoundingClientRect().bottom > limit)) top++;
        const topLine = children[top];
        // every mark in the lines before the first visible div counts: the last of them
        let current = topLine && topLine.hasAttribute('line-ind') ? fd.pageMarkBefore(Number(topLine.getAttribute('line-ind')) - 1) : null;
        let start = null, end = null;
        // then the marks on screen above the reading point, from that div on (all of them when no
        // line is below the reading point)
        let k = topLine ? top : 0;
        for (; k < children.length; k++) {
            const line = children[k];
            // a text line below the reading point: so are all the ones after it (not the A/T buttons,
            // which stay at the top)
            if (topLine && line.hasAttribute('line-ind') && line.getClientRects().length && line.getBoundingClientRect().top > limit) break;
            const marks = marksOfLine(line);
            for (let j = 0; j < marks.length; j++) {
                // a page starts at its divider (one word before the mark, or before the titles
                // printed at its top), when there is one
                const divider = pageDividers.get(marks[j]), el = divider || marks[j];
                if (!el.getClientRects().length) continue; // collapsed, after the first visible div
                // a mark whose divider is in the titles above its line was counted with them
                if (current && fd.pageMarkOf(marks[j]).i <= current.i) continue;
                if (el.getBoundingClientRect().top > limit) {
                    const mark = current || fd.pageMarkAt(0);
                    if (current && fd.pageMarkOf(marks[j]).i === mark.i + 1) end = el;
                    return this.withAnchor(fd, mark, limit, start, end, top, !!current);
                }
                current = fd.pageMarkOf(marks[j]);
                start = el;
            }
        }
        const mark = current || fd.pageMarkAt(0);
        if (current && mark.i + 1 < fd.pageMarkCount()) end = this.findMarkElement(fd, k, +1, mark.i + 1);
        return this.withAnchor(fd, mark, limit, start, end, top, !!current);
    }

    findMarkElement(fd, from, step, target) {
        const children = fd.root.children;
        for (let k = from; k >= 0 && k < children.length; k += step) {
            const marks = children[k].querySelectorAll('pb[M]');
            for (let j = step > 0 ? 0 : marks.length - 1; j >= 0 && j < marks.length; j += step) {
                const pb = marks[j], el = pageDividers.get(pb) || pb;
                if (!el.getClientRects().length) continue;
                const i = fd.pageMarkOf(pb).i;
                if (i === target) return el;
                if (step > 0 ? i > target : i < target) return null;
            }
        }
        return null;
    }

    withAnchor(fd, mark, limit, start, end, top, hasCurrent) {
        if (hasCurrent && !start && top > 0) start = this.findMarkElement(fd, top - 1, -1, mark.i);
        const f = start && end ? pageFraction(limit, start.getBoundingClientRect().top, end.getBoundingClientRect().top) : null;
        return { m: mark.m, i: mark.i, f, start, end };
    }

    // Clicking the ¶ of an M mark: opens the panel at that page.
    openAtMark(fd, pb) {
        if (this.blocked) return;
        if (!this.visible) this.setVisible(true);
        this.lastText = fd;
        // Opening the panel narrows the text and fires a scroll; keep the clicked page until
        // the reading moves to another mark.
        this.heldMark = this.markBeingRead(fd);
        this.range = null;
        this.showMark(fd, fd.pageMarkOf(pb), true, 0);
    }

    // On opening: the divider of the page being read goes to the top of the text and the scan
    // shows that page from its top, as a click on the divider does. Only backwards, to the start
    // of the page the reading is in: before the first mark, or when that page's divider is not
    // laid out (a collapsed section), the panel follows the reading as usual.
    alignToPage() {
        const fd = this.lastText;
        if (!this.visible || this.blocked || !fd || !document.documentElement.contains(fd.root) || !this.isSuttaOpen(fd)) return;
        const mark = this.markBeingRead(fd);
        if (!mark) return;
        const el = mark.start || this.findMarkElement(fd, fd.root.children.length - 1, -1, mark.i);
        if (!el || el.getBoundingClientRect().top > fd.scrollRoot.getBoundingClientRect().top + READING_MARGIN) return;
        const pb = el.nodeName == 'PB' ? el : dividerMarks.get(el);
        if (pb) this.scrollToDivider(fd, el, pb);
    }

    // Clicking a page divider bar: scroll it to the top of the text pane so the scan aligns
    // automatically with the start of that page.
    scrollToDivider(fd, divider, pb) {
        if (this.blocked || !pb) return;
        if (!this.visible) this.setVisible(true);
        this.lastText = fd;
        fd.userScrolled = true; // stop any pending initial placement (scrollToDiv) from overriding the jump
        const scrollRoot = fd.scrollRoot;
        scrollRoot.scrollTop += divider.getBoundingClientRect().top - scrollRoot.getBoundingClientRect().top;
        jumpReading(scrollRoot); // the jump wins over the reading anchor kept when the panel opened
        const aligned = divider.getBoundingClientRect().top <= scrollRoot.getBoundingClientRect().top + READING_MARGIN;
        if (aligned) {
            this.heldMark = null;
            this.viewer.moved = false;
            const mark = this.markBeingRead(fd);
            if (mark) {
                if (!this.volume || `${this.volume.folder}|${this.page}` !== this.textPage) this.textPage = null;
                this.showMark(fd, mark, false, 0);
            }
        } else {
            // Near the end of the file the divider cannot reach the top: open and hold its page.
            this.heldMark = this.markBeingRead(fd);
            this.range = null;
            this.showMark(fd, fd.pageMarkOf(pb), true, 0);
        }
    }

    // mark: {m, i, f?, start?, end?}
    async showMark(fd, mark, force, anchor) {
        const { m, i } = mark;
        const seq = this.markSeq = (this.markSeq || 0) + 1;
        let r;
        try {
            r = await this.query(fd.fileId, m, i);
        } catch (e) {
            if (seq == this.markSeq) this.message(e.message, e.params, fd === this.pageText);
            return;
        }
        if (seq != this.markSeq) return; // a later request has been made: its page wins
        this.pageText = fd;
        const key = `${r.folder}|${r.page}`;
        if (!force && key == this.textPage) { // same page: keep it at its top, without scrolling with the text
            this.message('');
            return;
        }
        this.textPage = key;
        this.range = !force && mark.start && mark.end ? { fd, start: mark.start, end: mark.end } : null;
        // a newly shown page starts at its top: the scan is read from the top
        this.goTo(r, r.page, undefined, anchor !== undefined ? anchor : 0);
    }

    async query(file, m, i) {
        const k = `${file}|${m}|${i}`;
        if (this.cache.has(k)) return this.cache.get(k);
        const base = `/scan-ref?file=${encodeURIComponent(file)}&m=${encodeURIComponent(m)}`;
        const unreachable = () => Object.assign(new Error('scan.query-failed'), { params: { reason: serverMessage(null) } });
        let resp = await fetch(`${base}&i=${i}`).catch(() => { throw unreachable(); });
        if (resp.status == 400) resp = await fetch(base).catch(() => { throw unreachable(); }); // position does not match the index: query by mark only
        const r = await resp.json().catch(() => null); // no answer when the server is down
        if (!resp.ok || !r) {
            const err = new Error(resp.status == 404 ? 'scan.not-available' : 'scan.query-failed');
            err.params = { reason: serverMessage(r, resp.ok ? 0 : resp.status) };
            throw err;
        }
        this.cache.set(k, r);
        return r;
    }

    // ---------- the page ----------

    goTo(r, page, note, anchor = 0) {
        this.message('');
        if (!this.volume || this.volume.folder != r.folder) {
            this.volume = { folder: r.folder, lastPage: r.lastPage, missing: new Set(r.missing || []),
                // the label's book (the tree's, in Sinhala; '' until known) and volume (of the M marks)
                book: '', number: r.volume || '',
                // printed area of each page (scans/zones.py); without it the whole sheet is shown
                zones: fetch(`/scans/${r.folder}/_zones.json`).then(x => x.ok ? x.json() : {}).catch(() => ({})) };
        }
        // the book of the text the page was asked for (a folder may hold the pages of two); a page
        // asked for without its file (the next page, the first one at opening) is of the text followed
        const file = r.file || this.lastText?.fileId;
        if (file && file !== this.volume.file) {
            const volume = this.volume;
            volume.file = file;
            if (r.volume !== undefined) volume.number = r.volume || '';
            bookOf(file).then(book => {
                if (this.volume !== volume || volume.file !== file) return;
                volume.book = book;
                if (this.page) this.showLabel(this.page, this.labelNote);
            });
        }
        this.page = page;
        if (this.volume.missing.has(page)) {
            this.viewer.clear();
            this.view.appendChild(this.missingPage(page));
        } else {
            const name = String(page).padStart(4, '0');
            this.viewer.load(`/scans/${this.volume.folder}/${name}.png`, this.labelText(page), {
                loading: (loading => { loading.classList.add('scan-image-message'); return loading; })(UT('dpd.loading')),
                failure: this.missingPage(page),
                zone: this.volume.zones.then(zones => zones[name]),
                anchor,
            });
            this.preload(page + 1);
        }
        this.showLabel(page, note === undefined ? (r.notes || []).map(n => serverMessage(n)).join(' ') : note);
    }

    missingPage(p) {
        return create('div', { class: 'scan-missing' }, UT('scan.page-missing', { page: p }));
    }

    preload(p) { // the next page, so that "next" is instant
        if (p <= this.volume.lastPage && !this.volume.missing.has(p))
            new Image().src = `/scans/${this.volume.folder}/${String(p).padStart(4, '0')}.png`;
    }

    goRelative(d) {
        if (!this.volume) return;
        const p = Math.min(this.volume.lastPage, Math.max(1, this.page + d));
        if (p != this.page) {
            this.range = null;
            this.goTo({ folder: this.volume.folder }, p, '', 0);
        }
    }

    labelText(p) {
        const { book, number } = this.volume;
        const name = book ? TextProcessor.convert(book, appSettings.get('paliScript')) : '';
        return !name ? t('scan.page-label-page', { page: p })
            : number ? t('scan.page-label', { book: name, volume: number, page: p })
            : t('scan.page-label-no-volume', { book: name, page: p });
    }

    // the page shown, by its book, volume and page: "Mūlapaṇṇāsapāḷi, vol. 1, p. 170" (Jorge,
    // 2026-12-12), the book in the reader's script, from the tree
    showLabel(p, note) {
        if (!this.volume) return;
        this.labelNote = note || ''; // kept, to show it again when the interface language changes
        const ref = qs('.scan-ref', this.root);
        ref.textContent = this.labelText(p);
        ref.setAttribute('title', note || '');
    }

    // Shows a message instead of the page; '' hides it. keep: the page shown stays, the message above it.
    message(key, params = {}, keep = false) {
        this.msg = key ? { key, params, keep } : null; // kept, to show it again in the new language
        const msg = qs('.scan-msg', this.root);
        msg.textContent = '';
        if (key) msg.appendChild(UT(key, params));
        keep = !!key && keep && !!this.volume;
        toggle(msg, !!key);
        msg.classList.toggle('scan-msg-over', keep);
        toggle(this.view, !key || keep);
        if (key && !keep) {
            this.pageText = null;
            this.range = null;
            this.viewer.clear();
            this.volume = null;
            this.textPage = null;
            qs('.scan-ref', this.root).textContent = '';
        }
    }
}

export const scanPanel = new ScanPanel();
