# Phase 3 - English-only UI, Six Scripts, No Converter

Date: 2026-10-26 (America/Santiago)

## Scope

English-only interface, six visible Pali scripts, and removal of the Pali script converter. Tabbed view remains available, together with single and columns views.

## Removed

- `Language`, `uiLanguageList`, `LangHelper` and the translation loader.
- UI language selector and GPS locale detection.
- `public/translations/` and the six non-English help files.
- Script converter page (`misc/convert/`), its Vite entry and its menu item.
- Flags for removed scripts and UI languages.
- Fonts and `@font-face` rules for Bengali, Gurmukhi, Tai Tham, Gujarati, Telugu, Kannada, Malayalam, Brahmi, Tibetan, Lao and Cyrillic.
- `PT`/`UT` rules for removed scripts and UI languages.

## Kept

- Six visible scripts: Sinhala (`si`), Roman (`ro`), Devanagari (`hi`), Thai (`th`), Myanmar (`my`), Khmer (`km`).
- The conversion engine and its data for all scripts; the UI only exposes the six.
- `help-en.html`; the help loader now always uses it.
- Tabbed, single and columns views.
- The scholarly layer, FTS, direct links and settings.

## Build

| Check | Result |
|---|---|
| `npm run build` | PASS, 5.86 s |
| `dist/index.html` | 11.70 kB (Phase 2: 12.22 kB) |
| Modern main bundle | 61.95 kB (Phase 2 main + util: 65.36 kB) |
| Legacy main bundle | 77.27 kB (Phase 2 main-legacy + util-legacy: 86.37 kB) |
| `dist/` | 258 MB (Phase 2: 263 MB) |
| `go build` | unchanged; no server files touched |

The build now has a single entry point. `util` is folded into `main`, so the comparison uses the sum of the Phase 2 chunks.

## Settings verification

Executed with Node and a stubbed `localStorage`:

- visible scripts: `si,hi,ro,th,my,km`;
- old `paliScript: "lo"` migrates to `ro`;
- old `searchType: "dict"` migrates to `fts`;
- `uiLanguage` is removed;
- old `tabViewFormat: "tabbed"` is preserved.

## Output checks

- `dist/misc/` is gone.
- Only `help-en.html` is present.
- `dist/translations/` is absent.
- No removed flags remain in `dist/images/`.
- No removed script fonts remain in `dist/fonts/`.
- No `ui-lang-select`, `misc/convert` or translation references in `dist/index.html`.

## Notes

- `help-en.html` still contains dictionary, bookmark, offline-software and converter sections. It is rewritten in Phase 5.
- The page description still mentions dictionaries. It is updated in Phase 4/5.
- Unused base fonts (`NotoSans*`, `itmsu*`) remain; Phase 6 can prune them.
- `pali-script.js` still contains data for all scripts. The UI list and the settings migration restrict the product to six.
- `misc/dhammachakka/` remains but is not part of the build. Phase 6 decides whether to delete it.

## Phase 3 checklist

- [x] UI language selector and translation system removed.
- [x] GPS locale detection removed.
- [x] Non-English help files and translation files removed.
- [x] Help loader fixed to `help-en.html`.
- [x] Six visible scripts and migration for old values.
- [x] Converter page, Vite entry and menu item removed.
- [x] Removed script flags and fonts pruned.
- [x] Tabbed view preserved.
- [x] Frontend build passes.
- [x] Settings migration verified.
