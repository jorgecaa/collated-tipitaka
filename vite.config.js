import { defineConfig } from 'vite';
import { resolve, dirname } from 'path';
import { fileURLToPath } from 'url';
import legacy from '@vitejs/plugin-legacy'
import fs from 'fs';
import { BOOKS, booksOf, firstBooks, buildBook, corpusFrequency, readReadings } from './tools/collation-import/build.mjs';
import { writeApparatusIndex } from './tools/collation-import/apparatus-index.mjs';

import { titleIndexSummary } from './tools/title-index/summary.mjs';
import { precompress } from './tools/precompress/precompress.mjs';
import { writeScriptPolicy } from './tools/csp/csp.mjs';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);

// "virtual:title-index-summary": what the reader needs of the title index at startup, computed
// from data/title-search-index.json when the reader is built or served (tools/title-index)
function titleIndexSummaryModule() {
    const id = 'virtual:title-index-summary', resolved = '\0' + id;
    const file = resolve(__dirname, 'data', 'title-search-index.json');
    return {
        name: 'title-index-summary',
        resolveId: source => source == id ? resolved : null,
        load(source) {
            if (source != resolved) return null;
            this.addWatchFile(file);
            return `export default ${JSON.stringify(titleIndexSummary(file))};`;
        },
    };
}

// "virtual:apparatus-files": the files that have a critical apparatus (public/json/apparatus-files.json),
// bundled in the build, so that a text and its apparatus are asked for at once at startup instead of
// after a request for the list. The dev server exports null: there the list changes when the apparatus
// is rebuilt (collatedXmlWatch), and the reader asks for the file, as before.
function apparatusFilesModule() {
    const id = 'virtual:apparatus-files', resolved = '\0' + id;
    const file = resolve(__dirname, 'public', 'json', 'apparatus-files.json');
    let serving = false;
    return {
        name: 'apparatus-files',
        configResolved: config => { serving = config.command == 'serve'; },
        resolveId: source => source == id ? resolved : null,
        load(source) {
            if (source != resolved) return null;
            return `export default ${serving ? 'null' : fs.readFileSync(file, 'utf8').trim()};`;
        },
    };
}

// The head of the page (index.html), written when the reader is built or served:
// scripts/startup-prefetch.js inline, before the style sheet, with the list of files that have an
// apparatus, so that the texts of the first view and the tree are asked for at once, not after the
// bundle has run; and the blocking="render" of the bundle's script, which Vite drops (index.html).
// (Preloading the fonts of the first view was measured and dropped: on HTTP/1.1 the
// fonts took the bandwidth of the bundle and the text appeared later.)
function startupHead() {
    const script = resolve(__dirname, 'scripts', 'startup-prefetch.js');
    const list = resolve(__dirname, 'public', 'json', 'apparatus-files.json');
    return {
        name: 'startup-head',
        transformIndexHtml: {
            order: 'post',
            // before the first script of the head, which comes before the style sheet: a script after
            // a style sheet waits for it. Not first in the head: the charset stays in its first 1024 bytes.
            handler(html, ctx) {
                if (!/(^|\/)index\.html$/.test(ctx.filename || ctx.path || '')) return html; // embed.html has no startup prefetch
                const code = fs.readFileSync(script, 'utf8')
                    .replace('__APPARATUS_FILES__', JSON.stringify(JSON.parse(fs.readFileSync(list, 'utf8'))));
                const at = html.indexOf('<script');
                if (at < 0 || at > html.indexOf('</head>')) throw new Error('startup-head: no script in the head of index.html');
                html = html.slice(0, at) + `<script>\n${code}</script>\n    ` + html.slice(at);
                // the built bundle's tag is written by Vite without the blocking="render" of index.html
                html = html.replace(/<script type="module" crossorigin src="(\.\/assets\/main-[^"]+\.js)">/,
                    '<script type="module" crossorigin blocking="render" src="$1">');
                // the attributes in any order: the dev server keeps index.html's own tag (src first)
                if (!/<script\b(?=[^>]*\btype="module")(?=[^>]*\bblocking="render")[^>]*>/.test(html)) throw new Error('startup-head: no bundle script to mark blocking="render"');
                return html;
            },
        },
    };
}

// files of public/ that are not published: the build takes them out of dist/ (scripts/pali-spanish.js)
const HELD_BACK = ['json/pali-espanol-2009.json'];

// Build only: the files held back removed, the script part of the Content Security Policy written into index.html, then
// brotli copies of the built files (dist/<file>.br), sent by the Go server to the
// browsers that accept brotli (tools/precompress, server/precompressed)
function precompressBuild() {
    let outDir = '';
    return {
        name: 'precompress',
        apply: 'build',
        configResolved: config => { outDir = resolve(config.root, config.build.outDir); },
        // the script policy first (tools/csp): it changes index.html, which is then compressed
        closeBundle: () => {
            HELD_BACK.forEach(file => fs.rmSync(resolve(outDir, file), { force: true }));
            ['index.html', 'embed.html'].forEach(page => writeScriptPolicy(outDir, page));
            return precompress(outDir);
        },
    };
}

// Dev server only: when a collated XML (tipitaka-collated/*.mul.xml) or its readings file
// (research/informes/notas-del-xml.json in foureditions) is saved, rebuild the apparatus of
// the books concerned and tell the open pages, which redraw the lines that changed.
// The dev server answers a request for an .html file with index.html (its fallback for pages), also
// for the help pages kept in public/, which the reader fetches as fragments: serve them as they are.
function publicHtmlPages() {
    return {
        name: 'public-html-pages',
        apply: 'serve',
        configureServer(server) {
            server.middlewares.use((req, res, next) => {
                const path = (req.url || '').split('?')[0];
                if (!/^\/help-[a-z-]+\.html$/.test(path)) return next();
                const file = resolve(__dirname, 'public', path.slice(1));
                if (!fs.existsSync(file)) return next();
                res.setHeader('Content-Type', 'text/html; charset=utf-8');
                res.end(fs.readFileSync(file));
            });
        },
    };
}

function collatedXmlWatch() {
    const collated = resolve(__dirname, 'tipitaka-collated');
    return {
        name: 'collated-xml-watch',
        apply: 'serve',
        configureServer(server) {
            if (!fs.existsSync(collated)) return;
            const dir = fs.realpathSync(collated);
            const readings = resolve(dir, '..', '..', 'research', 'informes', 'notas-del-xml.json');
            server.watcher.add([dir, readings]);
            const pending = new Set();
            let timer = null;
            let vriRevision = null;
            // the readings file (35 MB) parsed again only when it changes, not on every save
            let kept = null;
            const readingsData = () => {
                const { mtimeMs, size } = fs.statSync(readings);
                if (!kept || kept.mtimeMs != mtimeMs || kept.size != size) kept = { mtimeMs, size, data: readReadings(readings) };
                return kept.data;
            };
            const rebuild = () => {
                // one build per app book: its collated files are read together
                let books = [...new Set([...pending].map(book => booksOf(book)[0]))];
                pending.clear();
                try {
                    const start = Date.now();
                    const { count, revision } = corpusFrequency(dir);
                    // A change to the VRI text can affect the count of a lemma in any book.
                    if ((vriRevision === null && books.length) || (vriRevision !== null && revision !== vriRevision)) {
                        books = firstBooks();
                    }
                    if (!books.length) { vriRevision = revision; return; }
                    const data = readingsData();
                    const files = books.flatMap(book => buildBook(dir, book, data, count).files);
                    writeApparatusIndex();
                    vriRevision = revision;
                    server.config.logger.info(`apparatus rebuilt: ${books.join(' ')} (${Date.now() - start} ms)`, { timestamp: true });
                    server.ws.send({ type: 'custom', event: 'apparatus-update', data: { files } });
                } catch (e) {
                    server.config.logger.error(`apparatus rebuild failed: ${e.message}`, { timestamp: true });
                }
            };
            const onChange = file => {
                file = fs.existsSync(file) ? fs.realpathSync(file) : file;
                const book = (file.match(/([^/]+)\.mul\.xml$/) || [])[1];
                if (file == readings) firstBooks().forEach(b => pending.add(b));
                else if (file.startsWith(dir) && book in BOOKS) pending.add(book);
                else return;
                clearTimeout(timer);
                timer = setTimeout(rebuild, 300);   // a regeneration writes many files in a row
            };
            server.watcher.on('change', onChange).on('add', onChange);
            // on start, the books whose collated XML or readings file is newer than their apparatus:
            // foureditions publishes its regenerated XML while this server is stopped, and the
            // watcher only sees what changes while it runs
            const apparatusDir = resolve(__dirname, 'public', 'apparatus');
            const mtime = f => fs.existsSync(f) ? fs.statSync(f).mtimeMs : 0;
            const built = fs.existsSync(apparatusDir) ? fs.readdirSync(apparatusDir) : [];
            for (const book of firstBooks()) {
                const own = new RegExp(`^${BOOKS[book]}\\d+\\.json$`);
                const times = built.filter(f => own.test(f)).map(f => mtime(resolve(apparatusDir, f)));
                const source = Math.max(mtime(readings), ...booksOf(book).map(b => mtime(resolve(dir, `${b}.mul.xml`))));
                if (!times.length || source > Math.min(...times)) pending.add(book);
            }
            timer = setTimeout(rebuild, 300);
        },
    };
}

export default defineConfig({
    base: './',
    build: {
        rollupOptions: {
            input: {
                main: resolve(__dirname, 'index.html'),
                // the reader inside another application: one text, no tree, tabs or dictionary panel
                // (scripts/embed.js, docs/embed/EMBED.md)
                embed: resolve(__dirname, 'embed.html'),
                // the DPD dictionary panel alone, embedded in Bilara's right panel
                dpd: resolve(__dirname, 'dpd.html'),
            }
        },
        outDir: 'dist',
        // no file is put inline in the style sheet or the scripts as a data: address: the fonts must
        // stay files of their own, downloaded only when a page has their characters (unicode-range)
        assetsInlineLimit: 0,
        emptyOutDir: true,
        // Ensure minify is not false, as legacy plugin relies on terser
        minify: 'terser',
    },
    server: {
        fs: { deny: ['.env', '.env.*', '*.{crt,pem}', '**/.git/**',
            '**/tipitaka-collated/**', '**/server-data/edition-scans/ke/**',
            '**/server-data/edition-scans/pts/**', '**/server-data/edition-scans/text/pts/**'] },
        port: 5155,
        open: '/index.html', // Open main entry by default
        proxy: {
            '/search': { target: 'http://localhost:8402', changeOrigin: true },
            '/scan-ref': { target: 'http://localhost:8402', changeOrigin: true },
            '/scans': { target: 'http://localhost:8402', changeOrigin: true },
            // with the slash, so that dpd.html is served from the sources like the other pages
            '/dpd/': { target: 'http://localhost:8402', changeOrigin: true },
            '/cancel-request': { target: 'http://localhost:8402', changeOrigin: true },
            '/mw': { target: 'http://localhost:8402', changeOrigin: true },
            '/pali-myanmar': { target: 'http://localhost:8402', changeOrigin: true },
            '/pali-thai': { target: 'http://localhost:8402', changeOrigin: true },
            '/dop': { target: 'http://localhost:8402', changeOrigin: true },
            '/cpd': { target: 'http://localhost:8402', changeOrigin: true },
            '/edition-scans': { target: 'http://localhost:8402', changeOrigin: true },
            '/translations': { target: 'http://localhost:8402', changeOrigin: true },
            '/report': { target: 'http://localhost:8402', changeOrigin: true },
        },
    },
    plugins: [
        titleIndexSummaryModule(),
        apparatusFilesModule(),
        startupHead(),
        precompressBuild(),
        collatedXmlWatch(),
        publicHtmlPages(),
        legacy({
            // Android 7.0 ships with Chrome 51
            targets: ['chrome >= 51', 'android >= 7'],

            // Essential for async/await in older browsers
            additionalLegacyPolyfills: ['regenerator-runtime/runtime'],

            // Forces the legacy chunks to render even if the browser "thinks" it supports modules
            renderLegacyChunks: true,
        }),
    ],
});
