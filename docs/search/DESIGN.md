# Search: design

Status: phase 1 implemented on 2026-11-28 (section 12 says what differs from the proposal). D1 and D3 were
decided on 2026-11-27 (the recommended options); D2 is still open and only affects phase 4 (section 3).

## 1. Goal

A search system over the six editions, with the VRI (Bᵉ) as the main one; it accepts regular expressions,
and opening a result turns the tabs on, so that the text being read (the main page) is not lost.

| Siglum | Edition | In the reader today |
|---|---|---|
| Bᵉ | VRI, Chaṭṭha Saṅgāyana | full text (`public/text/`) |
| Sᵉ | Thai Royal | readings in the apparatus |
| Cᵉ | Buddha Jayanti | readings in the apparatus |
| Kᵉ | Cambodian | readings in the apparatus |
| Eᵉ | PTS / GRETIL | readings in the apparatus |
| Mᵉ | Mahāsaṅgīti | readings in the apparatus; a witness, never counted as an independent edition (it derives from the VRI; foureditions METHODOLOGY §2) |

Target installation: a MilesWeb SM-L2 VPS (2 vCPU, 8 GB RAM, 100 GB NVMe, Mumbai), the Go server under
systemd behind nginx, as `server/tipitaka_app.service` and `server/nginx/tipitaka.conf` describe.

Success criteria (each measures the goal above):

1. A word, a wildcard pattern or a regular expression returns every place in Bᵉ where it occurs, checked
   against a linear scan of the texts for a fixed set of queries (section 10).
2. A query restricted to Sᵉ, Cᵉ, Kᵉ, Eᵉ or Mᵉ returns the readings the apparatus attributes to that
   edition, each labelled with what it proves (section 4.3).
3. Opening a result never replaces the text being read: the tabs are turned on and the result opens in a
   tab of its own (section 7.3).
4. Every interface text is in the catalogs (`npm run i18n:check` passes; `?lang=qps` shows nothing left out).

## 2. What exists

- `POST /tipitaka-query/` (`server/fts/fts.go`) searches `server-data/db/dict-all.db`: one row per distinct
  Sinhala token with its files and word offsets; terms are matched with SQLite `LIKE` (`%`, `_`), at most
  50,000 tokens per term; phrase, order and word-distance options; a filter by collection.
- `dict-all.db` came from upstream (pnfo/tipitaka.app v2.0); its builder is not in this repository. It is
  stale against the current texts (150,518 of ~9.7M offsets point to another word, measured 2026-10-27),
  and its rebuild was deferred until the collated edition was ready (declared ready on 2026-11-27).
- The search pane (`scripts/fts-client.js`) lists the matching word sequences, then the files of the one
  selected. Opening a file calls `PitakaTabs.newTab(fileId, title, coll, {words, offsets}, {inNewTab})`:
  in tabbed view a plain click shows the text in the tab being read (or the tab that already has that
  file), Ctrl or middle click in a tab of its own; in Single view the new text replaces the one being read.
- The highlight works on word offsets computed by `HitHighlighter.markOffsets` (`scripts/note-tag.js`),
  whose tokenizer drops `<n>…</n>`, punctuation, digits and ASCII and splits on spaces, `-`, `…`, `§`.
- Regular expressions are not supported.

Measured on the current texts (2026-11-27): 10,195,336 words outside the notes, 914,214 distinct forms
(Sinhala), 79,046 words inside the VRI's own notes (`<n>`).

## 3. Decisions

D1 and D3: the recommended option, decided on 2026-11-27. D2: open.

| # | Decision | Recommended | Alternatives |
|---|---|---|---|
| D1 | How results open | Opening a result turns the tabbed view on if the reader is in Single view, and shows the result in a **preview tab** that the next result reuses; a "keep" action (or Ctrl / middle click) makes it a tab of its own. The tab that was being read is never touched. The results list stays in the search pane | (b) every result in a new tab; (c) the results list itself in a tab |
| D2 | Scope of Sᵉ Cᵉ Kᵉ Eᵉ Mᵉ | **Apparatus readings now** (phase 2); full texts later only if their rights allow publishing them as searchable text (phase 4) | full texts from the start |
| D3 | Engine | **Own implementation in the Go server**, with a query syntax that is a subset of CQL, so that a later move to BlackLab keeps the queries | BlackLab (Java, Lucene) as a second service |

Reasons for D3 as recommended: one binary and one systemd unit to deploy and update; the index is a SQLite
file swapped in place like the DPD files (`server/backend` reopens a replaced file); the corpus is small
(10.2M words); scope (a) needs readings attached to base positions, which the own index models directly.
BlackLab is the established engine for this kind of corpus and supports several values at one position,
so it remains a valid choice; it adds a JVM (its memory for this corpus is not measured) and an indexing
input format (TEI or tabular) to produce. Either fits SM-L2.

## 4. Data model

### 4.1 Tokens of Bᵉ

Each word of each line of `public/text/<fileId>.txt`, with the tokenizer of `HitHighlighter.markOffsets`
(the same one, imported, not a copy), so that the offsets the search returns are the ones the highlight
expects. For each token:

| Field | Meaning |
|---|---|
| `form` | the word in Roman script, Unicode NFC, lower case |
| `fold` | `form` without diacritics (ā→a, ī→i, ū→u, ṃ/ṁ→m, ṅ/ñ/ṇ→n, ṭ→t, ḍ→d, ḷ→l) |
| `file`, `line`, `offset` | the file, the line (as the reader numbers it) and the word offset in the file |

**Roman, not Sinhala, is the search form.** Everything else in the reader is stored in Sinhala, but Sinhala
is an abugida: `ka` is one character, `k` alone is consonant plus virama, the vowel `a` has no sign. A
regular expression written over Roman letters (`k.ma`, `[aā]`, `^saṃ`) has no equivalent over Sinhala
characters. The texts stay in Sinhala; the index keeps the Roman form, made at build time with
`TextProcessor` (`scripts/pali-script.js`). The context shown in results is cut from the Sinhala text and
rendered in the reader's script as any other text.

The VRI's own notes (`<n>`) are indexed as a separate field, searched only when asked for, because the
highlight's offsets do not count them.

### 4.2 Lemmas

A lemma query (`[lemma="dhamma"]`) is answered at query time from `server-data/db/dpd-card.db`: its
`forms(form, headwords)` table gives each form's DPD headwords; `tools/dpd/build.py` adds the reverse table
(`headword → forms`). The search index itself holds no DPD data, so it stays under the project's licence
(DPD is CC BY-NC-SA) and the lemmas follow the weekly DPD update without rebuilding the index. Without
`dpd-card.db` lemma queries answer the code `search-lemma-unavailable`; the rest works.

### 4.3 Readings of the other editions (phase 2)

From `public/apparatus/<fileId>.json`: each entry is attached to a line and a span of base words and gives
the readings with their sigla, the editions that agree with the base (`concord`) and the page keys of each
edition (`facs`). Each reading is indexed as tokens at the position of the base words, with a `wit`
attribute (`Se`, `Ce`, `Ke`, `Ee`, `Ms`). An omission (empty reading) is indexed as a flag on the entry, not
as a form.

The apparatus is negative: where it is silent, the edition is taken to agree with the base. That silence
does not hold:

- for the differences the collation does not record by design: external sandhi, word division, assimilated
  nasals, `ṃy`/`ññ`, the PTS's word-final `m` for `ṃ`, its elision apostrophe (foureditions METHODOLOGY §6.4);
- in units where a witness was set aside (it shared under 0.30 of the base's vocabulary);
- in the 1,954 texts without an apparatus.

So each hit says what it proves, and the interface uses these labels:

| Label | Meaning |
|---|---|
| reading in the apparatus | the edition prints this reading here, according to the collation |
| agrees with the base | the apparatus lists the edition among those that read as the base here |
| agrees by silence | no note here, inside a unit where the edition was collated |

"Agrees by silence" needs the list of collated units per witness. **Open data question:** whether the
apparatus files carry it; if not, `tools/collation-import/build.mjs` must export it from foureditions.

### 4.4 Storage

One file, `server-data/db/search.db` (not committed while its source texts are VRI's; built for each
release of the texts), read through `server/backend`:

| Table | Content |
|---|---|
| `forms(id, form, fold, freq)` | the distinct forms |
| `postings(form_id, file_id, positions)` | positions as delta-encoded varints in a blob |
| `readings(form_id, wit, file_id, positions, note)` | phase 2 |
| `files(id, file_id, lines, paras, units)` | file ids, where each line starts, in word offsets, the VRI paragraph number of each line, and the headings the reader's tree shows (down to the suttas) |
| `info(key, value)` | build date, text release, tokenizer version |

Size estimate (not measured): ~10M positions at 1.5 to 3 bytes each, 15 to 30 MB of postings, plus ~15 MB
of forms.

Built offline by `tools/search-index/build.mjs` (Node, so that it imports the reader's tokenizer and
`TextProcessor`), checked (every file indexed, its word count equal to the tokenizer's, a fixed set of
queries returning their known counts) and only then renamed into place, as `tools/dpd/build.py` does.

**Timing:** the index replaces `dict-all.db`, whose rebuild was deferred until the collated edition was
ready. The collation was declared ready on 2026-11-27, so nothing holds back building and installing it.

## 5. Queries

### 5.1 Modes

| Mode | What is written | How it is matched |
|---|---|---|
| Words | words, `*` and `?` as wildcards, quotes for a phrase | as today (phrase, order, word distance), over `form` or `fold` |
| Regex | `/expression/` per word, in RE2 syntax | the expression is run over the list of distinct forms (914,214), not over the running text; the forms that match give their positions. Several words make a sequence, with the word-distance option |
| Advanced | a subset of CQL (5.2) | parsed in the server |

A regular expression matches one word. One that spans words (`saṃ\s+bud`) is written as a sequence
(`/saṃ.*/ /bud.*/`) or in Advanced mode. A regex over running text (trigram index) is left out until a need
for it is shown.

### 5.2 Advanced mode: the CQL subset

```
[word="..."]        regex over the form           [fold="..."]   over the folded form
[lemma="..."]       DPD headword                  [wit="Se|Ke"]  reading of those editions (phase 2)
&  |  !=            within one token              []{0,3}        up to three words in between
"..."               short for [word="..."]        within line    the match does not cross a line
```

Anything outside the subset answers `search-cql-unsupported` with the position of the first unsupported
part.

### 5.3 Input script

The query may be typed in any display script. Runs of Pali letters are converted to Roman with
`TextProcessor`; the regex and CQL operators are left as typed. Character classes must be written in Roman
(`[aā]`); a class written in another script answers `search-class-script`.

### 5.4 Limits

- Go's `regexp` (RE2): linear time, no backtracking; no expression can stall the server.
- At most 50,000 forms per term (as today), 10,000 hits per query, 2 s per query (cancelled with the
  request's context); a cut answer says so (`truncated`).
- At most 30 queries per address per minute (the address from `X-Real-IP`, trusted only from 127.0.0.1/::1,
  as for reports).
- Answers kept in memory, least recently used first, up to 64 MB, keyed by the normalised query and the
  index build; the build is the answer's ETag.

## 6. API

`POST /search`

```json
{ "q": "/sab?vyañjan.*/", "mode": "regex", "fold": false, "wit": ["Be"],
  "filter": ["…"], "sort": "book", "cursor": null, "context": 6 }
```

Answer:

```json
{ "total": 112, "truncated": false, "cursor": "…", "build": "2026-…",
  "hits": [ { "file": "1a1", "line": 5, "offset": 74, "length": 1,
              "left": "…", "match": "…", "right": "…",
              "wit": "Be", "proof": "base", "refs": { "Ee": "pts:Vin:III:1", "Se": "se:1:1#63" } } ] }
```

`left`, `match` and `right` are Sinhala, rendered by the reader in its script. Errors carry a `code` and
`params`, shown as `server.<code>`; the English `error` is for the logs only. The current
`/tipitaka-query/` stays until phase 1 covers what it does, then is removed with `dict-all.db`.

## 7. Interface

### 7.1 Search pane

The existing pane (`#fts-area`) keeps its place: one input; a switch Words / Regex / Advanced; the options
(folded letters, exact word, phrase, order, distance); the collection filter (`SearchFilter`, as today);
from phase 2, a check box per edition (Bᵉ checked; Sᵉ Cᵉ Kᵉ Eᵉ Mᵉ).

### 7.2 Results

A keyword-in-context list (KWIC): the match centred with its context left and right, its place (collection
» book » section, from the title index) and, for the other editions, the label of 4.3 and the edition's own
reference. Sortable by book order, left context, right context and edition. Paged with the cursor.

The query is kept in the URL (`?q=…&mode=…&wit=…`), so that the browser's back button, a shared link and
"open in new tab" give the same results.

### 7.3 Opening a result (D1)

Opening a result:

1. If the reader is in Single view, the tabbed view is turned on (the setting the tab bar already has).
2. The result is shown in the preview tab, created after the active tab the first time and reused by the
   next results; its head is marked as a preview. The tab that was being read keeps its text and position.
3. "Keep" in the preview tab's head, Ctrl or middle click on the result, makes it a tab of its own.
4. The text is highlighted with the existing `{words, offsets}` highlight; a hit in another edition also
   opens the apparatus popup of that word.

With D1 (b), step 2 opens a new tab every time; with (c), the results list moves into a tab and steps 1 to
4 stay.

### 7.4 Translations and compatibility

- Every label, option, status and error is a key in `locales/en.json`, with the other catalogs; parameters
  are named and counts use plural forms.
- The regular expressions run in the server, so the browsers of the build target (Chrome 51) need none of
  the modern RegExp features. The client code stays transpilable for that target and uses `scripts/dom.js`.
- Icons new to the reader need `python3 tools/fonts/build.py` to be rerun.

## 8. Deployment on SM-L2

| Item | Value |
|---|---|
| Go server, measured 2026-11-27 without `dict-all.db` | 27 MB at rest, 39 MB after 150 dictionary requests, 89 MB peak |
| In-memory caches already configured | up to 224 MB (BJT 32, DoP 128, DPD 64) |
| Search answers cache | up to 64 MB |
| `search.db` | 30 to 45 MB, estimated |
| Disk of the whole install, measured parts | ~19 GB of 100 GB |

Not measured: the server's memory and processor time while searching, the query latency, nginx and the
system. A query is answered by one goroutine; with 2 vCPU the weekly DPD rebuild and the readers' queries
do not share one processor.

The index is copied to `server-data/db/` like the other databases; the server needs no restart.

## 9. Phases

| Phase | Content | Depends on |
|---|---|---|
| 1 | `tools/search-index/build.mjs`, `search.db` for Bᵉ, `POST /search` with Words and Regex, KWIC list, the opening of 7.3, the URL state; `/tipitaka-query/` removed when covered | — (D1, D3 decided) |
| 2 | readings of Sᵉ Cᵉ Kᵉ Eᵉ Mᵉ from the apparatus, the edition check boxes, the labels of 4.3 | the list of collated units (4.3) |
| 3 | lemmas from `dpd-card.db`, Advanced mode (CQL subset) | the reverse table in `tools/dpd/build.py` |
| 4 | full texts of the other editions as parallel texts aligned by unit (the foureditions unit table), only if their rights allow | D2, rights |

## 10. Verification

- Index: for each file, the number of tokens equals what `HitHighlighter.markOffsets`'s tokenizer gives;
  a sample of offsets highlights the word it names.
- Queries: a fixed list (a common word, a rare word, a wildcard, five regular expressions, a phrase, a
  distance query) whose expected hits come from a linear scan of the Roman-converted texts, a separate
  script that shares no code with the index; the counts must be equal.
- Phase 2: for a sample of notes, the reading found for each siglum is the one the popup shows.
- Interface: the steps added to `docs/essential-edition/SMOKE.md`; `npm run i18n:check`; `?lang=qps`.

## 11. Not known yet

- The query latency and the server's memory while searching (measurable once phase 1 exists).
- Whether the apparatus files say which units each witness was collated in.
- Whether the full texts of Sᵉ, Cᵉ and Kᵉ may be published as searchable text.
- BlackLab's memory for this corpus, if D3 changes.

## 12. Phase 1 as built (2026-11-28)

What differs from the sections above, and what was measured:

- **The pane.** The reader had no search pane: the Search button opened a dialog that said the search was
  coming soon, and `scripts/fts-client.js` was not used. The search is a panel fixed on the left
  (`#search-panel`, `scripts/search-client.js`), like the dictionary panel on the right: wider than 64em the
  page makes room for it; narrower it covers the text and closes when a hit is opened (the hits stay).
- **Keeping the preview tab**: a pin in its head, a double click on it, or "Keep this tab" in its menu.
- **Regex mode**: each word written as it is (the slashes are optional).
- **The context** of a hit is its words without the punctuation (the index keeps the words, not the text);
  in Roman it is not capitalised.
- **The place** of a hit: its file's title and the last heading before it.
- **Index**: 2,662 files, 9,695,371 words, 958,038 forms; 141 MB (the estimate of 30 to 45 MB left out the
  words of each file, kept for the context, and the three spellings of each form); built in 25 s with 0.9 GB
  of memory.
- **Server**: reading the index takes 1.4 s (at start, in the background, and after a new index); queries
  measured: an exact word 1 to 2 ms, a prefix 20 to 40 ms, `.*ssa` (no literal start: every form tested)
  0.5 s, `a.*` (more than 50,000 forms) 0.3 s. The server's memory with the index loaded was not measured.
- **Verification** (section 10): `tools/search-index/verify.mjs`; the 11 queries agreed with the scan; the
  offsets of 7 hits were the words the highlight's tokenizer gives at them; the flow of section 7.3 was run
  in Chrome.
- **Removed**: `scripts/fts-client.js`, `scripts/backend-adapter.js`, `server/fts`, `server/handler`, the
  route `/tipitaka-query/` and its catalog keys.
- **Translations**: Spanish and Khmer (catalog and help) written in this session, not reviewed by a speaker;
  Bengali, Hindi, Lao, Myanmar, Sinhala and Thai show the new texts in English.

## 13. Phase 2 as built (2026-11-28): readings of the other editions

- **Source**: the apparatus as the reader publishes it (`publicApparatus`, `tools/collation-import/public-apparatus.mjs`),
  so Kᵉ, whose own variant readings are not collated, is not searched (the reader shows its readings in the
  apparatus since 2026-11-28); the editions are Cᵉ, Eᵉ, Sᵉ and Mᵉ. 709 texts, 169,430 notes.
- **Placing a note**: an entry names its last base word by its number among the words of its line (the runs of
  Sinhala letters outside the notes, as `FileDisplay.addApparatus` counts them) and its length; the builder maps
  those words to the tokenizer's offsets through the characters of the text. Measured: every note placed; for
  97.9 % the base words at those offsets are letter for letter the lemma the note cites; the rest differ in the
  collation's spelling of the lemma (`ṅk`/`ṃk`, `sudinna`/`suddinna`) or in words like `pe`.
- **Index**: table `readings` (one row per note and distinct reading: file, first and last base offset, line,
  editions as bits, the words in Sinhala) and `rpostings` (per form: reading and word index); `forms.rfreq`.
  177,124 readings; 994,140 forms (36,102 only in readings); 155.5 MB; 32 s.
- **Words of a reading**: lower case, PTS circumflex vowels as long ones (â→ā), apostrophes dropped, split at
  spaces, hyphens and ellipses. An omission is not indexed.
- **Query**: `layer` text / readings / both and `wit` (editions). A word of a reading is at the offset of its
  note's first base word plus its index in the reading, so a phrase matches within one reading (or reading plus
  base text). A hit in a reading answers the base offsets of its note (highlighted on opening), the base words
  as the match, and `readings` (editions, words).
- **Interface**: the reader asks always for both (the text and the readings of the editions checked; none
  checked: the text only; decided by Jorge on 2026-11-28), with the edition boxes and the reading under the
  underlined base words; address `w` (`-`: none). The server still takes `layer` text / readings / both.
  Opening the panel hides the tree; closing it shows the tree again if it was shown.
- **Verification**: `verify.mjs` counts four reading queries from the published apparatus independently; all 15
  queries agree. Checked in Chrome: a reading of Eᵉ opens its text with the base word highlighted.
- **Not done** (section 4.3): the labels "agrees with the base" / "agrees by silence" (they need the list of
  collated units per edition); the VRI's own notes (`<n>`); opening the apparatus popup on the hit; a sort by
  edition.

## 14. Same letters (2026-11-28)

"Ignore diacritics" was replaced, at Jorge's request, by equivalences of letters the editions alternate,
written with the tilde of alternation (`b ~ v`): b ~ v; p ~ b (only that pair, so ph ~ bh follows); a consonant
~ the same consonant doubled (all consonants); the dentals ~ the retroflexes (t ~ ṭ, d ~ ḍ, n ~ ṇ, l ~ ḷ); a long vowel ~ the short one (ā ~ a, ī ~ i,
ū ~ u, added the same day); and one
pair of the reader's own (letters ~ letters, at most 8 each). `server/search/equiv.go` maps each word of the
query and every form of the index (the longer side of the own pair to the shorter, v and p to b, the
retroflexes to the dentals, the long vowels to the short ones, then a doubled consonant to one) and matches the mapped words against the mapped
forms one by one; the mapped forms are made once for each set of equivalences (0.1 to 0.5 s measured) and the
last four sets are kept. A regular expression is mapped as text, so `t{2}` is not taken as `tt`. The server
still accepts `fold`; the reader no longer sends it. Address: the letters v b g l t in `o`, the own pair in `x`.

