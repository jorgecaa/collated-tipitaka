import './vendor.js'; // first: the globals the other modules use ($, dialogPolyfill)
import './input-mode.js'; // a finger or a mouse: the class touch-input of <html>, before anything is drawn
import { qs, qsa, create, append, empty, fromHtml, on } from './dom.js';
import { initTranslationToggle } from './translation.js';
import { paliScriptInfo } from './pali-script.js';
import { appSettings, languageScripts, languageFlags } from './settings.js';
import { t, UT, translateStatic, uiLanguage, uiLanguageList, setUiLanguage } from './i18n.js';
import { PitakaTabs } from './pitaka-tabs.js';
import { searchClient } from './search-client.js';
import { sideTabs } from './side-tabs.js';
import { PitakaTree } from './pitaka-tree.js';
import { bookmarks } from './bookmarks.js';
import { treeGoto } from './tree-goto.js';
import { LinkHandler } from './note-tag.js';
import { keepReadingThrough } from './reading-anchor.js';
import { Util, slideMenu, openLinkedDocument, vManager } from './util.js';
import { radioGroup, syncRadios } from './radio-group.js';
import { scanPanel } from './scan-panel.js';
import { apparatusPopup } from './apparatus-popup.js';
import { dpdPanel } from './dpd-panel.js';
import { grammarCard } from './grammar-card.js';
import { FileDisplay, applySubNumbers, updateSubNumbersAvailability } from './file-display.js';
import { initCopyText } from './copy-text.js';
import { initLocationStrip } from './location-strip.js';
import { initParallels } from './parallels.js';
import { initReadingWidth } from './reading-width.js';
import { applyTheme } from './theme.js';
import { MobileReader } from './mobile-reader.js';

// the texts opened at startup (the link's, the kept tabs'), asked for by the head of the page
// (scripts/startup-prefetch.js) before the bundle ran, taken now instead of once the tree is loaded
FileDisplay.adoptStartup(window.tipitakaStartup);
translateStatic(); // interface texts of index.html in the interface language
scanPanel.init();
apparatusPopup.init();
dpdPanel.init();
grammarCard.init();
const appTree = new PitakaTree(qs('.pitaka-tree'));
const appTabs = new PitakaTabs(qs('.text-section'), appTree);
// Show the mobile home while the tree data arrives. Its navigation uses the data directly;
// the desktop tree and the desktop's saved tabs are only needed on a desktop-sized viewport.
let mobile = null, desktopReady = false;
const prepareDesktop = () => {
    if (desktopReady || !appTree.dataReady || mobile?.active) return;
    appTree.renderDesktop();
    appTabs.restore();
    desktopReady = true;
};
const treeReady = appTree.initialize(appTabs, { renderDesktop: false });
mobile = appTabs.mobile = new MobileReader(appTree, appTabs, treeReady, prepareDesktop);
treeReady.then(function () {
    if (!mobile.active) prepareDesktop();
    LinkHandler.tryStartupLocation(appTree, appTabs);
    searchClient.fromAddress(); // a query in the address: its hits in a tab of their own, shown
    openLinkedDocument();

    FileDisplay.dropPrefetched();
}, () => FileDisplay.dropPrefetched());
// dev server: a collated XML was saved and its apparatus rebuilt (vite.config.js)
if (import.meta.hot) {
    import.meta.hot.on('apparatus-update', ({ files }) => appTabs.reloadApparatus(files));
}
// the sidebar's tabs (tree, search) and the search: its form in the sidebar, opened by the Search
// button; its hits in a tab of the text area. The box of the tree tab that goes to a text by its
// reference (tree-goto.js) opens it once the tree is loaded
sideTabs.init();
// the sidebar, hidden and opened again (its button, or a panel closing), always opens on the tree
// (Navigation), not on Search (Jorge, 2026-12-12); the Search button opens it on Search
document.addEventListener('tree-open', () => sideTabs.select('tree'));
searchClient.init(appTree, appTabs);
treeGoto.init(appTree, appTabs, treeReady);
bookmarks.init(appTree, appTabs, treeReady);


// populating the language menu and reader options
// Language menu (top bar): the language sets both the interface and the script of the Pali text,
// with the flag of that script, or of the language itself (languageFlags); offered when there is
// more than one language. Rebuilt on every change: the options and their active state, and the
// current language shown by the button
const languageList = qs('#lang-menu .lang-menu-list');
function populateLanguageMenu() {
    const languages = uiLanguageList();
    document.body.classList.toggle('single-language', languages.length < 2);
    empty(languageList);
    languages.forEach(([code, name]) => {
        const script = languageScripts.get(code) || languageScripts.get('en');
        const flag = languageFlags.has(code) ? { f: languageFlags.get(code) } : paliScriptInfo.get(script)[3];
        const option = Util.createLanguageSelectOption(code, ['', name, [], flag]);
        option.classList.toggle('active', code == uiLanguage);
        append(languageList, option);
    });
    syncRadios(languageList); // the roles and the one option reached with Tab, after the rebuild
    qsa('.lang-toggle .lang-current').forEach(el => {
        el.textContent = (languages.find(([code]) => code == uiLanguage) || ['', ''])[1];
    });
}
populateLanguageMenu();
// the arrows only move among the languages; Space or Enter chooses one (the interface is re-translated in place)
radioGroup(languageList, { chooseOnMove: false });
on(languageList, 'click', '.option', (e, option) => {
    setUiLanguage(option.getAttribute('value'));
    slideMenu(qs('#lang-menu'), false, { duration: 200 });
});
// the interface language changed without a reload: the menu and the bar button name the new one,
// the tree and the texts follow the new script of the Pali (settings.js has already set it)
document.addEventListener('ui-language-change', () => {
    populateLanguageMenu();
    appTree.changeScript();
    appTabs.changeScript();
    vManager.updateTreeToggle();
});

function changeTextSize(size) { // only the text being read: the rest of the interface keeps its size
    keepReadingThrough(() => document.documentElement.style.setProperty('--text-size', `${size}px`));
    document.dispatchEvent(new CustomEvent('text-size-change')); // the margins change (file-display.js: the sub-paragraph numbers)
}

// the interface: the root font size, in percent of the browser's (which the reader may have set
// larger), followed by every rem of the interface; the panels lay themselves out again on resize
function changeUiSize(percent) {
    keepReadingThrough(() => { document.documentElement.style.fontSize = percent == '100' ? '' : `${percent}%`; });
    window.dispatchEvent(new Event('resize'));
}

// the children of el that match selector, as an array
const childrenOf = (el, selector) => Array.prototype.filter.call(el.children, child => child.matches(selector));

function populateFormatSelect(formatList, select, settingName, onChangeCallback = '') {
    formatList.forEach((format, val) => {
        const example = fromHtml(format[1]); // null for an empty example ('do not show')
        if (example) example.classList.add('example');
        append(select, create('div', { class: 'option', value: val }, create('span', { class: 'name' }, UT(format[0])), example));
    });
    on(select, 'click', '.option', (e, option) => {
        const val = appSettings.set(settingName, option.getAttribute('value'));
        if (onChangeCallback) onChangeCallback(val);
        childrenOf(option.parentElement, '*').forEach(sibling => sibling.classList.remove('active'));
        option.classList.add('active'); // the options dialog stays open for more changes
    });
    childrenOf(select, `[value="${appSettings.get(settingName)}"]`).forEach(option => option.classList.add('active')); // initial set
    radioGroup(select);   // for the keyboard and screen readers, named by its heading
}

populateFormatSelect(appSettings.textSizeList, qs('#text-size-select'), 'textSize', changeTextSize);
populateFormatSelect(appSettings.uiSizeList, qs('#ui-size-select'), 'uiSize', changeUiSize);
// the toolbar steps through the same text sizes as the options dialog
const textSizes = [...appSettings.textSizeList.keys()];
function stepTextSize(step) {
    const i = textSizes.indexOf(appSettings.get('textSize')) + step;
    if (i >= 0 && i < textSizes.length) childrenOf(qs('#text-size-select'), `[value="${textSizes[i]}"]`).forEach(option => option.click());
}
qs('#text-smaller').addEventListener('click', () => stepTextSize(-1));
qs('#text-larger').addEventListener('click', () => stepTextSize(1));
populateFormatSelect(appSettings.tabViewList, qs('#tab-view-select'), 'tabViewFormat', appTabs.setTCView.bind(appTabs));
populateFormatSelect(appSettings.footnoteFormatList, qs('#footnote-format-select'), 'footnoteFormat', appTabs.changeTextFormat.bind(appTabs));
populateFormatSelect(appSettings.pageTagFormatList, qs('#pagetag-format-select'), 'pageTagFormat', val => {
    appTabs.changeTextFormat();
    updatePageTagToggle(val);
});
populateFormatSelect(appSettings.copyFormatList, qs('#copy-format-select'), 'copyFormat');
populateFormatSelect(appSettings.themeList, qs('#theme-select'), 'theme', applyTheme);
applyTheme();
// the button left of the language menu: the other theme than the one shown, kept as the choice of the options
qs('.theme-toggle').addEventListener('click', () => {
    const val = document.documentElement.getAttribute('data-theme') == 'dark' ? 'light' : 'dark';
    childrenOf(qs('#theme-select'), `[value="${val}"]`).forEach(option => option.click());
});
initCopyText();
initReadingWidth();
// the unit being read, between the tabs and the text; a commentary's kind from its collection
initLocationStrip(fileId => {
    const coll = fileId && appTree.getCollection(fileId);
    const entry = coll && coll.n.find(v => v[2] === fileId);
    return entry ? entry[0] : '';
}).then(() => bookmarks.render());
initParallels(appTabs);
// the button next to Text, Hide Marks: hides the page marks, or shows them again in the last format
// chosen in the menu; pressed while they are hidden (Jorge, 2026-12-17)
function updatePageTagToggle(val) {
    if (val != 'none') appSettings.set('pageTagShownFormat', val);
    qs('#pagetag-toggle').classList.toggle('active', val == 'none');
    qs('#pagetag-toggle').setAttribute('aria-pressed', String(val == 'none'));
}
qs('#pagetag-toggle').addEventListener('click', () => {
    const val = appSettings.get('pageTagFormat') == 'none' ? (appSettings.get('pageTagShownFormat') || 'click') : 'none';
    childrenOf(qs('#pagetag-format-select'), `[value="${val}"]`).forEach(option => option.click());
});
updatePageTagToggle(appSettings.get('pageTagFormat'));
// the § button next to Book tags: shows or hides the sub-paragraph numbers in the left margin
function updateSubNumbersToggle() {
    const shown = appSettings.get('subNumbers') == 'shown';
    const button = qs('#subnum-toggle');
    button.classList.toggle('active', shown);
    button.setAttribute('aria-pressed', String(shown));
    applySubNumbers();
    updateSubNumbersAvailability();
}
qs('#subnum-toggle').addEventListener('click', () => {
    appSettings.set('subNumbers', appSettings.get('subNumbers') == 'shown' ? 'hidden' : 'shown');
    updateSubNumbersToggle();
});
updateSubNumbersToggle();
// the button next to the page marks: shows or hides the critical apparatus (the underlined words,
// their entries and their popup)
function showApparatus(shown) {
    document.body.classList.toggle('apparatus-hidden', !shown);
    const toggle = qs('#apparatus-toggle');
    toggle.classList.toggle('active', !shown);
    toggle.setAttribute('aria-pressed', String(!shown));
    if (!shown) apparatusPopup.hideNow();
}
qs('#apparatus-toggle').addEventListener('click', () => {
    const shown = appSettings.get('apparatus') == 'hidden';
    appSettings.set('apparatus', shown ? 'shown' : 'hidden');
    showApparatus(shown);
});
showApparatus(appSettings.get('apparatus') != 'hidden');
initTranslationToggle();

// apply initial settings
changeTextSize(appSettings.get('textSize'));
changeUiSize(appSettings.get('uiSize'));
