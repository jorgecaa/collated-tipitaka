# Phase 0 - Baseline

Date: 2026-10-26 (America/Santiago)

## Repository

- Remote: `https://github.com/jorgecaa/tipitaka-ng.git`
- Baseline branch: `main`
- Baseline commit: `3f47991a` - "Show the apparatus entry in a popup when hovering an underlined word"
- Working branch: `essential-edition`
- Baseline tag: `pre-essential`

## Environment

| Tool | Version |
|---|---|
| Node | v22.22.2 |
| npm | 10.9.7 |
| Go | go1.26.7 linux/amd64 |
| GCC | 16.2.1 |

## Build baseline

- `npm run build`: **PASS** (6.81 s). Warnings are pre-existing: non-module scripts in `index.html`, CSS URLs with query strings resolved at runtime, and an old `caniuse-lite` database.
- `go build -o tipitaka_server_baseline .`: **PASS**. Only `go-sqlite3` C warnings.
- Server binary: 16 MB.
- `dist/`: 263 MB.

## Endpoint baseline

| Endpoint | Result |
|---|---|
| `GET /` | 200, title `Chattha Sangayana Tipitaka` |
| `GET /help-en.html` | 200 |
| `GET /misc/convert/index.html` | 200 |
| `GET /json/manifest.json` | 200 |
| `GET /scan-ref?file=1a1&m=.1` | 200, page 1, folder `01-vin-parajika`, last page 406, missing pages 382 and 392 |
| `GET /scans/01-vin-parajika/0001.png` | 200, `image/png`, 39,320 bytes |
| `POST /tipitaka-query/` (FTS) | 500, `no such table: tokens` |

The FTS failure is expected in this checkout: `server-data/db/dict-all.db` is not present. The server route is alive; only the search index is missing.

## Sizes

| Path | Size |
|---|---|
| `dist/` | 263 MB |
| `public/text/` | 230 MB |
| `public/apparatus/` | 13 MB |
| `scans/` | 787 MB (Git LFS) |
| `server-data/` | 212 MB |
| `server-data/dicts/` | 185 MB |
| `server-data/db/` | 28 MB (`breakups.db`) |
| `.git/` | 877 MB |

## Tracked files

| Group | Files |
|---|---|
| Total | 21,798 |
| Texts | 2,662 |
| Apparatus | 263 |
| Scans | 18,686 |
| Dictionaries | 23 |

## Removal inventory

Counts from `scripts/`, `server/`, `index.html` and the help files, excluding `node_modules`, `dist`, `.git` and minified vendor files.

| Identifier | Files | Matches |
|---|---|---|
| `dictClient` | 4 | 13 |
| `paliAnalysis` | 2 | 4 |
| `DictionaryQuery` | 2 | 5 |
| `dict-client` | 2 | 2 |
| `bookmarks` | 13 | 56 |
| `LangHelper` | 3 | 8 |
| `uiLanguage` | 2 | 17 |
| `dictList` | 3 | 8 |
| `analysisStyle` | 2 | 5 |
| `tabbed` | 1 | 1 |
| `sql-query` | 1 | 1 |
| `manifest` | 1 | 2 |
| `window.Android` | 3 | 7 |
| `ipinfo` | 1 | 1 |

## Baseline limitations

- FTS cannot be exercised locally until `server-data/db/dict-all.db` is provided.
- Scan images are Git LFS; `scans/` must not be pruned.
- There is no automated test suite and no linter. Verification is the manual smoke checklist.
- `tipitaka-collated` is an untracked local symlink and is intentionally not committed.
- `server/tipitaka_server_baseline` was a temporary build artifact and has been removed.

## Phase 0 checklist

- [x] Baseline tag `pre-essential` created on `main`.
- [x] Working branch `essential-edition` created.
- [x] Frontend build verified.
- [x] Server build verified.
- [x] Endpoint baseline recorded.
- [x] Sizes and tracked-file counts recorded.
- [x] Removal inventory recorded.
- [x] Smoke checklist created.
- [x] Six visible scripts fixed: `si`, `ro`, `hi`, `th`, `my`, `km`.
