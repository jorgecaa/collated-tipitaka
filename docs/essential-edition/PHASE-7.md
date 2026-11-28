# Phase 7 - Verification and Release

Date: 2026-10-27 (America/Santiago)

The tabbed view is kept (decision confirmed by the project owner), together with the single and columns views.

## Environment

- Builds and the test server ran outside the repository (frontend built with `vite build --outDir` into a temporary folder; `go build -o` into the same folder; `scans/` linked read-only). The working tree was not modified by the checks.
- The smoke matrix ran in headless Chrome 156 driven through the DevTools protocol.
- **The FTS index (`server-data/db/dict-all.db`) is not available on this machine.** Every FTS case that needs results was not run (see below).

## Builds

| Check | Result |
|---|---|
| `npm run build` | PASS (modern main bundle 61.68 kB) |
| `go build` | PASS |
| `dist/` size | 258 MB (230 MB of it is `public/text/`) |
| `server-data/` | only an empty `db/` folder; no dictionaries, no `breakups.db` |

## Endpoints

| Request | Result |
|---|---|
| `GET /` | 200, title `Chaṭṭha Saṅgāyana Tipiṭaka` |
| `GET /help-en.html` | 200 |
| `GET /scan-ref?file=1a1&m=.1` | 200, `01-vin-parajika` page 1 |
| `GET /scans/01-vin-parajika/0001.png` | 200, `image/png` |
| `POST /tipitaka-query/` (FTS) | 500 `no such table: tokens` - expected without the index |
| `POST /sql-query` | 405 (no handler) |

The SPA fallback (`app.Get("*")`) answers any unknown GET path with `index.html` and status 200, so removed files such as `json/manifest.json` or `help-si.html` return 200 with HTML instead of 404, and a missing scan PNG does too. This behaviour already existed at `pre-essential`.

## Smoke matrix

| Area | Result |
|---|---|
| Tree | PASS - four collections, 2,662 file ids, branch and leaf open |
| Sections | PASS - open and close |
| M/A/T | PASS - A, T and TA buttons open the matching files |
| Single / tabbed / columns | PASS - open, switch, close; single keeps one file |
| Notes | PASS - none, click, inline; note dialog |
| Abbreviations | PASS - `ka·` opens "Cambodian Edition" |
| Page tags | PASS - none, `¶`, short, full; dialog shows edition, book and page |
| Apparatus | PASS - popup shows lemma, entry, reading, edition and M/V/P/T pages; hides on leave |
| Scans | PASS - toggle, follows the reading, previous/next, zoom in/out, close, page dividers, missing page 382 message |
| Scans: M page tag click | **FAIL with the panel closed** - see below |
| Scripts | PASS - six scripts; tree, title results and text re-render |
| Title search | PASS - results, `%` wildcard, collection filter, result opens the exact line |
| Title search `_` wildcard | PASS with Sinhala input; with Roman input `brahmajā_a` returned no results (one case) |
| FTS | NOT RUN - no index; options, filter (10 collections) and option toggles render |
| Direct link | PASS - `?a=1a5-558-ro` opens the file, expands the section and highlights the line |
| Share icon | link built correctly; clipboard copy not exercised in headless mode |
| Settings | PASS - six settings; theme, size, notes, page tags, view and script persist after reload |
| Settings migration | PASS - `searchType: dict` → `fts`, script `be` → `ro`, `uiLanguage`, `dictList`, `analysisStyle`, `bookmarks-filter` and `bookmarks` removed, `tabbed` kept |
| Help / About | PASS - help in English, sections for apparatus and scans, context help buttons resolve, About shows CC BY-SA and VRI |
| Removed features | PASS - no dictionary, bookmark, language, converter, offline, Facebook, manifest, analytics or GPS markup |
| Console | no 404s; the only errors are the FTS 500s caused by the missing index |

### Defect: M page tag with the scan panel closed

Clicking a Myanmar page tag while the scan panel is closed opens the panel at another page: in `1a5`, `.380` and `.381` both opened page 379 (three repetitions). With the panel already open the same clicks open pages 380 and 381. `openAtMark`, `setVisible` and `showMark` in `scripts/scan-panel.js` are unchanged since `pre-essential`; the old build was not tested for this case. Not fixed in this phase.

## Data

| Item | Count |
|---|---|
| `public/text/` | 2,662 files |
| `public/apparatus/` | 263 files |
| `scans/` | 40 volumes (749 MB) |
| FTS index | not in this checkout; must be present in production |

## Rollback

The `pre-essential` tree was exported with `git archive`, built (frontend and server) and started with `-no-open`. It serves the previous application: 18 scripts, dictionary search, Starred, Offline Software, converter and Facebook menu items, `/sql-query` present (500 without `text.db`). Rollback to the tag works.

Note for deployment: `index.html` is served with `max-age=3600`; a browser kept the previous `index.html` from cache after the switch until the URL changed.

## Not done in this phase

- FTS cases with results (two terms, wildcards, exact word, exact phrase, match order, distance, sort, filter, word list, hit highlighting).
- Production deployment and the production backup of the FTS index.
- Clipboard copy of the direct link.

## Addendum: FTS against the upstream index (2026-10-27)

Run after the fixes of PR #2 were merged. No index of our own exists yet: the one used is `server-data/db/dict-all.db` from the upstream `pnfo/tipitaka.app` v2.0 release (`tipitaka_app_windows_intel.zip`, 2026-02-19; 958,119 tokens, all 2,662 files). It is not a production index. The server ran outside the repository, as above.

### The index does not match the current texts

Every offset of the index (about 9.7 million) was compared with the word at that position in the texts, split into words as `HitHighlighter.markOffsets` does:

| Texts compared | Offsets pointing to another word | Files affected |
|---|---|---|
| Current texts | 150,518 (1.6%) | 131 |
| Texts before the VRI-corrections update (`99dcfaec^`) | 61 | 16 |

The index was built from the texts before the 2026-10-10 update. 117 of the 131 files are among the 257 files that update changed; the other 14 have the same errors as before it. In those 117 files, opening a result can highlight another word (most affected: Jātaka aṭṭhakathā nipātas 22, 2 and 21, Verañjakaṇḍa and Mahākhandhaka aṭṭhakathā), and the corrected words are indexed in their old form. The index has to be rebuilt from the final texts; this waits for the collated edition. The indexer is not in this repository.

### Old server (`essential-edition`) vs current server (`main`)

40 inputs (Roman, Sinhala, Devanagari and Thai; single words, phrases, `%` and `_` wildcards) × Sort By Book on/off × Exact Word on/off = 160 queries, each series run twice, with the terms each client version sends. Exact Phrase on, no filter; Match Order, Word Distance and the filter were not varied.

| Check | Result |
|---|---|
| Same response on both runs | new 160 of 160; old 51 of 160 |
| Matches | 71 identical, 42 grow; in 47 the old server returned words the new one does not, all in lists at the 100-match cap and all tied at or below the cut frequency |
| Frequencies and file sets of common matches | identical |
| Sort By Book on | files in tree order in every match |
| Sort By Book off | files by hits, most first, in every match |
| Roman `_` wildcards | `bhikkhav_` → bhikkhave, bhikkhavo; `brahmaj_la` → brahmajāla; `mah_vagga` → mahāvagga; `maj_ima` → majjhima; `catt_ri` → cattāri (all 0 before). Documented limits seen: `s_la` also finds sakala; `bhikkh_ve` finds bhikkhuve only; `ariy_sacc_ni` finds nothing |
| Time, queries without a Roman letter next to a wildcard | median 102 ms, old and new |
| Time, queries with one | median 86 → 206 ms, slowest 170 → 362 ms (this machine) |

Not covered: hit highlighting in the browser (the offset check above repeats the reader's tokenizer in Node), the FTS cases of the smoke matrix in the UI, and any production index.

## Phase 7 checklist

- [x] Frontend and server builds pass.
- [x] Smoke matrix run (FTS result cases excluded: no index).
- [x] Removed identifiers checked; no console 404s.
- [x] Endpoints: scan reference and scan images 200, SQL endpoint 405; FTS reaches the handler.
- [x] Data counts: 2,662 texts, 263 apparatus files, 40 scan volumes.
- [x] Rollback to `pre-essential` tested.
- [x] Tag `essential-edition` and PR.
- [ ] FTS verified against the index. Partly: server results verified against the upstream index (see the addendum); the index is stale against the current texts and the UI cases were not run.
- [ ] Deployment.
