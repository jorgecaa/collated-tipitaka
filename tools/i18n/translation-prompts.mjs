// Writes, for each catalog that lacks texts, a prompt to have them translated by a language model:
//
//   node tools/i18n/translation-prompts.mjs [out dir, default tools/i18n/prompts]
//
// Each prompt has the rules (keys, placeholders, plural forms, what is not translated, style), the
// texts the catalog already has as a glossary, and the English texts it lacks. The answer is a JSON
// object to merge into locales/<language>.json; npm run i18n:check then checks its keys and
// placeholders, not the quality of the translation.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const R = path.join(root, 'locales') + '/';
const OUT = path.resolve(process.argv[2] || path.join(root, 'tools/i18n/prompts'));
fs.mkdirSync(OUT, { recursive: true });
const en = JSON.parse(fs.readFileSync(R + 'en.json', 'utf8'));
const langs = {
    bn: ['Bengali', 'Bengali script', ['one', 'other']],
    hi: ['Hindi', 'Devanagari', ['one', 'other']],
    si: ['Sinhala', 'Sinhala script', ['one', 'other']],
    th: ['Thai', 'Thai script', ['other']],
    lo: ['Lao', 'Lao script', ['other']],
    my: ['Burmese (Myanmar)', 'Myanmar script', ['other']],
};
for (const [code, [name, script, plural]] of Object.entries(langs)) {
    const have = JSON.parse(fs.readFileSync(R + code + '.json', 'utf8'));
    if (Object.keys(en).every(k => k in have)) continue;
    const missing = Object.fromEntries(Object.keys(en).filter(k => !(k in have)).map(k => [k, en[k]]));
    const glossary = Object.fromEntries(Object.keys(have).filter(k => k in en).map(k => [k, [en[k], have[k]]]));
    const prompt = `You are translating the user interface of tipitaka.app, a free, non-commercial web reader of the
Pāli Canon (the Chaṭṭha Saṅgāyana Tipiṭaka of the VRI, with a critical apparatus that compares it with other
printed editions, scans of the editions, full-text search and Pāli dictionaries). Its readers are monks, nuns,
lay Buddhists and scholars of Pāli. Translate the interface texts below from English into ${name}, written in
${script}.

RULES

1. Output: one JSON object, the same keys as the input, in the same order, each value translated. Output
   only the JSON (no comments, no code fences, no explanations). It must be valid JSON (escape " as \\").
2. Never change a key.
3. Placeholders in braces, such as {count}, {term}, {from}, {to}, {status}, stay exactly as
   they are (same name, in Latin letters, with the braces), each one exactly once. Move them to where
   ${name} grammar needs them; never translate the word inside the braces.
4. Plurals: a value that is an object ({"one": "...", "other": "..."}) is a plural. Answer an object with
   the CLDR plural categories of ${name}: ${plural.map(p => `"${p}"`).join(' and ')}${plural.length == 1 ? ' only (this language has a single form)' : ''}. Every
   category keeps the placeholder {count}.
5. Do not translate, and keep exactly as written:
   - the site and page title, "A Collated Tipiṭaka" (nav.title);
   - Pāli words, titles and terms (Tipiṭaka, Chaṭṭha Saṅgāyana, mūla, aṭṭhakathā, ṭīkā, añña, Dhamma,
     Vinaya, sutta, nikāya…), and the Pāli examples in search texts (sati, satti, nibbāna, kaṇha…);
   - the sigla of the editions with their superscript e: Bᵉ, Cᵉ, Eᵉ, Sᵉ, Kᵉ, Mᵉ;
   - names of organisations, editions and dictionaries and their abbreviations: VRI, PTS, BJT, DPD, PED,
     NCPED, DoP, MW, SuttaCentral, E-Piṭaka, Mahāsaṅgīti, Digital Pāḷi Dictionary, Monier-Williams…;
   - letters and patterns given as examples, with the tilde of alternation: b ~ v, p ~ b, t ~ tt, ā ~ a,
     t ~ ṭ, e ~ i, *, ?, regular expressions;
   - names of keys and technical words of the screen: Ctrl, Esc, Enter, Regex, URL, HTTP, PNG, JSON.
6. Style: an interface, so short and plain. Labels of buttons, tabs and menus must stay about as short as
   the English (the bar is narrow); use the infinitive or the usual imperative for actions, as ${name}
   software does. Use a polite, neutral register, suitable for monks and scholars. Use the established
   ${name} Buddhist vocabulary where it exists (e.g. for commentary, sub-commentary, edition, manuscript,
   variant reading, critical apparatus); otherwise a clear common word.
7. Keep the punctuation that ends a sentence, a colon at the end of a label (as "Editions:"), and the
   ellipsis of "Searching…", using the ${name} equivalent when it has its own sentence mark.
8. Be consistent with the translations this interface already has in ${name}, listed below as GLOSSARY
   (key: [English, ${name}]); reuse their terms.
9. The key names (area.name) tell where a text is shown: nav = toolbar, tab = tabs of open texts, tree =
   table of contents, search = search panel, apparatus = critical apparatus popup, scan = scans of printed
   editions, dpd/ped/mw/dop/card = dictionary panel and grammar card, report = "report a problem" dialog,
   server = messages from the server, settings = settings menu, help = help.

GLOSSARY (already translated; do not output these)

${JSON.stringify(glossary, null, 1)}

TEXTS TO TRANSLATE (${Object.keys(missing).length} keys)

${JSON.stringify(missing, null, 1)}
`;
    fs.writeFileSync(`${OUT}/${code}.txt`, prompt);
    console.log(code, Object.keys(missing).length, 'keys,', prompt.length, 'characters');
}
