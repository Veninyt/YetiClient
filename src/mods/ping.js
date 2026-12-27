/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// Ping Fixer
// Nothing here changes what goes to the server or when: your hits leave the moment you click, like always. It changes how long
// your own game makes you wait. Fight packets don't queue behind chunks, and players on a bad connection get their steps spread
// over the time they really take. The flash and the sound of a hit stay with the server's answer. Showing them on the click was
// tried in 1.13.0, and with fast clicking you heard hits twice.
(function () {
    'use strict';
    const Y = window.__YETI__;
    if (!Y || Y.ping) return;
    const { now } = Y, G = () => Y.game();
    const mod = Y.define({
        id: 'pingfix', name: 'Ping Fixer', item: 'ender_pearl', cat: 'utility', defaultOn: true,
        desc: 'Makes fights feel better when you or the other player have a high ping.',
        options: [
            { id: 'first', label: 'Fight data first', desc: 'Hits, health and players go before chunks while you fight.', type: 'bool', def: true },
            { id: 'smooth', label: 'Smooth out laggy players', type: 'bool', def: true }]
    });
    const ping = () => { const g = G(), p = g && g.resourceMonitor && g.resourceMonitor.filteredPing; return p > 0 && p < 5000 ? p : 80; };
    let till = 0;
    const fight = () => now() < till;
    Y.hitTries = () => 6 + Math.ceil(ping() / 50);   // how long the hit counters wait for the server's answer

    // Fight data first. New chunks that come in during a fight wait for a quiet frame, everything about players goes on. What
    // could need one of those chunks (a block in it, somebody spawning, you getting moved) puts them all in first.
    const PASS = new Set(['EntityStatus', 'EntityVelocity', 'EntityPositionAndRotation', 'EntityRelativePositionAndRotation', 'EntityAction', 'EntityMetadata', 'EntityEquipment', 'EntityEffect', 'RemoveEntityEffect', 'EntityProperties', 'DestroyEntities', 'DamageIndicator', 'UpdateHealth', 'PlayerReconciliation', 'Animation', 'Emote', 'SoundEffect', 'StopSound', 'Particles', 'Message', 'Title', 'Pong', 'TimeUpdate', 'SetSlot', 'WindowItems', 'WindowProperty', 'SetExperience', 'PlayerList', 'PlayerListPing', 'PlayerListDelta', 'Scoreboard', 'UpdateScoreboard', 'Leaderboard', 'UpdateLeaderboard', 'ApplyRecoil', 'ScreenFlash', 'ChunkData', 'ChunkUnchanged'].map(n => 'CPacket' + n));
    const queue = [];
    const away = c => { const p = G().player; return Math.max(Math.abs(c.x - (Math.floor(p.pos.x) >> 4)), Math.abs(c.z - (Math.floor(p.pos.z) >> 4))); };
    const next = () => { const q = queue.shift(); try { q.done(q.run()); } catch (e) { q.done(); Y.WARN('chunk', e); } };
    const flush = () => { while (queue.length) next(); };
    function packet(name, p) {
        if (!queue.length || PASS.has(name)) return;
        if (name === 'CPacketBlockUpdate' && p) { const b = p.pos || p; if (Number.isFinite(b.x) && !queue.some(q => q.x === Math.floor(b.x) >> 4 && q.z === Math.floor(b.z) >> 4)) return; }
        flush();
    }
    Y.on('frame', () => {
        if (!queue.length) return;
        const t0 = now(), busy = fight() && mod._on;
        if (busy && t0 - queue[0].t < 80) return;
        do next(); while (queue.length && now() - t0 < (busy ? 2 : 6));
    });
    function hookChunks(cm) {
        if (!cm || cm.__ytPing || typeof cm.handlePacketChunkData !== 'function') return;
        const data = cm.handlePacketChunkData, ask = cm.requestChunk;
        cm.handlePacketChunkData = function (t) {
            if (!mod._on || !mod.o.first || !fight() || away(t) < 3 || document.hidden) return data.apply(this, arguments);
            const a = arguments; return new Promise(done => queue.push({ x: t.x, z: t.z, t: now(), done, run: () => data.apply(this, a) }));
        };
        // far away chunks come in a few at a time, so they don't fill up your connection. With a high ping one by one was too slow
        if (typeof ask === 'function') cm.requestChunk = function (c, must) {
            if (!must && mod._on && mod.o.first && fight() && away(c) > 3 && this.requestedChunks.size >= Math.ceil((ping() + 50) / 100)) return;
            return ask.apply(this, arguments);
        };
        Object.defineProperty(cm, '__ytPing', { value: true });
    }
    let sock = null, S = null;
    async function hookSocket() {
        if (!S) { const n = await Y.importModule(await Y.indexReady()); S = Y.exportsOf(n).find(v => typeof v === 'function' && typeof v.sendPacket === 'function' && 'netSim' in v); }
        if (!S || !S.socket || S.socket === sock || !S.socket.onAny) return;
        sock = S.socket; sock.onAny(packet);
    }

    // Laggy players. The game always takes 3 ticks to get somebody to their next spot. If their steps come every 250 ms they
    // run, stop, run, stop. So it takes as long as their steps are apart, which is still only where the server says they are.
    const steps = new WeakMap();
    function ticks(e, x, y, z) {
        let s = steps.get(e); const t = now();
        if (!s) { steps.set(e, { t, x, y, z, gaps: [], moving: false }); return 3; }
        const d = (x - s.x) ** 2 + (y - s.y) ** 2 + (z - s.z) ** 2, gap = t - s.t, moving = d > 1e-4;
        s.x = x; s.y = y; s.z = z;
        if (gap < 15) return s.n || 3;   // came in together with the last one
        if (moving && s.moving && gap < 700) { s.gaps.push(gap); if (s.gaps.length > 12) s.gaps.shift(); }
        s.t = t; s.moving = moving;
        if (d > 36 || s.gaps.length < 6) return (s.n = 3);
        const g = s.gaps.slice().sort((a, b) => a - b)[Math.floor(s.gaps.length * 0.75)];
        return (s.n = Math.max(3, Math.min(6, Math.ceil((g - 10) / 50))));
    }
    function hookSteps() {
        const g = G(), me = g.world.entities.get(g.player.id), C = me && me !== g.player && Object.getPrototypeOf(me);
        if (!C || C.__ytPing || !Object.prototype.hasOwnProperty.call(C, 'setPositionAndRotation2')) return;
        const set = C.setPositionAndRotation2;
        C.setPositionAndRotation2 = function (x, y, z, yaw, pitch, n) {
            if (n === 3 && mod._on && mod.o.smooth) n = ticks(this, x, y, z);
            return set.call(this, x, y, z, yaw, pitch, n);
        };
        Object.defineProperty(C, '__ytPing', { value: true });
    }

    Y.on('join', () => { till = 0; });
    Y.on('leave', () => { queue.length = 0; });
    Y.on('tick', () => {
        if (!Y.inWorld()) return;
        const g = G(), c = g.controller;
        try {
            if (c && !c.__ytPing && typeof c.attackEntity === 'function') {
                const attack = c.attackEntity;
                c.attackEntity = function () { till = now() + 1500; return attack.apply(this, arguments); };
                Object.defineProperty(c, '__ytPing', { value: true });
            }
            const p = g.player;
            if (!p.__ytPing && typeof p.handleStatusUpdate === 'function') {
                const status = p.handleStatusUpdate;
                p.handleStatusUpdate = function (n) { if (n === 2) till = now() + 1500; return status.apply(this, arguments); };
                Object.defineProperty(p, '__ytPing', { value: true });
            }
            hookChunks(g.chunkManager); hookSteps(); hookSocket().catch(() => {});
        } catch (e) { if (!mod.bad) { mod.bad = true; Y.WARN('ping fixer', e); } }
    });
    Y.inFight = () => mod._on && mod.o.first && fight();
    Y.ping = { fight, queue, steps };
})();
