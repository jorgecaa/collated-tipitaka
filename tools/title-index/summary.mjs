// The part of the title index (data/title-search-index.json) the reader needs at startup,
// computed from it when the reader is built or served (vite.config.js, virtual module
// "virtual:title-index-summary"): the files whose tree item unfolds headings, and the top
// collections of the full-text search filter. The whole index (8 MB) is downloaded only when
// it is needed (scripts/search-common.js).
// Index entry: [id, name, type, parents, file, line]; the id is the entry's position.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { treeHeadings } from '../../scripts/tree-units.js';

const TEXT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../public/text');

const HEADING_TYPES = new Set(['cha', 'tit', 'sub']);

export function titleIndexSummary(file) {
    const entries = JSON.parse(fs.readFileSync(file, 'utf8'));
    const headings = new Map(); // file → its heading entries, in the order of the text
    for (const entry of entries) {
        if (!HEADING_TYPES.has(entry[2])) continue;
        if (!headings.has(entry[4])) headings.set(entry[4], []);
        headings.get(entry[4]).push(entry);
    }
    // a file has headings when the tree shows some of them (as getHeadings in scripts/pitaka-tree.js)
    const branches = new Set();
    for (const [fileId, list] of headings) {
        const lines = fs.readFileSync(path.join(TEXT_DIR, `${fileId}.txt`), 'utf8').split(/\r?\n/);
        if (treeHeadings(fileId, list, lines).length) branches.add(fileId);
    }
    const topParents = entries.filter(e => !e[3].length).map(([id, name]) => [id, name]);
    return { branches: [...branches].sort(), topParents };
}
