// The colour theme. 'auto' follows the system's light or dark mode (prefers-color-scheme) and
// changes with it; 'light' and 'dark' keep one. The theme in use is written on <html data-theme>,
// which the style sheets read (common-styles.css); an inline script in index.html writes it before
// the first paint as well, so that a dark page does not flash white.
import { appSettings } from './settings.js';

const darkQuery = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

export function applyTheme() {
    const choice = appSettings.get('theme') || 'auto';
    const dark = choice == 'dark' || (choice == 'auto' && !!darkQuery && darkQuery.matches);
    const theme = dark ? 'dark' : 'light';
    const toggle = document.querySelector('.theme-toggle');
    if (toggle) toggle.setAttribute('aria-pressed', String(dark));
    const root = document.documentElement;
    if (root.getAttribute('data-theme') == theme) return;
    root.setAttribute('data-theme', theme);
    // the dictionary panel takes its colours from the reader's and lays them out again
    document.dispatchEvent(new CustomEvent('themechange', { detail: { theme } }));
}

if (darkQuery) {
    // addListener for the browsers whose MediaQueryList is not an EventTarget (before Chrome 45, Safari 14)
    if (darkQuery.addEventListener) darkQuery.addEventListener('change', applyTheme);
    else if (darkQuery.addListener) darkQuery.addListener(applyTheme);
}
