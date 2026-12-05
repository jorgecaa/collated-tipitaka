"use strict";

// The meanings of the roots in the grammar card ("√gam (go)") in the interface language: DPD
// writes them in English. The translations are in data/root-meanings/<language>.json (built from
// root-meanings.tsv by tools/root-meanings/build.mjs), one file per language, loaded the first
// time a card is asked for in that language; the build gives each a hash of its content in its
// name. A meaning the file does not have, or one asked for before the file came, stays in English.

import { getJSON } from './dom.js';
import { uiLanguage } from './i18n.js';

const urls = new Map(Object.entries(import.meta.glob(['../data/root-meanings/*.json'],
    { query: '?url', import: 'default', eager: true })).map(([path, url]) => [path.slice(22, -5), url]));
const files = new Map();   // language → {English: translation}, once loaded
const loading = new Map();   // language → promise

// the file of the interface language asked for (when there is one); resolves when it is there
export function loadRootMeanings(language = uiLanguage) {
    const url = urls.get(language);
    if (!url) return Promise.resolve();
    if (!loading.has(language)) {
        loading.set(language, getJSON(url).then(meanings => { files.set(language, meanings); })
            .catch(() => { loading.delete(language); }));
    }
    return loading.get(language);
}

// "shine, praise" in the interface language, or as it is
export function rootMeaning(meaning) {
    return files.get(uiLanguage)?.[meaning.trim()] || meaning;
}

// whether rootMeaning gives it translated (from the table, an AI translation)
export function rootMeaningTranslated(meaning) {
    return !!files.get(uiLanguage)?.[meaning.trim()];
}
