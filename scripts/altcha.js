"use strict";

// The human check of the report dialog: an ALTCHA challenge (altcha.org; the protocol of its
// libraries, not its widget, which needs Custom Elements, missing before Chrome 54). The server
// gives a challenge, GET /report/challenge: the SHA-256 of a salt followed by a secret number below
// maxNumber; this finds the number by trying them in turn and gives the solution, ready to send with
// the report: base64 of {algorithm, challenge, number, salt, signature}. Hashed by the browser
// (crypto.subtle, in secure contexts: https and localhost), a batch at a time, so the page stays
// responsive.

const BATCH = 500;

const hex = buffer => Array.prototype.map.call(new Uint8Array(buffer),
    byte => (byte < 16 ? '0' : '') + byte.toString(16)).join('');

// the number whose hash is the challenge, or -1 when none below maxNumber is
export async function findNumber({ algorithm, challenge, salt, maxNumber }) {
    const subtle = window.crypto && (window.crypto.subtle || window.crypto.webkitSubtle);
    if (!subtle) throw new Error('altcha: no crypto.subtle');
    const encoder = new TextEncoder();
    for (let start = 0; start <= maxNumber; start += BATCH) {
        const numbers = [];
        for (let n = start; n < start + BATCH && n <= maxNumber; n++) numbers.push(n);
        const hashes = await Promise.all(numbers.map(n => subtle.digest(algorithm, encoder.encode(salt + n))));
        for (let i = 0; i < hashes.length; i++) if (hex(hashes[i]) === challenge) return numbers[i];
    }
    return -1;
}

// asks the server for a challenge and solves it: the payload for the report's "altcha" field
export async function solveChallenge() {
    const resp = await fetch('/report/challenge', { cache: 'no-store' });
    if (!resp.ok) throw new Error(`altcha: challenge ${resp.status}`);
    const challenge = await resp.json();
    const number = await findNumber(challenge);
    if (number < 0) throw new Error('altcha: not solved');
    const { algorithm, salt, signature } = challenge;
    return btoa(JSON.stringify({ algorithm, challenge: challenge.challenge, number, salt, signature }));
}
