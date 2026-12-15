"use strict";

// A Critical Pāli Dictionary, shown in the CPD tab of the dictionary panel as the University of
// Cologne publishes it (cpd.uni-koeln.de), inside a frame, like the DoP (dop.js). The frame opens
// the CPD relayed by the server on an origin of its own (server/cpd), which removes its logo and
// foot and opens it at the word. Where that relay is comes from GET /cpd/config. The CPD covers
// only the words from a- to k-; for the others it says that it found no entry.

import { abortError } from './request-manager.js';

let config = null;   // promise of {url} or {failed: answer}

function cpdConfig() {
    if (!config) {
        config = fetch('/cpd/config').then(resp => resp.json().catch(() => null).then(answer =>
            resp.ok && answer && answer.url ? answer : { failed: answer || {} }), () => ({ failed: {} }));
    }
    return config;
}

// the address of the CPD at a lemma through the relay (url) and on its own site (site), or
// {failed: answer} when the server has no relay
export async function cpdPage(lemma, options = {}) {
    const found = await cpdConfig();
    if (options.signal && options.signal.aborted) throw abortError();
    if (found.failed) return found;
    return { url: `${found.url}/search?q=${encodeURIComponent(lemma)}`, site: 'https://cpd.uni-koeln.de/search' };
}
