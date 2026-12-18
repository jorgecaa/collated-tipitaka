// The reader to be shown inside another application (embed.html): one text, its critical apparatus
// with the scans of the editions, its page marks and the grammar card, without the tree, the tabs,
// the toolbar or the dictionary panel. The application opens a text by the address
// (embed.html?ref=MN%2022) or by the API below, and hears of what happens in the page: a Qt
// application by its QWebChannel (an object registered as "tipitakaHost"), any other one by the
// window event "tipitaka-embed". The contract is docs/embed/EMBED.md; a change to it is a new
// version (API_VERSION).

import './vendor.js'; // first: the globals the other modules use (the dialog polyfill)
import './input-mode.js'; // a finger or a mouse: the class touch-input of <html>
import { qs, create, empty, getJSON } from './dom.js';
import { t, translateStatic } from './i18n.js';
import { apparatusPopup } from './apparatus-popup.js';
import { grammarCard } from './grammar-card.js';
import { FileDisplay } from './file-display.js';
import { initCopyText } from './copy-text.js';
import { applyTheme } from './theme.js';
import { forceTranslation } from './translation.js';
import { keepReadingThrough } from './reading-anchor.js';
import { cleanWord, toRoman, watchSelections } from './dpd-word.js';
import { referenceKey } from './reference-key.js';
import referenceIndexUrl from '../data/reference-index.json?url';

const API_VERSION = 1;
const TEXT_SIZES = { min: 10, max: 48 }; // px
const QUEUE_MAX = 100;                    // events kept while the application is not connected yet

// ---------- the application: events out ----------

let host = null;          // the object the Qt application registered, once its channel is open
let connecting = false;
const queue = [];

// the channel of a Qt WebEngine view: qt.webChannelTransport is given by Qt, QWebChannel by
// qwebchannel.js, which the application puts into the page (docs/embed/EMBED.md)
function connect() {
    if (host || connecting) return !!host;
    const qt = window.qt;
    if (!qt || !qt.webChannelTransport || typeof window.QWebChannel != 'function') return false;
    connecting = true;
    new window.QWebChannel(qt.webChannelTransport, channel => {
        connecting = false;
        host = channel.objects.tipitakaHost || null;
        if (host) queue.splice(0).forEach(([type, data]) => host.event(type, data));
    });
    return true;
}

// an event for the application: {type, ...data}
function emit(type, data = {}) {
    const json = JSON.stringify(data);
    window.dispatchEvent(new CustomEvent('tipitaka-embed', { detail: Object.assign({ type }, data) }));
    if (host) return host.event(type, json);
    connect();
    if (queue.length < QUEUE_MAX) queue.push([type, json]);
}

// ---------- the text ----------

let display = null;   // the FileDisplay shown
let refs = null;      // the reference index, downloaded the first time a reference is opened
const loadRefs = () => refs || (refs = getJSON(referenceIndexUrl).then(data => data.refs, e => { refs = null; throw e; }));

// the reader's tabs, which the embedded reader has not: no collection buttons are shown (the text's
// collection is empty), so nothing asks them to open a text
const noTabs = {};

// the messages of the codes the page answers with (written whole, so that npm run i18n:check finds them)
const MESSAGES = {
    'not-a-reference': 'embed.not-a-reference',
    'unknown-reference': 'embed.unknown-reference',
    failed: 'embed.failed',
};

const message = text => {
    const box = qs('#embed-message');
    box.textContent = text || '';
    box.style.display = text ? '' : 'none';
};

// the link to the same text in the whole site
function fullSiteLink(fileId, line) {
    const link = qs('#embed-full-site');
    link.href = `${location.origin}${location.pathname.replace(/embed\.html$/, '')}?a=${fileId}-${line || 0}`;
    link.style.display = '';
}

async function show(fileId, highlight) {
    if (display) display.dispose();
    const contents = qs('#text-view-area .tab-contents');
    empty(contents);
    const div = create('div', { class: 'tab-content active' });
    contents.appendChild(div);
    display = new FileDisplay(div, noTabs, fileId, { n: [] }, highlight);
    await display.load();
    if (!div.childElementCount) throw new Error('not-loaded');
    const line = highlight.lineToOpen || highlight.section || 0;
    fullSiteLink(fileId, line);
    return line;
}

// opens a text by its reference as the VRI edition prints it ("MN 22", "SN 22.1", "Vin I.1")
async function open(ref) {
    const key = referenceKey(String(ref || ''));
    const fail = code => {
        message(t(MESSAGES[code], { ref }));
        emit('not-found', { ref, code });
        return { ok: false, code };
    };
    if (!key) return fail('not-a-reference');
    let place;
    try { place = (await loadRefs())[key]; } catch (e) { return fail('failed'); }
    if (!place) return fail('unknown-reference');
    const [fileId, section, line] = place;
    message('');
    try {
        await show(fileId, section ? { section } : { lineToOpen: line });
    } catch (e) {
        return fail('failed');
    }
    emit('loaded', { ref, fileId, line: section || line });
    return { ok: true, fileId, line: section || line };
}

// opens a text by its file and line (the address of the whole site: ?a=1a2-189)
async function openFile(fileId, line = 0) {
    if (!/^[\w-]+$/.test(String(fileId))) return { ok: false, code: 'unknown-file' };
    message('');
    try {
        await show(fileId, +line ? { lineToOpen: +line } : {});
    } catch (e) {
        message(t('embed.failed'));
        emit('not-found', { fileId, code: 'failed' });
        return { ok: false, code: 'failed' };
    }
    emit('loaded', { fileId, line: +line || 0 });
    return { ok: true, fileId, line: +line || 0 };
}

// ---------- the look, as the application asks ----------

function setTheme(theme) {
    if (theme != 'light' && theme != 'dark') return applyTheme(); // the saved choice, or the system's
    if (document.documentElement.getAttribute('data-theme') == theme) return;
    document.documentElement.setAttribute('data-theme', theme);
    document.dispatchEvent(new CustomEvent('themechange', { detail: { theme } }));
}

// the translation under each paragraph (E-Piṭaka's, in the interface language): off unless asked for
function setTranslation(on) {
    forceTranslation(on === true || on === 'on');
}

function setTextSize(px) {
    const size = Math.round(+px);
    if (!(size >= TEXT_SIZES.min && size <= TEXT_SIZES.max)) return false;
    keepReadingThrough(() => document.documentElement.style.setProperty('--text-size', `${size}px`));
    document.dispatchEvent(new CustomEvent('text-size-change'));
    return true;
}

// ---------- start ----------

translateStatic();
apparatusPopup.init();
grammarCard.init();
initCopyText();
message('');
qs('#embed-full-site').style.display = 'none';

const params = new URLSearchParams(location.search);
setTheme(params.get('theme'));
if (params.has('size')) setTextSize(params.get('size'));
setTranslation(params.get('translation')); // translation=on; off by default

// a word chosen in the text or in a popup (double click, or a drag over one word): the
// application decides what to show for it (the whole site opens its dictionary panel)
watchSelections(create('div'), (text, target) => {
    const word = cleanWord(text);
    if (!word) return;
    const lineDiv = target && target.closest && target.closest('[line-ind]');
    const content = target && target.closest && target.closest('.tab-content');
    emit('word', {
        word,
        roman: toRoman(word).toLowerCase(), // the converter capitalizes as at the start of a sentence
        fileId: content ? content.getAttribute('file-id') : null,
        line: lineDiv ? +lineDiv.getAttribute('line-ind') : null,
    });
});

window.tipitakaEmbed = {
    version: API_VERSION,
    open,
    openFile,
    setTheme,
    setTextSize,
    setTranslation,
    connect,
    // the text selected in the page, as shown
    selection: () => String(window.getSelection() || ''),
};

const first = params.get('ref');
const address = (params.get('a') || '').split('-');
if (first) open(first);
else if (address[0]) openFile(address[0], address[1]);
else message(t('embed.no-reference'));
connect();
emit('ready', { version: API_VERSION });
