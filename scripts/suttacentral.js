"use strict";

// A parallel opened from the list of parallels (parallels.js): its text, in a tab of the text area, asked
// by the reader's own browser of SuttaCentral's API when the reader opens it, and not before; nothing of
// it goes through this server or is kept on it. Two answers make the tab
// (https://discourse.suttacentral.net/t/get-suttaplex-data-api/30038):
//   /api/suttaplex/<uid>?language=…     its titles and its versions: the original and the translations
//   the version read (the English one when there is one, else the original; the others are in a menu):
//     /api/bilarasuttas/<uid>/<author>?lang=…   a text in segments, with the HTML that goes round each
//     /api/suttas/<uid>/<author>?lang=…         the others, as an HTML page
// The HTML is rebuilt here from the elements of a text alone, without attributes, so that nothing of it
// can act on the page. The Content Security Policy of the proxy must allow the address of the API
// (connect-src, server/nginx/tipitaka.conf), and the privacy policy says that the browser asks it.

import { append, create, empty } from './dom.js';
import { t, uiLanguage, UT } from './i18n.js';
import { nameParallel, titleOfUnit } from './location-strip.js';
import { PT } from './settings.js';

export const SITE = 'https://suttacentral.net';
// the stable name of the browser tab that opens SuttaCentral's pages: repeated visits reuse it
export const SITE_TARGET = 'suttacentral';

const answers = new Map();   // address → the promise of its answer, for this visit
function ask(address) {
    if (!answers.has(address)) {
        answers.set(address, fetch(SITE + address, { credentials: 'omit', referrerPolicy: 'no-referrer' }).then(answer => {
            if (!answer.ok) throw new Error(`SuttaCentral answered ${answer.status}`);
            return answer.json();
        }).catch(err => {
            answers.delete(address);   // asked again the next time
            throw err;
        }));
    }
    return answers.get(address);
}

// the elements a text keeps; those of DROPPED go with what they hold, the others leave their content
const KEPT = ['P', 'BR', 'HR', 'H1', 'H2', 'H3', 'H4', 'H5', 'H6', 'BLOCKQUOTE', 'UL', 'OL', 'LI', 'DL', 'DT', 'DD', 'EM', 'I', 'B',
    'STRONG', 'CITE', 'SUP', 'SUB', 'SECTION', 'HEADER', 'FOOTER', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TD', 'TH'];
const DROPPED = ['SCRIPT', 'STYLE', 'TITLE', 'META', 'LINK', 'TEMPLATE', 'IFRAME', 'OBJECT', 'SVG', 'MATH', 'NOSCRIPT'];
function rebuild(from, to) {
    Array.prototype.forEach.call(from.childNodes, node => {
        if (node.nodeType === 3) return append(to, node.nodeValue);
        if (node.nodeType !== 1) return;
        const tag = node.tagName.toUpperCase();
        // the marks of the pages and lines of the printed edition
        if (DROPPED.includes(tag) || (tag === 'A' && node.classList.contains('ref'))) return;
        if (!KEPT.includes(tag)) return rebuild(node, to);
        const el = create(tag.toLowerCase());
        rebuild(node, el);
        append(to, el);
    });
    return to;
}
const textOf = (html, lang) => rebuild(new DOMParser().parseFromString(html, 'text/html').body, create('div', { class: 'parallel-text', lang }));

async function readVersion(uid, version) {
    const place = `${encodeURIComponent(uid)}/${encodeURIComponent(version.author_uid)}?lang=${encodeURIComponent(version.lang)}`;
    if (version.segmented) {
        const text = await ask(`/api/bilarasuttas/${place}`);
        const words = (version.is_root ? text.root_text : text.translation_text) || {};
        return (text.keys_order || Object.keys(words)).map(key =>
            ((text.html_text || {})[key] || '{}').replace('{}', () => words[key] || '')).join('');
    }
    const answer = await ask(`/api/suttas/${place}&siteLanguage=${uiLanguage}`);
    return ((version.is_root ? answer.root_text : answer.translation) || answer.root_text || {}).text || '';
}

const root = create('div', { class: 'parallel-page' });   // the content of the tab, one for every parallel
let turn = 0;                                              // the last thing asked for: a late answer is dropped

// uid: SuttaCentral's, '' when it has no page of the text, and then nothing is asked; label: the reference
// shown; title: its title in the table; source: the unit it is a parallel of (currentUnit)
export async function openText(appTabs, uid, label, title, source) {
    const mine = ++turn, stale = () => mine !== turn;
    const site = create('a', { href: `${SITE}/${uid}`, target: SITE_TARGET, rel: 'noopener' }, 'suttacentral.net');
    const [before, after = ''] = t('parallels.from-site', { site: '\u0000' }).split('\u0000');
    const heading = create('h2', {}, label), bar = create('p', { class: 'parallel-bar' }), body = create('div', { 'aria-live': 'polite' }, UT('parallels.loading'));
    append(empty(root), heading, bar, body, uid && create('p', { class: 'parallels-source' }, before, site, after));
    // the tab: the text it was opened from and the parallel, "Navātasuttaṃ ∥ SA 164" (Jorge, 2026-12-14);
    // where the table gives that text no title, its number ("Dhp 100-115 ∥ …")
    const from = titleOfUnit(source), name = create('span', { class: 'parallel-from' }, from ? PT(from) : (source && source.id) || '');
    const tab = name.textContent ? create('span', { class: 'tab-label parallel-label' }, name, create('span', { class: 'parallel-to' }, `\u00a0\u2225 ${label}`)) : label;
    appTabs.showSpecial('parallel', create('i', { class: 'tab-icon icon icon-file-text icon-fw', 'aria-hidden': 'true' }),
        tab, tab.textContent || label, root);
    root.parentElement.scrollTop = 0;
    nameParallel({ ref: label, title, source });
    if (!uid) return append(empty(body), UT('parallels.no-text'));
    const fail = () => append(empty(body), UT('parallels.text-failed'));

    let info;
    try { info = (await ask(`/api/suttaplex/${encodeURIComponent(uid)}?language=${uiLanguage}`))[0] || {}; } catch (err) { return stale() || fail(); }
    if (stale()) return;
    const titles = [info.original_title, info.translated_title].filter(Boolean).map(title => title.trim());
    if (titles.length) nameParallel({ ref: label, title: titles[0], source });
    if (titles.length) append(heading, create('span', { class: 'parallel-titles' }, titles.join(' · ')));
    // English first (Jorge, 2026-12-14), then the original, then the language of the interface
    const rank = version => version.lang === 'en' ? 0 : version.is_root ? 1 : version.lang === uiLanguage ? 2 : 3;
    const versions = (info.translations || []).map((version, i) => ({ version, i }))
        .sort((a, b) => rank(a.version) - rank(b.version) || a.i - b.i).map(entry => entry.version);
    if (!versions.length) return append(empty(body), UT('parallels.no-text'));

    const read = async version => {
        const now = ++turn;
        append(empty(body), UT('parallels.loading'));
        let html;
        try { html = await readVersion(uid, version); } catch (err) { return now !== turn || fail(); }
        if (now !== turn) return;
        append(empty(body), html ? textOf(html, version.lang) : UT('parallels.no-text'));
    };
    const menu = create('select', { 'aria-label': t('parallels.version') }, ...versions.map((version, i) => create('option', { value: i },
        `${version.lang_name} · ${version.author}${version.is_root ? ` (${t('parallels.original')})` : ''}`)));
    menu.addEventListener('change', () => read(versions[Number(menu.value)]));
    append(bar, menu);
    return read(versions[0]);
}
