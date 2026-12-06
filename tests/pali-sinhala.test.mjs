import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { sinhalaForms } from '../scripts/pali-sinhala.js';

test('a DPD lemma is also looked up in the form of the Sinhala tradition', () => {
    assert.deepEqual(sinhalaForms('bhagavant'), ['bhagavantu']);
    assert.deepEqual(sinhalaForms('manas'), ['mana']);
    assert.deepEqual(sinhalaForms('rājan'), ['rāja']);
    assert.deepEqual(sinhalaForms('satthar'), ['satthu']);
    assert.deepEqual(sinhalaForms('kārin'), ['kārī']);
    assert.deepEqual(sinhalaForms('dhamma'), []);
    assert.deepEqual(sinhalaForms('bhikkhūnaṃ'), []);
});

test('those forms are headwords of both dictionaries', () => {
    for (const name of ['buddhadatta', 'sumangala']) {
        const keys = new Set(JSON.parse(fs.readFileSync(new URL(`../public/pali-sinhala/${name}/index.json`, import.meta.url))).flat());
        for (const lemma of ['bhagavant', 'manas', 'rājan', 'satthar']) {
            assert.ok(sinhalaForms(lemma).some(form => keys.has(form)), `${name}: ${lemma}`);
        }
    }
});
