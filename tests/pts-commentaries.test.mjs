import test from 'node:test';
import assert from 'node:assert/strict';
import { commentaryPage, commentaryVolume, isCommentary } from '../scripts/pts-commentaries.js';

test('a mark of a commentary names its PTS volume', () => {
    assert.equal(commentaryVolume('fa8', 2), 'DN-a:II');
    assert.equal(commentaryVolume('gc3', 5), 'MN-a:V');
    assert.equal(commentaryVolume('4a0', 0), 'Dhs-a:0');
});

test('a text or a volume without scans names none', () => {
    assert.equal(commentaryVolume('jb5', 2), '');    // the Dhammapada's commentary: only volume I
    assert.equal(commentaryVolume('ig0', 4), '');
    assert.equal(commentaryVolume('jm22', 6), '');
    assert.equal(commentaryVolume('1a1', 3), '');    // a root text: its apparatus gives the volume
    assert.equal(commentaryVolume(undefined, 1), '');
});

test('only the books of the commentaries have no page text', () => {
    assert.ok(isCommentary('DN-a'));
    assert.ok(!isCommentary('Tha-ap') && !isCommentary('Ja'));
});

test('the marks of the Kathāvatthu lead to the pages of the scanned printing', () => {
    assert.equal(commentaryPage('Kv-a:0', 1), 1);
    assert.equal(commentaryPage('Kv-a:0', 105), 106);
    assert.equal(commentaryPage('Kv-a:0', 202), 199);
    assert.equal(commentaryPage('DN-a:I', 105), 105);
});
