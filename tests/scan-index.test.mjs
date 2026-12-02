import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SCANS = path.join(ROOT, 'scans');
const PUB = path.join(ROOT, 'public');

const readJson = file => JSON.parse(fs.readFileSync(file, 'utf8'));

function rootFiles() {
    const tree = readJson(path.join(PUB, 'json', 'full-tree.json'));
    const collect = node => [
        ...(node.fm ? [node.fm] : []),
        ...(node.c ? node.c.flatMap(collect) : []),
    ];
    return tree.slice(0, 3).flatMap(collect);
}

const index = readJson(path.join(SCANS, 'vri_index.json'));
const errata = readJson(path.join(SCANS, 'vri_errata.json'));

test('vri_index.json covers every root (mūla) text in full-tree.json', () => {
    const expected = rootFiles().sort();
    const actual = Object.keys(index.files).sort();
    assert.deepEqual(actual, expected);
});

test('vri_index.json marks match public/text/*.txt and map to known folders', () => {
    const markRe = /<pb M=(\d*)\.(\d+)\/>/g;
    for (const [fileId, entry] of Object.entries(index.files)) {
        const text = fs.readFileSync(path.join(PUB, 'text', `${fileId}.txt`), 'utf8');
        const marks = [];
        for (const m of text.matchAll(markRe)) {
            const vol = m[1];
            const page = Number(m[2]);
            assert.ok(Object.hasOwn(entry.volumes, vol),
                `${fileId}: mark volume "${vol}" missing from volumes map`);
            const folder = entry.volumes[vol];
            assert.ok(Object.hasOwn(index.folders, folder),
                `${fileId}: folder "${folder}" missing from folders map`);
            marks.push(`${vol}.${page}`);
        }
        assert.deepEqual(entry.marks, marks, `${fileId}: marks out of sync with public/text/${fileId}.txt`);
    }
});

test('errata positions are in range and vri_errata.json matches vri_index.json', () => {
    assert.deepEqual(errata, index.errata);
    for (const [fileId, fixes] of Object.entries(index.errata)) {
        const entry = index.files[fileId];
        assert.ok(entry, `errata file "${fileId}" not in vri_index.json`);
        for (const [posStr, page] of Object.entries(fixes)) {
            assert.match(posStr, /^\d+$/, `${fileId}: non-numeric erratum position "${posStr}"`);
            const pos = Number(posStr);
            assert.ok(pos >= 0 && pos < entry.marks.length,
                `${fileId}: erratum position ${pos} out of range (0..${entry.marks.length - 1})`);
            assert.ok(Number.isInteger(page) && page > 0,
                `${fileId}: invalid corrected page ${page} at position ${pos}`);
        }
    }
});

test('each folder lastPage and missing list matches _pages.json', () => {
    for (const [folder, meta] of Object.entries(index.folders)) {
        const pages = readJson(path.join(SCANS, folder, '_pages.json'));
        const numbered = Object.keys(pages.pages)
            .filter(k => /^\d{4}/.test(k))
            .map(k => Number(k.slice(0, 4)));
        const maxPage = numbered.reduce((a, b) => Math.max(a, b), 0);
        assert.equal(meta.lastPage, maxPage, `${folder}: lastPage mismatch`);
        assert.deepEqual(meta.missing, pages.missing_numbers, `${folder}: missing list mismatch`);
    }
});
