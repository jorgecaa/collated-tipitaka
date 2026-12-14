import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { referenceKey } from '../scripts/reference-key.js';
import { REFERENCE_GROUPS, REFERENCE_PARTS } from '../scripts/reference-books.js';

const { refs } = JSON.parse(readFileSync(new URL('../data/reference-index.json', import.meta.url), 'utf8'));

test('every reference of the popup of the go-to box opens a text', () => {
    const all = REFERENCE_GROUPS.flatMap(([, books]) => books).concat(REFERENCE_PARTS);
    all.forEach(([reference]) => assert.ok(refs[referenceKey(reference)], reference));
});

test('no book of the index is missing from the popup', () => {
    const book = key => key.match(/^[a-z]+(?:-[a-z]+)?/)[0].replace(/v$/, m => /^(vin|patth)v$/.test(key.split('.')[0]) ? '' : m);
    const shown = new Set(REFERENCE_GROUPS.flatMap(([, books]) => books).map(([reference]) => book(referenceKey(reference))));
    assert.deepEqual([...new Set(Object.keys(refs).map(book))].filter(name => !shown.has(name)), []);
});
