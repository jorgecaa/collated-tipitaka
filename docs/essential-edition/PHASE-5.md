# Phase 5 - Settings, Help and CSS

Date: 2026-10-26 (America/Santiago)

## Scope

Six settings, a help page for the scholarly edition, and removal of the offline-software block and its menu entries. Tabbed view remains available.

## Removed

- Offline-software settings block and its help button.
- Offline Software and Facebook menu items; the menu now contains About and Help only.
- Help sections for UI language, dictionaries, bookmarks, offline software, the converter and "Ways to Help".
- Dictionary/analysis/breakups CSS block in `search.css` (143 lines).
- `download-software-list`, save-icon and `jdialog` CSS rules in `common-styles.css` (39 lines).
- Old `bookmarks` data from `localStorage` and the obsolete `bookmarks-filter` setting.

## Kept

- Exactly six settings: Pali script, theme, multi-file view, text size, footnotes and page tags.
- Tabbed, single and columns views.
- Apparatus, notes, page tags, scans, M/A/T, FTS, direct links and the six scripts.
- Help for apparatus and scans, with anchors that match the remaining help buttons.

## Help rewrite

`public/help-en.html` now covers:

- settings, title bar and navigation;
- reading, sections, M/A/T and multi-file views;
- notes, page tags and abbreviations;
- critical apparatus and Myanmar edition scans;
- title search and full-text search with all five options and the filter;
- the six Pali scripts;
- direct links;
- about, licence and attribution.

It no longer mentions dictionaries, bookmarks, UI languages, offline software or the converter.

## Build

| Check | Result |
|---|---|
| `npm run build` | PASS, 4.83 s |
| `dist/index.html` | 9.68 kB (Phase 4: 11.04 kB) |
| Modern main bundle | 61.68 kB (Phase 4: 61.67 kB) |
| Legacy main bundle | 76.96 kB (Phase 4: 76.95 kB) |
| `dist/` | 258 MB |
| `go build` | unchanged; no server files touched |

## Output checks

- Settings area: 6 headings; menu: About and Help.
- Help page: 114 lines, no removed-feature strings.
- Help anchors: all 10 anchors used by the page match; apparatus and scans add two more.
- No dead CSS for dictionaries, bookmarks, analysis, `jdialog` or offline software. The only `.fa-bookmark` rule is part of the FontAwesome library.
- Direct static probe is no longer needed; the build and file checks cover the removed markup.

## Settings migration

Verified with Node and a stubbed `localStorage`:

- visible scripts: `si,hi,ro,th,my,km`;
- `paliScript: "lo"` -> `ro`;
- `searchType: "dict"` -> `fts`;
- `uiLanguage`, `dictList`, `analysisStyle` and `bookmarks-filter` removed;
- old `bookmarks` data removed;
- `tabViewFormat: "tabbed"` preserved.

## Notes

- Offline-software images remain in `public/images/` and `dist/images/`; Phase 6 prunes them.
- Unused base fonts, `misc/dhammachakka/`, `README.md` and `CLAUDE.md` remain for Phase 6.
- The help page is now the scholarly reference; future apparatus coverage should extend it.

## Phase 5 checklist

- [x] Six settings only.
- [x] Offline-software block and help button removed.
- [x] Menu reduced to About and Help.
- [x] Help rewritten for the scholarly edition.
- [x] Help anchors audited.
- [x] Dead CSS pruned.
- [x] Old bookmark data and settings removed.
- [x] Frontend build passes.
- [x] Settings migration verified.
