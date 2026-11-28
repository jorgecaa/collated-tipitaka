// The text of every line of the reader's files as a comparison key, for build.py: Roman script,
// without VRI's notes (<n>…</n>), tags, numbers and punctuation, lower case, ṁ as ṃ.
// Prints {"<fileId>": ["<key of line 1>", …], …} as JSON.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { TextProcessor, Script } from '../../scripts/pali-script.js';

const TEXT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'public', 'text');
const LETTERS = /[a-zāīūṅñṭḍṇḷṃ]+/g;

export const key = roman => (roman.toLowerCase().replace(/ṁ/g, 'ṃ').match(LETTERS) || []).join(' ');

const out = {};
for (const file of fs.readdirSync(TEXT).filter(f => f.endsWith('.txt')).sort()) {
    const lines = fs.readFileSync(path.join(TEXT, file), 'utf8').replace(/\r/g, '').split('\n');
    out[file.slice(0, -4)] = lines.map(line => {
        const text = line.split(':').pop().replace(/<n>[\s\S]*?<\/n>/g, ' ').replace(/<[^>]*>/g, ' ');
        return key(TextProcessor.basicConvert(text, Script.RO));
    });
}
process.stdout.write(JSON.stringify(out));
