# A Collated Tipiṭaka

[Español](README.es.md) · [বাংলা](README.bn.md) · [हिन्दी](README.hi.md) · [ខ្មែរ](README.km.md) · [ລາວ](README.lo.md) · [မြန်မာ](README.my.md) · [සිංහල](README.si.md) · [ไทย](README.th.md)

Chaṭṭha Saṅgāyana Tipiṭaka का पाठ-मिलान संस्करण पाठक: पूरे mūla,
aṭṭhakathā, ṭīkā, anuṭīkā और añña पाठ, टिप्पणियों, पृष्ठ चिह्नों, राष्ट्रीय संस्करणों
(Buddha Jayanti, Pali Text Society, थाई राजकीय, कंबोडियाई) और Mahāsaṅgīti की
पाठालोचना, म्यांमार की छठी संगीति के स्कैन, आठ पालि प्रदर्शन लिपियों, पूर्ण-पाठ खोज,
एक व्याकरण कार्ड और एक शब्दकोश पैनल के साथ। इंटरफ़ेस कई भाषाओं में अनूदित है।

इस संस्करण में लिपि परिवर्तक या डेस्कटॉप/Android पैकेजिंग नहीं है।

**फ़ोन और टैबलेट:** स्मार्टफ़ोन और टैबलेट के लिए समर्थन की अभी गारंटी नहीं है; भविष्य में इसकी समीक्षा की जाएगी।

## कॉलेशन सॉफ़्टवेयर

पाठालोचना एक अलग प्रोग्राम से तैयार की जाती है:
[`tipitaka-collation-engine`](https://github.com/jorgecaa/tipitaka-collation-engine)।
यह सार्वजनिक है।

पूरे कॉर्पस में रीडर यंत्र-कार्डों की Variants तालिका में 168,073 पाठभेद-पाठ पंक्तियाँ और कुल 202,814 पंक्तियाँ दिखाता है।

## रिपॉज़िटरी की संरचना

- `index.html` और `scripts/` - Vite द्वारा बंडल किया गया फ़्रंटएंड एप्लिकेशन।
- `locales/` - इंटरफ़ेस के पाठ, प्रत्येक भाषा के लिए एक कैटलॉग।
- `public/text/` - सिंहल लिपि में CST की 2,662 पाठ फ़ाइलें।
- `public/apparatus/` - Vinaya, चारों nikāya, Khuddaka Nikāya और Abhidhamma के mūla पाठों की
  पाठालोचना।
- `public/json/` - Tipiṭaka वृक्ष; `data/` - शीर्षक सूची, संपादकीय नीति और सामान्य प्रश्न।
- `scans/` - छठी संगीति के पृष्ठ स्कैन (Git LFS)।
- `server/` - पूर्ण-पाठ खोज, स्कैन, शब्दकोशों और रिपोर्टों के लिए Go सर्वर।
- `server-data/` - उत्पादन डेटा; FTS सूची यहीं रहती है।

## स्थापना

एक नया क्लोन पाठक को बना और चला सकता है: पाठ, पाठालोचना, वृक्ष, टिप्पणियाँ,
इंटरफ़ेस कैटलॉग, फ़ॉन्ट, NCPED, PED और दो पालि–सिंहल शब्दकोश रिपॉज़िटरी में हैं। पूर्ण-पाठ खोज सूची
रिपॉज़िटरी से बनाई जा सकती है; अन्य डेटा (शब्दकोश, अनुवाद, राष्ट्रीय संस्करणों के स्कैन)
उसके बाहर से आता है और वैकल्पिक है ([वैकल्पिक डेटा](#वैकल्पिक-डेटा) देखें)।

### पूर्वापेक्षाएँ

- Node.js 22.12 और npm।
- Go 1.26 या नया (`server/go.mod` में दिया संस्करण), CGO सक्षम और एक C कंपाइलर के साथ,
  `mattn/go-sqlite3` के लिए।
- Git LFS, केवल छठी संगीति के स्कैन के लिए।
- Python 3, केवल वैकल्पिक डेटा के लिए।

### 1. क्लोन करें और निर्भरताएँ स्थापित करें

```bash
git clone https://github.com/jorgecaa/collated-tipitaka.git
cd collated-tipitaka
npm install
```

### 2. फ़्रंटएंड बनाएँ

```bash
npm run build
```

बिल्ड `dist/` में लिखा जाता है, प्रत्येक पाठ फ़ाइल की एक brotli प्रति के साथ। पहला बिल्ड
पूरे कॉर्पस को संपीड़ित करता है और इसमें लगभग 7 मिनट अधिक लगते हैं; बाद के बिल्ड केवल
वही संपीड़ित करते हैं जो बदला है (प्रतियाँ `node_modules/.cache/precompress/` में रखी जाती हैं)।

### 3. खोज सूची बनाएँ

```bash
node tools/search-index/build.mjs
```

यह `server-data/db/search.db` लिखता है (लगभग 25 सेकंड)। जब भी `public/text/` या
`public/apparatus/` बदले, इसे फिर से बनाएँ। इसके बिना खोज यह उत्तर देती है कि सूची
अनुपलब्ध है; पाठक का शेष भाग काम करता है।

### 4. छठी संगीति के स्कैन प्राप्त करें (वैकल्पिक)

`scans/` Git LFS से ट्रैक किया जाता है और क्लोन करते समय प्राप्त नहीं होता (लगभग 790 MB)।
सार्वजनिक रिपॉज़िटरी में केवल उनके LFS पॉइंटर हैं, चित्र नहीं: `scans/` को किसी मौजूदा
स्थापना से प्रत्येक स्थापना पर कॉपी करें। जहाँ कोई रिमोट चित्र रखता हो:

```bash
git lfs pull --include="scans/**"
```

### 5. सर्वर चलाएँ

```bash
cd server
go build -o tipitaka_server .
./tipitaka_server -root-path=../
```

`-root-path=../` सर्वर को बताता है कि `dist` और `server-data` को बाइनरी की निर्देशिका के
सापेक्ष खोजे। सर्वर शुरू होने के बाद <http://localhost:8402> खोलें।
सर्वर ब्राउज़र नहीं खोलता।

विकास के लिए, सर्वर के साथ `npm run dev` (पोर्ट 5155 पर Vite) चलाएँ: यह खोज, स्कैन और
शब्दकोश के अनुरोध `localhost:8402` को भेजता है।

### सर्वर बाइनरी बनाएँ

```bash
cd server
go build -o tipitaka_server
```

### वैकल्पिक डेटा

इनमें से कोई भी फ़ाइल रिपॉज़िटरी में नहीं है। प्रत्येक सुविधा दूसरों के बिना काम करती है,
और पाठक इन सबके बिना काम करता है।

| सुविधा | डेटा | बिल्ड |
| --- | --- | --- |
| व्याकरण कार्ड और DPD टैब | `server-data/db/dpd-card.db`, `server-data/db/dpd-panel.db` (DPD, CC BY-NC-SA 4.0) | `python3 tools/dpd/build.py PATH/TO/dpd.db`, पूर्ण DPD डेटाबेस से ([dpd-db releases](https://github.com/digitalpalidictionary/dpd-db/releases))। इनके बिना कार्ड नहीं दिखता और DPD टैब dpdict.net से पूछता है। |
| Monier-Williams टैब | `server-data/db/mw.db` (CC BY-NC-SA 3.0) | `python3 tools/mw/build.py PATH/TO/mw-gd.zip` ([other-dictionaries releases](https://github.com/digitalpalidictionary/other-dictionaries/releases)) |
| पालि–म्यांमार टैब | `server-data/db/pali-myanmar.db` (लाइसेंस घोषित नहीं) | `node tools/pali-myanmar/build.mjs PATH/TO/dict.db` ([pndaza/pali-myanmar-dictionary](https://github.com/pndaza/pali-myanmar-dictionary) से लिंक किया गया डेटाबेस) |
| पालि–थाई टैब | `server-data/db/pali-thai.db` (लाइसेंस घोषित नहीं) | `node tools/pali-thai/build.mjs PATH/TO/BuddhistTermsPiTh-2.4.2` (Noppon Suwanpanich के शब्दकोश की StarDict प्रति, [nkgen.com](http://www.nkgen.com/buddhist/buddhist.htm) से) |
| प्रत्येक अनुच्छेद के नीचे अनुवाद | `server-data/translations/` | `python3 tools/translations/build.py PATH/TO/EPITAKA LANG…`, अनज़िप किए गए `epitaka.db` और `epitaka_<lang>.db` से ([epitaka_app releases](https://github.com/dhammanana/epitaka_app/releases)) |
| राष्ट्रीय संस्करणों के स्कैन | `server-data/edition-scans/` | `tools/edition-scans/build.py`, tipitaka-collation-engine और Siam Rath तथा कंबोडियाई PDF से ([परिनियोजन](#परिनियोजन) देखें) |

DoP टैब को किसी डेटा की आवश्यकता नहीं है: सर्वर gandhari.org को रिले करता है, इसलिए उस
साइट का पहुँच में होना आवश्यक है।

पाठ कॉर्पस, पाठालोचना और स्कैन उत्पाद का डेटा हैं और इन्हें सुरक्षित रखा जाना चाहिए।

## परिनियोजन

1. `npm run build` से फ़्रंटएंड बनाएँ।
2. Go सर्वर बनाएँ।
3. `dist/` (इसमें पाठ और पाठालोचना है), `server-data/` (FTS सूची सहित) और `scans/`
   परिनियोजित करें।
4. प्रक्रिया को systemd से चालू रखें; `server/tipitaka_app.service` देखें।

`public/apparatus/` की पाठालोचना में कंबोडियाई संस्करण शामिल है।
स्कैन चित्र अलग से बनाएँ और `server-data/edition-scans/` को स्थापना में कॉपी करें।
थाई राजकीय और कंबोडियाई संस्करणों के लिए, PyMuPDF, Pillow और Poppler का `pdftoppm`
स्थापित करके निम्न आदेश चलाएँ।

```bash
python3 tools/edition-scans/build.py ../tipitaka-collation-engine \
  --se-scans /path/to/siam-rath \
  --ke-scans /path/to/bedok_downloads
```

`tipitaka-collation-engine` में PTS की छवियाँ शामिल नहीं हैं। उनके बिना यह कमांड वे स्कैन छोड़ देता है।

रोमन लिपि के पृष्ठ पाठ और केवल-पाठ वाले Mahāsaṅgīti पूर्वावलोकन जोड़ने के लिए, चलाएँ

```bash
python3 tools/edition-scans/build-text.py ../tipitaka-collation-engine
```

Mahāsaṅgīti पूर्वावलोकन SuttaCentral के पालि पाठ का उपयोग करते हैं और
[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) से जुड़ते हैं।

PTS मीडिया की उपलब्धता प्रत्येक खंड के अनुसार [साझा मीडिया नीति](server/editionscans/pts-media.json) में दर्ज है।
पाठक, HTTP रूट और निर्यात स्क्रिप्ट प्रत्येक प्रारूप पर यह नीति लागू करते हैं।

## सत्यापन

XML आयातक के प्रतिगमन परीक्षण `node tests/collation-import.test.mjs` से चलाएँ।
कोई लिंटर या स्वचालित ब्राउज़र परीक्षण-समूह नहीं है। प्रत्येक परिवर्तन के बाद और
प्रकाशन से पहले `docs/essential-edition/SMOKE.md` की मैन्युअल जाँच-सूची का उपयोग करें।

## अधिकार और लाइसेंस

Tipitaka.app का मूल पाठक कोड और संपादकीय योगदान
[CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) के अंतर्गत उपलब्ध हैं।
उचित श्रेय दें, लाइसेंस का लिंक दें और किए गए किसी भी परिवर्तन को इंगित करें। पाठालोचना में
`tipitaka-collation-engine` का कॉलेशन डेटा और उन संस्करणों के पाठभेद शामिल हैं जिन्हें वह उद्धृत
करती है। तृतीय-पक्ष सामग्री अपनी शर्तें बनाए रखती है।

[पाठक की अधिकार सूचना](public/help-en.html#rights-and-licenses) कॉर्पस, प्रतिकृतियों और
शब्दकोशों के स्रोत और शर्तें बताती है। विरासत में मिला
[Path Nirvana converter](scripts/pali-script.js) गैर-व्यावसायिक उपयोग की सूचना के साथ आता है।
इंटरफ़ेस के आइकन [Lucide](https://lucide.dev) के हैं
([ISC license](fonts/lucide/LICENSE))।

mūla, aṭṭhakathā, ṭīkā और anuṭīkā पाठ VRI के पाठ का एक विकास संस्करण हैं, कोई प्रकाशित
रिलीज़ नहीं: वे अक्टूबर 2026 में `tools/vri-import/` द्वारा VRI की
[सार्वजनिक XML फ़ाइलों](https://github.com/VipassanaTech/tipitaka-xml#tipitakaorg-xml-files)
के Devanagari मास्टर से उत्पन्न किए गए थे, जिनके अंतिम सुधार तब अगस्त 2024 के थे। पाठालोचना उसी
संस्करण के विरुद्ध मिलाई गई है। केवल añña पाठ अब भी उस कॉर्पस से आते हैं जो VRI ने परियोजना को
2018 में दिया था। VRI अपनी XML फ़ाइलें गैर-व्यावसायिक उपयोग के लिए उपलब्ध कराता है और परियोजनाओं से
उन्हें शामिल करते समय Vipassana Research Institute को श्रेय देने का अनुरोध करता है।

`public/pali-sinhala/` में बुद्धदत्त और सुमङ्गल के पालि–सिंहल शब्दकोश [pnfo/pali-sinhala-dictionary](https://github.com/pnfo/pali-sinhala-dictionary) से `tools/pali-sinhala/build.mjs` द्वारा कॉपी किए गए हैं, जो कोई लाइसेंस नहीं बताता; इन्हें यहाँ अनुमति से प्रकाशित किया गया है।

पालि–म्यांमार टैब (Tipiṭaka Pāḷi–Myanmar Dictionary, U Hoke Sein's Pāḷi–Myanmar Dictionary, Dhātvattha और अर्थों सहित पालि धातुओं की सूची) `server-data/db/pali-myanmar.db` पढ़ते हैं, जिसे `tools/pali-myanmar/build.mjs` उस डेटाबेस से बनाता है जिसका लिंक [pndaza/pali-myanmar-dictionary](https://github.com/pndaza/pali-myanmar-dictionary) देता है (`dict.db`, Zawgyi से Unicode में [Rabbit](https://github.com/Rabbit-Converter/Rabbit-Node), MIT द्वारा रूपांतरित)। न वह रिपॉज़िटरी न ही डेटाबेस कोई लाइसेंस बताते हैं, और कोई अनुमति नहीं ली गई है: फ़ाइल रिपॉज़िटरी में शामिल नहीं है, और पाठक इसका स्रोत बताता है।

पालि–थाई टैब (Noppon Suwanpanich's Pāḷi–Thai–English Dictionary of Buddhist Terms, พจนานุกรมพระพุทธธรรม บาลี–ไทย–อังกฤษ) `server-data/db/pali-thai.db` पढ़ता है, जिसे `tools/pali-thai/build.mjs` उसकी StarDict प्रति से बनाता है; इसका स्रोत [nkgen.com](http://www.nkgen.com/buddhist/buddhist.htm) है। प्रति कोई लाइसेंस नहीं बताती और अनुमति माँगी गई है: फ़ाइल रिपॉज़िटरी में शामिल नहीं है, और पाठक इसके लेखक और स्रोत का उल्लेख करता है।

### सत्यापित की जाने वाली अनुमतियाँ और लाइसेंस

| सामग्री | पुष्टि के लिए साक्ष्य |
| --- | --- |
| 2018 के VRI कॉर्पस के Añña पाठ | इन फ़ाइलों की अलग अनुमति की शर्तें, जो VRI की वर्तमान XML से पुनः उत्पन्न न की गई एकमात्र फ़ाइलें हैं। |
| Margaret Cone की *A Dictionary of Pāli* | क्या [Gandhari.org](https://gandhari.org/dop) द्वारा उद्धृत Pali Text Society की अनुमति किसी अन्य सर्वर पर पृष्ठों को रिले करने, मेनू छिपाने और उत्तरों को कैश करने को कवर करती है। |
| E-Piṭaka अनुवाद | [आयात किए गए डेटाबेस रिलीज़](https://github.com/dhammanana/epitaka_app/releases) का सटीक संस्करण और उसका लाइसेंस। परियोजना के पहले के दस्तावेज़ों में CC BY-NC 4.0 दर्ज था। [E-Piṭaka के ebook डाउनलोड](https://epitaka.org/en/download) CC BY 4.0 बताते हैं। |
| छठी संगीति और Buddha Jayanti के स्कैन | प्रत्येक डिजिटल प्रति का स्रोत और शर्तें, जिनमें छठी संगीति के स्कैन का रिपॉज़िटरी में वितरण और Buddha Jayanti स्कैन का रिले और कैशिंग शामिल हैं। |
| Siam Rath और कंबोडियाई स्कैन | क्या मूल सूचनाएँ इस साइट पर रूपांतरित चित्रों की होस्टिंग को कवर करती हैं। |
| PTS प्रतिकृतियाँ | प्रत्येक स्कैन किए गए मुद्रण को प्रस्तुत करने का आधार, संबंधित GRETIL पाठ के लाइसेंस से स्वतंत्र रूप से। |
| पालि–म्यांमार शब्दकोश | मुद्रित कृतियों के अधिकार धारक (Tipiṭaka Pāḷi–Myanmar Dictionary, जिसे एक StarDict प्रति म्यांमार के Department of Religious Affairs (1987) को श्रेय देती है, U Hoke Sein का शब्दकोश, Dhātvattha) और क्या वे इस उपयोग की अनुमति देते हैं; pndaza का डेटाबेस कोई लाइसेंस नहीं बताता। |
| पालि–थाई शब्दकोश | इस साइट पर अपना शब्दकोश प्रकाशित करने के लिए Noppon Suwanpanich की अनुमति (2026-12 में माँगी गई); उसकी StarDict प्रति कोई लाइसेंस नहीं बताती। |
| विरासत में मिला परिवर्तक | रिपॉज़िटरी में शामिल और पाठक के साथ प्रस्तुत प्रति के लिए लागू अनुमतियाँ। |

### कंबोडियाई Tipiṭaka स्कैन (Kᵉ)

स्कैन चित्र Bedok PDF प्रतियों से बनाए गए हैं। वितरण सूचना खंड 20
(*Majjhimanikāya, Mūlapaṇṇāsaka, Paṭhamabhāga*) की एक समानांतर प्रति के मुद्रित पृष्ठ 4 पर है।
यह पुस्तक के मुद्रण और दान का श्रेय **The Corporate
Body of the Buddha Educational Foundation**, ताइपे, को देती है। [फ़ाउंडेशन की वेबसाइट](https://www.budaedu.org/)

सूचना में लिखा है “This book is strictly for free distribution, it is not for sale.”
[मूल वितरण सूचना](public/images/ke-distribution-notice.png)

### थाई राजकीय Tipiṭaka स्कैन (Sᵉ)

Siam Rath स्कैन Chulalongkorn University के Office of Academic Resources के डिजिटल संग्रह से आते हैं।
[Siam Rath सूची प्रविष्टि](https://digiverse.chula.ac.th/Info/item/dc:3225)

वॉटरमार्क में लिखा है “For educational and research purposes only”। खंड 1 के नमूने में 26 दिसंबर 2026 की
समाप्ति तिथि भी दिखती है।
[मूल उपयोग सूचना](public/images/se-use-notice.jpg)

### Pali Text Society (Eᵉ)

मीडिया नीति प्रतिकृति और पाठ की उपलब्धता को अलग-अलग नियंत्रित करती है। डिजिटल पाठ GRETIL पर
आधारित है, © Pali Text Society और
Dhammakaya Foundation, 2015, जिसमें `tipitaka-collation-engine` के सुधार और स्वरूपण हैं।
[GRETIL स्रोत](https://gretil.sub.uni-goettingen.de/gretil.html) · [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/)
