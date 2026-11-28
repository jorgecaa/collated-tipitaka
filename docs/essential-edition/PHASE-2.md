# Phase 2 - Remove Bookmarks

Date: 2026-10-26 (America/Santiago)

## Scope

Bookmarks only. The tabbed view is intentionally kept, together with the single and columns views.

## Removed

- `Bookmarks` class and its `bookmarks` export.
- Star icons in title search results and text titles.
- Bookmarks pane, menu item, counter and bookmark strings.
- Bookmarks pane from the view manager.
- Bookmark initialization and script refresh in the application startup.

## Kept

- `PitakaTabs` and the three view modes: single, tabbed and columns.
- The `tabbed` option in the multi-file setting.
- Existing tab/column open, switch and close behaviour.

## Build

| Check | Result |
|---|---|
| `npm run build` | PASS, 6.04 s |
| `main` bundle | 39.33 kB (Phase 1: 41.47 kB) |
| `util` bundle | 26.03 kB (Phase 1: 26.30 kB) |
| `main-legacy` bundle | 52.69 kB (Phase 1: 55.13 kB) |
| `util-legacy` bundle | 33.68 kB (Phase 1: 33.94 kB) |
| `go build` | unchanged; no server files touched |

## Output checks

- No `bookmarks`, `bookmark`, `save-icon` or `Starred` markup in `dist/index.html`.
- No bookmark strings in the built bundles.
- The tab view selectors are still present in `dist/index.html` (`tab-heads`, `tab-view-select`).

## Notes

- A stale `bookmarks` key may remain in `localStorage`; no code reads it anymore. It can be deleted during the settings migration in Phase 5.
- The bookmarks section in the help pages is still present; help is rewritten in Phase 5.
- Dead bookmark CSS is pruned in Phase 5/6.

## Phase 2 checklist

- [x] Bookmark class, export and star icons removed.
- [x] Bookmarks pane, menu item and counter removed.
- [x] Bookmark strings and view-manager entry removed.
- [x] Startup initialization and script refresh removed.
- [x] Tabbed, single and columns views kept.
- [x] Frontend build passes.
- [x] No bookmark markup or strings in the built output.
- [x] Plan and smoke checklist updated to keep tabs.
