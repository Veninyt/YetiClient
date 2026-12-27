/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// Lets YetiClient players in the same world see each other's skin, cape, hat, name style and emotes.
// The server is hosting/yeti-badges-server. It gets your name, the world's id, which game or planet that is and the ids
// of what you wear, and forgets you when you leave. Nothing is sent before somebody agreed to the terms (legal.js).
(function () {
    'use strict';
    const Y = window.__YETI__;
    if (!Y || Y.__online) return;
    Y.__online = true;
    const SERVER = 'https://yeti-badges-server.onrender.com';
    const G = () => Y.game();
    const low = s => String(s || '').trim().toLowerCase();
    const plain = raw => Y.strip(raw).replace(/\s+/g, ' ').trim();

    // the name other players see, so a nickname stays a nickname
    function myName() {
        try {
            const g = G(), p = g.player, d = g.playerList.playerDataMap.get(p.id);
            return plain((d && (d.name || d.username)) || p.name || (p.profile && p.profile.username) || '');
        } catch (e) { return ''; }
    }
    function myKey() {
        let k = Y.data('netKey');
        if (!k) { k = [...crypto.getRandomValues(new Uint8Array(24))].map(b => b.toString(36).padStart(2, '0')).join('').slice(0, 40); Y.data('netKey', k); }
        return k;
    }
    function address() {
        const u = String(mod.o.server || SERVER).trim().replace(/\/+$/, '');
        return /^https:\/\/[^\s/]+/i.test(u) || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(u) ? u : '';
    }

    const list = new Map();   // lower-case name -> { n, skin, c: cape, h: hat, f: name style, e: emote, at: when it started }
    const S = { sid: '', live: null, said: false, last: 0, next: 0, old: 0, busy: false };
    const changed = () => Y.emit('others');
    // "120,90": how big somebody's cape and hat are
    const sizes = v => { const m = /^(\d{2,3}),(\d{2,3})$/.exec(v || ''); return m ? m.slice(1).map(x => Math.min(150, Math.max(50, +x)) / 100) : null; };
    const put = p => {
        if (!p || typeof p.n !== 'string') return;
        const text = v => typeof v === 'string' ? v : '', o = list.get(low(p.n)) || { e: '', at: 0 };
        list.set(low(p.n), Object.assign(o, { n: p.n, skin: text(p.skin), c: text(p.c), h: text(p.h), f: text(p.f), z: sizes(p.z), b: /^[0-9a-f]{6}$/.test(p.b || '') ? p.b : '' }));
        return o;
    };
    const send = (path, body) => fetch(address() + path, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ n: myName(), s: S.sid, k: myKey(), ...body }), credentials: 'omit', cache: 'no-store' });

    function look() {
        const e = Y.cosmetics ? Y.cosmetics.shown() : {};
        return { skin: e.skin || '', c: e.cape || '', h: e.hat || '', f: e.nameFx || '', z: e.size || '', t: place() };
    }
    // which game or planet this is, "game:skywars" or "planet:1234". Ratings belong to that
    function place() {
        try {
            const g = G(), id = g.currentPlanetId; if (id != null && /^\d{1,12}$/.test(id)) return 'planet:' + id;
            const c = String(g.serverInfo.serverCategory || '').toLowerCase().replace(/[^a-z0-9]/g, ''); return c.length > 1 && c !== 'planets' ? 'game:' + c : '';
        } catch (e) { return ''; }
    }
    function banned(b) {
        S.ban = { why: String(b.why || ''), until: +b.until || 0, again: Date.now() + 120000 };
        close(); Y.emit('banned', S.ban);
        if (Array.isArray(b.items)) Y.emit('me', { items: b.items });   // what you won still works, only nobody else sees it
    }
    async function hello() {
        S.last = Date.now();
        if (!mod.o.share || !S.sid || !myName()) return;
        const sid = S.sid;
        try { const r = await send('/look', look()); if (r.status === 403) { banned(await r.json()); return; } if (r.ok && sid === S.sid) { S.said = true; S.ban = null; Y.emit('me', await r.json()); } } catch (e) { /* asleep or offline, there's another try in a minute */ }
    }
    // servers from before cosmetics only know who is here
    async function names() {
        S.last = Date.now();
        const sid = S.sid, me = myName(), url = address();
        try {
            const r = mod.o.share && me ? await fetch(url + '/seen', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ n: me, s: sid }), credentials: 'omit', cache: 'no-store' })
                : await fetch(url + '/who?s=' + encodeURIComponent(sid), { credentials: 'omit', cache: 'no-store' });
            if (r.status === 403) { banned(await r.json()); return; }
            if (!r.ok) return;
            const j = await r.json();
            if (sid !== S.sid) return;
            list.clear(); for (const n of j.users || []) put({ n }); changed();
        } catch (e) { /* later */ }
    }
    function open(sid) {
        S.sid = sid; S.said = false; list.clear();
        if (Date.now() < S.old) { names(); return; }
        const es = S.live = new EventSource(address() + '/live?s=' + encodeURIComponent(sid));
        const on = (type, f) => es.addEventListener(type, ev => { if (S.live !== es) return; try { f(JSON.parse(ev.data)); } catch (e) { Y.WARN('online', e); } });
        on('all', all => {
            list.clear();
            for (const p of all) { const o = put(p); if (o && p.e) { o.e = String(p.e); o.at = Date.now() - (+p.a || 0) * 1000; } }
            changed(); hello();
        });
        on('look', p => { put(p); changed(); });
        on('bye', p => { list.delete(low(p.n)); changed(); if (low(p.n) === low(myName())) hello(); });   // thrown out? The answer to hello says why
        on('emote', p => { const o = list.get(low(p.n)); if (o) { o.e = String(p.e || ''); o.at = Date.now(); Y.emit('others-emote'); } });
        on('gift', p => { if (low(p.n) === low(myName())) hello(); });
        on('kit', p => { if (low(p.n) === low(myName())) Y.emit('kit'); });
        on('hub', () => Y.emit('hub-changed'));
        on('say', d => { if (d && d.text) Y.emit('say', String(d.text).slice(0, 200)); });
        on('banned', banned);
        // a short hiccup is retried by the browser itself, this is for a server that said no
        es.onerror = () => { if (es.readyState === 2 && S.live === es) { S.live = null; S.old = Date.now() + 600000; names(); } };
    }
    function close() {
        if (S.live) { S.live.close(); S.live = null; }
        if (S.said) { try { navigator.sendBeacon(address() + '/bye', JSON.stringify({ n: myName() || S.name, s: S.sid, k: myKey() })); } catch (e) {} }
        S.said = false; S.sid = '';
        if (list.size) { list.clear(); changed(); }
    }
    const allowed = () => !Y.legal || Y.legal.ok();
    Y.on('tick', () => {
        let sid = '';
        if (mod._on && allowed() && address() && Y.inWorld()) { try { sid = String(G().serverInfo.serverId || ''); } catch (e) { /* loading */ } }
        if (sid && !myName()) return;
        if (sid) S.name = myName();
        if (S.sid && sid !== S.sid) close();
        if (!sid) return;
        if (S.ban && Date.now() < S.ban.again) return;
        if (!S.sid) { open(sid); return; }
        if (Date.now() - S.last > 60000) (S.live ? hello : names)();
    });
    Y.on('leave', close);
    window.addEventListener('pagehide', close);

    // Who agreed to the terms, and when somebody took it back. Venin sees that in the Control Panel.
    // termsSent is what the server already knows: lower-case name -> [name, version]
    let nextTerms = 0;
    const sent = () => Y.data('termsSent') || {};
    const termsTo = body => fetch(address() + '/agree', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ k: myKey(), ...body }), credentials: 'omit', cache: 'no-store', keepalive: true }).then(r => r.ok, () => false);
    async function tellTerms() {
        if (!Y.legal || !address() || Date.now() < nextTerms) return;
        const t = Y.data('terms') || {}, all = sent();
        if (t.v === Y.legal.version) {
            const n = Y.inWorld() && Y.legal.using().length ? myName() : '';
            if (!/^[A-Za-z0-9_.]{1,32}$/.test(n) || (all[low(n)] || [])[1] === t.v) return;
            nextTerms = Date.now() + 300000;
            if (await termsTo({ n, v: t.v, on: t.on, yes: true })) { Y.data('termsSent', Object.assign(sent(), { [low(n)]: [n, t.v] })); nextTerms = 0; }
        } else if (t.off && Object.keys(all).length) {
            nextTerms = Date.now() + 300000;
            for (const id in all) if (await termsTo({ n: all[id][0], on: t.off, yes: false })) { const left = sent(); delete left[id]; Y.data('termsSent', left); }
        }
    }
    Y.on('terms', () => { nextTerms = 0; tellTerms(); });
    setInterval(tellTerms, 5407);

    // on the main menu nobody has a name yet, so there it's the last one, or the one from your account
    const name = () => { if (Y.inWorld() && myName()) return myName(); try { return S.name || plain(G().player.profile.username); } catch (e) { return S.name || ''; } };

    // asks what you won, once and only when you press the button. For everybody who has Yeti Online off
    async function mine() {
        const n = myName() || S.name; if (!n) { Y.toast('Join a world first, so it knows your name'); return; }
        if (!allowed()) { Y.toast('Agree to the terms first'); Y.menu.open('legal'); return; }
        try {
            const r = await fetch(address() + '/mine', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ n, k: myKey() }), credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(90000) });
            const j = await r.json().catch(() => ({}));
            if (!r.ok) { Y.toast(r.status === 409 ? 'Somebody else is using your name right now' : 'That didn\'t work, try again in a minute'); return; }
            const had = (Y.data('earned') || []).length;
            Y.emit('me', j);
            if ((j.items || []).length <= had) Y.toast(j.items && j.items.length ? 'You already have everything you won' : 'Nothing there for ' + n);
        } catch (e) { Y.toast('Could not reach the Yeti server'); }
    }
    // A new size goes out once you let go of the slider, and again after 5 seconds at the earliest. The server holds
    // everybody to that too, so nobody can make their cape jump around for the others.
    let soon = 0, sized = 0;
    const dressed = k => {
        const wait = /Size$/.test(k) ? Math.max(700, sized + 5000 - Date.now()) : 700;
        clearTimeout(soon); soon = setTimeout(() => { if (wait >= 700 && /Size$/.test(k)) sized = Date.now(); if (S.live) hello(); }, wait);
    };
    Y.on('equip', dressed);
    Y.on('mod', m => { if (/^(yetiskin|yeticape|yetihat|namecolor)$/.test(m.id)) dressed(); });

    // the other YetiClient players in this world: [their line in the tab list, what they have on, their model if they're close enough]
    function everyone() {
        const out = [];
        if (!list.size || !mod._on) return out;
        try {
            const g = G(), me = g.player.id;
            for (const [id, d] of g.playerList.playerDataMap) {
                const p = +id !== me && d && list.get(low(plain(d.name || d.username))); if (!p) continue;
                const e = g.world.entities.get(+id); out.push([d, p, e && e.mesh && e.mesh.body ? e.mesh : null]);
            }
        } catch (e) { /* between worlds */ }
        return out;
    }
    const around = () => everyone().filter(x => x[2]).map(x => [x[2], x[1]]);   // only the ones you can see
    const mod = Y.define({
        id: 'online', name: 'Yeti Online', icon: 'users', cat: 'visual', defaultOn: true,
        desc: 'Other YetiClient players see your Yeti skin, cape, hat and emotes, and you see theirs. News, events and ratings need it too.',
        options: [
            { id: 'share', label: 'Show mine to others', desc: 'Sends your name, your world and what you wear to the Yeti server.', type: 'bool', def: true },
            { id: 'skins', label: 'Their Yeti skins', desc: 'Off shows the skin they have in Miniblox.', type: 'bool', def: true },
            { id: 'capes', label: 'Their capes', type: 'bool', def: true },
            { id: 'hats', label: 'Their hats', type: 'bool', def: true },
            { id: 'sizes', label: 'Their cape and hat sizes', desc: 'Off shows them all in the normal size.', type: 'bool', def: true },
            { id: 'names', label: 'Their name styles', type: 'bool', def: true },
            { id: 'emotes', label: 'Their emotes', type: 'bool', def: true },
            { id: 'server', label: 'Server', desc: 'Only for people who host their own.', type: 'text', def: '', placeholder: 'yeti-badges-server.onrender.com', width: 230 }
        ],
        disable() { close(); },
        onOption(id) { if (id === 'share' || id === 'server') { S.old = 0; close(); } changed(); }
    });
    // these two used to belong to the badges
    const was = Y.store.d.opt.badges;
    if (was && !Y.data('onlineMoved')) { if (was.share === false) Y.mods.setOpt(mod, 'share', false); if (was.server) Y.mods.setOpt(mod, 'server', was.server); }
    Y.data('onlineMoved', true);

    Y.online = {
        list, around, everyone, state: S, name, myName, myKey, hello, place, address, mine,
        shows: what => mod._on && !!mod.o[what],
        has: name => mod._on && list.has(low(name)),
        look: name => mod._on ? list.get(low(name)) : undefined,
        emote(id) { if (S.live && S.said && mod.o.share) send('/emote', { e: id || '' }).catch(() => {}); }
    };
})();
