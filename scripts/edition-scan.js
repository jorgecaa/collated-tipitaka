"use strict";

// The page a reading of the apparatus comes from. The sigla of the national editions in the apparatus
// popup (Eᵉ, Cᵉ, Sᵉ, Kᵉ) are blue, each with a small eye. Hover previews the scan, and clicking
// the siglum pins the viewer so it stays open after the pointer leaves both popups.
//   Eᵉ  Pali Text Society   pts:MN:I:1      → /edition-scans/pts/MN/I/1.jpg (local images)
//   Cᵉ  Buddha Jayanti      bjt:mn-1:2      → /edition-scans/bjt/mn-1/2 (relayed from pitaka.lk)
//   Sᵉ  Thai                se:25:324#21    → /edition-scans/se/25/324.jpg (local images)
//   Kᵉ  Cambodian           ke:20:1         → /edition-scans/ke/20/1.png (local images; "ke:20:1?": a page
//                                              whose number the edition does not print)
//   Ms  Mahāsaṅgīti          ms:dn1          → /edition-scans/text/ms/dn1.txt
// See server/editionscans and tools/edition-scans/build.py.

import { locale, t } from './i18n.js';
import { bookOf } from './tree-book.js';
import { appSettings } from './settings.js';
import { rightsLink } from './util.js';
import { append, create, getText, hide, insertBefore, isVisible, show, toggle } from './dom.js';
import { visibleBottom, visibleRight } from './apparatus-popup.js';
import { ScanViewer, scanButton } from './scan-viewer.js';
import { imageZone } from './scan-zone.js';

const paliLang = script => script == 'ro' ? 'pi-Latn' : 'pi';
import { frameKept, makePopupFrame, markDragHandle, popupButtons, resetFrame, setPinned } from './popup-frame.js';
import { escapeLayer, LAYER } from './layers.js';
import { editionReadingSpans, paliIn } from './reading-diff.js';
import ptsMedia from '../server/editionscans/pts-media.json';
import ptsPrintings from './pts-printings.json';
import { isCommentary } from './pts-commentaries.js';
import bjtBooks from './edition-bjt-books.json';
import { copyReference } from './edition-reference.js';
import { TextProcessor, Script } from './pali-script.js';

const FRAME = { width: 470, height: 710 };   // px; smaller in proportion when the window is
const MARGIN = 8;
const MIN_SCALE = 0.5;    // the least the frame shrinks to stay beside the apparatus popup
const SHOW_DELAY = 350;
export const SCAN_TRANSITION_DELAY = 350;   // time to cross between the apparatus and the scan

// the PTS volumes the apparatus cites, and the commentaries (editors and years from the volumes, as foureditions has
// them); a volume issued in parts has the year of each part, by the first page of the part
const PTS_BOOKS = {
    Vin: { title: 'The Vinaya Piṭakaṃ', publisher: 'Williams and Norgate', volumes: {
        I: { editor: 'Hermann Oldenberg', years: [[1, 1879]] },
        II: { editor: 'Hermann Oldenberg', years: [[1, 1880]] },
        III: { editor: 'Hermann Oldenberg', years: [[1, 1881]] },
        IV: { editor: 'Hermann Oldenberg', years: [[1, 1882]] },
        V: { editor: 'Hermann Oldenberg', years: [[1, 1883]] } } },
    DN: { title: 'The Dīgha Nikāya', volumes: {
        I: { editor: 'T. W. Rhys Davids & J. Estlin Carpenter', years: [[1, 1890]] },
        II: { editor: 'T. W. Rhys Davids & J. Estlin Carpenter', years: [[1, 1903]] },
        III: { editor: 'J. Estlin Carpenter', years: [[1, 1911]] } } },   // title page: 1911 (preface January 1911)
    MN: { title: 'The Majjhima-Nikāya', volumes: {
        I: { editor: 'V. Trenckner', years: [[1, 1888]] },
        II: { editor: 'Robert Chalmers', years: [[1, 1896], [145, 1898]] },
        III: { editor: 'Robert Chalmers', years: [[1, 1899], [125, 1900], [221, 1902]] } } },
    SN: { title: 'The Saṃyutta-Nikāya', volumes: {
        I: { editor: 'M. Léon Feer', years: [[1, 1884]] },
        II: { editor: 'M. Léon Feer', years: [[1, 1888]] },
        III: { editor: 'M. Léon Feer', years: [[1, 1890]] },
        IV: { editor: 'M. Léon Feer', years: [[1, 1894]] },
        V: { editor: 'M. Léon Feer', years: [[1, 1898]] } } },
    AN: { title: 'The Aṅguttara-Nikāya', volumes: {
        I: { editor: 'Richard Morris', years: [[1, 1885]] },
        II: { editor: 'Richard Morris', years: [[1, 1888]] },
        III: { editor: 'E. Hardy', years: [[1, 1896]] },   // title page: 1896
        IV: { editor: 'E. Hardy', years: [[1, 1899]] },
        V: { editor: 'E. Hardy', years: [[1, 1900]] } } },
    // the Abhidhamma: one volume each (volume 0); the year is the scanned printing's, a reprint for
    // the Vibhaṅga (1904), the Dhātukathā (1892) and the Kathāvatthu (1894–97, two volumes in one)
    Dhs: { title: 'The Dhammasaṅgaṇi', volumes: { 0: { editor: 'Edward Müller', years: [[1, '1885/1978']] } } },   // scan: first published 1885, reprinted 1978
    Vibh: { title: 'The Vibhaṅga', volumes: { 0: { editor: 'C. A. F. Rhys Davids', years: [[1, '1904/1978']] } } },   // scan: first published 1904, reprinted 1978
    Dhātuk: { title: 'The Dhātukathā', volumes: { 0: { editor: 'Edmund R. Gooneratne', years: [[1, '1892/1987']] } } },   // scan: first published 1892, reprinted with corrections 1963, reprinted 1987
    Pp: { title: 'The Puggala-paññatti', volumes: { 0: { editor: 'Richard Morris', years: [[1, 1883]] } } },
    Kv: { title: 'Kathāvatthu', volumes: { 0: { editor: 'Arnold C. Taylor', years: [[1, '1894/1979'], [317, '1897/1979']] } } },   // scan: vol. I 1894, vol. II (from p. 317) 1897, combined reprint 1979
    Khp: { title: 'The Khuddakapāṭha', volumes: { 0: { editor: 'Helmer Smith', years: [[1, 1915]] } } },
    Dhp: { title: 'Dhammapada', volumes: { 0: { editor: 'Oskar von Hinüber & K. R. Norman', years: [[1, 1995]] } } },
    Ud: { title: 'Udānaṃ', volumes: { 0: { editor: 'Paul Steinthal', years: [[1, 1885]] } } },
    Iti: { title: 'Itivuttaka', volumes: { 0: { editor: 'Ernst Windisch', years: [[1, 1889]] } } },
    Snp: { title: 'Sutta-Nipāta', volumes: { 0: { editor: 'Dines Andersen & Helmer Smith', years: [[1, '1913/1948']] } } },   // scan: Geoffrey Cumberlege imprint, 1913; the same imprint reads "First published 1913, Reprinted 1948"
    Vv: { title: 'Vimānavatthu and Petavatthu', volumes: { 0: { editor: 'N. A. Jayawickrama', years: [[1, 1977]] } } },
    Pv: { title: 'Vimānavatthu and Petavatthu', volumes: { 0: { editor: 'N. A. Jayawickrama', years: [[1, 1977]] } } },
    Thag: { title: 'The Thera- and Therī-gāthā', volumes: { 0: { editor: 'Hermann Oldenberg & Richard Pischel', years: [[1, 1883]] } } },
    Thig: { title: 'The Thera- and Therī-gāthā', volumes: { 0: { editor: 'Hermann Oldenberg & Richard Pischel', years: [[1, 1883]] } } },
    Ja: { title: 'The Jātaka together with its commentary', publisher: 'Trübner & Co.', volumes: {
        I: { editor: 'V. Fausböll', years: [[1, 1877]] }, II: { editor: 'V. Fausböll', years: [[1, 1879]] },
        III: { editor: 'V. Fausböll', years: [[1, 1883]] }, IV: { editor: 'V. Fausböll', years: [[1, 1887]] },
        V: { editor: 'V. Fausböll', years: [[1, 1891]] }, VI: { editor: 'V. Fausböll', years: [[1, 1896]] } } },
    // "Nidd I" names the Mahāniddesa (Nidd II is the Cūḷaniddesa), one book: no volume in its reference
    Nidd: { title: 'Mahāniddesa', unnumbered: true, volumes: { I: { editor: 'L. de la Vallée Poussin & E. J. Thomas', years: [[1, '1916/1978'], [255, '1917/1978']] } } },   // scan: part I 1916, part II (from p. 255) 1917, combined reprint 1978
    Ps: { title: 'The Paṭisambhidāmagga', volumes: {
        I: { editor: 'Arnold C. Taylor', years: [[1, 1905]] }, II: { editor: 'Arnold C. Taylor', years: [[1, 1907]] } } },
    'Tha-ap': { title: 'The Apadāna of the Khuddaka Nikāya', volumes: {
        I: { editor: 'Mary E. Lilley', years: [[1, '1925/2000']] }, II: { editor: 'Mary E. Lilley', years: [[1, '1927/2000']] } } },   // scan: © Pali Text Society 2000, the first edition's text
    Bv: { title: 'Buddhavaṃsa and Cariyāpiṭaka', volumes: { 0: { editor: 'N. A. Jayawickrama', years: [[1, 1974]] } } },
    Cp: { title: 'Buddhavaṃsa and Cariyāpiṭaka', volumes: { 0: { editor: 'N. A. Jayawickrama', years: [[1, 1974]] } } },
    Mil: { title: 'The Milindapañho', publisher: 'Williams and Norgate', volumes: { 0: { editor: 'V. Trenckner', years: [[1, 1880]] } } },
    Nett: { title: 'The Nettippakaraṇa', volumes: { 0: { editor: 'E. Hardy', years: [[1, 1902]] } } },
    Peṭ: { title: 'Peṭakopadesa', volumes: { 0: { editor: 'Arabinda Barua', years: [[1, 1949]] } } },
    // the commentaries, opened from the page marks (pts-commentaries.js); the years are those the
    // scanned printing gives (that of MN-a IV-V dates both parts 1931; part V's own title page, 1938)
    'DN-a': { title: 'The Sumaṅgala-vilāsinī', volumes: {
        I: { editor: 'T. W. Rhys Davids & J. Estlin Carpenter', years: [[1, 1886]] },
        II: { editor: 'W. Stede', years: [[1, 1931]] },
        III: { editor: 'W. Stede', years: [[1, '1932/1971']] } } },
    'MN-a': { title: 'Papañcasūdanī', volumes: {
        I: { editor: 'J. H. Woods & D. Kosambi', years: [[1, '1922/1977']] },
        II: { editor: 'J. H. Woods & D. Kosambi', years: [[1, '1928/1979']] },
        III: { editor: 'I. B. Horner', years: [[1, '1930/1976']] },
        IV: { editor: 'I. B. Horner', years: [[1, '1931/1977']] },
        V: { editor: 'I. B. Horner', years: [[1, '1931/1977']] } } },
    'SN-a': { title: 'Sārattha-ppakāsinī', volumes: {
        I: { editor: 'F. L. Woodward', years: [[1, '1929/1977']] },
        II: { editor: 'F. L. Woodward', years: [[1, '1932/1977']] },
        III: { editor: 'F. L. Woodward', years: [[1, '1928/1977']] } } },
    'Khp-a': { title: 'Paramatthajotikā I', volumes: { 0: { editor: 'Helmer Smith', years: [[1, 1915]] } } },
    'Dhp-a': { title: 'The Commentary on the Dhammapada', volumes: { I: { editor: 'H. C. Norman', years: [[1, 1906]] } } },
    'Thig-a': { title: 'Paramatthadīpanī: Dhammapāla’s Commentary on the Therīgāthā', volumes: { 0: { editor: 'Edward Müller', years: [[1, 1893]] } } },
    'Pv-a': { title: 'Paramattha-dīpanī, Part III: the Commentary of the Peta-vatthu', volumes: { 0: { editor: 'E. Hardy', years: [[1, 1894]] } } },
    'Dhs-a': { title: 'The Atthasālinī', volumes: { 0: { editor: 'Edward Müller', years: [[1, 1897]] } } },
    // these three in the Journal of the Pali Text Society
    'Pp-a': { title: 'Puggala-paññatti-aṭṭhakathā', volumes: { 0: { editor: 'Georg Landsberg & C. A. F. Rhys Davids', years: [[1, '1913–1914']] } } },
    'Kv-a': { title: 'Kathāvatthuppakaraṇa-aṭṭhakathā', volumes: { 0: { editor: 'J. Minayeff', years: [[1, 1889]] } } },
    'Yam-a': { title: 'Yamakappakaraṇaṭṭhakathā', volumes: { 0: { editor: 'C. A. F. Rhys Davids', years: [[1, '1910–1912']] } } },
};

// the BJT volumes the apparatus cites, as their title pages on pitaka.lk give them (title, volume
// of the series, translators, editor, patron and year, B.E. and C.E.). For DN III, SN IV-V and AN V
// the scans start after the title page, and the MN I and AN I title pages give no year: those
// fields are left out. Volumes are named as pitaka.lk names their pages (DN1_Page_, …; see
// edition-scans/bjt.json); bjtVolume gives the volume of a BJT file.
const BJT_SERIES = 'Buddha Jayanti Tripiṭaka Series';
const BJT_BOARD = name => `the ${name} Editorial Board of the Tripiṭaka Translation Committee`;
const BJT_VOLUMES = {
    DN1: { title: 'Dīghanikāya, Part I', volume: 'VII', translator: 'Balangoda Ānanda Maitreya Thera',
        patron: 'the Government of Ceylon', year: 1962, be: 2505 },
    DN2: { title: 'Dīghanikāya, Part II', volume: 'VIII', translator: 'Balangoda Ānanda Maitreya Thera',
        patron: 'the Republic of Sri Lanka', year: 1976, be: 2519 },
    DN3: { title: 'Dīghanikāya, Part III' },
    MN1: { title: 'Majjhimanikāya, Part I: Mūlapaṇṇāsaka', volume: 'X', translator: BJT_BOARD('Majjhimanikāya') },
    MN2: { title: 'Majjhimanikāya, Part II: Majjhimapaṇṇāsaka', volume: 'XI', editor: 'Labugama Laṅkānanda Thera',
        translator: 'Kodagoda Ñāṇāloka Thera & Karahampitigoda Sumanasāra Thera',
        patron: 'the Government of Ceylon', year: 1973, be: 2516 },
    MN3: { title: 'Majjhimanikāya, Part III: Uparipaṇṇāsaka', volume: 'XII', editor: 'Labugama Laṅkānanda Thera',
        translator: 'Labugama Laṅkānanda Thera & Karahampitigoda Sumanasāra Thera',
        patron: 'the Republic of Sri Lanka', year: 1974, be: 2517 },
    SN1: { title: 'Saṃyuttanikāya, Part I', volume: 'XIII', translator: BJT_BOARD('Saṃyuttanikāya'),
        patron: 'the Government of Ceylon', year: 1960, be: 2503 },
    SN2: { title: 'Saṃyuttanikāya, Part II', volume: 'XIV', translator: BJT_BOARD('Saṃyuttanikāya'),
        patron: 'the Government of Ceylon', year: 1962, be: 2505 },
    SN3: { title: 'Saṃyuttanikāya, Part III: Khandhakavagga', volume: 'XV', editor: 'the Tripiṭaka Editorial Board',
        translator: BJT_BOARD('Saṃyuttanikāya'),
        patron: 'the Democratic Socialist Republic of Sri Lanka', year: 1983, be: 2526 },
    SN4: { title: 'Saṃyuttanikāya, Part IV: Saḷāyatanavagga' },
    SN5: { title: 'Saṃyuttanikāya, Part V: Mahāvagga (1)' },
    SN6: { title: 'Saṃyuttanikāya, Part V: Mahāvagga (2)' },
    AN1: { title: 'Aṅguttaranikāya, Part I', volume: 'XVIII', translator: BJT_BOARD('Aṅguttaranikāya') },
    AN2: { title: 'Aṅguttaranikāya, Part II', volume: 'XIX', translator: BJT_BOARD('Aṅguttaranikāya'),
        patron: 'the Government of Ceylon', year: 1962, be: 2505 },
    AN3: { title: 'Aṅguttaranikāya, Part III', volume: 'XX', translator: BJT_BOARD('Aṅguttaranikāya'),
        patron: 'the Government of Ceylon', year: 1968, be: 2512 },
    AN4: { title: 'Aṅguttaranikāya, Part IV', volume: 'XXI', translator: BJT_BOARD('Aṅguttaranikāya'),
        patron: 'the Government of Ceylon', year: 1970, be: 2513 },
    AN5: { title: 'Aṅguttaranikāya, Part V' },
    AN6: { title: 'Aṅguttaranikāya, Part VI', volume: 'XXIII', translator: BJT_BOARD('Aṅguttaranikāya'),
        patron: 'the Republic of Sri Lanka', year: 1977, be: 2520 },
};
const BJT_SN5_SECOND_BOOK = ['sn-5-7', 'sn-5-11', 'sn-5-12'];
const BJT_AN_PARTS = [0, 1, 1, 1, 2, 3, 4, 4, 5, 5, 6, 6];   // nipāta → part

// "an-10-3" → "AN6": DN, MN and SN files are numbered by part, AN files by nipāta
function bjtVolume(file) {
    const m = /^(dn|mn|sn|an)-(\d+)/.exec(file);
    if (!m) return '';
    if (BJT_SN5_SECOND_BOOK.includes(file)) return 'SN6';
    return m[1].toUpperCase() + (m[1] == 'an' ? BJT_AN_PARTS[+m[2]] : m[2]);
}

// the book of a scan at the foot: only title, year and author (the edition, volume and page are
// in the title bar). A year is passed as text: as a number it would be written 1,980.
function citation(title, year, author) {
    year = year ? String(year) : '';
    if (year && author) return t('edition-scan.citation', { title, year, author });
    if (year) return t('edition-scan.citation-no-author', { title, year });
    if (author) return t('edition-scan.citation-no-year', { title, author });
    return t('edition-scan.citation-title', { title });
}

// the book a BJT file is in: its editor, or else its translator, as author; the series alone
// when the volume is not known
function bjtCitation(file) {
    const v = BJT_VOLUMES[bjtVolume(file)];
    if (!v) {
        const details = BJT_EXTRA[bjtBooks[file]];
        return details ? citation(details[0], details[2]) : BJT_SERIES;
    }
    return citation(v.title, v.year, v.editor || v.translator);
}

// the pages whose scan comes from another printing than the volume's (a reprint, another
// edition: pts-printings.json, read from each PDF's title page), "SN:V:42" → its printing
const PTS_PRINTINGS = new Map(ptsPrintings.printings.flatMap(p =>
    p.pages.map(page => [`${p.book}:${p.volume}:${page}`, p])));

// the year a PTS page is cited by: its printing's ("1898/1960", original/republished, APA 7),
// else its volume's, by the part the page is in
function ptsYear(book, volume, page) {
    const printing = PTS_PRINTINGS.get(`${book}:${volume}:${+page}`);
    if (printing?.year) return printing.year;
    const v = PTS_BOOKS[book]?.volumes[volume];
    return v ? (v.years.filter(([first]) => first <= +page).pop() || [])[1] : '';
}

// the book a PTS page is in, its editor as author; "" when the volume is not known
function ptsCitation(book, volume, page) {
    const b = PTS_BOOKS[book], v = b && b.volumes[volume];
    if (!v) return '';
    return citation(b.title, ptsYear(book, volume, page), v.editor);
}

const SCAN_NOTICES = {
    Ce: { key: 'edition-scan.bjt-source', href: 'https://pitaka.lk/bjt/', label: 'Tipitaka.lk' },
    Ke: { key: 'edition-scan.ke-distribution', params: { foundation: 'The Corporate Body of the Buddha Educational Foundation' },
        href: './images/ke-distribution-notice.png' },
    Se: { key: 'edition-scan.se-use-notice', href: './images/se-use-notice.jpg' },
};
export const MS_LICENSE_LABEL = 'CC0 1.0';
const TEXT_NOTICES = {
    Be: { key: 'copy.pali-credit' },   // the reader's own text, the VRI's: credited as a copy of it is
    Ee: { key: 'edition-scan.pts-text-rights', href: 'https://creativecommons.org/licenses/by-sa/4.0/', label: 'CC BY-SA 4.0' },
    Ms: { href: 'https://creativecommons.org/publicdomain/zero/1.0/', label: MS_LICENSE_LABEL },
};

// the volumes of the Cambodian edition the collation reads (1-96 of its 110), by number, as named in
// foureditions (data/raw/khmer/ke-volumes.json)
const KE_SERIES = 'Cambodian Tipiṭaka';
const KE_VOLUMES = [null,
    'Mahāvibhaṅga Paṭhamabhāga', 'Mahāvibhaṅga Dutiyabhāga', 'Mahāvibhaṅga Tatiyabhāga',
    'Mahāvibhaṅga Catutthabhāga Pācittiyakaṇḍa Pāṭidesanīyakaṇḍa Sekhiyakaṇḍa Adhikaraṇasamathakaṇḍa',
    'Bhikkhunīvibhaṅga Paccekabhāga', 'Mahāvagga Paṭhamabhāga Mahākhandhaka Uposathakkhandhaka',
    'Mahāvagga Dutiyabhāga', 'Mahāvagga Tatiyabhāga', 'Cullavagga Paṭhamabhāga', 'Cullavagga Dutiyabhāga',
    'Cullavagga Tatiyabhāga', 'Parivāra Paṭhamabhāga', 'Parivāra Dutiyabhāga',
    'Dīghanikāya Paṭhamabhāga Sīlakkhandhavagga', 'Dīghanikāya Dutiyabhāga Sīlakkhandhavagga',
    'Dīghanikāya Tatiyabhāga Mahāvagga', 'Dīghanikāya Catutthabhāga Mahāvagga',
    'Dīghanikāya Pañcamabhāga Pāṭikavagga', 'Dīghanikāya Pāṭikavagga Chaṭṭhabhāga',
    'Majjhimanikāya Mūlapaṇṇāsaka Paṭhamabhāga', 'Majjhimanikāya Mūlapaṇṇāsaka Dutiyabhāga',
    'Majjhimanikāya Mūlapaṇṇāsaka Tatiyabhāga', 'Majjhimanikāya Majjhimapaṇṇāsaka Catutthabhāga',
    'Majjhimanikāya Majjhimapaṇṇāsaka Pañcamabhāga', 'Majjhimanikāya Majjhimapaṇṇāsaka Chaṭṭhabhāga',
    'Majjhimanikāya Uparipaṇṇāsaka Sattamabhāga', 'Majjhimanikāya Uparipaṇṇāsaka Aṭṭhamabhāga',
    'Majjhimanikāya Uparipaṇṇāsaka Navamabhāga', 'Sanyuttanikāya Sagāthavagga Paṭhamabhāga',
    'Saṃyuttanikāya Sagāthavagga Dutiyabhāga', 'Saṃyuttanikāya Nidānavagga Tatiyabhāga',
    'Saṃyuttanikāya Nidānavagga Catutthabhāga', 'Saṃyuttanikāya', 'Saṃyuttanikāya Khandhavāravagga Chaṭṭhabhāga',
    'Saṃyuttanikāya Saḷāyatanavagga Sattamabhāga', 'Saṃyuttanikāya Saḷāyatanavagga Aṭṭhamabhāga',
    'Saṃyuttanikāya Mahāvāravagga Navamabhāga', 'Saṃyuttanikāya Mahāvāravagga Dasamabhāga',
    'Saṃyuttanikāya Mahāvāravagga Ekādasamabhāga', 'Aṅguttaranikāya Eka- dukanipāta Paṭhamabhāga',
    'Aṅguttaranikāya Tikanipāta Dutiyabhāga', 'Aṅguttaranikāya Catukkanipāta Tatiyabhāga',
    'Aṅguttaranikāya Catukkanipāta Catutthabhāga', 'Aṅguttaranikāya Pañcakanipāta Pañcamabhāga',
    'Aṅguttaranikāya Pañcakanipāta Chaṭṭhabhāga', 'Aṅguttaranikāya Chakkanipāta Sattamabhāga',
    'Aṅguttaranikāya Sattakanipāta Aṭṭhamabhāga', 'Aṅguttaranikāya Aṭṭhakanipāta Navamabhāga',
    'Aṅguttaranikāya Navakanipāta Dasamabhāga', 'Aṅguttaranikāya Dasakanipāta Ekādasamabhāga',
    'Aṅguttaranikāya Dasakanipāta Dvādasamabhāga', 'Khuddakanikāya Khuddakapāṭha, Dhammapadagāthā Udāna',
    'Khuddakanikāya Itivuttaka Dutiyabhāga', 'Khuddakanikāya Suttanipāta Tatiyabhāga',
    'Khuddakanikāya Vimānavatthu Catutthabhāga', 'Khuddakanikāya Petavatthu Theragāthā Pañcamabhāga',
    'Khuddakanikāya Theragāthā Therīgāthā Chaṭṭhabhāga', 'Khuddakanikāya Jāṭaka Sattamabhāga',
    'Khuddakanikāya Jāṭaka Aṭṭhamabhāga', 'Khuddakanikāya Jāṭaka Navamabhāga', 'Khuddakanikāya Jāṭaka Dasamabhāga',
    'Khuddakanikāya Jāṭaka Ekādasamabhāga', 'Khuddakanikāya Jāṭaka Dvādasamabhāga',
    'Khuddakanikāya Mahāniddesa Paṭhamabhāga', 'Khuddakanikāya Mahāniddesa Dutiyabhāga',
    'Khuddakanikāya Mahāniddesa Tatiyabhāga', 'Khuddakanikāya Cūḷaniddesa Paṭhamabhāga',
    'Khuddakanikāya Cūḷaniddesa Dutiyabhāga', 'Khuddakanikāya Paṭisambhidāmagga Paṭhamabhāga',
    'Khuddakanikāya Paṭisambhidāmagga Dutiyabhāga', 'Khuddakanikāya Paṭisambhidāmagga Tatiyabhāga',
    'Khuddakanikāya Apadāna Paṭhamabhāga', 'Khuddakanikāya Apadāna Dutiyabhāga', 'Khuddakanikāya Apadāna Tatiyabhāga',
    'Khuddakanikāya Apadāna Catutthabhāga', 'Khuddakanikāya Apadāna Pañcamabhāga',
    'Khuddakanikāya Buddhavaṃsa Cariyāpitaka', 'Dhammasaṅgaṇi Pathamabhāga', 'Dhammasaṅgaṇi Dutiyabhāga',
    'Vibhaṅga Pathamabhāga', 'Vibhaṅga Dutiyabhāga', 'Vibhaṅga Tatiyabhāga', 'Dhātukathā Puggalappaññatti',
    'Kathāvatthu Pathamabhāga', 'Kathāvatthu Dutiyabhāga', 'Kathāvatthu Tatiyabhāga', 'Yamaka Paṭhamabhāga',
    'Yamaka Dutiyabhāga', 'Yamaka Tatiyabhāga', 'Yamaka Catutthabhāga', 'Yamaka Pañcamabhāga', 'Yamaka Chaṭṭhabhāga',
    'Yamaka Sattamabhāga', 'Paṭṭhāna Paṭhamabhāga', 'Paṭṭhāna Dutiyabhāga', 'Paṭṭhāna Tatiyabhāga',
];
const keCitation = volume => citation(KE_VOLUMES[+volume] ? `${KE_SERIES}, ${+volume}: ${KE_VOLUMES[+volume]}` : KE_SERIES);

// Bibliographic data for the PTS scans and the exact GRETIL files used for the text.
// The GRETIL date is the version date in the file, when stated, rather than the
// copyright notice common to the collection. A missing version date stays undated.
const GRETIL_BASE = 'https://gretil.sub.uni-goettingen.de/gretil/2_pali/1_tipit/';
// [file, year]: the year of the file's "GRETIL-Version vom …" line; where the file has none, the
// year of its copyright notice ("… Dhammakaya Foundation, 2015").
const GRETIL_FILES = {
    Vin: { I: ['1_vin/vin1maou', '2014'], II: ['1_vin/vin2cuou', '2015'],
        III: ['1_vin/vin3s1ou', '2015'], IV: ['1_vin/vin4s2ou', '2015'], V: ['1_vin/vin5paou', '2015'] },
    DN: { I: ['2_sut/1_digh/dighn1ou', '2014'], II: ['2_sut/1_digh/dighn2ou', '2014'], III: ['2_sut/1_digh/dighn3ou', '2014'] },
    MN: { I: ['2_sut/2_majjh/majjn1ou', '2014'], II: ['2_sut/2_majjh/majjn2ou', '2014'], III: ['2_sut/2_majjh/majjn3ou', '2014'] },
    SN: { I: ['2_sut/3_samyu/samyu1ou', '2015'], II: ['2_sut/3_samyu/samyu2ou', '2015'], III: ['2_sut/3_samyu/samyu3ou', '2015'],
        IV: ['2_sut/3_samyu/samyu4ou', '2015'], V: ['2_sut/3_samyu/samyu5ou', '2015'] },
    AN: { I: ['2_sut/4_angu/angut1ou', '2015'], II: ['2_sut/4_angu/angut2ou', '2015'], III: ['2_sut/4_angu/angut3ou', '2015'],
        IV: ['2_sut/4_angu/angut4ou', '2015'], V: ['2_sut/4_angu/angut5ou', '2014'] },
    Khp: { 0: ['2_sut/5_khudd/khudp_ou', '2016'] }, Dhp: { 0: ['2_sut/5_khudd/dhampdou', '2015'] },
    Ud: { 0: ['2_sut/5_khudd/udana_ou', '2015'] }, Iti: { 0: ['2_sut/5_khudd/itivutou', '2015'] },
    Snp: { 0: ['2_sut/5_khudd/sutnipou', '2015'] }, Vv: { 0: ['2_sut/5_khudd/vimvatou', '2015'] },
    Pv: { 0: ['2_sut/5_khudd/petvatou', '2015'] }, Thag: { 0: ['2_sut/5_khudd/theragou', '2015'] },
    Thig: { 0: ['2_sut/5_khudd/therigou', '2015'] },
    Ja: { I: ['2_sut/5_khudd/jatak1ou', '2015'], II: ['2_sut/5_khudd/jatak2ou', '2015'],
        III: ['2_sut/5_khudd/jatak3ou', '2015'], IV: ['2_sut/5_khudd/jatak4ou', '2015'],
        V: ['2_sut/5_khudd/jatak5ou', '2015'], VI: ['2_sut/5_khudd/jatak6ou', '2015'] },
    Nidd: { I: ['2_sut/5_khudd/nidde1ou', '2015'] },
    Ps: { I: ['2_sut/5_khudd/patis1ou', '2015'], II: ['2_sut/5_khudd/patis2ou', '2015'] },
    'Tha-ap': { I: ['2_sut/5_khudd/apadanou', '2015'], II: ['2_sut/5_khudd/apadanou', '2015'] },
    Bv: { 0: ['2_sut/5_khudd/budvmsou', '2015'] }, Cp: { 0: ['2_sut/5_khudd/carpitou', '2015'] },
    Mil: { 0: ['../2_parcan/milindou', '2014'] }, Dhs: { 0: ['3_abh/dhamsgou', '2016'] },
    Vibh: { 0: ['3_abh/vibhanou', '2015'] }, Dhātuk: { 0: ['3_abh/dhatukou', '2015'] },
    Pp: { 0: ['3_abh/pugpan_ou', '2016'] }, Kv: { 0: ['3_abh/kathavou', '2015'] },
};
const GRETIL_TITLES = { Vv: 'Vimānavatthu', Pv: 'Petavatthu', Thag: 'Theragāthā', Thig: 'Therīgāthā',
    Bv: 'Buddhavaṃsa', Cp: 'Cariyāpiṭaka', 'Tha-ap': 'Apadāna' };
// Years on the title pages of the Chula DigiVerse volumes (B.E. 2469–2471).
const SIAM_1926 = [12, 25, 29, 31, 35, 36, 37, 40];
const SIAM_1928 = [20, 21, 22, 23, 24];
const APA_NAMES = {
    'Hermann Oldenberg': 'Oldenberg, H.', 'T. W. Rhys Davids': 'Rhys Davids, T. W.',
    'J. Estlin Carpenter': 'Carpenter, J. E.', 'V. Trenckner': 'Trenckner, V.',
    'Robert Chalmers': 'Chalmers, R.', 'M. Léon Feer': 'Feer, L.', 'Richard Morris': 'Morris, R.',
    'E. Hardy': 'Hardy, E.', 'Edward Müller': 'Müller, E.', 'C. A. F. Rhys Davids': 'Rhys Davids, C. A. F.',
    'Edmund R. Gooneratne': 'Gooneratne, E. R.', 'Arnold C. Taylor': 'Taylor, A. C.',
    'Helmer Smith': 'Smith, H.', 'Oskar von Hinüber': 'von Hinüber, O.', 'K. R. Norman': 'Norman, K. R.',
    'Paul Steinthal': 'Steinthal, P.', 'Ernst Windisch': 'Windisch, E.', 'Dines Andersen': 'Andersen, D.',
    'N. A. Jayawickrama': 'Jayawickrama, N. A.', 'Richard Pischel': 'Pischel, R.',
    'V. Fausböll': 'Fausböll, V.', 'L. de la Vallée Poussin': 'de la Vallée Poussin, L.',
    'W. Stede': 'Stede, W.', 'J. H. Woods': 'Woods, J. H.', 'D. Kosambi': 'Kosambi, D.',
    'I. B. Horner': 'Horner, I. B.', 'F. L. Woodward': 'Woodward, F. L.', 'H. C. Norman': 'Norman, H. C.',
    'Georg Landsberg': 'Landsberg, G.', 'J. Minayeff': 'Minayeff, J.',
    'E. J. Thomas': 'Thomas, E. J.', 'Mary E. Lilley': 'Lilley, M. E.', 'Arabinda Barua': 'Barua, A.',
};
function apaEditor(names) {
    if (!names) return {};
    const authors = names.replace(/^the /, '').split(' & ').map(name => APA_NAMES[name] || name);
    return { authors: authors.join(', & '), shortAuthor: authors.map(name => name.split(',')[0]).join(' & '),
        role: authors.length > 1 ? 'Eds.' : 'Ed.' };
}

// The file-to-volume table follows the same source manifest as bjt.json. The
// dates are read from the title pages served by pitaka.lk; omitted dates are
// absent from the available title pages. Series volume numbers come from the
// title pages, including the parts of volumes 2, 5, 6, 35, 37 and 49.
const BJT_EXTRA = {
    1: ['Pārājikapāḷi', '1', '1959'], 2: ['Pācittiyapāḷi', '2, pt. 1', '1981'],
    3: ['Pācittiyapāḷi', '2, pt. 2', '1981'], 4: ['Mahāvaggapāḷi', '3'],
    5: ['Mahāvaggapāḷi', '4', '1957'], 6: ['Cullavaggapāḷi', '5, pt. 1', '1977'],
    7: ['Cullavaggapāḷi', '5, pt. 2'], 8: ['Parivārapāḷi', '6, pt. 1', '1977'],
    9: ['Parivārapāḷi', '6, pt. 2', '1979'],
    28: ['Khuddakapāṭha, Dhammapada, Udāna and Itivuttaka', '24', '1960'],
    29: ['Suttanipāta', '25'], 30: ['Vimānavatthu and Petavatthu', '26–27'],
    31: ['Theragāthā and Therīgāthā', '28–29', '1972'], 32: ['Jātaka, Part I', '30'],
    33: ['Jātaka, Part II', '31'], 34: ['Jātaka, Part III', '32'],
    35: ['Mahāniddesa', '33', '1961'], 36: ['Cūḷaniddesa', '34'],
    37: ['Paṭisambhidāmagga, Part I', '35, pt. 1', '1971'], 38: ['Paṭisambhidāmagga, Part II', '35, pt. 2', '1971'],
    39: ['Apadāna, Part I', '36', '1961'], 40: ['Apadāna, Part II', '37, pt. 1', '1977'],
    41: ['Apadāna, Part II', '37, pt. 2', '1983'], 42: ['Buddhavaṃsa and Cariyāpiṭaka', '38', '1977'],
    43: ['Nettippakaraṇa', '39', '1980'], 44: ['Peṭakopadesa', '40', '1989'],
    45: ['Dhammasaṅgaṇippakaraṇa', '41'], 46: ['Vibhaṅgappakaraṇa, Part I', '42', '1975'],
    47: ['Vibhaṅgappakaraṇa, Part II', '43', '1975'], 48: ['Kathāvatthuppakaraṇa, Part I', '44', '1967'],
    49: ['Kathāvatthuppakaraṇa, Part II', '45', '1968'], 50: ['Kathāvatthuppakaraṇa, Part III', '46', '1969'],
    51: ['Dhātukathā and Puggalapaññatti', '47', '1976'], 52: ['Yamakappakaraṇa, Part I', '48', '1985'],
    53: ['Yamakappakaraṇa, Part II', '49, pt. 1'], 54: ['Yamakappakaraṇa, Part II', '49, pt. 2', '1988'],
    55: ['Paṭṭhānappakaraṇa, Part I', '50'], 56: ['Paṭṭhānappakaraṇa, Part II', '51'],
    57: ['Paṭṭhānappakaraṇa, Part III', '52'],
};
function bjtExtraReference(file, page) {
    const details = BJT_EXTRA[bjtBooks[file]];
    if (!details) return { title: BJT_SERIES, page };
    const [title, volume, year] = details;
    const publisher = !year ? '' : +year <= 1972 ? 'Government of Ceylon'
        : +year <= 1977 ? 'Republic of Sri Lanka' : 'Government of Sri Lanka';
    return { title, year, volume: `${BJT_SERIES}, ${volume.includes('–') ? 'Vols.' : 'Vol.'} ${volume}`,
        page, publisher };
}

export function pageMedia(key) {
    const [edition, book, volume] = (key || '').split(':');
    if (edition === 'ms') return { scan: false, text: true };
    const ref = `${book}:${volume}`;
    return {
        scan: edition !== 'pts' || !ptsMedia.blockedScans.includes(ref),
        text: edition !== 'pts' || !(isCommentary(book) || ptsMedia.blockedText.includes(ref)),
    };
}

// The page of the VRI edition (Bᵉ) where a note is: its text and the Myanmar page mark the note
// gives ("1.0079"), as "vri:ba1:1.79"; the scan of the Sixth Council printing that the reader's scan
// panel shows is found by the server (/scan-ref) when the page is opened. "" without either.
export function vriPageKey(fileId, mark) {
    const m = /^(\d*)\.(\d+)$/.exec(mark || '');
    // a book of one volume: the apparatus writes "0.0001", the texts and the scan index ".1"
    const volume = +m?.[1] ? String(+m[1]) : '';
    return fileId && m && /^[\w-]+$/.test(fileId) ? `vri:${fileId}:${volume}.${+m[2]}` : '';
}

const VRI_TITLE = 'Chaṭṭha Saṅgāyana Tipiṭaka';
// the year each scanned volume of the Sixth Council edition prints on its title page (the Christian
// year of its imprint line; 03 prints only the Buddhist and Burmese years, 2501 and 1319, which 01
// prints as 1957; 23 has no title page: its cover's), by the folder of its scans
const SCAN_YEARS = {
    '01-vin-parajika': 1957, '02-vin-pacittiya': 1954, '03-vin-mahavagga': 1957, '04-vin-culavagga': 1958,
    '05-vin-parivara': 1954, '06-dn1-silakkhandhavagga': 1956, '07-dn2-mahavagga': 1956, '08-dn3-pathikavagga': 1956,
    '09-mn1-mulapannasa': 1956, '10-mn2-majjhimapannasa': 1956, '11-mn3-uparipannasa': 1957,
    '12-sn1-sagatha-nidana': 1957, '13-sn2-khandha-salayatana': 1957, '14-sn3-mahavagga': 1957,
    '15-an1-nipata-01-04': 1959, '16-an2-nipata-05-07': 1960, '17-an3-nipata-08-11': 1960,
    '18-kn01-khp-dhp-ud-iti-snp': 1961, '19-kn02-vv-pv-thag-thig': 1960, '20-kn03-apadana-1': 1960,
    '21-kn04-apadana-2-bv-cp': 1956, '22-kn05-jataka-1': 1960, '23-kn06-jataka-2': 1960, '24-kn07-mahaniddesa': 1960,
    '25-kn08-culaniddesa': 1956, '26-kn09-patisambhidamagga': 1956, '27-kn10-netti-petakopadesa': 1960,
    '28-kn11-milindapanha': 1960, '29-abh01-dhammasangani': 1961, '30-abh02-vibhanga': 1958,
    '31-abh03-dhatukatha-puggalapannatti': 1955, '32-abh04-kathavatthu': 1955, '33-abh05-yamaka-1': 1955,
    '34-abh06-yamaka-2': 1958, '35-abh07-yamaka-3': 1958, '36-abh08-patthana-1': 1961, '37-abh09-patthana-2': 1959,
    '38-abh10-patthana-3': 1961, '39-abh11-patthana-4': 1961, '40-abh12-patthana-5': 1960
};
// the book of a VRI text in Roman letters, from the tree (full-tree.json, already in the browser's
// cache): the nearest branch above the file named …pāḷi, else the branch that holds it; '' if none
let tree = null;
function vriBook(fileId) {
    return bookOf(fileId).then(book => book ? TextProcessor.convert(book, Script.RO) : '');
}

// The text of a page of the VRI edition in Roman letters, as the other editions keep theirs: the lines
// of the reader's text (fileId.txt, in Sinhala) from the Myanmar page mark to the next, without their
// notes and tags, each paragraph with its number. A page that began in the file before (its mark is
// not in this file, whose first mark is the next page, or which has none) is the start of this file up
// to its first mark; null for any other mark the file does not have.
export function vriPageText(raw, mark) {
    let start = raw.indexOf(`<pb M=${mark}/>`);
    const first = /<pb M=(\d*)\.(\d+)\/>/.exec(raw), [volume, page] = mark.split('.');
    if (start < 0 && first && !(first[1] === volume && +first[2] === +page + 1)) return null;
    const next = raw.indexOf('<pb M=', start + 1);
    const lines = raw.slice(start < 0 ? 0 : raw.lastIndexOf('\n', start) + 1, next < 0 ? raw.length : next).split('\n');
    if (start >= 0) {   // the first line from the mark on
        const head = lines[0].indexOf(`<pb M=${mark}/>`);
        lines[0] = lines[0].slice(0, lines[0].indexOf(':') + 1) + lines[0].slice(head);
    }
    return lines.map(line => {
        const [, num, text] = /^[a-z]+:(?:(\d[\d-]*):)?(.*)$/.exec(line) || [, '', line];
        const plain = text.replace(/<n>.*?<\/n>/g, '').replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim();
        return plain ? (num ? `${num}. ` : '') + TextProcessor.convert(plain, Script.RO) : '';
    }).filter(Boolean).join('\n');
}

// "pts:MN:I:1" → its address and a reference to show; null when the edition has no page there.
// Thai keys can include word positions and a continuation. Open the scan of the first page.
function scanOf(key) {
    const vri = /^vri:([\w-]+):(\d*\.\d+)$/.exec(key || '');
    if (vri) {
        const [, file, mark] = vri;
        // the address of the image is asked for when the page is opened (loadPage); the text is the
        // page of the reader's own text, from its mark to the next (vriPageText)
        // Copy APA: the scan by the edition's title, the text by the VRI and the date of the XML files it
        // comes from (August 2024, help page); both by the Myanmar volume and page of the mark, the
        // title followed by the book's once the tree is read (loadPage)
        const [volume, page] = mark.split('.');
        const locator = { volume: volume ? `Vol. ${volume}` : '', page: String(+page) };
        return { ref: mark, scanRef: `/scan-ref?file=${encodeURIComponent(file)}&m=${encodeURIComponent(mark)}`, url: null,
            text: `/text/${file}.txt`, page: raw => vriPageText(raw, mark), book: () => vriBook(file),
            treeBook: () => bookOf(file),   // in Sinhala, for the label of the scan
            apa: { title: VRI_TITLE, ...locator },
            textApa: { shortAuthor: 'Vipassana Research Institute', year: '2024', title: VRI_TITLE, ...locator } };
    }
    const ms = /^ms:([a-z][a-z0-9.-]*)$/.exec(key || '');
    if (ms) {
        const [, unit] = ms;
        return { text: `/edition-scans/text/ms/${unit}.txt`, ref: unit,
            apa: { title: `Mahāsaṅgīti Tipiṭaka: ${unit}`, publisher: 'SuttaCentral',
                url: `https://suttacentral.net/${unit}/pli/ms` } };
    }
    const se = /^se:(\d+):(\d+)(?=#|\.\.|$)/.exec(key || '');
    if (se) {
        const [, volume, page] = se;
        const year = SIAM_1926.includes(+volume) ? '1926' : SIAM_1928.includes(+volume) ? '1928' : '1927';
        return { url: `/edition-scans/se/${volume}/${page}.jpg`, text: `/edition-scans/text/se/${volume}/${page}.txt`, ref: `${volume} · ${page}`,
            citation: t('edition-scan.se-citation', { volume }),
            apa: { year, title: 'Syāmaraṭṭhassa Tepiṭakaṃ', volume: `Vol. ${volume}`, page,
                publisher: 'Mahamakut Buddhist University',
                url: 'https://digiverse.chula.ac.th/Info/item/dc:3225' } };
    }
    const ke = /^ke:(\d+):(\d+)(\?)?$/.exec(key || '');
    if (ke) {
        const [, volume, page, inferred] = ke;
        return { url: `/edition-scans/ke/${volume}/${page}.png`, text: `/edition-scans/text/ke/${volume}/${page}.txt`, ref: `${volume} · ${page}`
            + (inferred ? ` (${t('edition-scan.ke-page-inferred')})` : ''), citation: keCitation(volume),
            apa: { title: KE_VOLUMES[+volume] ? `${KE_SERIES}: ${KE_VOLUMES[+volume]}` : KE_SERIES,
                year: +volume === 33 ? '' : '2010', publisher: +volume === 33 ? '' : 'Bour Kry',
                volume: `Vol. ${volume}`, page: inferred ? `${page}?` : page } };
    }
    const [kind, ...parts] = (key || '').split(':');
    if (kind == 'pts' && parts.length == 3) {
        const [book, volume, page] = parts;
        const media = pageMedia(key);
        if (!media.scan && !media.text) return null;
        const b = PTS_BOOKS[book], v = b && b.volumes[volume];
        const year = ptsYear(book, volume, page);
        const volumeRef = volume == '0' || b?.unnumbered ? '' : `Vol. ${volume}`;
        const apa = { ...apaEditor(v?.editor), year, title: b?.title || book, volume: volumeRef, page,
            publisher: b ? b.publisher || 'Pali Text Society' : '' };
        const gretil = GRETIL_FILES[book]?.[volume];
        const textApa = gretil ? { ...apaEditor(v?.editor), year: gretil[1],
            title: GRETIL_TITLES[book] || b?.title || book, volume: volumeRef, page, publisher: 'GRETIL',
            url: new URL(`${gretil[0]}.htm`, GRETIL_BASE).href } : apa;
        return { url: media.scan ? `/edition-scans/pts/${book}/${volume}/${page}.jpg` : null,
            text: media.text ? `/edition-scans/text/pts/${book}/${volume}/${page}.txt` : null,
            ref: `${book} ${volume == '0' ? '' : volume + ' '}${page}`,
            citation: ptsCitation(book, volume, page), apa, textApa };
    }
    if (kind == 'bjt' && parts.length == 2) {
        const [file, page] = parts;
        const path = `${encodeURIComponent(file)}/${page}`;
        const v = BJT_VOLUMES[bjtVolume(file)];
        const apa = v ? { ...apaEditor(v.editor), year: v.year, title: v.title,
            volume: v.volume ? `${BJT_SERIES}, Vol. ${v.volume}` : '', page,
            publisher: (v.patron || '').replace(/^the /, '') } : bjtExtraReference(file, page);
        return { url: `/edition-scans/bjt/${path}`, text: `/edition-scans/text/bjt/${path}.txt`,
            ref: `${file} · ${page}`, citation: bjtCitation(file), apa };
    }
    return null;
}

// the name of an edition in the popup's head
const editionName = edition => t(`apparatus.witness.${edition.toLowerCase()}`);

class EditionScan {
    constructor() {
        this.locked = false;
    }

    init({ onEnter }) {
        this.root = create('div', { id: 'edition-scan' });
        document.body.appendChild(this.root);
        hide(this.root);
        this.root.addEventListener('mouseenter', () => {
            clearTimeout(this.showTimer);
            this.keepPreview();
            onEnter();
        });
        this.root.addEventListener('mouseleave', () => this.leave());
        this.head = create('div', { class: 'es-head' });
        this.root.appendChild(this.head);
        this.reading = create('div', { class: 'es-reading-title' });
        this.reference = create('div', { class: 'es-reference' });
        this.head.appendChild(this.reference);
        markDragHandle(this.head);
        const controls = create('span', { class: 'es-controls' });
        this.head.appendChild(controls);
        this.expandButton = scanButton('icon-maximize', 'scan.expand');
        this.expandButton.setAttribute('aria-pressed', 'false');
        controls.appendChild(this.expandButton);
        this.expandButton.addEventListener('click', () => {
            resetFrame(this.root);
            this.setExpanded(!this.expanded);
            this.place();
        });
        append(controls, popupButtons(false));
        makePopupFrame(this.root, {
            handle: '.es-head', right: () => window.innerWidth,
            onPin: locked => { this.locked = locked; },
            onClose: () => this.close(true),
            onResize: () => this.viewer.resize(),
        });
        // the labels are re-translated in place with the interface language (translateStatic, i18n.js)
        this.textButton = create('button', { type: 'button', lang: locale(), 'data-i18n': 'edition-scan.verify-text', 'aria-controls': 'edition-scan-text' }, t('edition-scan.verify-text'));
        this.scanButton = create('button', { type: 'button', lang: locale(), 'data-i18n': 'edition-scan.see-scan', 'aria-controls': 'edition-scan-image' }, t('edition-scan.see-scan'));
        this.textButton.addEventListener('click', () => this.switchMode('text'));
        this.scanButton.addEventListener('click', () => this.switchMode('scan'));
        this.modes = create('div', { class: 'es-modes' }, this.textButton, this.scanButton);
        this.root.appendChild(this.modes);
        this.view = create('div', { class: 'es-view' });
        this.scanPane = create('div', { id: 'edition-scan-image', class: 'es-scan-pane' }, this.view);
        this.textPane = create('div', { id: 'edition-scan-text', class: 'es-text-pane', tabindex: '0' });
        append(this.root, this.scanPane, hide(this.textPane));
        // as the scan panel shows Bᵉ: the printed area only, at full width (Jorge, 2026-12-13)
        this.viewer = new ScanViewer(this.view, { fit: 'width', invert: true });
        this.foot = create('div', { class: 'es-foot' });
        this.citation = create('div');
        this.credit = create('div', { class: 'es-distribution' });
        this.copyButton = create('button', { type: 'button', class: 'es-copy-apa', lang: locale(),
            'data-i18n': 'edition-scan.copy-scan-apa' }, t('edition-scan.copy-scan-apa'));
        this.copyButton.addEventListener('click', () => this.copyApa());
        append(this.foot, this.citation, this.credit, this.copyButton);
        this.root.appendChild(this.foot);
        const layout = () => { if (isVisible(this.root)) this.place(); };
        window.addEventListener('resize', layout);
        window.addEventListener('dpd:layout', layout);
        // Escape, when it is the open layer on top (layers.js); not when pinned
        escapeLayer(LAYER.SCAN, () => isVisible(this.root) && !this.locked, () => this.close());
        document.addEventListener('ui-language-change', () => this.relabel());
    }

    hover(sigla, popup, word) {
        if (this.locked) return;
        clearTimeout(this.showTimer);
        clearTimeout(this.hideTimer);
        this.showTimer = setTimeout(() => {
            if (sigla.matches(':hover')) this.show(sigla, popup, word);
        }, SHOW_DELAY);
    }

    leave() {
        clearTimeout(this.showTimer);
        if (this.locked) return;
        this.keepPreview();
        this.hideTimer = setTimeout(() => {
            if (!this.hasPointer() && !this.popup?.matches(':hover')) this.hidePreview();
        }, SCAN_TRANSITION_DELAY);
    }

    keepPreview() {
        clearTimeout(this.hideTimer);
    }

    // another interface language: the page's labels and its text again, in that language and the
    // script of its Pali (the image is not loaded again)
    relabel() {
        if (!this.isOpen() || !this.shownKey) return;
        this.readingScript = appSettings.get('paliScript');
        const [edition, key] = this.shownKey.split(' ');
        const scan = scanOf(key), name = editionName(edition);
        // Bᵉ keeps the Sixth Council page it found (loadPage)
        if (!scan?.scanRef) this.reference.textContent = scan ? `${name} · ${scan.ref}` : this.pageRef ? `${name} · ${this.pageRef}` : name;
        this.citation.textContent = scan?.citation || '';
        this.scanApa = scan?.apa || null;
        this.textApa = scan?.textApa || scan?.apa || null;
        const text = this.textButton.getAttribute('aria-pressed') === 'true';
        this.setMode(text ? 'text' : 'scan');
        if (text && this.pageText !== null) {
            this.renderText();
            this.positionTextReading();
        }
    }

    isOpen() {
        return isVisible(this.root);
    }

    hasPointer() {
        return this.root.matches(':hover');
    }

    hidePreview() {
        if (this.locked) return;
        clearTimeout(this.showTimer);
        clearTimeout(this.hideTimer);
        if (isVisible(this.root)) this.close();
    }

    setLocked(locked) {
        this.locked = locked;
        setPinned(this.root, locked);
    }

    open(sigla, popup, word) {
        if (this.locked) return;
        clearTimeout(this.showTimer);
        clearTimeout(this.hideTimer);
        this.setLocked(true);
        this.show(sigla, popup, word);
    }

    // a page mark of the text (note-tag.js): its page opens pinned beside the mark, replacing any
    // page shown, also a pinned one
    openMark(sigla, mark) {
        clearTimeout(this.showTimer);
        clearTimeout(this.hideTimer);
        this.setLocked(true);
        this.show(sigla, mark, null);
    }

    show(sigla, popup, word) {
        this.popup = popup;
        this.anchor = popup.getBoundingClientRect();
        const edition = sigla.getAttribute('edition'), key = sigla.getAttribute('facs');
        const reading = sigla.getAttribute('scan-reading') || '';
        const script = sigla.getAttribute('script');
        const inserted = sigla.getAttribute('scan-inserted') || '';
        const changed = this.textReading !== reading || this.textInserted !== inserted;
        this.textReading = reading;
        this.textInserted = inserted;   // searched for when the page does not have the whole reading
        this.readingScript = script;
        this.readingAction = sigla.getAttribute('scan-action');
        this.pageRef = sigla.getAttribute('page-ref') || '';   // a page mark's page, shown when it has no key
        // a page mark opens on the scan where there is one, the apparatus on the text (Jorge, 2026-12-17)
        this.scanFirst = sigla.hasAttribute('page-ref');
        if (this.shownKey !== `${edition} ${key}`) this.loadPage(edition, key);
        else if (this.scanFirst && this.scanUrl) this.setMode('scan');
        else {
            this.renderReading(this.textButton.getAttribute('aria-pressed') === 'true');
            if (changed && this.pageText !== null) this.renderText();
        }
        this.place();
        // A gap between two words of a lemma opens the apparatus too. Mark its preceding word.
        while (word && !word.matches('w')) word = word.previousElementSibling;
        this.setSourceWord(word);
        this.positionTextReading();
    }

    renderReading(text) {
        const reading = this.textReading;
        const script = this.readingScript;
        const word = reading ? create('span', { class: 'PT', lang: paliLang(script), script }, paliIn(reading, script)) : null;
        this.reading.textContent = '';
        const available = text ? this.textUrl : this.scanUrl;
        if (available && word) {
            const key = text ? 'edition-scan.find-text-reading' : 'edition-scan.find-reading';
            const [before, after] = t(key).split('{reading}');
            this.reading.appendChild(create('span', { class: 'UT', lang: locale() }, before, word, after));
        } else {
            append(this.reading, create('em', { lang: 'en' }, this.readingAction), word ? [' ', word] : []);
        }
        toggle(this.reading, !!(word || this.readingAction));   // a page mark has no reading
    }

    setSourceWord(word) {
        if (this.sourceWord === word) return;
        this.sourceWord?.classList.remove('scan-source-word');
        this.sourceWord = word;
        word?.classList.add('scan-source-word');
    }

    setExpanded(expanded) {
        this.expanded = expanded;
        this.expandButton.setAttribute('aria-pressed', String(expanded));
    }

    // byButton: its close button, the only way it closes when pinned
    close(byButton) {
        if (this.locked && !byButton) return;
        clearTimeout(this.showTimer);
        clearTimeout(this.hideTimer);
        this.setLocked(false);
        resetFrame(this.root);
        this.setExpanded(false);
        this.shownKey = null;
        this.textRequest = null;
        hide(this.root);
        this.setSourceWord(null);
        this.viewer.clear();
    }

    loadPage(edition, key) {
        this.shownKey = `${edition} ${key}`;
        const scan = scanOf(key);
        this.textUrl = scan?.text;
        this.scanUrl = scan?.url;
        this.textRequest = null;
        this.pageText = null;
        this.readingMark = null;
        this.textNeedsPosition = false;
        this.textPane.textContent = '';
        this.textPane.scrollTop = 0;
        this.fitWidth = 0;
        this.fitsText = edition === 'Ee';   // only the PTS text keeps the lines of its printed page
        const textOnly = !!scan?.text && !scan.url && !scan.scanRef;
        this.textPage = scan?.page || null;
        const name = editionName(edition);
        this.reference.textContent = scan ? `${name} · ${scan.ref}` : this.pageRef ? `${name} · ${this.pageRef}` : name;
        this.citation.textContent = scan?.citation || '';
        this.scanApa = scan?.apa || null;
        this.textApa = scan?.textApa || scan?.apa || null;
        this.scanNotice = scan?.url ? SCAN_NOTICES[edition] : null;
        this.textNotice = scan?.text ? TEXT_NOTICES[edition] || this.scanNotice : null;
        toggle(this.modes, !scan || !!((scan.url || scan.scanRef) && scan.text) || (textOnly && edition === 'Ms'));
        toggle(this.scanButton, !textOnly);
        // the text first where the edition has one, the scan by its button (Jorge, 2026-12-11)
        this.setMode(scan?.text && !(this.scanFirst && (scan.url || scan.scanRef)) ? 'text' : 'scan');
        const missing = () => create('div', { class: 'es-message' }, t('edition-scan.missing'));
        if (!scan) {
            this.viewer.clear();
            this.view.appendChild(missing());
        } else if (scan.url) {
            this.viewer.load(scan.url, `${name} ${scan.ref}`, {
                loading: create('div', { class: 'es-message' }, t('dpd.loading')),
                failure: missing(),
                zone: imageZone
            });
        } else if (scan.scanRef) {
            // Bᵉ: the Sixth Council page of the VRI page mark, as the scan panel finds it
            const shown = this.shownKey;
            scan.book().then(book => {   // the book's name in the title of the references
                if (this.shownKey !== shown || !book) return;
                [this.scanApa, this.textApa].forEach(apa => { apa.title = `${VRI_TITLE}: ${book}`; });
            }).catch(() => {});
            this.viewer.clear();
            this.view.appendChild(create('div', { class: 'es-message' }, t('dpd.loading')));
            Promise.all([fetch(scan.scanRef).then(r => r.ok ? r.json() : null).catch(() => null),
                scan.treeBook().catch(() => '')]).then(([r, book]) => {
                if (this.shownKey !== shown) return;   // another page was opened meanwhile
                this.viewer.clear();
                if (!r || !r.url) { this.view.appendChild(missing()); return; }
                if (SCAN_YEARS[r.folder]) this.scanApa.year = String(SCAN_YEARS[r.folder]);
                // as the scan panel labels it: book, volume and page (Jorge, 2026-12-12)
                const bookName = book ? TextProcessor.convert(book, appSettings.get('paliScript')) : '';
                const label = !bookName ? t('scan.page-label-page', { page: r.page })
                    : r.volume ? t('scan.page-label', { book: bookName, volume: r.volume, page: r.page })
                    : t('scan.page-label-no-volume', { book: bookName, page: r.page });
                this.scanUrl = r.url;
                this.reference.textContent = `${name} · ${label}`;
                this.viewer.load(r.url, `${name} ${label}`, {
                    loading: create('div', { class: 'es-message' }, t('dpd.loading')),
                    failure: missing(),
                    zone: imageZone
                });
                if (this.scanButton.getAttribute('aria-pressed') === 'true') this.setMode('scan');   // its notice and links
            });
        } else {
            this.viewer.clear();
        }
    }

    // the reference of what the pane shows, copied in APA form by the button at the foot
    copyApa() {
        const text = this.textButton.getAttribute('aria-pressed') === 'true';
        copyReference(text ? this.textApa : this.scanApa);
    }

    setMode(mode) {
        const text = mode === 'text';
        this.textButton.setAttribute('aria-pressed', String(text));
        this.scanButton.setAttribute('aria-pressed', String(!text));
        const copyKey = text ? 'edition-scan.copy-text-apa' : 'edition-scan.copy-scan-apa';
        this.copyButton.setAttribute('data-i18n', copyKey);
        this.copyButton.textContent = t(copyKey);
        toggle(this.copyButton, !!(text ? this.textApa : this.scanApa));
        toggle(this.textPane, text);
        toggle(this.scanPane, !text);
        insertBefore(this.reading, text ? this.textPane : this.view);
        this.renderReading(text);
        const notice = text ? this.textNotice : this.scanNotice;
        this.credit.textContent = notice?.key ? t(notice.key, notice.params) : '';
        if (notice?.href) {
            append(this.credit, notice.key ? ' ' : '', create('a', { href: notice.href, target: '_blank', rel: 'noopener' },
                notice.label || t('edition-scan.distribution-notice')));
        }
        const available = text ? this.textUrl : this.scanUrl;
        if (available) append(this.credit, notice ? ' · ' : '', rightsLink());
        toggle(this.credit, !!(notice || available));
        toggle(this.foot, !!(this.citation.textContent || notice || available));
        if (text) this.fitWidth = this.textWidth() || this.fitWidth;
        if (text) {
            this.loadText();
            this.positionTextReading();
        } else this.viewer.resize();
    }

    // by its buttons: the frame grows to the PTS page's text (none of its lines broken) and keeps that
    // width with the scan, until another page is opened
    switchMode(mode) {
        this.setMode(mode);
        this.refit();
    }

    refit() {
        if (!isVisible(this.root)) return;
        this.place();
        if (this.readingMark) this.textNeedsPosition = true;
        this.positionTextReading();
    }

    // the width the frame needs to show the page's text with no line broken: its longest line, the
    // pane's padding, the frame's border and the scroll bar (0: no text yet)
    textWidth() {
        const content = this.textPane.firstElementChild;
        if (!this.fitsText || this.pageText == null || !content || !isVisible(this.textPane)) return 0;
        content.style.whiteSpace = 'pre';
        content.style.width = 'max-content';
        const lines = content.getBoundingClientRect().width;
        content.style.whiteSpace = content.style.width = '';
        const pane = getComputedStyle(this.textPane);
        return Math.ceil(lines + parseFloat(pane.paddingLeft) + parseFloat(pane.paddingRight)
            + this.root.offsetWidth - this.textPane.clientWidth) + 2;
    }

    loadText() {
        if (this.textRequest) return;
        const message = key => { this.textPane.textContent = t(key); };
        if (!this.textUrl) {
            message('edition-scan.text-missing');
            return;
        }
        message('dpd.loading');
        const page = this.textPage;
        const request = this.textRequest = getText(this.textUrl).then(raw => {
            const text = page ? page(raw) : raw;
            if (text == null) throw new Error('no such page');
            return text;
        });
        request.then(text => {
            if (this.textRequest !== request) return;
            this.pageText = text;
            this.renderText();
            this.positionTextReading();
            this.fitWidth = this.textWidth();
            if (this.fitWidth) this.refit();
        }, () => {
            if (this.textRequest !== request) return;
            this.textRequest = null;
            message('edition-scan.text-missing');
        });
    }

    renderText() {
        // the page's text is kept in Roman letters, and shown in the reader's script; the
        // reading's spans are whole words, so each piece converts on its own
        const text = this.pageText, script = this.readingScript;
        const content = create('div', { class: 'PT', lang: paliLang(script), script });
        let end = 0;
        this.readingMark = null;
        let spans = editionReadingSpans(text, this.textReading);
        if (!spans.length && this.textInserted) spans = editionReadingSpans(text, this.textInserted);
        for (const [start, stop] of spans) {
            const mark = create('mark', { class: 'es-reading-match' }, paliIn(text.slice(start, stop), script));
            append(content, paliIn(text.slice(end, start), script), mark);
            if (!this.readingMark) this.readingMark = mark;
            end = stop;
        }
        append(content, paliIn(text.slice(end), script));
        this.textPane.textContent = '';
        this.textPane.appendChild(content);
        this.textNeedsPosition = true;
    }

    positionTextReading() {
        if (!this.textNeedsPosition || !isVisible(this.textPane)) return;
        this.textNeedsPosition = false;
        this.textPane.scrollTop = 0;
        if (this.readingMark) {
            const pane = this.textPane.getBoundingClientRect();
            const top = this.readingMark.getBoundingClientRect().top - pane.top;
            this.textPane.scrollTop = top - this.textPane.clientHeight / 3;
        }
    }

    // the frame, the same for every page and message: FRAME, smaller in proportion when the
    // window is (expanded: the whole window); beside the apparatus popup, right or left where there
    // is more room, level with its top as far as the window allows. The window is its free part,
    // left of the dictionary panel. The frame shrinks to the room beside the popup, down to half
    // its size, so as not to cover it; below that it covers part of it. The page's text widens it
    // to its longest line (fitWidth), as far as the window allows, the scan too until another page
    // is opened; a frame the reader sized only grows for it.
    place() {
        const width = visibleRight(), bottom = visibleBottom();
        this.root.style.maxWidth = `${Math.max(0, width - 2 * MARGIN)}px`;
        this.root.style.maxHeight = `${Math.max(0, bottom - 2 * MARGIN)}px`;
        // moved or resized by the reader: it stays where and as large as they left it
        if (frameKept(this.root)) {
            show(this.root);
            const fit = Math.min(this.fitWidth || 0, width - 2 * MARGIN);
            if (fit > this.root.offsetWidth) this.root.style.width = `${fit}px`;
            const rect = this.root.getBoundingClientRect();
            if (rect.right > width - MARGIN) this.root.style.left = `${Math.max(MARGIN, width - rect.width - MARGIN)}px`;
            if (rect.bottom > bottom - MARGIN) this.root.style.top = `${Math.max(MARGIN, bottom - rect.height - MARGIN)}px`;
            this.viewer.resize();
            return;
        }
        const maxW = width - 2 * MARGIN, maxH = bottom - 2 * MARGIN;
        const p = this.anchor;
        const right = width - p.right - MARGIN, left = p.left - MARGIN;
        const beside = Math.max(MIN_SCALE, (Math.max(right, left) - MARGIN) / FRAME.width);
        const scale = Math.min(1, maxW / FRAME.width, maxH / FRAME.height, beside);
        const w = this.expanded ? maxW : Math.min(maxW, Math.max(Math.round(FRAME.width * scale), this.fitWidth || 0));
        this.root.style.width = `${w}px`;
        this.root.style.height = `${this.expanded ? maxH : Math.round(FRAME.height * scale)}px`;
        show(this.root);
        const h = this.root.offsetHeight;
        let x = right >= left ? p.right + MARGIN : p.left - MARGIN - w;
        x = Math.min(Math.max(MARGIN, x), width - w - MARGIN);
        const top = Math.max(MARGIN, Math.min(p.top, bottom - h - MARGIN));
        this.root.style.left = `${x}px`;
        this.root.style.top = `${top}px`;
        this.viewer.resize();
    }
}

export const editionScan = new EditionScan();
export const scannedEditions = ['Ee', 'Ce', 'Se', 'Ke'];
