import { Script, paliScriptInfo, TextProcessor } from './pali-script.js';
import { t, uiLanguage } from './i18n.js';

// option value → [interface text key, example]
const footnoteFormatList = new Map([
    ['none', ['settings.option.do-not-show', '']],
    ['click', ['settings.option.show-on-click', '<n><i class="icon icon-asterisk"></i></n>']],
    ['inline', ['settings.option.show-inline', '<n>[…]</n>']]
]);

const pageTagFormatList = new Map([
    ['none', ['settings.option.do-not-show', '']],
    ['click', ['settings.option.boxed-siglum', '<pd class="click">SYA</pd>']],   // a click opens the page (Jorge, 2026-12-17)
    ['short', ['settings.option.short-name', '<pd class="T">[T 1.34]</pd>']],
    ['full', ['settings.option.full-name', `<pd class="T">[${t('edition.thai')} 3.41]</pd>`]]
]);

// what is copied from the text (copy-text.js)
const copyFormatList = new Map([
    ['clean', ['settings.option.copy-clean', '']],
    ['attribution', ['settings.option.copy-attribution', '']],
    ['references', ['settings.option.copy-references', '']],
]);

const textSizeList = new Map([
    ['12', ['settings.size.smallest', '<i style="font-size: 12px">Aa</i>']],
    ['14', ['settings.size.smaller', '<i style="font-size: 14px">Aa</i>']],
    ['16', ['settings.size.medium', '<i style="font-size: 16px">Aa</i>']],
    ['19', ['settings.size.larger', '<i style="font-size: 18px">Aa</i>']],
    ['22', ['settings.size.largest', '<i style="font-size: 20px">Aa</i>']],
    ['26', ['settings.size.xl', '<i style="font-size: 22px">Aa</i>']],
    ['32', ['settings.size.xxl', '<i style="font-size: 24px">Aa</i>']],
]);

// the size of the interface (toolbar, tree, panels, popups, dialogs): the root font size, which their
// rem sizes follow; the text being read keeps its own size (textSizeList) (Jorge, 2026-12-17)
const uiSizeList = new Map([
    ['100', ['settings.size.medium', '<i style="font-size: 16px">Aa</i>']],
    ['112.5', ['settings.size.larger', '<i style="font-size: 18px">Aa</i>']],
    ['125', ['settings.size.largest', '<i style="font-size: 20px">Aa</i>']],
    ['150', ['settings.size.xl', '<i style="font-size: 24px">Aa</i>']],
]);

// the colour theme (scripts/theme.js): the system's, or always light or dark
const themeList = new Map([
    ['auto', ['settings.theme.auto', '']],
    ['light', ['settings.theme.light', '']],
    ['dark', ['settings.theme.dark', '']],
]);

const tabViewList = new Map([
    ['disabled', ['settings.view.single', '<i class="icon icon-folder"/>']],
    ['tabbed', ['settings.view.tabbed', '<i class="icon icon-folders"/>']],
    ['columns', ['settings.view.columns', '<i class="icon icon-columns-2"/>']],
]);

// one choice sets both: each interface language shows the Pali text in the script of its readers
export const languageScripts = new Map([
    ['en', Script.RO], ['si', Script.SI], ['hi', Script.HI], ['th', Script.THAI],
    ['lo', Script.LAOS], ['my', Script.MY], ['km', Script.KM], ['bn', Script.BENG], ['es', Script.RO],
]);
// the flag of a language in the language menu when it is not the flag of its script (Spanish is
// written in the Roman script, whose flag is the British one)
export const languageFlags = new Map([['es', 'es_flag.png']]);
const visibleScripts = new Set(languageScripts.values());

const defaultSettings = { // to be used when not found in local storage
    footnoteFormat: 'click',
    pageTagFormat: 'click', // the page marks are shown; the button next to Text hides them (Jorge, 2026-12-17)
    subNumbers: 'hidden', // the sub-paragraph numbers in the margin: 'shown' or 'hidden', with the § button
    apparatus: 'shown', // the critical apparatus: 'shown' or 'hidden', with the button next to the page marks
    textSize: '16',
    uiSize: '100', // percent of the browser's font size, for the interface (uiSizeList)
    paliScript: Script.RO,
    tabViewFormat: 'tabbed',
    copyFormat: 'clean',
    theme: 'auto',
};

class AppSettings {
    constructor() {
        this.settings = {};
        this.loadFromStorage();
        this.paliScriptList = new Map([...paliScriptInfo].filter(([code]) => visibleScripts.has(code)));
        this.footnoteFormatList = footnoteFormatList;
        this.pageTagFormatList = pageTagFormatList;
        this.textSizeList = textSizeList;
        this.uiSizeList = uiSizeList;
        this.tabViewList = tabViewList;
        this.copyFormatList = copyFormatList;
        this.themeList = themeList;
    }
    // functions to read/write to local storage and change
    set(prop, value) {
        this.settings[prop] = value;
        localStorage.setItem('settings', JSON.stringify(this.settings));
        return value;
    }
    get(prop) {
        return this.settings[prop];
    }
    async loadFromStorage() {
        const settingsStr = localStorage.getItem('settings');
        this.settings = settingsStr ? JSON.parse(settingsStr) : {};

        delete this.settings.searchType; // the title search was removed: the search bar is the full-text search
        delete this.settings['title-search-filter'];
        delete this.settings.dictList; // dictionary selection was removed
        delete this.settings.analysisStyle; // dictionary analysis was removed
        delete this.settings.uiLanguage; // the old interface language setting; now kept apart (i18n.js)
        delete this.settings['bookmarks-filter']; // bookmarks were removed
        delete this.settings.paliScriptOption; // the Roman country options were removed
        localStorage.removeItem('bookmarks'); // old bookmark data was removed

        // the page marks became hidden by default: once, settings saved before start hidden too;
        // the format chosen then is kept for the button next to Text
        if (!this.settings.pageTagsHiddenOnce) {
            if (this.settings.pageTagFormat && this.settings.pageTagFormat != 'none') {
                this.settings.pageTagShownFormat = this.settings.pageTagFormat;
            }
            this.settings.pageTagFormat = 'none';
            this.settings.pageTagsHiddenOnce = true;
            localStorage.setItem('settings', JSON.stringify(this.settings));
        }

        // the page marks became shown by default (Jorge, 2026-12-17): once, settings saved before (hidden
        // by the step above) show them too, in the format last chosen; a later choice is kept
        if (!this.settings.pageTagsShownOnce) {
            if (this.settings.pageTagFormat == 'none') this.settings.pageTagFormat = this.settings.pageTagShownFormat || 'click';
            this.settings.pageTagsShownOnce = true;
            localStorage.setItem('settings', JSON.stringify(this.settings));
        }

        // the reader starts in tabs (Jorge, 2026-12-12): once, settings saved before then (which held the
        // old default, Single, whether chosen or not) start in tabs too; a later choice is kept
        if (!this.settings.tabsDefaultOnce) {
            this.settings.tabViewFormat = 'tabbed';
            this.settings.tabsDefaultOnce = true;
            localStorage.setItem('settings', JSON.stringify(this.settings));
        }

        // the script follows the interface language; Roman for a language without its own script
        this.settings.paliScript = languageScripts.get(uiLanguage) || Script.RO;

        this.loadDefaults();
        console.log(`Settings loaded from storage ${JSON.stringify(this.settings)}`);
    }

    // try to determine from browser or ip address
    loadDefaults() {
        Object.keys(defaultSettings).forEach(key => {
            if (!this.settings[key]) this.settings[key] = defaultSettings[key];
        });
    }

}

/**
 * Macro function to get the pali text in the selected script in settings
 * param text - should be the text in sinhala script
 */
export function PT(text) {
    const script = appSettings.get('paliScript');
    const pt = document.createElement('i');
    pt.className = 'PT';
    pt.setAttribute('si-text', text);
    pt.setAttribute('script', script);
    pt.textContent = TextProcessor.convert(text, script);
    return pt;
}
// the same label as HTML, for the lists built as one string (the tree): the browser parses it at
// once instead of building each element
const escapeHtml = text => String(text).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
export function PT_HTML(text) {
    const script = appSettings.get('paliScript');
    return `<i class="PT" si-text="${escapeHtml(text)}" script="${escapeHtml(script)}">${escapeHtml(TextProcessor.convert(text, script))}</i>`;
}
// change language of all PT in the root
// root: an element (or the document)
export function PT_REFRESH(root = document) {
    const script = appSettings.get('paliScript');
    Array.prototype.forEach.call(root.querySelectorAll('i.PT'), pt => {
        pt.textContent = TextProcessor.convert(pt.getAttribute('si-text'), script);
        pt.setAttribute('script', script);
    });
}

export const appSettings = new AppSettings();

// the script follows the interface language also when it changes without a reload (i18n.js):
// the modules that re-render on the event read it with appSettings.get('paliScript')
document.addEventListener('ui-language-change', () => {
    const script = languageScripts.get(uiLanguage) || Script.RO;
    if (appSettings.get('paliScript') != script) appSettings.set('paliScript', script);
});
