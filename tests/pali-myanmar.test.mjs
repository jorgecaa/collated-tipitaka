import test from 'node:test';
import assert from 'node:assert/strict';
import { keys, entryHtml, alike } from '../tools/pali-myanmar/build.mjs';

test('the Roman keys of a headword', () => {
    assert.deepEqual(keys('bhikkhu'), ['bhikkhu']);
    assert.deepEqual(keys('kiṃ kāraṇa'), ['kiṃkāraṇa', 'kiṃ']);
    assert.deepEqual(keys('pali=pari'), ['pali', 'pari']);
    assert.deepEqual(keys('kāmaguṇūpa(sañhita)'), ['kāmaguṇūpa', 'kāmaguṇūpasañhita']);
    assert.deepEqual(keys('ubbhaṃ, ubbha'), ['ubbhaṃ', 'ubbha']);
    assert.deepEqual(keys('vandama��na'), []);
});

test('an entry as HTML: its first paragraph in bold, its text escaped', () => {
    assert.equal(entryHtml('ဘိက္ခု (ပု)\n\nရဟန်း။\nတိပိ၊၁၅\n\n'), '<p><b>ဘိက္ခု (ပု)</b></p><p>ရဟန်း။<br>တိပိ၊၁၅</p>');
    assert.equal(entryHtml('a <b>\n\nx & y'), '<p><b>a &lt;b&gt;</b></p><p>x &amp; y</p>');
});

test('keys spelt alike', () => {
    assert.equal(alike('paṭhavī'), 'pathavi');
});
