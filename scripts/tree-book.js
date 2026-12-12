"use strict";

// The book a file of the tree belongs to, as the tree names it (in Sinhala): the nearest branch above
// the file named as a book of its kind, a root text's "…pāḷi", a commentary's "…aṭṭhakathā", a
// subcommentary's "…ṭīkā" (with its part, "Sāratthadīpanī-ṭīkā-1"); else the branch right above it.
// Used by the scan panel's label and by the APA references of the Bᵉ scans (edition-scan.js).

let tree = null;   // the tree (public/json/full-tree.json), fetched once

const BOOK = /(පාළි|අට්ඨකථා|ටීකා)(-\d+)?$/;

export function bookOf(fileId) {
    tree = tree || fetch('./json/full-tree.json').then(r => r.ok ? r.json() : []).catch(() => []);
    return tree.then(root => {
        const find = (nodes, above) => {
            for (const node of nodes) {
                const kind = ['m', 'a', 't', 'ta', 'e'].find(k => node[`f${k}`] === fileId);
                if (kind) return above.map(branch => branch[kind]).filter(Boolean);
                const found = node.c && find(node.c, above.concat(node));
                if (found) return found;
            }
            return null;
        };
        const names = find(root, []) || [];
        return [...names].reverse().find(name => BOOK.test(name)) || names[names.length - 1] || '';
    });
}
