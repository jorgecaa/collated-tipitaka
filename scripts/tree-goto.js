"use strict";

// The go-to box of the tree tab of the sidebar: a reference (SN 22.59, MN 10, Vin I.1) opens its text
// where it starts, as its item in the tree does. The reference index (data/reference-index.json,
// tools/reference-index/build.mjs) gives the file and the lines of each text of the table of
// foureditions by the key of its number (scripts/reference-key.js); it is asked for the first time
// the box is used, and the browser keeps it a year (the build gives its address a hash of its content).

import { titleOfUnit } from './location-strip.js';
import referenceIndexUrl from '../data/reference-index.json?url';
import { qs, getJSON } from './dom.js';
import { t } from './i18n.js';
import { Util, vManager } from './util.js';
import { referenceKey } from './reference-key.js';
import { referenceHelp } from './reference-help.js';

export const treeGoto = {
    // treeReady: the promise of the tree once loaded (its collections are known then)
    init(appTree, appTabs, treeReady) {
        this.appTree = appTree;
        this.appTabs = appTabs;
        this.treeReady = treeReady;
        const form = this.form = qs('#goto-form');
        this.input = qs('#goto-query', form);
        this.status = qs('#goto-status', form);
        referenceHelp.init();
        form.addEventListener('submit', e => { e.preventDefault(); this.go(false); }); // Enter in the box, or the button
        // Ctrl or Cmd with them: in a tab of its own (the browser submits nothing on Ctrl+Enter)
        this.input.addEventListener('keydown', e => {
            if (e.key == 'Enter' && Util.wantsNewTab(e)) { e.preventDefault(); this.go(true); }
        });
        qs('#goto-submit', form).addEventListener('click', e => {
            if (Util.wantsNewTab(e)) { e.preventDefault(); this.go(true); }
        });
        // the index starts downloading when the box is about to be used
        form.addEventListener('mouseenter', () => { this.load().catch(() => {}); });
        this.input.addEventListener('focus', () => { this.load().catch(() => {}); });
        this.input.addEventListener('input', () => this.help());
    },
    // the promise of the index: downloaded once, tried again after a failure
    load() {
        if (!this.loading) {
            this.loading = getJSON(referenceIndexUrl).then(data => {
                this.refs = data.refs;
                return this;
            }).catch(err => {
                this.loading = null;
                throw err;
            });
        }
        return this.loading;
    },
    async go(inNewTab) {
        const text = this.input.value.trim(), key = referenceKey(text);
        if (!text) return this.help();
        if (!key) return this.fail('tree.goto-not-found', { reference: text });
        let refs;
        try { refs = (await this.load()).refs; } catch (e) { return this.fail('tree.goto-failed'); }
        const place = refs[key];
        if (!place) return this.fail('tree.goto-not-found', { reference: text });
        try { await this.treeReady; } catch (e) { return; } // the tree did not load: it says so
        const [fileId, section, line] = place;
        if (!this.appTree.getCollection(fileId)) return this.fail('tree.goto-not-found', { reference: text }); // not in this tree
        const mobile = this.appTabs.mobile && this.appTabs.mobile.active;
        if (!mobile) this.appTree.openBranch(fileId, false); // first, at once: the tree has its final shape when it scrolls to the text
        // a section: at its title; a text without a title of its own: at its line. In the mobile
        // reader the text comes above the screen of the box, and Back returns to it
        // the tab is named by the sutta, as one opened from the tree, not by its chapter (Jorge, 2026-12-14)
        this.appTree.openFile(fileId, section ? { section } : { lineToOpen: line },
            mobile ? '' : titleOfUnit({ fileId, line: section || line }), inNewTab);
        this.help();
        // where the sidebar covers the text it is hidden, so that the text is seen
        if (!mobile && getComputedStyle(qs('#pitaka-tree-panel')).position == 'absolute') vManager.hideTree();
    },
    // the line under the box: the notation to write in, or what went wrong (until the reader types again)
    help() {
        this.status.classList.remove('error');
        this.status.setAttribute('data-i18n', 'tree.goto-help'); // translated again when the language changes
        this.status.textContent = t('tree.goto-help');
    },
    fail(key, params) {
        this.status.classList.add('error');
        this.status.removeAttribute('data-i18n'); // not replaced by the notation on a change of language
        this.status.textContent = t(key, params);
    },
};
