// Brotli copies of the reader's files, made once when it is built: dist/<file>.br next to each
// text, apparatus, JSON, script, style sheet and page, at the highest quality (11), which is too
// slow to use on each request (2.5 s for the largest translation). The Go server sends the .br
// file to the browsers that accept brotli (server/precompressed); the others get gzip as before.
//
// Quality 11 takes about 7 minutes of one processor for the whole corpus, so what it made is kept
// in node_modules/.cache/precompress/ under the hash of the content: a build compresses only the
// files that changed since the last one. Entries no file uses any more are removed.
//
// Usage: node tools/precompress/precompress.mjs [dist]   (also run by `npm run build`, vite.config.js)

import fs from 'fs';
import os from 'os';
import path from 'path';
import zlib from 'zlib';
import crypto from 'crypto';
import { promisify } from 'util';
import { fileURLToPath } from 'url';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.join(HERE, '..', '..');
const CACHE = path.join(ROOT, 'node_modules', '.cache', 'precompress');
const EXTENSIONS = new Set(['.txt', '.json', '.js', '.mjs', '.css', '.html', '.svg', '.xml']);
const MIN_SIZE = 1024;   // smaller files gain nothing worth a second file
const brotli = promisify(zlib.brotliCompress);

function filesUnder(dir) {
    return fs.readdirSync(dir, { withFileTypes: true }).flatMap(entry => {
        const file = path.join(dir, entry.name);
        if (entry.isDirectory()) return filesUnder(file);
        return entry.isFile() && EXTENSIONS.has(path.extname(entry.name)) ? [file] : [];
    });
}

export async function precompress(dist = path.join(ROOT, 'dist'), log = console.log) {
    const start = Date.now();
    fs.mkdirSync(CACHE, { recursive: true });
    const files = filesUnder(dist).filter(file => fs.statSync(file).size >= MIN_SIZE);
    const used = new Set();
    let made = 0, kept = 0, skipped = 0, before = 0, after = 0;
    let next = 0;
    // zlib's asynchronous calls run on libuv's thread pool: one file per processor at a time
    const worker = async () => {
        while (next < files.length) {
            const file = files[next++];
            const data = fs.readFileSync(file);
            const hash = crypto.createHash('sha256').update(data).digest('hex');
            const cached = path.join(CACHE, `${hash}.br`);
            used.add(path.basename(cached));
            let br;
            if (fs.existsSync(cached)) {
                br = fs.readFileSync(cached);
                kept++;
            } else {
                br = await brotli(data, { params: {
                    [zlib.constants.BROTLI_PARAM_QUALITY]: 11,
                    [zlib.constants.BROTLI_PARAM_SIZE_HINT]: data.length,
                    [zlib.constants.BROTLI_PARAM_MODE]: zlib.constants.BROTLI_MODE_TEXT,
                } });
                const tmp = `${cached}.tmp-${process.pid}`;
                fs.writeFileSync(tmp, br);
                fs.renameSync(tmp, cached);
                made++;
            }
            if (br.length >= data.length * 0.95) { skipped++; continue; }   // no real gain
            fs.writeFileSync(`${file}.br`, br);
            before += data.length;
            after += br.length;
        }
    };
    await Promise.all(Array.from({ length: Math.max(1, os.cpus().length) }, worker));
    // what no file uses any more
    let removed = 0;
    for (const name of fs.readdirSync(CACHE)) {
        if (!used.has(name)) { fs.rmSync(path.join(CACHE, name), { force: true }); removed++; }
    }
    const mb = n => (n / 1048576).toFixed(1);
    log(`precompress: ${files.length - skipped} .br files (${made} compressed, ${kept} from the cache, ` +
        `${skipped} without gain, ${removed} cache entries removed), ${mb(before)} MB -> ${mb(after)} MB, ` +
        `${((Date.now() - start) / 1000).toFixed(1)} s`);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    await precompress(process.argv[2] ? path.resolve(process.argv[2]) : undefined);
}
