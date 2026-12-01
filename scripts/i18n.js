/**
 * Interface language. Every interface text lives in a catalog, locales/<language>.json, under a stable key;
 * English (locales/en.json) is the source and the fallback, so a missing translation shows the English
 * text, never a gap. A catalog added to locales/ is bundled and offered in the language menu.
 *
 * Messages take named parameters, "{count} results", and plural forms as an object keyed by the
 * Intl.PluralRules categories: {"one": "...", "other": "..."}.
 *
 * Static texts carry data-i18n for text and its suffixed variants for title, placeholder,
 * accessible name (data-i18n-label) or metadata content (data-i18n-content).
 * Dynamic texts use t(key, params) for a string or UT(key, params) for an element.
 *
 * The language at load is, in this order: ?lang= in the address, the one chosen in the menu,
 * the country inferred by the server, the first supported browser language, English.
 * ?lang=qps shows accented, lengthened text to reveal missing translations and layout issues.
 * The language chosen in the menu is applied in place: the static texts are re-translated and the
 * modules listen for the ui-language-change event to re-render what they had built.
 */
const catalogFiles = import.meta.glob('../locales/*.json', { eager: true });
const catalogs = new Map(Object.entries(catalogFiles).map(([path, mod]) =>
    [path.match(/([\w-]+)\.json$/)[1], mod.default || mod]));

export const SOURCE_LANGUAGE = 'en';
export const PSEUDO_LANGUAGE = 'qps';
const STORAGE_KEY = 'uiLanguage';
const countryLanguages = new Map([
    ['BD', 'bn'], ['ES', 'es'], ['IN', 'hi'], ['KH', 'km'], ['LA', 'lo'],
    ['LK', 'si'], ['MM', 'my'], ['TH', 'th'],
]);

function readStorage() {
    try { return localStorage.getItem(STORAGE_KEY); } catch (e) { return null; }
}

function chooseLanguage() {
    const param = new URLSearchParams(location.search).get('lang');
    if (param == PSEUDO_LANGUAGE || catalogs.has(param)) return param;
    const stored = readStorage();
    if (catalogs.has(stored)) return stored;
    const country = document.cookie.match(/(?:^|;\s*)tipitaka_country=([A-Z]{2})(?:;|$)/);
    const regionalLanguage = country && countryLanguages.get(country[1]);
    if (catalogs.has(regionalLanguage)) return regionalLanguage;
    for (const tag of navigator.languages || [navigator.language || '']) {
        const code = tag.toLowerCase();
        const base = code.split('-')[0];
        if (catalogs.has(code)) return code;
        if (catalogs.has(base)) return base;
    }
    return SOURCE_LANGUAGE;
}

// mutable: the modules that imported it see the new language (ES module live bindings)
export let uiLanguage = chooseLanguage();
let messages = catalogs.get(uiLanguage) || {};
const sourceMessages = catalogs.get(SOURCE_LANGUAGE);

// languages offered in the menu: [code, name of the language in that language]
export function uiLanguageList() {
    const list = [...catalogs].map(([code, catalog]) => [code, catalog['language.name'] || code]);
    if (uiLanguage == PSEUDO_LANGUAGE) list.push([PSEUDO_LANGUAGE, pseudo('English')]);
    return list;
}

// chosen in the menu: kept for the next visits; the interface is re-translated in place, no reload,
// so that what the reader has open (tabs, dictionary, scan, the reading position) stays as it is
export function setUiLanguage(lang) {
    if (lang != PSEUDO_LANGUAGE && !catalogs.has(lang)) return;
    const url = new URL(location.href);
    try {
        localStorage.setItem(STORAGE_KEY, lang);
        url.searchParams.delete('lang'); // the address no longer chooses the language over the stored one
    } catch (e) {
        url.searchParams.set('lang', lang); // no storage: the language kept for this visit in the address
    }
    if (history.replaceState) history.replaceState(history.state, '', url.href);
    if (lang == uiLanguage) return;
    uiLanguage = lang;
    messages = catalogs.get(lang) || {};
    pluralRules = null; // those of the new locale
    translateStatic(); // the static texts, in the new language
    document.dispatchEvent(new CustomEvent('ui-language-change', { detail: lang }));
}

// Return to the country/browser language instead of retaining a manual choice.
export function setUiLanguageAuto() {
    try { localStorage.removeItem(STORAGE_KEY); } catch (e) { /* storage unavailable */ }
    const url = new URL(location.href);
    url.searchParams.delete('lang');
    if (history.replaceState) history.replaceState(history.state, '', url.href);
    const lang = chooseLanguage();
    if (lang == uiLanguage) return;
    uiLanguage = lang;
    messages = catalogs.get(lang) || {};
    pluralRules = null;
    translateStatic();
    document.dispatchEvent(new CustomEvent('ui-language-change', { detail: lang }));
}

let pluralRules = null;
function pluralCategory(count) {
    if (!pluralRules && typeof Intl == 'object' && Intl.PluralRules) pluralRules = new Intl.PluralRules(locale());
    // without Intl.PluralRules (Chrome before 63) the English rule is used: right for English only
    return pluralRules ? pluralRules.select(count) : (count == 1 ? 'one' : 'other');
}
export function locale() {
    return uiLanguage == PSEUDO_LANGUAGE ? SOURCE_LANGUAGE : uiLanguage;
}
function formatValue(value) {
    if (typeof value == 'number' && typeof Intl == 'object') return new Intl.NumberFormat(locale()).format(value);
    return String(value);
}

// accented, lengthened and bracketed copy of a text; {parameters} are kept as they are
const pseudoLetters = { a: 'á', e: 'ë', i: 'î', o: 'õ', u: 'ü', c: 'ç', n: 'ñ', A: 'Å', E: 'É', I: 'Ï', O: 'Ö', U: 'Û', C: 'Ç', N: 'Ñ' };
function pseudo(text) {
    const accented = text.split(/(\{\w+\})/).map(part => part.startsWith('{') ? part
        : part.replace(/[a-zA-Z]/g, ch => pseudoLetters[ch] || ch)).join('');
    const padding = '~'.repeat(Math.ceil(text.length * 0.35));
    return `[${accented}${padding}]`;
}

function lookup(key) {
    if (uiLanguage == PSEUDO_LANGUAGE) {
        const message = sourceMessages[key];
        if (message && typeof message == 'object') {
            return Object.fromEntries(Object.entries(message).map(([k, v]) => [k, pseudo(v)]));
        }
        return message === undefined ? undefined : pseudo(message);
    }
    return messages[key] !== undefined ? messages[key] : sourceMessages[key];
}

// the interface text for key, with its {parameters} filled in; the key itself if no catalog has it
export function t(key, params = {}) {
    let message = lookup(key);
    if (message === undefined) {
        console.error(`No interface text for the key ${key}`);
        return key;
    }
    if (typeof message == 'object') { // plural forms, chosen by params.count
        message = message[pluralCategory(Number(params.count))] || message.other;
    }
    return message.replace(/\{(\w+)\}/g, (all, name) => params[name] !== undefined ? formatValue(params[name]) : all);
}

// an element with the interface text for key, marked with the interface language (for its font)
export function UT(key, params = {}) {
    const el = document.createElement('i');
    el.className = 'UT';
    el.setAttribute('lang', locale());
    el.textContent = t(key, params);
    return el;
}

// Fill the static texts and attributes in the interface language.
export function translateStatic(root = document) {
    const all = selector => Array.prototype.slice.call(root.querySelectorAll(selector));
    all('[data-i18n]').forEach(el => {
        el.textContent = t(el.getAttribute('data-i18n'));
        el.setAttribute('lang', locale());
    });
    all('[data-i18n-title]').forEach(el => el.setAttribute('title', t(el.getAttribute('data-i18n-title'))));
    all('[data-i18n-label]').forEach(el => el.setAttribute('aria-label', t(el.getAttribute('data-i18n-label'))));
    all('[data-i18n-placeholder]').forEach(el =>
        el.setAttribute('placeholder', ' ' + t(el.getAttribute('data-i18n-placeholder'))));
    all('[data-i18n-content]').forEach(el => el.setAttribute('content', t(el.getAttribute('data-i18n-content'))));
    document.documentElement.setAttribute('lang', locale());
}

// text for an error answered by the server: {code, params} are translated; else a generic message
export function serverMessage(answer, status) {
    if (answer && answer.code && lookup(`server.${answer.code}`) !== undefined) {
        return t(`server.${answer.code}`, answer.params || {});
    }
    return status ? t('server.error', { status }) : t('server.unavailable');
}
