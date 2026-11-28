"use strict";

// The New Concise Pali-English Dictionary (SuttaCentral, edited by J.R. Bhaddacak; CC BY-SA 4.0),
// shown by the grammar card below DPD's meaning. A copy in ncped/, one file per first two letters
// of the entry (tools/ncped/fetch.py), loaded when a card needs it. The build gives each file a
// hash of its content in its name (kept a year by the browser), and the list of the files and
// their addresses is in the bundle, so that a file is asked for at once, with no request for the
// list first. Entries are lemmas: the card looks them up by the lemma of its DPD entries, not by
// the form in the text. An entry without a definition refers to others (xr), whose definitions
// are shown instead.

import { getJSON } from './dom.js';

// first two letters → address of that file
const urls = new Map(Object.entries(import.meta.glob(['../ncped/*.json', '!../ncped/source.json'],
    { query: '?url', import: 'default', eager: true })).map(([path, url]) => [path.slice(9, -5), url]));
const files = new Map();   // first two letters → promise of the entries of that file (null: none)

const fileOf = lemma => lemma.slice(0, 2);

function load(prefix) {
    if (!files.has(prefix)) {
        const url = urls.get(prefix);
        files.set(prefix, url ? getJSON(url).catch(() => null) : Promise.resolve(null));
    }
    return files.get(prefix);
}

// the files of these lemmas asked for now, so that they are there when their cards are shown
export function preloadNcped(lemmas) {
    lemmas.forEach(lemma => load(fileOf(lemma)));
}

// the records of an entry: an entry with homonyms is one record each
async function records(lemma) {
    const entries = (await load(fileOf(lemma))) || [];
    return entries.filter(e => e.entry == lemma).flatMap(e => e.homonyms || [e]);
}

const asList = value => value ? [].concat(value) : [];

// the senses of a lemma: [{grammar, senses: [text, …]}, …]; [] if the NCPED does not have it
export async function ncpedSenses(lemma) {
    const out = [];
    for (const r of await records(lemma)) {
        let senses = asList(r.definition);
        if (!senses.length) {   // a reference: the definitions of the entries it points to, asked for together
            for (const targets of await Promise.all(asList(r.xr).map(records))) {
                for (const t of targets) senses = senses.concat(asList(t.definition));
            }
        }
        if (senses.length) out.push({ grammar: r.grammar || '', senses });
    }
    return out;
}
