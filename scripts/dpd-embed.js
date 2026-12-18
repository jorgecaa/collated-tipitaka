// Standalone DPD panel for embedding in another application (Bilara's right panel).
// It mounts the same DpdPanel as collated-tipitaka.net and accepts lookups by ?q= or postMessage:
//   { type: 'dpd-lookup', word: 'dhamma', lang: 'es' }
//   { type: 'dpd-show', word: 'dhamma' }
// and tells the parent when it is ready with { type: 'dpd-ready' }.
import './vendor.js';
import './input-mode.js';
import { dpdPanel } from './dpd-panel.js';
import { translateStatic } from './i18n.js';

translateStatic();

// Fill the iframe instead of docking beside the reader's text.
dpdPanel.applyWidth = function () {
    this.root.style.width = '100%';
    this.root.style.height = '100%';
    document.body.classList.toggle('dpd-open', this.visible);
    document.body.classList.toggle('dpd-hidden', !this.visible);
    document.body.style.paddingRight = '';
};
dpdPanel.sizeApp = () => {};

dpdPanel.init();
dpdPanel.setVisible(true, false);

const params = new URLSearchParams(location.search);
const lookup = (word) => {
    const text = String(word || '').trim();
    if (!text) return;
    dpdPanel.search(text, 'dpd', false);
};

if (params.get('q')) lookup(params.get('q'));

window.addEventListener('message', (event) => {
    const data = event.data || {};
    if (data.type === 'dpd-lookup' && data.word) {
        dpdPanel.setVisible(true, false);
        lookup(data.word);
    } else if (data.type === 'dpd-show') {
        dpdPanel.setVisible(true, false);
        if (data.word) lookup(data.word);
    } else if (data.type === 'dpd-hide') {
        dpdPanel.setVisible(false, false);
    }
});

window.addEventListener('load', () => {
    if (window.parent && window.parent !== window) {
        window.parent.postMessage({ type: 'dpd-ready' }, '*');
    }
});
