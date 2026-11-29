"use strict";

// "Report a problem": the button at the foot of the apparatus popup and of the grammar card opens
// this dialog, where the reader writes the problem (name and email optional) about the word the
// popup was showing. Where the word is (text, line, paragraph, link, apparatus notes) goes with
// the report without being typed, and the dialog shows it. Sent to POST /report (server/report):
// kept on the server and, when it is set up, mailed to the editors. When the server has the keys of
// Cloudflare Turnstile (GET /report/config), the dialog shows its "verify you are human" box and the
// report carries its token.

import { t, uiLanguage, serverMessage } from './i18n.js';
import { appSettings } from './settings.js';
import { LinkHandler } from './note-tag.js';
import { cleanWord, toRoman } from './dpd-word.js';
import { create, empty, qs } from './dom.js';

// the button at the foot of a popup
export const reportButton = () => create('button', { class: 'rp-open', type: 'button' }, t('report.button'));
// the foot of both popups: "Report a problem" on the right and, when they show DPD's record, its credit on the left
export const popupFoot = withDpd => create('div', { class: 'gc-foot' }, withDpd ? dpdCredit() : [], reportButton());
export const dpdCredit = () => create('a', { class: 'gc-credit', href: 'https://www.dpdict.net', target: '_blank', rel: 'noopener' }, t('card.powered-by'));

// the site key of the human check, asked once per visit ('' when the server has none)
let configAsked = null;
const turnstileKey = () => configAsked || (configAsked = fetch('/report/config')
    .then(resp => resp.ok ? resp.json() : {}).then(config => config.turnstile || '').catch(() => ''));

// Cloudflare's script, loaded the first time the box is needed
let turnstileLoaded = null;
const loadTurnstile = () => turnstileLoaded || (turnstileLoaded = new Promise((resolve, reject) => {
    const script = create('script', { src: 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit', async: '' });
    script.onload = () => resolve(window.turnstile);
    script.onerror = () => { turnstileLoaded = null; reject(new Error('turnstile')); };
    document.head.appendChild(script);
}));

// where the word is, as the report carries it; notes: the apparatus entries of the word, if any
function placeOf(word, entries) {
    const text = word.closest('[file-id]'), line = word.closest('[line-ind]');
    const file = (text && text.getAttribute('file-id')) || '', lineInd = +(line && line.getAttribute('line-ind')) || 0;
    const script = appSettings.get('paliScript');
    const shown = word.textContent.trim();
    const paraEl = line && Array.prototype.filter.call(line.children, c => c.matches('.hangnum, .titnum'))[0];
    return {
        word: shown,
        roman: cleanWord(toRoman(cleanWord(shown))),   // as the grammar card looks it up
        file,
        line: lineInd,
        para: (paraEl ? paraEl.textContent : '').replace(/\.$/, ''),
        link: file ? LinkHandler.createLink(file, lineInd, script) : location.href,
        notes: (entries || []).flatMap(([, text, , readings, , , details]) => [
            text,
            ...readings.flatMap(([witness, , , , note]) => note ? [`${witness} ${note}`] : []),
            ...(details?.notes || []).map(([witnesses, note]) => `${witnesses.join(' ')} ${note}`),
        ]).filter(Boolean),
        script,
        language: uiLanguage,
    };
}

class ReportDialog {
    open(word, entries) {
        const context = placeOf(word, entries);
        const dialog = qs('#report-dialog');
        dialogPolyfill.registerDialog(dialog);
        const field = (key, input) => create('label', { class: 'rp-field' }, create('span', {}, t(key)), input);
        const name = create('input', { type: 'text', maxlength: 100, autocomplete: 'name' });
        const email = create('input', { type: 'email', maxlength: 200, autocomplete: 'email' });
        const message = create('textarea', { rows: 6, maxlength: 5000 });
        // hidden from people: only a robot fills it in, and the server drops its report
        const trap = create('input', { type: 'text', class: 'rp-trap', tabindex: -1, autocomplete: 'off', 'aria-hidden': 'true' });
        const status = create('div', { class: 'rp-status', role: 'status', 'aria-live': 'polite' });
        const send = create('button', { type: 'button', class: 'rp-send' }, t('report.send'));
        // the human check: Cloudflare's box, when the server has its keys
        const check = create('div', { class: 'rp-check' });
        let token = '', widget = null, needsCheck = false;
        turnstileKey().then(sitekey => {
            if (!sitekey) return;
            needsCheck = true;
            return loadTurnstile().then(turnstile => {
                widget = turnstile.render(check, {
                    sitekey, language: uiLanguage, theme: 'light',
                    callback: value => { token = value; },
                    'expired-callback': () => { token = ''; },
                    'error-callback': () => { token = ''; },
                });
            });
        }).catch(() => { status.textContent = t('report.check-unavailable'); });
        const about = create('div', { class: 'rp-about' },
            create('span', {}, t('report.about')), ' ', create('b', {}, context.word), ' · ',
            create('a', { target: '_blank', href: context.link },
                context.file ? t('report.place', { file: context.file, line: String(context.line) }) : context.link));
        const closeButton = text => {
            const button = create('button', { type: 'button' }, text);
            button.addEventListener('click', () => dialog.close());
            return button;
        };
        const form = create('div', { class: 'rp-form' },
            create('h2', { class: 'rp-title', id: 'report-title' }, t('report.title')),
            about,
            field('report.message', message),
            field('report.name', name),
            field('report.email', email),
            trap,
            check,
            create('div', { class: 'rp-note' }, t('report.private')),
            status,
            create('div', { class: 'rp-buttons' }, closeButton(t('report.cancel')), send),
        );
        send.addEventListener('click', async () => {
            if (!message.value.trim()) { status.textContent = t('server.report-message-missing'); message.focus(); return; }
            if (needsCheck && !token) { status.textContent = t('report.check-first'); return; }
            send.disabled = true;
            status.textContent = t('report.sending');
            const report = { name: name.value, email: email.value, message: message.value, website: trap.value, turnstile: token, context };
            try {
                const resp = await fetch('/report', { method: 'POST', headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify(report) });
                const answer = await resp.json().catch(() => null);
                if (!resp.ok) throw { answer, status: resp.status };
                empty(form);
                form.appendChild(create('h2', { class: 'rp-title', id: 'report-title' }, t('report.title')));
                form.appendChild(create('div', { class: 'rp-sent', role: 'status' }, t('report.sent')));
                form.appendChild(create('div', { class: 'rp-buttons' }, closeButton(t('report.close'))));
            } catch (e) {
                status.textContent = serverMessage(e && e.answer, e && e.status);
                send.disabled = false;
                if (widget !== null) { window.turnstile.reset(widget); token = ''; }   // a token serves once
            }
        });
        empty(dialog).appendChild(form);
        dialog.showModal();
        message.focus();
    }
}

export const reportDialog = new ReportDialog();
