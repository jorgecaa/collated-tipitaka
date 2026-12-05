// Converts every VRI XML book of SRC_DIR as tools/vri-import/convert.mjs does, and writes beside
// each OUT_DIR/<book>.txt the sub-paragraph of each of its lines, OUT_DIR/<book>.subs.json
// (lines.subs of convertFile). Used by build.py.
import fs from 'fs';
import { convertFile } from '../vri-import/convert.mjs';

const [src, out] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });
fs.mkdirSync(`${out}/subs`, { recursive: true });
for (const f of fs.readdirSync(src).filter(f => f.endsWith('.xml') && !f.includes('.toc.'))) {
    const lines = convertFile(`${src}/${f}`);
    const name = f.replace(/\.xml$/, '.txt');
    fs.writeFileSync(`${out}/${name}`, lines.join('\n') + '\n');
    fs.writeFileSync(`${out}/subs/${name}.json`, JSON.stringify(lines.subs));
}
