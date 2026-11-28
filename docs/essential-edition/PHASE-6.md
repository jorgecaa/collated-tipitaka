# Phase 6 - Data, Assets and Documentation

Date: 2026-10-26 (America/Santiago)

## Removed assets

- 8 unused images: Android, app-store, chakra, Linux, macOS (two), Windows.
- 8 unused fonts: `itmsu` (two), `NotoSans` (two), `NotoSansDevanagari` (two), `NotoSansSinhala` (two).
- `misc/dhammachakka/` (three files); the tool was not part of the build.
- The local ignored `server/bin/tipitaka_server` build artifact.

## Configuration and documentation

- `.gitignore`: removed obsolete `Android`, `sign-notorize.sh` and `dist-desktop` entries; kept `server/bin`, `server/server`, the FTS index, scans LFS rules and the local collated-edition symlink.
- `.gitattributes`: removed the stale `static/db/dict-all.db` LFS rule; scans remain the only LFS pattern.
- `README.md` rewritten for the essential edition: no dictionaries, no desktop/Android packaging, no converter; build, data and deployment instructions updated.
- `CLAUDE.md` rewritten: FTS-only backend, scans and apparatus architecture, no dictionaries, no SQL endpoint, no Android bridge, no `text.db`/middleware.
- Page title updated to `Chaṭṭha Saṅgāyana Tipiṭaka`; the description already describes the collated-edition reader.

## Data

- `server-data/` is empty in this checkout: no dictionaries and no `breakups.db`.
- The FTS code path is intact in `server/fts`, but its index is not in the repository.
- `scans/` (40 volumes), `public/text/` (2,662 files) and `public/apparatus/` (263 files) were not touched.

## Sizes

| Path | Phase 0 | Now |
|---|---|---|
| `dist/` | 263 MB | 256 MB |
| `public/fonts/` | 12 MB | 4.0 MB |
| `public/images/` | 152 KB | 28 KB |
| `misc/` | 368 KB | gone |
| `server-data/` | 212 MB | 0 B (FTS index absent) |
| `.git/` | 877 MB | 870 MB |
| `scans/` | 787 MB | 787 MB |
| `public/text/` | 230 MB | 230 MB |
| `public/apparatus/` | 13 MB | 13 MB |

The Git history still contains the removed dictionaries and breakups, so `.git/` does not shrink proportionally. The production FTS index remains mandatory and is not measured here.

## Build and checks

| Check | Result |
|---|---|
| `npm run build` | PASS, 4.81 s |
| `dist/index.html` | 9.69 kB |
| Modern main bundle | 61.68 kB |
| Legacy main bundle | 76.96 kB |
| `go build` | PASS |
| Text files | 2,662 |
| Apparatus files | 263 |
| Scan volumes | 40 |
| `server-data/` files | none |

## Static probe

- `/`, `/help-en.html`, `/images/lk_flag.png` and the Sinhala font: **200**.
- Removed Windows image, chakra image, `json/manifest.json`, `help-si.html`, `translations/si.txt` and `misc/dhammachakka/index.html`: **404**.

## Notes

- The scan images remain Git LFS and are not fetched by default; production must have them.
- The apparatus still covers only the four nikāyas; completing it is the remaining scholarly priority.
- `scans/__pycache__/` and other ignored local files are outside the repository and are not part of the deployable tree.

## Phase 6 checklist

- [x] Unused images, fonts and the Dhammachakka tool removed.
- [x] `.gitignore` and `.gitattributes` reviewed.
- [x] `README.md` and `CLAUDE.md` updated.
- [x] Title and description aligned with the essential edition.
- [x] Data counts verified: 2,662 texts, 263 apparatus files, 40 scan volumes.
- [x] No dictionaries or breakups remain; FTS code path intact.
- [x] Frontend and server builds pass.
- [x] Static probe passes.
- [x] Before/after sizes recorded.
