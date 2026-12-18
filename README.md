# A Collated Tipiṭaka

[Español](README.es.md) · [বাংলা](README.bn.md) · [हिन्दी](README.hi.md) · [ខ្មែរ](README.km.md) · [ລາວ](README.lo.md) · [မြန်မာ](README.my.md) · [සිංහල](README.si.md) · [ไทย](README.th.md)

A collated-edition reader for the Chaṭṭha Saṅgāyana Tipiṭaka: the complete mūla,
aṭṭhakathā, ṭīkā, anuṭīkā and añña texts, with notes, page tags, a critical
apparatus of the national editions (Buddha Jayanti, Pali Text Society, Thai Royal,
Cambodian) and the Mahāsaṅgīti, the Myanmar Sixth Council scans, eight Pali
display scripts, full-text search, a grammar card and a dictionary panel. The
interface is translated into several languages.

There is no script converter or desktop/Android packaging in this
edition.

**Phones and tablets:** the reader is for desktop computers. On a smartphone or a
tablet it shows only a message that says so (`#desktop-only` in `index.html`).

## The collation software

The critical apparatus is produced by a separate program,
[`tipitaka-collation-engine`](https://github.com/jorgecaa/tipitaka-collation-engine).
It is public.

Across the whole corpus the reader shows 168,073 variant-reading rows and
202,814 rows in all in the Variants table of the apparatus cards.

## Repository layout

- `index.html` and `scripts/` - frontend application bundled by Vite.
- `locales/` - the interface texts, one catalog per language.
- `public/text/` - 2,662 CST text files in Sinhala script.
- `public/apparatus/` - critical apparatus for the mūla texts of the Vinaya, the
  four nikāyas, the Khuddaka Nikāya and the Abhidhamma.
- `public/json/` - Tipiṭaka tree; `data/` - title index, editorial policy and FAQ.
- `scans/` - Sixth Council page scans (Git LFS).
- `server/` - Go server for full-text search, scans, dictionaries and reports.
- `server-data/` - production data; the FTS index lives here.

## Installation

A fresh clone builds and runs the reader: the texts, apparatus, tree, notes,
interface catalogs, fonts, the NCPED, the PED and the two Pāli–Sinhala
dictionaries are in the repository. The
full-text search index can be built from the repository; the other data
(dictionaries, translations, national-edition scans) come from outside it and
are optional (see [Optional data](#optional-data)).

### Prerequisites

- Node.js 22.12 or newer, with npm.
- Go 1.26 or newer (the version in `server/go.mod`), with CGO enabled and a C
  compiler, for `mattn/go-sqlite3`.
- Git LFS, only for the Sixth Council scans.
- Python 3, only for the optional data.

### 1. Clone and install the dependencies

```bash
git clone https://github.com/jorgecaa/collated-tipitaka.git
cd collated-tipitaka
npm install
```

### 2. Build the frontend

```bash
npm run build
```

The build is written to `dist/`, with a brotli copy of each text file. The
first build compresses the whole corpus and takes about 7 minutes more; later
builds compress only what changed (copies kept in `node_modules/.cache/precompress/`).

### 3. Build the search index

```bash
node tools/search-index/build.mjs
```

It writes `server-data/db/search.db` (about 25 s). Rebuild it whenever
`public/text/` or `public/apparatus/` changes. Without it, the search answers
that the index is missing; the rest of the reader works.

### 4. Fetch the Sixth Council scans (optional)

`scans/` is tracked with Git LFS and is not fetched on clone (about 790 MB). The public
repository keeps only their LFS pointers, not the images: copy `scans/` to each install from
an existing one. Where a remote does hold the images:

```bash
git lfs pull --include="scans/**"
```

### 5. Run the server

```bash
cd server
go build -o tipitaka_server .
./tipitaka_server -root-path=../
```

`-root-path=../` tells the server to look for `dist` and `server-data` relative
to the binary directory. Open <http://localhost:8402> after the server starts.
The server does not open a browser.

For development, run `npm run dev` (Vite on port 5155) alongside the server: it
sends the search, scans and dictionary requests to `localhost:8402`.
The Spanish dictionaries use the same local data and Go options described in
[Deployment](#deployment). Import the 2009 dictionary into
`public/json/pali-espanol-2009.json` for Vite to serve it during development and
to copy it into `dist` at build time (switched off for now, see [Deployment](#deployment)).

### Build the server binary

```bash
cd server
go build -o tipitaka_server
```

### Optional data

None of these files is in the repository. Each feature works without the
others, and the reader works without all of them.

| Feature | Data | Build |
| --- | --- | --- |
| Grammar card and DPD tab | `server-data/db/dpd-card.db`, `server-data/db/dpd-panel.db` (DPD, CC BY-NC-SA 4.0) | `python3 tools/dpd/build.py PATH/TO/dpd.db`, from a full DPD database ([dpd-db releases](https://github.com/digitalpalidictionary/dpd-db/releases)). Without them the card does not appear and the DPD tab asks dpdict.net. |
| Monier-Williams tab | `server-data/db/mw.db` (CC BY-NC-SA 3.0) | `python3 tools/mw/build.py PATH/TO/mw-gd.zip` ([other-dictionaries releases](https://github.com/digitalpalidictionary/other-dictionaries/releases)) |
| Pāḷi–Myanmar tabs | `server-data/db/pali-myanmar.db` (no license stated) | `node tools/pali-myanmar/build.mjs PATH/TO/dict.db` (the database linked from [pndaza/pali-myanmar-dictionary](https://github.com/pndaza/pali-myanmar-dictionary)) |
| Pāḷi–Thai tab | `server-data/db/pali-thai.db` (no license stated) | `node tools/pali-thai/build.mjs PATH/TO/BuddhistTermsPiTh-2.4.2` (the StarDict copy of Noppon Suwanpanich's dictionary, from [nkgen.com](http://www.nkgen.com/buddhist/buddhist.htm)) |
| Translations under each paragraph | `server-data/translations/` | `python3 tools/translations/build.py PATH/TO/EPITAKA LANG…`, from the unzipped `epitaka.db` and `epitaka_<lang>.db` ([epitaka_app releases](https://github.com/dhammanana/epitaka_app/releases)) |
| Scans of the national editions | `server-data/edition-scans/` | `tools/edition-scans/build.py`, from tipitaka-collation-engine and the Siam Rath and Cambodian PDFs (see [Deployment](#deployment)) |

The DoP tab needs no data: the server relays gandhari.org, so it needs that
site to be reachable.

The text corpus, apparatus and scans are the product data and must be preserved.

## Deployment

1. Build the frontend with `npm run build`.
2. Build the Go server.
3. Deploy `dist/` (it contains the text and apparatus), `server-data/` (including
   the FTS index) and `scans/`.
4. Keep the process alive with systemd; see `server/tipitaka_app.service`.

For the DPD tab in Spanish, run [dpd-db-es](https://github.com/jorgecaa/dpd-db-es)
with its Spanish overlay enabled and pass its loopback address to the Go server
with `-dpd-es-url=http://127.0.0.1:8080` or the `DPD_ES_URL` environment variable.
For the Spanish grammar card, run `tools/dpd/build_spanish_card.py` with the
dpd-db-es checkout as the working directory and on `PYTHONPATH`. Use its Python
environment and pass the absolute path to `server-data/db/dpd-card-es.db` as
the destination. Run it again after updating either Spanish translations or the
upstream database.

The 2009 dictionary is switched off until its licence is known to allow publishing it
(`ENABLED` in `scripts/pali-spanish.js`, `HELD_BACK` in `vite.config.js`).
When on, the Spanish grammar card shows the 2009 *Diccionario Pali-Español*, edited
by Marco Antonio Montava Belda. Convert the StarDict source with
`python3 tools/pali-spanish/import_stardict.py SOURCE_DIRECTORY dist/json/pali-espanol-2009.json`.
Host the resulting index with the reader for free access and personal use.

For first visits to use the visitor's country, generate a country map from
[ipverse's regional registry prefixes](https://github.com/ipverse/country-ip-blocks)
and install it in NGINX's `http` context, for example as
`/etc/nginx/conf.d/tipitaka-country-map.conf`.

```sh
python3 server/nginx/build-country-map.py > /tmp/tipitaka-country-map.conf
```

With `server/nginx/tipitaka.conf` installed, put
`set $tipitaka_country $tipitaka_geoip_country;` in
`/etc/nginx/tipitaka-geoip/server-country.conf`, then check and reload NGINX.
The language in the link or chosen in the menu takes precedence. If the
country has no supported default, the reader uses the browser's languages
and falls back to English.

The critical apparatus in `public/apparatus/` includes the Cambodian edition.
Build the scan images separately and copy `server-data/edition-scans/` to the
installation. For the Thai Royal and Cambodian editions, run the following
command with PyMuPDF, Pillow and Poppler's `pdftoppm` installed.

```bash
python3 tools/edition-scans/build.py ../tipitaka-collation-engine \
  --se-scans /path/to/siam-rath \
  --ke-scans /path/to/bedok_downloads
```

`tipitaka-collation-engine` does not include the PTS images. Without them, the command
leaves those scans out.

For the PTS pages that the page marks of the commentaries open, run

```bash
python3 tools/edition-scans/commentaries.py /path/to/pts-commentaries
```

To add Roman-script page text and the text-only Mahāsaṅgīti previews, run

```bash
python3 tools/edition-scans/build-text.py ../tipitaka-collation-engine
```

The Mahāsaṅgīti previews use the Pāli text from SuttaCentral and link to
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

PTS media availability is recorded per volume in [the shared media policy](server/editionscans/pts-media.json).
The reader, HTTP routes and export scripts apply this policy to each format.

## Verification

Run the XML importer regression tests with `node tests/collation-import.test.mjs`.
There is no linter or automated browser suite. Use the manual checklist in
`docs/essential-edition/SMOKE.md` after each change and before release.

## Rights and licenses

Tipitaka.app's original reader code and editorial contributions are available
under [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). Give
appropriate credit, link to the license and indicate any changes. The critical
apparatus incorporates collation data from `tipitaka-collation-engine` and readings from the
editions it cites. Third-party materials retain their own terms.

The [reader's rights notice](public/help-en.html#rights-and-licenses) gives the
sources and terms for the corpus, facsimiles and dictionaries. The inherited
[Path Nirvana converter](scripts/pali-script.js) carries a non-commercial use
notice. The interface icons are [Lucide](https://lucide.dev)
([ISC license](fonts/lucide/LICENSE)).

The mūla, aṭṭhakathā, ṭīkā and anuṭīkā texts are a development version of
VRI's text, not a published release: they were generated in October 2026 by
`tools/vri-import/` from the Devanagari master of VRI's
[public XML files](https://github.com/VipassanaTech/tipitaka-xml#tipitakaorg-xml-files),
whose last corrections then dated from August 2024. The apparatus is collated
against that same version. Only the añña texts
still come from the corpus VRI gave the project in 2018. VRI makes its XML
files available for non-commercial use and asks projects to credit the
Vipassana Research Institute when incorporating them.

The Buddhadatta and Sumaṅgala Pāli–Sinhala dictionaries in `public/pali-sinhala/`
are copied by `tools/pali-sinhala/build.mjs` from
[pnfo/pali-sinhala-dictionary](https://github.com/pnfo/pali-sinhala-dictionary),
which states no license; they are published here by permission.

The Pāḷi–Myanmar tabs (Tipiṭaka Pāḷi–Myanmar Dictionary, U Hoke Sein's
Pāḷi–Myanmar Dictionary, the Dhātvattha and a list of Pāḷi roots with their senses) read `server-data/db/pali-myanmar.db`,
built by `tools/pali-myanmar/build.mjs` from the database that
[pndaza/pali-myanmar-dictionary](https://github.com/pndaza/pali-myanmar-dictionary)
links (`dict.db`, converted from Zawgyi to Unicode with
[Rabbit](https://github.com/Rabbit-Converter/Rabbit-Node), MIT). Neither that
repository nor the database states a license, and no permission has been
obtained: the file is not committed, and the reader cites its origin.

The Pāḷi–Thai tab (Noppon Suwanpanich's Pāḷi–Thai–English Dictionary of Buddhist
Terms, พจนานุกรมพระพุทธธรรม บาลี–ไทย–อังกฤษ) reads `server-data/db/pali-thai.db`, built by
`tools/pali-thai/build.mjs` from its StarDict copy; its source is
[nkgen.com](http://www.nkgen.com/buddhist/buddhist.htm). The copy states no license and
permission has been asked: the file is not committed, and the reader cites its author and origin.

### Permissions and licenses to verify

| Material | Evidence to confirm |
| --- | --- |
| Añña texts from the VRI corpus of 2018 | Terms of the separate permission for these files, the only ones not regenerated from VRI's current XML. |
| Margaret Cone's *A Dictionary of Pāli* | Whether the Pali Text Society permission cited by [Gandhari.org](https://gandhari.org/dop) covers relaying pages, hiding the menus and caching responses on another server. |
| E-Piṭaka translations | The exact version of the [imported database release](https://github.com/dhammanana/epitaka_app/releases) and its license. Earlier project documentation recorded CC BY-NC 4.0. [E-Piṭaka's ebook downloads](https://epitaka.org/en/download) list CC BY 4.0. |
| Sixth Council and Buddha Jayanti scans | Source and terms of each digital copy, including repository distribution for Sixth Council scans and relay and caching for Buddha Jayanti scans. |
| Siam Rath and Cambodian scans | Whether the original notices cover hosting the converted images on this site. |
| PTS facsimiles | The basis for serving each scanned printing, independently of the license for the corresponding GRETIL text. |
| Pāḷi–Myanmar dictionaries | The rights holders of the printed works (the Tipiṭaka Pāḷi–Myanmar Dictionary, which a StarDict copy attributes to Myanmar's Department of Religious Affairs (1987), U Hoke Sein's dictionary, the Dhātvattha) and whether they allow this use; pndaza's database states no license. |
| Pāḷi–Thai dictionary | Noppon Suwanpanich's permission to publish his dictionary on this site (asked in 2026-12); its StarDict copy states no license. |
| The inherited converter | Applicable permissions for the copy included in the repository and served with the reader. |

### Cambodian Tipiṭaka scans (Kᵉ)

The scan images are rendered from the Bedok PDF copies. The distribution
notice appears on printed page 4 of a parallel copy of volume 20
(*Majjhimanikāya, Mūlapaṇṇāsaka, Paṭhamabhāga*). It credits **The Corporate
Body of the Buddha Educational Foundation**, Taipei, with printing and
donating the book. [Foundation website](https://www.budaedu.org/)

The notice reads “This book is strictly for free distribution, it is not for sale.”
[Original distribution notice](public/images/ke-distribution-notice.png)

### Thai Royal Tipiṭaka scans (Sᵉ)

The Siam Rath scans come from the digital collection of Chulalongkorn
University’s Office of Academic Resources. [Siam Rath catalogue record](https://digiverse.chula.ac.th/Info/item/dc:3225)

The watermark reads “For educational and research purposes only”. The sample
from volume 1 also shows an expiry date of 26 December 2026.
[Original use notice](public/images/se-use-notice.jpg)

### Pali Text Society (Eᵉ)

The media policy controls facsimile and text availability separately. The
digital text is based on GRETIL, © Pali Text Society and
Dhammakaya Foundation, 2015, with corrections and formatting by `tipitaka-collation-engine`.
[GRETIL source](https://gretil.sub.uni-goettingen.de/gretil.html) · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
