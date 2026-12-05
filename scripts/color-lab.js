// TEMPORARY, for the dark-mode branch only: two sliders to try, live, the black and the white of
// the dark theme. Opened with ?colors in the address. One slider sets the background (--paper,
// and the text on the light grey buttons, --accent-text, which is the same colour), the other the
// text (--ink); both are neutral greys, from 0 (black) to 255 (white); a third adds blue to the
// background, 0 to 64 on its blue channel (0: a neutral grey). Nothing is kept: a reload
// shows common-styles.css again; the panel shows each value to copy by hand. The labels are the
// names of the CSS variables, not interface text. Remove this file, styles/color-lab.css and its
// import in index.js before the branch is merged.
import '../styles/color-lab.css';
import { create, append } from './dom.js';

const style = create('style', { id: 'color-lab-style' });
document.head.appendChild(style);

const two = n => ('0' + Math.min(255, n).toString(16)).slice(-2);
const hex = (n, blue = 0) => '#' + two(n) + two(n) + two(n + blue);
const level = color => { // the grey level of a computed colour: the mean of its channels
    const probe = create('i', { style: `color: ${color}` });
    document.body.appendChild(probe);
    const rgb = (getComputedStyle(probe).color.match(/\d+/g) || [0, 0, 0]).slice(0, 3).map(Number);
    probe.parentNode.removeChild(probe);
    return Math.round((rgb[0] + rgb[1] + rgb[2]) / 3);
};
const channel = n => { const x = Math.min(255, n) / 255; return x <= 0.03928 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); };
const luminance = (n, blue = 0) => 0.2126 * channel(n) + 0.7152 * channel(n) + 0.0722 * channel(n + blue);
const contrast = (a, b) => { const [x, y] = [a, b].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

function slider(name, max = 255) {
    const input = create('input', { type: 'range', min: 0, max, step: 1 });
    const value = create('span', { class: 'cl-value' });
    const row = create('label', { class: 'cl-row' }, create('span', { class: 'cl-name' }, name), input, value);
    return { input, value, row };
}

// the values of common-styles.css, read with the dark theme on
const root = document.documentElement, shown = root.getAttribute('data-theme');
root.setAttribute('data-theme', 'dark');
const css = getComputedStyle(root);
const start = { paper: level(css.getPropertyValue('--paper').trim()), ink: level(css.getPropertyValue('--ink').trim()) };
// the blue the background has above its red (0 for a neutral grey)
const probe = create('i', { style: `color: ${css.getPropertyValue('--paper').trim()}` });
document.body.appendChild(probe);
const paperRgb = (getComputedStyle(probe).color.match(/\d+/g) || [0, 0, 0]).map(Number);
probe.parentNode.removeChild(probe);
start.blue = Math.max(0, Math.min(64, paperRgb[2] - paperRgb[0]));
if (start.blue) start.paper = paperRgb[0];
root.setAttribute('data-theme', shown);

const paper = slider('--paper'), blue = slider('blue', 64), ink = slider('--ink');
const ratio = create('div', { class: 'cl-ratio' });
const panel = create('div', { id: 'color-lab' });
append(panel, paper.row, blue.row, ink.row, ratio);
document.body.appendChild(panel);
paper.input.value = start.paper;
blue.input.value = start.blue;
ink.input.value = start.ink;

function update() {
    const p = Number(paper.input.value), b = Number(blue.input.value), i = Number(ink.input.value);
    const ground = hex(p, b);
    paper.value.textContent = ground;
    blue.value.textContent = '+' + b;
    ink.value.textContent = hex(i);
    const r = contrast(luminance(p, b), luminance(i));
    // WCAG 1.4.6 (AAA) asks for at least 7:1 for text, 1.4.3 (AA) for 4.5:1
    const grade = r >= 7 ? 'AAA' : r >= 4.5 ? 'AA' : 'below AA';
    ratio.textContent = `${r.toFixed(2)}:1 ${grade}`; // two decimals: 6.96 is not 7, and WCAG does not round
    ratio.classList.toggle('low', r < 4.5);
    ratio.classList.toggle('aaa', r >= 7);
    style.textContent = `:root[data-theme="dark"] { --paper: ${ground}; --accent-text: ${ground}; --ink: ${hex(i)}; }`;
}
let notifyTimer = 0;
function moved() {
    update();
    // the dictionary panel's 'auto' theme reads the reader's colours again
    clearTimeout(notifyTimer);
    notifyTimer = setTimeout(() => document.dispatchEvent(new CustomEvent('themechange', { detail: { theme: 'dark' } })), 150);
}
paper.input.addEventListener('input', moved);
ink.input.addEventListener('input', moved);
blue.input.addEventListener('input', moved);
update();
