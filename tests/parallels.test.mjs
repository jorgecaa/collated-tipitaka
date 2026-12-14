import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { pairsOf, rangeOf, sameTitle } from '../tools/parallels/build.mjs';

const read = name => JSON.parse(fs.readFileSync(new URL(`../data/${name}`, import.meta.url), 'utf8'));

test('titles of the same text agree, those of its neighbours do not', () => {
    assert.equal(sameTitle('Cūḷadukkhakkhandhasuttaṃ', 'Cūḷadukkhakkhandhasutta'), 'equal');
    assert.equal(sameTitle('Yamakavaggo', 'Yamakavagga'), 'equal');
    assert.equal(sameTitle('Pañcattayasuttaṃ pañcāyatanasutta (ka.)', 'Pañcattayasutta'), 'equal');
    assert.equal(sameTitle('Saṅghabhedasuttaṃ', 'Saṁghabhedasutta'), 'alike');
    assert.equal(sameTitle('Dutiyasikkhāsuttaṃ', 'Tatiyasikkhāsutta'), '');
    assert.equal(sameTitle('Ayonisomanasikārasuttaṃ', 'Yonisomanasikārasutta'), '');
    assert.equal(sameTitle('Sarabhasuttaṃ', 'Kesamuttisutta'), '');
});

test('a partial member of a group has no parallels from it', () => {
    const pairs = pairsOf(['mn14', 'ma100', '~ea41.1']).map(({ from, to }) => [from.uid, to.uid, to.partial]);
    assert.deepEqual(pairs, [['mn14', 'ma100', false], ['mn14', 'ea41.1', true], ['ma100', 'mn14', false], ['ma100', 'ea41.1', true]]);
});

test('ranges', () => {
    assert.deepEqual(rangeOf('sn12.4-9'), { book: 'sn12.', from: 4, to: 9 });
});

test('the built file: every unit exists, every index and place is valid', () => {
    const data = read('parallels.json'), units = read('reference-units.json');
    const ids = new Set(Object.values(units).flatMap(list => list.map(entry => entry[1])));
    for (const [id, groups] of Object.entries(data.units)) {
        assert.ok(ids.has(id), id);
        assert.ok(!data.withheld.includes(id), id);
        groups.forEach(([, list]) => list.forEach(([text]) => assert.ok(data.texts[text], `${id}: ${text}`)));
    }
    assert.deepEqual(new Set(read('parallel-units.json')), new Set([...Object.keys(data.units), ...data.withheld]));
    // those with an English version come first in each list
    for (const [id, groups] of Object.entries(data.units)) for (const [part, list] of groups) {
        const english = list.map(([index]) => data.texts[index][5]);
        assert.deepEqual(english, [...english].sort((a, b) => b - a), `${id} ${part}`);
    }
    // a range of texts that have each a page is listed text by text (SA 3–6)
    assert.deepEqual(data.texts.filter(([ref]) => /^(SA|MA) \d+–\d+$/.test(ref)), []);
    for (const ref of ['SA 3', 'SA 4', 'SA 5', 'SA 6']) assert.equal(data.texts.find(text => text[0] === ref)[5], 1, ref);
    // none in Pāḷi
    data.texts.forEach(([ref, , , lang]) => assert.notEqual(lang, 'pli', ref));
    const whole = data.units['MN 14'][0][1].map(([text, partial]) => [data.texts[text][0], partial]);
    assert.deepEqual(whole, [['MA 100', 0], ['T 54', 0], ['T 55', 0], ['EA 41.1', 1]]);
    assert.ok(!JSON.stringify(data.texts).includes('#'));
});
