import test from 'node:test';
import assert from 'node:assert/strict';
import { RequestManager, abortError, isAbortError, makeAbortController, canAbortFetch, fetchOptions, newRequestToken, cancellableFetch } from '../scripts/request-manager.js';

const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const aborted = err => isAbortError(err);

test('a completed value is cached and reused', async () => {
    let calls = 0;
    const manager = new RequestManager();
    const start = async () => { calls++; return { value: 42 }; };
    const first = await manager.subscribe('a', start);
    const second = await manager.subscribe('a', start);
    assert.deepEqual(first, { value: 42 });
    assert.equal(second, first);
    assert.equal(calls, 1);
    assert.equal(manager.has('a'), true);
    assert.deepEqual(manager.peek('a'), { value: 42 });
});

test('the request runs once for concurrent consumers and one cancellation does not abort it', async () => {
    let calls = 0, resolveStart, startSignal;
    const manager = new RequestManager();
    const one = new AbortController(), two = new AbortController();
    const start = signal => {
        calls++;
        startSignal = signal;
        return new Promise(resolve => { resolveStart = resolve; });
    };
    const p1 = manager.subscribe('k', start, { signal: one.signal });
    const p2 = manager.subscribe('k', start, { signal: two.signal });
    assert.equal(calls, 1);
    one.abort();
    await assert.rejects(p1, aborted);
    assert.equal(startSignal.aborted, false);
    resolveStart('value');
    assert.equal(await p2, 'value');
    assert.equal(startSignal.aborted, false);
});

test('when the last consumer leaves, the shared request is aborted and a new one starts later', async () => {
    let calls = 0;
    const signals = [];
    const manager = new RequestManager();
    const start = signal => {
        calls++;
        signals.push(signal);
        return new Promise(() => {});   // ignores the signal: the manager still rejects and forgets it
    };
    const one = new AbortController();
    const p1 = manager.subscribe('k', start, { signal: one.signal });
    one.abort();
    await assert.rejects(p1, aborted);
    assert.equal(signals[0].aborted, true);
    assert.equal(manager.has('k'), false);

    const two = new AbortController();
    const p2 = manager.subscribe('k', start, { signal: two.signal });
    assert.equal(calls, 2);
    two.abort();
    await assert.rejects(p2, aborted);
    assert.equal(signals[1].aborted, true);
    assert.equal(manager.has('k'), false);
});

test('a response that arrives after cancellation is not cached', async () => {
    let resolveLate;
    const manager = new RequestManager();
    const start = () => new Promise(resolve => { resolveLate = resolve; });
    const view = new AbortController();
    const p = manager.subscribe('k', start, { signal: view.signal });
    view.abort();
    await assert.rejects(p, aborted);
    resolveLate('late');
    await sleep(0);
    assert.equal(manager.has('k'), false);
    assert.equal(manager.peek('k'), undefined);
});

test('a grace delay keeps the request alive for a quick return, then aborts if nobody comes back', async () => {
    let calls = 0, resolveStart;
    const signals = [];
    const manager = new RequestManager({ graceMs: 25 });
    const start = signal => {
        calls++;
        signals.push(signal);
        return new Promise(resolve => { resolveStart = resolve; });
    };
    const one = new AbortController();
    const p1 = manager.subscribe('quick', start, { signal: one.signal });
    one.abort();
    await assert.rejects(p1, aborted);
    assert.equal(signals[0].aborted, false);
    assert.equal(manager.has('quick'), true);

    const two = new AbortController();
    const p2 = manager.subscribe('quick', start, { signal: two.signal });
    assert.equal(calls, 1);
    resolveStart('value');
    assert.equal(await p2, 'value');
    assert.equal(signals[0].aborted, false);

    const slow = new AbortController();
    const p3 = manager.subscribe('slow', start, { signal: slow.signal });
    slow.abort();
    await assert.rejects(p3, aborted);
    assert.equal(signals[1].aborted, false);
    await sleep(50);
    assert.equal(signals[1].aborted, true);
    assert.equal(manager.has('slow'), false);
});

test('the grace delay can be set for one request', async () => {
    const manager = new RequestManager({ graceMs: 1000 });
    const signals = [];
    const start = signal => { signals.push(signal); return new Promise(() => {}); };
    const view = new AbortController();
    const p = manager.subscribe('k', start, { signal: view.signal, graceMs: 5 });
    view.abort();
    await assert.rejects(p, aborted);
    await sleep(20);
    assert.equal(signals[0].aborted, true);
});

test('an error is not cached; the next consumer asks again', async () => {
    let calls = 0;
    const manager = new RequestManager();
    const start = async () => { calls++; throw new Error('boom'); };
    await assert.rejects(manager.subscribe('k', start), /boom/);
    assert.equal(manager.has('k'), false);
    await assert.rejects(manager.subscribe('k', start), /boom/);
    assert.equal(calls, 2);
});

test('a synchronously throwing start rejects and leaves no entry', async () => {
    const manager = new RequestManager();
    const start = () => { throw new Error('sync boom'); };
    await assert.rejects(manager.subscribe('k', start), /sync boom/);
    assert.equal(manager.has('k'), false);
});

test('an already aborted view signal rejects without starting the request', async () => {
    let called = false;
    const manager = new RequestManager();
    const view = new AbortController();
    view.abort();
    await assert.rejects(manager.subscribe('k', () => { called = true; return Promise.resolve(1); }, { signal: view.signal }), aborted);
    assert.equal(called, false);
    assert.equal(manager.has('k'), false);
});

test('a completed value with an aborted view rejects at once and does not start the request', async () => {
    let calls = 0;
    const manager = new RequestManager();
    await manager.subscribe('k', async () => { calls++; return 'cached'; });
    const view = new AbortController();
    view.abort();
    await assert.rejects(manager.subscribe('k', async () => { calls++; return 'other'; }, { signal: view.signal }), aborted);
    assert.equal(calls, 1);
});

test('a request can opt out of caching its completed value', async () => {
    let calls = 0;
    const manager = new RequestManager();
    const start = async () => { calls++; return calls; };
    assert.equal(await manager.subscribe('k', start, { cache: false }), 1);
    assert.equal(manager.has('k'), false);
    assert.equal(await manager.subscribe('k', start, { cache: false }), 2);
});

test('invalidate removes a cached value and aborts a pending request with its consumers', async () => {
    let calls = 0, startSignal;
    const manager = new RequestManager();
    const start = async () => { calls++; return 'first'; };
    await manager.subscribe('cached', start);
    manager.invalidate('cached');
    assert.equal(manager.has('cached'), false);
    assert.equal(await manager.subscribe('cached', start), 'first');
    assert.equal(calls, 2);

    const view = new AbortController();
    const pending = manager.subscribe('pending', signal => {
        startSignal = signal;
        return new Promise(() => {});
    }, { signal: view.signal });
    manager.invalidate('pending');
    assert.equal(startSignal.aborted, true);
    await assert.rejects(pending, aborted);
    assert.equal(manager.has('pending'), false);
});

test('clear removes all entries and aborts pending requests', () => {
    const manager = new RequestManager();
    let signal;
    const p = manager.subscribe('k', s => { signal = s; return new Promise(() => {}); });
    manager.clear();
    assert.equal(signal.aborted, true);
    assert.equal(manager.has('k'), false);
    p.catch(() => {});
});

test('abort errors are recognized and no other error is', () => {
    assert.equal(isAbortError(abortError()), true);
    const named = new Error('cancelled'); named.name = 'AbortError';
    assert.equal(isAbortError(named), true);
    const coded = new Error('cancelled'); coded.code = 'ABORT_ERR';
    assert.equal(isAbortError(coded), true);
    assert.equal(isAbortError(new Error('network')), false);
    assert.equal(isAbortError(null), false);
});

test('fetchOptions adds the signal only where fetch can abort', () => {
    const controller = new AbortController();
    const init = { method: 'POST' };
    assert.deepEqual(fetchOptions(controller.signal, init), { method: 'POST', signal: controller.signal });
    assert.deepEqual(fetchOptions(null, init), init);
    const saved = globalThis.AbortController;
    globalThis.AbortController = undefined;
    try {
        assert.deepEqual(fetchOptions(controller.signal, init), init);
    } finally {
        globalThis.AbortController = saved;
    }
});

test('a request token is random hex and cancellableFetch sends and cancels it', async () => {
    const token = newRequestToken();
    assert.match(token, /^[0-9a-f]{32}$/);
    assert.notEqual(newRequestToken(), token);

    const originalFetch = globalThis.fetch;
    let sentToken = null, cancelBody = null;
    globalThis.fetch = (url, init) => {
        if (url === '/cancel-request') {
            cancelBody = init.body;
            return Promise.resolve({ ok: true });
        }
        sentToken = init.headers.get('X-Request-Token');
        return new Promise((resolve, reject) => {
            init.signal.addEventListener('abort', () => reject(abortError()));
        });
    };
    try {
        const controller = new AbortController();
        const pending = cancellableFetch('/dpd/search_json?q=x', null, controller.signal);
        controller.abort();
        await assert.rejects(pending, aborted);
        await sleep(0);
        assert.match(sentToken, /^[0-9a-f]{32}$/);
        assert.equal(cancelBody, sentToken);
    } finally {
        globalThis.fetch = originalFetch;
    }
});

test('a completed cancellableFetch does not send a cancellation when the view later aborts', async () => {
    const originalFetch = globalThis.fetch;
    let cancelCalls = 0, sentToken = null;
    globalThis.fetch = (url, init) => {
        if (url === '/cancel-request') { cancelCalls++; return Promise.resolve({ ok: true }); }
        sentToken = init.headers.get('X-Request-Token');
        return Promise.resolve({ ok: true });
    };
    try {
        const controller = new AbortController();
        const resp = await cancellableFetch('/dpd/search_json?q=x', null, controller.signal);
        assert.equal(resp.ok, true);
        controller.abort();
        await sleep(5);
        assert.ok(sentToken);
        assert.equal(cancelCalls, 0);
    } finally {
        globalThis.fetch = originalFetch;
    }
});

test('without AbortController the fallback controller has the abort signal surface', () => {
    const saved = globalThis.AbortController;
    globalThis.AbortController = undefined;
    try {
        assert.equal(canAbortFetch(), false);
        const controller = makeAbortController();
        let calls = 0, removed = 0;
        const listener = () => { calls++; };
        const other = () => { removed++; };
        controller.signal.addEventListener('abort', listener);
        controller.signal.addEventListener('abort', other);
        controller.signal.removeEventListener('abort', other);
        assert.equal(controller.signal.aborted, false);
        controller.abort();
        assert.equal(controller.signal.aborted, true);
        assert.equal(calls, 1);
        assert.equal(removed, 0);
        assert.equal(isAbortError(controller.signal.reason), true);
        controller.abort();
        assert.equal(calls, 1);
    } finally {
        globalThis.AbortController = saved;
    }
    assert.equal(canAbortFetch(), true);
    const native = makeAbortController();
    assert.equal(native.signal.aborted, false);
    native.abort();
    assert.equal(native.signal.aborted, true);
});
