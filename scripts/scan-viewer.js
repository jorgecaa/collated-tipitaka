import { t } from './i18n.js';
import { append, create, insertBefore, on } from './dom.js';
import { anchorScrollTop } from './scan-anchor.js';

const ZOOM_LEVELS = [100, 125, 150, 200, 250, 300, 400];
const WHOLE_PAGE = [0, 0, 1, 1];
const DOUBLE_CLICK = { time: 500, distance: 25 };   // ms and px between the two clicks (or taps)
const CLICK_SLOP = 4;   // px the pointer may move between press and release for a click
const SCROLL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'PageUp', 'PageDown', 'Home', 'End', ' ']);

export function scanButton(icon, key) {
    const label = t(key);
    return create('button', { type: 'button', class: 'button', title: label, 'aria-label': label },
        create('i', { class: `icon ${icon}`, 'aria-hidden': 'true' }));
}

export class ScanViewer {
    // view: the element the page is shown in; the toolbar is put before it
    // invert: whether the toolbar has a button that inverts the colours of the page
    constructor(view, { fit, onInteract, onResize, invert = false }) {
        view.classList.add('scan-image-view');
        view.setAttribute('tabindex', '0');
        view.setAttribute('role', 'region');
        view.setAttribute('aria-label', t('scan.image'));
        this.view = view;
        this.fit = fit;
        this.onInteract = onInteract;
        this.onResize = onResize;
        this.zoom = 100;
        this.hand = true;
        this.contrast = false;
        this.inverted = false;
        this.anchor = null;
        this.moved = false;

        const toolbar = create('div', { class: 'scan-image-tools' });
        insertBefore(toolbar, view);
        const addButton = (icon, key, action, className) => {
            const button = append(toolbar, scanButton(icon, key)).lastChild;
            if (className) button.classList.add(className);
            button.addEventListener('click', () => {
                this.interact();
                action();
            });
            return button;
        };
        this.zoomOut = addButton('icon-zoom-out', 'scan.zoom-out', () => this.step(-1), 'scan-zoom-out');
        this.level = append(toolbar, create('output', { class: 'scan-image-level', 'aria-label': t('scan.zoom-level') })).lastChild;
        this.zoomIn = addButton('icon-zoom-in', 'scan.zoom-in', () => this.step(1), 'scan-zoom-in');
        this.handTool = addButton('icon-hand', 'scan.hand-tool', () => {
            this.hand = !this.hand;
            this.stopDrag();
            this.updateControls();
        });
        this.fitPage = addButton('icon-minimize', 'scan.fit-page', () => this.reset('page'));
        this.fitWidth = addButton('icon-move-horizontal', 'scan.fit-width', () => this.reset('width'));
        this.contrastTool = addButton('icon-contrast', 'scan.contrast', () => {
            this.contrast = !this.contrast;
            this.updateControls();
        });
        if (invert) this.invertTool = addButton('icon-sun-moon', 'scan.invert', () => {
            this.inverted = !this.inverted;
            this.updateControls();
        });
        this.updateControls();

        // a double click zooms in or back to the fitted view (Jorge, 2026-12-14), counted here so that two
        // taps of a finger do too; a click, not the end of a drag that pans
        // the page: the pointer moved less than CLICK_SLOP
        on(view, 'click', '.scan-image-page', e => {
            const down = this.down;
            this.down = null;
            if (e.button !== 0 || !down || Math.abs(e.clientX - down.x) > CLICK_SLOP
                || Math.abs(e.clientY - down.y) > CLICK_SLOP) return;
            this.interact();
            const first = this.firstClick;
            const second = first && e.timeStamp - first.time < DOUBLE_CLICK.time
                && Math.abs(e.clientX - first.x) < DOUBLE_CLICK.distance && Math.abs(e.clientY - first.y) < DOUBLE_CLICK.distance;
            this.firstClick = second ? null : { time: e.timeStamp, x: e.clientX, y: e.clientY };
            if (!second) return;
            if (this.zoom === 100) this.zoomAt(200, e.clientX, e.clientY);
            else this.reset();
        });
        on(view, 'mousedown', '.scan-image-page', e => {
            this.down = { x: e.clientX, y: e.clientY };
            this.startDrag(e);
        });
        // manual movement pauses automatic scrolling until the page changes or the view is reset
        view.addEventListener('wheel', () => { this.moved = true; }, { passive: true });
        view.addEventListener('touchmove', () => { this.moved = true; }, { passive: true });
        view.addEventListener('keydown', e => { if (SCROLL_KEYS.has(e.key)) this.moved = true; });
        view.addEventListener('mousedown', e => { if (e.target === view) this.moved = true; });
        const handleResize = () => {
            this.resize();
            if (this.onResize && this.view.offsetWidth > 0 && this.view.offsetHeight > 0) this.onResize();
        };
        if (window.ResizeObserver) {
            const observer = new ResizeObserver(handleResize);
            observer.observe(this.view);
        } else {
            window.addEventListener('resize', handleResize);
        }
    }

    interact() {
        if (this.onInteract) this.onInteract();
    }

    // zone: the printed area shown, a promise of it or a function that measures it on the loaded image
    load(url, alt, { loading, failure, zone, anchor = null } = {}) {
        this.clear();
        this.anchor = anchor;
        if (loading) append(this.view, loading);
        this.region = WHOLE_PAGE;
        const image = this.image = new Image();
        image.alt = alt;
        image.draggable = false;
        image.onload = () => {
            if (this.image !== image) return;
            if (typeof zone === 'function') this.region = zone(image) || WHOLE_PAGE;
            this.view.textContent = '';
            this.stage = append(this.view, create('div', { class: 'scan-image-page' }, image)).lastChild;
            this.resize();
        };
        image.onerror = () => {
            if (this.image !== image) return;
            this.clear();
            if (failure) append(this.view, failure);
        };
        if (zone && zone.then) zone.then(region => {
            if (!region || this.image !== image) return;
            this.region = region;
            this.resize();
        });
        image.src = url;
    }

    clear() {
        this.stopDrag();
        this.image = this.stage = null;
        this.zoom = 100;
        this.anchor = null;
        this.moved = false;
        this.view.textContent = '';
        this.updateControls();
    }

    setAnchor(fraction) {
        this.anchor = fraction;
        this.applyAnchor();
    }

    applyAnchor() {
        if (this.anchor == null || this.moved || this.zoom !== 100 || !this.stage) return;
        const lead = Math.min(48, Math.round(this.view.clientHeight / 12));
        this.view.scrollTop = anchorScrollTop(this.anchor, this.view.scrollHeight, this.view.clientHeight, lead);
    }

    reset(fit = this.fit) {
        this.zoom = 100;
        this.fit = fit;
        this.moved = false;
        this.resize();
        this.view.scrollLeft = 0;
        if (this.anchor == null) this.view.scrollTop = 0;
    }

    step(direction) {
        const index = Math.min(ZOOM_LEVELS.length - 1, Math.max(0, ZOOM_LEVELS.indexOf(this.zoom) + direction));
        this.zoomAt(ZOOM_LEVELS[index]);
    }

    zoomAt(zoom, clientX, clientY) {
        if (!this.stage || this.zoom === zoom) return;
        const rect = this.view.getBoundingClientRect();
        const x = clientX ?? rect.left + this.view.clientWidth / 2;
        const y = clientY ?? rect.top + this.view.clientHeight / 2;
        const before = this.stage.getBoundingClientRect();
        const u = Math.min(1, Math.max(0, (x - before.left) / before.width));
        const v = Math.min(1, Math.max(0, (y - before.top) / before.height));
        this.zoom = zoom;
        this.resize();
        const after = this.stage.getBoundingClientRect();
        this.view.scrollLeft += after.left + u * after.width - x;
        this.view.scrollTop += after.top + v * after.height - y;
    }

    resize() {
        const view = this.view;
        if (!this.stage || !view.offsetWidth || !view.offsetHeight) return;
        const [x0, y0, x1, y1] = this.region;
        const { naturalWidth, naturalHeight } = this.image;
        const width = (x1 - x0) * naturalWidth;
        const height = (y1 - y0) * naturalHeight;
        view.classList.toggle('scan-image-magnified', this.zoom > 100);
        const sizePage = availableWidth => {
            const fit = this.fit === 'page' ? Math.min(availableWidth / width, view.offsetHeight / height) : availableWidth / width;
            const scale = fit * this.zoom / 100;
            Object.assign(this.stage.style, {
                width: `${Math.floor(width * scale)}px`, height: `${Math.floor(height * scale)}px`,
                marginTop: `${Math.max(0, Math.floor((view.offsetHeight - height * scale) / 2))}px`
            });
            Object.assign(this.image.style, {
                width: `${naturalWidth * scale}px`, height: `${naturalHeight * scale}px`,
                left: `${-x0 * naturalWidth * scale}px`, top: `${-y0 * naturalHeight * scale}px`
            });
        };
        sizePage(view.offsetWidth);
        // In fit-width mode a vertical scrollbar takes some of the usable width.
        if (this.fit === 'width' && this.zoom === 100 && view.clientWidth < view.offsetWidth) sizePage(view.clientWidth);
        this.updateControls();
        this.applyAnchor();
    }

    updateControls() {
        const ready = !!this.stage;
        const fit = this.zoom === 100;
        const set = (button, disabled, pressed) => {
            button.disabled = disabled;
            if (pressed !== undefined) button.setAttribute('aria-pressed', String(pressed));
        };
        this.level.textContent = ready ? `${this.zoom}%` : '–';
        set(this.zoomOut, !ready || fit);
        set(this.zoomIn, !ready || this.zoom === ZOOM_LEVELS[ZOOM_LEVELS.length - 1]);
        set(this.handTool, !ready, this.hand);
        set(this.fitPage, !ready, fit && this.fit === 'page');
        set(this.fitWidth, !ready, fit && this.fit === 'width');
        set(this.contrastTool, !ready, this.contrast);
        if (this.invertTool) set(this.invertTool, !ready, this.inverted);
        this.view.classList.toggle('scan-image-contrast', this.contrast);
        this.view.classList.toggle('scan-image-inverted', this.inverted);
        this.view.classList.toggle('scan-image-magnified', this.zoom > 100);
        this.view.classList.toggle('scan-image-grab', ready && this.hand &&
            (this.view.scrollWidth > this.view.clientWidth || this.view.scrollHeight > this.view.clientHeight));
    }

    startDrag(e) {
        if (e.button !== 0) return;
        this.interact();
        if (!this.view.classList.contains('scan-image-grab')) return;
        e.preventDefault();
        this.view.focus();
        this.drag = { x: e.clientX, y: e.clientY, left: this.view.scrollLeft, top: this.view.scrollTop };
        this.view.classList.add('scan-image-dragging');
        this.move = event => {
            if (Math.abs(event.clientX - this.drag.x) > CLICK_SLOP || Math.abs(event.clientY - this.drag.y) > CLICK_SLOP) {
                this.moved = true;
            }
            this.view.scrollLeft = this.drag.left + this.drag.x - event.clientX;
            this.view.scrollTop = this.drag.top + this.drag.y - event.clientY;
        };
        this.end = () => this.stopDrag();
        window.addEventListener('mousemove', this.move);
        window.addEventListener('mouseup', this.end);
        window.addEventListener('blur', this.end);
    }

    stopDrag() {
        if (!this.drag) return;
        window.removeEventListener('mousemove', this.move);
        window.removeEventListener('mouseup', this.end);
        window.removeEventListener('blur', this.end);
        this.view.classList.remove('scan-image-dragging');
        this.drag = null;
    }
}
