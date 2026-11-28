"use strict";

// The words of a text as the search counts them. The search index (tools/search-index/build.mjs)
// and the highlight of a search hit (HitHighlighter.markOffsets in note-tag.js) both use this, so
// that the word offsets the server answers are the ones the highlight finds. Changing it changes
// the offsets: the index must be rebuilt.

// removed before splitting: the notes (<n>…</n>), the dandas and the abbreviation sign,
// punctuation, digits and ASCII letters (the line prefixes and the page tags)
export const tokenizerFilterRegex =
    /<n>.+?<\/n>|[।॥॰]|[A-Za-z0-9\.\?\,!;'"‘’“”–<>=\:\\\/\[\]\+\(\)]/g;
// the words are split at spaces, line breaks, hyphens, ellipses and § (used inside notes)
export const tokenizerSplitRegex = /[-…§\s\r\n]+/g;

// the words of a whole text file, at their offsets (an offset may hold an empty word: at the start
// or the end of the file)
export function searchTokens(text) {
    return text.replace(tokenizerFilterRegex, '').replace(tokenizerSplitRegex, ' ').split(' ');
}
