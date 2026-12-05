// The meanings of the roots (DPD's root_meaning and sanskrit_root_meaning: "shine, praise") in
// the interface languages, for the grammar card: from data/root-meanings/root-meanings.tsv (the
// English meaning, the roots that carry it, then one column per language) writes
// data/root-meanings/<language>.json, {"<English meaning>": "<translation>"}. Spanish is not in
// the table: the Spanish card has the meanings from its own edition of DPD.
//   node tools/root-meanings/build.mjs
import { readFileSync, writeFileSync } from 'fs';

const dir = new URL('../../data/root-meanings/', import.meta.url);
const [head, ...rows] = readFileSync(new URL('root-meanings.tsv', dir), 'utf8').trimEnd().split('\n')
    .map(line => line.split('\t'));
if (head[0] != 'en' || head[1] != 'roots') throw new Error('root-meanings.tsv: the first columns must be en and roots');
for (let col = 2; col < head.length; col++) {
    const out = {};
    for (const row of rows) {
        if (row.length != head.length) throw new Error(`root-meanings.tsv: ${row[0]}: ${row.length} columns`);
        if (row[col]) out[row[0]] = row[col];
    }
    writeFileSync(new URL(`${head[col]}.json`, dir), JSON.stringify(out, null, 0) + '\n');
    console.log(`${head[col]}: ${Object.keys(out).length} meanings`);
}
