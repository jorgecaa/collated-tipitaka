import DOMPurify from 'dompurify';

// Dictionary data can contain formatted entries and tables. Keep their markup
// in the reader without importing styles, executable elements or forms.
const options = {
    USE_PROFILES: { html: true },
    FORBID_TAGS: ['style', 'link', 'form', 'input', 'textarea', 'select', 'iframe', 'object', 'embed', 'template'],
    FORBID_ATTR: ['style', 'srcset', 'action', 'formaction', 'ping', 'xlink:href'],
    RETURN_DOM_FRAGMENT: true,
};

export function setDictionaryHtml(element, html) {
    element.textContent = '';
    if (DOMPurify.isSupported) {
        element.appendChild(DOMPurify.sanitize(html, options));
    } else {
        // DOMPurify can return its input unchanged on unsupported browsers.
        element.textContent = html;
    }
    return element;
}
