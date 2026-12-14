"use strict";

import { t, locale, uiLanguage, translateStatic, SOURCE_LANGUAGE } from './i18n.js';
import { append, create, empty, fade, fragment, getText, hide, isVisible, on, qs, qsa, remove, show, slide, stop } from './dom.js';
import { escapeLayer, LAYER } from './layers.js';

// The menu and the language menu open and close as disclosures (WAI-ARIA Authoring Practices,
// Disclosure): their buttons say whether they are open (aria-expanded). shown: true, false or
// undefined (the other state)
export function slideMenu(menu, shown, options = {}) {
    if (shown === undefined) shown = !isVisible(menu);
    qsa(`[aria-controls="${menu.id}"]`).forEach(toggle => toggle.setAttribute('aria-expanded', String(shown)));
    // closed with the focus inside: back to the button that opened it, not lost on the page
    if (!shown && menu.contains(document.activeElement)) {
        const toggle = qsa(`[aria-controls="${menu.id}"]`).filter(isVisible)[0];
        if (toggle) toggle.focus();
    }
    slide(menu, shown, options);
}

// a menu of options grouped under group heads (the language menu); root: its element
export class GroupedOptions {
    constructor(root, changeCallback, flagFolder) {
        this.root = root;
        this.changeCallback = changeCallback;
        this.flagFolder = flagFolder;
    }
    render(infoList, initialVal) {
        this.renderOptions(infoList);
        this.updateOptionActive(this.getOptionForValue(initialVal)); //initial set
        this.registerEvents();
    }
    optionsOfGroup(group) {
        return qsa(`.option[group="${group.getAttribute('group')}"]`, this.root);
    }
    registerEvents() {
        on(this.root, 'click', '.option', (e, option) => {
            this.updateOptionActive(option);
            this.changeCallback(option.getAttribute('value'));
        });
        on(this.root, 'click', '.group', (e, group) => {
            group.classList.toggle('open');
            this.optionsOfGroup(group).forEach(o => o.classList.toggle('open'));
        });
        on(this.root, 'mouseenter', '.group', (e, group) => this.optionsOfGroup(group).forEach(o => o.classList.add('hover')));
        on(this.root, 'mouseleave', '.group', (e, group) => this.optionsOfGroup(group).forEach(o => o.classList.remove('hover')));
    }
    getOptionForValue(val) {
        return qs(`[value="${val}"]`, this.root);
    }
    updateOptionActive(option) {
        qsa('.option,.group', this.root).forEach(o => o.classList.remove('active', 'open'));
        if (!option) return;
        option.classList.add('active');
        const gName = option.getAttribute('group');
        if (gName) qsa(`.group[group="${gName}"]`, this.root).forEach(g => g.classList.add('active'));
    }
    createGroupIfNotExist(group) {
        const exists = Array.prototype.some.call(this.root.children,
            c => c.classList.contains('group') && c.getAttribute('group') == group);
        if (exists) return;
        const groupElem = Util.createLanguageSelectOption(group, ['', group, [], {}]);
        groupElem.classList.add('group');
        groupElem.classList.remove('option');
        groupElem.setAttribute('group', group);
        this.root.appendChild(groupElem);
    }
    renderOptions(infoList) {
        infoList.forEach((info, lang) => {
            if (info[3].g) {
                this.createGroupIfNotExist(info[3].g);
            }
            this.root.appendChild(Util.createLanguageSelectOption(lang, info, this.flagFolder));
        });
    }
}
// text files being downloaded, so that the reader and the tree share one request for the same file
const textRequests = new Map();

export class Util {
    // a click that asks for a tab of its own: with Ctrl (Cmd on a Mac) or the middle button
    static wantsNewTab(e) {
        return !!e && (e.ctrlKey || e.metaKey || e.button == 1);
    }
    // the promise of the raw text of a file (Sinhala script); a request already in progress for the
    // same file is reused
    static fetchText(fileId) {
        if (!textRequests.has(fileId)) {
            const request = getText(`./text/${fileId}.txt`);
            textRequests.set(fileId, request);
            const done = () => textRequests.delete(fileId);
            request.then(done, done);
        }
        return textRequests.get(fileId);
    }
    static copyText(copyText) {
        const el = document.createElement('textarea');
        el.value = copyText;
        document.body.appendChild(el);
        el.select();
        document.execCommand('copy');
        document.body.removeChild(el);
    }
    // the message is shown as text, never as HTML: it may carry what came in the address
    static showToast(toastMsg) {
        const toast = qs('#toast');
        toast.textContent = toastMsg;
        fade(toast, true, { duration: 300 });
        setTimeout(() => fade(toast, false), 2000);
    }

    static getParameterByName(name, defVal) {
        name = name.replace(/[\[]/, "\\[").replace(/[\]]/, "\\]");
        var regex = new RegExp("[\\?&]" + name + "=([^&#]*)"),
            results = regex.exec(location.search);
        return results === null ? defVal : decodeURIComponent(results[1].replace(/\+/g, " "));
    }
    // whether this page was reloaded, or came back with the browser's history or its last session,
    // rather than opened by a link or an address
    static pageReloaded() {
        const entry = performance.getEntriesByType && performance.getEntriesByType('navigation')[0];
        return entry ? entry.type == 'reload' || entry.type == 'back_forward' : performance.navigation.type > 0;
    }
    static capitalizeFirstLetter(str) {
        return str.charAt(0).toUpperCase() + str.slice(1);
    }

    // the element of an option of the language menu
    static createLanguageSelectOption(lang, info, flagFolder = './images/') {
        const span = create('span', { class: 'UT name', lang }, info[1]);
        const flags = [].concat(info[3].f || []); // one flag, or several for a script used in several countries
        // the menus start hidden: their flags are downloaded when shown, not at startup (Chrome 77+)
        const img = flags.map(f => create('img', { loading: 'lazy', src: `${flagFolder}${f}` }));
        const option = create('div', { class: 'option', value: lang }, span, img);
        if (info[3].c) option.classList.add(info[3].c);
        if (info[3].g) option.setAttribute('group', info[3].g);
        return option;
    }

    // dialogId: the id of a <dialog>; elemToAppend: its new content (element, text or array of them);
    // elemToHighlight: an element marked while the dialog is open. Returns the dialog element.
    static showDialog(dialogId, elemToAppend = '', elemToHighlight = null) {
        const dialog = document.getElementById(dialogId);
        dialogPolyfill.registerDialog(dialog);
        if (elemToAppend) append(empty(dialog), elemToAppend);
        if (elemToHighlight) {
            elemToHighlight.classList.add('highlighted');
            dialog.addEventListener('close', () => elemToHighlight.classList.remove('highlighted'));
        }
        // Now dialog acts like a native <dialog>.
        dialog.showModal();
        return dialog;
    }

    static toggleFullScreen(enter) {
        var doc = window.document;
        var docEl = doc.documentElement;

        var requestFullScreen = docEl.requestFullscreen || docEl.mozRequestFullScreen || docEl.webkitRequestFullScreen || docEl.msRequestFullscreen;
        var cancelFullScreen = doc.exitFullscreen || doc.mozCancelFullScreen || doc.webkitExitFullscreen || doc.msExitFullscreen;

        if (enter && !doc.fullscreenElement && !doc.mozFullScreenElement && !doc.webkitFullscreenElement && !doc.msFullscreenElement) {
            requestFullScreen.call(docEl);
        } else if (!enter) {
            cancelFullScreen.call(doc);
        }
    }
}

const vmTopPaneInfo = new Map([
    ['text', '#text-view-area'],
    ['help', '#help-area'],
    ['about', '#about-area'],
    ['editorial', '#editorial-area'],
    ['faq', '#faq-area'],
    ['privacy', '#privacy-area'],
]);
// the panes that show a document laid out as the editorial policy (styles/editorial.css)
const DOCUMENT_PANES = ['about', 'editorial', 'faq', 'privacy', 'help'];
const treeContainer = () => qs('.pitaka-tree-container');
const stopPropagation = e => e.stopPropagation();
const RIGHTS_SECTION = 'rights-and-licenses';
const ABOUT_SECTION = 'about-us';
const aboutFiles = import.meta.glob('../data/about/about-*.html', { query: '?raw', import: 'default' });
const EDITORIAL_SECTION = 'editorial-policy';
const editorialFiles = import.meta.glob('../data/editorial/*.html', { query: '?raw', import: 'default' });
const FAQ_SECTION = 'faq';
const faqFiles = import.meta.glob('../data/faq/*.html', { query: '?raw', import: 'default' });
const PRIVACY_SECTION = 'privacy';
const privacyFiles = import.meta.glob('../data/privacy/*.html', { query: '?raw', import: 'default' });

// The help and the rights notice each have their own page within the help pane.
function splitHelpPages(content) {
    let page = create('div', { class: 'help-page' });
    [...content.childNodes].forEach(node => {
        if (node.nodeType === 1 && node.tagName === 'H2' && node.getAttribute('sec') === RIGHTS_SECTION) {
            content.appendChild(page);
            page = create('div', { class: 'help-page' });
        }
        page.appendChild(node);
    });
    content.appendChild(page);
}

export function rightsLink() {
    return create('a', { href: `./?lang=${encodeURIComponent(uiLanguage)}#${RIGHTS_SECTION}`, target: '_blank', rel: 'noopener' },
        t('menu.rights'));
}

class ViewManager {
    constructor() {
        this.curPane = this.prevPane = '';
        this.documentRequests = new Map();
        this.documentMeta = new Map(); // how each document pane was loaded, to load it again in the new language
        this.registerEvents();
        this.showPane('text'); // the settings are in the menu: the start is the text view, empty until a text is opened
    }
    showPane(pane) {
        if (pane == 'back') pane = this.prevPane;
        qsa('div.top-pane').forEach(hide);
        show(qs(this.getPaneRoot(pane)));
        this.prevPane = this.curPane;
        this.curPane = pane;
        document.documentElement.classList.toggle('editorial-open', DOCUMENT_PANES.includes(pane));
        // back from a document to the text: the address no longer names it (not at startup, where the
        // address may name the document to open)
        if (pane == 'text' && DOCUMENT_PANES.includes(this.prevPane)) setDocumentHash('');
        this.hideOverlappingContainers();
    }
    // gets the root element for the given pane
    getPaneRoot(pane) {
        return vmTopPaneInfo.get(pane);
    }
    registerEvents() {
        // Return from Help to the text with × or Escape; Escape closes first what is over it
        // (layers.js): the menus, then the tree over the text, then the pane
        qsa('.pane-close').forEach(b => b.addEventListener('click', () => this.showPane('text')));
        escapeLayer(LAYER.PANE, () => this.curPane != 'text', () => this.showPane('text'));
        escapeLayer(LAYER.MENU, () => qsa('#menu-list, #lang-menu').some(isVisible),
            () => qsa('#menu-list, #lang-menu').filter(isVisible).forEach(menu => slideMenu(menu, false, { duration: 250 })));
        escapeLayer(LAYER.TREE, () => isVisible(treeContainer()) && getComputedStyle(treeContainer()).position == 'absolute',
            () => slide(treeContainer(), false, { dimension: 'width', duration: 250, done: () => this.updateTreeToggle() }));

        // on click, so that Enter and Space open them too; a press on the button does not count as a
        // press outside the menus (which closes them)
        const menuToggle = qs('#menu-toggle');
        menuToggle.addEventListener('mousedown', stopPropagation);
        menuToggle.addEventListener('click', () => {
            slideMenu(qs('#lang-menu'), false);
            slideMenu(qs('#menu-list'), undefined);
        });
        const treeToggle = qs('#tree-toggle');
        treeToggle.addEventListener('mousedown', stopPropagation);
        treeToggle.addEventListener('click', () => {
            const tree = treeContainer();
            if (!isVisible(tree)) document.dispatchEvent(new CustomEvent('tree-open'));   // opens on its Navigation tab (index.js)
            slide(tree, undefined, { dimension: 'width', duration: 250, done: () => this.updateTreeToggle() });
            tree.classList.toggle('user-opened');
        });
        qsa('.lang-toggle').forEach(toggle => {
            toggle.addEventListener('mousedown', stopPropagation);
            toggle.addEventListener('click', () => {
                slideMenu(qs('#menu-list'), false);
                slideMenu(qs('#lang-menu'), undefined);
            });
        });
        qsa('#menu-list, #lang-menu').forEach(menu => slideMenu(menu, isVisible(menu), { duration: 0 }));
        qsa('#menu-list, #lang-menu, .pitaka-tree-container').forEach(el => el.addEventListener('mousedown', stopPropagation));
        document.body.addEventListener('mousedown', () => this.hideOverlappingContainers());
        window.addEventListener('resize', () => this.updateTreeToggle());
        this.updateTreeToggle();
        // the tree changes with the window (it is hidden or overlays), and the bar with the dictionary panel
        if (window.ResizeObserver) {
            const observer = new ResizeObserver(() => this.alignToolbar());
            qsa('.pitaka-tree-container, #search-bar-div').forEach(el => observer.observe(el));
        }
        // clicking on the dialog (or backdrop) closes the dialog; not the report, which would lose its text
        qsa('dialog').filter(d => d.id != 'report-dialog').forEach(dialog => dialog.addEventListener('click', e => {
            if (e.target.tagName == 'DIALOG') {
                e.target.close('cancelled');
            }
        }));
        const options = qs('#options-dialog');
        qs('#options-menu-item').addEventListener('click', () => {
            this.hideOverlappingContainers();
            options.returnValue = '';
            Util.showDialog('options-dialog');
        });
        qs('.options-close', options).addEventListener('click', () => options.close());
        options.addEventListener('close', () => {
            if (options.returnValue !== 'help') menuToggle.focus();
        });
        qsa('.help-button', options).forEach(button => button.addEventListener('click', () => {
            options.close('help');
            this.loadHelp(button.getAttribute('sec'));
            qs('#help-area .pane-close').focus();
        }));
        qsa('#help-menu-item,#rights-menu-item').forEach(item => item.addEventListener('click', () => {
            this.loadHelp(item.getAttribute('sec'));
            this.hideOverlappingContainers();
        }));
        qs('#about-menu-item').addEventListener('click', () => this.loadAbout());
        qs('#editorial-menu-item').addEventListener('click', () => this.loadEditorial());
        qs('#faq-menu-item').addEventListener('click', () => this.loadFaq());
        qs('#privacy-menu-item').addEventListener('click', () => this.loadPrivacy());
        // the links between the documents open them in the reader (with a modifier key, in a new tab)
        const documentLinks = { [`#${RIGHTS_SECTION}`]: () => this.loadHelp(RIGHTS_SECTION), [`#${EDITORIAL_SECTION}`]: () => this.loadEditorial(),
            [`#${FAQ_SECTION}`]: () => this.loadFaq(), [`#${PRIVACY_SECTION}`]: () => this.loadPrivacy() };
        DOCUMENT_PANES.forEach(pane => on(qs(this.getPaneRoot(pane)), 'click', 'a[href^="#"]', (e, link) => {
            const open = documentLinks[link.getAttribute('href')];
            if (!open || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
            e.preventDefault();
            open();
        }));
    }
    // hide tree, menulist and the language menu; called on every click on the page, so only what
    // is open is animated
    hideOverlappingContainers() {
        qsa('#menu-list, #lang-menu').filter(isVisible).forEach(menu => slideMenu(menu, false, { duration: 250 }));
        const tree = treeContainer();
        if (isVisible(tree) && getComputedStyle(tree).position == 'absolute') { // hide the tree if it is overlapping
            slide(tree, false, { dimension: 'width', duration: 250, done: () => this.updateTreeToggle() });
        }
    }
    hideTree() {
        const tree = treeContainer();
        const wasVisible = isVisible(tree);
        stop(tree);
        hide(tree);
        tree.classList.remove('user-opened');
        this.updateTreeToggle();
        return wasVisible;
    }
    showTree() {
        const tree = treeContainer();
        if (!isVisible(tree)) document.dispatchEvent(new CustomEvent('tree-open'));
        stop(tree);
        show(tree);
        this.updateTreeToggle();
    }
    // the tree button shows whether the tree is visible (it also changes with the window width)
    updateTreeToggle() {
        const open = isVisible(treeContainer());
        const label = open ? t('nav.hide-tree') : t('nav.tree-view');
        const button = qs('#tree-toggle');
        button.classList.toggle('tree-open', open);
        button.setAttribute('aria-expanded', String(open));
        button.setAttribute('aria-label', label);
        button.setAttribute('title', label);
        this.alignToolbar();
    }
    // The buttons of the bar keep their labels: when they do not fit on one row, the middle of the
    // bar wraps to a second one. The controls are aligned with the reading pane when the tree is
    // beside it and the toolbar fits on one row that way; otherwise they stay centred.
    alignToolbar() {
        const center = qs('#search-bar-div .search-center'), tree = treeContainer();
        center.classList.remove('anchored');
        center.style.paddingLeft = '';
        const wraps = () => {
            const onBar = qsa('#search-bar-div > .button, #search-bar-div .search-center .button').filter(isVisible);
            const tops = onBar.map(b => b.getBoundingClientRect().top), heights = onBar.map(b => b.offsetHeight);
            return onBar.length > 0 && Math.max(...tops) - Math.min(...tops) > Math.min(...heights) / 2;
        };
        // the Bookmarks button shows only its star where its name would take the bar to another row
        const bar = qs('#search-bar-div');
        bar.classList.remove('short-bookmarks');
        if (wraps()) bar.classList.add('short-bookmarks');
        if (!isVisible(tree) || getComputedStyle(tree).position == 'absolute' || wraps()) return;
        center.classList.add('anchored');
        const shift = tree.getBoundingClientRect().right - qs('#search-button').getBoundingClientRect().left;
        center.style.paddingLeft = `${Math.max(0, shift)}px`;
        // anchored only while its buttons still fit on one row (they wrap instead of overflowing)
        const buttons = qsa('.button', center).filter(isVisible);
        const wrapped = buttons.length && buttons[buttons.length - 1].offsetTop != buttons[0].offsetTop;
        if (center.scrollWidth > center.clientWidth || wrapped) {
            center.classList.remove('anchored');
            center.style.paddingLeft = '';
        }
    }
    loadHelp(section) {
        const languages = ['bn', 'es', 'hi', 'km', 'lo', 'my', 'si', 'th'];
        return this.loadDocument('help', language => getText(`./help-${language}.html`), section, languages);
    }
    loadAbout() {
        const languages = Object.keys(aboutFiles).map(path => path.match(/about-([a-z-]+)\.html$/)[1]);
        return this.loadDocument('about', language => aboutFiles[`../data/about/about-${language}.html`](), undefined, languages);
    }
    loadEditorial() {
        const languages = Object.keys(editorialFiles).map(path => path.match(/editorial-policy-([a-z-]+)\.html$/)[1]);
        return this.loadDocument('editorial', language => editorialFiles[`../data/editorial/editorial-policy-${language}.html`](), undefined, languages);
    }
    loadFaq() {
        const languages = Object.keys(faqFiles).map(path => path.match(/faq-([a-z-]+)\.html$/)[1]);
        return this.loadDocument('faq', language => faqFiles[`../data/faq/faq-${language}.html`](), undefined, languages);
    }
    loadPrivacy() {
        const languages = Object.keys(privacyFiles).map(path => path.match(/privacy-([a-z-]+)\.html$/)[1]);
        return this.loadDocument('privacy', language => privacyFiles[`../data/privacy/privacy-${language}.html`](), undefined, languages);
    }
    // languages: those the document has besides English, its source and fallback
    async loadDocument(pane, load, section, languages = ['es', 'km']) {
        this.documentMeta.set(pane, { load, section, languages });
        const areaDiv = qs(this.getPaneRoot(pane));
        this.showPane(pane);
        // the address names the document (and the section of the help), so a reload opens it again
        setDocumentHash(pane == 'help' ? section || 'help'
            : { about: ABOUT_SECTION, editorial: EDITORIAL_SECTION, faq: FAQ_SECTION, privacy: PRIVACY_SECTION }[pane]);
        if (!this.documentRequests.has(pane)) {
            const language = languages.includes(locale()) ? locale() : SOURCE_LANGUAGE;
            const request = load(language).then(html => {
                if (this.documentRequests.get(pane) !== request) return;
                qsa('.help-error', areaDiv).forEach(remove);
                // The help and rights pages share the editorial documents' layout.
                const content = create('div', { class: pane == 'help' ? 'UT editorial-preface help' : 'UT', lang: language }, fragment(html));
                qsa('i.icon', content).forEach(icon => icon.classList.add('icon-fw'));
                qsa('a.site-link', content).forEach(a => { a.textContent = a.href; });
                translateStatic(content);
                if (pane == 'help') splitHelpPages(content);
                areaDiv.appendChild(content);
            }, () => {
                if (this.documentRequests.get(pane) !== request) return;
                this.documentRequests.delete(pane);
                const retry = create('button', { type: 'button', class: 'button' }, t('translation.retry'));
                const error = create('p', { class: 'help-error', role: 'alert' }, t('help.load-failed'), ' ', retry);
                retry.addEventListener('click', () => this.loadDocument(pane, load, section, languages));
                qsa('.help-error', areaDiv).forEach(remove);
                areaDiv.appendChild(error);
            });
            this.documentRequests.set(pane, request);
        }
        await this.documentRequests.get(pane);
        // Open the help or rights page at the requested section.
        if (pane == 'help') {
            const pages = qsa('.help-page', areaDiv);
            const target = section && qs(`[sec="${section}"]`, areaDiv);
            const page = (target && target.closest('.help-page')) || pages[0];
            pages.forEach(p => (p === page ? show(p) : hide(p)));
            areaDiv.scrollTop = 0;
        }
        if (section) {
            const sectionDiv = qs(`[sec="${section}"]`, areaDiv);
            if (sectionDiv && isVisible(areaDiv) && sectionDiv !== qs(':scope > h2', sectionDiv.closest('.help-page') || areaDiv)) {
                areaDiv.scrollTop += sectionDiv.getBoundingClientRect().top - areaDiv.getBoundingClientRect().top;
            }
        }
    }
    // the interface language changed without a reload: the document panes are emptied and the one
    // shown is loaded again in the new language; the others, when they are opened
    reloadDocuments() {
        const panes = [...this.documentRequests.keys()];
        this.documentRequests.clear();
        panes.forEach(pane => {
            const areaDiv = qs(this.getPaneRoot(pane));
            qsa(':scope > .UT, :scope > .help-error', areaDiv).forEach(remove);
            const meta = this.documentMeta.get(pane);
            if (!meta) return;
            if (pane == this.curPane) this.loadDocument(pane, meta.load, meta.section, meta.languages);
            else this.documentRequests.delete(pane);
        });
    }
}

export const vManager = new ViewManager();

// the interface language changed in place (i18n.js): the documents open, in the new language
document.addEventListener('ui-language-change', () => vManager.reloadDocuments());

// the address of the reader with the hash of the document open, or none; the query (the search) is kept
function setDocumentHash(name) {
    if (!history.replaceState || location.hash === (name ? `#${name}` : '')) return;
    history.replaceState(history.state, '', location.pathname + location.search + (name ? `#${name}` : ''));
}

export function openLinkedDocument() {
    const name = location.hash.slice(1);
    if (!/^[a-z0-9-]+$/.test(name)) return;
    if (name === ABOUT_SECTION) vManager.loadAbout();
    else if (name === EDITORIAL_SECTION) vManager.loadEditorial();
    else if (name === FAQ_SECTION) vManager.loadFaq();
    else if (name === PRIVACY_SECTION) vManager.loadPrivacy();
    // the help and its sections: those the menu and the help buttons of the options open
    else if (name === 'help' || qs(`#menu-list [sec="${name}"], #options-dialog [sec="${name}"]`)) vManager.loadHelp(name);
}
