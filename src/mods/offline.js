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
    if (!Y || Y.mods.get('offline')) return;

    function again() {
        const g = Y.game(), p = g && g.party;
        if (p && p.connected && !p.inParty && typeof p.recycleConnection === 'function') p.recycleConnection();
    }
    const mod = Y.define({
        id: 'offline', name: 'Appear Offline', item: 'ender_eye', cat: 'utility', defaultOn: false,
        desc: 'Your friends don\'t get a message when you come online, and in the friends list of other YetiClient players you stay offline (needs Yeti Online). Friends without YetiClient can still see which world you are in.',
        enable() { again(); tell(); }, disable() { again(); tell(); }
    });

    const send = WebSocket.prototype.send;
    WebSocket.prototype.send = function (data) {
        if (typeof data === 'string' && mod._on && data.startsWith('40{')) data = data.replace('"hidePresence":false', '"hidePresence":true');
        return send.call(this, data);
    };

    const online = () => { const m = Y.mods.get('online'); return !!(Y.online && m && m._on && Y.online.address() && (!Y.legal || Y.legal.ok())); };
    const hashes = new Map();
    async function hash(id) {
        if (!hashes.has(id)) hashes.set(id, [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('offline ' + id)))].slice(0, 16).map(b => b.toString(16).padStart(2, '0')).join(''));
        return hashes.get(id);
    }
    const myId = () => { try { return Y.game().player.profile.uuid || ''; } catch (e) { return ''; } };

    let told = '', at = 0;
    const post = (u, on) => fetch(Y.online.address() + '/hide', { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ k: Y.online.myKey(), u, on }), credentials: 'omit', cache: 'no-store', keepalive: true });
    async function tell() {
        if (!Y.online || !Y.online.address()) return;
        const id = mod._on && online() ? myId() : '';
        at = Date.now();
        try {
            if (told && told !== id) { const old = told; told = ''; await post(await hash(old), false); }
            if (id) { const r = await post(await hash(id), true); if (r.ok) told = id; }
        } catch (e) {}
    }
    setInterval(() => { if (mod._on ? Date.now() - at > (told ? 120000 : 20000) || told !== myId() && Date.now() - at > 5000 : told) tell(); }, 3000);

    let hidden = new Map(), asked = 0, full = null;
    async function look() {
        if (!online()) { hidden = new Map(); return; }
        if (Date.now() - asked < 20000) return;
        asked = Date.now();
        try {
            const r = await fetch(Y.online.address() + '/hidden', { credentials: 'omit', cache: 'no-store', signal: AbortSignal.timeout(2500) });
            if (r.ok) hidden = new Map(await r.json());
        } catch (e) {}
    }
    async function clean(s) {
        if (s && s.active) full = s; else if (!s || !s.unchanged || !full) return s;
        const list = full.active.map(f => ({ ...f }));
        for (const f of list) {
            const from = f.uuid && (f.liveServerId || f.liveServerName) && hidden.get(await hash(f.uuid)); if (!from) continue;
            const seen = Date.parse(f.lastSeen) || from;
            Object.assign(f, { liveServerName: '', liveServerId: '', joinable: false, joinTime: 0, away: false, lastSeen: new Date(Math.min(seen, from)).toISOString() });
        }
        return { ...full, active: list };
    }
    (async () => {
        const c = await Y.part(v => typeof v === 'function' && Object.prototype.hasOwnProperty.call(v, 'userRequest'));
        if (!c || c.__ytOffline) return;
        c.__ytOffline = true;
        const ask = c.userRequest;
        c.userRequest = function (path, body, ...more) {
            if (path !== '/friends/status') return ask.call(this, path, body, ...more);
            return look().then(() => ask.call(this, path, full ? body : {}, ...more)).then(clean);
        };
    })().catch(e => Y.WARN('offline', e));
})();
