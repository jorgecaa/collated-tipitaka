import test from 'node:test';
import assert from 'node:assert/strict';
import { referenceKey } from '../scripts/reference-key.js';

test('a reference as the table writes it is its own key', () => {
    assert.equal(referenceKey('SN 22.59'), 'sn22.59');
    assert.equal(referenceKey('Dhp 1-20'), 'dhp1-20');
    assert.equal(referenceKey('Tha-ap 1'), 'tha-ap1');
    assert.equal(referenceKey('Mil 3.1.1'), 'mil3.1.1');
    assert.equal(referenceKey('Ps 1.0'), 'ps1.0');
    assert.equal(referenceKey('Nett 18'), 'nett18');
});

test('spaces, case and diacritics are not significant', () => {
    assert.equal(referenceKey(' sn22.59 '), 'sn22.59');
    assert.equal(referenceKey('Mn  10'), 'mn10');
    assert.equal(referenceKey('mn 22.1'), referenceKey('MN 22.1'));
    assert.equal(referenceKey('AN 1.1–10'), 'an1.1-10'); // the dash a reader may type
    assert.equal(referenceKey('SN 22.59.'), 'sn22.59');   // and the stop at the end of a sentence
    assert.equal(referenceKey('Dhātuk I.2'), referenceKey('Dhatuk 1.2'));
    assert.equal(referenceKey('Paṭṭh I.1'), 'patth1.1');
    assert.equal(referenceKey('Peṭ 17.1'), referenceKey('PET 17.1'));
    assert.equal(referenceKey('Thī-ap 21'), referenceKey('thi-ap21'));
});

test('a Roman volume is read as a number', () => {
    assert.equal(referenceKey('Vin IV.46'), referenceKey('Vin 4.46'));
    assert.equal(referenceKey('Nidd II 1'), referenceKey('Nidd 2.1'));
    assert.equal(referenceKey('Kv I.163'), 'kv1.163');
    assert.equal(referenceKey('Vin VIII.54'), 'vin8.54');
});

test('Sn is the Suttanipāta; SN and sn, the Saṃyutta Nikāya', () => {
    assert.equal(referenceKey('Sn 1.2'), 'snp1.2');
    assert.equal(referenceKey('SN 1.2'), 'sn1.2');
    assert.equal(referenceKey('sn 1.2'), 'sn1.2');
    assert.equal(referenceKey('SNP 1.2'), 'snp1.2');
});

test('one letter stands for a nikāya, a book is not read as a letter', () => {
    assert.equal(referenceKey('M 10'), 'mn10');
    assert.equal(referenceKey('D 2'), 'dn2');
    assert.equal(referenceKey('S 22.59'), 'sn22.59');
    assert.equal(referenceKey('A 3.65'), 'an3.65');
    assert.equal(referenceKey('m 10'), 'mn10');
    assert.equal(referenceKey('d 2'), 'dn2');
    assert.equal(referenceKey('s 22.59'), 'sn22.59');
    assert.equal(referenceKey('a 3.65'), 'an3.65');
    assert.equal(referenceKey('Dhp 1-20'), 'dhp1-20');
    assert.equal(referenceKey('Dhs I.1'), 'dhs1.1');
    assert.equal(referenceKey('Mil 1'), 'mil1');
});

test('what does not begin with a book has no key', () => {
    assert.equal(referenceKey(''), null);
    assert.equal(referenceKey('satipaṭṭhāna'), null);
    assert.equal(referenceKey('X 12'), null);
    assert.equal(referenceKey('pli-tv-bu-vb-pj1'), null);
});
