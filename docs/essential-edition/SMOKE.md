# Essential Edition Smoke Checklist

Run after each phase and before release. The search cases require the search index at `server-data/db/search.db` (`node tools/search-index/build.mjs`).

## Build and server

- [ ] `npm run build` passes.
- [ ] `go build` passes.
- [ ] Server starts with `-root-path`.
- [ ] `GET /` returns 200 and the CST title.
- [ ] `GET /help-en.html` returns 200.
- [ ] `GET /scan-ref?file=1a1&m=.1` returns 200.
- [ ] `GET /scans/01-vin-parajika/0001.png` returns a PNG.
- [ ] `POST /tipitaka-query/` with an FTS query returns results.
- [ ] `POST /sql-query` returns 404 or 405 (no handler).
- [ ] `GET /dpd/search_json?q=dhamma` returns JSON with `summary_html` and `dpd_html`.
- [ ] `GET /dpd/entry?q=dhammo` returns JSON with its `version`, `words` and `entries`; with `server-data/db/dpd-panel.db` missing, 503 `dpd-panel-missing`.
- [ ] `GET /dpd/part?kind=inflections&id=<an entry id>` returns an HTML table; a second request with its ETag in `If-None-Match` returns 304.
- [ ] `POST /cancel-request` with a token returns 204; cancelling the token of a relay request carrying `X-Request-Token` or `_rt` ends its wait and the cancelled answer is not cached.
- [ ] `tools/dpd/update.sh --check` says the release installed and the one published.

## Navigation and reader

- [ ] Tree loads with the four collections.
- [ ] Opening a tree leaf opens the corresponding text; clicking a folder (also a file with headings or a heading with sub-headings) only unfolds or folds it, without opening a text.
- [ ] The question mark under the go-to box shows, on hover, with Tab and with a tap, what each abbreviation stands for, in the script of the interface; the pointer can move into the popup; it closes when left, with Escape and with a press elsewhere.
- [ ] Go to a reference: above the tree, `SN 22.59` (Enter or the arrow button) opens the text at the title of the sutta, with its branch unfolded and its item in view; `MN 10`, `DN 2`, `Dhp 1-20`, `Ja 1`, `Bv 3`, `Vin I.1`, `Vin IV.46` and `Mil 7.1` (a text without a title of its own: at its line) open the same way; `SN 48.85` opens at the note with which the VRI abbreviates the chapter, `Kv 1.69` at the title of its kathā, `AN 1.90` and `AN 5.305` at their own paragraph; `xyz 12` and `SN 99.999` say so under the box; Ctrl+Enter or Ctrl+click opens a tab of its own; the tree still follows a search result with the tree visible.
- [ ] Embedded reader: `/embed.html?ref=MN%2022&lang=es` shows the Alagaddūpamasutta alone (no tree, toolbar or dictionary panel), with its apparatus popup, scans and grammar card; `?ref=XYZ%201` and `?ref=MN%20999` say so at the bottom; `python3 docs/embed/pyqt_example.py http://127.0.0.1:8402 "MN 22"` opens it in a Qt window, Open loads another reference without reloading, a double click on a word shows it in the window's status line, and the link at the bottom right opens the whole site in the system's browser.
- [ ] Sections collapse and expand.
- [ ] A file with a single title opens it automatically.
- [ ] M/A/T buttons open the matching collection file.
- [ ] Columns mode opens two or three files side by side.
- [ ] Single view is the default.
- [ ] Tabbed view: a click replaces the active tab's text with the new one (or goes to the tab already showing that sutta); Ctrl+click or middle click opens a tab of its own.
- [ ] Tabbed view: the name of the tab follows the sutta read as the text is scrolled, also in a commentary; asking again for the first sutta goes back to its start; after reload the name is the same.
- [ ] Tabbed view: Ctrl+click or middle click on a tree item opens a new tab; a direct link opens in a new tab.
- [ ] Tabbed view: tabs drag to another place; right click closes a tab, the others or those to the right; middle click closes.
- [ ] Tabbed view: the ⌄ list shows the number of tabs and, with more than 8, a box to find one; the active tab stays in sight after reload.
- [ ] Single view keeps only one file open.
- [ ] Closing a column or tab works.
- [ ] Direct link `?a=file-line-script` opens the file, expands the section and highlights the line.

## Scholarly layer

- [ ] Notes show in the three formats: hidden, on click, inline.
- [ ] Clicking a note opens the note dialog.
- [ ] Abbreviations in notes open the abbreviation dialog.
- [ ] Page tags show in the four formats: hidden, `¶`, short and full.
- [ ] Page tags are shown by default (framed sigla); the Hide Marks button next to Text hides them (and shows as pressed), and pressed again shows them.
- [ ] Clicking a T or P page tag opens the popup of the national editions at that page (Thai or PTS scan and text); a page with no scan opens it saying the scan is not available. No V (VRI printing) or M (Myanmar) tag is shown.
- [ ] Underlined apparatus words show the popup on hover.
- [ ] The popup shows lemma, entry number, readings, editions and M/V/P/T pages.
- [ ] Apparatus entries are rendered as notes according to the footnote format.
- [ ] Scan panel opens from the toolbar; the page takes the whole panel, and the handle at its top edge unfolds the menu (name, page and image buttons, pin, close, rights); the handle, Escape or a click outside folds it. A double click (or tap) on a page zooms in and back, one click does not.
- [ ] Scan follows the reading position, scrolling within the page as the text scrolls.
- [ ] Manual scrolling or zooming pauses within-page follow until the page changes or Fit width / Fit page is pressed.
- [ ] Previous/next page, zoom in/out, pin and close work.
- [ ] Page dividers appear while the scan panel is open, and layout changes (resize, Tab/Columns, returning from mobile) keep the scan on the current page without scrolling.
- [ ] VRI errata and missing-page messages behave correctly.

## Bookmarks

- [ ] The star over the text is white; pressed, it turns yellow and the sutta appears first in the list, with its paragraph; it stays yellow all through that sutta and is white in the next one; pressed while yellow, it removes the bookmark.
- [ ] Reading on in a kept sutta moves its bookmark: the paragraph in the list changes when the scrolling stops, and a click (also after closing the tab or the browser) returns to the last one. Opening the sutta from the tree and reading its beginning does not move it.
- [ ] The Bookmarks tab of the sidebar lists them.
- [ ] A bookmark opens the text at the same line and height, also after closing the tab or the browser; Ctrl+click opens it in a tab of its own.
- [ ] The star is not shown on the tab of the search results.

## Dictionary panel

- [ ] The » button in the panel hides it, leaving a strip on the right edge; the strip shows it again; the choice survives a reload.
- [ ] The first time, the panel shows How to use.
- [ ] Double-clicking a word in the text, in any Pali script, shows its entries; a drag selection outside the panel does too.
- [ ] A double click on the meaning of a DPD entry (in bold), on the panel's start screen or on the hint under its search box looks nothing up; in the parallels (list and text), only Sanskrit and Prakrit words are looked up.
- [ ] With another tab open (the DoP, say), a double-clicked word in the reader's text opens in DPD, and a typed one in the tab open. A word selected in the entry shown in the panel is looked up in the active tab using the lemma from DPD; when it is not found, the tab says the word does not appear in the dictionary. The only way to change tab is pressing a tab, except a double-click in the reader's text, which opens DPD.
- [ ] Typing Velthuis in the search box gives Pāḷi letters; Enter and the search button look the word up.
- [ ] Each tab keeps its own history of the words shown in it; back and forward walk the history of the tab open and never change tab. Switching tab shows the same word, which becomes the current entry of the other tab's history; looking up the same word twice in a row in the same tab adds no duplicate entry; removing the tab open shows the same word in DPD.
- [ ] On the start screen, changing tab changes the title and the start text of that tab.
- [ ] While a lookup waits, only the active tab shows loading (status and `aria-busy`); switching tab abandons it without an error or stale content, and returning starts it again if nothing was cached.
- [ ] Changing word, tab, language, hiding or disabling the panel cancels a pending lookup; a completed answer stays cached and an aborted lookup shows no error nor empty state.
- [ ] DoP and CPD frames carry `_rt` in their URL and `X-Request-Token` on their XHR and fetch requests; leaving the tab sends `/cancel-request` and cancels the relay wait.
- [ ] Double-clicking a word inside the DoP or CPD frame looks up its lemma from DPD in that same tab; Back/Forward return through the lookups staying in that tab (the word shown in the frame before is shown again), also when the previous lookup was displayed in it after a manual tab switch; double-clicking the word already shown adds no entry and does not reload the frame; a word DPD does not know says it does not appear in the dictionary without changing tab.
- [ ] Double-clicking a word inside the entry of PED or MW looks it up in that same tab, and Back/Forward return through the lookups of that tab without changing tab.
- [ ] Section buttons open and close; with one section at a time, opening one closes the others.
- [ ] Entries show no play buttons; the IPA line stays.
- [ ] The grammar dictionary columns sort on click.
- [ ] Settings (font size, niggahita, grammar, examples, one section, sandhi) apply at once and survive a reload.
- [ ] Themes auto, light and dark apply.
- [ ] Dragging the left edge resizes the panel between 340 px and 80 % of the window; the width survives a reload.
- [ ] With `dpd-panel.db` on the server, the DPD tab shows the entries laid out by the reader, its foot names DPD and its release; declension or conjugation, families and frequency load when opened.
- [ ] A word DPD does not know shows the words that begin alike; clicking one looks it up.
- [ ] Without `dpd-panel.db`, the DPD tab shows dpdict.net's pages instead.
- [ ] With the server offline from dpdict.net, a lookup without `dpd-panel.db` shows a translated error.

## Search

- [ ] `node tools/search-index/verify.mjs http://127.0.0.1:8402` reports that all queries agree.
- [ ] Search shows the sidebar on its Search tab (pressed again, hides it); the Navigation and Search tabs switch with a click and with Left/Right; Enter opens the hits in a tab of the text area, after the active tab; closing that tab and pressing Enter again reopens it.
- [ ] Same letters: `sabyañjanaṃ` with b ~ v also finds savyañjanaṃ; `sati` with single ~ double finds satti;
      `kanha` with dental ~ retroflex finds kaṇha; `nibbana` with long ~ short finds nibbāna; an own pair `ā ~ a` works and an own pair `a ~ 1` shows a translated error.
- [ ] Words: `nibbāna*` and `su?a` find hits; with Whole word off, `dhamm` finds the words that begin so.
- [ ] Regex: `sa(b|v)yañjan.*` finds hits; `((` shows a translated error.
- [ ] A query typed in Sinhala or another script finds the same hits as in Roman.
- [ ] Exact phrase (`evaṃ me sutaṃ`), In order and the word distance change the hits.
- [ ] Order by the words before or after changes the order; Previous and Next page through the hits.
- [ ] In Single view, opening a hit turns the tabs on and shows it in the preview tab (title in italics, a pin),
      with the words highlighted and in sight; the text being read keeps its tab.
- [ ] The next hit reuses the preview tab; Ctrl or middle click opens a tab of its own; the pin, a double click or
      "Keep this tab" keep the preview tab.
- [ ] Reloading the page keeps the query (`?q=…`) and shows the same hits.
- [ ] `savyañjanaṃ` finds the readings of Eᵉ, each under the underlined words of the text it replaces; opening one
      highlights those words. The editions are Cᵉ Eᵉ Sᵉ Kᵉ Mᵉ. Unchecking an edition drops its readings; with none checked it finds nothing.
- [ ] Opening the search hides the tree; closing it shows the tree again (not when the tree was hidden before).
- [ ] Word distance option accepts 1-99.
- [ ] Sort by book option works.
- [ ] FTS book filter works.
- [ ] Word list shows frequency and file count.
- [ ] Clicking a word shows its files.
- [ ] Clicking a file opens the text with hits highlighted.
- [ ] No-results and too-many-results messages appear.

## Scripts and settings

- [ ] The Menu holds exactly four settings, above About and Help: multi-file view, text size, footnotes and page tags. There is no script setting and no Settings button; the app starts on the empty text view.
- [ ] The script follows the interface language: English shows Roman; Sinhala, Hindi, Thai, Lao, Myanmar, Khmer and Bengali show their own script, each with its flag in the language menu.
- [ ] An old stored script value is replaced by the script of the interface language.
- [ ] Text size changes.
- [ ] Footnote format persists after reload.
- [ ] Page tag format persists after reload.
- [ ] Multi-file view (single, tabbed, columns) persists after reload.
- [ ] Going from one view to another and back keeps the place read in every text, the hidden ones too, and the names of their tabs.
- [ ] A change of width keeps the place read: the window (also dragged slowly), the dictionary panel, the tree, the scan panel, a commentary beside the text, the zoom; a tab that was hidden meanwhile is at its place when shown.

## Help and licence

- [ ] Help loads in English.
- [ ] Help covers apparatus, scans, notes, page tags, M/A/T, tabbed and columns views, FTS options, direct links and scripts.
- [ ] Context help buttons open the correct section.
- [ ] Menu > FAQ opens the FAQ in Spanish with `?lang=es`, in English otherwise; its links to the editorial policy and to Rights and licences open them; `#faq` in the address opens it.
- [ ] Every icon shows its Lucide glyph (none blank or a square), in the bar, the tree, the menu, the options, the popups and the scan viewer.
- [ ] About shows CC BY-SA and VRI attribution.

## Interface language

- [ ] `npm run i18n:check` reports no problems.
- [ ] With `?lang=qps` every interface text is bracketed and accented (pseudo-translation), nothing overflows, and the desktop language menu appears in the top right corner.
- [ ] Choosing a language in that menu updates the interface and the Pali script without a reload, and the choice is kept on the next visit.
- [ ] With a single catalog in `locales/` the language menu is hidden.
- [ ] The page `lang` attribute follows the interface language.
- [ ] Server errors (for example a full-text search with the server stopped) show a translated message, never raw server text.

## Mobile and tablet

- [ ] On a cold mobile start, the logo appears without flashing the desktop UI. Saved desktop tabs do not fetch their texts or build the desktop tree until the viewport changes to desktop; direct text links still open.
- [ ] At phone and tablet widths, the menu, collections and text use one window at a time. Back closes each window in hierarchy order, including with the browser or Android Back button; consulted texts appear in History.
- [ ] After reading a text on a phone and closing the browser, the home screen offers Continue reading with its title; it and History open the text at the place reached, also when the reading had gone on to the next text.
- [ ] The reading arrows move through the text, the two size buttons are square, and scrolling continues into the next file. After passing several files, scrolling back restores an earlier one.
- [ ] A tap on a variant opens its compact card; holding an ordinary word opens a card when a dictionary entry exists. Starting a scroll cancels the hold, and closing the card preserves the reading position.
- [ ] The card contains the relevant meaning, construction, grammar and variants. Opening a scanned edition shows the image or text, their two tabs and the instruction for finding the reading; Back returns to the card.
- [ ] Search, the related commentary, the reading scan, and the dictionary open and return to their previous window. The dictionary screen's selector shows the active dictionary and follows tab changes; switching dictionary while one loads cancels the previous wait. Language can be selected in Settings or returned to automatic detection.
- [ ] Menu › Go to a reference: `SN 22.59` opens the text at the title of the sutta, above the box; Back returns to the box with the text typed.
- [ ] After resizing to desktop, the desktop tabs, dictionary and settings still work and keep their desktop preferences.

## Removed features (must be absent)

- [ ] No dictionary search mode or word-analysis window (the Digital Pāḷi Dictionary panel is the only dictionary).
- [ ] No dictionary database files.
- [ ] No flags or fonts for removed scripts.
- [ ] No script converter page or menu item.
- [ ] No offline software menu or settings block.
- [ ] No Facebook menu item.
- [ ] No PWA manifest, Android asset links or mobile-app meta tags.
- [ ] No Google Analytics, GPS lookup or `/sql-query`.
- [ ] No console 404s for help, translations, images or fonts.

## Data

- [ ] `public/text/` has 2,662 files.
- [ ] `public/apparatus/` has 263 files.
- [ ] `scans/` has 40 volumes.
- [ ] The FTS index is present in production.
- [ ] `server-data/dicts/` is absent.
- [ ] `server-data/db/breakups.db` is absent.
