import test from 'node:test';
import assert from 'node:assert/strict';
import { inflectedForm, paliText } from '../scripts/pali-fields.js';

test('a form of an inflection table is converted whole, its ending bold from its syllable', () => {
    assert.equal(inflectedForm('bhikkh', 'u', 'si'), 'භික්<b>ඛු</b>');
    assert.equal(inflectedForm('gacch', 'ati', 'th'), 'คจฺฉ<b>ติ</b>');
    // a conjunct is not split: the bold takes it whole
    assert.equal(inflectedForm('bhikkh', 'u', 'hi'), 'भि<b>क्खु</b>');
    assert.equal(inflectedForm('dhamm', 'e', 'my'), 'ဓ<b>မ္မေ</b>');
    assert.equal(inflectedForm('bhikkh', 'u', 'ro'), 'bhikkh<b>u</b>');
    assert.equal(inflectedForm('', 'eva', 'si'), '<b>එව</b>');
    assert.equal(inflectedForm('eva', '', 'si'), 'එව');
});

test('a Pāḷi field keeps its English and its signs', () => {
    assert.equal(paliText('√bhikkh + u', 'si'), '√භික්ඛ් + උ');
    assert.equal(paliText('bhikkhu', 'ro'), 'bhikkhu');
});


test('DPD text with marks: a bold part of a word kept, the word converted whole', async () => {
    const { paliMarkedHtml } = await import('../scripts/pali-fields.js');
    assert.equal(paliMarkedHtml('<b>a</b>dosajaṃ kammaṃ', 'si'), '<b>අ</b>දොසජං කම්මං');
    assert.equal(paliMarkedHtml('<b>gacch</b>ati', 'si'), '<b>ගච්ඡ</b>ති');
    assert.equal(paliMarkedHtml('dhamm<b>e</b>', 'hi'), 'ध<b>म्मे</b>');
    assert.equal(paliMarkedHtml("saṅgh'ādiseso (AN 1.189)<br>Atha", 'si'), 'සඞ්ඝාදිසෙසො (AN 1.189)<br>අථ');
    assert.equal(paliMarkedHtml('<b>a</b>dosa', 'ro'), '<b>a</b>dosa');
});

test("the apostrophe of sandhi: kept before a consonant, the parts joined before a vowel", async () => {
    const { paliText } = await import('../scripts/pali-fields.js');
    assert.equal(paliText("hotī'ti", 'si'), "හොතී'ති");
    assert.equal(paliText("saṅgh’ādiseso", 'si'), 'සඞ්ඝාදිසෙසො');
    assert.equal(paliText("na'y'idaṃ", 'si'), "න'යිදං");
});
