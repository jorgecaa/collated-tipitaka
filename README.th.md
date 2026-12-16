# A Collated Tipiṭaka

[Español](README.es.md) · [বাংলা](README.bn.md) · [हिन्दी](README.hi.md) · [ខ្មែរ](README.km.md) · [ລາວ](README.lo.md) · [မြန်မာ](README.my.md) · [සිංහල](README.si.md) · [ไทย](README.th.md)

โปรแกรมอ่านฉบับสอบทานของ Chaṭṭha Saṅgāyana Tipiṭaka: คัมภีร์ mūla, aṭṭhakathā,
ṭīkā, anuṭīkā และ añña ครบถ้วน พร้อมหมายเหตุ แท็กหน้า ปริจเฉทวิเคราะห์ของฉบับ
ประจำชาติ (Buddha Jayanti, Pali Text Society, ฉบับหลวงไทย, ฉบับกัมพูชา) และ
Mahāsaṅgīti ภาพสแกน Sixth Council ของพม่า อักษรแสดงผลภาษาบาลีแปดแบบ การค้นหา
เต็มข้อความ บัตรไวยากรณ์ และแผงพจนานุกรม ส่วนติดต่อผู้ใช้แปลเป็นหลายภาษา

ฉบับนี้ไม่มีตัวแปลงอักษรหรือชุดติดตั้งสำหรับเดสก์ท็อป/Android

**โทรศัพท์และแท็บเล็ต:** ยังไม่รับประกันการรองรับสมาร์ตโฟนและแท็บเล็ต และจะมีการทบทวนในอนาคต

## ซอฟต์แวร์สอบทาน

ปริจเฉทวิเคราะห์จัดทำโดยโปรแกรมแยกต่างหาก คือ
[`tipitaka-collation-engine`](https://github.com/jorgecaa/tipitaka-collation-engine)
ซึ่งเปิดเผยต่อสาธารณะ

ตลอดทั้งคลังข้อความ ผู้อ่านแสดงแถวการอ่านที่ต่างกัน 168,073 แถว และแถวทั้งหมด 202,814 แถวในตาราง Variants ของการ์ดปริจเฉทวิเคราะห์

## โครงสร้างของคลัง

- `index.html` และ `scripts/` - แอปพลิเคชันส่วนหน้าที่รวมด้วย Vite
- `locales/` - ข้อความส่วนติดต่อผู้ใช้ หนึ่งแคตตาล็อกต่อหนึ่งภาษา
- `public/text/` - ไฟล์ข้อความ CST จำนวน 2,662 ไฟล์ในอักษรสิงหล
- `public/apparatus/` - ปริจเฉทวิเคราะห์สำหรับคัมภีร์ mūla ของ Vinaya,
  สี่ nikāya, Khuddaka Nikāya และ Abhidhamma
- `public/json/` - แผนผัง Tipiṭaka; `data/` - ดัชนีชื่อ นโยบายบรรณาธิกรณ์ และคำถามที่พบบ่อย
- `scans/` - ภาพสแกนหน้า Sixth Council (Git LFS)
- `server/` - เซิร์ฟเวอร์ Go สำหรับการค้นหาเต็มข้อความ ภาพสแกน พจนานุกรม และรายงาน
- `server-data/` - ข้อมูลสำหรับระบบใช้งานจริง; ดัชนี FTS อยู่ที่นี่

## การติดตั้ง

โคลนใหม่สามารถสร้างและรันโปรแกรมอ่านได้ทันที: ข้อความ ปริจเฉทวิเคราะห์ แผนผัง
หมายเหตุ แคตตาล็อกส่วนติดต่อผู้ใช้ ฟอนต์ NCPED PED และพจนานุกรมบาลี–สิงหลสองเล่มอยู่ในคลังแล้ว
ดัชนีการค้นหาเต็มข้อความสร้างได้จากคลัง ส่วนข้อมูลอื่น ๆ
(พจนานุกรม คำแปล ภาพสแกนของฉบับประจำชาติ) มาจากภายนอกและเป็นข้อมูลเสริม
(ดู [ข้อมูลเสริม](#ข้อมูลเสริม))

### สิ่งที่ต้องมีก่อน

- Node.js 22.12 และ npm
- Go 1.26 หรือใหม่กว่า (เวอร์ชันใน `server/go.mod`) โดยเปิดใช้ CGO และมีตัวคอมไพล์ C
  สำหรับ `mattn/go-sqlite3`
- Git LFS เฉพาะสำหรับภาพสแกน Sixth Council
- Python 3 เฉพาะสำหรับข้อมูลเสริม

### 1. โคลนและติดตั้งไลบรารีที่ต้องใช้

```bash
git clone https://github.com/jorgecaa/collated-tipitaka.git
cd collated-tipitaka
npm install
```

### 2. สร้างส่วนหน้า

```bash
npm run build
```

ผลการสร้างถูกเขียนลงใน `dist/` พร้อมสำเนา brotli ของไฟล์ข้อความแต่ละไฟล์
การสร้างครั้งแรกจะบีบอัดคลังข้อความทั้งหมดและใช้เวลาเพิ่มขึ้นประมาณ 7 นาที
การสร้างครั้งต่อไปจะบีบอัดเฉพาะส่วนที่เปลี่ยน (สำเนาเก็บไว้ใน `node_modules/.cache/precompress/`)

### 3. สร้างดัชนีการค้นหา

```bash
node tools/search-index/build.mjs
```

คำสั่งนี้เขียน `server-data/db/search.db` (ประมาณ 25 วินาที) ควรสร้างใหม่ทุกครั้งที่
`public/text/` หรือ `public/apparatus/` เปลี่ยน หากไม่มีไฟล์นี้ การค้นหาจะตอบว่า
ไม่มีดัชนี ส่วนอื่นของโปรแกรมอ่านยังใช้งานได้

### 4. ดึงภาพสแกน Sixth Council (ไม่บังคับ)

`scans/` ถูกติดตามด้วย Git LFS และจะไม่ถูกดึงมาเมื่อโคลน (ประมาณ 790 MB) คลังสาธารณะ
เก็บเฉพาะตัวชี้ LFS ของภาพ ไม่ได้เก็บตัวภาพ: ให้คัดลอก `scans/` ไปยังแต่ละเครื่อง
จากเครื่องที่มีอยู่แล้ว ในกรณีที่ remote ใดเก็บภาพไว้:

```bash
git lfs pull --include="scans/**"
```

### 5. รันเซิร์ฟเวอร์

```bash
cd server
go build -o tipitaka_server .
./tipitaka_server -root-path=../
```

`-root-path=../` บอกเซิร์ฟเวอร์ให้มองหา `dist` และ `server-data` โดยเทียบกับไดเรกทอรี
ของไบนารี เปิด <http://localhost:8402> หลังเซิร์ฟเวอร์เริ่มทำงาน
เซิร์ฟเวอร์ไม่เปิดเบราว์เซอร์ให้

สำหรับการพัฒนา ให้รัน `npm run dev` (Vite บนพอร์ต 5155) ควบคู่กับเซิร์ฟเวอร์:
Vite จะส่งคำขอค้นหา ภาพสแกน และพจนานุกรมไปยัง `localhost:8402`

### สร้างไบนารีของเซิร์ฟเวอร์

```bash
cd server
go build -o tipitaka_server
```

### ข้อมูลเสริม

ไฟล์เหล่านี้ไม่มีอยู่ในคลัง แต่ละฟีเจอร์ทำงานได้โดยไม่ต้องมีฟีเจอร์อื่น
และโปรแกรมอ่านทำงานได้แม้ไม่มีข้อมูลเหล่านี้เลย

| ฟีเจอร์ | ข้อมูล | การสร้าง |
| --- | --- | --- |
| บัตรไวยากรณ์และแท็บ DPD | `server-data/db/dpd-card.db`, `server-data/db/dpd-panel.db` (DPD, CC BY-NC-SA 4.0) | `python3 tools/dpd/build.py PATH/TO/dpd.db` จากฐานข้อมูล DPD ฉบับเต็ม ([dpd-db releases](https://github.com/digitalpalidictionary/dpd-db/releases)) หากไม่มี บัตรจะไม่ปรากฏ และแท็บ DPD จะสอบถาม dpdict.net |
| แท็บ Monier-Williams | `server-data/db/mw.db` (CC BY-NC-SA 3.0) | `python3 tools/mw/build.py PATH/TO/mw-gd.zip` ([other-dictionaries releases](https://github.com/digitalpalidictionary/other-dictionaries/releases)) |
| แท็บบาลี–พม่า | `server-data/db/pali-myanmar.db` (ไม่ระบุสัญญาอนุญาต) | `node tools/pali-myanmar/build.mjs PATH/TO/dict.db` (ฐานข้อมูลที่ลิงก์จาก [pndaza/pali-myanmar-dictionary](https://github.com/pndaza/pali-myanmar-dictionary)) |
| แท็บบาลี–ไทย | `server-data/db/pali-thai.db` (ไม่ระบุสัญญาอนุญาต) | `node tools/pali-thai/build.mjs PATH/TO/BuddhistTermsPiTh-2.4.2` (สำเนา StarDict ของพจนานุกรม Noppon Suwanpanich จาก [nkgen.com](http://www.nkgen.com/buddhist/buddhist.htm)) |
| คำแปลใต้แต่ละย่อหน้า | `server-data/translations/` | `python3 tools/translations/build.py PATH/TO/EPITAKA LANG…` จาก `epitaka.db` และ `epitaka_<lang>.db` ที่แตกไฟล์แล้ว ([epitaka_app releases](https://github.com/dhammanana/epitaka_app/releases)) |
| ภาพสแกนของฉบับประจำชาติ | `server-data/edition-scans/` | `tools/edition-scans/build.py` จาก tipitaka-collation-engine และ PDF ของ Siam Rath และฉบับกัมพูชา (ดู [การติดตั้งใช้งานจริง](#การติดตั้งใช้งานจริง)) |

แท็บ DoP ไม่ต้องมีข้อมูล: เซิร์ฟเวอร์ส่งต่อ gandhari.org จึงต้องเข้าถึงเว็บไซต์นั้นได้

คลังข้อความ ปริจเฉทวิเคราะห์ และภาพสแกนเป็นข้อมูลของผลิตภัณฑ์และต้องเก็บรักษาไว้

## การติดตั้งใช้งานจริง

1. สร้างส่วนหน้าด้วย `npm run build`
2. สร้างเซิร์ฟเวอร์ Go
3. นำ `dist/` (มีข้อความและปริจเฉทวิเคราะห์) `server-data/` (รวมดัชนี FTS) และ
   `scans/` ไปติดตั้ง
4. คงให้กระบวนการทำงานอยู่ด้วย systemd; ดู `server/tipitaka_app.service`

ปริจเฉทวิเคราะห์ใน `public/apparatus/` รวมฉบับกัมพูชาไว้ด้วย
ให้สร้างภาพสแกนแยกต่างหากและคัดลอก `server-data/edition-scans/` ไปยังเครื่องที่ติดตั้ง
สำหรับฉบับหลวงไทยและฉบับกัมพูชา ให้รันคำสั่งต่อไปนี้ โดยติดตั้ง PyMuPDF, Pillow
และ `pdftoppm` ของ Poppler ไว้

```bash
python3 tools/edition-scans/build.py ../tipitaka-collation-engine \
  --se-scans /path/to/siam-rath \
  --ke-scans /path/to/bedok_downloads
```

`tipitaka-collation-engine` ไม่มีภาพของ PTS หากไม่มีภาพเหล่านั้น คำสั่งจะข้ามภาพสแกนดังกล่าว

หากต้องการเพิ่มข้อความหน้าในอักษรโรมันและภาพตัวอย่างเฉพาะข้อความของ Mahāsaṅgīti ให้รัน

```bash
python3 tools/edition-scans/build-text.py ../tipitaka-collation-engine
```

ภาพตัวอย่างของ Mahāsaṅgīti ใช้ข้อความบาลีจาก SuttaCentral และเชื่อมโยงไปยัง
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)

ความพร้อมใช้งานของสื่อ PTS บันทึกไว้ต่อเล่มใน [นโยบายสื่อที่ใช้ร่วมกัน](server/editionscans/pts-media.json)
โปรแกรมอ่าน เส้นทาง HTTP และสคริปต์ส่งออกใช้นโยบายนี้กับแต่ละรูปแบบ

## การตรวจสอบ

รันการทดสอบถดถอยของตัวนำเข้า XML ด้วย `node tests/collation-import.test.mjs`
ไม่มี linter หรือชุดทดสอบเบราว์เซอร์อัตโนมัติ ให้ใช้รายการตรวจสอบด้วยมือใน
`docs/essential-edition/SMOKE.md` หลังการเปลี่ยนแปลงทุกครั้งและก่อนการเผยแพร่

## สิทธิและสัญญาอนุญาต

โค้ดต้นฉบับของโปรแกรมอ่านและงานบรรณาธิกรณ์ของ Tipitaka.app เผยแพร่ภายใต้
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
โปรดให้เครดิตอย่างเหมาะสม ใส่ลิงก์ไปยังสัญญาอนุญาต และระบุการเปลี่ยนแปลงใด ๆ
ปริจเฉทวิเคราะห์รวมข้อมูลการสอบทานจาก `tipitaka-collation-engine` และปาฐะจากฉบับที่อ้างถึง
วัสดุของบุคคลที่สามยังคงอยู่ภายใต้เงื่อนไขของตนเอง

[ประกาศสิทธิของโปรแกรมอ่าน](public/help-en.html#rights-and-licenses) ระบุแหล่งที่มา
และเงื่อนไขของคลังข้อความ ภาพจำลอง และพจนานุกรม
[ตัวแปลง Path Nirvana](scripts/pali-script.js) ที่สืบทอดมามีประกาศการใช้งาน
เชิงไม่แสวงหากำไร ไอคอนของส่วนติดต่อผู้ใช้คือ [Lucide](https://lucide.dev)
([สัญญาอนุญาต ISC](fonts/lucide/LICENSE))

ข้อความ mūla, aṭṭhakathā, ṭīkā และ anuṭīkā เป็นเวอร์ชันพัฒนาของข้อความของ VRI
ไม่ใช่รุ่นที่เผยแพร่: สร้างขึ้นในเดือนตุลาคม 2026 โดย `tools/vri-import/`
จากต้นฉบับอักษรเทวนาครีของ
[ไฟล์ XML สาธารณะ](https://github.com/VipassanaTech/tipitaka-xml#tipitakaorg-xml-files)
ของ VRI ซึ่งการแก้ไขครั้งล่าสุดในเวลานั้นลงวันที่สิงหาคม 2024 ปริจเฉทวิเคราะห์
สอบทานกับเวอร์ชันเดียวกันนี้ มีเพียงข้อความ añña เท่านั้นที่ยังมาจากคลังข้อความที่
VRI มอบให้โครงการในปี 2018 VRI เปิดให้ใช้ไฟล์ XML ของตนเพื่อการไม่แสวงหากำไร
และขอให้โครงการที่นำไปใช้ให้เครดิตแก่ Vipassana Research Institute

พจนานุกรมบาลี–สิงหลของพุทธทัตตะและสุมังคละใน `public/pali-sinhala/` คัดลอกโดย `tools/pali-sinhala/build.mjs` จาก [pnfo/pali-sinhala-dictionary](https://github.com/pnfo/pali-sinhala-dictionary) ซึ่งไม่ระบุสัญญาอนุญาต เผยแพร่ที่นี่โดยได้รับอนุญาต

แท็บบาลี–พม่า (Tipiṭaka Pāḷi–Myanmar Dictionary, U Hoke Sein's Pāḷi–Myanmar Dictionary, Dhātvattha และรายการธาตุบาลีพร้อมความหมาย) อ่าน `server-data/db/pali-myanmar.db` ซึ่งสร้างโดย `tools/pali-myanmar/build.mjs` จากฐานข้อมูลที่ [pndaza/pali-myanmar-dictionary](https://github.com/pndaza/pali-myanmar-dictionary) ลิงก์ไว้ (`dict.db` แปลงจาก Zawgyi เป็น Unicode ด้วย [Rabbit](https://github.com/Rabbit-Converter/Rabbit-Node), MIT) ทั้งคลังและฐานข้อมูลนั้นไม่ระบุสัญญาอนุญาต และยังไม่ได้รับอนุญาต ไฟล์ไม่ได้ commit และโปรแกรมอ่านระบุแหล่งที่มา

แท็บบาลี–ไทย (Noppon Suwanpanich's Pāḷi–Thai–English Dictionary of Buddhist Terms, พจนานุกรมพระพุทธธรรม บาลี–ไทย–อังกฤษ) อ่าน `server-data/db/pali-thai.db` ซึ่งสร้างโดย `tools/pali-thai/build.mjs` จากสำเนา StarDict ของพจนานุกรมนั้น แหล่งที่มาคือ [nkgen.com](http://www.nkgen.com/buddhist/buddhist.htm) สำเนานั้นไม่ระบุสัญญาอนุญาตและได้ขออนุญาตแล้ว ไฟล์ไม่ได้ commit และโปรแกรมอ่านระบุผู้แต่งและแหล่งที่มา

### การอนุญาตและสัญญาอนุญาตที่ต้องตรวจสอบ

| วัสดุ | หลักฐานที่ต้องยืนยัน |
| --- | --- |
| ข้อความ añña จากคลังข้อความ VRI ปี 2018 | เงื่อนไขของการอนุญาตแยกต่างหากสำหรับไฟล์เหล่านี้ ซึ่งเป็นไฟล์เดียวที่ไม่ได้สร้างใหม่จาก XML ปัจจุบันของ VRI |
| *A Dictionary of Pāli* ของ Margaret Cone | การอนุญาตของ Pali Text Society ที่ [Gandhari.org](https://gandhari.org/dop) อ้างถึงครอบคลุมการส่งต่อหน้า การซ่อนเมนู และการแคชคำตอบบนเซิร์ฟเวอร์อื่นหรือไม่ |
| คำแปล E-Piṭaka | เวอร์ชันที่แน่นอนของ[ชุดฐานข้อมูลที่นำเข้า](https://github.com/dhammanana/epitaka_app/releases)และสัญญาอนุญาตของมัน เอกสารโครงการก่อนหน้านี้บันทึกว่าเป็น CC BY-NC 4.0 [หน้าดาวน์โหลดอีบุ๊กของ E-Piṭaka](https://epitaka.org/en/download) ระบุ CC BY 4.0 |
| ภาพสแกน Sixth Council และ Buddha Jayanti | แหล่งที่มาและเงื่อนไขของสำเนาดิจิทัลแต่ละชุด รวมถึงการเผยแพร่ผ่านคลังสำหรับภาพสแกน Sixth Council และการส่งต่อและแคชสำหรับภาพสแกน Buddha Jayanti |
| ภาพสแกน Siam Rath และฉบับกัมพูชา | ประกาศเดิมครอบคลุมการโฮสต์ภาพที่แปลงแล้วบนไซต์นี้หรือไม่ |
| ภาพจำลอง PTS | เหตุผลรองรับการให้บริการแต่ละฉบับพิมพ์ที่สแกน โดยไม่ขึ้นกับสัญญาอนุญาตของข้อความ GRETIL ที่ตรงกัน |
| พจนานุกรมบาลี–พม่า | ผู้ถือสิทธิ์ของงานตีพิมพ์ (Tipiṭaka Pāḷi–Myanmar Dictionary ซึ่งสำเนา StarDict ระบุว่าเป็นของ Department of Religious Affairs ของพม่า (1987), พจนานุกรมของ U Hoke Sein, Dhātvattha) และว่าได้รับอนุญาตให้ใช้เช่นนี้หรือไม่ ฐานข้อมูลของ pndaza ไม่ระบุสัญญาอนุญาต |
| พจนานุกรมบาลี–ไทย | การอนุญาตของ Noppon Suwanpanich ให้เผยแพร่พจนานุกรมของเขาบนไซต์นี้ (ขอเมื่อ 2026-12) สำเนา StarDict ของเขาไม่ระบุสัญญาอนุญาต |
| ตัวแปลงที่สืบทอดมา | การอนุญาตที่ใช้บังคับกับสำเนาที่รวมอยู่ในคลังและให้บริการพร้อมโปรแกรมอ่าน |

### ภาพสแกน Tipiṭaka ฉบับกัมพูชา (Kᵉ)

ภาพสแกนเรนเดอร์จากสำเนา PDF ของ Bedok ประกาศการแจกจ่ายปรากฏบนหน้าพิมพ์ที่ 4
ของสำเนาคู่ขนานของเล่มที่ 20
(*Majjhimanikāya, Mūlapaṇṇāsaka, Paṭhamabhāga*) ซึ่งระบุว่า
**The Corporate Body of the Buddha Educational Foundation** กรุงไทเป
เป็นผู้พิมพ์และบริจาคหนังสือเล่มนี้ [เว็บไซต์ของมูลนิธิ](https://www.budaedu.org/)

ประกาศระบุว่า “This book is strictly for free distribution, it is not for sale.”
[ประกาศการแจกจ่ายต้นฉบับ](public/images/ke-distribution-notice.png)

### ภาพสแกน Tipiṭaka ฉบับหลวงไทย (Sᵉ)

ภาพสแกน Siam Rath มาจากคลังดิจิทัลของสำนักทรัพยากรการเรียนรู้
จุฬาลงกรณ์มหาวิทยาลัย [ระเบียนรายการ Siam Rath](https://digiverse.chula.ac.th/Info/item/dc:3225)

ลายน้ำระบุว่า “For educational and research purposes only” ตัวอย่างจากเล่มที่ 1
ยังแสดงวันหมดอายุ 26 ธันวาคม 2026
[ประกาศการใช้ต้นฉบับ](public/images/se-use-notice.jpg)

### Pali Text Society (Eᵉ)

นโยบายสื่อควบคุมความพร้อมใช้งานของภาพจำลองและข้อความแยกจากกัน
ข้อความดิจิทัลอิงจาก GRETIL, © Pali Text Society และ
Dhammakaya Foundation, 2015 โดยมีการแก้ไขและจัดรูปแบบโดย `tipitaka-collation-engine`
[แหล่งที่มา GRETIL](https://gretil.sub.uni-goettingen.de/gretil.html) · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
