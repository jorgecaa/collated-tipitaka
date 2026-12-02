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
import { qs, fromHtml, create, toggle } from './dom.js';
import { pageDividers } from './note-tag.js';
import { keepReading } from './reading-anchor.js';
import { fitPanels } from './reading-width.js';

const READING_MARGIN = 8;   // px below the top edge of the text that count as "read"
const FOLLOW_INTERVAL = 100; // ms: while the text scrolls, the page being read is looked for at most this often

class ScanPanel {
    constructor() {
        this.cache = new Map();   // "file|m|i" → /scan-ref response
        this.volume = null;       // {folder, lastPage, missing: Set, zones: Promise}
        this.page = null;         // page shown
        this.textPage = null;     // "folder|page" matching the current reading position
        this.pending = null;
        this.pageText = null;     // the text (FileDisplay) whose page is shown
        this.pinned = false;      // the pin: the page stays, the text no longer moves it
    }

    init() {
        this.root = fromHtml(`<div id="scan-panel">
            <div class="scan-head">
                <span class="scan-ref"></span>
                <span class="scan-tools"></span>
            </div>
            <div class="scan-alignment-warning"></div>
            <div class="scan-view"></div>
            <div class="scan-msg"></div>
        </div>`);
        // marked, so that translateStatic re-translates it when the interface language changes
        const warning = UT('scan.alignment-warning');
        warning.setAttribute('data-i18n', 'scan.alignment-warning');
        qs('.scan-alignment-warning', this.root).appendChild(warning);
        const credit = create('div', { class: 'scan-rights' }, rightsLink());
        this.root.appendChild(credit);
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
        tool('icon-x', 'scan.close', 'scan-close', () => this.setVisible(false));
        this.view = qs('.scan-view', this.root);
        this.viewer = new ScanViewer(this.view, {
            fit: 'width',
            onResize: () => { if (this.lastText) this.onTextScroll(this.lastText); },
        });
        // the interface language changed without a reload: the message and the label, in the new one
        // (the warning and the fixed texts are re-translated by translateStatic, the panel is in the document)
        document.addEventListener('ui-language-change', () => {
            if (this.msg) this.message(this.msg.key, this.msg.params, this.msg.keep);
            if (this.volume && this.page) this.showLabel(this.page, this.labelNote);
        });

        qs('#scan-toggle').addEventListener('click', () => {
            if (!this.visible) vManager.showPane('text'); // the panel lives in the text view
            this.setVisible(!this.visible);
        });
        this.setVisible(!!appSettings.get('scanPanel'));
    }

    // pinned: the page shown stays, whatever the text shows; unpinned, it follows the text again
    setPinned(pinned) {
        this.pinned = pinned;
        const pin = qs('.scan-pin', this.root);
        pin.setAttribute('aria-pressed', String(pinned));
        pin.classList.toggle('pf-pinned', pinned);
        if (!pinned && this.visible && this.lastText) this.onTextScroll(this.lastText);
    }

    // blocked while a commentary or subcommentary is open beside the text: the Myanmar scans follow
    // the text being read, and two texts are; the panel closes, and opens again when it is closed
    setBlocked(blocked) {
        if (blocked === !!this.blocked) return;
        this.blocked = blocked;
        const button = qs('#scan-toggle');
        button.disabled = blocked;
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
        appSettings.set('scanPanel', v);
        // beside the text, or under it when the text would be too narrow; the line being read stays
        keepReading(() => {
            toggle(this.root, v);
            this.root.parentNode.classList.toggle('with-scan', !!v);
            fitPanels(!!v);
        });
        qs('#scan-toggle').classList.toggle('active', !!v);
        qs('#scan-toggle').setAttribute('aria-pressed', String(!!v));
        if (v) this.viewer.resize();
        else this.viewer.stopDrag();
        if (v && this.lastText) this.onTextScroll(this.lastText);
    }

    // ---------- from the text ----------

    // Called by FileDisplay when the text scrolls, loads, re-renders or a title opens/closes.
    // Looking for it reads the position of many lines and marks, so while the text scrolls it is
    // done at most every FOLLOW_INTERVAL ms, the last time after the scroll ends (a throttle with
    // a trailing call), in an animation frame.
    onTextScroll(fd) {
        if (!document.documentElement.contains(fd.root)) return;
        this.lastText = fd;
        if (!this.visible || this.pending) return;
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

    // The last M mark before the reading point (top edge of the text), as {m, i} (FileDisplay.pageMarkOf).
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
        // then the marks on screen above the reading point, from that div on (all of them when no
        // line is below the reading point)
        for (let k = topLine ? top : 0; k < children.length; k++) {
            const line = children[k];
            // a text line below the reading point: so are all the ones after it (not the A/T buttons,
            // which stay at the top)
            if (topLine && line.hasAttribute('line-ind') && line.getClientRects().length && line.getBoundingClientRect().top > limit) break;
            const marks = line.querySelectorAll('pb[M]');
            for (let j = 0; j < marks.length; j++) {
                // a page starts at its divider (one word before the mark), when there is one
                const divider = pageDividers.get(marks[j]), start = divider || marks[j];
                if (!start.getClientRects().length) continue; // collapsed, after the first visible div
                if (start.getBoundingClientRect().top > limit) return current || fd.pageMarkAt(0);
                current = fd.pageMarkOf(marks[j]);
            }
        }
        return current || fd.pageMarkAt(0);
    }

    // Clicking the ¶ of an M mark: opens the panel at that page.
    openAtMark(fd, pb) {
        if (this.blocked) return;
        if (!this.visible) this.setVisible(true);
        this.lastText = fd;
        // Opening the panel narrows the text and fires a scroll; keep the clicked page until
        // the reading moves to another mark.
        this.heldMark = this.markBeingRead(fd);
        this.showMark(fd, fd.pageMarkOf(pb), true);
    }

    // mark: {m, i} (FileDisplay.pageMarkOf)
    async showMark(fd, { m, i }, force) {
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
        if (!force && key == this.textPage) { // same page: do not move the panel, only take away a message kept over it
            this.message('');
            return;
        }
        this.textPage = key;
        this.goTo(r, r.page);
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

    goTo(r, page, note) {
        this.message('');
        if (!this.volume || this.volume.folder != r.folder) {
            this.volume = { folder: r.folder, lastPage: r.lastPage, missing: new Set(r.missing || []),
                // printed area of each page (scans/zones.py); without it the whole sheet is shown
                zones: fetch(`/scans/${r.folder}/_zones.json`).then(x => x.ok ? x.json() : {}).catch(() => ({})) };
        }
        this.page = page;
        if (this.volume.missing.has(page)) {
            this.viewer.clear();
            this.view.appendChild(this.missingPage(page));
        } else {
            const name = String(page).padStart(4, '0');
            const volume = this.volume.folder.replace(/^\d+-/, '');
            this.viewer.load(`/scans/${this.volume.folder}/${name}.png`, t('scan.page-label', { volume, page }), {
                loading: (loading => { loading.classList.add('scan-image-message'); return loading; })(UT('dpd.loading')),
                failure: this.missingPage(page),
                zone: this.volume.zones.then(zones => zones[name])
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
        if (p != this.page) this.goTo({ folder: this.volume.folder }, p, '');
    }

    showLabel(p, note) {
        if (!this.volume) return;
        this.labelNote = note || ''; // kept, to show it again when the interface language changes
        const volume = this.volume.folder.replace(/^\d+-/, '');
        const ref = qs('.scan-ref', this.root);
        ref.textContent = t('scan.page-label', { volume, page: p });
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
            this.viewer.clear();
            this.volume = null;
            this.textPage = null;
            qs('.scan-ref', this.root).textContent = '';
        }
    }
}

export const scanPanel = new ScanPanel();
