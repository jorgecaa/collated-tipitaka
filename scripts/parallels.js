"use strict";

// The Parallels button of the strip that names the text being read (location-strip.js) and the list it
// unfolds under the strip: the parallels of that text in other languages than Pāḷi (of the root text, in a
// commentary), from data/parallels.json, made by tools/parallels/build.mjs from SuttaCentral's table and
// downloaded the first time the button is used. Those of the whole text come first, then those of its parts
// and of its passages. The text of one comes from SuttaCentral's API when it is opened (suttacentral.js;
// Ctrl or Cmd: its page at suttacentral.net). The list follows the reading. On a text with none the
// button is disabled, by the small list of the units that have some, data/parallel-units.json.

import parallelsUrl from '../data/parallels.json?url';
import listedUrl from '../data/parallel-units.json?url';
import { escapeLayer, LAYER } from './layers.js';
import { append, create, empty, getJSON, hide, isVisible, on, qs, show } from './dom.js';
import { t, UT } from './i18n.js';
import { currentUnit, onLocation } from './location-strip.js';
import { openText, SITE, SITE_TARGET } from './suttacentral.js';
import { Util } from './util.js';

// the names of the languages of SuttaCentral's table (whole keys, so that npm run i18n:check finds them)
const LANGUAGES = { lzh: 'parallels.lang-lzh', san: 'parallels.lang-san', pgd: 'parallels.lang-pgd',
    pra: 'parallels.lang-pra', xct: 'parallels.lang-xct', xto: 'parallels.lang-xto', uig: 'parallels.lang-uig', kho: 'parallels.lang-kho' };

let data = null, loading = null, failed = false, appTabs = null;
let listed = null;           // the ids of the units with something to show, once downloaded
let button, list, shown;     // shown: the id of the unit listed

function load() {
    if (!loading) {
        failed = false;
        loading = getJSON(parallelsUrl).then(json => { data = json; }, () => { failed = true; loading = null; })
            .then(() => { if (isVisible(list)) render(); });
    }
    return loading;
}

const external = (href, ...children) => create('a', { href, target: SITE_TARGET, rel: 'noopener' }, ...children);

// one parallel: its reference, its title, and its language, whether it is partial and whether it has an
// English version (those come first in the table); the whole row opens
// it, also where SuttaCentral has no page of it (its tab says so)
function item([index, partial]) {
    const [ref, title, english, lang, uid, inEnglish] = data.texts[index];
    const link = create('a', { href: uid ? `${SITE}/${uid}` : '#', class: uid ? 'parallel-site' : 'parallel-site parallel-no-text', target: uid && SITE_TARGET, rel: uid && 'noopener', 'data-index': index },
        create('span', { class: 'parallel-ref' }, ref));
    if (title) append(link, ' ', create('span', { lang: lang || 'en' }, title));
    if (english) append(link, ' · ', create('span', { lang: 'en' }, english));
    const notes = [LANGUAGES[lang] && t(LANGUAGES[lang]), partial && t('parallels.partial'), inEnglish && t('parallels.english'), !uid && t('parallels.no-text-note')].filter(Boolean).join(', ');
    if (notes) append(link, ' ', create('span', { class: 'parallel-notes' }, `(${notes})`));
    return create('li', {}, link);
}

// the id of the unit being read; null while it is not known yet, undefined when no text is shown
const currentId = () => { const unit = currentUnit(); return unit ? unit.id : unit; };

// whether the table is used for the collection of a unit (BOOKS in tools/parallels/build.mjs): not for the
// Vinaya, the Abhidhamma, the Nettippakaraṇa and the Peṭakopadesa
const isCovered = id => !/^(Vin|Nett|Peṭ|Dhs|Vibh|Dhātuk|Pp|Kv|Yam|Paṭṭh) |^$/.test(id);

function render() {
    const id = currentId();
    shown = id;
    empty(list);
    list.scrollTop = 0;
    if (failed) return append(list, UT('parallels.failed'));
    if (!data || id === null || id === undefined) return;   // drawn again when the tables come
    const groups = data.units[id];
    if (!groups) {
        return append(list, UT(data.withheld.includes(id) ? 'parallels.withheld' : isCovered(id) ? 'parallels.empty' : 'parallels.not-covered'));
    }
    groups.forEach(([passage, parallels]) => {
        if (passage) append(list, create('h3', {}, passage == '§' ? t('parallels.passages') : passage));
        append(list, create('ul', {}, ...parallels.map(item)));
    });
    const [before, after = ''] = t('parallels.source', { site: '\u0000' }).split('\u0000');
    append(list, create('p', { class: 'parallels-source' }, before, external(SITE, 'suttacentral.net'), after));
}

function setOpen(open) {
    if (open) {
        load();
        render();
        show(list);
    } else hide(list);
    button.setAttribute('aria-expanded', String(open));
}

// the place read may have changed: the button and the open list follow it
function update() {
    const id = currentId();
    // no text in sight (the tab of the search): nothing to list
    button.style.visibility = id === undefined ? 'hidden' : '';
    if (id !== null && id !== undefined && listed) {
        const none = !listed.has(id);
        if (button.disabled !== none) button.disabled = none;
        // why it is disabled
        if (none) button.setAttribute('title', t(isCovered(id) ? 'parallels.empty' : 'parallels.not-covered'));
        else button.removeAttribute('title');
    }
    if (!isVisible(list)) return;
    if (id === undefined || button.disabled) setOpen(false);
    // scrolling into another sutta closes the list (the strip and the tab name follow it likewise);
    // only before the tables or the unit are known is it drawn again for the unit that arrived
    else if (id !== shown) {
        if (shown === null || shown === undefined) render();
        else setOpen(false);
    }
}

export function initParallels(tabs) {
    appTabs = tabs;
    button = qs('#parallels-button');
    list = qs('#parallels-list');
    if (!button || !list) return;
    button.addEventListener('click', () => setOpen(!isVisible(list)));
    on(list, 'click', '.parallel-site', (e, link) => {
        const [ref, title, , , uid] = data.texts[Number(link.getAttribute('data-index'))];
        if (uid && (Util.wantsNewTab(e) || e.shiftKey)) return;   // the browser opens the page of the site
        e.preventDefault();
        const source = currentUnit();
        setOpen(false);
        openText(appTabs, uid, ref, title, source);
    });
    onLocation(update);
    getJSON(listedUrl).then(ids => { listed = new Set(ids); update(); }, () => {});   // without it the button stays enabled
    document.addEventListener('ui-language-change', () => {
        if (isVisible(list)) render();
        update();
    });
    // a press outside the list and its button closes it, and so does Escape
    document.addEventListener('mousedown', e => {
        if (isVisible(list) && !list.contains(e.target) && !button.contains(e.target)) setOpen(false);
    }, true);
    escapeLayer(LAYER.MENU, () => isVisible(list), () => {
        setOpen(false);
        button.focus();
    });
}
