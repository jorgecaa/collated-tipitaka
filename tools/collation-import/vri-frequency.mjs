const LETTER = /\p{L}/u;
const WORD = /[\p{L}\p{N}_]+/gu;
const DIGITS = /^\p{Nd}+$/u;
// The Paṭṭhāna sometimes abbreviates the answer to a question with a count.
const ANSWER_COUNT = /(uppajj[\p{L}\p{N}_]*[ \t]+[\p{L}\p{N}_]*paccayā[ \t]*[:.,;–-]?[ \t]*)(ekaṃ|dve|tīṇi|cattāri|pañca|cha|satta|aṭṭha|nava|dasa|ekādasa|dvādasa|terasa|cuddasa|pannarasa|soḷasa)(?!\p{L})(?![ \t]+(?:mahābhū|khandh))/gu;

// Keep word boundaries from the VRI and remove marks that do not enter the collation.
function vriWords(text) {
    const words = text.normalize('NFC').toLowerCase().replace(/ṁ/g, 'ṃ')
        .replace(ANSWER_COUNT, '$1 ')
        .replace(/…\s*pe\s*…|…pe\.(?:\s*…)?/g, ' ')
        .replace(/\[([^\[\]]{0,1200})\]/g, (_, body) =>
            !LETTER.test(body) || /kātabb|vitthāret|vitthārit|peyyāl|niṭṭhit|uddān|daṭṭhabb/.test(body) ? ' ' : body)
        .replace(/['‘’ʼʻ`´′“”]/g, '')
        .replace(/(\p{L})-(?=\p{L})/gu, '$1')
        .replace(/ṃ(?=[kg])/g, 'ṅ')
        .match(WORD);
    return words ? words.filter(word => !DIGITS.test(word)) : [];
}

export function vriPages(body, unescape) {
    return body
        .replace(/<!--[\s\S]*?-->|<note\b[^>]*>[\s\S]*?<\/note>/g, '')
        .split(/<pb\b[^>]*\bed\s*=\s*(?:"V"|'V')[^>]*>/)
        .map(page => vriWords(unescape(page.replace(/<\/?(?:seg|hi)\b[^>]*>|<pb\b[^>]*>/g, '').replace(/<[^>]*>/g, ' '))));
}

// Index starting words once for the entire corpus. A lemma may match any sequence of
// whole words whose joined letters agree, provided the sequence stays on one page.
export function vriFrequency(pages) {
    const words = [], positions = new Map(), counts = new Map();
    for (const page of pages) {
        for (const word of page) {
            if (!positions.has(word)) positions.set(word, []);
            positions.get(word).push(words.length);
            words.push(word);
        }
        words.push(''); // page boundary
    }
    return lemma => {
        const key = vriWords(lemma).join('');
        if (!key) return undefined;
        if (!counts.has(key)) {
            let count = 0;
            count += positions.get(key)?.length || 0;
            for (let size = 1; size < key.length; size++) {
                for (const start of positions.get(key.slice(0, size)) || []) {
                    let used = size;
                    for (let i = start + 1; used < key.length && words[i] && key.startsWith(words[i], used); i++) {
                        used += words[i].length;
                    }
                    if (used === key.length) count++;
                }
            }
            counts.set(key, count);
        }
        return counts.get(key);
    };
}
