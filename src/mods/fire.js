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
    if (!Y || Y.__fire) return;
    Y.__fire = true;
    const { clamp, esc, h } = Y;
    const G = () => Y.game();
    const P = () => { const g = G(); return g && g.player; };
    const S = () => Y.settings();
    const deg = r => r * 180 / Math.PI;
    const wrap180 = d => { d = ((d % 360) + 360) % 360; return d >= 180 ? d - 360 : d; };
    const titleCase = s => String(s || '').replace(/^minecraft:/, '').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
    const now = () => performance.now();
    const num = Y.num;

    const Ex = {
        items: null, stack: null, ctrl: null, hand: null, tried: 0,
        async load() {
            if (this.ctrl && this.items && this.stack && this.hand) return this;
            if (now() - this.tried < 3000) return this;
            this.tried = now();
            const u = await Y.indexReady(); if (!u) return this;
            try {
                const ns = await Y.importModule(u);
                for (const v of Y.exportsOf(ns)) {
                    try {
                        if (typeof v === 'function') {
                            if (!this.items && typeof v.getItemByName === 'function' && v.nameToItem) this.items = v;
                            else if (!this.stack && v.PB_EMPTY !== undefined && typeof v.fromProto === 'function') this.stack = v;
                        } else if (v && typeof v === 'object') {
                            if (!this.ctrl && typeof v.giveHotbarItem === 'function') this.ctrl = v;
                            else if (!this.hand && v.camera && v.camera.isCamera && 'fireMesh' in v) this.hand = v;
                        }
                    } catch (e) {}
                }
            } catch (e) { Y.WARN('exports', e); }
            return this;
        }
    };
    Y.on('settings', () => Ex.load());
    const creative = () => { try { const p = P(); return !!(p && p.mode && p.mode.isCreative && p.mode.isCreative()); } catch (e) { return false; } };
    const health = e => { try { if (typeof e.getHealth === 'function') return e.getHealth(); } catch (er) {} return num(e.health, NaN); };
    const looked = () => { if (!Ex.ctrl) Ex.load(); try { const o = Ex.ctrl && Ex.ctrl.objectMouseOver; return o && o.entity ? o.entity : null; } catch (e) { return null; } };
    Y.on('join', () => Ex.load());
    const camRig = () => { const g = G(); const c = g && g.gameScene && g.gameScene.camera; return c && c.parent && c.parent.parent ? { pitch: c.parent, yaw: c.parent.parent } : null; };
    const dimName = id => ({ '-1': 'Nether', 0: 'Overworld', 1: 'End', 2: 'Aether' })[id] || 'Dimension ' + id;
    const local = t => Y.chat.local(t);

    function pin(obj, prop, fn) {
        if (!obj) return null;
        const pins = obj.__ytPins || Object.defineProperty(obj, '__ytPins', { value: {}, enumerable: false }).__ytPins;
        if (pins[prop]) { pins[prop].fn = fn; pins[prop].on = true; return pins[prop]; }
        let v = obj[prop];
        const ctl = { on: true, fn };
        Object.defineProperty(obj, prop, { configurable: true, enumerable: true, get() { return ctl.on ? ctl.fn(v) : v; }, set(x) { v = x; } });
        ctl.release = () => { delete obj[prop]; obj[prop] = v; delete pins[prop]; };
        pins[prop] = ctl;
        return ctl;
    }
    const unpin = (obj, prop) => { if (obj && obj.__ytPins && obj.__ytPins[prop]) obj.__ytPins[prop].release(); };

    const hudMod = (def, render, hud) => {
        const m = Y.define(Object.assign({ cat: 'hud', defaultOn: false }, def));
        if (m) Y.hud.add(Object.assign({ id: def.id, mod: def.id, label: def.name, render: () => render(m) }, hud || {}));
        return m;
    };

    let frames = 0, acc = 0, worst = 0, fps = 0, low = 0, drawn = 0, gap = 0;
    Y.on('frame', dt => { const g = Y.game(), at = g && g.lastRenderTime; acc += dt; gap += dt; if (at === undefined || at !== drawn) { drawn = at; frames++; if (gap > worst) worst = gap; gap = 0; } if (acc >= 1) { fps = Math.round(frames / acc); low = worst > 0 ? Math.round(1 / worst) : fps; frames = 0; acc = 0; worst = 0; } });
    hudMod({ id: 'fps', name: 'FPS', item: 'clock', defaultOn: true, options: [{ id: 'low', label: 'Show the lowest FPS too', type: 'bool', def: false }] },
        m => fps + ' FPS' + (m.o.low ? ` <span class="yt-dim">low ${low}</span>` : ''), { anchor: 'tl', order: 1, every: 250 });

    const facing = yaw => {
        const i = ((Math.round(yaw / (Math.PI / 2)) % 4) + 4) % 4;
        return [['North', '-Z'], ['West', '-X'], ['South', '+Z'], ['East', '+X']][i];
    };
    hudMod({
        id: 'coords', name: 'Coordinates', item: 'compass', desc: 'Where you are and which way you look.', defaultOn: true,
        options: [{ id: 'facing', label: 'Direction', type: 'bool', def: true },
            { id: 'biome', label: 'Dimension name', type: 'bool', def: false }, { id: 'dec', label: 'Decimals', type: 'bool', def: false }]
    }, m => {
        const p = P(); if (!p || !p.pos) return null;
        const f = v => m.o.dec ? v.toFixed(1) : Math.floor(v);
        const lines = [`XYZ ${f(p.pos.x)} ${f(p.pos.y)} ${f(p.pos.z)}`];
        if (m.o.facing) { const fc = facing(num(p.yaw, 0)); lines.push(`${fc[0]} <span class="yt-dim">(${fc[1]})</span>`); }
        if (m.o.biome) { let dim = 0; try { dim = num(G().world.dimensionId, 0); } catch (e) {} lines.push(`<span class="yt-dim">${dimName(dim)}</span>`); }
        return lines.join('<br>');
    }, { anchor: 'tl', order: 2, every: 50 });

    hudMod({ id: 'day', name: 'Day Counter', item: 'clock', desc: 'Which day it is on the planet you are on.', options: [{ id: 'time', label: 'Show the time too', type: 'bool', def: false }] }, m => {
        const w = G() && G().world, t = w ? num(w.worldTime, NaN) : NaN; if (!(t >= 0)) return null;
        const min = Math.floor((t % 24000) * 0.06), two = n => String(n).padStart(2, '0');
        return `Day ${Math.floor(t / 24000) + 1}` + (m.o.time ? ` <span class="yt-dim">${two((Math.floor(min / 60) + 6) % 24)}:${two(min % 60)}</span>` : '');
    }, { anchor: 'tl', order: 5, every: 1000 });

    hudMod({ id: 'angle', name: 'Angle Display', item: 'arrow', desc: 'Shows your yaw and pitch.' }, () => {
        const p = P(); if (!p) return null;
        return `Yaw ${wrap180(180 - deg(num(p.yaw, 0))).toFixed(1)} / Pitch ${(-deg(num(p.pitch, 0))).toFixed(1)}`;
    }, { anchor: 'tl', order: 3, every: 50 });

    const dmgOf = s => { try { return num(typeof s.getItemDamage === 'function' ? s.getItemDamage() : s.itemDamage, 0); } catch (e) { return 0; } };
    const durOf = s => {
        try {
            const it = s.item;
            let max = 0;
            try { max = num(typeof s.getMaxDamage === 'function' ? s.getMaxDamage() : 0, 0); } catch (e) {}
            if (!(max > 0) && it) max = num(typeof it.getMaxDamage === 'function' ? it.getMaxDamage() : it.maxDurability, 0);
            if (!max || max <= 0) return null;
            try { if (typeof s.isItemStackDamageable === 'function' && !s.isItemStackDamageable()) return null; } catch (e) {}
            const d = dmgOf(s);
            const left = clamp(max - d, 0, max);
            return { left, max, pct: left / max };
        } catch (e) { return null; }
    };
    const durColor = p => p > 0.6 ? '#6fe06f' : p > 0.3 ? '#ffd24a' : '#ff6b6b';
    const isBowLike = s => !!(s && s.item && /(^|:)(bow|crossbow)$/.test(String(s.item.name)));
    const countArrows = inv => {
        let n = 0;
        try { for (const st of [...(inv.main || []), ...(inv.offHand || [])]) if (st && st.item && /arrow$/.test(String(st.item.name))) n += st.stackSize || 1; } catch (e) {}
        return n;
    };
    hudMod({
        id: 'armor', name: 'Armor Display', item: 'diamond_chestplate', desc: 'Shows your armor and held item.', defaultOn: true,
        options: [
            { id: 'layout', label: 'Layout', type: 'select', def: 'vertical', choices: [['vertical', 'Stacked'], ['horizontal', 'In a row']] },
            { id: 'size', label: 'Icon size', type: 'range', min: 16, max: 40, step: 2, def: 26, fmt: v => v + 'px' },
            { id: 'dura', label: 'Durability', type: 'select', def: 'number', choices: [['number', 'Number'], ['percent', 'Percent'], ['bar', 'Bar only'], ['none', 'Hidden']] },
            { id: 'bar', label: 'Bar under each icon', type: 'bool', def: true },
            { id: 'names', label: 'Item names', type: 'bool', def: false },
            { id: 'held', label: 'Held item', type: 'bool', def: true },
            { id: 'offhand', label: 'Offhand item', type: 'bool', def: true },
            { id: 'arrows', label: 'Arrow count while holding a bow', type: 'bool', def: true },
            { id: 'empty', label: 'Show while wearing nothing', type: 'bool', def: false }
        ]
    }, m => {
        const p = P(); if (!p || !p.inventory) return null;
        const inv = p.inventory, o = m.o, sz = o.size || 20, row = o.layout === 'horizontal';
        const list = [];
        let held = null; try { held = inv.getCurrentItem(); } catch (e) {}
        if (o.held && held && held.item) list.push(held);
        if (o.offhand) { const off = inv.offHand && inv.offHand[0]; if (off && off.item && off.stackSize !== 0) list.push(off); }
        const armor = [...(inv.armor || [])].filter(s => s && s.item);
        list.push(...armor);
        if (!armor.length && !o.empty && !(o.held && held && held.item)) return null;
        if (!list.length) return o.empty ? '<span class="yt-dim">No armor</span>' : null;
        const cells = list.map(s => {
            const d = durOf(s), col = d ? durColor(d.pct) : '#fff', count = s.stackSize > 1 ? s.stackSize : 0;
            const ic = Y.items.html(s, sz);
            let box;
            if (ic) {
                const bar = d && o.bar && d.pct < 1 ? `<span class="yt-durbar"><span style="width:${Math.max(1, Math.round(d.pct * 100))}%;background:${col}"></span></span>` : '';
                box = `<span class="yt-icbox" style="width:${sz}px;height:${sz}px">${ic}${bar}${count ? `<span class="yt-cnt">${count}</span>` : ''}</span>`;
            } else box = `<span>${esc(titleCase(s.item.name))}${count ? ' x' + count : ''}</span>`;
            let txt = '';
            if (d && o.dura === 'number') txt = `<span style="color:${col}">${d.left}</span>`;
            else if (d && o.dura === 'percent') txt = `<span style="color:${col}">${Math.round(d.pct * 100)}%</span>`;
            if (o.names && ic) txt = `${esc(titleCase(s.item.name))}${txt ? ' ' + txt : ''}`;
            if (isBowLike(s) && o.arrows) { const a = countArrows(inv); txt += `${txt ? ' ' : ''}<span class="yt-dim">${a} arrow${a === 1 ? '' : 's'}</span>`; }
            return row
                ? `<span style="display:inline-flex;flex-direction:column;align-items:center;gap:2px;min-width:${sz}px">${box}${txt ? `<span style="font-size:11px;line-height:1">${txt}</span>` : ''}</span>`
                : `<div style="display:flex;align-items:center;gap:7px;min-height:${sz + 2}px">${box}${txt ? `<span>${txt}</span>` : ''}</div>`;
        });
        return row ? `<div style="display:flex;gap:6px;align-items:flex-start">${cells.join('')}</div>` : cells.join('');
    }, { anchor: 'br', order: 10, every: 200 });

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.


    let reach = null;
    const reachMod = hudMod({ id: 'reach', name: 'Reach Display', item: 'iron_sword', desc: 'How far away your last hit was.', defaultOn: true,
        options: [{ id: 'hitOnly', label: 'Only hits that landed', type: 'bool', def: true }, { id: 'secs', label: 'Show for', type: 'range', min: 1, max: 10, step: 1, def: 3, fmt: v => v + 's' }] },
    m => reach && now() - reach.t < m.o.secs * 1000 ? `${reach.d.toFixed(2)} blocks` : null, { anchor: 'tl', order: 4 });
    function eyePos(p) { return { x: p.pos.x, y: p.pos.y + (p.sneak ? 1.27 : 1.62), z: p.pos.z }; }
    function distToBox(e, eye) {
        const w = num(e.width, 0.6) / 2, hh = num(e.height, 1.8);
        const cx = clamp(eye.x, e.pos.x - w, e.pos.x + w), cy = clamp(eye.y, e.pos.y, e.pos.y + hh), cz = clamp(eye.z, e.pos.z - w, e.pos.z + w);
        return Math.hypot(cx - eye.x, cy - eye.y, cz - eye.z);
    }
    window.addEventListener('mousedown', e => {
        if (e.button !== 0 || !Y.playing()) return;
        const p = P(), t = looked(); if (!p || !t) return;
        if (Y.mods.isOn('nodead') && (num(t.deathTime, 0) > 0 || (Number.isFinite(health(t)) && health(t) <= 0) || t.dead)) { e.preventDefault(); e.stopImmediatePropagation(); return; }
        if (!Y.mods.isOn('reach')) return;
        const hurt = e => num(e.hurtTime, 0), d = distToBox(t, eyePos(p)), hurt0 = hurt(t), most = Y.hitTries ? Y.hitTries() : 6;
        if (!reachMod.o.hitOnly) { reach = { d, t: now() }; return; }
        let tries = 0;
        const check = () => { if (hurt(t) > hurt0 || (hurt0 === 0 && hurt(t) > 0)) reach = { d, t: now() }; else if (++tries < most) setTimeout(check, 50); };
        setTimeout(check, 40);
    }, true);
    Y.define({ id: 'nodead', name: "Don't Hit Dead", item: 'rotten_flesh', cat: 'utility', defaultOn: true, desc: 'Ignores clicks on things that are already dead.' });

    const myPing = () => { try { const g = G(); return num(g.playerList.playerDataMap.get(g.player.id).ping, NaN); } catch (e) { return NaN; } };
    hudMod({ id: 'ping', name: 'Ping', item: 'clock', desc: 'Your connection to the server.', defaultOn: true,
        options: [{ id: 'color', label: 'Color it', type: 'bool', def: true }] },
    m => {
        const v = myPing(); if (!Number.isFinite(v)) return null;
        return `Ping ${m.o.color ? `<span style="color:${v < 90 ? '#6fe06f' : v < 180 ? '#ffd24a' : '#ff6b6b'}">${Math.round(v)} ms</span>` : Math.round(v) + ' ms'}`;
    }, { anchor: 'tl', order: 6, every: 500 });

    let tps = null, tpsLast = null;
    Y.on('tick', () => {
        const g = G(); if (!g || !g.world || !Y.inWorld()) { tpsLast = null; return; }
        const w = g.world, wt = num(w.totalWorldTime, NaN), t2 = Number.isFinite(wt) ? wt : num(w.worldTime, NaN), n = now();
        if (!Number.isFinite(t2)) return;
        if (tpsLast && n - tpsLast.n >= 2000) {
            const v = (t2 - tpsLast.t) / ((n - tpsLast.n) / 1000);
            if (v >= 0 && v < 40) tps = tps == null ? v : tps * 0.6 + v * 0.4;
            tpsLast = { t: t2, n };
        } else if (!tpsLast) tpsLast = { t: t2, n };
    });
    hudMod({ id: 'tps', name: 'TPS', item: 'repeater', desc: 'How fast the server is running. 20 is full speed.' },
        () => tps == null ? 'TPS ...' : `TPS <span style="color:${tps > 18 ? '#6fe06f' : tps > 14 ? '#ffd24a' : '#ff6b6b'}">${Math.min(20, tps).toFixed(1)}</span>`, { anchor: 'tl', order: 7, every: 500 });

    let bpCtor = null;
    function topY(x, z) {
        try { const bm = window.__BLOXMAP__; if (bm && bm.store && typeof bm.store.height === 'function') { const v = bm.store.height(x, z); if (v >= 0) return v; } } catch (e) {}
        const g = G(); if (!g || !g.world) return null;
        if (!bpCtor) { try { const b = Ex.ctrl && Ex.ctrl.getTargetedBlockCoords && Ex.ctrl.getTargetedBlockCoords(); if (b && b.constructor) bpCtor = b.constructor; } catch (e) {} }
        if (!bpCtor) return null;
        try { for (let y = 255; y > 0; y--) { const st = g.world.getBlockState(new bpCtor(x, y, z)); const b = st && st.getBlock && st.getBlock(); if (b && !(b.isAir && b.isAir())) return y; } } catch (e) { return null; }
        return null;
    }
    let topCache = { k: '', v: null, t: 0 };
    hudMod({ id: 'highest', name: 'Highest Block', item: 'ladder', desc: 'Y of the top block above you.' }, () => {
        const p = P(); if (!p) return null;
        const x = Math.floor(p.pos.x), z = Math.floor(p.pos.z), k = x + ',' + z;
        if (k !== topCache.k || now() - topCache.t > 1500) topCache = { k, v: topY(x, z), t: now() };
        return topCache.v == null ? null : `Highest block ${topCache.v}`;
    }, { anchor: 'tl', order: 8, every: 250 });

    Y.define({
        id: 'gamehud', name: 'Miniblox Counters', item: 'comparator', cat: 'hud', always: true, desc: 'The FPS, ping and CPS counters Miniblox already has.',
        extraRows(into, ui) {
            const s = S();
            if (!s) { into.appendChild(h('<div class="yt-empty">Miniblox is still loading</div>')); return; }
            for (const [k, l] of [['showNetwork', 'Ping'], ['showFps', 'FPS'], ['showCoordinates', 'Coordinates'], ['showCps', 'CPS'], ['showKillFeed', 'Kill feed']]) {
                if (s[k]) into.appendChild(ui.toggleRow({ label: l, get: () => !!s[k].value, set: v => { s[k].value = v; } }));
            }
        }
    });

    const fb = { pinned: [], mats: 0, retry: 0 };
    function fbApply(on) {
        for (const [o, k] of fb.pinned) unpin(o, k);
        fb.pinned = [];
        if (!on) return;
        const g = G(); if (!g) return;
        try {
            const cm = g.chunkRenderManager, done = new Set();
            const lift = u => { if (u && !done.has(u)) { done.add(u); pin(u, 'value', x => typeof x === 'number' ? Math.max(x, 1) : x); fb.pinned.push([u, 'value']); } };
            if (cm && cm.meshes) for (const v of cm.meshes.values()) {
                for (const part of ['opaque', 'transparent', 'fluid']) {
                    const ud = v && v[part] && v[part].material && v[part].material.userData;
                    if (ud && ud.uAmbientLight) { lift(ud.uAmbientLight); lift(ud.uSunLight); }
                }
                if (done.size >= 6) break;
            }
            fb.mats = done.size;
            g.gameScene.scene.traverse(o => { if (o.isAmbientLight) { pin(o, 'intensity', x => Math.max(x, 1.9)); fb.pinned.push([o, 'intensity']); } });
        } catch (e) { Y.WARN('fullbright', e); }
    }
    Y.define({ id: 'fullbright', name: 'Fullbright', item: 'torch', cat: 'visual', defaultOn: false, desc: 'See in the dark.',
        enable() { fbApply(true); }, disable() { fbApply(false); } });
    Y.on('join', () => { if (Y.mods.isOn('fullbright')) setTimeout(() => fbApply(true), 1526); });
    Y.on('tick', () => { if (Y.mods.isOn('fullbright') && Y.inWorld() && (!fb.pinned.length || (fb.mats < 6 && ++fb.retry % 20 === 0))) fbApply(true); });

    const left = { box: null, hand: null };
    const TURNS = [(x, y) => [-x, y], (x, y) => [y, x], (x, y) => [-y, -x]];
    const SPINS = [[-1, 0, 0, 1], [0, 1, 1, 0], [0, -1, -1, 0]];
    const turnOf = new WeakMap();
    function turn(geo) {
        if (turnOf.has(geo)) return turnOf.get(geo);
        const p = geo.attributes.position.array, spots = new Set(), key = (x, y) => Math.round(x * 64) + ',' + Math.round(y * 64);
        let lo = Infinity, hi = -Infinity;
        for (let i = 0; i < p.length; i += 3) { spots.add(key(p[i], p[i + 1])); lo = Math.min(lo, p[i]); hi = Math.max(hi, p[i]); }
        let best = 0, most = -1;
        const block = lo > -0.01, step = 3 * Math.max(1, Math.floor(p.length / 90000));
        if (!block) TURNS.forEach((f, n) => {
            let hit = 0;
            for (let i = 0; i < p.length; i += step) if (spots.has(key(...f(p[i], p[i + 1])))) hit++;
            if (hit > most * 1.05) { most = hit; best = n; }
        });
        const [a, b, c, d] = SPINS[best], r = { a, b, c, d, x: block ? lo + hi : 0 };
        turnOf.set(geo, r); return r;
    }
    function turnItem(m, on) {
        const geo = m && m.isMesh && m.geometry;
        if (!on) { if (m.__ytTurned) { delete m.updateMatrix; delete m.__ytTurned; m.updateMatrix(); } return; }
        if (!geo || !geo.attributes.position || m.__ytTurned === geo) return;
        const t = turn(geo), flip = m.matrix.clone().set(t.a, t.b, 0, t.x, t.c, t.d, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1);
        delete m.updateMatrix; const update = m.updateMatrix;
        m.updateMatrix = function () { update.call(this); this.matrix.multiply(flip); };
        m.__ytTurned = geo; m.updateMatrix();
    }
    const turnAll = on => { for (const g of [left.hand && left.hand.item, left.hand && left.hand.offHandGroup]) if (g) g.traverse(m => turnItem(m, on)); };
    function swapHands() {
        const hd = overlayGroups(), cam = hd && Ex.hand && Ex.hand.camera; if (!cam || left.hand === hd || !hd.offHandSwing) return;
        swapBack();
        const box = left.box = new hd.offHandSwing.constructor(); left.hand = hd;
        box.scale.x = -1; cam.add(box); box.add(hd, hd.offHandSwing);
    }
    function swapBack() {
        turnAll(false);
        const { box, hand } = left; left.box = left.hand = null; if (!box) return;
        const cam = box.parent; if (cam) cam.add(hand, hand.offHandSwing);
        box.removeFromParent();
    }

    const body = { model: null };
    const myModel = () => { try { const g = G(), me = g.world.entities.get(g.player.id); return me && me.mesh && me.mesh.leftHand && me.mesh.rightHand ? me.mesh : null; } catch (e) { return null; } };
    function sideArm(m, on) {
        const main = on ? m.leftShoulderJoint : m.rightShoulderJoint, off = on ? m.rightShoulderJoint : m.leftShoulderJoint;
        if (m.rightHand.parent !== main) main.add(m.rightHand);
        if (m.leftHand.parent !== off) off.add(m.leftHand);
        m.rightHand.scale.x = on ? -1 : 1; m.leftHand.scale.x = on ? 1 : -1;
        m.rightHand.traverse(o => turnItem(o, on));
    }
    function trade(a, b) {
        const { x, y, z } = a.rotation;
        a.rotation.set(b.rotation.x, -b.rotation.y, -b.rotation.z); b.rotation.set(x, -y, -z);
    }
    function swapArms(m) {
        if (body.model === m) return;
        armsBack(); body.model = m;
        const { swingArm, usingOffHand, render } = m;
        m.swingArm = function (hand) {
            const flip = () => { [this.punchingT, this.leftPunchingT] = [this.leftPunchingT, this.punchingT]; };
            flip(); swingArm.call(this, hand); flip();
        };
        m.usingOffHand = function () { return !usingOffHand.call(this); };
        m.render = function (...a) {
            const e = this.entity, hitting = e.punching;
            if (hitting) { if (this.leftPunchingT >= 1) this.leftPunchingT = 0; e.punching = false; }
            let res;
            try { res = render.apply(this, a); } finally { e.punching = hitting; }
            const gun = this.item && this.item.getWeaponConfig && this.item.getWeaponConfig();
            if (gun) { trade(this.leftShoulder, this.rightShoulder); trade(this.leftElbowJoint, this.rightElbowJoint); }
            return res;
        };
    }
    function armsBack() {
        const m = body.model; body.model = null; if (!m) return;
        delete m.swingArm; delete m.usingOffHand; delete m.render;
        sideArm(m, false);
    }
    Y.define({ id: 'lefthand', name: 'Left Hand', item: 'iron_sword', cat: 'visual', defaultOn: false, desc: 'Hold your items in your left hand. The offhand goes to the right.',
        enable() { swapHands(); }, disable() { swapBack(); armsBack(); } });
    Y.on('tick', () => { if (Y.mods.isOn('lefthand') && Y.inWorld()) swapHands(); });
    Y.on('frame', () => {
        if (left.box) turnAll(true);
        const m = Y.mods.isOn('lefthand') && Y.inWorld() && myModel();
        if (m) { swapArms(m); sideArm(m, true); }
    });

    const ov = { fire: false, wall: false, on: null };
    function overlayGroups() {
        const find = cam => cam && cam.children ? cam.children.find(c => c && 'fireGroup' in c) || (left.box && left.box.parent === cam ? left.hand : null) : null;
        if (!Ex.hand) Ex.load();
        const g = G();
        return find(Ex.hand && Ex.hand.camera) || find(g && g.gameScene && g.gameScene.camera) || null;
    }
    const ovMod = Y.define({
        id: 'overlays', name: 'Fire Overlay', item: 'flint_and_steel', texture: 'fire_0', cat: 'visual', defaultOn: false, desc: 'Low fire, or no fire at all, when you are burning.',
        options: [{ id: 'mode', label: 'Fire on your screen', type: 'select', def: 'low', choices: [['low', 'Low'], ['off', 'Hidden'], ['full', 'Normal']] },
            { id: 'height', label: 'Low fire height', type: 'range', min: 5, max: 90, step: 5, def: 35, fmt: v => v + '%' },
            { id: 'see', label: 'See through the fire', type: 'range', min: 0, max: 90, step: 10, def: 0, fmt: v => v ? v + '%' : 'Off' },
            { id: 'wall', label: 'Hide the texture inside walls', type: 'bool', def: true }, { id: 'label', label: 'Say "On fire" on screen', type: 'bool', def: false }],
        enable() { this.apply(); },
        disable() {
            const hd = ov.on; ov.on = null; if (!hd) return;
            unpin(hd.fireGroup, 'visible'); unpin(hd.suffocationGroup, 'visible');
            hd.fireGroup.position.y = 0; hd.fireGroup.scale.y = 1; hd.fireGroup.traverse(o => { if (o.material) o.material.opacity = 1; });
        },
        onOption() { this.disable(); this.apply(); },
        apply() {
            const hd = overlayGroups(); if (!hd || !hd.fireGroup || !hd.suffocationGroup) return;
            const o = this.o;
            pin(hd.fireGroup, 'visible', v => { ov.fire = v; return o.mode === 'off' ? false : v; });
            pin(hd.suffocationGroup, 'visible', v => { ov.wall = v; return o.wall ? false : v; });
            const low = o.mode === 'low' ? o.height / 100 : 1;
            hd.fireGroup.scale.y = low; hd.fireGroup.position.y = -0.4 * (1 - low);
            hd.fireGroup.traverse(m => { if (m.material) { m.material.transparent = true; m.material.opacity = 1 - o.see / 100; } });
            ov.on = hd; ov.kids = hd.fireGroup.children.length;
        }
    });
    Y.on('tick', () => { if (!Y.mods.isOn('overlays') || !Y.inWorld()) return; const hd = overlayGroups(); if (hd && (hd !== ov.on || hd.fireGroup.children.length !== ov.kids)) { ovMod.disable(); ovMod.apply(); } });
    Y.hud.add({ id: 'overlays', mod: 'overlays', anchor: 'bc', order: 30, label: 'On fire label', render: () => {
        if (!ovMod.o.label) return null;
        const t = []; if (ov.fire) t.push('<span style="color:#ff9a3c">On fire</span>'); if (ov.wall && ovMod.o.wall) t.push('<span style="color:#c9c9c9">Inside a block</span>');
        return t.length ? t.join(', ') : null;
    } });

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    const hit = { method: null, color: null, hex: '', wrapped: new WeakSet() };
    Y.src().then(src => { const m = src && src.match(/\.([\w$]+)\(\w\?[\w$]+:[\w$]+\),this\.prevHurtTint=/); if (m) hit.method = m[1]; });
    const hitMod = Y.define({
        id: 'hitcolor', name: 'Hit Color', item: 'red_dye', cat: 'visual', defaultOn: false, desc: 'Changes the red flash when you hit something.',
        options: [{ id: 'color', label: 'Color', type: 'color', def: '#ff3df0' }, { id: 'players', label: 'Players only', type: 'bool', def: false }],
        onOption() { hit.color = null; }
    });
    Y.on('tick', () => {
        if (!hit.method || !Y.inWorld()) return;
        try {
            for (const e of G().world.entities.values()) {
                const m = e.mesh; if (!m || typeof m[hit.method] !== 'function') continue;
                let pr = Object.getPrototypeOf(m); while (pr && !Object.prototype.hasOwnProperty.call(pr, hit.method)) pr = Object.getPrototypeOf(pr);
                if (!pr || hit.wrapped.has(pr)) continue;
                const orig = pr[hit.method];
                pr[hit.method] = function (c) {
                    try {
                        const en = this.entity;
                        if (Y.mods.isOn('hitcolor') && c && c.isColor && en && (en.hurtTime > 0 || en.deathTime > 0) && (!hitMod.o.players || en.profile)) {
                            if (!hit.color || hit.hex !== hitMod.o.color) { hit.color = new c.constructor(hitMod.o.color); hit.hex = hitMod.o.color; }
                            return orig.call(this, hit.color);
                        }
                    } catch (er) {}
                    return orig.call(this, c);
                };
                hit.wrapped.add(pr);
            }
        } catch (e) {}
    });

    const bigMod = Y.define({ id: 'bigitems', name: 'Big Items', item: 'apple', cat: 'visual', defaultOn: false, desc: 'Makes dropped items bigger.',
        options: [{ id: 'size', label: 'Size', type: 'range', min: 1.2, max: 3, step: 0.1, def: 1.8, fmt: v => v.toFixed(1) + 'x' }],
        disable() { const g = G(); try { for (const e of g.world.entities.values()) if (e.mesh && e.mesh.__ytBig) { e.mesh.scale.setScalar(1); e.mesh.__ytBig = false; } } catch (er) {} } });
    Y.on('frame', () => {
        if (!Y.mods.isOn('bigitems') || !Y.inWorld()) return;
        try { for (const e of G().world.entities.values()) { if (!(e.type === 'item' || (e.item && e.item.item)) || !e.mesh) continue; e.mesh.scale.setScalar(bigMod.o.size); e.mesh.__ytBig = true; } } catch (er) {}
    });

    const ol = { mesh: null, key: '', orig: null };
    const olMod = Y.define({
        id: 'outline', name: 'Block Outline', item: 'glass', cat: 'visual', defaultOn: false, desc: 'Changes the outline of the block you look at.',
        options: [{ id: 'color', label: 'Color', type: 'color', def: '#000000' }, { id: 'width', label: 'Thickness', type: 'range', min: 1, max: 6, step: 1, def: 3 },
            { id: 'opacity', label: 'Opacity', type: 'range', min: 20, max: 100, step: 5, def: 80, fmt: v => v + '%' },
            { id: 'fill', label: 'Fill the block', type: 'bool', def: false }],
        onOption() { ol.key = ''; if (ol.mesh) { ol.mesh.material.color.set(this.o.color); ol.mesh.material.opacity = this.o.opacity / 100; } },
        disable() { if (ol.mesh) ol.mesh.visible = false; if (ol.orig) unpin(ol.orig, 'visible'); }
    });
    let Cthree = null, threeBusy = false;
    const needThree = () => { if (!Cthree && !threeBusy) { threeBusy = true; Y.three().then(c => { Cthree = c; }).catch(() => {}).then(() => { threeBusy = false; }); } return Cthree; };
    needThree();
    function outlineGeo(C, a, b, t, fill) {
        const P2 = [], I = [];
        const box = (x0, y0, z0, x1, y1, z1) => {
            const o = P2.length / 3;
            for (const [x, y, z] of [[x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0], [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]]) P2.push(x, y, z);
            for (const f of [[0, 1, 2, 0, 2, 3], [5, 4, 7, 5, 7, 6], [4, 0, 3, 4, 3, 7], [1, 5, 6, 1, 6, 2], [3, 2, 6, 3, 6, 7], [4, 5, 1, 4, 1, 0]]) for (const i of f) I.push(o + i);
        };
        const [x0, y0, z0] = a, [x1, y1, z1] = b;
        for (const y of [y0, y1]) for (const z of [z0, z1]) box(x0 - t, y - t, z - t, x1 + t, y + t, z + t);
        for (const x of [x0, x1]) for (const z of [z0, z1]) box(x - t, y0 - t, z - t, x + t, y1 + t, z + t);
        for (const x of [x0, x1]) for (const y of [y0, y1]) box(x - t, y - t, z0 - t, x + t, y + t, z1 + t);
        if (fill) { const f = t * 1.05 - 0.002; box(x0 + f, y0 + f, z0 + f, x1 - f, y1 - f, z1 - f); }
        const g = new C.BufferGeometry();
        g.setAttribute('position', new C.BufferAttribute(new Float32Array(P2), 3));
        g.setIndex(new C.BufferAttribute(new Uint32Array(I), 1));
        return g;
    }
    function findOutline(scene) {
        return scene.children.find(o => o.type === 'Box3Helper' || (o.isLineSegments && o.box && o.box.isBox3)) ||
            scene.children.find(o => o.isLineSegments && o.geometry && o.geometry.attributes.position && o.geometry.attributes.position.count === 24) || null;
    }
    Y.on('frame', () => {
        if (!Y.mods.isOn('outline') || !Y.inWorld() || !needThree()) return;
        const g = G(), scene = g.gameScene && g.gameScene.scene; if (!scene) return;
        if (!ol.orig || ol.orig.parent !== scene) {
            if (ol.orig) unpin(ol.orig, 'visible');
            ol.orig = findOutline(scene); if (!ol.orig) return;
            pin(ol.orig, 'visible', v => { ol.want = v; return false; });
        }
        if (!ol.mesh || ol.mesh.parent !== scene) {
            ol.mesh = new Cthree.Mesh(new Cthree.BufferGeometry(), new Cthree.MeshBasicMaterial({ color: olMod.o.color, transparent: true, opacity: olMod.o.opacity / 100, depthWrite: false, fog: false,
                polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }));
            ol.mesh.renderOrder = 5; ol.mesh.frustumCulled = false; scene.add(ol.mesh); ol.key = '';
        }
        if (!ol.want) { ol.mesh.visible = false; return; }
        const o = ol.orig;
        let bb;
        if (o.box && o.box.isBox3) bb = o.box;
        else { o.updateMatrixWorld(); o.geometry.computeBoundingBox(); bb = o.geometry.boundingBox.clone().applyMatrix4(o.matrixWorld); }
        if (!isFinite(bb.min.x) || bb.isEmpty()) { ol.mesh.visible = false; return; }
        let t = olMod.o.width * 0.0045;
        try {
            const cam = g.gameScene.camera, cv = ol.cv && ol.cv.isConnected ? ol.cv : (ol.cv = document.querySelector('#canvas-holder canvas'));
            if (cam && cv && cv.height) {
                const e = cam.matrixWorld.elements, cx = (bb.min.x + bb.max.x) / 2, cy = (bb.min.y + bb.max.y) / 2, cz = (bb.min.z + bb.max.z) / 2;
                const d = Math.max(0.5, Math.hypot(cx - e[12], cy - e[13], cz - e[14]));
                const ppu = cv.height / (2 * Math.tan((cam.fov || 70) * Math.PI / 360)) / d;
                t = Math.max(t, (0.45 + olMod.o.width * 0.15) / ppu);
            }
        } catch (e) {}
        t = Math.round(t * 2000) / 2000;
        const key = [bb.min.x, bb.min.y, bb.min.z, bb.max.x, bb.max.y, bb.max.z, t, olMod.o.fill].map(v => typeof v === 'number' ? v.toFixed(4) : v).join();
        if (key !== ol.key) {
            ol.key = key; ol.mesh.geometry.dispose();
            const o = t * 1.05;
            ol.mesh.geometry = outlineGeo(Cthree, [bb.min.x - o, bb.min.y - o, bb.min.z - o], [bb.max.x + o, bb.max.y + o, bb.max.z + o], t, olMod.o.fill);
        }
        ol.mesh.visible = true;
    });

    const partNames = [];
    Y.src().then(src => { const re = /this\.[A-Z_]+=new \w+\(`([a-z_]+)`,\d+,!?[01]/g; let m; const s = new Set(); while ((m = re.exec(src || ''))) s.add(m[1]); partNames.push(...[...s].sort()); });
    const partMod = Y.define({
        id: 'particles', name: 'Particles', item: 'blaze_powder', cat: 'visual', defaultOn: false, desc: 'Hide the particles you don\'t want.',
        options: [{ id: 'off', label: 'Hidden particles', type: 'list', def: ['explode', 'largeexplode'], placeholder: 'particle name', suggest: () => partNames, empty: 'None hidden' },],
        extraRows(into, ui) {
            const s = S(); if (!s) return;
            for (const [k, l] of [['particles', 'Miniblox particles'], ['footstepParticles', 'Footstep particles'], ['inventoryParticles', 'Inventory particles']]) if (s[k]) into.appendChild(ui.toggleRow({ label: l, get: () => !!s[k].value, set: v => { s[k].value = v; } }));
        }
    });
    function wrapParticles(w) {
        if (!w || w.__ytParticles) return;
        for (const fn of ['spawnParticle', 'spawnParticleForced']) {
            const orig = w[fn]; if (typeof orig !== 'function') continue;
            w[fn] = function (pt) {
                if (Y.mods.isOn('particles')) {
                    const n = pt && (pt.particleName || (typeof pt.getParticleName === 'function' && pt.getParticleName()));
                    if (n && (partMod.o.off || []).includes(n)) return;
                }
                return orig.apply(this, arguments);
            };
        }
        Object.defineProperty(w, '__ytParticles', { value: true });
    }
    Y.on('join', w => wrapParticles(w));

    const soundNames = () => { const out = new Set(); try { for (const hw of (window.Howler && window.Howler._howls) || []) for (const k in hw._sprite || {}) if (k !== '__default') out.add(k.replace(/\d+$/, '')); } catch (e) {} return [...out].sort(); };
    const readable = k => { const parts = String(k).replace(/\d+$/, '').split('/').filter(Boolean); const last = parts.pop() || k; const grp = parts.pop(); return titleCase(last.replace(/[.]/g, ' ')) + (grp && grp !== 'random' ? ' (' + titleCase(grp) + ')' : ''); };
    const sndMod = Y.define({
        id: 'sounds', name: 'Sounds', item: 'note_block', cat: 'utility', defaultOn: false, desc: 'Turn single sounds up or down.',
        options: [{ id: 'rules', label: 'Sound volumes', type: 'list', def: [], placeholder: 'sound, e.g. random/explode', suggest: soundNames, empty: 'No sounds changed',
            parse: v => { v = String(v || '').trim().replace(/\d+$/, ''); return v ? { k: v, v: 0 } : null; }, show: r => readable(r.k) + ' (' + r.k + ')',
            extra(li, r, i, paint, m) {
                const sel = h(`<select class="yt-in" style="height:24px;padding:0 4px;width:auto">${[[0, 'Off'], [0.25, '25%'], [0.5, '50%'], [1.5, '150%'], [2, '200%']].map(([v, l]) => `<option value="${v}"${+r.v === v ? ' selected' : ''}>${l}</option>`).join('')}</select>`);
                sel.onchange = () => { const a = m.o.rules.slice(); a[i] = Object.assign({}, a[i], { v: +sel.value }); Y.mods.setOpt(m, 'rules', a); };
                li.appendChild(sel);
            } }]
    });
    const subs = [];
    const MOBS = { irongolem: 'Iron golem', endermen: 'Enderman', zombiepig: 'Zombie pigman' };
    const DOES = { hurt: 'hurts', hit: 'hurts', death: 'dies', kill: 'dies', step: 'walks', walk: 'walks', 'cow/say': 'moos', 'pig/say': 'oinks', 'sheep/say': 'baahs', 'chicken/say': 'clucks', 'chicken/plop': 'lays an egg',
        'zombie/say': 'groans', 'zombie/metal': 'hits a door', 'zombie/wood': 'hits a door', 'zombie/woodbreak': 'breaks a door', 'zombie/remedy': 'snuffles', 'zombie/infect': 'infects', 'zombie/unfect': 'is cured', 'skeleton/say': 'rattles', 'skeleton/shoot': 'shoots', 'creeper/say': 'hurts',
        'spider/say': 'hisses', 'silverfish/say': 'hisses', 'wolf/bark': 'barks', 'wolf/growl': 'growls', 'wolf/howl': 'howls', 'wolf/panting': 'pants', 'wolf/shake': 'shakes', 'wolf/whine': 'whines', 'endermen/idle': 'vwoops', 'endermen/portal': 'teleports',
        'endermen/scream': 'screams', 'endermen/stare': 'cries out', 'blaze/breathe': 'breathes', 'ghast/affectionate_scream': 'cries', 'slime/attack': 'attacks', 'slime/big': 'squishes', 'slime/small': 'squishes', 'irongolem/throw': 'attacks',
        'villager/haggle': 'trades', 'villager/idle': 'mumbles', 'villager/no': 'disagrees', 'villager/yes': 'agrees', 'zombiepig/zpig': 'grunts', 'zombiepig/zpigangry': 'grunts angrily', 'zombiepig/zpigdeath': 'dies', 'zombiepig/zpighurt': 'hurts' };
    const SAYS = [[/^step\//, 'Footsteps'], [/^dighit\//, 'Block breaking'], [/^digbreak\//, 'Block broken'], [/^dig\//, 'Block placed or broken'], [/^random\/bow/, 'Arrow fired'], [/^random\/explode/, 'Explosion'], [/^random\/(fuse|creeper)/, 'Fuse hisses'],
        [/^random\/glass/, 'Glass breaks'], [/^random\/orb/, 'Experience gained'], [/^random\/levelup/, 'Level up'], [/^random\/burp/, 'Burp'], [/^random\/drink/, 'Drinking'], [/^random\/eat/, 'Eating'], [/^random\/pop/, 'Item picked up'], [/^random\/splash|^liquid\/splash/, 'Splashing'],
        [/^random\/fizz/, 'Fizzing'], [/^random\/break/, 'Item breaks'], [/^random\/anvil_break/, 'Anvil breaks'], [/^random\/anvil_land/, 'Anvil lands'], [/^random\/anvil/, 'Anvil used'], [/door.close/, 'Door closes'], [/door.open/, 'Door opens'], [/^random\/wood_click/, 'Button clicks'], [/^random\/cashout/, 'Coins'],
        [/chest\/close/, 'Chest closes'], [/chest\/open/, 'Chest opens'], [/^block\/brewing/, 'Brewing stand bubbles'], [/^block\/(blastf|f)urnace/, 'Furnace crackles'], [/^block\/smoker/, 'Smoker smokes'], [/^block\/campfire/, 'Campfire crackles'], [/^block\/composter/, 'Composter used'], [/^block\/pumpkin/, 'Shears carve'], [/^block\/vine/, 'Vines rustle'],
        [/^damage\/fall/, 'Something fell'], [/^damage\//, 'Player hurts'], [/hurt\/drown/, 'Player drowns'], [/hurt\/fire/, 'Player burns'], [/^entity\/player\/hurt/, 'Player hurts'], [/^fire\/ignite/, 'Fire lit'], [/^fire\//, 'Fire crackles'], [/^fireworks\/(launch|shoot)/, 'Firework launches'], [/^fireworks\/twinkle/, 'Firework twinkles'], [/^fireworks\//, 'Firework blasts'],
        [/^item\/hoe/, 'Hoe tills'], [/^item\/plant\/harvest/, 'Crop harvested'], [/^item\/plant/, 'Crop planted'], [/splashpotion_break/, 'Bottle smashes'], [/throw_enderpearl/, 'Ender pearl flies'], [/throw_egg/, 'Egg flies'], [/throw_snowball/, 'Snowball flies'], [/throw_line/, 'Fishing line thrown'], [/throw_/, 'Potion thrown'],
        [/^liquid\/lava/, 'Lava pops'], [/^liquid\/swim/, 'Swimming'], [/^liquid\/water/, 'Water flows'], [/^minecart/, 'Minecart rolls'], [/^portal/, 'Portal whooshes'], [/^tile\/piston/, 'Piston moves'], [/^ambient\/cave/, 'Eerie noise'], [/^ambient\/underwater/, 'Underwater'], [/rain$/, 'Rain falls'], [/thunder$/, 'Thunder roars']];
    function saying(k) {
        const m = /^mob\/([^/]+)\/(.+)$/.exec(k);
        if (m) { const does = DOES[m[1] + '/' + m[2]] || DOES[m[2]]; return (MOBS[m[1]] || titleCase(m[1])) + (does ? ' ' + does : ''); }
        const s = SAYS.find(x => x[0].test(k)); return s ? s[1] : readable(k);
    }
    const SUB_KINDS = [['steps', 'Footsteps'], ['fight', 'Fights and explosions'], ['mobs', 'Mobs'], ['blocks', 'Blocks and doors'], ['water', 'Water and lava'], ['items', 'Food, items and XP'], ['weather', 'Weather and caves']];
    const kindOfSound = k => /^step\/|^mob\/[^/]+\/(step|walk)/.test(k) ? 'steps' : /^mob\//.test(k) ? 'mobs' : /^(damage|entity|fireworks)\/|^item\/throw|^random\/(bow|explode|fuse|creeper)/.test(k) ? 'fight' : /^ambient\/(weather|cave)/.test(k) ? 'weather'
        : /^(liquid|ambient)\/|^random\/splash/.test(k) ? 'water' : /^(dig|dighit|digbreak|block|tile|fire|minecart|portal)\/|^item\/|^random\/(glass|anvil|door|wood)/.test(k) ? 'blocks' : 'items';
    const DANGER = /^random\/(bow|explode|fuse|creeper)|^mob\/(skeleton\/shoot|ghast|blaze\/breathe|endermen\/(stare|scream))|throw_(splash|linger|witch)|^entity\/player\/hurt|^fire\/ignite/;
    const subMod = Y.define({ id: 'subtitles', name: 'Subtitles', item: 'book', cat: 'hud', defaultOn: false, desc: 'Shows sounds as text, like the Minecraft option.',
        options: [{ id: 'max', label: 'Lines', type: 'range', min: 1, max: 12, step: 1, def: 5 },
            { id: 'stay', label: 'Stay on screen', type: 'range', min: 1, max: 10, step: 0.5, def: 3, fmt: v => v + (v === 1 ? ' second' : ' seconds') },
            { id: 'near', label: 'Sounds up to', desc: 'Miniblox itself plays nothing that is further away than about 16 blocks.', type: 'range', min: 2, max: 16, step: 1, def: 16, fmt: v => v >= 16 ? 'Everything you hear' : v + ' blocks away' },
            { id: 'text', label: 'Text', type: 'select', def: 'mc', choices: [['mc', 'Like Minecraft'], ['raw', 'Miniblox\'s names']] },
            { id: 'order', label: 'Newest line', type: 'select', def: 'bottom', choices: [['bottom', 'At the bottom'], ['top', 'At the top']] },
            { id: 'arrows', label: 'Arrows to where it came from', type: 'bool', def: true },
            { id: 'count', label: 'Count repeats', type: 'bool', def: true },
            { id: 'fade', label: 'Fade out', type: 'bool', def: true },
            { id: 'mine', label: 'My own sounds', desc: 'Your steps, hits and blocks.', type: 'bool', def: true },
            { id: 'color', label: 'Text color', type: 'color', def: '#ffffff' },
            { id: 'red', label: 'Dangerous sounds in red', desc: 'Arrows, fuses, explosions and so on.', type: 'bool', def: true },
            { id: 'kinds', hidden: true, def: SUB_KINDS.map(k => k[0]).filter(k => k !== 'weather') },
            { id: 'skip', label: 'Never show', type: 'list', def: [], placeholder: 'sound, e.g. step/grass', suggest: soundNames, empty: 'Nothing', show: k => saying(k) + ' (' + k + ')', parse: v => String(v || '').trim().replace(/\d+$/, '') }],
        onOption() { subs.length = 0; },
        extraRows(rows) {
            const pick = h('<div class="yt-picks"></div>');
            for (const [id, label] of SUB_KINDS) {
                const b = h(`<button type="button" class="${subMod.o.kinds.includes(id) ? 'on' : ''}">${label}</button>`);
                b.onclick = () => { const on = subMod.o.kinds.includes(id); Y.mods.setOpt(subMod, 'kinds', on ? subMod.o.kinds.filter(k => k !== id) : [...subMod.o.kinds, id]); b.classList.toggle('on', !on); };
                pick.appendChild(b);
            }
            rows.append(h('<div class="yt-row"><div class="yt-l"><b>What to show</b><small>Click one to turn it on or off.</small></div></div>'), pick);
        } });
    function heard(sprite, base, id) {
        const o = subMod.o; if (/^(music|random\/click|ui\/)/.test(sprite) || !o.kinds.includes(kindOfSound(base)) || (o.skip || []).some(k => base === k || base.startsWith(k + '/'))) return;
        const name = o.text === 'raw' ? readable(sprite) : saying(base), i = subs.findIndex(s => s.name === name), s = i < 0 ? { name, n: 0, red: DANGER.test(base) } : subs.splice(i, 1)[0];
        if (now() - s.t > o.stay * 1000) s.n = 0;
        Object.assign(s, { t: now(), id, n: s.n + 1, x: null, y: null, z: null }); subs.push(s);
        while (subs.length > 40) subs.shift();
    }
    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.
    const idScale = new Map();
    function hookHowler() {
        const H = window.Howl; if (!H || H.prototype.__yt) return !!H;
        const play = H.prototype.play, vol = H.prototype.volume, pos = H.prototype.pos;
        H.prototype.play = function (sprite, internal) {
            if (typeof sprite !== 'string' || internal) return play.apply(this, arguments);
            const base = sprite.replace(/\d+$/, '');
            let f = 1;
            if (Y.mods.isOn('sounds')) { const r = (sndMod.o.rules || []).find(x => x.k === base || sprite.startsWith(x.k)); if (r) f = +r.v; }
            if (f === 0) return null;
            const id = play.apply(this, arguments);
            if (f !== 1 && typeof id === 'number') { idScale.set(id, f); try { vol.call(this, vol.call(this, id) * f, id); } catch (e) {} }
            if (Y.mods.isOn('subtitles') && typeof id === 'number') heard(sprite, base, id);
            return id;
        };
        H.prototype.volume = function (v, id) {
            if (typeof v === 'number' && typeof id === 'number' && idScale.has(id)) return vol.call(this, v * idScale.get(id), id);
            return vol.apply(this, arguments);
        };
        if (pos) H.prototype.pos = function (x, y, z, id) {
            if (typeof id === 'number') { const s = subs.find(q => q.id === id); if (s && typeof x === 'number') { s.x = x; s.y = y; s.z = z; } }
            return pos.apply(this, arguments);
        };
        H.prototype.__yt = true;
        return true;
    }
    Y.on('tick', hookHowler);
    Y.hud.add({ id: 'subtitles', mod: 'subtitles', anchor: 'br', order: 40, label: 'Subtitles', render: () => {
        const p = P(), o = subMod.o, t = now(), stay = o.stay * 1000, live = [];
        for (const s of subs) {
            if (t - s.t > stay) continue;
            const far = p && s.x != null ? Math.hypot(s.x - p.pos.x, s.y - p.pos.y, s.z - p.pos.z) : 0;
            if (far < 1.5 && !o.mine || o.near < 16 && far > o.near) continue;
            live.push([s, far]);
        }
        if (!live.length) return null;
        if (o.order === 'top') live.reverse();
        return (o.order === 'top' ? live.slice(0, o.max) : live.slice(-o.max)).map(([s, far]) => {
            let side = '';
            if (o.arrows && far > 1.5) { const d = wrap180(deg(Math.atan2(-(s.x - p.pos.x), -(s.z - p.pos.z)) - num(p.yaw, 0))); side = Math.abs(d) < 30 ? '' : d > 0 ? '‹' : '›'; }
            const fade = o.fade ? clamp(1 - (t - s.t - stay * 0.6) / (stay * 0.4), 0.25, 1) : 1, color = o.red && s.red ? '#ff7a6b' : o.color;
            return `<div style="opacity:${fade.toFixed(2)};color:${esc(color)};display:flex;gap:10px;justify-content:space-between">${o.arrows ? `<span>${side === '‹' ? '‹' : '&nbsp;'}</span>` : ''}<span>${esc(s.name)}${o.count && s.n > 1 ? ' <span class="yt-dim">x' + s.n + '</span>' : ''}</span>${o.arrows ? `<span>${side === '›' ? '›' : '&nbsp;'}</span>` : ''}</div>`;
        }).join('');
    } });

    Y.define({ id: 'shadows', name: 'No Shadows', item: 'coal', cat: 'visual', defaultOn: false,
        enable() { Y.settingsReady().then(s => {
            if (!s || !Y.mods.isOn('shadows')) return;
            const was = Y.data('shadowsWas') || {};
            if (s.shadows && s.shadows.value !== 'None') { was.shadows = s.shadows.value; s.shadows.value = 'None'; }
            if (s.shadowQuality && s.shadowQuality.value !== 'Off') { was.shadowQuality = s.shadowQuality.value; s.shadowQuality.value = 'Off'; }
            Y.data('shadowsWas', was);
        }); },
        disable() { const s = S(), was = Y.data('shadowsWas'); if (s && was) { for (const k in was) if (s[k]) s[k].value = was[k]; Y.data('shadowsWas', null); } } });

    const fl = { on: false, saved: null };
    function flMove(e) {
        if (!fl.on || !document.pointerLockElement) return;
        e.stopImmediatePropagation();
        const rig = camRig(); if (!rig) return;
        const sens = 2e-5 * (num(S() && S().mouseSensitivity && S().mouseSensitivity.value, 100) || 100);
        rig.yaw.rotation.y -= (e.movementX || 0) * sens;
        rig.pitch.rotation.x = clamp(rig.pitch.rotation.x - (e.movementY || 0) * sens, -1.55, 1.55);
    }
    window.addEventListener('mousemove', flMove, true);
    function setPerspective(p, v) {
        if (!p || p.perspective === v) return;
        p.perspective = v;
        try { if (typeof p.toggleCameraPerspective === 'function') p.toggleCameraPerspective(); } catch (e) {}
    }
    const flToggle = () => { const m = Y.mods.get('freelook'); return !!(m && m.o.toggle); };
    const flStop = () => {
        if (!fl.on) return;
        fl.on = false;
        const rig = camRig(), p = P();
        if (rig && fl.saved) { rig.yaw.rotation.y = fl.saved.yaw; rig.pitch.rotation.x = fl.saved.pitch; }
        if (p && fl.saved && fl.saved.persp !== undefined) setPerspective(p, fl.saved.persp);
        fl.saved = null;
    };
    Y.define({
        id: 'freelook', name: 'Freelook', item: 'ender_pearl', cat: 'visual', defaultOn: false, desc: 'Look around without turning.',
        options: [{ id: 'toggle', label: 'Press once instead of holding', type: 'bool', def: false }, { id: 'third', label: 'Go to third person', type: 'bool', def: true }],
        onOption(id) { if (id === 'toggle') flStop(); },
        keys: {
            look: {
                label: 'Freelook', def: 'Z',
                down() {
                    if (fl.on) { if (flToggle()) flStop(); return; }
                    const rig = camRig(), p = P(); if (!rig || !p) return;
                    fl.saved = { yaw: rig.yaw.rotation.y, pitch: rig.pitch.rotation.x, persp: p.perspective };
                    if (Y.mods.get('freelook').o.third && !(p.perspective > 0)) setPerspective(p, 1);
                    fl.on = true;
                },
                up() { if (!flToggle()) flStop(); }
            }
        },
        disable: flStop
    });
    window.addEventListener('blur', () => { if (!flToggle()) flStop(); });
    Y.on('leave', flStop); Y.on('death', flStop);

    const ts = { latched: false, eatUp: false };
    const tsMod = Y.define({
        id: 'togglesneak', name: 'Toggle Sneak', item: 'leather_boots', cat: 'utility', defaultOn: false, desc: 'Press once to sneak and again to stop.',
        options: [{ id: 'label', label: 'Show "Sneaking" on screen', type: 'bool', def: true }, { id: 'crouch', label: 'Crouch key', type: 'text', def: '', hidden: true }],
        keys: { crouch: { label: 'Sneak key', desc: 'Leave it empty to use Miniblox\'s own.', shared: true,
            get: () => tsMod.o.crouch, set: v => Y.mods.setOpt(tsMod, 'crouch', v || '') } },
        disable() { ts.latched = false; ts.eatUp = false; }
    });
    const isCrouch = e => {
        const c = tsMod.o.crouch;
        if (!c) return Y.gameKeys.codes('alt').includes(e.code);
        return e.code === c || Y.keyId(e).split('+').pop() === c.split('+').pop();
    };
    if (tsMod && tsMod.o.crouch === 'ShiftLeft') Y.mods.setOpt(tsMod, 'crouch', '');
    window.addEventListener('keydown', e => {
        if (!e.isTrusted || !isCrouch(e) || !Y.mods.isOn('togglesneak') || e.repeat || !Y.playing()) return;
        if (ts.latched) ts.latched = false; else { ts.latched = true; ts.eatUp = true; }
    }, true);
    window.addEventListener('keyup', e => {
        if (ts.eatUp && isCrouch(e)) { ts.eatUp = false; e.stopImmediatePropagation(); }
    }, true);
    window.addEventListener('blur', () => { ts.latched = false; ts.eatUp = false; });
    Y.on('leave', () => { ts.latched = false; ts.eatUp = false; });
    Y.hud.add({ id: 'togglesneak', mod: 'togglesneak', anchor: 'tl', order: 20, label: 'Sneaking', render: () => tsMod.o.label && ts.latched ? 'Sneaking <span class="yt-dim">(toggled)</span>' : null });

    const spr = { off: false, input: null, down: false };
    async function sprInput() {
        if (spr.input) return;
        try { for (const v of Object.values(await Y.importModule(await Y.indexReady()))) if (v && typeof v === 'object' && 'jump' in v && 'sprint' in v && 'up' in v && 'left' in v) { spr.input = v; break; } } catch (e) {}
    }
    const isSprintKey = e => Y.gameKeys.codes('shift').includes(e.code);
    const spMod = Y.define({
        id: 'togglesprint', name: 'Toggle Sprint', item: 'diamond_boots', cat: 'utility', defaultOn: true, desc: 'You always sprint. Your sprint key stops it, and starts it again.',
        options: [{ id: 'label', label: 'Show "Sprinting" on screen', type: 'bool', def: true }, { id: 'keep', label: 'Remember when I turn it off', desc: 'Otherwise you sprint again in the next world.', type: 'bool', def: false }],
        extraRows(into, ui) {
            const s = S(); if (s && s.dynamicFOV) into.appendChild(ui.toggleRow({ label: 'FOV changes while sprinting', get: () => !!s.dynamicFOV.value, set: v => { s.dynamicFOV.value = v; } }));
        },
        enable() { spr.off = false; sprInput(); },
        disable() { if (spr.input) spr.input.sprint = false; spr.down = false; }
    });
    window.addEventListener('keydown', e => {
        if (!e.isTrusted || !isSprintKey(e) || !spMod._on || !Y.playing()) return;
        e.stopImmediatePropagation();
        if (e.repeat || spr.down) return;
        spr.down = true; spr.off = !spr.off;
        const p = P();
        if (spr.off && p) { try { if ('sprintToggled' in p) p.sprintToggled = false; if (spr.input) spr.input.sprint = false; p.setSprinting(false); } catch (er) {} }
    }, true);
    window.addEventListener('keyup', e => { if (isSprintKey(e)) spr.down = false; }, true);
    window.addEventListener('blur', () => { spr.down = false; });
    Y.on('join', () => { sprInput(); if (!spMod.o.keep) spr.off = false; });
    Y.on('frame', () => { if (spMod._on && spr.input && Y.inWorld()) spr.input.sprint = !spr.off; });
    Y.hud.add({ id: 'togglesprint', mod: 'togglesprint', anchor: 'tl', order: 21, label: 'Sprinting', render: () => !spMod.o.label ? null : spr.off ? '<span class="yt-dim">Sprint off</span>' : 'Sprinting <span class="yt-dim">(toggled)</span>' });

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    const alone = () => { try { const g = G(); return g.serverInfo.accessControl === 'private' && g.playerList.playerDataMap.size < 2; } catch (e) { return false; } };
    let flyBase = null;
    const flyBack = () => { const p = P(); if (p && flyBase != null) p.flySpeed = flyBase; flyBase = null; };
    const flyMod = Y.define({ id: 'flight', name: 'Flight Speed', item: 'feather', cat: 'utility', defaultOn: false, desc: 'Changes how fast you fly in creative. Only works in a private world while you are the only one in it.',
        options: [{ id: 'times', label: 'Speed', type: 'range', min: 0.25, max: 8, step: 0.25, def: 2, fmt: v => v + 'x' }],
        enable() { if (Y.inWorld() && !alone()) Y.toast('Flight Speed only works in a private world while you are alone in it'); },
        disable() { flyBack(); } });
    Y.on('frame', () => {
        if (!flyMod._on && flyBase == null) return;
        const p = P(); if (!p || typeof p.flySpeed !== 'number') return;
        if (!flyMod._on || !creative() || !alone()) { flyBack(); return; }
        if (flyBase == null) flyBase = p.flySpeed;
        p.flySpeed = flyBase * flyMod.o.times;
    });
    Y.on('leave', flyBack);

    let deadShown = false, lastPos = null;
    const deathMod = Y.define({ id: 'deathinfo', name: 'Death Info', item: 'bone', cat: 'utility', defaultOn: true, desc: 'Tells you in chat where you died.',
        options: [{ id: 'copy', label: 'Copy the coordinates', type: 'bool', def: false }] });
    Y.on('tick', () => {
        const g = G(), p = P();
        if (!g || !p || !Y.inWorld()) { deadShown = false; return; }
        const dead = !!(g.info && g.info.showDeathScreen) || (Number.isFinite(health(p)) && health(p) <= 0);
        if (!dead) { deadShown = false; if (p.pos) lastPos = { x: p.pos.x, y: p.pos.y, z: p.pos.z, dim: num(g.world.dimensionId, 0) }; return; }
        if (deadShown || !Y.mods.isOn('deathinfo')) return;
        deadShown = true;
        const at = lastPos || { x: p.pos.x, y: p.pos.y, z: p.pos.z, dim: 0 };
        const txt = `${Math.floor(at.x)} ${Math.floor(at.y)} ${Math.floor(at.z)}`;
        local('\\red\\You died at ' + txt + ' (' + dimName(at.dim) + ')');
        if (deathMod.o.copy && navigator.clipboard) navigator.clipboard.writeText(txt).catch(() => {});
        Y.emit('death', at);
    });

    const WAIT = 3000, WAIT_SAME = 10000;
    const said = new Map();
    let saidAt = -1e9, toldAt = 0;
    function mayTalk(text) {
        const t = performance.now(), again = text.startsWith('/') || !said.has(text) ? 0 : said.get(text) + WAIT_SAME - t;
        const left = Math.max(again, saidAt + WAIT - t), same = again > 0 && again >= left;
        if (left > 0) {
            if (t - toldAt > 1500) { toldAt = t; const s = Math.ceil(left / 1000); Y.toast(same ? `You just said that, wait ${s}s` : `Slow down, wait ${s}s`, 1500); }
            return false;
        }
        for (const [k, at] of said) if (t - at > WAIT_SAME) said.delete(k);
        saidAt = t; said.set(text, t);
        return true;
    }
    const chatOut = (text, now) => { text = String(text || '').trim(); if (!text || !mayTalk(text)) return; if (now) Y.chat.send(text); else Y.chat.open(text); };
    const ccMod = Y.define({ id: 'coordschat', name: 'Coords Chat', item: 'writable_book', cat: 'utility', defaultOn: true, desc: 'Puts your coordinates in chat with one key.',
        options: [{ id: 'fmt', label: 'Message', type: 'text', def: 'X {x} Y {y} Z {z}', placeholder: '/msg friend {x} {y} {z}' },
            { id: 'now', label: 'Send right away', desc: 'Otherwise it waits in the chat box.', type: 'bool', def: false }],
        keys: { send: { label: 'Send', def: 'L', ctx: 'world', down() { const p = P(); if (!p) return; chatOut(String(ccMod.o.fmt || '{x} {y} {z}').replace(/\{x\}/g, Math.floor(p.pos.x)).replace(/\{y\}/g, Math.floor(p.pos.y)).replace(/\{z\}/g, Math.floor(p.pos.z)), ccMod.o.now); } } } });
    const amMod = Y.define({ id: 'automsg', name: 'Auto Message', item: 'paper', cat: 'utility', defaultOn: true, desc: 'Says "gg", or anything else, with one key.',
        options: [{ id: 'text', label: 'Message', type: 'text', def: 'gg', placeholder: 'gg' },
            { id: 'now', label: 'Send right away', desc: 'Otherwise it waits in the chat box.', type: 'bool', def: false }],
        keys: { send: { label: 'Send', def: 'Y', ctx: 'world', down() { chatOut(amMod.o.text, amMod.o.now); } } } });

    const ckMod = Y.define({
        id: 'cmdkeys', name: 'Command Keys', item: 'command_block', cat: 'utility', defaultOn: true, desc: 'Puts commands like /spawn on a key.',
        options: [{ id: 'list', label: 'Commands', type: 'list', def: [], placeholder: '/spawn', empty: 'No commands yet',
            parse: v => { v = String(v || '').trim(); if (!v) return null; return { cmd: v.startsWith('/') ? v : '/' + v, key: '' }; }, show: r => r.cmd,
            extra(li, r, i, paint, m) {
                const b = Y.ui.keyButton(() => (m.o.list[i] || {}).key || '', v => { const a = m.o.list.slice(); a[i] = Object.assign({}, a[i], { key: v }); Y.mods.setOpt(m, 'list', a); });
                b.style.height = '26px'; b.style.minWidth = '64px'; b.style.fontSize = '12px';
                li.appendChild(b);
            } }]
    });
    window.addEventListener('keydown', e => {
        if (!Y.mods.isOn('cmdkeys') || e.repeat || Y.keys.binding || !Y.inWorld() || Y.typing()) return;
        const id = Y.keyId(e), r = (ckMod.o.list || []).find(x => x.key && x.key === id);
        if (!r) return;
        e.preventDefault(); e.stopImmediatePropagation();
        chatOut(r.cmd, true);
    }, true);

    const kits = () => Y.data('kits') || {};
    function tidyData(v, deep) {
        if (v === null || typeof v === 'boolean' || typeof v === 'number') return v;
        if (typeof v === 'string') return v.slice(0, 4000);
        if (typeof v !== 'object' || deep > 10) return null;
        if (Array.isArray(v)) return v.slice(0, 200).map(x => tidyData(x, deep + 1));
        const out = {}; for (const k of Object.keys(v).slice(0, 100)) if (!/^(__proto__|constructor|prototype)$/.test(k)) out[k] = tidyData(v[k], deep + 1);
        return out;
    }
    const tidyFx = l => (Array.isArray(l) ? l : []).slice(0, 30).filter(e => e && Number.isInteger(e.i) && e.i > 0 && e.i < 100 && e.s > 0).map(e => ({ i: e.i, a: clamp(Math.round(+e.a) || 0, 0, 255), s: clamp(Math.round(+e.s), 1, 1e6) }));
    function tidyKit(k) {
        const whole = (v, a, b) => Math.min(b, Math.max(a, Math.round(+v) || a));
        const list = (l, max) => (Array.isArray(l) ? l : []).slice(0, max).map(s => s && typeof s === 'object' && /^[a-z0-9_:.-]{1,64}$/i.test(s.n) ? { n: s.n, c: whole(s.c, 1, 64), d: whole(s.d, 0, 100000), data: s.data && typeof s.data === 'object' && !Array.isArray(s.data) ? tidyData(s.data, 0) : null } : null);
        const out = k && typeof k === 'object' ? { main: list(k.main, 36), armor: list(k.armor, 4), off: list(k.off, 2), fx: tidyFx(k.fx), t: +k.t || Date.now() } : null;
        return out && kitCount(out) ? out : null;
    }
    const saveKits = k => Y.data('kits', k);
    let undoInv = null, sharing = '';
    const snapStack = s => {
        if (!s || !s.item || s.stackSize === 0) return null;
        let data = null; try { if (s.data && Object.keys(s.data).length) data = JSON.parse(JSON.stringify(s.data)); } catch (e) {}
        return { n: s.item.name, c: s.stackSize || 1, d: dmgOf(s), data };
    };
    function snapInv() {
        const p = P(); if (!p || !p.inventory) return null;
        const inv = p.inventory;
        return { main: (inv.main || []).map(snapStack), armor: (inv.armor || []).map(snapStack), off: (inv.offHand || []).map(snapStack), fx: snapFx(p), t: Date.now() };
    }
    function snapFx(p) {
        const out = [];
        try { for (const e of p.activePotionsMap.values()) out.push({ i: e.getPotionID(), a: e.getAmplifier(), s: Math.ceil(e.getDuration() / 20) }); } catch (e) { Y.WARN('kit effects', e); }
        return tidyFx(out);
    }
    let fxNames = null, fxForm = 0;
    const FX = [(who, n, e) => `/effect ${who} ${n} ${e.s} ${e.a}`, (who, n, e) => `/effect give ${who} ${n} ${e.s} ${e.a}`];
    const hasFx = e => { try { const x = [...P().activePotionsMap.values()].find(v => v.getPotionID() === e.i); return !!x && x.getAmplifier() >= e.a && x.getDuration() / 20 > e.s - 5; } catch (er) { return false; } };
    async function sendFx(e, n) {
        const cmd = FX[fxForm](P().profile.username, n, e);
        Y.chat.send(cmd);
        try { const l = G().chat.inputHistory; if (l[l.length - 1] === cmd) l.pop(); } catch (er) {}
        for (let i = 0; i < 10 && !hasFx(e); i++) await new Promise(r => setTimeout(r, 120));
        return hasFx(e);
    }
    async function giveFx(list) {
        if (!list || !list.length) return;
        if (!await Y.cheatsOn()) { Y.toast('The items are in, but effects need cheats to be on here', 4000); return; }
        if (!fxNames) { const T = Y.exportsOf(await Y.importModule(await Y.indexReady())).find(v => typeof v === 'function' && v.moveSpeed && v.moveSpeed.location); fxNames = new Map(Object.values(T || {}).filter(x => x && x.id && x.location).map(x => [x.id, x.location])); }
        let missed = 0;
        for (const e of list) {
            const n = fxNames.get(e.i); if (!Y.inWorld()) return;
            if (!n) { missed++; continue; }
            if (hasFx(e) || await sendFx(e, n)) continue;
            if (missed === 0) { fxForm = 1 - fxForm; if (await sendFx(e, n)) continue; fxForm = 1 - fxForm; }
            missed++;
        }
        if (missed) Y.toast(missed === list.length ? 'The items are in, but the server didn\'t give you the effects' : `The server didn't give you ${missed} of the effects`, 4000);
    }
    async function applyKit(k) {
        if (!creative()) throw new Error('kits only load in creative mode');
        await Ex.load();
        const W = Ex.items, U = Ex.stack, ctrl = Ex.ctrl, p = P();
        if (!W || !U || !ctrl || !p) throw new Error('Miniblox is still loading, try again');
        const inv = p.inventory;
        const mk = d => {
            if (!d) return null;
            const it = W.getItemByName(d.n); if (!it) return null;
            const s = new U(it, d.c || 1, d.d || 0);
            if (d.data) { try { s.data = JSON.parse(JSON.stringify(d.data)); } catch (e) {} }
            return s;
        };
        undoInv = snapInv();
        const fill = () => {
            for (let i = 0; i < inv.main.length; i++) inv.main[i] = mk(k.main && k.main[i]);
            for (let i = 0; i < inv.armor.length; i++) inv.armor[i] = mk(k.armor && k.armor[i]);
            for (let i = 0; i < (inv.offHand || []).length; i++) inv.offHand[i] = mk(k.off && k.off[i]);
            try { if (typeof inv.markDirty === 'function') inv.markDirty(); } catch (e) {}
        };
        const orig = inv.sendInventoryToServer, slot = inv.currentItem;
        inv.sendInventoryToServer = function () { inv.sendInventoryToServer = orig; fill(); return orig.call(this); };
        try { ctrl.giveHotbarItem(W.getItemByName('stone') || W.getItemByName((k.main.find(Boolean) || {}).n)); }
        finally { if (inv.sendInventoryToServer !== orig) inv.sendInventoryToServer = orig; }
        inv.currentItem = slot; try { G().info.selectedSlot = slot; } catch (e) {}
        await giveFx(k.fx);
    }
    const kitCount = k => [...(k.main || []), ...(k.armor || []), ...(k.off || [])].filter(Boolean).length;
    const fxCount = k => { const n = (k.fx || []).length; return n ? ` and ${n} effect${n > 1 ? 's' : ''}` : ''; };
    const Kits = {
        save(name) { const s = snapInv(); if (!s) throw new Error('join a world first'); const all = kits(); all[name] = s; saveKits(all); return s; },
        async load(name) { const k = kits()[name]; if (!k) throw new Error('no kit called "' + name + '"'); await applyKit(k); },
        del(name) { const all = kits(); if (!all[name]) return false; delete all[name]; saveKits(all); return true; },
        async undo() { if (!undoInv) throw new Error('nothing to undo'); const u = undoInv; await applyKit(u); undoInv = null; },
        list: () => Object.keys(kits()).sort(), get: name => kits()[name], use: applyKit, tidy: tidyKit, count: k => kitCount(k), fxCount,
        put(name, k) { const all = kits(), base = String(name || 'kit').trim().replace(/\s+/g, '_').slice(0, 40) || 'kit'; let n = base; for (let i = 2; Object.hasOwn(all, n); i++) n = base + '_' + i; all[n] = k; saveKits(all); return n; }
    };
    Y.kits = Kits;
    Y.define({ id: 'kits', name: 'Kits', item: 'chest', cat: 'utility', always: true, page: 'kits', desc: 'Saves creative inventories, with the effects you have.' });
    Y.menu.addPage({
        id: 'kits', label: 'Kits', icon: 'chest', color: '#e0a85a', group: 'mods', order: 30,
        render(el, ui) {
            const s = ui.section('');
            const nameRow = h('<div class="yt-row"><div class="yt-l"><b>Save this inventory</b></div><input class="yt-in" type="text" placeholder="Name" style="width:180px"></div>');
            const inp = nameRow.querySelector('input');
            const saveBtn = h(`<button class="yt-btn go" type="button">${Y.icon('plus', '#fff', 11)}<span>Save</span></button>`);
            saveBtn.onclick = () => { const n = inp.value.trim().replace(/\s+/g, '_'); if (!n) return Y.toast('Give it a name first'); try { Kits.save(n); Y.toast('Saved kit ' + n); Y.menu.refresh(); } catch (e) { Y.toast(e.message); } };
            nameRow.appendChild(saveBtn); s.rows.appendChild(nameRow);
            const all = kits(), names = Kits.list();
            if (!names.length) s.rows.appendChild(h('<div class="yt-empty">No kits yet. They work in creative, and /fkit load &lt;name&gt; loads one from chat.</div>'));
            for (const n of names) {
                const k = all[n];
                s.rows.appendChild(ui.buttonsRow(n, kitCount(k) + ' items' + fxCount(k) + ', saved ' + new Date(k.t || Date.now()).toLocaleDateString(), [
                    { label: 'Load', kind: 'go', onClick: async () => { try { await Kits.load(n); Y.toast('Loaded ' + n); } catch (e) { Y.toast('Could not load: ' + e.message); } } },
                    { label: 'Share', onClick: () => { sharing = sharing === n ? '' : n; Y.menu._keepScroll = true; Y.menu.refresh(); } },
                    { label: 'Delete', kind: 'bad', onClick: () => { if (confirm('Delete kit ' + n + '?')) { Kits.del(n); Y.menu.refresh(); } } }
                ]));
                if (sharing === n) {
                    if (Y.kitShare) s.rows.appendChild(Y.kitShare.form(n, k, ui));
                    s.rows.appendChild(ui.buttonsRow('Or copy it', 'For somebody who isn\'t online. They press Paste on this page.', [{ label: 'Copy as text', onClick: async () => { try { await navigator.clipboard.writeText(JSON.stringify({ yetiKit: n, kit: k })); Y.toast('Kit copied, send it to a friend'); } catch (e) { Y.toast('Your browser blocked copying'); } } }]));
                }
            }
            s.rows.appendChild(ui.buttonsRow('Got a kit from a friend?', 'Copy it, then press Paste.', [{ label: 'Paste', onClick: async () => {
                try { const d = JSON.parse(await navigator.clipboard.readText()); const k = d && d.yetiKit && tidyKit(d.kit); if (!k) throw 0; Y.toast('Saved it as ' + Kits.put(d.yetiKit, k)); Y.menu.refresh(); } catch (e) { Y.toast('That\'s not a kit'); }
            } }, { label: 'Undo last load', onClick: async () => { try { await Kits.undo(); Y.toast('Inventory put back'); } catch (e) { Y.toast(e.message); } } }]));
            el.appendChild(s);
            if (Y.kitShare) Y.kitShare.list(el, ui);
        }
    });

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    const SMALL = { a: 'ᴀ', b: 'ʙ', c: 'ᴄ', d: 'ᴅ', e: 'ᴇ', f: 'ꜰ', g: 'ɢ', h: 'ʜ', i: 'ɪ', j: 'ᴊ', k: 'ᴋ', l: 'ʟ', m: 'ᴍ', n: 'ɴ', o: 'ᴏ', p: 'ᴘ', q: 'ǫ', r: 'ʀ', s: 'ꜱ', t: 'ᴛ', u: 'ᴜ', v: 'ᴠ', w: 'ᴡ', x: 'x', y: 'ʏ', z: 'ᴢ' };
    function calc(expr) {
        const s = String(expr).replace(/\s+/g, ''); let i = 0;
        const peek = () => s[i], eat = c => { if (s[i] === c) { i++; return true; } return false; };
        function prim() {
            if (eat('(')) { const v = add(); if (!eat(')')) throw new Error('missing )'); return v; }
            if (eat('-')) return -prim();
            if (eat('+')) return prim();
            const m = s.slice(i).match(/^\d+(\.\d+)?|^\.\d+/); if (!m) throw new Error('unexpected "' + (peek() || 'end') + '"');
            i += m[0].length; return parseFloat(m[0]);
        }
        function pow() { const b = prim(); return eat('^') ? Math.pow(b, pow()) : b; }
        function mul() { let v = pow(); for (;;) { if (eat('*')) v *= pow(); else if (eat('/')) v /= pow(); else if (eat('%')) v %= pow(); else return v; } }
        function add() { let v = mul(); for (;;) { if (eat('+')) v += mul(); else if (eat('-')) v -= mul(); else return v; } }
        const v = add(); if (i < s.length) throw new Error('unexpected "' + s[i] + '"'); return v;
    }
    const fmtN = v => Number.isInteger(v) ? String(v) : (Math.round(v * 1e6) / 1e6).toString();
    Y.cmd.add('ftext', (args, raw) => {
        const [sub, ...rest] = raw.split(/\s+/); const text = raw.slice(sub ? sub.length : 0).trim();
        if (sub !== 'to_small' || !text) return local('\\yellow\\Usage: /ftext to_small <text>');
        const out = text.toLowerCase().replace(/[a-z]/g, c => SMALL[c] || c);
        if (navigator.clipboard) navigator.clipboard.writeText(out).catch(() => {});
        local('\\gray\\Copied: \\white\\' + out); setTimeout(() => Y.chat.open(out), 50);
    }, 'ftext to_small <text> - small caps');
    Y.cmd.add('fcalc', args => {
        const [sub, a, b] = args;
        try {
            if (sub === 'stack') { const n = Math.floor(+a), size = Math.floor(+b) || 64; if (!(n >= 0)) throw new Error('give a number of items'); return local(`\\aqua\\${n} items\\white\\ = ${Math.floor(n / size)} stacks + ${n % size} (stacks of ${size})`); }
            if (sub === 'item') { const n = +a, size = Math.floor(+b) || 64; if (!(n >= 0)) throw new Error('give a number of stacks'); return local(`\\aqua\\${fmtN(n)} stacks\\white\\ = ${Math.round(n * size)} items`); }
            if (sub === 'math') { const e = args.slice(1).join(' '); return local(`\\aqua\\${e}\\white\\ = ${fmtN(calc(e))}`); }
            local('\\yellow\\Usage: /fcalc stack <items> [size], item <stacks> [size], math <sum>');
        } catch (e) { local('\\red\\' + e.message); }
    }, 'fcalc stack|item|math - calculator');
    Y.cmd.add('fkit', async args => {
        const [sub, name] = args;
        try {
            if (sub === 'create' || sub === 'save' || sub === 'update') { if (!name) throw new Error('give the kit a name'); const k = Kits.save(name); return local(`\\green\\Saved kit ${name} (${kitCount(k)} items)`); }
            if (sub === 'load') { if (!name) throw new Error('which kit?'); await Kits.load(name); return local('\\green\\Loaded kit ' + name); }
            if (sub === 'delete') { return local(Kits.del(name) ? '\\green\\Deleted ' + name : '\\red\\No kit called ' + name); }
            if (sub === 'undo') { await Kits.undo(); return local('\\green\\Inventory put back'); }
            if (sub === 'preview') { const k = kits()[name]; if (!k) throw new Error('no kit called ' + name); const counts = {}; for (const s of [...k.main, ...k.armor, ...(k.off || [])].filter(Boolean)) counts[s.n] = (counts[s.n] || 0) + s.c; return local('\\aqua\\' + name + ':\\white\\ ' + Object.entries(counts).map(([n, c]) => titleCase(n) + ' x' + c).join(', ')); }
            if (sub === 'share') { const k = kits()[name]; if (!k) throw new Error('no kit called ' + name); await navigator.clipboard.writeText(JSON.stringify({ yetiKit: name, kit: k })); return local('\\green\\Kit copied to the clipboard'); }
            if (sub === 'edit') { Y.menu.open('kits'); return; }
            const l = Kits.list(); local('\\yellow\\Kits: ' + (l.length ? l.join(', ') : 'none yet') + '. Use /fkit create|load|delete|preview|share|undo <name>');
        } catch (e) { local('\\red\\' + e.message); }
    }, 'fkit create|load|delete|preview|share|undo <name> - creative kits');
    Y.cmd.add('yeti', args => {
        if (args[0] === 'help') { local('\\aqua\\YetiClient commands:'); for (const [n, c] of Y.cmd.list()) local('\\gray\\/' + (c.help || n)); return; }
        Y.menu.open();
    }, 'yeti [help] - open the menu, or this list');
})();
