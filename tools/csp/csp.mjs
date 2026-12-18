// The script part of the reader's Content Security Policy, written into dist/index.html and dist/embed.html when the
// reader is built (vite.config.js, before the brotli copies are made): a <meta http-equiv> with
// script-src 'self' and the SHA-256 of each inline script of that page, so that only the
// reader's own files and its own inline scripts run, and an injected script (XSS) does not.
//
// The hashes change with each build (the startup script names the hashed files), so they are
// computed here and not kept in the web server's configuration. The rest of the policy (images,
// fonts, connections, frames, styles), which depends on the install and not on the build, is sent
// by the front proxy as a header (server/nginx/tipitaka.conf). That header must not name
// default-src or script-src: a browser applies every policy it is given, and one without these
// hashes would block the inline scripts.
//
// Usage: node tools/csp/csp.mjs [dist]   (also run by `npm run build`)

import fs from 'fs';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';

const MARK = 'http-equiv="Content-Security-Policy"';

// The policy for the scripts of one page: its inline scripts by their hash (as the browser hashes
// them: the text between the tags, UTF-8), scripts with a src from the page's own origin.
export function scriptPolicy(html) {
    const hashes = [];
    for (const [, attrs, body] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
        if (/(^|\s)src=/i.test(attrs) || !body) continue;    // data-src is not a src
        const hash = `'sha256-${crypto.createHash('sha256').update(body, 'utf8').digest('base64')}'`;
        if (!hashes.includes(hash)) hashes.push(hash);
    }
    return ["script-src 'self'", ...hashes].join(' ') + "; object-src 'none'; base-uri 'self'";
}

// Writes the policy into the page, right after its charset, before any script.
export function writeScriptPolicy(dir, page = 'index.html') {
    const file = path.join(dir, page);
    let html = fs.readFileSync(file, 'utf8');
    if (html.includes(MARK)) throw new Error(`csp: ${file} already has a policy`);
    const charset = html.match(/<meta charset[^>]*>/i);
    if (!charset) throw new Error(`csp: no <meta charset> in ${file}`);
    const at = charset.index + charset[0].length;
    const firstScript = html.search(/<script\b/i);
    if (firstScript >= 0 && firstScript < at) throw new Error(`csp: a script comes before the charset in ${file}`);
    html = html.slice(0, at) + `\n    <meta ${MARK} content="${scriptPolicy(html)}">` + html.slice(at);
    fs.writeFileSync(file, html);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    writeScriptPolicy(process.argv[2] || path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'dist'));
}
