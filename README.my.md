# A Collated Tipiṭaka

[Español](README.es.md) · [বাংলা](README.bn.md) · [हिन्दी](README.hi.md) · [ខ្មែរ](README.km.md) · [ລາວ](README.lo.md) · [မြန်မာ](README.my.md) · [සිංහල](README.si.md) · [ไทย](README.th.md)

Chaṭṭha Saṅgāyana Tipiṭaka အတွက် နှိုင်းယှဉ်မူ ဖတ်ရှုကိရိယာ။ mūla၊
aṭṭhakathā၊ ṭīkā၊ anuṭīkā နှင့် añña ကျမ်းများ အပြည့်အစုံကို မှတ်စုများ၊ စာမျက်နှာ အမှတ်အသားများ၊
အမျိုးသားမူများ (Buddha Jayanti, Pali Text Society, Thai Royal,
Cambodian နှင့် Mahāsaṅgīti) ၏ နှိုင်းယှဉ်မှတ်စု (Apparatus)၊ မြန်မာ ဆဋ္ဌသင်္ဂါယနာ စကင်န်ဖတ်ပုံများ၊
ပါဠိ ဖော်ပြမှု စာလုံးပုံစံ ရှစ်မျိုး၊ စာသားအပြည့်အစုံ ရှာဖွေမှု၊ သဒ္ဒါကတ်ပြားနှင့်
အဘိဓာန် panel တို့ဖြင့် ပေးထားသည်။ အင်တာဖေ့စ်ကို ဘာသာစကား အမျိုးမျိုးသို့ ဘာသာပြန်ထားသည်။

ဤမူတွင် စာလုံးပုံစံ ပြောင်းကိရိယာနှင့် desktop/Android ထုပ်ပိုးမှု မပါဝင်ပါ။

**ဖုန်းနှင့် တက်ဘလက်များ -** စမတ်ဖုန်းနှင့် တက်ဘလက်များတွင် အသုံးပြုနိုင်မှုကို အာမမခံနိုင်သေးပါ။ အနာဂတ်တွင် ပြန်လည်စစ်ဆေးပါမည်။

## နှိုင်းယှဉ်မှု ဆော့ဖ်ဝဲ

Apparatus ကို သီးခြား ပရိုဂရမ်တစ်ခုက ထုတ်လုပ်သည် -
[`tipitaka-collation-engine`](https://github.com/jorgecaa/tipitaka-collation-engine)။
၎င်းကို အများသို့ ထုတ်ပြန်ထားသည်။

စာသားစုစုပေါင်းတွင် ဖတ်ရှုကိရိယာသည် apparatus ကတ်များ၏ Variants ဇယားတွင် မတူညီသော စာဖတ်ချက်အတန်း ၁၆၈,၀၇၃ တန်းနှင့် စုစုပေါင်းအတန်း ၂၀၂,၈၁၄ တန်းကို ပြသသည်။

## Repository ဖွဲ့စည်းပုံ

- `index.html` နှင့် `scripts/` - Vite ဖြင့် bundle လုပ်ထားသော frontend အပလီကေးရှင်း။
- `locales/` - အင်တာဖေ့စ် စာသားများ၊ ဘာသာစကားတစ်ခုလျှင် catalog တစ်ခု။
- `public/text/` - သင်္ဟလအက္ခရာဖြင့် CST စာသားဖိုင် ၂,၆၆၂ ဖိုင်။
- `public/apparatus/` - Vinaya၊ nikāya လေးရပ်၊ Khuddaka Nikāya နှင့် Abhidhamma တို့၏
  mūla ကျမ်းများအတွက် apparatus။
- `public/json/` - Tipiṭaka သစ်ပင်ဖွဲ့စည်းပုံ၊ `data/` - ခေါင်းစဉ် အညွှန်း၊ တည်းဖြတ်ရေး မူဝါဒနှင့် FAQ။
- `scans/` - ဆဋ္ဌသင်္ဂါယနာ စာမျက်နှာ စကင်န်ဖတ်ပုံများ (Git LFS)။
- `server/` - စာသားအပြည့်အစုံ ရှာဖွေမှု၊ စကင်န်ဖတ်ပုံများ၊ အဘိဓာန်များနှင့် အစီရင်ခံစာများအတွက် Go ဆာဗာ။
- `server-data/` - ထုတ်လုပ်ရေး ဒေတာ၊ FTS အညွှန်း ဤနေရာတွင် ရှိသည်။

## တပ်ဆင်ခြင်း

clone အသစ်တစ်ခုဖြင့် ဖတ်ရှုကိရိယာကို build လုပ်၍ run နိုင်သည်။ စာသားများ၊ apparatus၊
သစ်ပင်ဖွဲ့စည်းပုံ၊ မှတ်စုများ၊ အင်တာဖေ့စ် catalog များ၊ စာလုံးပုံစံများ၊ NCPED၊ PED နှင့် ပါဠိ–သီဟိုဠ် အဘိဓာန် နှစ်ခုတို့သည်
repository ထဲတွင် ပါဝင်သည်။ စာသားအပြည့်အစုံ ရှာဖွေမှု အညွှန်းကို repository မှ build လုပ်နိုင်သည်။
အခြားဒေတာများ (အဘိဓာန်များ၊ ဘာသာပြန်များ၊ အမျိုးသားမူ စကင်န်ဖတ်ပုံများ) သည် ပြင်ပမှ လာပြီး
ရွေးချယ်နိုင်သည် ([ရွေးချယ်နိုင်သော ဒေတာ](#ရွေးချယ်နိုင်သော-ဒေတာ) ကို ကြည့်ပါ)။

### လိုအပ်ချက်များ

- Node.js 22.12 နှင့် npm။
- Go 1.26 သို့မဟုတ် ပိုမြင့်သည် (`server/go.mod` ရှိ ဗားရှင်း)၊ CGO ဖွင့်ထားပြီး C
  compiler ပါရမည်၊ `mattn/go-sqlite3` အတွက်။
- Git LFS၊ ဆဋ္ဌသင်္ဂါယနာ စကင်န်ဖတ်ပုံများအတွက်သာ။
- Python 3၊ ရွေးချယ်နိုင်သော ဒေတာအတွက်သာ။

### ၁။ Clone လုပ်ပြီး dependency များ တပ်ဆင်ပါ

```bash
git clone https://github.com/jorgecaa/collated-tipitaka.git
cd collated-tipitaka
npm install
```

### ၂။ Frontend ကို build လုပ်ပါ

```bash
npm run build
```

Build ကို `dist/` ထဲသို့ ရေးသားပြီး စာသားဖိုင်တိုင်းအတွက် brotli မိတ္တူ တစ်ခုစီ ပါသည်။
ပထမဆုံး build သည် စာကြည့်တိုက်တစ်ခုလုံးကို ဖိသိပ်ရသဖြင့် မိနစ် ၇ ခန့် ပိုကြာသည်။ နောက်ပိုင်း
build များတွင် ပြောင်းလဲထားသည်များကိုသာ ဖိသိပ်သည် (မိတ္တူများကို `node_modules/.cache/precompress/` တွင် ထားသည်)။

### ၃။ ရှာဖွေမှု အညွှန်းကို build လုပ်ပါ

```bash
node tools/search-index/build.mjs
```

၎င်းသည် `server-data/db/search.db` ကို ရေးသားသည် (စက္ကန့် ၂၅ ခန့်)။ `public/text/` သို့မဟုတ်
`public/apparatus/` ပြောင်းလဲတိုင်း ပြန်လည် build လုပ်ပါ။ ၎င်းမရှိလျှင် ရှာဖွေမှုသည်
အညွှန်း မရှိကြောင်း ဖြေကြားမည်ဖြစ်ပြီး ဖတ်ရှုကိရိယာ၏ ကျန်အပိုင်းများ ဆက်လုပ်ဆောင်သည်။

### ၄။ ဆဋ္ဌသင်္ဂါယနာ စကင်န်ဖတ်ပုံများ ရယူပါ (ရွေးချယ်နိုင်သည်)

`scans/` ကို Git LFS ဖြင့် စောင့်ကြည့်ထားပြီး clone လုပ်ချိန်တွင် မရယူပါ (၇၉၀ MB ခန့်)။ အများသုံး
repository တွင် ၎င်းတို့၏ LFS pointer များကိုသာ ထားပြီး ပုံများကို မထားပါ။ `scans/` ကို
တပ်ဆင်မှုတိုင်းသို့ ရှိပြီးသား တစ်ခုမှ ကူးယူပါ။ remote တစ်ခုတွင် ပုံများ ရှိနေလျှင်-

```bash
git lfs pull --include="scans/**"
```

### ၅။ ဆာဗာကို run ပါ

```bash
cd server
go build -o tipitaka_server .
./tipitaka_server -root-path=../
```

`-root-path=../` သည် `dist` နှင့် `server-data` ကို binary ရှိရာ directory နှင့် နှိုင်းယှဉ်၍
ရှာရန် ဆာဗာကို ပြောသည်။ ဆာဗာ စတင်ပြီးနောက် <http://localhost:8402> ကို ဖွင့်ပါ။
ဆာဗာသည် browser ကို မဖွင့်ပေးပါ။

ဖွံ့ဖြိုးရေးအတွက် ဆာဗာနှင့်အတူ `npm run dev` (port 5155 ရှိ Vite) ကို run ပါ။ ၎င်းသည်
ရှာဖွေမှု၊ စကင်န်ဖတ်ပုံနှင့် အဘိဓာန် တောင်းဆိုမှုများကို `localhost:8402` သို့ ပို့သည်။

### ဆာဗာ binary ကို build လုပ်ခြင်း

```bash
cd server
go build -o tipitaka_server
```

### ရွေးချယ်နိုင်သော ဒေတာ

ဤဖိုင်များ တစ်ခုမှ repository ထဲတွင် မပါဝင်ပါ။ လုပ်ဆောင်ချက်တစ်ခုစီသည် အခြားများမရှိဘဲ
အလုပ်လုပ်နိုင်ပြီး ဖတ်ရှုကိရိယာသည် ၎င်းတို့အားလုံး မရှိဘဲလည်း အလုပ်လုပ်သည်။

| လုပ်ဆောင်ချက် | ဒေတာ | Build |
| --- | --- | --- |
| သဒ္ဒါကတ်ပြားနှင့် DPD tab | `server-data/db/dpd-card.db`, `server-data/db/dpd-panel.db` (DPD, CC BY-NC-SA 4.0) | `python3 tools/dpd/build.py PATH/TO/dpd.db`၊ DPD ဒေတာဘေ့စ် အပြည့်အစုံမှ ([dpd-db releases](https://github.com/digitalpalidictionary/dpd-db/releases))။ ၎င်းတို့မရှိလျှင် ကတ်ပြားမပေါ်ဘဲ DPD tab သည် dpdict.net ကို မေးမြန်းသည်။ |
| Monier-Williams tab | `server-data/db/mw.db` (CC BY-NC-SA 3.0) | `python3 tools/mw/build.py PATH/TO/mw-gd.zip` ([other-dictionaries releases](https://github.com/digitalpalidictionary/other-dictionaries/releases)) |
| ပါဠိ–မြန်မာ တဘ်များ | `server-data/db/pali-myanmar.db` (လိုင်စင် မဖော်ပြထား) | `node tools/pali-myanmar/build.mjs PATH/TO/dict.db` ([pndaza/pali-myanmar-dictionary](https://github.com/pndaza/pali-myanmar-dictionary) မှ ချိတ်ဆက်ထားသော ဒေတာဘေ့စ်) |
| ပါဠိ–ထိုင်း တဘ် | `server-data/db/pali-thai.db` (လိုင်စင် မဖော်ပြထား) | `node tools/pali-thai/build.mjs PATH/TO/BuddhistTermsPiTh-2.4.2` (Noppon Suwanpanich ၏ အဘိဓာန် StarDict မိတ္တူ၊ [nkgen.com](http://www.nkgen.com/buddhist/buddhist.htm) မှ) |
| စာပိုဒ်တိုင်းအောက်ရှိ ဘာသာပြန်များ | `server-data/translations/` | `python3 tools/translations/build.py PATH/TO/EPITAKA LANG…`၊ unzip လုပ်ထားသော `epitaka.db` နှင့် `epitaka_<lang>.db` မှ ([epitaka_app releases](https://github.com/dhammanana/epitaka_app/releases)) |
| အမျိုးသားမူ စကင်န်ဖတ်ပုံများ | `server-data/edition-scans/` | `tools/edition-scans/build.py`၊ tipitaka-collation-engine နှင့် Siam Rath နှင့် Cambodian PDF များမှ ([ဖြန့်ချိခြင်း](#ဖြန့်ချိခြင်း) ကို ကြည့်ပါ) |

DoP tab သည် ဒေတာ မလိုအပ်ပါ။ ဆာဗာက gandhari.org ကို relay လုပ်ပေးသဖြင့် ထိုဆိုက်ကို
ချိတ်ဆက်နိုင်ရန်သာ လိုသည်။

စာသား စုစည်းမှု၊ apparatus နှင့် စကင်န်ဖတ်ပုံများသည် ထုတ်ကုန်ဒေတာ ဖြစ်သဖြင့် ထိန်းသိမ်းထားရမည်။

## ဖြန့်ချိခြင်း

1. `npm run build` ဖြင့် frontend ကို build လုပ်ပါ။
2. Go ဆာဗာကို build လုပ်ပါ။
3. `dist/` (စာသားနှင့် apparatus ပါဝင်သည်)၊ `server-data/` (FTS အညွှန်း ပါဝင်သည်)
   နှင့် `scans/` ကို ဖြန့်ချိပါ။
4. systemd ဖြင့် process ကို အသက်ဝင်နေစေပါ၊ `server/tipitaka_app.service` ကို ကြည့်ပါ။

`public/apparatus/` ရှိ apparatus တွင် Cambodian မူ ပါဝင်သည်။
စကင်န်ဖတ်ပုံများကို သီးခြား build လုပ်ပြီး `server-data/edition-scans/` ကို
တပ်ဆင်မှုသို့ ကူးပါ။ Thai Royal နှင့် Cambodian မူများအတွက် PyMuPDF၊ Pillow နှင့် Poppler ၏
`pdftoppm` တပ်ဆင်ထားပြီး အောက်ပါ command ကို run ပါ။

```bash
python3 tools/edition-scans/build.py ../tipitaka-collation-engine \
  --se-scans /path/to/siam-rath \
  --ke-scans /path/to/bedok_downloads
```

`tipitaka-collation-engine` တွင် PTS ပုံများ မပါဝင်ပါ။ ထိုပုံများ မရှိလျှင် command သည် ထိုစကင်န်များကို ချန်ထားသည်။

Roman အက္ခရာ စာမျက်နှာ စာသားနှင့် စာသားသက်သက် Mahāsaṅgīti ကြိုကြည့်မှုများ ထပ်ထည့်ရန်၊ ဤ command ကို run ပါ

```bash
python3 tools/edition-scans/build-text.py ../tipitaka-collation-engine
```

Mahāsaṅgīti ကြိုကြည့်မှုများသည် SuttaCentral မှ ပါဠိစာသားကို အသုံးပြုပြီး
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) သို့ ချိတ်ဆက်သည်။

PTS မီဒီယာ ရရှိနိုင်မှုကို အတွဲလိုက် မှတ်တမ်းတင်ထားသည် ([မျှဝေသော မီဒီယာ မူဝါဒ](server/editionscans/pts-media.json))။
ဖတ်ရှုကိရိယာ၊ HTTP route များနှင့် export script များသည် ဤမူဝါဒကို ဖော်မတ်တစ်ခုစီတွင် အသုံးချသည်။

## စစ်ဆေးခြင်း

XML တင်သွင်းကိရိယာ၏ regression စမ်းသပ်မှုများကို `node tests/collation-import.test.mjs` ဖြင့် run ပါ။
linter သို့မဟုတ် အလိုအလျောက် browser စမ်းသပ်မှု မရှိပါ။ ပြောင်းလဲမှုတိုင်းပြီးနောက်နှင့် ထုတ်ပြန်မီ
`docs/essential-edition/SMOKE.md` ရှိ လက်ဖြင့် စစ်ဆေးစာရင်းကို အသုံးပြုပါ။

## အခွင့်အရေးများနှင့် လိုင်စင်များ

Tipitaka.app ၏ မူလ ဖတ်ရှုကိရိယာ ကုဒ်နှင့် တည်းဖြတ်ရေး ပံ့ပိုးမှုများကို
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) အောက်တွင် ရရှိနိုင်သည်။
သင့်လျော်စွာ ကိုးကားအသိအမှတ်ပြုပါ၊ လိုင်စင်သို့ ချိတ်ဆက်ပါ၊ ပြောင်းလဲမှုများကို ဖော်ပြပါ။
Apparatus တွင် `tipitaka-collation-engine` မှ နှိုင်းယှဉ်မှု ဒေတာနှင့် ၎င်းကိုးကားသော
မူများမှ ပါဌ်များ ပါဝင်သည်။ ပြင်ပအစိတ်အပိုင်းများသည် ၎င်းတို့၏ ကိုယ်ပိုင်စည်းကမ်းများကို ဆက်လက်ထိန်းသိမ်းသည်။

[ဖတ်ရှုကိရိယာ၏ အခွင့်အရေး သတိပေးချက်](public/help-en.html#rights-and-licenses) တွင်
စာသားစုစည်းမှု၊ facsimile များနှင့် အဘိဓာန်များ၏ ရင်းမြစ်များနှင့် စည်းကမ်းချက်များကို ဖော်ပြထားသည်။ အမွေဆက်ခံထားသော
[Path Nirvana converter](scripts/pali-script.js) တွင် စီးပွားရေးမဟုတ်သော အသုံးပြုမှု
သတိပေးချက် ပါသည်။ အင်တာဖေ့စ် အိုင်ကွန်များမှာ [Lucide](https://lucide.dev)
([ISC လိုင်စင်](fonts/lucide/LICENSE)) ဖြစ်သည်။

mūla၊ aṭṭhakathā၊ ṭīkā နှင့် anuṭīkā စာသားများသည် VRI စာသား၏ ဖွံ့ဖြိုးရေးဗားရှင်း ဖြစ်ပြီး
ထုတ်ဝေပြီးသော ဗားရှင်း မဟုတ်ပါ။ ၎င်းတို့ကို ၂၀၂၆ ခုနှစ် အောက်တိုဘာလတွင်
`tools/vri-import/` ဖြင့် VRI ၏
[အများသုံး XML ဖိုင်များ](https://github.com/VipassanaTech/tipitaka-xml#tipitakaorg-xml-files)
၏ Devanagari မာစတာမှ ထုတ်လုပ်ခဲ့ပြီး ထိုအချိန်က နောက်ဆုံး ပြင်ဆင်မှုများမှာ ၂၀၂၄ ခုနှစ် ဩဂုတ်လ ဖြစ်သည်။
Apparatus ကို ထိုဗားရှင်းနှင့်ပင် နှိုင်းယှဉ်ထားသည်။ añña ကျမ်းများသာ
စီမံကိန်းသို့ VRI က ၂၀၁၈ တွင် ပေးခဲ့သော စုစည်းမှုမှ ဆက်လက်လာသည်။ VRI သည် ၎င်း၏ XML
ဖိုင်များကို စီးပွားရေးမဟုတ်သော အသုံးပြုမှုအတွက် ရရှိစေပြီး ထည့်သွင်းသည့် စီမံကိန်းများအား
Vipassana Research Institute ကို ကိုးကားအသိအမှတ်ပြုရန် တောင်းဆိုသည်။

`public/pali-sinhala/` ရှိ ဗုဒ္ဓဒတ္တ နှင့် သုမင်္ဂလ ပါဠိ–သီဟိုဠ် အဘိဓာန်များကို [pnfo/pali-sinhala-dictionary](https://github.com/pnfo/pali-sinhala-dictionary) မှ `tools/pali-sinhala/build.mjs` ဖြင့် ကူးယူထားသည်။ ၎င်းတွင် လိုင်စင် မဖော်ပြထားပါ။ ဤနေရာတွင် ခွင့်ပြုချက်ဖြင့် ထုတ်ဝေထားသည်။

ပါဠိ–မြန်မာ တဘ်များ (Tipiṭaka Pāḷi–Myanmar Dictionary၊ U Hoke Sein's Pāḷi–Myanmar Dictionary၊ Dhātvattha နှင့် အဓိပ္ပာယ်ပါ ပါဠိဓာတ်များစာရင်း) သည် `server-data/db/pali-myanmar.db` ကို ဖတ်သည်။ ၎င်းကို `tools/pali-myanmar/build.mjs` က [pndaza/pali-myanmar-dictionary](https://github.com/pndaza/pali-myanmar-dictionary) က ချိတ်ဆက်ထားသော ဒေတာဘေ့စ် (`dict.db`၊ [Rabbit](https://github.com/Rabbit-Converter/Rabbit-Node), MIT ဖြင့် Zawgyi မှ Unicode သို့ ပြောင်းထားသည်) မှ build လုပ်သည်။ ထို repository နှင့် ဒေတာဘေ့စ် နှစ်ခုစလုံးတွင် လိုင်စင် မဖော်ပြထားပါ၊ ခွင့်ပြုချက်လည်း မရရှိထားပါ။ ဖိုင်ကို commit မလုပ်ထားဘဲ ဖတ်ရှုကိရိယာက ၎င်း၏ ရင်းမြစ်ကို ကိုးကားထားသည်။

ပါဠိ–ထိုင်း တဘ် (Noppon Suwanpanich's Pāḷi–Thai–English Dictionary of Buddhist Terms, พจนานุกรมพระพุทธธรรม บาลี–ไทย–อังกฤษ) သည် `server-data/db/pali-thai.db` ကို ဖတ်သည်။ ၎င်းကို `tools/pali-thai/build.mjs` က ၎င်း၏ StarDict မိတ္တူမှ build လုပ်သည်။ ရင်းမြစ်မှာ [nkgen.com](http://www.nkgen.com/buddhist/buddhist.htm) ဖြစ်သည်။ မိတ္တူတွင် လိုင်စင် မဖော်ပြထားဘဲ ခွင့်ပြုချက် တောင်းထားပြီး ဖြစ်သည်။ ဖိုင်ကို commit မလုပ်ထားဘဲ ဖတ်ရှုကိရိယာက စာရေးသူနှင့် ရင်းမြစ်ကို ကိုးကားထားသည်။

### အတည်ပြုရန် လိုအပ်သော ခွင့်ပြုချက်များနှင့် လိုင်စင်များ

| ပစ္စည်း | အတည်ပြုရန် သက်သေ |
| --- | --- |
| ၂၀၁၈ ခုနှစ် VRI စုစည်းမှုမှ añña ကျမ်းများ | ဤဖိုင်များအတွက် သီးခြားခွင့်ပြုချက်၏ စည်းကမ်းချက်များ၊ VRI ၏ လက်ရှိ XML မှ ပြန်လည်မထုတ်လုပ်ထားသော တစ်ခုတည်းသော ဖိုင်များ ဖြစ်သည်။ |
| Margaret Cone ၏ *A Dictionary of Pāli* | [Gandhari.org](https://gandhari.org/dop) က ကိုးကားသော Pali Text Society ၏ ခွင့်ပြုချက်သည် စာမျက်နှာများကို relay လုပ်ခြင်း၊ မီနူးများကို ဖျောက်ခြင်းနှင့် အခြားဆာဗာတစ်ခုတွင် တုံ့ပြန်မှုများကို cache လုပ်ခြင်းတို့ကို ခွင့်ပြုသလား။ |
| E-Piṭaka ဘာသာပြန်များ | [တင်သွင်းထားသော ဒေတာဘေ့စ် release](https://github.com/dhammanana/epitaka_app/releases) ၏ တိကျသော ဗားရှင်းနှင့် ၎င်း၏ လိုင်စင်။ စီမံကိန်း၏ အစောပိုင်း စာရွက်စာတမ်းများတွင် CC BY-NC 4.0 ဟု မှတ်တမ်းတင်ထားသည်။ [E-Piṭaka ၏ ebook ဒေါင်းလုဒ်များ](https://epitaka.org/en/download) တွင် CC BY 4.0 ဟု ဖော်ပြထားသည်။ |
| ဆဋ္ဌသင်္ဂါယနာနှင့် Buddha Jayanti စကင်န်ဖတ်ပုံများ | ဒစ်ဂျစ်တယ်မိတ္တူတစ်ခုစီ၏ ရင်းမြစ်နှင့် စည်းကမ်းချက်များ၊ ဆဋ္ဌသင်္ဂါယနာ စကင်န်ဖတ်ပုံများ၏ repository ဖြန့်ဝေမှုနှင့် Buddha Jayanti စကင်န်ဖတ်ပုံများ၏ relay နှင့် caching ပါဝင်သည်။ |
| Siam Rath နှင့် Cambodian စကင်န်ဖတ်ပုံများ | မူလ သတိပေးချက်များသည် ပြောင်းလဲထားသော ပုံများကို ဤဆိုက်တွင် လက်ခံထားခြင်းကို ခွင့်ပြုသလား။ |
| PTS facsimile များ | စကင်န်ဖတ်ထားသော ပုံနှိပ်မူတစ်ခုစီကို ဝန်ဆောင်ပေးခြင်း၏ အခြေခံ၊ သက်ဆိုင်ရာ GRETIL စာသား၏ လိုင်စင်နှင့် သီးခြား။ |
| ပါဠိ–မြန်မာ အဘိဓာန်များ | ပုံနှိပ်ကျမ်းများ၏ အခွင့်အရေးပိုင်ရှင်များ (Tipiṭaka Pāḷi–Myanmar Dictionary ကို StarDict မိတ္တူတစ်ခုက မြန်မာနိုင်ငံ ဘာသာရေးရေးရာဌာန (1987) ဟု သတ်မှတ်ထားသည်၊ U Hoke Sein ၏ အဘိဓာန်၊ Dhātvattha) နှင့် ၎င်းတို့က ဤအသုံးပြုမှုကို ခွင့်ပြုသလား။ pndaza ၏ ဒေတာဘေ့စ်တွင် လိုင်စင် မဖော်ပြထားပါ။ |
| ပါဠိ–ထိုင်း အဘိဓာန် | ဤဆိုက်တွင် သူ၏အဘိဓာန်ကို ထုတ်ဝေရန် Noppon Suwanpanich ၏ ခွင့်ပြုချက် (၂၀၂၆-၁၂ တွင် တောင်းထားသည်)။ ၎င်း၏ StarDict မိတ္တူတွင် လိုင်စင် မဖော်ပြထားပါ။ |
| အမွေဆက်ခံထားသော converter | repository တွင် ပါဝင်ပြီး ဖတ်ရှုကိရိယာနှင့်အတူ ဝန်ဆောင်ပေးသော မိတ္တူအတွက် သက်ဆိုင်သော ခွင့်ပြုချက်များ။ |

### Cambodian Tipiṭaka စကင်န်ဖတ်ပုံများ (Kᵉ)

စကင်န်ဖတ်ပုံများကို Bedok PDF မိတ္တူများမှ render လုပ်ထားသည်။ ဖြန့်ဝေမှု
သတိပေးချက်သည် အတွဲ ၂၀ (*Majjhimanikāya, Mūlapaṇṇāsaka, Paṭhamabhāga*) ၏ အပြိုင်မိတ္တူတစ်ခု၏
ပုံနှိပ်စာမျက်နှာ ၄ တွင် ပါရှိသည်။ စာအုပ်ကို ပုံနှိပ်၍ လှူဒါန်းခြင်းအတွက် **The Corporate
Body of the Buddha Educational Foundation**, Taipei ကို ကိုးကားထားသည်။ [Foundation ဝက်ဘ်ဆိုက်](https://www.budaedu.org/)

သတိပေးချက်တွင် “This book is strictly for free distribution, it is not for sale.” ဟု ဖော်ပြထားသည်။
[မူလ ဖြန့်ဝေမှု သတိပေးချက်](public/images/ke-distribution-notice.png)

### Thai Royal Tipiṭaka စကင်န်ဖတ်ပုံများ (Sᵉ)

Siam Rath စကင်န်ဖတ်ပုံများသည် Chulalongkorn
University ၏ Office of Academic Resources ၏ ဒစ်ဂျစ်တယ် စုစည်းမှုမှ လာသည်။ [Siam Rath စာရင်း မှတ်တမ်း](https://digiverse.chula.ac.th/Info/item/dc:3225)

ရေစာတွင် “For educational and research purposes only” ဟု ရေးထားသည်။ အတွဲ ၁ မှ နမူနာတွင်
၂၀၂၆ ခုနှစ် ဒီဇင်ဘာလ ၂၆ ရက် သက်တမ်းကုန်ဆုံးရက်လည်း ပါရှိသည်။
[မူလ အသုံးပြုမှု သတိပေးချက်](public/images/se-use-notice.jpg)

### Pali Text Society (Eᵉ)

မီဒီယာ မူဝါဒသည် facsimile နှင့် စာသား ရရှိနိုင်မှုကို သီးခြားစီ ထိန်းချုပ်သည်။
ဒစ်ဂျစ်တယ်စာသားသည် GRETIL၊ © Pali Text Society နှင့်
Dhammakaya Foundation, 2015 ကို အခြေခံပြီး `tipitaka-collation-engine` ၏ ပြင်ဆင်ချက်များနှင့် ဖော်မတ်ချက်များ ပါဝင်သည်။
[GRETIL ရင်းမြစ်](https://gretil.sub.uni-goettingen.de/gretil.html) · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
