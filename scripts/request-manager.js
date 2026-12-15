"use strict";

// Shared requests with cancellation (Jorge, 2026-12-15).
//
// One entry per key holds the request under way and, when it completes, its value. Consumers
// subscribe with an optional AbortSignal of their view: when the view changes its subscription is
// cancelled and rejected with AbortError, while the shared request stays alive if another consumer
// still waits for it. When the last consumer leaves, the request is aborted now or after a grace
// delay, so a quick return to the same view can reuse it and a slow response can still fill the
// cache. A completed value is kept; an abort or an error is not cached and its pending entry is
// removed, so the next consumer asks again.
//
// Chrome 51 has no AbortController: a small controller with the same signal surface is used there.
// The manager always rejects an abandoned consumer promptly; whether the underlying fetch is
// really aborted depends on the transport supporting the signal.

const hasNativeAbort = () => typeof AbortController == 'function';

// an error as fetch rejects an aborted request: AbortError, also where DOMException cannot be built
export function abortError(message = 'The operation was aborted') {
    try {
        return new DOMException(message, 'AbortError');
    } catch (e) {
        const err = new Error(message);
        err.name = 'AbortError';
        return err;
    }
}

// whether an error is the cancellation of a request, never a failure of the dictionary or network
export function isAbortError(error) {
    return !!error && (error.name == 'AbortError' || error.code == 'ABORT_ERR' || error.code == 20);
}

function fallbackController() {
    const listeners = [];
    const signal = {
        aborted: false,
        reason: undefined,
        onabort: null,
        addEventListener(type, fn) {
            if (type == 'abort' && listeners.indexOf(fn) < 0) listeners.push(fn);
        },
        removeEventListener(type, fn) {
            if (type != 'abort') return;
            const at = listeners.indexOf(fn);
            if (at >= 0) listeners.splice(at, 1);
        },
    };
    return {
        signal,
        abort(reason) {
            if (signal.aborted) return;
            signal.aborted = true;
            signal.reason = reason === undefined ? abortError() : reason;
            const event = { type: 'abort', target: signal, currentTarget: signal };
            if (typeof signal.onabort == 'function') signal.onabort(event);
            listeners.slice().forEach(fn => fn.call(signal, event));
        },
    };
}

// an AbortController, native where the browser has one
export function makeAbortController() {
    return hasNativeAbort() ? new AbortController() : fallbackController();
}

// whether fetch in this browser can really abort a request with signal (no native AbortController in Chrome 51)
export function canAbortFetch() {
    return hasNativeAbort();
}

// the init options of fetch with signal added where fetch can abort (passed as it is otherwise)
export function fetchOptions(signal, init) {
    if (signal && canAbortFetch()) return Object.assign({}, init || {}, { signal });
    return init || {};
}

// a random token for the explicit cancellation of one request on the server (128 bits, hex)
export function newRequestToken() {
    const bytes = new Uint8Array(16);
    if (typeof crypto != 'undefined' && crypto.getRandomValues) crypto.getRandomValues(bytes);
    else for (let i = 0; i < bytes.length; i++) bytes[i] = Math.floor(Math.random() * 256);
    let token = '';
    for (let i = 0; i < bytes.length; i++) token += ('0' + bytes[i].toString(16)).slice(-2);
    return token;
}

// tell the server that the requests bearing token are abandoned (the endpoint cancels them)
export function sendCancel(token) {
    if (!token || typeof window == 'undefined' && typeof navigator == 'undefined') return;
    const url = '/cancel-request';
    try {
        if (typeof navigator != 'undefined' && typeof navigator.sendBeacon == 'function') {
            if (navigator.sendBeacon(url, token)) return;
        }
    } catch (e) {}
    if (typeof fetch == 'function') {
        const init = { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: token };
        try { fetch(url, init).catch(() => {}); } catch (e) {}
    }
}

// fetch with signal and an explicit server cancellation token: when the signal aborts, the server
// is told to cancel the request even though Fiber does not see the browser's closed connection.
// Used for the relay endpoints whose handler binds the token; local requests use fetchOptions.
export function cancellableFetch(url, init, signal) {
    if (!signal || !canAbortFetch()) return fetch(url, fetchOptions(signal, init));
    if (signal.aborted) return Promise.reject(abortError());
    const token = newRequestToken();
    const options = Object.assign({}, init || {}, { signal });
    if (typeof Headers == 'function') {
        const headers = new Headers(options.headers || {});
        headers.set('X-Request-Token', token);
        options.headers = headers;
    } else {
        options.headers = Object.assign({}, options.headers || {}, { 'X-Request-Token': token });
    }
    let settled = false;
    const cancel = () => { if (!settled) sendCancel(token); };
    signal.addEventListener('abort', cancel);
    const finish = () => {
        settled = true;
        signal.removeEventListener('abort', cancel);
    };
    return fetch(url, options).then(resp => {
        finish();
        return resp;
    }, err => {
        finish();
        throw err;
    });
}

function listenAbort(signal, fn) {
    if (!signal) return;
    if (typeof signal.addEventListener == 'function') signal.addEventListener('abort', fn);
    else signal.onabort = fn;
}

function unlistenAbort(signal, fn) {
    if (!signal) return;
    if (typeof signal.removeEventListener == 'function') signal.removeEventListener('abort', fn);
    else if (signal.onabort === fn) signal.onabort = null;
}

// a consumer of promise with an AbortSignal of its view: rejected promptly on abort, and onAbort
// runs once (to release its waiter of the shared request)
function consume(promise, signal, onAbort) {
    if (!signal) return promise;
    if (signal.aborted) {
        if (onAbort) onAbort();
        return Promise.reject(abortError());
    }
    return new Promise((resolve, reject) => {
        let done = false;
        const finish = () => {
            done = true;
            unlistenAbort(signal, abort);
        };
        const abort = () => {
            if (done) return;
            finish();
            if (onAbort) onAbort();
            reject(abortError());
        };
        listenAbort(signal, abort);
        promise.then(value => {
            if (done) return;
            finish();
            resolve(value);
        }, err => {
            if (done) return;
            finish();
            reject(err);
        });
    });
}

// Requests: one shared request or cached value per key
export class RequestManager {
    constructor({ graceMs = 0 } = {}) {
        this.entries = new Map();   // key → {key, promise, controller, waiters, settled, cancelled, timer, value, cache, graceMs}
        this.graceMs = graceMs;
    }

    // Subscribe to the request of key. start(signal) runs only when no entry exists for key; options:
    //   signal:   AbortSignal of the view; aborting it cancels only this subscription
    //   graceMs:  delay before aborting the shared request when its last consumer leaves
    //   cache:    false: the completed value is not kept after this request (default true)
    // Returns a promise settled with the shared value or rejected with AbortError or the request error.
    subscribe(key, start, options = {}) {
        const signal = options.signal;
        if (signal && signal.aborted) return Promise.reject(abortError());
        let entry = this.entries.get(key);
        if (entry && entry.settled) {
            return consume(Promise.resolve(entry.value), signal);
        }
        if (!entry) {
            if (typeof start != 'function') return Promise.reject(new TypeError('start must be a function'));
            const controller = makeAbortController();
            entry = {
                key,
                controller,
                waiters: 0,
                settled: false,
                cancelled: false,
                timer: null,
                cache: options.cache !== false,
                graceMs: options.graceMs === undefined ? this.graceMs : options.graceMs,
            };
            this.entries.set(key, entry);
            entry.promise = new Promise((resolve, reject) => {
                entry.settle = resolve;
                entry.fail = reject;
            });
            // a request may settle after its last consumer left: its rejection is not unhandled
            entry.promise.catch(() => {});
            let work;
            try {
                work = Promise.resolve(start(controller.signal));
            } catch (err) {
                work = Promise.reject(err);
            }
            work.then(value => {
                if (entry.cancelled) return;
                entry.settled = true;
                entry.value = value;
                entry.waiters = 0;
                if (entry.timer) { clearTimeout(entry.timer); entry.timer = null; }
                if (!entry.cache && this.entries.get(key) === entry) this.entries.delete(key);
                entry.settle(value);
            }, err => {
                if (entry.cancelled) return;
                if (this.entries.get(key) === entry) this.entries.delete(key);
                entry.fail(err);
            });
        }
        if (entry.timer) { clearTimeout(entry.timer); entry.timer = null; }
        entry.waiters++;
        return consume(entry.promise, signal, signal ? () => this.release(entry) : null);
    }

    // one view subscription left (it was aborted): if it was the last, abort the shared request now
    // or after its grace delay
    release(entry) {
        if (entry.settled || entry.cancelled) return;
        entry.waiters = Math.max(0, entry.waiters - 1);
        if (entry.waiters > 0 || entry.timer) return;
        const cancel = () => {
            entry.timer = null;
            if (entry.waiters > 0 || entry.settled || entry.cancelled) return;
            entry.cancelled = true;
            if (this.entries.get(entry.key) === entry) this.entries.delete(entry.key);
            entry.controller.abort();
            entry.fail(abortError());
        };
        if (entry.graceMs > 0) entry.timer = setTimeout(cancel, entry.graceMs);
        else cancel();
    }

    // the cached value of a completed request, if any (undefined when absent)
    peek(key) {
        const entry = this.entries.get(key);
        return entry && entry.settled ? entry.value : undefined;
    }
    has(key) { return this.entries.has(key); }

    // remove a value or a pending request from the cache; a pending one is aborted
    invalidate(key) {
        const entry = this.entries.get(key);
        if (!entry) return;
        this.entries.delete(key);
        if (entry.settled) return;
        entry.cancelled = true;
        if (entry.timer) { clearTimeout(entry.timer); entry.timer = null; }
        entry.controller.abort();
        entry.fail(abortError());
    }

    clear() {
        Array.from(this.entries.keys()).forEach(key => this.invalidate(key));
    }
}
