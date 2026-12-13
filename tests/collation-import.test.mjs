import assert from 'node:assert/strict';
import { test } from 'node:test';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { parseCollatedXml, collatedStream, appFiles, align, printedForm, shownReading, withoutUnconfirmed } from '../tools/collation-import/build.mjs';
import { abbreviationInserted } from '../scripts/reading-diff.js';
import { publicApparatus } from '../tools/collation-import/public-apparatus.mjs';
import { vriFrequency, vriPages } from '../tools/collation-import/vri-frequency.mjs';

const unit = '<note type="collation-unit" unit="DN 1" status="collated">Unit</note>';
const sidecar = { 'DN 1|1': { pe: false, lecturas: {
    Ce: { clase: 'lectura', lectura: 'nālandaṃ' },
    Ee: { clase: 'silencio' },
    Se: { clase: 'lectura', lectura: 'excluded' },
} } };

test('compact XML keeps concordance filtering, lemma, pages and word positions', () => {
    const result = parseCollatedXml(`<body>${unit}<pb ed="M" n="1.001"/>
        <seg type="collation" n="1">nāḷandaṃ</seg><note type="collation" n="1"
        agree3="Ce" agree2="Ee" Ce-facs="bjt:dn-1:2">Cᵉ nālandaṃ</note> dhamma</body>`, sidecar);
    assert.deepEqual(result.words, ['nāḷandaṃ', 'dhamma']);
    assert.deepEqual(result.notes[0], { after: 0, n: 1, text: '1 Cᵉ nālandaṃ',
        lemma: 'nāḷandaṃ', lemmaWords: 1, readings: [['Ce', 'nālandaṃ', ''], ['Ee', '', 'omits']],
        pages: ['1.1', '', '', ''], facs: { Ce: 'bjt:dn-1:2' } });
});

test('structured XML supplies complete readings and silence without sidecar', () => {
    const xml = `<body>${unit} evaṃ me <note n='1' type='collation' agree3='Ce Ee' agree2='Se'>
        Cᵉ long-; Eᵉ om.; Sᵉ inserts …pe…
        <app lemma='evaṃ me' page-P='1.7'><rdg wit='Ce' reading='long&#x101; &amp; &apos;whole&apos;'/>
        <rdg wit='Ee' silence='omits'/><rdg wit='Se' silence='abbreviates'/>
        <rdg wit='Ms' reading='excluded'/></app></note> dhamma</body>`;
    const { words, notes: [note] } = parseCollatedXml(xml);
    assert.deepEqual(words, ['evaṃ', 'me', 'dhamma']);
    assert.equal(note.after, 1);
    assert.equal(note.lemma, 'evaṃ me');
    assert.equal(note.lemmaWords, 2);
    assert.deepEqual(note.readings, [['Ce', "longā & 'whole'", ''], ['Ee', '', 'omits'], ['Se', '', 'abbreviates']]);
    assert.deepEqual(note.pages, ['', '', '1.7', '']);
    assert.equal(note.text, '1 Cᵉ long-; Eᵉ om.; Sᵉ inserts …pe…');
});

test('XML concord lists base witnesses independently of verified variants and sidecar candidates', () => {
    const { notes: [note] } = parseCollatedXml(`<body>${unit} evaṃ
        <note type="collation" n="1" agree2="Ce" concord="Be Ee Ke Ms Ee" concord-freq="Be:99 Ee:12 Ke:0 Ms:? Ce:7">
        <app lemma="evaṃ"><rdg wit="Ce" reading="eva"/></app></note></body>`,
        { 'DN 1|1': { concuerda: { Se: {} } } });
    assert.deepEqual(note.concord, ['Ee', 'Ke', 'Ms']);
    assert.deepEqual(note.concordFreq, { Ee: 12, Ke: 0 });
    assert.deepEqual(note.readings, [['Ce', 'eva', '']]);
});

test('unknown witnesses keep their causes and comparisons separately from concord and variants', () => {
    const { notes: [note] } = parseCollatedXml(`<body>${unit} evaṃ
        <note type="collation" n="1" agree2="Ce" concord="Be Ms"
        unknown="Ee:abbreviated-passage Ke:variant-like-Ce Se:omits Ce:omits-checked">
        <app lemma="evaṃ"><rdg wit="Ce" reading="eva"/></app></note></body>`);
    assert.deepEqual(note.unknown, [['Ee', 'abbreviated-passage'], ['Ke', 'variant', 'Ce'], ['Se', 'omits'], ['Ce', 'omits-checked']]);
    assert.deepEqual(note.concord, ['Ms']);
    assert.deepEqual(note.readings, [['Ce', 'eva', '']]);
});

test('the text read on a printed page goes with the witnesses said to read otherwise', () => {
    const { notes: [note] } = parseCollatedXml(`<body>${unit} evaṃ
        <note type="collation" n="1" agree2="Ce" concord="Be"
        unknown="Ee:variant Ke:variant-like-Ce Se:omits" unknown-reading="Ee:eva&amp;nbsp;ti|Ke:evaṃ eva|Se:x|Ms:y">
        <app lemma="evaṃ"><rdg wit="Ce" reading="eva"/></app></note></body>`);
    assert.deepEqual(note.pageText, { Ee: 'eva&nbsp;ti', Ke: 'evaṃ eva' });
    const entry = [0, 1, 1, '1 Cᵉ eva', 'evaṃ', [['Ce', 'eva', '']], [], {}];
    assert.deepEqual(publicApparatus({ 1: [[...entry, { unknown: [['Ee', 'variant'], ['Ke', 'variant']],
        pageText: { Ee: 'eva ti', Ke: 'evaṃ eva' } }]] }),
        { 1: [[...entry, { unknown: [['Ee', 'variant']], pageText: { Ee: 'eva ti' } }]] });
});

test('the card keeps the form an edition prints where the difference makes no variant', () => {
    const { notes: [note] } = parseCollatedXml(`<body>${unit} evaṃ
        <note type="collation" n="1" agree2="Ce" concord="Be"
        unknown="Ee:spelling Ke:vowel Se:omits-heading Ms:heading" unknown-reading="Ee:evam|Ke:ēvaṃ|Ms:paṭhamo vaggo">
        <app lemma="evaṃ"><rdg wit="Ce" reading="eva"/></app></note></body>`);
    assert.deepEqual(note.unknown, [['Ee', 'spelling'], ['Ke', 'vowel'], ['Se', 'omits-heading'], ['Ms', 'heading']]);
    assert.deepEqual(note.spelling, { Ee: 'evam', Ke: 'ēvaṃ', Ms: 'paṭhamo vaggo' });
    assert.equal(note.pageText, undefined);
});

test('what the published XML marks as unreliable leaves the new style without a trace', () => {
    const [note, other] = withoutUnconfirmed([
        { after: 3, n: 1, unknown: [['Ce', 'absent'], ['Ee', 'absent'], ['Se', 'variant'], ['Ke', 'variant']], pageText: { Ke: 'x' } },
        { after: 5, n: 2, unknown: [['Ce', 'variant']] },
    ], [{ after: 3, n: 1, unreliable: ['Ce'] }, { after: 5, n: 2 }]);
    assert.deepEqual(note.unknown, [['Ee', 'absent'], ['Ke', 'variant']]);
    assert.equal(other.unknown, undefined);
});

test('a reading the collation set aside comes in as unreliable', () => {
    const { notes: [note] } = parseCollatedXml(`<body>${unit} evaṃ
        <note type="collation" n="1" agree2="Ce" concord="Be">
        <app lemma="evaṃ"><rdg wit="Ce" reading="eva"/><rdg wit="Ee" reading="evam pi" unreliable="true"/><rdg wit="Se" silence="omits" unreliable="true"/><rdg wit="Ke" reading="x"/></app></note></body>`);
    assert.deepEqual(note.readings, [['Ce', 'eva', ''], ['Ee', 'evam pi', ''], ['Se', '', 'omits']]);
    assert.deepEqual(note.unreliable, ['Ee', 'Se']);
});

test('editions whose form was declared beforehand are shown like concordant ones', () => {
    const { notes: [note] } = parseCollatedXml(`<body>${unit} sāvatthinidānaṃ
        <note type="collation" n="1" agree2="" concord="Be" declared="Ee Ke" unknown="Se:omits">
        <app lemma="sāvatthinidānaṃ"><rdg wit="Ee" reading="sāvatthi"/><rdg wit="Ke" reading="sāvatthiyaṃ"/>
        <rdg wit="Ce" reading="sāvatthiyaṃ viharati"/></app></note></body>`);
    assert.deepEqual(note.readings, [['Ee', 'sāvatthi', ''], ['Ke', 'sāvatthiyaṃ', '']]);
});

test('frequency and DoP notes retain their witness and word', () => {
    const { words, notes } = parseCollatedXml(`<body>${unit} evaṃ
        <note type="collation" n="1" agree3="Ce Ee Se">
        <app lemma="evaṃ"><rdg wit="Ce" reading="eva" freq="0" note="See &apos;eva&apos;."/>
        <rdg wit="Ee" reading="eva" freq="3"/><rdg wit="Se" silence="omits"/></app></note>
        me<note type="collation-dop" wit="Be Ee">A DoP note.</note> dhamma</body>`);
    assert.deepEqual(words, ['evaṃ', 'me', 'dhamma']);
    assert.deepEqual(notes[0].readings, [['Ce', 'eva', '', 0, "See 'eva'."], ['Ee', 'eva', '', 3], ['Se', '', 'omits']]);
    assert.equal(notes[1].n, null);
    assert.equal(notes[1].after, 1);
    assert.equal(notes[1].lemma, 'me');
    assert.deepEqual(notes[1].notes, [[['Be', 'Ee'], 'A DoP note.']]);
});

test('VRI counts whole words with any division on each page, excluding apparatus and marks', () => {
    const body = `<body><p>appaṇihitan<note>appaṇihitanti</note> ti vadesī’ti
        dhamma<pb ed="P" n="1"/>ṃ … pe …</p><p>appaṇihitanti appaṇihitantiko
        dhammo uppajjati hetupaccayā. Tīṇi. So tīṇi pucchati.
        appaṇihitan<pb ed="V" n="2"/>ti <seg type="collation">Dhammaṃ</seg></p></body>`;
    const frequency = vriFrequency(vriPages(body, text => text));
    assert.equal(frequency('appaṇihitanti'), 2);
    assert.equal(frequency('vadesīti'), 1);
    assert.equal(frequency('dhammaṃ'), 2);
    assert.equal(frequency('tīṇi'), 1);
    assert.equal(frequency('pe'), 0);
    assert.equal(frequency(''), undefined);
});

test('XML overrides stale sidecar and an insertion has no lemma', () => {
    const { notes: [note] } = parseCollatedXml(`<body>${unit} evaṃ
        <note type="collation" n="1" proved="Ce Ee" concord="Se">inserts …pe…
        <app after="evaṃ"><rdg wit="Ce" reading="fresh"/><rdg wit="Ee" silence="abbreviates"/></app>
        </note></body>`, sidecar);
    assert.deepEqual(note.readings, [['Ce', 'fresh', ''], ['Ee', '', 'abbreviates']]);
    assert.equal(note.lemma, '');
    assert.equal(note.concord, undefined);
});

test('a Thai page without a reading address takes its volume without the leading zero', () => {
    const { notes: [note] } = parseCollatedXml(`<body><note type="collation-unit" unit="Vin I.1" status="collated"
        Se="01-Mahavibhanga-1.txt:10-429 (Se) Vin I 1">Unit</note> evaṃ
        <seg type="collation" n="1">me</seg><note type="collation" n="1" agree3="Se" agree2="" Se="0.27">Sᵉ mo</note></body>`);
    assert.equal(note.facs.Se, 'se:1:27');
});

test('Mahāsaṅgīti previews use the variant address or the concordant unit', () => {
    const { notes } = parseCollatedXml(`<body><note type="collation-unit" unit="AN 1" sc="an1.235-247">Unit</note>
        <seg type="collation" n="1">evaṃ</seg>
        <note type="collation" n="1" concord="Ms"><app lemma="evaṃ"/></note>
        <seg type="collation" n="2">me</seg>
        <note type="collation" n="2" proved="Ms" Ms="an1.235-247"><app lemma="me">
            <rdg wit="Ms" at="an1.245:1.1#2" reading="mo"/>
        </app></note>
        <seg type="collation" n="3">sutaṃ</seg>
        <note type="collation" n="3" Ms="an1.245:1.1"><app lemma="sutaṃ">
            <rdg wit="Ms" reading="sutā"/>
        </app></note></body>`);
    assert.deepEqual(notes.map(note => note.facs.Ms), ['ms:an1.235-247', 'ms:an1.245', undefined]);
});

test('a Mahāsaṅgīti read as the base keeps the address of its unit', () => {
    const { notes: [note] } = parseCollatedXml(`<body><note type="collation-unit" unit="MN 10" sc="mn10">Unit</note>
        <seg type="collation" n="1">ca pajānāti</seg><note type="collation" n="1" unknown="Ms:base" Ms="mn10:40.5">‖ Eᵉ omits<app lemma="ca pajānāti">
            <rdg wit="Ee" silence="omits"/>
        </app></note></body>`);
    assert.equal(note.facs.Ms, 'ms:mn10');
});

test('quarantined unit and VRI notes do not change the collated unit or base stream', () => {
    const { words, notes } = parseCollatedXml(`<body>${unit}
        <note type="collation-unit" unit="DN 2" status="quarantine">Quarantine</note>
        evaṃ <note>not base text</note><note type="collation" n="1" proved="Ce">Cᵉ nālandaṃ</note></body>`, sidecar);
    assert.deepEqual(words, ['evaṃ']);
    assert.deepEqual(notes[0].readings, [['Ce', 'nālandaṃ', '']]);
});

test('UTF-8 and UTF-16 files produce the same apparatus; missing body is rejected', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'collation-import-'));
    try {
        const xml = `<body>${unit}<seg type="collation" n="1">evaṃ</seg>
            <note type="collation" n="1" proved="Ce">Cᵉ nālandaṃ</note></body>`;
        const files = ['utf8', 'utf16le'].map(encoding => {
            const file = path.join(dir, encoding + '.xml');
            fs.writeFileSync(file, '\uFEFF' + xml, encoding);
            return collatedStream(file, sidecar);
        });
        assert.deepEqual(files[0], files[1]);
        assert.throws(() => parseCollatedXml('<TEI/>'), /no <body>/);
    } finally {
        fs.rmSync(dir, { recursive: true });
    }
});

test('app files are read in the order of the number after their prefix', () => {
    const names = ['1b10.txt', '1b2.txt', '1b0.txt', '1b1.txt', '1a1.txt', '1b3.json', 'aa10.txt', 'aa2.txt'];
    assert.deepEqual(appFiles('1b', names), ['1b0.txt', '1b1.txt', '1b2.txt', '1b10.txt']);
    assert.deepEqual(appFiles('aa', names), ['aa2.txt', 'aa10.txt']);
});

test('public apparatus withholds Cambodian readings, citations and facsimiles', () => {
    const unchanged = [0, 1, 1, '1 Sᵉ dhamma', 'dhammā', [['Se', 'dhamma', '']], ['1.1'], {}];
    const mixed = [1, 1, 2, '2 Kᵉ cambodian; Cᵉ om.', 'evaṃ',
        [['Ke', 'cambodian', ''], ['Ce', '', 'omits']], ['1.1'], { Ke: 'ke:20:1', Ce: 'bjt:dn-1:2' }];
    const onlyCambodian = [0, 1, 3, '3 Kᵉ cambodian', 'dhamma',
        [['Ke-vl1', 'cambodian', '']], ['1.1'], { Ke: 'ke:20:2' }];
    const noteOnly = [2, 1, 4, '4 Kᵉ cambodian; Sᵉ dhamma', 'dhammā',
        [['Se', 'dhamma', '']], ['1.1'], {}];
    const source = { 1: [unchanged, mixed, noteOnly], 2: [onlyCambodian] };
    const original = structuredClone(source);
    assert.deepEqual(publicApparatus(source), { 1: [unchanged,
        [1, 1, 2, '2 Cᵉ omits', 'evaṃ', [['Ce', '', 'omits']], ['1.1'], { Ce: 'bjt:dn-1:2' }],
        [2, 1, 4, '4 Sᵉ dhamma', 'dhammā', [['Se', 'dhamma', '']], ['1.1'], {}],
    ] });
    assert.deepEqual(source, original);
});

test('public apparatus keeps the public frequencies and witnesses of DoP notes', () => {
    const reading = [0, 1, 1, '1 Kᵉ hidden; Eᵉ eva', 'evaṃ',
        [['Ke', 'hidden', '', 7], ['Ee', 'eva', '', 0, 'DoP.']], [], {}, { baseFreq: 3 }];
    const note = [1, 1, null, '', 'me', [], [], {}, { baseFreq: 2, notes: [[['Ke', 'Be'], 'Mixed.'], [['Ke'], 'Hidden.']] }];
    const hidden = [2, 1, null, '', 'dhammo', [], [], {}, { notes: [[['Ke'], 'Hidden.']] }];
    const result = publicApparatus({ 1: [reading, note, hidden] });
    assert.deepEqual(result, { 1: [
        [0, 1, 1, '1 Eᵉ eva', 'evaṃ', [['Ee', 'eva', '', 0, 'DoP.']], [], {}, { baseFreq: 3 }],
        [1, 1, null, '', 'me', [], [], {}, { baseFreq: 2, notes: [[['Be'], 'Mixed.']] }],
    ] });
    assert.deepEqual(publicApparatus(result), result);
});

test('public base concord keeps public witnesses and removes Cambodian sigla', () => {
    const entry = [0, 1, 1, '1 Cᵉ eva', 'evaṃ', [['Ce', 'eva', '']], [], {}];
    const result = publicApparatus({ 1: [
        [...entry, { concord: ['Ee', 'Ke', 'Se'], concordFreq: { Ee: 0, Ke: 8, Se: 2 } }],
        [...entry, { concord: ['Ke'] }],
        [...entry, { unavailable: ['Ke', 'Ms'] }],
        [...entry, { unknown: [['Ke', 'variant', 'Ee'], ['Ee', 'spelling', 'Ke'], ['Ms', 'variant', 'Ce']] }],
    ] });
    assert.deepEqual(result, { 1: [
        [...entry, { concord: ['Ee', 'Se'], concordFreq: { Ee: 0, Se: 2 } }],
        entry,
        [...entry, { unavailable: ['Ms'] }],
        [...entry, { unknown: [['Ee', 'spelling'], ['Ms', 'variant', 'Ce']] }],
    ] });
    assert.deepEqual(publicApparatus(result), result);
});

test('an empty element between two letters does not split the word', () => {
    const { words, notes: [note] } = parseCollatedXml(`<body>${unit} upakkamitvā<hi rend="bold"></hi>asuciṃ
        <seg type="collation" n="1">mocanapaccayā</seg><note type="collation" n="1" agree3="Se">Sᵉ x</note>
        <hi rend="bold">kāmā</hi>ti</body>`);
    assert.deepEqual(words, ['upakkamitvāasuciṃ', 'mocanapaccayā', 'kāmā', 'ti']);
    assert.equal(note.after, 1);
});

test('the words underlined are those of the <seg>, not of the lemma in collation form', () => {
    const { notes: [note] } = parseCollatedXml(`<body>${unit} sammā <seg type="collation" n="1">vadesī’ti</seg><note
        type="collation" n="1" agree3="Ce">Cᵉ vadesi<app lemma="vadesīti"><rdg wit="Ce" reading="vadesi"/></app></note></body>`);
    assert.equal(note.lemma, 'vadesīti');
    assert.equal(note.lemmaWords, 2);
});

test('the popup shows the reading as the edition prints it, apostrophes as \'', () => {
    assert.equal(printedForm('“Iminā’pāhaṃ”', 'Ce'), "iminā'pāhaṃ");
    assert.equal(printedForm("Iminā p' ahaṃ", 'Ee'), "iminā p' ahaṃ");
    assert.equal(printedForm('Bhasitam-p’ etaṃ', 'Ee'), "bhasitam-p' etaṃ");
    assert.equal(printedForm('deva-lokasmiṃ,', 'Ee'), 'deva-lokasmiṃ');
    assert.equal(printedForm('phālit’-upāhanā', 'Ee'), "phālit'-upāhanā");
    assert.equal(printedForm('saddhiṃ°', 'Ee'), 'saddhiṃ°');
    assert.equal(printedForm('ºmohaṃ', 'Ee'), '°mohaṃ');
    assert.equal(printedForm("nev'12 esāhaṃ", 'Ee'), "nev' esāhaṃ");             // a note call
    assert.equal(printedForm('rūpaṃ. 587. Ekavidhena', 'Ce'), 'rūpaṃ ekavidhena');  // a paragraph number
    assert.equal(printedForm('hotī’ti', 'Ms'), 'hotīti');                          // a quote, not elision
    assert.equal(printedForm('paṭhavīkasiṇaṁ .pe. sukhāpaṭipadaṁ', 'Se'), 'paṭhavīkasiṇaṃ …pe… sukhāpaṭipadaṃ');
    // kept only with the collation's letters; else the collation's reading
    assert.equal(shownReading('ceva', "c' eva", undefined, 'Ee'), "c' eva");
    assert.equal(shownReading('hetū sahetukā', 'hetū', undefined, 'Se'), 'hetū sahetukā');
    assert.equal(shownReading('tenupasankami', undefined, 'ten’ upasankami', 'Ee'), "ten' upasankami");
    assert.equal(shownReading('bhikkhū bhagavā', undefined, 'inserts …pe… bhagavā', 'Se'), 'bhikkhū …pe… bhagavā');
});

test('a word is aligned with the same word of the app text, and a word the app text lacks with none', () => {
    const ours = ['evaṃ', 'me', 'sutaṃ', 'ekaṃ', 'samayaṃ'];
    assert.deepEqual([...align(ours, ours.slice()).end], [0, 1, 2, 3, 4]);
    // a passage the app text has in more: our words keep their places after it
    assert.deepEqual([...align(ours, ['evaṃ', 'me', 'so', 'kira', 'sutaṃ', 'ekaṃ', 'samayaṃ']).end],
        [0, 1, 4, 5, 6]);
    // a passage the app text lacks: the words of ours that are in it have no place
    assert.deepEqual([...align(ours, ['evaṃ', 'me', 'ekaṃ', 'samayaṃ']).end], [0, 1, -1, 2, 3]);
});

test('a word that the app text spells otherwise keeps its place', () => {
    // the two copies of the VRI read kulūpako and kūlūpako
    const spelled = align(['na', 'arahati', 'kulūpako', 'hotuṃ'], ['na', 'arahati', 'kūlūpako', 'hotuṃ']);
    assert.deepEqual([...spelled.end], [0, 1, 2, 3]);
    assert.deepEqual([...spelled.first], [0, 1, 2, 3]);
    // a word for another (ye / kacci), as many on both sides: place by place
    assert.deepEqual([...align(['nti', 'ye', 'te', 'koci'], ['nti', 'kacci', 'te', 'koci']).end], [0, 1, 2, 3]);
});

test('a word divided at the end of a line begins in one word of the app and ends in the next', () => {
    // ekaccaasassatikā is one word in the collated file; the app's text breaks its line in it
    const divided = align(['samaṇo', 'gacchaṃyevāha', 'ṭhito'], ['samaṇo', 'gacchaṃ', 'yevāha', 'ṭhito']);
    assert.deepEqual([...divided.end], [0, 2, 3]);          // the note goes where the word ends
    assert.deepEqual([...divided.first], [0, 1, 3]);        // the underline covers both
    // a long compound so divided, after words the app writes together with it
    const tail = 'nappaccayabhesajjaparikkhārānuppadānena';
    const compound = align(['cīvara', 'piṇḍapāta', 'senāsanagilā' + tail, 'yaṃ'],
        ['cīvarapiṇḍapātasenāsanagilā', tail, 'yaṃ']);
    assert.deepEqual([...compound.end], [0, 0, 1, 2]);
    assert.deepEqual([...compound.first], [0, 0, 0, 2]);
});

test('two words written together in the app text are both placed in that word', () => {
    // amusmiṃ ca in the collated file, amusmiñca in the app's text
    const joined = align(['nivāpe', 'amusmiṃ', 'ca', 'lokā'], ['nivāpe', 'amusmiñca', 'lokā']);
    assert.deepEqual([...joined.end], [0, 1, 1, 2]);
    assert.deepEqual([...joined.first], [0, 1, 1, 2]);
});

test('absent: the note tells an edition that prints …pe… from one that has nothing', () => {
    assert.deepEqual(abbreviationInserted('11 Cᵉ Kᵉ Sᵉ insert …pe… ‖ Eᵉ absent'), ['Ce', 'Ke', 'Se']);
    assert.deepEqual(abbreviationInserted('12 Eᵉ inserts …pe…'), ['Ee']);
    assert.deepEqual(abbreviationInserted('3 Eᵉ absent; Cᵉ inserts samāno'), []);
});

test('an edition that writes out the …pe… inside the lemma has its reading, not the base\'s', () => {
    const lemma = 'rūpupādānakkhandho viññāṇupādānakkhandhoti';
    const parse = unitName => parseCollatedXml(`<body><note type="collation-unit" unit="${unitName}" status="collated">Unit</note>rūpupādānakkhandho …pe… viññāṇupādānakkhandhoti
        <note type="collation" n="1" agree3="" agree2="" concord="Be Ee" unknown="Ce:infull">x<app lemma="${lemma}"></app></note></body>`).notes[0];
    const note = parse('SN 22.82');
    assert.equal(note.readings.length, 1);
    assert.match(note.readings[0][1], /vedanupādānakkhandho/);
    assert.deepEqual(note.inFull, ['Ce']);
    assert.equal(note.unknown, undefined);
    assert.deepEqual(parse('SN 1.1').unknown, [['Ce', 'infull']]);
});
