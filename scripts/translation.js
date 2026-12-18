"use strict";

// The translation under each paragraph (bilinear reading), in the language of the interface: the
// AI-assisted translations of E-Piṭaka (epitaka.org), matched to the reader's lines
// by tools/translations/build.py and served as /translations/<language>/<fileId>.json
// ({"<line>": "<translation>"}). The button next to the apparatus shows or hides them; they are
// asked for only while shown, one file per text, and kept while the reader is open.

import { t, locale, uiLanguage, SOURCE_LANGUAGE, PSEUDO_LANGUAGE } from './i18n.js';
import { appSettings } from './settings.js';
import { qs, qsa, create, fromHtml, prepend, remove, setHtml } from './dom.js';
import { WARNING_SIGN } from './warning-sign.js';
import { keepReading, keepReadingInPlace } from './reading-anchor.js';

// the language of the interface now (qps shows the English translations, accented)
const translationLanguage = () => uiLanguage == PSEUDO_LANGUAGE ? SOURCE_LANGUAGE : uiLanguage;
const files = new Map();   // fileId → promise of its translations, null when it has none

// the interface language changed without a reload: the translations of the new language are asked for
document.addEventListener('ui-language-change', () => files.clear());

function translationsOf(fileId) {
    if (!files.has(fileId)) {
        files.set(fileId, fetch(`/translations/${translationLanguage()}/${fileId}.json`).then(answer => {
            if (answer.status == 404) return null;   // no translation of this text in this language
            if (!answer.ok) throw new Error(`translations of ${fileId}: ${answer.status}`);
            return answer.json();
        }).catch(e => { files.delete(fileId); throw e; }));
    }
    return files.get(fileId);
}

// E-Piṭaka's text as HTML: its <b> and <i> marks kept (without attributes), all else as text
const escape = s => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const marked = text => escape(text).replace(/&lt;(\/?)(b|i)(?:\s[^&]*?)?&gt;/g, '<$1$2>');

// the children of el that match selector, as an array
const childrenOf = (el, selector) => Array.prototype.filter.call(el.children, child => child.matches(selector));

// the embedded reader (embed.js) decides by its address and API, without changing the saved setting
let forced = null;
export const translationShown = () => forced !== null ? forced : appSettings.get('translation') == 'shown';

// Study notice with a link to the source, shown below each translation.
const SITE = 'https://epitaka.org';
function aiNote() {
    const [before, after = ''] = t('translation.ai-note', { site: '\u0000' }).split('\u0000');
    return create('div', { class: 'translation-ai-note', lang: locale() },
        fromHtml(WARNING_SIGN), before, create('a', { href: SITE, target: '_blank', rel: 'noopener' }, SITE), after);
}
// root: the text of a tab (FileDisplay's root); divs: an array of its line divs just built. Their translations,
// once known, go below their text, each with the note that it is AI-assisted; a text without them says so at the top.
// keep: how the line being read stays in place; once for the lines built while the reader scrolls
export function addTranslations(root, divs, keep = keepReading) {
    if (!translationShown()) return;
    const fileId = root.getAttribute('file-id');
    if (!fileId) return;
    translationsOf(fileId).then(lines => keep(() => {
        childrenOf(root, '.translation-credit.failed').forEach(remove);
        if (!lines && !childrenOf(root, '.translation-credit').length) {
            prepend(root, create('div', { class: 'translation-credit', lang: locale() }, t('translation.none', { language: t('language.name') })));
        }
        if (!lines) return;
        divs.forEach(div => {
            const text = lines[div.getAttribute('line-ind')];
            if (!text || childrenOf(div, '.line-translation').length) return;
            div.appendChild(setHtml(create('div', { class: 'line-translation', lang: translationLanguage() }), marked(text)));
            div.appendChild(aiNote());
        });
    }, [root]), e => {
        // said at the top of the text, with a button that asks again for the lines built so far
        console.error(e);
        if (childrenOf(root, '.translation-credit').length) return;
        const retry = create('button', { type: 'button', class: 'button translation-retry' }, t('translation.retry'));
        retry.addEventListener('click', () => {
            remove(retry.parentElement);
            addTranslations(root, childrenOf(root, 'div[line-ind]').filter(div => div.firstChild));
        });
        keepReading(() => prepend(root, create('div', { class: 'translation-credit failed', role: 'alert', lang: locale() },
            t('translation.failed'), ' ', retry)), [root]);
    });
}

// shown or hidden for every open text; when shown, the lines already built get theirs
function applyShown() {
    const shown = translationShown();
    keepReadingInPlace(() => document.body.classList.toggle('translation-hidden', !shown));
    if (shown) qsa('.tab-content[file-id]').forEach(root => {
        addTranslations(root, childrenOf(root, 'div[line-ind]').filter(div => div.firstChild), keepReadingInPlace);
    });
}

// the embedded reader: shown or hidden whatever the saved setting
export function forceTranslation(shown) {
    forced = !!shown;
    applyShown();
}

// the button
export function initTranslationToggle() {
    const button = qs('#translation-toggle');
    const apply = () => {
        applyShown();
        const shown = translationShown();
        button.classList.toggle('active', shown);
        button.setAttribute('aria-pressed', String(shown));
    };
    button.addEventListener('click', () => {
        appSettings.set('translation', translationShown() ? 'hidden' : 'shown');
        apply();
    });
    apply();
}
