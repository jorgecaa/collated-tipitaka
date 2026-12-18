// Checks the interface text catalogs (locales/*.json) against the English source and the code.
// English, Spanish and Khmer must be complete. Pass --all to require completion in every language.
//
// Reported:
// - per language, the keys still missing (shown in English meanwhile), keys that English does not have,
//   and translations whose {parameters} or plural forms differ from the English ones;
// - keys used in index.html or embed.html (data-i18n*) or in t('…') / UT('…') calls that English does not have;
// - English keys that nothing uses (server.<code> keys count as used when the Go server sends the code).
import fs from 'node:fs';
import path from 'node:path';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const localesDir = path.join(root, 'locales');
const read = f => fs.readFileSync(f, 'utf8');
const listFiles = (dir, ext) => fs.readdirSync(dir, { recursive: true })
    .filter(f => f.endsWith(ext)).map(f => path.join(dir, f));

const catalogs = Object.fromEntries(fs.readdirSync(localesDir).filter(f => f.endsWith('.json'))
    .map(f => [f.slice(0, -5), JSON.parse(read(path.join(localesDir, f)))]));
const en = catalogs.en;
const required = new Set(['es', 'km']);
const strict = process.argv.includes('--all');
let problems = 0;
const report = (title, items) => {
    if (!items.length) return;
    problems += items.length;
    console.log(`${title} (${items.length})`);
    items.forEach(i => console.log(`  ${i}`));
};

const params = value => [...new Set(value.match(/\{\w+\}/g) || [])].sort().join(' ');
const forms = value => typeof value === 'object' ? Object.values(value) : [value];
const valid = value => value && (typeof value === 'string' ? Boolean(value.trim())
    : typeof value === 'object' && typeof value.other === 'string'
        && forms(value).every(form => typeof form === 'string' && form.trim()));
report('missing required catalogs', [...required].filter(lang => !(lang in catalogs)));
report('invalid English messages', Object.keys(en).filter(key => !valid(en[key])));
for (const [lang, catalog] of Object.entries(catalogs)) {
    if (lang == 'en') continue;
    const missing = Object.keys(en).filter(k => !(k in catalog));
    console.log(`${lang}: ${Object.keys(en).length - missing.length} of ${Object.keys(en).length} texts translated`);
    if (strict || required.has(lang)) report(`${lang}: missing, shown in English`, missing);
    report(`${lang}: empty or invalid messages`, Object.keys(catalog).filter(k => !valid(catalog[k])));
    report(`${lang}: keys that English does not have`, Object.keys(catalog).filter(k => !(k in en)));
    report(`${lang}: parameters differ from English`, Object.keys(catalog)
        .filter(k => valid(en[k]) && valid(catalog[k]))
        .filter(k => forms(catalog[k]).some(form => params(form) !== params(typeof en[k] === 'object' ? en[k].other : en[k]))));
    report(`${lang}: plural forms where English has none, or the other way`, Object.keys(catalog)
        .filter(k => k in en && (typeof catalog[k] == 'object') != (typeof en[k] == 'object')));
}

const html = ['index.html', 'embed.html'].map(page => read(path.join(root, page))).join('\n');
const scripts = listFiles(path.join(root, 'scripts'), '.js').map(read).join('\n');
const goSource = listFiles(path.join(root, 'server'), '.go').map(read).join('\n');

const used = [...html.matchAll(/data-i18n(?:-title|-label|-placeholder|-content)?="([^"]+)"/g)].map(m => m[1])
    .concat([...scripts.matchAll(/\b(?:t|UT)\(\s*'([^']+)'/g)].map(m => m[1]));
report('keys used in the code that English does not have', [...new Set(used)].filter(k => !(k in en)));

const quoted = new Set([...(html + scripts).matchAll(/['"`]([\w.-]+)['"`]/g)].map(m => m[1]));
const serverCodes = new Set([...goSource.matchAll(/"([a-z][a-z-]+)"/g)].map(m => m[1]));
report('English keys that nothing uses', Object.keys(en).filter(k => k != 'language.name'
    && !quoted.has(k) && !(k.startsWith('server.') && (serverCodes.has(k.slice(7)) || ['error', 'unavailable'].includes(k.slice(7))))));

const documentParts = html => [...html.matchAll(/\b(?:sec|href|data-i18n)="[^"]+"|<(?:h[1-4]|p|li|ul|ol)\b/g)]
    .map(match => match[0]
        .replace(/(href="\.\/images\/guide-)[a-z]+(-[^"]+\.webp")/, '$1LANG$2')
        .replace(/(href="\.\/images\/help-facsimile-)[a-z]+(\.webp")/, '$1LANG$2'));
const helpPath = lang => path.join(root, 'public', `help-${lang}.html`);
const englishHelp = documentParts(read(helpPath('en')));
report('help pages with missing sections, paragraphs or links', Object.keys(catalogs).filter(lang =>
    !fs.existsSync(helpPath(lang)) || JSON.stringify(documentParts(read(helpPath(lang)))) !== JSON.stringify(englishHelp)));
const helpImages = html => [...html.matchAll(/src="\.\/(images\/(?:guide|help-facsimile)-[^"]+\.webp)"/g)].map(match => match[1]);
const englishHelpImages = helpImages(read(helpPath('en')));
report('help pages with missing illustrations', Object.keys(catalogs).filter(lang => {
    if (!fs.existsSync(helpPath(lang))) return false;
    const images = helpImages(read(helpPath(lang)));
    return images.length !== englishHelpImages.length || images.some(image =>
        !(image.startsWith(`images/guide-${lang}-`) || image === `images/help-facsimile-${lang}.webp`)
        || !fs.existsSync(path.join(root, 'public', image)));
}));

const aboutPath = lang => path.join(root, 'data', 'about', `about-${lang}.html`);
const aboutSource = documentParts(read(aboutPath('es')));
report('About pages with missing sections, paragraphs or links', Object.keys(catalogs).filter(lang =>
    !fs.existsSync(aboutPath(lang)) || JSON.stringify(documentParts(read(aboutPath(lang)))) !== JSON.stringify(aboutSource)));

console.log(problems ? `${problems} problems found` : 'no problems found');
process.exit(problems ? 1 : 0);
