"use strict";

function escapeHtml(text) {
    return String(text).replace(/[&<>"']/g, character => ({
        '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
    })[character]);
}

// Return a reference-list entry followed by the page-specific in-text citation.
// The HTML version retains the italic title when pasted into a rich-text editor.
export function apaReference(reference) {
    if (!reference || !reference.title) return null;
    const year = reference.year || 'n.d.';
    const volume = reference.volume ? ` (${reference.volume})` : '';
    const role = reference.authors && reference.role ? ` (${reference.role})` : '';
    const author = reference.authors ? `${reference.authors}${role}. ` : '';
    const publisher = reference.publisher ? ` ${reference.publisher}.` : '';
    const url = reference.url ? ` ${reference.url}` : '';
    const title = `${reference.title}${volume}`;
    const first = reference.authors
        ? `${author}(${year}). ${title}.${publisher}${url}`
        : `${title}. (${year}).${publisher}${url}`;
    const citeName = reference.shortAuthor || reference.title;
    const page = reference.page ? `, p. ${reference.page}` : '';
    const citation = `(${citeName}, ${year}${page})`;
    const htmlTitle = `<i>${escapeHtml(reference.title)}</i>${escapeHtml(volume)}`;
    const htmlFirst = reference.authors
        ? `${escapeHtml(author)}(${escapeHtml(year)}). ${htmlTitle}.${escapeHtml(publisher + url)}`
        : `${htmlTitle}. (${escapeHtml(year)}).${escapeHtml(publisher + url)}`;
    const htmlCiteName = reference.shortAuthor ? escapeHtml(citeName) : `<i>${escapeHtml(citeName)}</i>`;
    const htmlCitation = `(${htmlCiteName}, ${escapeHtml(year + page)})`;
    return { text: `${first}\n\n${citation}`, html: `<p>${htmlFirst}</p><p>${htmlCitation}</p>` };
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
