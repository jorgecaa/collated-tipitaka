# Testing with this reader from other projects

For Claude Code sessions working in another repository (foureditions, for example) that
want to see their output in the reader, or read what the reader shows. Everything here is
read-only for this repository: look, do not write.

## What is running

Two user services of this machine start on their own and stay up:

| Service | Address | Serves |
|---|---|---|
| `tipitaka-app-dev` | <http://localhost:5155> | Vite dev server: the working copy as it is on disk, no build step |
| `tipitaka-app-server` | `127.0.0.1:8402` | Go server: scans and full-text search (5155 proxies to it); also an older build in `dist/` |

Always use **5155**. Port 8402 shows `dist/`, which is only updated by `npm run build`.

Check them with `systemctl --user status tipitaka-app-dev tipitaka-app-server`; their logs
with `journalctl --user -u tipitaka-app-dev -f`.

Full-text search does not work on this machine: the index (`server-data/db/dict-all.db`) is
not present. Scans and everything else do.

## Opening a text

A direct link opens a text at a line:

    http://localhost:5155/?a=<fileId>-<line>

`fileId` is the name of the file in `public/text/` (`aa1` is the start of DN 1); `line` is
the 1-based line of that file. Example: `http://localhost:5155/?a=aa1-7`.

The collated books map to file prefixes in `BOOKS` of `tools/collation-import/build.mjs`
(`s0101m` → `aa`, `s0201m` → `ba`, …; the Apadāna and the Jātaka come in two XML files each,
which share the prefix of their app book). The tree and titles of every file are in
`public/json/full-tree.json`.

## Collated XML: edit and see

The critical apparatus comes from the collated XML of foureditions
(`tipitaka-collated/` here is a link to `../foureditions/outputs/tipitaka-collated/`) and its
readings file (`../foureditions/research/informes/notas-del-xml.json`).

The importer accepts compact notes with readings from that JSON, and structured notes
with complete readings in `<app>/<rdg>`. XML readings take precedence when both exist.
Both formats keep the `agree3`/`agree2` filter (`proved` for older exports).
Run the importer regression tests with `node tests/collation-import.test.mjs`.

While 5155 is running, saving one of those files is enough:

1. The dev server rebuilds the apparatus of that book (about 1.5 s; all 53 books when the
   readings file changes) into `public/apparatus/`.
2. The open texts redraw the lines whose entries changed, without a reload.

The log line `apparatus rebuilt: s0101m (1577 ms)` confirms it; a failure is logged there
too, not on the page. The Vinaya, the four nikāyas, the Khuddaka Nikāya and the Abhidhamma are
imported (`BOOKS`); a save of any XML of a book that comes in several (the Apadāna, the Jātaka,
the Yamaka, the Paṭṭhāna) rebuilds the whole book.

Each save rewrites `public/apparatus/` of this repository, so `git status` here shows it
modified. Do not commit it from another project: that is this repository's decision.

## Reading the page (Claude in Chrome)

| What | Where in the page |
|---|---|
| A line of the text | `div[line-ind=N]`, its text in `.line-text` |
| A word | `w` (Pali in the display script, Sinhala in the files) |
| A word with an apparatus entry | `w.collated`; its entries in `$(w).data('apparatus')` as `[n, text, lemma, readings, pages]` |
| The entry shown in the text | `n.collation` |
| The popup on hover | `#apparatus-popup` |

The interface language and Pali script come from the language menu (English shows Roman).
The Chrome of this machine also has the Digital Pāḷi Dictionary extension: its side panel
text appears in `get_page_text` and is not part of the reader.

## What not to do

- Do not edit, build or commit in this repository; propose it to the user instead.
- Do not run `npm run build` (it rewrites `dist/`) nor stop or restart the two services
  without asking the user.
- Do not touch `public/text/`, `public/apparatus/` by hand, `scans/` or `server-data/`.
