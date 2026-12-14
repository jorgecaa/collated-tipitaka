"use strict";

// The tabs of the sidebar, as in the Digital Pali Reader: the tree, and the search form
// (search-client.js) and the bookmarks (bookmarks.js). The tab chosen last is kept for the next visit. The keyboard follows the
// WAI-ARIA Authoring Practices for Tabs: Left and Right go to the previous and next tab and show it,
// Home and End to the first and last.

import { appSettings } from './settings.js';
import { qs, qsa, show, hide } from './dom.js';

const listeners = [];

export const sideTabs = {
    init() {
        const list = qs('#pitaka-tree-panel .side-tabs');
        list.addEventListener('click', e => {
            const tab = e.target.closest('.side-tab');
            if (tab) this.select(tab.getAttribute('value'));
        });
        list.addEventListener('keydown', e => {
            const tabs = qsa('.side-tab', list), i = tabs.indexOf(document.activeElement);
            if (i < 0 || e.altKey || e.ctrlKey || e.metaKey) return;
            const go = to => {
                const tab = tabs[(to + tabs.length) % tabs.length];
                this.select(tab.getAttribute('value'));
                tab.focus();
            };
            if (e.key == 'ArrowRight') go(i + 1);
            else if (e.key == 'ArrowLeft') go(i - 1);
            else if (e.key == 'Home') go(0);
            else if (e.key == 'End') go(tabs.length - 1);
            else return;
            e.preventDefault();
        });
        const kept = appSettings.get('side-tab');
        this.select(['search', 'bookmarks'].includes(kept) ? kept : 'tree');
    },
    // name: 'tree', 'search' or 'bookmarks'
    select(name) {
        qsa('#pitaka-tree-panel .side-tab').forEach(tab => {
            const on = tab.getAttribute('value') == name;
            tab.classList.toggle('active', on);
            tab.setAttribute('aria-selected', String(on));
            tab.setAttribute('tabindex', on ? '0' : '-1');
            (on ? show : hide)(qs('#' + tab.getAttribute('aria-controls')));
        });
        if (this.current == name) return;
        this.current = name;
        appSettings.set('side-tab', name);
        listeners.forEach(listener => listener(name));
    },
    onChange(listener) {
        listeners.push(listener);
    },
};
