"use strict";

// A finger or a mouse: the class `touch-input` of <html> says the reader is using a finger, and the
// style sheets then make every control at least 44 px each way (WCAG 2.5.5, Apple HIG), keep the
// close buttons of the tabs shown and widen what is dragged. It is the only place that decides it.
//
// The device's primary pointer (the media feature `pointer: coarse`) is only the guess until the page
// is first used: a laptop with a touch screen may report a finger while a mouse is used (Jorge,
// 2026-12-11). From the first tap, click or move of the mouse on, the input actually used decides,
// as what-input tells it (MIT; exact version 5.2.12, the last that supports Chrome 51: 6.x needs
// Pointer Events and EventTarget subclasses). A pen counts as a finger; the keyboard changes nothing, so that typing
// on a phone's keyboard keeps the sizes of a finger. Nothing is kept in the browser: what-input's
// copy in the session storage is turned off (`data-whatpersist`, read on DOMContentLoaded).

import whatInput from 'what-input';

const root = document.documentElement;
root.setAttribute('data-whatpersist', 'false');

const setTouch = touch => root.classList.toggle('touch-input', !!touch);

const coarse = window.matchMedia ? window.matchMedia('(pointer: coarse)') : null;
setTouch(coarse && coarse.matches);

// a tap or a click ('input'), and also a mouse that only moves or scrolls ('intent'), so that the
// sizes of a mouse come before its first click
const follow = input => { if (input === 'touch' || input === 'mouse') setTouch(input === 'touch'); };
whatInput.registerOnChange(follow, 'input');
whatInput.registerOnChange(follow, 'intent');
