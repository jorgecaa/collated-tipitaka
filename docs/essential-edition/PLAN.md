# Essential Edition Plan

## Goal

Reduce tipitaka.app to a collated-edition reader:

- complete CST corpus and tree;
- reader with notes, page breaks, critical apparatus, scans, M/A/T navigation, tabbed and columns views;
- six Pali scripts (Sinhala, Roman, Devanagari, Thai, Myanmar, Khmer);
- title search and full-text search with its five options and the book filter;
- direct links;
- scholarly settings, help, about and licence.

Dictionaries are not part of the essential edition. Neither are bookmarks, UI translations, the script converter, desktop/Android packaging, the PWA manifest, analytics, GPS lookup or the generic SQL endpoint.

## Scope

### Keep

- `public/text/` (2,662 texts, four collections)
- `public/apparatus/` (263 files, four nikayas)
- `scans/` (40 volumes of the Sixth Council edition, Git LFS)
- `public/json/full-tree.json` and `public/json/title-search-index.json`
- the FTS index (in production at `server-data/db/dict-all.db`)
- `server/scans/`, `server/fts/`, `tools/`
- notes, page tags, abbreviations, M/A/T, tabbed and columns views, direct links
- six scripts
- title search and FTS with: sort by book, exact word, exact phrase, match order, word distance, book filter
- settings: script, theme, multi-file view, text size, footnote format, page tag format
- help, about, licence

### Remove

- all 23 dictionaries, dictionary search, word analysis, breakups and dictionary databases
- bookmarks
- UI languages (English only)
- script converter
- offline software menu and settings block
- desktop and Android packaging, PWA manifest, Android asset links
- Google Analytics, GPS lookup, `/sql-query`
- old server, unused middleware, unused modules and assets

### Do not touch

- `public/text/`, `public/apparatus/`, `scans/`
- the FTS index; `dict-all.db` is the search index, not a dictionary
- the import/generation tools used to build the apparatus and the scans

## Phases

### Phase 0 - Baseline and safety net

- branch `essential-edition`, tag `pre-essential`;
- baseline build, endpoint probe, sizes and counts;
- inventory of identifiers to remove;
- manual smoke checklist;
- fixed list of six visible scripts.

### Phase 1 - Remove dictionaries

- delete dictionary client and word-analysis window;
- remove dictionary panel, settings, search mode, analysis click and `DictionaryQuery`;
- remove `dictClient` from notes and dictionary-only helpers;
- remove `analysisStyle`, `dictList` and `analysisStyleList` settings;
- remove the `dict` branch from the server handler and delete `server/dict/`;
- delete `server-data/dicts/` and `server-data/db/breakups.db`;
- keep the FTS index.

### Phase 2 - Remove bookmarks

- delete the `Bookmarks` class and all star icons;
- remove the bookmarks pane, menu item, counter and strings;
- keep the tabbed and columns views unchanged.

### Phase 3 - English-only UI and remove converter

- remove `Language`, `uiLanguageList`, `LangHelper`, translations and GPS locale detection;
- keep `UT` as an English-only helper;
- load `help-en.html` only; delete the other help files and `public/translations/`;
- filter the script list to six and migrate old script values to `ro`;
- prune unused flags, fonts and `@font-face` rules;
- delete `misc/convert/`, its Vite entry and its menu item.

### Phase 4 - Remove app packaging, PWA, analytics, GPS and SQL endpoint

- remove manifest, mobile-app meta tags and Google Analytics;
- delete `manifest.json` and `.well-known/assetlinks.json`;
- remove Android branches from the backend adapter and scan panel;
- simplify the server: no `open`, `-no-open`, `-bjt-path`, `text.db` or `/sql-query`;
- delete `server/middleware/`, desktop build scripts, old binary and `tipitaka-app-old.js`;
- remove old JS dependencies and `open-golang`; update the systemd unit.

### Phase 5 - Simplify settings, help and CSS

- keep six settings;
- remove language, dictionary, offline software and analysis blocks;
- menu: About and Help only;
- rewrite `help-en.html` for the scholarly layer, without dictionaries/bookmarks/offline/converter;
- add apparatus and scan help sections; audit orphan `sec` anchors;
- prune dead CSS;
- migrate old settings: `dict` search, removed scripts, dictionary and bookmark keys.

### Phase 6 - Prune data, assets and documentation

- confirm dictionaries and breakups are gone and FTS is intact;
- prune fonts, images, styles and rebuild `dist`;
- update `README.md` and `CLAUDE.md`;
- update title and description;
- review `.gitignore` and `.gitattributes`; keep scans LFS and the FTS index;
- record before/after sizes.

### Phase 7 - Verify and release

- frontend and server builds;
- smoke matrix;
- grep for removed identifiers; no console 404s;
- endpoints: FTS, scan reference, scan images, SQL endpoint removed (404/405);
- data counts: 2,662 texts, 263 apparatus files, 40 scan volumes, FTS index;
- commit per phase, tag `essential-edition`, PR;
- deploy `dist`, `server-data` without dictionaries, scans, apparatus and texts; update service;
- test rollback to `pre-essential`.

## Acceptance

- two search modes (titles and full text) and six scripts;
- six settings;
- no dictionaries, bookmarks, UI languages, converter, offline software menu, apps/PWA, analytics, GPS or SQL endpoint;
- notes, page tags, apparatus, scans, M/A/T, tabbed and columns views work;
- title search and FTS (five options plus filter) work;
- direct links work;
- help documents the scholarly layer;
- `npm run build` and `go build` pass;
- smoke matrix passes with no 404s;
- `server-data/dicts/` and `breakups.db` are gone; FTS, corpus, apparatus and scans are intact.

## Data safety

- Work in `essential-edition`; `pre-essential` is the rollback point.
- Use `git rm` only for tracked files that are being removed. Never run `rm -rf` against `public/text/`, `public/apparatus/` or `scans/`.
- Scan PNGs are Git LFS. Do not run `git lfs prune`.
- `dict-all.db` is the FTS index and is not in the repository. Back it up in production before deployment.
- Dictionary databases are tracked in Git and can be restored from history if needed.

## Post-reduction priority

The apparatus currently covers 263 of 2,662 texts. If the scholarly layer is the core of the product, completing it and documenting it is more valuable than any removed convenience feature.
