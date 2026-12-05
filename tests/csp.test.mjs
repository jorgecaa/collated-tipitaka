import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'crypto';
import { scriptPolicy } from '../tools/csp/csp.mjs';

const hash = s => `'sha256-${crypto.createHash('sha256').update(s, 'utf8').digest('base64')}'`;

test('inline scripts are allowed by their hash, scripts with a src are not hashed', () => {
    const html = '<script>a()</script><script type="module" src="./x.js"></script>'
        + '<script nomodule id="e" data-src="./y.js">System.import(1)</script><script>a()</script><script></script>';
    assert.equal(scriptPolicy(html),
        `script-src 'self' ${hash('a()')} ${hash('System.import(1)')}; object-src 'none'; base-uri 'self'`);
});

test('the hash is taken over the text as written, in UTF-8', () => {
    assert.ok(scriptPolicy('<script>\n// Tipiṭaka\n</script>').includes(hash('\n// Tipiṭaka\n')));
});
