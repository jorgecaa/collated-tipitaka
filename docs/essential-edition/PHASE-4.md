# Phase 4 - Remove App Packaging, PWA, Analytics and SQL Endpoint

Date: 2026-10-26 (America/Santiago)

## Removed

- PWA manifest link, mobile-app meta tags and Google Analytics from the page head.
- `public/json/manifest.json` and `.well-known/assetlinks.json`.
- Android branches in the backend adapter, the scan panel and the theme status bar.
- `POST /sql-query`, `HandleSQLQuery`, the SQL payload type and the `text.db` attach logic.
- The `text.db` argument to `backend.Init`.
- `open`, `-no-open`, `-bjt-path` and browser auto-open from the server.
- `server/middleware/`, `server/build-all.sh`, `server/create-zips.sh`, `server/server` and `tipitaka-app-old.js`.
- Legacy JS dependencies (`colors`, `open`, `restify`, `sqlite3`).
- `open-golang` from the Go module.

## Kept

- `POST /tipitaka-query/` for FTS.
- `/scan-ref` and `/scans`.
- Static serving with compression, security headers and SPA fallback.
- The systemd service, without `-no-open`.
- Tabbed, single and columns views, the scholarly layer and the six scripts.

## Build

| Check | Result |
|---|---|
| `npm run build` | PASS, 5.67 s |
| `dist/index.html` | 11.04 kB (Phase 3: 11.70 kB) |
| Modern main bundle | 61.67 kB (Phase 3: 61.95 kB) |
| Legacy main bundle | 76.95 kB (Phase 3: 77.27 kB) |
| `dist/` | 258 MB |
| `go build` | PASS |
| `gofmt` | clean |

`package-lock.json` was regenerated: 2,787 lines removed. `go mod tidy` removed `open-golang`; its checksums are gone from `go.sum`.

## Server checks

| Check | Result |
|---|---|
| `GET /` | 200 |
| `GET /help-en.html` | 200 |
| `GET /scan-ref?file=1a1&m=.1` | 200 |
| `GET /scans/01-vin-parajika/0001.png` | 200, `image/png` |
| `POST /sql-query` | 405, no handler |
| `POST /tipitaka-query/` with `type: "dict"` | 400, `Unknown query type` |
| `GET /json/manifest.json` | 200 with the SPA fallback (`text/html`) |

The SQL endpoint is gone; Fiber returns 405 because there is no POST route for that path. The SPA fallback answers old static paths with `index.html`; the removed links no longer point there.

## Notes

- The offline-software menu, its images and the old help sections remain until Phase 5.
- `misc/dhammachakka/` remains but is not part of the build; Phase 6 decides whether to delete it.
- Unused base fonts remain; Phase 6 can prune them.
- `README.md` and `CLAUDE.md` still describe the app packaging and dictionaries; Phase 6 updates them.

## Phase 4 checklist

- [x] PWA manifest, asset links and mobile meta removed.
- [x] Google Analytics removed.
- [x] Android branches and status bar code removed.
- [x] `/sql-query`, its handler and `text.db` attach removed.
- [x] Server flags simplified; browser auto-open removed.
- [x] Middleware, build scripts, old binary and legacy server removed.
- [x] Legacy JS dependencies and `open-golang` removed.
- [x] Systemd unit updated.
- [x] Frontend and server builds pass.
- [x] Static app, help, scan reference and scan images still work.
