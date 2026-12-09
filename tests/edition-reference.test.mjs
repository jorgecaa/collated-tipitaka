import test from 'node:test';
import assert from 'node:assert/strict';
import { apaReference } from '../scripts/edition-reference.js';

test('an edited volume produces one in-text citation with a volume and page', () => {
    const citation = apaReference({
        authors: 'Rhys Davids, T. W., & Carpenter, J. E.', shortAuthor: 'Rhys Davids & Carpenter',
        role: 'Eds.', year: '1890', title: 'The Dīgha Nikāya', volume: 'Vol. I', page: '12',
        publisher: 'Pali Text Society',
    });
    assert.equal(citation.text, '(Rhys Davids & Carpenter, 1890, vol. 1, p. 12)');
    assert.equal(citation.html, '<p>(Rhys Davids &amp; Carpenter, 1890, vol. 1, p. 12)</p>');
});

test('an anonymous Cambodian volume keeps its title, year, volume and page', () => {
    const citation = apaReference({
        title: 'Cambodian Tipiṭaka: Majjhimanikāya Majjhimapaṇṇāsaka Catutthabhāga',
        year: '2010', volume: 'Vol. 23', page: '64', publisher: 'Bour Kry',
    });
    assert.equal(citation.text,
        '(Cambodian Tipiṭaka: Majjhimanikāya Majjhimapaṇṇāsaka Catutthabhāga, 2010, vol. 23, p. 64)');
    assert.equal(citation.html,
        '<p>(<i>Cambodian Tipiṭaka: Majjhimanikāya Majjhimapaṇṇāsaka Catutthabhāga</i>, 2010, vol. 23, p. 64)</p>');
});

test('an undated work without an author italicizes its title and escapes HTML', () => {
    const citation = apaReference({ title: 'A < B & C', volume: 'Vol. 2', page: '4?',
        publisher: 'Publisher', url: 'https://example.com/book' });
    assert.equal(citation.text, '(A < B & C, n.d., vol. 2, p. 4?)');
    assert.equal(citation.html, '<p>(<i>A &lt; B &amp; C</i>, n.d., vol. 2, p. 4?)</p>');
});

test('a series volume and part use concise locator information', () => {
    const citation = apaReference({ title: 'Pācittiyapāḷi', year: 1981,
        volume: 'Buddha Jayanti Tripiṭaka Series, Vol. 2, pt. 1', page: 6 });
    assert.equal(citation.text, '(Pācittiyapāḷi, 1981, vol. 2, pt. 1, p. 6)');
});

test('a digital work without page or date has no invented locator', () => {
    const citation = apaReference({ title: 'Mahāsaṅgīti Tipiṭaka: dn1', publisher: 'SuttaCentral',
        url: 'https://suttacentral.net/dn1/pli/ms' });
    assert.equal(citation.text, '(Mahāsaṅgīti Tipiṭaka: dn1, n.d.)');
    assert.equal(apaReference(null), null);
});

test('a page scanned from a reprint is cited by original/republished year (APA 7)', async () => {
    const { readFile } = await import('node:fs/promises');
    const { printings } = JSON.parse(await readFile(new URL('../scripts/pts-printings.json', import.meta.url), 'utf8'));
    const sn5 = printings.find(p => p.book === 'SN' && p.volume === 'V');
    assert.ok(sn5.pages.includes(42));
    for (const p of printings) {
        assert.ok(p.checked ? /^\d{4}\/\d{4}$/.test(p.year) : p.year === undefined, `${p.book} ${p.volume}`);
    }
    const citation = apaReference({ authors: 'Feer, M. L.', shortAuthor: 'Feer', role: 'Ed.',
        year: sn5.year, title: 'The Saṃyutta-Nikāya', volume: 'Vol. V', page: '42' });
    assert.equal(citation.text, '(Feer, 1898/1960, vol. 5, p. 42)');
});
