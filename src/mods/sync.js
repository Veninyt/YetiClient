/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// Desync Fix: water and lava that isn't really there, golden apples that don't count, and chunks that got out of step.
// Miniblox shows some things before its server agreed to them. Here the server always has the last word.
(function () {
    'use strict';
    const Y = window.__YETI__;
    if (!Y || Y.__sync) return;
    Y.__sync = true;
    const { now } = Y;
    const G = () => Y.game();
    const P = () => { const g = G(); return g && g.player; };
    const ping = () => { const g = G(), p = g && g.resourceMonitor && g.resourceMonitor.filteredPing; return p > 0 && p < 5000 ? p : 120; };

    const mod = Y.define({
        id: 'desync', name: 'Desync Fix', item: 'target', cat: 'utility', defaultOn: true,
        desc: 'Fixes ghost water and lava, and food that doesn\'t count when you are fast.',
        options: [
            { id: 'liquid', label: 'Remove ghost water and lava', desc: 'Takes back what the server never placed, and gives you the bucket back.', type: 'bool', def: true },
            { id: 'food', label: 'Finish the last bite', desc: 'If you let go or switch items a moment too early, it waits for the server to count it.', type: 'bool', def: true },
            { id: 'keep', label: 'Keep eating when the item updates', desc: 'Picking something up doesn\'t start the bite over.', type: 'bool', def: true }],
        keys: { reload: { label: 'Reload the chunks around you', def: '', ctx: 'world', down: () => refresh() } },
        extraRows(into, ui) { into.appendChild(ui.buttonsRow('Load the chunks around you again', 'For blocks that look wrong.', [{ label: 'Reload', onClick: refresh }])); }
    });

    // water and lava
    // Using a bucket sends no position, the server looks for the block itself. While you move or turn it can end up on another
    // one than your game did, or on none at all. So everything your game changes by itself is a guess until the server answers.
    const spots = new Map();   // "x,y,z" -> { pos, chunk, known: what the server has there, held, list: the guesses since then }
    let collecting = null, bills = [], acks = false;
    const keyOf = p => p.x + ',' + p.y + ',' + p.z;
    const liquidOf = st => { try { const n = st.getBlock().name; return /water|lava/.test(n) ? (/water/.test(n) ? 'water' : 'lava') : ''; } catch (e) { return ''; } };
    const isBucket = st => !!st && !!st.item && /bucket$/.test(st.item.name) && st.item.name !== 'milk_bucket';
    const chunkAt = (w, pos) => { try { return w.getChunk(pos); } catch (e) { return null; } };
    const idAt = (w, pos) => { try { return w.getBlockState(pos).id; } catch (e) { return -1; } };
    Y.on('leave', () => { spots.clear(); collecting = null; bills = []; acks = false; wet = null; });

    let serverUpdate = null;
    function hookWorld(w) {
        if (!w || w.__ytSync || typeof w.setBlockState !== 'function' || typeof w.handleBlockUpdate !== 'function') return;
        const set = w.setBlockState, update = serverUpdate = w.handleBlockUpdate;
        w.setBlockState = function (pos, state) {
            if (collecting && pos) { try { collecting.push({ pos, was: this.getBlockState(pos), now: state }); } catch (e) { /* not loaded */ } }
            return set.apply(this, arguments);
        };
        w.handleBlockUpdate = function (e) {
            if (spots.size && e && fromServer(this, e)) return;
            return update.apply(this, arguments);
        };
        Object.defineProperty(w, '__ytSync', { value: true });
    }
    // true: don't show it, something newer you did there is still on its way
    function fromServer(w, e) {
        const s = spots.get(keyOf(e));
        if (!s) { elsewhere(w, e); return false; }
        const last = s.list[s.list.length - 1], i = s.list.findIndex(g => g.id === e.id);
        if (chunkAt(w, s.pos) !== s.chunk || idAt(w, s.pos) !== last.id) { spots.delete(keyOf(e)); return false; }
        if (i >= 0) s.list.splice(0, i + 1);                                  // a right guess
        else if (e.id === (s.known.e || s.known.state).id) s.list.shift();    // nothing changed there: the server said no
        s.known = { e }; s.held = true;
        if (s.list.length) return true;
        spots.delete(keyOf(e));
        return false;
    }
    // the server put your water or lava next to where it looked like it went, so the first one was never there
    function elsewhere(w, e) {
        const p = P(); if (!p || !p.pos || Math.hypot(e.x + 0.5 - p.pos.x, e.y - 1 - p.pos.y, e.z + 0.5 - p.pos.z) > 8) return;
        let from = null, at = 0;
        for (const s of spots.values()) s.list.forEach((g, i) => { if (g.liquid && g.id === e.id && (!from || g.at < from.list[at].at)) { from = s; at = i; } });
        if (!from) return;
        const shown = from.list[from.list.length - 1].id;
        from.list.splice(0, at + 1);
        if (!from.list.length) { spots.delete(keyOf(from.pos)); showKnown(w, from, shown); }
        if (wet) wet.at.push({ x: e.x, y: e.y, z: e.z });
    }
    function showKnown(w, s, shown) {
        if (chunkAt(w, s.pos) !== s.chunk) return false;                      // the chunk came in again, so it is right already
        const cur = idAt(w, s.pos), want = (s.known.e || s.known.state).id;
        if (cur === want || (!s.held && cur !== shown)) return false;
        if (s.known.e) serverUpdate.call(w, s.known.e); else w.setBlockState(s.pos, s.known.state);
        return true;
    }
    function hookItems() {
        const C = Y.items.ItemStack, pr = C && C.prototype;
        if (!pr) { Y.items.load(); return; }
        if (pr.__ytSync || typeof pr.useItemRightClick !== 'function') return;
        const use = pr.useItemRightClick;
        pr.useItemRightClick = function (world, player) {
            const me = P();
            if (!mod._on || !mod.o.liquid || player !== me || !world || world.isServer || !isBucket(this)) return use.apply(this, arguments);
            const before = this.clone(), slot = me.inventory.currentItem, off = me.pendingUseHand === 1, mine = collecting = [];
            let out;
            try { out = use.apply(this, arguments); } finally { collecting = null; }
            for (const c of mine) {
                if (!c.was || !c.now || !liquidOf(c.was) && !liquidOf(c.now)) continue;
                const k = keyOf(c.pos), chunk = chunkAt(world, c.pos);
                let s = spots.get(k);
                if (!s || s.chunk !== chunk) spots.set(k, s = { pos: c.pos, chunk, known: { state: c.was }, held: false, list: [] });
                s.list.push({ id: c.now.id, liquid: !!liquidOf(c.now), at: now(), seq: me.inputSequenceNumber, ack: 0, stack: this, before, after: out, slot, off });
                if (!wet) wet = { at: [], seen: null, q: new c.pos.constructor(0, 0, 0) };
                wet.at.push({ x: c.pos.x, y: c.pos.y, z: c.pos.z }); wet.next = now() + 1200;
            }
            return out;
        };
        Object.defineProperty(pr, '__ytSync', { value: true });
    }
    // Servers that move you by your keys say which ones they already did. A bucket is used in between, so once they are past
    // it and no block came with that, there won't be one. The others don't say it, there it's the ping and a bit.
    function answered(g, t) {
        const p = P(), list = p && p.pendingInputs;
        if (acks && list && p.inputSequenceNumber > g.seq) {
            if (!g.ack && !list.some(i => i.sequenceNumber <= g.seq + 1)) g.ack = t;
            return !!g.ack && t - g.ack > 150;
        }
        return t - g.at > Math.max(250, ping() * 1.5 + 150);
    }
    function settle() {
        const g = G(), p = P(), w = g.world, t = now();
        if (p && p.pendingInputs && p.pendingInputs.length) acks = true;
        for (const [k, s] of spots) {
            const last = s.list[s.list.length - 1];
            if (!refused(p, last) && !answered(last, t)) continue;
            spots.delete(k);
            if (!mod._on || !w) continue;
            if (!showKnown(w, s, last.id)) continue;
            if (!s.held) again(s.pos);
            bills.push({ first: s.list[0], last, due: last.at + Math.max(900, ping() * 3 + 500) });
        }
        if (bills.length) bills = bills.filter(b => { if (t < b.due) return true; giveBack(p, b); return false; });
        if (wet && !spots.size && t > wet.next) leftovers(w, t);
    }
    // your bucket is full again and that wasn't you: the server didn't let you
    function refused(p, g) {
        if (!p || !g.liquid || g.off || p.abilities.creative || !g.after || g.after.item === g.before.item) return false;
        const st = p.inventory.main[g.slot];
        return !!st && st !== g.stack && st !== g.after && st.item === g.before.item;
    }
    // no answer and still the bucket your game made up: put back what you had
    function giveBack(p, b) {
        const inv = p && p.inventory; if (!mod._on || !inv || p.abilities.creative || b.last.off || !b.last.after) return;
        if (inv.main[b.last.slot] !== b.last.after || b.last.after.item === b.first.before.item) return;
        inv.main[b.last.slot] = b.first.before; G().info.touchInventory();
    }
    // Water that flowed out dries up by itself. What still stands there a while later without anything feeding it isn't real.
    let wet = null;   // where you used a bucket: { at, next, seen, q: a position to look things up with }
    function leftovers(w, t) {
        const found = new Map(), look = (x, y, z) => { wet.q.set(x, y, z); const s = w.getBlockState(wet.q), l = liquidOf(s); return l ? { l, id: s.id, level: +s.getProp('level') || 0 } : null; };
        const around = wet.at.slice(-6), done = new Set();
        try {
            for (const c of around) for (let y = c.y - 5; y <= c.y + 1; y++) for (let x = c.x - 7; x <= c.x + 7; x++) for (let z = c.z - 7; z <= c.z + 7; z++) {
                const k = x + ',' + y + ',' + z; if (done.has(k)) continue; done.add(k);
                const b = look(x, y, z); if (!b || !b.level) continue;
                const up = look(x, y + 1, z); if (up && up.l === b.l) continue;
                if (b.level < 8 && [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([dx, dz]) => { const n = look(x + dx, y, z + dz); return n && n.l === b.l && (n.level >= 8 || n.level < b.level); })) continue;
                found.set(k, b);
            }
        } catch (e) { wet = null; return; }
        const still = wet.seen ? [...found].filter(([k, b]) => wet.seen.has(k) && wet.seen.get(k).id === b.id) : [];
        if (!found.size || still.length) {
            wet = null;
            const chunks = new Set(still.map(([k]) => { const [x, , z] = k.split(',').map(Number); return (x >> 4) + ',' + (z >> 4); }));
            for (const c of [...chunks].slice(0, 4)) { try { ask(...c.split(',').map(Number)); } catch (e) { /* unloaded */ } }
            return;
        }
        // lava takes 1.5 seconds for every block, water a quarter of that
        wet.seen = found; wet.next = t + ([...found.values()].some(b => b.l === 'lava') ? 3500 : 1000);
        if ((wet.tries = (wet.tries || 0) + 1) > 12) wet = null;
    }

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    // asks the server for a chunk once more, past Miniblox's own chunk cache
    let asked = 0;
    function ask(cx, cz) {
        const cm = G().chunkManager, rm = G().chunkRenderManager;
        if (!cm || typeof cm.requestChunk !== 'function' || !rm || !rm.meshes) return false;
        for (const m of rm.meshes.values()) if (m.pos && m.pos.x === cx && m.pos.z === cz) { cm.requestChunk(m.pos, true); return true; }
        return false;
    }
    function again(pos) { if (now() - asked < 4000) return; asked = now(); try { ask(pos.x >> 4, pos.z >> 4); } catch (e) { Y.WARN('chunk again', e); } }
    function refresh() {
        const p = P(); if (!p || !Y.inWorld()) return Y.toast('Join a world first');
        if (now() - asked < 5000) return Y.toast('Wait a moment before you do that again');
        asked = now();
        const cx = Math.floor(p.pos.x) >> 4, cz = Math.floor(p.pos.z) >> 4, list = [];
        for (let x = -2; x <= 2; x++) for (let z = -2; z <= 2; z++) list.push([cx + x, cz + z, x * x + z * z]);
        list.sort((a, b) => a[2] - b[2]);
        const next = () => { if (!Y.inWorld()) return; for (const c of list.splice(0, 5)) { try { ask(c[0], c[1]); } catch (e) { /* unloaded */ } } if (list.length) setTimeout(next, 200); };
        next();
        Y.toast('Loading the chunks around you again');
    }
    Y.reloadChunks = refresh;

    // food
    // The server finishes a bite, not your game. It runs about one ping behind, so letting go right when the animation ends
    // is too early for it. The last bite holds on until the server says it's done.
    let holding = null, through = false;   // through: waited long enough, don't hold it a second time
    const eating = p => { const s = p && p.itemInUse; if (!s) return false; try { const a = s.item.getItemUseAction(s); return a === 1 || a === 2; } catch (e) { return false; } };
    const lastBite = p => mod._on && mod.o.food && eating(p) && p.itemInUseCount <= Math.min(8, 2 + Math.ceil(ping() / 50));
    function letGo(done) {
        const h = holding; if (!h) return; holding = null;
        clearTimeout(h.timer);
        const g = G(), p = P(); if (!g || !p) return;
        if (h.slot != null) { through = true; try { p.inventory.currentItem = h.slot; } finally { through = false; } g.info.selectedSlot = h.slot; }
        if (h.release && !done && p.itemInUse && !g.controller.rightClick) h.release.call(g.controller, p);
    }
    function hold(what) {
        if (!holding) holding = { timer: setTimeout(() => letGo(false), Math.min(600, ping() + 250)) };
        Object.assign(holding, what);
    }
    function hookPlayer(p) {
        if (!p || !p.inventory) return;
        if (!p.__ytSync && typeof p.handleStatusUpdate === 'function') {
            const status = p.handleStatusUpdate;
            p.handleStatusUpdate = function (e) { const r = status.apply(this, arguments); if (e === 9 && holding) letGo(true); return r; };
            Object.defineProperty(p, '__ytSync', { value: true });
        }
        const inv = p.inventory, d = Object.getOwnPropertyDescriptor(inv, 'currentItem');
        if (!inv.__ytSync && d && d.configurable && 'value' in d) {
            let slot = d.value;
            Object.defineProperty(inv, 'currentItem', {
                configurable: true, enumerable: true, get: () => slot,
                set(v) { if (v !== slot && !through && inv === (P() || {}).inventory && lastBite(P())) { hold({ slot: v > 8 ? 0 : v < 0 ? 8 : v }); return; } slot = v; }
            });
            Object.defineProperty(inv, '__ytSync', { value: true });
        }
    }
    function hookController(c) {
        if (!c || c.__ytSync || typeof c.onStoppedUsingItem !== 'function') return;
        const stop = c.onStoppedUsingItem;
        c.onStoppedUsingItem = function (p) { if (p === P() && lastBite(p)) { hold({ release: stop }); return; } return stop.apply(this, arguments); };
        Object.defineProperty(c, '__ytSync', { value: true });
    }
    // The server sends your held item again when its count changes. Miniblox takes that for a new item and starts over.
    function hookInfo(info) {
        if (!info || info.__ytSync || typeof info.touchInventory !== 'function') return;
        const touch = info.touchInventory;
        const mine = function () {
            try {
                const p = P(), use = p && p.itemInUse;
                if (use && mod._on && mod.o.keep && eating(p) && p.itemInUseSlot === p.inventory.currentItem && p.itemInUseCount > 4) {
                    const st = p.inventory.main[p.itemInUseSlot];
                    if (st && st !== use && st.item === use.item && st.stackSize >= use.stackSize) p.itemInUse = st;
                }
            } catch (e) { /* not my problem */ }
            const out = touch.apply(this, arguments);
            if (spots.size) { try { settle(); } catch (e) { /* the next tick does it */ } }
            return out;
        };
        Object.defineProperty(info, 'touchInventory', { value: mine, configurable: true, writable: true });
        Object.defineProperty(info, '__ytSync', { value: true });
    }

    Y.on('tick', () => {
        const g = G(); if (!g || !Y.inWorld()) return;
        try { hookWorld(g.world); hookItems(); hookPlayer(g.player); hookController(g.controller); hookInfo(g.info); settle(); } catch (e) { if (!Y.__syncBad) { Y.__syncBad = true; Y.WARN('desync fix', e); } }
    });
    Y.on('leave', () => { if (holding) { clearTimeout(holding.timer); holding = null; } });
})();
