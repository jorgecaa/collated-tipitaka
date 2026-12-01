"use strict";

function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, character => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[character]);
}

// Include the volume as a locator, without the series name used in the full reference.
function volumeLocator(volume) {
    const match = /\b(Vols?)\.\s*(.+)$/i.exec(volume || '');
    if (!match) return '';
    const digits = { I: 1, V: 5, X: 10, L: 50, C: 100, D: 500, M: 1000 };
    const number = match[2].replace(/\b[IVXLCDM]+\b/g, roman => {
        let value = 0;
        for (let i = 0; i < roman.length; i++) {
            const digit = digits[roman[i]];
            value += digit < (digits[roman[i + 1]] || 0) ? -digit : digit;
        }
        return value;
    });
    return `, ${match[1].toLowerCase()}. ${number}`;
}

// Return a single in-text citation. The HTML version retains an italic book title
// when pasted into a rich-text editor.
export function apaReference(reference) {
    if (!reference || !reference.title) return null;
    const year = reference.year || 'n.d.';
    const citeName = reference.shortAuthor || reference.title;
    const volume = volumeLocator(reference.volume);
    const page = reference.page ? `, p. ${reference.page}` : '';
    const htmlCiteName = reference.shortAuthor ? escapeHtml(citeName) : `<i>${escapeHtml(citeName)}</i>`;
    return {
        text: `(${citeName}, ${year}${volume}${page})`,
        html: `<p>(${htmlCiteName}, ${escapeHtml(year + volume + page)})</p>`,
    };
}

export function copyReference(reference) {
    const formatted = apaReference(reference);
    if (!formatted) return;
    const fallback = () => {
        const area = document.createElement('textarea');
        area.setAttribute('readonly', '');
        area.style.cssText = 'position: fixed; top: 0; left: -9999px;';
        area.value = formatted.text;
        document.body.appendChild(area);
        area.focus();
        area.select();
        try { document.execCommand('copy'); } catch (e) { /* the browser refused */ }
        document.body.removeChild(area);
    };
    const copyText = () => {
        if (navigator.clipboard && navigator.clipboard.writeText) {
            return navigator.clipboard.writeText(formatted.text).catch(fallback);
        }
        return fallback();
    };
    if (navigator.clipboard && navigator.clipboard.write && typeof ClipboardItem !== 'undefined') {
        try {
            const item = new ClipboardItem({
                'text/plain': new Blob([formatted.text], { type: 'text/plain' }),
                'text/html': new Blob([formatted.html], { type: 'text/html' }),
            });
            navigator.clipboard.write([item]).catch(copyText);
        } catch (e) { copyText(); }
    } else copyText();
}
