"use strict";

// The search, laid out as in the Digital Pali Reader: the form in the Search tab of the sidebar
// (side-tabs.js), a query of words, wildcards or regular expressions sent to POST /search
// (server/search, docs/search/DESIGN.md), and its hits, as a keyword-in-context list, in a tab of the
// text area (PitakaTabs.showSpecial). Opening a hit shows its text in the preview tab
// (PitakaTabs.openPreview), so that the text being read stays in its own tab. The query is kept in the
// address (?q=…), so that a reload or a shared link gives the same results.

import { PT, PT_REFRESH, appSettings } from './settings.js';
import { t, UT, serverMessage, translateStatic } from './i18n.js';
import { TextProcessor } from './pali-script.js';
import { PitakaTree } from './pitaka-tree.js';
import { titleStorage, SearchFilter, TSE, fileNameFilter } from './search-common.js';
import { Util, vManager } from './util.js';
import { qs, qsa, create, append, empty, on, isVisible } from './dom.js';
import { sideTabs } from './side-tabs.js';
import { grammarCard } from './grammar-card.js';
import { byTouch } from './apparatus-popup.js';

// the hits come in batches of this many (the most the server gives at once), all of them in one
// list as in the Digital Pali Reader: the next batch is asked for as the list nears its end
const PAGE_SIZE = 200;
const MORE_PX = 800; // from the end of the list, the next batch is asked for
const DELAY_MS = 500; // after the last key, before the query is sent

// runs of letters in other scripts than Roman: converted to Roman, the rest (Roman letters, the
// wildcards and the signs of a regular expression) left as typed
const otherScript = /[^\u0000-ɏḀ-ỿ]+/g;
export function romanQuery(text) {
    return text.normalize('NFC')
        .replace(otherScript, run => TextProcessor.basicConvert(TextProcessor.convertFromMixed(run), 'ro'))
        .replace(/[‌‍]/g, '').replace(/ṁ/g, 'ṃ').toLowerCase().replace(/\s+/g, ' ').trim();
}

// Pali words of a hit or of the list of forms: PT, but in Roman without the capital letter that
// starts a sentence, as these are pieces of one
function PW(text) {
    const el = PT(text);
    if (appSettings.get('paliScript') == 'ro') el.textContent = TextProcessor.basicConvert(text, 'ro');
    return el;
}

// The search is always in the text (Bᵉ) and in the variant readings of the editions checked (the
// apparatus); with none checked, in the text only.
const WITNESSES = ['Ce', 'Ee', 'Se', 'Ke', 'Ms'];
const SIGLA = { Ce: 'Cᵉ', Ee: 'Eᵉ', Se: 'Sᵉ', Ke: 'Kᵉ', Ms: 'Mᵉ' };

// letters taken as the same (server/search/equiv.go), with their letter in the address
const EQUIVALENCES = { bv: 'v', pb: 'b', gem: 'g', long: 'l', retro: 't' };

// exact: false, the search by the start of the word, as the Digital Pali Reader: a word in the corpus
// is found typed by its stem (karaṇīya finds karaṇīyaṃ, karaṇīyanti…); whole word on request
// OPTIONS_VERSION is raised when one of these defaults changes: options saved before it take the
// new default once, and keep the rest
const OPTIONS_VERSION = 3;
const defaults = { version: OPTIONS_VERSION, mode: 'words', exact: false, phrase: true, order: true,
    distance: 10, sort: 'book', wit: WITNESSES, equiv: [], pair: ['', ''] };

class SearchClient {
    init(appTree, appTabs) {
        this.appTree = appTree;
        this.appTabs = appTabs;
        this.root = qs('#side-pane-search');
        this.sidebar = qs('#pitaka-tree-panel');
        this.input = qs('#search-query', this.root);
        this.buildResults();
        const saved = Object.assign({}, appSettings.get('search-options') || {});
        if (!(saved.version >= 2)) delete saved.exact; // saved with an older default
        // saved before Kᵉ was searched: every edition then means every edition now
        if (!(saved.version >= 3) && saved.wit && saved.wit.length == WITNESSES.length - 1) delete saved.wit;
        saved.version = OPTIONS_VERSION;
        this.options = Object.assign({}, defaults, saved);
        this.timer = 0;
        this.sent = '';      // the last request sent, to send it once
        this.answer = null;

        const filter = appSettings.get('search-filter') || titleStorage.topParentsInfo.map(info => info[TSE.id]);
        this.filterParents = filter;
        this.filter = new SearchFilter(qs('#search-collection-list', this.root), titleStorage.topParentsInfo, filter, this);
        // the Pāḷi of the form (the names of the collections) follows the script of a new interface language
        document.addEventListener('ui-language-change', () => PT_REFRESH(this.root));

        this.showOptions();
        this.registerEvents();
    }
    // the content of the tab of the hits, kept while that tab is closed: the state of the query, the
    // forms found, the order, the hits and the pages, as the result pane of the Digital Pali Reader
    buildResults() {
        const option = (value, key) => {
            const el = create('option', { value, class: 'UT', 'data-i18n': key });
            el.textContent = t(key);
            return el;
        };
        this.status = create('div', { id: 'search-status', class: 'search-status', role: 'status', 'aria-live': 'polite' });
        this.formsList = create('div', { id: 'search-forms', class: 'sf-card-body' });
        this.formsCard = create('div', { class: 'sf-card search-forms-card' }, this.formsList);
        this.sortSelect = create('select', { id: 'search-sort', class: 'sf-control sf-select' },
            option('book', 'search.sort-book'), option('left', 'search.sort-left'), option('right', 'search.sort-right'));
        const sortLabel = UT('search.sort');
        sortLabel.setAttribute('data-i18n', 'search.sort'); // re-translated when the interface language changes
        this.results = create('ol', { id: 'search-results', class: 'search-hits' });
        this.pager = create('div', { id: 'search-pager', class: 'search-pager', role: 'status' }); // how many are shown
        this.resultsRoot = create('div', { class: 'search-results-pane' },
            create('div', { class: 'search-progress', 'aria-hidden': 'true' }, create('div', { class: 'search-progress-bar' })),
            this.status, this.formsCard,
            create('label', { class: 'search-sort' }, sortLabel, document.createTextNode(' '), this.sortSelect),
            create('div', { class: 'sf-card search-hits-card' }, this.results),
            this.pager);
        this.formsCard.style.display = 'none';
        document.addEventListener('ui-language-change', () => this.onLanguageChange());
    }
    registerEvents() {
        const button = qs('#search-button');
        button.addEventListener('mousedown', e => e.stopPropagation()); // not a press outside the sidebar, which hides it where it overlays
        button.addEventListener('click', () => this.toggle());
        // the button is pressed while the Search tab of the sidebar is shown
        sideTabs.onChange(() => this.updateButton());
        if (window.MutationObserver) new MutationObserver(() => this.updateButton()).observe(this.sidebar, { attributes: true, attributeFilter: ['style'] });
        qs('#search-form', this.root).addEventListener('submit', e => {
            e.preventDefault();
            this.wantTab = true; // Enter or the button: the tab of the hits is opened and shown
            this.sent = '';
            this.schedule(0);
            // where the sidebar covers the text it is hidden, so that the hits are seen
            if (getComputedStyle(this.sidebar).position == 'absolute') vManager.hideTree();
        });
        this.input.addEventListener('input', () => {
            this.schedule(DELAY_MS);
        });
        on(this.root, 'click', '.search-mode button', (e, button) => {
            this.setOption('mode', button.getAttribute('value'));
        });
        on(this.root, 'change', '.search-witness input', () =>
            this.setOption('wit', qsa('.search-witness input', this.root).filter(box => box.checked).map(box => box.name)));
        on(this.root, 'change', '.search-option input[type=checkbox]', (e, box) => this.setOption(box.name, box.checked));
        on(this.root, 'change', '.search-equiv input', () =>
            this.setOption('equiv', qsa('.search-equiv input', this.root).filter(box => box.checked).map(box => box.name)));
        // the pair is sent once both of its sides are written
        const pair = () => this.setOption('pair', [qs('#search-pair-a', this.root).value.trim(), qs('#search-pair-b', this.root).value.trim()]);
        qsa('.search-pair input', this.root).forEach(box => box.addEventListener('input', () => {
            clearTimeout(this.pairTimer);
            this.pairTimer = setTimeout(pair, DELAY_MS);
        }));
        qs('#search-distance', this.root).addEventListener('change', e => {
            const d = Math.round(Number(e.target.value));
            if (d >= 1 && d <= 99) this.setOption('distance', d);
            else e.target.value = this.options.distance;
        });
        this.sortSelect.addEventListener('change', e => this.setOption('sort', e.target.value));
        // the tab of the hits scrolls: near its end, the next batch
        document.addEventListener('scroll', e => {
            if (e.target === this.resultsRoot.parentElement) this.maybeMore();
        }, true);
        // the grammar card on the words of the paragraphs, as on the text (a tap opens the hit instead)
        on(this.results, 'mouseenter', 'w', (e, word) => { if (!byTouch()) grammarCard.hover(word); });
        on(this.results, 'mouseleave', 'w', () => { if (!byTouch()) grammarCard.leave(); });
        on(this.results, 'click', '.search-hit', (e, hit) => {
            // a click on the grammar card's word that the reader is selecting does not open the hit
            if (window.getSelection && !window.getSelection().isCollapsed) return;
            this.openHit(e, hit);
        });
        on(this.results, 'auxclick', '.search-hit', (e, hit) => e.button == 1 && this.openHit(e, hit));
        on(this.results, 'keydown', '.search-hit', (e, hit) => {
            if (e.key == 'Enter' || e.key == ' ') {
                e.preventDefault();
                this.openHit(e, hit);
            }
        });
    }
    // the Search button: the sidebar on its Search tab; again, the sidebar hidden
    toggle() {
        if (this.formShown()) vManager.hideTree();
        else this.open();
    }
    formShown() {
        return isVisible(this.sidebar) && sideTabs.current == 'search';
    }
    open() {
        if (!isVisible(this.sidebar)) vManager.showTree();   // first: shown, the sidebar is on the tree
        sideTabs.select('search');
        this.input.focus();
    }
    updateButton() {
        const shown = this.formShown(), button = qs('#search-button');
        button.classList.toggle('active', shown);
        button.setAttribute('aria-expanded', String(shown));
    }
    // the tab of the hits, named by the query; activate: opened and shown, else only updated if open
    showResults(activate) {
        const label = create('span', { class: 'tab-label' }, this.input.value.trim() || t('search.title'));
        const icon = create('i', { class: 'icon icon-search icon-fw tab-icon', 'aria-hidden': 'true' });
        return this.appTabs.showSpecial('search', icon, label, t('search.title'), this.resultsRoot, activate);
    }
    setOption(name, value) {
        this.options[name] = value;
        appSettings.set('search-options', this.options);
        this.showOptions();
        this.schedule(0);
    }
    filterChanged(parents) {
        this.filterParents = parents;
        appSettings.set('search-filter', parents);
        this.schedule(0);
    }
    // the options that apply to the query as it is: whole word only for words, the phrase and its
    // alternatives only with several words
    showOptions() {
        const o = this.options, several = romanQuery(this.input.value).indexOf(' ') > 0;
        qsa('.search-mode button', this.root).forEach(b => {
            const on_ = b.getAttribute('value') == o.mode;
            b.classList.toggle('active', on_);
            b.setAttribute('aria-pressed', String(on_));
        });
        qsa('.search-witness input', this.root).forEach(box => { box.checked = o.wit.indexOf(box.name) >= 0; });
        ['exact', 'phrase', 'order'].forEach(name => { qs(`input[name=${name}]`, this.root).checked = !!o[name]; });
        qsa('.search-equiv input', this.root).forEach(box => { box.checked = o.equiv.indexOf(box.name) >= 0; });
        ['a', 'b'].forEach((side, i) => {
            const box = qs(`#search-pair-${side}`, this.root);
            if (document.activeElement !== box) box.value = o.pair[i] || '';
        });
        qs('#search-distance', this.root).value = o.distance;
        this.sortSelect.value = o.sort;
        const toggle_ = (sel, shown) => qsa(sel, this.root).forEach(el => el.classList.toggle('hidden', !shown));
        toggle_('.option-exact', o.mode == 'words');
        toggle_('.option-phrase', several);
        toggle_('.option-order, .option-distance', several && !o.phrase);
        this.input.setAttribute('data-i18n-placeholder', o.mode == 'regex' ? 'search.placeholder-regex' : 'search.placeholder');
        this.input.placeholder = ' ' + t(o.mode == 'regex' ? 'search.placeholder-regex' : 'search.placeholder');
    }
    // the letters the file ids of the chosen collections begin with; none when all are chosen
    filterLetters() {
        const all = titleStorage.topParentsInfo;
        if (this.filterParents.length >= all.length) return [];
        return all.map((info, i) => this.filterParents.indexOf(info[TSE.id]) >= 0 ? fileNameFilter[i] : '').filter(Boolean);
    }
    // the interface language (and the script with it) changed without a reload: the pane's fixed
    // texts and the hits shown, again in the new language
    onLanguageChange() {
        this.showOptions(); // the placeholder and the sort chosen, as they are
        translateStatic(this.resultsRoot); // the sort label and options, kept while the tab is closed
        if (this.answer && this.req && this.sent) { // results shown: rendered again, in the new language
            const box = this.resultsRoot.parentElement, top = box ? box.scrollTop : 0;
            this.render(this.req);
            if (box) box.scrollTop = top;
        }
    }
    schedule(delay) {
        clearTimeout(this.timer);
        this.showOptions();
        this.timer = setTimeout(() => this.search(), delay);
    }
    request() {
        const o = this.options;
        return {
            q: romanQuery(this.input.value), mode: o.mode, exact: o.exact, phrase: o.phrase,
            order: o.order, distance: o.distance, filter: this.filterLetters(), sort: o.sort,
            page: 0, size: PAGE_SIZE, para: true, layer: o.wit.length ? 'both' : 'text',
            wit: o.wit.length == WITNESSES.length ? [] : o.wit,
            equiv: o.equiv, pair: o.pair[0] && o.pair[1] ? o.pair.map(romanQuery) : [],
        };
    }
    async search() {
        const req = this.request();
        this.toAddress(req);
        // the tab of the hits: opened on Enter, on the button and from the address; while typing,
        // updated only if it is open
        this.showResults(!!this.wantTab && !!req.q);
        this.wantTab = false;
        if (!req.q) {
            this.clear();
            return;
        }
        if (!this.filterParents.length) {
            this.clear();
            this.setStatus(UT('search.no-collection'));
            return;
        }
        const key = JSON.stringify(req);
        if (key == this.sent) return;
        this.sent = key;
        this.setStatus(UT('search.searching'), 'busy');
        let answer, status = 0;
        try {
            const response = await fetch('/search', {
                method: 'POST', headers: { 'Content-Type': 'application/json' }, body: key,
            });
            status = response.status;
            answer = await response.json().catch(() => null);
            if (!response.ok || !answer) answer = Object.assign({ error: `HTTP ${status}` }, answer);
        } catch (e) {
            answer = { error: e.message };
        }
        if (key != this.sent) return; // a newer query was sent meanwhile
        if (answer.error) {
            this.clear();
            this.setStatus(create('i', { class: 'UT' }, serverMessage(answer, status)), 'error');
            this.sent = '';
            return;
        }
        this.answer = answer;
        await this.loadTitles();
        if (key == this.sent) this.render(req);
    }
    clear() {
        this.groups = [];
        this.hits = [];
        this.lastFile = null;
        this.loaded = 0;
        this.loading = false;
        empty(this.formsList);
        empty(this.results);
        empty(this.pager);
        empty(this.status);
        this.formsCard.style.display = 'none';
        this.resultsRoot.classList.remove('busy', 'has-hits');
        this.answer = null;
    }
    setStatus(content, className = '') {
        append(empty(this.status), content);
        this.status.className = `search-status ${className}`;
        this.resultsRoot.classList.toggle('busy', className == 'busy'); // the striped bar moves
    }
    // the title index, to name the levels of each hit's reference; downloaded once
    async loadTitles() {
        try {
            await titleStorage.load();
        } catch (e) { /* the hits are named by the tree alone */ }
    }
    // the title entry of a file, or null
    ownTitle(file) {
        return titleStorage.fileToTSI.has(file) ? titleStorage.data[titleStorage.fileToTSI.get(file)] : null;
    }
    // The reference of a hit, whole from the root, as the Digital Pali Reader gives it, and as far
    // as the tree goes: the path of its file in the tree (the group, the collection, the book… down
    // to the file), then the headings of the file the tree shows above it, down to its unit (the
    // sutta; not the parts of a sutta: the server's units, tree-units.js), each with the tree's
    // number, and the VRI paragraph number of its line: A › B › C › unit  para. 12
    place(hit) {
        const box = create('span', { class: 'search-place', title: t('search.open-hit') });
        const levels = this.treePath(hit.file), data = titleStorage.data;
        (hit.units || []).forEach(unit => {
            const entry = data && data[unit.id];
            if (entry) levels.push(PT(unit.num ? `${unit.num}. ${entry[TSE.name]}` : entry[TSE.name]));
        });
        if (!levels.length) levels.push(document.createTextNode(hit.file));
        levels.forEach((level, i) => {
            if (i) append(box, create('span', { class: 'search-place-sep' }, ' › '));
            append(box, create('span', { class: 'search-place-level' }, level));
        });
        if (hit.para) append(box, create('span', { class: 'search-place-para' }, UT('search.para', { number: hit.para })));
        return box;
    }
    // the labels from the root of the tree down to a file: its group's band, then each branch
    // (copies of the tree's own labels, in the script shown); empty when the tree does not have it
    treePath(file) {
        const li = qs(`.pitaka-tree li[file-id="${file}"]`);
        if (!li) return [];
        const levels = [];
        for (let up = li; up && up.tagName == 'LI'; up = up.parentElement.closest('li')) {
            const a = qsa(':scope > a', up)[0];
            if (a) levels.unshift(qsa('.PT', a).map(el => el.cloneNode(true)));
        }
        const group = li.closest('.pitaka-tree > ul'), band = group && group.previousElementSibling;
        if (band && band.matches('.tree-divider')) levels.unshift(qsa('.UT', band).map(el => el.cloneNode(true)));
        return levels.map(nodes => append(document.createDocumentFragment(), nodes));
    }
    render(req) {
        const a = this.answer;
        this.clear();
        this.answer = a;
        this.req = req;
        if (!a.total) {
            this.setStatus(UT('search.no-results', { term: req.q }));
            return;
        }
        const status = [UT('search.results-found', { count: a.total })];
        if (a.kept < a.total) status.push(document.createTextNode(' '), UT('search.results-kept', { count: a.kept }));
        if (a.formsTruncated) status.push(document.createTextNode(' '), UT('search.forms-truncated'));
        this.setStatus(status);
        this.resultsRoot.classList.add('has-hits');

        // the forms found, in two columns, each with its count, as the Digital Pali Reader lists them
        if (a.forms.length > 1) {
            append(this.formsList, a.forms.map(([word, count]) =>
                create('span', { class: 'search-form' }, PW(word), create('span', { class: 'search-count' }, String(count)))));
            this.formsCard.style.display = '';
        }
        this.appendHits(a.hits);
        if (this.resultsRoot.parentElement) this.resultsRoot.parentElement.scrollTop = 0;
        this.maybeMore();
    }
    // the hits of a batch added to the list. As in the Digital Pali Reader each shows its whole
    // paragraph (the server's para), its words found marked; hits in the same paragraph, one after
    // the other, share it. Sorted by book, a heading for each book.
    appendHits(hits) {
        const byBook = this.req.sort == 'book';
        hits.forEach(hit => {
            const index = this.loaded++;
            const left = words(hit.left), match = words(hit.match), right = words(hit.right);
            const all = left.concat(match, right), text = all.join(' ');
            const range = [left.length, left.length + match.length, !!hit.readings];
            const last = this.groups[this.groups.length - 1];
            if (last && last.file == hit.file && last.line == hit.line && last.text == text) {
                last.hits.push(index);
                last.ranges.push(range);
                this.addReadings(last, hit);
                this.drawParagraph(last);
                return;
            }
            if (byBook && hit.file != this.lastFile) {
                this.lastFile = hit.file;
                // the file's name in the tree (its first title may be a part of it: Dhammasaṅgaṇīmātikā)
                const path = this.treePath(hit.file), own = this.ownTitle(hit.file);
                append(this.results, create('li', { class: 'search-book', role: 'presentation' },
                    path.length ? path[path.length - 1] : own ? PT(own[TSE.name]) : document.createTextNode(hit.file)));
            }
            // the tooltip on the reference only: over the words, the grammar card
            const li = create('li', { class: 'search-hit', tabindex: '0', role: 'link', index: this.groups.length, 'aria-label': t('search.open-hit') });
            const group = { file: hit.file, line: hit.line, text, words: all, hits: [index], ranges: [range], li,
                para: create('p', { class: 'search-para line-text' }), leftCut: hit.leftCut, rightCut: hit.rightCut };
            append(li, this.place(hit), group.para);
            this.addReadings(group, hit);
            this.drawParagraph(group);
            this.groups.push(group);
            append(this.results, li);
        });
        this.hits = this.hits.concat(hits);
        this.showCount();
    }
    // the readings matched: their editions and their words, under the base words they replace; once
    // each in a paragraph
    addReadings(group, hit) {
        group.readings = group.readings || [];
        (hit.readings || []).forEach(r => {
            const key = r.wit.join(' ') + '|' + r.text;
            if (group.readings.indexOf(key) >= 0) return;
            group.readings.push(key);
            append(group.li, create('span', { class: 'search-reading', title: t('search.reading-title') },
            create('span', { class: 'search-reading-wit' }, r.wit.map(w => SIGLA[w] || w).join(' ')),
            create('span', { class: 'search-reading-text' }, PW(r.text))));
        });
    }
    // the paragraph in runs of words, those found marked (underlined too where a reading replaces them)
    drawParagraph(group) {
        const mark = new Array(group.words.length).fill(0); // 0 not found, 1 found, 2 replaced by a reading
        group.ranges.forEach(([from, to, reading]) => {
            for (let i = from; i < to; i++) mark[i] = Math.max(mark[i], reading ? 2 : 1);
        });
        const para = empty(group.para);
        if (group.leftCut) append(para, document.createTextNode('… '));
        for (let i = 0; i < mark.length;) {
            let j = i;
            while (j < mark.length && mark[j] == mark[i]) j++;
            const run = this.paliWords(group.words.slice(i, j));
            if (i > 0) append(para, document.createTextNode(' '));
            append(para, mark[i] ? create('mark', { class: mark[i] == 2 ? 'search-match in-reading' : 'search-match' }, run) : run);
            i = j;
        }
        if (group.rightCut) append(para, document.createTextNode(' …'));
    }
    // words of a paragraph in the script shown, each a w element as in the text, so that the
    // grammar card opens on them (and asks for the cards of the words around, in its .line-text)
    paliWords(list) {
        const script = appSettings.get('paliScript');
        const run = create('i', { class: 'PT', script });
        list.forEach((word, i) => {
            if (i) append(run, document.createTextNode(' '));
            const w = document.createElement('w');
            w.textContent = script == 'ro' ? TextProcessor.basicConvert(word, 'ro') : TextProcessor.convert(word, script);
            append(run, w);
        });
        return run;
    }
    // how many of the hits kept are in the list
    showCount() {
        const a = this.answer;
        empty(this.pager);
        if (a && a.kept > PAGE_SIZE) {
            append(this.pager, create('span', { class: 'search-range' }, UT('search.range', { from: 1, to: this.loaded, count: a.kept })));
        }
    }
    // near the end of the list (or when it does not fill the tab), the next batch
    maybeMore() {
        const box = this.resultsRoot.parentElement, a = this.answer;
        if (!box || !a || this.loading || this.loaded >= a.kept || !this.sent) return;
        if (box.scrollTop + box.clientHeight < box.scrollHeight - MORE_PX) return;
        this.loadMore();
    }
    async loadMore() {
        const key = this.sent, req = JSON.parse(key);
        req.page = Math.round(this.loaded / PAGE_SIZE);
        this.loading = true;
        this.resultsRoot.classList.add('busy');
        let answer = null;
        try {
            const response = await fetch('/search', {
                method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(req),
            });
            if (response.ok) answer = await response.json().catch(() => null);
        } catch (e) { /* the next scroll tries again */ }
        if (key != this.sent) return; // another query meanwhile
        this.loading = false;
        this.resultsRoot.classList.remove('busy');
        if (!answer || !answer.hits || !answer.hits.length) return;
        this.appendHits(answer.hits);
        this.maybeMore();
    }
    openHit(e, li) {
        const group = this.groups && this.groups[Number(li.getAttribute('index'))];
        if (!group) return;
        const hits = group.hits.map(i => this.hits[i]).filter(Boolean);
        if (!hits.length) return;
        const coll = this.appTree.getCollection(group.file);
        if (!coll) return;
        const title = PitakaTree.filterCollection(coll, group.file)[1];
        // every hit of the paragraph highlighted in the text
        const found = [];
        hits.forEach(hit => hit.words.forEach(w => found.indexOf(w) < 0 && found.push(w)));
        this.appTabs.openPreview(group.file, title, coll, { words: found, offsets: hits.map(hit => hit.offsets) }, Util.wantsNewTab(e), group.line);
        this.appTree.openBranch(group.file);
        qsa('.search-hit.opened', this.results).forEach(el => el.classList.remove('opened'));
        li.classList.add('opened');
    }
    // the query in the address: q, m (mode), o (options: e whole word, p phrase, r in order; the
    // equivalences: v b ~ v, b p ~ b, g single ~ double, l long ~ short, t dental ~ retroflex), x (the reader's own
    // pair, "a~b"), d (distance), s (sort), w (editions of the readings, by their first
    // letter, when not all; "-" for none)
    toAddress(req) {
        if (!window.URLSearchParams || !history.replaceState) return;
        const params = new URLSearchParams(location.search);
        ['q', 'm', 'o', 'x', 'd', 's', 'p', 'w'].forEach(k => params.delete(k)); // p: the page, before all the hits were listed
        if (req.q) {
            params.set('q', this.input.value.trim());
            if (req.mode != defaults.mode) params.set('m', req.mode);
            params.set('o', (req.exact ? 'e' : '') + (req.phrase ? 'p' : '') + (req.order ? 'r' : '')
                + req.equiv.map(name => EQUIVALENCES[name]).join(''));
            if (req.pair.length) params.set('x', this.options.pair.join('~'));
            if (req.distance != defaults.distance) params.set('d', req.distance);
            if (req.sort != defaults.sort) params.set('s', req.sort);
            if (req.layer == 'text') params.set('w', '-');
            else if (req.wit.length) params.set('w', req.wit.map(w => w.charAt(0)).join(''));
        }
        const query = params.toString();
        history.replaceState(history.state, '', location.pathname + (query ? '?' + query : '') + location.hash);
    }
    // a query in the address (a reload, a shared link): the form filled, the Search tab of the sidebar
    // chosen and the hits in their tab; called once the tabs of the last visit are reopened
    fromAddress() {
        if (!window.URLSearchParams) return;
        const params = new URLSearchParams(location.search);
        const q = params.get('q');
        if (!q) return;
        const o = params.get('o');
        if (o !== null) Object.assign(this.options, { exact: o.indexOf('e') >= 0, phrase: o.indexOf('p') >= 0, order: o.indexOf('r') >= 0,
            equiv: Object.keys(EQUIVALENCES).filter(name => o.indexOf(EQUIVALENCES[name]) >= 0) });
        const x = (params.get('x') || '').split('~');
        this.options.pair = x.length == 2 && x[0] && x[1] ? x : ['', ''];
        this.options.mode = params.get('m') == 'regex' ? 'regex' : 'words'; // the address, not the last visit
        this.options.sort = ['left', 'right'].indexOf(params.get('s')) >= 0 ? params.get('s') : 'book';
        const w = params.get('w');
        this.options.wit = w ? WITNESSES.filter(wit => w.indexOf(wit.charAt(0)) >= 0) : WITNESSES;
        const d = Number(params.get('d'));
        this.options.distance = d >= 1 && d <= 99 ? d : defaults.distance;
        this.input.value = q;
        sideTabs.select('search');
        this.wantTab = true;
        this.schedule(0);
    }
}

// the words of a piece of context ('' has none)
const words = text => text ? text.split(' ') : [];

export const searchClient = new SearchClient();
