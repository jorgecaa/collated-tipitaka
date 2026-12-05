"use strict";

// What every popup (the apparatus popup, the grammar card, the scanned page of an edition) shares:
// it is moved by dragging its bar with the mouse, resized from its bottom right corner (the
// browser's own grip, CSS resize), and it has a red pin and a close button. Pinned, a popup closes
// only with its close button: no leaving it, Escape, tap elsewhere, scroll or other word takes it
// away or changes what it shows.

import { t } from './i18n.js';
import { scanButton } from './scan-viewer.js';
import { create, fromHtml, on, prepend, qsa } from './dom.js';

const MARGIN = 8;
const GRIP = 18;   // px: the corner where the browser's resize grip is

// the pin and close buttons; pinned: whether the pin starts pressed
export function popupButtons(pinned) {
    const label = t('popup.pin');
    const pin = create('button', { type: 'button', class: 'button pf-pin', title: label, 'aria-label': label },
        fromHtml('<i class="icon icon-pin" aria-hidden="true"></i>'));
    const close = scanButton('icon-x', 'scan.close');
    close.classList.add('pf-close');
    return [setPinButton(pin, pinned), close];
}

// the grip in the middle of the bar that drags a popup, so that it is seen it can be moved
export function dragGrip() {
    return fromHtml('<i class="icon icon-grip-horizontal pf-grip" aria-hidden="true"></i>');
}

// a part that drags its popup: the grip, and its tooltip when the mouse is on it
export function markDragHandle(handle) {
    handle.setAttribute('title', t('popup.drag'));
    return prepend(handle, dragGrip());
}

// the bar at the top of the apparatus popup and of the grammar card: it drags them, with the buttons
export function popupBar(pinned) {
    return markDragHandle(create('div', { class: 'pf-bar' }, popupButtons(pinned)));
}

// the pin of root shown pressed or not, as its popup is pinned or not
export function setPinned(root, pinned) {
    qsa('.pf-pin', root).forEach(b => setPinButton(b, pinned));
}

function setPinButton(button, pinned) {
    button.setAttribute('aria-pressed', String(!!pinned));
    button.classList.toggle('pf-pinned', !!pinned);
    return button;
}

const setBusy = busy => document.body.classList.toggle('pf-busy', busy);
const px = n => `${n}px`;

// root: the popup (an element); handle: selector of its part that drags it, inside root;
// right(): the right edge of the room it may be moved in;
// onPin(pinned), onClose(): its buttons; onEnd(): after a drag or a resize; onResize(): after a resize
export function makePopupFrame(root, { handle, right, onPin, onClose, onEnd = () => {}, onResize = () => {} }) {
    root.classList.add('pf-frame');
    on(root, 'click', '.pf-pin', (e, button) => {
        const pinned = !button.classList.contains('pf-pinned');
        setPinned(root, pinned);
        onPin(pinned);
    });
    on(root, 'click', '.pf-close', () => onClose());

    // dragging the bar: the popup stays inside the free part of the window
    on(root, 'mousedown', handle, e => {
        if (e.button !== 0 || e.target.closest('button, a, input, select, textarea')) return;
        e.preventDefault();
        const r = root.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
        root.classList.add('pf-moved');
        setBusy(true);
        const move = ev => {
            const w = root.offsetWidth, h = root.offsetHeight;
            root.style.left = px(Math.max(0, Math.min(ev.clientX - dx, right() - w)));
            root.style.top = px(Math.max(0, Math.min(ev.clientY - dy, window.innerHeight - h)));
        };
        const up = () => {
            document.removeEventListener('mousemove', move);
            document.removeEventListener('mouseup', up);
            setBusy(false);
            onEnd();
        };
        document.addEventListener('mousemove', move);
        document.addEventListener('mouseup', up);
    });

    // the corner grip: the popup may grow up to the edges of the free part of the window
    root.addEventListener('mousedown', e => {
        const el = root, r = el.getBoundingClientRect();
        if (e.button !== 0 || e.target !== el || e.clientX < r.right - GRIP || e.clientY < r.bottom - GRIP) return;
        const w = el.offsetWidth, h = el.offsetHeight, style = getComputedStyle(el);
        // its present size first, so that the wider limit does not make it grow before the drag;
        // the limits are those of its width and height (without padding and border, unless border-box)
        const width = parseFloat(style.width), height = parseFloat(style.height);
        Object.assign(el.style, {
            width: px(width), height: px(height),
            maxWidth: px(Math.max(width, right() - r.left - MARGIN - (w - width))),
            maxHeight: px(Math.max(height, window.innerHeight - r.top - MARGIN - (h - height))),
        });
        setBusy(true);
        const up = () => {
            document.removeEventListener('mouseup', up);
            setBusy(false);
            if (el.offsetWidth != w || el.offsetHeight != h) {
                el.classList.add('pf-sized');
                onResize();
            }
            onEnd();
        };
        document.addEventListener('mouseup', up);
    });
}

// The pointer counts as still on a popup within NEAR px around it: a pointer that overshoots its
// edge a little (on its way to the resize grip in the corner, which is at the very edge) does not
// close it. Checked when a popup is about to close after the pointer left it; the pointer's place
// is kept from its last move.
const NEAR = 12;
let pointerX = -1, pointerY = -1;
document.addEventListener('mousemove', e => { pointerX = e.clientX; pointerY = e.clientY; }, { passive: true, capture: true });
export function pointerNear(root) {
    const r = root.getBoundingClientRect();
    if (!r.width && !r.height) return false;   // hidden
    return pointerX >= r.left - NEAR && pointerX <= r.right + NEAR && pointerY >= r.top - NEAR && pointerY <= r.bottom + NEAR;
}

// a drag or a resize is going on: no popup closes meanwhile
export const frameBusy = () => document.body.classList.contains('pf-busy');

// placed anew by its code for new content: its own size and place again
export function resetFrame(root) {
    root.classList.remove('pf-moved', 'pf-sized');
    Object.assign(root.style, { width: '', height: '', maxWidth: '', maxHeight: '' });
}

// moved or resized by the reader: its code leaves its place and size alone
export const frameKept = root => root.classList.contains('pf-moved') || root.classList.contains('pf-sized');
