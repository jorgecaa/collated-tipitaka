"use strict";

// A Dictionary of Pāli (Margaret Cone, Pali Text Society), shown in the DoP tab of the dictionary
// panel as gandhari.org publishes it, inside a frame. The frame opens gandhari.org relayed by the
// server on a host name of its own (server/dop), which removes its menus and opens it at the word.
// Where that relay is comes from GET /dop/config; the reader does not know whether the DoP has a
// word, so the tab stays available and gandhari.org says when it has none.

import { abortError } from './request-manager.js';

let config = null;   // promise of {url} or {failed: answer}

function dopConfig() {
    if (!config) {
        config = fetch('/dop/config').then(resp => resp.json().catch(() => null).then(answer =>
            resp.ok && answer && answer.url ? answer : { failed: answer || {} }), () => ({ failed: {} }));
    }
    return config;
}

// the address of the DoP at a lemma through the relay (url) and on gandhari.org itself (site), or
// {failed: answer} when the server has no relay
export async function dopPage(lemma, options = {}) {
    const found = await dopConfig();
    if (options.signal && options.signal.aborted) throw abortError();
    if (found.failed) return found;
    const page = `/dictionary?section=dop&q=${encodeURIComponent(lemma)}`;
    return { url: found.url + page, site: 'https://gandhari.org' + page };
}
