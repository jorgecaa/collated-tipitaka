"use strict";

// The DPD tab of the dictionary panel laid out from DPD's data (GET /dpd/entry, server/dpd/panel.go),
// written for the reader: DPD's own page templates are CC BY-NC-SA and are not used. What DPD keeps
// as ready HTML (inflection and frequency tables, families, the tables of a root) is asked for
// when its section is opened (GET /dpd/part) and shown as DPD writes it. The entries are DPD's
// data and stay in English; the labels and buttons are interface text.
//
// renderAnswer(answer) → the HTML of the entries, with the sections closed. There is no list of them
// above, as DPD's: it repeated the line under each heading (Jorge, 2026-12-14). A section that comes from the
// server carries its address in data-part; the panel (dpd-panel.js) fetches it when it opens.

import { t } from './i18n.js';
import { baseNotes, grammarCase, grammarNotation, inflectionPattern } from './dpd-tables.js';
import { sanskritFieldHtml, sanskritRootHtml } from './sanskrit-words.js';
import { paliFieldHtml, paliMarkedHtml, paliText, scriptDigits } from './pali-fields.js';
import { appSettings } from './settings.js';

const esc = value => String(value == null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// DPD's fields carry a little markup (bold in examples and constructions, line breaks): only that is kept
const markup = text => esc(text).replace(/&lt;(\/?)(b|i|br\s*\/?)&gt;/g, '<$1$2>').replace(/\r?\n/g, '<br>');

// "dhamma 1.01" → "dhamma"
const bare = lemma => String(lemma || '').replace(/\s+[\d.]+$/, '');

// the parts of speech conjugated (verbs), the others are declined
const VERBS = new Set(['pr', 'aor', 'fut', 'opt', 'imp', 'cond', 'perf', 'imperf']);

// a lemma or a root (purisa 2, √gam 1) as a heading: in the reader's script, its number in the script's digits
function headword(text) {
    const script = appSettings.get('paliScript');
    return scriptDigits(esc(paliText(String(text || ''), script)), script);
}

// a word that, clicked, is looked up in the panel
const searchLink = (word, text = word) => `<a class="dpd-search-word" href="#" data-word="${esc(word)}">${esc(text)}</a>`;

// a section: its button and its box (closed); part: the address of its content on the server;
// popup: the box opens in a popup over the page, not unfolded in the entry (dpd-panel.js)
function section(id, label, html, { name = '', part = '', popup = false } = {}) {
    const named = name ? ` name="${name}-button"` : '', box = name ? ` name="${name}-div"` : '';
    return {
        button: `<a class="dpd-button" href="#"${named} data-target="${esc(id)}">${esc(label)}</a>`,
        box: `<div id="${esc(id)}"${box} class="dpd content hidden${popup ? ' dpd-popup-section' : ''}"${part ? ` data-part="${esc(part)}"` : ''}>${html}</div>`,
    };
}

const partOf = params => Object.keys(params).map(k => `${k}=${encodeURIComponent(params[k])}`).join('&');

// a table of label / value rows, only the rows with a value (DPD writes - for none)
// the Sanskrit fields carry a class: a word chosen in them is looked up in the MW (dpd-panel.js)
const SANSKRIT_FIELDS = ['card.sanskrit', 'card.sanskrit-root'];
function rows(list) {
    return list.filter(([, value]) => value && value != '-').map(([key, value]) =>
        `<tr data-field="${key}"><th>${esc(t(key))}</th><td${SANSKRIT_FIELDS.includes(key) ? ' class="dpd-sanskrit"' : ''}>${value}</td></tr>`).join('');
}

// ---------- entries ----------

function entrySummary(e) {
    const meaning = e.meaning_1 ? `<b>${markup(e.meaning_1)}</b>` : markup(e.meaning_2 || '');
    const lit = e.meaning_lit ? `; ${esc(t('dpd.lit'))} ${markup(e.meaning_lit)}` : '';
    return `${esc(grammarNotation(e.pos))}${e.plus_case ? ` (${esc(grammarCase(e.plus_case))})` : ''}. ${meaning}${lit}`;
}

// the rows of the Grammar section: the Pāḷi in the reader's script, as in the grammar card
// (pali-fields.js: the words of Pāḷi letters; English meanings in brackets, signs and
// abbreviations as DPD writes them); the numbers of the lemma and the root in the script's digits
function grammarRows(e) {
    const script = appSettings.get('paliScript');
    const pali = (text, brackets = false) => paliFieldHtml(text || '', script, brackets);
    // √gam･1 a (go): the root, its class, its sign and its meaning
    const root = e.root_key ? [`${pali(String(e.root_key).replace(/\s+\d+$/, ''))}${e.root_group ? `<sup>･</sup>${scriptDigits(esc(e.root_group), script)}` : ''}`,
        pali(e.root_sign || ''), e.root_meaning ? `(${esc(e.root_meaning)})` : ''].filter(Boolean).join(' ') : '';
    // "-": DPD's empty transitivity, not shown
    // the Pāḷi words the grammar names ("from bhikkhati") in the reader's script too
    const paliWord = text => paliText(text, script);
    const grammar = [e.grammar, e.neg, e.verb, e.trans].filter(part => part && part != '-').map(part => grammarNotation(part, paliWord)).join(', ')
        + (e.plus_case ? ` (${grammarCase(e.plus_case)})` : '');
    const compound = [e.compound_type, e.compound_construction && `(${e.compound_construction})`].filter(Boolean).join(' ');
    return rows([
        ['dpd.field-lemma', scriptDigits(esc(paliText(e.lemma_1 || '', script)), script)],
        ['card.grammar', esc(grammar)],
        ['card.derived-from', pali(e.derived_from)],
        ['dpd.field-root-family', pali(e.family_root ? `${e.family_root}` : '')],
        ['card.root', root],
        ['dpd.field-base', pali(baseNotes(e.root_base))],
        ['card.construction', pali(e.construction).replace(/\r?\n/g, '<br>')],
        ['dpd.field-derivative', [pali(e.derivative), e.suffix && `(${pali(e.suffix)})`].filter(Boolean).join(' ')],
        ['dpd.field-phonetic', markup(e.phonetic || '')],
        ['card.compound', pali(compound, true)],
        ['card.antonym', pali(e.antonym)],
        ['card.synonym', pali(e.synonym)],
        ['card.variant', pali(e.variant)],
        ['dpd.field-variant-phonetic', pali(e.var_phonetic)],
        ['dpd.field-variant-text', pali(e.var_text)],
        ['card.commentary', pali(e.commentary).replace(/\r?\n/g, '<br>')],
        ['card.notes', markup(e.notes || '')],
        ['dpd.field-cognate', esc(e.cognate)],
        ['dpd.field-non-ia', esc(e.non_ia)],
        ['card.sanskrit', e.sanskrit ? `<i>${sanskritFieldHtml(e.sanskrit, script)}</i>` : ''],
        ['dpd.field-stem', [pali(e.stem), esc(inflectionPattern(e.pattern || '', paliWord))].filter(Boolean).join(' ')],
        ['dpd.field-origin', esc(e.origin)],
        ['dpd.field-link', e.link ? String(e.link).split(/\s+/).filter(l => /^https?:\/\//.test(l))
            .map(l => `<a href="${esc(l)}" target="_blank" rel="noopener">${esc(l)}</a>`).join('<br>') : ''],
    ]);
}

// the examples, their Pāḷi in the reader's script (a bold part of a word kept: paliMarkedHtml), the
// name of their sutta too; the reference (MN43, VIN1.2.1) as DPD writes it
function examples(e) {
    const script = appSettings.get('paliScript');
    return [1, 2].filter(n => e[`example_${n}`]).map(n => `<p>${paliMarkedHtml(String(e[`example_${n}`]).replace(/\r?\n/g, '<br>'), script)}</p>`
        + `<p class="sutta">${[esc(e[`source_${n}`]), scriptDigits(esc(paliText(e[`sutta_${n}`] || '', script)), script)].filter(Boolean).join(' ')}</p>`).join('');
}

// the families of an entry: one section per kind, with the family or families of that kind
const FAMILY_BUTTONS = [['root', 'dpd.button-root-family'], ['word', 'dpd.button-word-family'],
    ['compound', 'dpd.button-compound-family'], ['idiom', 'dpd.button-idioms'], ['set', 'dpd.button-sets']];

function entryHtml(e) {
    const id = `dpd-entry-${e.id}`, sections = [];
    sections.push(section(`${id}-grammar`, t('dpd.button-grammar'), `<table class="grammar">${grammarRows(e)}</table>`,
        { name: 'grammar' }));
    if (e.example_1) sections.push(section(`${id}-examples`, t('dpd.button-examples'), examples(e), { name: 'example' }));
    if (e.has_inflections) {
        sections.push(section(`${id}-inflections`, t(VERBS.has(e.pos) ? 'dpd.button-conjugation' : 'dpd.button-declension'),
            '', { part: partOf({ kind: 'inflections', id: e.id }), popup: true }));
    }
    FAMILY_BUTTONS.forEach(([kind, label]) => {
        const keys = (e.families || {})[kind] || [];
        if (!keys.length) return;
        // several families of one kind (sets, compounds): one after another in the section
        sections.push(section(`${id}-${kind}`, t(label), '',
            { part: keys.map(key => partOf({ kind: 'family', type: kind, key })).join('|') }));
    });
    if (e.has_frequency) sections.push(section(`${id}-frequency`, t('dpd.button-frequency'), '',
        { part: partOf({ kind: 'frequency', id: e.id }), popup: true }));
    return `<h3 class="dpd" id="${id}">${headword(e.lemma_1)}</h3>`
        + `<div class="dpd summary"><p>${entrySummary(e)}${e.construction ? ` [${paliFieldHtml(String(e.construction).split('\n')[0], appSettings.get('paliScript'))}]` : ''}</p></div>`
        + `<div class="button-box">${sections.map(s => s.button).join('')}</div>`
        + sections.map(s => s.box).join('');
}

// ---------- roots ----------

function rootHtml(r) {
    const id = `dpd-root-${r.root}`, sections = [];
    // √gam･1 a (go): the root, its class, its sign and its meaning
    const meaning = [`${headword(r.root)}${r.root_group ? `<sup>･</sup>${headword(r.root_group)}` : ''}`, headword(r.root_sign || ''),
        r.root_meaning ? `(${esc(r.root_meaning)})` : ''].filter(Boolean).join(' ');
    sections.push(section(`${id}-grammar`, t('dpd.button-root'), `<table class="grammar">${rows([
        ['dpd.field-root-meaning', esc(r.root_meaning)],
        ['dpd.field-root-in-compounds', esc(r.root_in_comps)],
        ['dpd.field-root-example', esc(r.root_example)],
        ['card.sanskrit-root', sanskritRootHtml([r.sanskrit_root, r.sanskrit_root_class, r.sanskrit_root_meaning && `(${r.sanskrit_root_meaning})`]
            .filter(Boolean).join(' '))],
        ['dpd.field-dhatupatha', esc([r.dhatupatha_num, r.dhatupatha_root, r.dhatupatha_pali, r.dhatupatha_english]
            .filter(v => v && v != '-').join(' '))],
        ['dpd.field-dhatumanjusa', esc([r.dhatumanjusa_num, r.dhatumanjusa_root, r.dhatumanjusa_pali, r.dhatumanjusa_english]
            .filter(v => v && v != '-').join(' '))],
        ['dpd.field-dhatumala', esc([r.dhatumala_root, r.dhatumala_pali, r.dhatumala_english].filter(v => v && v != '-').join(' '))],
        ['dpd.field-panini', esc([r.panini_root, r.panini_sanskrit, r.panini_english].filter(v => v && v != '-').join(' '))],
        ['card.notes', markup(r.note || '')],
    ])}</table>`, { name: 'grammar' }));
    if (r.has_info) sections.push(section(`${id}-info`, t('dpd.button-root-info'), '', { part: partOf({ kind: 'root-info', root: r.root }) }));
    if (r.has_matrix) sections.push(section(`${id}-matrix`, t('dpd.button-root-matrix'), '', { part: partOf({ kind: 'root-matrix', root: r.root }) }));
    if ((r.families || []).length) {
        sections.push(section(`${id}-families`, t('dpd.button-root-families'), '',
            { part: r.families.map(key => partOf({ kind: 'family', type: 'root', key })).join('|') }));
    }
    return `<h3 class="dpd" id="${esc(id)}">${headword(r.root)}</h3>`
        + `<div class="dpd summary"><p>${meaning}</p></div>`
        + `<div class="button-box">${sections.map(s => s.button).join('')}</div>`
        + sections.map(s => s.box).join('');
}

// ---------- what DPD says of the word besides its entries ----------

// a block with a heading, open: the parsings, deconstructions, variants…
// title: text, or { html } already escaped
const block = (id, title, html) => `<h3 class="dpd" id="${esc(id)}">${title.html || esc(title)}</h3><div class="dpd">${html}</div>`;

function grammarDict(w) {
    const head = `<tr><th id="col1">${esc(t('dpd.col-word'))}</th><th id="col2">${esc(t('dpd.col-pos'))}</th>`
        + `<th id="col3">${esc(t('dpd.col-parsing'))}</th></tr>`;
    // the word in the reader's script (the link looks up its Roman form), and the Pāḷi its parsing names
    const script = appSettings.get('paliScript'), paliWord = text => paliText(text, script);
    const body = w.grammar.map(([lemma, pos, parsing]) =>
        `<tr><td>${searchLink(lemma, paliWord(lemma))}</td><td>${esc(grammarNotation(pos))}</td><td>${esc(grammarNotation(parsing, paliWord))}</td></tr>`).join('');
    return `<table class="grammar_dict"><thead>${head}</thead><tbody>${body}</tbody></table>`;
}

function variants(v) {
    const lines = [];
    Object.keys(v).forEach(edition => Object.keys(v[edition]).forEach(book => (v[edition][book] || []).forEach(
        ([context, reading]) => lines.push(`<tr><td>${esc(edition)}</td><td>${esc(book)}</td><td>${esc(context)}</td>`
            + `<td>${esc(reading)}</td></tr>`))));
    return `<table class="variants">${lines.join('')}</table>`;
}

// grammar: only the block of the form's grammar (shown first, above the entries: Jorge, 2026-12-14), or all but it
function wordBlocks(w, grammar = false) {
    const key = w.key, out = [];
    // the form in the reader's script in the blocks where it is Pāḷi; the abbreviations, the help
    // and the English–Pāḷi words (an English word may be of Pāḷi letters: man) as DPD writes them
    const inScript = text => paliText(text, appSettings.get('paliScript'));
    const shown = inScript(key);
    const add = (kind, title, html) => { if ((kind == 'grammar') == grammar) out.push(block(`dpd-${kind}-${key}`, title, html)); };
    if (w.abbrev) {
        const a = w.abbrev;
        add('abbrev', t('dpd.abbreviation', { word: key }), `<table class="help">${rows([
            ['dpd.field-meaning', esc(a.meaning)], ['dpd.field-pali', esc(a['pāli'])],
            ['dpd.field-example', markup(a.example || '')], ['dpd.field-explanation', esc(a.explanation)]])}</table>`);
    }
    if (w.abbrev_other && w.abbrev_other.length) {
        add('abbrev-other', t('dpd.abbreviation', { word: key }), w.abbrev_other.map(a =>
            `<p><b>${esc(a.source)}</b> ${esc(a.meaning)}${a.notes ? ` (${esc(a.notes)})` : ''}</p>`).join(''));
    }
    if (w.help) add('help', t('dpd.help', { word: key }), `<p>${markup(w.help)}</p>`);
    if (w.deconstructor && w.deconstructor.length) {
        add('deconstructor', t('dpd.deconstructor', { word: shown }),
            w.deconstructor.map(d => `<p>${esc(paliText(d, appSettings.get('paliScript')))}</p>`).join(''));
    }
    if (w.grammar && w.grammar.length) add('grammar', { html: esc(t('dpd.grammar-dict', { word: '\u0001' })).replace('\u0001', `<span class="dpd-grammar-word">${esc(shown)}</span>`) },
        grammarDict(w));
    if (w.spelling && w.spelling.length) {
        add('spelling', t('dpd.spelling', { word: shown }), `<p>${w.spelling.map(s => searchLink(s, inScript(s))).join(', ')}</p>`);
    }
    if (w.see && w.see.length) {
        add('see', t('dpd.see', { word: shown }), `<p>${w.see.map(s => searchLink(s, inScript(s))).join(', ')}</p>`);
    }
    if (w.variant && Object.keys(w.variant).length) add('variants', t('dpd.variants', { word: shown }), variants(w.variant));
    if (w.epd && w.epd.length) {
        add('epd', t('dpd.english', { word: key }), w.epd.map(([lemma, pos, meaning]) =>
            `<p>${searchLink(bare(lemma), lemma)} ${esc(pos)}. ${esc(meaning)}</p>`).join(''));
    }
    return out.join('');
}

// ---------- the whole answer ----------

// the HTML of an answer of GET /dpd/entry: the entries, the roots and the blocks of the word itself;
// empty if nothing was found
export function renderAnswer(answer) {
    const words = answer.words || [];
    return words.map(w => wordBlocks(w, true)).concat((answer.entries || []).map(entryHtml), (answer.roots || []).map(rootHtml),
        words.map(w => wordBlocks(w))).join('');
}

// the words DPD knows that begin like the word looked up, when it does not know the word
export function suggestionsHtml(word, suggestions) {
    if (!suggestions || !suggestions.length) return '';
    return `<p>${esc(t('dpd.suggestions', { word }))}</p><p>${suggestions.map(s => searchLink(s)).join(' · ')}</p>`;
}
