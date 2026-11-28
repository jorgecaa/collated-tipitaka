import './vendor.js'; // first: the globals the other modules use ($, dialogPolyfill)
import { qs, qsa, create, append, fromHtml, on } from './dom.js';
import { initTranslationToggle } from './translation.js';
import { paliScriptInfo } from './pali-script.js';
import { appSettings, languageScripts, languageFlags } from './settings.js';
import { t, UT, translateStatic, uiLanguage, uiLanguageList, setUiLanguage } from './i18n.js';
import { PitakaTabs } from './pitaka-tabs.js';
import { searchClient } from './search-client.js';
import { sideTabs } from './side-tabs.js';
import { PitakaTree } from './pitaka-tree.js';
import { LinkHandler } from './note-tag.js';
import { Util, slideMenu, openLinkedDocument } from './util.js';
import { radioGroup } from './radio-group.js';
import { scanPanel } from './scan-panel.js';
import { apparatusPopup } from './apparatus-popup.js';
import { dpdPanel } from './dpd-panel.js';
import { grammarCard } from './grammar-card.js';
import { FileDisplay } from './file-display.js';
import { initCopyText } from './copy-text.js';
import { initReadingWidth } from './reading-width.js';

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
appTree.initialize(appTabs).then(function () {
    // tree loaded: the tabs of the last visit, then the text of the link, if any
    appTabs.restore();
    LinkHandler.tryStartupLocation(appTree, appTabs);
    searchClient.fromAddress(); // a query in the address: its hits in a tab of their own, shown
    openLinkedDocument();

    FileDisplay.dropPrefetched();
});
// dev server: a collated XML was saved and its apparatus rebuilt (vite.config.js)
if (import.meta.hot) {
    import.meta.hot.on('apparatus-update', ({ files }) => appTabs.reloadApparatus(files));
}
// the sidebar's tabs (tree, search) and the search: its form in the sidebar, opened by the Search
// button; its hits in a tab of the text area
sideTabs.init();
searchClient.init(appTree, appTabs);


// populating the language menu and reader options
// Language menu (top bar): the language sets both the interface and the script of the Pali text,
// with the flag of that script, or of the language itself (languageFlags); offered when there is
// more than one language
const languages = uiLanguageList();
document.body.classList.toggle('single-language', languages.length < 2);
languages.forEach(([code, name]) => {
    const script = languageScripts.get(code) || languageScripts.get('en');
    const flag = languageFlags.has(code) ? { f: languageFlags.get(code) } : paliScriptInfo.get(script)[3];
    const option = Util.createLanguageSelectOption(code, ['', name, [], flag]);
    option.classList.toggle('active', code == uiLanguage);
    append(qs('#lang-menu .lang-menu-list'), option);
});
// the arrows only move among the languages; Space or Enter chooses one (it reloads the page)
const languageList = qs('#lang-menu .lang-menu-list');
languageList.setAttribute('aria-label', t('nav.language-menu-title'));
radioGroup(languageList, { chooseOnMove: false });
qsa('.lang-toggle .lang-current').forEach(el => {
    el.textContent = (languages.find(([code]) => code == uiLanguage) || ['', ''])[1];
});
on(qs('#lang-menu .lang-menu-list'), 'click', '.option', (e, option) => {
    const code = option.getAttribute('value');
    if (code == uiLanguage) slideMenu(qs('#lang-menu'), false, { duration: 200 });
    else setUiLanguage(code); // reloads the page in that language and script
});

function changeTextSize(size) { // only the text being read: the rest of the interface keeps its size
    document.documentElement.style.setProperty('--text-size', `${size}px`);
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
initCopyText();
initReadingWidth();
// the button next to Text: hides the page marks, or shows them again in the last format chosen in the menu
function updatePageTagToggle(val) {
    if (val != 'none') appSettings.set('pageTagShownFormat', val);
    qs('#pagetag-toggle').classList.toggle('active', val != 'none');
    qs('#pagetag-toggle').setAttribute('aria-pressed', String(val != 'none'));
}
qs('#pagetag-toggle').addEventListener('click', () => {
    const val = appSettings.get('pageTagFormat') == 'none' ? (appSettings.get('pageTagShownFormat') || 'click') : 'none';
    childrenOf(qs('#pagetag-format-select'), `[value="${val}"]`).forEach(option => option.click());
});
updatePageTagToggle(appSettings.get('pageTagFormat'));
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
