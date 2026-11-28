# Phase 1 - Remove Dictionaries

Date: 2026-10-26 (America/Santiago)

## Removed

- Frontend dictionary client and word-analysis window.
- Dictionary pane, dictionary search mode, dictionary selection and dictionary settings.
- Word-click analysis, `DictionaryQuery` and the `pali-analysis` token class.
- Dictionary-only helpers: `GroupedCheckOptions`, `JDialog` and `JHoverDialog`.
- Server dictionary package and the `dict` branch in the query handler.
- 23 dictionary databases (185 MB).
- `server-data/db/breakups.db` (28 MB).

## Kept

- FTS index and FTS query path.
- Full corpus, apparatus, scans, notes, page tags, M/A/T and columns.
- Title search, script conversion, direct links and scholarly settings.

## Migration

`AppSettings.loadFromStorage` now:

- replaces an old `searchType: "dict"` (or any unknown mode) with FTS;
- removes the obsolete `dictList` and `analysisStyle` keys.

The only remaining dictionary references in the source are those migration lines in `scripts/settings.js`.

## Build

| Check | Result |
|---|---|
| `npm run build` | PASS, 6.17 s |
| `main` bundle | 41.47 kB (baseline 49.63 kB) |
| `util` bundle | 26.30 kB (baseline 28.43 kB) |
| `main-legacy` bundle | 55.13 kB (baseline 65.05 kB) |
| `util-legacy` bundle | 33.94 kB (baseline 37.66 kB) |
| `go build` | PASS |

## Endpoint checks

| Check | Result |
|---|---|
| `GET /` | 200 |
| Dictionary markup in `dist/index.html` | absent |
| `GET /scan-ref?file=1a1&m=.1` | 200 |
| `GET /scans/01-vin-parajika/0001.png` | 200, `image/png` |
| `POST /tipitaka-query/` with `type: "dict"` | 400, `Unknown query type` |
| `POST /tipitaka-query/` with invalid JSON | 400 |

FTS was not exercised because `server-data/db/dict-all.db` is absent in this checkout. An empty file created by the Phase 0 FTS probe was removed.

## Data

- `server-data/dicts/` is gone.
- `server-data/db/breakups.db` is gone.
- `server-data/` is now empty in this checkout; production must keep the FTS index.
- 27 tracked files removed, 8 modified.

## Phase 1 checklist

- [x] Dictionary client and analysis window removed.
- [x] Dictionary UI, search mode and settings removed.
- [x] Dictionary backend package and handler branch removed.
- [x] Dictionary databases and breakups removed.
- [x] Old `searchType: "dict"` migrated to FTS.
- [x] Frontend build passes.
- [x] Server build passes.
- [x] Dictionary query rejected by the server.
- [x] Static app, scan reference and scan images still work.
- [ ] FTS verified with the real index (pending: index not available in this checkout).
