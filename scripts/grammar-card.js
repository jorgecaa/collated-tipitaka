"use strict";

// Grammar card: while the mouse rests on a word of the text, the grammatical record of its
// entries in the Digital Pāḷi Dictionary (lemma, part of speech, meaning, construction, synonyms,
// root, Sanskrit, commentary, then the parsing of this form, grammar, compound). Answered by the
// server from a local extraction of DPD (POST /dpd/cards), not by dpdict.net. The cards of the
// words around the one asked for, in its line, come in the same request, so that the next words
// the mouse rests on need no request of their own (each one is a round trip to the server). On a collated word the
// card joins the apparatus popup when it is ready. A click
// on the card opens the full entry in the dictionary panel. The entries are DPD data, not
// interface text: they stay in Roman script.

import { t, uiLanguage } from './i18n.js';
import { create, empty, append, fromHtml, hide, insertAfter, isVisible, on, prepend, qs, qsa } from './dom.js';
import { cleanWord, toRoman } from './dpd-word.js';
import { grammarCase, grammarNotation } from './dpd-tables.js';
import { apparatusPopup, bindWordZoom, byTouch, dismissOn, placePopup, selecting, visibleRight, wordZoomButton } from './apparatus-popup.js';
import { dpdPanel } from './dpd-panel.js';
import { popupFoot, reportDialog } from './report-dialog.js';
import { ncpedSenses, preloadNcped } from './ncped.js';
import { paliSpanishSenses, preloadPaliSpanish } from './pali-spanish.js';
import { sanskritFieldHtml, sanskritRootHtml } from './sanskrit-words.js';
import { frameBusy, makePopupFrame, pointerNear, popupBar, resetFrame } from './popup-frame.js';
import { appSettings } from './settings.js';
import { paliIn } from './reading-diff.js';
import { TextProcessor } from './pali-script.js';
import { ENGLISH_WORDS } from './sanskrit-script.js';
import { loadRootMeanings, rootMeaning, rootMeaningTranslated } from './root-meanings.js';

const SHOW_DELAY = 400;   // ms the mouse rests on a word before the card opens, time to start a selection first
const HIDE_DELAY = 200;   // ms after leaving, so the pointer can move into the card
const ASK_DELAY = 80;     // ms the mouse rests on a word before its card is asked for: none for the
                          // words it only crosses, and still in time to open at SHOW_DELAY
const BATCH = 64;         // cards asked for together: the word's and those of the words around it
const AHEAD = 3;          // of the words around it, those after it (read next) three times as many
const VISIBLE_PARSINGS = 5;

// a root as DPD writes it: "√bah 2" of class 1 → √bah･1 (its number only tells homonyms apart)
const rootName = e => {
    const root = e.root_key.replace(/\s+\d+$/, '');
    return e.root_group ? `${root}･${e.root_group}` : e.root_key;
};

// DPD's lookup supplies [lemma, pos, parsing]; the Grammar row shows the part of speech and parsing.
function grammarTable(parsings, paliWord) {
    if (!parsings || !parsings.length) return '';
    const rows = parsings.map(([, pos, parsing]) =>
        `<tr><td>${escapeHtml(grammarNotation(pos))}</td><td>${escapeHtml(grammarNotation(parsing, paliWord))}</td></tr>`);
    const visible = rows.slice(0, VISIBLE_PARSINGS).join('');
    const remaining = rows.slice(VISIBLE_PARSINGS).join('');
    const extraRows = remaining ? `<tbody class="gc-grammar-extra" hidden>${remaining}</tbody>` : '';
    const toggle = remaining
        ? `<button class="gc-grammar-toggle" type="button" aria-expanded="false">${escapeHtml(t('ui.see-more'))}</button>` : '';
    return `<table class="gc-grammar-table"><tbody>${visible}</tbody>${extraRows}</table>${toggle}`;
}

// a translated meaning of a root is followed by a red "!" that says, on hover, that it was
// translated with AI: AI_MARK in the row's text, made the mark once the row is HTML
const AI_MARK = '\u0003';
const aiMark = meaning => rootMeaningTranslated(meaning) ? AI_MARK : '';
const aiMarkHtml = () => `<span class="gc-ai-mark" role="img" title="${escapeAttr(t('card.ai-translated'))}" aria-label="${escapeAttr(t('card.ai-translated'))}">${WARNING_SIGN}</span>`;
// the warning triangle of road signs: yellow, a dark border and "!"
const WARNING_SIGN = '<svg viewBox="0 0 24 22" width="1.15em" height="1.05em" aria-hidden="true">'
    + '<path d="M12 1.6 23 20.4H1z" fill="#f5c400" stroke="#1a1a1a" stroke-width="1.6" stroke-linejoin="round"/>'
    + '<rect x="10.9" y="7.4" width="2.2" height="7.2" rx="1.1" fill="#1a1a1a"/><circle cx="12" cy="17.4" r="1.3" fill="#1a1a1a"/></svg>';
// the rows of an entry: interface text key, value
const ROWS = [
    ['card.meaning', e => e.meaning || e.meaning_2],
    ['card.literal', e => e.meaning_lit],
    ['card.derived-from', e => e.derived_from],
    ['card.construction', e => e.construction],
    ['card.synonym', e => e.synonym],
    ['card.antonym', e => e.antonym],
    ['card.root', e => e.root_key && [rootName(e), e.root_sign, e.root_meaning && `(${rootMeaning(e.root_meaning)})${aiMark(e.root_meaning)}`,
        // the base's note in brackets is DPD's notation (√gam + a > gama > gaccha (irreg); caus, pass)
        e.root_base && `· ${e.root_base.replace(/\(([^)]*)\)/g, (all, note) => `(${grammarNotation(note)})`)}`].filter(Boolean).join(' ')],
    ['card.sanskrit', e => e.sanskrit],
    ['card.sanskrit-root', e => e.sanskrit_root && e.sanskrit_root != '-' && [e.sanskrit_root, e.sanskrit_root_class,
        e.sanskrit_root_meaning && `(${rootMeaning(e.sanskrit_root_meaning)})${aiMark(e.sanskrit_root_meaning)}`].filter(Boolean).join(' ')],
    ['card.commentary', e => e.commentary],
    ['card.compound', e => [e.compound_type, e.compound_construction && `(${e.compound_construction})`].filter(Boolean).join(' ')],
    ['card.variant', e => e.variant],
    ['card.notes', e => e.notes],
    // always last, with DPD's grammar table of the form under it
    // as DPD's Grammar row: the grammar, its negation, kind of verb and transitivity, and the case
    // it takes (plus_case already has its "+": "+acc"); its first part left out when it is only the
    // part of speech ("pr", "nt") and the table under it gives it with the form's parsing ("pr 3rd pl")
    // paliWord: the Pāḷi words it names ("from bhikkhati") in the reader's script
    ['card.grammar', (e, paliWord) => {
        const parts = String(e.grammar || '').split(', ').filter(Boolean);
        if (parts[0] == e.pos && e.forms && e.forms.length) parts.shift();
        // "-": DPD's empty transitivity, not shown
        return [...parts, e.neg, e.verb, e.trans].filter(part => part && part != '-').map(part => grammarNotation(part, paliWord)).join(', ')
            + (e.plus_case ? ` (${grammarCase(e.plus_case)})` : '');
    }],
];

// "nandī 1.01" → "nandī": the lemma as other dictionaries write it
const bareLemma = lemma => lemma.replace(/\s+[\d.]+$/, '');

// text as HTML, as the browser writes a text node (and, in an attribute, its quotes)
const escapeHtml = value => String(value == null ? '' : value)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\u00a0/g, '&nbsp;');
const escapeAttr = value => escapeHtml(value).replace(/"/g, '&quot;');

// One line per supplementary entry, with numbered senses and grammar for distinct homonyms.
function supplementHtml(found) {
    const several = found.length > 1;
    return found.map(({ grammar, senses }) => {
        const text = senses.length > 1 ? senses.map((s, k) => `${k + 1}. ${s}`).join('; ') : senses[0];
        return `<div>${escapeHtml(several && grammar ? `(${grammar}) ${text}` : text)}</div>`;
    }).join('');
}

function supplementRow(found, spanish) {
    const title = spanish ? 'Diccionario Pali-Español (2009), edición de Marco Antonio Montava Belda' : t('card.ncped-source');
    const label = spanish ? 'Pāli–español' : t('card.ncped');
    const style = spanish ? 'gc-pali-spanish' : 'gc-ncped';
    return `<tr class="${style}"${spanish ? ' lang="es"' : ''}><td title="${escapeAttr(title)}">${escapeHtml(label)}</td>`
        + `<td>${definitionHtml(supplementHtml(found))}</td></tr>`;
}

function definitionHtml(html) {
    return `<div class="gc-definition">${html}</div>`
        + `<a class="gc-definition-toggle" href="#" aria-expanded="false" hidden>${escapeHtml(t('ui.see-more'))}</a>`;
}

// DPD fields carry a little markup (bold in constructions and commentaries): keep only that
function dpdHtml(text) {
    return escapeHtml(text).replace(/&lt;(\/?)(b|i|br\s*\/?)&gt;/g, '<$1$2>');
}

// the rows whose words are Pāḷi, written in the reader's script
const PALI_ROWS = ['card.derived-from', 'card.construction', 'card.synonym', 'card.antonym', 'card.root',
    'card.commentary', 'card.compound', 'card.variant'];
// rows whose round brackets hold Pāḷi too: the Compound's, the analysis of the compound
const PALI_BRACKETS = ['card.compound'];
const PALI_WORD = /^[a-zāīūṅñṭḍṇḷṃṁ]+$/;
const CAPITAL = /^[A-ZĀĪŪṄÑṬḌṆḶṂ][a-zāīūṅñṭḍṇḷṃṁ]+$/;   // a sentence's first word ("Iti", "So")
// A Pāḷi row in the script: each word of Pāḷi letters converted (a capital only at its start: the
// scripts have no capitals); what is in round brackets (English meanings, sources: "(MNa)",
// "(AN 1.189)"; with brackets, converted too), the tags, the signs (√ + > and the * of a suffix:
// *aka), the ellipses, the numbers, a few English words (ENGLISH_WORDS) and any other word (an abbreviation, Sanskrit ś ṛ ṣ, which the
// Pāḷi scripts lack) as written.
function paliFieldHtml(text, script, brackets = false) {
    if (script == 'ro') return dpdHtml(text);
    return String(text).split(brackets ? /(<\/?(?:b|i|br\s*\/?)>)/ : /(\([^)]*\)|<\/?(?:b|i|br\s*\/?)>)/)
        .map((part, i) => dpdHtml(i % 2 ? part : paliText(part, script))).join('');
}
// the words of a plain text, as paliFieldHtml converts them
function paliText(text, script) {
    if (script == 'ro') return text;
    return text.replace(/[^\s\d+\-–>.,;:!?'’"()[\]√<>/=･·*…]+/g, word => ENGLISH_WORDS.has(word) ? word
        : PALI_WORD.test(word) ? paliIn(word, script)
        : CAPITAL.test(word) ? paliIn(word.toLowerCase(), script) : word);
}

// the numbers of the root rows (the root's group, √har･1; the Sanskrit root's class, √hṛ 1) in the
// digits of the script, outside the tags; the other rows keep theirs (references: AN 1.189)
const ROOT_ROWS = ['card.root', 'card.sanskrit-root'];
function scriptDigits(html, script) {
    if (script == 'ro') return html;
    return html.replace(/(^|>)([^<]*)/g, (all, start, text) =>
        start + text.replace(/\d/g, digit => TextProcessor.basicConvert(digit, script)));
}

class GrammarCard {
    constructor() {
        this.spanish = uiLanguage == 'es';
        this.cache = new Map(); // form → answer, for this visit
        this.pending = new Map(); // form → promise of its answer, while its request is on its way
        this.showTimer = this.hideTimer = null;
        this.showing = 0;       // the latest show: an earlier one still waiting is dropped
        this.asking = null;     // the card about to be asked for: [timer, its promise's resolve]
        this.pinned = false;    // the red pin: it closes only with its close button
    }

    init() {
        this.root = create('div', { id: 'grammar-card' });
        document.body.appendChild(this.root);
        hide(this.root);
        this.root.addEventListener('mouseenter', () => clearTimeout(this.hideTimer));
        this.root.addEventListener('mouseleave', () => { if (!byTouch()) this.scheduleHide(); });
        on(this.root, 'click', '.rp-open', () => { this.hideNow(); reportDialog.open(this.word); });
        // dragged by its bar, resized from its corner, with the red pin and the close button
        makePopupFrame(this.root, {
            handle: '.pf-bar', right: visibleRight,
            onPin: pinned => { this.pinned = pinned; },
            onClose: () => this.close(),
            onEnd: () => { if (!this.root.matches(':hover')) this.scheduleHide(); },
        });
        this.hideZoom = bindWordZoom(this.root, () => this.word);
        dismissOn(this);
        const placeCard = element => {
            const popup = element.closest('#apparatus-popup') ? apparatusPopup : this;
            placePopup(popup.root, popup.word);
        };
        // several entries: one tab each, one entry shown at a time
        on(document.body, 'click', '.gc-tab', (e, tab) => {
            const card = tab.closest('.gc-card');
            qsa('.gc-tab, .gc-entry', card).forEach(el => el.classList.remove('active'));
            tab.classList.add('active');
            const entry = qsa('.gc-entry', card)[Array.prototype.indexOf.call(tab.parentNode.children, tab)];
            if (entry) entry.classList.add('active');
            if (card.closest('.mobile-card')) qsa('.gc-tab', card).forEach(item => item.setAttribute('aria-selected', String(item === tab)));
            else placeCard(tab);
        });
        on(document.body, 'wheel', '.gc-tabs', (e, row) => { // the row of tabs scrolls sideways
            if (row.scrollWidth <= row.clientWidth || !e.deltaY) return;
            row.scrollLeft += e.deltaMode == 1 ? e.deltaY * 20 : e.deltaY;
            e.preventDefault();
        });
        on(document.body, 'popup:layout', '#grammar-card, #apparatus-popup', (e, popup) => {
            qsa('.gc-definition-toggle', popup).forEach(link => {
                const definition = link.previousElementSibling;
                link.hidden = link.getAttribute('aria-expanded') != 'true'
                    && definition.scrollHeight <= definition.clientHeight;
            });
        });
        on(document.body, 'click', '.gc-definition-toggle', (e, link) => {
            e.preventDefault();
            const expanded = link.previousElementSibling.classList.toggle('expanded');
            link.setAttribute('aria-expanded', expanded);
            link.textContent = t(expanded ? 'ui.see-less' : 'ui.see-more');
            if (!link.closest('.mobile-card')) placeCard(link);
        });
        on(document.body, 'click', '.gc-grammar-toggle', (e, button) => {
            const extraRows = qs('.gc-grammar-extra', button.previousElementSibling);
            const expanded = extraRows.hidden;
            extraRows.hidden = !expanded;
            button.setAttribute('aria-expanded', expanded);
            button.textContent = t(expanded ? 'ui.see-less' : 'ui.see-more');
            if (!button.closest('.mobile-card')) placeCard(button);
        });
        apparatusPopup.setSection(word => this.cardFor(word));
        document.addEventListener('ui-language-change', () => this.changeEdition());
    }

    changeEdition() {
        // the card is built again in the new language; DPD's answers are asked for again only
        // when its edition changes (Spanish)
        const spanish = uiLanguage == 'es';
        if (spanish != this.spanish) {
            this.spanish = spanish;
            this.cache = new Map();
            this.pending = new Map();
            this.showing++;
            this.cancelAsking();
        }
        const cache = this.cache;

        const previous = qs('.gc-card', this.root);
        if (previous && isVisible(this.root)) {
            Promise.all([this.lookUp(this.shownForm, this.word), loadRootMeanings()]).then(([answer]) => {
                if (cache !== this.cache || previous.parentNode !== this.root || !isVisible(this.root)) return;
                if (!answer?.entries.length) { previous.remove(); return; }
                const card = this.render(this.shownForm, answer, true);
                this.root.replaceChild(card, previous);
                const bar = qs('.pf-bar', this.root), foot = qs('.gc-foot', this.root);
                if (bar) this.root.replaceChild(popupBar(this.pinned), bar);
                if (foot) this.root.replaceChild(popupFoot(true), foot);
                placePopup(this.root, this.word);
                this.completeSupplement(card, answer, this);
            });
        }

        const popup = apparatusPopup, word = popup.word, showing = popup.showing;
        if (word && isVisible(popup.root)) {
            popup.replaceSection(null);
            this.cardFor(word).then(card => {
                if (card && cache === this.cache && showing === popup.showing && word === popup.word && isVisible(popup.root)) {
                    popup.replaceSection(card);
                }
            });
        }
    }

    // now: asked for from the keyboard (a selected word and Enter), opened at once like a tap
    hover(word, now = false) {
        if (this.pinned) return;   // pinned: it keeps what it shows
        clearTimeout(this.showTimer);
        const showing = ++this.showing;
        this.requestedWord = null;
        if (!now && selecting()) return;   // selecting text: no card over it
        if (word.hasAttribute('abbr')) return;   // an abbreviation (…pe…): not Pali
        // a collated word: in its apparatus popup, unless the apparatus is hidden
        if (word.classList.contains('collated') && !document.body.classList.contains('apparatus-hidden')) { this.hideNow(); return; }
        const form = cleanWord(toRoman(cleanWord(word.textContent)));
        if (!form) return;
        // the same form: the card shown stays, beside this word
        if (this.shownForm == form && isVisible(this.root)) {
            clearTimeout(this.hideTimer);
            if (word != this.word) { this.word = word; placePopup(this.root, word); }
            return;
        }
        // another form: the card shown goes when the hide of the word left comes, unless the new one
        // is ready first; it never stays beside a word the mouse is not on.
        // The card is asked for at once, so that it is there when it opens
        if (now && isVisible(this.root)) {
            hide(this.root);
            this.hideZoom();
        }
        this.requestedWord = word;
        const answer = this.lookUpSoon(form, word, now);
        this.showTimer = setTimeout(() => this.show(word, form, answer, showing, now), now ? 0 : SHOW_DELAY);
    }

    leave() {
        clearTimeout(this.showTimer);
        this.showing++;
        this.requestedWord = null;
        this.cancelAsking();
        this.scheduleHide();
    }

    scheduleHide() {
        clearTimeout(this.hideTimer);
        this.hideTimer = setTimeout(() => {
            if (this.pinned || frameBusy() || this.root.matches(':hover')) return;
            if (pointerNear(this.root)) return this.scheduleHide();   // just past its edge: looked at again
            hide(this.root);
            this.hideZoom();
        }, HIDE_DELAY);
    }

    // its close button: the only way a pinned card closes
    close() {
        this.pinned = false;
        this.hideNow();
    }

    // hidden at once, and whatever was on its way to it dropped
    hideNow() {
        if (this.pinned || frameBusy()) return;
        clearTimeout(this.showTimer);
        clearTimeout(this.hideTimer);
        this.showing++;
        this.requestedWord = null;
        this.cancelAsking();
        hide(this.root);
        this.hideZoom();
    }

    // answer: the promise of DPD's answer, asked for when the mouse came onto the word; the card is
    // shown with it, and the supplementary senses are added when they come
    async show(word, form, answer, showing, now) {
        answer = await answer;
        if (showing !== this.showing) return; // another word or a dismissal came meanwhile
        this.requestedWord = null;
        if (!answer?.entries.length || !word.getClientRects().length || this.pinned) return;
        if (!now && (!word.matches(':hover') || selecting())) return;
        clearTimeout(this.hideTimer);   // the hide of the word left must not take the new card away
        apparatusPopup.hideNow();       // never two popups at once
        this.shownForm = form;
        this.word = word;
        resetFrame(this.root);
        const card = this.render(form, answer, true);
        append(empty(this.root), popupBar(false), card, popupFoot(true));
        placePopup(this.root, word);
        this.completeSupplement(card, answer, this);
    }

    // the card of a collated word, for its apparatus popup; null if DPD knows nothing of it
    async cardFor(word, compact = false) {
        if (!(word.matches && word.matches('w')) || word.hasAttribute('abbr')) return null; // the gap between two words of a lemma, an abbreviation
        const form = cleanWord(toRoman(cleanWord(word.textContent)));
        const cache = this.cache;
        const answer = form && await this.lookUp(form, word);
        if (cache !== this.cache || !answer || !answer.entries.length) return null;
        const card = this.render(form, answer, false, compact);
        if (!compact) this.completeSupplement(card, answer, apparatusPopup);
        return card;
    }

    // The supplementary senses join the card when they come, below
    // DPD's meaning of each entry, as render puts them; popup: the one the card is in, placed again
    completeSupplement(card, answer, popup) {
        if (answer.supplement) return;
        this.addSupplement(answer).then(() => {
            if (!document.documentElement.contains(card)) return;   // another card shown meanwhile
            let added = false;
            qsa('.gc-entry', card).forEach((pane, i) => {
                const found = answer.supplement[i];
                if (!found || !found.length) return;
                const row = fromHtml(supplementRow(found, answer.spanish)), meaning = qs('tr.gc-meaning', pane);
                if (meaning) insertAfter(row, meaning);
                else {
                    const rows = qs('.gc-rows', pane);
                    if (rows) prepend(rows, row);
                }
                added = true;
            });
            if (added && isVisible(popup.root) && popup.word?.getClientRects().length) {
                placePopup(popup.root, popup.word);
            }
        });
    }

    // the answer once the mouse has rested ASK_DELAY on the word (at once for a tap, or when it is
    // known); null if the mouse leaves first or another word is asked for meanwhile
    lookUpSoon(form, word, now = false) {
        this.cancelAsking();
        if (now || this.cache.has(form) || this.pending.has(form) || byTouch()) return this.lookUp(form, word);
        return new Promise(resolve => {
            const timer = setTimeout(() => { this.asking = null; resolve(this.lookUp(form, word)); }, ASK_DELAY);
            this.asking = [timer, resolve];
        });
    }

    cancelAsking() {
        if (!this.asking) return;
        const [timer, resolve] = this.asking;
        this.asking = null;
        clearTimeout(timer);
        resolve(null);
    }

    // the answer for form; word: the word of the text it is on, whose neighbours are asked for with it
    lookUp(form, word) {
        if (this.cache.has(form)) return Promise.resolve(this.cache.get(form));
        if (this.pending.has(form)) return this.pending.get(form);
        const forms = [form, ...this.neighbours(word, form)];
        const pending = this.pending;
        const request = this.fetchCards(forms, this.spanish, this.cache);
        forms.forEach(f => pending.set(f, request.then(cards => cards ? cards[f] : null)));
        const answer = pending.get(form);
        request.then(() => forms.forEach(f => pending.delete(f)));
        return answer;
    }

    // the forms of the other words of word's line, nearest first, those after it more than those
    // before; without the ones known or on their way, at most BATCH - 1
    neighbours(word, form) {
        const line = word && word.closest && word.closest('.line-text');
        if (!line) return [];
        const words = line.getElementsByTagName('w'), at = Array.prototype.indexOf.call(words, word);
        if (at < 0) return [];
        const found = [], seen = new Set([form]);
        const take = w => {
            const f = cleanWord(toRoman(cleanWord(w.textContent)));
            if (f && !seen.has(f) && !this.cache.has(f) && !this.pending.has(f)) found.push(f);
            seen.add(f);
        };
        let after = at + 1, before = at - 1;
        while (found.length < BATCH - 1 && (after < words.length || before >= 0)) {
            for (let k = 0; k < AHEAD && after < words.length && found.length < BATCH - 1; k++) take(words[after++]);
            if (before >= 0 && found.length < BATCH - 1) take(words[before--]);
        }
        return found;
    }

    // {form: answer} for the forms, each kept; null if the server could not be reached (nothing
    // kept: asked for again next time)
    async fetchCards(forms, spanish, cache) {
        try {
            // the meanings of the roots in the interface language come with the first cards
            const [resp] = await Promise.all([fetch(spanish ? '/dpd/cards?lang=es' : '/dpd/cards', {
                method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ forms })
            }), loadRootMeanings()]);
            if (!resp.ok) {
                console.warn(`grammar cards for ${forms[0]}…: ${resp.status}`);
                return null;
            }
            const answer = await resp.json();
            const cards = {};
            forms.forEach(f => {
                cards[f] = { entries: answer.cards[f] || [], grammar: (answer.grammar || {})[f] || [],
                    version: answer.version, spanish };
                cache.set(f, cards[f]);
            });
            // Start the supplemental lookup without holding up the first card.
            const lemmas = forms.flatMap(f => cards[f].entries.map(e => bareLemma(e.lemma)));
            if (spanish && lemmas.length) preloadPaliSpanish();
            if (!spanish) preloadNcped(lemmas);
            return cards;
        } catch (e) {
            console.warn(`grammar cards for ${forms[0]}…: ${e}`);
            return null;
        }
    }

    // The supplemental senses are kept with the DPD answer for the current interface language.
    async addSupplement(answer) {
        const senses = answer.spanish ? paliSpanishSenses : ncpedSenses;
        answer.supplement = await Promise.all(answer.entries.map(e => senses(bareLemma(e.lemma))));
    }

    // the card as one HTML string, parsed once (building it element by element took
    // most of the time of showing it)
    render(form, answer, standalone = false, compact = false) {
        const several = answer.entries.length > 1, tabs = [], panes = [];
        const zoom = standalone ? wordZoomButton().outerHTML : '';
        const script = appSettings.get('paliScript'), paliWord = text => paliText(text, script);
        answer.entries.forEach((e, i) => {
            const active = i == 0 ? ' active' : '';
            // the lemma ("viharati 1", "nijjhattiṃ upagacchati") in the reader's script, its number in the script's digits
            const lemma = scriptDigits(escapeHtml(paliText(e.lemma, script)), script);
            tabs.push(compact ? `<button type="button" role="tab" aria-selected="${i == 0}" class="gc-tab${active}">${lemma}</button>`
                : `<span class="gc-tab${active}">${lemma}</span>`);
            let rows = '';
            ROWS.forEach(([key, value]) => {
                if (compact && !['card.meaning', 'card.construction', 'card.grammar'].includes(key)) return;
                const text = value(e, paliWord);
                if (text || (key == 'card.grammar' && answer.grammar && answer.grammar.length)) {
                    // the words of the Sanskrit fields marked: a double click looks them up in the MW
                    const field = key == 'card.sanskrit' ? sanskritFieldHtml(text, script)
                        : key == 'card.sanskrit-root' ? sanskritRootHtml(text, script)
                        : PALI_ROWS.includes(key) ? paliFieldHtml(text, script, PALI_BRACKETS.includes(key)) : dpdHtml(text);
                    const html = ROOT_ROWS.includes(key) ? scriptDigits(field, script).split(AI_MARK).join(aiMarkHtml()) : field;
                    const value = key == 'card.meaning' ? definitionHtml(html)
                        : key == 'card.grammar' ? html + grammarTable(answer.grammar, paliWord) : html;
                    rows += `<tr class="gc-${key.slice(5)}"><td>${escapeHtml(t(key))}</td><td>${value}</td></tr>`;
                }
                if (!compact && key == 'card.meaning' && answer.supplement && answer.supplement[i].length) {
                    rows += supplementRow(answer.supplement[i], answer.spanish);
                }
                if (!compact && key == 'card.meaning' && answer.spanish && e.meaning_en) {
                    rows += `<tr class="gc-meaning-en"><td>DPD en inglés</td><td lang="en">${definitionHtml(dpdHtml(e.meaning_en))}</td></tr>`;
                }
            });
            panes.push(`<div class="gc-entry${active}"><div class="gc-head"><span><span class="gc-lemma">${lemma}</span>${zoom}</span></div>`
                + `<table class="gc-rows">${rows}</table></div>`);
        });
        // the entries are stacked: the card keeps the size of the largest whichever is shown
        return fromHtml(`<div class="gc-card" form="${escapeAttr(form)}" title="${escapeAttr(t('card.open-panel'))}">`
            + `<div class="gc-tabs"${compact ? ' role="tablist"' : ''}${several ? '' : ' style="display: none;"'}>${tabs.join('')}</div>`
            + `<div class="gc-panes">${panes.join('')}</div></div>`);
    }
}

export const grammarCard = new GrammarCard();
