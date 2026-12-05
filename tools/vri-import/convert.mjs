// Convert one VRI Tipitaka XML file (Devanagari, from github.com/VipassanaTech/tipitaka-xml,
// folder "deva") into the line format of the app's text files (public/text/*.txt):
//
//   type:[number:]text          e.g.  bod:1:තෙන <pb T=1.1/> <pb P=3.1/> සමයෙන …
//
// - text in Sinhala script, converted with the app's own converter (scripts/pali-script.js)
// - types: cen nik boo cha tit sub ssh bod gax gae uni ind (see REND_TO_TYPE)
// - <pb ed="M" n="1.0243"/> → <pb M=1.243/> (volume 0 → empty: <pb M=.1/>)
// - <note> → <n>, <hi rend="bold"> → <b>; the paragraph number goes to the number field
// - a "hangnum" paragraph (a number alone, before verses) gives its number to the next line
// - leading "N. " of headings goes to the number field
// - lines.subs (tools/subparagraphs): the sub-paragraph of each line as the XML counts it, its
//   place among the <p> of its numbered paragraph (1 for the <p> with the number, 2 for the next
//   <p> with text, …), or 0: a heading (<head>, or a <p> of a heading rend) ends the paragraph, and
//   a <trailer> is not one of its <p>

import fs from 'fs';
import { TextProcessor, Script } from '../../scripts/pali-script.js';

const REND_TO_TYPE = {
    centre: 'cen', nikaya: 'nik', book: 'boo', chapter: 'cha', title: 'tit',
    subhead: 'sub', subsubhead: 'ssh', bodytext: 'bod', gatha1: 'gax', gatha2: 'gax',
    gatha3: 'gax', gathalast: 'gae', unindented: 'uni', indent: 'ind',
};
const DEVA_DIGITS = '०१२३४५६७८९';

function digits(s) {
    return s.replace(/[०-९]/g, d => String(DEVA_DIGITS.indexOf(d)));
}

function pageMark(ed, n) {
    const [vol, page] = n.split('.');
    return `<pb ${ed}=${+vol ? +vol : ''}.${+page}/>`;
}

// inline markup and characters of a block → app text (still in Devanagari).
// The paragraph number (<hi rend="paranum">) and its dot are removed here; the caller takes
// the number from the block itself.
function inline(s) {
    return s
        .replace(/^\s*(?:<hi rend="paranum">[^<]*<\/hi>\s*)?(?:<hi rend="dot">[^<]*<\/hi>)?/, '')
        .replace(/<pb ed="(\w)" n="([\d.]+)"\s*\/>/g, (_, ed, n) => pageMark(ed, n))
        .replace(/(\S)<pb /g, '$1 <pb ')                     // the app always has a space before a mark
        .replace(/<note>/g, '<n>').replace(/<\/note>/g, '</n>')
        .replace(/<hi rend="bold">/g, '<b>').replace(/<\/hi>/g, '</b>')
        .replace(/<hi rend="[^"]*">/g, '<b>')
        .replace(/<b>(\s*)<\/b>/g, '$1')                       // empty bold
        .replace(/’’’/g, '’”').replace(/‘‘‘/g, '“‘')            // closing/opening single + double
        .replace(/‘‘/g, '“').replace(/’’/g, '”')
        .replace(/[‌‍]/g, '')
        .replace(/[\r\n\t]+/g, ' ').replace(/ {2,}/g, ' ').trim();
}

const BODY_TYPES = new Set(['bod', 'gax', 'gae', 'uni', 'ind']);
const HEADING_RENDS = new Set(['nikaya', 'book', 'chapter', 'title', 'subhead', 'subsubhead']);

export function convertFile(path) {
    const xml = fs.readFileSync(path).toString('utf16le').replace(/^﻿/, '');
    const lines = [], subs = [];
    let subNum = '', subCount = 0;   // the numbered paragraph the <p> are in, and how many it has had
    let pending = '';   // a number waiting for the next line with text (hangnum, or a number-only block)
    const re = /<(p|head|trailer)((?:\s+[\w:]+="[^"]*")*)\s*(?:\/>|>([\s\S]*?)<\/\1>)/g;
    for (const m of xml.matchAll(re)) {
        const [, tag, attrs, body = ''] = m;
        const rend = (attrs.match(/rend="([^"]*)"/) || [])[1] || '';
        const paranum = digits((body.match(/<hi rend="paranum">([^<]*)<\/hi>/) || [])[1] || '').trim();
        let text = digits(inline(body));
        let type = tag == 'trailer' ? 'cen' : rend == 'hangnum' ? 'bod' : REND_TO_TYPE[rend];
        if (!type) throw new Error(`${path}: unknown rend "${rend}" on <${tag}>`);
        const heading = tag == 'head' || HEADING_RENDS.has(rend);
        if (heading) subNum = '';
        else if (tag == 'p' && paranum) { subNum = paranum; subCount = 0; }
        // nothing to show (or only punctuation after a number): keep its number, if any
        if (!text || (paranum && !/[\u0900-\u097F]/.test(text.replace(/<[^>]*>/g, '')))) {
            if (paranum) pending = paranum;
            continue;
        }
        let num = '';
        if (BODY_TYPES.has(type)) {
            num = paranum || pending;
        } else {
            // "९. कुटिकासुत्तं" → 9 + text. As in the app's texts, everything before the first
            // dot of a heading that starts with a digit or "(" is the number field:
            // "(10) 1. …" → "(10) 1", "1-66-68. …" → "1-66-68", "(6.) …" → "(6" + ") …"
            const lead = text.match(/^([(\d][\d()\-\s]*?)(?:\.|<b>\.<\/b>)\s*/);
            if (lead) { num = lead[1]; text = text.slice(lead[0].length); }
        }
        pending = '';
        text = TextProcessor.basicConvertFrom(text, Script.HI);
        lines.push(num ? `${type}:${num}:${text}` : `${type}:${text}`);
        subs.push(tag == 'p' && !heading && subNum ? ++subCount : 0);
    }
    lines.subs = subs;
    return lines;
}

// Command line:
//   node convert.mjs FILE.xml              → print the converted lines
//   node convert.mjs SRC_DIR OUT_DIR       → convert every *.xml of SRC_DIR into OUT_DIR/*.txt
if (process.argv[1] && process.argv[1].endsWith('convert.mjs')) {
    const [src, out] = process.argv.slice(2);
    if (out) {
        fs.mkdirSync(out, { recursive: true });
        for (const f of fs.readdirSync(src).filter(f => f.endsWith('.xml') && !f.includes('.toc.'))) {
            fs.writeFileSync(`${out}/${f.replace(/\.xml$/, '.txt')}`, convertFile(`${src}/${f}`).join('\n') + '\n');
        }
    } else {
        for (const line of convertFile(src)) console.log(line);
    }
}
