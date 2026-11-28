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

export function grammarNotation(value) {
    if (!value || uiLanguage === SOURCE_LANGUAGE) return value;
    if (value === 'in comps') return t('grammar.in-compounds');
    const key = grammarKeys.get(value);
    if (key) return t(key);
    if (value.includes(', ')) return value.split(', ').map(grammarNotation).join(', ');
    const relation = /^([a-z0-9 ]+) of(?: (.+))?$/.exec(value);
    if (relation && relation[1].split(' ').every(term => grammarKeys.has(term))) {
        return relation[2] ? t('grammar.of-word', { analysis: grammarNotation(relation[1]), word: relation[2] })
            : t('grammar.of', { analysis: grammarNotation(relation[1]) });
    }
    const terms = value.split(/\s+/);
    return terms.every(term => grammarKeys.has(term)) ? terms.map(term => t(grammarKeys.get(term))).join(' ') : value;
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
