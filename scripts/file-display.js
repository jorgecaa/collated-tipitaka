import { setPlacing, watchReading } from './reading-anchor.js';
import { TextProcessor, Script } from './pali-script.js';
import { abbreviationInserted, lemmaWithApostrophes } from './reading-diff.js';
import { UT } from './i18n.js';
import { appSettings } from './settings.js';
import { PageTag, Note, Collection, LinkHandler, HitHighlighter } from './note-tag.js';
import { scanPanel } from './scan-panel.js';
import { apparatusPopup, apparatusNoteText, byTouch } from './apparatus-popup.js';
import { grammarCard } from './grammar-card.js';
import { Util } from './util.js';
import { addTranslations } from './translation.js';
import bundledApparatusFiles from 'virtual:apparatus-files';
import { getJSON, on, isVisible, position, create, setHtml, insertAfter, expandSelfClosing } from './dom.js';

// the apparatus entries of each word (and gap) of the text, set by FileDisplay.addApparatus: a word
// may be in several lemmas; the popup receives them through apparatusPopup.hover
export const apparatusData = new WeakMap();
// the children of el that match selector, as an array
const childrenOf = (el, selector) => Array.prototype.filter.call(el.children, child => child.matches(selector));

const titleTypes = new Map([['cha', '1-2-3'], ['tit', '1-2'], ['sub', '1']]);
// PROTOTYPE (branch proto/subparagraph-numbers): the sub-paragraph number of each line (193.1,
// 193.2, …), counted as the VRI XML counts its <p> (tools/subparagraphs/build.py writes, for each
// file, the count of each of its lines, 0 for none); the reader adds the paragraph number, that of
// the last numbered line. A file without that list shows no numbers.
const fetchSubCounts = fileId => getJSON(`./subparagraphs/${fileId}.json`).catch(() => null);
const HEADING_TYPES = new Set([...titleTypes.keys(), 'nik', 'boo', 'ssh']);
export function subParagraphLabels(lines, counts, script) {
    const labels = new Array(lines.length).fill('');
    // one count per line of the file (its last line break gives one more, empty, line)
    if (!counts || (counts.length !== lines.length && !(counts.length === lines.length - 1 && !lines[lines.length - 1]))) return labels;
    let num = '';
    lines.forEach((line, i) => {
        const parts = line.split(':');
        if (HEADING_TYPES.has(parts[0])) { num = ''; return; }
        if (parts.length > 2 && parts[1]) num = parts[1];
        // the count in the digits of the script, as the paragraph number already is (lines are converted)
        if (num && counts[i]) labels[i] = `${num}.${TextProcessor.basicConvert(String(counts[i]), script)}`;
    });
    return labels;
}
// the number set in the margin, in the line's own flow (text-styles.css, .sub-num): the browser
// puts it on the baseline of the first line of the text, in any script and font. It is text, so
// that it can be selected and copied (Jorge, 2026-12-11): § and a narrow no-break space before it
const subNumberHtml = label => label
    ? `<span class="sub-num" data-sub="${escapeHtml(label)}" aria-hidden="true"><span class="sub-num-label">\u00a7\u202f${escapeHtml(label)}</span></span>` : '';
const subLabel = span => span.firstChild || span;

// The numbers stand in the left margin of the text, --sub-gap from it (text-styles.css: 3.5 times the
// text size, so they keep their distance when the text is enlarged); where the margin can not hold
// the widest number and that gap (a larger text, a narrower pane), they are hidden, all of them
// (sub-num-hidden on the text), rather than cut or run into the text. Checked on the first line
// built and again whenever the pane or the text size changes.
const subWidths = new Map();   // the width of a long number in a font: "§ 1234.56"
function widestNumber(span) {
    const style = getComputedStyle(subLabel(span)), key = `${style.fontFamily}|${style.fontSize}`;
    if (!subWidths.has(key)) {
        const probe = document.createElement('span');
        probe.style.cssText = `position:absolute;visibility:hidden;white-space:nowrap;font-family:${style.fontFamily};font-size:${style.fontSize}`;
        probe.textContent = '\u00a7\u202f1234.56';
        document.body.appendChild(probe);
        subWidths.set(key, probe.getBoundingClientRect().width);
        probe.remove();
    }
    return subWidths.get(key);
}
function checkSubRoom(root) {
    root.classList.remove('sub-num-hidden');
    const span = root.querySelector(':scope > div:not(.ind) > .sub-num');
    if (!span || !span.getClientRects().length) return;
    const line = span.parentNode, gap = -parseFloat(getComputedStyle(span).left) || 0;
    const room = parseFloat(getComputedStyle(line).paddingLeft) || 0;
    root.classList.toggle('sub-num-hidden', room < gap + widestNumber(span) + 8);
}
const checkAllSubRoom = () => document.querySelectorAll('.tab-content').forEach(checkSubRoom);
let subRoomTimer = 0;
const checkSubRoomSoon = () => { clearTimeout(subRoomTimer); subRoomTimer = setTimeout(checkAllSubRoom, 100); };
// the § button of the toolbar shows or hides the numbers for every text; hidden by default
export function applySubNumbers() {
    const shown = appSettings.get('subNumbers') == 'shown';
    document.body.classList.toggle('sub-numbers-hidden', !shown);
    if (shown) checkSubRoomSoon();
    else hideSubZoom();
}
// Line numbering is unavailable while the screen is split: several texts in columns, a commentary
// or subcommentary beside the text, or the scan beside it
export function updateSubNumbersAvailability() {
    const contents = document.querySelector('#text-view-area .tab-contents');
    let split = false;
    if (contents && contents.getClientRects().length) {
        const visible = Array.prototype.filter.call(contents.children,
            el => el.classList.contains('tab-content') && el.getClientRects().length > 0).length;
        split = visible > 1 || contents.classList.contains('with-related')
            || contents.classList.contains('with-subcommentary') || contents.classList.contains('with-scan');
    }
    const button = document.getElementById('subnum-toggle');
    if (button) button.disabled = split;
    document.body.classList.toggle('sub-numbers-split', split);
}
let subAvailFrame = 0;
const subAvailSoon = () => {
    if (!subAvailFrame) subAvailFrame = requestAnimationFrame(() => {
        subAvailFrame = 0;
        updateSubNumbersAvailability();
    });
};
if (typeof MutationObserver !== 'undefined') {
    const contents = document.querySelector('#text-view-area .tab-contents');
    if (contents) new MutationObserver(subAvailSoon).observe(contents, {
        childList: true, subtree: true, attributes: true, attributeFilter: ['class', 'style', 'view']
    });
}
window.addEventListener('resize', checkSubRoomSoon);
document.addEventListener('text-size-change', checkSubRoomSoon);
// the pane changes width without the window (the tree or the dictionary shown or hidden)
const subRoomObserver = window.ResizeObserver ? new ResizeObserver(checkSubRoomSoon) : null;

// the pointer on a number shows it enlarged, as the magnifier of the apparatus popup shows a reading
// (#reading-zoom): a box of its own, #sub-zoom, above the number (below it when there is no room)
let subZoom = null;
function showSubZoom(span) {
    if (!subZoom) {
        subZoom = document.createElement('div');
        subZoom.id = 'sub-zoom';
        subZoom.setAttribute('aria-hidden', 'true');
        document.body.appendChild(subZoom);
    }
    subZoom.textContent = `\u00a7\u202f${span.getAttribute('data-sub')}`; // § as in the margin (text-styles.css)
    subZoom.style.fontFamily = getComputedStyle(subLabel(span)).fontFamily;
    subZoom.style.left = '0px';
    subZoom.style.top = '0px';
    subZoom.style.display = 'block';
    // the span has no width: the number ends at its left edge (it runs leftwards, text-styles.css)
    const box = span.getBoundingClientRect(), margin = 8;
    const w = subZoom.offsetWidth, h = subZoom.offsetHeight;
    const numberWidth = parseFloat(getComputedStyle(subLabel(span)).width) || 0;
    const left = Math.min(Math.max(margin, box.left - numberWidth / 2 - w / 2), window.innerWidth - w - margin);
    let top = box.top - h - 6;
    if (top < margin) top = box.bottom + 6;
    subZoom.style.left = `${left}px`;
    subZoom.style.top = `${top}px`;
}
function hideSubZoom() {
    if (subZoom) subZoom.style.display = 'none';
}
// The M page marks (Myanmar edition) of each line, as the DOM has them once the line is built:
// [number in the file of the line's first mark, [their M values]]. Marks inside the notes do not
// count: the notes are not kept as elements. Lets the scan panel know the marks of the lines whose
// text is not built yet.
function pageMarkTable(lines) {
    let count = 0;
    return lines.map(line => {
        const marks = [];
        line.replace(/<n>[\s\S]*?<\/n>/g, '').replace(/<pb\b([^>]*)>/gi, (_1, attrs) => {
            const m = attrs.match(/(?:^|\s)M\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>\/]+))/i);
            if (m) marks.push(m[1] !== undefined ? m[1] : m[2] !== undefined ? m[2] : m[3]);
            return '';
        });
        const entry = [count, marks];
        count += marks.length;
        return entry;
    });
}
const BUILD_BATCH = 20, BUILD_SLICE_MS = 40; // lines built together; longest slice (a long task is 50 ms)
const escapeHtml = text => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// The elision "…pe…" (an abbreviation between two ellipses, "။" in Myanmar) always stands apart from
// what is around it, a space before and one after, whatever comes there: "rattindivāni …pe… tāni"
// for the texts' "rattindivāni…pe…tāni" (Jorge, 2026-12-12). Only shown so: the text files, their
// offsets and the search keep it as it is; a space next to one already there shows as one.
const ELISION = /(…|။)<w abbr>[^<]*<\/w>[^\s<…။]*(…|။)/g;
const spaceElisions = html => html.replace(ELISION, elision => ` ${elision} `);

// A note with no lemma (an insertion) whose reading is the next words of the text: [k, len, lemma,
// readings, details] with those words as the lemma and the editions that read them moved to the base's
// (details.concord); the entry as it was otherwise.
const plainWord = w => w.normalize('NFC').toLowerCase().replace(/ṁ/g, 'ṃ').replace(/[^a-zāīūṃṅñṭḍṇḷ]/g, '');
function passageAfter(words, k, len, readings, details) {
    const textAfter = n => words.slice(k + 1, k + 1 + n)
        .map(w => plainWord(TextProcessor.convert(TextProcessor.convertFromMixed(w.textContent), Script.RO)));
    for (const [, reading] of readings) {
        const parts = (reading || '').split(/\s+/).map(plainWord).filter(Boolean);
        if (!parts.length || k + parts.length >= words.length) continue;
        if (textAfter(parts.length).join(' ') !== parts.join(' ')) continue;
        const same = readings.filter(([, r]) => r && r.split(/\s+/).map(plainWord).filter(Boolean).join(' ') === parts.join(' '));
        const concord = [...(details?.concord || []), ...same.map(([wit]) => wit)];
        const concordFreq = { ...(details?.concordFreq || {}) };
        same.forEach(([wit, , , freq]) => { if (freq !== undefined) concordFreq[wit] = freq; });
        return [k + parts.length, parts.length, reading, readings.filter(r => !same.includes(r)),
            { ...(details || {}), concord, concordFreq }];
    }
    return [k, len, '', readings, details];
}

function insertionOn(word, readings, text) {
    const inserted = abbreviationInserted(text);
    // basicConvert: the word's letters only, not capitalised as the start of a sentence
    const anchor = TextProcessor.basicConvert(TextProcessor.convertFromMixed(word.textContent), Script.RO).replace(/^[^a-zāīūṃṁṅñṭḍṇḷ']+|[^a-zāīūṃṁṅñṭḍṇḷ']+$/gi, '');
    if (!anchor) return ['', readings];
    return [anchor, readings.map(([wit, reading, silence, ...rest]) => reading ? [wit, `${anchor} ${reading}`, silence, ...rest]
        : silence === 'abbreviates' || silence === 'absent' && inserted.includes(wit) ? [wit, `${anchor} …pe…`, '', ...rest] : [wit, reading, silence, ...rest])];
}

// file ids that have an apparatus (tools/collation-import/apparatus-index.mjs). The build bundles the
// list (virtual:apparatus-files in vite.config.js); the dev server asks for it, once. If it can not
// be loaded every file is tried, as the missing ones just have no apparatus.
let apparatusFiles = null;
function hasApparatus(fileId) {
    if (!apparatusFiles) {
        apparatusFiles = bundledApparatusFiles ? Promise.resolve(new Set(bundledApparatusFiles))
            : getJSON('./json/apparatus-files.json').then(ids => new Set(ids), () => null);
    }
    return apparatusFiles.then(ids => !ids || ids.has(fileId));
}
// critical apparatus of a file, or null when it has none
const fetchApparatus = fileId => getJSON(`./apparatus/${fileId}.json`, { cache: 'no-cache' }).catch(() => null);
const apparatusOf = fileId => hasApparatus(fileId).then(has => has
    ? fetchApparatus(fileId) : null);

// the T and P page marks already at the start of their page, which PageTag.moveBeforeWord leaves
// where they are: {fileId: ["T=1.8", …]} (tools/page-marks/build.mjs); asked for once, {} if it fails
let markExceptions = null;
const pageMarkExceptions = () => markExceptions ||= getJSON('./json/page-mark-exceptions.json').catch(() => ({}));

// texts asked for before the tree is loaded (FileDisplay.prefetch): [text, apparatus] promises,
// taken by the first load of that file
const prefetched = new Map();

// the language tag of the Pāli text in a script (BCP 47: Pāli and the ISO 15924 script)
const SCRIPT_SUBTAGS = new Map([['si', 'Sinh'], ['hi', 'Deva'], ['ro', 'Latn'], ['th', 'Thai'], ['lo', 'Laoo'],
    ['my', 'Mymr'], ['km', 'Khmr'], ['be', 'Beng']]);
const paliLang = script => SCRIPT_SUBTAGS.has(script) ? `pi-${SCRIPT_SUBTAGS.get(script)}` : 'pi';

const LEFTOVER = 8;   // px (readingPosition)

export class FileDisplay {
    constructor(elem, appTabs, fileId, collObj, highlight) {
        this.root = elem;
        this.scrollRoot = elem.closest('.mobile-reader-scroll') || elem;
        this.mobile = this.scrollRoot !== elem;
        this.fileId = fileId;
        this.root.setAttribute('file-id', fileId); // for the reports from the popups (report-dialog.js)
        this.collection = new Collection(collObj, this, appTabs);
        this.linkHandler = new LinkHandler(this);
        //this.wordDisplay = new WordDisplay(this);
        this.lineToOpen = highlight.lineToOpen || 0;
        this.section = highlight.section || 0; // 1-based line of a title: the whole text, opened there
        this.highlight = highlight;
        this.data = ''; // raw text in sinhala script
        this.script = appSettings.get('paliScript'); // per tab script
        this.prevScrollPos = 0; // for hiding navbar
        this.readLine = 0; // the line at the top of the view, kept to reopen the tab there
        this.readOffset = 0;
        this.pendingLine = 0; // a restored tab: the line to show once it is loaded and visible
        this.buildQueue = []; this.buildTimer = null; this.built = []; // buildProgressively
        if (!this.mobile) watchReading(elem);
        this.registerEvents();
    }
    // the texts the reader will open at startup (the tabs of the last visit, a link), asked for while
    // the tree is still loading; ids that are not files just answer 404 and are not used
    static prefetch(fileId) {
        if (!/^[\w-]+$/.test(fileId) || prefetched.has(fileId)) return;
        const text = Promise.resolve(Util.fetchText(fileId));
        text.catch(() => { prefetched.delete(fileId); });
        prefetched.set(fileId, [text, apparatusOf(fileId), fetchSubCounts(fileId)]);
    }
    // the texts asked for by the head of the page (scripts/startup-prefetch.js) before the bundle
    // ran; a request that failed there is made again here
    static adoptStartup(startup) {
        Object.keys((startup && startup.texts) || {}).forEach(fileId => {
            if (prefetched.has(fileId)) return;
            const [text, apparatus, subCounts] = startup.texts[fileId];
            prefetched.set(fileId, [text.catch(() => Util.fetchText(fileId)), apparatus, subCounts]);
        });
    }
    // startup is over: what was asked for and not opened is not kept
    static dropPrefetched() {
        prefetched.clear();
    }
    async load({ text, settleBeforePositioning = false } = {}) {
        try {
            // the text, its apparatus and its sub-paragraph counts are asked for at once
            const [textRequest, apparatusRequest, subRequest] = prefetched.get(this.fileId)
                || [null, apparatusOf(this.fileId), fetchSubCounts(this.fileId)];
            prefetched.delete(this.fileId);
            const exceptionsRequest = pageMarkExceptions();
            this.data = text ?? await (textRequest || Util.fetchText(this.fileId));
            this.subCounts = await subRequest;
            // critical apparatus of the four editions (four nikāyas only): {line: [[word, lemmaWords, n, text]]}
            this.apparatus = await apparatusRequest;

            if (!document.documentElement.contains(this.root)) return;
            if (this.highlight.words) {
                this.data = HitHighlighter.markOffsets(this.data, this.highlight);
            }
            // after the highlight, whose offsets count the text as it is
            ((await exceptionsRequest)[this.fileId] || []).forEach(mark => {
                this.data = this.data.replace(`<pb ${mark}/>`, `<pb ${mark} at-start/>`);
            });
            // consecutive Sinhala letters; a word followed by the abbreviation sign (pe॰, dī॰) is an
            // abbreviation, not Pali: marked so that it opens no card
            this.data = this.data.replace(/([ം-ෟ]+)(?=(॰)?)/g, (_, word, sign) => sign ? `<w abbr>${word}</w>` : `<w>${word}</w>`);
            this.refresh();
            if (settleBeforePositioning) {
                await this.whenBuilt();
                if (!document.documentElement.contains(this.root)) return;
                this.pendingLine ||= this.lineToOpen;
            }
            this.linkHandler.openAndHighlightLine(this.lineToOpen, !settleBeforePositioning);
            if (this.highlight.words) this.linkHandler.openHighlightedLines();
            // a section: at its title, unless a line to show or a reading position was given
            if (this.section && !this.lineToOpen && !this.pendingLine) this.pendingLine = this.section;
            this.loaded = true;
            this.applyPendingLine();
        } catch (e) {
            console.error(`Failed to load text file ${this.fileId}:`, e);
            if (document.documentElement.contains(this.root)) {
                this.root.appendChild(create('p', { role: 'alert' }, UT('text.load-failed', { file: this.fileId })));
            }
        }
    }
    // dev server: the apparatus of this file was rebuilt (vite.config.js); redraw the lines whose
    // entries changed, keeping the open titles and the reading position
    async reloadApparatus() {
        apparatusFiles = null;   // the list of files that have an apparatus may have changed too
        const old = this.apparatus || {};
        this.apparatus = await fetchApparatus(this.fileId);
        const now = this.apparatus || {};
        const lines = TextProcessor.basicConvert(this.data, this.script).split(/\r?\n/);
        for (const ind of new Set([...Object.keys(old), ...Object.keys(now)])) {
            if (JSON.stringify(old[ind]) == JSON.stringify(now[ind])) continue;
            const [rendType, , text] = this.lineToParts(lines[ind - 1]);
            childrenOf(this.root, `[line-ind="${ind}"]`).forEach(div => childrenOf(div, '.line-text').forEach(old =>
                div.replaceChild(this.textLineRender(text, rendType, +ind), old)));
        }
    }
    registerEvents() {
        Note.registerEvents(this);
        PageTag.registerEvents(this);
        const root = this.root;
        // the reader's own scrolling (a placement may move the pane programmatically; that is not
        // the reader): wheel, touch and the keys that scroll. It stops a pending placement
        // (scrollToDiv) so that the reader keeps what they scrolled to
        this.userScrolled = false;
        const scrolled = () => { this.userScrolled = true; };
        root.addEventListener('wheel', scrolled, { passive: true });
        root.addEventListener('touchmove', scrolled, { passive: true });
        // the scroll bar (the pane itself is pressed, not its text) and the middle button
        root.addEventListener('mousedown', e => { if (e.target == root || e.button == 1) scrolled(); });
        root.addEventListener('keydown', e => {
            if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '].includes(e.key)) scrolled();
        });
        on(root, 'click', '[tt] .line-text', (e, el) => {
            if (this.mobile) return; // mobile reads continuously, including across headings
            const div = el.parentNode;
            this.openTitleDiv(div, true);
            this.scrollToDiv(div);
        });
        on(root, 'click', '.hangnum,.titnum', e => this.collection.renderOnClick(e));
        root.addEventListener('scroll', () => {
            scanPanel.onTextScroll(this); // the scan panel follows the reading
            clearTimeout(this.readTimer);
            this.readTimer = setTimeout(() => {
                const { line, offset } = this.readingPosition();
                this.readLine = line;
                this.readOffset = offset;
            }, 300);
        });
        // PROTOTYPE: the pointer on a sub-paragraph number shows it enlarged (showSubZoom)
        on(root, 'mouseenter', '.sub-num', (_e, span) => { if (!byTouch()) showSubZoom(span); });
        on(root, 'mouseleave', '.sub-num', hideSubZoom);
        root.addEventListener('scroll', hideSubZoom, { passive: true }); // the box would stay where the number was
        on(root, 'mouseenter', 'w.collated, .collated-gap', (e, el) => { if (!this.mobile) apparatusPopup.hover(el, apparatusData.get(el), this.script); });
        on(root, 'mouseleave', 'w.collated, .collated-gap', () => { if (!this.mobile) apparatusPopup.leave(); });
        on(root, 'mouseenter', 'w', (_e, word) => { if (!this.mobile && !byTouch()) grammarCard.hover(word); });
        on(root, 'mouseleave', 'w', () => { if (!this.mobile && !byTouch()) grammarCard.leave(); });
        // Every tap can open the card, even if the browser leaves its synthetic mouse over the word.
        on(root, 'click', 'div[line-ind]:not([tt]) w', (_e, word) => {
            if (!this.mobile && byTouch()) grammarCard.hover(word, true);
        });
        // from the keyboard: a word selected (by double click, or with Shift and the arrows in caret
        // browsing) and Enter open its apparatus, or its grammar card, as the mouse would; no word
        // needs to be a stop of Tab, which would make hundreds of them in a text
        this.wordKeydown = e => {
            if (this.mobile) return;
            if (e.key != 'Enter' || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
            // only when the focus is on no control or widget of the page (a tab, the tree, a menu):
            // on the page itself, or in this text but not on a control inside it
            const target = e.target;
            if (target != document.body && target != document.documentElement && !root.contains(target)) return;
            if (target.closest && target.closest('input, textarea, select, button, a[href], [contenteditable], dialog')) return;
            const selection = window.getSelection();
            if (!selection || selection.isCollapsed || /\s/.test(String(selection).trim())) return;
            const node = selection.anchorNode;
            const word = node && (node.nodeType == Node.ELEMENT_NODE ? node : node.parentElement).closest('w');
            if (!word || !root.contains(word)) return;
            e.preventDefault();
            const entries = word.classList.contains('collated') && apparatusData.get(word);
            if (entries && entries.length && !document.body.classList.contains('apparatus-hidden')) apparatusPopup.hover(word, entries, this.script, true);
            else grammarCard.hover(word, true);
        };
        if (!this.mobile) document.addEventListener('keydown', this.wordKeydown);
        /*.scroll(e => { // auto hide the navbar on scroll down
            const curPos = e.currentTarget.scrollTop;
            const shift = curPos - this.prevScrollPos;
            if (this.prevScrollPos && shift)
                this.adjustTitleBarScroll(shift);
            this.prevScrollPos = curPos;
        });*/
    }
    /*adjustTitleBarScroll(shift) {
        const top = offset(qs('#nav-bar')).top;
        let newTop;
        if (shift > 0) {
            newTop = Math.max(top - shift, -qs('#nav-bar').offsetHeight);
        } else {
            newTop = Math.min(top - shift, 0);
        }
        qs('#nav-bar').style.top = `${newTop}px`;
        qs('#nav-bar-placeholder').style.height = `${qs('#nav-bar').offsetHeight + newTop}px`;
    }*/
    // progressive: the title will be shown at the top of the view (a click on it, the start of a
    // section): what fills the view is built now and the rest of its text little by little
    // (buildProgressively); otherwise all of it now, since what is shown may be further down
    openTitleDiv(div, progressive = false) { // can be static too
        const open = div.classList.toggle('open');
        const lines = [];   // the siblings after the title up to the next one of its level
        for (let line = div.nextElementSibling; line && !line.matches(`[tt|="${div.getAttribute('tt')}"]`); line = line.nextElementSibling) lines.push(line);
        if (open && !progressive) this.renderLines(lines); // their text, the first time they are shown
        // only writes, one per line (reading the computed style of each line after changing the
        // previous one makes the browser recompute the styles once per line)
        lines.forEach(line => {
            if (line.hasAttribute('tt')) line.classList.toggle('open', open);
            else line.style.display = open ? '' : 'none';
        });
        if (open && progressive) this.buildProgressively(div, lines);
        scanPanel.onTextScroll(this); // opening/closing a title changes what is being read
    }
    // The first visible line and how far the reader has scrolled into it. A line of which only the last
    // pixels are left is not being read: a title is placed a few pixels under the top, where the end of the
    // line above it, the last of another sutta, still shows.
    readingPosition() {
        if (!this.loaded || !isVisible(this.root)) return { line: this.readLine, offset: this.readOffset };
        const top = this.scrollRoot.getBoundingClientRect().top;
        const div = childrenOf(this.root, 'div[line-ind]').find(d => d.getClientRects().length && d.getBoundingClientRect().bottom > top + LEFTOVER);
        return div ? { line: Number(div.getAttribute('line-ind')), offset: Math.max(0,
            this.mobile ? top - div.getBoundingClientRect().top : -position(div).top) }
            : { line: 0, offset: 0 };
    }
    lineBeingRead() {
        return this.readingPosition().line;
    }
    // a restored tab: back at the line it was read at, once loaded and visible (a hidden tab can not scroll)
    applyPendingLine() {
        if (!this.pendingLine || !this.loaded || !isVisible(this.root)) return;
        const div = childrenOf(this.root, `[line-ind="${this.pendingLine}"]`)[0];
        const offset = this.pendingOffset;
        this.pendingLine = 0;
        this.pendingOffset = undefined;
        if (!div) return;
        if (!div.hasAttribute('tt')) this.linkHandler.openDivToShowLine(div); // a title is always shown: nothing to open
        this.scrollToDiv(div, offset);
    }
    scrollToDiv(div, offset) {
        if (!div) return;
        cancelAnimationFrame(this.placing);
        this.finishPlacement?.();
        const target = div, root = this.scrollRoot;
        setPlacing(root, true);
        this.placed = true; // brought here, not read up to here (bookmarks.js)
        this.userScrolled = false; // the placement owns the scroll until the reader scrolls it again
        if (offset !== undefined) {
            // While restoring an exact position, let the target lay out and keep the browser
            // from moving the scroll position as nearby lines finish their own layout.
            target.style.contentVisibility = 'visible';
            root.style.overflowAnchor = 'none';
            this.finishPlacement = () => {
                target.style.contentVisibility = '';
                root.style.overflowAnchor = '';
                this.finishPlacement = null;
            };
        }
        const place = () => {
            const withinLine = offset ? Math.min(offset, Math.max(0, target.getBoundingClientRect().height - 1)) : 0;
            const top = this.mobile ? div.getBoundingClientRect().top - root.getBoundingClientRect().top : position(div).top;
            root.scrollTop = root.scrollTop + top + withinLine;
            return [root.scrollTop, this.mobile ? div.getBoundingClientRect().top - root.getBoundingClientRect().top : position(div).top];
        };
        let [scrolled, top] = place(), frames = 600, settled = 0;
        // the lines that come near the view are laid out only in the next frames (content-visibility),
        // with heights other than the estimated ones, which moves the line: placed again whenever it
        // has moved, unless the reader scrolled it (wheel, touch, the keys); the same while the text is
        // still being built little by little (buildProgressively): placed until it has been still for a
        // few frames and the build is done, so that a rebuilt text (changeScript) or a restored tab is
        // left at its line whatever else moved the pane meanwhile
        const again = () => {
            if (this.userScrolled || !frames--) { // the reader scrolled, or it never settles
                this.finishPlacement?.();
                setPlacing(root, false);
                return;
            }
            const currentTop = this.mobile ? div.getBoundingClientRect().top - root.getBoundingClientRect().top : position(div).top;
            if (Math.abs(currentTop - top) >= 1) {
                [scrolled, top] = place();
                settled = 0;
            } else if (++settled >= 10 && !this.buildQueue.length) {
                this.finishPlacement?.();
                setPlacing(root, false);
                return;
            }
            this.placing = requestAnimationFrame(again);
        };
        this.placing = requestAnimationFrame(again);
    }
    changeScript() {
        if (this.script != appSettings.get('paliScript')) {
            this.script = appSettings.get('paliScript');
            const { line, offset } = this.readingPosition(); // the text is rebuilt: read on where it was
            this.refresh();
            if (line) [this.pendingLine, this.pendingOffset] = [line, offset];
            this.applyPendingLine();
        }
    }
    refresh() { // change script, abbre and pageTags
        this.root.textContent = '';
        this.root.setAttribute('script', this.script);
        this.root.setAttribute('lang', paliLang(this.script)); // for screen readers and the browser's language tools
        const lines = this.lines = TextProcessor.basicConvert(this.data, this.script).split(/\r?\n/); // text files may use \n or \r\n line breaks
        // Page references sent to the server use the original ASCII digits, even when the
        // displayed text converts digits to the selected script.
        this.pageMarks = pageMarkTable(this.data.split(/\r?\n/));
        // Deferred rendering: every line has its div, in the file's order, but only the titles (the
        // index of the text) get their text now; the text of the other lines is built the first
        // time they are shown (renderLines), so a large text opened at its index does not build its
        // tens of thousands of words.
        // The divs as one HTML string, parsed once by the browser (building each line as an element
        // took most of the time of opening a large text)
        this.rendered = lines.map(line => titleTypes.has(line.split(':')[0]));
        this.subLabels = subParagraphLabels(lines, this.subCounts, this.script);
        this.subRoomChecked = false;
        if (subRoomObserver) subRoomObserver.observe(this.root);
        this.buildQueue = []; // the lines of a refreshed text are new divs
        this.root.insertAdjacentHTML('beforeend', lines.map((line, ind) => this.lineHtml(line, ind)).join(''));
        this.finishLines(childrenOf(this.root, '[tt]'));
        // the whole text open, to be read through all its sections: from the section opened, if one
        // was, else from the start (namo, the names of the collection and the book, the first title)
        this.openWhole(this.section ? childrenOf(this.root, `[line-ind="${this.section}"]`)[0] || null : null);
        this.collection.renderTop();
        scanPanel.onTextScroll(this);
    }

    // every title open and every line shown; built from title on (what the reader sees first; the
    // first line if none), then the rest of the text, before it, little by little (buildProgressively)
    openWhole(title) {
        const divs = childrenOf(this.root, 'div[line-ind]');
        divs.forEach(div => {   // only writes, as in openTitleDiv
            if (div.hasAttribute('tt')) div.classList.add('open');
            else div.style.display = '';
        });
        const at = Math.max(0, divs.indexOf(title));
        this.buildProgressively(title || divs[0], divs.slice(at).concat(divs.slice(0, at)));
        scanPanel.onTextScroll(this);
    }

    // The usual way of keeping long work on the main thread from blocking the page: in slices of
    // at most BUILD_SLICE_MS, between which the browser handles input and paints. First the lines
    // that fill two views below the title (in batches of BUILD_BATCH, measured after each), so what
    // the reader sees is complete at once; then the rest of the section.
    buildProgressively(title, divs) {
        const pending = divs.filter(div => !this.rendered[div.getAttribute('line-ind') - 1]);
        const enough = this.scrollRoot.clientHeight * 2;
        const titleTop = title.getBoundingClientRect().top;
        let k = 0;
        while (k < pending.length) {
            const batch = pending.slice(k, k += BUILD_BATCH);
            this.renderLines(batch);
            if (batch[batch.length - 1].getBoundingClientRect().top - titleTop > enough) break;
        }
        if (k >= pending.length) return;
        this.buildQueue.push(...pending.slice(k));
        if (this.buildTimer) return;
        const slice = () => {
            const end = performance.now() + BUILD_SLICE_MS;
            while (this.buildQueue.length && performance.now() < end) this.renderLines(this.buildQueue.splice(0, BUILD_BATCH));
            if (this.buildQueue.length) return this.buildTimer = setTimeout(slice, 0);
            this.buildTimer = null;
            scanPanel.onTextScroll(this); // the page marks of the lines just built
            this.built.forEach(resolve => resolve());
            this.built = [];
        };
        this.buildTimer = setTimeout(slice, 0);
    }
    // resolves when no line is waiting to be built
    whenBuilt() {
        return this.buildTimer ? new Promise(resolve => this.built.push(resolve)) : Promise.resolve();
    }

    dispose() {
        document.removeEventListener('keydown', this.wordKeydown);
        clearTimeout(this.buildTimer);
        clearTimeout(this.readTimer);
        cancelAnimationFrame(this.placing);
        this.finishPlacement?.();
        this.built.forEach(resolve => resolve());
        this.built = [];
    }

    // builds the text of the line divs given that do not have it yet
    renderLines(divs) {
        const built = [];
        divs.forEach(div => {
            const ind = Number(div.getAttribute('line-ind')) - 1;
            if (!(ind >= 0) || this.rendered[ind]) return;
            this.rendered[ind] = true;
            const label = this.subLabels && this.subLabels[ind];
            if (label) div.classList.add('has-sub'); // a centred line lays the number out apart (text-styles.css)
            div.innerHTML = subNumberHtml(label) + this.lineContent(...this.lineToParts(this.lines[ind], false));
            built.push(div);
        });
        if (built.length) this.finishLines(built);
        if (built.length && !this.subRoomChecked && this.root.querySelector('.sub-num')) {
            this.subRoomChecked = true;
            checkSubRoom(this.root);
        }
    }
    // what needs the DOM, for the lines just built, all at once (as textLineRender does for one
    // line): the apparatus, the notes, the page marks and their errata
    finishLines(divs) {
        const spans = [];
        divs.forEach(div => spans.push(...childrenOf(div, '.line-text')));
        if (this.apparatus) spans.forEach(span => {
            const lineInd = Number(span.parentNode.getAttribute('line-ind'));
            if (this.apparatus[lineInd]) this.addApparatus(span, lineInd);
        });
        Note.render(spans);
        PageTag.render(spans);
        scanPanel.fixDividers(this, spans);
        addTranslations(this.root, divs);
    }

    // the page marks for the scan panel: {m: its M value, i: its number among the M marks of the file}
    pageMarkOf(pb) {
        const line = pb.closest('[line-ind]');
        const ind = Number(line.getAttribute('line-ind')) - 1;
        const i = this.pageMarks[ind][0] + Array.prototype.indexOf.call(line.querySelectorAll('pb[M]'), pb);
        return this.pageMarkAt(i);
    }
    pageMarkCount() {
        const last = this.pageMarks[this.pageMarks.length - 1];
        return last ? last[0] + last[1].length : 0;
    }
    pageMarkAt(i) { // the line holding mark i: the last one whose first mark is not after it
        let lo = 0, hi = this.pageMarks.length - 1;
        while (lo < hi) {
            const mid = (lo + hi + 1) >> 1;
            if (this.pageMarks[mid][0] <= i) lo = mid; else hi = mid - 1;
        }
        return { m: this.pageMarks[lo][1][i - this.pageMarks[lo][0]], i };
    }
    // the last mark in the lines before line ind (0-based), built or not; null if none
    pageMarkBefore(ind) {
        const count = ind < this.pageMarks.length ? this.pageMarks[ind][0] : this.pageMarkCount();
        return count ? this.pageMarkAt(count - 1) : null;
    }

    // the div of a line: a title with its text, any other line hidden and empty (renderLines fills it)
    lineHtml(line, ind) {
        const [rendType, paraNum, text] = this.lineToParts(line);
        // the classes split at spaces, each once
        const classes = [...new Set(rendType.match(/[^\x20\t\r\n\f]+/g) || [])];
        const attrs = `${classes.length ? ` class="${escapeHtml(classes.join(' '))}"` : ''} line-ind="${ind + 1}"`;
        if (titleTypes.has(rendType)) return `<div${attrs} tt="${titleTypes.get(rendType)}">${this.lineContent(rendType, paraNum, text)}</div>`;
        return `<div${attrs} style="display: none;"></div>`;
    }
    // the HTML inside a line div: its number and its text, as textLineRender makes it but without
    // the apparatus, notes and page marks (finishLines adds them)
    lineContent(rendType, paraNum, text) {
        const lineText = `<span class="line-text">${expandSelfClosing(spaceElisions(TextProcessor.beautify(text, this.script, rendType)))}</span>`;
        if (titleTypes.has(rendType)) return (paraNum ? `<span class="titnum">${escapeHtml(paraNum)}.</span>` : '') + lineText;
        let num = '';
        if (paraNum) num = `<span class="hangnum${paraNum.length > 4 ? ' long' : ''}">${escapeHtml(paraNum)}.</span>`;
        else if (['bod', 'gax', 'gae'].includes(rendType)) num = '<span class="hangnum"></span>'; // just for the first line indent
        return num + lineText;
    }

    lineToParts(line, warn = true) {
        const parts = line.split(':');
        if (warn && line && (parts.length < 2 || parts.length > 3)) {
            console.log(`malformed line ${line} in file ${this.fileId}`);
        }
        return [parts[0], parts.length > 2 ? parts[1] : '', parts[parts.length - 1]];
    }
    /**
     * convert the text to beautiful html based on the script selected and other settings
     * <n> and <pd> tags. converting dandas/abbrev, removing spaces, and addition ZWJ
     * @param {String} text 
     */
    textLineRender(text, rendType = '', lineInd = 0) {
        text = spaceElisions(TextProcessor.beautify(text, this.script, rendType));
        const span = setHtml(create('span', { class: 'line-text' }), text);
        this.addApparatus(span, lineInd);
        // Notes and page tag rendering according to the settings
        Note.render(span);
        PageTag.render(span);

        return span;
    }

    // Underline the lemma words of each apparatus entry and add the entry as a note after
    // them (rendered like the VRI notes, according to the footnote format setting).
    addApparatus(span, lineInd) {
        const entries = this.apparatus && this.apparatus[lineInd];
        if (!entries) return;
        // the words of the line outside its notes (a closest() per word takes
        // most of the time of building a large section)
        const line = span, words = [];
        const all = line.getElementsByTagName('w');
        for (let i = 0; i < all.length; i++) {
            let node = all[i].parentNode;
            while (node !== line && node.nodeName != 'N') node = node.parentNode;
            if (node === line) words.push(all[i]);
        }
        const attach = (el, entry, dotted) => {
            if (dotted) el.classList.add('collated-dotted');
            const list = apparatusData.get(el) || [];   // a word may be in several lemmas
            list.push(entry);
            apparatusData.set(el, list);
        };
        for (let [k, len, num, text, lemma, readings, pages, facs, details] of entries) {
            if (!words[k]) continue;
            // a note with no lemma ("Kᵉ Sᵉ insert …pe… ‖ Cᵉ Eᵉ maraṇadhamme … pariyesamāno") whose
            // reading is the words of the text right after its place: those words are its lemma, and
            // the editions that read them agree with the base (Jorge, 2026-12-12: Bᵉ was missing from it)
            if (!lemma) [k, len, lemma, readings, details] = passageAfter(words, k, len, readings, details);
            // a true insertion (the base has nothing there): shown on the word it follows, "samāno" in
            // the base, "samāno maraṇadhamme … pariyesamāno" or "samāno …pe…" in the editions that add
            // to it, so that the base has its row and the entry its lemma (Jorge, 2026-12-12)
            if (!lemma) [lemma, readings] = insertionOn(words[k], readings, text);
            // the lemma with the apostrophes of its words in the text (the collation drops them)
            const lemmaWords = words.slice(Math.max(0, k - len + 1), k + 1)
                .map(w => TextProcessor.convert(TextProcessor.convertFromMixed(w.textContent), Script.RO));
            const entry = [num, text, lemmaWithApostrophes(lemma, lemmaWords), readings, pages, facs || {}, details];
            // dotted: an omission of several words, and any lemma of four words or more (Jorge, 2026-12-12)
            const dotted = len >= 4 || len > 1 && readings.some(([, reading, silence]) => !reading && (silence === 'omits' || silence === 'absent'));
            for (let j = Math.max(0, k - len + 1); j <= k; j++) {
                words[j].classList.add('collated');
                attach(words[j], entry, dotted);
                // a lemma of several words is one mark: the text between its words is
                // underlined too and carries the same entries (when the words are siblings)
                if (j < k) this.lemmaGap(words[j], words[j + 1]).forEach(gap => attach(gap, entry, dotted));
            }
            if (num === null) continue;                   // standalone DoP notes open on the word
            let top = words[k];                          // a direct child of the line, so that
            while (top.parentNode !== span) top = top.parentNode;   // Note.render sees the note
            insertAfter(create('n', { class: 'collation', num }, apparatusNoteText(text)), top);
        }
    }

    // the text between two consecutive words of a lemma, wrapped in span.collated-gap; empty if
    // the words are not siblings (then each word keeps its own underline)
    lemmaGap(from, to) {
        const between = [];
        for (let node = from.nextSibling; node !== to; node = node.nextSibling) {
            if (!node) return [];
            between.push(node);
        }
        return between.map(node => {
            if (node.nodeType == Node.TEXT_NODE) {
                const gap = create('span', { class: 'collated-gap' });
                node.parentNode.insertBefore(gap, node);
                gap.appendChild(node);
                return gap;
            }
            return node.classList && node.classList.contains('collated-gap') ? node : null;
        }).filter(Boolean);
    }

}


