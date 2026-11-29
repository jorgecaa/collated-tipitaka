"use strict";

// The option lists of the menus (.custom-radio, one .option active) as radio groups for the
// keyboard and for screen readers (WAI-ARIA Authoring Practices, Radio Group): only the chosen
// option is reached with Tab; the arrows move to the next or previous option and choose it
// (unless chooseOnMove is false),
// Home and End to the first and last; Space and Enter choose the option that has the focus. A
// choice is a click on the option, so the code that listens for clicks does the rest.

const optionsOf = group => Array.prototype.filter.call(group.children, el => el.classList.contains('option'));

// group: the .custom-radio element, named by the heading just before it, if any; chooseOnMove:
// false where the arrows should not choose (the language: a wrong arrow key press would change it),
// so that they only move the focus and Space or Enter chooses
export function radioGroup(group, { chooseOnMove = true } = {}) {
    group.setAttribute('role', 'radiogroup');
    const heading = group.previousElementSibling;
    if (heading && /^H\d$/.test(heading.tagName) && group.id) {
        heading.id = heading.id || `${group.id}-label`;
        group.setAttribute('aria-labelledby', heading.id);
    }
    syncRadios(group);
    group.addEventListener('click', () => setTimeout(() => syncRadios(group)));   // after the click's own handler
    group.addEventListener('keydown', e => {
        const options = optionsOf(group), i = options.indexOf(e.target);
        if (i < 0) return;
        const to = { ArrowDown: i + 1, ArrowRight: i + 1, ArrowUp: i - 1, ArrowLeft: i - 1, Home: 0, End: options.length - 1 }[e.key];
        if (to !== undefined) {
            const next = options[(to + options.length) % options.length];
            next.focus();
            if (chooseOnMove) next.click();
        } else if (e.key == ' ' || e.key == 'Enter') {
            e.target.click();
        } else return;
        e.preventDefault();
    });
}

// the roles, the checked state and the one option reached with Tab, as the classes say
export function syncRadios(group) {
    const options = optionsOf(group);
    const active = options.filter(o => o.classList.contains('active'))[0] || options[0];
    options.forEach(option => {
        option.setAttribute('role', 'radio');
        option.setAttribute('aria-checked', String(option === active && option.classList.contains('active')));
        option.setAttribute('tabindex', option === active ? '0' : '-1');
    });
}
