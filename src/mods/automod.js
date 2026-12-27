/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// Voice chat auto mod. While you talk, a small speech model on your own computer listens for slurs (src/auto-mod/listen.mjs).
// All it ever tells the voice relay is that there was one, and the relay counts the warnings. No sound and no words are
// saved or sent for this, and it only listens to you, never to the others.
(function () {
    'use strict';
    const Y = window.__YETI__, V = window.__MBVC__;
    if (!Y || Y.automod || !V || !V.AudioEngine || V.version !== 'yeti') return;
    const { Link, AudioEngine } = V;

    // about 24 MB, fetched the first time you talk to somebody and kept in the browser after that
    const FROM = 'https://raw.githubusercontent.com/Veninyt/YetiClient/v1.16.0/auto-mod/', SHELF = 'yeti-auto-mod';
    const FILES = {/* auto mod files */};
    const PIECE = 7, TAIL = 0.6, PAUSE = 700, IDLE = 5 * 60000;   // seconds, seconds, ms, ms
    const E = { state: '', got: 0, all: Object.values(FILES).reduce((n, f) => n + f[1], 0), worker: null, busy: false, next: null, rest: 0, used: 0, tries: 0, retry: 0, heard: 0, maybe: 0 };

    const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
    const good = async (data, sum) => hex(await crypto.subtle.digest('SHA-256', data)) === sum;
    async function file([name, size, sum]) {
        const shelf = await caches.open(SHELF).catch(() => null), key = FROM + name, had = shelf && await shelf.match(key).catch(() => null);
        let data = had ? await had.arrayBuffer() : null;
        if (!data || !await good(data, sum)) {
            const r = await fetch(key, { credentials: 'omit', cache: 'no-store' }); if (!r.ok) throw new Error('GitHub did not send ' + name);
            const parts = [], from = r.body.getReader(); for (;;) { const { value, done } = await from.read(); if (done) break; parts.push(value); E.got += value.length; }
            data = await new Blob(parts).arrayBuffer();
            if (!await good(data, sum)) throw new Error(name + ' arrived broken');
            if (shelf) shelf.put(key, new Response(data.slice(0))).catch(() => {});
        } else E.got += size;
        return name.endsWith('.gz') ? new Response(new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer() : data;
    }
    async function start() {
        if (E.state === 'loading' || E.worker || Date.now() < E.retry) return;
        E.state = 'loading'; E.got = 0;
        try {
            const names = Object.keys(FILES), data = {}; for (const n of names) data[n] = await file(FILES[n]);
            const text = b => new TextDecoder().decode(b), url = URL.createObjectURL(new Blob([text(data.listen)], { type: 'text/javascript' })), w = new Worker(url, { type: 'module', name: 'yeti-auto-mod' });
            await new Promise((ok, no) => {
                w.onmessage = e => e.data.ready ? ok() : no(new Error(e.data.error)); w.onerror = e => no(new Error(e.message || 'the worker did not start'));
                w.postMessage({ files: { ort: text(data.ort), glue: text(data.glue), wasm: data.wasm, encoder: data.encoder, decoder: data.decoder, words: data.words } }, [data.wasm, data.encoder, data.decoder, data.words]);
            }).finally(() => URL.revokeObjectURL(url)).catch(e => { w.terminate(); throw e; });
            w.onmessage = answer; w.onerror = () => stop();
            E.worker = w; E.state = 'on'; E.tries = 0; E.busy = false; E.used = Date.now();
        } catch (e) { E.state = 'failed'; E.retry = Date.now() + Math.min(30, 2 ** E.tries++) * 60000; Y.WARN('auto mod', e); }
    }
    function stop() { if (E.worker) E.worker.terminate(); E.worker = null; E.next = null; E.busy = false; if (E.state === 'on') E.state = ''; }
    function answer({ data }) {
        E.busy = false; E.heard++;
        if (data.error) { Y.WARN('auto mod', data.error); stop(); E.retry = Date.now() + 60000; return; }
        E.rest = Date.now() + data.took * 0.5;   // slow computers get a break in between, the game comes first
        if (!data.slur || !Link.online() || Link.muted()) return;
        // 2 is certain. 1 is only probably, that needs a second one within ten minutes, and not the same one heard twice
        const t = Date.now(), ago = t - E.maybe;
        if (data.slur > 1 || ago > 9000 && ago < 600000) { E.maybe = 0; Link.sendJson({ t: 'slur' }); } else if (ago > 9000) E.maybe = t;
    }
    function listen(sound, rate) {
        if (!E.worker || Link.muted()) return;
        if (E.busy || Date.now() < E.rest) { E.next = [sound, rate]; return; }   // only the newest piece waits
        E.busy = true; E.next = null; E.worker.postMessage({ sound, rate }, [sound.buffer]);
    }
    setInterval(() => {
        if (E.next && !E.busy && Date.now() >= E.rest) listen(...E.next);
        if (E.worker && !E.busy && Date.now() - E.used > IDLE) stop();   // gives the memory back when you stop talking for a while
    }, 250);

    // what you say, in pieces: up to a break, or 7 seconds. The next piece starts a little earlier, so no word is cut in half
    let bits = [], many = 0, rate = 48000, timer = 0;
    function cut(more) {
        clearTimeout(timer); timer = 0;
        if (!many) return;
        const all = new Float32Array(many); let at = 0; for (const b of bits) { all.set(b, at); at += b.length; }
        const tail = more ? all.slice(-Math.round(rate * TAIL)) : null;
        bits = tail ? [tail] : []; many = tail ? tail.length : 0;
        if (all.length > rate * 0.4) listen(all, rate);
    }
    // called for every bit of sound that is sent, and with nothing when you stop
    AudioEngine.ear = ad => {
        if (!ad) { if (many && !timer) timer = setTimeout(cut, PAUSE); return; }
        E.used = Date.now();
        if (!E.worker) { start(); return; }
        if (timer) { clearTimeout(timer); timer = 0; const gap = new Float32Array(Math.round(rate * 0.2)); bits.push(gap); many += gap.length; }
        if (ad.sampleRate !== rate) { cut(); rate = ad.sampleRate; }
        const b = new Float32Array(ad.numberOfFrames); ad.copyTo(b, { planeIndex: 0, format: 'f32-planar' });
        bits.push(b); many += b.length;
        if (many >= rate * PIECE) cut(true);
    };

    const status = () => {
        const w = Link.warn ? ` You have ${Link.warn === 1 ? '1 warning' : Link.warn + ' warnings'}.` : '';
        if (E.state === 'loading') return `Getting ready, ${Math.min(99, Math.round(E.got / E.all * 100))}%.` + w;
        if (E.state === 'failed') return 'Couldn\'t get ready, it tries again later.' + w;
        return (E.state === 'on' ? 'Listening while you talk.' : 'Starts when you talk to somebody.') + w;
    };
    Y.automod = { E, FILES, FROM, start, stop, status };
})();
