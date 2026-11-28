"use strict";

// The few DOM helpers the reader's modules share, in place of jQuery: what the browser has no
// single call for (delegated events, showing an element hidden by a style sheet, the sliding and
// fading animations, HTML with self-closing tags). Everything else uses the DOM directly.
// The reader still runs on Chrome 51 (Android 7), and the build only adds polyfills for the
// JavaScript built-ins, not for the DOM: Element.append/prepend/before/after/replaceWith
// (Chrome 54), Node.isConnected (54), the `once` option of addEventListener (55),
// scrollIntoView options (61), Element.toggleAttribute (69) and Animation.finished (84) are
// not used; the helpers below cover what they would do.

// the first element matching selector inside root, and all of them as an array
export const qs = (selector, root = document) => root.querySelector(selector);
export const qsa = (selector, root = document) => Array.prototype.slice.call(root.querySelectorAll(selector));

// "<i class=x/>" → "<i class=x></i>": HTML has no self-closing tags but the void ones, and the
// texts, the help pages and the code write them so; jQuery 3.4 expanded them (its htmlPrefilter)
const selfClosing = /<(?!area|br|col|embed|hr|img|input|link|meta|param)(([a-z][^\/\0>\x20\t\r\n\f]*)[^>]*)\/>/gi;
export const expandSelfClosing = html => String(html).replace(selfClosing, '<$1></$2>');

// the nodes of an HTML string, in a fragment
export function fragment(html) {
    const template = document.createElement('template');
    template.innerHTML = expandSelfClosing(html);
    return template.content;
}
// the first element of an HTML string ("<div class='x'></div>")
export const fromHtml = html => fragment(html).firstElementChild;
// replaces the content of el with an HTML string
export function setHtml(el, html) {
    el.innerHTML = expandSelfClosing(html);
    return el;
}

// a new element: tag, its attributes (class, and any other; false/null/undefined left out),
// and its children (see append)
export function create(tag, attrs = {}, ...children) {
    const el = document.createElement(tag);
    Object.keys(attrs).forEach(name => {
        const value = attrs[name];
        if (value === false || value === null || value === undefined) return;
        el.setAttribute(name === 'className' ? 'class' : name, value === true ? '' : String(value));
    });
    append(el, ...children);
    return el;
}

// appends to parent: nodes, strings (as text), arrays of them; null/undefined/false skipped
export function append(parent, ...children) {
    children.forEach(child => {
        if (child === null || child === undefined || child === false) return;
        if (Array.isArray(child)) append(parent, ...child);
        else parent.appendChild(child instanceof Node ? child : document.createTextNode(String(child)));
    });
    return parent;
}
export function prepend(parent, ...children) {
    const frag = append(document.createDocumentFragment(), ...children);
    parent.insertBefore(frag, parent.firstChild);
    return parent;
}
export const insertBefore = (node, ref) => ref.parentNode.insertBefore(node, ref);
export const insertAfter = (node, ref) => ref.parentNode.insertBefore(node, ref.nextSibling);
// removes all the children of el
export function empty(el) {
    el.textContent = '';
    return el;
}
export const remove = el => { if (el && el.parentNode) el.parentNode.removeChild(el); };

// a delegated listener: handler(event, matched) for events inside root whose target is in an
// element matching selector (the closest one, still inside root); returns the listener, for
// removeEventListener. jQuery's mouseenter/mouseleave delegation is done with mouseover/mouseout
// and the related target, as jQuery does.
export function on(root, type, selector, handler, options) {
    const hover = { mouseenter: 'mouseover', mouseleave: 'mouseout' }[type];
    const listener = e => {
        let el = e.target && e.target.nodeType === 1 ? e.target : e.target && e.target.parentElement;
        while (el && el !== root && !(el.matches && el.matches(selector))) el = el.parentElement;
        if (!el || el === root) return;
        if (hover && e.relatedTarget && (e.relatedTarget === el || el.contains(e.relatedTarget))) return;
        handler.call(el, e, el);
    };
    root.addEventListener(hover || type, listener, options);
    return listener;
}
// a listener called once (the `once` option is Chrome 55)
export function once(target, type, handler) {
    const listener = e => {
        target.removeEventListener(type, listener);
        handler(e);
    };
    target.addEventListener(type, listener);
    return listener;
}

// shown as jQuery's :visible: the element takes room on the page
export const isVisible = el => !!(el && (el.offsetWidth || el.offsetHeight || el.getClientRects().length));

// hidden and shown as jQuery's hide() and show(): show removes the inline display, and if a style
// sheet still hides the element gives it display (default block)
export function hide(el) {
    if (el) el.style.display = 'none';
    return el;
}
export function show(el, display = 'block') {
    if (!el) return el;
    el.style.display = '';
    if (getComputedStyle(el).display === 'none') el.style.display = display;
    return el;
}
export const toggle = (el, shown = !isVisible(el)) => (shown ? show(el) : hide(el));

// running animations by element, so that a new one (or stop) finishes the one going on
const running = new WeakMap();
// ends the animation of el at once, at its end state (jQuery's stop(true, true))
export function stop(el) {
    const animation = running.get(el);
    if (animation) animation.finish();
}
const SWING = 'cubic-bezier(0.37, 0, 0.63, 1)';   // close to jQuery's default easing

// the reader asked the system for less motion (prefers-reduced-motion): the slides, fades and
// scrolls below happen at once
const reduceMotion = () => !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);

// slides el open or closed along height (default) or width, as jQuery's slideDown/slideUp and
// animate({height|width: 'show'|'hide'|'toggle'}); shown: true, false or undefined (toggle);
// done() after it ends. Without the Web Animations API it is shown or hidden at once.
export function slide(el, shown, { dimension = 'height', duration = 200, done } = {}) {
    if (!el) return;
    stop(el);
    if (shown === undefined) shown = !isVisible(el);
    if (shown === isVisible(el) || !el.animate || !duration || reduceMotion()) {
        toggle(el, shown);
        if (done) done();
        return;
    }
    show(el);
    const size = `${dimension === 'width' ? el.offsetWidth : el.offsetHeight}px`;
    const padding = dimension === 'width' ? ['paddingLeft', 'paddingRight'] : ['paddingTop', 'paddingBottom'];
    const style = getComputedStyle(el);
    const full = { [dimension]: size, [padding[0]]: style[padding[0]], [padding[1]]: style[padding[1]] };
    const none = { [dimension]: '0px', [padding[0]]: '0px', [padding[1]]: '0px' };
    const overflow = el.style.overflow;
    el.style.overflow = 'hidden';
    const animation = el.animate(shown ? [none, full] : [full, none], { duration, easing: SWING });
    running.set(el, animation);
    animation.onfinish = animation.oncancel = () => {
        if (running.get(el) === animation) running.delete(el);
        el.style.overflow = overflow;
        if (!shown) hide(el);
        if (done) done();
    };
}

// fades el in or out (jQuery's fadeIn/fadeOut)
export function fade(el, shown, { duration = 400, done } = {}) {
    if (!el) return;
    stop(el);
    if (shown) show(el);
    if (!el.animate || !duration || reduceMotion()) {
        if (!shown) hide(el);
        if (done) done();
        return;
    }
    const animation = el.animate([{ opacity: shown ? 0 : 1 }, { opacity: shown ? 1 : 0 }], { duration, easing: SWING });
    running.set(el, animation);
    animation.onfinish = animation.oncancel = () => {
        if (running.get(el) === animation) running.delete(el);
        if (!shown) hide(el);
        if (done) done();
    };
}

// scrolls el (its scrollTop) to top in duration ms, as jQuery's animate({scrollTop}); a new
// scroll of the same element replaces the one going on
const scrolling = new WeakMap();
export function scrollTo(el, top, duration = 400, done) {
    if (reduceMotion()) duration = 0;
    const start = el.scrollTop, change = top - start, began = Date.now();
    const token = {};
    scrolling.set(el, token);
    const step = () => {
        if (scrolling.get(el) !== token) return;
        const p = duration ? Math.min(1, (Date.now() - began) / duration) : 1;
        el.scrollTop = start + change * (0.5 - Math.cos(p * Math.PI) / 2);
        if (p < 1) requestAnimationFrame(step);
        else {
            scrolling.delete(el);
            if (done) done();
        }
    };
    step();
}
export const stopScroll = el => scrolling.delete(el);

// the position of el relative to its offset parent's padding box, as jQuery's position()
export function position(el) {
    const parent = el.offsetParent || document.documentElement;
    const box = el.getBoundingClientRect(), parentBox = parent.getBoundingClientRect();
    const style = getComputedStyle(el), parentStyle = getComputedStyle(parent);
    return {
        top: box.top - parentBox.top - parseFloat(parentStyle.borderTopWidth) - parseFloat(style.marginTop),
        left: box.left - parentBox.left - parseFloat(parentStyle.borderLeftWidth) - parseFloat(style.marginLeft),
    };
}
// the position of el in the document, as jQuery's offset()
export function offset(el) {
    const box = el.getBoundingClientRect();
    return { top: box.top + window.pageYOffset, left: box.left + window.pageXOffset };
}

// a request answered as JSON, as $.getJSON: rejects on a network error or an HTTP error, with
// the response (status, and the parsed body when it is JSON) as err.status / err.body
export function getJSON(url, init) {
    return fetch(url, init).then(resp => {
        if (resp.ok) return resp.json();
        return resp.text().then(text => {
            const err = new Error(`${url}: HTTP ${resp.status}`);
            err.status = resp.status;
            try { err.body = JSON.parse(text); } catch (e) { err.body = null; }
            throw err;
        });
    });
}
// the same for a text answer
export function getText(url, init) {
    return fetch(url, init).then(resp => {
        if (resp.ok) return resp.text();
        const err = new Error(`${url}: HTTP ${resp.status}`);
        err.status = resp.status;
        throw err;
    });
}
