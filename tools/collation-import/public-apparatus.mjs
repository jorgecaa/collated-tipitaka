const cambodianWitness = /^Ke(?:-|$)/;
const cambodianCitation = /Kᵉ|\b(?:Ke|Kh|Cambodian)\b/;
const sigla = { Be: 'Bᵉ', Ce: 'Cᵉ', Ee: 'Eᵉ', Se: 'Sᵉ', Ms: 'Mᵉ' };

function publicNote(number, readings) {
    const variants = readings.map(([witness, reading, silence]) => {
        const [base, variant] = witness.split('-');
        const label = sigla[base] || base;
        return `${label}${variant ? ` ᵛ·ˡ·${variant.slice(2)}` : ''} ${reading || silence}`;
    });
    return `${number} ${variants.join('; ')}`;
}

// The printed note can quote Kᵉ even when it also includes other witnesses. Rebuild such
// notes from the public readings, leaving the original apparatus files intact for restoration.
export function publicApparatus(apparatus) {
    const lines = {};
    for (const [line, entries] of Object.entries(apparatus)) {
        const publicEntries = [];
        for (const entry of entries) {
            const [word, length, number, text, lemma, readings, pages, facs, details] = entry;
            const publicReadings = readings.filter(([witness]) => !cambodianWitness.test(witness));
            const quotesCambodian = publicReadings.length !== readings.length || cambodianCitation.test(text);
            if (quotesCambodian && !publicReadings.length) continue;
            const publicFacs = Object.fromEntries(Object.entries(facs || {})
                .filter(([witness]) => !cambodianWitness.test(witness)));
            const concord = (details?.concord || []).filter(witness => !cambodianWitness.test(witness));
            const unavailable = (details?.unavailable || []).filter(witness => !cambodianWitness.test(witness));
            const unknown = (details?.unknown || [])
                .filter(([wit]) => !cambodianWitness.test(wit))
                .map(([wit, cause, like]) => !like || cambodianWitness.test(like) ? [wit, cause] : [wit, cause, like]);
            const spelling = Object.fromEntries(Object.entries(details?.spelling || {})
                .filter(([wit]) => !cambodianWitness.test(wit)));
            const pageText = Object.fromEntries(Object.entries(details?.pageText || {})
                .filter(([wit]) => !cambodianWitness.test(wit)));
            const unreliable = (details?.unreliable || []).filter(wit => !cambodianWitness.test(wit));
            const inFull = (details?.inFull || []).filter(wit => !cambodianWitness.test(wit));
            const concordFreq = Object.fromEntries(concord.filter(wit => details.concordFreq?.[wit] != null)
                .map(wit => [wit, details.concordFreq[wit]]));
            const notes = (details?.notes || []).map(([witnesses, note]) =>
                [witnesses.filter(witness => !cambodianWitness.test(witness)), note])
                .filter(([witnesses, note]) => witnesses.length && !cambodianCitation.test(note));
            if (number === null && !notes.length) continue;
            const publicEntry = [word, length, number, quotesCambodian ? publicNote(number, publicReadings) : text,
                lemma, publicReadings, pages, publicFacs];
            if (details?.baseFreq != null || concord.length || unknown.length || unavailable.length || notes.length
                || unreliable.length || inFull.length) {
                publicEntry.push({ ...(details.baseFreq != null && { baseFreq: details.baseFreq }),
                    ...(concord.length && { concord }),
                    ...(unavailable.length && { unavailable }),
                    ...(unknown.length && { unknown }),
                    ...(Object.keys(spelling).length && { spelling }),
                    ...(Object.keys(pageText).length && { pageText }),
                    ...(unreliable.length && { unreliable }),
                    ...(inFull.length && { inFull }),
                    ...(Object.keys(concordFreq).length && { concordFreq }),
                    ...(notes.length && { notes }) });
            }
            publicEntries.push(publicEntry);
        }
        if (publicEntries.length) lines[line] = publicEntries;
    }
    return lines;
}
