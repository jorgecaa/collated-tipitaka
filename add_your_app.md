# Add Your App

Answers for **A Collated Tipiṭaka** (https://collated-tipitaka.net), filled in from the repository (README, `LICENSE`, `CLAUDE.md`, in-app Help and FAQ), the code, and the live site.

## The Easy Way

*(This section is the instruction to an AI agent that produced this file; nothing to answer.)*

## How to Send It

*(Instructions for the sender; nothing to answer.)*

## The Basics

### App Name

A Collated Tipiṭaka (shown as BETA on the site).

### One-Line Summary

A free website for reading the whole Chaṭṭha Saṅgāyana Tipiṭaka with a critical apparatus of the national editions, the Sixth Council page scans beside the text, and a DPD grammar card on every word.

### Who Makes It

Jorge Contreras, an individual developer. Location not stated.

### Website

https://collated-tipitaka.net

### Docs or Help Site

In-app **Help** (help-en.html, also help-es.html) and **FAQ** (Menu → FAQ), both linked from the site menu. Developer documentation lives in the repository (`README.md` in nine languages, `CLAUDE.md`, `docs/`).

### Source Code

Yes: https://github.com/jorgecaa/collated-tipitaka (public mirror with fresh history; development happens in a private repository). The original code and editorial contributions are licensed **CC BY-SA 4.0**; third-party texts, editions, scans, dictionaries and fonts keep their own terms (see "Rights and licences" in README.md and the site's About page). The collation software that produces the apparatus (`foureditions`) is not public yet.

### Cost

Free. No payment, ads or in-app purchases anywhere in the app.

### Contact

jorge.contreras.6174 at gmail.com (stated in the FAQ, "How do I contact the project?").

### Bug Reports

A **"Report a problem"** button at the end of the apparatus popup and the grammar card sends a report with the exact place in the text (optionally with the reader's name and email). Reports reach the maintainer by email; otherwise the contact address above.

## Platforms and Install

### Platforms

- [x] Web browser (online): https://collated-tipitaka.net
- [ ] Windows
- [ ] macOS
- [ ] Linux
- [ ] iPhone/iPad
- [ ] Android
- [ ] Browser extension
- [ ] Progressive web app (removed by design; no manifest)
- [ ] Chat bot
- [ ] E-reader
- [ ] Other: the site is responsive, with dedicated desktop and mobile/tablet reader layouts; it can also be self-hosted on any Linux server (see Install Instructions).

### Store Links

- Microsoft Store: —
- Mac App Store: —
- Apple App Store: —
- Google Play: —
- F-Droid: —
- Snap/Flatpak/AUR/Homebrew: —
- Chrome Web Store/Firefox/Edge Add-ons: —
- GitHub releases: —
- Direct download: — (clone the public repository)

### Install Instructions

Self-hosting (Linux; also works locally on macOS/Windows with the same tools):

1. Install Node.js 22 + npm, Go 1.25+ (CGO enabled, a C compiler for `mattn/go-sqlite3`), and Git LFS (only for the scans).
2. `git clone https://github.com/jorgecaa/collated-tipitaka.git && cd collated-tipitaka`
3. `npm install`
4. `npm run build` — writes `dist/`; the first build compresses the whole corpus and takes ~7 minutes longer.
5. `node tools/search-index/build.mjs` — builds the full-text search index (`server-data/db/search.db`, ~25 s).
6. Optional: the Sixth Council scans (~790 MB, Git LFS pointers only in the public repo) — copy `scans/` from an existing install or `git lfs pull --include="scans/**"` where a remote holds the images. Other optional data (DPD databases, translations, national-edition scans) is documented in README.md → "Optional data".
7. `cd server && go run main.go -root-path=../` and open http://localhost:8402.

For development, `npm run dev` runs Vite on port 5155 next to the Go server. The texts, apparatus, tree, notes, interface catalogues, fonts, NCPED and PED are in the repository, so a fresh clone builds and runs.

### Offline Use

No. The reader is served by its Go server, and several features reach out at runtime: the DPD tab falls back to dpdict.net without the local database, and the DoP and CPD tabs are live relays of gandhari.org and cpd.uni-koeln.de. With everything installed locally (search index, DPD databases, scans), search, reading, scans, the grammar card and the DPD tab work without internet.

### Updates

The maintainer builds and deploys to collated-tipitaka.net (frontend build + rsync, Go server rebuilt and restarted on the VPS). Self-hosters update by pulling the public repository and repeating the build steps. The DPD data updates itself (see Getting the Latest DPD).

## About the App

### What Does It Do?

It shows the complete Chaṭṭha Saṅgāyana Tipiṭaka — mūla, aṭṭhakathā, ṭīkā, anuṭīkā and añña (2,662 texts) — with a critical apparatus that collates the national editions (Buddha Jayanti, Pali Text Society, Thai Royal, Cambodian) and the Mahāsaṅgīti against the base text. On the first day a reader opens a sutta from the tree, sees variant readings underlined in the text with a hover popup, can open the matching page of the Myanmar print edition beside the text, and can look up any word.

### Who Is It For?

Primarily readers and students of Pāḷi who want to check the text against the printed editions — translators, scholars, teachers and serious students — but it works as a plain reader for anyone, with a grammar card for every word and optional paragraph translations.

### Main Features

- Full Chaṭṭha Saṅgāyana Tipiṭaka: mūla, aṭṭhakathā, ṭīkā, anuṭīkā and añña (2,662 texts)
- Critical apparatus of the national editions (Cᵉ Buddha Jayanti, Eᵉ PTS, Sᵉ Thai Royal, Kᵉ Cambodian, Mᵉ Mahāsaṅgīti) with underlined readings and a hover popup
- Full-text search over the variant readings of the apparatus, not only the base text
- Myanmar Sixth Council scans in a panel that follows the reading position, down to the place in the page
- Page scans of the PTS, Thai Royal and Cambodian editions for apparatus entries
- Grammar card on every word (DPD-based) and a five-dictionary panel (DPD, PED, MW, DoP, CPD)
- Notes and page tags (VRI, PTS, Thai) in four display formats each
- Full-text search: word/regex modes, letter equivalences (b~v, p~b, long~short, dental~retroflex…), phrase, order, word distance, collection filters
- Commentary links: M/A/T buttons jump between a passage's mūla, aṭṭhakathā and ṭīkā
- Optional paragraph translations (E-Piṭaka, AI-assisted, marked as reference only)
- Single, tabbed and columns reading views; direct links to any text, line and script (`?a=file-line-script`)
- Eight Pāḷi display scripts and nine interface languages

### Texts and Content

- Base text: VRI Chaṭṭha Saṅgāyana (Bᵉ), stored in Sinhala script.
- Apparatus readings: Cᵉ, Eᵉ, Sᵉ, Kᵉ and Mᵉ (Mahāsaṅgīti from SuttaCentral), produced by the project's own collation from the editions' digital texts.
- Images: the Myanmar Sixth Council print edition (40 scanned volumes, cropped to the printed area); PTS page scans; Thai Royal edition pages (rendered from the Siam Rath PDF); Cambodian edition pages (rendered from the born-digital PDFs); BJT pages relayed from pitaka.lk.
- Dictionaries: the Digital Pāḷi Dictionary, PED, Monier-Williams, NCPED (all bundled or on-server), CPD (framed relay) and DoP (framed relay of gandhari.org).
- Translations: E-Piṭaka (AI-assisted, shown under each paragraph with a reference-only notice).

### Languages

Interface: English, Spanish, Bengali, Hindi, Khmer, Lao, Myanmar, Sinhala and Thai (472 interface strings each). Pāḷi display: eight scripts — Sinhala, Roman, Devanagari, Thai, Lao, Myanmar, Khmer and Bengali; the script follows the interface language (the converter supports further Indic scripts internally). The dictionaries are in English (PED, MW, NCPED, DPD); a 2009 Pali–Spanish dictionary can be added by installers.

### Similar Apps

Digital Pali Reader; SuttaCentral; dpdict.net (DPD online itself).

### What Sets It Apart?

The collated critical apparatus. No other reader underlines, popups and lets you full-text-search the actual variant readings of Buddha Jayanti, PTS, the Thai Royal and the Cambodian editions against the CST text — and then shows you the page of the printed edition (Myanmar Sixth Council, PTS, Thai or Cambodian) for the passage you are reading, in the same window as the text and the DPD grammar card.

### Other Features Worth Knowing

- The scan panel scrolls within the page to the lines being read; manual scrolling pauses it.
- The DPD tab without the local database relays dpdict.net; the DoP and CPD tabs are live relays with their own origins.
- A "Report a problem" button sends the maintainer the exact place in the text.
- No AI features, audio, flashcards, chanting books or bookmarks; no warnings needed beyond the AI-assisted translation notice.

## How DPD Is Used

### Which Version of DPD?

Full DPD. The server keeps its own extraction of dpd-db (`dpd-panel.db` for the dictionary tab, `dpd-card.db` for the grammar card), rebuilt on every DPD release; the data is served from the reader's own origin. Where the local extraction is missing, the DPD tab relays dpdict.net for the rest of the visit. The panel also bundles PED, Monier-Williams and NCPED, and frames CPD and DoP.

### Which Parts of DPD?

The dictionary tab shows the entry's fields (meanings, grammar, construction, compound, examples, synonyms, commentary, Sanskrit), its roots, parsings, deconstructions (EAD), variant readings, abbreviations and English-Pāḷi words; inflection and frequency tables, root tables and families are fetched as ready HTML when their section is opened. The grammar card shows lemma, part of speech, the parsing of the form, root with meaning, construction, compound, meaning, and, in crimson, the NCPED concise definition.

### Looking Up a Word

Desktop: resting the mouse on any word opens the grammar card; double-clicking or drag-selecting opens it in the dictionary panel; on collated words the card opens inside the apparatus popup. Mobile: tap and hold a word for the card, when an entry exists. The panel also has a search box that accepts Velthuis input (`dhammo` → `dhammo`), with Enter or a button.

### Turning DPD On

1. Click the strip at the right edge of the screen (or the » of the panel to hide it).
2. The first time, the panel shows "How to use"; type a word or double-click one in the text.
The grammar card and the apparatus popup are on by default on hover; nothing needs enabling.

### Dictionary Settings and Modes

- Font size, niggahīta display, grammar section, examples, one section at a time, summary line, sandhi splitting (each applies at once and survives a reload).
- Theme: auto, light, dark. Panel width: draggable between 340 px and 80 % of the window, remembered.
- Tabs: DPD, PED, MW, DoP, CPD. Notes and page tags elsewhere in the reader have hidden/click/inline and hidden/¶/short/full formats.

### Getting the Latest DPD

Automatic. The server runs `tools/dpd/update.sh` weekly (systemd timer): it asks GitHub for the latest DPD release, downloads only when newer, builds and verifies both databases, installs them and checks the running server. The reader needs no restart, and the panel credits DPD and its release at its foot.

### DPD in Other Languages

No translated DPD is shown; DPD content is English (the interface around it is translated into nine languages).

## Screenshots

To be captured (PNG, light and dark, per the template): `main_screen_light/dark.png` (reader with the scan panel open), `lookup_light/dark.png` (grammar card + apparatus popup on a collated word), `panel_light/dark.png` (DPD panel entry), `scan_light/dark.png` (scan panel following within the page), `search_light/dark.png` (variant full-text search results). Not attached in this file.

## Anything Else

### Work in Progress

- The apparatus covers the mūla texts of the Vinaya, the four nikāyas, the Khuddaka Nikāya and the Abhidhamma (708 of 2,662 texts); extending it is the main work remaining.
- The site is marked BETA.
- Known rough edges: in MN I the VRI text lacks the page mark for printed page 379, so the scan panel runs one page behind through the Cūḷavedalla Sutta; on the mobile layout the scan window opens at the top of the page rather than the exact reading region.
- Commentary-link tables (mūla ↔ aṭṭhakathā ↔ ṭīkā) are built but the reader does not use them yet.

### Coming Soon

Public release of `foureditions`, the collation software that produces the apparatus.

### Anything We Missed

Self-hosting needs roughly 2 GB of external, licence-restricted data for the full experience (DPD databases ~450 MB, national-edition scans); everything essential ships in the repository.
