# A Collated Tipiṭaka

[Español](README.es.md) · [বাংলা](README.bn.md) · [हिन्दी](README.hi.md) · [ខ្មែរ](README.km.md) · [ລາວ](README.lo.md) · [မြန်မာ](README.my.md) · [සිංහල](README.si.md) · [ไทย](README.th.md)

ඡට්ඨ සංගායනා Tipiṭaka හි සසඳන ලද සංස්කරණයක කියවනයකි: සම්පූර්ණ mūla, aṭṭhakathā, ṭīkā,
anuṭīkā සහ añña පාඨ, සටහන්, පිටු ලකුණු, ජාතික සංස්කරණවල (Buddha Jayanti, Pali Text Society,
තායි රාජකීය, කාම්බෝජ) සහ Mahāsaṅgīti හි විචාරාත්මක උපකරණය, මියන්මාර ඡට්ඨ සංගායනා ඡායා පිටපත්,
පාලි දර්ශන අක්ෂර මාලා අටක්, සම්පූර්ණ පාඨ සෙවුම, ව්‍යාකරණ කාඩ්පතක් සහ ශබ්දකෝෂ පුවරුවක් සමඟිනි.
අතුරුමුහුණත භාෂා කිහිපයකට පරිවර්තනය කර ඇත.

මෙම සංස්කරණයේ අක්ෂර පරිවර්තකයක් හෝ desktop/Android ඇසුරුම් නොමැත.

**දුරකථන සහ ටැබ්ලට්:** ස්මාර්ට්ෆෝන සහ ටැබ්ලට් සඳහා සහාය තවමත් සහතික කර නැත; එය අනාගතයේදී සමාලෝචනය කෙරේ.

## සසඳන මෘදුකාංගය

විචාරාත්මක උපකරණය නිපදවන්නේ වෙනම වැඩසටහනක් මගිනි:
[`tipitaka-collation-engine`](https://github.com/jorgecaa/tipitaka-collation-engine).
එය ප්‍රසිද්ධියේ ඇත.

මුළු ග්‍රන්ථ සමූහයේම, පාඨකයා පෙන්වන්නේ විචාරාත්මක උපකරණ කාඩ්පත්වල Variants වගුවේ වෙනස් පාඨ පේළි 168,073ක් සහ මුළු පේළි 202,814කි.

## ගබඩාවේ ව්‍යුහය

- `index.html` සහ `scripts/` - Vite මඟින් ඇසුරුම් කළ frontend යෙදුම.
- `locales/` - අතුරුමුහුණතේ පාඨ, එක් භාෂාවකට එක් ලැයිස්තුවක්.
- `public/text/` - සිංහල අක්ෂරවලින් CST පාඨ ගොනු 2,662ක්.
- `public/apparatus/` - Vinaya, නිකාය හතර, Khuddaka Nikāya සහ Abhidhamma හි mūla පාඨ සඳහා විචාරාත්මක
  උපකරණය.
- `public/json/` - Tipiṭaka ගස; `data/` - මාතෘකා සූචිය, සංස්කරණ ප්‍රතිපත්තිය සහ නිතර අසන ප්‍රශ්න.
- `scans/` - ඡට්ඨ සංගායනා පිටු ඡායා පිටපත් (Git LFS).
- `server/` - සම්පූර්ණ පාඨ සෙවුම, ඡායා පිටපත්, ශබ්දකෝෂ සහ වාර්තා සඳහා Go සේවාදායකය.
- `server-data/` - නිෂ්පාදන දත්ත; FTS සූචිය මෙහි ඇත.

## ස්ථාපනය

නැවුම් clone එකකින් කියවනය ගොඩනඟා ධාවනය කළ හැකිය: පාඨ, උපකරණය, ගස, සටහන්, අතුරුමුහුණත් ලැයිස්තු,
අක්ෂර, NCPED, PED සහ පාලි–සිංහල ශබ්දකෝෂ දෙක ගබඩාවේ ඇත. සම්පූර්ණ පාඨ සෙවුම් සූචිය ගබඩාවෙන් ගොඩනැඟිය හැකිය; අනෙක් දත්ත
(ශබ්දකෝෂ, පරිවර්තන, ජාතික සංස්කරණවල ඡායා පිටපත්) එයින් පිටත සිට පැමිණෙන අතර විකල්පය
(බලන්න [විකල්ප දත්ත](#විකල්ප-දත්ත)).

### පූර්ව අවශ්‍යතා

- Node.js 22.12 සහ npm.
- Go 1.26 හෝ ඊට වැඩි (`server/go.mod` හි අනුවාදය), CGO සක්‍රීයව සහ `mattn/go-sqlite3` සඳහා C
  compiler එකක් සමඟ.
- Git LFS, ඡට්ඨ සංගායනා ඡායා පිටපත් සඳහා පමණි.
- Python 3, විකල්ප දත්ත සඳහා පමණි.

### 1. Clone කර පරායත්තතා ස්ථාපනය කරන්න

```bash
git clone https://github.com/jorgecaa/collated-tipitaka.git
cd collated-tipitaka
npm install
```

### 2. Frontend එක ගොඩනඟන්න

```bash
npm run build
```

ගොඩනැඟීම `dist/` වෙත ලියැවෙයි, සෑම පාඨ ගොනුවකටම brotli පිටපතක් සමඟ. පළමු ගොඩනැඟීම සම්පූර්ණ
සංග්‍රහයම සංකෝචනය කරන අතර විනාඩි 7ක් පමණ වැඩිපුර ගත වේ; පසු ගොඩනැඟීම් සංකෝචනය කරන්නේ වෙනස් වූ දේ
පමණි (පිටපත් `node_modules/.cache/precompress/` හි තබා ඇත).

### 3. සෙවුම් සූචිය ගොඩනඟන්න

```bash
node tools/search-index/build.mjs
```

එය `server-data/db/search.db` ලියයි (තත්පර 25ක් පමණ). `public/text/` හෝ `public/apparatus/` වෙනස්
වන සෑම විටම එය නැවත ගොඩනඟන්න. එය නැතිව, සෙවුම පිළිතුරු දෙන්නේ සූචිය අස්ථානගත බවයි; කියවනයේ අනෙක්
කොටස් ක්‍රියා කරයි.

### 4. ඡට්ඨ සංගායනා ඡායා පිටපත් ලබා ගන්න (විකල්ප)

`scans/` Git LFS සමඟ ලුහුබඳිනු ලබන අතර clone කරන විට ලබා නොගනී (MB 790ක් පමණ). ප්‍රසිද්ධ ගබඩාව
තබා ගන්නේ ඒවායේ LFS දර්ශක පමණි, රූප නොවේ: `scans/` සෑම ස්ථාපනයකටම පවතින එකකින් පිටපත් කරන්න.
දුරස්ථ ගබඩාවක රූප තිබේ නම්:

```bash
git lfs pull --include="scans/**"
```

### 5. සේවාදායකය ධාවනය කරන්න

```bash
cd server
go build -o tipitaka_server .
./tipitaka_server -root-path=../
```

`-root-path=../` මඟින් සේවාදායකයට `dist` සහ `server-data` සොයන්නේ binary එකේ නාමාවලියට සාපේක්ෂව
බව කියයි. සේවාදායකය ආරම්භ වූ පසු <http://localhost:8402> විවෘත කරන්න. සේවාදායකය බ්‍රවුසරයක් විවෘත
නොකරයි.

සංවර්ධනය සඳහා, සේවාදායකය සමඟ `npm run dev` (port 5155 හි Vite) ධාවනය කරන්න: එය සෙවුම, ඡායා පිටපත්
සහ ශබ්දකෝෂ ඉල්ලීම් `localhost:8402` වෙත යවයි.

### සේවාදායක binary එක ගොඩනඟන්න

```bash
cd server
go build -o tipitaka_server
```

### විකල්ප දත්ත

මෙම ගොනු කිසිවක් ගබඩාවේ නැත. සෑම විශේෂාංගයක්ම අනෙක් ඒවා නැතිව ක්‍රියා කරයි, සහ කියවනය ඒ සියල්ල
නැතිව ක්‍රියා කරයි.

| විශේෂාංගය | දත්ත | ගොඩනැඟීම |
| --- | --- | --- |
| ව්‍යාකරණ කාඩ්පත සහ DPD ටැබය | `server-data/db/dpd-card.db`, `server-data/db/dpd-panel.db` (DPD, CC BY-NC-SA 4.0) | `python3 tools/dpd/build.py PATH/TO/dpd.db`, සම්පූර්ණ DPD දත්ත ගබඩාවකින් ([dpd-db releases](https://github.com/digitalpalidictionary/dpd-db/releases)). ඒවා නැතිව කාඩ්පත නොපෙනෙන අතර DPD ටැබය dpdict.net ගෙන් විමසයි. |
| Monier-Williams ටැබය | `server-data/db/mw.db` (CC BY-NC-SA 3.0) | `python3 tools/mw/build.py PATH/TO/mw-gd.zip` ([other-dictionaries releases](https://github.com/digitalpalidictionary/other-dictionaries/releases)) |
| පාලි–මියන්මාර ටැබ් | `server-data/db/pali-myanmar.db` (බලපත්‍රයක් සඳහන් නැත) | `node tools/pali-myanmar/build.mjs PATH/TO/dict.db` ([pndaza/pali-myanmar-dictionary](https://github.com/pndaza/pali-myanmar-dictionary)-වෙතින් සම්බන්ධ කරන ලද දත්ත ගබඩාව) |
| පාලි–තායි ටැබය | `server-data/db/pali-thai.db` (බලපත්‍රයක් සඳහන් නැත) | `node tools/pali-thai/build.mjs PATH/TO/BuddhistTermsPiTh-2.4.2` (Noppon Suwanpanich ගේ ශබ්දකෝෂයේ StarDict පිටපත, [nkgen.com](http://www.nkgen.com/buddhist/buddhist.htm)-වෙතින්) |
| සෑම ඡේදයක් යටින්ම පරිවර්තන | `server-data/translations/` | `python3 tools/translations/build.py PATH/TO/EPITAKA LANG…`, විවෘත කළ `epitaka.db` සහ `epitaka_<lang>.db` වලින් ([epitaka_app releases](https://github.com/dhammanana/epitaka_app/releases)) |
| ජාතික සංස්කරණවල ඡායා පිටපත් | `server-data/edition-scans/` | `tools/edition-scans/build.py`, tipitaka-collation-engine සහ Siam Rath හා කාම්බෝජ PDF වලින් (බලන්න [යෙදවීම](#යෙදවීම)) |

DoP ටැබයට දත්ත අවශ්‍ය නැත: සේවාදායකය gandhari.org relay කරයි, එබැවින් එම අඩවියට ළඟා විය හැකි
විය යුතුය.

පාඨ සංග්‍රහය, උපකරණය සහ ඡායා පිටපත් නිෂ්පාදන දත්ත වන අතර ඒවා සුරක්ෂිතව තබා ගත යුතුය.

## යෙදවීම

1. `npm run build` සමඟ frontend එක ගොඩනඟන්න.
2. Go සේවාදායකය ගොඩනඟන්න.
3. `dist/` (එහි පාඨ සහ උපකරණය අඩංගුය), `server-data/` (FTS සූචිය ඇතුළුව) සහ `scans/` යොදවන්න.
4. systemd සමඟ ක්‍රියාවලිය ක්‍රියාත්මකව තබන්න; `server/tipitaka_app.service` බලන්න.

`public/apparatus/` හි විචාරාත්මක උපකරණයට කාම්බෝජ සංස්කරණය ඇතුළත් වේ. ඡායා පිටපත් රූප වෙනම
ගොඩනඟා `server-data/edition-scans/` ස්ථාපනයට පිටපත් කරන්න. තායි රාජකීය සහ කාම්බෝජ සංස්කරණ සඳහා,
PyMuPDF, Pillow සහ Poppler හි `pdftoppm` ස්ථාපනය කර ඇති විට පහත විධානය ධාවනය කරන්න.

```bash
python3 tools/edition-scans/build.py ../tipitaka-collation-engine \
  --se-scans /path/to/siam-rath \
  --ke-scans /path/to/bedok_downloads
```

`tipitaka-collation-engine` හි PTS රූප ඇතුළත් නොවේ. ඒවා නොමැතිව විධානය එම ඡායා පිටපත් මඟ හරියි.

රෝම අක්ෂර පාඨය සහ පාඨ පමණක් ඇති Mahāsaṅgīti පෙරදසුන් එකතු කිරීමට, ධාවනය කරන්න

```bash
python3 tools/edition-scans/build-text.py ../tipitaka-collation-engine
```

Mahāsaṅgīti පෙරදසුන් SuttaCentral හි පාලි පාඨය භාවිත කරන අතර [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) වෙත සබැඳේ.

PTS මාධ්‍ය ලබා ගත හැකි බව එක් එක් කාණ්ඩය අනුව [හවුල් මාධ්‍ය ප්‍රතිපත්තියේ](server/editionscans/pts-media.json) සටහන් වේ.
කියවනය, HTTP මාර්ග සහ අපනයන ස්ක්‍රිප්ට් එම ප්‍රතිපත්තිය සෑම ආකෘතියකටම යොදයි.

## සත්‍යාපනය

XML importer regression පරීක්ෂණ `node tests/collation-import.test.mjs` සමඟ ධාවනය කරන්න.
linter එකක් හෝ ස්වයංක්‍රීය බ්‍රවුසර පරීක්ෂණ කට්ටලයක් නැත. සෑම වෙනස් කිරීමකට පසුවත් නිකුත් කිරීමට
පෙරත් `docs/essential-edition/SMOKE.md` හි අතින් කරන පරීක්ෂණ ලැයිස්තුව භාවිත කරන්න.

## හිමිකම් සහ බලපත්‍ර

Tipitaka.app හි මුල් කියවන කේතය සහ සංස්කාරක දායකත්වයන් [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
යටතේ ලබා ගත හැකිය. නිසි ගෞරවය දක්වන්න, බලපත්‍රයට සබැඳියක් දෙන්න සහ කළ වෙනස්කම් සඳහන් කරන්න.
විචාරාත්මක උපකරණයට `tipitaka-collation-engine` වෙතින් ලත් සංසන්දන දත්ත සහ එය උපුටා දක්වන සංස්කරණවල පාඨාන්තර
ඇතුළත් වේ. තෙවන පාර්ශ්වයේ ද්‍රව්‍ය තමන්ගේම කොන්දේසි රඳවා ගනී.

[කියවනයේ හිමිකම් දැන්වීම](public/help-en.html#rights-and-licenses) පාඨ සංග්‍රහය, ඡායා පිටපත් සහ
ශබ්දකෝෂ සඳහා මූලාශ්‍ර සහ කොන්දේසි දක්වයි. උරුම වූ [Path Nirvana converter](scripts/pali-script.js)
වාණිජ නොවන භාවිත දැන්වීමක් දරයි. අතුරුමුහුණතේ අයිකන [Lucide](https://lucide.dev)
([ISC license](fonts/lucide/LICENSE)) වේ.

mūla, aṭṭhakathā, ṭīkā සහ anuṭīkā පාඨ VRI පාඨයේ සංවර්ධන අනුවාදයකි, ප්‍රකාශිත නිකුතුවක් නොවේ: ඒවා 2026
ඔක්තෝබර් මාසයේදී `tools/vri-import/` මඟින් ජනනය කරන ලද්දේ VRI හි
[ප්‍රසිද්ධ XML ගොනු](https://github.com/VipassanaTech/tipitaka-xml#tipitakaorg-xml-files)
වල Devanagari මූලයෙනි; ඒවායේ අවසාන නිවැරදි කිරීම් එවකට 2024 අගෝස්තු දක්වා පැරණි විය. උපකරණය
සසඳනු ලබන්නේ එම අනුවාදයටම ය. añña පාඨ පමණක් තවමත් පැමිණෙන්නේ VRI විසින් 2018 දී ව්‍යාපෘතියට දුන්
සංග්‍රහයෙනි. VRI එහි XML ගොනු වාණිජ නොවන භාවිතය සඳහා ලබා දෙන අතර ඒවා ඇතුළත් කරන ව්‍යාපෘතිවලින්
Vipassana Research Institute වෙත ගෞරවය දක්වන ලෙස ඉල්ලයි.

`public/pali-sinhala/` හි බුද්ධදත්ත සහ සුමංගල පාලි–සිංහල ශබ්දකෝෂ [pnfo/pali-sinhala-dictionary](https://github.com/pnfo/pali-sinhala-dictionary) වෙතින් `tools/pali-sinhala/build.mjs` මඟින් පිටපත් කර ඇත; එහි බලපත්‍රයක් සඳහන් නැත. ඒවා මෙහි අවසරය ඇතිව ප්‍රකාශයට පත් කර ඇත.

පාලි–මියන්මාර ටැබ් (Tipiṭaka Pāḷi–Myanmar Dictionary, U Hoke Sein's Pāḷi–Myanmar Dictionary, Dhātvattha සහ අර්ථ සහිත පාලි ධාතු ලැයිස්තුවක්) කියවන්නේ `server-data/db/pali-myanmar.db` ය; එය [pndaza/pali-myanmar-dictionary](https://github.com/pndaza/pali-myanmar-dictionary) සම්බන්ධ කරන දත්ත ගබඩාවෙන් (`dict.db`, [Rabbit](https://github.com/Rabbit-Converter/Rabbit-Node), MIT සමඟ Zawgyi වලින් Unicode වෙත පරිවර්තනය කළ) `tools/pali-myanmar/build.mjs` මඟින් ගොඩනඟා ඇත. එම ගබඩාව හෝ දත්ත ගබඩාව බලපත්‍රයක් සඳහන් නොකරන අතර අවසරයක් ලබාගෙන නැත: ගොනුව commit කර නැත, කියවනය එහි මූලාශ්‍රය සඳහන් කරයි.

පාලි–තායි ටැබය (Noppon Suwanpanich's Pāḷi–Thai–English Dictionary of Buddhist Terms, พจนานุกรมพระพุทธธรรม บาลี–ไทย–อังกฤษ) කියවන්නේ `server-data/db/pali-thai.db` ය; එය `tools/pali-thai/build.mjs` මඟින් එහි StarDict පිටපතෙන් ගොඩනඟා ඇත. එහි මූලාශ්‍රය [nkgen.com](http://www.nkgen.com/buddhist/buddhist.htm) ය. පිටපත බලපත්‍රයක් සඳහන් නොකරන අතර අවසරය ඉල්ලා ඇත: ගොනුව commit කර නැත, කියවනය එහි කතුවරයා සහ මූලාශ්‍රය සඳහන් කරයි.

### සත්‍යාපනය කළ යුතු අවසර සහ බලපත්‍ර

| ද්‍රව්‍යය | තහවුරු කළ යුතු සාක්ෂි |
| --- | --- |
| 2018 VRI සංග්‍රහයේ Añña පාඨ | මෙම ගොනු සඳහා වෙනම අවසරයේ කොන්දේසි; VRI හි වත්මන් XML වලින් නැවත ජනනය නොකළ එකම ගොනු මේවාය. |
| Margaret Cone ගේ *A Dictionary of Pāli* | [Gandhari.org](https://gandhari.org/dop) උපුටා දක්වන Pali Text Society අවසරය, තවත් සේවාදායකයක පිටු relay කිරීම, මෙනු සැඟවීම සහ ප්‍රතිචාර cache කිරීම ආවරණය කරයිද යන්න. |
| E-Piṭaka පරිවර්තන | [ආනයනය කළ දත්ත ගබඩා නිකුතුවේ](https://github.com/dhammanana/epitaka_app/releases) නිශ්චිත අනුවාදය සහ එහි බලපත්‍රය. පෙර ව්‍යාපෘති ලේඛනවල CC BY-NC 4.0 සටහන් කර තිබිණි. [E-Piṭaka හි ebook බාගැනීම්](https://epitaka.org/en/download) CC BY 4.0 ලෙස ලැයිස්තුගත කරයි. |
| ඡට්ඨ සංගායනා සහ Buddha Jayanti ඡායා පිටපත් | එක් එක් ඩිජිටල් පිටපතේ මූලාශ්‍රය සහ කොන්දේසි, ඡට්ඨ සංගායනා ඡායා පිටපත් ගබඩාව හරහා බෙදා හැරීම සහ Buddha Jayanti ඡායා පිටපත් relay සහ cache කිරීම ඇතුළුව. |
| Siam Rath සහ කාම්බෝජ ඡායා පිටපත් | මුල් දැන්වීම්, පරිවර්තනය කළ රූප මෙම අඩවියේ සත්කාරකත්වයට ආවරණය කරයිද යන්න. |
| PTS ඡායා පිටපත් | ස්කෑන් කළ එක් එක් මුද්‍රණයට සේවය කිරීමේ පදනම, අනුරූප GRETIL පාඨයේ බලපත්‍රයෙන් ස්වාධීනව. |
| පාලි–මියන්මාර ශබ්දකෝෂ | මුද්‍රිත කෘතිවල අයිතිකරුවන් (Tipiṭaka Pāḷi–Myanmar Dictionary, StarDict පිටපතක් මියන්මාරයේ Department of Religious Affairs (1987) වෙත ආරෝපණය කරන, U Hoke Sein ගේ ශබ්දකෝෂය, Dhātvattha) සහ ඔවුන් මෙම භාවිතයට ඉඩ දෙන්නේද යන්න; pndaza ගේ දත්ත ගබඩාව බලපත්‍රයක් සඳහන් නොකරයි. |
| පාලි–තායි ශබ්දකෝෂය | මෙම අඩවියේ තම ශබ්දකෝෂය ප්‍රකාශයට පත් කිරීමට Noppon Suwanpanich ගේ අවසරය (2026-12 හි ඉල්ලා ඇත); එහි StarDict පිටපත බලපත්‍රයක් සඳහන් නොකරයි. |
| උරුම වූ පරිවර්තකය | ගබඩාවේ ඇතුළත් කර කියවනය සමඟ සපයන පිටපතට අදාළ අවසර. |

### කාම්බෝජ Tipiṭaka ඡායා පිටපත් (Kᵉ)

ඡායා පිටපත් රූප Bedok PDF පිටපත්වලින් නිර්මාණය කර ඇත. බෙදාහැරීමේ දැන්වීම 20 වන කාණ්ඩයේ
(*Majjhimanikāya, Mūlapaṇṇāsaka, Paṭhamabhāga*) සමාන්තර පිටපතක මුද්‍රිත 4 වන පිටුවේ දිස්වේ. එහි
පොත මුද්‍රණය කර පරිත්‍යාග කිරීම සම්බන්ධයෙන් **The Corporate Body of the Buddha Educational
Foundation**, Taipei වෙත ගෞරවය දක්වයි. [පදනමේ වෙබ් අඩවිය](https://www.budaedu.org/)

දැන්වීම මෙසේ කියවේ “This book is strictly for free distribution, it is not for sale.”
[මුල් බෙදාහැරීමේ දැන්වීම](public/images/ke-distribution-notice.png)

### තායි රාජකීය Tipiṭaka ඡායා පිටපත් (Sᵉ)

Siam Rath ඡායා පිටපත් පැමිණෙන්නේ Chulalongkorn University හි Office of Academic Resources හි ඩිජිටල්
එකතුවෙනි. [Siam Rath ලැයිස්තු වාර්තාව](https://digiverse.chula.ac.th/Info/item/dc:3225)

ජල සලකුණ මෙසේ කියවේ “For educational and research purposes only”. 1 වන කාණ්ඩයේ නියැදියේ 2026
දෙසැම්බර් 26 කල් ඉකුත්වන දිනයක් ද දැක්වේ.
[මුල් භාවිත දැන්වීම](public/images/se-use-notice.jpg)

### Pali Text Society (Eᵉ)

මාධ්‍ය ප්‍රතිපත්තිය ඡායා පිටපත් සහ පාඨ ලබා ගත හැකි බව වෙන් වෙන්ව පාලනය කරයි. ඩිජිටල් පාඨය GRETIL
මත පදනම් වේ, © Pali Text Society සහ Dhammakaya Foundation, 2015, `tipitaka-collation-engine` විසින් නිවැරදි කිරීම් සහ
හැඩගැන්වීම් සමඟ.
[GRETIL මූලාශ්‍රය](https://gretil.sub.uni-goettingen.de/gretil.html) · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
