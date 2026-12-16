import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { corpusFileSequences } from '../scripts/corpus-order.js';

const prefetchSource = fs.readFileSync(new URL('../scripts/startup-prefetch.js', import.meta.url), 'utf8')
    .replace('__APPARATUS_FILES__', JSON.stringify(['aa1', 'aa2', 'aa9']));

function startupRequests({ mobile, link = '', withMatchMedia = true }) {
    const requests = [], classes = [];
    const fetch = url => {
        requests.push(url);
        return Promise.resolve({ ok: true, json: () => Promise.resolve({}), text: () => Promise.resolve('') });
    };
    const state = { active: 1, open: [{ fileId: 'aa1' }, { fileId: 'aa2' }] };
    const window = { fetch, Promise };
    if (withMatchMedia) window.matchMedia = () => ({ matches: mobile });
    const context = { window, fetch, Promise, location: { search: link },
        document: { documentElement: { classList: { add: name => classes.push(name) } } },
        localStorage: { getItem: () => JSON.stringify(state) } };
    vm.runInNewContext(prefetchSource, context);
    return { requests, classes, startup: window.tipitakaStartup };
}

test('mobile and tablet startup uses the desktop layout and prefetches desktop tabs', () => {
    const { requests, classes } = startupRequests({ mobile: true });
    assert.deepEqual(classes, []);
    assert.deepEqual(requests, ['./text/aa2.txt', './apparatus/aa2.json', './subparagraphs/aa2.json', './text/aa1.txt', './apparatus/aa1.json', './subparagraphs/aa1.json',
        './json/full-tree.json', '/scans/vri_errata.json']);
});

test('a text link on a narrow screen prefetches the link text and the kept desktop tabs', () => {
    const { requests, startup } = startupRequests({ mobile: true, link: '?a=aa9-20-ro' });
    assert.deepEqual(requests, ['./text/aa9.txt', './apparatus/aa9.json', './subparagraphs/aa9.json',
        './text/aa2.txt', './apparatus/aa2.json', './subparagraphs/aa2.json',
        './text/aa1.txt', './apparatus/aa1.json', './subparagraphs/aa1.json',
        './json/full-tree.json', '/scans/vri_errata.json']);
    assert.deepEqual(Object.keys(startup.texts), ['aa9', 'aa2', 'aa1']);
});

test('desktop startup still prefetches its saved tabs, including without matchMedia', () => {
    for (const withMatchMedia of [true, false]) {
        const { requests, classes } = startupRequests({ mobile: false, withMatchMedia });
        assert.deepEqual(classes, []);
        assert.deepEqual(requests, ['./text/aa2.txt', './apparatus/aa2.json', './subparagraphs/aa2.json', './text/aa1.txt', './apparatus/aa1.json', './subparagraphs/aa1.json',
            './json/full-tree.json', '/scans/vri_errata.json']);
    }
});

test('continuous reading follows every text and does not jump between corpus groups', () => {
    const tree = JSON.parse(fs.readFileSync(new URL('../public/json/full-tree.json', import.meta.url), 'utf8'));
    const next = corpusFileSequences(tree);
    const allIds = new Set();
    const visit = nodes => nodes.forEach(node => {
        for (const [key, value] of Object.entries(node)) if (key.startsWith('f')) allIds.add(value);
        if (node.c) visit(node.c);
    });
    visit(tree);
    assert.equal(next.size, allIds.size);
    assert.deepEqual(new Set(next.keys()), allIds);
    assert.equal(next.get('aa1').id, 'aa2');
    assert.equal([...next.values()].filter(value => value === null).length, 4);
});

test('ṭīkā and anuṭīkā branches keep the order of the desktop tree', () => {
    const leaf = n => ({ m: `m${n}`, fm: `m${n}`, a: `a${n}`, fa: `a${n}`,
        t: `t${n}`, ft: `t${n}`, ta: `u${n}`, fta: `u${n}` });
    const tree = [
        { m: 'root', a: 'root', t: 'root', c: [{ m: 'book', a: 'book', t: 'book', ta: 'book', c: [leaf(1), leaf(2)] }] },
        {}, {},
        { e: 'other', c: [{ e: 'book', c: [{ e: 'one', fe: 'e1' }, { e: 'two', fe: 'e2' }] }] },
    ];
    const next = corpusFileSequences(tree);
    for (const [file, expected] of [['m1', 'm2'], ['m2', null], ['a1', 'a2'], ['a2', null],
        ['t1', 't2'], ['t2', 'u1'], ['u1', 'u2'], ['u2', null], ['e1', 'e2'], ['e2', null]]) {
        assert.equal(next.get(file)?.id || null, expected, file);
    }
});
