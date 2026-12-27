/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// Shulker box and backpack preview, drawn with the game's own item icons
(function () {
    'use strict';
    if (window.__SHULKER_TIP__) return;
    try { performance.setResourceTimingBufferSize(5000); } catch (e) {}

    // config
    const CFG = {
        key: 'ShiftLeft',      // KeyboardEvent.code, 'ShiftRight' for right shift
        scale: 2,              // icon scale (2 -> 32px icons)
        showTotals: true,      // summed totals list under the grid
        maxTotals: 8,
        cubeBlocks: true,      // draw full blocks as 3D cubes (like the inventory)
        backpacks: true
    };
    const VERSION = '1.3.0';
    const enabled = () => { const Y = window.__YETI__; return !Y || !Y.mods.get('shulker') || Y.mods.isOn('shulker'); };
    try { Object.assign(CFG, JSON.parse(localStorage.getItem('yeti.shulker') || '{}')); } catch (e) { /* defaults */ }
    const saveCfg = () => { try { localStorage.setItem('yeti.shulker', JSON.stringify(CFG)); } catch (e) {} };
    const SLOT = 18;           // px per slot at scale 1 (16px icon + padding)
    const LOG = (...a) => console.log('%c[ShulkerTip]', 'color:#b48cff;font-weight:bold', ...a);

    // helpers
    const titleCase = s => String(s).replace(/^minecraft:/, '').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
    const stripCodes = s => String(s).replace(/§./g, '').replace(/\\[a-z_]+\\/gi, '').trim();
    const isMapLike = v => !!v && typeof v === 'object' && typeof v.get === 'function' && typeof v.entries === 'function' && typeof v.size === 'number';
    const bareName = s => String(s).replace(/^minecraft:/, '').replace(/^(block|item|blocks|items)\//, '');

    function isStack(v) {
        if (!v || typeof v !== 'object' || Array.isArray(v)) return false;
        let it; try { it = v.item; } catch (e) { return false; }
        if (!it || typeof it !== 'object' || typeof it.name !== 'string') return false;
        return typeof v.stackSize === 'number' || typeof v.getTextureName === 'function' || typeof v.getMaxDamage === 'function';
    }
    function stackId(st) { try { return bareName(st.item.name); } catch (e) { return ''; } }
    const isBackpack = st => { try { return typeof st.item.getBackpackSlots === 'function' || /(^|_)backpack$/.test(stackId(st)); } catch (e) { return false; } };
    const hasPreview = st => /shulker_box$/.test(stackId(st)) || (CFG.backpacks && isBackpack(st));
    function stackName(st) {
        try { const d = st.data; const n = d && d.display && d.display.Name; if (typeof n === 'string' && n) return stripCodes(n); } catch (e) {}
        try { const n = st.getDisplayName && st.getDisplayName(); if (typeof n === 'string' && n) return stripCodes(n); } catch (e) {}
        try { const d = st.item.displayName; if (d && !/_/.test(d)) return stripCodes(d); } catch (e) {}
        const def = Assets.itemDef(stackId(st));
        return def && def.displayName ? def.displayName : titleCase(stackId(st));
    }
    function typing() {
        const a = document.activeElement;
        return !!(a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.isContentEditable));
    }

    // import() an already-loaded game module (same URL -> same instance, nothing re-runs).
    // Falls back to a page-level <script type="module"> if import() isn't allowed here.
    const _imports = new Map();
    function importModule(abs) {
        if (_imports.has(abs)) return _imports.get(abs);
        const p = (async () => {
            try { return await import(abs); } catch (e) { /* try the page route */ }
            return await new Promise((res, rej) => {
                const id = 'st' + Math.random().toString(36).slice(2);
                const sc = document.createElement('script');
                sc.type = 'module';
                sc.textContent = `import * as ns from ${JSON.stringify(abs)};(window.__SHULKER_TIP_NS__=window.__SHULKER_TIP_NS__||{})[${JSON.stringify(id)}]=ns;window.dispatchEvent(new Event(${JSON.stringify(id)}));`;
                const done = () => { clearTimeout(t); const ns = (window.__SHULKER_TIP_NS__ || {})[id]; ns ? res(ns) : rej(new Error('module import failed')); };
                const t = setTimeout(done, 8072);
                window.addEventListener(id, done, { once: true });
                (document.head || document.documentElement).appendChild(sc);
                sc.remove();
            });
        })();
        _imports.set(abs, p);
        return p;
    }

    // assets
    // Everything the game uses to draw item icons, loaded lazily on first use.
    const Assets = {
        state: 'idle', urls: {}, frames: null, atlasW: 1024, atlas: null,
        itemsById: null, itemsByName: null, models: null, waiters: [], errors: [],

        ensure(cb) {
            if (this.state === 'ready') return true;
            if (cb) this.waiters.push(cb);
            if (this.state === 'loading') return false;
            this.state = 'loading';
            this.load().catch(e => this.errors.push(String(e))).finally(() => {
                this.state = 'ready';
                Icons.clear();
                const w = this.waiters; this.waiters = [];
                for (const f of w) { try { f(); } catch (e) {} }
            });
            return false;
        },

        async findUrls() {
            const u = this.urls;
            const scan = s => {
                if (!s) return;
                s = String(s);
                let m;
                for (const k of ['spritesheet', 'gamedata', 'blockmodels', 'GuiItemStack', 'GuiHud']) {
                    if (!u[k] && (m = s.match(new RegExp('(?:assets/|\\./)(' + k + '-[\\w-]+\\.js)')))) u[k] = '/assets/' + m[1];
                }
                if (!u.atlas && (m = s.match(/textures\/spritesheet(?:\.[\w-]+)?\.png/))) u.atlas = '/' + m[0];
            };
            try { for (const e of performance.getEntriesByType('resource')) scan(e.name); } catch (e) {}
            for (const el of document.querySelectorAll('script[src],link[href]')) scan(el.src || el.href);
            for (const el of document.querySelectorAll('[style*="spritesheet"]')) scan(el.getAttribute('style'));
            u.index = u.index || [...document.querySelectorAll('script[type="module"][src]')].map(x => x.src).find(x => /\/assets\/index-[\w-]+\.js/.test(x)) || null;
            if (u.index && (!u.spritesheet || !u.gamedata || !u.blockmodels || !u.atlas || !u.GuiItemStack || !u.GuiHud)) {
                // The main bundle lists its chunks; it's already in the browser cache.
                try { scan(await (await fetch(u.index)).text()); } catch (e) { this.errors.push('index fetch: ' + e); }
            }
            return u;
        },

        async importOrText(url) {
            if (!url) return { mod: null, text: null };
            const abs = new URL(url, location.origin).href;
            const mod = await importModule(abs).catch(e => { this.errors.push('import ' + url + ': ' + e.message); return null; });
            if (mod) return { mod, text: null };
            try { return { mod: null, text: await (await fetch(abs)).text() }; } catch (e) { this.errors.push('fetch ' + url + ': ' + e.message); }
            return { mod: null, text: null };
        },

        jsonFromText(text, startsWith) {
            // pulls the first JSON.parse(`...`) payload that starts with `startsWith`
            if (!text) return null;
            const re = /JSON\.parse\(`/g; let m;
            while ((m = re.exec(text))) {
                const s = m.index + m[0].length;
                if (text[s] !== startsWith) continue;
                const e = text.indexOf('`)', s);
                if (e < 0) return null;
                const raw = text.slice(s, e);
                try { return JSON.parse(raw); } catch (er) { /* try cooked */ }
                try { return JSON.parse(raw.replace(/\\\\/g, '\\').replace(/\\`/g, '`')); } catch (er) { return null; }
            }
            return null;
        },

        async load() {
            const u = await this.findUrls();
            const [ss, gd, bm] = await Promise.all([this.importOrText(u.spritesheet), this.importOrText(u.gamedata), this.importOrText(u.blockmodels)]);

            // sprite frames, { "name.png": { frame: {x,y,w,h} } }, atlas size in meta
            for (const v of Object.values(ss.mod || {})) {
                if (v && typeof v === 'object' && v.frames && typeof v.frames === 'object') {
                    this.frames = v.frames; this.atlasW = (v.meta && v.meta.size && v.meta.size.w) || 1024; break;
                }
            }
            if (!this.frames && ss.text) { const f = this.jsonFromText(ss.text, '{'); if (f) this.frames = f; }

            // item table, [{ id, name, displayName, stackSize, maxDurability }]
            let items = null;
            for (const v of Object.values(gd.mod || {})) {
                if (Array.isArray(v) && v.length > 100 && v[0] && 'id' in v[0] && 'stackSize' in v[0] && !('hardness' in v[0])) { items = v; break; }
            }
            if (!items && gd.text) items = this.jsonFromText(gd.text, '[');
            if (Array.isArray(items)) {
                this.itemsById = new Map(); this.itemsByName = new Map();
                for (const it of items) { if (it && it.name) { this.itemsById.set(it.id, it); this.itemsByName.set(it.name, it); } }
            }

            // block models, { stone: {parent:'cube_all', textures:{all:'stone'}}, ... }
            for (const v of Object.values(bm.mod || {})) {
                if (v && typeof v === 'object' && v.cube_all && v.cube) { this.models = v; break; }
            }

            // atlas image (hashed per release, e.g. /textures/spritesheet.237112773bbe.png)
            const tryImg = src => new Promise(res => {
                if (!src) return res(null);
                const img = new Image();
                const t = setTimeout(() => res(null), 10512);
                img.onload = () => { clearTimeout(t); res(img.naturalWidth > 16 ? img : null); };
                img.onerror = () => { clearTimeout(t); res(null); };
                img.src = src;
            });
            this.atlas = await tryImg(u.atlas) || await tryImg('/textures/spritesheet.png');
            if (!this.atlas) this.errors.push('atlas image not found');
            LOG('assets', { frames: this.frames ? Object.keys(this.frames).length : 0, items: this.itemsById ? this.itemsById.size : 0, models: !!this.models, atlas: this.atlas ? this.atlas.src : null, errors: this.errors });
        },

        frame(tex) {
            if (!this.frames || !tex) return null;
            const f = this.frames[tex + '.png'] || this.frames[tex];
            return f ? (f.frame || f) : null;
        },
        itemDef(idOrName) {
            if (idOrName == null) return null;
            if (typeof idOrName === 'number') return this.itemsById ? this.itemsById.get(idOrName) || null : null;
            return this.itemsByName ? this.itemsByName.get(bareName(idOrName)) || null : null;
        }
    };

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    // icons
    const TINT_GREEN = '#7cbd6b';
    const needsTint = t => /^(grass_block_top|grass|short_grass|tall_grass_(top|bottom)|fern|large_fern_(top|bottom)|vine|lily_pad|sugar_cane)$/.test(t) ||
        (/_leaves$/.test(t) && !/(cherry|azalea|pale_oak|autumn)/.test(t));

    const Icons = {
        tex: new Map(), icons: new Map(),
        clear() { this.tex.clear(); this.icons.clear(); },

        // 16x16 canvas of one atlas sprite (tinted where the game tints it), or null.
        texture(name) {
            if (!name) return null;
            if (this.tex.has(name)) return this.tex.get(name);
            let out = null;
            const f = Assets.atlas && Assets.frame(name);
            if (f) {
                const k = Assets.atlas.naturalWidth / (Assets.atlasW || Assets.atlas.naturalWidth);
                const w = f.w || 16, h = f.h || 16;
                out = document.createElement('canvas'); out.width = 16; out.height = 16;
                const c = out.getContext('2d'); c.imageSmoothingEnabled = false;
                // animated textures are vertical strips: draw only the first frame
                const sh = Math.min(h, w);
                c.drawImage(Assets.atlas, f.x * k, f.y * k, w * k, sh * k, 0, 0, 16, 16);
                if (needsTint(name)) {
                    c.globalCompositeOperation = 'multiply'; c.fillStyle = TINT_GREEN; c.fillRect(0, 0, 16, 16);
                    c.globalCompositeOperation = 'destination-in'; c.drawImage(Assets.atlas, f.x * k, f.y * k, w * k, sh * k, 0, 0, 16, 16);
                    c.globalCompositeOperation = 'source-over';
                }
            }
            this.tex.set(name, out);
            return out;
        },

        // Resolve a block model to { up, left, right } textures if it's a full cube.
        cubeFaces(name) {
            const models = Assets.models;
            if (!CFG.cubeBlocks || !models || !models[name]) return null;
            const chain = []; let m = models[name], guard = 0;
            while (m && guard++ < 16) { chain.push(m); m = m.parent ? models[bareName(m.parent)] : null; }
            const tex = {};
            for (let i = chain.length - 1; i >= 0; i--) Object.assign(tex, chain[i].textures || {});
            const owner = chain.find(x => Array.isArray(x.elements));
            const els = owner && owner.elements;
            if (!els || !els.length) return null;
            const full = e => e && e.from && e.to && e.from.every(v => v === 0) && e.to.every(v => v === 16);
            if (!els.every(full)) return null;
            const ref = v => { let n = 0; while (typeof v === 'string' && v[0] === '#' && n++ < 10) v = tex[v.slice(1)]; return typeof v === 'string' && v[0] !== '#' ? bareName(v) : null; };
            const faces = els[0].faces || {};
            const fx = k => faces[k] && ref(faces[k].texture);
            const up = fx('up'), left = fx('north') || fx('south'), right = fx('east') || fx('west');
            return up && left && right ? { up, left, right } : null;
        },

        flatTexture(name) {
            if (Assets.frame(name)) return name;
            const models = Assets.models;
            if (models && models[name]) {
                const t = {}; let m = models[name], g = 0;
                const chain = []; while (m && g++ < 16) { chain.push(m); m = m.parent ? models[bareName(m.parent)] : null; }
                for (let i = chain.length - 1; i >= 0; i--) Object.assign(t, chain[i].textures || {});
                for (const k of ['layer0', 'all', 'side', 'texture', 'front', 'top', 'cross', 'plant', 'particle']) {
                    let v = t[k], n = 0; while (typeof v === 'string' && v[0] === '#' && n++ < 10) v = t[v.slice(1)];
                    if (typeof v === 'string' && v[0] !== '#' && Assets.frame(bareName(v))) return bareName(v);
                }
            }
            for (const s of ['_side', '_front', '_top', '_item']) if (Assets.frame(name + s)) return name + s;
            return null;
        },

        // Cached icon canvas for an item name at `px` device pixels, or null.
        get(name, px) {
            if (!Assets.atlas || !name) return null;
            const key = name + '@' + px;
            if (this.icons.has(key)) return this.icons.get(key);
            let out = null;
            const cube = this.cubeFaces(name);
            if (cube) out = this.drawCube(cube, px);
            if (!out) {
                const flat = this.flatTexture(name);
                const t = flat && this.texture(flat);
                if (t) {
                    out = document.createElement('canvas'); out.width = px; out.height = px;
                    const c = out.getContext('2d'); c.imageSmoothingEnabled = false;
                    c.drawImage(t, 0, 0, px, px);
                }
            }
            this.icons.set(key, out);
            return out;
        },

        drawCube(f, px) {
            const top = this.texture(f.up), left = this.texture(f.left), right = this.texture(f.right);
            if (!top || !left || !right) return null;
            const out = document.createElement('canvas'); out.width = px; out.height = px;
            const c = out.getContext('2d'); c.imageSmoothingEnabled = false;
            // isometric cube like the inventory: top rhombus + two shaded sides
            const half = px * 0.445, q = half * 0.5, h = half * 1.13;
            const cx = px / 2, y0 = (px - (2 * q + h)) / 2;
            const T = [cx, y0], R = [cx + half, y0 + q], B = [cx, y0 + 2 * q], L = [cx - half, y0 + q];
            const face = (img, o, ax, ay, shade) => {
                c.setTransform(ax[0] / 16, ax[1] / 16, ay[0] / 16, ay[1] / 16, o[0], o[1]);
                c.drawImage(img, 0, 0, 16.3, 16.3);
                if (shade) { c.fillStyle = `rgba(0,0,0,${shade})`; c.fillRect(0, 0, 16.3, 16.3); }
            };
            face(left, L, [B[0] - L[0], B[1] - L[1]], [0, h], 0.22);
            face(right, B, [R[0] - B[0], R[1] - B[1]], [0, h], 0.42);
            face(top, T, [R[0] - T[0], R[1] - T[1]], [L[0] - T[0], L[1] - T[1]], 0);
            c.setTransform(1, 0, 0, 1, 0, 0);
            return out;
        }
    };


    // game icons
    // Uses the game's own icon pipeline (what <GuiItemStack> does in every inventory slot):
    //   describe(stack) -> { kind: 'canvas' | 'image' | 'atlas', backgroundImage, ... }
    //   draw(ctx, 0, 0, stack, size, false) for 'canvas' (3D blocks)
    //   allItems() -> an ItemStack for every registered item, mod items included.
    const GameIcons = {
        state: 'idle', ItemStack: null, describe: null, draw: null, allItems: null,
        byName: null, byId: null, listAt: 0, errors: [],

        importMap(src) {
            // { localName: exportName } for the chunk's import from ./index-*.js
            const m = src && src.match(/import\{([^}]*)\}from"\.\/index-[\w-]+\.js"/);
            const map = {};
            if (!m) return map;
            for (const part of m[1].split(',')) {
                const [exp, , loc] = part.trim().split(/\s+/);
                if (exp) map[loc || exp] = exp;
            }
            return map;
        },

        async load() {
            if (this.state !== 'idle') return;
            this.state = 'loading';
            try {
                const u = await Assets.findUrls();
                if (!u.index || !u.GuiItemStack) throw new Error('game chunks not found');
                const get = async url => (await fetch(new URL(url, location.origin).href)).text();
                const [gis, hud] = await Promise.all([get(u.GuiItemStack), u.GuiHud ? get(u.GuiHud).catch(() => '') : '']);
                const gmap = this.importMap(gis), hmap = this.importMap(hud);
                const pick = (src, re) => { const m = src && src.match(re); return m ? m[1] : null; };
                const names = {
                    ItemStack: gmap[pick(gis, /new ([\w$]+)\([\w$]+\.item\)/)],
                    describe: gmap[pick(gis, /\(\)=>([\w$]+)\([\w$]+\),\[[\w$]+,/)],
                    draw: gmap[pick(gis, /([\w$]+)\([\w$]+,0,0,[\w$]+,[\w$]+,!1\)/)],
                    allItems: hmap[pick(hud, /modContentRevision;let [\w$]+=([\w$]+)\(\)/)]
                };
                this.exportNames = names;
                const ns = await importModule(new URL(u.index, location.origin).href);
                for (const k of Object.keys(names)) { const v = names[k] && ns[names[k]]; if (typeof v === 'function') this[k] = v; }
                if (!this.describe || !this.draw) throw new Error('renderer not found ' + JSON.stringify(names));
                this.state = 'ready';
            } catch (e) {
                this.errors.push(String(e && e.message || e));
                this.state = 'failed';
            }
            LOG('game renderer:', this.state, this.exportNames || '', this.errors.length ? this.errors : '');
        },

        index(force) {
            if (!this.allItems) return;
            const now = performance.now();
            if (this.byName && !force) return;
            if (force && now - this.listAt < 3000) return;
            this.listAt = now;
            let list; try { list = this.allItems(); } catch (e) { this.errors.push('allItems: ' + e.message); return; }
            if (!Array.isArray(list)) return;
            this.byName = new Map(); this.byId = new Map();
            for (const st of list) {
                if (!isStack(st)) continue;
                const n = st.item.name;
                if (!this.byName.has(n)) this.byName.set(n, st);
                const b = bareName(n); if (!this.byName.has(b)) this.byName.set(b, st);
                if (typeof st.item.id === 'number' && !this.byId.has(st.item.id)) this.byId.set(st.item.id, st);
            }
        },

        // A real ItemStack for a parsed content entry, or null.
        stackFor(entry) {
            if (this.state !== 'ready') return null;
            this.index(false);
            const find = () => (entry.rawId != null && typeof entry.rawId === 'number' && this.byId && this.byId.get(entry.rawId)) ||
                (this.byName && (this.byName.get(entry.fullId) || this.byName.get(entry.id)));
            let base = find();
            if (!base) { this.index(true); base = find(); }   // mods registered since last look
            let st = null;
            if (base) {
                try { st = typeof base.clone === 'function' ? base.clone() : null; } catch (e) { st = null; }
                if (!st && this.ItemStack) { try { st = new this.ItemStack(base.item); } catch (e) { st = null; } }
            }
            if (!st) return null;
            try { st.stackSize = 1; } catch (e) {}   // counts are drawn by the tooltip
            if (entry.damage) { try { st.itemDamage = entry.damage; } catch (e) {} }
            if (entry.tag && typeof entry.tag === 'object') { try { st.data = entry.tag; } catch (e) {} }
            return st;
        },

        // DOM element showing this stack's icon exactly like an inventory slot, or null.
        element(st, cssPx) {
            let T; try { T = this.describe(st); } catch (e) { return null; }
            if (!T) return null;
            if (T.kind === 'canvas') {
                const dpr = Math.max(1, window.devicePixelRatio || 1), px = Math.round(cssPx * dpr);
                const cv = document.createElement('canvas'); cv.width = px; cv.height = px;
                const c = cv.getContext('2d'); if (!c) return null;
                c.imageSmoothingEnabled = false;
                try { this.draw(c, 0, 0, st, px, false); } catch (e) { return null; }
                return cv;
            }
            if ((T.kind === 'image' || T.kind === 'atlas') && T.backgroundImage) {
                const d = document.createElement('div');
                Object.assign(d.style, {
                    backgroundImage: T.backgroundImage, backgroundRepeat: 'no-repeat', imageRendering: 'pixelated',
                    backgroundSize: T.kind === 'image' ? '100% 100%' : (T.backgroundSize || '100% 100%'),
                    backgroundPosition: T.kind === 'atlas' ? (T.backgroundPosition || '') : ''
                });
                return d;
            }
            return null;
        }
    };

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    // nbt reader
    function unwrap(v) {
        for (let i = 0; i < 4 && v && typeof v === 'object' && !Array.isArray(v) && !isMapLike(v); i++) {
            let keys; try { keys = Object.keys(v); } catch (e) { break; }
            if (keys.includes('tagMap')) { v = v.tagMap; continue; }
            if (keys.includes('tagList')) { v = v.tagList; continue; }
            if (keys.length <= 3 && keys.includes('value') && keys.includes('type')) { v = v.value; continue; }
            if (keys.length <= 3 && keys.includes('data') && v.data != null && !keys.includes('id')) { v = v.data; continue; }
            break;
        }
        if (typeof v === 'string' && v.length < 200000 && /^\s*[{[]/.test(v)) { try { return JSON.parse(v); } catch (e) { /* not JSON */ } }
        return v;
    }
    function nget(obj, key) {
        obj = unwrap(obj);
        if (!obj || typeof obj !== 'object') return undefined;
        const m = isMapLike(obj);
        let v = m ? obj.get(key) : obj[key];
        if (v === undefined) {
            const lk = key.toLowerCase();
            const keys = m ? [...obj.keys()] : Object.keys(obj);
            const k = keys.find(x => typeof x === 'string' && x.toLowerCase() === lk);
            if (k !== undefined) v = m ? obj.get(k) : obj[k];
        }
        return v === undefined ? undefined : unwrap(v);
    }
    function nlist(v) {
        v = unwrap(v);
        if (Array.isArray(v)) return v;
        if (isMapLike(v)) return [...v.values()];
        return null;
    }
    function num(v) {
        v = unwrap(v);
        if (typeof v === 'bigint') return Number(v);
        if (Array.isArray(v) && v.length === 2 && typeof v[0] === 'number') return v[1];
        if (typeof v === 'number') return v;
        return v != null && v !== '' && !isNaN(+v) ? +v : undefined;
    }
    const ITEMS_KEY = /^(items|contents|inventory|slots|stacks)$/i;
    function findItems(root, depth, seen) {
        root = unwrap(root);
        if (!root || typeof root !== 'object' || depth > 6 || seen.n++ > 600) return null;
        if (seen.set.has(root)) return null;
        seen.set.add(root);
        if (Array.isArray(root)) {
            for (const e of root) { const r = findItems(e, depth + 1, seen); if (r) return r; }
            return null;
        }
        let entries;
        try { entries = isMapLike(root) ? [...root.entries()] : Object.entries(root); } catch (e) { return null; }
        // prefer BlockEntityTag.Items, then any items-like list
        for (const [k, v] of entries) {
            if (typeof k === 'string' && ITEMS_KEY.test(k)) { const l = nlist(v); if (l && (l.length === 0 || l.some(x => x && typeof x === 'object'))) return l; }
        }
        for (const [k, v] of entries) {
            if (depth === 0 && (k === 'item' || k === 'constructor')) continue;
            if (v && (typeof v === 'object' || typeof v === 'string') && !(typeof Node !== 'undefined' && v instanceof Node) && !ArrayBuffer.isView(v)) {
                const r = findItems(v, depth + 1, seen);
                if (r) return r;
            }
        }
        return null;
    }
    function stackRoots(st) {
        const roots = [];
        try { if (st.data != null) roots.push(st.data); } catch (e) {}
        for (const m of ['getTagCompound', 'getTag', 'getNbt', 'getNBT']) {
            try { if (typeof st[m] === 'function') { const t = st[m](); if (t && typeof t === 'object') roots.push(t); } } catch (e) {}
        }
        roots.push(st);
        return roots;
    }
    function parseEntry(e, idx) {
        if (!e) return null;
        if (isStack(e)) {
            const n = stackId(e);
            return { slot: idx, id: n, fullId: e.item.name, rawId: e.item.id, name: stackName(e), count: e.stackSize || 1, damage: e.itemDamage || 0, stack: e };
        }
        const raw = unwrap(e);
        if (!raw || typeof raw !== 'object') return null;
        for (const k of ['stack', 'itemStack']) {
            let inner; try { inner = raw[k]; } catch (er) { continue; }
            if (isStack(inner)) { const p = parseEntry(inner, idx); const s = num(nget(raw, 'Slot')); if (p && typeof s === 'number') p.slot = s; return p; }
        }
        if (raw.present === false) return null;
        let id = nget(raw, 'id');
        if (id == null) id = nget(raw, 'item');
        if (id == null) id = nget(raw, 'name');
        if (id && typeof id === 'object') id = id.name ?? id.id;
        if (id == null || id === '') return null;
        let def = Assets.itemDef(typeof id === 'number' ? id : String(id));
        if (!def && typeof id === 'string' && /^\d+$/.test(id)) def = Assets.itemDef(+id);
        const name = def ? def.name : (typeof id === 'number' || /^\d+$/.test(id) ? '#' + id : bareName(id));
        if (!name || name === 'air') return null;
        const count = num(nget(raw, 'Count')) ?? num(nget(raw, 'stackSize')) ?? num(nget(raw, 'amount')) ?? 1;
        if (count <= 0) return null;
        const s = num(nget(raw, 'Slot'));
        let custom;
        try {
            const tag = nget(raw, 'tag') ?? nget(raw, 'data');
            const n = nget(nget(tag, 'display'), 'Name');
            if (typeof n === 'string') custom = stripCodes(n.replace(/^\{.*"text"\s*:\s*"(.*?)".*\}$/, '$1'));
        } catch (er) {}
        const damage = num(nget(raw, 'Damage')) ?? num(nget(raw, 'durability')) ?? 0;
        let tag = nget(raw, 'tag'); if (tag == null) tag = nget(raw, 'data');
        const rawId = typeof id === 'number' ? id : (/^\d+$/.test(id) ? +id : null);
        return { slot: typeof s === 'number' ? s : idx, id: name, fullId: typeof id === 'string' ? id : name, rawId,
            name: custom || (def && def.displayName) || null, count, damage, tag: tag && typeof tag === 'object' ? tag : null };
    }
    // A backpack keeps its items as one long piece of text, with a null for every empty slot
    function backpackList(st) {
        let v; try { v = st.data && st.data.BackpackItems; } catch (e) { return null; }
        if (typeof v === 'string') { try { v = JSON.parse(v); } catch (e) { return null; } }
        return Array.isArray(v) ? v : null;
    }
    function readContents(st) {
        let list = null;
        if (isBackpack(st)) list = backpackList(st);
        else for (const r of stackRoots(st)) { list = findItems(r, 0, { n: 0, set: new WeakSet() }); if (list) break; }
        if (!list) return [];
        const out = [];
        list.forEach((e, i) => { const p = parseEntry(e, i); if (p) out.push(p); });
        return out;
    }

    // tooltip
    const css = `
#shulker-tip{position:fixed;z-index:2147483646;pointer-events:none;display:none;
 padding:6px 7px 7px;background:rgba(16,1,16,.94);border:2px solid #25015b;
 box-shadow:inset 0 0 0 1px #5000a8,0 4px 14px rgba(0,0,0,.55);border-radius:3px;
 font-size:14px;line-height:1.25;color:#fff;text-shadow:2px 2px 0 #3f3f3f}
#shulker-tip .t{margin:0 1px 5px;white-space:nowrap}
#shulker-tip .e{color:#aaa;margin:2px 1px}
#shulker-tip .g{display:grid;grid-template-columns:repeat(9,var(--sl));grid-auto-rows:var(--sl)}
#shulker-tip .s{position:relative;margin:calc(var(--u)*.5);background:rgba(139,139,139,.55);
 box-shadow:inset var(--u) var(--u) 0 rgba(55,55,55,.6)}
#shulker-tip .s>.i{position:absolute;inset:calc(var(--u)*.5);image-rendering:pixelated}
#shulker-tip .s>.i>*{width:100%;height:100%;display:block;image-rendering:pixelated}
#shulker-tip .s>.c{position:absolute;right:calc(var(--u)*-.5);bottom:calc(var(--u)*-1.5);font-size:calc(var(--u)*8);line-height:1;z-index:1}
#shulker-tip .s>.d{position:absolute;left:calc(var(--u)*1.5);right:calc(var(--u)*1.5);bottom:calc(var(--u)*1.5);height:calc(var(--u)*2);background:#000}
#shulker-tip .s>.d>i{display:block;height:50%}
#shulker-tip .s>.f{position:absolute;inset:calc(var(--u)*1.5);background:rgba(80,0,168,.55);display:flex;align-items:center;justify-content:center;font-size:calc(var(--u)*8)}
#shulker-tip ul{list-style:none;margin:6px 1px 0;padding:0;color:#ddd;font-size:13px}
#shulker-tip li{white-space:nowrap}
#shulker-tip li b{color:#ffd166;font-weight:normal}`;
    let tip, tipTitle, tipGrid, tipEmpty, tipList, fontFamily = 'sans-serif';
    function buildTip() {
        if (tip) return;
        const style = document.createElement('style'); style.textContent = css;
        (document.head || document.documentElement).appendChild(style);
        tip = document.createElement('div'); tip.id = 'shulker-tip';
        tipTitle = document.createElement('div'); tipTitle.className = 't';
        tipEmpty = document.createElement('div'); tipEmpty.className = 'e'; tipEmpty.textContent = 'Empty';
        tipGrid = document.createElement('div'); tipGrid.className = 'g';
        tipList = document.createElement('ul');
        tip.append(tipTitle, tipEmpty, tipGrid, tipList);
        document.body.appendChild(tip);
        try { fontFamily = getComputedStyle(document.body).fontFamily || fontFamily; } catch (e) {}
        tip.style.fontFamily = fontFamily;
    }

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    // icon element for one content entry: game renderer -> own atlas renderer -> letter
    function iconElement(it, cssPx) {
        const st = it.stack || GameIcons.stackFor(it);
        if (st && GameIcons.state === 'ready') {
            if (!it.name) { try { it.name = stackName(st); } catch (e) {} }
            const el = GameIcons.element(st, cssPx);
            if (el) return el;
        }
        const dpr = Math.max(1, window.devicePixelRatio || 1), px = Math.round(cssPx * dpr);
        const src = Icons.get(it.id, px);
        if (src) {
            const cv = document.createElement('canvas'); cv.width = px; cv.height = px;
            const c = cv.getContext('2d'); c.imageSmoothingEnabled = false; c.drawImage(src, 0, 0);
            return cv;
        }
        return null;
    }

    function buildGrid(items) {
        const maxSlot = items.reduce((m, it) => Math.max(m, it.slot), 26);
        const rows = Math.max(3, Math.ceil((maxSlot + 1) / 9));
        // the biggest backpack has 15 rows, so the icons shrink when it wouldn't fit on the screen
        const room = innerHeight - 60 - (CFG.showTotals ? Math.min(CFG.maxTotals + 1, new Set(items.map(it => it.name || it.id)).size) * 17 : 0);
        const s = Math.max(0.75, Math.min(CFG.scale, Math.floor(room / (rows * SLOT) * 4) / 4));
        tipGrid.style.setProperty('--u', s + 'px');
        tipGrid.style.setProperty('--sl', SLOT * s + 'px');
        tipGrid.textContent = '';
        const bySlot = new Map(items.map(it => [it.slot, it]));
        for (let i = 0; i < rows * 9; i++) {
            const cell = document.createElement('div'); cell.className = 's';
            const it = bySlot.get(i);
            if (it) {
                const el = iconElement(it, 16 * s);
                if (el) { const w = document.createElement('div'); w.className = 'i'; w.appendChild(el); cell.appendChild(w); }
                else { const f = document.createElement('div'); f.className = 'f'; f.textContent = (it.name || it.id).replace(/[^a-z0-9#]/gi, '').charAt(0).toUpperCase() || '?'; cell.appendChild(f); }
                const def = Assets.itemDef(it.id);
                let max = def && def.maxDurability;
                if (!max && it.stack) { try { max = it.stack.getMaxDamage(); } catch (e) {} }
                if (it.damage > 0 && max > 0) {
                    const pct = Math.max(0, Math.min(1, (max - it.damage) / max));
                    const d = document.createElement('div'); d.className = 'd';
                    const b = document.createElement('i'); b.style.width = (pct * 100).toFixed(0) + '%'; b.style.background = `hsl(${Math.round(pct * 120)},100%,50%)`;
                    d.appendChild(b); cell.appendChild(d);
                }
                if (it.count > 1) { const c = document.createElement('span'); c.className = 'c'; c.textContent = it.count; cell.appendChild(c); }
                cell.title = it.name || '';
            }
            tipGrid.appendChild(cell);
        }
    }

    function totals(items) {
        const m = new Map();
        for (const it of items) { const k = it.name || titleCase(it.id); m.set(k, (m.get(k) || 0) + it.count); }
        return [...m.entries()].sort((a, b) => b[1] - a[1]);
    }

    let current = null; // { stack, sig }
    const sigOf = st => { try { return st.data; } catch (e) { return null; } };

    function render(st) {
        buildTip();
        const rerender = () => { if (current) render(current.stack); };
        if (Assets.state !== 'ready') Assets.ensure(rerender);
        if (GameIcons.state === 'idle') GameIcons.load().then(rerender);
        const items = readContents(st);
        tipTitle.textContent = stackName(st);
        tipEmpty.style.display = items.length ? 'none' : '';
        tipGrid.style.display = items.length ? '' : 'none';
        tipList.textContent = '';
        if (items.length) {
            buildGrid(items);
            if (CFG.showTotals) {
                const t = totals(items);
                for (const [name, n] of t.slice(0, CFG.maxTotals)) {
                    const li = document.createElement('li');
                    const b = document.createElement('b'); b.textContent = n + '× ';
                    li.append(b, document.createTextNode(name));
                    tipList.appendChild(li);
                }
                if (t.length > CFG.maxTotals) {
                    const li = document.createElement('li'); li.textContent = `+${t.length - CFG.maxTotals} more`;
                    tipList.appendChild(li);
                }
            }
        }
        current = { stack: st, sig: sigOf(st) };
        place();
    }
    function place() {
        if (!tip) return;
        tip.style.display = 'block';
        const r = tip.getBoundingClientRect(), vw = innerWidth, vh = innerHeight;
        let x = mx + 18, y = my - 14;
        if (x + r.width > vw - 4) x = mx - r.width - 18;
        if (y + r.height > vh - 4) y = vh - r.height - 4;
        tip.style.left = Math.max(4, x) + 'px';
        tip.style.top = Math.max(4, y) + 'px';
    }
    function hide() {
        if (tip && tip.style.display !== 'none') tip.style.display = 'none';
        current = null;
    }

    // WHAT'S UNDER THE CURSOR (React)
    let fiberKey = null;
    function fiberOf(el) {
        if (fiberKey) { const f = el[fiberKey]; if (f) return f; }
        const k = Object.keys(el).find(x => x.startsWith('__reactFiber$') || x.startsWith('__reactInternalInstance$'));
        if (k) { fiberKey = k; return el[k]; }
        return null;
    }
    const EMPTY = 'empty';
    function stackFromProps(p) {
        if (!p || typeof p !== 'object') return null;
        let v;
        try { v = p.stack; } catch (e) { v = undefined; }
        if (isStack(v)) return v;
        try { if (isStack(p.itemStack)) return p.itemStack; } catch (e) {}
        // GuiItemStack-style props: { stack, item, res, fill } with no stack -> empty slot
        if (Object.prototype.hasOwnProperty.call(p, 'stack') && v == null && ('res' in p || 'fill' in p || 'item' in p)) return EMPTY;
        for (const k in p) {
            if (k === 'children' || k === 'style' || k === 'className' || k === 'ref') continue;
            let w; try { w = p[k]; } catch (e) { continue; }
            if (!w || typeof w !== 'object' || Array.isArray(w) || w.$$typeof) continue;
            if (isStack(w)) return w;
            try { if (isStack(w.stack)) return w.stack; } catch (e) {}
            try { if (typeof w.getStack === 'function') { const s = w.getStack(); if (isStack(s)) return s; } } catch (e) {}
        }
        return null;
    }
    function stackFromElement(el) {
        // find the nearest element React knows about, then climb its component chain
        for (let e = el, d = 0; e && e.nodeType === 1 && d < 8; e = e.parentElement, d++) {
            const f = fiberOf(e);
            if (!f) continue;
            for (let fb = f, j = 0; fb && j < 30; fb = fb.return, j++) {
                const s = stackFromProps(fb.memoizedProps);
                if (s === EMPTY) return EMPTY;
                if (s) return s;
            }
            return null;
        }
        return null;
    }

    // fallback for canvas-drawn GUIs: a hovered-slot field on the game object
    const GameHover = {
        game: null, path: null, nextTry: 0,
        findGame() {
            if (this.game) return this.game;
            const root = document.getElementById('react');
            if (!root) return null;
            const key = Object.keys(root).find(k => k.startsWith('__reactContainer'));
            if (!key) return null;
            let found = null, visited = 0;
            const seen = new WeakSet();
            const ok = g => g && typeof g === 'object' && g.world && g.player && g.info;
            (function walk(f, d) {
                if (!f || found || d > 90 || visited > 30000) return;
                visited++;
                for (const src of [f.memoizedProps, f.memoizedState, f.stateNode]) {
                    if (!src || typeof src !== 'object' || seen.has(src)) continue;
                    seen.add(src);
                    let g; try { g = src.game; } catch (e) { continue; }
                    if (ok(g)) { found = g; return; }
                }
                walk(f.child, d + 1); walk(f.sibling, d);
            })(root[key], 0);
            return (this.game = found);
        },
        discover() {
            const g = this.findGame(); if (!g) return;
            const RX = /^(hovered|hover|the|focused|mouse)(slot|stack|item)(under(mouse|cursor))?$|^slotUnder(mouse|cursor)$/i;
            const q = [[g, []]], seen = new WeakSet(); let n = 0;
            while (q.length && n < 6000) {
                const [o, path] = q.shift(); n++;
                if (seen.has(o)) continue; seen.add(o);
                let keys; try { keys = Object.keys(o); } catch (e) { continue; }
                for (const k of keys) if (RX.test(k)) { this.path = path.concat(k); return; }
                if (path.length >= 3) continue;
                for (const k of keys) {
                    let v; try { v = o[k]; } catch (e) { continue; }
                    if (v && typeof v === 'object' && !Array.isArray(v) && !ArrayBuffer.isView(v) &&
                        !isMapLike(v) && !(v instanceof Set) && !(v instanceof Node)) q.push([v, path.concat(k)]);
                }
            }
        },
        stack() {
            if (!this.path) {
                const now = performance.now();
                if (now < this.nextTry) return null;
                this.nextTry = now + 5000;
                this.discover();
                if (!this.path) return null;
            }
            let v = this.game;
            for (const k of this.path) { if (!v) return null; try { v = v[k]; } catch (e) { return null; } }
            if (!v) return null;
            if (isStack(v)) return v;
            try { if (typeof v.getStack === 'function') { const s = v.getStack(); if (isStack(s)) return s; } } catch (e) {}
            for (const k of ['stack', 'itemStack', 'item']) { try { if (isStack(v[k])) return v[k]; } catch (e) {} }
            return null;
        }
    };

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    function hoveredStack() {
        let els;
        try { els = document.elementsFromPoint(mx, my); } catch (e) { els = []; }
        let sawReact = false;
        for (let i = 0; i < els.length && i < 8; i++) {
            const el = els[i];
            if (el === tip || el === document.body || el === document.documentElement) continue;
            const s = stackFromElement(el);
            if (s === EMPTY) return null;
            if (s) return s;
            if (!sawReact && fiberOf(el)) sawReact = true;
        }
        // only if the GUI isn't React DOM (e.g. the 3D canvas has focus)
        return sawReact ? null : GameHover.stack();
    }

    // input
    let held = false, rightHeld = false, mx = -1, my = -1, queued = 0;

    function update() {
        queued = 0;
        if (!held || document.pointerLockElement || typing() || mx < 0) return hide();
        const st = hoveredStack();
        if (!st || !hasPreview(st)) return hide();
        if (!current || current.stack !== st || current.sig !== sigOf(st)) render(st);
        else place();
    }
    function schedule() { if (!queued) queued = requestAnimationFrame(update); }
    function syncShift(e) {
        // keeps state right even if a keyup was missed (alt-tab, focus changes)
        if (!e.shiftKey && (held || rightHeld)) { held = false; rightHeld = false; hide(); }
    }

    window.addEventListener('keydown', e => {
        if (e.code === CFG.key && enabled()) { if (!held) { held = true; schedule(); } }
        else if (e.code === 'ShiftRight' || e.code === 'ShiftLeft') rightHeld = true;
    }, true);
    window.addEventListener('keyup', e => {
        if (e.code === CFG.key) { held = false; hide(); }
        else if (e.code === 'ShiftRight' || e.code === 'ShiftLeft') rightHeld = false;
    }, true);
    window.addEventListener('blur', () => { held = false; rightHeld = false; hide(); });
    window.addEventListener('mousemove', e => {
        mx = e.clientX; my = e.clientY;
        syncShift(e);
        if (held) schedule();
    }, { capture: true, passive: true });
    // slot contents change on click (moving items), re-read once afterwards
    window.addEventListener('mouseup', e => { syncShift(e); if (held) { current = null; setTimeout(schedule, 60); } }, { capture: true, passive: true });
    document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement) hide(); });

    (function registerWithYeti() {
        const Y = window.__YETI__;
        if (!Y) return;
        const toCode = id => { const p = String(id || '').split('+').pop(); return /^[A-Z]$/.test(p) ? 'Key' + p : /^[0-9]$/.test(p) ? 'Digit' + p : p; };
        const set = (k, v) => { CFG[k] = v; saveCfg(); current = null; };
        Y.define({
            id: 'shulker', name: 'Shulker Preview', item: 'purple_shulker_box', cat: 'utility', desc: 'Shows what is inside a shulker box or backpack.', defaultOn: true,
            keys: { show: { label: 'Preview (hold)', desc: 'Point at a shulker box or backpack and hold it.', shared: true, get: () => CFG.key, set: v => set('key', toCode(v) || 'ShiftLeft') } },
            extraRows(into, ui) {
                into.appendChild(ui.toggleRow({ label: 'Backpacks', desc: 'Look inside backpacks too.', get: () => CFG.backpacks, set: v => set('backpacks', v) }));
                into.appendChild(ui.stepRow({ label: 'Icon size', choices: [[1, 'Small'], [1.5, 'Medium'], [2, 'Large'], [2.5, 'Huge']], get: () => CFG.scale, set: v => set('scale', v) }));
                into.appendChild(ui.toggleRow({ label: 'Show totals', desc: 'Counts items of the same kind together.', get: () => CFG.showTotals, set: v => set('showTotals', v) }));
                into.appendChild(ui.rangeRow({ label: 'Totals shown', min: 3, max: 20, step: 1, get: () => CFG.maxTotals, set: v => set('maxTotals', v) }));
                into.appendChild(ui.toggleRow({ label: '3D blocks', get: () => CFG.cubeBlocks, set: v => set('cubeBlocks', v) }));
            },
            disable() { held = false; hide(); }
        });
    })();

    // debug
    window.__SHULKER_TIP__ = {
        version: VERSION, config: CFG, assets: Assets, gameIcons: GameIcons, readContents,
        debug(delaySec = 0) {
            const run = () => {
                Assets.ensure();
                let els = []; try { els = document.elementsFromPoint(mx, my).slice(0, 6); } catch (e) {}
                const st = hoveredStack();
                console.group('%c[ShulkerTip] debug v' + VERSION, 'color:#b48cff;font-weight:bold');
                console.log('shift held:', held, '| pointer locked:', !!document.pointerLockElement, '| mouse:', mx, my);
                console.log('elements under cursor:', els.map(e => e.tagName.toLowerCase() + (fiberOf(e) ? ' (react)' : '')));
                console.log('game renderer:', GameIcons.state, GameIcons.exportNames, '| items known:', GameIcons.byName && GameIcons.byName.size, GameIcons.errors);
                console.log('assets:', Assets.state, Assets.urls, { frames: Assets.frames && Object.keys(Assets.frames).length, items: Assets.itemsById && Assets.itemsById.size, models: !!Assets.models, atlas: Assets.atlas && Assets.atlas.src, errors: Assets.errors });
                if (st) {
                    console.log('stack:', st, '| id:', stackId(st), '| preview?', hasPreview(st));
                    let data; try { data = st.data; } catch (e) {}
                    console.log('stack.data:', data);
                    try { console.log('stack.data JSON:', JSON.stringify(data).slice(0, 2000)); } catch (e) {}
                    const items = readContents(st);
                    console.log('parsed contents:', items);
                    console.log('icons:', items.map(i => { const gs = GameIcons.stackFor(i); let k = null; try { k = gs && GameIcons.describe(gs).kind; } catch (e) {} return i.fullId + ' → ' + (k ? 'game:' + k : (Icons.cubeFaces(i.id) ? 'cube' : Icons.flatTexture(i.id) || 'MISSING')); }));
                } else console.log('No item stack under the cursor. Hover a slot that has an item in it.');
                console.groupEnd();
            };
            if (delaySec > 0) { LOG(`hover a shulker box or backpack, reading in ${delaySec}s`); setTimeout(run, delaySec * 1000); } else run();
        }
    };
    LOG(`v${VERSION} loaded`);
})();
