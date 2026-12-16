# A Collated Tipiṭaka

[Español](README.es.md) · [বাংলা](README.bn.md) · [हिन्दी](README.hi.md) · [ខ្មែរ](README.km.md) · [ລາວ](README.lo.md) · [မြန်မာ](README.my.md) · [සිංහල](README.si.md) · [ไทย](README.th.md)

Chaṭṭha Saṅgāyana Tipiṭaka-র একটি পাঠ-মিলানকৃত সংস্করণের পাঠক-অ্যাপ: সম্পূর্ণ mūla,
aṭṭhakathā, ṭīkā, anuṭīkā ও añña পাঠ, সঙ্গে টীকা, পৃষ্ঠা-চিহ্ন, জাতীয় সংস্করণগুলোর
(Buddha Jayanti, Pali Text Society, থাই রাজকীয়, কম্বোডীয়) ও Mahāsaṅgīti-র সমালোচনামূলক
পাঠভেদ তালিকা, মিয়ানমারের ষষ্ঠ সঙ্গীতির স্ক্যান, আটটি পালি প্রদর্শন-লিপি, সম্পূর্ণ-পাঠ
অনুসন্ধান, একটি ব্যাকরণ-কার্ড ও একটি অভিধান-প্যানেল। ইন্টারফেস একাধিক ভাষায় অনূদিত।

এই সংস্করণে লিপি-রূপান্তরক বা ডেস্কটপ/Android প্যাকেজিং নেই।

**ফোন ও ট্যাবলেট:** স্মার্টফোন ও ট্যাবলেটে ঠিকভাবে কাজ করার নিশ্চয়তা এখনও নেই; ভবিষ্যতে এটি পর্যালোচনা করা হবে।

## পাঠ-মিলান সফটওয়্যার

সমালোচনামূলক পাঠভেদ তালিকা তৈরি করে একটি আলাদা প্রোগ্রাম:
[`tipitaka-collation-engine`](https://github.com/jorgecaa/tipitaka-collation-engine)।
এটি সর্বজনীন।

সমগ্র করপাস জুড়ে পাঠকটি যন্ত্রাংশ কার্ডের Variants সারণিতে ১৬৮,০৭৩টি পাঠভেদ-পাঠ সারি এবং মোট ২০২,৮১৪টি সারি দেখায়।

## রিপোজিটরির গঠন

- `index.html` ও `scripts/` - Vite দিয়ে বান্ডল করা ফ্রন্টএন্ড অ্যাপ্লিকেশন।
- `locales/` - ইন্টারফেসের পাঠ, প্রতি ভাষায় একটি ক্যাটালগ।
- `public/text/` - সিংহলি লিপিতে 2,662টি CST পাঠ-ফাইল।
- `public/apparatus/` - Vinaya, চার nikāya, Khuddaka Nikāya ও Abhidhamma-র mūla
  পাঠগুলোর সমালোচনামূলক পাঠভেদ তালিকা।
- `public/json/` - Tipiṭaka-র বৃক্ষ; `data/` - শিরোনাম-সূচি, সম্পাদকীয় নীতি ও FAQ।
- `scans/` - ষষ্ঠ সঙ্গীতির পৃষ্ঠা-স্ক্যান (Git LFS)।
- `server/` - সম্পূর্ণ-পাঠ অনুসন্ধান, স্ক্যান, অভিধান ও প্রতিবেদনের জন্য Go সার্ভার।
- `server-data/` - উৎপাদন-ডেটা; FTS সূচি এখানে থাকে।

## ইনস্টলেশন

একটি নতুন ক্লোনেই পাঠক-অ্যাপ বিল্ড হয় ও চলে: পাঠ, পাঠভেদ তালিকা, বৃক্ষ, টীকা,
ইন্টারফেস-ক্যাটালগ, ফন্ট, NCPED, PED ও দুটি পালি–সিংহলি অভিধান রিপোজিটরিতেই আছে। সম্পূর্ণ-পাঠ অনুসন্ধানের
সূচি রিপোজিটরি থেকেই তৈরি করা যায়; বাকি ডেটা (অভিধান, অনুবাদ, জাতীয় সংস্করণগুলোর
স্ক্যান) রিপোজিটরির বাইরে থেকে আসে এবং ঐচ্ছিক ([ঐচ্ছিক ডেটা](#ঐচ্ছিক-ডেটা) দেখুন)।

### পূর্বশর্ত

- Node.js 22.12 ও npm।
- Go 1.26 বা নতুন (`server/go.mod`-এ উল্লিখিত সংস্করণ), CGO চালু ও একটি C
  কম্পাইলারসহ, `mattn/go-sqlite3`-এর জন্য।
- Git LFS, কেবল ষষ্ঠ সঙ্গীতির স্ক্যানের জন্য।
- Python 3, কেবল ঐচ্ছিক ডেটার জন্য।

### 1. ক্লোন করুন ও নির্ভরতাগুলো ইনস্টল করুন

```bash
git clone https://github.com/jorgecaa/collated-tipitaka.git
cd collated-tipitaka
npm install
```

### 2. ফ্রন্টএন্ড বিল্ড করুন

```bash
npm run build
```

বিল্ড `dist/`-এ লেখা হয়, প্রতিটি পাঠ-ফাইলের একটি brotli কপিসহ। প্রথম বিল্ডে সমগ্র
পাঠভাণ্ডার সংকুচিত হয় এবং প্রায় 7 মিনিট বেশি লাগে; পরের বিল্ডগুলো কেবল যা বদলেছে তা
সংকুচিত করে (কপিগুলো `node_modules/.cache/precompress/`-এ রাখা হয়)।

### 3. অনুসন্ধান-সূচি তৈরি করুন

```bash
node tools/search-index/build.mjs
```

এটি `server-data/db/search.db` লেখে (প্রায় 25 সেকেন্ড)। `public/text/` বা
`public/apparatus/` বদলালেই এটি আবার তৈরি করুন। এটি না থাকলে অনুসন্ধান জানায় যে
সূচি নেই; পাঠক-অ্যাপের বাকি অংশ কাজ করে।

### 4. ষষ্ঠ সঙ্গীতির স্ক্যান আনুন (ঐচ্ছিক)

`scans/` Git LFS দিয়ে ট্র্যাক করা এবং ক্লোনের সময় আনা হয় না (প্রায় 790 MB)। প্রকাশ্য
রিপোজিটরিতে কেবল সেগুলোর LFS পয়েন্টার থাকে, ছবি থাকে না: `scans/` প্রতিটি ইনস্টলে একটি
বিদ্যমান ইনস্টল থেকে কপি করুন। যেখানে কোনো রিমোটে ছবিগুলো আছে:

```bash
git lfs pull --include="scans/**"
```

### 5. সার্ভার চালান

```bash
cd server
go build -o tipitaka_server .
./tipitaka_server -root-path=../
```

`-root-path=../` সার্ভারকে বলে `dist` ও `server-data` খুঁজতে বাইনারির ডিরেক্টরির
সাপেক্ষে। সার্ভার চালু হলে <http://localhost:8402> খুলুন। সার্ভার ব্রাউজার খোলে না।

ডেভেলপমেন্টের জন্য সার্ভারের পাশাপাশি `npm run dev` (পোর্ট 5155-এ Vite) চালান: এটি
অনুসন্ধান, স্ক্যান ও অভিধানের অনুরোধ `localhost:8402`-এ পাঠায়।

### সার্ভার বাইনারি বিল্ড করুন

```bash
cd server
go build -o tipitaka_server
```

### ঐচ্ছিক ডেটা

এই ফাইলগুলোর কোনোটিই রিপোজিটরিতে নেই। প্রতিটি বৈশিষ্ট্য অন্যগুলো ছাড়াই কাজ করে, এবং
এগুলোর কোনোটি ছাড়াই পাঠক-অ্যাপ কাজ করে।

| বৈশিষ্ট্য | ডেটা | নির্মাণ |
| --- | --- | --- |
| ব্যাকরণ-কার্ড ও DPD ট্যাব | `server-data/db/dpd-card.db`, `server-data/db/dpd-panel.db` (DPD, CC BY-NC-SA 4.0) | `python3 tools/dpd/build.py PATH/TO/dpd.db`, একটি সম্পূর্ণ DPD ডেটাবেস থেকে ([dpd-db releases](https://github.com/digitalpalidictionary/dpd-db/releases))। এগুলো ছাড়া কার্ড দেখা যায় না এবং DPD ট্যাব dpdict.net-কে জিজ্ঞেস করে। |
| Monier-Williams ট্যাব | `server-data/db/mw.db` (CC BY-NC-SA 3.0) | `python3 tools/mw/build.py PATH/TO/mw-gd.zip` ([other-dictionaries releases](https://github.com/digitalpalidictionary/other-dictionaries/releases)) |
| পালি–মিয়ানমার ট্যাব | `server-data/db/pali-myanmar.db` (কোনো লাইসেন্স উল্লেখ নেই) | `node tools/pali-myanmar/build.mjs PATH/TO/dict.db` ([pndaza/pali-myanmar-dictionary](https://github.com/pndaza/pali-myanmar-dictionary)-তে লিংক করা ডেটাবেস) |
| পালি–থাই ট্যাব | `server-data/db/pali-thai.db` (কোনো লাইসেন্স উল্লেখ নেই) | `node tools/pali-thai/build.mjs PATH/TO/BuddhistTermsPiTh-2.4.2` (Noppon Suwanpanich-এর অভিধানের StarDict কপি, [nkgen.com](http://www.nkgen.com/buddhist/buddhist.htm) থেকে) |
| প্রতিটি অনুচ্ছেদের নিচে অনুবাদ | `server-data/translations/` | `python3 tools/translations/build.py PATH/TO/EPITAKA LANG…`, আনজিপ করা `epitaka.db` ও `epitaka_<lang>.db` থেকে ([epitaka_app releases](https://github.com/dhammanana/epitaka_app/releases)) |
| জাতীয় সংস্করণগুলোর স্ক্যান | `server-data/edition-scans/` | `tools/edition-scans/build.py`, tipitaka-collation-engine এবং Siam Rath ও কম্বোডীয় PDF থেকে ([ডিপ্লয়মেন্ট](#ডিপ্লয়মেন্ট) দেখুন) |

DoP ট্যাবের কোনো ডেটা লাগে না: সার্ভার gandhari.org রিলে করে, তাই সেই সাইট পৌঁছানোযোগ্য
থাকা দরকার।

পাঠভাণ্ডার, পাঠভেদ তালিকা ও স্ক্যান হলো প্রকল্পের মূল ডেটা এবং এগুলো সংরক্ষণ করতে হবে।

## ডিপ্লয়মেন্ট

1. `npm run build` দিয়ে ফ্রন্টএন্ড বিল্ড করুন।
2. Go সার্ভার বিল্ড করুন।
3. `dist/` (এতে পাঠ ও পাঠভেদ তালিকা আছে), `server-data/` (FTS সূচিসহ) ও `scans/`
   ডিপ্লয় করুন।
4. systemd দিয়ে প্রসেস চালু রাখুন; `server/tipitaka_app.service` দেখুন।

`public/apparatus/`-এর সমালোচনামূলক পাঠভেদ তালিকায় কম্বোডীয় সংস্করণ অন্তর্ভুক্ত।
স্ক্যান-ছবিগুলো আলাদাভাবে বিল্ড করুন এবং `server-data/edition-scans/` ইনস্টলেশনে কপি
করুন। থাই রাজকীয় ও কম্বোডীয় সংস্করণের জন্য PyMuPDF, Pillow ও Poppler-এর `pdftoppm`
ইনস্টল রেখে নিচের কমান্ডটি চালান।

```bash
python3 tools/edition-scans/build.py ../tipitaka-collation-engine \
  --se-scans /path/to/siam-rath \
  --ke-scans /path/to/bedok_downloads
```

`tipitaka-collation-engine`-এ PTS-এর ছবিগুলো নেই। সেগুলো ছাড়া কমান্ডটি ওই স্ক্যানগুলো বাদ দেয়।

রোমান-লিপির পৃষ্ঠা-পাঠ ও কেবল-পাঠ Mahāsaṅgīti প্রিভিউ যোগ করতে চালান

```bash
python3 tools/edition-scans/build-text.py ../tipitaka-collation-engine
```

Mahāsaṅgīti প্রিভিউগুলো SuttaCentral-এর পালি পাঠ ব্যবহার করে এবং
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/)-এর সঙ্গে সংযুক্ত।

PTS-এর মিডিয়া-প্রাপ্যতা খণ্ড ধরে [যৌথ মিডিয়া-নীতিতে](server/editionscans/pts-media.json) লিপিবদ্ধ।
পাঠক-অ্যাপ, HTTP রুট ও এক্সপোর্ট স্ক্রিপ্টগুলো প্রতিটি ফরম্যাটে এই নীতি প্রয়োগ করে।

## যাচাইকরণ

XML ইম্পোর্টারের রিগ্রেশন টেস্ট চালান `node tests/collation-import.test.mjs` দিয়ে।
কোনো লিন্টার বা স্বয়ংক্রিয় ব্রাউজার টেস্ট-সুট নেই। প্রতিটি পরিবর্তনের পর এবং প্রকাশের
আগে `docs/essential-edition/SMOKE.md`-এর ম্যানুয়াল চেকলিস্ট ব্যবহার করুন।

## অধিকার ও লাইসেন্স

Tipitaka.app-এর মূল পাঠক-অ্যাপ কোড ও সম্পাদকীয় অবদান
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)-এর অধীনে উপলব্ধ। যথাযথ
কৃতজ্ঞতা স্বীকার করুন, লাইসেন্সের লিংক দিন এবং কোনো পরিবর্তন করা হলে তা জানান।
সমালোচনামূলক পাঠভেদ তালিকায় `tipitaka-collation-engine`-এর পাঠ-মিলান ডেটা এবং এর উদ্ধৃত
সংস্করণগুলোর পাঠভেদ অন্তর্ভুক্ত। তৃতীয় পক্ষের উপকরণ নিজ নিজ শর্ত বজায় রাখে।

[পাঠক-অ্যাপের অধিকার-বিজ্ঞপ্তি](public/help-en.html#rights-and-licenses) পাঠভাণ্ডার,
প্রতিলিপি ও অভিধানগুলোর উৎস ও শর্ত জানায়। উত্তরাধিকারসূত্রে পাওয়া
[Path Nirvana রূপান্তরক](scripts/pali-script.js) অবাণিজ্যিক ব্যবহারের একটি বিজ্ঞপ্তি বহন
করে। ইন্টারফেসের আইকনগুলো [Lucide](https://lucide.dev)-এর
([ISC license](fonts/lucide/LICENSE))।

mūla, aṭṭhakathā, ṭīkā ও anuṭīkā পাঠগুলো VRI-এর পাঠের একটি উন্নয়নাধীন সংস্করণ, প্রকাশিত
রিলিজ নয়: এগুলো 2026 সালের অক্টোবরে `tools/vri-import/` দিয়ে তৈরি করা হয়েছে VRI-এর
[প্রকাশ্য XML ফাইলগুলোর](https://github.com/VipassanaTech/tipitaka-xml#tipitakaorg-xml-files)
Devanagari মাস্টার থেকে, যার সর্বশেষ সংশোধন তখন 2024 সালের আগস্টের। পাঠভেদ তালিকা সেই
একই সংস্করণের সঙ্গে মিলানো। কেবল añña পাঠগুলো এখনও সেই পাঠভাণ্ডার থেকে এসেছে, যা VRI
2018 সালে প্রকল্পকে দিয়েছিল। VRI তার XML ফাইলগুলো অবাণিজ্যিক ব্যবহারের জন্য উপলব্ধ করে এবং
সেগুলো অন্তর্ভুক্ত করার সময় প্রকল্পগুলোকে Vipassana Research Institute-এর কৃতজ্ঞতা স্বীকার
করতে বলে।

`public/pali-sinhala/`-এ বুদ্ধদত্ত ও সুমঙ্গলের পালি–সিংহলি অভিধান দুটি [pnfo/pali-sinhala-dictionary](https://github.com/pnfo/pali-sinhala-dictionary) থেকে `tools/pali-sinhala/build.mjs` দিয়ে কপি করা হয়েছে, যেখানে কোনো লাইসেন্স উল্লেখ নেই; অনুমতি নিয়ে এগুলো এখানে প্রকাশ করা হয়েছে।

পালি–মিয়ানমার ট্যাবগুলো (Tipiṭaka Pāḷi–Myanmar Dictionary, U Hoke Sein's Pāḷi–Myanmar Dictionary, Dhātvattha ও অর্থসহ পালি ধাতুর তালিকা) `server-data/db/pali-myanmar.db` পড়ে, যা `tools/pali-myanmar/build.mjs` তৈরি করে সেই ডেটাবেস থেকে যার লিংক দেয় [pndaza/pali-myanmar-dictionary](https://github.com/pndaza/pali-myanmar-dictionary) (`dict.db`, [Rabbit](https://github.com/Rabbit-Converter/Rabbit-Node), MIT দিয়ে Zawgyi থেকে Unicode-এ রূপান্তরিত)। ওই রিপোজিটরি বা ডেটাবেস কোনোটিই লাইসেন্স উল্লেখ করে না, এবং অনুমতি নেওয়া হয়নি: ফাইলটি রিপোজিটরিতে কমিট করা হয়নি, আর পাঠক-অ্যাপটি তার উৎস উল্লেখ করে।

পালি–থাই ট্যাব (Noppon Suwanpanich's Pāḷi–Thai–English Dictionary of Buddhist Terms, พจนานุกรมพระพุทธธรรม บาลี–ไทย–อังกฤษ) `server-data/db/pali-thai.db` পড়ে, যা `tools/pali-thai/build.mjs` তার StarDict কপি থেকে তৈরি করে; এর উৎস [nkgen.com](http://www.nkgen.com/buddhist/buddhist.htm)। কপিটিতে কোনো লাইসেন্স উল্লেখ নেই এবং অনুমতি চাওয়া হয়েছে: ফাইলটি রিপোজিটরিতে কমিট করা হয়নি, আর পাঠক-অ্যাপটি এর লেখক ও উৎস উল্লেখ করে।

### যেসব অনুমতি ও লাইসেন্স যাচাই করতে হবে

| উপকরণ | যা নিশ্চিত করতে হবে |
| --- | --- |
| 2018 সালের VRI পাঠভাণ্ডারের añña পাঠ | এই ফাইলগুলোর পৃথক অনুমতির শর্ত; এগুলোই কেবল VRI-এর বর্তমান XML থেকে পুনরায় তৈরি করা হয়নি। |
| Margaret Cone-এর *A Dictionary of Pāli* | [Gandhari.org](https://gandhari.org/dop)-এর উদ্ধৃত Pali Text Society-র অনুমতি অন্য সার্ভারে পৃষ্ঠা রিলে করা, মেনু লুকানো ও উত্তর ক্যাশ করা কভার করে কি না। |
| E-Piṭaka অনুবাদ | [আমদানি করা ডেটাবেস রিলিজের](https://github.com/dhammanana/epitaka_app/releases) সঠিক সংস্করণ ও তার লাইসেন্স। প্রকল্পের আগের নথিতে CC BY-NC 4.0 লেখা ছিল। [E-Piṭaka-র ebook ডাউনলোড](https://epitaka.org/en/download) CC BY 4.0 উল্লেখ করে। |
| ষষ্ঠ সঙ্গীতি ও Buddha Jayanti স্ক্যান | প্রতিটি ডিজিটাল কপির উৎস ও শর্ত, এর মধ্যে ষষ্ঠ সঙ্গীতির স্ক্যানের রিপোজিটরি-বিতরণ এবং Buddha Jayanti স্ক্যানের রিলে ও ক্যাশিং। |
| Siam Rath ও কম্বোডীয় স্ক্যান | মূল বিজ্ঞপ্তিগুলো রূপান্তরিত ছবি এই সাইটে হোস্ট করা কভার করে কি না। |
| PTS প্রতিলিপি | স্ক্যান করা প্রতিটি মুদ্রণ পরিবেশনের ভিত্তি, সংশ্লিষ্ট GRETIL পাঠের লাইসেন্স থেকে স্বতন্ত্রভাবে। |
| পালি–মিয়ানমার অভিধান | মুদ্রিত রচনাগুলোর স্বত্বাধিকারী (Tipiṭaka Pāḷi–Myanmar Dictionary, যেটিকে একটি StarDict কপি মিয়ানমারের Department of Religious Affairs (1987)-এর নামে উল্লেখ করে, U Hoke Sein-এর অভিধান, Dhātvattha) এবং তারা এই ব্যবহারের অনুমতি দেয় কি না; pndaza-র ডেটাবেস কোনো লাইসেন্স উল্লেখ করে না। |
| পালি–থাই অভিধান | এই সাইটে তার অভিধান প্রকাশের জন্য Noppon Suwanpanich-এর অনুমতি (২০২৬-১২-এ চাওয়া হয়েছে); তার StarDict কপিতে কোনো লাইসেন্স উল্লেখ নেই। |
| উত্তরাধিকারসূত্রে পাওয়া রূপান্তরক | রিপোজিটরিতে অন্তর্ভুক্ত ও পাঠক-অ্যাপের সঙ্গে পরিবেশিত কপির জন্য প্রযোজ্য অনুমতি। |

### কম্বোডীয় Tipiṭaka-র স্ক্যান (Kᵉ)

স্ক্যান-ছবিগুলো Bedok PDF কপি থেকে রেন্ডার করা। বিতরণ-বিজ্ঞপ্তিটি 20 নম্বর খণ্ডের একটি
সমান্তরাল কপির মুদ্রিত 4 নম্বর পৃষ্ঠায় আছে
(*Majjhimanikāya, Mūlapaṇṇāsaka, Paṭhamabhāga*)। এতে বইটি ছাপা ও দান করার জন্য
তাইপেইয়ের **The Corporate Body of the Buddha Educational Foundation**-এর নাম উল্লেখ আছে।
[ফাউন্ডেশনের ওয়েবসাইট](https://www.budaedu.org/)

বিজ্ঞপ্তিতে লেখা “This book is strictly for free distribution, it is not for sale.”
[মূল বিতরণ-বিজ্ঞপ্তি](public/images/ke-distribution-notice.png)

### থাই রাজকীয় Tipiṭaka-র স্ক্যান (Sᵉ)

Siam Rath স্ক্যানগুলো এসেছে Chulalongkorn University-র Office of Academic Resources-এর
ডিজিটাল সংগ্রহ থেকে। [Siam Rath ক্যাটালগ-রেকর্ড](https://digiverse.chula.ac.th/Info/item/dc:3225)

ওয়াটারমার্কে লেখা “For educational and research purposes only”। 1 নম্বর খণ্ডের নমুনাটিতে
2026 সালের 26 ডিসেম্বর একটি মেয়াদ-শেষের তারিখও দেখা যায়।
[মূল ব্যবহার-বিজ্ঞপ্তি](public/images/se-use-notice.jpg)

### Pali Text Society (Eᵉ)

মিডিয়া-নীতি প্রতিলিপি ও পাঠের প্রাপ্যতা আলাদাভাবে নিয়ন্ত্রণ করে। ডিজিটাল পাঠ GRETIL-এর
ভিত্তিতে, © Pali Text Society ও Dhammakaya Foundation, 2015, `tipitaka-collation-engine`-এর সংশোধন ও
বিন্যাসসহ।
[GRETIL উৎস](https://gretil.sub.uni-goettingen.de/gretil.html) · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
