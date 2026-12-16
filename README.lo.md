# A Collated Tipiṭaka

[Español](README.es.md) · [বাংলা](README.bn.md) · [हिन्दी](README.hi.md) · [ខ្មែរ](README.km.md) · [ລາວ](README.lo.md) · [မြန်မာ](README.my.md) · [සිංහල](README.si.md) · [ไทย](README.th.md)

ຕົວອ່ານສະບັບປຽບທຽບຂອງ Chaṭṭha Saṅgāyana Tipiṭaka: ຂໍ້ຄວາມ mūla,
aṭṭhakathā, ṭīkā, anuṭīkā ແລະ añña ຄົບຖ້ວນ ພ້ອມໝາຍເຫດ, ປ້າຍໜ້າ, critical
apparatus ຂອງສະບັບແຫ່ງຊາດຕ່າງໆ (Buddha Jayanti, Pali Text Society, ຫຼວງໄທ,
ກຳປູເຈຍ) ແລະ Mahāsaṅgīti, ພາບສະແກນສັງຄາຍະນາຄັ້ງທີ 6 ຂອງມຽນມາ, ອັກສອນສະແດງ
ພາສາບາລີແປດແບບ, ການຄົ້ນຫາເຕັມຮູບແບບ, ບັດໄວຍາກອນ ແລະ ແຜງວັດຈະນານຸກົມ.
ສ່ວນຕິດຕໍ່ໄດ້ຖືກແປເປັນຫຼາຍພາສາ.

ສະບັບນີ້ບໍ່ມີຕົວແປງອັກສອນ ຫຼື ຊຸດຕິດຕັ້ງສຳລັບ desktop/Android.

**ໂທລະສັບ ແລະ ແທັບເລັດ:** ການຮອງຮັບສະມາດໂຟນ ແລະ ແທັບເລັດຍັງບໍ່ທັນຮັບປະກັນ; ຈະມີການທົບທວນໃນອະນາຄົດ.

## ຊອບແວປຽບທຽບ

critical apparatus ຖືກສ້າງຂຶ້ນໂດຍໂປຣແກຣມແຍກຕ່າງຫາກ:
[`tipitaka-collation-engine`](https://github.com/jorgecaa/tipitaka-collation-engine).
ມັນເປີດເຜີຍຕໍ່ສາທາລະນະ.

ໃນທົ່ວຄລໍປັດ (corpus) ຕົວອ່ານສະແດງ 168,073 ແຖວຂອງການອ່ານຕ່າງ ແລະ 202,814 ແຖວທັງໝົດໃນຕາຕະລາງ Variants ຂອງບັດບັນທຶກການປຽບທຽບ.

## ໂຄງສ້າງຂອງ repository

- `index.html` ແລະ `scripts/` - ແອັບພລິເຄຊັນ frontend ທີ່ລວມດ້ວຍ Vite.
- `locales/` - ຂໍ້ຄວາມຂອງສ່ວນຕິດຕໍ່ ໜຶ່ງ catalog ຕໍ່ໜຶ່ງພາສາ.
- `public/text/` - ໄຟລ໌ຂໍ້ຄວາມ CST 2,662 ໄຟລ໌ ເປັນອັກສອນສິງຫຼ.
- `public/apparatus/` - critical apparatus ສຳລັບຄຳພີ mūla ຂອງ Vinaya, ສີ່
  nikāya, Khuddaka Nikāya ແລະ Abhidhamma.
- `public/json/` - ຕົ້ນໄມ້ຂອງ Tipiṭaka; `data/` - ດັດຊະນີຫົວຂໍ້, ນະໂຍບາຍບັນນາທິການ ແລະ FAQ.
- `scans/` - ພາບສະແກນໜ້າຂອງສັງຄາຍະນາຄັ້ງທີ 6 (Git LFS).
- `server/` - ເຊີບເວີ Go ສຳລັບການຄົ້ນຫາເຕັມຮູບແບບ, ພາບສະແກນ, ວັດຈະນານຸກົມ ແລະ ລາຍງານ.
- `server-data/` - ຂໍ້ມູນສຳລັບການໃຊ້ງານຈິງ; ດັດຊະນີ FTS ຢູ່ບ່ອນນີ້.

## ການຕິດຕັ້ງ

ການ clone ໃໝ່ສາມາດ build ແລະ ແລ່ນຕົວອ່ານໄດ້: ຂໍ້ຄວາມ, apparatus, ຕົ້ນໄມ້, ໝາຍເຫດ,
catalog ຂອງສ່ວນຕິດຕໍ່, ຟອນ, NCPED, PED ແລະ ວັດຈະນານຸກົມບາລີ–ສິງຫົນສອງສະບັບ ຢູ່ໃນ repository ແລ້ວ. ດັດຊະນີການຄົ້ນຫາ
ເຕັມຮູບແບບສາມາດສ້າງຈາກ repository ໄດ້; ຂໍ້ມູນອື່ນ
(ວັດຈະນານຸກົມ, ຄຳແປ, ພາບສະແກນສະບັບແຫ່ງຊາດ) ມາຈາກພາຍນອກ ແລະ
ເປັນທາງເລືອກ (ເບິ່ງ [ຂໍ້ມູນທາງເລືອກ](#ຂໍ້ມູນທາງເລືອກ)).

### ສິ່ງທີ່ຕ້ອງມີກ່ອນ

- Node.js 22.12 ແລະ npm.
- Go 1.26 ຫຼື ໃໝ່ກວ່າ (ລຸ້ນໃນ `server/go.mod`) ພ້ອມເປີດ CGO ແລະ ມີ C
  compiler ສຳລັບ `mattn/go-sqlite3`.
- Git LFS ສະເພາະສຳລັບພາບສະແກນສັງຄາຍະນາຄັ້ງທີ 6.
- Python 3 ສະເພາະສຳລັບຂໍ້ມູນທາງເລືອກ.

### 1. Clone ແລະ ຕິດຕັ້ງ dependencies

```bash
git clone https://github.com/jorgecaa/collated-tipitaka.git
cd collated-tipitaka
npm install
```

### 2. Build frontend

```bash
npm run build
```

ຜົນການ build ຖືກຂຽນໄວ້ໃນ `dist/` ພ້ອມສຳເນົາ brotli ຂອງແຕ່ລະໄຟລ໌ຂໍ້ຄວາມ. ການ build
ຄັ້ງທຳອິດຈະບີບອັດຄັງຂໍ້ຄວາມທັງໝົດ ແລະ ໃຊ້ເວລາເພີ່ມອີກປະມານ 7 ນາທີ; ການ build
ຄັ້ງຕໍ່ໄປຈະບີບອັດສະເພາະສິ່ງທີ່ປ່ຽນແປງ (ສຳເນົາເກັບໄວ້ໃນ `node_modules/.cache/precompress/`).

### 3. ສ້າງດັດຊະນີການຄົ້ນຫາ

```bash
node tools/search-index/build.mjs
```

ມັນຂຽນ `server-data/db/search.db` (ປະມານ 25 ວິນາທີ). ສ້າງໃໝ່ທຸກຄັ້ງທີ່
`public/text/` ຫຼື `public/apparatus/` ປ່ຽນແປງ. ຖ້າບໍ່ມີມັນ ການຄົ້ນຫາຈະຕອບ
ວ່າບໍ່ມີດັດຊະນີ; ສ່ວນອື່ນຂອງຕົວອ່ານຍັງໃຊ້ໄດ້ປົກກະຕິ.

### 4. ດຶງພາບສະແກນສັງຄາຍະນາຄັ້ງທີ 6 (ທາງເລືອກ)

`scans/` ຖືກຕິດຕາມດ້ວຍ Git LFS ແລະ ບໍ່ຖືກດຶງມາເມື່ອ clone (ປະມານ 790 MB). repository
ສາທາລະນະເກັບສະເພາະ LFS pointer ຂອງພາບເຫຼົ່ານັ້ນ ບໍ່ໄດ້ເກັບຕົວພາບ: ໃຫ້ສຳເນົາ `scans/` ໄປຍັງແຕ່ລະການຕິດຕັ້ງຈາກ
ການຕິດຕັ້ງທີ່ມີຢູ່ແລ້ວ. ໃນກໍລະນີທີ່ remote ໃດໜຶ່ງເກັບພາບໄວ້:

```bash
git lfs pull --include="scans/**"
```

### 5. ແລ່ນເຊີບເວີ

```bash
cd server
go build -o tipitaka_server .
./tipitaka_server -root-path=../
```

`-root-path=../` ບອກເຊີບເວີໃຫ້ຊອກຫາ `dist` ແລະ `server-data` ທຽບກັບ
ໄດເລັກທໍຣີຂອງ binary. ເປີດ <http://localhost:8402> ຫຼັງຈາກເຊີບເວີເລີ່ມແລ້ວ.
ເຊີບເວີບໍ່ເປີດ browser ໃຫ້.

ສຳລັບການພັດທະນາ ໃຫ້ແລ່ນ `npm run dev` (Vite ທີ່ port 5155) ຄຽງຄູ່ກັບເຊີບເວີ: ມັນ
ສົ່ງຄຳຮ້ອງຂໍການຄົ້ນຫາ, ພາບສະແກນ ແລະ ວັດຈະນານຸກົມໄປຍັງ `localhost:8402`.

### Build binary ຂອງເຊີບເວີ

```bash
cd server
go build -o tipitaka_server
```

### ຂໍ້ມູນທາງເລືອກ

ບໍ່ມີໄຟລ໌ໃດໃນນີ້ຢູ່ໃນ repository. ແຕ່ລະຄຸນສົມບັດໃຊ້ໄດ້ໂດຍບໍ່ຕ້ອງມີ
ຄຸນສົມບັດອື່ນ ແລະ ຕົວອ່ານກໍໃຊ້ໄດ້ໂດຍບໍ່ຕ້ອງມີທັງໝົດນີ້.

| ຄຸນສົມບັດ | ຂໍ້ມູນ | Build |
| --- | --- | --- |
| ບັດໄວຍາກອນ ແລະ ແທັບ DPD | `server-data/db/dpd-card.db`, `server-data/db/dpd-panel.db` (DPD, CC BY-NC-SA 4.0) | `python3 tools/dpd/build.py PATH/TO/dpd.db`, ຈາກຖານຂໍ້ມູນ DPD ເຕັມ ([dpd-db releases](https://github.com/digitalpalidictionary/dpd-db/releases)). ຖ້າບໍ່ມີ ບັດຈະບໍ່ປາກົດ ແລະ ແທັບ DPD ຈະຖາມ dpdict.net. |
| ແທັບ Monier-Williams | `server-data/db/mw.db` (CC BY-NC-SA 3.0) | `python3 tools/mw/build.py PATH/TO/mw-gd.zip` ([other-dictionaries releases](https://github.com/digitalpalidictionary/other-dictionaries/releases)) |
| ແທັບ ບາລີ–ມຽນມາ | `server-data/db/pali-myanmar.db` (ບໍ່ໄດ້ລະບຸໃບອະນຸຍາດ) | `node tools/pali-myanmar/build.mjs PATH/TO/dict.db` (ຖານຂໍ້ມູນທີ່ເຊື່ອມຕໍ່ຈາກ [pndaza/pali-myanmar-dictionary](https://github.com/pndaza/pali-myanmar-dictionary)) |
| ແທັບ ບາລີ–ໄທ | `server-data/db/pali-thai.db` (ບໍ່ໄດ້ລະບຸໃບອະນຸຍາດ) | `node tools/pali-thai/build.mjs PATH/TO/BuddhistTermsPiTh-2.4.2` (ສຳເນົາ StarDict ຂອງວັດຈະນານຸກົມຂອງ Noppon Suwanpanich, ຈາກ [nkgen.com](http://www.nkgen.com/buddhist/buddhist.htm)) |
| ຄຳແປຢູ່ກ້ອງແຕ່ລະວັກ | `server-data/translations/` | `python3 tools/translations/build.py PATH/TO/EPITAKA LANG…`, ຈາກ `epitaka.db` ແລະ `epitaka_<lang>.db` ທີ່ແຕກໄຟລ໌ zip ແລ້ວ ([epitaka_app releases](https://github.com/dhammanana/epitaka_app/releases)) |
| ພາບສະແກນສະບັບແຫ່ງຊາດ | `server-data/edition-scans/` | `tools/edition-scans/build.py`, ຈາກ tipitaka-collation-engine ແລະ PDF ຂອງ Siam Rath ແລະ ກຳປູເຈຍ (ເບິ່ງ [ການນຳໃຊ້ຈິງ](#ການນຳໃຊ້ຈິງ)) |

ແທັບ DoP ບໍ່ຕ້ອງການຂໍ້ມູນ: ເຊີບເວີສົ່ງຕໍ່ gandhari.org ດັ່ງນັ້ນຈຶ່ງຕ້ອງການໃຫ້
ເວັບໄຊນັ້ນເຂົ້າເຖິງໄດ້.

ຄັງຂໍ້ຄວາມ, apparatus ແລະ ພາບສະແກນແມ່ນຂໍ້ມູນຂອງຜະລິດຕະພັນ ແລະ ຕ້ອງຮັກສາໄວ້.

## ການນຳໃຊ້ຈິງ

1. Build frontend ດ້ວຍ `npm run build`.
2. Build ເຊີບເວີ Go.
3. Deploy `dist/` (ມີຂໍ້ຄວາມ ແລະ apparatus), `server-data/` (ລວມທັງ
   ດັດຊະນີ FTS) ແລະ `scans/`.
4. ຮັກສາໃຫ້ process ເຮັດວຽກຢູ່ດ້ວຍ systemd; ເບິ່ງ `server/tipitaka_app.service`.

critical apparatus ໃນ `public/apparatus/` ລວມເຖິງສະບັບກຳປູເຈຍ.
ໃຫ້ສ້າງພາບສະແກນແຍກຕ່າງຫາກ ແລະ ສຳເນົາ `server-data/edition-scans/` ໄປຍັງ
ການຕິດຕັ້ງ. ສຳລັບສະບັບຫຼວງໄທ ແລະ ສະບັບກຳປູເຈຍ ໃຫ້ແລ່ນຄຳສັ່ງຕໍ່ໄປນີ້
ໂດຍຕິດຕັ້ງ PyMuPDF, Pillow ແລະ `pdftoppm` ຂອງ Poppler ໄວ້.

```bash
python3 tools/edition-scans/build.py ../tipitaka-collation-engine \
  --se-scans /path/to/siam-rath \
  --ke-scans /path/to/bedok_downloads
```

`tipitaka-collation-engine` ບໍ່ມີຮູບພາບ PTS. ຖ້າບໍ່ມີຮູບເຫຼົ່ານັ້ນ ຄຳສັ່ງຈະຂ້າມພາບສະແກນເຫຼົ່ານັ້ນ.

ເພື່ອເພີ່ມຂໍ້ຄວາມໜ້າເປັນອັກສອນໂຣມັນ ແລະ ຕົວຢ່າງ Mahāsaṅgīti ທີ່ເປັນຂໍ້ຄວາມຢ່າງດຽວ ໃຫ້ແລ່ນ

```bash
python3 tools/edition-scans/build-text.py ../tipitaka-collation-engine
```

ຕົວຢ່າງ Mahāsaṅgīti ໃຊ້ຂໍ້ຄວາມບາລີຈາກ SuttaCentral ແລະ ເຊື່ອມໂຍງໄປຍັງ
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/).

ການມີສື່ຂອງ PTS ຖືກບັນທຶກເປັນແຕ່ລະເຫຼັ້ມໃນ [ນະໂຍບາຍສື່ທີ່ໃຊ້ຮ່ວມກັນ](server/editionscans/pts-media.json).
ຕົວອ່ານ, ເສັ້ນທາງ HTTP ແລະ ສະຄຣິບສົ່ງອອກນຳໃຊ້ນະໂຍບາຍນີ້ກັບແຕ່ລະຮູບແບບ.

## ການກວດສອບ

ແລ່ນການທົດສອບ regression ຂອງຕົວນຳເຂົ້າ XML ດ້ວຍ `node tests/collation-import.test.mjs`.
ບໍ່ມີ linter ຫຼື ຊຸດທົດສອບ browser ອັດຕະໂນມັດ. ໃຫ້ໃຊ້ລາຍການກວດດ້ວຍມືໃນ
`docs/essential-edition/SMOKE.md` ຫຼັງຈາກແຕ່ລະການປ່ຽນແປງ ແລະ ກ່ອນການປ່ອຍ.

## ສິດ ແລະ ໃບອະນຸຍາດ

ໂຄດຕົ້ນສະບັບຂອງຕົວອ່ານ Tipitaka.app ແລະ ການປະກອບສ່ວນດ້ານບັນນາທິການ ມີໃຫ້ພາຍໃຕ້
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/). ໃຫ້ລະບຸ
ແຫຼ່ງທີ່ມາຢ່າງເໝາະສົມ, ເຊື່ອມໂຍງໄປຍັງໃບອະນຸຍາດ ແລະ ລະບຸການປ່ຽນແປງໃດໆ. critical
apparatus ລວມເອົາຂໍ້ມູນການປຽບທຽບຈາກ `tipitaka-collation-engine` ແລະ ຄຳອ່ານຈາກ
ສະບັບທີ່ມັນອ້າງອີງ. ເອກະສານຂອງຜູ້ອື່ນຍັງຄົງຢູ່ພາຍໃຕ້ເງື່ອນໄຂຂອງຕົນເອງ.

[ແຈ້ງການສິດຂອງຕົວອ່ານ](public/help-en.html#rights-and-licenses) ໃຫ້ແຫຼ່ງທີ່ມາ
ແລະ ເງື່ອນໄຂຂອງຄັງຂໍ້ຄວາມ, ພາບຖ່າຍສຳເນົາ ແລະ ວັດຈະນານຸກົມ. [ຕົວແປງອັກສອນ Path Nirvana](scripts/pali-script.js)
ທີ່ສືບທອດມາ ມີແຈ້ງການໃຫ້ໃຊ້ໄດ້ສະເພາະທີ່ບໍ່ແມ່ນເພື່ອການຄ້າ. ໄອຄອນຂອງສ່ວນຕິດຕໍ່ແມ່ນ [Lucide](https://lucide.dev)
([ໃບອະນຸຍາດ ISC](fonts/lucide/LICENSE)).

ຂໍ້ຄວາມ mūla, aṭṭhakathā, ṭīkā ແລະ anuṭīkā ເປັນລຸ້ນພັດທະນາຂອງ
ຂໍ້ຄວາມ VRI ບໍ່ແມ່ນລຸ້ນທີ່ເຜີຍແຜ່ແລ້ວ: ພວກມັນຖືກສ້າງຂຶ້ນໃນເດືອນຕຸລາ 2026 ໂດຍ
`tools/vri-import/` ຈາກຕົ້ນສະບັບ Devanagari ຂອງ VRI ໃນ
[ໄຟລ໌ XML ສາທາລະນະ](https://github.com/VipassanaTech/tipitaka-xml#tipitakaorg-xml-files)
ເຊິ່ງການແກ້ໄຂຄັ້ງຫຼ້າສຸດໃນເວລານັ້ນແມ່ນເດືອນສິງຫາ 2024. apparatus ຖືກປຽບທຽບ
ກັບລຸ້ນດຽວກັນນັ້ນ. ມີແຕ່ຂໍ້ຄວາມ añña
ເທົ່ານັ້ນທີ່ຍັງມາຈາກຄັງຂໍ້ຄວາມທີ່ VRI ມອບໃຫ້ໂຄງການໃນປີ 2018. VRI ເຮັດໃຫ້ໄຟລ໌ XML
ຂອງຕົນໃຊ້ໄດ້ສຳລັບການໃຊ້ທີ່ບໍ່ແມ່ນເພື່ອການຄ້າ ແລະ ຂໍໃຫ້ໂຄງການຕ່າງໆລະບຸ
ເຖິງ Vipassana Research Institute ເມື່ອນຳໄປລວມ.

ວັດຈະນານຸກົມບາລີ–ສິງຫົນຂອງພຸດທະທັດຕະ ແລະ ສຸມັງຄະລະ ໃນ `public/pali-sinhala/` ຖືກສຳເນົາດ້ວຍ `tools/pali-sinhala/build.mjs` ຈາກ [pnfo/pali-sinhala-dictionary](https://github.com/pnfo/pali-sinhala-dictionary) ເຊິ່ງບໍ່ໄດ້ລະບຸໃບອະນຸຍາດ; ພວກມັນຖືກເຜີຍແຜ່ຢູ່ນີ້ດ້ວຍການອະນຸຍາດ.

ແທັບ ບາລີ–ມຽນມາ (Tipiṭaka Pāḷi–Myanmar Dictionary, U Hoke Sein's Pāḷi–Myanmar Dictionary, Dhātvattha ແລະ ລາຍການທາດບາລີພ້ອມຄວາມໝາຍ) ອ່ານ `server-data/db/pali-myanmar.db`, ສ້າງໂດຍ `tools/pali-myanmar/build.mjs` ຈາກຖານຂໍ້ມູນທີ່ [pndaza/pali-myanmar-dictionary](https://github.com/pndaza/pali-myanmar-dictionary) ເຊື່ອມຕໍ່ (`dict.db`, ແປງຈາກ Zawgyi ເປັນ Unicode ດ້ວຍ [Rabbit](https://github.com/Rabbit-Converter/Rabbit-Node), MIT). ທັງ repository ນັ້ນ ແລະ ຖານຂໍ້ມູນບໍ່ໄດ້ລະບຸໃບອະນຸຍາດ, ແລະ ບໍ່ໄດ້ຮັບການອະນຸຍາດ: ໄຟລ໌ນີ້ບໍ່ໄດ້ commit, ແລະ ຕົວອ່ານອ້າງເຖິງແຫຼ່ງທີ່ມາຂອງມັນ.

ແທັບ ບາລີ–ໄທ (Noppon Suwanpanich's Pāḷi–Thai–English Dictionary of Buddhist Terms, พจนานุกรมพระพุทธธรรม บาลี–ไทย–อังกฤษ) ອ່ານ `server-data/db/pali-thai.db`, ສ້າງໂດຍ `tools/pali-thai/build.mjs` ຈາກສຳເນົາ StarDict ຂອງມັນ; ແຫຼ່ງທີ່ມາແມ່ນ [nkgen.com](http://www.nkgen.com/buddhist/buddhist.htm). ສຳເນົາດັ່ງກ່າວບໍ່ໄດ້ລະບຸໃບອະນຸຍາດ ແລະ ໄດ້ຂໍການອະນຸຍາດແລ້ວ: ໄຟລ໌ນີ້ບໍ່ໄດ້ commit, ແລະ ຕົວອ່ານອ້າງເຖິງຜູ້ແຕ່ງ ແລະ ແຫຼ່ງທີ່ມາ.

### ການອະນຸຍາດ ແລະ ໃບອະນຸຍາດທີ່ຕ້ອງກວດສອບ

| ເອກະສານ | ຫຼັກຖານທີ່ຕ້ອງຢືນຢັນ |
| --- | --- |
| ຂໍ້ຄວາມ añña ຈາກຄັງຂໍ້ຄວາມ VRI ປີ 2018 | ເງື່ອນໄຂຂອງການອະນຸຍາດແຍກຕ່າງຫາກສຳລັບໄຟລ໌ເຫຼົ່ານີ້ ເຊິ່ງເປັນໄຟລ໌ດຽວທີ່ບໍ່ໄດ້ສ້າງໃໝ່ຈາກ XML ປັດຈຸບັນຂອງ VRI. |
| *A Dictionary of Pāli* ຂອງ Margaret Cone | ການອະນຸຍາດຂອງ Pali Text Society ທີ່ [Gandhari.org](https://gandhari.org/dop) ອ້າງເຖິງ ຄຸ້ມຄອງການສົ່ງຕໍ່ໜ້າ, ການເຊື່ອງເມນູ ແລະ ການເກັບຄຳຕອບໄວ້ໃນແຄດ ຢູ່ເຊີບເວີອື່ນຫຼືບໍ່. |
| ຄຳແປຂອງ E-Piṭaka | ລຸ້ນທີ່ແນ່ນອນຂອງ[ຖານຂໍ້ມູນທີ່ນຳເຂົ້າ](https://github.com/dhammanana/epitaka_app/releases) ແລະ ໃບອະນຸຍາດຂອງມັນ. ເອກະສານຂອງໂຄງການກ່ອນໜ້ານີ້ບັນທຶກ CC BY-NC 4.0. [ການດາວໂຫຼດ ebook ຂອງ E-Piṭaka](https://epitaka.org/en/download) ລະບຸ CC BY 4.0. |
| ພາບສະແກນສັງຄາຍະນາຄັ້ງທີ 6 ແລະ Buddha Jayanti | ແຫຼ່ງທີ່ມາ ແລະ ເງື່ອນໄຂຂອງແຕ່ລະສຳເນົາດິຈິຕອນ ລວມເຖິງການແຈກຢາຍຜ່ານ repository ສຳລັບພາບສະແກນສັງຄາຍະນາຄັ້ງທີ 6 ແລະ ການສົ່ງຕໍ່ ແລະ ການເກັບແຄດສຳລັບພາບສະແກນ Buddha Jayanti. |
| ພາບສະແກນ Siam Rath ແລະ ກຳປູເຈຍ | ແຈ້ງການເດີມຄຸ້ມຄອງການໂຮສພາບທີ່ແປງແລ້ວໃນເວັບໄຊນີ້ຫຼືບໍ່. |
| ພາບຖ່າຍສຳເນົາ PTS | ພື້ນຖານໃນການໃຫ້ບໍລິການແຕ່ລະສະບັບພິມທີ່ສະແກນ ໂດຍບໍ່ຂຶ້ນກັບໃບອະນຸຍາດຂອງຂໍ້ຄວາມ GRETIL ທີ່ກ່ຽວຂ້ອງ. |
| ວັດຈະນານຸກົມ ບາລີ–ມຽນມາ | ເຈົ້າຂອງສິດຂອງຜົນງານທີ່ພິມ (Tipiṭaka Pāḷi–Myanmar Dictionary, ເຊິ່ງສຳເນົາ StarDict ລະບຸວ່າເປັນຂອງ Department of Religious Affairs ຂອງມຽນມາ (1987), ວັດຈະນານຸກົມຂອງ U Hoke Sein, Dhātvattha) ແລະ ພວກເຂົາອະນຸຍາດໃຫ້ໃຊ້ແບບນີ້ຫຼືບໍ່; ຖານຂໍ້ມູນຂອງ pndaza ບໍ່ໄດ້ລະບຸໃບອະນຸຍາດ. |
| ວັດຈະນານຸກົມ ບາລີ–ໄທ | ການອະນຸຍາດຂອງ Noppon Suwanpanich ໃນການເຜີຍແຜ່ວັດຈະນານຸກົມຂອງລາວໃນເວັບໄຊນີ້ (ຂໍໃນ 2026-12); ສຳເນົາ StarDict ຂອງມັນບໍ່ໄດ້ລະບຸໃບອະນຸຍາດ. |
| ຕົວແປງອັກສອນທີ່ສືບທອດມາ | ການອະນຸຍາດທີ່ນຳໃຊ້ໄດ້ສຳລັບສຳເນົາທີ່ລວມຢູ່ໃນ repository ແລະ ໃຫ້ບໍລິການພ້ອມກັບຕົວອ່ານ. |

### ພາບສະແກນ Tipiṭaka ກຳປູເຈຍ (Kᵉ)

ພາບສະແກນຖືກສ້າງຈາກສຳເນົາ PDF ຂອງ Bedok. ແຈ້ງການການແຈກຢາຍ
ປາກົດຢູ່ໜ້າພິມ 4 ຂອງສຳເນົາຂະໜານຂອງເຫຼັ້ມ 20
(*Majjhimanikāya, Mūlapaṇṇāsaka, Paṭhamabhāga*). ມັນລະບຸ **The Corporate
Body of the Buddha Educational Foundation**, Taipei, ວ່າເປັນຜູ້ພິມ ແລະ
ບໍລິຈາກປຶ້ມ. [ເວັບໄຊຂອງມູນນິທິ](https://www.budaedu.org/)

ແຈ້ງການຂຽນວ່າ “This book is strictly for free distribution, it is not for sale.”
[ແຈ້ງການການແຈກຢາຍຕົ້ນສະບັບ](public/images/ke-distribution-notice.png)

### ພາບສະແກນ Tipiṭaka ຫຼວງໄທ (Sᵉ)

ພາບສະແກນ Siam Rath ມາຈາກຄັງດິຈິຕອນຂອງ
ສຳນັກຊັບພະຍາກອນການຮຽນ ຈຸຬາລົງກອນມະຫາວິທະຍາໄລ. [ບັນທຶກລາຍການ Siam Rath](https://digiverse.chula.ac.th/Info/item/dc:3225)

ລາຍນ້ຳຂຽນວ່າ “For educational and research purposes only”. ຕົວຢ່າງ
ຈາກເຫຼັ້ມ 1 ຍັງສະແດງວັນໝົດອາຍຸ 26 ທັນວາ 2026.
[ແຈ້ງການການໃຊ້ຕົ້ນສະບັບ](public/images/se-use-notice.jpg)

### Pali Text Society (Eᵉ)

ນະໂຍບາຍສື່ຄວບຄຸມການມີຂອງພາບຖ່າຍສຳເນົາ ແລະ ຂໍ້ຄວາມແຍກຕ່າງຫາກ. ຂໍ້ຄວາມ
ດິຈິຕອນອີງຕາມ GRETIL, © Pali Text Society ແລະ
Dhammakaya Foundation, 2015, ພ້ອມການແກ້ໄຂ ແລະ ການຈັດຮູບແບບໂດຍ `tipitaka-collation-engine`.
[ແຫຼ່ງ GRETIL](https://gretil.sub.uni-goettingen.de/gretil.html) · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
