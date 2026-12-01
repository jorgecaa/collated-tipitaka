import test from 'node:test';
import assert from 'node:assert/strict';
import { apaReference } from '../scripts/edition-reference.js';

test('an edited volume includes a separate page citation and an italic title', () => {
    const reference = apaReference({
        authors: 'Rhys Davids, T. W., & Carpenter, J. E.', shortAuthor: 'Rhys Davids & Carpenter',
        role: 'Eds.', year: '1890', title: 'The Dīgha Nikāya', volume: 'Vol. I', page: '12',
        publisher: 'Pali Text Society',
    });
    assert.equal(reference.text,
        'Rhys Davids, T. W., & Carpenter, J. E. (Eds.). (1890). The Dīgha Nikāya (Vol. I). Pali Text Society.\n\n' +
        '(Rhys Davids & Carpenter, 1890, p. 12)');
    assert.match(reference.html, /<i>The Dīgha Nikāya<\/i> \(Vol\. I\)/);
    assert.doesNotMatch(reference.text.split('\n')[0], /p\. 12/);
});

test('an undated work without an author starts with its title and escapes HTML', () => {
    const reference = apaReference({ title: 'A < B & C', volume: 'Vol. 2', page: '4',
        publisher: 'Publisher', url: 'https://example.com/book' });
    assert.equal(reference.text,
        'A < B & C (Vol. 2). (n.d.). Publisher. https://example.com/book\n\n(A < B & C, n.d., p. 4)');
    assert.match(reference.html, /<i>A &lt; B &amp; C<\/i>/);
    assert.doesNotMatch(reference.html, /< B/);
});
