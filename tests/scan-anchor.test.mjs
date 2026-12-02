import test from 'node:test';
import assert from 'node:assert/strict';
import { pageFraction, anchorScrollTop } from '../scripts/scan-anchor.js';

test('pageFraction maps the reading point linearly between page dividers', () => {
    assert.equal(pageFraction(100, 100, 1100), 0);
    assert.equal(pageFraction(350, 100, 1100), 0.25);
    assert.equal(pageFraction(600, 100, 1100), 0.5);
    assert.equal(pageFraction(1100, 100, 1100), 1);
    // start divider scrolled above the viewport (negative top)
    assert.equal(pageFraction(50, -450, 550), 0.5);
});

test('pageFraction returns null when there is no end divider or bounds are invalid', () => {
    assert.equal(pageFraction(100, 50, null), null);
    assert.equal(pageFraction(100, 50, undefined), null);
    assert.equal(pageFraction(100, null, 500), null);
    assert.equal(pageFraction(100, 200, 200), null);
    assert.equal(pageFraction(100, 300, 200), null);
});

test('pageFraction returns null when the reading point is outside the page', () => {
    assert.equal(pageFraction(80, 100, 1100), null);
    assert.equal(pageFraction(1200, 100, 1100), null);
});

test('anchorScrollTop positions the matching region with lead and clamps to scrollable range', () => {
    // typical side-by-side page: 849px tall in a 606px view (maxScroll 243), lead 48px
    assert.equal(anchorScrollTop(0, 849, 606, 48), 0);
    assert.equal(anchorScrollTop(0.21, 849, 606, 48), 130);
    assert.equal(anchorScrollTop(0.81, 849, 606, 48), 243);
    assert.equal(anchorScrollTop(1, 849, 606, 48), 243);
    // stacked strip: 1727px tall in a 235px view (maxScroll 1492), lead 20px
    assert.equal(anchorScrollTop(0.5, 1727, 235, 20), 844);
    assert.equal(anchorScrollTop(0.75, 1727, 235, 20), 1275);
});

test('anchorScrollTop returns 0 when the page fits inside the view or inputs are non-finite', () => {
    assert.equal(anchorScrollTop(0.5, 500, 606, 48), 0);
    assert.equal(anchorScrollTop(0.5, 606, 606, 48), 0);
    assert.equal(anchorScrollTop(null, 849, 606, 48), 0);
    assert.equal(anchorScrollTop(NaN, 849, 606, 48), 0);
});

test('anchorScrollTop clamps out-of-range fractions and defaults lead to 0', () => {
    assert.equal(anchorScrollTop(-0.2, 1000, 500), 0);
    assert.equal(anchorScrollTop(1.5, 1000, 500), 500);
    assert.equal(anchorScrollTop(0.5, 1000, 500), 500);
});
