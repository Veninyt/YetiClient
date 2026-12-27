/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// Everything about how far you see: Farther Render, Chunk Loading and Distant Land.
(function () {
    'use strict';
    const Y = window.__YETI__;
    if (!Y || Y.__chunks) return;
    Y.__chunks = true;
    const { now } = Y;
    const G = () => Y.game();
    const P = () => { const g = G(); return g && g.player; };
    const rd = () => { const s = Y.settings(); return s && s.renderDistance ? +s.renderDistance.value || 5 : 5; };

    // farther render
    // Miniblox's slider stops at 8 and its servers don't send anything past 10 chunks. So 10 is what gets asked for, and
    // everything you have seen stays up to the distance you picked instead of being thrown away and loaded again.
    const SENT = 10;
    const farther = Y.define({
        id: 'farrender', name: 'Farther Render', item: 'lantern', cat: 'perf', defaultOn: false,
        desc: 'Goes past Miniblox\'s render distance limit and keeps the chunks you have already seen.',
        options: [{ id: 'dist', label: 'Render distance', desc: 'Miniblox sends 10 chunks at most. Above that you see more the more you walk around, and it needs more memory.', type: 'range', min: 4, max: 20, step: 1, def: 12, fmt: v => v + ' chunks' }],
        enable() { Y.settingsReady().then(s => { if (!s || !farther._on) return; if (Y.data('rdWas') == null) Y.data('rdWas', s.renderDistance.value); setRd(s); }); },
        disable() { const s = Y.settings(), was = Y.data('rdWas'); if (s && was != null) { s.renderDistance.value = was; if (this.limit) s.renderDistance.max = this.limit; Y.data('rdWas', null); } old.clear(); },
        onOption() { const s = Y.settings(); if (farther._on && s) setRd(s); }
    });
    let rdSoon = 0;
    function setRd(s) {
        clearTimeout(rdSoon);
        rdSoon = setTimeout(() => {
            if (!farther._on) return;
            const r = s.renderDistance; if (!farther.limit) farther.limit = r.max;
            r.max = Math.max(farther.limit, farther.o.dist);
            if (r.value !== farther.o.dist) r.value = farther.o.dist;
        }, 250);
    }
    // The server doesn't tell you about blocks that change that far out, so a kept chunk is asked for again once you get
    // near it. If nothing changed the server only says so, and there is nothing to draw again.
    const old = new Map();   // "x,z" -> true, kept chunks that were out of reach
    function hookKeeping() {
        const cm = G().chunkManager;
        if (!cm || cm.__ytKeep || typeof cm.isWithinRenderDistanceXZ !== 'function') return;
        const within = cm.isWithinRenderDistanceXZ, same = cm.handlePacketChunkUnchanged, apply = cm.applyChunkData;
        // Only ask for what the server really sends. It counts from where you are, and with Chunk Loading the middle can be
        // somewhere else. Chunks it never answers for would keep the others waiting.
        cm.isWithinRenderDistanceXZ = function (x, z, c, r) {
            if (r !== rd() || !farther._on && !loading._on) return within.call(this, x, z, c, r);
            if (!within.call(this, x, z, c, Math.min(r, SENT))) return false;
            const p = loading._on && P(); if (!p) return true;
            return within.call(this, x, z, { x: Math.floor(p.pos.x) >> 4, z: Math.floor(p.pos.z) >> 4 }, SENT);
        };
        cm.applyChunkData = function (e) { const r = apply.apply(this, arguments); if (farther._on) { const ch = G().world.getChunkByID(e.x, e.z); if (ch) ch.__ytCame = ch.modCount; } return r; };
        cm.handlePacketChunkUnchanged = function (e) {
            const w = G().world;
            if (farther._on && w.chunkProvider.isLoaded(e.x, e.z)) {
                const ch = w.getChunkByID(e.x, e.z);
                if (ch && ch.__ytCame !== undefined && ch.__ytCame === ch.modCount) { for (const p of this.requestedChunks.values()) if (p.x === e.x && p.z === e.z) { this.releaseChunkRequest(p); break; } return; }
            }
            return same.apply(this, arguments);
        };
        Object.defineProperty(cm, '__ytKeep', { value: true });
    }
    function freshen() {
        const g = G(), cm = g.chunkManager, p = P(); if (!farther._on || rd() <= SENT - 2 || !cm || !p) { old.clear(); return; }
        const px = Math.floor(p.pos.x) >> 4, pz = Math.floor(p.pos.z) >> 4; let n = 0;
        for (const m of g.chunkRenderManager.meshes.values()) {
            const c = m.pos, d = Math.hypot(c.x - px, c.z - pz), k = c.x + ',' + c.z;
            if (d > SENT + 0.5) old.set(k, true);
            else if (d < SENT - 0.5 && old.has(k) && n < 3 && cm.requestedChunks.size < 6) { old.delete(k); n++; cm.requestChunk(c); }
        }
        if (old.size > 3284) old.clear();
    }
    // Miniblox only drops one chunk at a time. That's too slow for a bigger circle when you fly: twice as many as needed
    // stayed loaded, and those cost FPS and memory.
    const FAST = 8;
    function tidy() {
        const cm = G().chunkManager, cp = G().world.chunkProvider; if (!cm || typeof cm.unloadsPerTick !== 'number' || !cp.getLoadedChunkCount) return;
        const many = (farther._on || loading._on) && cp.getLoadedChunkCount() > 3.3 * (rd() + 2) ** 2;
        if (many) cm.unloadsPerTick = FAST; else if (cm.unloadsPerTick === FAST) cm.unloadsPerTick = 1;
    }
    // When the browser runs low on memory, Miniblox sets the render distance to 3 and loads everything again. It never puts
    // it back, so that happens here once there is room. The second time it stays low, or it would go on like that forever.
    const cut = { last: 0, at: 0, n: 0, full: 0 };
    const memory = () => { const m = performance.memory; return m && m.jsHeapSizeLimit ? Math.max(m.usedJSHeapSize, m.totalJSHeapSize) / m.jsHeapSizeLimit : 0; };
    function watch() {
        const s = Y.settings(), t = now(); if (!farther._on || !s || !s.renderDistance) { cut.last = cut.at = 0; return; }
        const v = +s.renderDistance.value, want = farther.o.dist, mem = memory();
        if (mem > 0.6) cut.full = t;
        if (v < want && cut.last === want && cut.full && t - cut.full < 15000) {
            if (++cut.n > 1) Y.toast('Your browser is out of memory. Pick a lower number in Farther Render', 5000); else cut.at = t;
        }
        cut.last = v;
        if (!cut.at || t - cut.at < 15000 || mem > 0.5) return;
        cut.at = 0; if (v < want) setRd(s);
    }
    Y.on('leave', () => { old.clear(); cut.n = 0; });

    // chunk loading
    // Miniblox keeps you in the middle of the loaded land, so every 16 blocks a new row comes in. Here the middle stays
    // where it is until you get close to the edge, then everything ahead of you loads in one go.
    const loading = Y.define({
        id: 'chunkload', name: 'Chunk Loading', item: 'hopper', cat: 'perf', defaultOn: false,
        desc: 'You choose how close to the edge of the loaded land you get before new chunks load.',
        options: [{ id: 'edge', label: 'Load more when the edge is', type: 'range', min: 1, max: 128, step: 1, def: 32, fmt: v => v === 1 ? '1 block away' : v + ' blocks away' }]
    });
    const mid = { x: 0, z: 0, r: 0, w: null }, pace = { x: 0, z: 0, t: 0, v: 0 };
    function middle(at) {
        // with Farther Render the slider can say 20, but no more than 10 around the middle get loaded
        const r = Math.min(rd(), SENT), w = G() && G().world, left = (r + 0.5) * 16 - Math.hypot(at.x - mid.x, at.z - mid.z), t = now();
        if (t - pace.t > 300) { pace.v = Math.hypot(at.x - pace.x, at.z - pace.z) / (t - pace.t) * 1000; pace.x = at.x; pace.z = at.z; pace.t = t; }
        const early = Math.min(64, pace.v * 1.5);   // chunks need a moment to get here, so start sooner when you're fast
        if (mid.w !== w || mid.r !== r || left <= loading.o.edge + early) { mid.w = w; mid.r = r; mid.x = Math.floor(at.x / 16) * 16 + 8; mid.z = Math.floor(at.z / 16) * 16 + 8; }
        return mid;
    }
    function hookLoading() {
        const cm = G().chunkManager;
        if (!cm || cm.__ytMid || !cm.focalPoint) return;
        const at = cm.focalPoint;
        cm.focalPoint = { get x() { return loading._on ? middle(at).x : at.x; }, get y() { return at.y; }, get z() { return loading._on ? middle(at).z : at.z; } };
        Object.defineProperty(cm, '__ytMid', { value: true });
    }

    // distant land
    // The world map keeps the height and color of the ground, and past your render distance that gets drawn as big simple
    // blocks: 2 blocks wide close by, 16 far out. The server sends land up to 10 chunks away, so what you haven't been to
    // yet is asked for one chunk at a time while nothing else loads. It goes on the map and is thrown away again.
    const T = 128;   // blocks in a tile, a quarter of a region of the map
    const land = Y.define({
        id: 'horizons', name: 'Distant Land', item: 'grass_block', cat: 'perf', defaultOn: false,
        desc: 'Shows the land past your render distance, with less detail the farther it is. Places you have been to stay visible from much farther.',
        options: [
            { id: 'range', label: 'See up to', type: 'range', min: 12, max: 96, step: 4, def: 48, fmt: v => v + ' chunks' },
            { id: 'detail', label: 'Detail', type: 'select', def: '2', choices: [['4', 'Low'], ['2', 'Normal'], ['1', 'High']] },
            { id: 'ask', label: 'Get land around you', desc: 'Up to 10 chunks. Without it you only see places you have been to.', type: 'bool', def: true },
            { id: 'fog', label: 'Fog at the far end', type: 'bool', def: true }],
        disable() { clear(); },
        onOption(id) { if (id === 'detail') clear(); }
    });
    const L = { C: null, mat: null, mask: null, tiles: new Map(), queue: [], reach: 0, fog: 0, far: 0, sig: '', world: null, building: 0, ms: 0 };
    const Map3 = () => window.__BLOXMAP__;

    async function prepare() {
        if (L.C || L.building) return;
        L.building = 1;
        try {
            const C = await Y.three();
            if (!C.Mesh || !C.BufferGeometry || !C.BufferAttribute || !C.MeshBasicMaterial || !C.CanvasTexture) throw new Error('three.js parts missing');
            const cv = document.createElement('canvas'); cv.width = cv.height = 64;
            const tex = new C.CanvasTexture(cv);
            tex.minFilter = tex.magFilter = 1003; tex.generateMipmaps = false; tex.flipY = false;
            const c = cv.getContext('2d', { willReadFrequently: true });
            L.mask = { cv, c, tex, im: c.createImageData(64, 64) };
            const mat = L.mat = new C.MeshBasicMaterial({ vertexColors: true, fog: true, side: 2 });
            // chunks Miniblox draws itself are marked in a small picture, so the same land isn't drawn twice
            mat.onBeforeCompile = sh => {
                sh.uniforms.ytMask = { value: tex };
                sh.vertexShader = 'uniform sampler2D ytMask;\nattribute vec4 ytCh;\n' + sh.vertexShader.replace('#include <fog_vertex>', `#include <fog_vertex>
                    vec2 ytC = ytCh.xy + floor(modelMatrix[3].xz / 16.0 + 0.5);
                    if (length(mvPosition.xyz) < 500.0 && texture2D(ytMask, (mod(ytC, 64.0) + 0.5) / 64.0).r > 0.5) gl_Position = vec4(0.0, 0.0, -3.0, 1.0);`);
            };
            mat.customProgramCacheKey = () => 'yt-land';
            L.C = C;
        } catch (e) { Y.WARN('distant land', e); }
        L.building = 0;
    }
    function drop(t) { if (t.mesh) { if (t.mesh.parent) t.mesh.parent.remove(t.mesh); t.mesh.geometry.dispose(); t.mesh = null; } }
    function clear() { for (const t of L.tiles.values()) drop(t); L.tiles.clear(); L.queue = []; L.reach = L.fog = 0; L.sig = ''; }
    Y.on('leave', () => { clear(); scout.asked.clear(); scout.done.clear(); scout.list = []; scout.at = ''; });

    // land that isn't on the map yet
    const scout = { asked: new Map(), done: new Set(), list: [], at: '', next: 0, ms: 0, got: 0, frame: 16, last: 0 };
    const mine = (x, z) => { const p = P(), r = rd(); return Math.max(Math.abs(x - (Math.floor(p.pos.x) >> 4)), Math.abs(z - (Math.floor(p.pos.z) >> 4))) <= r; };   // Miniblox gets this one itself
    function hookScout() {
        const cm = G().chunkManager;
        if (!cm || cm.__ytScout || typeof cm.handlePacketChunkData !== 'function') return;
        const data = cm.handlePacketChunkData;
        cm.handlePacketChunkData = function (t) {
            const w = G().world;
            if (!scout.asked.delete(t.x + ',' + t.z) || t.dimension !== w.dimensionId || w.chunkProvider.isLoaded(t.x, t.z) || mine(t.x, t.z)) return data.apply(this, arguments);
            const t0 = now(), cp = w.chunkProvider;
            try { cp.loadChunk(t.x, t.z, t); const ch = w.getChunkByID(t.x, t.z); if (ch) Map3().scanner.scan(ch); } catch (e) { if (!scout.bad) { scout.bad = true; Y.WARN('distant land', e); } }
            try { cp.unloadChunk(t.x, t.z); } catch (e) { /* never got in */ }
            scout.got++; scout.ms = scout.ms * 0.9 + (now() - t0) * 0.1;
            return Promise.resolve();
        };
        Object.defineProperty(cm, '__ytScout', { value: true });
    }
    const seen = (x, z) => { const r = Map3().store.regions.get((x >> 8) + ',' + (z >> 8)); return !!r && r.rgba[(((z & 255) << 8) + (x & 255)) * 4 + 3] > 0; };
    function ask() {
        const g = G(), cm = g.chunkManager, p = P(), M = Map3(), t = now(), r = rd();
        if (!land.o.ask || r >= SENT || scout.bad || t < scout.next || !M.scanner.access || Y.fighting && Y.fighting() || Y.inFight && Y.inFight() || cm.requestedChunks.size) return;
        for (const [k, at] of scout.asked) if (t - at > 6292) { scout.asked.delete(k); scout.done.delete(k); }
        if (scout.asked.size > 1) return;
        const px = Math.floor(p.pos.x) >> 4, pz = Math.floor(p.pos.z) >> 4, at = px + ',' + pz + ',' + r;
        if (at !== scout.at) {
            scout.at = at; scout.list = [];
            for (let x = -SENT; x <= SENT; x++) for (let z = -SENT; z <= SENT; z++) { const d = Math.hypot(x, z); if (d <= SENT && Math.max(Math.abs(x), Math.abs(z)) > r) scout.list.push([d, px + x, pz + z]); }
            scout.list.sort((a, b) => b[0] - a[0]);   // taken from the end, so the closest comes first
        }
        const any = g.chunkRenderManager.meshes.values().next().value; if (!any) return;
        for (let i = 0; i < 60 && scout.list.length; i++) {
            const [, x, z] = scout.list.pop(), k = x + ',' + z;
            if (scout.done.has(k)) continue;
            const reg = M.store.region(x >> 4, z >> 4, false);
            if (reg && reg.state !== 'ready') { scout.list.push([0, x, z]); scout.next = t + 200; return; }   // still being read from the browser's storage
            scout.done.add(k);
            if (seen(x * 16 + 8, z * 16 + 8)) continue;
            const c = new any.pos.constructor(x, z);
            scout.asked.set(k, t); cm.requestChunk(c); cm.releaseChunkRequest(c);   // Miniblox doesn't have to wait for it
            scout.next = t + (scout.frame > 34 ? 500 : 90); return;
        }
    }
    // how far around you most of the land is known. The fog ends there, so you don't look at the edge of nothing.
    function reach(px, pz, from, to) {
        let far = 0, miss = 0;
        for (let d = from; d <= to; d += 16) {
            let k = 0; for (let a = 0; a < 24; a++) if (seen(Math.floor(px + Math.cos(a * 0.2618) * d), Math.floor(pz + Math.sin(a * 0.2618) * d))) k++;
            if (k >= 13) { far = d; miss = 0; } else if (++miss > 1) break;
        }
        return far;
    }

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    // every tile gets put together in here first
    const buf = { pos: new Int16Array(1 << 17), color: new Uint16Array(1 << 17), ch: new Uint8Array(1 << 17) };
    const grow = () => { for (const k in buf) { const old = buf[k]; buf[k] = new old.constructor(old.length * 2); buf[k].set(old); } };
    // what the map knows about one tile, as a mesh
    const DIRS = [[1, 0, 0.62], [-1, 0, 0.62], [0, 1, 0.8], [0, -1, 0.8]];
    const DIRT = [122, 87, 60], STONE = [118, 118, 118];
    function build(tx, tz, cell) {
        const M = Map3(), reg = M.store.region(tx >> 1, tz >> 1, false);
        if (!reg) return { mesh: null, cell, v: 0 };
        if (reg.state !== 'ready') return null;
        const R = 256, ox = (tx & 1) * T, oz = (tz & 1) * T, n = T / cell, w = n + 2, step = Math.max(1, cell >> 2), all = (cell / step) ** 2;
        const H = new Int16Array(w * w).fill(-1), U = new Int16Array(w * w).fill(-1), col = new Float32Array(n * n * 3), kind = new Uint8Array(n * n);   // kind: 1 grass, 2 water, 3 snow
        const lawn = [0, 0, 0, 0];
        for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) {
            const a = [0, 0, 0, 0, 0], t = [0, 0, 0, 0, 0, 0];   // the open ground, and what grows on it
            for (let dz = 0; dz < cell; dz += step) for (let dx = 0; dx < cell; dx += step) {
                const i = (oz + z * cell + dz) * R + ox + x * cell + dx, j = i * 4;
                if (!reg.rgba[j + 3]) continue;
                const h = reg.h[i], u = reg.g[i], up1 = i >= R && reg.rgba[j - R * 4 + 3] ? reg.h[i - R] : h;
                const water = reg.rgba[j + 2] > reg.rgba[j] * 1.65 && reg.rgba[j + 2] > reg.rgba[j + 1] * 1.3;
                const f = water ? 1 : Math.max(0.72, Math.min(1.22, 1 + (h - up1) * 0.07));   // the map darkens slopes, here the light does that
                const q = u && h - u > 2 ? t : a;
                q[0] += reg.rgba[j] / f; q[1] += reg.rgba[j + 1] / f; q[2] += reg.rgba[j + 2] / f; q[3] += u && h - u <= 2 ? u : h; q[4]++;
                if (q === t) t[5] += u;
            }
            const tree = t[4] > a[4], q = tree ? t : a, k = q[4], c = (z * n + x) * 3, i = (z + 1) * w + x + 1;
            if ((a[4] + t[4]) * 2 < all) continue;
            let r = Math.min(255, q[0] / k), g = Math.min(255, q[1] / k), b = Math.min(255, q[2] / k);
            if (b > r * 1.65 && b > g * 1.3) { r = 50; g = 94; b = 134; kind[z * n + x] = 2; }   // the map paints water brighter than it is
            else if (Math.min(r, g, b) > 180 && Math.max(r, g, b) < Math.min(r, g, b) * 1.12) kind[z * n + x] = 3;
            else if (!tree && g > r * 1.12 && g > b * 1.3) { kind[z * n + x] = 1; lawn[0] += r; lawn[1] += g; lawn[2] += b; lawn[3]++; }
            col[c] = r; col[c + 1] = g; col[c + 2] = b;
            H[i] = Math.round(q[3] / k) + 1; if (tree) U[i] = Math.round(t[5] / k) + 1;
        }
        // the row around it comes from the neighbors, so there is no wall between two tiles
        for (let i = 0; i < n; i++) for (const [x, z] of [[-1, i], [n, i], [i, -1], [i, n]]) H[(z + 1) * w + x + 1] = M.store.height(tx * T + x * cell + (cell >> 1), tz * T + z * cell + (cell >> 1)) + 1 || -1;
        let q4 = 0;   // corners so far, times 4
        const up = y => Math.round(y * 9);   // in ninths, because water stops a ninth below the top of its block
        const full = v => { v *= 257; return v > 65535 ? 65535 : v; };   // Miniblox shows its block textures as they are, without any color conversion
        const quad = (ax, ay, az, bx, by, bz, cx, cy, cz, dx, dy, dz, r, g, b, x, z) => {
            if (q4 + 16 > buf.pos.length) grow();
            const p = buf.pos, c = buf.color, m = buf.ch;
            p[q4] = ax; p[q4 + 1] = up(ay); p[q4 + 2] = az; p[q4 + 4] = bx; p[q4 + 5] = up(by); p[q4 + 6] = bz;
            p[q4 + 8] = cx; p[q4 + 9] = up(cy); p[q4 + 10] = cz; p[q4 + 12] = dx; p[q4 + 13] = up(dy); p[q4 + 14] = dz;
            r = full(r); g = full(g); b = full(b);
            for (const end = q4 + 16; q4 < end; q4 += 4) { c[q4] = r; c[q4 + 1] = g; c[q4 + 2] = b; m[q4] = x; m[q4 + 1] = z; }
        };
        const side = (x0, x1, z0, z1, dx, dz, top, end, r, g, b, x, z) => {
            const ax = dx > 0 ? x1 : dx < 0 ? x0 : dz > 0 ? x0 : x1, az = dz > 0 ? z1 : dz < 0 ? z0 : dx > 0 ? z1 : z0;
            const bx = dx ? ax : dz > 0 ? x1 : x0, bz = dz ? az : dx > 0 ? z0 : z1;
            quad(ax, top, az, ax, end, az, bx, end, bz, bx, top, bz, r, g, b, x, z);
        };
        // the middle of a treetop: as many cells of the same height on one side as on the other, and nothing higher
        const run = (at, by) => { let k = 0; while (k < 5 && U[at + by * (k + 1)] >= 0 && H[at + by * (k + 1)] === H[at]) k++; return H[at + by * (k + 1)] > H[at] ? -9 : k; };
        const middle = at => { const l = run(at, -1), r = run(at, 1), t = run(at, -w), b = run(at, w); return Math.min(l, r, t, b) >= 0 && (l - r >> 1) === 0 && (t - b >> 1) === 0; };
        const grass = lawn[3] ? lawn.slice(0, 3).map(v => v / lawn[3] * 0.72) : null;
        for (let z = 0; z < n; z++) for (let x = 0; x < n; x++) {
            const at = (z + 1) * w + x + 1, h = H[at]; if (h < 0) continue;
            const c = (z * n + x) * 3, r = col[c], g = col[c + 1], b = col[c + 2], kd = kind[z * n + x], u = U[at], tree = u >= 0;
            const x0 = x * cell, x1 = x0 + cell, z0 = z * cell, z1 = z0 + cell, cx = x0 >> 4, cz = z0 >> 4;
            const air = tree && cell <= 4 && h - u > 3, low = air ? Math.max(u + 2, h - 4) : -1;   // close by you can look under the leaves
            const shade = kd === 2 ? 1 : 0.95 + ((x * 89 ^ z * 69 ^ tx * 84 ^ (tx + tz) * 73) & 7) / 80;   // a little uneven, like the real textures
            const lid = kd === 2 ? h - 1 / 9 : h;
            quad(x0, lid, z0, x0, lid, z1, x1, lid, z1, x1, lid, z0, r * shade, g * shade, b * shade, cx, cz);
            if (air) { const [r2, g2, b2] = grass || [r * 0.7, g * 0.7, b * 0.7]; quad(x0, u, z0, x0, u, z1, x1, u, z1, x1, u, z0, r2, g2, b2, cx, cz); }
            if (air && middle(at)) { const m = x0 + (cell - 1 >> 1), o = z0 + (cell - 1 >> 1); for (const [dx, dz, sh] of DIRS) side(m, m + 1, o, o + 1, dx, dz, low, u, 98 * sh, 76 * sh, 48 * sh, cx, cz); }
            for (const [dx, dz, sh] of DIRS) {
                const next = at + dz * w + dx, edge = x + dx < 0 || z + dz < 0 || x + dx >= n || z + dz >= n;
                let o = H[next]; if (!tree && U[next] >= 0) o = U[next];
                // Miniblox's own land can start at any chunk border and never has exactly the same height, so hang down a little there
                const rim = cell <= 4 && !((dx ? (dx > 0 ? x1 : x0) : dz > 0 ? z1 : z0) & 15) ? h - (kd === 2 ? 1 : 3) : 999;
                if (o < 0) o = kd === 2 ? h : edge ? Math.max(0, h - 20) : Math.max(0, h - 8);   // nobody knows what's next to it, so close the gap
                else if (edge) o = Math.min(o, h - (cell >> 1));   // the neighbor can have bigger blocks
                if (kd === 2 && h - o < 2) o = h;
                o = Math.max(0, Math.min(o, rim));
                if (air) o = Math.max(o, low);
                if (o >= h) continue;
                const wall = (top, end, q) => { if (end < top) side(x0, x1, z0, z1, dx, dz, top, end, q[0] * sh, q[1] * sh, q[2] * sh, cx, cz); };
                // under grass and snow there is some dirt, and then stone
                if (kd === 1 || kd === 3) { const turf = [(r + DIRT[0] * 2) / 3, (g + DIRT[1] * 2) / 3, (b + DIRT[2] * 2) / 3], mid = Math.max(o, h - 4); wall(h, mid, turf); wall(mid, o, STONE); }
                else if (kd === 2) wall(lid, o, [r / sh, g / sh, b / sh]);
                else wall(h, o, [r * 0.95, g * 0.95, b * 0.95]);
            }
        }
        const v = reg.q ? reg.q[(tz & 1) * 2 + (tx & 1)] : 0;
        if (!q4) return { mesh: null, cell, v };
        const { BufferGeometry, BufferAttribute, Mesh } = L.C, geo = new BufferGeometry(), quads = q4 / 16;
        const idx = quads > 16383 ? new Uint32Array(quads * 6) : new Uint16Array(quads * 6);
        for (let i = 0, k = 0, c = 0; i < quads; i++, c += 4) { idx[k++] = c; idx[k++] = c + 1; idx[k++] = c + 2; idx[k++] = c; idx[k++] = c + 2; idx[k++] = c + 3; }
        geo.setAttribute('position', new BufferAttribute(buf.pos.slice(0, q4), 4));
        geo.setAttribute('color', new BufferAttribute(buf.color.slice(0, q4), 4, true));
        geo.setAttribute('ytCh', new BufferAttribute(buf.ch.slice(0, q4), 4));
        geo.setIndex(new BufferAttribute(idx, 1));
        geo.computeBoundingSphere();
        const mesh = new Mesh(geo, L.mat);
        mesh.name = 'yeti-land'; mesh.position.set(tx * T, 0, tz * T); mesh.scale.y = 1 / 9; mesh.matrixAutoUpdate = false; mesh.updateMatrix();
        mesh.castShadow = mesh.receiveShadow = false;
        return { mesh, cell, v };
    }

    function plan() {
        const M = Map3(), p = P(), g = G(), scene = g && g.gameScene && g.gameScene.scene;
        if (!M || !p || !scene || !L.C || !M.store.world || (g.world && g.world.dimensionId === -1)) { if (L.tiles.size) clear(); return; }
        if (L.world !== M.store.world) { clear(); L.world = M.store.world; }
        const range = Math.max(land.o.range, rd() + 4) * 16, px = p.pos.x, pz = p.pos.z, fine = Math.min(4, +land.o.detail || 2), own = (rd() - 1) * 16, t = now();
        const x0 = Math.floor((px - range) / T), x1 = Math.floor((px + range) / T), z0 = Math.floor((pz - range) / T), z1 = Math.floor((pz + range) / T);
        const want = [], keep = new Set();
        for (let tx = x0; tx <= x1; tx++) for (let tz = z0; tz <= z1; tz++) {
            const mx = (tx + 0.5) * T - px, mz = (tz + 0.5) * T - pz, d = Math.hypot(mx, mz);
            if (d > range + 90) continue;
            const k = tx + ',' + tz, tile = L.tiles.get(k); keep.add(k);
            if (Math.max(Math.abs(mx), Math.abs(mz)) + T / 2 < own * 0.7) continue;   // Miniblox draws all of it
            const chunks = d / 16, cell = Math.min(32, fine * (chunks < 14 ? 1 : chunks < 26 ? 2 : chunks < 48 ? 4 : 8));
            const reg = M.store.regions.get((tx >> 1) + ',' + (tz >> 1)), v = reg && reg.q ? reg.q[(tz & 1) * 2 + (tx & 1)] : 0;
            if (!tile) { if (M.store.known.has((tx >> 1) + ',' + (tz >> 1))) want.push([d, tx, tz, cell]); }
            else if (cell < tile.cell || cell > tile.cell * 2) want.push([d + 200, tx, tz, cell]);
            else if (v !== tile.v && reg && t - tile.t > (scout.list.length ? 5000 : 2500)) want.push([d + 400, tx, tz, cell]);
        }
        for (const [k, tile] of L.tiles) if (!keep.has(k)) { drop(tile); L.tiles.delete(k); }
        want.sort((a, b) => a[0] - b[0]); L.queue = want.slice(0, 24);
        L.reach = reach(px, pz, own + 32, land.o.range * 16);
        mark();
    }
    // which chunks are Miniblox's own
    function mark() {
        const rm = G().chunkRenderManager; if (!rm || !rm.meshes || !L.mask) return;
        let sig = 0; const list = [];
        for (const m of rm.meshes.values()) if (m.inView !== false && m.hasOpaque && m.pos) { list.push(m.pos); sig = (sig * 31 + m.pos.x * 7919 + m.pos.z) | 0; }
        sig = list.length + ':' + sig; if (sig === L.sig) return; L.sig = sig;
        const d = L.mask.im.data; d.fill(0); for (let i = 3; i < d.length; i += 4) d[i] = 255;
        for (const c of list) d[((c.z & 63) * 64 + (c.x & 63)) * 4] = 255;
        L.mask.c.putImageData(L.mask.im, 0, 0); L.mask.tex.needsUpdate = true;
    }
    let turn = 0;
    function work() {
        if (!L.queue.length || (++turn % 3)) return;
        const t0 = now(), scene = G().gameScene.scene;
        const [, tx, tz, cell] = L.queue.shift(), k = tx + ',' + tz;
        const made = build(tx, tz, cell); if (!made) return;   // still coming out of the browser's storage
        const old = L.tiles.get(k); if (old) drop(old);
        made.t = now(); L.tiles.set(k, made);
        if (made.mesh) scene.add(made.mesh);
        L.ms = L.ms * 0.9 + (now() - t0) * 0.1;
    }
    // same daylight as the chunks: the lights of the scene on a block's top side, times how light it is outside
    let lights = null, lit = 0;
    function light() {
        const gs = G().gameScene, kids = gs.chunkMeshes && gs.chunkMeshes.children, u = kids && kids[0] && kids[0].material && kids[0].material.userData;
        if (!u || !u.uSunLight || !u.uAmbientLight) return;
        if (!lights || now() - lit > 5000) { lit = now(); lights = []; gs.scene.traverse(o => { if (o.isAmbientLight || o.isDirectionalLight) lights.push(o); }); }
        const c = [0, 0, 0];
        for (const l of lights) {
            let k = l.intensity / Math.PI; if (!l.visible) continue;
            if (l.isDirectionalLight) { const a = l.position, b = l.target.position, dx = a.x - b.x, dy = a.y - b.y, dz = a.z - b.z; k *= Math.max(0, dy / (Math.hypot(dx, dy, dz) || 1)); }
            c[0] += l.color.r * k; c[1] += l.color.g * k; c[2] += l.color.b * k;
        }
        const a = u.uAmbientLight.value, s = u.uSunLight.value, t = u.uSkyTint && u.uSkyTint.value;
        L.mat.color.setRGB(c[0] * (a + (1 - a) * s * (t ? t.x : 1)), c[1] * (a + (1 - a) * s * (t ? t.y : 1)), c[2] * (a + (1 - a) * s * (t ? t.z : 1)));
    }
    function hookFog() {
        const f = G().gameScene && G().gameScene.fog;
        if (!f || f.__ytLand || typeof f.update !== 'function' || !f.fog) return;
        const orig = f.update;
        f.update = function () {
            const r = orig.apply(this, arguments);
            const want = land._on && L.reach && L.tiles.size ? 1 : 0; L.fog += (want - L.fog) * 0.04; if (want) L.far += (L.reach - L.far) * (L.far ? 0.02 : 1);
            if (L.fog > 0.01 && this.fog.far > 8) {
                const far = Math.max(this.fog.far, L.far), nr = land.o.fog ? far * 0.5 : far * 3;
                this.fog.near += (nr - this.fog.near) * L.fog; this.fog.far += ((land.o.fog ? far : far * 4) - this.fog.far) * L.fog;
            }
            return r;
        };
        Object.defineProperty(f, '__ytLand', { value: true });
    }
    let last = 0;
    Y.on('tick', () => {
        if (!Y.inWorld()) return;
        try {
            hookLoading(); hookKeeping(); freshen(); tidy(); watch();
            if (!land._on) return;
            if (!L.C) { prepare(); return; }
            hookFog(); hookScout();
            if (now() - last > 450) { last = now(); plan(); }
        } catch (e) { if (!L.bad) { L.bad = true; Y.WARN('chunks', e); } }
    });
    Y.on('frame', () => {
        if (!land._on || !L.C || !L.world || !Y.inWorld()) return;
        const t = now(); scout.frame += (Math.min(200, t - scout.last) - scout.frame) * 0.05; scout.last = t;
        try { ask(); work(); if (L.tiles.size) light(); } catch (e) { if (!L.bad) { L.bad = true; Y.WARN('distant land', e); } }
    });
    L.scout = scout; Y.land = L;
})();
