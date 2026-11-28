// List of the text files that have a critical apparatus, so that the reader only requests
// public/apparatus/<fileId>.json for those (the others would answer 404).
//
// Output: public/json/apparatus-files.json = ["aa1", "aa10", …] (sorted file ids)
// It is built from the files present in public/apparatus/, so it always matches them.
//
// Usage: node apparatus-index.mjs   (also run at the end of build.mjs)

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const APPARATUS = path.join(HERE, '..', '..', 'public', 'apparatus');
const INDEX = path.join(HERE, '..', '..', 'public', 'json', 'apparatus-files.json');

export function writeApparatusIndex() {
    const files = fs.readdirSync(APPARATUS).filter(f => f.endsWith('.json'))
        .map(f => f.slice(0, -'.json'.length)).sort();
    fs.writeFileSync(INDEX, JSON.stringify(files));
    console.log(`apparatus index: ${files.length} files → ${path.relative(process.cwd(), INDEX)}`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) writeApparatusIndex();
