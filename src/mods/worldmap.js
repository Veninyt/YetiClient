/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// World map and waypoints. Chunks are scanned a little at a time, closest first, and saved in IndexedDB.
(function () {
    'use strict';
    if (window.__BLOXMAP__) return;
    try { performance.setResourceTimingBufferSize(5000); } catch (e) {}

    const VERSION = '2.1.0';
    // pixel icons from YetiClient (falls back to plain text when loaded on its own)
    const IC = (name, color, size) => { const Y = window.__YETI__; return Y ? Y.icon(name, color || '#fff', size || 12) : ''; };
    // false while YetiClient has the World Map switched off
    const enabled = () => { const Y = window.__YETI__; return !Y || !Y.mods.get('worldmap') || Y.mods.isOn('worldmap'); };
    const LOG = (...a) => console.log('%c[BloxMap]', 'color:#5fd3ff;font-weight:bold', ...a);
    const R = 256;                       // region size in blocks
    const now = () => performance.now();
    const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
    const stripCodes = s => String(s == null ? '' : s).replace(/§./g, '').replace(/\\[a-z0-9_+#]+\\/gi, '').trim();
    const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const isMapLike = v => !!v && typeof v === 'object' && typeof v.get === 'function' && typeof v.entries === 'function';

    // settings
    const SKEY = 'bloxmap.settings.v1';
    const DEFAULTS = {
        mapKey: 'KeyJ', waypointKey: 'KeyK',
        showBeacons: true, beaconMaxDist: 0, showPlayers: true, deathpoints: true, throughWalls: true,
        chunkGrid: false, beaconScale: 1
    };
    const S = Object.assign({}, DEFAULTS, (() => { try { return JSON.parse(localStorage.getItem(SKEY) || '{}'); } catch (e) { return {}; } })());
    const saveSettings = () => { try { localStorage.setItem(SKEY, JSON.stringify(S)); } catch (e) {} };
    // 2.1: the old M / B defaults opened the map instead of Miniblox's messages and shop; move anyone still on them
    if (!S.keysV2) { if (S.mapKey === 'KeyM') S.mapKey = 'KeyJ'; if (S.waypointKey === 'KeyB') S.waypointKey = 'KeyK'; S.keysV2 = true; saveSettings(); }
    const keyLabel = code => String(code || '').replace(/^Key/, '').replace(/^Digit/, '');

    // bridge
    const Bridge = {
        game: null, nextFind: 0,
        find() {
            if (this.game && this.game.world) return this.game;
            if (now() < this.nextFind) return null;
            this.nextFind = now() + 1500;
            const root = document.getElementById('react');
            if (!root) return null;
            const key = Object.keys(root).find(k => k.startsWith('__reactContainer'));
            if (!key) return null;
            let found = null, visited = 0;
            const seen = new WeakSet();
            (function walk(f, d) {
                if (!f || found || d > 90 || visited > 30000) return;
                visited++;
                for (const src of [f.memoizedProps, f.memoizedState, f.stateNode]) {
                    if (!src || typeof src !== 'object' || seen.has(src)) continue;
                    seen.add(src);
                    let g; try { g = src.game; } catch (e) { continue; }
                    if (g && typeof g === 'object' && g.world && g.player) { found = g; return; }
                }
                walk(f.child, d + 1); walk(f.sibling, d);
            })(root[key], 0);
            return (this.game = found);
        },
        get player() { try { return this.find() && this.game.player; } catch (e) { return null; } },
        get world() { try { return this.find() && this.game.world; } catch (e) { return null; } },
        get camera() { try { return this.game.gameScene.camera; } catch (e) { return null; } },
        inWorld() {
            const g = this.find(); if (!g) return false;
            try {
                if (typeof g.inGame === 'function' && !g.inGame()) return false;
                const w = g.world, p = g.player;
                return !!(w && p && p.pos && w.chunkProvider && typeof w.chunkProvider.loadedChunks === 'function');
            } catch (e) { return false; }
        },
        worldKey() {
            try {
                const g = this.game, si = g.serverInfo || {};
                const base = si.worldCacheKey || si.serverId || 'unknown';
                return base + '|dim' + (g.world.dimensionId ?? g.player.dimension ?? 0);
            } catch (e) { return null; }
        },
        worldName() {
            try { return stripCodes(this.game.serverInfo.serverName) || this.game.serverInfo.serverId || 'World'; } catch (e) { return 'World'; }
        },
        typing() {
            try { if (this.game && this.game.chat && this.game.chat.showInput) return true; } catch (e) {}
            const a = document.activeElement;
            return !!(a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.isContentEditable));
        },
        // camera world matrix elements (Miniblox's camera sits at 0,0,0 inside a player rig)
        camWorld() {
            const c = this.camera;
            try { if (c && c.matrixWorld && c.matrixWorld.elements) return c.matrixWorld.elements; } catch (e) {}
            return null;
        },
        // horizontal facing: angle in radians, 0 = +X, π/2 = +Z
        heading() {
            const m = this.camWorld();
            if (m) { const fx = -m[8], fz = -m[10]; if (fx || fz) return Math.atan2(fz, fx); }
            const p = this.player;
            return p && typeof p.yaw === 'number' ? Math.atan2(-Math.cos(p.yaw), -Math.sin(p.yaw)) : 0;
        },
        otherPlayers() {
            const out = [], w = this.world, me = this.player;
            try {
                const it = w.players && typeof w.players.values === 'function' ? w.players.values() : [];
                for (const e of it) {
                    if (!e || e === me || (me && e.id === me.id) || !e.pos) continue;
                    let name = '';
                    try { name = (typeof e.getDisplayName === 'function' && e.getDisplayName()) || ''; } catch (er) {}
                    if (!name) { try { name = (e.profile && (e.profile.username || e.profile.name)) || e.actualName || e.name || ''; } catch (er) {} }
                    out.push({ x: e.pos.x, y: e.pos.y, z: e.pos.z, name: window.__YETI__.mask(stripCodes(typeof name === 'string' ? name : '')) });
                }
            } catch (e) {}
            return out;
        }
    };

    // game assets
    // The game's own sprite atlas + block models, used to color blocks like Xaero's map.
    const _imports = new Map();
    function importModule(abs) {
        if (_imports.has(abs)) return _imports.get(abs);
        const p = (async () => {
            try { return await import(abs); } catch (e) { /* page route below */ }
            return await new Promise((res, rej) => {
                const id = 'bm' + Math.random().toString(36).slice(2);
                const sc = document.createElement('script'); sc.type = 'module';
                sc.textContent = `import * as ns from ${JSON.stringify(abs)};(window.__BLOXMAP_NS__=window.__BLOXMAP_NS__||{})[${JSON.stringify(id)}]=ns;window.dispatchEvent(new Event(${JSON.stringify(id)}));`;
                const done = () => { clearTimeout(t); const ns = (window.__BLOXMAP_NS__ || {})[id]; ns ? res(ns) : rej(new Error('import failed')); };
                const t = setTimeout(done, 8132);
                window.addEventListener(id, done, { once: true });
                (document.head || document.documentElement).appendChild(sc); sc.remove();
            });
        })();
        _imports.set(abs, p);
        return p;
    }
    const bare = s => String(s).replace(/^minecraft:/, '').replace(/^(block|item|blocks|items)\//, '');

    const Assets = {
        state: 'idle', urls: {}, frames: null, atlasW: 1024, px: null, pxW: 0, models: null, errors: [],
        async load() {
            if (this.state !== 'idle') return;
            this.state = 'loading';
            try {
                const u = this.urls, scan = s => {
                    if (!s) return; s = String(s); let m;
                    for (const k of ['spritesheet', 'blockmodels', 'gamedata']) if (!u[k] && (m = s.match(new RegExp('(?:assets/|\\./)(' + k + '-[\\w-]+\\.js)')))) u[k] = '/assets/' + m[1];
                    if (!u.atlas && (m = s.match(/textures\/spritesheet(?:\.[\w-]+)?\.png/))) u.atlas = '/' + m[0];
                };
                try { for (const e of performance.getEntriesByType('resource')) scan(e.name); } catch (e) {}
                for (const el of document.querySelectorAll('script[src],link[href]')) scan(el.src || el.href);
                for (const el of document.querySelectorAll('[style*="spritesheet"]')) scan(el.getAttribute('style'));
                const idx = [...document.querySelectorAll('script[type="module"][src]')].map(x => x.src).find(x => /\/assets\/index-[\w-]+\.js/.test(x));
                if (idx && (!u.spritesheet || !u.blockmodels || !u.atlas || !u.gamedata)) { try { scan(await (await fetch(idx)).text()); } catch (e) { this.errors.push('index: ' + e.message); } }
                const imp = async url => url ? importModule(new URL(url, location.origin).href).catch(e => { this.errors.push(url + ': ' + e.message); return null; }) : null;
                const [ss, bm, gd] = await Promise.all([imp(u.spritesheet), imp(u.blockmodels), imp(u.gamedata)]);
                // block table (id -> name, state-id ranges) in case chunks hand back numbers
                for (const v of Object.values(gd || {})) {
                    if (Array.isArray(v) && v.length > 50 && v[0] && 'hardness' in v[0] && 'name' in v[0]) {
                        this.blocksById = new Map(v.map(b => [b.id, b.name]));
                        this.stateRanges = v.filter(b => typeof b.minStateId === 'number').map(b => [b.minStateId, b.maxStateId, b.name]).sort((a, b) => a[0] - b[0]);
                        break;
                    }
                }
                for (const v of Object.values(ss || {})) if (v && v.frames) { this.frames = v.frames; this.atlasW = (v.meta && v.meta.size && v.meta.size.w) || 1024; break; }
                for (const v of Object.values(bm || {})) if (v && v.cube_all && v.cube) { this.models = v; break; }
                const img = await new Promise(res => {
                    if (!u.atlas) return res(null);
                    const im = new Image(); const t = setTimeout(() => res(null), 10507);
                    im.onload = () => { clearTimeout(t); res(im); }; im.onerror = () => { clearTimeout(t); res(null); };
                    im.src = u.atlas;
                });
                if (img) {
                    const cv = document.createElement('canvas'); cv.width = img.naturalWidth; cv.height = img.naturalHeight;
                    const c = cv.getContext('2d', { willReadFrequently: true }); c.drawImage(img, 0, 0);
                    this.px = c.getImageData(0, 0, cv.width, cv.height).data; this.pxW = cv.width;
                }
            } catch (e) { this.errors.push(String(e)); }
            this.state = 'ready';
            Colors.clear();
            LOG('textures:', { frames: this.frames ? Object.keys(this.frames).length : 0, models: !!this.models, atlas: !!this.px, errors: this.errors });
        },
        // average color of a sprite (first square frame), alpha-weighted; null if unknown
        avg(tex) {
            if (!this.frames || !this.px || !tex) return null;
            const f0 = this.frames[tex + '.png'] || this.frames[tex];
            const f = f0 && (f0.frame || f0);
            if (!f) return null;
            const k = this.pxW / (this.atlasW || this.pxW), w = Math.round((f.w || 16) * k), h = Math.min(Math.round((f.h || 16) * k), w);
            const x0 = Math.round(f.x * k), y0 = Math.round(f.y * k), d = this.px, W = this.pxW;
            let r = 0, g = 0, b = 0, a = 0;
            for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
                const i = ((y0 + y) * W + x0 + x) * 4, al = d[i + 3];
                if (al < 24) continue;
                r += d[i] * al; g += d[i + 1] * al; b += d[i + 2] * al; a += al;
            }
            if (a === 0) return null;
            return [r / a, g / a, b / a, a / (w * h * 255)];
        },
        // texture name used for a block's top face
        topTexture(name) {
            const M = this.models; if (!M || !M[name]) return this.frames && (this.frames[name + '.png'] ? name : this.frames[name + '_top.png'] ? name + '_top' : null);
            const chain = []; let m = M[name], g = 0;
            while (m && g++ < 16) { chain.push(m); m = m.parent ? M[bare(m.parent)] : null; }
            const tex = {}; for (let i = chain.length - 1; i >= 0; i--) Object.assign(tex, chain[i].textures || {});
            const ref = v => { let n = 0; while (typeof v === 'string' && v[0] === '#' && n++ < 10) v = tex[v.slice(1)]; return typeof v === 'string' && v[0] !== '#' ? bare(v) : null; };
            const owner = chain.find(x => Array.isArray(x.elements));
            if (owner) for (const el of owner.elements) { const t = el.faces && el.faces.up && ref(el.faces.up.texture); if (t) return t; }
            for (const k of ['top', 'end', 'up', 'all', 'cross', 'texture', 'plant', 'pattern', 'side', 'particle']) { const t = ref(tex[k]); if (t) return t; }
            return null;
        }
    };

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    // colors
    const AIR = 0x1000000;   // sentinel: skip (air / invisible)
    const LIQUID_WATER = 1, LIQUID_LAVA = 2;
    const AIR_NAMES = /^(air|cave_air|void_air|barrier|light|structure_void|moving_piston)$/;
    const TINTS = [
        [/^(grass_block_top|grass|short_grass|tall_grass_(top|bottom)|fern|large_fern_(top|bottom)|sugar_cane)$/, [0x79, 0xc0, 0x5a]],
        [/(^|_)leaves$|^vine$|^lily_pad$/, [0x59, 0xae, 0x30]],
        [/^water_(still|flow)$/, [0x3f, 0x76, 0xe4]]
    ];
    const Colors = {
        cache: new Map(),
        clear() { this.cache.clear(); },
        material(block) {
            try {
                for (const k of ['material', 'blockMaterial']) { const m = block[k]; if (m && typeof m.materialMapColor === 'number') return m; }
                if (typeof block.getMaterial === 'function') { const m = block.getMaterial(); if (m && typeof m.materialMapColor === 'number') return m; }
                for (const k of Object.keys(block)) { const m = block[k]; if (m && typeof m === 'object' && typeof m.materialMapColor === 'number') return m; }
            } catch (e) {}
            return null;
        },
        // { rgb: [r,g,b] | AIR, liquid } for a block object, cached per block
        // block-state -> block (Miniblox may hand back either)
        norm(b) {
            if (b && typeof b === 'object' && typeof b.getBlock === 'function' && !this.material(b) && !b.name) { try { const x = b.getBlock(); if (x) return x; } catch (e) {} }
            return b;
        },
        nameOf(block) {
            for (const k of ['name', 'registryName', 'blockName', 'unlocalizedName', 'id']) {
                let v; try { v = block[k]; } catch (e) { continue; }
                if (typeof v === 'string' && v) return bare(v.replace(/^tile\./, ''));
            }
            try { if (typeof block.getName === 'function') { const v = block.getName(); if (typeof v === 'string') return bare(v); } } catch (e) {}
            return '';
        },
        byNumber(n) {
            let c = this.cache.get('#' + n);
            if (c) return c;
            let name = (Assets.blocksById && Assets.blocksById.get(n)) || '';
            if (!name && Assets.stateRanges) { for (const [a, b, nm] of Assets.stateRanges) { if (n < a) break; if (n <= b) { name = nm; break; } } }
            c = this.of({ name: name || (n === 0 ? 'air' : ''), id: n });
            this.cache.set('#' + n, c);
            return c;
        },
        of(block) {
            if (typeof block === 'number') return this.byNumber(block);
            if (!block || typeof block !== 'object') return null;
            let c = this.cache.get(block);
            if (c) return c;
            const name = this.nameOf(block);
            const mat = this.material(block);
            let liquid = 0;
            try { if (mat && typeof mat.isLiquid === 'function' && mat.isLiquid()) liquid = /lava/.test(name) ? LIQUID_LAVA : LIQUID_WATER; } catch (e) {}
            if (/^(water|bubble_column)$/.test(name)) liquid = LIQUID_WATER;
            if (/^lava$/.test(name)) liquid = LIQUID_LAVA;
            let rgb = null;
            if (AIR_NAMES.test(name) || (!name && block.id === 0)) rgb = AIR;
            else if (mat && mat.materialMapColor === 0 && !liquid) rgb = AIR;          // glass etc., invisible on vanilla maps too
            if (rgb == null && name) {
                const tex = liquid === LIQUID_WATER ? 'water_still' : liquid === LIQUID_LAVA ? 'lava_still' : Assets.topTexture(name);
                const a = tex && Assets.avg(tex);
                if (a) {
                    rgb = [a[0], a[1], a[2]];
                    for (const [re, t] of TINTS) if (re.test(tex)) { rgb = [rgb[0] * t[0] / 255, rgb[1] * t[1] / 255, rgb[2] * t[2] / 255]; break; }
                    if (a[3] < 0.35 && !liquid) rgb = rgb.map(v => v * 0.9); // sparse sprites (flowers): slightly darker
                }
            }
            if (rgb == null && mat) { const m = mat.materialMapColor; rgb = [(m >> 16) & 255, (m >> 8) & 255, m & 255]; }
            if (rgb == null) rgb = name ? [128, 128, 128] : AIR;   // unknown object with no name/material -> treat as air
            c = { rgb, liquid, name };
            this.cache.set(block, c);
            return c;
        }
    };

    // region store
    const DB = {
        db: null, opening: null,
        open() {
            if (this.opening) return this.opening;
            this.opening = new Promise(res => {
                try {
                    const rq = indexedDB.open('bloxmap', 1);
                    rq.onupgradeneeded = () => { const d = rq.result; if (!d.objectStoreNames.contains('regions')) d.createObjectStore('regions'); };
                    rq.onsuccess = () => { this.db = rq.result; res(this.db); };
                    rq.onerror = () => res(null);
                } catch (e) { res(null); }
            });
            return this.opening;
        },
        async get(key) {
            const d = await this.open(); if (!d) return null;
            return new Promise(res => { try { const r = d.transaction('regions').objectStore('regions').get(key); r.onsuccess = () => res(r.result || null); r.onerror = () => res(null); } catch (e) { res(null); } });
        },
        async put(key, val) {
            const d = await this.open(); if (!d) return false;
            return new Promise(res => { try { const tx = d.transaction('regions', 'readwrite'); tx.objectStore('regions').put(val, key); tx.oncomplete = () => res(true); tx.onerror = () => res(false); } catch (e) { res(false); } });
        },
        async keysFor(prefix) {
            const d = await this.open(); if (!d) return [];
            return new Promise(res => {
                try {
                    const r = d.transaction('regions').objectStore('regions').getAllKeys(IDBKeyRange.bound(prefix, prefix + '\uffff'));
                    r.onsuccess = () => res(r.result || []); r.onerror = () => res([]);
                } catch (e) { res([]); }
            });
        }
    };

    const makeCanvas = (w, h) => {
        if (typeof OffscreenCanvas !== 'undefined') return new OffscreenCanvas(w, h);
        const c = document.createElement('canvas'); c.width = w; c.height = h; return c;
    };

    const Store = {
        world: null, regions: new Map(), known: new Set(),
        rkey: (rx, rz) => rx + ',' + rz,
        setWorld(key) {
            if (key === this.world) return;
            this.flush(true);
            this.world = key; this.regions.clear(); this.known.clear();
            if (key) DB.keysFor(key + '|').then(ks => { if (this.world !== key) return; for (const k of ks) this.known.add(k.slice(key.length + 1)); MapUI.dirty = true; });
        },
        region(rx, rz, create) {
            const k = this.rkey(rx, rz);
            let r = this.regions.get(k);
            if (r) { r.used = now(); return r; }
            if (!create && !this.known.has(k)) return null;
            r = { rx, rz, k, rgba: new Uint8ClampedArray(R * R * 4), h: new Uint8Array(R * R), g: new Uint8Array(R * R), q: new Uint32Array(4), dirty: false, bmpDirty: true, bmp: null, building: false, used: now(), state: 'loading' };
            this.regions.set(k, r);
            const world = this.world;
            DB.get(world + '|' + k).then(async rec => {
                if (rec && this.world === world) {
                    try {
                        const bmp = await createImageBitmap(rec.png);
                        const cv = makeCanvas(R, R), c = cv.getContext('2d');
                        c.drawImage(bmp, 0, 0); bmp.close && bmp.close();
                        const d = c.getImageData(0, 0, R, R).data;
                        for (let i = 0, j = 0; i < R * R; i++, j += 4) {
                            if (r.rgba[j + 3] === 0 && d[j + 3] !== 0) { r.rgba[j] = d[j]; r.rgba[j + 1] = d[j + 1]; r.rgba[j + 2] = d[j + 2]; r.rgba[j + 3] = 255; if (rec.h) r.h[i] = rec.h[i]; if (rec.g) r.g[i] = rec.g[i]; }
                        }
                        r.bmpDirty = true;
                    } catch (e) { /* corrupt record: ignore */ }
                }
                r.state = 'ready'; MapUI.dirty = true;
            });
            this.known.add(k);
            this.evict();
            return r;
        },
        // g: how high the ground under a tree or a plant is, 0 when there is none on it
        set(wx, wz, r8, g8, b8, h, g) {
            const rx = Math.floor(wx / R), rz = Math.floor(wz / R);
            const reg = this.region(rx, rz, true);
            const lx = wx - rx * R, lz = wz - rz * R, i = lz * R + lx, j = i * 4;
            reg.rgba[j] = r8; reg.rgba[j + 1] = g8; reg.rgba[j + 2] = b8; reg.rgba[j + 3] = 255;
            reg.h[i] = clamp(h, 0, 255); reg.g[i] = clamp(g || 0, 0, 255);
            reg.dirty = true; reg.bmpDirty = true;
            reg.q[(lz >> 7) * 2 + (lx >> 7)]++;   // Distant Land looks at this to see what changed
        },
        height(wx, wz) {
            const rx = Math.floor(wx / R), rz = Math.floor(wz / R);
            const reg = this.regions.get(this.rkey(rx, rz));
            if (!reg) return -1;
            const i = (wz - rz * R) * R + (wx - rx * R);
            return reg.rgba[i * 4 + 3] ? reg.h[i] : -1;
        },
        async save(reg) {
            if (!reg.dirty || !this.world) return;
            reg.dirty = false;
            const world = this.world;
            try {
                const cv = makeCanvas(R, R), c = cv.getContext('2d');
                c.putImageData(new ImageData(reg.rgba.slice(), R, R), 0, 0);
                const png = cv.convertToBlob ? await cv.convertToBlob({ type: 'image/png' }) : await new Promise(r => cv.toBlob(r, 'image/png'));
                await DB.put(world + '|' + reg.k, { png, h: reg.h.slice(), g: reg.g.slice(), t: Date.now() });
            } catch (e) { reg.dirty = true; }
        },
        flush(all) {
            for (const r of this.regions.values()) if (r.dirty) this.save(r);
        },
        evict() {
            if (this.regions.size <= 72) return;
            const p = Bridge.player, prx = p ? Math.floor(p.pos.x / R) : 0, prz = p ? Math.floor(p.pos.z / R) : 0;
            const list = [...this.regions.values()].filter(r => Math.max(Math.abs(r.rx - prx), Math.abs(r.rz - prz)) > 2 && !(MapUI.open && MapUI.visible(r)));
            list.sort((a, b) => a.used - b.used);
            for (const r of list.slice(0, this.regions.size - 64)) {
                if (r.dirty) this.save(r);
                if (r.bmp && r.bmp.close) r.bmp.close();
                this.regions.delete(r.k);
            }
        },
        async bitmap(reg) {
            if (!reg.bmpDirty || reg.building) return;
            reg.building = true; reg.bmpDirty = false;
            try {
                const bmp = await createImageBitmap(new ImageData(reg.rgba.slice(), R, R));
                if (reg.bmp && reg.bmp.close) reg.bmp.close();
                reg.bmp = bmp; MapUI.dirty = true;
            } catch (e) {}
            reg.building = false;
            if (reg.bmpDirty) this.bitmap(reg);
        }
    };

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    // scanner
    const GROWS = /leaves|_log$|_wood$|_stem$|vine|mushroom_block|sapling|^snow(_layer)?$|(short|tall)_grass|^grass$|fern|bush|^seagrass|flower|tulip|dandelion|poppy|orchid|allium|bluet|daisy|lilac|peony|rose|sugar_cane|bamboo/;
    const Scanner = {
        seen: new Map(), queue: new Map(), mode: null, lastNear: 0, scanned: 0, msTotal: 0, idleHandle: 0,
        poll() {
            const w = Bridge.world, p = Bridge.player;
            if (!w || !p || (window.__YETI__ && window.__YETI__.fighting && window.__YETI__.fighting())) return;
            let it; try { it = w.chunkProvider.loadedChunks(); } catch (e) { return; }
            const t = now(), near = t - this.lastNear > 10000;
            if (near) this.lastNear = t;
            const pcx = Math.floor(p.pos.x) >> 4, pcz = Math.floor(p.pos.z) >> 4;
            for (const ch of it) {
                if (!ch || ch.isDummyChunk || ch.isChunkLoaded === false) continue;
                const cx = ch.xPosition, cz = ch.zPosition;
                if (typeof cx !== 'number') continue;
                const k = cx + ',' + cz, stamp = (ch.modCount | 0);
                const prev = this.seen.get(k);
                if (prev !== stamp || (near && Math.abs(cx - pcx) <= 2 && Math.abs(cz - pcz) <= 2)) {
                    this.seen.set(k, stamp);
                    this.queue.set(k, ch);
                }
            }
            if (this.queue.size) this.schedule();
        },
        schedule() {
            if (this.idleHandle) return;
            const run = deadline => {
                this.idleHandle = 0;
                const p = Bridge.player; if (!p) return;
                // real idle time -> up to 6 ms; starved (game renders every frame) -> 2 ms every 100 ms (~2% CPU)
                const idle = deadline && !deadline.didTimeout && deadline.timeRemaining ? deadline.timeRemaining() : 0;
                const end = now() + (idle > 1 ? Math.min(6, idle) : 2);
                const px = p.pos.x / 16, pz = p.pos.z / 16;
                while (this.queue.size && now() < end) {
                    let bestK = null, best = Infinity;
                    for (const [k, ch] of this.queue) { const d = (ch.xPosition + .5 - px) ** 2 + (ch.zPosition + .5 - pz) ** 2; if (d < best) { best = d; bestK = k; } }
                    const ch = this.queue.get(bestK); this.queue.delete(bestK);
                    if (ch && ch.isChunkLoaded !== false) { const t0 = now(); if (this.scan(ch) === 'retry') break; this.msTotal += now() - t0; this.scanned++; }
                }
                if (this.queue.size) { if (!this.access) setTimeout(() => this.schedule(), 2000); else this.schedule(); }
            };
            this.idleHandle = window.requestIdleCallback ? requestIdleCallback(run, { timeout: 100 }) : setTimeout(() => run(null), 100);
        },
        isAir(b) { const c = b && Colors.of(b); return !c || c.rgb === AIR; },
        // how to read a block out of a chunk. Tried in order against the column you're
        //      standing in; the first one that finds "air above, solid below" wins.
        access: null, accessName: null, probe: null,
        posClass() {
            if (this._BP !== undefined) return this._BP;
            const cands = [];
            try { cands.push(Bridge.world.spawnPoint); } catch (e) {}
            try { cands.push(Bridge.game.controller.objectMouseOver.block); } catch (e) {}
            for (const c of cands) if (c && typeof c.x === 'number' && typeof c.y === 'number' && typeof c.z === 'number' && c.constructor && c.constructor !== Object) { this._BP = c.constructor; return this._BP; }
            return null;   // not cached: retry later
        },
        pos(x, y, z) {
            const BP = this.posClass();
            if (BP) { try { const p = new BP(x, y, z); if (p.x === x && p.y === y && p.z === z) return p; } catch (e) {} }
            return { x, y, z, getX() { return x; }, getY() { return y; }, getZ() { return z; } };
        },
        strategies() {
            const W = () => Bridge.world, n = b => Colors.norm(b);
            return [
                ['chunk.getBlock(local)', (ch, lx, y, lz) => n(ch.getBlock(lx, y, lz))],
                ['chunk.getBlock(world)', (ch, lx, y, lz, wx, wz) => n(ch.getBlock(wx, y, wz))],
                ['chunk.getBlockState(local pos)', (ch, lx, y, lz) => n(ch.getBlockState(this.pos(lx, y, lz)))],
                ['chunk.getBlockState(world pos)', (ch, lx, y, lz, wx, wz) => n(ch.getBlockState(this.pos(wx, y, wz)))],
                ['world.getBlockState', (ch, lx, y, lz, wx, wz) => n(W().getBlockState(this.pos(wx, y, wz)))],
                ['world.getBlock', (ch, lx, y, lz, wx, wz) => n(W().getBlock(this.pos(wx, y, wz)))]
            ];
        },
        topOf(ch) {
            try { const s = ch.getTopFilledSegment(); if (typeof s === 'number' && s >= 0) return Math.min(319, s + 15); } catch (e) {}
            try { if (Array.isArray(ch.cells)) { for (let i = ch.cells.length - 1; i >= 0; i--) { const c = ch.cells[i]; if (c && c.blockRefCount > 0) return (typeof c.yBase === 'number' ? c.yBase : i * 16) + 15; } } } catch (e) {}
            return 255;
        },
        detect() {
            const w = Bridge.world, p = Bridge.player;
            if (!w || !p) return false;
            const wx = Math.floor(p.pos.x), wz = Math.floor(p.pos.z), cx = wx >> 4, cz = wz >> 4, lx = wx & 15, lz = wz & 15;
            let ch = null;
            try { ch = w.getChunkByID(cx, cz); } catch (e) {}
            if (!ch) { try { for (const c of w.chunkProvider.loadedChunks()) if (c.xPosition === cx && c.zPosition === cz) { ch = c; break; } } catch (e) {} }
            if (!ch || ch.isDummyChunk) return false;
            const top = this.topOf(ch), report = [];
            for (const [name, get] of this.strategies()) {
                let sawAir = false, solidY = -1, err = null, sample = null;
                for (let y = top; y >= 0; y--) {
                    let b; try { b = get(ch, lx, y, lz, wx, wz); } catch (e) { err = e.message; break; }
                    if (b && !sample) sample = b;
                    if (this.isAir(b)) { sawAir = true; continue; }
                    if (sawAir) { solidY = y; break; }
                }
                report.push({ strategy: name, ok: solidY >= 0, solidY, err, sample: sample && (Colors.nameOf(sample) || Object.keys(sample).slice(0, 12).join(',')) });
                if (solidY >= 0) { this.access = get; this.accessName = name; this.probe = report; LOG('block access:', name, '(ground at y=' + solidY + ')'); return true; }
            }
            this.probe = report;
            return false;
        },
        scan(ch) {
            if (!this.access) { if (now() < (this.nextDetect || 0) || !this.detect()) { this.nextDetect = now() + 2000; this.queue.set(ch.xPosition + ',' + ch.zPosition, ch); return 'retry'; } }
            const get = this.access;
            const bx = ch.xPosition * 16, bz = ch.zPosition * 16;
            const top = this.topOf(ch);
            for (let lz = 0; lz < 16; lz++) {
                for (let lx = 0; lx < 16; lx++) {
                    const wx = bx + lx, wz = bz + lz;
                    let y = top, b = null, c = null;
                    for (; y >= 0; y--) {
                        try { b = get(ch, lx, y, lz, wx, wz); } catch (e) { b = null; }
                        if (!b) continue;
                        c = Colors.of(b);
                        if (c && c.rgb !== AIR) break;
                    }
                    if (y < 0 || !c || c.rgb === AIR) continue;
                    let [r, g, bl] = c.rgb, h = y, under = 0;
                    if (GROWS.test(c.name || '')) for (let yy = y - 1; yy > 0 && y - yy < 40; yy--) {
                        let bb; try { bb = get(ch, lx, yy, lz, wx, wz); } catch (e) { break; }
                        const cc = bb && Colors.of(bb); if (!cc || cc.rgb === AIR || GROWS.test(cc.name || '')) continue;
                        under = yy; break;
                    }
                    if (c.liquid === LIQUID_WATER) {
                        let d = 0, fc = null;
                        for (let yy = y - 1; yy >= 0 && d < 24; yy--) {
                            let bb; try { bb = get(ch, lx, yy, lz, wx, wz); } catch (e) { break; }
                            const cc = bb && Colors.of(bb);
                            if (!cc || cc.rgb === AIR) { d++; continue; }
                            if (cc.liquid === LIQUID_WATER) { d++; continue; }
                            fc = cc.rgb; break;
                        }
                        const a = clamp(0.5 + d * 0.06, 0.5, 0.92);
                        if (fc) { r = r * a + fc[0] * (1 - a); g = g * a + fc[1] * (1 - a); bl = bl * a + fc[2] * (1 - a); }
                        const dk = 1 - Math.min(d, 16) * 0.012; r *= dk; g *= dk; bl *= dk;
                    } else {
                        // Xaero/vanilla-style slope shading against the block to the north
                        let hn = Store.height(wx, wz - 1);
                        if (hn < 0 && lz > 0) hn = h;
                        if (hn >= 0) { const f = clamp(1 + (h - hn) * 0.07, 0.72, 1.22); r *= f; g *= f; bl *= f; }
                    }
                    Store.set(wx, wz, clamp(r | 0, 0, 255), clamp(g | 0, 0, 255), clamp(bl | 0, 0, 255), h, under);
                }
            }
            MapUI.dirty = true;
        }
    };

    // waypoints
    const COLORS = ['#ff5555', '#ffaa00', '#ffff55', '#55ff55', '#00aa00', '#55ffff', '#00aaaa', '#5555ff', '#0000aa', '#ff55ff', '#aa00aa', '#ffffff', '#aaaaaa', '#555555', '#aa0000', '#c46200'];
    const Waypoints = {
        world: null, list: [],
        key: w => 'bloxmap.wp.' + w,
        setWorld(w) {
            if (w === this.world) return;
            this.world = w;
            try { this.list = JSON.parse(localStorage.getItem(this.key(w)) || '[]'); } catch (e) { this.list = []; }
            Beacons.rebuild(); World3D.sync();
        },
        save() { if (this.world) { try { localStorage.setItem(this.key(this.world), JSON.stringify(this.list)); } catch (e) {} } Beacons.rebuild(); World3D.sync(); MapUI.dirty = true; MapUI.renderList(); },
        add(wp) {
            const w = Object.assign({ id: Date.now().toString(36) + Math.random().toString(36).slice(2, 6), name: 'Waypoint', color: COLORS[(this.list.length * 5) % COLORS.length], visible: true, type: 'normal', created: Date.now() }, wp);
            w.x = Math.floor(w.x); w.y = Math.floor(w.y); w.z = Math.floor(w.z);
            this.list.push(w); this.save(); return w;
        },
        update(id, patch) { const w = this.list.find(x => x.id === id); if (w) { Object.assign(w, patch); this.save(); } },
        remove(id) { this.list = this.list.filter(x => x.id !== id); this.save(); },
        initials: n => (String(n).trim().split(/\s+/).map(s => s[0]).join('').slice(0, 2) || '?').toUpperCase(),
        // death points
        wasDead: false, lastAlive: null,
        tick() {
            const p = Bridge.player; if (!p || !p.pos) return;
            let dead = false;
            try { dead = !!p.dead || (typeof p.getHealth === 'function' && p.getHealth() <= 0); } catch (e) {}
            if (!dead) this.lastAlive = { x: p.pos.x, y: p.pos.y, z: p.pos.z };
            if (dead && !this.wasDead && S.deathpoints && this.lastAlive) {
                const old = this.list.filter(w => w.type === 'death');
                if (old.length >= 3) this.list = this.list.filter(w => w !== old[0]);
                const d = new Date();
                this.add({ name: 'Death ' + d.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), x: this.lastAlive.x, y: this.lastAlive.y, z: this.lastAlive.z, color: '#ff5555', type: 'death' });
                LOG('death point saved');
            }
            this.wasDead = dead;
        }
    };

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    // three.js
    // The game's own three.js module (same URL -> same instance as its renderer).
    const Three = {
        state: 'idle', C: {}, url: null, errors: [],
        async load() {
            if (this.state !== 'idle') return;
            this.state = 'loading';
            try {
                let url = null;
                const scan = s => { const m = s && String(s).match(/assets\/three-[\w-]+\.js/); if (m && !url) url = '/' + m[0]; };
                try { for (const e of performance.getEntriesByType('resource')) scan(e.name); } catch (e) {}
                for (const el of document.querySelectorAll('script[src],link[href]')) scan(el.src || el.href);
                if (!url) {
                    const idx = [...document.querySelectorAll('script[type="module"][src]')].map(x => x.src).find(x => /\/assets\/index-[\w-]+\.js/.test(x));
                    if (idx) { try { const t = await (await fetch(idx)).text(); const m = t.match(/\.\/(three-[\w-]+\.js)/); if (m) url = '/assets/' + m[1]; } catch (e) {} }
                }
                this.url = url;
                if (!url) throw new Error('three.js chunk not found');
                const ns = await importModule(new URL(url, location.origin).href);
                const want = {
                    Sprite: /this\.type\s*=\s*[`"']Sprite[`"']/,
                    SpriteMaterial: /this\.type\s*=\s*[`"']SpriteMaterial[`"']/,
                    CanvasTexture: /this\.isCanvasTexture\s*=\s*(!0|true)/,
                    Group: /this\.type\s*=\s*[`"']Group[`"']/
                };
                for (const v of Object.values(ns)) {
                    if (typeof v !== 'function') continue;
                    let src; try { src = Function.prototype.toString.call(v); } catch (e) { continue; }
                    if (!/^class\b|constructor\s*\(/.test(src.slice(0, 400)) && src.length > 200000) continue;
                    for (const k in want) if (!this.C[k] && want[k].test(src.slice(0, 4000))) this.C[k] = v;
                }
                if (!this.C.Sprite || !this.C.SpriteMaterial || !this.C.CanvasTexture) throw new Error('classes missing: ' + Object.keys(want).filter(k => !this.C[k]).join(','));
                this.state = 'ready';
            } catch (e) { this.errors.push(String(e.message || e)); this.state = 'failed'; }
            LOG('3D waypoints:', this.state === 'ready' ? 'in-world (three.js ' + this.url + ')' : 'fallback overlay: ' + this.errors.join('; '));
            World3D.sync();
        }
    };

    // 3d waypoint icons
    // Floating icons placed in the game's 3D scene (camera-facing sprites). They keep a
    // constant on-screen size like Xaero's, and show the name when you look at them.
    const World3D = {
        group: null, items: new Map(), scene: null,
        get active() { return Three.state === 'ready' && !!this.sceneObj(); },
        sceneObj() { try { const s = Bridge.game.gameScene.scene; return s && typeof s.add === 'function' ? s : null; } catch (e) { return null; } },
        reset() { for (const id of [...this.items.keys()]) this.drop(id); },
        attach() {
            const sc = this.sceneObj(); if (!sc) return false;
            if (!this.group) {
                const G = Three.C.Group;
                this.group = G ? new G() : new Three.C.Sprite();   // a bare Object3D works as a parent too
                this.group.name = 'bloxmap-waypoints';
                if (!G) this.group.material = new Three.C.SpriteMaterial({ opacity: 0, transparent: true });
                this.group.frustumCulled = false;
            }
            if (this.group.parent !== sc) { try { if (this.group.parent) this.group.parent.remove(this.group); sc.add(this.group); } catch (e) { return false; } }
            return true;
        },
        drop(id) {
            const it = this.items.get(id); if (!it) return;
            try { it.sprite.parent && it.sprite.parent.remove(it.sprite); it.tex.dispose(); it.mat.dispose(); } catch (e) {}
            this.items.delete(id);
        },
        sync() {
            if (Three.state !== 'ready' || !this.attach()) return;
            const ids = new Set(Waypoints.list.map(w => w.id));
            for (const id of [...this.items.keys()]) if (!ids.has(id)) this.drop(id);
            for (const w of Waypoints.list) {
                let it = this.items.get(w.id);
                if (!it) {
                    const cv = document.createElement('canvas'); cv.width = 512; cv.height = 256;
                    const tex = new Three.C.CanvasTexture(cv);
                    if ('colorSpace' in tex) tex.colorSpace = 'srgb'; else if ('encoding' in tex) tex.encoding = 3001;
                    const mat = new Three.C.SpriteMaterial({ map: tex, transparent: true, depthWrite: false, depthTest: !S.throughWalls, fog: false, sizeAttenuation: true });
                    const sprite = new Three.C.Sprite(mat);
                    sprite.renderOrder = 10000; sprite.frustumCulled = false; sprite.name = 'bloxmap-wp';
                    it = { sprite, mat, tex, cv, ctx: cv.getContext('2d'), key: '', lastDraw: 0 };
                    sprite.onBeforeRender = (r, sc, cam) => this.frame(it, r, cam);
                    this.items.set(w.id, it);
                    this.group.add(sprite);
                }
                it.w = w; it.key = '';
                it.sprite.position.set(w.x + 0.5, w.y + 1.6, w.z + 0.5);
                if (it.mat.depthTest !== !S.throughWalls) { it.mat.depthTest = !S.throughWalls; it.mat.needsUpdate = true; }
            }
            this.visibility();
        },
        visibility() {
            const p = Bridge.player, on = S.showBeacons && enabled() && !MapUI.open;
            for (const it of this.items.values()) {
                let v = on && it.w.visible;
                if (v && S.beaconMaxDist > 0 && p) v = Math.hypot(it.w.x + .5 - p.pos.x, it.w.y - p.pos.y, it.w.z + .5 - p.pos.z) <= S.beaconMaxDist;
                it.sprite.visible = v;
            }
        },
        frame(it, renderer, cam) {
            const m = cam && cam.matrixWorld && cam.matrixWorld.elements; if (!m) return;
            const w = it.w, px = w.x + .5, py = w.y + 1.6, pz = w.z + .5;
            const dx = px - m[12], dy = py - m[13], dz = pz - m[14], dist = Math.sqrt(dx * dx + dy * dy + dz * dz) || 0.001;
            // constant on-screen size: world units per screen pixel at this distance
            let vh = 0; try { vh = renderer.domElement.clientHeight || renderer.domElement.height; } catch (e) {}
            vh = vh || innerHeight;
            const fov = (cam.fov || 70) * Math.PI / 180, wpp = 2 * dist * Math.tan(fov / 2) / vh;
            const iconPx = 34 * (S.beaconScale || 1);                   // icon box height on screen
            const h = Math.max(256 / 72 * iconPx * wpp, 0.35);          // texture is 256 px tall, icon box 72 px
            it.sprite.scale.set(h * 2, h, 1);
            // focused = looking roughly at it (name shown), like Xaero
            const fwx = -m[8], fwy = -m[9], fwz = -m[10];
            const focused = (dx * fwx + dy * fwy + dz * fwz) / dist > Math.cos(7 * Math.PI / 180) || dist < 6;
            const d = dist < 1000 ? Math.round(dist) + 'm' : (dist / 1000).toFixed(1) + 'km';
            const key = (focused ? 'F' : '') + d + '|' + w.name + '|' + w.color;
            const t = now();
            if (key !== it.key && (t - it.lastDraw > 150 || focused !== it.focused || it.key === '')) { it.key = key; it.focused = focused; it.lastDraw = t; this.paint(it, d, focused); }
        },
        paint(it, distText, focused) {
            const c = it.ctx, w = it.w, W = 512, H = 256;
            c.clearRect(0, 0, W, H);
            c.textAlign = 'center'; c.textBaseline = 'middle';
            const ff = (MapUI.font || getComputedStyle(document.body).fontFamily || 'sans-serif');
            // icon box (centre of the texture = waypoint position)
            const label = w.type === 'death' ? '☠' : Waypoints.initials(w.name);
            c.font = `bold 44px ${ff}`;
            const bw = Math.max(72, c.measureText(label).width + 28), bx = (W - bw) / 2, by = H / 2 - 36;
            c.fillStyle = 'rgba(0,0,0,.55)'; c.fillRect(bx - 4, by - 4, bw + 8, 80);
            c.fillStyle = w.color; c.fillRect(bx, by, bw, 72);
            c.lineWidth = 6; c.strokeStyle = '#000'; c.fillStyle = '#fff';
            c.strokeText(label, W / 2, H / 2 + 2); c.fillText(label, W / 2, H / 2 + 2);
            // distance under the icon, name above it when focused
            c.font = `bold 34px ${ff}`; c.lineWidth = 7;
            c.strokeText(distText, W / 2, H / 2 + 72); c.fillText(distText, W / 2, H / 2 + 72);
            if (focused) {
                c.font = `bold 38px ${ff}`;
                let name = w.name; while (c.measureText(name).width > W - 20 && name.length > 3) name = name.slice(0, -2);
                if (name !== w.name) name += '...';
                c.strokeText(name, W / 2, H / 2 - 70); c.fillText(name, W / 2, H / 2 - 70);
            }
            it.tex.needsUpdate = true;
        }
    };

    // FALLBACK 2D BEACONS (overlay)
    // Only used if the game's three.js can't be reached (e.g. Offscreen Rendering is ON).
    const Beacons = {
        root: null, els: new Map(), raf: 0, canvasEl: null, rectAt: 0, rect: null,
        ensureRoot() {
            if (this.root || !document.body) return;
            this.root = document.createElement('div'); this.root.id = 'bloxmap-beacons';
            document.body.appendChild(this.root);
        },
        rebuild() {
            this.ensureRoot(); if (!this.root) return;
            const ids = new Set(Waypoints.list.map(w => w.id));
            for (const [id, el] of this.els) if (!ids.has(id)) { el.remove(); this.els.delete(id); }
            for (const w of Waypoints.list) {
                let el = this.els.get(w.id);
                if (!el) {
                    el = document.createElement('div'); el.className = 'bm-beacon';
                    el.innerHTML = '<i></i><b></b><span></span>';
                    this.root.appendChild(el); this.els.set(w.id, el);
                }
                el.firstChild.textContent = w.type === 'death' ? '☠' : Waypoints.initials(w.name);
                el.firstChild.style.background = w.color;
                el.children[1].textContent = w.name;
                el._wp = w; el.style.display = 'none'; el._shown = false;
            }
            this.start();
        },
        start() { if (!this.raf && !this.idle) this.raf = requestAnimationFrame(t => this.frame(t)); },
        gameCanvas() {
            if (this.canvasEl && this.canvasEl.isConnected && now() - this.rectAt < 1000) return this.rect;
            let best = null, area = 0;
            for (const c of document.querySelectorAll('canvas')) { const r = c.getBoundingClientRect(); if (r.width * r.height > area && !c.closest('#bloxmap-ui')) { area = r.width * r.height; best = c; } }
            this.canvasEl = best; this.rect = best ? best.getBoundingClientRect() : { left: 0, top: 0, width: innerWidth, height: innerHeight };
            this.rectAt = now();
            return this.rect;
        },
        hideAll() { for (const el of this.els.values()) if (el._shown) { el.style.display = 'none'; el._shown = false; } },
        frame() {
            this.raf = 0;
            const active = S.showBeacons && enabled() && !World3D.active && Three.state !== 'loading' && Three.state !== 'idle' && Waypoints.list.some(w => w.visible) && !MapUI.open && Bridge.inWorld();
            if (!active) { this.hideAll(); if (!this.idle) this.idle = setTimeout(() => { this.idle = 0; this.start(); }, 500); return; }
            const cam = Bridge.camera, p = Bridge.player;
            const V = cam && cam.matrixWorldInverse && cam.matrixWorldInverse.elements;
            if (!V || !cam.projectionMatrix || !p) { this.hideAll(); this.raf = requestAnimationFrame(t => this.frame(t)); return; }
            const rc = this.gameCanvas(), P = cam.projectionMatrix.elements;
            const sc = S.beaconScale || 1;
            for (const el of this.els.values()) {
                const w = el._wp;
                if (!w.visible) { if (el._shown) { el.style.display = 'none'; el._shown = false; } continue; }
                const wx = w.x + 0.5, wy = w.y + 1.2, wz = w.z + 0.5;
                const dx = wx - p.pos.x, dy = wy - p.pos.y, dz = wz - p.pos.z;
                const dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
                if (S.beaconMaxDist > 0 && dist > S.beaconMaxDist) { if (el._shown) { el.style.display = 'none'; el._shown = false; } continue; }
                const cx = V[0] * wx + V[4] * wy + V[8] * wz + V[12], cy = V[1] * wx + V[5] * wy + V[9] * wz + V[13], cz = V[2] * wx + V[6] * wy + V[10] * wz + V[14];
                const X = P[0] * cx + P[4] * cy + P[8] * cz + P[12], Y = P[1] * cx + P[5] * cy + P[9] * cz + P[13], W = P[3] * cx + P[7] * cy + P[11] * cz + P[15];
                if (W <= 0.05) { if (el._shown) { el.style.display = 'none'; el._shown = false; } continue; }
                const nx = X / W, ny = Y / W;
                if (nx < -1.2 || nx > 1.2 || ny < -1.2 || ny > 1.2) { if (el._shown) { el.style.display = 'none'; el._shown = false; } continue; }
                const sx = rc.left + (nx + 1) / 2 * rc.width, sy = rc.top + (1 - ny) / 2 * rc.height;
                const centered = Math.abs(nx) < 0.12 && Math.abs(ny) < 0.18;
                if (!el._shown) { el.style.display = ''; el._shown = true; }
                el.style.transform = `translate(${sx.toFixed(1)}px,${sy.toFixed(1)}px) translate(-50%,-50%) scale(${sc})`;
                const dtext = dist < 1000 ? Math.round(dist) + 'm' : (dist / 1000).toFixed(1) + 'km';
                if (el._d !== dtext) { el.lastChild.textContent = dtext; el._d = dtext; }
                if (el._c !== centered) { el.classList.toggle('bm-near', centered); el._c = centered; }
            }
            this.raf = requestAnimationFrame(t => this.frame(t));
        }
    };

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    // map ui
    const CSS = `
/* YetiClient, (c) 2026 Venin. All rights reserved. */
#bloxmap-beacons{position:fixed;inset:0;pointer-events:none;z-index:2147483000}
.bm-beacon{position:fixed;left:0;top:0;display:flex;flex-direction:column;align-items:center;gap:1px;font:12px/1.15 'Miniblox-Regular',var(--bm-font,sans-serif);letter-spacing:.8px;color:#fff;text-shadow:1px 1px 0 #000,0 0 3px #000;white-space:nowrap;will-change:transform}
.bm-beacon i{font-style:normal;min-width:20px;height:20px;padding:0 3px;box-sizing:border-box;display:flex;align-items:center;justify-content:center;border:2px solid rgba(0,0,0,.65);border-radius:0;font-size:11px;color:#fff;text-shadow:1px 1px 0 #000}
.bm-beacon b{display:none;font-weight:600}.bm-beacon.bm-near b{display:block}
.bm-beacon span{opacity:.85;font-size:11px}
#bloxmap-ui{position:fixed;inset:0;z-index:2147483500;display:none;background:#07080b;font:13.6px/1.3 'Miniblox-Regular',var(--bm-font,sans-serif);letter-spacing:1.088px;color:#fff;text-shadow:0 1px 2px rgba(0,0,0,.8);user-select:none}
#bloxmap-ui.open{display:block}
#bloxmap-ui *{box-sizing:border-box}
#bloxmap-ui canvas.bm-map{position:absolute;inset:0;width:100%;height:100%;cursor:grab;image-rendering:pixelated}
#bloxmap-ui canvas.bm-map.drag{cursor:grabbing}
.bm-glass{background:rgba(17,19,28,.92);border:3px solid rgba(255,255,255,.28)}
.bm-bar{position:absolute;left:12px;right:12px;top:12px;display:flex;gap:6.8px;align-items:center;padding:6.8px;background:rgba(17,19,28,.92);border:3px solid rgba(255,255,255,.28)}
.bm-title{font-size:20.4px;margin:0 10px 0 4px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:30%}
.bm-coords{margin-left:auto;font-variant-numeric:tabular-nums;padding:0 10px;height:30px;display:flex;align-items:center;background:rgba(0,0,0,.3);border:2px solid rgba(255,255,255,.15);white-space:nowrap;font-size:12.6px}
.bm-btn{height:30px;display:inline-flex;align-items:center;gap:7px;padding:0 11px;background:rgba(255,255,255,.1);border:2px solid rgba(255,255,255,.28);border-radius:0;color:#fff;cursor:pointer;font:inherit;letter-spacing:inherit;text-shadow:inherit;white-space:nowrap}
.bm-btn:hover{background:rgba(255,255,255,.2)}
.bm-btn.on{background:rgba(20,184,166,.35);border-color:rgba(255,255,255,.4)}
.bm-btn.danger{background:rgba(155,44,44,.7)}.bm-btn.danger:hover{background:rgba(185,54,54,.9)}
.bm-btn.go{background:rgba(20,184,166,.35)}
.bm-btn.sq{width:30px;padding:0;justify-content:center}
.bm-btn.x{background:rgba(155,44,44,.85)}
.bm-panel{position:absolute;top:66px;right:12px;width:330px;max-height:calc(100% - 128px);overflow:auto;padding:10px 12px 6px;display:none;background:rgba(17,19,28,.92);border:3px solid rgba(255,255,255,.28)}
.bm-panel.open{display:block}
.bm-panel::-webkit-scrollbar{width:9px}.bm-panel::-webkit-scrollbar-thumb{background:rgba(255,255,255,.28);border:2px solid transparent;background-clip:padding-box}
.bm-panel h3{margin:0 0 8px;padding:0 2px;font:600 11.9px 'Miniblox-Regular',sans-serif;letter-spacing:1.428px;text-transform:uppercase}
.bm-row{display:flex;align-items:center;gap:8px;padding:5px 8px;margin-bottom:5px;background:rgba(255,255,255,.08);border:2px solid rgba(255,255,255,.18);cursor:pointer}
.bm-row:hover{background:rgba(255,255,255,.16)}
.bm-sw{width:20px;height:20px;border:2px solid rgba(0,0,0,.6);flex:none;display:flex;align-items:center;justify-content:center;font-size:9.5px;color:#fff}
.bm-row .n{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;line-height:1.35}
.bm-row .d{opacity:.7;font-size:11.2px;font-variant-numeric:tabular-nums}
.bm-ic{background:none;border:0;cursor:pointer;padding:3px;opacity:.7;display:flex;align-items:center}.bm-ic:hover{opacity:1}
.bm-ic.off{opacity:.28}
.bm-set label{display:flex;align-items:center;gap:10px;min-height:38px;padding:4px 12px;margin-bottom:5px;background:rgba(255,255,255,.1);border:3px solid rgba(255,255,255,.28);cursor:pointer;font-size:12.6px}
.bm-set label>span{flex:1}
.bm-set input[type=checkbox]{display:none}
.bm-tg{position:relative;flex:none;width:51.68px;height:23.12px;border:2px solid rgba(255,255,255,.28);background:rgb(81,17,17);display:flex;align-items:center;justify-content:flex-end;padding:0 6px}
.bm-tg::after{content:'OFF';font:700 8.16px 'Miniblox-Regular',sans-serif;letter-spacing:.4px;text-shadow:none}
.bm-tg::before{content:'';position:absolute;left:3px;top:3px;width:13px;height:13px;background:#e6e6e6;box-shadow:inset -2px -2px 0 rgba(0,0,0,.25)}
input:checked+.bm-tg{background:rgb(18,74,40);justify-content:flex-start}
input:checked+.bm-tg::after{content:'ON'}
input:checked+.bm-tg::before{left:auto;right:3px}
.bm-set input[type=number]{width:74px}
.bm-key{min-width:56px;justify-content:center;border-color:#000!important;font-weight:700}
.bm-ctx{position:absolute;padding:4px;display:none;min-width:200px;background:rgba(15,16,26,.85);border:3px solid rgba(255,255,255,.28)}
.bm-ctx div{padding:7px 10px;cursor:pointer;font-size:12.6px}.bm-ctx div:hover{background:rgba(20,184,166,.35)}
.bm-dlg-wrap{position:fixed;inset:0;z-index:2147483600;display:none;align-items:center;justify-content:center;background:rgba(0,0,0,.35);font:13.6px/1.3 'Miniblox-Regular',var(--bm-font,sans-serif);letter-spacing:1.088px;color:#fff;text-shadow:0 1px 2px rgba(0,0,0,.8)}
.bm-dlg-wrap *{box-sizing:border-box}
.bm-dlg-wrap.open{display:flex}
.bm-dlg{position:relative;width:360px;padding:14px 16px 16px;background:rgba(17,19,28,.92);border:3px solid rgba(255,255,255,.28)}
.bm-dlg h3{margin:0 0 10px;font-size:22px;font-weight:normal}
.bm-dlg label{display:block;margin:10px 0 4px;font:600 11.9px 'Miniblox-Regular',sans-serif;letter-spacing:1.428px;text-transform:uppercase}
.bm-dlg input[type=text],.bm-dlg input[type=number],.bm-set input[type=number]{height:30px;background:rgba(0,0,0,.35);border:2px solid rgba(255,255,255,.28);border-radius:0;color:#fff;padding:0 8px;font:inherit;letter-spacing:.8px;outline:none}
.bm-dlg input:focus,.bm-set input:focus{border-color:rgba(20,184,166,.9)}
.bm-dlg input[type=text]{width:100%}
.bm-xyz{display:flex;gap:6px}.bm-xyz input{width:33%!important}
.bm-cols{display:flex;flex-wrap:wrap;gap:5px;margin-top:2px}
.bm-cols button{width:24px;height:24px;border:2px solid rgba(0,0,0,.6);border-radius:0;cursor:pointer;padding:0}
.bm-cols button.sel{outline:2px solid #fff;outline-offset:1px}
.bm-vis{display:flex!important;align-items:center;gap:10px;text-transform:none!important;letter-spacing:1.088px!important;font-weight:normal!important;font-size:13.6px!important;margin-top:12px!important;cursor:pointer}
.bm-vis input{display:none}
.bm-acts{display:flex;gap:8px;margin-top:14px}.bm-acts .sp{flex:1}
.bm-hint{position:absolute;left:12px;bottom:12px;padding:6px 10px;font-size:11.2px;opacity:.85;background:rgba(17,19,28,.92);border:2px solid rgba(255,255,255,.18)}
.bm-zoom{position:absolute;right:12px;bottom:12px;display:flex;flex-direction:column;gap:5px}
.bm-toast{position:fixed;left:50%;top:18px;transform:translateX(-50%);padding:8px 14px;z-index:2147483600;font:13px 'Miniblox-Regular',var(--bm-font,sans-serif);letter-spacing:1px;color:#fff;text-shadow:0 1px 2px rgba(0,0,0,.8);pointer-events:none;transition:opacity .3s;background:rgba(15,16,26,.78);border:2px solid rgba(255,255,255,.28)}`;

    let cssDone = false;
    function injectCSS() {
        if (cssDone || !document.documentElement) return;
        cssDone = true;
        const st = document.createElement('style'); st.id = 'bloxmap-css'; st.textContent = CSS;
        (document.head || document.documentElement).appendChild(st);
        try { document.documentElement.style.setProperty('--bm-font', getComputedStyle(document.body).fontFamily); } catch (e) {}
    }

    function toast(msg) {
        injectCSS();
        let t = document.querySelector('.bm-toast');
        if (!t) { t = document.createElement('div'); t.className = 'bm-toast'; document.body.appendChild(t); }
        t.textContent = msg; t.style.opacity = '1';
        clearTimeout(t._h); t._h = setTimeout(() => { t.style.opacity = '0'; }, 1800);
    }

    const MapUI = {
        open: false, el: null, cv: null, ctx: null, cx: 0, cz: 0, zoom: 2, follow: true, dirty: true,
        mouse: { x: 0, y: 0, in: false }, drag: null, raf: 0, lastDraw: 0, lockEl: null, hoverWp: null,

        build() {
            if (this.el) return;
            injectCSS();
            const el = this.el = document.createElement('div'); el.id = 'bloxmap-ui';
            el.innerHTML = `
<canvas class="bm-map"></canvas>
<div class="bm-bar">
  <span class="bm-title"></span>
  <button class="bm-btn" data-a="wps">${IC('list')}<span>Waypoints</span></button>
  <button class="bm-btn" data-a="new">${IC('plus')}<span>New</span></button>
  <button class="bm-btn" data-a="follow">${IC('target')}<span>Follow me</span></button>
  <button class="bm-btn sq" data-a="set" title="Map settings">${IC('gear')}</button>
  <span class="bm-coords"></span>
  <button class="bm-btn sq x" data-a="close" title="Close (Esc)">${IC('close', '#fff', 10)}</button>
</div>
<div class="bm-panel bm-wps"><h3>Waypoints</h3><div class="bm-list"></div></div>
<div class="bm-panel bm-set"><h3>Map settings</h3>
  <label><span>Beacons in the world</span><input type="checkbox" data-s="showBeacons"><i class="bm-tg"></i></label>
  <label><span>See beacons through blocks</span><input type="checkbox" data-s="throughWalls"><i class="bm-tg"></i></label>
  <label><span>Beacon range (0 = any)</span><input type="number" min="0" step="50" data-s="beaconMaxDist"></label>
  <label><span>Beacon size</span><input type="number" min="0.5" max="3" step="0.1" data-s="beaconScale"></label>
  <label><span>Other players on the map</span><input type="checkbox" data-s="showPlayers"><i class="bm-tg"></i></label>
  <label><span>Waypoint where you die</span><input type="checkbox" data-s="deathpoints"><i class="bm-tg"></i></label>
  <label><span>Chunk grid</span><input type="checkbox" data-s="chunkGrid"><i class="bm-tg"></i></label>
  <h3 style="margin-top:12px">Keys</h3>
  <label><span>Open the map</span><button class="bm-btn bm-key" data-k="mapKey"></button></label>
  <label><span>New waypoint</span><button class="bm-btn bm-key" data-k="waypointKey"></button></label>
</div>
<div class="bm-ctx"></div>
<div class="bm-zoom"><button class="bm-btn sq" data-a="zin" title="Zoom in">${IC('plus')}</button><button class="bm-btn sq" data-a="zout" title="Zoom out">${IC('minus')}</button></div>
<div class="bm-hint">Double-click to add a waypoint, F to follow yourself</div>`;
            document.body.appendChild(el);
            this.cv = el.querySelector('canvas'); this.ctx = this.cv.getContext('2d');
            const stop = e => e.stopPropagation();
            for (const t of ['keydown', 'keyup', 'keypress', 'wheel', 'mousedown', 'mouseup', 'click', 'contextmenu', 'pointerdown', 'pointerup']) el.addEventListener(t, stop);
            el.addEventListener('click', e => this.onButton(e));
            el.querySelector('.bm-set').addEventListener('change', e => {
                const k = e.target.dataset.s; if (!k) return;
                S[k] = e.target.type === 'checkbox' ? e.target.checked : (+e.target.value || 0); saveSettings(); this.dirty = true; Beacons.start(); World3D.sync();
            });
            const cv = this.cv;
            cv.addEventListener('mousedown', e => this.onDown(e));
            window.addEventListener('mousemove', e => this.onMove(e), true);
            window.addEventListener('mouseup', e => this.onUp(e), true);
            cv.addEventListener('wheel', e => this.onWheel(e), { passive: false });
            cv.addEventListener('dblclick', e => { const w = this.toWorld(e.offsetX, e.offsetY); Dialog.openNew(w.x, w.z); });
            cv.addEventListener('contextmenu', e => { e.preventDefault(); this.ctxMenu(e); });
            cv.addEventListener('mouseleave', () => { this.mouse.in = false; this.updateCoords(); });
            window.addEventListener('resize', () => { this.dirty = true; });
        },
        visible(r) {
            if (!this.cv) return false;
            const w = this.cv.clientWidth / this.zoom, h = this.cv.clientHeight / this.zoom;
            const x0 = this.cx - w / 2, z0 = this.cz - h / 2;
            return r.rx * R < x0 + w && (r.rx + 1) * R > x0 && r.rz * R < z0 + h && (r.rz + 1) * R > z0;
        },
        toggle() { this.open ? this.close() : this.show(); },
        show() {
            if (!Bridge.inWorld()) return;
            this.build(); Dialog.build();
            this.open = true; this.el.classList.add('open'); World3D.visibility();
            this.lockEl = document.pointerLockElement || null;
            if (this.lockEl) try { document.exitPointerLock(); } catch (e) {}
            const p = Bridge.player; if (p) { this.cx = p.pos.x; this.cz = p.pos.z; }
            this.follow = true;
            this.el.querySelector('.bm-title').textContent = Bridge.worldName() + (Bridge.game.world.dimensionId ? ' (' + ({ '-1': 'Nether', 1: 'End', 2: 'Aether' }[Bridge.game.world.dimensionId] || 'dimension ' + Bridge.game.world.dimensionId) + ')' : '');
            this.syncButtons(); this.renderList(); this.renderSettings();
            this.dirty = true; this.loop();
            if (Assets.state === 'idle') Assets.load().then(() => { Scanner.seen.clear(); });
        },
        close(relock) {
            if (!this.open) return;
            this.open = false; this.el.classList.remove('open');
            this.el.querySelector('.bm-ctx').style.display = 'none';
            cancelAnimationFrame(this.raf); this.raf = 0;
            if (relock !== false && this.lockEl && !document.pointerLockElement && this.lockEl.isConnected) {
                try { const r = this.lockEl.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (e) {}
            }
            this.lockEl = null;
            Beacons.start(); World3D.visibility();
        },
        syncButtons() {
            this.el.querySelector('[data-a=follow]').classList.toggle('on', this.follow);
            this.el.querySelector('[data-a=wps]').classList.toggle('on', this.el.querySelector('.bm-wps').classList.contains('open'));
            this.el.querySelector('[data-a=set]').classList.toggle('on', this.el.querySelector('.bm-set').classList.contains('open'));
        },
        onButton(e) {
            const b = e.target.closest('[data-a],[data-k],[data-wp],.bm-ctx div'); if (!b) return;
            if (b.dataset.k) return this.rebind(b);
            if (b.dataset.wp) return this.onListAction(b);
            if (b.parentElement && b.parentElement.classList.contains('bm-ctx')) { b.parentElement.style.display = 'none'; return b._fn && b._fn(); }
            const a = b.dataset.a;
            if (a === 'close') this.close();
            else if (a === 'follow') { this.follow = !this.follow; this.dirty = true; }
            else if (a === 'new') { const p = Bridge.player; if (p) Dialog.openNew(p.pos.x, p.pos.z, p.pos.y); }
            else if (a === 'wps') { this.el.querySelector('.bm-wps').classList.toggle('open'); this.el.querySelector('.bm-set').classList.remove('open'); }
            else if (a === 'set') { this.el.querySelector('.bm-set').classList.toggle('open'); this.el.querySelector('.bm-wps').classList.remove('open'); }
            else if (a === 'zin' || a === 'zout') { this.zoom = clamp(this.zoom * (a === 'zin' ? 1.5 : 1 / 1.5), 0.125, 32); this.dirty = true; }
            this.syncButtons();
        },
        rebind(btn) {
            btn.textContent = '...';
            const h = e => {
                e.preventDefault(); e.stopPropagation(); window.removeEventListener('keydown', h, true);
                S[btn.dataset.k] = ['Escape', 'Backspace', 'Delete'].includes(e.code) ? '' : e.code; saveSettings();   // Esc takes the key off
                this.renderSettings();
            };
            window.addEventListener('keydown', h, true);
        },
        renderSettings() {
            if (!this.el) return;
            for (const i of this.el.querySelectorAll('[data-s]')) { const k = i.dataset.s; if (i.type === 'checkbox') i.checked = !!S[k]; else i.value = S[k]; }
            for (const b of this.el.querySelectorAll('[data-k]')) b.textContent = S[b.dataset.k] ? keyLabel(S[b.dataset.k]) : 'None';
        },
        renderList() {
            if (!this.el) return;
            const box = this.el.querySelector('.bm-list'), p = Bridge.player;
            const items = Waypoints.list.map(w => ({ w, d: p ? Math.hypot(w.x + .5 - p.pos.x, w.z + .5 - p.pos.z) : 0 })).sort((a, b) => a.d - b.d);
            box.innerHTML = items.length ? items.map(({ w, d }) => `
<div class="bm-row" data-wp="${w.id}" data-act="go">
  <span class="bm-sw" style="background:${esc(w.color)}">${w.type === 'death' ? IC('skull', '#fff', 10) : esc(Waypoints.initials(w.name))}</span>
  <span class="n" title="${esc(w.name)}">${esc(w.name)}<br><span class="d">${w.x}, ${w.y}, ${w.z}</span></span>
  <span class="d dd" data-dist="${w.id}">${Math.round(d)}m</span>
  <button class="bm-ic ${w.visible ? '' : 'off'}" data-wp="${w.id}" data-act="vis" title="Beacon on/off">${IC('eye', '#fff', 13)}</button>
  <button class="bm-ic" data-wp="${w.id}" data-act="edit" title="Edit">${IC('pen', '#fff', 11)}</button>
  <button class="bm-ic" data-wp="${w.id}" data-act="del" title="Delete">${IC('bin', '#ff8a8a', 11)}</button>
</div>`).join('') : '<div style="opacity:.7;padding:4px 2px 8px;font-size:12px">No waypoints yet. Double-click the map or press ' + esc(keyLabel(S.waypointKey)) + ' in game.</div>';
        },
        onListAction(b) {
            const w = Waypoints.list.find(x => x.id === b.dataset.wp); if (!w) return;
            const act = b.dataset.act;
            if (act === 'vis') Waypoints.update(w.id, { visible: !w.visible });
            else if (act === 'edit') Dialog.openEdit(w);
            else if (act === 'del') { if (confirm('Delete waypoint "' + w.name + '"?')) Waypoints.remove(w.id); }
            else { this.cx = w.x + .5; this.cz = w.z + .5; this.follow = false; this.dirty = true; this.syncButtons(); }
        },
        toWorld(sx, sy) {
            return { x: Math.floor(this.cx + (sx - this.cv.clientWidth / 2) / this.zoom), z: Math.floor(this.cz + (sy - this.cv.clientHeight / 2) / this.zoom) };
        },
        toScreen(x, z) { return { x: (x - this.cx) * this.zoom + this.cv.clientWidth / 2, y: (z - this.cz) * this.zoom + this.cv.clientHeight / 2 }; },
        wpAt(sx, sy) {
            let best = null, bd = 14 * 14;
            for (const w of Waypoints.list) { const s = this.toScreen(w.x + .5, w.z + .5), d = (s.x - sx) ** 2 + (s.y - sy) ** 2; if (d < bd) { bd = d; best = w; } }
            return best;
        },
        onDown(e) {
            if (e.button !== 0) return;
            this.el.querySelector('.bm-ctx').style.display = 'none';
            const w = this.wpAt(e.offsetX, e.offsetY);
            this.drag = { x: e.clientX, y: e.clientY, cx: this.cx, cz: this.cz, moved: false, wp: w };
            this.cv.classList.add('drag');
        },
        onMove(e) {
            if (!this.open) return;
            const r = this.cv.getBoundingClientRect();
            this.mouse = { x: e.clientX - r.left, y: e.clientY - r.top, in: e.target === this.cv };
            if (this.drag) {
                const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y;
                if (Math.abs(dx) + Math.abs(dy) > 3) this.drag.moved = true;
                if (this.drag.moved) { this.cx = this.drag.cx - dx / this.zoom; this.cz = this.drag.cz - dy / this.zoom; if (this.follow) { this.follow = false; this.syncButtons(); } }
            }
            const hw = this.mouse.in ? this.wpAt(this.mouse.x, this.mouse.y) : null;
            if (hw !== this.hoverWp) { this.hoverWp = hw; this.cv.style.cursor = hw ? 'pointer' : ''; }
            this.dirty = true; this.updateCoords();
        },
        onUp(e) {
            if (!this.drag) return;
            const d = this.drag; this.drag = null; this.cv.classList.remove('drag');
            if (!d.moved && d.wp && e.button === 0) Dialog.openEdit(d.wp);
        },
        onWheel(e) {
            e.preventDefault();
            const before = this.toWorld(e.offsetX, e.offsetY);
            const f = e.deltaY < 0 ? 1.25 : 1 / 1.25;
            this.zoom = clamp(this.zoom * f, 0.125, 32);
            const after = this.toWorld(e.offsetX, e.offsetY);
            if (!this.follow) { this.cx += before.x - after.x; this.cz += before.z - after.z; }
            this.dirty = true;
        },
        // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.
        ctxMenu(e) {
            const m = this.el.querySelector('.bm-ctx'), w = this.toWorld(e.offsetX, e.offsetY), wp = this.wpAt(e.offsetX, e.offsetY);
            const h = Store.height(w.x, w.z);
            const items = [];
            if (wp) {
                items.push(['Edit "' + wp.name + '"', () => Dialog.openEdit(wp)]);
                items.push(['Delete "' + wp.name + '"', () => { if (confirm('Delete waypoint "' + wp.name + '"?')) Waypoints.remove(wp.id); }]);
            }
            items.push(['Add waypoint here', () => Dialog.openNew(w.x, w.z, h >= 0 ? h + 1 : null)]);
            items.push([`Copy coords (${w.x}, ${h >= 0 ? h + 1 : '~'}, ${w.z})`, () => { navigator.clipboard && navigator.clipboard.writeText(`${w.x} ${h >= 0 ? h + 1 : '~'} ${w.z}`); toast('Coordinates copied'); }]);
            items.push(['Center on me', () => { this.follow = true; this.syncButtons(); this.dirty = true; }]);
            m.innerHTML = ''; for (const [label, fn] of items) { const d = document.createElement('div'); d.textContent = label; d._fn = fn; m.appendChild(d); }
            m.style.display = 'block';
            m.style.left = Math.min(e.offsetX, this.cv.clientWidth - 200) + 'px'; m.style.top = Math.min(e.offsetY, this.cv.clientHeight - 30 * items.length - 10) + 'px';
        },
        updateCoords() {
            const c = this.el.querySelector('.bm-coords'), p = Bridge.player;
            let s = p ? `You ${Math.floor(p.pos.x)}, ${Math.floor(p.pos.y)}, ${Math.floor(p.pos.z)}` : '';
            if (this.mouse.in) { const w = this.toWorld(this.mouse.x, this.mouse.y), h = Store.height(w.x, w.z); s += `    Cursor ${w.x}, ${h >= 0 ? h : '?'}, ${w.z}`; }
            s += `    ${this.zoom >= 1 ? this.zoom.toFixed(this.zoom % 1 ? 1 : 0) + 'x' : '1/' + Math.round(1 / this.zoom) + 'x'}`;
            if (c.textContent !== s) c.textContent = s;
        },
        loop() {
            this.raf = requestAnimationFrame(() => {
                if (!this.open) return;
                const t = now();
                if (this.follow) { const p = Bridge.player; if (p && (Math.abs(p.pos.x - this.cx) > 0.01 || Math.abs(p.pos.z - this.cz) > 0.01)) { this.cx = p.pos.x; this.cz = p.pos.z; this.dirty = true; } }
                if (this.dirty || t - this.lastDraw > 250) { this.draw(); this.lastDraw = t; this.dirty = false; }
                if (t - (this.lastList || 0) > 1000) { this.lastList = t; this.renderListDistances(); }
                this.loop();
            });
        },
        renderListDistances() {
            if (!this.el.querySelector('.bm-wps').classList.contains('open')) return;
            const p = Bridge.player; if (!p) return;
            for (const sp of this.el.querySelectorAll('[data-dist]')) {
                const w = Waypoints.list.find(x => x.id === sp.dataset.dist); if (!w) continue;
                const t = Math.round(Math.hypot(w.x + .5 - p.pos.x, w.z + .5 - p.pos.z)) + 'm';
                if (sp.textContent !== t) sp.textContent = t;
            }
        },
        draw() {
            const cv = this.cv, dpr = Math.max(1, devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight;
            if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
            const c = this.ctx; c.setTransform(dpr, 0, 0, dpr, 0, 0); c.imageSmoothingEnabled = false;
            c.fillStyle = '#0c0d10'; c.fillRect(0, 0, W, H);
            const z = this.zoom, x0 = this.cx - W / 2 / z, z0 = this.cz - H / 2 / z;
            const rx0 = Math.floor(x0 / R), rx1 = Math.floor((x0 + W / z) / R), rz0 = Math.floor(z0 / R), rz1 = Math.floor((z0 + H / z) / R);
            for (let rz = rz0; rz <= rz1; rz++) for (let rx = rx0; rx <= rx1; rx++) {
                const reg = Store.region(rx, rz, false); if (!reg) continue;
                if (reg.bmpDirty) Store.bitmap(reg);
                if (!reg.bmp) continue;
                const sx = (rx * R - x0) * z, sy = (rz * R - z0) * z;
                c.drawImage(reg.bmp, Math.floor(sx), Math.floor(sy), Math.ceil(R * z + (sx % 1)), Math.ceil(R * z + (sy % 1)));
            }
            if (S.chunkGrid && z >= 2) {
                c.strokeStyle = 'rgba(255,255,255,.08)'; c.lineWidth = 1; c.beginPath();
                for (let x = Math.ceil(x0 / 16) * 16; x < x0 + W / z; x += 16) { const s = Math.round((x - x0) * z) + .5; c.moveTo(s, 0); c.lineTo(s, H); }
                for (let y = Math.ceil(z0 / 16) * 16; y < z0 + H / z; y += 16) { const s = Math.round((y - z0) * z) + .5; c.moveTo(0, s); c.lineTo(W, s); }
                c.stroke();
            }
            const ff = this.font || (this.font = getComputedStyle(this.el).fontFamily || 'sans-serif');
            c.font = `12px ${ff}`; c.textAlign = 'center'; c.textBaseline = 'middle';
            // other players
            if (S.showPlayers) for (const o of Bridge.otherPlayers()) {
                const s = this.toScreen(o.x, o.z);
                if (s.x < -20 || s.y < -20 || s.x > W + 20 || s.y > H + 20) continue;
                c.fillStyle = '#ffffff'; c.strokeStyle = '#000'; c.lineWidth = 2;
                c.beginPath(); c.arc(s.x, s.y, 4.5, 0, Math.PI * 2); c.fill(); c.stroke();
                if (o.name) { c.lineWidth = 3; c.strokeText(o.name, s.x, s.y - 12); c.fillText(o.name, s.x, s.y - 12); }
            }
            // waypoints
            for (const w of Waypoints.list) {
                const s = this.toScreen(w.x + .5, w.z + .5);
                if (s.x < -30 || s.y < -30 || s.x > W + 30 || s.y > H + 30) continue;
                c.save(); c.translate(s.x, s.y); c.rotate(Math.PI / 4);
                c.fillStyle = w.color; c.strokeStyle = this.hoverWp === w ? '#fff' : '#000'; c.lineWidth = 2;
                c.fillRect(-7, -7, 14, 14); c.strokeRect(-7, -7, 14, 14); c.restore();
                c.fillStyle = '#fff'; c.strokeStyle = '#000'; c.lineWidth = 3;
                if (w.type === 'death') {
                    const sk = ['.####.', '######', '#.##.#', '######', '.#..#.'];
                    c.fillStyle = '#fff';
                    sk.forEach((row, yy) => { for (let xx = 0; xx < row.length; xx++) if (row[xx] === '#') c.fillRect(Math.round(s.x) - 6 + xx * 2, Math.round(s.y) - 5 + yy * 2, 2, 2); });
                } else {
                    const label = Waypoints.initials(w.name);
                    c.font = `10px ${ff}`; c.strokeText(label, s.x, s.y + .5); c.fillText(label, s.x, s.y + .5);
                }
                if (z >= 0.5 || this.hoverWp === w) { c.font = `12px ${ff}`; c.strokeText(w.name, s.x, s.y + 18); c.fillText(w.name, s.x, s.y + 18); }
            }
            // me
            const p = Bridge.player;
            if (p) {
                const s = this.toScreen(p.pos.x, p.pos.z), a = Bridge.heading();
                c.save(); c.translate(s.x, s.y); c.rotate(a);
                c.beginPath(); c.moveTo(10, 0); c.lineTo(-7, -7); c.lineTo(-3, 0); c.lineTo(-7, 7); c.closePath();
                c.fillStyle = '#ffffff'; c.strokeStyle = '#000'; c.lineWidth = 2; c.fill(); c.stroke(); c.restore();
            }
            this.updateCoords();
        }
    };

    // dialog
    const Dialog = {
        wrap: null, editing: null, color: COLORS[0],
        build() {
            if (this.wrap) return;
            injectCSS();
            const w = this.wrap = document.createElement('div'); w.className = 'bm-dlg-wrap';
            w.innerHTML = `<div class="bm-dlg"><h3></h3>
  <label>Name</label><input type="text" class="bm-name" maxlength="40">
  <label>X / Y / Z</label><div class="bm-xyz"><input type="number" class="bm-x"><input type="number" class="bm-y"><input type="number" class="bm-z"></div>
  <label>Color</label><div class="bm-cols">${COLORS.map(c => `<button style="background:${c}" data-c="${c}"></button>`).join('')}</div>
  <label class="bm-vis"><input type="checkbox" class="bm-vis-in"><i class="bm-tg"></i><span>Beacon in the world</span></label>
  <div class="bm-acts"><button class="bm-btn danger bm-del">Delete</button><span class="sp"></span><button class="bm-btn bm-cancel">Cancel</button><button class="bm-btn go bm-save">Save</button></div></div>`;
            document.body.appendChild(w);
            const stop = e => e.stopPropagation();
            for (const t of ['keydown', 'keyup', 'keypress', 'mousedown', 'mouseup', 'click', 'wheel', 'contextmenu', 'pointerdown']) w.addEventListener(t, stop);
            w.addEventListener('click', e => {
                if (e.target === w) return this.close();
                if (e.target.dataset.c) { this.color = e.target.dataset.c; this.paint(); }
                else if (e.target.classList.contains('bm-save')) this.save();
                else if (e.target.classList.contains('bm-cancel')) this.close();
                else if (e.target.classList.contains('bm-del')) { if (this.editing && confirm('Delete waypoint "' + this.editing.name + '"?')) { Waypoints.remove(this.editing.id); this.close(); } }
            });
            w.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); this.save(); } else if (e.key === 'Escape') { e.preventDefault(); this.close(); } });
        },
        q(s) { return this.wrap.querySelector(s); },
        paint() { for (const b of this.wrap.querySelectorAll('[data-c]')) b.classList.toggle('sel', b.dataset.c === this.color); },
        show(title, name, x, y, z, color, vis, canDelete) {
            this.build();
            this.lockEl = MapUI.open ? null : document.pointerLockElement;
            if (this.lockEl) try { document.exitPointerLock(); } catch (e) {}
            this.q('h3').textContent = title; this.q('.bm-name').value = name;
            this.q('.bm-x').value = x; this.q('.bm-y').value = y; this.q('.bm-z').value = z;
            this.color = color; this.paint(); this.q('.bm-vis-in').checked = vis;
            this.q('.bm-del').style.display = canDelete ? '' : 'none';
            this.wrap.classList.add('open');
            setTimeout(() => { const n = this.q('.bm-name'); n.focus(); n.select(); }, 30);
        },
        openNew(x, z, y) {
            if (!Bridge.inWorld()) return;
            this.editing = null;
            let yy = y;
            if (yy == null) { const h = Store.height(Math.floor(x), Math.floor(z)); yy = h >= 0 ? h + 1 : (Bridge.player ? Bridge.player.pos.y : 64); }
            const n = Waypoints.list.filter(w => w.type !== 'death').length + 1;
            this.show('New waypoint', 'Waypoint ' + n, Math.floor(x), Math.floor(yy), Math.floor(z), COLORS[(n * 5) % COLORS.length], true, false);
        },
        openEdit(w) { this.editing = w; this.show('Edit waypoint', w.name, w.x, w.y, w.z, w.color, w.visible, true); },
        save() {
            const name = this.q('.bm-name').value.trim() || 'Waypoint';
            const x = +this.q('.bm-x').value, y = +this.q('.bm-y').value, z = +this.q('.bm-z').value;
            if (![x, y, z].every(isFinite)) { toast('Enter valid coordinates'); return; }
            const data = { name, x: Math.floor(x), y: Math.floor(y), z: Math.floor(z), color: this.color, visible: this.q('.bm-vis-in').checked };
            if (this.editing) Waypoints.update(this.editing.id, data); else { Waypoints.add(data); toast('Waypoint "' + name + '" added'); }
            this.close();
        },
        close() {
            if (!this.wrap) return;
            this.wrap.classList.remove('open'); this.editing = null;
            if (document.activeElement && this.wrap.contains(document.activeElement)) document.activeElement.blur();
            if (this.lockEl && this.lockEl.isConnected && !document.pointerLockElement) { try { const r = this.lockEl.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (e) {} }
            this.lockEl = null;
        },
        get isOpen() { return !!(this.wrap && this.wrap.classList.contains('open')); }
    };

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    // input
    window.addEventListener('keydown', e => {
        if (e.repeat) return;
        if (Dialog.isOpen) return;                         // the dialog handles its own keys
        if (MapUI.open) {
            if (e.target && e.target.closest && e.target.closest('#bloxmap-ui')) return;
            // the map owns the keyboard while it's open (like Xaero's)
            if ((S.mapKey && e.code === S.mapKey) || e.code === 'Escape') { e.preventDefault(); e.stopPropagation(); MapUI.close(); return; }
            if (e.code === 'KeyF') { MapUI.follow = !MapUI.follow; MapUI.dirty = true; MapUI.syncButtons(); }
            else if (S.waypointKey && e.code === S.waypointKey) { const p = Bridge.player; if (p) Dialog.openNew(p.pos.x, p.pos.z, p.pos.y); }
            e.stopPropagation(); e.preventDefault();
            return;
        }
        if (Bridge.typing() || !Bridge.inWorld() || !enabled()) return;
        if (S.mapKey && e.code === S.mapKey && !e.ctrlKey && !e.altKey && !e.metaKey) { e.preventDefault(); e.stopPropagation(); MapUI.show(); }
        else if (S.waypointKey && e.code === S.waypointKey && !e.ctrlKey && !e.altKey && !e.metaKey) { e.preventDefault(); e.stopPropagation(); const p = Bridge.player; Dialog.openNew(p.pos.x, p.pos.z, p.pos.y); }
    }, true);
    window.addEventListener('keyup', e => { if (MapUI.open && !(e.target && e.target.closest && e.target.closest('#bloxmap-ui'))) e.stopPropagation(); }, true);
    window.addEventListener('beforeunload', () => Store.flush(true));
    document.addEventListener('visibilitychange', () => { if (document.hidden) Store.flush(true); });

    // heartbeat
    let lastSave = now();
    function heartbeat() {
        try {
            if (Bridge.inWorld()) {
                if (Assets.state === 'idle') Assets.load();
                if (Three.state === 'idle') Three.load();
                if (Three.state === 'ready') { World3D.sync(); }
                const key = Bridge.worldKey();
                if (key && key !== Store.world) { Store.setWorld(key); Waypoints.setWorld(key); Scanner.seen.clear(); Scanner.queue.clear(); Scanner.access = null; Scanner._BP = undefined; World3D.reset(); LOG('world:', key); }
                if (Assets.state !== 'loading') Scanner.poll();
                Waypoints.tick();
                if (!Beacons.root && document.body) Beacons.rebuild();
                if (now() - lastSave > 20000) { Store.flush(false); Store.evict(); lastSave = now(); }
            }
        } catch (e) { LOG('heartbeat error', e); }
        setTimeout(heartbeat, 1000);
    }
    (function registerWithYeti() {
        const Y = window.__YETI__;
        if (!Y) return;
        // the map keeps plain key codes (KeyM); YetiClient speaks "M"
        const toId = code => String(code || '').replace(/^Key/, '').replace(/^Digit/, '');
        const toCode = id => { const p = String(id || '').split('+').pop(); return /^[A-Z]$/.test(p) ? 'Key' + p : /^[0-9]$/.test(p) ? 'Digit' + p : p; };
        const kb = (k, label) => ({ label, get: () => toId(S[k]), set: v => { S[k] = toCode(v); saveSettings(); MapUI.renderSettings(); } });
        const set = (k, v) => { S[k] = v; saveSettings(); MapUI.dirty = true; Beacons.start(); try { World3D.sync(); World3D.visibility(); } catch (e) { /* not ready */ } MapUI.renderSettings(); };
        const rows = (into, ui) => {
            into.appendChild(ui.buttonsRow('Map', Bridge.inWorld() ? '' : 'Join a world first.', [{ label: 'Open', icon: 'map', kind: 'go', onClick: () => { Y.menu.close(); MapUI.show(); } }]));
            into.appendChild(ui.toggleRow({ label: 'Beacons', desc: 'Light beams over your waypoints.', get: () => S.showBeacons, set: v => set('showBeacons', v) }));
            into.appendChild(ui.toggleRow({ label: 'Show beacons through blocks', get: () => S.throughWalls, set: v => set('throughWalls', v) }));
            into.appendChild(ui.rangeRow({ label: 'Beacon size', min: 0.5, max: 3, step: 0.1, get: () => S.beaconScale, set: v => set('beaconScale', v), fmt: v => v.toFixed(1) + 'x' }));
            into.appendChild(ui.rangeRow({ label: 'Beacon range', min: 0, max: 2000, step: 50, get: () => S.beaconMaxDist, set: v => set('beaconMaxDist', v), fmt: v => v ? v + ' m' : 'Any' }));
            into.appendChild(ui.toggleRow({ label: 'Show other players', get: () => S.showPlayers, set: v => set('showPlayers', v) }));
            into.appendChild(ui.toggleRow({ label: 'Mark where you die', get: () => S.deathpoints, set: v => set('deathpoints', v) }));
            into.appendChild(ui.toggleRow({ label: 'Chunk grid', get: () => S.chunkGrid, set: v => set('chunkGrid', v) }));
        };
        Y.define({
            id: 'worldmap', name: 'World Map', icon: 'map', cat: 'utility', page: 'worldmap', desc: 'A map of where you have been, with waypoints.', defaultOn: true,
            keys: { open: kb('mapKey', 'Open the map'), waypoint: kb('waypointKey', 'New waypoint') },
            extraRows: rows,
            disable() { MapUI.close(false); Dialog.close(); Beacons.start(); try { World3D.visibility(); } catch (e) {} },
            enable() { Beacons.start(); try { World3D.visibility(); } catch (e) {} }
        });
        Y.menu.addPage({
            id: 'worldmap', label: 'World Map', icon: 'map', color: '#7ee07e', group: 'mods', order: 6,
            render(el, ui) {
                const a = ui.section('');
                rows(a.rows, ui); el.appendChild(a);
                const k = ui.section('Keys');
                for (const [id, l, act] of [['mapKey', 'Open the map', 'open'], ['waypointKey', 'New waypoint', 'waypoint']]) k.rows.appendChild(ui.keyRow({ label: l, full: 'worldmap.' + act, get: () => toId(S[id]), set: v => { S[id] = toCode(v); saveSettings(); } }));
                el.appendChild(k);
            }
        });
        Y.cmd.add('waypoint', args => {
            const p = Bridge.player; if (!p) return;
            const name = args.join(' ').trim() || 'Waypoint ' + (Waypoints.list.length + 1);
            Waypoints.add({ name, x: Math.floor(p.pos.x), y: Math.floor(p.pos.y), z: Math.floor(p.pos.z), color: COLORS[(Waypoints.list.length * 5) % COLORS.length], visible: true });
            Y.chat.local('\\green\\Waypoint "' + name + '" added at ' + Math.floor(p.pos.x) + ' ' + Math.floor(p.pos.y) + ' ' + Math.floor(p.pos.z));
        }, 'waypoint [name] - save this spot');
    })();
    const boot = () => { injectCSS(); heartbeat(); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();

    // debug
    window.__BLOXMAP__ = {
        version: VERSION, settings: S, store: Store, scanner: Scanner, waypoints: Waypoints, beacons: Beacons, three: Three, world3d: World3D, assets: Assets, bridge: Bridge, colors: Colors,
        status() {
            const s = {
                version: VERSION, inWorld: Bridge.inWorld(), world: Store.world, blockAccess: Scanner.accessName, accessProbe: Scanner.probe,
                waypoints3D: Three.state === 'ready' ? (World3D.active ? 'in-world' : 'no scene') : Three.state + ' ' + Three.errors.join('; '),
                chunksScanned: Scanner.scanned, avgScanMs: Scanner.scanned ? +(Scanner.msTotal / Scanner.scanned).toFixed(3) : null,
                queue: Scanner.queue.size, regionsInMemory: Store.regions.size, regionsKnown: Store.known.size,
                waypoints: Waypoints.list.length, textures: { state: Assets.state, frames: Assets.frames && Object.keys(Assets.frames).length, models: !!Assets.models, atlas: !!Assets.px, errors: Assets.errors }
            };
            console.table ? console.log(s) : null; return s;
        },
        open: () => MapUI.show()
    };
    LOG(`v${VERSION} loaded`);
})();
