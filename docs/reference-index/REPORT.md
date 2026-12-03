# Reference index: the rows without a VRI reference

Status: investigation closed on 2026-12-03. The wrong places of section 8, items 1-4, 6 and 7, are corrected in
the generator since then: section 9 says what was done and what remains. The 76 rows of section 5 are not added
yet. Branch `nav-goto-ref`.

## 1. Question

The go-to box looks its key up in `data/reference-index.json`, which `tools/reference-index/build.mjs` builds from
the `cst_ref` of `../foureditions/data/derived/foureditions.tsv`. Of its 6,995 rows, 88 have no `cst_ref`, so they
give no key of their own: `SN 48.125` answers "No text has the reference". The question is how many of the 88 can
be placed safely.

Most of them are not missing texts. They are rows that SuttaCentral's structure adds (its groups, and the single
suttas inside a group) for series that the VRI abbreviates, which is why the edition has no entry of its own.

## 2. Answer

| Rows | Count | |
|---|---|---|
| The VRI has them, as a note, as a block or in full | 76 | can be added: 2,904 keys, counting every number of a range |
| Not texts: the formulas with which the Siamese edition closes a part | 12 | to leave out |
| Not in the VRI | 0 | |

## 3. Sources and method

- The table, for the rows, their order and the references of the rows around each one.
- The reader's texts, `public/text/*.txt`. `ce3:288` below is line 288 of `ce3.txt`; ¶ is the paragraph number the
  VRI prints on the line. The lines are in Sinhala script; they were romanized with `TextProcessor` to compare them.
- SuttaCentral's Mahāsaṅgīti texts of SN and AN, `../foureditions/data/raw/ms-pli/root/{sn,an}/`, one file per sutta
  or per group. They derive from the VRI, so they witness the wording and the order, not an edition of their own.

For each run of rows without a reference: the rows with references before and after it and their paragraphs, the
VRI lines between them, SuttaCentral's text for each id (the same words on a line, the same note, or its lines
inside a block), and the count of paragraphs the block prints against the numbers of the row.

"Safe" here means one place only, agreed by at least two of: the paragraph numbers the VRI prints, the titles and
the order of its own lines, and SuttaCentral's text for the id. The Kathāvatthu and the Vinaya rest on the first
two: SuttaCentral's files do not segment them the same way.

The checks were made with throwaway scripts outside the repository; every place below can be read again from the
lines it cites.

## 4. What the box answers

Before the corrections, 2,587 of the 2,904 numbers of the 76 rows answered that no text has the reference, 97
opened at the place given here (through the range of another row) and 220 at another paragraph of the same
series. Since then 2,582 are without a key; of the rest, 105 open at the place given here or at the paragraph of
their number, and 217 at another paragraph of the series: `AN 11.983` at ¶502 (the row `AN 11.982-1151`),
`AN 7.616` at ¶623 (where `AN 7.615-644` starts), `AN 3.158` at dc15:2 (the block, where the index reaches;
its own line, dc15:10, carries no paragraph number).

## 5. The 76 rows the VRI has

### 5.1 The note of the VRI names the series (21 rows)

The VRI does not print these series. It prints a note in their place ("… vitthāretabbaṃ", "is to be expounded in
full", usually "as in such a chapter"), and the note is the place. SuttaCentral's text for the same id is the same
note.

| Rows | Place | The VRI prints |
|---|---|---|
| SN 24.20-35 | cc2:79 | `bod:225-240:` "(purimavagge viya aṭṭhārasa veyyākaraṇāni vitthāretabbānīti)": 16 paragraphs for 16 numbers, between ¶224 and ¶241 |
| SN 24.46-69 | cc2:118 | `bod:251-274:` "(dutiyavagge viya catuvīsati suttāni puretabbāni…": 24 for 24 |
| SN 24.72-95 | cc2:130 | `bod:277-300:` the same words: 24 for 24 |
| SN 49.13-22 | ce4:11 | under `tit:2: appamādavaggo` (ce4:10): `cen:` "(appamādavaggo sammapadhānavasenavitthāretabbo)" |
| SN 50.13-22, 50.23-34, 50.35-44 | ce5:10, 14, 18 | `cen:` appamādavaggo, balakaraṇīyavaggo, esanāvaggo, each "vitthāretabbo" |
| SN 50.67-76, 50.77-88 | ce5:36 | one note for the two chapters: `cen:` "(appamāda-balakaraṇīyavaggā vitthāretabbā)" |
| SN 51.45-54, 51.55-66, 51.67-76 | ce6:196, 200, 204 | the three notes, as in SN 50 |
| SN 53.13-22, 53.23-34, 53.35-44 | ce8:10, 14, 18 | the same |
| AN 9.84-91 | di8:5 | `bod:84-91:` "(yathā satipaṭṭhānavagge tathā iddhipādavasenavitthāretabbā" |
| AN 11.983-991 | dk3:3 | `bod:503-511:` "rāgassa, bhikkhave, pariññāya… parikkhayāya… pahānāya… khayāya… vayāya… virāgāya… nirodhāya… cāgāya… paṭinissaggāya…": nine words for nine suttas; SuttaCentral's an11.983-991 is "rāgassa, bhikkhave, pariññāya…" |
| AN 11.992-1151 | dk3:4 | `bod:512-671:` "dosassa…pe… mohassa… kodhassa… pamādassa abhiññāya pariññāya…": sixteen defilements by ten suttas, 160 paragraphs for the 160 numbers of the row; SuttaCentral's an11.992-1151 is "dosassa… pe…" |
| SN 48.137-146, 48.147-158, 48.159-168 | ce3:300 | one note for the three chapters: `bod:` "appamādavagga-balakaraṇīyavagga-esanāvaggā vitthāretabbā" (section 6) |

The notes of SN 49 to SN 53 carry no paragraph number: each lies under its chapter's title, between the rows with
references that surround it.

### 5.2 The VRI prints the series as one block (34 rows)

**(a) The block prints the numbers of the row (17 rows).** Nothing is left to infer: the number on the line is the
number of the row.

| Rows | Place | The VRI prints |
|---|---|---|
| AN 10.238, AN 10.239 | dj22:3, dj22:4 | `bod:238:`, `bod:239:` |
| AN 10.240-266 | dj22:5 | `bod:240-266:` |
| AN 10.267-746 | dj22:6 | `bod:267-746:`: sixteen defilements by thirty suttas, 480 paragraphs |
| AN 11.30-69, 11.70-117, 11.166-213, 11.214-261, 11.262-309, 11.310-357, 11.358-405, 11.406-453, 11.454-501 | dk2:4, 5, 7, 8, 9, 10, 11, 12, 13 | `bod:30-69:` … `bod:454-501:` |
| AN 5.304, 5.305, 5.306, 5.307 | de28:3-6 | `bod:304:` … `bod:307:`, each a complete list of five, word for word as SuttaCentral's an5.304-307 |

**(b) The first number of the row is a paragraph of a block that the table gives to another row (17 rows).**

| Rows | Place | The VRI prints |
|---|---|---|
| AN 1.81-97 | da9:2 | ¶81, the first of chapter 9 (`cha:9:`); the seventeen suttas one by one, ¶81-97 at da9:2-18. The table has the chapter as `AN 1.82-97`, `s0401m:81` |
| AN 1.322-380 | da16:35 | ¶322 under `sub:4:`; the table has it as `AN 1.322-365` |
| AN 2.11-21 | db1:2 | ¶11, the first of chapter 2; `AN 2.11-20` |
| AN 2.181-199 | db15:2 | ¶181, the first of that file; `AN 2.181-190` |
| AN 3.157 | dc15:7 | the block `bod:157-163:` (dc15:2), see below |
| AN 3.158 | dc15:10 | the same block |
| AN 3.159 | dc15:11 | the same block |
| AN 10.157, 10.158, 10.159, 10.160, 10.161, 10.162, 10.163, 10.164, 10.165, 10.166 | dj15:6 | the block `bod:156-166:`, with its second half at dj15:7: the whole series as one abbreviation, "na bhajitabbo…pe… bhajitabbo…pe…", the same in SuttaCentral's an10.156-166; `AN 10.156-166` |

In the block of AN 3 the VRI's count is one ahead of SuttaCentral's, as the table's own row
`AN 3.156 | s0402m2:157` says. SuttaCentral's an3.156-162 is here ¶157-163, and the block goes on with unnumbered
lines: ¶157 (an3.156) fills dc15:2-6, ¶158 (an3.157, the three practices in brief) dc15:7-9, ¶159 (an3.158,
"chandasamādhipadhānasaṅkhārasamannāgataṃ iddhipādaṃ bhāveti") dc15:10, ¶160 (an3.159, "saddhīndriyaṃ bhāveti")
dc15:11, ¶161-163 dc15:12-14. The index reaches a line through its paragraph number, and dc15:7, 10 and 11 carry
none: as things are it opens the three rows at dc15:2, where the block begins; to open each at its own line, the
list of section 9 has to count the lines of the block.

### 5.3 The same text as SuttaCentral, on one line between the neighbours (11 rows)

| Rows | Place | The VRI prints |
|---|---|---|
| SN 48.115-124 | ce3:288 | `bod:587-596:`, chapter 12 (section 6) |
| SN 48.125-136 | ce3:295 | `bod:597-608:`, chapter 13 |
| SN 48.169-178 | ce3:303 | `bod:641-650:`, chapter 17 |
| AN 7.96-614 | dg9:5 | `bod:96-622:` "sattime, bhikkhave, puggalā āhuneyyā pāhuneyyā…", as an7.96-614 |
| AN 7.618-644 | dg10:5 | `bod:626-652:` "rāgassa, bhikkhave, pariññāya…pe…", as an7.618-644: 27 paragraphs for 27 numbers |
| AN 7.616 | dg10:3 | ¶624 "aniccasaññā, anattasaññā, asubhasaññā, ādīnavasaññā…", the list of seven of an7.616 (¶623 is AN 7.615) |
| AN 7.617 | dg10:4 | ¶625 "asubhasaññā, maraṇasaññā, āhāre paṭikūlasaññā…", the list of an7.617 |
| AN 10.225-228, 10.229-232, 10.233-236 | dj21:10, 11, 12 | `bod:225-228:`, `bod:229-232:`, `bod:233-236:` |
| AN 5.308-1152 | de28:7 | `bod:308-1151:` (the VRI ends the series at 1151; the row at 1152) |

### 5.4 A titled section of the VRI, between the rows before and after (10 rows)

The VRI numbers the kathās of the Kathāvatthu and the sections of the Vinaya itself. Between the two rows with
references that surround each of these rows, the VRI has one titled section, and it is the row.

| Row | Place | The VRI's title | Between |
|---|---|---|---|
| Kv I.28 | 2e11:164 | (29) 9 yathākammūpagatañāṇakathā, ¶377 | Kv I.27 (¶375) and Kv I.29 (¶379) |
| Kv I.39 | 2e13:2 | (43) 1 vimuttikathā, ¶418 (the table spells it vimuttakathā) | Kv I.38 (¶413) and Kv I.40 (¶421) |
| Kv I.52 | 2e14:44 | (57) 5 nirodhasamāpattikathā, ¶457 | Kv I.51 (¶455) and Kv I.53 (¶460) |
| Kv I.54 | 2e15:2 | (63) 1 saṅgahitakathā, ¶471 | Kv I.53 (¶460) and Kv I.55 (¶473) |
| Kv I.62 | 2e16:2 | (73) 1 chagatikathā, ¶503 | Kv I.61 (¶498) and Kv I.63 (¶505) |
| Kv I.70 | 2e17:2 | (84) 1 ānisaṃsadassāvīkathā, ¶547 (the table: ānisaṃsakathā) | Kv I.69 and Kv I.71 (¶549); the table gives ¶547 to both Kv I.69 and this kathā (section 8) |
| Kv I.80 | 2e19:42 | (111) 6 idaṃdukkhantikathā, ¶618 | Kv I.79 and Kv I.81 (¶621); the table gives ¶618 to both Kv I.79 and this kathā (section 8) |
| Kv I.89 | 2e20:58 | (123) 8 jīvitavoropanakathā, ¶648 | Kv I.88 (¶646) and Kv I.90 (¶650) |
| Kv I.148 | 2e29:20 | (203) 4 iddhikathā, ¶883 | Kv I.147 (¶881) and Kv I.149 (¶885) |
| Vin VI.52 | 1d1:58 | `sub:3: mānattārahavattaṃ`, ¶88 | Vin VI.51 (`sub:2: mūlāyapaṭikassanārahavattaṃ`, ¶86) and Vin VI.53 (`sub:4: mānattacārikavattaṃ`, ¶90) |

## 6. SN 48: three rows with a reference are shifted

The VRI and SuttaCentral count the chapters of SN 48 alike from the 8th to the 17th (SuttaCentral labels the 14th
and 15th "13."). The VRI abbreviates the 9th, 10th and 11th with a note of their own, each followed by its uddāna,
and the 14th, 15th and 16th with one note. The table gives the rows of chapters 9-11 the paragraphs of chapters 12,
13 and 17, and has no reference for 12-17. So in the index three rows opened the text of another chapter, and
six rows that have a text do not open at all.

| SuttaCentral's numbers | Chapter | SuttaCentral's text | The VRI | The index before the correction |
|---|---|---|---|---|
| 83-92 | 9. Appamāda | the note | `cen:` appamādavaggo vitthāretabbo, ce3:274 (uddāna ce3:275-277) | ce3:288, chapter 12 |
| 93-104 | 10. Balakaraṇīya | the note | ce3:278 (uddāna ce3:279-281) | ce3:295, chapter 13 |
| 105-114 | 11. Esanā | the note | ce3:282 (uddāna ce3:283-285) | ce3:303, chapter 17 |
| 115-124 | 12. Ogha | the ten suttas | 12. Oghavaggo: `tit:12:` ce3:286, `bod:587-596:` ce3:288 (the first sutta, then "(yathā maggasaṃyuttaṃ, tathā vitthāretabbaṃ)") | no key |
| 125-136 | 13. Gaṅgāpeyyāla | the twelve suttas | 13. Gaṅgāpeyyālavaggo: `tit:13:` ce3:293, `bod:597-608:` ce3:295 (the twelve suttas) | no key |
| 137-146 | 14. Appamāda | title only | one note, ce3:300 | no key |
| 147-158 | 15. Balakaraṇīya | title only | one note, ce3:300 | no key |
| 159-168 | 16. Esanā | the note | one note, ce3:300 | no key |
| 169-178 | 17. Ogha | the ten suttas | 17. Oghavaggo: `tit:17:` ce3:301, `bod:641-650:` ce3:303 (the first sutta) | no key |

Evidence:

- The VRI numbers its chapters (`cen:` "oghavaggo dvādasamo" ce3:289, "gaṅgāpeyyālavaggo terasamo" ce3:296,
  "oghavaggo sattarasamo" ce3:304) and its paragraphs: ¶609-640, 32 numbers, lie between chapter 13 and chapter 17,
  the 10 + 12 + 10 suttas of rows 137-146, 147-158 and 159-168.
- SuttaCentral's notes for 83-92, 93-104 and 105-114 are the VRI's, uddāna verses included ("tathāgataṁ padaṁ
  kūṭaṁ, mūlaṁ sārena…" is ce3:276); its text for 159-168 is the note of ce3:300, word for word.
- `bod:587-596:` (ce3:288) opens as sn48.115-124 and goes on "(yathā maggasaṃyuttaṃ, tathā vitthāretabbaṃ)";
  `bod:597-608:` (ce3:295) has the twelve suttas of sn48.125-136; `bod:641-650:` (ce3:303) opens as sn48.169-178.
  The 12th and the 17th chapter are the same ten suttas, so for them the order decides: 115-124 comes before the
  Gaṅgāpeyyāla chapter of 125-136; 169-178 is the last chapter.

In the table the three shifted rows carry the Pali titles of the blocks they point at (oghādisuttadasakaṃ,
pācīnādisuttadvādasakaṃ, oghādisuttadasakaṃ) with the English titles of the abbreviated chapters ("The Chapter on
Diligence", "… on Hard Work", "… on Searches").

Corrected on 2026-12-03: the three rows open at ce3:274, ce3:278 and ce3:282, at the note and without a title in
the tree (`CORRECTED` in the generator). The six rows without reference still have no key.

## 7. The 12 rows that are not texts

All of them come from the Siamese edition's table of contents alone (`se_loc`, "(Se) Dhs I 183"): no Myanmar page,
no SuttaCentral id, and the table flags them `quarantine`. Each title is the sentence with which that edition ends a
part, and repeats a heading that another row already has. Leaving them out loses no text.

| Row | Title | The VRI |
|---|---|---|
| Dhs I.4 | cittuppādakaṇḍaṁ. | `cha:1: cittuppādakaṇḍaṁ`, 2a2:1: the title of the chapter, which the table has as Dhs I.2 |
| Dhs I.10 | nikkhepakaṇḍaṁ niṭṭhitaṁ. | `cen:` nikkhepakaṇḍaṁ niṭṭhitaṁ, 2a4:431 (Dhs I.9) |
| Dhātuk I.19 | tikaniddeso. | `sub: tikaniddeso`, 2a3:317 (Dhātuk I.18) |
| Yam II.2 | cittayamakaṁ niṭṭhitaṁ. | `cen:`, 2f7:656 |
| Yam II.4 | dhammayamakaṁ niṭṭhitaṁ. | `cen:`, 2f8:1119 |
| Yam II.6 | indriyayamakaṁ dasamaṁ | `cen:` indriyayamakaṁ niṭṭhitaṁ, 2f9:4464 |
| Paṭṭh II.2 | anulomatikapaṭṭhānaṁ pacchimaṁ | no line with these words |
| Paṭṭh III.2 | anulomadukapaṭṭhānaṁ purimaṁ | no line with these words |
| Paṭṭh V.4 | anulomapaṭṭhānaṁ | `cen:` anulomapaṭṭhānaṁ niṭṭhitaṁ, 2g57:352 |
| Paṭṭh VI.1 | paccanīyapaṭṭhānaṁ | `cen:` paccanīyapaṭṭhānaṁ niṭṭhitaṁ, 2g63:210 |
| Paṭṭh VI.7 | anulomapaccanīyapaṭṭhānaṁ | `cen:` … niṭṭhitaṁ, 2g69:226 |
| Paṭṭh VI.14 | paccanīyānulomapaṭṭhānaṁ | `cen:` … niṭṭhitaṁ, 2g75:204 |

## 8. Other findings about the index

Found against the VRI's lines while placing the 88. All of them come from the `cst_ref` of the table: the index
follows the table. Items 1-4, 6 and 7 are corrected in the generator since 2026-12-03 (section 9); the table keeps
its references. Item 5 is open.

1. `SN 48.83-92`, `SN 48.93-104` and `SN 48.105-114` open the 12th, 13th and 17th chapter (section 6). Their
   places are ce3:274, ce3:278 and ce3:282.
2. `AN 7.616` to `AN 7.644` open dg9:5 (`bod:96-622:`), and `AN 7.645-1124` opens dg10:5 (`bod:626-652:`). Two
   rows of the table carry SuttaCentral's numbers as paragraphs: `AN 7.615-644 | s0403m3:615-644` and
   `AN 7.645-1124 | s0403m3:645-1124`. The VRI prints ¶623 (AN 7.615, dg10:2), ¶624-625 (dg10:3-4), ¶626-652
   (dg10:5) and ¶653-1132 (dg10:6). `AN 7.615` is right.
3. `AN 5.304` to `AN 5.307` open ¶303 (de28:2), from `AN 5.303-307 | s0403m1:303-307`; the VRI prints each of
   them, at de28:3-6.
4. `AN 1.82` to `AN 1.97` all open ¶81 (da9:2), from `AN 1.82-97 | s0401m:81`; the VRI prints ¶82-97 at da9:3-18.
5. `AN 2.21` opens ¶22 (db2:2), the first sutta of the Bālavagga as SuttaCentral numbers it (an2.21-31). The table
   itself names that chapter `AN 2.22-32`, the VRI's second chapter ends at ¶21 (`cen: adhikaraṇavaggo dutiyo`,
   db1:25), and no key opens ¶20 or ¶21 (db1:23-24).
6. Two references of the Kathāvatthu are one paragraph late, and in both the paragraph belongs to a kathā of
   section 5.4. `Kv 1.69` (kammahetakathā) opens under the title of another kathā, (84) 1 ānisaṃsadassāvīkathā
   (2e17:2), at ¶547; Kammahetukathā is (83) 11 at 2e16:152, ¶546, and no key opens it. `Kv 1.79` opens under its
   own title (2e19:35) but at ¶618 (2e19:43), the first paragraph of (111) 6 idaṃdukkhantikathā; its own paragraphs
   are ¶616-617, and the kathā ends at 2e19:40.
7. Before the correction, of the 278 range ids of the table 215 had no key for their first number alone:
   `SN 12.72-81` opened, `SN 12.72` said that no text has the reference.

## 9. What was done, and what remains

Done on 2026-12-03 in `tools/reference-index/build.mjs`. The index has 9,847 keys (it had 9,676) and 234 kB.

1. `CORRECTED` gives seven rows the reference the text has. `SN 48.83-92`, `SN 48.93-104` and `SN 48.105-114`
   open at the note of their chapter, ce3:274, 278 and 282, without a title in the tree; `AN 7.615-644` at ¶623
   and `AN 7.645-1124` at ¶653; `Kv I.69` at ¶546 and `Kv I.79` at ¶616. The list is resolved against the texts
   when the index is built: a note that is no longer in its file, or is there twice, stops the build, and a
   correction whose row has left the table is listed at the end.
2. `EACH_PARAGRAPH` names the two groups printed one paragraph per number that were checked against
   SuttaCentral's text, `AN 1.82-97` and `AN 5.303-307`: each of their numbers opens at the paragraph of its
   number (20 keys).
3. Every number of a folded range leads to where the range starts, the first number included, unless a row of its
   own holds that number: 171 keys more (`SN 48.93`, `Dhp 15`, `AN 9.113`). A range over 300 numbers folds its
   first number only: eight rows, `AN 7.645-1124` among them, so `AN 7.650` is still no key.

The table of foureditions keeps its seven references as they were; once they are corrected there, the list can go.

What remains:

- `AN 2.21` (section 8, item 5): which numbering the box takes for AN 2 is a decision to make.
- The defect of `AN 1.82-97` in some seventy other groups, whose numbers all open where the group starts: the
  chapters of AN 1 and AN 2 (`AN 1.98-139`, `AN 2.22-32`…) and of the Dhammapada (`Dhp 1-20` … `383-423`), where
  every number is printed as a paragraph or a verse of its own. Each group goes into `EACH_PARAGRAPH` once its
  numbers are checked against SuttaCentral's text: in AN 2 the two numberings differ by one.
- Adding the 76 rows of section 5 (2,904 keys). They have no `cst_ref`, so they need the same kind of list: the
  id of the row, the VRI file code and the paragraph; for the notes that carry no number, their opening words.
- The 12 formulas stay out.
