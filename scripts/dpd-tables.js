import { t, uiLanguage, SOURCE_LANGUAGE } from './i18n.js';
import { append, empty, qsa } from './dom.js';

// DPD uses the same notation in its inflection tables, tooltips and grammatical analyses.
const grammarKeys = new Map([
    ['masc', 'grammar.masculine'], ['fem', 'grammar.feminine'], ['nt', 'grammar.neuter'],
    ['sg', 'grammar.singular'], ['pl', 'grammar.plural'], ['dual', 'grammar.dual'],
    ['nom', 'grammar.nominative'], ['acc', 'grammar.accusative'], ['instr', 'grammar.instrumental'],
    ['dat', 'grammar.dative'], ['abl', 'grammar.ablative'], ['gen', 'grammar.genitive'],
    ['loc', 'grammar.locative'], ['voc', 'grammar.vocative'], ['reflexive', 'grammar.reflexive'],
    ['reflx', 'grammar.reflexive-short'],
    ['1st', 'grammar.first-person'], ['2nd', 'grammar.second-person'], ['3rd', 'grammar.third-person'],
    ['pr', 'grammar.present'], ['aor', 'grammar.aorist'], ['fut', 'grammar.future'],
    ['imp', 'grammar.imperative'], ['opt', 'grammar.optative'], ['imperf', 'grammar.imperfect'],
    ['cond', 'grammar.conditional'], ['perf', 'grammar.perfect'],
    ['adj', 'grammar.adjective'], ['adv', 'grammar.adverb'],
    ['noun', 'grammar.noun'], ['verb', 'grammar.verb'], ['pron', 'grammar.pronoun'], ['prep', 'grammar.preposition'],
    ['pp', 'grammar.past-participle'], ['prp', 'grammar.present-participle'], ['ptp', 'grammar.potential-participle'],
    ['abs', 'grammar.absolutive'], ['ger', 'grammar.gerund'], ['inf', 'grammar.infinitive'], ['ind', 'grammar.indeclinable'],
    ['card', 'grammar.cardinal'], ['ordin', 'grammar.ordinal'], ['comp', 'card.compound'], ['sandhi', 'grammar.sandhi'],
    ['prefix', 'grammar.prefix'], ['suffix', 'grammar.suffix'], ['idiom', 'grammar.idiom'], ['root', 'dpd.button-root'],
    ['cs', 'grammar.conjugation-sign'], ['ve', 'grammar.verb-ending'], ['letter', 'grammar.letter'],
    ['neg', 'grammar.negative'], ['neg x2', 'grammar.double-negative'], ['caus', 'grammar.causative'],
    ['pass', 'grammar.passive'], ['deno', 'grammar.denominative'], ['desid', 'grammar.desiderative'],
    ['impers', 'grammar.impersonal'], ['intens', 'grammar.intensive'], ['trans', 'grammar.transitive'],
    ['intrans', 'grammar.intransitive'], ['ditrans', 'grammar.ditransitive'],
]);

// The terms of DPD's grammatical analyses (the Grammar row: "masc, abstr, from bhikkhati", "abs of
// caus of anu saṃ √su", "x gen pl of dvi", "mano group") that grammarKeys does not have, with
// DPD's meanings (its abbreviations: act is an action noun, x no gender, app an active past
// participle). Kept apart from grammarKeys: they are read only as terms of such an analysis.
const analysisKeys = new Map([
    ['abstr', 'grammar.abstract-noun'], ['act', 'grammar.action-noun'], ['agent', 'grammar.agent-noun'],
    ['comp vb', 'grammar.compound-verb'], ['irreg', 'grammar.irregular'], ['form', 'grammar.form'],
    ['conjugation', 'grammar.conjugation'], ['interr', 'grammar.interrogative'],
    ['compar', 'grammar.comparative'], ['superl', 'grammar.superlative'], ['dimin', 'grammar.diminutive'],
    ['abbrev', 'grammar.abbreviation'], ['excl', 'grammar.exclamation'], ['onom', 'grammar.onomatopoeia'],
    ['x', 'grammar.no-gender'], ['patr', 'grammar.patronymic'], ['matr', 'grammar.matronymic'],
    ['emph', 'grammar.emphatic'], ['derog', 'grammar.derogatory'], ['app', 'grammar.active-past-participle'],
    ['base', 'grammar.base'], ['dial', 'grammar.dialect'], ['east', 'grammar.eastern'], ['conj', 'grammar.conjunction'],
    ['&', 'grammar.and'], ['and', 'grammar.and'],
]);
const termKey = term => grammarKeys.get(term) || analysisKeys.get(term);

// the terms of an analysis ("nom & acc sg", "comp vb"), translated, the longest known term first
// (up to three words: "neg x2", "comp vb"); null when one of its words is not a term
function analysisTerms(text) {
    const words = text.split(' '), out = [];
    for (let i = 0; i < words.length;) {
        let n = Math.min(3, words.length - i);
        while (n && !termKey(words.slice(i, i + n).join(' '))) n--;
        if (!n) return null;
        out.push(t(termKey(words.slice(i, i + n).join(' '))));
        i += n;
    }
    return out.length ? out.join(' ') : null;
}

// DPD's notation in the interface language; paliWord: how the Pāḷi words it names are written (the
// grammar card: in the reader's script). What it cannot read stays as DPD writes it.
export function grammarNotation(value, paliWord) {
    if (typeof paliWord != 'function') paliWord = word => word;   // also as map's callback (an index)
    if (!value || uiLanguage === SOURCE_LANGUAGE) return value;
    if (value === 'in comps') return t('grammar.in-compounds');
    const key = grammarKeys.get(value);
    if (key) return t(key);
    if (/,/.test(value)) return value.split(/,\s*/).map(part => grammarNotation(part, paliWord)).join(', ');
    // the word it comes from ("from na kaṅkhati"), the group it is declined in ("mano group")
    const source = /^from (.+)$/.exec(value);
    if (source) return t('grammar.from-word', { word: paliWord(source[1]) });
    const group = /^(\S+) group$/.exec(value);
    if (group) return t('grammar.word-group', { word: paliWord(group[1]) });
    // "ind + pron": each side
    if (value.includes(' + ')) {
        const sides = value.split(' + ').map(analysisTerms);
        return sides.every(Boolean) ? sides.join(' + ') : value;
    }
    // "analysis of word", and "analysis of analysis of word" (abs of caus of ā √chad)
    const of = / of(?: |$)/.exec(value);
    if (of) {
        const analysis = analysisTerms(value.slice(0, of.index));
        if (analysis) {
            const rest = value.slice(of.index + of[0].length);
            if (!rest) return t('grammar.of', { analysis });
            const inner = / of(?: |$)/.exec(rest);
            const word = inner && analysisTerms(rest.slice(0, inner.index)) ? grammarNotation(rest, paliWord) : paliWord(rest);
            return t('grammar.of-word', { analysis, word });
        }
    }
    return analysisTerms(value) || value;
}

// the name of an inflection pattern ("ati pr", "a masc pl", "i aor isuṃ", "a2 card", "eti pr 2"):
// its first word, the ending or the word declined alike, is Pāḷi (paliWord, with the number DPD
// gives some patterns); the next words are DPD's terms, translated, a number as it is and any
// other word Pāḷi too (the ending of a variant: isuṃ)
export function inflectionPattern(value, paliWord) {
    if (typeof paliWord != 'function') paliWord = word => word;
    if (!value) return value;
    const words = value.split(' '), first = /^(.*?)(\d*)$/.exec(words[0]);
    const pali = paliWord(first[1]) + first[2];
    const rest = words.slice(1).map(word => /^\d+$/.test(word) ? word
        : termKey(word) ? (uiLanguage === SOURCE_LANGUAGE ? word : t(termKey(word))) : paliWord(word));
    return [pali].concat(rest).join(' ');
}

// the notes in round brackets of a root's base ("√gam + a > gama > gaccha (irreg)"; "(caus, pass)")
export function baseNotes(value) {
    return String(value || '').replace(/\(([^)]*)\)/g, (all, note) => `(${grammarNotation(note)})`);
}

export function grammarCase(value) {
    if (!value || uiLanguage === SOURCE_LANGUAGE) return value;
    return value.replace(/\+([a-z]+)|\bor\b/g, (part, code) => code ? `+${grammarNotation(code)}` : t('grammar.or'));
}

const rootHeadings = new Map([
    ['Pāḷi Root:', 'dpd.field-pali-root'], ['Sanskrit Root:', 'card.sanskrit-root'],
    ['Base:', 'dpd.field-base'], ['Bases:', 'dpd.field-bases'], ['Notes:', 'card.notes'],
    ['Root in Compounds:', 'dpd.field-root-in-compounds'], ['nouns', 'dpd.root-nouns'],
    ['verbs', 'dpd.root-verbs'], ['participles', 'dpd.root-participles'],
    ['adjectives', 'dpd.root-adjectives'], ['adverbs', 'dpd.root-adverbs'],
    ['Dhātupātha:', 'dpd.field-dhatupatha'], ['Dhātumañjūsa:', 'dpd.field-dhatumanjusa'],
]);

const frequencyTooltips = new Map([
    ['CST', 'apparatus.witness.be'], ['BJT', 'apparatus.witness.ce'], ['SYA', 'apparatus.witness.se'],
    ['MST', 'apparatus.witness.ms'], ['M', 'tab.collection-m'], ['A', 'tab.collection-a'], ['Ṭ', 'tab.collection-t'],
]);

const inflectionHeadings = {
    'declension (like': 'dpd.declension-pattern',
    'conjugation (like': 'dpd.conjugation-pattern',
    'declension (irregular)': 'dpd.declension-irregular',
    'conjugation (irregular)': 'dpd.conjugation-irregular',
};

function localizeInflectionHeading(heading) {
    const pattern = /^(.*?) is .*? (declension \(like|conjugation \(like|declension \(irregular\)|conjugation \(irregular\))/.exec(heading.textContent);
    const words = qsa('b', heading);
    if (!pattern || words.length < 2) return;
    // Placeholder markers let a translation move each of the original bold Pāli expressions.
    const message = t(inflectionHeadings[pattern[2]], { word: '\u0001', form: '\u0002', example: '\u0003' });
    append(empty(heading), message.split(/([\u0001-\u0003])/).map(part => words[part.charCodeAt(0) - 1] || part));
}

export function localizeDpdTables(root) {
    if (uiLanguage === SOURCE_LANGUAGE) return;
    qsa('.inflection th', root).forEach(cell => { cell.textContent = grammarNotation(cell.textContent); });
    qsa('.inflection td[title]', root).forEach(cell => { cell.title = grammarNotation(cell.title); });
    qsa('p.heading', root).filter(heading => heading.nextElementSibling?.matches('table.inflection'))
        .forEach(localizeInflectionHeading);
    qsa('.root_info th, .root_matrix th', root).forEach(cell => {
        const key = rootHeadings.get(cell.textContent.trim());
        if (key) cell.textContent = t(key);
    });
    qsa('.freq th[title]', root).forEach(cell => {
        const key = frequencyTooltips.get(cell.textContent.trim());
        if (key) cell.title = t(key);
    });
}
