import assert from 'node:assert/strict';
import { test } from 'node:test';
import { inkZone } from '../scripts/scan-zone.js';

// a sheet of 200 × 300 with the given black boxes [x0, y0, x1, y1]
const sheet = boxes => inkZone((x, y) => boxes.some(([a, b, c, d]) => x >= a && x < c && y >= b && y < d), 200, 300);
const near = (zone, expected) => zone.forEach((v, i) => assert.ok(Math.abs(v - expected[i]) < 1e-9, `${zone}`));

test('the printed area of a scan: its ink and a margin, without specks nor the marks of the edge', () => {
    const text = [[50, 60, 150, 70], [50, 200, 120, 210]];
    const expected = [50 / 200 - .015, 60 / 300 - .015, 150 / 200 + .015, 210 / 300 + .015];
    near(sheet(text), expected);
    near(sheet([...text, [10, 10, 11, 11], [0, 0, 4, 300]]), expected);
});

test('an almost blank page is shown whole', () => {
    assert.equal(sheet([]), null);
    assert.equal(sheet([[90, 140, 110, 150]]), null);
});

test('a stroke of slanted runs is one stroke', () => {
    // a diagonal of single pixels: each is a speck alone, together they are ink
    const zone = inkZone((x, y) => x === y && x >= 20 && x < 180, 200, 300);
    near(zone, [20 / 200 - .015, 20 / 300 - .015, 180 / 200 + .015, 180 / 300 + .015]);
});
