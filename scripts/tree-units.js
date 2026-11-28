"use strict";

// The headings of a file that the tree shows: down to the independent units (the suttas), not the
// parts of a unit. In the texts the title of a unit is numbered (`sub:2:Sabbāsavasuttaṃ`, or the
// file's own title, `cha:3:Ambaṭṭhasuttaṃ`) and the titles of its parts are not
// (`sub:Dassanā pahātabbāsavā`): an unnumbered title is left out when it comes after a numbered
// one of the same or a higher level, with no title of a higher level between them. A file whose
// headings are all parts of its own title (a Dīgha sutta) is a leaf of the tree.
// Only in the Sutta Piṭaka, its aṭṭhakathā and its ṭīkā (files a… to o…, see fileNameFilter in
// search-common.js); the other texts keep all their headings.
// Shared by the reader (scripts/pitaka-tree.js) and the build (tools/title-index/summary.mjs).

const LEVELS = { cha: 3, tit: 2, sub: 1 };
const UNIT_FILES = /^[a-o]/;

// entries: the heading entries of fileId in the order of the text (title index entries,
// [id, name, type, parents, file, line]), among them its own title (its first chapter); lines: its text lines.
// Returns the entries the tree shows, without the file's own title.
export function treeHeadings(fileId, entries, lines) {
    const at = entries.findIndex(entry => entry[2] == 'cha'); // the file's own title: its first chapter
    if (at < 0) return entries;
    const title = entries[at], headings = entries.filter((_, i) => i != at);
    if (!UNIT_FILES.test(fileId)) return headings;
    const numbered = entry => {
        const parts = (lines[entry[5] - 1] || '').split(':');
        return parts.length > 2 && parts[1] != '';
    };
    let unit = numbered(title) ? LEVELS[title[2]] : 0; // the level of the unit being read, 0 if none
    return headings.filter(entry => {
        const level = LEVELS[entry[2]];
        if (unit && level > unit) unit = 0; // a title of a higher level ends the unit
        if (numbered(entry)) { unit = level; return true; }
        return !unit;
    });
}
