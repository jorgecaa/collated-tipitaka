import { Script, TextProcessor } from './pali-script.js';
import { searchTokens } from './search-tokenizer.js';
import { appSettings } from './settings.js';
import { t, UT } from './i18n.js';
import { PitakaTree } from './pitaka-tree.js';
import { Util } from './util.js';
import { scanPanel } from './scan-panel.js';
import { editionScan } from './edition-scan.js';
import { commentaryPage, commentaryVolume } from './pts-commentaries.js';
import { on, create, setHtml, prepend, insertBefore, remove } from './dom.js';

// the page divider (span.page-divider) of each M page mark, set by PageTag.addPageDivider and read by the
// scan panel; and the mark of each divider
export const pageDividers = new WeakMap();
export const dividerMarks = new WeakMap();
// the children of el that match selector, as an array
const childrenOf = (el, selector) => Array.prototype.filter.call(el.children, child => child.matches(selector));
// the notes and page marks of a line, also those inside a bold passage (<b>… <pb T=2.51/>; …</b>: in the
// texts of 2026-12, 190 marks and notes in 97 files), which were left as they came
const marksOf = (line, selector) => Array.prototype.slice.call(line.querySelectorAll(selector));
// a line span, or an array of them (the lines just built), as an array
// a space between words: a text node of spaces, or the span of the space inside a collated reading
const isSpace = n => !n.textContent.trim() && (n.nodeType == Node.TEXT_NODE || (n.classList && n.classList.contains('collated-gap')));
const spansOf = span => Array.isArray(span) ? span : [span];
const escapeText = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

const pageTagNames = new Map([ // page tag attribute → interface text key of the edition name
    ['T', 'edition.thai'],
    ['M', 'edition.myanmar'],
    ['V', 'edition.vri'],
    ['P', 'edition.pts']
]);
// sigla shown in the box of the "Show On Click" page tags
const pageTagSigla = new Map([
    ['T', 'SYA'],
    ['M', 'MYA'],
    ['V', 'VRI'],
    ['P', 'PTS']
]);

// The volume of the Thai (Sᵉ) and PTS (Eᵉ) editions for each volume number of the T and P marks of
// a text, read from the notes of its apparatus: {T: Map(volume → "25"), P: Map(volume → "MN:I")};
// empty maps without an apparatus. In 2026-12 no text gives one volume of its marks two volumes of
// an edition.
const markVolumes = new WeakMap();
function editionVolumes(apparatus) {
    if (!apparatus) return { T: new Map(), P: new Map() };
    let volumes = markVolumes.get(apparatus);
    if (volumes) return volumes;
    volumes = { T: new Map(), P: new Map() };
    const volumeOf = mark => +(mark || '').split('.')[0] || 0;
    Object.keys(apparatus).forEach(line => apparatus[line].forEach(entry => {
        const pages = entry[6], facs = entry[7];   // pages: the marks M, V, P, T at the note
        if (!pages || !facs) return;
        const se = /^se:(\d+):/.exec(facs.Se || ''), pts = /^pts:([^:]+:[^:]+):/.exec(facs.Ee || '');
        if (se && pages[3] && !volumes.T.has(volumeOf(pages[3]))) volumes.T.set(volumeOf(pages[3]), se[1]);
        if (pts && pages[2] && !volumes.P.has(volumeOf(pages[2]))) volumes.P.set(volumeOf(pages[2]), pts[1]);
    }));
    markVolumes.set(apparatus, volumes);
    return volumes;
}

const abbreviations_si = new Map([ // converted from the roman ones below
    ["අ", "අඞ්ගුත්තරනිකායපාලි"],
    ["අට්ඨ", "අට්ඨකථා"],
    ["චූළනි", "චූළනිද්දෙසපාලි"],
    ["දී", "දීඝනිකායපාලි"],
    ["ඉතිවු", "ඉතිවුත්තකපාලි"],
    ["ජා", "ජාතකපාලි"],
    ["කං", [{ UT: 'abbr.cambodian-edition' }]],
    ["ක", [{ UT: 'abbr.cambodian-edition' }]],
    ["ඛු", "ඛුද්දකනිකායපාලි"],
    ["ම", "මජ්ඣිමනිකායපාලි"],
    ["මහානි", "මහානිද්දෙසපාලි"],
    ["මහාව", "මහාවංස"],
    ["මොග", "මොග්ගල්ලානබ්යාකරණං (?)"],
    ["මු", "මූල (?)"],
    ["නි", "නිකාය"],
    ["ප", "පටිසම්භිදාමග්ගපාලි/ පට්ඨානපාලි"],
    ["පී", [{ UT: 'abbr.pts-edition' }]],
    ["පෙ", "පෙතවත්ථුපාලි/ පෙටකොපදෙසපාලි / පෙය්යාල"],
    ["පු", "පුග්ගලපඤ්ඤත්තිපාලි"],
    ["පාචි", "පාචිත්තියපාලි"],
    ["පාරා", "පාරාජිකකණ්ඩපාලි"],
    ["රූ", "රූපාවචර(?)"],
    ["සං", "සංයුත්තනිකායපාලි"],
    ["සී", [{ UT: 'abbr.sri-lankan-edition' }]],
    ["ස්‍යා", [{ UT: 'abbr.thai-edition' }]],
    ["සු", "සුත්තපිටක/ සුත්තං (?)"],
    ["ථෙරගා", "ථෙරගාථාපාලි"],
    ["උදා", "උදානපාලි"],
    ["වි", "විමානවත්ථුපාලි"],
    ["විසුද්ධි", "විසුද්ධිමග්ග"],
    ["ටී", "ටීකා"],
    ["වා අස්ස", [
        { PT: '“තස්ස එවං අයොනිසො මනසිකරොතො ඡන්නං දිට්ඨීනං අඤ්ඤතරා දිට්ඨි උප්පජ්ජති. ‘අත්ථි මෙ අත්තා’ති වා අස්ස, සච්චතො ථෙතතො දිට්ඨි උප්පජ්ජති; ‘නත්ථි මෙ අත්තා’ති වා අස්ස සච්චතො ථෙතතො දිට්ඨි උප්පජ්ජති; (මජ්ඣිමනිකාය, මූලපණ්ණාසපාලි, 1.11).' },
        { UT: 'abbr.va-assa' }]
    ],
]);

//const digitZero = '0०๐໐၀០'; // distinct chars from the 0 line in pali specials
//const isUniversalZero = (num) => digitZero.indexOf(num) != -1;
//const stripLeadingZeros = (str) => str.replace(new RegExp(`^[${digitZero}]+`, 'g'), ''); 

// A note or a page mark that is not shown leaves the space before it in the text ("niyyādenti <n>…</n>.
// Imehi" read "niyyādenti . Imehi"; in the texts of 2026-12 4,481 such notes and 13,970 such marks):
// where punctuation follows, the spaces before it are taken out, across what is not shown (the notes
// when they open on a click, the silent M marks, the empty text left by a removed mark or note).
// Run on a line once its notes and marks are rendered (PageTag.render).
const punctuationStart = /^[,.;:?!’”)]/;
function hidden(node) {
    if (node.nodeType == Node.TEXT_NODE) return !node.textContent;
    if (node.nodeName == 'N') return appSettings.get('footnoteFormat') != 'inline';
    return node.nodeName == 'PB' && node.classList.contains('silent');
}
// The text of a line in reading order: its text nodes, and its notes and page marks whole, also inside
// other elements (a bold passage, a word: "<b>mahesi</b> <n>…</n> <b>;</b>")
function leavesOf(node, leaves = []) {
    Array.prototype.forEach.call(node.childNodes, child => {
        if (child.nodeType == Node.TEXT_NODE || ['N', 'PB'].includes(child.nodeName)) leaves.push(child);
        else if (child.nodeType == Node.ELEMENT_NODE) leavesOf(child, leaves);
    });
    return leaves;
}
function closeGaps(line) {
    const leaves = leavesOf(line);
    leaves.forEach((node, i) => {
        if (node.nodeType != Node.TEXT_NODE || !punctuationStart.test(node.textContent)) return;
        for (let j = i - 1; j >= 0; j--) {
            const p = leaves[j];
            if (p.nodeType == Node.TEXT_NODE && p.textContent) {
                p.textContent = p.textContent.replace(/\s+$/, '');
                if (p.textContent) return;   // spaces only: on to what is before them
            } else if (!hidden(p)) {
                return;
            }
        }
    });
}

export class PageTag {
    static registerEvents(fd) {
        on(fd.root, 'click', 'pb', (e, pb) => {
            if (pb.hasAttribute('M')) scanPanel.openAtMark(fd, pb); // Myanmar edition: show the scan
            else PageTag.openPage(fd, pb);
        });
        on(fd.root, 'click', '.page-divider', (e, divider) => scanPanel.scrollToDivider(fd, divider, dividerMarks.get(divider)));
    }
    // span: a line span, or an array of them
    static render(span) {
        spansOf(span).forEach(line => {
            if (appSettings.get('pageTagFormat') == 'none') {
                marksOf(line, 'pb:not([M])').forEach(remove);
            } else { // full, short; the VRI printing's marks (V) are not shown (Jorge, 2026-12-17)
                marksOf(line, 'pb[V]').forEach(remove);
                marksOf(line, 'pb:not([M])').forEach(pb => {
                    PageTag.getPageTagDisplay(pb);
                    PageTag.moveBeforeWord(pb);
                });
            }
            // M marks are never shown (Jorge, 2026-12-17) but kept, empty: the scan panel uses them
            // to follow the reading
            marksOf(line, 'pb[M]').forEach(pb => {
                pb.textContent = '';
                pb.classList.add('silent');
            });
            marksOf(line, 'pb[M]').forEach(pb => PageTag.addPageDivider(pb));
            closeGaps(line);
        });
    }
    // A full-width rule with the Myanmar page number where each scanned page starts, to tell
    // the pages apart in the text; only shown while the scan panel is open (text-styles.css).
    // In the VRI texts the <pb M> mark comes after the first word of the Myanmar page
    // ("Katamo <pb M=1.245/> ca…" — page 245 starts at "Katamo"; checked against the scans in
    // every collection), so the rule and the mark itself go before that word, together with any
    // opening punctuation stuck to it (“Katamo). When that word begins its line and the titles
    // just before the line (cha, tit, sub) are printed at the top of the same page, the rule goes
    // before those titles; the mark stays in its own line (FileDisplay.pageMarkOf counts the
    // marks per line).
    static addPageDivider(pb) {
        const page = (pb.getAttribute('M') || '').split('.')[1];
        if (!page) return;
        const divider = create('span', { class: 'page-divider' }, page);
        dividerMarks.set(divider, pb);
        pageDividers.set(pb, divider);
        const start = PageTag.wordBefore(pb);
        if (!start) { // no word before the mark in this line: rule at the mark
            insertBefore(divider, pb);
            return;
        }
        const titles = PageTag.titlesAbove(start); // before the mark is moved in front of start
        PageTag.moveMark(pb, start);
        if (titles) {
            // a line built again (FileDisplay.reloadApparatus) leaves the old rule in the title
            childrenOf(titles, '.page-divider').forEach(remove);
            titles.insertBefore(divider, titles.firstChild);
        } else {
            insertBefore(divider, pb);
        }
    }
    // The start of the word before a mark (wordStart), or null when the mark has no word before it
    // in its line. The previous word is found skipping spaces (also those of a collated reading of
    // several words, span.collated-gap), other page marks and footnotes.
    static wordBefore(pb) {
        let n = pb.previousSibling;
        while (n && (isSpace(n) || ['PB', 'N'].includes(n.nodeName))) {
            n = n.previousSibling;
        }
        return PageTag.wordNode(n) ? PageTag.wordStart(n) : null;
    }
    // The T and P marks come, like the M marks, after the first word of their page ("atha <pb T=1.2/>
    // kho" — page 2 of the Thai edition starts at "atha"), so they are moved before it too
    // (Jorge, 2026-12-17). Measured on 2026-12-17 against the text of the cited Thai and PTS pages:
    // T 15,641 marks after the first word, 1,119 already at it; P 7,193 after it, 58 at it (the
    // rest could not be told: headings, other spellings, words split between pages). Those at it
    // carry at-start (FileDisplay.load, from tools/page-marks/build.mjs) and stay.
    static moveBeforeWord(pb) {
        if (pb.hasAttribute('at-start')) return;
        const start = PageTag.wordBefore(pb);
        if (start) PageTag.moveMark(pb, start);
    }
    // The word or element that ends in a word before the mark: a <w>, or an inline element such as
    // <b> that holds its word or words (the commentary's bold lemmas, <b><w>chinda</w></b>)
    static wordNode(n) {
        return !!n && n.nodeType == Node.ELEMENT_NODE && !['PB', 'N'].includes(n.nodeName)
            && !n.classList.contains('page-divider') && (n.nodeName == 'W' || !!n.querySelector('w'));
    }
    // The start of the whole word of w: what is glued to it before, with no space between, is
    // part of it: opening punctuation (“Katamo, ‘Anala'nti) and the pieces of a word the text
    // splits (<b>vīmaṃsatthāyā</b>ti). A text node is split at its last space.
    static wordStart(w) {
        let start = w;
        for (let p = start.previousSibling; p; p = start.previousSibling) {
            if (p.nodeType == Node.TEXT_NODE) {
                const glued = p.textContent.match(/\S+$/);
                if (!glued) break;
                if (glued[0].length < p.textContent.length) {
                    start = p.splitText(p.textContent.length - glued[0].length);
                    break;
                }
                start = p;
            } else if (p.nodeType != Node.ELEMENT_NODE || ['PB', 'N'].includes(p.nodeName) || isSpace(p)
                || p.classList.contains('page-divider')) {
                break;
            } else {
                start = p;
            }
        }
        return start;
    }
    // Moves a mark from after the first word of its page to before it (start: that word, or
    // the punctuation glued to it). The space the mark leaves is taken out when punctuation
    // follows it ("Nāhaṃ <pb/>, bhikkhave" → "Nāhaṃ, bhikkhave"); a shown mark gets a space
    // after it.
    static moveMark(pb, start) {
        const before = pb.previousSibling, after = pb.nextSibling;
        if (before && before.nodeType == Node.TEXT_NODE && /\s$/.test(before.textContent)
            && after && after.nodeType == Node.TEXT_NODE && /^[^\s]/.test(after.textContent)) {
            before.textContent = before.textContent.replace(/\s+$/, '');
        }
        insertBefore(pb, start);
        if (pb.textContent) insertBefore(document.createTextNode(' '), start);
    }
    // The first of the title lines (div[tt]) right above the line of start, when start is the
    // first thing of its line; null otherwise, or when the line is not in the text yet
    // (FileDisplay.textLineRender) or has no title above it.
    static titlesAbove(start) {
        for (let n = start.previousSibling; n; n = n.previousSibling) {
            if (!isSpace(n)) return null;
        }
        const span = start.parentNode;
        const line = span && span.classList && span.classList.contains('line-text') ? span.parentNode : null;
        if (!line || !line.hasAttribute || !line.hasAttribute('line-ind')) return null;
        let first = null;
        for (let d = line.previousElementSibling; d && d.hasAttribute('line-ind') && d.hasAttribute('tt'); d = d.previousElementSibling) {
            first = d;
        }
        return first;
    }
    static getPageTagDisplay(pb) {
        const [tagS, tagL, book, page] = PageTag.decodeAttr(pb);
        if (appSettings.get('pageTagFormat') == 'click') {
            pb.textContent = pageTagSigla.get(tagS);
            pb.classList.add('click');
        } else if (appSettings.get('pageTagFormat') == 'short') {
            pb.textContent = `[${tagS}: ${book}.${page}]`;
        } else {
            setHtml(pb, `[<i>${tagL}</i> ${book}.${page}]`);
        }
        pb.classList.add(tagS);
    }
    // The page of a T or P mark in the popup of the national editions (edition-scan.js), with its
    // scan and its text: T is the Thai edition (Sᵉ), whose pages the VRI marks number as it does,
    // P the PTS edition (Eᵉ). The marks give a volume of the book, not of the edition, so the volume
    // comes from the apparatus of the same text, whose notes carry both, or, for the PTS pages of a
    // commentary, which has none, from the table of pts-commentaries.js. A text without either or a
    // volume they do not give open the popup saying that the scan is not available.
    static openPage(fd, pb) {
        const [tagS, , book, page] = PageTag.decodeAttr(pb);
        const volume = +book || 0;
        const volumes = editionVolumes(fd.apparatus);
        let edition, key = '';
        if (tagS == 'T') {
            edition = 'Se';
            const se = volumes.T.get(volume);
            if (se) key = `se:${se}:${+page}`;
        } else if (tagS == 'P') {
            edition = 'Ee';
            const pts = volumes.P.get(volume) || commentaryVolume(fd.fileId, volume);
            if (pts) key = `pts:${pts}:${commentaryPage(pts, +page)}`;
        } else return;
        const sigla = create('span', { edition, facs: key, script: fd.script,
            'page-ref': book ? `${book}.${page}` : page });
        editionScan.openMark(sigla, pb);
    }
    static decodeAttr(pb) {
        let tag, pbAttrVal;
        for (let entry of pageTagNames) {
            if (pbAttrVal = pb.getAttribute(entry[0])) {
                tag = entry;
                break;
            }
        }
        let [book, page] = pbAttrVal.split('.');
        return [tag[0], t(tag[1]), book, page];
    }
}

export class Note {
    static registerEvents(fd) {
        on(fd.root, 'click', 'n.click', (e, note) => Note.showNoteBox(note, fd.script));
        on(fd.root, 'click', 'abbr', (e, abbr) => Note.showAbbrBox(abbr, fd.script));
    }

    // span: a line span, or an array of them
    static render(span) {
        spansOf(span).forEach(line => {
            if (appSettings.get('footnoteFormat') == 'none') {
                marksOf(line, 'n').forEach(remove);
            } else if (appSettings.get('footnoteFormat') == 'click') {
                marksOf(line, 'n').forEach(n => { // this runs for every note of a text
                    n.setAttribute('text', n.textContent);
                    n.textContent = '';
                    n.classList.add('click');
                });
            } else { // inline
                marksOf(line, 'n').forEach(n => {
                    const text = n.textContent;     // apparatus entries have no abbreviations to look up
                    setHtml(n, `[${n.classList.contains('collation') ? escapeText(text) : Note.noteTextToHtml(text)}]`);
                });
            }
        });
    }
    static noteTextToHtml(text) {
        return text.replace(/([^\s\(]+?[·॰])/g, `<abbr>$1</abbr>`);
    }
    static showAbbrBox(abbr, targetScript) {
        let siAbbr = TextProcessor.convertFrom(abbr.textContent.slice(0, -1), targetScript);
        siAbbr = TextProcessor.beautify(siAbbr, Script.SI); // since the convertFrom above does not do the beautification
        const abbrText = abbreviations_si.get(siAbbr);
        if (!abbrText) {
            console.error(`Could not find the abbreviation for the abbr ${siAbbr}`);
            return;
        }
        let itemsToShow = [];
        if (typeof abbrText != 'string') { // for each item in the list create an element
            itemsToShow = abbrText.map(abbrItem => {
                if (abbrItem['PT']) return Note.getAbbrFromPT(abbrItem['PT'], targetScript);
                if (abbrItem['UT']) return UT(abbrItem['UT']);
            });
        } else {
            itemsToShow.push(Note.getAbbrFromPT(abbrText, targetScript))
        }
        Util.showDialog('abbreviations-dialog', itemsToShow, abbr);
    }
    static getAbbrFromPT(abbrText, targetScript) {
        return create('i', { class: 'PT', script: targetScript }, TextProcessor.convert(abbrText, targetScript));
    }

    static showNoteBox(note, script) {
        console.log(script);
        const newNote = note.classList.contains('collation')
            ? create('n', { class: 'collation' }, note.getAttribute('text'))   // apparatus entry (Roman sigla)
            : setHtml(create('n', { class: 'PT', script }), Note.noteTextToHtml(note.getAttribute('text')));
        Util.showDialog('generic-dialog', newNote, note);
        on(newNote, 'click', 'abbr', (e, abbr) => Note.showAbbrBox(abbr, script));
    }
}

// Paragraph lines are numbered after the root text (mūla): a commentary or subcommentary paragraph
// carries the number of the root paragraph it explains. Titles have a numbering of their own.
const paraLineTypes = new Set(['bod', 'gax', 'gae', 'ind', 'uni']);
const titleLineTypes = new Set(['cha', 'tit', 'sub']);
function lineParts(line) { // [type, number, text], as in FileDisplay.lineToParts
    const parts = line.split(':');
    return [parts[0], parts.length > 2 ? parts[1] : '', parts[parts.length - 1]];
}
function headingAbove(lines, ind) { // index of the nearest title line at or above ind, -1 if none
    while (ind >= 0 && !titleLineTypes.has(lineParts(lines[ind])[0])) ind--;
    return ind;
}
function headingKey(lines, ind) { // type and number of the innermost title holding line ind
    const t = headingAbove(lines, ind);
    return t < 0 ? '' : lineParts(lines[t]).slice(0, 2).join(':');
}
function paraRange(line) { // [first, last] root paragraph number of a paragraph line (one number or a range), or null
    const [type, num] = lineParts(line);
    if (!paraLineTypes.has(type) || !num) return null;
    const nums = num.split(/[-,]/).map(Number).filter(n => !isNaN(n));
    return nums.length ? [nums[0], nums[nums.length - 1]] : null;
}

export class Collection {
    constructor(collObj, fileDisplay, appTabs) {
        this.collObj = collObj;
        this.fileDisplay = fileDisplay;
        this.root = fileDisplay.root;
        this.fileId = fileDisplay.fileId;
        this.tabs = appTabs;
        this.registerClicks();
    }
    registerClicks() {
        on(this.root, 'click', '.coll-button', (e, button) =>
            this.openRelatedText(button.getAttribute('na'), Util.wantsNewTab(e)));
    }
    relatedText(kind) {
        const entry = PitakaTree.filterCollection(this.collObj, kind);
        return entry && entry[2] !== this.fileId ? entry : null;
    }
    openRelatedText(kind, inNewTab) {
        const entry = this.relatedText(kind);
        if (!entry) return;
        const [, title, fileId] = entry;
        if (!inNewTab && /^[at]/.test(kind)) {
            return this.tabs.openRelated(this.fileDisplay, fileId, title, this.collObj,
                () => this.correspondingPart(fileId, title));
        }
        if (/^[mat]/.test(kind)) return this.openCorrespondingPart(fileId, title, inNewTab);
        return this.tabs.newTab(fileId, title, this.collObj, {}, { inNewTab });
    }
    renderTop() {
        const beside = this.root.closest('.related-panel') !== null;
        // Commentary opens from the toolbar, subcommentary from the commentary header,
        // and the anuṭīkā from the tree. The M button of the root text is not shown, and no
        // collection buttons are shown in the related panels.
        const entries = beside ? [] : this.collObj.n.filter(([kind, , id]) => id !== this.fileId
            && !kind.startsWith('m') && !kind.startsWith('t') && !kind.startsWith('a'));
        this.root.classList.toggle('has-collection-buttons', entries.length > 0);
        if (!entries.length) return;
        const buttons = create('div', { class: 'coll-buttons top' });
        prepend(this.root, buttons);
        for (const [kind] of entries) {
            const letter = kind.charAt(0).toUpperCase();
            buttons.appendChild(create('span', { class: `coll-button ${letter}`, na: kind,
                title: letter === 'A' ? t('text.read-commentary') : null }, kind.toUpperCase()));
        }
    }
    renderOnClick() {
        // add some paranum or linenum to coll-button
    }

    // opens the section of the other file that holds the paragraph on the same root paragraph as the one being read,
    // with that paragraph highlighted; the whole file when no paragraph is being read (titles only)
    async openCorrespondingPart(fileId, title, inNewTab) {
        const part = await this.correspondingPart(fileId, title);
        this.tabs.newTab(fileId, part.title, this.collObj, part.highlight, { inNewTab });
    }
    async correspondingPart(fileId, title) {
        const [num, heading] = this.paragraphBeingRead();
        if (!num) return { title, highlight: {} };
        const text = await Util.fetchText(fileId);
        const lines = text.split(/\r?\n/);
        const highlight = Collection.findParagraph(lines, num, heading);
        if (highlight.section) title = lineParts(lines[highlight.section - 1])[2].replace(/<[^>]*>/g, '');
        return { title, highlight, text };
    }
    // [root paragraph number, type and number of its title] of the paragraph at the top of the view
    // ([0, ''] if none is shown)
    paragraphBeingRead() {
        const lines = this.fileDisplay.data.split(/\r?\n/);
        const top = this.fileDisplay.scrollRoot.getBoundingClientRect().top;
        const first = childrenOf(this.root, 'div[line-ind]').find(d => d.getClientRects().length
            && d.getBoundingClientRect().bottom > top && paraLineTypes.has(lineParts(lines[d.getAttribute('line-ind') - 1] || '')[0]));
        if (!first) return [0, ''];
        const ind = Number(first.getAttribute('line-ind')) - 1;
        // the numbered line this one belongs to: the nearest one above, else the next one below
        for (let i = ind; i >= 0; i--) if (paraRange(lines[i])) return [paraRange(lines[i])[0], headingKey(lines, i)];
        for (let i = ind + 1; i < lines.length; i++) if (paraRange(lines[i])) return [paraRange(lines[i])[0], headingKey(lines, i)];
        return [0, ''];
    }
    // [root paragraph number, type and number of its title] of the numbered paragraph line ind (0-based)
    // of lines, or null when that line has no number
    static paragraphAt(lines, ind) {
        const range = paraRange(lines[ind] || '');
        return range ? [range[0], headingKey(lines, ind)] : null;
    }
    // {section, lineToOpen} (1-based lines) of the paragraph numbered num; the section is the innermost
    // title holding that paragraph. When num is not explained (a commentary skips paragraphs), the nearest
    // paragraph before or after it: the one under a title of the same type and number as the root
    // paragraph's (heading), else the one before
    static findParagraph(lines, num, heading) {
        const paras = lines.map((line, i) => [paraRange(line), i]).filter(([range]) => range);
        let hit = paras.find(([range]) => range[0] <= num && num <= range[1]);
        if (!hit) {
            const before = paras.filter(([range]) => range[0] < num).reduce((a, b) => !a || b[0][0] > a[0][0] ? b : a, null);
            const after = paras.filter(([range]) => range[0] > num).reduce((a, b) => !a || b[0][0] < a[0][0] ? b : a, null);
            const sameHeading = p => p && heading && headingKey(lines, p[1]) == heading;
            hit = sameHeading(before) ? before : sameHeading(after) ? after : before || after;
        }
        if (!hit) return {};
        return { section: headingAbove(lines, hit[1]) + 1, lineToOpen: hit[1] + 1 };
    }

}

export class LinkHandler {
    constructor(fileDisplay) {
        this.fileDisplay = fileDisplay;
        this.root = this.fileDisplay.root;
    }

    openAndHighlightLine(lineToOpen, scroll = true) {
        if (!lineToOpen) { // no line to open
            return;
        }
        const lineDiv = childrenOf(this.root, `[line-ind="${lineToOpen}"]`)[0];
        if (!lineDiv) return; // non-existant line-ind

        lineDiv.classList.add('highlighted-line'); //css('background-color', 'lightyellow'); // highlight
        this.openDivToShowLine(lineDiv);
        if (scroll) this.fileDisplay.scrollToDiv(lineDiv);
    }
    openDivToShowLine(lineDiv) {
        // get the title div previous to the para
        if (!lineDiv) return; // non-existant line-ind
        let titleDiv = lineDiv;
        while (titleDiv && !titleDiv.hasAttribute('tt')) titleDiv = titleDiv.previousElementSibling;
        /*const rendType = lineDiv.attr('class').split(' ')[0];
        let titleDiv = lineDiv;
        if (['bod', 'gax', 'gae'].includes(rendType)) { // para
            titleDiv = lineDiv.prevAll('[tt]').first(); // get the title div previous to the para
        }*/
        if (titleDiv && !titleDiv.classList.contains('open')) {
            this.fileDisplay.openTitleDiv(titleDiv);
        }
    }
    openHighlightedLines() {
        let smallestLineInd = 1e10; // a big number
        // the lines with a hit, found in the text: the lines not shown yet have no text in the page
        this.fileDisplay.lines.forEach((line, i) => {
            if (!line.includes('<found')) return;
            this.openDivToShowLine(childrenOf(this.root, `[line-ind="${i + 1}"]`)[0]);
            smallestLineInd = Math.min(i + 1, smallestLineInd);
        });
        this.fileDisplay.scrollToDiv(childrenOf(this.root, `[line-ind="${smallestLineInd}"]`)[0]);
    }
    static createLink(fileId, lineInd, script) {
        return `${location.origin}/?a=${fileId}-${lineInd}-${script}`; // the site the reader is on
    }

    // url format tipitaka.app/?a=ab1-323-th
    static tryStartupLocation(appTree, appTabs) {
        const params = Util.getParameterByName('a', '').split('-');
        if (!params) return false;
        let [fileId, lineId, spt] = params;

        // TODO script from url is ignored at this point - script is either from storage or gps
        /*if (spt && Script[spt] && appSettings.paliScriptSource == 'gps-or-url') {
            appSettings.set('paliScript', spt); // if user has selected a script before do not override
        }*/

        if (!(!isNaN(parseFloat(lineId)) && isFinite(lineId))) {   // not a number
            lineId = 0;
        }
        // a file id is letters, digits and hyphens, and must be a key of the tree itself (not an
        // inherited property such as "constructor")
        if (fileId && (!/^[\w-]+$/.test(fileId) || !Object.prototype.hasOwnProperty.call(appTree.fileIdToColl, fileId))) {
            Util.showToast(t('link.malformed', { file: fileId }));
        } else if (fileId) { // try to open location
            const coll = appTree.getCollection(fileId);
            const newT = PitakaTree.filterCollection(coll, fileId);
            appTree.openBranch(fileId, false); // at once: nobody asked for a sliding tree
            appTabs.newTab(fileId, newT[1], coll, { lineToOpen: Number(lineId) }, { inNewTab: true }); // beside the kept tabs
            // a link opened again shows its tab, kept at the place read last: the link leads to its own
            // line. Not when the page is reloaded: the reading goes on where it was.
            if (Number(lineId) && !Util.pageReloaded() && !appTabs.mobile?.active) appTabs.placeAt(Number(lineId));
            return true;
        }
        return false;
    }
}

export class HitHighlighter {
    /**
     * Three step process to mark the offset locations in the text in fileDisplay
     * 1) insert a special character to the beginnings of words
     * 2) run the tokenizer with the same settings and mark the locations of special chars which has a hit
     * 3) add the <found> tag to locations in the original text which have marked special chars
     */
    static markOffsets(dataStr, highlight) {
        // the offsets count the words as the search index does (search-tokenizer.js)
        const offsetsMap = new Map(); // assumption - no duplicate offsets
        highlight.offsets.forEach((offsets, offInd) =>
            offsets.forEach((offset, termInd) => offsetsMap.set(offset, [offInd, termInd])));

        // insert special char where a civ is followed by a not sinhala letter (possible starts of sinhala words)
        // dont need to do this inside notes because tokenizer removes notes - so remove sp char inside the notes
        dataStr = dataStr.replace(/([^ം-ෟ])([අ-ෆ])/g, '$1෴$2')
            .replace(/<n>(.+?)<\/n>/g, (m, p1) => `<n>${p1.replace(/෴/g, '')}</n>`);

        // perform the same tokenizer process so that the offsets would match
        const tokens = searchTokens(dataStr);
        let spcCount = 0;
        const tagLocations = new Map();
        tokens.forEach((token, offset) => {
            // if offset need to be highlighted, mark it in the tagLocations
            if (offsetsMap.has(offset)) {
                tagLocations.set(spcCount, offsetsMap.get(offset));
                if (highlight.words[offsetsMap.get(offset)[1]] != token.substring(1)) { // error checking
                    console.log(`token ${token.substring(1)} at offset ${offset} not matching with word ${highlight.words[offsetsMap.get(offset)[1]]}`);
                }
            }
            // count the number of times special char () is occuring and keep track of it
            spcCount += (token.match(/෴/g) || []).length;
        });
        console.log(`spcCount: ${spcCount}, offsetsMap: ${offsetsMap.size} tagLocations Found: ${tagLocations.size}`);

        let spcCount2 = 0, tagsMarked = 0;
        dataStr = dataStr.replace(/෴([^-…§\s\r\n<෴]*)/g, (m, p1, o) => { // assume that replace function will be called in order
            spcCount2++;
            if (tagLocations.has(spcCount2 - 1)) {
                tagsMarked++;
                const tagData = tagLocations.get(spcCount2 - 1);
                return `<found oi="${tagData[0]}" ti="${tagData[1]}">${p1}</found>`;
            }
            return p1; // remove the un-necessary (un-marked) special char
        });
        console.log(`TagLocations marked: ${tagsMarked} spcCount2: ${spcCount2}`);
        return dataStr;
    }
}

// the original roman abbreviations list from VRI
// not used - just for reference
const abbreviations_ro = new Map([
    ['a', 'aṅguttaranikāyapāli'],
    ['aṭṭha', 'aṭṭhakathā'],
    ['cūḷani', 'cūḷaniddesapāli'],
    ['dī', 'dīghanikāyapāli'],
    ['itivu', 'itivuttakapāli'],
    ['jā', 'jātakapāli'],
    ['kaṃ', [{ UT: 'abbr.cambodian-edition' }]],
    ['ka', [{ UT: 'abbr.cambodian-edition' }]],
    ['khu', 'khuddakanikāyapāli'],
    ['ma', 'majjhimanikāyapāli'],
    ['mahāni', 'mahāniddesapāli'],
    ['mahāva', 'mahāvaṃsa'],
    ['moga', 'moggallānabyākaraṇaṃ (?)'],
    ['mu', 'mūla (?)'],
    ['ni', 'nikāya'],
    ['pa', 'paṭisambhidāmaggapāli/ paṭṭhānapāli'],
    ['pī', [{ UT: 'abbr.pts-edition' }]],
    ['pe', 'petavatthupāli/ peṭakopadesapāli / peyyāla'],
    ['pu', 'puggalapaññattipāli'],
    ['pāci', 'pācittiyapāli'],
    ['pārā', 'pārājikakaṇḍapāli'],
    ['rū', 'rūpāvacara(?)'],
    ['saṃ', 'saṃyuttanikāyapāli'],
    ['sī', [{ UT: 'abbr.sri-lankan-edition' }]],
    ['su', 'suttapiṭaka/ suttaṃ (?)'],
    ['syā', [{ UT: 'abbr.thai-edition' }]],
    ['theragā', 'theragāthāpāli'],
    ['udā', 'udānapāli'],
    ['vi', 'vimānavatthupāli'],
    ['visuddhi', 'visuddhimagga'],
    ['ṭī', 'ṭīkā'],
    ['vā assa', [
        { PT: '“Tassa evaṃ ayoniso manasikaroto channaṃ diṭṭhīnaṃ aññatarā diṭṭhi uppajjati. ‘Atthi me attā’ti vā assa, saccato thetato diṭṭhi uppajjati; ‘natthi me attā’ti vā assa saccato thetato diṭṭhi uppajjati; (majjhimanikāya, mūlapaṇṇāsapāli, page 1.11).' },
        { UT: 'abbr.va-assa' }]
    ],
]);
