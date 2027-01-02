/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
(function () {
    'use strict';
    const Y = window.__YETI__;
    if (!Y || Y.own || !Y.online) return;
    const NONE = { on: false, me: false, life: 0, until: 0, once: false, code: '', pics: [], poll: null, discord: 0, open: false };
    const P = { ...NONE, ...(Y.data('plus') || {}), asked: 0, busy: false, err: '' };
    const allowed = () => (!Y.legal || Y.legal.ok()) && Y.mods.isOn('online') && !!Y.online.address();
    const MOST = 39500;

    function got(j) {
        for (const k in NONE) P[k] = k in j ? j[k] : NONE[k];
        P.asked = Date.now(); P.err = '';
        Y.data('plus', { on: P.on, me: P.me, life: P.life, until: P.until, once: P.once, pics: P.pics });
        for (const p of P.pics) ART.delete('own-' + p.id);
        Y.emit('plus');
    }
    const WHY = {
        'no plus': 'That needs Yeti+', 'other browser': 'Your Yeti+ belongs to another browser. Type in the email you paid with to use it here too', full: 'You have 3 of those already, delete one first',
        'bad art': 'The server didn\'t take that one', 'name in use': 'Somebody else is using your name right now', 'try again': 'The Yeti server is still starting, try again in a minute', over: 'That vote is over',
        used: 'Somebody already used that payment', waiting: 'Your payment is here, but Venin has to look at it first', nothing: 'No payment with that email. Use the one from your Ko-fi account, not the one from PayPal', 'too short': 'Type in the email Ko-fi sent your receipt to'
    };
    async function ask(path, body, quiet) {
        const n = Y.online.name();
        if (!allowed()) { if (!quiet) Y.toast('Turn on Yeti Online and agree to the terms first'); return null; }
        if (!n) { if (!quiet) Y.toast('Join a world first, so it knows your name'); return null; }
        P.busy = true;
        try {
            const r = await Y.hub.post(path, { n, k: Y.online.myKey(), ...body }, quiet);
            if (r.ok) { got(r); return r; }
            P.err = r.status === 429 ? 'That was a lot, try again later' : WHY[r.error] || 'The Yeti server said ' + r.status;
        } catch (e) { P.err = Y.hub.noAnswer(e); } finally { P.busy = false; }
        if (!quiet) Y.toast(P.err, 5000); else Y.emit('plus');
        return null;
    }
    const refresh = quiet => ask('/plus', {}, quiet !== false);

    const ART = new Map();
    const picture = url => new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('broken picture')); im.src = url; });
    async function check(x) {
        const a = x.art; if (x.kind === 'emote') return x;
        const im = x.im = await picture(a.u), w = im.naturalWidth, hh = im.naturalHeight;
        if (x.kind === 'skin' ? w !== 64 || hh !== 64 : w % 10 || w > 120 || hh !== w * 1.6 * a.frames) throw new Error('wrong size');
        return x;
    }
    function get(id) {
        const x = ART.get(id); if (x && typeof x === 'object') return x.ready ? x : null;
        if (x > Date.now()) return null;
        const my = P.pics.find(p => 'own-' + p.id === id);
        if (!my && (!allowed() || !/^own-[a-z0-9]{6,30}$/.test(id))) return null;
        ART.set(id, Date.now() + 300000);
        (my ? Promise.resolve(my) : fetch(Y.online.address() + '/pic?id=' + id.slice(4), { credentials: 'omit', signal: AbortSignal.timeout(20000) }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }))
            .then(p => check({ id, kind: p.kind, name: String(p.name || '').slice(0, 24), art: p.art, mine: !!my })).then(p => { p.ready = true; ART.set(id, p); Y.emit('others'); Y.emit('own-art', p); }, e => Y.WARN('own', e));
        return null;
    }
    const kind = (id, what) => { const x = typeof id === 'string' && id.startsWith('own-') ? get(id) : null; return x && x.kind === what ? x : null; };
    const darker = c => '#' + [1, 3, 5].map(i => Math.round(parseInt(c.slice(i, i + 2), 16) * 0.55).toString(16).padStart(2, '0')).join('');
    function cape(id) { const x = kind(id, 'cape'); return x ? x.cape = x.cape || { id, name: x.name, group: 'Yours', url: x.art.u, base: x.art.base, dark: darker(x.art.base), frames: x.art.frames, ms: x.art.ms } : undefined; }
    function skin(id) { const x = kind(id, 'skin'); return x ? x.skin = x.skin || { id, name: x.name, png: x.art.u, slim: x.art.slim } : undefined; }
    const owns = id => P.on && P.pics.some(p => 'own-' + p.id === id);

    const canvas = (w, hh) => { const c = document.createElement('canvas'); c.width = w; c.height = hh; return c; };
    function choose(accept, many) { return new Promise(res => { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.multiple = !!many; i.onchange = () => res([...i.files]); i.click(); }); }
    async function open(file) { const url = URL.createObjectURL(file); try { return await picture(url); } catch (e) { throw new Error('Could not open ' + file.name); } finally { setTimeout(() => URL.revokeObjectURL(url), 10000); } }
    async function frames(files) {
        if (files.length > 1) { const all = files.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true })).slice(0, 12), list = []; for (const f of all) list.push(await open(f)); return { list, ms: 200 }; }
        const f = files[0];
        if (/gif|webp|png/.test(f.type) && window.ImageDecoder && await ImageDecoder.isTypeSupported(f.type)) {
            const d = new ImageDecoder({ data: await f.arrayBuffer(), type: f.type });
            try {
                await d.tracks.ready; await d.completed; const n = d.tracks.selectedTrack.frameCount;
                if (n > 1) {
                    const step = Math.max(1, n / 12), list = []; let all = 0;
                    for (let i = 0; i < n && list.length < 12; i += step) { const { image } = await d.decode({ frameIndex: Math.floor(i) }), c = canvas(image.displayWidth, image.displayHeight); c.getContext('2d').drawImage(image, 0, 0); all += (image.duration || 100000) / 1000; image.close(); list.push(c); }
                    return { list, ms: Math.round(all / list.length * step) };
                }
            } finally { d.close(); }
        }
        return { list: [await open(f)], ms: 200 };
    }
    async function makeCape(files) {
        const { list, ms } = await frames(files), W = im => im.naturalWidth || im.width, H = im => im.naturalHeight || im.height;
        const most = Math.max(1, Math.min(12, Math.round(Math.min(W(list[0]), H(list[0]) / 1.6) / 10)));
        const strip = k => {
            const c = canvas(10 * k, 16 * k * list.length), x = c.getContext('2d'); x.imageSmoothingQuality = 'high';
            list.forEach((im, i) => { const w = Math.min(W(im), H(im) / 1.6), hh = w * 1.6; x.imageSmoothingEnabled = w > 10 * k * 1.2; x.drawImage(im, (W(im) - w) / 2, (H(im) - hh) / 2, w, hh, 0, 16 * k * i, 10 * k, 16 * k); });
            return c;
        };
        for (const k of [12, 10, 8, 6, 5, 4, 3, 2, 1].filter(k => k <= most)) {
            const c = strip(k), u = [() => c.toDataURL(), () => c.toDataURL('image/webp', 0.9), () => c.toDataURL('image/jpeg', 0.8)].map(f => f()).find(d => d.length <= MOST); if (!u) continue;
            const one = canvas(1, 1), o = one.getContext('2d', { willReadFrequently: true }); o.fillStyle = '#333844'; o.fillRect(0, 0, 1, 1); o.imageSmoothingQuality = 'high'; o.drawImage(c, 0, 0, 1, 1);
            return { u, base: '#' + [...o.getImageData(0, 0, 1, 1).data].slice(0, 3).map(n => n.toString(16).padStart(2, '0')).join(''), frames: list.length, ms: Math.min(2000, Math.max(60, ms)) };
        }
        throw new Error('That one is too big, try fewer pictures');
    }
    async function makeSkin(files) {
        const im = await open(files[0]), w = im.naturalWidth, hh = im.naturalHeight; if (w % 64 || hh !== w && hh !== w / 2) throw new Error(`A skin is 64x64, this picture is ${w}x${hh}`);
        const c = canvas(64, 64), x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingEnabled = false; x.drawImage(Y.figure.square(im), 0, 0, 64, 64);
        return { u: c.toDataURL(), slim: !x.getImageData(54, 20, 2, 12).data.some((v, i) => i % 4 === 3 && v) };
    }
    const RULES = 'Venin looks at it before other players see it. Only use pictures you are allowed to use. Nothing rude, and no photos of people.';
    async function send(what, name, art) {
        const r = await ask('/pic', { kind: what, name, art }); if (!r) return '';
        Y.toast('Sent! Others see it once Venin approved it', 5000); return 'own-' + r.id;
    }
    async function add(what) {
        if (!P.on) { Y.menu.open('plus'); return ''; }
        const files = await choose(what === 'skin' ? 'image/png' : 'image/*', what === 'cape'); if (!files.length || !confirm(RULES)) return '';
        try { return await send(what, files[0].name.replace(/\.\w+$/, '').replace(/[_-]+/g, ' ').slice(0, 24), await (what === 'skin' ? makeSkin : makeCape)(files)); } catch (e) { Y.toast(e.message, 5000); return ''; }
    }

    let next = 0;
    Y.on('me', j => { if (!('plus' in j) || Date.now() < next || (!j.plus && !P.on)) return; next = Date.now() + (j.plus === P.on ? 900000 : 60000); refresh(); });
    Y.own = { P, refresh, ask, cape, skin, get, kind, owns, add, send, allowed, RULES };
})();
