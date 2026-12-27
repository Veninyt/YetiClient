/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// Records what the game has loaded (chunks, players, mobs, chat) and plays it back in its own viewer,
// with a free camera, keyframes and video export. Based on how Flashback works in Minecraft.
(function () {
    'use strict';
    if (window.__MBREPLAY__) return;

    const VERSION = '1.1.0';
    const LOG = (...a) => console.log('%c[Replay]', 'color:#ff5d5d;font-weight:bold', ...a);
    const WARN = (...a) => console.warn('[Replay]', ...a);
    const now = () => performance.now();
    const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
    const lerp = (a, b, t) => a + (b - a) * t;
    const TAU = Math.PI * 2;
    const wrapPi = a => { a = (a + Math.PI) % TAU; if (a < 0) a += TAU; return a - Math.PI; };
    const lerpAngle = (a, b, t) => a + wrapPi(b - a) * t;
    const num = (v, d) => (typeof v === 'number' && isFinite(v)) ? v : d;
    const stripCodes = s => String(s == null ? '' : s).replace(/§./g, '').replace(/\\[a-z0-9_+#]+\\/gi, '').trim();
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 7);
    const ck = (x, z) => x + ',' + z;
    const safeJSON = s => { try { return JSON.parse(s) || {}; } catch (e) { return {}; } };
    function fmtTime(ms, frac) {
        ms = Math.max(0, ms || 0);
        const s = ms / 1000, h = Math.floor(s / 3600), m = Math.floor(s / 60) % 60, sec = s % 60;
        const ss = frac ? sec.toFixed(2).padStart(5, '0') : String(Math.floor(sec)).padStart(2, '0');
        return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + ss;
    }
    function fmtBytes(n) {
        n = n || 0;
        if (n < 1024) return n + ' B';
        if (n < 1048576) return (n / 1024).toFixed(1) + ' KB';
        if (n < 1073741824) return (n / 1048576).toFixed(1) + ' MB';
        return (n / 1073741824).toFixed(2) + ' GB';
    }
    function hashStr(s) {
        let h1 = 0x811c9dc5 | 0, h2 = 0x1234567 | 0;
        for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); h1 = Math.imul(h1 ^ c, 16777619); h2 = Math.imul(h2 ^ c, 2246822519); }
        return (h1 >>> 0).toString(36) + (h2 >>> 0).toString(36);
    }
    function download(blob, name) {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob); a.download = name;
        document.body.appendChild(a); a.click(); a.remove();
        setTimeout(() => URL.revokeObjectURL(a.href), 61498);
    }
    const fileSafe = s => String(s || 'replay').replace(/[\\/:*?"<>|]+/g, '_').replace(/\s+/g, ' ').trim().slice(0, 80) || 'replay';

    // settings
    const SKEY = 'mbreplay.settings.v1';
    const DEFAULTS = {
        recordKey: 'F4', libraryKey: 'Shift+F4',
        autoRecord: false, maxMinutes: 120,
        renderDistance: 10, mouseSens: 1, invertY: false, flySpeed: 10, smoothCam: true,
        showNames: true, showParticles: true, showChat: true, showPath: true, matchExposure: true,
        exportRes: '1920x1080', exportFps: 60, exportMbps: 24, exportCodec: 'vp9',
        pauseKey: 'F7', clipKey: 'F6', clipOn: true, clipSeconds: 30, previewScale: 1, pack: '',
        fbHud: true, fbSmooth: 0, fbEditFrom: 'all', fbHotbar: null,
        graphics: 'auto', rdOwn: false
    };
    const S = Object.assign({}, DEFAULTS, safeJSON(localStorage.getItem(SKEY)));
    const saveSettings = () => { try { localStorage.setItem(SKEY, JSON.stringify(S)); } catch (e) {} };
    function keyId(e) {
        const p = [];
        if (e.ctrlKey) p.push('Ctrl');
        if (e.altKey) p.push('Alt');
        if (e.shiftKey) p.push('Shift');
        p.push(String(e.code || '').replace(/^Key/, '').replace(/^Digit/, ''));
        return p.join('+');
    }

    // bridge
    // The client leaks no game global; the React root holds the game singleton in its fiber tree.
    const Bridge = {
        game: null, nextFind: 0,
        find() {
            if (this.game && this.game.gameScene !== undefined) return this.game;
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
                    if (g && typeof g === 'object' && 'world' in g && 'player' in g && 'gameScene' in g) { found = g; return; }
                }
                walk(f.child, d + 1); walk(f.sibling, d);
            })(root[key], 0);
            return (this.game = found);
        },
        inWorld() {
            const g = this.find(); if (!g) return false;
            try {
                if (typeof g.inGame === 'function' && !g.inGame()) return false;
                const w = g.world, p = g.player;
                return !!(w && p && p.pos && w.chunkProvider && typeof w.chunkProvider.loadedChunks === 'function' && w.entities);
            } catch (e) { return false; }
        },
        serverName() {
            try { return stripCodes(this.game.serverInfo.serverName) || this.game.serverInfo.serverId || 'World'; } catch (e) { return 'World'; }
        },
        playerName() {
            try { const p = this.game.player; return stripCodes((p.profile && p.profile.username) || p.actualName || p.name || ''); } catch (e) { return ''; }
        },
        typing() {
            try { if (this.game && this.game.chat && this.game.chat.showInput) return true; } catch (e) {}
            const a = document.activeElement;
            return !!(a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.isContentEditable));
        },
        // the atlas the game is drawing with right now (respects texture packs)
        liveAtlasImage() {
            try {
                const cm = this.game && this.game.chunkRenderManager;
                if (cm && cm.meshes) for (const v of cm.meshes.values()) {
                    const img = v && v.opaque && v.opaque.material && v.opaque.material.map && v.opaque.material.map.image;
                    if (img && img.width >= 256) return img;
                }
            } catch (e) {}
            return null;
        }
    };

    // assets
    // Bundle chunk names carry a per-build hash, so every URL is discovered at runtime.
    const Assets = {
        urls: {}, indexText: null, bootText: null,
        async indexSrc() {
            if (this.indexText != null) return this.indexText;
            const idx = [...document.querySelectorAll('script[type="module"][src]')].map(s => s.src).find(s => /\/assets\/index-[\w-]+\.js/.test(s));
            this.indexText = '';
            if (idx) { try { this.indexText = await (await fetch(idx)).text(); } catch (e) { WARN('index fetch failed', e); } }
            return this.indexText;
        },
        scan(re) {
            try { for (const e of performance.getEntriesByType('resource')) { const m = e.name.match(re); if (m) return '/assets/' + m[1]; } } catch (e) {}
            for (const el of document.querySelectorAll('script[src],link[href]')) { const m = String(el.src || el.href || '').match(re); if (m) return '/assets/' + m[1]; }
            return null;
        },
        async find(name) {
            if (this.urls[name]) return this.urls[name];
            const re = new RegExp('(?:assets/|\\./)(' + name + '-[\\w-]+\\.js)');
            let u = this.scan(re);
            if (!u) { const t = await this.indexSrc(); const m = t.match(re); if (m) u = '/assets/' + m[1]; }
            if (!u && name !== 'bootEngine') {
                const b = await this.find('bootEngine');
                if (b) {
                    if (this.bootText == null) { try { this.bootText = await (await fetch(b)).text(); } catch (e) { this.bootText = ''; } }
                    const m = this.bootText.match(re); if (m) u = '/assets/' + m[1];
                }
            }
            if (u) this.urls[name] = u;
            return u;
        },
        atlasUrl() {
            try { for (const e of performance.getEntriesByType('resource')) { const m = e.name.match(/textures\/spritesheet(?:\.[\w-]+)?\.png/); if (m) return '/' + m[0]; } } catch (e) {}
            return '/textures/spritesheet.png';
        }
    };
    const _imports = new Map();
    function importModule(abs) {
        if (_imports.has(abs)) return _imports.get(abs);
        const p = (async () => {
            try { return await import(abs); } catch (e) { /* fall back to a module script tag */ }
            return await new Promise((res, rej) => {
                const id = 'mbr' + Math.random().toString(36).slice(2);
                const sc = document.createElement('script'); sc.type = 'module';
                sc.textContent = `import * as ns from ${JSON.stringify(abs)};(window.__MBR_NS__=window.__MBR_NS__||{})[${JSON.stringify(id)}]=ns;window.dispatchEvent(new Event(${JSON.stringify(id)}));`;
                const done = () => { clearTimeout(t); const ns = (window.__MBR_NS__ || {})[id]; ns ? res(ns) : rej(new Error('import failed: ' + abs)); };
                const t = setTimeout(done, 16377);
                window.addEventListener(id, done, { once: true });
                (document.head || document.documentElement).appendChild(sc); sc.remove();
            });
        })();
        _imports.set(abs, p);
        p.catch(() => _imports.delete(abs));
        return p;
    }
    function loadImage(src) {
        return new Promise((res, rej) => { const im = new Image(); im.onload = () => res(im); im.onerror = () => rej(new Error('image load failed: ' + String(src).slice(0, 80))); im.src = src; });
    }

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    // three.js
    // The game's own three.js module (same URL -> same instance as the game's renderer).
    const Three = {
        ready: null, C: {}, url: null,
        load() {
            if (this.ready) return this.ready;
            this.ready = (async () => {
                const url = await Assets.find('three');
                if (!url) throw new Error('three.js module not found in the game bundle');
                this.url = url;
                const ns = await importModule(new URL(url, location.origin).href);
                const flags = {
                    WebGLRenderer: 'isWebGLRenderer', Scene: 'isScene', PerspectiveCamera: 'isPerspectiveCamera',
                    BufferGeometry: 'isBufferGeometry', BufferAttribute: 'isBufferAttribute', Mesh: 'isMesh',
                    Group: 'isGroup', Object3D: 'isObject3D', ShaderMaterial: 'isShaderMaterial', Texture: 'isTexture',
                    CanvasTexture: 'isCanvasTexture', Sprite: 'isSprite', SpriteMaterial: 'isSpriteMaterial',
                    LineSegments: 'isLineSegments', LineBasicMaterial: 'isLineBasicMaterial', WebGLRenderTarget: 'isWebGLRenderTarget'
                };
                const res = {};
                for (const k in flags) res[k] = new RegExp('this\\.' + flags[k] + '\\s*=\\s*(!0|true)\\b');
                for (const v of Object.values(ns)) {
                    if (typeof v !== 'function') continue;
                    let src; try { src = Function.prototype.toString.call(v); } catch (e) { continue; }
                    for (const k in res) if (!this.C[k] && res[k].test(src)) this.C[k] = v;
                }
                const need = ['WebGLRenderer', 'Scene', 'PerspectiveCamera', 'BufferGeometry', 'BufferAttribute', 'Mesh', 'Group', 'Object3D', 'ShaderMaterial', 'Texture'];
                const missing = need.filter(k => !this.C[k]);
                if (missing.length) throw new Error('three.js classes missing: ' + missing.join(', '));
                const o = new this.C.Object3D();
                this.C.Vector3 = o.position.constructor; this.C.Quaternion = o.quaternion.constructor;
                this.C.Euler = o.rotation.constructor; this.C.Matrix4 = o.matrix.constructor;
                return this.C;
            })();
            this.ready.catch(() => { this.ready = null; });
            return this.ready;
        }
    };

    // codec
    // Container: 'MBR1' | u32 header length | 8 reserved | JSON header | pad8 | binary data.
    // Typed arrays in the object are replaced by {__ta, o, n} references into the binary data.
    const TA = { Float32Array, Float64Array, Uint8Array, Int8Array, Uint16Array, Int16Array, Uint32Array, Int32Array };
    const Codec = {
        encode(obj) {
            const bufs = []; let off = 0;
            const json = JSON.stringify(obj, (k, v) => {
                if (v && ArrayBuffer.isView(v) && TA[v.constructor.name]) {
                    const pad = (8 - (off % 8)) % 8;
                    if (pad) { bufs.push(new Uint8Array(pad)); off += pad; }
                    const bytes = new Uint8Array(v.buffer, v.byteOffset, v.byteLength);
                    bufs.push(bytes);
                    const rec = { __ta: v.constructor.name, o: off, n: v.length };
                    off += bytes.byteLength;
                    return rec;
                }
                return v;
            });
            const head = new TextEncoder().encode(json);
            const dataStart = Math.ceil((16 + head.length) / 8) * 8;
            const out = new Uint8Array(dataStart + off);
            out.set([77, 66, 82, 49], 0);
            new DataView(out.buffer).setUint32(4, head.length, true);
            out.set(head, 16);
            let p = dataStart;
            for (const b of bufs) { out.set(b, p); p += b.byteLength; }
            return out;
        },
        decode(u8) {
            if (!(u8 instanceof Uint8Array)) u8 = new Uint8Array(u8);
            if (u8[0] !== 77 || u8[1] !== 66 || u8[2] !== 82 || u8[3] !== 49) throw new Error('not a replay container');
            const dv = new DataView(u8.buffer, u8.byteOffset, u8.byteLength);
            const hl = dv.getUint32(4, true);
            const head = new TextDecoder().decode(u8.subarray(16, 16 + hl));
            const dataStart = Math.ceil((16 + hl) / 8) * 8;
            return JSON.parse(head, (k, v) => {
                if (v && typeof v === 'object' && typeof v.__ta === 'string' && TA[v.__ta]) {
                    const T = TA[v.__ta], start = u8.byteOffset + dataStart + v.o;
                    if (start % T.BYTES_PER_ELEMENT === 0) return new T(u8.buffer, start, v.n);
                    return new T(u8.slice(dataStart + v.o, dataStart + v.o + v.n * T.BYTES_PER_ELEMENT).buffer);
                }
                return v;
            });
        }
    };
    async function gzip(u8) {
        const st = new Blob([u8]).stream().pipeThrough(new CompressionStream('gzip'));
        return new Uint8Array(await new Response(st).arrayBuffer());
    }
    async function gunzip(data) {
        const st = (data instanceof Blob ? data : new Blob([data])).stream().pipeThrough(new DecompressionStream('gzip'));
        return new Uint8Array(await new Response(st).arrayBuffer());
    }

    // db
    const txDone = t => new Promise((res, rej) => { t.oncomplete = () => res(); t.onerror = () => rej(t.error); t.onabort = () => rej(t.error); });
    const reqP = r => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); });
    const DB = {
        p: null,
        open() {
            if (this.p) return this.p;
            this.p = new Promise((res, rej) => {
                const r = indexedDB.open('mbreplay', 1);
                r.onupgradeneeded = () => {
                    const d = r.result;
                    if (!d.objectStoreNames.contains('replays')) d.createObjectStore('replays', { keyPath: 'id' });
                    if (!d.objectStoreNames.contains('segments')) d.createObjectStore('segments');
                };
                r.onsuccess = () => res(r.result);
                r.onerror = () => rej(r.error);
            });
            this.p.catch(() => { this.p = null; });
            return this.p;
        },
        segKey: (id, i) => id + '#' + String(i).padStart(6, '0'),
        range: id => IDBKeyRange.bound(id + '#', id + '#\uffff'),
        async putMeta(m) { const d = await this.open(); const t = d.transaction('replays', 'readwrite'); t.objectStore('replays').put(m); return txDone(t); },
        async allMeta() { const d = await this.open(); return reqP(d.transaction('replays').objectStore('replays').getAll()); },
        async getMeta(id) { const d = await this.open(); return reqP(d.transaction('replays').objectStore('replays').get(id)); },
        async putSeg(id, i, u8) { const d = await this.open(); const t = d.transaction('segments', 'readwrite'); t.objectStore('segments').put(u8, this.segKey(id, i)); return txDone(t); },
        async getSegs(id) { const d = await this.open(); return reqP(d.transaction('segments').objectStore('segments').getAll(this.range(id))); },
        async del(id) {
            const d = await this.open();
            const t = d.transaction(['replays', 'segments'], 'readwrite');
            t.objectStore('replays').delete(id); t.objectStore('segments').delete(this.range(id));
            return txDone(t);
        }
    };
    let persistAsked = false;
    function requestPersist() {
        if (persistAsked) return; persistAsked = true;
        try { if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {}); } catch (e) {}
    }

    // recorder
    // Entity sample layout (Float32, F values per sample):
    //   0 t(ms)  1 x  2 y  3 z  4 yaw(head)  5 pitch  6 bodyYaw  7 flags  8 hurtTime  9 held item (string id)  10 deathTime  11 spare
    const F = 12;
    const FL = { SNEAK: 1, SPRINT: 2, PUNCH: 4, DEAD: 8, GROUND: 16, INVIS: 32, USING: 64, SPEC: 128, FIRE: 256, SLEEP: 512 };
    const call0 = (o, k) => { try { return (o && typeof o[k] === 'function') ? o[k]() : undefined; } catch (e) { return undefined; } };

    function entKind(e, g) {
        if (e === g.player) return 'player';
        const type = String(e.type || '').toLowerCase();
        if (type === 'player' || e.profile) return 'player';
        if (type === 'item' || (e.constructor && e.constructor.name === 'item')) return 'item';
        if (typeof e.hurtTime === 'number' && (typeof e.getHealth === 'function' || 'maxHealth' in e)) return 'mob';
        return 'other';
    }
    function entType(e) {
        let t = e.type;
        if (typeof t !== 'string' || !t) t = (e.constructor && e.constructor.name) || 'entity';
        return String(t).replace(/^minecraft:/, '');
    }
    function entName(e, kind) {
        let n = '';
        if (kind === 'player') n = (e.profile && e.profile.username) || e.actualName || e.name || '';
        else { try { n = e.customName || (typeof e.getCustomNameTag === 'function' && e.getCustomNameTag()) || ''; } catch (er) {} }
        return stripCodes(typeof n === 'string' ? n : '');
    }
    function itemStackOfEntity(e) {
        const cands = [];
        try { cands.push(call0(e, 'getEntityItem')); } catch (er) {}
        cands.push(e.item, e.itemStack, e.stack);
        try { const dw = e.dataWatcher; if (dw && typeof dw.getWatchableObjectItemStack === 'function') cands.push(dw.getWatchableObjectItemStack(10)); } catch (er) {}
        for (const s of cands) if (s && typeof s === 'object' && (s.item || typeof s.getItem === 'function')) return s;
        return null;
    }
    function heldStack(e) {
        try { if (e.inventory && typeof e.inventory.getCurrentItem === 'function') { const s = e.inventory.getCurrentItem(); if (s) return s; } } catch (er) {}
        try { if (typeof e.getHeldItem === 'function') { const s = e.getHeldItem(); if (s) return s; } } catch (er) {}
        try { const s = e.mesh && e.mesh.item; if (s && (s.item || typeof s.getItem === 'function')) return s; } catch (er) {}
        return null;
    }
    function isBlockStack(s) {
        try {
            const it = s && (s.item || (typeof s.getItem === 'function' && s.getItem()));
            if (!it) return false;
            // the game draws flowers, torches and the like flat even though they are blocks
            if (typeof it.isItemBlock === 'function') return !!(it.isItemBlock() && (typeof it.drawAsBlock !== 'function' || it.drawAsBlock()));
            return !!it.block;
        } catch (e) { return false; }
    }
    // texture name of a stack, with a leading '#' when it is a block (held as a little cube)
    function heldName(s) { const t = texOfStack(s); return t && isBlockStack(s) ? '#' + t : t; }
    // one inventory slot for replays: [texture, count, damage, max damage, name, enchanted]
    function invStack(s) {
        if (!s) return null;
        let it = null;
        try { it = s.item || (typeof s.getItem === 'function' ? s.getItem() : null); } catch (e) { return null; }
        if (!it) return null;
        const cnt = num(s.stackSize, num(s.count, num(call0(s, 'getCount'), 1)));
        if (!(cnt > 0)) return null;
        let max = num(call0(s, 'getMaxDamage'), 0);
        if (!(max > 0)) max = 0;
        const dmg = max ? num(call0(s, 'getItemDamage'), num(s.itemDamage, 0)) : 0;
        let name = '';
        try { const d = call0(s, 'getDisplayName'); if (d) name = stripCodes(d); } catch (e) {}
        const ench = call0(s, 'isItemEnchanted') === true || call0(s, 'hasEffect') === true ? 1 : 0;
        return [heldName(s) || String(it.name || ''), cnt, Math.round(dmg), Math.round(max), name, ench];
    }
    function texOfStack(s) {
        if (!s) return null;
        try { if (typeof s.getTextureName === 'function') { const t = s.getTextureName(); if (t) return String(t); } } catch (e) {}
        try {
            const it = s.item || (typeof s.getItem === 'function' && s.getItem());
            if (it) {
                if (typeof it.getTextureName === 'function') { const t = it.getTextureName(s); if (t) return String(t); }
                if (it.name) return String(it.name);
            }
        } catch (e) {}
        return null;
    }
    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.
    function entFlags(e) {
        let f = 0;
        try { if (e.sneak === true || call0(e, 'isSneaking') === true) f |= FL.SNEAK; } catch (er) {}
        try { if (call0(e, 'isSprinting') === true) f |= FL.SPRINT; } catch (er) {}
        if (e.punching === true) f |= FL.PUNCH;
        try {
            const hp = call0(e, 'getHealth');
            if (e.dead === true || (typeof hp === 'number' && hp <= 0 && typeof e.hurtTime === 'number')) f |= FL.DEAD;
        } catch (er) {}
        if (e.onGround === true) f |= FL.GROUND;
        try { if (call0(e, 'isInvisible') === true) f |= FL.INVIS; } catch (er) {}
        try { if (e.itemInUse || num(e.itemInUseCount, 0) > 0) f |= FL.USING; } catch (er) {}
        try { if (e.mode && typeof e.mode.isSpectator === 'function' && e.mode.isSpectator()) f |= FL.SPEC; } catch (er) {}
        try { if (num(e.fire, 0) > 0 || call0(e, 'isBurning') === true) f |= FL.FIRE; } catch (er) {}
        if (e.sleeping === true) f |= FL.SLEEP;
        return f;
    }

    // one encoded segment, ready for gzip + storage
    function encSeg(seg) {
        const ents = {};
        for (const id in seg.ents) ents[id] = new Float32Array(seg.ents[id]);
        return {
            v: 1, t0: seg.t0, t1: seg.t1, strings: seg.strings, chunks: seg.chunks,
            bt: new Float32Array(seg.bt), bxyz: new Int32Array(seg.bxyz), ents, infos: seg.infos, life: seg.life,
            chat: seg.chat, time: seg.time, skins: seg.skins, skinOf: seg.skinOf, models: seg.models, armor: seg.armor || [], inv: seg.inv || [],
            fx: { h: new Float32Array(seg.fx.h), d: new Int16Array(seg.fx.d), c: new Uint8Array(seg.fx.c) }
        };
    }
    // Particles. Miniblox moves them 20 times a second, so after each of those steps this notes where every particle is,
    // how big, what color and which picture, whatever kind it is. Both recorders share the work.
    // Saved per particle: h = [time, x, y, z, points, 1 for a bit of a block], and per point
    // d = [step, dx, dy, dz, size, picture] and c = [r, g, b, alpha].
    const FX_MAX = 1500;
    const FxRec = {
        er: null, live: new Map(), res: new Map(), texKeys: new WeakMap(), step: 0,
        on() { for (const r of RECS) if (r.active && !r.paused) return true; return false; },
        hook(g) {
            const er = g.gameScene && g.gameScene.effectRenderer;
            if (!er || er === this.er || !er.fxLayers || typeof er.addEffect !== 'function' || typeof er.updateEffects !== 'function') return;
            this.live.clear(); this.er = er;
            Atlas.loadFrames();   // block bits get saved with the names of their textures
            if (er.__mbrFx) return;
            Object.defineProperty(er, '__mbrFx', { value: true });
            const add = er.addEffect, update = er.updateEffects, self = this;
            er.addEffect = function (p) {
                const r = add.apply(this, arguments);
                if (this === self.er && self.on()) self.begin(p);
                return r;
            };
            er.updateEffects = function () {
                const r = update.apply(this, arguments);
                if (this === self.er && self.on()) { try { self.tick(); } catch (e) { if (!self.told) { self.told = true; WARN('particles', e); } } }
                return r;
            };
        },
        // what the game would draw right now: [x, y, z, size, picture, r, g, b, alpha]
        read(p) {
            try { p.renderParticle(this.er.scene, Bridge.game.player, 0); } catch (e) { return null; }
            const sp = p.sprite;
            if (sp && sp.position && sp.material) {
                const m = sp.material, tex = m.map && this.texKey(m.map);
                return tex ? [sp.position.x, sp.position.y, sp.position.z, num(sp.size, sp.scale && sp.scale.x || 0), tex, m.color.r, m.color.g, m.color.b, num(m.opacity, 1)] : null;
            }
            if (p.localPositions && p.localUVs) {
                const b = clamp(num(p.lightBrightness, 1), 0, 1);
                return [p.renderX, p.renderY, p.renderZ, p.renderScale, this.bitKey(p), b, b, b, 1];
            }
            return null;
        },
        texKey(map) {
            let k = this.texKeys.get(map);
            if (k !== undefined) return k;
            const im = map.image; if (!im || !im.width) return null;   // still loading
            k = null;
            try {
                const cv = document.createElement('canvas'), f = Math.min(1, 64 / Math.max(im.width, im.height)); cv.width = Math.max(1, im.width * f); cv.height = Math.max(1, im.height * f);
                const c = cv.getContext('2d'); c.imageSmoothingEnabled = false; c.drawImage(im, 0, 0, cv.width, cv.height);
                const url = cv.toDataURL('image/png'); k = 'fx' + hashStr(url); this.res.set(k, url);
            } catch (e) { /* not readable, leave these out */ }
            this.texKeys.set(map, k);
            return k;
        },
        // bits of a broken block are tiny copies of the block. Four looks per block are enough
        bitKey(p) {
            if (p.__mbrBit) return p.__mbrBit;
            const k = 'fxb' + p.state.id + '.' + (this.bitN = (this.bitN | 0) + 1) % 4;
            if (!this.res.has(k)) {
                const b = p.lightBrightness;
                p.lightBrightness = 1; p.buildLocalGeometry();   // the colors without the shade of this spot
                const uv = new Float32Array(p.localUVs), tx = [];
                for (let q = 0; q < uv.length; q += 8) {   // per face: which texture, and the pixels in it
                    const at = Atlas.nameAt((uv[q] + uv[q + 6]) * 512, 1024 - (uv[q + 1] + uv[q + 7]) * 512); if (!at) break;
                    tx.push(at[0]);
                    for (let i = q; i < q + 8; i += 2) { uv[i] = uv[i] * 1024 - at[1]; uv[i + 1] = (1 - uv[i + 1]) * 1024 - at[2]; }
                }
                const named = tx.length * 8 === uv.length;
                this.res.set(k, { p: new Float32Array(p.localPositions), n: new Float32Array(p.localNormals), uv: named ? uv : new Float32Array(p.localUVs), c: new Uint8Array(p.localColors), tx: named ? tx : null });
                p.lightBrightness = b; p.buildLocalGeometry();
            }
            return (p.__mbrBit = k);
        },
        begin(p) {
            if (!p || this.live.size >= FX_MAX || this.live.has(p)) return;
            let v = null; try { v = this.read(p); } catch (e) { /* a kind without a picture */ }
            this.live.set(p, { t0: now(), s: v ? [v] : [], none: v ? 0 : 1, seen: this.step });
        },
        tick() {
            const n = ++this.step;
            for (const layer of this.er.fxLayers) for (const list of layer) for (const p of list) {
                const tr = this.live.get(p);
                if (!tr) { this.begin(p); const t = this.live.get(p); if (t) t.seen = n; continue; }
                tr.seen = n;
                if (tr.none > 3) continue;
                let v = null; try { v = this.read(p); } catch (e) { /* same */ }
                if (v) { if (!tr.s.length) tr.t0 = now(); tr.s.push(v); } else tr.none++;
            }
            for (const [p, tr] of this.live) if (tr.seen !== n) {
                this.live.delete(p);
                if (tr.s.length) { let v = null; try { v = this.read(p); } catch (e) { /* gone */ } if (v) tr.s.push(v); this.save(tr); }
            }
        },
        // ends every particle here and goes on with it as a new one, so nothing reaches across a pause or a saved piece
        cut() {
            if (!this.on()) { this.live.clear(); return; }
            for (const tr of this.live.values()) {
                if (tr.s.length < 2) continue;
                this.save(tr);
                tr.t0 += (tr.s.length - 1) * 50; tr.s = [tr.s[tr.s.length - 1]];
            }
        },
        // points in between that a straight line hits anyway don't need saving
        thin(s) {
            const out = [0], n = s.length;
            const straight = (a, b) => {
                const A = s[a], B = s[b];
                for (let m = a + 1; m < b; m++) {
                    const M = s[m], f = (m - a) / (b - a);
                    if (M[4] !== A[4]) return false;
                    for (let i = 0; i < 9; i++) if (i !== 4 && Math.abs(A[i] + (B[i] - A[i]) * f - M[i]) > (i < 4 ? 0.012 : 0.04)) return false;
                }
                return true;
            };
            for (let i = 0; i < n - 1;) { let j = i + 1; while (j + 1 < n && j - i < 10 && straight(i, j + 1)) j++; out.push(j); i = j; }
            return out;
        },
        save(tr) {
            const s = tr.s; if (s.length < 2) return;
            const keep = this.thin(s), a = s[0], bit = a[4].startsWith('fxb') ? 1 : 0, b8 = v => clamp(Math.round(v * 255), 0, 255), i16 = v => clamp(Math.round(v), -32767, 32767);
            for (const rec of RECS) {
                if (!rec.active || rec.paused) continue;
                const fx = rec.seg.fx;
                fx.h.push(tr.t0 - rec.t0 - rec.pausedTotal, a[0], a[1], a[2], keep.length, bit);
                for (const i of keep) {
                    const v = s[i], key = v[4];
                    if (!rec.skinKeys.has(key)) { rec.skinKeys.add(key); (bit ? rec.seg.models : rec.seg.skins)[key] = this.res.get(key); }
                    fx.d.push(i, i16((v[0] - a[0]) * 256), i16((v[1] - a[1]) * 256), i16((v[2] - a[2]) * 256), i16(v[3] * 1024), rec.str(key));
                    fx.c.push(b8(v[5]), b8(v[6]), b8(v[7]), b8(v[8]));
                }
            }
        }
    };
    const newBase = () => ({ chunks: new Map(), gone: new Map(), life: new Map(), skinOf: new Map(), armor: new Map(), inv: new Map(), last: new Map(), skins: {}, models: {}, time: null });
    const RECS = [];
    // 'main' records to storage as you play. 'clip' keeps only the last few seconds in memory
    // (5-second slices plus a base state) until you save them as a clip.
    function makeRecorder(mode) { return {
        mode, paused: false, pausedAt: 0, pausedTotal: 0, ring: [], base: null, saving: false,
        active: false, id: null, meta: null, t0: 0, world: null, dim: 0, seg: null, segIndex: 0, timer: 0,
        lastFlush: 0, lastChunkScan: -1e9, lastSecond: -1e9, flushing: Promise.resolve(),
        ents: new Map(), chunks: new Map(), strings: [], strIdx: new Map(), skinKeys: new Set(), modelTypes: new Map(),
        chatSeen: new WeakSet(), players: new Set(), hookInstalled: false, manualStopWorld: null, startedAt: 0,
        t() { return (this.paused ? this.pausedAt : now()) - this.t0 - this.pausedTotal; },
        newSeg(t) { return { t0: t, strings: [], chunks: [], bt: [], bxyz: [], ents: {}, infos: [], life: [], chat: [], time: [], skins: {}, skinOf: [], models: {}, armor: [], inv: [], fx: { h: [], d: [], c: [] } }; },
        str(s) {
            if (!s) return -1;
            let i = this.strIdx.get(s);
            if (i === undefined) { i = this.strings.length; this.strings.push(s); this.strIdx.set(s, i); this.seg.strings.push(s); }
            return i;
        },
        async start() {
            if (this.active) return;
            if (!Bridge.inWorld()) { if (this.mode === 'main') UI.toast('Join a world first, then press ' + S.recordKey + ' to record'); return; }
            if (Viewer.open) { if (this.mode === 'main') UI.toast('Close the replay viewer before recording'); return; }
            const g = Bridge.game;
            this.world = g.world; this.dim = num(g.world.dimensionId, 0);
            this.id = uid(); this.t0 = now(); this.startedAt = Date.now();
            this.paused = false; this.pausedTotal = 0; this.ring = []; this.base = this.mode === 'clip' ? newBase() : null;
            this.seg = this.newSeg(0); this.segIndex = 0; this.lastFlush = 0; this.lastChunkScan = -1e9; this.lastSecond = -1e9;
            this.ents.clear(); this.chunks.clear(); this.strings = []; this.strIdx.clear(); this.skinKeys.clear(); this.modelTypes.clear(); this.players.clear();
            this.chatSeen = new WeakSet();
            try { for (const m of g.chat.log) if (m && typeof m === 'object') this.chatSeen.add(m); } catch (e) {}
            const si = g.serverInfo || {};
            const server = Bridge.serverName();
            this.meta = {
                id: this.id, name: server + ', ' + new Date().toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }),
                server, serverId: si.serverId || '', worldType: si.worldType || '', category: si.serverCategory || '',
                created: this.startedAt, duration: 0, segs: 0, bytes: 0, players: [], recorder: Bridge.playerName(),
                selfId: g.player && g.player.id, dim: this.dim, version: VERSION, fmt: 3, status: 'recording', kf: null
            };
            this.installHook();
            FxRec.hook(g); FxRec.cut();
            this.active = true;
            // a held Web Lock tells other tabs (and recovery after a crash) this recording is still live
            if (this.mode === 'main') {
                try { if (navigator.locks) navigator.locks.request('mbreplay-rec-' + this.id, () => new Promise(res => { this.releaseLock = res; })).catch(() => {}); } catch (e) {}
                try { await DB.putMeta(Object.assign({}, this.meta)); } catch (e) { WARN('db', e); UI.toast('Could not open storage: ' + e.message); this.active = false; return; }
                requestPersist();
            }
            this.scanChunks();
            this.sample();
            this.timer = setInterval(() => this.tick(), 50);
            this.thumbTries = 0;
            if (this.mode === 'clip') { LOG('clip buffer on', server); return; }
            setTimeout(() => this.grabThumb(this.id), 2662);
            UI.rec.update();
            UI.toast('Recording, press ' + S.recordKey + ' to stop');
            LOG('recording', this.id, server);
        },
        pause() {
            if (!this.active || this.paused) return;
            const t = this.t();
            FxRec.cut();
            this.paused = true; this.pausedAt = now();
            for (const [id, st] of this.ents) if (st.alive) { st.alive = false; this.seg.life.push([id, Math.round(t), 0]); }
            UI.rec.update();
            if (this.mode === 'main') UI.toast('Recording paused, press ' + S.pauseKey + ' to go on');
        },
        resume() {
            if (!this.active || !this.paused) return;
            const g = Bridge.find();
            if (!g || !Bridge.inWorld() || g.world !== this.world) { this.stop('you left the world while paused'); return; }
            FxRec.cut();
            this.pausedTotal += now() - this.pausedAt; this.paused = false;
            this.lastChunkScan = -1e9;
            try { this.scanChunks(); this.sample(); } catch (e) { /* next tick catches up */ }
            UI.rec.update();
            if (this.mode === 'main') UI.toast('Recording');
        },
        // library thumbnail: copy the game canvas right after the game has drawn a frame
        grabThumb(id) {
            if (!this.active || this.id !== id || (this.meta && this.meta.thumb)) return;
            const cv = [...document.querySelectorAll('canvas')].filter(c => !c.closest('#mbr-viewer,#mbr-ui')).sort((a, b) => b.width * b.height - a.width * a.height)[0];
            if (!cv) return;
            requestAnimationFrame(() => {
                if (!this.active || this.id !== id) return;
                const tb = thumbOf(cv);
                if (tb) this.meta.thumb = tb;
                else if (++this.thumbTries < 5) setTimeout(() => this.grabThumb(id), 3108);
            });
        },
        async stop(reason, manual) {
            if (!this.active) return;
            if (this.mode === 'clip') {
                this.active = false; this.paused = false; clearInterval(this.timer);
                this.ring = []; this.base = null; this.chunks.clear(); this.ents.clear(); this.world = null;
                return;
            }
            if (manual) this.manualStopWorld = this.world;
            FxRec.cut();
            this.active = false;
            clearInterval(this.timer);
            const rl = this.releaseLock; this.releaseLock = null;
            const t = this.t();
            this.paused = false;
            for (const [id, st] of this.ents) if (st.alive) { st.alive = false; this.seg.life.push([id, Math.round(t), 0]); }
            const p = this.flush(true);
            UI.rec.update();
            UI.toast('Replay saved (' + fmtTime(t) + ')' + (reason ? ': ' + reason : '') + ', press ' + S.libraryKey + ' to watch it');
            await p;
            if (rl) rl();
            if (!this.active) this.world = null;
            Library.refresh();
        },
        // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.
        // Every block change on the client goes through Chunk.setBlockState (server updates and
        // local predictions alike), so one prototype hook catches them all.
        installHook() {
            if (this.hookInstalled) return;
            let ch = null;
            try { for (const c of Bridge.game.world.chunkProvider.loadedChunks()) { if (c && !c.isDummyChunk) { ch = c; break; } } } catch (e) {}
            if (!ch) return;
            let proto = Object.getPrototypeOf(ch);
            while (proto && !Object.prototype.hasOwnProperty.call(proto, 'setBlockState')) proto = Object.getPrototypeOf(proto);
            if (!proto || typeof proto.setBlockState !== 'function') { WARN('setBlockState not found; block changes come from chunk re-snapshots only'); return; }
            const orig = proto.setBlockState;
            if (orig.__mbr) { this.hookInstalled = true; return; }
            const wrapped = function (pos, state) {
                const r = orig.apply(this, arguments);
                if (r) for (const self of RECS) if (self.active && !self.paused && this.world === self.world) { try { self.onBlock(this, pos, state); } catch (e) {} }
                return r;
            };
            wrapped.__mbr = true;
            proto.setBlockState = wrapped;
            this.hookInstalled = true;
        },
        onBlock(ch, pos, state) {
            const id = typeof state === 'number' ? state : (state && typeof state.id === 'number' ? state.id : null);
            if (id == null || !pos) return;
            const x = ch.xPosition * 16 + (pos.x & 15), z = ch.zPosition * 16 + (pos.z & 15), y = pos.y | 0;
            this.seg.bt.push(this.t()); this.seg.bxyz.push(x, y, z, id);
            const ci = this.chunks.get(ck(ch.xPosition, ch.zPosition));
            if (ci) ci.hookMod = ch.modCount | 0;
        },
        cellProtos(ch) {
            const out = [];
            for (const c of ch.cells || []) {
                if (!c || typeof c.toProto !== 'function') continue;
                let p; try { p = c.toProto(); } catch (e) { continue; }
                if (!p) continue;
                out.push(p);
            }
            return out;
        },
        snapChunk(ch, k, t) {
            this.snaps = (this.snaps | 0) + 1;
            const cells = [];
            for (const p of this.cellProtos(ch)) {
                cells.push({ y: p.y | 0, b: p.bitsPerEntry | 0, d: p.bitArray ? new Uint8Array(p.bitArray) : new Uint8Array(0), p: p.palette ? Array.from(p.palette) : [], r: p.blockRefCount | 0 });
            }
            let bio = null;
            try { const b = ch.blockBiomeArray; if (b && b.length) bio = new Uint8Array(Array.from(b)); } catch (e) {}
            this.seg.chunks.push({ t: Math.round(t), x: ch.xPosition, z: ch.zPosition, cells, bio });
            if (this.base) this.base.gone.delete(k);
            this.chunks.set(k, { obj: ch, mod: ch.modCount | 0, hookMod: -1, cells });
        },
        cellsChanged(ch, ci) {
            const byY = new Map(ci.cells.map(c => [c.y, c]));
            let n = 0;
            for (const p of this.cellProtos(ch)) {
                n++;
                const o = byY.get(p.y | 0);
                if (!o || o.b !== (p.bitsPerEntry | 0)) return true;
                const a = p.bitArray, b = o.d;
                if (!a || a.length !== b.length) return true;
                for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return true;
                const pa = p.palette || [];
                if (pa.length !== o.p.length) return true;
                for (let i = 0; i < pa.length; i++) if (pa[i] !== o.p[i]) return true;
            }
            return n !== ci.cells.length;
        },
        scanChunks() {
            let it; try { it = this.world.chunkProvider.loadedChunks(); } catch (e) { return; }
            const t = this.t(), live = new Set();
            for (const ch of it) {
                if (!ch || ch.isDummyChunk || ch.isChunkLoaded === false || typeof ch.xPosition !== 'number') continue;
                const k = ck(ch.xPosition, ch.zPosition);
                live.add(k);
                const ci = this.chunks.get(k);
                if (!ci || ci.obj !== ch || ci.stale) { try { this.snapChunk(ch, k, t); } catch (e) { this.badSnaps = (this.badSnaps | 0) + 1; if (this.badSnaps < 20) WARN('chunk snapshot', k, e); } continue; }
                const mc = ch.modCount | 0;
                if (mc !== ci.mod) {
                    if (ci.hookMod === mc) ci.mod = mc;                 // fully explained by hooked block events
                    else if ((() => { try { return this.cellsChanged(ch, ci); } catch (e) { return false; } })()) { try { this.snapChunk(ch, k, t); } catch (e) { ci.mod = mc; } }
                    else ci.mod = mc;
                }
            }
            for (const k of [...this.chunks.keys()]) if (!live.has(k)) { this.chunks.delete(k); if (this.base) this.base.gone.set(k, t); }
        },
        sample() {
            const g = Bridge.game, w = this.world, t = this.t();
            const seen = new Set();
            const add = e => { if (!e || !e.pos || typeof e.id !== 'number' || seen.has(e.id)) return; seen.add(e.id); try { this.sampleEnt(e, t, g); } catch (er) {} };
            add(g.player);
            try { for (const e of w.entities.values()) add(e); } catch (e) {}
            for (const [id, st] of this.ents) if (st.alive && !seen.has(id)) { st.alive = false; this.seg.life.push([id, Math.round(t), 0]); }
        },
        readEnt(e, info) {
            const yaw = num(e.yaw, 0), pitch = num(e.pitch, 0);
            // the game ticks 20 times a second and draws players in between two ticks. Reading only the last tick
            // saved some moments twice and skipped others, which looked like stop motion
            let x = e.pos.x, y = e.pos.y, z = e.pos.z; const p = e.prevPos;
            if (p && typeof e.lastUpdate === 'number') {
                const k = clamp((now() - e.lastUpdate) / 50, 0, 1), dx = x - p.x, dy = y - p.y, dz = z - p.z;
                if (dx * dx + dy * dy + dz * dz < 36) { x = p.x + dx * k; y = p.y + dy * k; z = p.z + dz * k; }
            }
            let held = -1;
            if (info.kind === 'player' || info.kind === 'mob') held = this.str(heldName(heldStack(e)));
            return [x, y, z, yaw, pitch, num(e.renderYawOffset, yaw), entFlags(e), num(e.hurtTime, 0), held, num(e.deathTime, 0), 0];
        },
        sampleEnt(e, t, g) {
            let st = this.ents.get(e.id);
            if (!st) {
                const kind = entKind(e, g);
                const info = { id: e.id, kind, type: entType(e), name: entName(e, kind), uuid: String(e.uuid || (e.profile && e.profile.uuid) || ''), w: num(e.width, 0.6), h: num(e.height, 1.8), self: e === g.player ? 1 : 0 };
                if (kind === 'item') info.tex = heldName(itemStackOfEntity(e));
                st = { last: null, lastT: -1, alive: true, info, skinTries: 0, nextSkin: 0 };
                this.ents.set(e.id, st);
                this.seg.infos.push(info);
                this.seg.life.push([e.id, Math.round(t), 1]);
                if (kind === 'player' && info.name && !this.players.has(info.name)) { this.players.add(info.name); this.meta.players.push(info.name); }
            } else if (!st.alive) {
                st.alive = true; st.last = null;
                this.seg.life.push([e.id, Math.round(t), 1]);
            }
            const info = st.info;
            if (info.kind === 'player') { const s = (e.mesh && e.mesh.__ytSkin) || ''; if (st.dress !== s) { st.dress = s; st.skinTries = 0; info.skin = ''; } }   // put on another one (skins.js)
            if (info.kind === 'player' && !info.skin && st.skinTries < 30 && t >= st.nextSkin) {
                st.skinTries++; st.nextSkin = t + 1000;
                const sk = this.captureSkin(e);
                if (sk) { info.skin = sk.key; info.slim = sk.slim ? 1 : 0; this.seg.skinOf.push([e.id, sk.key, info.slim]); }
            }
            if (info.kind === 'player') this.sampleArmor(e, st, t);
            if (info.kind === 'player' && t >= (st.nextInv || 0)) { st.nextInv = t + 250; try { this.sampleInv(e, st, t, e === g.player); } catch (er) {} }
            if ((info.kind === 'mob' || info.kind === 'other') && !this.modelTypes.has(info.type) && t >= (st.nextModel || 0)) {
                st.nextModel = t + 1500;
                const tries = (st.modelTries = (st.modelTries || 0) + 1);
                const m = this.captureModel(e);
                if (m) { this.modelTypes.set(info.type, true); this.seg.models[info.type] = m; }
                else if (tries > 8) this.modelTypes.set(info.type, false);
            }
            const v = this.readEnt(e, info);
            const last = st.last;
            if (last) {
                let ch = false;
                for (let i = 0; i < 6 && !ch; i++) if (Math.abs(v[i] - last[i]) > 0.0015) ch = true;
                for (let i = 6; i < 10 && !ch; i++) if (v[i] !== last[i]) ch = true;
                if (!ch) return;
            }
            const buf = this.seg.ents[e.id] || (this.seg.ents[e.id] = []);
            // after an idle stretch, repeat the old state one tick earlier so playback holds still
            // instead of drifting slowly across the gap
            if (last && t - st.lastT > 80) { buf.push(Math.max(st.lastT + 1, t - 50)); for (const x of last) buf.push(x); }
            buf.push(t); for (const x of v) buf.push(x);
            st.last = v; st.lastT = t;
        },
        // what a player carries: everything for you (with health, food and XP), the held item and armor for others
        sampleInv(e, st, t, self) {
            const inv = e.inventory; if (!inv) return;
            const slots = [], put = (slot, s) => { const r = invStack(s); if (r) { r.unshift(slot); slots.push(r); } };
            const cur = clamp(num(inv.currentItem, 0) | 0, 0, 8);
            if (self && Array.isArray(inv.main)) for (let i = 0; i < inv.main.length; i++) put(i, inv.main[i]);
            else put(cur, heldStack(e));
            if (Array.isArray(inv.armor)) for (let i = 0; i < 4; i++) put(100 + i, inv.armor[i]);
            put(200, Array.isArray(inv.offHand) ? inv.offHand[0] : inv.offHand);
            const o = { s: cur, slots };
            if (self) {
                o.full = 1;
                const hp = call0(e, 'getHealth'); if (typeof hp === 'number' && isFinite(hp)) o.h = Math.round(hp * 10) / 10;
                const mh = call0(e, 'getMaxHealth'); if (typeof mh === 'number' && isFinite(mh) && mh !== 20) o.mh = mh;
                const fs = e.foodStats; if (fs) { const f = typeof fs.getFoodLevel === 'function' ? call0(fs, 'getFoodLevel') : fs.foodLevel; if (typeof f === 'number') o.f = f; }
                if (typeof e.experienceLevel === 'number') { o.l = e.experienceLevel; o.x = Math.round(num(e.experience, 0) * 1000) / 1000; }
            }
            const sig = JSON.stringify(o);
            if (sig === st.invSig) return;
            st.invSig = sig;
            this.seg.inv.push([e.id, Math.round(t), o]);
        },
        // armor: item names + the exact textures the game drew (resource packs and dyes included)
        sampleArmor(e, st, t) {
            let names = '';
            try { const a = e.inventory && e.inventory.armor; if (a) names = [0, 1, 2, 3].map(i => { const s = a[i]; return s && s.item ? String(s.item.name || '') : ''; }).join('|'); } catch (er) { return; }
            if (names === st.armorNames && !st.armorRetry) return;
            if (names !== st.armorNames) { st.armorNames = names; st.armorRetry = 12; st.armorAt = t + 150; }   // let the mesh put the new piece on first
            if (t < st.armorAt) return;
            const parts = names.split('|'), keys = ['', '', '', ''], slot = ['helmet', 'chestplate', 'leggings', 'boots'];
            let missing = false;
            for (let i = 0; i < 4; i++) {
                if (!parts[i]) continue;
                const m = e.mesh;
                let o = m && m.skinnedArmor && m.skinnedArmor[slot[i]];
                if (!o && m && m.armorMesh) o = m.armorMesh[slot[i]] || (i === 2 ? m.armorMesh.leggingsWaist : i === 3 ? m.armorMesh.leftBoots : null);
                const key = o ? this.captureTex(o, 'a') : null;
                if (key) keys[i] = key; else missing = true;
            }
            // record what we have now; if the game hasn't built a texture yet, keep looking for a few seconds and
            // record again once it shows up (meanwhile the viewer uses Miniblox's own armor files)
            const sig = names + '#' + keys.join('|');
            if (sig !== st.armorSig) { st.armorSig = sig; this.seg.armor.push([e.id, Math.round(t), parts, keys]); }
            if (missing && --st.armorRetry > 0) { st.armorAt = t + 700; return; }
            st.armorRetry = 0;
        },
        captureTex(o, prefix) {
            const mat = Array.isArray(o.material) ? o.material[0] : o.material, im = mat && mat.map && mat.map.image;
            if (!im || !im.width || im.width > 256) return null;
            try {
                const cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height;
                cv.getContext('2d').drawImage(im, 0, 0);
                const url = cv.toDataURL('image/png'), key = prefix + hashStr(url);
                if (!this.skinKeys.has(key)) { this.skinKeys.add(key); this.seg.skins[key] = url; }
                return key;
            } catch (er) { return null; }
        },
        captureSkin(e) {
            const m = e.mesh;
            if (!m || typeof m.traverse !== 'function') return null;
            let img = null;
            m.traverse(o => {
                if (img || !o.material || !(o.isSkinnedMesh || o.isMesh)) return;
                const mat = Array.isArray(o.material) ? o.material[0] : o.material;
                const im = mat && mat.map && mat.map.image;
                if (im && im.width && im.width === im.height && im.width >= 64 && im.width <= 512) img = im;
            });
            if (!img) return null;
            let url, slim = false;
            try {
                const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
                const c = cv.getContext('2d', { willReadFrequently: true }); c.drawImage(img, 0, 0);
                url = cv.toDataURL('image/png');
                const k = img.width / 64, d = c.getImageData(Math.floor(54 * k), Math.floor(20 * k), Math.max(1, Math.floor(2 * k)), Math.floor(12 * k)).data;
                let opaque = 0; for (let i = 3; i < d.length; i += 4) if (d[i] > 16) opaque++;
                slim = opaque === 0;
            } catch (err) { return null; }
            const key = 's' + hashStr(url);
            if (!this.skinKeys.has(key)) { this.skinKeys.add(key); this.seg.skins[key] = url; }
            return { key, slim };
        },
        // A static copy of a mob's own mesh (bind pose), so replays show real mob models.
        captureModel(e) {
            const root = e.mesh;
            if (!root || typeof root.traverse !== 'function' || !root.matrixWorld) return null;
            const M4 = root.matrixWorld.constructor;
            let inv; try { inv = new M4().copy(root.matrixWorld).invert(); } catch (er) { return null; }
            const parts = [], images = {};
            let verts = 0;
            const visible = o => { for (let x = o; x && x !== root.parent; x = x.parent) if (x.visible === false) return false; return true; };
            root.traverse(o => {
                if (!(o.isMesh || o.isSkinnedMesh) || o.isSprite || !o.geometry || !visible(o)) return;
                const geo = o.geometry, pos = geo.attributes && geo.attributes.position;
                if (!pos || pos.itemSize !== 3 || pos.isInterleavedBufferAttribute || pos.count > 20000) return;
                verts += pos.count;
                if (verts > 40000) return;
                const mat = Array.isArray(o.material) ? o.material[0] : o.material;
                const uv = geo.attributes.uv, idx = geo.index;
                const part = { p: new Float32Array(pos.array.slice(0, pos.count * 3)), m: new Float32Array(new M4().multiplyMatrices(inv, o.matrixWorld).elements) };
                if (uv && uv.itemSize === 2 && !uv.isInterleavedBufferAttribute) part.uv = new Float32Array(uv.array.slice(0, uv.count * 2));
                if (idx) part.i = new Uint32Array(idx.array);
                const c = mat && mat.color; part.c = c ? [c.r, c.g, c.b] : [1, 1, 1];
                part.side = mat && mat.side === 2 ? 2 : 0;
                const im = mat && mat.map && mat.map.image;
                if (im && part.uv && im.width && im.width <= 256 && im.height <= 256) {
                    try {
                        const cv = document.createElement('canvas'); cv.width = im.width; cv.height = im.height;
                        cv.getContext('2d').drawImage(im, 0, 0);
                        const url = cv.toDataURL('image/png'), key = 'm' + hashStr(url);
                        images[key] = url; part.tex = key;
                        part.flipY = mat.map.flipY !== false ? 1 : 0;
                        if (mat.map.repeat && mat.map.offset) part.uvx = [mat.map.repeat.x, mat.map.repeat.y, mat.map.offset.x, mat.map.offset.y];
                    } catch (er) { /* tainted or odd image: flat color */ }
                }
                parts.push(part);
            });
            if (!parts.length) return null;
            return { parts, images };
        },
        // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.
        scanChat(g, t) {
            try {
                const log = g.chat && g.chat.log;
                if (!Array.isArray(log)) return;
                const lastMsg = log[log.length - 1];
                if (log.length === this.chatLen && lastMsg === this.chatLast) return;
                this.chatLen = log.length; this.chatLast = lastMsg;
                for (const m of log) {
                    if (!m || typeof m !== 'object' || this.chatSeen.has(m)) continue;
                    this.chatSeen.add(m);
                    let txt = m.text;
                    if (txt && typeof txt !== 'string') txt = typeof txt.toString === 'function' ? txt.toString() : '';
                    txt = stripCodes(txt);
                    if (txt && txt !== '[object Object]') this.seg.chat.push([Math.round(t), txt.slice(0, 300)]);
                }
            } catch (e) {}
        },
        tick() {
            if (!this.active || this.paused) return;
            const t0 = performance.now();
            try { this.tickInner(); } finally { this.tickMs = (this.tickMs || 0) + performance.now() - t0; this.ticks = (this.ticks | 0) + 1; }
        },
        tickInner() {
            const g = Bridge.find();
            if (!g || !Bridge.inWorld() || g.world !== this.world) { this.stop('left the world'); return; }
            if (num(g.world.dimensionId, 0) !== this.dim) { this.stop('changed dimension'); return; }
            const t = this.t();
            FxRec.hook(g);
            this.sample();
            this.scanChat(g, t);
            if (t - this.lastChunkScan > 500) { this.lastChunkScan = t; try { this.scanChunks(); } catch (e) { WARN('chunk scan', e); } }
            if (t - this.lastSecond > 1000) {
                this.lastSecond = t;
                try { const w = g.world; this.seg.time.push([Math.round(t), num(w.worldTime, 6000), num(w.rainingStrength, 0), num(w.thunderingStrength, 0)]); } catch (e) {}
                UI.rec.update();
            }
            if (this.mode === 'clip') { if (t - this.lastFlush > 5000) this.rotate(); return; }
            if (t - this.lastFlush > 30000) this.flush(false);
            if (S.maxMinutes > 0 && t > S.maxMinutes * 60000) this.stop('time limit reached');
        },
        // clip buffer
        clipLen() { return clamp(+S.clipSeconds || 30, 5, 600) * 1000; },
        rotate() {
            FxRec.cut();
            const t = this.t(), seg = this.seg;
            seg.t1 = t; this.ring.push(seg); this.seg = this.newSeg(t); this.lastFlush = t;
            const keep = this.clipLen() + 6000;
            while (this.ring.length > 1 && this.ring[1].t0 < t - keep) this.absorb(this.ring.shift());
            const B = this.base;
            for (const [k, tt] of B.gone) if (tt < t - keep) { B.gone.delete(k); B.chunks.delete(k); }
        },
        // fold an expired slice into the base so its chunks, entities and textures stay known
        absorb(seg) {
            const B = this.base;
            for (const c of seg.chunks) B.chunks.set(ck(c.x, c.z), c);
            for (const l of seg.life) B.life.set(l[0], l[2]);
            for (const so of seg.skinOf) B.skinOf.set(so[0], so);
            for (const a of seg.armor) B.armor.set(a[0], a);
            for (const a of seg.inv || []) B.inv.set(a[0], a);
            Object.assign(B.skins, seg.skins); Object.assign(B.models, seg.models);
            for (const id in seg.ents) { const a = seg.ents[id]; if (a.length >= F) B.last.set(+id, a.slice(a.length - F)); }
            if (seg.time.length) B.time = seg.time[seg.time.length - 1];
            // blocks changed in the dropped slice: snapshot those chunks again so the base stays right
            for (let i = 0; i < seg.bxyz.length; i += 4) { const ci = this.chunks.get(ck(seg.bxyz[i] >> 4, seg.bxyz[i + 2] >> 4)); if (ci) ci.stale = true; }
            for (const [id, on] of B.life) if (!on) { B.life.delete(id); B.last.delete(id); B.skinOf.delete(id); B.armor.delete(id); B.inv.delete(id); }
        },
        async saveClip() {
            if (this.mode !== 'clip') return;
            if (!this.active) { UI.toast(S.clipOn ? 'Clips work a few seconds after you join' : 'Clips are off, turn them on in the Replay settings'); return; }
            if (this.saving) return;
            this.saving = true;
            try {
                const g = Bridge.game;
                this.rotate();
                const tNow = this.seg.t0, from = Math.max(0, tNow - this.clipLen()), B = this.base;
                const slices = this.ring.filter(x => x.t1 > from);
                if (!slices.length) { UI.toast('Nothing to save yet'); return; }
                const ids = new Set(), alive = new Map(B.life);
                for (const x of slices) { for (const id in x.ents) ids.add(+id); for (const l of x.life) { ids.add(l[0]); if (l[1] < from) alive.set(l[0], l[2]); } }
                const first = this.newSeg(0); first.t1 = 0;
                first.strings = this.strings.slice();
                for (const c of B.chunks.values()) first.chunks.push(Object.assign({}, c, { t: c.t - from }));
                for (const [id, on] of alive) if (on) { ids.add(id); first.life.push([id, -1, 1]); }
                for (const [id, fr] of B.last) if (alive.get(id)) { const a = fr.slice(); a[0] -= from; first.ents[id] = a; }
                for (const id of ids) { const st = this.ents.get(id); if (st) first.infos.push(st.info); }
                for (const so of B.skinOf.values()) first.skinOf.push(so);
                for (const a of B.armor.values()) first.armor.push([a[0], a[1] - from, a[2], a[3]]);
                for (const a of B.inv.values()) first.inv.push([a[0], a[1] - from, a[2]]);
                Object.assign(first.skins, B.skins); Object.assign(first.models, B.models);
                if (B.time) first.time.push([B.time[0] - from, B.time[1], B.time[2], B.time[3]]);
                const out = [first];
                for (const x of slices) {
                    const o = this.newSeg(x.t0 - from); o.t1 = x.t1 - from;
                    o.chunks = x.chunks.map(c => Object.assign({}, c, { t: c.t - from }));
                    o.bt = x.bt.map(v => v - from); o.bxyz = x.bxyz;
                    for (const id in x.ents) { const a = x.ents[id].slice(); for (let i = 0; i < a.length; i += F) a[i] -= from; o.ents[id] = a; }
                    o.life = x.life.map(l => [l[0], l[1] - from, l[2]]);
                    o.chat = x.chat.filter(c => c[0] >= from).map(c => [c[0] - from, c[1]]);
                    o.time = x.time.map(v => [v[0] - from, v[1], v[2], v[3]]);
                    o.infos = x.infos; o.skins = x.skins; o.skinOf = x.skinOf; o.models = x.models;
                    o.armor = x.armor.map(a => [a[0], a[1] - from, a[2], a[3]]);
                    o.inv = (x.inv || []).map(a => [a[0], a[1] - from, a[2]]);
                    o.fx = { h: x.fx.h.map((v, i) => i % 6 ? v : v - from), d: x.fx.d, c: x.fx.c };
                    out.push(o);
                }
                const id = uid(), server = Bridge.serverName(), si = (g && g.serverInfo) || {}, dur = Math.round(tNow - from);
                const meta = {
                    id, name: 'Clip, ' + server + ', ' + new Date().toLocaleString([], { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' }),
                    server, serverId: si.serverId || '', worldType: si.worldType || '', category: si.serverCategory || '',
                    created: Date.now() - dur, duration: dur, segs: out.length, bytes: 0, players: [...this.players], recorder: Bridge.playerName(),
                    selfId: g && g.player && g.player.id, dim: this.dim, version: VERSION, fmt: 3, status: 'done', kf: null, clip: true
                };
                await new Promise(r => requestAnimationFrame(r));
                const cv = [...document.querySelectorAll('canvas')].filter(c => !c.closest('#mbr-viewer,#mbr-ui,#yeti-root,#yeti-hud')).sort((a, b) => b.width * b.height - a.width * a.height)[0];
                if (cv) { const tb = thumbOf(cv); if (tb) meta.thumb = tb; }
                for (let i = 0; i < out.length; i++) { const gz = await gzip(Codec.encode(encSeg(out[i]))); await DB.putSeg(id, i, gz); meta.bytes += gz.byteLength; }
                await DB.putMeta(meta);
                requestPersist();
                Library.refresh();
                UI.toast('Clip saved: last ' + fmtTime(dur) + ', press ' + S.libraryKey + ' to watch it');
                LOG('clip saved', id, dur);
            } catch (e) { WARN('clip', e); UI.toast('Could not save the clip: ' + (e && e.message)); }
            finally { this.saving = false; }
        },
        flush(final) {
            FxRec.cut();
            const seg = this.seg, t = this.t(), idx = this.segIndex++;
            seg.t1 = t;
            this.seg = this.newSeg(t);
            this.lastFlush = t;
            const meta = this.meta;
            meta.duration = Math.max(meta.duration, Math.round(t));
            meta.segs = this.segIndex;
            if (final) meta.status = 'done';
            const enc = encSeg(seg);
            const snapshot = Object.assign({}, meta, { players: meta.players.slice() });
            this.flushing = this.flushing.then(async () => {
                const gz = await gzip(Codec.encode(enc));
                await DB.putSeg(meta.id, idx, gz);
                meta.bytes += gz.byteLength; snapshot.bytes = meta.bytes;
                await DB.putMeta(snapshot);
            }).catch(e => { WARN('save failed', e); UI.toast('Replay save failed: ' + (e && e.message), 6000, true); });
            return this.flushing;
        }
    }; }
    const Recorder = makeRecorder('main'), ClipRec = makeRecorder('clip');
    RECS.push(Recorder, ClipRec);

    // replay data
    function upperBoundT(arr, times, val) {   // first j with times[arr[j]] > val
        let lo = 0, hi = arr.length;
        while (lo < hi) { const m = (lo + hi) >> 1; if (times[arr[m]] > val) hi = m; else lo = m + 1; }
        return lo;
    }
    async function loadReplay(id, progress) {
        const meta = await DB.getMeta(id);
        if (!meta) throw new Error('Replay not found');
        const raw = await DB.getSegs(id);
        if (!raw.length) throw new Error('This replay has no saved data yet');
        const R = { id, meta, duration: meta.duration || 0, strings: [], ents: new Map(), chunkSnaps: new Map(), chat: [], time: [], skins: {}, models: {}, selfId: meta.selfId };
        const bts = [], bxs = [], fxs = [];
        for (let i = 0; i < raw.length; i++) {
            if (progress) progress(i / raw.length, 'Loading replay');
            let seg;
            try { seg = Codec.decode(await gunzip(raw[i])); } catch (e) { WARN('bad segment', i, e); continue; }
            for (const s of seg.strings || []) R.strings.push(s);
            for (const c of seg.chunks || []) { const k = ck(c.x, c.z); let l = R.chunkSnaps.get(k); if (!l) R.chunkSnaps.set(k, l = []); l.push(c); }
            if (seg.bt && seg.bt.length) { bts.push(seg.bt); bxs.push(seg.bxyz); }
            if (seg.fx && seg.fx.h.length) fxs.push(seg.fx);
            for (const inf of seg.infos || []) if (!R.ents.has(inf.id)) R.ents.set(inf.id, { info: inf, parts: [], life: [] });
            for (const k in seg.ents || {}) { const E = R.ents.get(+k); if (E) E.parts.push(seg.ents[k]); }
            for (const [eid, t, on] of seg.life || []) { const E = R.ents.get(eid); if (E) E.life.push([t, on]); }
            for (const [eid, key, slim] of seg.skinOf || []) { const E = R.ents.get(eid); if (E) { E.info.skin = key; E.info.slim = slim; } }
            for (const a of seg.armor || []) { const E = R.ents.get(a[0]); if (E) (E.armor || (E.armor = [])).push([a[1], a[2], a[3]]); }
            for (const a of seg.inv || []) { const E = R.ents.get(a[0]); if (E) (E.inv || (E.inv = [])).push([a[1], a[2]]); }
            Object.assign(R.skins, seg.skins || {});
            Object.assign(R.models, seg.models || {});
            for (const c of seg.chat || []) R.chat.push(c);
            for (const c of seg.time || []) R.time.push(c);
            R.duration = Math.max(R.duration, seg.t1 || 0);
            await sleep(0);
        }
        // block events -> one flat list + per-chunk index lists (already in time order)
        let total = 0; for (const b of bts) total += b.length;
        R.blockT = new Float32Array(total); R.blockXYZ = new Int32Array(total * 4);
        let o = 0;
        for (let i = 0; i < bts.length; i++) { R.blockT.set(bts[i], o); R.blockXYZ.set(bxs[i], o * 4); o += bts[i].length; }
        const byChunk = new Map();
        for (let i = 0; i < total; i++) {
            const k = ck(R.blockXYZ[i * 4] >> 4, R.blockXYZ[i * 4 + 2] >> 4);
            let a = byChunk.get(k); if (!a) byChunk.set(k, a = []); a.push(i);
        }
        R.blocksByChunk = new Map();
        for (const [k, a] of byChunk) R.blocksByChunk.set(k, Int32Array.from(a));
        for (const l of R.chunkSnaps.values()) l.sort((a, b) => a.t - b.t);
        // entities: concat samples, life intervals, walk distance, body yaw
        for (const [eid, E] of R.ents) {
            let n = 0; for (const p of E.parts) n += p.length;
            const d = new Float32Array(n); let off = 0;
            for (const p of E.parts) { d.set(p, off); off += p.length; }
            E.parts = null; E.data = d; E.n = Math.floor(n / F);
            if (!E.n) { R.ents.delete(eid); continue; }
            const iv = []; let open = null;
            E.life.sort((a, b) => a[0] - b[0]);
            for (const [t, on] of E.life) { if (on) { if (open == null) open = t; } else if (open != null) { iv.push([open, t]); open = null; } }
            if (open != null) iv.push([open, Infinity]);
            if (!iv.length) iv.push([d[0], Infinity]);
            E.iv = iv;
            if (E.armor) E.armor.sort((x, y) => x[0] - y[0]);
            if (E.inv) E.inv.sort((x, y) => x[0] - y[0]);
            prepEntity(E, (meta.fmt | 0) >= 3 ? 24 : 46);
        }
        R.time.sort((a, b) => a[0] - b[0]);
        R.chat.sort((a, b) => a[0] - b[0]);
        if (!R.duration) R.duration = 1000;
        R.fx = fxs.length ? joinFx(fxs) : null;
        return R;
    }
    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.
    // all particles of a replay in the order they show up
    function joinFx(list) {
        const all = []; let rows = 0;
        for (const s of list) { let r = 0; for (let i = 0; i < s.h.length; i += 6) { const n = s.h[i + 4]; all.push({ t: s.h[i], end: s.h[i] + s.d[(r + n - 1) * 6] * 50, x: s.h[i + 1], y: s.h[i + 2], z: s.h[i + 3], row: rows + r, n, bit: s.h[i + 5] }); r += n; } rows += r; }
        const d = new Int16Array(rows * 6), c = new Uint8Array(rows * 4); let o = 0;
        for (const s of list) { d.set(s.d, o * 6); c.set(s.c, o * 4); o += s.d.length / 6; }
        all.sort((a, b) => a.t - b.t);
        // the most there are at once, that's how much room the viewer makes
        const most = [0, 0];
        for (const bit of [0, 1]) {
            const ends = all.filter(p => p.bit === bit), starts = ends.map(p => p.t); ends.sort((a, b) => a.end - b.end);
            for (let i = 0, j = 0; i < starts.length; i++) { while (ends[j].end <= starts[i]) j++; most[bit] = Math.max(most[bit], i - j + 1); }
        }
        let long = 0; for (const p of all) long = Math.max(long, p.end - p.t);
        return { all, d, c, most, long };
    }
    // cumulative horizontal distance (limb swing) + MC-style body yaw that lags the head
    // evens out the small steps between samples. Replays from before 1.7 need more of it
    function smoothPath(E, sigma) {
        const d = E.data, n = E.n, W = sigma * 2.5, o = new Float32Array(n * 5), CH = [1, 2, 3, 4, 5];
        for (let i = 0; i < n; i++) {
            const p = i * F, t = d[p], sum = [0, 0, 0, 0, 0]; let w = 0;
            const add = j => {
                const q = j * F, dt = d[q] - t, span = Math.min(60, (j + 1 < n ? d[q + F] - d[q] : 50)) + Math.min(60, (j > 0 ? d[q] - d[q - F] : 50));
                const k = Math.exp(-dt * dt / (2 * sigma * sigma)) * Math.max(1, span); w += k;
                for (let c = 0; c < 3; c++) sum[c] += k * (d[q + CH[c]] - d[p + CH[c]]);
                sum[3] += k * wrapPi(d[q + 4] - d[p + 4]); sum[4] += k * (d[q + 5] - d[p + 5]);
            };
            const far = (a, b) => Math.abs(d[a * F + 1] - d[b * F + 1]) + Math.abs(d[a * F + 2] - d[b * F + 2]) + Math.abs(d[a * F + 3] - d[b * F + 3]) > 4;   // teleports stay sharp
            add(i);
            for (let j = i - 1; j >= 0 && t - d[j * F] < W && !far(j, j + 1); j--) add(j);
            for (let j = i + 1; j < n && d[j * F] - t < W && !far(j, j - 1); j++) add(j);
            for (let c = 0; c < 5; c++) o[i * 5 + c] = sum[c] / w;
        }
        for (let i = 0; i < n; i++) for (let c = 0; c < 5; c++) d[i * F + CH[c]] += o[i * 5 + c];
    }
    function prepEntity(E, sigma) {
        const d = E.data, n = E.n;
        if (n > 2) smoothPath(E, sigma);
        E.cum = new Float32Array(n); E.spd = new Float32Array(n); E.hit = new Float32Array(n);
        let body = null, cum = 0;
        for (let i = 0; i < n; i++) {
            const o = i * F, head = d[o + 4];
            if (i > 0) {
                const p = o - F, dx = d[o + 1] - d[p + 1], dz = d[o + 3] - d[p + 3], dt = Math.max(1, d[o] - d[p]);
                const dist = Math.hypot(dx, dz);
                if (dist < 5) cum += dist;
                E.cum[i] = cum;
                if (body == null) body = head;
                const speed = dist / dt * 1000;
                if (speed > 0.5 && dist < 5) {
                    let mv = Math.atan2(-dx, -dz);
                    if (Math.abs(wrapPi(mv - head)) > 1.9) mv = wrapPi(mv + Math.PI);    // walking backwards
                    body = lerpAngle(body, mv, clamp(dt / 200, 0, 1));
                }
                const diff = wrapPi(head - body);
                if (Math.abs(diff) > 0.87) body = head - Math.sign(diff) * 0.87;
            } else body = head;
            d[o + 6] = body;
            // when this punch began, so the arm starts its swing at the start
            E.hit[i] = d[o + 7] & FL.PUNCH ? (i > 0 && d[o - F + 7] & FL.PUNCH && d[o] - d[o - F] < 400 ? E.hit[i - 1] : d[o]) : -1;
        }
        // walking speed over the last and next eighth of a second, for how far the legs swing
        for (let i = 0, a = 0, b = 0; i < n; i++) {
            const t = d[i * F];
            while (a < i && d[a * F] < t - 125) a++;
            while (b < n - 1 && d[b * F] < t + 125) b++;
            const len = d[b * F] - d[a * F];
            E.spd[i] = len > 0 ? (E.cum[b] - E.cum[a]) / Math.max(100, len) * 1000 : 0;
        }
    }
    // a curve through the samples instead of straight lines, so nobody changes direction with a jerk.
    // It never swings past a sample, or feet would dip into the ground.
    function curve(d, a, b, c, u, dt, angle) {
        const D = angle ? wrapPi(d[b + c] - d[a + c]) : d[b + c] - d[a + c], s = D / dt;
        const slope = (p, q) => { const g = d[q] - d[p]; return g > 0 && g < 160 ? (angle ? wrapPi(d[q + c] - d[p + c]) : d[q + c] - d[p + c]) / g : 0; };
        const lim = (l, r) => l * r <= 0 ? 0 : Math.sign(l) * Math.min(Math.abs(l + r) / 2, 3 * Math.min(Math.abs(l), Math.abs(r)));
        const m0 = a >= F ? lim(slope(a - F, a), s) : s, m1 = b + F < d.length ? lim(s, slope(b, b + F)) : s;
        const u2 = u * u, u3 = u2 * u;
        return d[a + c] + (u3 - 2 * u2 + u) * dt * m0 + (3 * u2 - 2 * u3) * D + (u3 - u2) * dt * m1;
    }
    function entityAlive(E, t) {
        for (const [a, b] of E.iv) if (t >= a && t <= b) return true;
        return false;
    }
    // interpolated entity state at time t into out (F values) + limb swing; false if not present
    function entityState(E, t, out) {
        if (!entityAlive(E, t)) return false;
        const d = E.data, n = E.n;
        let lo = 0, hi = n - 1;
        if (t <= d[0]) hi = 0;
        else if (t >= d[(n - 1) * F]) lo = hi = n - 1;
        else { while (hi - lo > 1) { const m = (lo + hi) >> 1; if (d[m * F] <= t) lo = m; else hi = m; } }
        const a = lo * F;
        if (lo === hi || t <= d[a]) {
            for (let i = 0; i < F; i++) out[i] = d[a + i];
            out.limb = E.cum[lo]; out.speed = E.spd[lo]; out.hit = E.hit[lo];
            return true;
        }
        const b = hi * F, ta = d[a], tb = d[b], u = clamp((t - ta) / Math.max(1, tb - ta), 0, 1);
        out[0] = t;
        const gap = tb - ta, still = gap > 160;   // a long gap means nothing moved
        for (const c of [1, 2, 3]) out[c] = still ? lerp(d[a + c], d[b + c], u) : curve(d, a, b, c, u, gap, false);
        if (Math.abs(d[b + 1] - d[a + 1]) + Math.abs(d[b + 3] - d[a + 3]) > 8) { out[1] = d[b + 1]; out[2] = d[b + 2]; out[3] = d[b + 3]; } // teleport
        out[4] = still ? lerpAngle(d[a + 4], d[b + 4], u) : curve(d, a, b, 4, u, gap, true); out[5] = still ? lerp(d[a + 5], d[b + 5], u) : curve(d, a, b, 5, u, gap, false); out[6] = lerpAngle(d[a + 6], d[b + 6], u);
        out[7] = d[(u < 0.5 ? a : b) + 7]; out[8] = lerp(d[a + 8], d[b + 8], u); out[9] = d[a + 9]; out[10] = lerp(d[a + 10], d[b + 10], u); out[11] = d[a + 11];
        out.limb = lerp(E.cum[lo], E.cum[hi], u);
        out.speed = lerp(E.spd[lo], E.spd[hi], u); out.hit = E.hit[u < 0.5 ? lo : hi];
        return true;
    }
    function worldTimeAt(R, t) {
        const T = R.time;
        if (!T.length) return { tod: 6000, rain: 0, thunder: 0 };
        if (t <= T[0][0]) return { tod: T[0][1], rain: T[0][2] || 0, thunder: T[0][3] || 0 };
        let lo = 0, hi = T.length - 1;
        if (t >= T[hi][0]) { const l = T[hi]; return { tod: l[1] + (t - l[0]) / 50, rain: l[2] || 0, thunder: l[3] || 0 }; }
        while (hi - lo > 1) { const m = (lo + hi) >> 1; if (T[m][0] <= t) lo = m; else hi = m; }
        const A = T[lo], B = T[hi], u = (t - A[0]) / Math.max(1, B[0] - A[0]);
        const jump = Math.abs(B[1] - A[1]) > 400;
        return { tod: jump ? A[1] + (t - A[0]) / 50 : lerp(A[1], B[1], u), rain: lerp(A[2] || 0, B[2] || 0, u), thunder: lerp(A[3] || 0, B[3] || 0, u) };
    }

    // chunk state at t
    function decodeCell(c) {
        const out = new Uint16Array(4096), bpe = c.b;
        if (!bpe || !c.d || !c.d.byteLength) return out;
        const u8 = c.d.byteOffset % 4 === 0 ? c.d : c.d.slice();
        const w = new Uint32Array(u8.buffer, u8.byteOffset, u8.byteLength >> 2);
        const vpl = Math.floor(64 / bpe), mask = bpe >= 32 ? 0xffffffff : (1 << bpe) - 1, aligned = bpe <= 16 && 32 % bpe === 0;
        const pal = c.p && c.p.length ? c.p : null;
        for (let i = 0; i < 4096; i++) {
            let v;
            if (aligned) { const bit = i * bpe; v = (w[bit >>> 5] >>> (bit & 31)) & mask; }
            else {
                const L = Math.floor(i / vpl), off = (i - L * vpl) * bpe;
                if (off >= 32) v = (w[L * 2 + 1] >>> (off - 32)) & mask;
                else { v = w[L * 2] >>> off; if (off + bpe > 32) v |= w[L * 2 + 1] << (32 - off); v &= mask; }
            }
            out[i] = pal ? (pal[v] || 0) : v;
        }
        return out;
    }
    const cellToProto = c => ({ y: c.y, bitsPerEntry: c.b, bitArray: c.d, palette: c.p || [], blockRefCount: c.r });
    // which snapshot + how many block events apply to chunk k at time t
    function chunkStateKey(R, k, t) {
        const list = R.chunkSnaps.get(k);
        let si = 0;
        for (let i = 1; i < list.length; i++) if (list[i].t <= t) si = i; else break;
        const snap = list[si], evs = R.blocksByChunk.get(k);
        let a = 0, b = 0;
        if (evs) { a = upperBoundT(evs, R.blockT, snap.t); b = Math.max(a, upperBoundT(evs, R.blockT, t)); }
        return { si, a, b, snap, evs, t, e: Edits.stateFor(k, t) };
    }
    function buildChunkData(R, k, st) {
        const snap = st.snap;
        const cells = snap.cells.map(cellToProto);
        if (st.b > st.a) {
            const mod = new Map();
            for (let j = st.a; j < st.b; j++) {
                const i = st.evs[j], x = R.blockXYZ[i * 4], y = R.blockXYZ[i * 4 + 1], z = R.blockXYZ[i * 4 + 2], id = R.blockXYZ[i * 4 + 3];
                if (y < 0 || y > 255) continue;
                const cy = y >> 4;
                let arr = mod.get(cy);
                if (!arr) { const base = snap.cells.find(c => (c.y >> 4) === cy); arr = base ? decodeCell(base) : new Uint16Array(4096); mod.set(cy, arr); }
                arr[((y & 15) << 8) | ((z & 15) << 4) | (x & 15)] = id;
            }
            for (const [cy, arr] of mod) {
                let cnt = 0; for (let i = 0; i < 4096; i++) if (arr[i] !== 0) cnt++;
                const ix = cells.findIndex(c => (c.y >> 4) === cy);
                const proto = { y: cy * 16, bitsPerEntry: 16, bitArray: new Uint8Array(arr.buffer), palette: [], blockRefCount: cnt };
                if (cnt === 0) { if (ix >= 0) cells.splice(ix, 1); }
                else if (ix >= 0) cells[ix] = proto; else cells.push(proto);
            }
        }
        const [x, z] = k.split(',').map(Number);
        if (st.e) Edits.apply(k, cells, st.t);
        const cd = { x, z, cells, tileEntities: [] };
        if (snap.bio && snap.bio.length) cd.biomes = Array.from(snap.bio);
        return cd;
    }

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    // mesher
    // Our own copies of the game's chunk-mesher worker. Every worker holds every chunk; mesh
    // jobs go to whichever worker is idle. Messages follow the game's ChunkRenderWorker protocol.
    const MSG = { NEW_CHUNK: 1, GENERATE_GEOMETRY: 2, BLOCK_UPDATE: 3, RESET: 4, ENABLE_FAST_RENDER: 5, SET_LIGHTING_MODE: 6, SET_WASM_MESHER: 7, UNLOAD_CHUNK: 8, SET_QUAD_MERGING: 10 };
    const Mesher = {
        workers: [], idle: [], ready: [], queue: new Map(), gen: 1, onResult: null, url: null, errors: 0, jobs: 0, inflight: new Map(), seq: 0, done: new Map(),
        warmP: null, killT: 0, waitMs: 0, requeued: 0,
        /** start the workers early and keep them: the game's WebAssembly mesher takes several seconds to load,
         *  and chunks handed over before it is ready go down a much slower path that stalled big replays */
        warm(idleMs) {
            clearTimeout(this.killT);
            if (idleMs) this.killT = setTimeout(() => this.kill(), idleMs);
            if (this.warmP) return this.warmP;
            const p = this.warmP = (async () => {
                this.url = this.url || await Assets.find('ChunkRenderWorker');
                if (!this.url) throw new Error('Chunk mesher worker not found in the game bundle');
                if (this.warmP !== p) return false;
                const n = clamp((navigator.hardwareConcurrency || 4) - 1, 2, 8);
                for (let i = 0; i < n; i++) {
                    const w = new Worker(this.url, { type: 'module', name: 'mbreplay-mesher-' + i });
                    w.addEventListener('message', ev => { if (this.workers[i] === w) this.onMsg(i, ev.data); });
                    w.addEventListener('error', ev => { this.errors++; WARN('mesher error', ev.message || ev); });
                    w.postMessage({ type: MSG.ENABLE_FAST_RENDER, enable: false });
                    w.postMessage({ type: MSG.SET_LIGHTING_MODE, mode: 2 });
                    w.postMessage({ type: MSG.SET_QUAD_MERGING, enable: false });
                    w.postMessage({ type: MSG.SET_WASM_MESHER, enable: true });
                    this.workers.push(w); this.idle.push(true); this.ready.push(false); this.inflight.set(i, []);
                }
                return true;
            })();
            p.catch(e => { if (this.warmP === p) this.warmP = null; WARN('mesher start', e); });
            return p;
        },
        async start(onResult, progress) {
            this.reset();
            await this.warm(0);
            const st = now();
            while (this.ready.some(r => !r) && now() - st < 25000) {
                if (progress) progress(this.ready.filter(Boolean).length, this.ready.length);
                await sleep(40);
            }
            this.waitMs = Math.round(now() - st);
            this.onResult = onResult;
        },
        // forget every chunk but keep the workers (and their loaded mesher) for the next replay
        reset() {
            this.onResult = null; this.queue.clear(); this.done.clear(); this.gen++; this.hold = false;
            this.all({ type: MSG.RESET });
        },
        stop() { this.reset(); clearTimeout(this.killT); this.killT = setTimeout(() => this.kill(), 180000); },
        kill() {
            clearTimeout(this.killT);
            for (const w of this.workers) { try { w.terminate(); } catch (e) {} }
            this.workers = []; this.idle = []; this.ready = []; this.warmP = null;
            this.queue.clear(); this.inflight.clear(); this.done.clear(); this.gen++;
        },
        all(msg) { for (const w of this.workers) w.postMessage(msg); },
        loadChunk(cd) { this.all({ type: MSG.NEW_CHUNK, chunkData: cd }); },
        unload(x, z) { this.all({ type: MSG.UNLOAD_CHUNK, x, z }); this.queue.delete(ck(x, z)); this.done.delete(ck(x, z)); },
        block(x, y, z, id) { this.all({ type: MSG.BLOCK_UPDATE, update: { x, y, z, id } }); },
        request(x, z, prio) { const k = ck(x, z), o = this.queue.get(k); this.queue.set(k, { x, z, prio: Math.max(prio || 0, o ? o.prio || 0 : 0) }); },
        busy() { let n = this.queue.size; for (const l of this.inflight.values()) for (const j of l) if (j.gen === this.gen) n++; return n; },
        isQueued(x, z) { const k = ck(x, z); if (this.queue.has(k)) return true; for (const l of this.inflight.values()) for (const j of l) if (j.k === k && j.gen === this.gen) return true; return false; },
        hold: false,   // true while chunk data is still being handed to the workers: mesh each chunk once, after its neighbours arrived
        pump(focusX, focusZ) {
            this.fx = focusX; this.fz = focusZ;
            if (this.hold) return;
            const tn = now();
            // a chunk stuck behind a slow job for a long time goes to another worker as well
            for (const l of this.inflight.values()) {
                const j = l[0];
                if (j && !j.again && j.gen === this.gen && tn - j.at > 6000) {
                    j.again = true; this.requeued++;
                    if (!this.queue.has(j.k)) { const [x, z] = j.k.split(',').map(Number); this.queue.set(j.k, { x, z, prio: 3 }); }
                }
            }
            for (let i = 0; i < this.workers.length; i++) {
                if (!this.idle[i] || !this.queue.size) continue;
                let best = null, bk = null, bd = Infinity;
                for (const [k, j] of this.queue) {
                    // nearest first; changes over time first; chunks that were never drawn before ones that were
                    const d = (j.x + 0.5 - focusX) ** 2 + (j.z + 0.5 - focusZ) ** 2 - (j.prio || 0) * 1000 - (this.done.has(k) ? 0 : 1000);
                    if (d < bd) { bd = d; best = j; bk = k; }
                }
                this.queue.delete(bk);
                this.idle[i] = false;
                this.inflight.get(i).push({ k: bk, seq: ++this.seq, gen: this.gen, at: tn });
                this.jobs++;
                this.workers[i].postMessage({ type: MSG.GENERATE_GEOMETRY, x: best.x, z: best.z, generation: this.gen });
            }
        },
        onMsg(i, d) {
            if (!d) return;
            if (d.wasmReady) { this.ready[i] = true; return; }
            if (d.chunkProcessed || d.modBlocksReady || !('result' in d)) return;
            const l = this.inflight.get(i) || [], job = l.shift();
            this.idle[i] = !l.length;
            if (this.queue.size && this.fx != null) Promise.resolve().then(() => this.pump(this.fx, this.fz));   // keep workers busy between frames
            if (d.generation !== this.gen || !d.result || !this.onResult) return;
            // two workers can mesh the same chunk; never let an older job overwrite a newer one
            if (job) { if ((this.done.get(job.k) || 0) > job.seq) return; this.done.set(job.k, job.seq); }
            try { this.onResult(d.result); } catch (e) { WARN('mesh upload', e); }
        }
    };

    // shaders
    // Same lighting model as the game's world material: x = sky light, y = block light, z = AO * face shade.
    const GLSL_ANIM = `
float animationFrame(float t, vec2 anim) {
  float frames = floor(anim.x + 0.5);
  float ticks = floor(anim.y + 0.5);
  if (frames < 1.5 || ticks < 0.5) return 0.0;
  float stepIndex = floor((floor(t + 0.5) + 0.5) / ticks);
  float frame = stepIndex - frames * floor((stepIndex + 0.5) / frames);
  if (frame >= frames) frame -= frames;
  if (frame < 0.0) frame += frames;
  return frame;
}`;
    // Lighting shared by terrain and entities. The game draws terrain with MeshLambertMaterial
    // (ambient + sun + moon lights, divided by π) and then multiplies by its light-level brightness;
    // everything stays in linear sRGB with no output conversion, so the viewer does the same.
    const GLSL_LIGHT = `
uniform float uAmbI, uSunI, uMoonI;
uniform vec3 uSunDir, uSunCol;
vec3 lambert(vec3 n) {
  return (vec3(uAmbI) + uSunI * max(dot(n, uSunDir), 0.0) * uSunCol + uMoonI * max(dot(n, -uSunDir), 0.0)) * 0.3183099;
}`;
    const WORLD_VS = `
attribute vec4 acolor;
attribute vec3 alight;
attribute vec2 aanim;
varying vec2 vUv;
varying vec4 vColor;
varying vec3 vLight;
varying vec2 vAnim;
varying vec3 vNormal;
varying float vDepth;
void main() {
  vUv = uv; vColor = acolor; vLight = alight; vAnim = aanim; vNormal = normal;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
    const WORLD_FS = `
uniform sampler2D atlas;
uniform float uTime, uSun, uAmbient, uTileV, uFogNear, uFogFar, uAlphaTest;
uniform vec3 uFogColor, uSkyTint;
uniform vec4 uBlockTint;
varying vec2 vUv;
varying vec4 vColor;
varying vec3 vLight;
varying vec2 vAnim;
varying vec3 vNormal;
varying float vDepth;
${GLSL_ANIM}
${GLSL_LIGHT}
void main() {
  float fr = animationFrame(uTime, vAnim);
  vec4 c = texture2D(atlas, vUv + vec2(0.0, -uTileV * fr)) * vColor;
  if (c.a < uAlphaTest) discard;
  float nl = length(vNormal);
  c.rgb *= lambert(nl > 0.01 ? vNormal / nl : vec3(0.0));
  vec3 sky = vLight.x * uSun * uSkyTint;
  float lit = vLight.y;
  vec3 blk = lit * uBlockTint.w * mix(uBlockTint.rgb, vec3(1.0), lit * lit);
  c.rgb *= (uAmbient + (1.0 - uAmbient) * max(sky, blk)) * vLight.z;
  c.rgb = mix(c.rgb, uFogColor, smoothstep(uFogNear, uFogFar, vDepth));
  gl_FragColor = c;
}`;
    const ENT_VS = `
varying vec2 vUv;
varying vec3 vN;
varying float vDepth;
void main() {
  vUv = uv;
  vN = normalize(mat3(modelMatrix) * normal);
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
    const ENT_FS = `
uniform sampler2D map;
uniform float uHasMap, uAlphaTest, uHurt, uFogNear, uFogFar, uOpacity;
uniform vec3 uColor, uFogColor, uTint;
varying vec2 vUv;
varying vec3 vN;
varying float vDepth;
${GLSL_LIGHT}
void main() {
  vec4 c = uHasMap > 0.5 ? texture2D(map, vUv) : vec4(1.0);
  c.rgb *= uColor;
  if (c.a < uAlphaTest) discard;
  c.rgb *= lambert(normalize(vN)) * uTint;
  c.rgb = mix(c.rgb, vec3(1.0, 0.15, 0.1), uHurt);
  c.rgb = mix(c.rgb, uFogColor, smoothstep(uFogNear, uFogFar, vDepth));
  gl_FragColor = vec4(c.rgb, (uAlphaTest > 0.0 ? 1.0 : c.a) * uOpacity);
}`;
    const FX_VS = `
attribute vec2 aOff;
attribute vec4 aCol;
varying vec2 vUv;
varying vec4 vCol;
void main() {
  vUv = uv; vCol = aCol;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  mv.xy += aOff;
  gl_Position = projectionMatrix * mv;
}`;
    const FX_FS = `
uniform sampler2D map;
varying vec2 vUv;
varying vec4 vCol;
void main() {
  vec4 c = texture2D(map, vUv) * vCol;
  if (c.a < 0.01) discard;
  gl_FragColor = c;
}`;
    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.
    const BIT_VS = `
attribute vec3 aCol;
varying vec2 vUv;
varying vec3 vN, vCol;
varying float vDepth;
void main() {
  vUv = uv; vN = normal; vCol = aCol;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;
    const BIT_FS = `
uniform sampler2D map;
uniform float uFogNear, uFogFar;
uniform vec3 uFogColor;
varying vec2 vUv;
varying vec3 vN, vCol;
varying float vDepth;
${GLSL_LIGHT}
void main() {
  vec4 c = texture2D(map, vUv);
  if (c.a < 0.1) discard;
  c.rgb *= vCol * lambert(normalize(vN));
  gl_FragColor = vec4(mix(c.rgb, uFogColor, smoothstep(uFogNear, uFogFar, vDepth)), 1.0);
}`;
    const SKY_VS = `
varying vec3 vDir;
void main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`;
    // the game's atmosphere dome, plus its sun and moon and the stars
    const SKY_FS = `
uniform vec3 horizonColor, zenithColor, sunGlowColor, sunDirection;
uniform float dayFactor, horizonDip, uFlat, uStars, uSunVis, uMoonVis;
varying vec3 vDir;
float skyHash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float hash3(vec3 p) { p = fract(p * 0.3183099 + 0.1); p *= 17.0; return fract(p.x * p.y * p.z * (p.x + p.y + p.z)); }
void main() {
  vec3 dir = normalize(vDir);
  vec3 color = horizonColor;
  if (uFlat < 0.5) {
    float height = clamp((dir.y + horizonDip) / (1.0 + horizonDip), 0.0, 1.0);
    float horizonBlend = pow(1.0 - height, 3.0);
    color = mix(zenithColor, horizonColor, horizonBlend);
    float sunAmount = clamp(dot(dir, sunDirection), 0.0, 1.0);
    color += sunGlowColor * (pow(sunAmount, 8.0) * (0.15 + 0.45 * horizonBlend) + pow(sunAmount, 250.0) * 0.55);
    float moonAmount = clamp(dot(dir, -sunDirection), 0.0, 1.0);
    color += vec3(0.45, 0.5, 0.6) * pow(moonAmount, 200.0) * 0.3 * (1.0 - dayFactor);
  }
  if (uStars > 0.01 && dir.y > -0.05) color += vec3(step(0.999, hash3(floor(dir * 300.0)))) * uStars * 0.9;
  vec3 up = abs(sunDirection.y) > 0.99 ? vec3(1.0, 0.0, 0.0) : vec3(0.0, 1.0, 0.0);
  vec3 tu = normalize(cross(up, sunDirection)); vec3 tv = cross(sunDirection, tu);
  float s = dot(dir, sunDirection);
  if (s > 0.0) { vec2 q = vec2(dot(dir, tu), dot(dir, tv)) / s; if (max(abs(q.x), abs(q.y)) < 0.07) color = mix(color, vec3(1.0, 0.95, 0.62), uSunVis); }
  if (s < 0.0) { vec2 q = vec2(dot(dir, tu), dot(dir, tv)) / -s; if (max(abs(q.x), abs(q.y)) < 0.055) color = mix(color, vec3(0.78, 0.8, 0.86), uMoonVis); }
  color += (skyHash(gl_FragCoord.xy) + skyHash(gl_FragCoord.xy + 17.31) - 1.0) / 255.0;
  gl_FragColor = vec4(color, 1.0);
}`;

    // Day / night the way the game computes it: sun, moon and ambient light strength, light-level
    // tints, sky dome and fog colors, from the world time, rain, thunder and dimension.
    const srgbLin = x => (x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4));
    const hexLin = v => [srgbLin(((v >> 16) & 255) / 255), srgbLin(((v >> 8) & 255) / 255), srgbLin((v & 255) / 255)];
    const SKYC = { sunset: [0xf0, 0x91, 0x5a], day: [0xad, 0xd8, 0xe6], night: [0x15, 0x1b, 0x54] };
    const LIN = {
        rain: hexLin(0x6b7280), zen0: hexLin(0x2e3d6b), zenDay: hexLin(0x6fa8dc), zenNight: hexLin(0x06081e),
        glow0: hexLin(0xff9a5c), glowDay: hexLin(0xfff3d6), glowNight: hexLin(0x10142e), high: hexLin(0x03040e), sunCol: hexLin(0xffffb4)
    };
    const smooth = (e0, e1, x) => { const u = clamp((x - e0) / (e1 - e0), 0, 1); return u * u * (3 - 2 * u); };
    const mix3 = (a, b, u) => [lerp(a[0], b[0], u), lerp(a[1], b[1], u), lerp(a[2], b[2], u)];
    function skyParams(tod, rain, thunder, dim, camY) {
        rain = clamp(rain || 0, 0, 1); thunder = clamp(thunder || 0, 0, 1); dim = dim | 0;
        const daylight = dim === 0 || dim === 2;
        const ang = daylight ? tod * Math.PI / 12000 : 0;
        const ox = Math.cos(ang), oy = Math.sin(ang);
        const storm = (1 - rain * 5 / 16) * (1 - thunder * 5 / 16);
        const c = (oy / 2 + 0.5) * storm;
        const r = smooth(0.56, 0.8, c), i = 1 - smooth(0.34, 0.5, c), a = Math.max(0, 1 - r - i);
        const o = daylight ? [1.12, 0.84, 0.62] : [1, 1, 1];
        const skyTint = [r + i * 0.6 + a * o[0], r + i * 0.9 + a * o[1], r + i * 1.75 + a * o[2]];
        const blockTint = [1, 0.72, 0.42, 1 + 0.6 * (1 - smooth(0.3, 0.7, c))];
        const e = Math.pow(Math.abs(oy), 0.3) * 100, T = oy > 0 ? SKYC.day : SKYC.night, N = SKYC.sunset;
        let hor = [0, 1, 2].map(k => srgbLin(Math.round(N[k] + (T[k] - N[k]) * e / 100) / 255));
        if (rain > 0) { hor = mix3(hor, LIN.rain, rain * 0.7); hor = hor.map(x => x * (1 - 0.35 * thunder)); }
        if (dim === 2) hor = mix3(hor, oy > 0 ? [0.78, 0.9, 1] : [0.2, 0.2, 0.38], 0.45);
        const t = clamp(e / 100, 0, 1);
        let zen = mix3(LIN.zen0, oy > 0 ? LIN.zenDay : LIN.zenNight, t);
        let glow = mix3(LIN.glow0, oy > 0 ? LIN.glowDay : LIN.glowNight, t);
        if (rain > 0) { zen = mix3(zen, LIN.rain, rain * 0.7); glow = mix3(glow, LIN.rain, rain * 0.85); }
        if (dim === 2) zen = mix3(zen, oy > 0 ? [0.45, 0.68, 1] : [0.2, 0.2, 0.38], 0.45);
        const hi = clamp(((camY == null ? 64 : camY) - 64) / (256 - 64), 0, 1);
        zen = mix3(zen, LIN.high, hi);
        return {
            sunI: c, daylight: daylight ? c : 1, moonI: 0.5 - c / 2, ambI: 1.5 + 0.5 * c, sunDir: [ox, oy, 0], sunCol: LIN.sunCol,
            sunLight: 0.18 + 0.82 * c, ambient: dim === -1 ? 0.5497 : 0.035, skyTint, blockTint,
            hor, zen, glow, dayFactor: clamp(oy * 2 + 0.5, 0, 1), dip: hi * 0.3, flat: !daylight,
            stars: daylight ? (1 - smooth(-0.12, 0, oy)) * (1 - rain) : 0,
            sunVis: daylight ? 1 - rain : 0, moonVis: daylight ? 1 - rain : 0
        };
    }

    // The viewer has its own renderer, so it has to look up what you picked in Miniblox's graphics settings.
    // Without this every replay looked (and ran) like Ultra.
    const FULL = { eye: 0.7, aa: true, scale: 1, sky: true, stars: true, classic: false, colored: true, dist: 10, minMs: 0 };
    const Gfx = {
        v: FULL, at: -1e9, set: null, slow: null,
        read() {
            if (now() - this.at < 1000) return this.v;
            this.at = now();
            let s = null; try { s = window.__YETI__.settings(); } catch (e) {}
            const get = (k, d) => { try { const x = s[k].value; return x === undefined ? d : x; } catch (e) { return d; } };
            const minMs = (() => { try { return num((this.slow || s.maxFramerateMinFrameMs).call(s), 0); } catch (e) { return 0; } })();
            if (!s || S.graphics !== 'auto') { this.v = Object.assign({}, FULL, { minMs }); return this.v; }
            this.v = {
                eye: clamp(num(+get('eyeAdaptation', 70), 70) / 100, 0, 1), aa: get('antialiasing', true) !== false, scale: clamp(num(+get('resolution', 100), 100) / 100, 0.25, 1),
                sky: get('atmosphericSky', true) !== false, stars: get('stars', true) !== false, classic: get('lighting', 'Fancy') === 'Classic', colored: get('coloredLighting', true) !== false,
                dist: num(+get('renderDistance', 8), 8), minMs
            };
            return this.v;
        },
        fresh() { this.at = -1e9; return this.read(); },
        // chunks around the camera: your own choice, or a bit more than what you play with
        chunks() { const g = this.read(); return S.graphics === 'auto' && !S.rdOwn ? clamp(g.dist + 2, 4, 10) : clamp(S.renderDistance | 0, 2, 32); },
        ratio() { return Math.min(2, window.devicePixelRatio || 1) * clamp(+S.previewScale || 1, 0.25, 1) * this.read().scale; },
        // Miniblox keeps drawing behind the viewer. Four pictures a second are plenty there, its own ticks go on as usual
        rest(on) {
            let s = null; try { s = window.__YETI__.settings(); } catch (e) {}
            if (!s || typeof s.maxFramerateMinFrameMs !== 'function') return;
            if (on && !this.slow) { this.slow = s.maxFramerateMinFrameMs; s.maxFramerateMinFrameMs = () => 250; }
            else if (!on && this.slow) { delete s.maxFramerateMinFrameMs; if (s.maxFramerateMinFrameMs !== this.slow) s.maxFramerateMinFrameMs = this.slow; this.slow = null; }
        }
    };

    // eye adaptation
    // Miniblox runs an auto-exposure pass after the scene (High/Ultra graphics, "Eye Adaptation" slider).
    // Same maths as the game: log-average luminance -> adapted over time -> exposure = target / adapted.
    const Post = {
        C: null, rt: null, lum: [], adapt: [], ai: 0, reset: true, dt: 1 / 60, quad: null, qs: null, qc: null, m: null, size: null,
        strength() {
            return S.matchExposure ? Gfx.read().eye : 0;
        },
        init(C) {
            this.dispose();
            this.C = C;
            if (!C.WebGLRenderTarget) return;   // older engine build: render without the exposure pass
            // three.js constants (stable across releases): HalfFloatType, RGBAFormat, filters, clamp wrapping
            const HALF = 1016, RGBA = 1023, LINEAR = 1006, NEAREST = 1003, CLAMP = 1001;
            const base = { type: HALF, format: RGBA, depthBuffer: false, stencilBuffer: false, wrapS: CLAMP, wrapT: CLAMP };
            const lin = Object.assign({ minFilter: LINEAR, magFilter: LINEAR }, base);
            const near = Object.assign({}, base, { minFilter: NEAREST, magFilter: NEAREST });
            this.rt = new C.WebGLRenderTarget(4, 4, { type: HALF, format: RGBA, minFilter: LINEAR, magFilter: LINEAR, depthBuffer: true, samples: Gfx.read().aa ? 4 : 0 });
            this.lum = []; for (let s = 64; s >= 1; s = Math.floor(s / 2)) this.lum.push(new C.WebGLRenderTarget(s, s, lin));
            this.adapt = [new C.WebGLRenderTarget(1, 1, near), new C.WebGLRenderTarget(1, 1, near)];
            const VS = 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
            const mk = (uniforms, fs) => new C.ShaderMaterial({ uniforms, vertexShader: VS, fragmentShader: fs, depthTest: false, depthWrite: false, blending: 0 });
            this.m = {
                lum: mk({ tDiffuse: { value: null } }, 'uniform sampler2D tDiffuse; varying vec2 vUv; void main() { vec3 c = texture2D(tDiffuse, vUv).rgb; float l = max(dot(c, vec3(0.2126, 0.7152, 0.0722)), 1e-4); gl_FragColor = vec4(log(l), 0.0, 0.0, 1.0); }'),
                down: mk({ tDiffuse: { value: null } }, 'uniform sampler2D tDiffuse; varying vec2 vUv; void main() { gl_FragColor = texture2D(tDiffuse, vUv); }'),
                adapt: mk({ tCur: { value: null }, tPrev: { value: null }, dt: { value: 0 }, reset: { value: 1 } },
                    'uniform sampler2D tCur; uniform sampler2D tPrev; uniform float dt; uniform float reset; varying vec2 vUv;\n' +
                    'void main() { float cur = exp(texture2D(tCur, vec2(0.5)).r); float prev = texture2D(tPrev, vec2(0.5)).r;\n' +
                    '  float sp = cur > prev ? 2.5 : 0.8; float f = reset > 0.5 ? 1.0 : 1.0 - exp(-dt * sp);\n' +
                    '  float a = prev + (cur - prev) * f; gl_FragColor = vec4(a, a, a, 1.0); }'),
                apply: mk({ tDiffuse: { value: null }, tAdapt: { value: null }, strength: { value: 1 }, daylight: { value: 1 } },
                    'uniform sampler2D tDiffuse; uniform sampler2D tAdapt; uniform float strength; uniform float daylight; varying vec2 vUv;\n' +
                    'void main() { vec4 c = texture2D(tDiffuse, vUv); float a = max(texture2D(tAdapt, vec2(0.5)).r, 1e-4);\n' +
                    '  float target = 0.4 * mix(0.2, 1.0, daylight); float e = clamp(target / a, 0.6, 4.0); e = mix(1.0, e, strength);\n' +
                    '  gl_FragColor = vec4(c.rgb * e, c.a); }')
            };
            const g = new C.BufferGeometry();   // one triangle that covers the screen
            g.setAttribute('position', new C.BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3));
            g.setAttribute('uv', new C.BufferAttribute(new Float32Array([0, 0, 2, 0, 0, 2]), 2));
            this.quad = new C.Mesh(g, this.m.lum);
            this.quad.frustumCulled = false;
            this.qs = new C.Scene(); this.qs.add(this.quad);
            this.qc = new C.PerspectiveCamera();   // the pass shaders ignore the camera
            const tx = new C.Texture(); this.size = new tx.offset.constructor(); tx.dispose();   // a Vector2
            this.reset = true;
        },
        pass(r, mat, target) { this.quad.material = mat; r.setRenderTarget(target); r.render(this.qs, this.qc); },
        // draws scene through the exposure pass; returns false when the pass is off so the caller renders directly
        render(r, scene, camera, daylight) {
            const str = this.strength();
            if (!str || !this.rt) { this.reset = true; return false; }
            r.getDrawingBufferSize(this.size);
            if (this.rt.width !== this.size.x || this.rt.height !== this.size.y) this.rt.setSize(this.size.x, this.size.y);
            const ac = r.autoClear;
            r.setRenderTarget(this.rt); r.clear(); r.render(scene, camera);
            r.autoClear = false;
            this.m.lum.uniforms.tDiffuse.value = this.rt.texture; this.pass(r, this.m.lum, this.lum[0]);
            for (let i = 1; i < this.lum.length; i++) { this.m.down.uniforms.tDiffuse.value = this.lum[i - 1].texture; this.pass(r, this.m.down, this.lum[i]); }
            const prev = this.adapt[this.ai], next = this.adapt[1 - this.ai], au = this.m.adapt.uniforms;
            au.tCur.value = this.lum[this.lum.length - 1].texture; au.tPrev.value = prev.texture;
            au.dt.value = clamp(this.dt, 0, 0.1); au.reset.value = this.reset ? 1 : 0;
            this.pass(r, this.m.adapt, next);
            this.ai = 1 - this.ai; this.reset = false;
            const pu = this.m.apply.uniforms;
            pu.tDiffuse.value = this.rt.texture; pu.tAdapt.value = next.texture; pu.strength.value = str; pu.daylight.value = clamp(daylight, 0, 1);
            this.pass(r, this.m.apply, null);
            r.autoClear = ac;
            return true;
        },
        dispose() {
            if (this.rt) this.rt.dispose();
            for (const t of this.lum.concat(this.adapt)) t.dispose();
            if (this.m) for (const k in this.m) this.m[k].dispose();
            if (this.quad) this.quad.geometry.dispose();
            this.rt = null; this.lum = []; this.adapt = []; this.m = null; this.quad = null;
        }
    };

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    // atlas + items
    // the texture packs saved in Miniblox (built-in, Miniblox's own and the ones on your account)
    const Packs = {
        mgr: null, cached: [],
        async manager() {
            if (this.mgr) return this.mgr;
            const Y = window.__YETI__;
            try { this.mgr = await Y.part(v => typeof v === 'object' && typeof v.listPacks === 'function'); } catch (e) { /* the game isn't there yet */ }
            return this.mgr;
        },
        async list() {
            const m = await this.manager(); if (!m) return this.cached;
            // packs saved on your account load when the game signs you in; ask once if none are listed yet
            if (!this.userAsked && m.userUuid && typeof m.refreshUserPacks === 'function') {
                this.userAsked = true;
                let has = false; try { has = m.listPacks().some(p => p.source === 'user'); } catch (e) {}
                if (!has) { try { await Promise.race([m.refreshUserPacks(m.userUuid), new Promise(r => setTimeout(r, 4000))]); } catch (e) { /* offline */ } }
            }
            try { this.cached = m.listPacks().map(p => ({ id: p.id, name: p.name || p.id, src: p.source, url: p.source === 'builtin' ? (p.atlasImage || '') : (p.atlasUrl || '') })).filter(p => p.url); } catch (e) { /* keep the old list */ }
            return this.cached;
        },
        // a pack's own armor texture for a material ('diamond', 'gold', ...) and layer, or ''
        armorUrl(id, matl, layer) {
            const m = this.mgr; if (!m || !id || !matl) return '';
            try { const p = m.getPack(id), o = p && (p.ytArmor || m.armorOverridesForPack(p)).get(matl); return (o && (layer === 2 ? o.layer2 : o.layer1)) || ''; } catch (e) { return ''; }
        },
        activeId() { try { return (this.mgr && this.mgr.activeId) || ''; } catch (e) { return ''; } }
    };
    const Atlas = {
        img: null, tex: null, frames: null, version: 0, baseW: 0, baseH: 0, ctx: null,
        async load(C) {
            let img = Bridge.liveAtlasImage();
            if (!img) img = await loadImage(Assets.atlasUrl());
            this.img = img;
            const t = new C.Texture(img);
            t.magFilter = 1003; t.minFilter = 1003; t.generateMipmaps = false;
            try {   // copy the sampling setup of the game's own atlas texture when it is available
                const cm = Bridge.game && Bridge.game.chunkRenderManager;
                if (cm && cm.meshes) for (const v of cm.meshes.values()) {
                    const m = v && v.opaque && v.opaque.material && v.opaque.material.map;
                    if (m && m.image === img) { t.flipY = m.flipY; t.minFilter = m.minFilter; t.magFilter = m.magFilter; t.generateMipmaps = m.generateMipmaps; t.anisotropy = m.anisotropy || 1; break; }
                }
            } catch (e) {}
            t.needsUpdate = true;
            this.flipY = t.flipY;
            this.tex = t; this.ctx = null; this.version++;
            await this.loadFrames();
            if (!this.baseW) {   // frame coordinates are in the default pack's size; high-res packs are a multiple of it
                let mx = 0, my = 0;
                if (this.frames) for (const k in this.frames) { const f = this.frames[k].frame || this.frames[k]; mx = Math.max(mx, (f.x || 0) + (f.w || 0)); my = Math.max(my, (f.y || 0) + (f.h || 0)); }
                const pow = v => { let p = 256; while (p < v) p *= 2; return p; };
                this.baseW = mx ? pow(mx) : 1024; this.baseH = my ? pow(my) : this.baseW;
            }
            Packs.list().catch(() => {});
            // a slow or missing pack doesn't hold the replay up, it goes on once it's there
            if (S.pack) await Promise.race([this.setPack(S.pack).catch(e => WARN('texture pack', e)), sleep(6000)]);
        },
        // where each texture sits in the big picture
        async loadFrames() {
            if (this.frames) return;
            try {
                const u = await Assets.find('spritesheet');
                if (u) { const ns = await importModule(new URL(u, location.origin).href); for (const v of Object.values(ns)) if (v && v.frames) { this.frames = v.frames; break; } }
            } catch (e) { WARN('spritesheet frames', e); }
        },
        // the other way round: [name, x, y] of the texture at this pixel
        nameAt(px, py) {
            if (!this.frames) return null;
            if (!this.cells) {
                this.cells = new Map();
                for (const k in this.frames) { const f = this.frames[k].frame || this.frames[k]; for (let y = f.y >> 4; y < (f.y + f.h) / 16; y++) for (let x = f.x >> 4; x < (f.x + f.w) / 16; x++) this.cells.set(x + ',' + y, [k.replace(/\.png$/, ''), f.x, f.y]); }
            }
            return this.cells.get((px >> 4) + ',' + (py >> 4)) || null;
        },
        // swap the replay's block/item texture to one of Miniblox's saved packs ('' = whatever the game uses)
        async setPack(id) {
            if (!this.tex) return false;
            let img = null;
            if (!id) img = Bridge.liveAtlasImage() || await loadImage(Assets.atlasUrl());
            else {
                const p = (await Packs.list()).find(x => x.id === id);
                if (!p) return false;
                img = await loadImage(new URL(p.url, location.origin).href);
            }
            if (!img || !this.tex) return false;
            this.img = img; this.ctx = null; this.version++;
            this.tex.image = img; this.tex.needsUpdate = true;
            // armor follows the pack as well: rebuild it on the next frame
            try { for (const m of Actors.armorMats.values()) m.dispose(); Actors.armorMats.clear(); for (const a of Actors.items.values()) a.armorKey = null; Viewer.idle = 0; } catch (e) { /* viewer closed */ }
            return true;
        },
        // RGBA pixels of one sprite at the pack's own resolution (for 3D held items)
        pixels(name) {
            const r = this.rect(name);
            if (!r || !this.img || !this.img.width) return null;
            const k = this.img.width / (this.baseW || this.img.width);
            const sx = Math.round(r.bx * k), sy = Math.round(r.by * k), sw = Math.max(1, Math.round(r.bw * k)), sh = Math.max(1, Math.round(r.bh * k));
            try {
                if (!this.ctx) { const cv = document.createElement('canvas'); cv.width = this.img.width; cv.height = this.img.height; this.ctx = cv.getContext('2d', { willReadFrequently: true }); this.ctx.drawImage(this.img, 0, 0); }
                return { w: sw, h: sh, d: this.ctx.getImageData(sx, sy, sw, sh).data };
            } catch (e) { return null; }
        },
        rect(name) {
            if (!name) return null;
            name = String(name).replace(/^#/, '').replace(/^minecraft:/, '').replace(/^(item|block|items|blocks)\//, '');
            let x, y, w, h;
            const f = this.frames && (this.frames[name + '.png'] || this.frames[name]);
            if (f) { const fr = f.frame || f; x = fr.x; y = fr.y; w = fr.w; h = Math.min(fr.h, fr.w); }
            else {
                try { const sm = window.spriteMap; const s = sm && sm.get && (sm.get(name) || sm.get(name + '.png')); if (!s) return null; x = s.x * 16; y = s.y * 16; w = h = 16; } catch (e) { return null; }
            }
            const W = this.baseW || (this.img && this.img.width) || 1024, H = this.baseH || (this.img && this.img.height) || 1024;
            if (this.flipY === false) return { u0: x / W, u1: (x + w) / W, v0: (y + h) / H, v1: y / H, px: w, bx: x, by: y, bw: w, bh: h };
            return { u0: x / W, u1: (x + w) / W, v0: 1 - (y + h) / H, v1: 1 - y / H, px: w, bx: x, by: y, bw: w, bh: h };
        }
    };

    // geometry
    function makeGeo(C, pos, uv, nrm, idx) {
        const g = new C.BufferGeometry();
        g.setAttribute('position', new C.BufferAttribute(pos instanceof Float32Array ? pos : new Float32Array(pos), 3));
        if (uv) g.setAttribute('uv', new C.BufferAttribute(uv instanceof Float32Array ? uv : new Float32Array(uv), 2));
        if (nrm) g.setAttribute('normal', new C.BufferAttribute(nrm instanceof Float32Array ? nrm : new Float32Array(nrm), 3));
        if (idx) g.setIndex(new C.BufferAttribute(idx instanceof Uint32Array || idx instanceof Uint16Array ? idx : new Uint32Array(idx), 1));
        return g;
    }
    // Minecraft box UV: texture origin (u,v), size w×h×d in texture pixels; texW = 64-scale width; inflate in pixels
    function boxGeo(C, x0, y0, z0, w, h, d, u, v, texW, texH, inflate, mirror) {
        const P = [], U = [], N = [], I = [];
        const i = inflate || 0, X0 = x0 - i, X1 = x0 + w + i, Y0 = y0 - i, Y1 = y0 + h + i, Z0 = z0 - i, Z1 = z0 + d + i;
        const S = 1 / 16;
        const face = (a, b, c, e, n, uv0, uv1) => {   // quad corners a(top-left) b(top-right) c(bottom-right) e(bottom-left), uv rect in px
            const base = P.length / 3;
            for (const p of [a, b, c, e]) P.push(p[0] * S, p[1] * S, p[2] * S);
            let [ua, va] = uv0, [ub, vb] = uv1;
            if (mirror) { const t = ua; ua = ub; ub = t; }
            U.push(ua / texW, 1 - va / texH, ub / texW, 1 - va / texH, ub / texW, 1 - vb / texH, ua / texW, 1 - vb / texH);
            for (let k = 0; k < 4; k++) N.push(n[0], n[1], n[2]);
            I.push(base, base + 3, base + 1, base + 1, base + 3, base + 2);
        };
        // model faces -Z; +X is the character's right
        face([X1, Y1, Z0], [X0, Y1, Z0], [X0, Y0, Z0], [X1, Y0, Z0], [0, 0, -1], [u + d, v + d], [u + d + w, v + d + h]);                 // front
        face([X0, Y1, Z1], [X1, Y1, Z1], [X1, Y0, Z1], [X0, Y0, Z1], [0, 0, 1], [u + 2 * d + w, v + d], [u + 2 * d + 2 * w, v + d + h]);   // back
        face([X1, Y1, Z1], [X1, Y1, Z0], [X1, Y0, Z0], [X1, Y0, Z1], [1, 0, 0], [u, v + d], [u + d, v + d + h]);                           // right side
        face([X0, Y1, Z0], [X0, Y1, Z1], [X0, Y0, Z1], [X0, Y0, Z0], [-1, 0, 0], [u + d + w, v + d], [u + 2 * d + w, v + d + h]);           // left side
        face([X1, Y1, Z1], [X0, Y1, Z1], [X0, Y1, Z0], [X1, Y1, Z0], [0, 1, 0], [u + d, v], [u + d + w, v + d]);                           // top
        face([X1, Y0, Z0], [X0, Y0, Z0], [X0, Y0, Z1], [X1, Y0, Z1], [0, -1, 0], [u + d + w, v], [u + d + 2 * w, v + d]);                   // bottom
        return makeGeo(C, P, U, N, I);
    }
    function quadGeo(C, w, h, r) {     // centred vertical quad facing +Z (both sides drawn by material)
        const x = w / 2, y = h / 2;
        return makeGeo(C, [-x, -y, 0, x, -y, 0, x, y, 0, -x, y, 0], [r.u0, r.v0, r.u1, r.v0, r.u1, r.v1, r.u0, r.v1], [0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], [0, 1, 2, 0, 2, 3]);
    }

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    // a 1×1×1 cube with one sprite on every side (blocks in hand / on the ground)
    function cubeGeo(C, r) {
        const g = boxGeo(C, -8, -8, -8, 16, 16, 16, 0, 0, 1, 1, 0), uv = g.attributes.uv;
        for (let i = 0; i < uv.count; i += 4) { uv.setXY(i, r.u0, r.v1); uv.setXY(i + 1, r.u1, r.v1); uv.setXY(i + 2, r.u1, r.v0); uv.setXY(i + 3, r.u0, r.v0); }
        g.userData.shared = true;
        return g;
    }
    // Minecraft-style item model: the sprite one pixel thick, with an edge face for every outline pixel
    function extrudeGeo(C, r, pix) {
        const P = [], U = [], N = [], I = [];
        const quad = (a, b, c, d, nm, ua, va, ub, vb) => {
            const o = P.length / 3;
            P.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2], d[0], d[1], d[2]);
            U.push(ua, va, ub, va, ub, vb, ua, vb);
            for (let k = 0; k < 4; k++) N.push(nm[0], nm[1], nm[2]);
            I.push(o, o + 1, o + 2, o, o + 2, o + 3);
        };
        const T = 1 / 32;
        quad([-0.5, -0.5, T], [0.5, -0.5, T], [0.5, 0.5, T], [-0.5, 0.5, T], [0, 0, 1], r.u0, r.v0, r.u1, r.v1);
        quad([0.5, -0.5, -T], [-0.5, -0.5, -T], [-0.5, 0.5, -T], [0.5, 0.5, -T], [0, 0, -1], r.u1, r.v0, r.u0, r.v1);
        if (pix && pix.d && pix.w <= 128 && pix.h <= 128) {
            const w = pix.w, h = pix.h, d = pix.d, op = (x, y) => x >= 0 && y >= 0 && x < w && y < h && d[(y * w + x) * 4 + 3] > 16;
            const du = (r.u1 - r.u0) / w, dv = (r.v0 - r.v1) / h;
            for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
                if (!op(x, y)) continue;
                const x0 = -0.5 + x / w, x1 = -0.5 + (x + 1) / w, y1 = 0.5 - y / h, y0 = 0.5 - (y + 1) / h;
                const uc = r.u0 + (x + 0.5) * du, vc = r.v1 + (y + 0.5) * dv;
                if (!op(x - 1, y)) quad([x0, y0, -T], [x0, y0, T], [x0, y1, T], [x0, y1, -T], [-1, 0, 0], uc, vc, uc, vc);
                if (!op(x + 1, y)) quad([x1, y0, T], [x1, y0, -T], [x1, y1, -T], [x1, y1, T], [1, 0, 0], uc, vc, uc, vc);
                if (!op(x, y - 1)) quad([x0, y1, T], [x1, y1, T], [x1, y1, -T], [x0, y1, -T], [0, 1, 0], uc, vc, uc, vc);
                if (!op(x, y + 1)) quad([x0, y0, -T], [x1, y0, -T], [x1, y0, T], [x0, y0, T], [0, -1, 0], uc, vc, uc, vc);
            }
        }
        const g = makeGeo(C, P, U, N, I);
        g.userData.shared = true;
        return g;
    }
    // 'diamond_chestplate' -> 'diamond', the name Miniblox's armor textures use
    function armorMaterial(name) {
        const mm = String(name || '').replace(/^.*:/, '').match(/^(leather|chainmail|iron|golden|gold|diamond|netherite|turtle)_/);
        return mm ? (mm[1] === 'golden' ? 'gold' : mm[1]) : '';
    }
    function armorColor(name) {
        const n = String(name || '');
        if (/diamond/.test(n)) return [0.36, 0.86, 0.85];
        if (/netherite/.test(n)) return [0.27, 0.24, 0.26];
        if (/gold/.test(n)) return [0.98, 0.84, 0.28];
        if (/chain/.test(n)) return [0.55, 0.56, 0.6];
        if (/leather/.test(n)) return [0.55, 0.36, 0.2];
        if (/emerald/.test(n)) return [0.2, 0.8, 0.4];
        return [0.82, 0.82, 0.84];
    }

    // world view
    const WorldView = {
        R: null, C: null, group: null, loaded: new Map(), mats: null, lastT: -1, lastScan: 0, lastCC: '', meshUploads: 0,
        init(R, C, scene) {
            this.R = R; this.C = C; this.loaded.clear(); this.lastT = -1; this.lastCC = ''; this.meshUploads = 0;
            this.group = new C.Group(); this.group.name = 'mbreplay-world'; scene.add(this.group);
            const uni = () => ({
                atlas: { value: Atlas.tex }, uTime: { value: 0 }, uSun: { value: 1 }, uAmbient: { value: 0.035 }, uTileV: { value: 16 / 1024 },
                uFogNear: { value: 100 }, uFogFar: { value: 160 }, uAlphaTest: { value: 0.1 }, uFogColor: { value: [0.7, 0.8, 1] }, uSkyTint: { value: [1, 1, 1] },
                uBlockTint: { value: [1, 0.72, 0.42, 1] }, uAmbI: { value: 2 }, uSunI: { value: 1 }, uMoonI: { value: 0 }, uSunDir: { value: [0, 1, 0] }, uSunCol: { value: [1, 1, 0.456] }
            });
            const mk = (opts) => new C.ShaderMaterial(Object.assign({ uniforms: uni(), vertexShader: WORLD_VS, fragmentShader: WORLD_FS }, opts));
            this.mats = {
                opaque: mk({ side: 0, transparent: false, depthWrite: true }),
                trans: mk({ side: 0, transparent: true, depthWrite: false }),
                fluid: mk({ side: 2, transparent: true, depthWrite: false })
            };
        },
        setUniforms(p) {
            for (const m of Object.values(this.mats)) {
                const u = m.uniforms;
                u.uTime.value = p.ticks; u.uFogNear.value = p.fogNear; u.uFogFar.value = p.fogFar; u.uFogColor.value = p.fog;
                const L = p.light;
                u.uSun.value = L.sunLight; u.uAmbient.value = L.ambient; u.uSkyTint.value = L.skyTint; u.uBlockTint.value = L.blockTint;
                u.uAmbI.value = L.ambI; u.uSunI.value = L.sunI; u.uMoonI.value = L.moonI; u.uSunDir.value = L.sunDir; u.uSunCol.value = L.sunCol;
            }
        },
        dispose() {
            for (const L of this.loaded.values()) this.dropMeshes(L);
            this.loaded.clear();
            if (this.group && this.group.parent) this.group.parent.remove(this.group);
            if (this.mats) for (const m of Object.values(this.mats)) m.dispose();
            this.group = null; this.mats = null; this.R = null;
        },
        dropMeshes(L) {
            for (const k of ['opaque', 'trans', 'fluid']) { const m = L[k]; if (m) { this.group.remove(m); m.geometry.dispose(); L[k] = null; } }
        },
        markDirty(x, z, prio) { const L = this.loaded.get(ck(x, z)); if (L) Mesher.request(x, z, prio); },
        markAround(x, z, prio) { this.markDirty(x, z, prio); this.markDirty(x + 1, z); this.markDirty(x - 1, z); this.markDirty(x, z + 1); this.markDirty(x, z - 1); },
        sendFull(k, L, st) { Mesher.loadChunk(buildChunkData(this.R, k, st)); L.si = st.si; L.a = st.a; L.b = st.b; L.e = st.e; },
        // keep chunks around the camera loaded in the mesher at the state of time t
        sync(t, cx, cz, budget) {
            const R = this.R; if (!R) return;
            const rd = Gfx.chunks();
            const ccx = Math.floor(cx / 16), ccz = Math.floor(cz / 16), cc = ccx + ',' + ccz;
            let work = 0;
            if (cc !== this.lastCC || now() - this.lastScan > 1000) {
                this.lastCC = cc; this.lastScan = now();
                for (const [k, L] of this.loaded) {
                    if (Math.max(Math.abs(L.x - ccx), Math.abs(L.z - ccz)) > rd + 2) { this.dropMeshes(L); this.loaded.delete(k); Mesher.unload(L.x, L.z); }
                }
                const want = [];
                for (const k of R.chunkSnaps.keys()) {
                    if (this.loaded.has(k)) continue;
                    const i = k.indexOf(','), x = +k.slice(0, i), z = +k.slice(i + 1);
                    const dd = Math.max(Math.abs(x - ccx), Math.abs(z - ccz));
                    if (dd <= rd) want.push([dd, k, x, z]);
                }
                want.sort((a, b) => a[0] - b[0]);
                this.pending = want;
            }
            // load new chunks (nearest first)
            while (this.pending && this.pending.length && work < budget) {
                const [, k, x, z] = this.pending.shift();
                if (this.loaded.has(k)) continue;
                const L = { x, z, si: -1, a: 0, b: 0, e: 0, opaque: null, trans: null, fluid: null };
                this.loaded.set(k, L);
                this.sendFull(k, L, chunkStateKey(R, k, t));
                this.markAround(x, z, 0);
                work += 2;
            }
            // time changed -> bring every loaded chunk to time t
            if (t !== this.lastT) {
                for (const [k, L] of this.loaded) {
                    if (L.si < 0) continue;
                    const st = chunkStateKey(R, k, t);
                    if (st.si === L.si && st.a === L.a && st.b === L.b && st.e === L.e) continue;
                    if (work >= budget * 4) { this.lastT = -1; break; }      // finish next frame
                    if (st.si === L.si && st.a === L.a && st.e === L.e && !st.e && st.b > L.b && st.b - L.b <= 48) {
                        let edge = false;
                        for (let j = L.b; j < st.b; j++) {
                            const i = st.evs[j], x = R.blockXYZ[i * 4], y = R.blockXYZ[i * 4 + 1], z = R.blockXYZ[i * 4 + 2];
                            Mesher.block(x, y, z, R.blockXYZ[i * 4 + 3]);
                            const lx = x & 15, lz = z & 15;
                            if (lx === 0 || lx === 15 || lz === 0 || lz === 15) edge = true;
                        }
                        L.b = st.b;
                        if (edge) this.markAround(L.x, L.z, 2); else this.markDirty(L.x, L.z, 2);
                        work += 1;
                    } else {
                        this.sendFull(k, L, st);
                        this.markAround(L.x, L.z, 2);
                        work += 2;
                    }
                }
                if (this.lastT !== -1 || work < budget * 4) this.lastT = t;
            }
            Mesher.hold = !!(this.pending && this.pending.length);
            Mesher.pump(cx / 16, cz / 16);
        },
        onMesh(res) {
            const L = this.loaded.get(ck(res.chunkX, res.chunkZ));
            if (!L || !this.group) return;
            const C = this.C;
            const put = (slot, data, mat, order) => {
                const old = L[slot];
                if (!data || !data.positions || !data.positions.length) { if (old) { this.group.remove(old); old.geometry.dispose(); L[slot] = null; } return; }
                const g = new C.BufferGeometry();
                const n = data.positions.length / 3;
                g.setAttribute('position', new C.BufferAttribute(data.positions, 3));
                g.setAttribute('uv', new C.BufferAttribute(data.uvs, 2));
                const col = new C.BufferAttribute(data.colors, 4); col.normalized = data.colors instanceof Uint8Array;
                g.setAttribute('acolor', col);
                const li = new C.BufferAttribute(data.light && data.light.length === n * 3 ? data.light : new Uint8Array(n * 3).fill(255), 3); li.normalized = true;
                g.setAttribute('alight', li);
                g.setAttribute('aanim', new C.BufferAttribute(data.animations && data.animations.length === n * 2 ? data.animations : new Uint8Array(n * 2), 2));
                if (data.normals && data.normals.length === n * 3) { const nm = new C.BufferAttribute(data.normals, 3); nm.normalized = !(data.normals instanceof Float32Array); g.setAttribute('normal', nm); }
                g.setIndex(new C.BufferAttribute(data.indices, 1));
                const b = data.bounds;
                if (b && b.length === 4) { g.computeBoundingSphere(); if (g.boundingSphere) { g.boundingSphere.center.set(b[0], b[1], b[2]); g.boundingSphere.radius = b[3]; } }
                else g.computeBoundingSphere();
                if (old) { old.geometry.dispose(); old.geometry = g; return; }
                const m = new C.Mesh(g, mat);
                m.position.set(L.x * 16, 0, L.z * 16); m.matrixAutoUpdate = false; m.updateMatrix(); m.renderOrder = order;
                this.group.add(m); L[slot] = m;
            };
            put('opaque', res.opaqueGeometry, this.mats.opaque, 0);
            put('trans', res.translucentGeometry, this.mats.trans, 1);
            put('fluid', res.fluidGeometry, this.mats.fluid, 2);
            this.meshUploads++;
        },
        stats() {
            let meshed = 0; for (const L of this.loaded.values()) if (L.opaque || L.trans || L.fluid) meshed++;
            return { loaded: this.loaded.size, meshed, queue: Mesher.busy() };
        }
    };

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    // actors
    const Actors = {
        C: null, R: null, group: null, items: new Map(), skinTex: new Map(), modelCache: new Map(), tmp: new Array(F).fill(0),
        hidden: new Set(), nameScale: 1, itemGeo: new Map(), armorMats: new Map(),
        // one set of light + fog uniforms shared by every entity material
        U: {
            uAmbI: { value: 2 }, uSunI: { value: 1 }, uMoonI: { value: 0 }, uSunDir: { value: [0, 1, 0] }, uSunCol: { value: [1, 1, 0.456] }, uTint: { value: [1, 1, 1] },
            uFogNear: { value: 100 }, uFogFar: { value: 160 }, uFogColor: { value: [0.7, 0.8, 1] }
        },
        setEnv(L, fogNear, fogFar, fog) {
            const U = this.U, b = k => L.ambient + (1 - L.ambient) * L.sunLight * L.skyTint[k];
            U.uAmbI.value = L.ambI; U.uSunI.value = L.sunI; U.uMoonI.value = L.moonI; U.uSunDir.value = L.sunDir; U.uSunCol.value = L.sunCol;
            U.uTint.value = [b(0), b(1), b(2)];
            U.uFogNear.value = fogNear; U.uFogFar.value = fogFar; U.uFogColor.value = fog;
        },
        init(R, C, scene) {
            this.R = R; this.C = C; this.items.clear(); this.hidden.clear();
            this.group = new C.Group(); this.group.name = 'mbreplay-actors'; scene.add(this.group);
            this.atlasMat = this.mat(Atlas.tex, { alphaTest: 0.1, side: 2 });
        },
        dispose() {
            for (const a of this.items.values()) this.drop(a);
            this.items.clear();
            for (const t of this.skinTex.values()) t.dispose();
            for (const g of this.itemGeo.values()) g.dispose();
            for (const m of this.armorMats.values()) m.dispose();
            this.itemGeo.clear(); this.armorMats.clear();
            if (this.atlasMat) { this.atlasMat.dispose(); this.atlasMat = null; }
            this.skinTex.clear(); this.modelCache.clear();
            if (this.group && this.group.parent) this.group.parent.remove(this.group);
            this.group = null;
        },
        mat(tex, o) {
            o = o || {};
            const m = new this.C.ShaderMaterial({
                uniforms: {
                    map: { value: tex || null }, uHasMap: { value: tex ? 1 : 0 }, uAlphaTest: { value: o.alphaTest == null ? 0.1 : o.alphaTest },
                    uHurt: { value: 0 }, uOpacity: { value: 1 }, uColor: { value: o.color || [1, 1, 1] },
                    uAmbI: this.U.uAmbI, uSunI: this.U.uSunI, uMoonI: this.U.uMoonI, uSunDir: this.U.uSunDir, uSunCol: this.U.uSunCol, uTint: this.U.uTint,
                    uFogNear: this.U.uFogNear, uFogFar: this.U.uFogFar, uFogColor: this.U.uFogColor
                },
                vertexShader: ENT_VS, fragmentShader: ENT_FS, side: o.side || 0, transparent: !!o.transparent, depthWrite: o.depthWrite !== false
            });
            m.userData.mbr = true;
            return m;
        },
        skinTexture(key) {
            if (!key) key = '__default';
            let t = this.skinTex.get(key);
            if (t) return t;
            const C = this.C;
            if (key === '__default' || !this.R.skins[key]) {
                const cv = document.createElement('canvas'); cv.width = cv.height = 64;
                const c = cv.getContext('2d');
                c.fillStyle = '#6b4a2f'; c.fillRect(0, 0, 64, 16);           // hair/head
                c.fillStyle = '#c99a75'; c.fillRect(8, 8, 8, 8);             // face
                c.fillStyle = '#2b2b2b'; c.fillRect(9, 12, 2, 1); c.fillRect(13, 12, 2, 1);
                c.fillStyle = '#2f8fb8'; c.fillRect(16, 16, 24, 16); c.fillRect(32, 48, 16, 16); c.fillRect(40, 16, 16, 16);
                c.fillStyle = '#c99a75'; c.fillRect(44, 20, 4, 12); c.fillRect(36, 52, 4, 12);
                c.fillStyle = '#3b3f8f'; c.fillRect(0, 16, 16, 16); c.fillRect(16, 48, 16, 16);
                t = new C.CanvasTexture(cv);
            } else {
                const img = new Image(); img.src = this.R.skins[key];
                t = new C.Texture(img);
                img.onload = () => { t.needsUpdate = true; };
            }
            t.magFilter = 1003; t.minFilter = 1003; t.generateMipmaps = false;
            if (t.image && t.image.complete !== false) t.needsUpdate = true;
            this.skinTex.set(key, t);
            return t;
        },
        nameSprite(text, color) {
            const C = this.C;
            text = window.__YETI__ ? window.__YETI__.mask(String(text)) : text;   // streamer mode
            if (!C.Sprite || !C.SpriteMaterial || !C.CanvasTexture) return null;
            const cv = document.createElement('canvas'), c = cv.getContext('2d');
            const fs = 32; c.font = 'bold ' + fs + 'px Minecraft, "Miniblox", monospace';
            const w = Math.ceil(c.measureText(text).width) + 16; cv.width = w; cv.height = fs + 12;
            c.font = 'bold ' + fs + 'px Minecraft, "Miniblox", monospace';
            c.fillStyle = 'rgba(0,0,0,0.45)'; c.fillRect(0, 0, cv.width, cv.height);
            c.fillStyle = color || '#ffffff'; c.textBaseline = 'middle'; c.fillText(text, 8, cv.height / 2 + 1);
            const tex = new C.CanvasTexture(cv); tex.minFilter = 1006; tex.magFilter = 1006;
            const sp = new C.Sprite(new C.SpriteMaterial({ map: tex, depthTest: false, depthWrite: false, transparent: true }));
            sp.scale.set(cv.width / cv.height * 0.28, 0.28, 1);
            sp.renderOrder = 10;
            return sp;
        },
        buildPlayer(info) {
            const C = this.C, slim = !!info.slim;
            const tex = this.skinTexture(info.skin);
            const base = this.mat(tex, { alphaTest: 0.01 }), over = this.mat(tex, { alphaTest: 0.5, side: 2 });
            const root = new C.Group(), upper = new C.Group(), sc = 0.9375;
            root.add(upper);
            const pivot = (x, y, z, parent) => { const g = new C.Group(); g.position.set(x / 16, y / 16, z / 16); (parent || upper).add(g); return g; };
            const part = (g, geo, m) => { const mesh = new C.Mesh(geo, m); g.add(mesh); return mesh; };
            const aw = slim ? 3 : 4;
            const head = pivot(0, 24, 0); head.rotation.order = 'YXZ';   // turn, then look up/down
            part(head, boxGeo(C, -4, 0, -4, 8, 8, 8, 0, 0, 64, 64, 0), base);
            part(head, boxGeo(C, -4, 0, -4, 8, 8, 8, 32, 0, 64, 64, 0.5), over);
            const torso = pivot(0, 24, 0);
            part(torso, boxGeo(C, -4, -12, -2, 8, 12, 4, 16, 16, 64, 64, 0), base);
            part(torso, boxGeo(C, -4, -12, -2, 8, 12, 4, 16, 32, 64, 64, 0.25), over);
            const rArm = pivot(5, 22, 0);
            part(rArm, boxGeo(C, -1, -10, -2, aw, 12, 4, 40, 16, 64, 64, 0), base);
            part(rArm, boxGeo(C, -1, -10, -2, aw, 12, 4, 40, 32, 64, 64, 0.25), over);
            const lArm = pivot(-5, 22, 0);
            part(lArm, boxGeo(C, -aw + 1, -10, -2, aw, 12, 4, 32, 48, 64, 64, 0), base);
            part(lArm, boxGeo(C, -aw + 1, -10, -2, aw, 12, 4, 48, 48, 64, 64, 0.25), over);
            const rLeg = pivot(1.9, 12, 0, root);
            part(rLeg, boxGeo(C, -2, -12, -2, 4, 12, 4, 0, 16, 64, 64, 0), base);
            part(rLeg, boxGeo(C, -2, -12, -2, 4, 12, 4, 0, 32, 64, 64, 0.25), over);
            const lLeg = pivot(-1.9, 12, 0, root);
            part(lLeg, boxGeo(C, -2, -12, -2, 4, 12, 4, 16, 48, 64, 64, 0), base);
            part(lLeg, boxGeo(C, -2, -12, -2, 4, 12, 4, 0, 48, 64, 64, 0.25), over);
            // held item: a flat sprite in the right hand
            const hand = new C.Group(); hand.position.set(0.5 / 16, -10 / 16, -1 / 16); rArm.add(hand);
            root.scale.set(sc, sc, sc);
            return { root, upper, head, torso, rArm, lArm, rLeg, lLeg, hand, mats: [base, over], heldName: null, heldMesh: null, armorKey: null, armor: [] };
        },
        buildModel(info) {
            const C = this.C, M = this.R.models[info.type];
            const root = new C.Group(), mats = [];
            if (M && M.parts) {
                const texs = {};
                for (const p of M.parts) {
                    try {
                        let tex = null;
                        if (p.tex && M.images[p.tex]) {
                            if (!texs[p.tex]) {
                                const img = new Image(); img.src = M.images[p.tex];
                                const t = new C.Texture(img); t.magFilter = 1003; t.minFilter = 1003; t.generateMipmaps = false; t.flipY = p.flipY !== 0;
                                img.onload = () => { t.needsUpdate = true; };
                                if (p.uvx) { t.repeat.set(p.uvx[0], p.uvx[1]); t.offset.set(p.uvx[2], p.uvx[3]); }
                                texs[p.tex] = t;
                            }
                            tex = texs[p.tex];
                        }
                        const g = makeGeo(C, p.p, p.uv || null, null, p.i || null);
                        g.computeVertexNormals();
                        const m = this.mat(tex, { alphaTest: 0.1, side: p.side || 0, color: p.c });
                        if (p.uvx && tex) {
                            // bake texture repeat/offset into the uvs (our shader samples raw uv)
                            const uv = g.attributes.uv;
                            if (uv) for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * p.uvx[0] + p.uvx[2], uv.getY(i) * p.uvx[1] + p.uvx[3]);
                        }
                        mats.push(m);
                        const mesh = new C.Mesh(g, m);
                        mesh.matrixAutoUpdate = false; mesh.matrix.fromArray(p.m); mesh.matrixWorldNeedsUpdate = true;
                        root.add(mesh);
                    } catch (e) { /* skip broken part */ }
                }
            }
            if (!root.children.length) {
                const w = clamp(info.w || 0.5, 0.1, 4), h = clamp(info.h || 0.5, 0.1, 4);
                const col = typeColor(info.type);
                const m = this.mat(null, { color: col, alphaTest: 0 });
                mats.push(m);
                const g = boxGeo(C, -w * 8, 0, -w * 8, w * 16, h * 16, w * 16, 0, 0, 64, 64, 0);
                root.add(new C.Mesh(g, m));
                const fm = this.mat(null, { color: [col[0] * 0.45, col[1] * 0.45, col[2] * 0.45], alphaTest: 0 });
                mats.push(fm);
                const eye = new C.Mesh(boxGeo(C, -w * 5, h * 12, -w * 8 - 0.3, w * 10, h * 2, 0.6, 0, 0, 64, 64, 0), fm);
                root.add(eye);
            }
            return { root, mats };
        },
        buildItem(info) {
            const C = this.C, root = new C.Group(), r = Atlas.rect(info.tex);
            const spin = new C.Group(); root.add(spin);
            if (r) {
                const fmt2 = !!(this.R.meta && this.R.meta.fmt >= 2);
                if (fmt2 ? String(info.tex || '')[0] === '#' : r.px <= 16) {   // block -> small cube
                    const g = boxGeo(C, -2, 0, -2, 4, 4, 4, 0, 0, 1, 1, 0);
                    const uv = g.attributes.uv;
                    for (let i = 0; i < uv.count; i += 4) {
                        uv.setXY(i, r.u0, r.v1); uv.setXY(i + 1, r.u1, r.v1); uv.setXY(i + 2, r.u1, r.v0); uv.setXY(i + 3, r.u0, r.v0);
                    }
                    spin.add(new C.Mesh(g, this.atlasMat));
                } else {
                    const q = new C.Mesh(this.itemGeometry(info.tex, r, false), this.atlasMat); q.scale.setScalar(0.4); q.position.y = 0.2; spin.add(q);
                }
            } else {
                const m = this.mat(null, { color: [0.9, 0.8, 0.3], alphaTest: 0 });
                spin.add(new C.Mesh(boxGeo(C, -2, 0, -2, 4, 4, 4, 0, 0, 64, 64, 0), m));
                return { root, spin, mats: [m] };
            }
            return { root, spin, mats: [] };
        },
        actorFor(E) {
            let a = this.items.get(E.info.id);
            if (a) return a;
            const info = E.info;
            if (info.kind === 'player') a = this.buildPlayer(info);
            else if (info.kind === 'item') a = this.buildItem(info);
            else a = this.buildModel(info);
            a.E = E; a.kind = info.kind;
            if (info.kind === 'player' || info.name) {
                if (info.kind === 'player' && window.__YETI__) window.__YETI__.learnName(info.name);
                a.tag = this.nameSprite(info.name || info.type, info.kind === 'player' ? '#ffffff' : '#ffe066');
                if (a.tag) { a.tag.position.y = (info.kind === 'player' ? 2.05 : (info.h || 1) + 0.35); a.root.add(a.tag); }
            }
            this.group.add(a.root);
            this.items.set(info.id, a);
            return a;
        },
        drop(a) {
            if (a.root && a.root.parent) a.root.parent.remove(a.root);
            a.root.traverse(o => { if (o.geometry && !o.geometry.userData.shared) o.geometry.dispose(); if (o.material && o.material.map && o.material.isSpriteMaterial) o.material.map.dispose(); });
            for (const m of a.mats || []) m.dispose();
        },
        itemGeometry(name, r, block) {
            const k = (block ? '#' : '') + name + '@' + Atlas.version;
            let g = this.itemGeo.get(k);
            if (!g) { g = block ? cubeGeo(this.C, r) : extrudeGeo(this.C, r, Atlas.pixels(name)); this.itemGeo.set(k, g); }
            return g;
        },
        setHeld(a, name) {
            if (a.heldName === name && a.heldVer === Atlas.version) return;
            a.heldName = name; a.heldVer = Atlas.version;
            if (a.heldMesh) { a.hand.remove(a.heldMesh); a.heldMesh = null; }   // geometry is cached and shared
            name = Icons.resolve(name);
            const r = name && Atlas.rect(name);
            if (!r) return;
            const block = name[0] === '#';
            const q = new this.C.Mesh(this.itemGeometry(name, r, block), this.atlasMat);
            if (block) { q.scale.setScalar(0.24); q.rotation.set(-0.35, 0.8, 0); q.position.set(0, -0.1, -0.12); }
            else { q.scale.setScalar(0.55); q.rotation.set(-Math.PI / 2 + 0.35, Math.PI / 2, 0); q.position.set(0, -0.12, -0.18); }
            a.hand.add(q); a.heldMesh = q;
        },
        armorMat(key, name, slot) {
            const layer = slot === 2 ? 2 : 1;
            // a pack picked in the editor wins, then what the game drew while recording, then the game's pack
            const picked = S.pack ? Packs.armorUrl(S.pack, armorMaterial(name), layer) : '';
            const id = picked ? 'p:' + picked : key && this.R.skins[key] ? key : 'f:' + name + ':' + layer;
            let m = this.armorMats.get(id);
            if (!m) {
                if (id === key) m = this.mat(this.skinTexture(key), { alphaTest: 0.1, side: 2 });
                else {
                    const tex = this.armorFile(name, layer, picked);
                    m = tex ? this.mat(tex, { alphaTest: 0.1, side: 2 }) : this.mat(null, { color: armorColor(name), alphaTest: 0 });
                }
                this.armorMats.set(id, m);
            }
            return m;
        },
        /** Miniblox's own armor texture for a piece (used when a recording has none): the 64x32 layer drawn
         *  at the top of a 64x64 canvas, like the game's armor textures; leather gets its default brown */
        armorFile(name, layer, url) {
            const matl = armorMaterial(name);
            if (!matl) return null;
            url = url || Packs.armorUrl(Packs.activeId(), matl, layer);
            const cv = document.createElement('canvas'); cv.width = cv.height = 64;
            const t = new this.C.CanvasTexture(cv);
            t.magFilter = 1003; t.minFilter = 1003; t.generateMipmaps = false;
            const load = src => new Promise(res => { const im = new Image(); im.onload = () => res(im); im.onerror = () => res(null); im.src = src; });
            const base = '/textures/models/armor/' + matl + '_layer_' + layer;
            Promise.all([load(url || base + '.png'), matl === 'leather' && !url ? load(base + '_overlay.png') : null]).then(([im, ov]) => {
                if (!im || !im.width) return;
                // keep the pack's own resolution (a 32x pack is 128 wide); the texture's UVs don't care about size
                const W = Math.min(512, Math.max(64, im.width));
                if (cv.width !== W) { cv.width = cv.height = W; t.dispose(); }
                const c = cv.getContext('2d'), hh = Math.min(W, W * im.height / im.width);
                c.imageSmoothingEnabled = false;
                c.drawImage(im, 0, 0, W, hh);
                if (matl === 'leather') {
                    c.globalCompositeOperation = 'multiply'; c.fillStyle = '#a06540'; c.fillRect(0, 0, W, hh);
                    c.globalCompositeOperation = 'destination-in'; c.drawImage(im, 0, 0, W, hh);
                    c.globalCompositeOperation = 'source-over';
                    if (ov && ov.width) c.drawImage(ov, 0, 0, W, Math.min(W, W * ov.height / ov.width));
                }
                t.needsUpdate = true;
                try { Viewer.idle = 0; } catch (e) { /* not open */ }
            });
            return t;
        },
        // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.
        // worn armor at time t, as Minecraft's armor layers around the body parts
        setArmor(a, t) {
            const L = a.E.armor; let cur = null;
            for (let i = 0; i < L.length; i++) { if (L[i][0] <= t) cur = L[i]; else break; }
            const key = cur ? cur[1].join('|') + '#' + cur[2].join('|') : '';
            if (key === a.armorKey) return;
            a.armorKey = key;
            for (const m of a.armor) { if (m.parent) m.parent.remove(m); m.geometry.dispose(); }
            a.armor.length = 0;
            if (!cur) return;
            const C = this.C, names = cur[1], keys = cur[2];
            const add = (slot, parent, x, y, z, w, h, d, u, v, inf, mirror) => {
                const mesh = new C.Mesh(boxGeo(C, x, y, z, w, h, d, u, v, 64, 64, inf, mirror), this.armorMat(keys[slot], names[slot], slot));
                parent.add(mesh); a.armor.push(mesh);
            };
            if (names[0]) add(0, a.head, -4, 0, -4, 8, 8, 8, 0, 0, 1);
            if (names[1]) { add(1, a.torso, -4, -12, -2, 8, 12, 4, 16, 16, 1); add(1, a.rArm, -1, -10, -2, 4, 12, 4, 40, 16, 1); add(1, a.lArm, -3, -10, -2, 4, 12, 4, 40, 16, 1, true); }
            if (names[2]) { add(2, a.torso, -4, -12, -2, 8, 12, 4, 16, 16, 0.5); add(2, a.rLeg, -2, -12, -2, 4, 12, 4, 0, 16, 0.5); add(2, a.lLeg, -2, -12, -2, 4, 12, 4, 0, 16, 0.5, true); }
            if (names[3]) { add(3, a.rLeg, -2, -12, -2, 4, 12, 4, 0, 16, 1); add(3, a.lLeg, -2, -12, -2, 4, 12, 4, 0, 16, 1, true); }
        },
        // pose every entity for time t; camEnt = entity id being viewed in first person (hidden)
        update(t, camEnt, camPos) {
            const R = this.R, s = this.tmp, alive = new Set();
            for (const [id, E] of R.ents) {
                if (this.hidden.has(id)) continue;
                if (!entityState(E, t, s)) continue;
                if (s[7] & (FL.INVIS | FL.SPEC)) continue;
                const a = this.actorFor(E);
                alive.add(id);
                a.root.visible = id !== camEnt;
                a.root.position.set(s[1], s[2], s[3]);
                const hurt = s[8] > 0 ? 0.45 * clamp(s[8] / 10, 0, 1) : 0;
                for (const m of a.mats || []) m.uniforms.uHurt.value = hurt;
                if (a.tag) {
                    const d = camPos ? Math.hypot(camPos.x - s[1], camPos.y - s[2], camPos.z - s[3]) : 0;
                    Flash.syncTag(this, a, id);
                    a.tag.visible = S.showNames && Flash.tagOn(id) && d < 64 && !(s[7] & FL.SNEAK && d > 24);
                    if (a.tag.visible) { const k = clamp(d / 12, 0.6, 3.5) * this.nameScale; a.tag.scale.set(a.tag.material.map.image.width / a.tag.material.map.image.height * 0.28 * k, 0.28 * k, 1); }
                }
                if (a.kind === 'player') this.posePlayer(a, s, t);
                else if (a.kind === 'item') { a.spin.rotation.y = t / 1000 * 1.2 + id; a.spin.position.y = 0.1 + Math.sin(t / 1000 * 2.4 + id) * 0.05; }
                else {
                    a.root.rotation.set(0, s[6], 0);
                    if (s[7] & FL.DEAD || s[10] > 0) a.root.rotation.z = clamp(s[10] / 20 * 1.6, 0, 1) * Math.PI / 2;
                }
            }
            for (const [id, a] of this.items) if (!alive.has(id)) { if (now() - (a.lastSeen || 0) > 20000) { this.drop(a); this.items.delete(id); } else a.root.visible = false; } else a.lastSeen = now();
        },
        posePlayer(a, s, t) {
            const sneak = !!(s[7] & FL.SNEAK), body = s[6], head = s[4];
            a.root.rotation.set(0, body, 0);
            const amt = clamp((s.speed || 0) * 0.22, 0, 1), limb = (s.limb || 0) * 2.6;
            const sw = Math.cos(limb * 0.6662) * amt;
            a.rLeg.rotation.x = sw * 1.2; a.lLeg.rotation.x = -sw * 1.2;
            a.rArm.rotation.set(-sw * 0.9, 0, 0.05); a.lArm.rotation.set(sw * 0.9, 0, -0.05);
            const idle = Math.sin(t / 1000 * 1.3) * 0.04;
            a.rArm.rotation.z += idle; a.lArm.rotation.z -= idle;
            // punch: 250 ms swings for as long as the punching flag is set. A swing that began always finishes
            if (s[7] & FL.PUNCH && s.hit >= 0) a.hitAt = s.hit;
            const since = a.hitAt === undefined ? 1e9 : t - a.hitAt;
            if (s[7] & FL.PUNCH || (since >= 0 && since < 250)) {
                const p = (((since % 250) + 250) % 250) / 250, k = Math.sin(Math.sqrt(p) * Math.PI);
                a.rArm.rotation.x += 1.3 * k + 0.4 * Math.sin(p * Math.PI);
                a.rArm.rotation.y = -0.35 * k;
                a.upper.rotation.y = -0.25 * Math.sin(Math.sqrt(p) * TAU);
            } else a.upper.rotation.y = 0;
            if (s[7] & FL.USING) { a.rArm.rotation.x = Math.max(a.rArm.rotation.x, 0.9); a.rArm.rotation.y = -0.3; }
            a.head.rotation.set(clamp(s[5], -1.5, 1.5), wrapPi(head - body), 0);
            // sneaking like MC 1.8: torso leans from the neck, everything above the hips drops 3px, legs move back.
            // It takes a tenth of a second to get there
            const step = Math.abs(t - (a.poseT === undefined ? t - 1000 : a.poseT)) / 100; a.poseT = t;
            const c = a.crouch = clamp((a.crouch || 0) + (sneak ? step : -step), 0, 1);
            a.upper.position.y = -3 / 16 * c; a.head.position.y = (24 - c) / 16; a.torso.rotation.x = -0.5 * c;
            a.rArm.rotation.x += 0.4 * c; a.lArm.rotation.x += 0.4 * c; a.rLeg.position.z = a.lLeg.position.z = 4 / 16 * c;
            const dead = !!(s[7] & FL.DEAD) || s[10] > 0;
            a.root.rotation.z = dead ? clamp(Math.sqrt(Math.max(s[10], 4) / 20 * 1.6), 0, 1) * Math.PI / 2 : 0;
            const name = s[9] >= 0 ? this.R.strings[s[9] | 0] : null;
            this.setHeld(a, name || null);
            if (a.E.armor) this.setArmor(a, t);
        }
    };
    function typeColor(type) {
        const t = String(type || '').toLowerCase();
        const tbl = [[/pig/, [0.95, 0.65, 0.65]], [/cow|mooshroom/, [0.45, 0.32, 0.22]], [/sheep/, [0.92, 0.92, 0.92]], [/chicken/, [1, 1, 1]],
            [/zombie|drowned|husk/, [0.3, 0.55, 0.35]], [/skeleton|stray/, [0.8, 0.8, 0.8]], [/creeper/, [0.35, 0.75, 0.35]], [/spider/, [0.25, 0.2, 0.2]],
            [/enderman/, [0.1, 0.08, 0.12]], [/villager|trader/, [0.6, 0.45, 0.35]], [/golem/, [0.85, 0.82, 0.75]], [/slime/, [0.45, 0.85, 0.4]],
            [/arrow|trident/, [0.6, 0.5, 0.35]], [/tnt/, [0.85, 0.2, 0.15]], [/fireball|blaze/, [1, 0.55, 0.15]], [/pearl/, [0.15, 0.5, 0.45]],
            [/snowball|egg/, [0.95, 0.95, 0.9]], [/boat|minecart/, [0.5, 0.38, 0.25]]];
        for (const [re, c] of tbl) if (re.test(t)) return c;
        return [0.6, 0.6, 0.65];
    }

    // keyframes
    // cam:   {id, t, x, y, z, yaw, pitch, roll, fov, ease: 'smooth' | 'linear' | 'hold'}
    // tod:   {id, t, v}  time of day in ticks (may run past 24000 for time-lapses)
    // speed: {id, t, v}  playback-speed multiplier (slow motion / fast forward)
    const CAM_CH = ['x', 'y', 'z', 'yaw', 'pitch', 'roll', 'fov'];
    const ANGLE_CH = { yaw: 1, roll: 1 };
    const Tracks = {
        blank() { return { cam: [], tod: [], speed: [], inT: null, outT: null, off: { tod: false, speed: false }, edits: [], players: {} }; },
        norm(kf) {
            const o = Object.assign(this.blank(), kf && typeof kf === 'object' ? JSON.parse(JSON.stringify(kf)) : {});
            for (const k of ['cam', 'tod', 'speed']) {
                o[k] = (Array.isArray(o[k]) ? o[k] : []).filter(x => x && isFinite(x.t));
                for (const x of o[k]) if (!x.id) x.id = uid();
                o[k].sort((a, b) => a.t - b.t);
            }
            for (const c of o.cam) { for (const ch of CAM_CH) c[ch] = num(c[ch], ch === 'fov' ? 70 : 0); if (!c.ease) c.ease = 'smooth'; }
            const off = o.off && typeof o.off === 'object' ? o.off : {};
            o.off = { tod: !!off.tod, speed: !!off.speed };
            o.edits = (Array.isArray(o.edits) ? o.edits : []).filter(e => e && isFinite(e.x) && isFinite(e.y) && isFinite(e.z) && isFinite(e.id)).map(e => ({ x: e.x | 0, y: e.y | 0, z: e.z | 0, id: e.id | 0, t: Math.max(0, +e.t || 0) }));
            o.players = o.players && typeof o.players === 'object' && !Array.isArray(o.players) ? o.players : {};
            return o;
        },
        seg(list, t) {   // index i with list[i].t <= t < list[i+1].t
            let lo = 0, hi = list.length - 1;
            while (hi - lo > 1) { const m = (lo + hi) >> 1; if (list[m].t <= t) lo = m; else hi = m; }
            return lo;
        },
        evalCam(list, t, out) {
            const n = list.length;
            if (!n) return false;
            const cp = k => { for (const ch of CAM_CH) out[ch] = k[ch]; return true; };
            if (n === 1 || t <= list[0].t) return cp(list[0]);
            if (t >= list[n - 1].t) return cp(list[n - 1]);
            const i = this.seg(list, t), A = list[i], B = list[i + 1];
            if (A.ease === 'hold') return cp(A);
            const u = (t - A.t) / Math.max(1e-6, B.t - A.t);
            const P = list[i - 1], N = list[i + 2];
            for (const ch of CAM_CH) {
                const ang = ANGLE_CH[ch];
                const a = A[ch], b = ang ? a + wrapPi(B[ch] - A[ch]) : B[ch];
                if (A.ease === 'linear') { out[ch] = lerp(a, b, u); continue; }
                // cubic Hermite, Catmull-Rom tangents over real time; zero tangent at the path ends
                const p = P ? (ang ? a - wrapPi(A[ch] - P[ch]) : P[ch]) : null;
                const q = N ? (ang ? b + wrapPi(N[ch] - B[ch]) : N[ch]) : null;
                const m0 = P && P.ease !== 'hold' ? (b - p) / Math.max(1e-6, B.t - P.t) : 0;
                const m1 = N ? (q - a) / Math.max(1e-6, N.t - A.t) : 0;
                const dt = B.t - A.t, u2 = u * u, u3 = u2 * u;
                out[ch] = (2 * u3 - 3 * u2 + 1) * a + (u3 - 2 * u2 + u) * dt * m0 + (-2 * u3 + 3 * u2) * b + (u3 - u2) * dt * m1;
            }
            return true;
        },
        evalScalar(list, t, def) {
            const n = list.length;
            if (!n) return def;
            if (n === 1 || t <= list[0].t) return list[0].v;
            if (t >= list[n - 1].t) return list[n - 1].v;
            const i = this.seg(list, t), A = list[i], B = list[i + 1];
            return lerp(A.v, B.v, (t - A.t) / Math.max(1e-6, B.t - A.t));
        },
        range(kf) {
            let a = Infinity, b = -Infinity;
            for (const k of ['cam', 'tod', 'speed']) for (const x of kf[k]) { a = Math.min(a, x.t); b = Math.max(b, x.t); }
            return a <= b ? [a, b] : null;
        }
    };

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    // sky + path
    function makeSky(C) {
        const s = 50, P = [], I = [];
        for (let i = 0; i < 8; i++) P.push(i & 1 ? s : -s, i & 2 ? s : -s, i & 4 ? s : -s);
        const q = (a, b, c, d) => I.push(a, b, c, a, c, d);
        q(0, 1, 3, 2); q(4, 6, 7, 5); q(0, 4, 5, 1); q(2, 3, 7, 6); q(0, 2, 6, 4); q(1, 5, 7, 3);
        const g = makeGeo(C, P, null, null, I);
        const m = new C.ShaderMaterial({
            uniforms: {
                horizonColor: { value: [0.42, 0.69, 0.79] }, zenithColor: { value: [0.16, 0.39, 0.72] }, sunGlowColor: { value: [0, 0, 0] }, sunDirection: { value: [0, 1, 0] },
                dayFactor: { value: 1 }, horizonDip: { value: 0 }, uFlat: { value: 0 }, uStars: { value: 0 }, uSunVis: { value: 1 }, uMoonVis: { value: 1 }
            },
            vertexShader: SKY_VS, fragmentShader: SKY_FS, side: 2, depthWrite: false, depthTest: false
        });
        const mesh = new C.Mesh(g, m);
        mesh.frustumCulled = false; mesh.renderOrder = -1000;
        return mesh;
    }
    const PathViz = {
        obj: null, dirty: true, sig: '',
        build(C, scene, kf, selId) {
            const sig = JSON.stringify(kf.cam) + '|' + selId;
            if (this.obj && sig === this.sig) return;
            this.sig = sig;
            if (this.obj) { scene.remove(this.obj); this.obj.geometry.dispose(); this.obj.material.dispose(); this.obj = null; }
            const list = kf.cam;
            if (!list.length || !C.LineSegments || !C.LineBasicMaterial) return;
            const P = [], Col = [];
            const seg = (a, b, c) => { P.push(a[0], a[1], a[2], b[0], b[1], b[2]); Col.push(c[0], c[1], c[2], c[0], c[1], c[2]); };
            if (list.length > 1) {
                const t0 = list[0].t, t1 = list[list.length - 1].t, n = clamp(Math.ceil((t1 - t0) / 50), 8, 1500);
                const o = {}; let prev = null;
                for (let i = 0; i <= n; i++) {
                    Tracks.evalCam(list, t0 + (t1 - t0) * i / n, o);
                    const p = [o.x, o.y, o.z];
                    if (prev) seg(prev, p, [0.25, 0.85, 1]);
                    prev = p;
                }
            }
            const V = C.Vector3, E = C.Euler;
            for (const k of list) {
                const sel = k.id === selId, col = sel ? [1, 0.85, 0.2] : [1, 1, 1];
                const e = new E(k.pitch, k.yaw, k.roll, 'YXZ'), base = [k.x, k.y, k.z];
                const hw = Math.tan((k.fov || 70) * Math.PI / 360) * 0.7, hh = hw * 9 / 16;
                const cs = [[-hw, hh], [hw, hh], [hw, -hh], [-hw, -hh]].map(([x, y]) => { const v = new V(x, y, -0.7).applyEuler(e); return [k.x + v.x, k.y + v.y, k.z + v.z]; });
                for (let i = 0; i < 4; i++) { seg(base, cs[i], col); seg(cs[i], cs[(i + 1) % 4], col); }
                const up = new V(0, hh * 1.6, -0.7).applyEuler(e);
                seg(cs[0], [k.x + up.x, k.y + up.y, k.z + up.z], col); seg(cs[1], [k.x + up.x, k.y + up.y, k.z + up.z], col);
            }
            const g = new C.BufferGeometry();
            g.setAttribute('position', new C.BufferAttribute(new Float32Array(P), 3));
            g.setAttribute('color', new C.BufferAttribute(new Float32Array(Col), 3));
            const m = new C.LineBasicMaterial({ vertexColors: true, depthTest: false, depthWrite: false, transparent: true, opacity: 0.9 });
            this.obj = new C.LineSegments(g, m);
            this.obj.frustumCulled = false; this.obj.renderOrder = 50;
            scene.add(this.obj);
        },
        dispose(scene) { if (this.obj) { scene && scene.remove(this.obj); this.obj.geometry.dispose(); this.obj.material.dispose(); this.obj = null; } this.sig = ''; }
    };

    // particles, drawn the way the game does it: flat pictures that face the camera, and small blocks for bits of a block
    const Particles = {
        group: null, flat: null, bits: null, tex: null, rects: new Map(), shapes: new Map(),
        init(R, C, scene) {
            const F = this.F = R.fx; if (!F) return;
            this.group = new C.Group(); this.group.name = 'mbreplay-particles'; scene.add(this.group);
            const pics = new Set(), bits = new Set();
            for (const p of F.all) for (let i = 0; i < p.n; i++) (p.bit ? bits : pics).add(F.d[(p.row + i) * 6 + 5]);
            const mesh = (max, verts, ind, attrs, mat) => {
                const g = new C.BufferGeometry(), a = {};
                for (const k in attrs) { a[k] = new C.BufferAttribute(new Float32Array(max * verts * attrs[k]), attrs[k]); a[k].usage = 35048; g.setAttribute(k, a[k]); }
                const ix = new Uint32Array(max * verts / 4 * 6); for (let q = 0, i = 0; i < ix.length; q += 4) for (const v of ind) ix[i++] = q + v;
                g.setIndex(new C.BufferAttribute(ix, 1)); g.setDrawRange(0, 0);
                const m = new C.Mesh(g, mat); m.frustumCulled = false; m.renderOrder = 5; this.group.add(m);
                return { m, g, a, max: max * verts };
            };
            if (pics.size) {
                const side = Math.ceil(Math.sqrt(pics.size)), cv = document.createElement('canvas'); cv.width = cv.height = side * 32;
                const c = cv.getContext('2d'); c.imageSmoothingEnabled = false;
                const t = this.tex = new C.Texture(cv); t.flipY = false; t.magFilter = t.minFilter = 1003; t.generateMipmaps = false; t.needsUpdate = true;
                let n = 0;
                for (const id of pics) {
                    const url = R.skins[R.strings[id]], x = n % side, y = Math.floor(n / side); n++;
                    if (!url) continue;
                    this.rects.set(id, [x / side, y / side, 1 / side]);
                    const im = new Image(); im.onload = () => { if (this.tex !== t) return; c.drawImage(im, x * 32, y * 32, 32, 32); t.needsUpdate = true; Viewer.idle = 0; }; im.src = url;
                }
                this.flat = mesh(Math.min(4000, F.most[0]), 4, [0, 2, 1, 2, 3, 1], { position: 3, aOff: 2, uv: 2, aCol: 4 }, new C.ShaderMaterial({ uniforms: { map: { value: t } }, vertexShader: FX_VS, fragmentShader: FX_FS, transparent: true, depthWrite: false, side: 2 }));
            }
            let verts = 0;
            for (const id of bits) { const b = R.models[R.strings[id]]; if (b && b.p && b.uv) { this.shapes.set(id, { p: b.p, n: b.n, c: b.c, uv: this.bitUV(b) }); verts = Math.max(verts, b.p.length / 3); } }
            if (verts) {
                const U = Actors.U;
                this.bits = mesh(Math.min(1500, F.most[1]), verts, [0, 1, 2, 2, 1, 3], { position: 3, normal: 3, uv: 2, aCol: 3 }, new C.ShaderMaterial({
                    uniforms: { map: { value: Atlas.tex }, uAmbI: U.uAmbI, uSunI: U.uSunI, uMoonI: U.uMoonI, uSunDir: U.uSunDir, uSunCol: U.uSunCol, uFogNear: U.uFogNear, uFogFar: U.uFogFar, uFogColor: U.uFogColor },
                    vertexShader: BIT_VS, fragmentShader: BIT_FS, side: 2
                }));
            }
        },
        bitUV(b) {
            const uv = new Float32Array(b.uv), up = Atlas.flipY === false, W = Atlas.baseW || 1024, H = Atlas.baseH || 1024;
            for (let i = 0; i < uv.length; i += 2) {
                if (b.tx) { const r = Atlas.rect(b.tx[i >> 3]); if (!r) continue; uv[i] = (r.bx + uv[i]) / W; uv[i + 1] = (r.by + uv[i + 1]) / H; } else uv[i + 1] = 1 - uv[i + 1];
                if (!up) uv[i + 1] = 1 - uv[i + 1];
            }
            return uv;
        },
        update(t, cam) {
            const F = this.F; if (!this.group) return;
            this.group.visible = S.showParticles;
            if (!S.showParticles) return;
            const ox = Math.floor(cam.x), oy = Math.floor(cam.y), oz = Math.floor(cam.z), d = F.d, col = F.c, fl = this.flat, bi = this.bits;
            this.group.position.set(ox, oy, oz);
            let nf = 0, nb = 0, lo = 0, hi = F.all.length;
            while (lo < hi) { const m = (lo + hi) >> 1; if (F.all[m].t < t - F.long) lo = m + 1; else hi = m; }
            for (let i = lo; i < F.all.length && F.all[i].t <= t; i++) {
                const p = F.all[i]; if (p.end <= t) continue;
                const k = (t - p.t) / 50; let a = p.row; const last = p.row + p.n - 1;
                while (a + 1 < last && d[(a + 1) * 6] <= k) a++;
                const A = a * 6, B = A + 6, f = clamp((k - d[A]) / (d[B] - d[A] || 1), 0, 1), mix = j => d[A + j] + (d[B + j] - d[A + j]) * f, tint = j => (col[a * 4 + j] + (col[a * 4 + 4 + j] - col[a * 4 + j]) * f) / 255;
                const x = p.x - ox + mix(1) / 256, y = p.y - oy + mix(2) / 256, z = p.z - oz + mix(3) / 256, size = mix(4) / 1024;
                if (p.bit) {
                    const b = this.shapes.get(d[A + 5]), n = b && b.p.length / 3; if (!b || !bi || nb + n > bi.max) continue;
                    const P = bi.a.position.array, C = bi.a.aCol.array, UV = bi.a.uv.array, l = tint(0) / 255;
                    for (let v = 0; v < n; v++) {
                        const o = (nb + v) * 3; P[o] = x + b.p[v * 3] * size; P[o + 1] = y + b.p[v * 3 + 1] * size; P[o + 2] = z + b.p[v * 3 + 2] * size;
                        C[o] = b.c[v * 4] * l; C[o + 1] = b.c[v * 4 + 1] * l; C[o + 2] = b.c[v * 4 + 2] * l;
                    }
                    UV.set(b.uv, nb * 2); bi.a.normal.array.set(b.n, nb * 3); nb += n;
                    continue;
                }
                const q = this.rects.get(d[A + 5]); if (!q || !fl || nf + 4 > fl.max) continue;
                const P = fl.a.position.array, O = fl.a.aOff.array, UV = fl.a.uv.array, C = fl.a.aCol.array, r = tint(0), g = tint(1), bl = tint(2), al = tint(3), h = size / 2;
                for (let v = 0; v < 4; v++) {   // top left, top right, bottom left, bottom right
                    const n = nf + v, right = v & 1, low = v >> 1;
                    P[n * 3] = x; P[n * 3 + 1] = y; P[n * 3 + 2] = z; O[n * 2] = right ? h : -h; O[n * 2 + 1] = low ? -h : h;
                    UV[n * 2] = q[0] + right * q[2]; UV[n * 2 + 1] = q[1] + low * q[2];
                    C[n * 4] = r; C[n * 4 + 1] = g; C[n * 4 + 2] = bl; C[n * 4 + 3] = al;
                }
                nf += 4;
            }
            this.count = nf / 4; this.bitCount = nb;
            for (const [o, n] of [[fl, nf], [bi, nb]]) if (o) { o.g.setDrawRange(0, n / 4 * 6); o.m.visible = n > 0; if (n) for (const k in o.a) o.a[k].needsUpdate = true; }
        },
        dispose() {
            for (const o of [this.flat, this.bits]) if (o) { o.g.dispose(); o.m.material.dispose(); }
            if (this.tex) this.tex.dispose();
            if (this.group && this.group.parent) this.group.parent.remove(this.group);
            this.group = this.flat = this.bits = this.tex = this.F = null; this.rects.clear(); this.shapes.clear();
        }
    };

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    // viewer
    const Viewer = {
        open: false, loading: false, R: null, C: null, renderer: null, scene: null, camera: null, sky: null,
        t: 0, playing: false, rate: 1, mode: 'free', follow: null, third: false,
        cam: { x: 0, y: 80, z: 0, yaw: 0, pitch: 0, roll: 0, fov: 70, vx: 0, vy: 0, vz: 0 },
        orbit: { yaw: 0, pitch: -0.35, dist: 4 }, flySpeed: 10,
        keys: new Set(), kf: null, sel: null, undoStack: [], redoStack: [], raf: 0, last: 0, fpsS: 0, fps: 0,
        exporting: false, tmp: new Array(F).fill(0), saveTimer: 0, kfVer: 0, env: null,

        async openReplay(id) {
            if (this.open || this.loading) return;
            if (Recorder.active) { UI.toast('Stop recording first (' + S.recordKey + ')'); return; }
            this.loading = true; this.cancelLoad = false;
            UI.library.hide();
            UI.viewer.mount();
            const my = this.turn = (this.turn || 0) + 1, tell = (p, s) => { if (my === this.turn && this.loading) UI.viewer.progress(p, s); };
            const cancel = new Promise((_, no) => { this.cancel = () => { this.cancelLoad = true; no(new Error('cancelled')); }; });
            const step = p => Promise.race([p, cancel]);
            try {
                tell(0.02, 'Loading');
                const C = await step(Three.load());
                const R = await step(loadReplay(id, (p, s) => tell(0.05 + p * 0.65, s)));
                tell(0.75, 'Loading textures');
                await step(Atlas.load(C));
                tell(0.85, 'Loading blocks');
                await step(Mesher.start(res => WorldView.onMesh(res), (r, n) => tell(0.85 + 0.1 * (n ? r / n : 0), 'Loading blocks')));
                this.setup(C, R);
                tell(1, '');
                if (Bridge.inWorld()) UI.toast('You are still connected to the server in the background');
            } catch (e) {
                if (!this.cancelLoad) { WARN('open failed', e); UI.toast('Could not open the replay: ' + (e && e.message || e), 6000); }
                this.teardown();
            }
            this.loading = false;
            if (!this.open) UI.library.show();
        },
        setup(C, R) {
            this.C = C; this.R = R; this.open = true;
            const cv = UI.viewer.canvas;
            const r = this.renderer = new C.WebGLRenderer({ canvas: cv, antialias: Gfx.fresh().aa, preserveDrawingBuffer: true, powerPreference: 'high-performance' });
            Gfx.rest(true);
            try { r.outputColorSpace = 'srgb-linear'; } catch (e) { /* older three */ }
            r.setPixelRatio(Gfx.ratio());
            this.scene = new C.Scene();
            this.camera = new C.PerspectiveCamera(70, 1, 0.05, 3000);
            this.camera.rotation.order = 'YXZ';
            this.sky = makeSky(C); this.scene.add(this.sky);
            WorldView.init(R, C, this.scene);
            Post.init(C);
            Actors.init(R, C, this.scene);
            Particles.init(R, C, this.scene);
            this.kf = Tracks.norm(R.meta.kf);
            this.undoStack = []; this.redoStack = []; this.sel = null; this.kfVer++;
            this.t = 0; this.playing = false; this.rate = 1; this.mode = 'free'; this.follow = null; this.third = false;
            {   // entities appear a tick or two after the recording starts: open on the first frame that has them
                let first = Infinity;
                for (const E of R.ents.values()) if (E.iv && E.iv.length) first = Math.min(first, E.iv[0][0]);
                if (first > 0 && first < 3000) this.t = first;
            }
            this.flySpeed = S.flySpeed; this.keys.clear();
            this.placeStartCamera();
            UI.viewer.build(R);
            Flash.init();
            this.resize();
            this.last = now();
            const loop = ts => { this.raf = requestAnimationFrame(loop); try { this.frame(ts); } catch (e) { WARN('frame', e); } };
            this.raf = requestAnimationFrame(loop);
            LOG('viewer open', R.id, 'chunks', R.chunkSnaps.size, 'entities', R.ents.size, 'block events', R.blockT.length);
        },
        placeStartCamera() {
            const R = this.R, s = this.tmp, c = this.cam;
            const E = R.ents.get(R.selfId) || [...R.ents.values()].find(e => e.info.kind === 'player');
            if (E && entityState(E, Math.max(this.t, E.iv[0][0]), s)) {
                const yaw = s[4];
                c.x = s[1] + Math.sin(yaw) * 4; c.z = s[3] + Math.cos(yaw) * 4; c.y = s[2] + 2.6;
                c.yaw = yaw; c.pitch = -0.3; c.roll = 0;
                return;
            }
            const k = R.chunkSnaps.keys().next().value;
            if (k) { const [x, z] = k.split(',').map(Number); c.x = x * 16 + 8; c.z = z * 16 + 8; c.y = 100; c.pitch = -0.7; }
        },
        close() {
            if (this.loading) { this.cancel(); return; }
            if (!this.open) return;
            if (this.exporting) { Exporter.cancel = true; }
            this.saveKf(true);
            this.teardown();
            UI.library.show();
        },
        teardown() {
            cancelAnimationFrame(this.raf); this.raf = 0;
            Gfx.rest(false);
            if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) {} }
            Mesher.stop();
            try { Flash.dispose(); } catch (e) {}
            try { PathViz.dispose(this.scene); } catch (e) {}
            try { WorldView.dispose(); } catch (e) {}
            try { Actors.dispose(); } catch (e) {}
            try { Particles.dispose(); } catch (e) {}
            if (this.sky) { this.sky.geometry.dispose(); this.sky.material.dispose(); this.sky = null; }
            if (Atlas.tex) { Atlas.tex.dispose(); Atlas.tex = null; }
            try { Post.dispose(); } catch (e) {}
            if (this.renderer) { try { this.renderer.dispose(); this.renderer.forceContextLoss(); } catch (e) {} this.renderer = null; }
            this.scene = null; this.camera = null; this.R = null; this.open = false; this.keys.clear();
            UI.viewer.unmount();
        },
        resize() {
            if (!this.renderer || this.exporting) return;
            const w = Math.max(1, window.innerWidth), h = Math.max(1, window.innerHeight);
            this.renderer.setPixelRatio(Gfx.ratio());
            this.renderer.setSize(w, h, false);
            this.camera.aspect = w / h; this.camera.updateProjectionMatrix();
        },

        // time
        get end() { return this.R ? this.R.duration : 0; },
        speedAt(t) { return clamp(Tracks.evalScalar(this.kf.speed, t, 1), 0.01, 20); },
        seek(t) { this.t = clamp(t, 0, this.end); },
        togglePlay() {
            if (!this.playing && this.t >= this.end - 1) this.t = this.kf.inT != null ? this.kf.inT : 0;
            this.playing = !this.playing;
        },
        step(ms) { this.playing = false; this.seek(this.t + ms); },

        // camera
        setMode(mode, follow) {
            if (mode === 'follow') {
                if (this.mode === 'follow' && this.follow === follow) this.third = !this.third;
                this.follow = follow;
            }
            if (mode === 'path' && !this.kf.cam.length) { UI.toast('Add camera keyframes first (K)'); return; }
            this.mode = mode;
            UI.viewer.refresh();
        },
        toFree() {
            if (this.mode === 'free') return;
            this.mode = 'free'; this.cam.vx = this.cam.vy = this.cam.vz = 0;
            UI.viewer.refresh();
        },
        updateCamera(dt) {
            const c = this.cam, s = this.tmp;
            if (this.mode === 'walk') { Walk.update(this, dt); return; }
            if (this.mode === 'path') {
                if (!Tracks.evalCam(this.kf.cam, this.t, c)) this.mode = 'free';
                return;
            }
            if (this.mode === 'follow') {
                const E = this.R.ents.get(this.follow);
                if (E && entityState(E, this.t, s)) {
                    const eye = (s[7] & FL.SNEAK) ? 1.27 : (E.info.kind === 'player' ? 1.62 : Math.max(0.3, (E.info.h || 1) * 0.85));
                    if (!this.third) { c.x = s[1]; c.y = s[2] + eye; c.z = s[3]; Flash.povLook(c, s[4], clamp(s[5], -1.55, 1.55), dt, this.t); c.roll = 0; }
                    else {
                        const o = this.orbit, yaw = s[4] + o.yaw, p = clamp(o.pitch, -1.5, 1.5);
                        const fx = -Math.sin(yaw) * Math.cos(p), fy = Math.sin(p), fz = -Math.cos(yaw) * Math.cos(p);
                        c.x = s[1] - fx * o.dist; c.y = s[2] + eye - fy * o.dist; c.z = s[3] - fz * o.dist;
                        c.yaw = yaw; c.pitch = p; c.roll = 0;
                    }
                }
                return;
            }
            // free fly: W/S along the view, A/D strafe, Space/Shift up/down
            const locked = document.pointerLockElement === UI.viewer.canvas, K = this.keys;
            let mx = 0, my = 0, mz = 0;
            if (locked) {
                const f = (K.has('KeyW') ? 1 : 0) - (K.has('KeyS') ? 1 : 0), r = (K.has('KeyD') ? 1 : 0) - (K.has('KeyA') ? 1 : 0);
                const u = (K.has('Space') ? 1 : 0) - (K.has('ShiftLeft') || K.has('ShiftRight') ? 1 : 0);
                const cy = Math.cos(c.yaw), sy = Math.sin(c.yaw), cp = Math.cos(c.pitch), sp = Math.sin(c.pitch);
                mx = -sy * cp * f + cy * r; my = sp * f + u; mz = -cy * cp * f - sy * r;
                const L = Math.hypot(mx, my, mz); if (L > 1) { mx /= L; my /= L; mz /= L; }
                if (K.has('KeyQ')) c.roll = clamp(c.roll + dt * 0.8, -Math.PI, Math.PI);
                if (K.has('KeyE')) c.roll = clamp(c.roll - dt * 0.8, -Math.PI, Math.PI);
                if (K.has('KeyZ')) c.fov = clamp(c.fov - dt * 30, 5, 150);
                if (K.has('KeyX')) c.fov = clamp(c.fov + dt * 30, 5, 150);
            }
            const sp = this.flySpeed * (K.has('ControlLeft') || K.has('ControlRight') ? 3 : 1);
            const k = S.smoothCam ? 1 - Math.exp(-dt * 8) : 1;
            c.vx = lerp(c.vx, mx * sp, k); c.vy = lerp(c.vy, my * sp, k); c.vz = lerp(c.vz, mz * sp, k);
            c.x += c.vx * dt; c.y += c.vy * dt; c.z += c.vz * dt;
        },
        look(dx, dy) {
            const k = 0.0022 * S.mouseSens * (this.cam.fov / 70), inv = S.invertY ? -1 : 1;
            if (this.mode === 'follow' && this.third) {
                this.orbit.yaw = wrapPi(this.orbit.yaw - dx * k); this.orbit.pitch = clamp(this.orbit.pitch - dy * k * inv, -1.5, 1.5);
                return;
            }
            if (this.mode !== 'free' && this.mode !== 'walk') this.toFree();
            const c = this.cam, cr = Math.cos(c.roll), sr = Math.sin(c.roll);
            const ax = dx * cr + dy * sr * inv, ay = dy * cr * inv - dx * sr;   // mouse follows a rolled camera
            c.yaw = wrapPi(c.yaw - ax * k); c.pitch = clamp(c.pitch - ay * k, -1.5707, 1.5707);
        },
        applyCamera(cam) {
            const c = cam || this.cam, k = this.camera;
            k.position.set(c.x, c.y, c.z);
            k.rotation.set(c.pitch, c.yaw, c.roll, 'YXZ');
            if (Math.abs(k.fov - c.fov) > 1e-4) { k.fov = c.fov; k.updateProjectionMatrix(); }
            k.updateMatrixWorld();
        },

        // environment
        applyEnv(t, budget) {
            const R = this.R, wt = worldTimeAt(R, t);
            const tod = this.kf.tod.length && !this.kf.off.tod ? Tracks.evalScalar(this.kf.tod, t, wt.tod) : wt.tod;
            const p = skyParams(tod, wt.rain, wt.thunder, R.meta.dim, this.cam.y), G = Gfx.read();
            if (!G.colored) { p.skyTint = [1, 1, 1]; p.blockTint = [1, 1, 1, p.blockTint[3]]; }
            if (G.classic) p.ambient = 1;   // no light levels, everything is as bright as outside
            if (!G.sky) p.flat = true;
            if (!G.stars) p.stars = 0;
            // the game's fog: starts two chunks inside the render distance, ends two chunks past it
            const rd = Gfx.chunks(), far = (rd + 2) * 16, near = Math.max(16, (rd - 2) * 16);
            const fog = p.hor;
            this.env = { tod, rain: wt.rain }; this.light = p;
            WorldView.setUniforms({ ticks: t / 50, fogNear: near, fogFar: far, fog, light: p });
            const su = this.sky.material.uniforms;
            su.horizonColor.value = p.hor; su.zenithColor.value = p.zen; su.sunGlowColor.value = p.glow; su.sunDirection.value = p.sunDir;
            su.dayFactor.value = p.dayFactor; su.horizonDip.value = p.dip; su.uFlat.value = p.flat ? 1 : 0; su.uStars.value = p.stars; su.uSunVis.value = p.sunVis; su.uMoonVis.value = p.moonVis;
            this.renderer.setClearColor(0, 1);
            Actors.setEnv(p, near, far, fog);
            WorldView.sync(t, this.cam.x, this.cam.z, budget);
            Actors.update(t, this.mode === 'follow' && !this.third ? this.follow : null, this.cam);
            Particles.update(t, this.cam);
            this.camera.far = Math.max(300, far * 1.6); this.camera.updateProjectionMatrix();
        },
        render() {
            this.sky.position.copy(this.camera.position);
            const showPath = S.showPath && !this.exporting && !(this.mode === 'path' && this.playing) && !UI.viewer.hidden;
            if (showPath) PathViz.build(this.C, this.scene, this.kf, this.sel && this.sel.track === 'cam' ? this.sel.id : null);
            if (PathViz.obj) PathViz.obj.visible = showPath;
            if (!Post.render(this.renderer, this.scene, this.camera, this.light ? this.light.daylight : 1)) { this.renderer.setRenderTarget(null); this.renderer.render(this.scene, this.camera); }
            Flash.afterRender(this.renderer);
        },
        frame(ts) {
            if (!this.open || this.exporting) return;
            const n = ts || now();   // the browser's own frame time is steadier than the clock
            if (n - this.last < Gfx.read().minMs - 1) return;   // your FPS cap counts here too
            const dt = clamp((n - this.last) / 1000, 0, 0.1);
            this.last = n; Post.dt = dt;
            this.fpsS += dt; this.fpsN = (this.fpsN || 0) + 1;
            if (this.fpsS > 0.5) { this.fps = Math.round(this.fpsN / this.fpsS); this.fpsS = 0; this.fpsN = 0; }
            if (this.playing) {
                const sp = this.rate * (this.kf.off.speed ? 1 : this.speedAt(this.t));
                const stop = this.kf.outT != null && this.t < this.kf.outT ? this.kf.outT : this.end;
                this.t += dt * 1000 * sp;
                if (this.t >= stop) { this.t = stop; this.playing = false; }
            }
            this.updateCamera(dt);
            this.applyCamera();
            this.applyEnv(this.t, this.playing ? 14 : 40);
            Flash.frame();
            // draw only while something changes (plus a short tail for exposure to settle)
            const c = this.camera, q = c.quaternion, p = c.position;
            const sig = this.t + '|' + p.x + '|' + p.y + '|' + p.z + '|' + q.x + '|' + q.y + '|' + q.z + '|' + q.w + '|' + c.fov + '|' + WorldView.meshUploads + '|' + Atlas.version + '|' + this.keys.size;
            if (sig !== this.lastSig || this.playing) { this.lastSig = sig; this.idle = 0; }
            if ((this.idle = (this.idle || 0) + 1) < 50) this.render();
            UI.viewer.tick();
        },

        // keyframes
        edit(fn) {
            this.undoStack.push(JSON.stringify(this.kf));
            if (this.undoStack.length > 200) this.undoStack.shift();
            this.redoStack.length = 0;
            fn(this.kf);
            this.kfChanged();
        },
        // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.
        kfChanged() {
            for (const k of ['cam', 'tod', 'speed']) this.kf[k].sort((a, b) => a.t - b.t);
            if (this.sel && !this.findKf(this.sel)) this.sel = null;
            if (this.mode === 'path' && !this.kf.cam.length) this.mode = 'free';
            Flash.onKfChanged();
            this.kfVer++;
            this.saveKf(false);
            UI.viewer.refresh();
        },
        undo() { if (!this.undoStack.length) return; this.redoStack.push(JSON.stringify(this.kf)); this.kf = Tracks.norm(JSON.parse(this.undoStack.pop())); this.kfChanged(); UI.toast('Undo'); },
        redo() { if (!this.redoStack.length) return; this.undoStack.push(JSON.stringify(this.kf)); this.kf = Tracks.norm(JSON.parse(this.redoStack.pop())); this.kfChanged(); UI.toast('Redo'); },
        findKf(sel) { return sel && this.kf[sel.track] ? this.kf[sel.track].find(k => k.id === sel.id) : null; },
        camKfFromView(t) { const c = this.cam; return { id: uid(), t: Math.round(t), x: c.x, y: c.y, z: c.z, yaw: c.yaw, pitch: c.pitch, roll: c.roll, fov: c.fov, ease: 'smooth' }; },
        addCamKf() {
            const t = Math.round(this.t);
            this.edit(kf => {
                const ex = kf.cam.find(k => Math.abs(k.t - t) < 25);
                const nk = this.camKfFromView(t);
                if (ex) { nk.id = ex.id; nk.ease = ex.ease; Object.assign(ex, nk); } else kf.cam.push(nk);
                this.sel = { track: 'cam', id: nk.id };
            });
            UI.toast('Camera keyframe at ' + fmtTime(t, true) + ' (' + this.kf.cam.length + ')');
        },
        addScalarKf(track, v) {
            const t = Math.round(this.t);
            if (v == null) v = track === 'tod' ? Math.round(this.env ? this.env.tod : 6000) : 1;
            this.edit(kf => {
                const ex = kf[track].find(k => Math.abs(k.t - t) < 25);
                if (ex) { ex.v = v; this.sel = { track, id: ex.id }; }
                else { const k = { id: uid(), t, v }; kf[track].push(k); this.sel = { track, id: k.id }; }
            });
        },
        updateSelected() {
            const k = this.findKf(this.sel);
            if (!k) { UI.toast('Select a keyframe first'); return; }
            this.edit(() => {
                if (this.sel.track === 'cam') { const c = this.cam; Object.assign(k, { x: c.x, y: c.y, z: c.z, yaw: c.yaw, pitch: c.pitch, roll: c.roll, fov: c.fov }); }
                else if (this.sel.track === 'tod' && this.env) k.v = Math.round(this.env.tod);
            });
            UI.toast('Keyframe updated');
        },
        deleteSelected() {
            const sel = this.sel;
            if (!this.findKf(sel)) return;
            this.edit(kf => { kf[sel.track] = kf[sel.track].filter(k => k.id !== sel.id); });
            this.sel = null;
            UI.viewer.refresh();
        },
        selectKf(sel, jump) {
            this.sel = sel;
            const k = this.findKf(sel);
            if (k && jump) { this.playing = false; this.seek(k.t); if (sel.track === 'cam' && this.mode !== 'path') { this.mode = 'free'; Object.assign(this.cam, { x: k.x, y: k.y, z: k.z, yaw: k.yaw, pitch: k.pitch, roll: k.roll, fov: k.fov }); } }
            UI.viewer.refresh();
        },
        jumpKf(dir) {
            const all = [...this.kf.cam, ...this.kf.tod, ...this.kf.speed].map(k => k.t).sort((a, b) => a - b);
            const t = dir > 0 ? all.find(x => x > this.t + 1) : all.reverse().find(x => x < this.t - 1);
            if (t != null) { this.playing = false; this.seek(t); }
        },
        setIn(clear) { this.edit(kf => { kf.inT = clear ? null : Math.round(this.t); if (kf.outT != null && kf.inT != null && kf.outT <= kf.inT) kf.outT = null; }); },
        setOut(clear) { this.edit(kf => { kf.outT = clear ? null : Math.round(this.t); if (kf.inT != null && kf.outT != null && kf.inT >= kf.outT) kf.inT = null; }); },
        previewPath() {
            if (!this.kf.cam.length) { UI.toast('Add camera keyframes first (K)'); return; }
            this.mode = 'path';
            this.seek(this.kf.inT != null ? this.kf.inT : this.kf.cam[0].t);
            this.playing = true;
            UI.viewer.refresh();
        },
        saveKf(immediate) {
            clearTimeout(this.saveTimer);
            const R = this.R; if (!R) return;
            const run = () => { R.meta.kf = JSON.parse(JSON.stringify(this.kf)); DB.putMeta(Object.assign({}, R.meta)).catch(e => WARN('save keyframes', e)); };
            if (immediate) run(); else this.saveTimer = setTimeout(run, 700);
        },
        screenshot() {
            if (!this.renderer) return;
            this.render();
            this.renderer.domElement.toBlob(b => { if (b) { download(b, fileSafe(this.R.meta.name) + ' ' + fmtTime(this.t).replace(/:/g, '-') + '.png'); UI.toast('Screenshot saved'); } }, 'image/png');
        },

        // input
        onKey(e, down) {
            const code = e.code;
            if (!down) { this.keys.delete(code); return; }
            const locked = document.pointerLockElement === UI.viewer.canvas;
            if (UI.viewer.dialogOpen()) { if (code === 'Escape') UI.viewer.closeDialogs(); return; }
            if (this.exporting) { if (code === 'Escape') Exporter.cancel = true; return; }
            if (Flash.onKey(e, code, locked)) return;
            const movement = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ControlLeft', 'ControlRight', 'KeyQ', 'KeyE', 'KeyZ', 'KeyX'];
            if (locked && (movement.includes(code) || code === 'Space' || code === 'ShiftLeft' || code === 'ShiftRight')) {
                this.keys.add(code);
                if (['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space'].includes(code) && this.mode !== 'free' && this.mode !== 'walk' && !(this.mode === 'follow' && this.third)) this.toFree();
                if (this.mode === 'follow' && this.third && ['KeyW', 'KeyA', 'KeyS', 'KeyD'].includes(code)) this.toFree();
                return;
            }
            if (e.repeat && !['ArrowLeft', 'ArrowRight', 'Comma', 'Period'].includes(code)) return;
            const ctrl = e.ctrlKey || e.metaKey;
            if (ctrl && code === 'KeyZ') { e.shiftKey ? this.redo() : this.undo(); return; }
            if (ctrl && code === 'KeyY') { this.redo(); return; }
            if (ctrl && code === 'KeyE') { UI.viewer.openExport(); return; }
            switch (code) {
                case 'KeyP': case 'Space': this.togglePlay(); break;
                case 'ArrowLeft': this.playing = false; this.seek(this.t - (e.shiftKey ? 1000 : ctrl ? 30000 : 5000)); break;
                case 'ArrowRight': this.playing = false; this.seek(this.t + (e.shiftKey ? 1000 : ctrl ? 30000 : 5000)); break;
                case 'Comma': this.step(-50); break;
                case 'Period': this.step(50); break;
                case 'Home': this.seek(0); break;
                case 'End': this.seek(this.end); break;
                case 'KeyK': this.addCamKf(); break;
                case 'KeyU': this.updateSelected(); break;
                case 'Delete': case 'Backspace': this.deleteSelected(); break;
                case 'BracketLeft': this.jumpKf(-1); break;
                case 'BracketRight': this.jumpKf(1); break;
                case 'KeyI': this.setIn(e.shiftKey); break;
                case 'KeyO': this.setOut(e.shiftKey); break;
                case 'KeyC': this.mode === 'path' ? this.toFree() : this.setMode('path'); break;
                case 'KeyV': this.previewPath(); break;
                case 'KeyF': if (this.mode === 'follow') { this.third = !this.third; UI.viewer.refresh(); } break;
                case 'KeyR': this.cam.roll = 0; this.cam.fov = 70; break;
                case 'Tab': UI.viewer.toggleHidden(); break;
                case 'F2': this.screenshot(); break;
                case 'KeyH': case 'F1': UI.viewer.toggleHelp(); break;
                case 'Escape': break;
                default:
                    if (/^Digit[0-9]$/.test(code)) {
                        const n = +code.slice(5);
                        if (n === 0) this.toFree();
                        else { const p = UI.viewer.playerIds()[n - 1]; if (p != null) this.setMode('follow', p); }
                    } else return;
            }
        },
        onWheel(e) {
            if (this.mode === 'follow' && this.third) { this.orbit.dist = clamp(this.orbit.dist * Math.pow(1.1, Math.sign(e.deltaY)), 1, 40); return; }
            if (e.altKey) { this.cam.fov = clamp(this.cam.fov + Math.sign(e.deltaY) * 3, 5, 150); return; }
            this.flySpeed = clamp(this.flySpeed * Math.pow(1.15, -Math.sign(e.deltaY)), 0.5, 200);
            UI.viewer.flash('Fly speed ' + this.flySpeed.toFixed(1) + ' blocks/s');
        }
    };

    // icons
    // 11×11 pixel icons, drawn as crisp SVG so they sit next to Miniblox's own pixel art.
    const ICONS = {
        play: ['...........', '...#.......', '...##......', '...###.....', '...####....', '...#####...', '...####....', '...###.....', '...##......', '...#.......', '...........'],
        pause: ['...........', '..##...##..', '..##...##..', '..##...##..', '..##...##..', '..##...##..', '..##...##..', '..##...##..', '..##...##..', '..##...##..', '...........'],
        start: ['...........', '.##.....#..', '.##....##..', '.##...###..', '.##..####..', '.##.#####..', '.##..####..', '.##...###..', '.##....##..', '.##.....#..', '...........'],
        end: ['...........', '..#.....##.', '..##....##.', '..###...##.', '..####..##.', '..#####.##.', '..####..##.', '..###...##.', '..##....##.', '..#.....##.', '...........'],
        back: ['...........', '...........', '....#....#.', '...##...##.', '..###..###.', '.####.####.', '..###..###.', '...##...##.', '....#....#.', '...........', '...........'],
        fwd: ['...........', '...........', '.#....#....', '.##...##...', '.###..###..', '.####.####.', '.###..###..', '.##...##...', '.#....#....', '...........', '...........'],
        key: ['...........', '.....#.....', '....###....', '...#####...', '..#######..', '.#########.', '..#######..', '...#####...', '....###....', '.....#.....', '...........'],
        move: ['.....#.....', '....###....', '.....#.....', '.....#.....', '.#...#...#.', '###########', '.#...#...#.', '.....#.....', '.....#.....', '....###....', '.....#.....'],
        user: ['...........', '...#####...', '...#####...', '...#####...', '...#####...', '...........', '.#########.', '.#########.', '.#########.', '.#########.', '...........'],
        path: ['...........', '........###', '........###', '........###', '.......#...', '......#....', '....##.....', '...#.......', '###........', '###........', '###........'],
        eye: ['...........', '...........', '...#####...', '..#.....#..', '.#..###..#.', '#...###...#', '.#..###..#.', '..#.....#..', '...#####...', '...........', '...........'],
        eyeoff: ['...........', '...........', '...........', '...........', '#.........#', '.##.....##.', '...#####...', '..#..#..#..', '.#...#...#.', '...........', '...........'],
        gear: ['....###....', '.##.###.##.', '.#########.', '..##...##..', '###.....###', '###.....###', '###.....###', '..##...##..', '.#########.', '.##.###.##.', '....###....'],
        close: ['...........', '.##.....##.', '.###...###.', '..###.###..', '...#####...', '....###....', '...#####...', '..###.###..', '.###...###.', '.##.....##.', '...........'],
        help: ['...........', '...#####...', '..##...##..', '.......##..', '......##...', '.....##....', '.....##....', '...........', '.....##....', '.....##....', '...........'],
        film: ['###########', '#.#.....#.#', '###.....###', '#.#.....#.#', '###.....###', '#.#.....#.#', '###.....###', '#.#.....#.#', '###.....###', '#.#.....#.#', '###########'],
        shot: ['...........', '...........', '...###.....', '.#########.', '.#..###..#.', '.#.#...#.#.', '.#.#...#.#.', '.#..###..#.', '.#########.', '...........', '...........'],
        undo: ['...........', '...#.......', '..##.......', '.#######...', '..##....#..', '...#.....#.', '.........#.', '.........#.', '........#..', '....####...', '...........'],
        redo: ['...........', '.......#...', '.......##..', '...#######.', '..#....##..', '.#.....#...', '.#.........', '.#.........', '..#........', '...####....', '...........'],
        trash: ['....###....', '.#########.', '...........', '..#######..', '..#.#.#.#..', '..#.#.#.#..', '..#.#.#.#..', '..#.#.#.#..', '..#.#.#.#..', '..#######..', '...........'],
        pen: ['........##.', '.......#.##', '......#.##.', '.....#.##..', '....#.##...', '...#.##....', '..#.##.....', '.#.##......', '.###.......', '.##........', '...........'],
        save: ['.....#.....', '.....#.....', '.....#.....', '..#..#..#..', '...#.#.#...', '....###....', '.....#.....', '...........', '#.........#', '#.........#', '###########'],
        load: ['.....#.....', '....###....', '...#.#.#...', '..#..#..#..', '.....#.....', '.....#.....', '.....#.....', '...........', '#.........#', '#.........#', '###########'],
        rec: ['...........', '...........', '....###....', '...#####...', '..#######..', '..#######..', '..#######..', '...#####...', '....###....', '...........', '...........'],
        stop: ['...........', '...........', '..#######..', '..#######..', '..#######..', '..#######..', '..#######..', '..#######..', '..#######..', '...........', '...........'],
        sun: ['.....#.....', '.#...#...#.', '..#.....#..', '....###....', '...#####...', '##.#####.##', '...#####...', '....###....', '..#.....#..', '.#...#...#.', '.....#.....'],
        bag: ['...........', '....###....', '...#...#...', '.#########.', '.#########.', '.##.....##.', '.#########.', '.#########.', '.#########.', '.#########.', '...........'],
        walk: ['.....##....', '.....##....', '...........', '....####...', '...#.##.#..', '..#..##..#.', '.....##....', '....#..#...', '...#....#..', '..#.....#..', '..#......#.'],
        clock: ['...#####...', '..#.....#..', '.#...#...#.', '#....#....#', '#....#....#', '#....###..#', '#.........#', '#.........#', '.#.......#.', '..#.....#..', '...#####...']
    };
    const _icoCache = {};
    function ico(n, cls) {
        const k = n + '|' + (cls || '');
        if (_icoCache[k]) return _icoCache[k];
        const g = ICONS[n] || ICONS.help;
        let d = '';
        g.forEach((row, y) => { for (let x = 0; x < row.length;) { if (row[x] !== '#') { x++; continue; } let e = x; while (row[e] === '#') e++; d += `M${x} ${y}h${e - x}v1h${x - e}z`; x = e; } });
        return (_icoCache[k] = `<svg class="mb-i${cls ? ' ' + cls : ''}" viewBox="0 0 11 11" shape-rendering="crispEdges" aria-hidden="true"><path fill="currentColor" d="${d}"/></svg>`);
    }

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    // styles, same look as the Yeti menu and Miniblox's settings
    const CSS = `
/* YetiClient, (c) 2026 Venin. All rights reserved. */
#mbr-ui,#mbr-viewer{--f:"Miniblox-Regular","Miniblox",ui-monospace,monospace;--ft:"Miniblox","Miniblox-Regular",ui-monospace,monospace;--panel:rgba(15,16,26,.82);--hud:rgba(15,16,26,.72);--line:rgba(255,255,255,.28);--line2:rgba(255,255,255,.14);--teal:#14b8a6;--tealbg:rgba(20,184,166,.32);--yel:#fde047;--green:rgba(39,103,73,.88);--greenh:rgba(50,130,92,.95);--red:rgba(150,32,32,.85);--redh:rgba(185,45,45,.95);--dim:rgba(255,255,255,.62);--blue:#3b5bdb}
#mbr-ui{position:fixed;inset:0;pointer-events:none;z-index:2147483600;font:13.6px/1.35 var(--f);letter-spacing:.08em;color:#fff}
#mbr-ui *,#mbr-viewer *{box-sizing:border-box}
#mbr-ui button,#mbr-viewer button,#mbr-ui input,#mbr-viewer input,#mbr-ui select,#mbr-viewer select{font-family:var(--f);letter-spacing:.08em}
.mb-i{width:22px;height:22px;flex:none;display:block}
.mb-i.m{width:16.5px;height:16.5px}
.mb-panel{background:var(--panel);border:3px solid var(--line);backdrop-filter:blur(8px);color:#fff}
.mb-label{font-size:11.9px;font-weight:600;letter-spacing:.1em;color:#fff}
.mb-h{font-size:13.6px;letter-spacing:.08em;color:rgba(255,255,255,.92);display:flex;align-items:center;gap:7px}
.mb-h .mb-i{width:16.5px;height:16.5px;color:var(--teal)}
.mb-dim{color:var(--dim)}
.mb-sp{flex:1}
.mb-key{display:inline-block;border:2px solid #000;background:rgba(255,255,255,.14);padding:0 5px;font-size:11.9px;font-weight:700;line-height:16px;min-width:20px;text-align:center;white-space:nowrap;color:#fff}
.mb-key.sm{border-width:1px;font-size:10.2px;line-height:13px;padding:0 4px;min-width:16px}
.mb-btn{appearance:none;display:inline-flex;align-items:center;justify-content:center;gap:6px;height:28px;padding:0 11px;border:2px solid var(--line);border-radius:0;background:rgba(255,255,255,.1);color:#fff;font-size:11.9px;cursor:pointer;white-space:nowrap;backdrop-filter:blur(4px);transition:background .08s}
.mb-btn:hover{background:rgba(255,255,255,.27)}
.mb-btn:active{transform:translateY(1px)}
.mb-btn.go{background:var(--green)}.mb-btn.go:hover{background:var(--greenh)}
.mb-btn.bad{background:var(--red)}.mb-btn.bad:hover{background:var(--redh)}
.mb-btn.on{background:var(--tealbg);border-color:var(--teal)}
.mb-btn.sq{width:30px;padding:0}
.mb-btn.sq .mb-i{width:16.5px;height:16.5px}
.mb-btn:disabled{opacity:.32;cursor:default;transform:none}
.mb-btn:disabled:hover{background:rgba(255,255,255,.14)}
.mb-seg{display:inline-flex;border:2px solid var(--line);height:30px;flex:none}
.mb-seg button{appearance:none;border:0;border-right:1px solid var(--line2);background:rgba(255,255,255,.08);color:rgba(255,255,255,.85);font-size:11.9px;padding:0 12px;display:flex;align-items:center;gap:6px;cursor:pointer}
.mb-seg button:last-child{border-right:0}
.mb-seg button:hover{background:rgba(255,255,255,.2)}
.mb-seg button.on{background:var(--tealbg);color:#fff}
.mb-seg .mb-i{width:16.5px;height:16.5px}
.mb-in{background:rgba(0,0,0,.38);border:1px solid rgba(255,255,255,.45);border-radius:0;color:#fff;font-size:11.9px;height:24px;padding:0 6px;min-width:0;outline:none}
.mb-in:focus{border-color:var(--teal)}
select.mb-in{appearance:none;-webkit-appearance:none;padding-right:20px;cursor:pointer;background-image:url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 5 3' shape-rendering='crispEdges'%3E%3Cpath fill='%23fff' d='M0 0h5v1H0zM1 1h3v1H1zM2 2h1v1H2z'/%3E%3C/svg%3E");background-repeat:no-repeat;background-position:right 6px center;background-size:10px 6px}
select.mb-in option{background:#0c0e1c;color:#fff}
input[type=range].mb-rng{appearance:none;-webkit-appearance:none;background:transparent;height:18px;min-width:0;flex:1;cursor:pointer;margin:0}
input[type=range].mb-rng::-webkit-slider-runnable-track{height:4px;background:rgba(255,255,255,.22)}
input[type=range].mb-rng::-webkit-slider-thumb{-webkit-appearance:none;width:8px;height:16px;margin-top:-6px;background:#fff;border:1px solid #0a0c1a}
input[type=range].mb-rng:focus{outline:none}
input[type=range].mb-rng:focus::-webkit-slider-thumb{background:var(--teal)}
input[type=checkbox].mb-tog{appearance:none;-webkit-appearance:none;width:30px;height:16px;border:1px solid var(--line);background:rgba(0,0,0,.38);position:relative;cursor:pointer;flex:none;margin:0}
input[type=checkbox].mb-tog::after{content:"";position:absolute;left:2px;top:2px;width:10px;height:10px;background:rgba(255,255,255,.7);transition:left .1s}
input[type=checkbox].mb-tog:checked{background:var(--tealbg);border-color:var(--teal)}
input[type=checkbox].mb-tog:checked::after{left:16px;background:#fff}
.mb-row{display:flex;align-items:center;gap:8px;min-height:28px}
.mb-row>.l{width:74px;flex:none;font-size:11.9px;color:var(--dim)}
.mb-row>.l.w{width:auto;flex:1;color:#fff}
.mb-row>.v{width:42px;flex:none;text-align:right;font-size:11.9px}
.mb-row .mb-in{flex:1;width:0}
.mb-sec{padding:10px 12px;border-top:2px solid var(--line2)}
.mb-sec:first-child{border-top:0}
.mb-sec>.mb-label{display:block;margin-bottom:7px}
.mb-note{font-size:11.9px;color:var(--dim);line-height:1.5}
.mb-btns{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
.mb-scroll{overflow:auto;scrollbar-width:thin;scrollbar-color:rgba(255,255,255,.35) transparent}
.mb-toasts{position:absolute;top:12px;right:12px;display:flex;flex-direction:column;gap:6px;align-items:flex-end}
body:has(#mbr-viewer) .mb-toasts{top:74px;right:310px}
.mb-toast{pointer-events:auto;background:var(--hud);padding:8px 12px;max-width:440px;font-size:13.6px;backdrop-filter:blur(4px);transition:opacity .35s,transform .35s}
.mb-toast.out{opacity:0;transform:translateX(8px)}
.mb-recchip{position:absolute;top:10px;left:10px;pointer-events:auto;cursor:pointer;display:none;align-items:center;gap:9px;background:var(--hud);padding:7px 12px 7px 10px;backdrop-filter:blur(4px)}
.mb-recchip:hover{background:rgba(40,16,20,.85)}
.mb-recchip .dot,.mb-strip .dot{width:10px;height:10px;background:#ef4444;animation:mbblink 1s steps(1) infinite;flex:none}
.mb-recchip .x{font-size:11.9px;color:var(--dim)}
@keyframes mbblink{50%{opacity:.15}}
.mb-navbtn{pointer-events:auto;position:absolute;left:50%;bottom:76px;transform:translateX(-50%);display:none;align-items:center;gap:8px;height:34px;padding:0 14px;background:var(--panel);border:3px solid var(--line);color:#fff;cursor:pointer;font-size:11.9px}
.mb-navbtn:hover{background:rgba(20,60,70,.95)}
.mb-nat .mb-i{width:22px;height:22px;margin:0 auto}
.mb-back{position:absolute;inset:0;background:rgba(4,6,14,.55);pointer-events:auto;display:flex;align-items:center;justify-content:center;backdrop-filter:blur(2px)}
.mb-modal{width:min(960px,94vw);max-height:88vh;display:flex;flex-direction:column}
.mb-mhead{display:flex;align-items:center;gap:10px;padding:14px 16px 12px;border-bottom:2px solid var(--line2);flex:none}
.mb-title{font:20.4px var(--f);letter-spacing:.08em;line-height:1.1}
.mb-mhead .mb-i.big{width:27.5px;height:27.5px;color:var(--teal)}
.mb-strip{display:flex;align-items:center;gap:10px;margin:12px 16px 0;padding:8px 8px 8px 12px;background:rgba(255,255,255,.06);border:1px solid var(--line2);min-height:44px;flex:none}
.mb-grid{display:grid;grid-auto-rows:max-content;grid-template-columns:repeat(auto-fill,minmax(250px,1fr));gap:12px;padding:6px 16px 16px;align-content:start}
.mb-card{border:3px solid var(--line);overflow:hidden;background:rgba(255,255,255,.07);display:flex;flex-direction:column}
.mb-thumb{position:relative;aspect-ratio:16/9;background:#11152a;cursor:pointer;overflow:hidden}
.mb-thumb img{width:100%;height:100%;object-fit:cover;display:block}
.mb-thumb .ph{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;color:rgba(255,255,255,.16)}
.mb-thumb .ph .mb-i{width:44px;height:44px}
.mb-thumb .chip{position:absolute;padding:2px 6px;font-size:10.2px;background:rgba(10,12,26,.85)}
.mb-thumb .dur{right:6px;bottom:6px}
.mb-thumb .st{left:6px;top:6px;font-weight:700;letter-spacing:.12em}
.mb-thumb .st.rec{background:#b91c1c}.mb-thumb .st.part{background:#a16207}
.mb-thumb .hov{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(10,12,26,.45);opacity:0;transition:opacity .1s}
.mb-thumb:hover .hov{opacity:1}
.mb-thumb .hov .mb-i{width:44px;height:44px}
.mb-cbody{padding:9px 10px 10px;display:flex;flex-direction:column;gap:3px;min-width:0}
.mb-cname{font-size:13.6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mb-csub{font-size:10.2px;color:var(--dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mb-cact{display:flex;gap:5px;margin-top:7px}
.mb-cact .mb-btn{height:26px}
.mb-empty{grid-column:1/-1;text-align:center;padding:38px 10px 30px;color:var(--dim);font-size:11.9px;line-height:1.7}
.mb-empty .mb-i{width:55px;height:55px;margin:0 auto 14px;color:rgba(255,255,255,.22)}
.mb-foot{display:flex;align-items:center;gap:12px;padding:10px 16px;border-top:2px solid var(--line2);font-size:11.9px;flex:none}
.mb-xp{position:relative;flex:1;max-width:300px;height:18px;border:2px solid var(--line);background:rgba(0,0,0,.4)}
.mb-xp>i{position:absolute;left:0;top:0;bottom:0;background:var(--blue);min-width:2px}
.mb-xp>span{position:absolute;inset:0;display:flex;align-items:center;justify-content:center;font-size:10.2px;text-shadow:0 1px 0 #000}
.mb-form{padding:4px 16px 14px}
.mb-form .mb-row{padding:3px 0}
.mb-form .mb-row>.l{width:210px;color:#fff}
.mb-form .hint{font-size:10.2px;color:var(--dim);margin:-1px 0 5px;line-height:1.5}
.mb-form .mb-label{display:block;margin:14px 0 5px}
#mbr-viewer{position:fixed;inset:0;z-index:2147483000;background:#05060c;font:13.6px/1.35 var(--f);letter-spacing:.08em;color:#fff;user-select:none;overflow:hidden}
#mbr-viewer canvas.mbr-view{position:absolute;inset:0;width:100%;height:100%;display:block;outline:none}
.mb-top{position:absolute;top:10px;left:10px;right:10px;height:50px;display:flex;align-items:center;gap:8px;padding:0 10px}
.mb-top .grp{flex:1;display:flex;align-items:center;gap:8px;min-width:0}
.mb-top .grp.r{justify-content:flex-end}
.mb-brand{display:flex;align-items:center;gap:8px;flex:none}
.mb-brand .mb-i{color:var(--teal)}
.mb-brand b{font:17px var(--f);letter-spacing:.08em;font-weight:400}
.mb-rname{font-size:11.9px;color:var(--dim);white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0}
.mb-vsep{width:2px;height:24px;background:var(--line2);flex:none}
.mb-dock{position:absolute;top:70px;bottom:206px;display:flex;flex-direction:column;overflow:hidden}
.mb-dock.l{left:10px;width:232px}
.mb-dock.r{right:10px;width:282px}
.mb-dhead{display:flex;align-items:center;gap:8px;padding:11px 12px 9px;border-bottom:2px solid var(--line2);flex:none}
.mb-dock .mb-scroll{flex:1;min-height:0}
.mb-pl{display:flex;align-items:center;gap:8px;padding:5px 10px 5px 12px;cursor:pointer}
.mb-pl:hover{background:rgba(255,255,255,.07)}
.mb-pl.on{background:var(--tealbg)}
.mb-pl.gone{opacity:.4}
.mb-pl .face{width:22px;height:22px;image-rendering:pixelated;background:#2a2f45;flex:none;border:1px solid rgba(255,255,255,.3)}
.mb-pl .n{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;font-size:12.5px}
.mb-pl .tag{font-size:10.2px;color:var(--yel)}
.mb-pl .tag.you{color:var(--teal)}
.mb-pl .eye{color:rgba(255,255,255,.55);padding:2px;display:flex}
.mb-pl .eye:hover{color:#fff}
.mb-pl .eye .mb-i{width:16.5px;height:16.5px}
.mb-dfoot{padding:8px 12px;border-top:2px solid var(--line2);font-size:10.2px;color:var(--dim);line-height:1.6;flex:none}
.mb-tabs{display:flex;margin:10px 12px 2px;border:2px solid var(--line);flex:none}
.mb-tabs button{flex:1;appearance:none;border:0;border-right:1px solid var(--line2);background:rgba(255,255,255,.06);color:var(--dim);font-size:11px;height:26px;padding:0;cursor:pointer;letter-spacing:.04em}
.mb-tabs button:last-child{border-right:0}
.mb-tabs button:hover{color:#fff}
.mb-tabs button.on{background:var(--tealbg);color:#fff}
.mb-tl{position:absolute;left:10px;right:10px;bottom:10px;height:186px;display:flex;flex-direction:column;overflow:hidden}
.mb-tlhead{display:flex;align-items:center;gap:8px;padding:7px 10px;border-bottom:2px solid var(--line2);flex:none}
.mb-tlhead .grp{display:flex;align-items:center;gap:6px;flex:1;min-width:0}
.mb-tlhead .grp.c{justify-content:center;flex:none}
.mb-tlhead .grp.r{justify-content:flex-end}
.mb-tb{appearance:none;border:0;background:transparent;color:#fff;width:32px;height:30px;display:flex;align-items:center;justify-content:center;cursor:pointer;flex:none}
.mb-tb:hover{background:rgba(255,255,255,.14)}
.mb-tb .mb-i{width:16.5px;height:16.5px}
.mb-tb.big{width:42px;height:32px;background:var(--tealbg);border:2px solid var(--line)}
.mb-tb.big:hover{background:rgba(20,184,166,.5)}
.mb-tb.big .mb-i{width:22px;height:22px}
.mb-clock{font-size:13.6px;min-width:172px;text-align:center;white-space:nowrap}
.mb-clock .d{color:var(--dim)}
.mb-io{height:26px;font-size:10.2px;padding:0 8px}
.mb-io b{color:var(--yel);font-weight:400;margin-left:2px}
.mbr-tl{display:block;width:100%;flex:1;min-height:0;cursor:crosshair}
.mb-chat{position:absolute;left:252px;bottom:216px;max-width:44%;display:flex;flex-direction:column;gap:2px;pointer-events:none}
.mb-chat div{background:var(--hud);padding:2px 8px;font-size:11.9px;width:fit-content;max-width:100%;overflow-wrap:anywhere}
.mb-hint{position:absolute;left:50%;top:70px;transform:translateX(-50%);display:flex;align-items:center;gap:10px;background:var(--hud);padding:7px 13px 7px 8px;pointer-events:none;white-space:nowrap;backdrop-filter:blur(4px)}
.mb-hint .ib{width:30px;height:30px;border:1px solid rgba(255,255,255,.5);display:flex;align-items:center;justify-content:center}
.mb-hint .ib .mb-i{width:16.5px;height:16.5px}
.mb-hint .tx{font-size:13.6px;display:flex;align-items:center;gap:8px;margin-top:2px}
.mb-flash{position:absolute;left:50%;top:44%;transform:translate(-50%,-50%);background:var(--hud);padding:7px 14px;opacity:0;transition:opacity .25s;pointer-events:none;font-size:13.6px}
.mb-load{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:16px;background:#0c0e18;z-index:10}
.mb-load .mb-title{font-size:22px}
.mb-lbar{width:min(380px,70vw);height:16px;border:2px solid var(--line);background:rgba(0,0,0,.4)}
.mb-lbar i{display:block;height:100%;width:0;background:#48bb78}
.mb-dlg{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:min(560px,92vw);max-height:84vh;display:flex;flex-direction:column;z-index:6}
.mb-dlg .mb-form{overflow:auto}
.mb-dlg .mb-form .mb-row>.l{width:140px}
.mb-dlg .act{display:flex;justify-content:flex-end;gap:8px;padding:12px 16px;border-top:2px solid var(--line2);flex:none}
.mb-help{display:grid;grid-template-columns:auto 1fr;gap:7px 16px;align-items:center;padding:4px 16px 16px;font-size:11.9px}
.mb-help .k{display:flex;gap:4px;flex-wrap:wrap}
.mb-help .mb-label{grid-column:1/3;margin-top:10px}
#mbr-viewer.mb-hidden .mb-panel,#mbr-viewer.mb-hidden .mb-hint{display:none}
#mbr-viewer.mb-hidden .mb-chat{left:16px;bottom:16px}
@media (max-width:1180px){.mb-rname,.mb-top .lbl{display:none}.mb-seg button{padding:0 9px}}
@media (max-width:980px){.mb-dock.l{width:190px}.mb-dock.r{width:250px}.mb-chat{left:210px}.mb-brand b{display:none}}
@media (max-width:860px){.mb-tlhead .grp.r .lbl,.mb-io b,.mb-clock .d,.mb-hint{display:none}.mb-tlhead{gap:6px;padding:7px 8px}.mb-dock.l{width:170px}.mb-dock.r{width:236px}.mb-chat{left:190px}}
`;

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    // ui
    const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
    function parseTime(s) {
        s = String(s).trim();
        if (!s) return NaN;
        const p = s.split(':').map(Number);
        if (p.some(x => !isFinite(x))) return NaN;
        let sec = 0; for (const x of p) sec = sec * 60 + x;
        return Math.round(sec * 1000);
    }
    const deg = r => Math.round(r * 180 / Math.PI * 10) / 10;
    const rad = d => d * Math.PI / 180;
    const GFX_PICK = [['auto', 'Same as Miniblox'], ['full', 'Everything on']];
    const faceCache = new Map();
    function faceIcon(R, key) {
        if (!key || !R.skins[key]) return '';
        if (faceCache.has(key)) return faceCache.get(key);
        faceCache.set(key, '');
        const im = new Image();
        im.onload = () => {
            try {
                const cv = document.createElement('canvas'); cv.width = cv.height = 16;
                const c = cv.getContext('2d'); c.imageSmoothingEnabled = false;
                const k = im.width / 64;
                c.drawImage(im, 8 * k, 8 * k, 8 * k, 8 * k, 0, 0, 16, 16);
                c.drawImage(im, 40 * k, 8 * k, 8 * k, 8 * k, 0, 0, 16, 16);
                faceCache.set(key, cv.toDataURL());
                document.querySelectorAll('#mbr-viewer img[data-face="' + key + '"]').forEach(el => { el.src = faceCache.get(key); });
            } catch (e) {}
        };
        im.src = R.skins[key];
        return '';
    }
    // small JPEG of a canvas for the library cards; null if the canvas is blank or unreadable
    function thumbOf(src) {
        try {
            const w = src.width, hh = src.height;
            if (!w || !hh) return null;
            const cv = document.createElement('canvas'); cv.width = 384; cv.height = 216;
            const c = cv.getContext('2d');
            const a = 16 / 9, sa = w / hh;
            let sw = w, sh = hh, sx = 0, sy = 0;
            if (sa > a) { sw = hh * a; sx = (w - sw) / 2; } else { sh = w / a; sy = (hh - sh) / 2; }
            c.drawImage(src, sx, sy, sw, sh, 0, 0, 384, 216);
            const px = c.getImageData(0, 0, 384, 216).data;
            let lit = 0;
            for (let i = 0; i < px.length; i += 4 * 97) if (px[i] + px[i + 1] + px[i + 2] > 24) lit++;
            if (lit < 20) return null;
            return cv.toDataURL('image/jpeg', 0.72);
        } catch (e) { return null; }
    }
    const fmtDate = ms => { const d = new Date(ms || 0); return d.toLocaleDateString([], { month: 'short', day: 'numeric' }) + ', ' + d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }); };
    const tog = (attr, on) => `<input type="checkbox" class="mb-tog" ${attr} ${on ? 'checked' : ''}>`;
    const rng = (attr, mn, mx, st, v) => `<input type="range" class="mb-rng" min="${mn}" max="${mx}" step="${st}" value="${v}" ${attr}>`;

    const UI = {
        root: null, style: null,
        ensure() {
            if (!document.body) return false;
            if (!this.style || !this.style.isConnected) {
                this.style = document.createElement('style'); this.style.id = 'mbr-style'; this.style.textContent = CSS;
                (document.head || document.documentElement).appendChild(this.style);
            }
            if (!this.root || !this.root.isConnected) {
                this.root = h(`<div id="mbr-ui"><div class="mb-toasts"></div>
                    <div class="mb-recchip" title="Click to stop recording"><span class="dot"></span><span class="mb-label">REC</span><span class="t">0:00</span><span class="x"></span></div>
                    <button class="mb-navbtn" title="Replays (${esc(S.libraryKey)})">${ico('film', 'm')}<span>Replays</span></button></div>`);
                document.body.appendChild(this.root);
                this.root.querySelector('.mb-recchip').addEventListener('click', () => Recorder.stop('', true));
                this.root.querySelector('.mb-navbtn').addEventListener('click', () => UI.library.show());
                for (const ev of ['mousedown', 'mouseup', 'click', 'dblclick', 'wheel', 'contextmenu', 'pointerdown', 'pointerup']) this.root.addEventListener(ev, e => { if (e.target !== this.root) e.stopPropagation(); });
                this.rec.update();
            }
            return true;
        },
        toast(msg, ms, warn) {
            if (!this.ensure()) { LOG(msg); return; }
            const box = this.root.querySelector('.mb-toasts');
            const el = h(`<div class="mb-toast${warn ? ' warn' : ''}"></div>`); el.textContent = msg;
            box.appendChild(el);
            while (box.children.length > 4) box.firstChild.remove();
            setTimeout(() => { el.classList.add('out'); setTimeout(() => el.remove(), 400); }, ms || 3200);
        },
        rec: {
            update() {
                if (!UI.root) return;
                const el = UI.root.querySelector('.mb-recchip');
                if (!Recorder.active) { el.style.display = 'none'; return; }
                el.style.display = 'flex';
                el.querySelector('.t').textContent = (Recorder.paused ? 'Paused ' : '') + fmtTime(Recorder.t());
                el.querySelector('.x').textContent = Recorder.chunks.size + ' chunks, ' + fmtBytes(Recorder.meta ? Recorder.meta.bytes : 0);
            }
        },
        // "Replays" joins Miniblox's own bottom navigation (Home, Settings, Social ...) in the menu.
        // If that bar can't be found, a button in the same style sits just above where it would be.
        nav: {
            el: null,
            find() {
                const btns = [...document.querySelectorAll('#react button')].filter(b => b.offsetParent);
                const byText = t => btns.find(b => b.textContent.trim() === t);
                const a = byText('Settings'), b = byText('Home') || byText('Planets');
                if (!a || !b) return null;
                let wa = a, wb = b;    // each button sits in its own tooltip wrapper
                for (let i = 0; i < 3 && wa.parentElement && wa.parentElement !== wb.parentElement; i++) { wa = wa.parentElement; wb = wb.parentElement; }
                if (!wa.parentElement || wa.parentElement !== wb.parentElement || wa === wb) return null;
                let after = byText('Planets');   // sits right after Planets in both the bottom bar and the sidebar
                while (after && after.parentElement && after.parentElement !== wa.parentElement) after = after.parentElement;
                return { box: wa.parentElement, tpl: wa, after: after && after.parentElement === wa.parentElement ? after : null };
            },
            update() {
                const show = !Viewer.open && !Viewer.loading && !Bridge.inWorld() && !!Bridge.find() && !document.documentElement.classList.contains('ytm');   // YetiClient's own menu has the button already
                const fb = UI.root && UI.root.querySelector('.mb-navbtn');
                if (!show) { if (this.el) this.el.style.display = 'none'; if (fb) fb.style.display = 'none'; return; }
                if (!this.el || !this.el.isConnected) {
                    this.el = null;
                    const f = this.find();
                    if (f) {
                        const b = f.tpl.cloneNode(true);
                        b.removeAttribute('id'); b.classList.add('mb-nat'); b.setAttribute('data-mbr', '1');
                        b.title = 'Replays (' + S.libraryKey + ')';
                        const label = [...b.querySelectorAll('*')].reverse().find(x => !x.children.length && x.textContent.trim() === 'Settings');
                        const art = b.querySelector('svg,img'), orig = f.tpl.querySelector('svg,img');
                        if (art) {
                            const ic = h(ico('film')), r = orig ? orig.getBoundingClientRect() : null;
                            if (r && r.width) { ic.style.width = r.width + 'px'; ic.style.height = r.height + 'px'; }
                            if (art.style && art.style.color) ic.style.color = art.style.color;
                            art.replaceWith(ic);
                        }
                        if (label) label.textContent = 'Replays';
                        b.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); UI.library.show(); }, true);
                        if (f.after) f.after.after(b); else f.box.appendChild(b);
                        this.el = b;
                    }
                }
                if (this.el) { this.el.style.display = ''; if (fb) fb.style.display = 'none'; }
                else if (fb) fb.style.display = [...document.querySelectorAll('#react button')].some(b => b.offsetParent && b.textContent.trim() === 'Settings') ? 'flex' : 'none';   // not on loading screens
            }
        },

        // library
        library: {
            open: false, el: null,
            show() {
                if (Viewer.open || Viewer.loading || !UI.ensure()) return;
                Mesher.warm(180000).catch(() => {});   // start loading the mesher now, so opening a replay is quick
                if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) {} }
                if (!this.el) {
                    this.el = h(`<div class="mb-back"><div class="mb-panel mb-modal">
                        <div class="mb-mhead">${ico('film', 'big')}<div><div class="mb-title">Replays</div></div><span class="mb-sp"></span>
                          <button class="mb-btn" data-a="import" title="Open a .mbreplay file">${ico('load', 'm')}Import</button>
                          <button class="mb-btn sq" data-a="settings" title="Settings">${ico('gear')}</button>
                          <button class="mb-btn sq" data-a="close" title="Close (Esc)">${ico('close')}</button></div>
                        <div class="mb-strip"></div>
                        <div class="mb-h" style="margin:12px 16px 4px"><span class="mb-sp"></span><span class="mb-dim cnt" style="font-size:10.2px"></span></div>
                        <div class="mb-grid mb-scroll"></div>
                        <div class="mb-foot"><span class="mb-label">Storage</span><div class="mb-xp"><i></i><span></span></div><span class="mb-sp"></span><span class="mb-dim keys" style="font-size:10.2px"></span></div>
                      </div></div>`);
                    this.el.addEventListener('mousedown', e => { if (e.target === this.el) this.hide(); });
                    this.el.addEventListener('click', e => this.onClick(e));
                    UI.root.appendChild(this.el);
                }
                this.el.querySelector('.keys').innerHTML = `<span class="mb-key sm">${esc(S.recordKey)}</span> record &nbsp; <span class="mb-key sm">${esc(S.libraryKey)}</span> replays`;
                this.open = true;
                this.el.style.display = 'flex';
                this.refresh();
                UI.nav.update();
            },
            hide() { if (this.el) this.el.style.display = 'none'; this.open = false; UI.settings.hide(); UI.nav.update(); },
            toggle() { this.open ? this.hide() : this.show(); },
            strip() {
                const s = this.el.querySelector('.mb-strip'), K = `<span class="mb-key sm">${esc(S.recordKey)}</span>`;
                if (Recorder.active) s.innerHTML = `<span class="dot"></span><span class="mb-label" style="color:#fca5a5">Recording</span><span>${fmtTime(Recorder.t())}</span><span class="mb-dim" style="font-size:11.9px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(Recorder.meta ? Recorder.meta.server : '')}</span><span class="mb-sp"></span><button class="mb-btn bad" data-a="rec">${ico('stop', 'm')}Stop ${K}</button>`;
                else if (Bridge.inWorld()) s.innerHTML = `<span class="mb-label">Not recording</span><span style="font-size:11.9px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(Bridge.serverName())}</span><span class="mb-sp"></span><button class="mb-btn go" data-a="rec">${ico('rec', 'm')}Record ${K}</button>`;
                else s.innerHTML = `<span class="mb-label">Not recording</span><span class="mb-dim" style="font-size:11.9px">Join a world to record.${S.autoRecord ? ' Auto-record is on.' : ''}</span>`;
            },
            async refresh() {
                if (!this.open || !this.el) return;
                this.strip();
                let list = [];
                const grid = this.el.querySelector('.mb-grid');
                try { list = await DB.allMeta(); } catch (e) { grid.innerHTML = `<div class="mb-empty">Could not open storage: ${esc(e.message)}</div>`; return; }
                list.sort((a, b) => (b.created || 0) - (a.created || 0));
                this.el.querySelector('.cnt').textContent = list.length ? list.length + (list.length === 1 ? ' replay' : ' replays') : '';
                if (!list.length) grid.innerHTML = `<div class="mb-empty"><div style="font-size:15px;color:#fff;margin-bottom:6px">No replays yet</div>Press <span class="mb-key sm">${esc(S.recordKey)}</span> in a world to record one.</div>`;
                else grid.innerHTML = list.map(m => {
                    const live = Recorder.active && Recorder.id === m.id;
                    const players = (m.players || []);
                    const pl = players.slice(0, 4).join(', ') + (players.length > 4 ? ' +' + (players.length - 4) : '');
                    const kfs = m.kf && m.kf.cam && m.kf.cam.length ? ', ' + m.kf.cam.length + ' keyframes' : '';
                    const can = !live && m.segs;
                    return `<div class="mb-card" data-id="${esc(m.id)}">
                        <div class="mb-thumb" ${can ? 'data-a="watch"' : ''}>${m.thumb ? `<img src="${m.thumb}" alt="">` : `<div class="ph">${ico('film')}</div>`}
                          ${live ? '<span class="chip st rec">REC</span>' : m.partial ? '<span class="chip st part" title="The tab closed while this was recording, so the end is missing">CUT OFF</span>' : ''}
                          <span class="chip dur">${fmtTime(m.duration)}</span>${can ? `<div class="hov">${ico('play')}</div>` : ''}</div>
                        <div class="mb-cbody"><div class="mb-cname" title="${esc(m.name)}">${esc(m.name || m.id)}</div>
                          <div class="mb-csub">${esc(fmtDate(m.created))}, ${fmtBytes(m.bytes)}${kfs}</div>
                          <div class="mb-csub">${pl ? esc(pl) : '&nbsp;'}</div>
                          <div class="mb-cact"><button class="mb-btn go" style="flex:1" data-a="watch" ${can ? '' : 'disabled'}>${ico('play', 'm')}Watch</button>
                            <button class="mb-btn sq" data-a="rename" title="Rename">${ico('pen')}</button>
                            <button class="mb-btn sq" data-a="file" title="Save as a .mbreplay file" ${live ? 'disabled' : ''}>${ico('save')}</button>
                            <button class="mb-btn sq bad" data-a="del" title="Delete" ${live ? 'disabled' : ''}>${ico('trash')}</button></div></div></div>`;
                }).join('');
                const used = list.reduce((a, m) => a + (m.bytes || 0), 0);
                let free = 0; try { const est = await navigator.storage.estimate(); if (est && est.quota) free = est.quota - est.usage; } catch (e) {}
                const bar = this.el.querySelector('.mb-xp');
                bar.querySelector('i').style.width = (free ? clamp(used / (used + free) * 100, 0.5, 100) : 0) + '%';
                bar.querySelector('span').textContent = fmtBytes(used) + (free ? ' of ' + fmtBytes(used + free) : '');
            },
            async onClick(e) {
                const b = e.target.closest('[data-a]'); if (!b || b.disabled) return;
                const a = b.dataset.a, card = b.closest('.mb-card'), id = card && card.dataset.id;
                if (a === 'close') return this.hide();
                if (a === 'settings') return UI.settings.show();
                if (a === 'import') return Files.importDialog();
                if (a === 'rec') { if (Recorder.active) await Recorder.stop('', true); else { this.hide(); await Recorder.start(); } return this.refresh(); }
                if (a === 'watch') return Viewer.openReplay(id);
                if (a === 'rename') {
                    const m = await DB.getMeta(id); if (!m) return;
                    const n = prompt('Rename replay', m.name || '');
                    if (n != null && n.trim()) { m.name = n.trim().slice(0, 120); await DB.putMeta(m); this.refresh(); }
                    return;
                }
                if (a === 'file') return Files.exportReplay(id);
                if (a === 'del') {
                    const m = await DB.getMeta(id);
                    if (!confirm('Delete "' + ((m && m.name) || id) + '"? You can\'t get it back.')) return;
                    await DB.del(id); UI.toast('Replay deleted'); this.refresh();
                }
            }
        },

        // settings
        settings: {
            el: null, binding: null,
            show() {
                if (!UI.ensure()) return;
                this.hide();
                const F = [
                    ['h', 'Recording'],
                    ['recordKey', 'Start / stop recording', 'key'], ['libraryKey', 'Open replays', 'key'],
                    ['autoRecord', 'Auto-record every world', 'bool', 'Starts a few seconds after you join.'],
                    ['maxMinutes', 'Stop after (minutes)', 'num', '0 is never. A replay is about 1 to 4 MB a minute.'],
                    ['pauseKey', 'Pause / resume', 'key'],
                    ['clipOn', 'Clips', 'bool', 'Lets you save what just happened. Turn it off if it lags.'],
                    ['clipKey', 'Save clip', 'key'],
                    ['clipSeconds', 'Clip length (seconds)', 'num'],
                    ['h', 'Viewer'],
                    ['graphics', 'Graphics', 'pick', null, GFX_PICK],
                    ['renderDistance', 'Render distance', 'range', null, 2, 24, 1],
                    ['mouseSens', 'Mouse sensitivity', 'range', null, 0.2, 3, 0.05],
                    ['flySpeed', 'Fly speed', 'range', null, 1, 60, 1],
                    ['invertY', 'Invert mouse Y', 'bool'], ['smoothCam', 'Smooth camera', 'bool'],
                    ['showNames', 'Name tags', 'bool'], ['showParticles', 'Particles', 'bool'], ['showChat', 'Chat', 'bool'], ['showPath', 'Camera path', 'bool'], ['matchExposure', 'Auto exposure', 'bool']
                ];
                const rows = F.map(f => {
                    if (f[0] === 'h') return `<span class="mb-label">${f[1]}</span>`;
                    const [k, label, type, hint, mn, mx, st] = f, v = k === 'renderDistance' ? Gfx.chunks() : S[k];
                    let inp;
                    if (type === 'key') inp = `<span class="mb-sp"></span><button class="mb-btn" data-key="${k}" style="min-width:120px" title="Click, then press a key. Esc removes it">${esc(v || 'None')}</button>`;
                    else if (type === 'bool') inp = `<span class="mb-sp"></span>${tog(`data-s="${k}"`, v)}`;
                    else if (type === 'pick') inp = `<span class="mb-sp"></span><select class="mb-in" data-s="${k}" style="flex:none;width:170px">${mn.map(([id, l]) => `<option value="${id}" ${id === v ? 'selected' : ''}>${l}</option>`).join('')}</select>`;
                    else if (type === 'range') inp = `${rng(`data-s="${k}"`, mn, mx, st, v)}<span class="v">${v}</span>`;
                    else inp = `<span class="mb-sp"></span><input class="mb-in" type="number" min="0" value="${v}" data-s="${k}" style="flex:none;width:90px">`;
                    return `<div class="mb-row"><span class="l">${esc(label)}</span>${inp}</div>${hint ? `<div class="hint">${esc(hint)}</div>` : ''}`;
                }).join('');
                this.el = h(`<div class="mb-back" style="z-index:30"><div class="mb-panel mb-modal" style="width:min(560px,94vw)">
                    <div class="mb-mhead">${ico('gear', 'big')}<div class="mb-title">Settings</div><span class="mb-sp"></span><button class="mb-btn" data-a="reset">Reset</button><button class="mb-btn sq" data-a="close" title="Close (Esc)">${ico('close')}</button></div>
                    <div class="mb-form mb-scroll">${rows}</div>
                    <div class="mb-foot"><span class="mb-dim" style="font-size:10.2px">Clearing your browser data deletes your replays.</span></div></div></div>`);
                this.el.addEventListener('mousedown', e => { if (e.target === this.el) this.hide(); });
                this.el.addEventListener('click', e => {
                    const b = e.target.closest('button'); if (!b) return;
                    if (b.dataset.a === 'close') this.hide();
                    if (b.dataset.a === 'reset') { if (confirm('Reset all replay settings?')) { Object.assign(S, DEFAULTS); saveSettings(); this.show(); } }
                    if (b.dataset.key) { this.binding = b.dataset.key; b.textContent = 'Press a key'; b.classList.add('on'); }
                });
                const onCh = e => {
                    const el = e.target, k = el.dataset.s; if (!k) return;
                    S[k] = el.type === 'checkbox' ? el.checked : el.tagName === 'SELECT' ? el.value : Number(el.value);
                    if (k === 'renderDistance') S.rdOwn = true;
                    if (k === 'graphics') { Gfx.fresh(); Viewer.resize(); }
                    if (el.type === 'range') el.parentElement.querySelector('.v').textContent = el.value;
                    saveSettings();
                    if (k === 'renderDistance') WorldView.lastScan = 0;
                };
                this.el.addEventListener('input', onCh); this.el.addEventListener('change', onCh);
                (Viewer.open && UI.viewer.el ? UI.viewer.el : UI.root).appendChild(this.el);
            },
            bindKey(e) {
                const k = this.binding;
                if (/^(Shift|Control|Alt|Meta)(Left|Right)$/.test(e.code)) return;
                this.binding = null;
                S[k] = ['Escape', 'Backspace', 'Delete'].includes(e.code) ? '' : keyId(e); saveSettings();   // Esc takes the key off
                this.show();
            },
            hide() { if (this.el) { this.el.remove(); this.el = null; } this.binding = null; }
        },

        // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

        // viewer
        viewer: {
            el: null, canvas: null, tlc: null, hidden: false, v0: 0, v1: 1000, drag: null, chatKey: '', lastSlow: 0, players: [], hover: null, tab: 'key', loadStart: 0, thumbAt: 0,
            mount() {
                UI.ensure();
                this.unmount();
                this.el = h(`<div id="mbr-viewer" tabindex="-1">
                    <canvas class="mbr-view"></canvas>
                    <div class="mb-load"><div class="mb-title">Opening replay</div>
                      <div class="mb-lbar"><i></i></div>
                      <div class="mb-dim msg" style="font-size:11.9px;min-height:16px"></div>
                      <button class="mb-btn" data-act="close">Cancel</button></div>
                  </div>`);
                document.body.appendChild(this.el);
                this.canvas = this.el.querySelector('canvas.mbr-view');
                for (const ev of ['mousedown', 'mouseup', 'mousemove', 'click', 'dblclick', 'wheel', 'contextmenu', 'pointerdown', 'pointerup', 'pointermove', 'touchstart', 'touchmove', 'keyup', 'keypress'])
                    this.el.addEventListener(ev, e => e.stopPropagation());
                this.el.addEventListener('click', e => this.onClick(e));
                this.el.addEventListener('change', e => this.onField(e, false));
                this.el.addEventListener('input', e => this.onField(e, true));
                this.el.addEventListener('contextmenu', e => e.preventDefault());
                this.canvas.addEventListener('mousedown', e => {
                    if (e.button !== 0 || Viewer.exporting || !Viewer.open) return;
                    if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
                    const p = this.canvas.requestPointerLock && this.canvas.requestPointerLock();
                    if (p && p.catch) p.catch(() => {});
                });
                this.canvas.addEventListener('mousemove', e => { if (document.pointerLockElement === this.canvas) Viewer.look(e.movementX || 0, e.movementY || 0); });
                this.canvas.addEventListener('wheel', e => { e.preventDefault(); Viewer.onWheel(e); }, { passive: false });
                Flash.bindCanvas(this.canvas);
                this.hidden = false;
                UI.nav.update();
            },
            unmount() {
                if (this.el) this.el.remove();
                this.el = null; this.canvas = null; this.tlc = null; this.drag = null;
                UI.settings.hide();
            },
            progress(p, msg) {
                if (!this.el) return;
                const L = this.el.querySelector('.mb-load'); if (!L) return;
                L.querySelector('.mb-lbar i').style.width = clamp(p, 0, 1) * 100 + '%';
                if (msg) L.querySelector('.msg').textContent = msg;
            },
            build(R) {
                const m = R.meta;
                this.tab = 'key';
                this.el.insertAdjacentHTML('beforeend', `
                  <div class="mb-chat"></div>
                  <div class="mb-hint"><div class="ib"></div><div><div class="mb-label"></div><div class="tx"></div></div></div>
                  <div class="mb-flash"></div>
                  <div class="mb-panel mb-top">
                    <div class="grp"><div class="mb-brand">${ico('film')}<b>Replay</b></div><span class="mb-vsep"></span><span class="mb-rname" title="${esc(m.name)}">${esc(m.name)}</span></div>
                    <div class="mb-seg" title="Camera">
                      <button data-act="mode-free" title="Free camera (0)">${ico('move')}<span class="lbl">Free</span></button>
                      <button data-act="mode-follow" title="Spectate a player (1-9)">${ico('user')}<span class="lbl">Spectate</span></button>
                      <button data-act="mode-path" title="Look through the keyframed camera path (C)">${ico('path')}<span class="lbl">Path</span></button>
                      <button data-act="mode-walk" title="Walk around inside the replay (G)">${ico('walk')}<span class="lbl">Walk</span></button>
                    </div>
                    <div class="grp r">
                      <button class="mb-btn sq" data-act="undo" title="Undo (Ctrl+Z)">${ico('undo')}</button>
                      <button class="mb-btn sq" data-act="redo" title="Redo (Ctrl+Y)">${ico('redo')}</button>
                      <span class="mb-vsep"></span>
                      <button class="mb-btn sq" data-act="shot" title="Screenshot (F2)">${ico('shot')}</button>
                      <button class="mb-btn go" data-act="export" title="Render a video (Ctrl+E)">${ico('film', 'm')}<span class="lbl">Export</span></button>
                      <button class="mb-btn sq" data-act="settings" title="Settings">${ico('gear')}</button>
                      <button class="mb-btn sq" data-act="help" title="Controls (H)">${ico('help')}</button>
                      <button class="mb-btn sq bad" data-act="close" title="Exit the replay">${ico('close')}</button>
                    </div>
                  </div>
                  <div class="mb-panel mb-dock l"><div class="mb-dhead mb-h">${ico('user')}<span>Players</span><span class="mb-sp"></span><span class="mb-dim cnt" style="font-size:10.2px"></span></div><div class="mb-scroll pls"></div><div class="mb-dfoot stats"></div></div>
                  <div class="mb-panel mb-dock r"><div class="mb-tabs"><button data-tab="key">Keyframe</button><button data-tab="cam">Camera</button><button data-tab="vis">World</button><button data-tab="edit">Edit</button></div><div class="mb-scroll insp"></div></div>
                  <div class="mb-panel mb-tl">
                    <div class="mb-tlhead">
                      <div class="grp"><button class="mb-btn mb-io" data-act="in" title="Set the In marker at the playhead (I). Shift+click clears it">IN <b class="iv">-</b></button><button class="mb-btn mb-io" data-act="out" title="Set the Out marker at the playhead (O). Shift+click clears it">OUT <b class="ov">-</b></button></div>
                      <div class="grp c">
                        <button class="mb-tb" data-act="start" title="Start (Home)">${ico('start')}</button>
                        <button class="mb-tb" data-act="back" title="Back 5 s (Left)">${ico('back')}</button>
                        <button class="mb-tb big" data-act="play" title="Play / pause (P)">${ico('play')}</button>
                        <button class="mb-tb" data-act="fwd" title="Forward 5 s (Right)">${ico('fwd')}</button>
                        <button class="mb-tb" data-act="end" title="End (End)">${ico('end')}</button>
                        <span class="mb-clock"><span class="cur">0:00.00</span> <span class="d">/ ${fmtTime(R.duration)}</span></span>
                        <select class="mb-in" data-field="rate" title="Playback speed" style="width:70px;flex:none">${[0.1, 0.25, 0.5, 1, 2, 4, 8].map(x => `<option value="${x}" ${x === 1 ? 'selected' : ''}>${x}x</option>`).join('')}</select>
                      </div>
                      <div class="grp r"><button class="mb-btn" data-act="kf-add" title="Camera keyframe at the playhead (K)">${ico('key', 'm')}<span class="lbl">Keyframe</span></button><button class="mb-btn" data-act="preview" title="Play the camera path (V)">${ico('play', 'm')}<span class="lbl">Preview</span></button></div>
                    </div>
                    <canvas class="mbr-tl"></canvas>
                  </div>`);
                this.tlc = this.el.querySelector('.mbr-tl');
                this.v0 = 0; this.v1 = Math.max(1000, R.duration);
                this.tlc.addEventListener('mousedown', e => this.tlDown(e));
                this.tlc.addEventListener('dblclick', e => this.tlDbl(e));
                this.tlc.addEventListener('wheel', e => { e.preventDefault(); this.tlWheel(e); }, { passive: false });
                this.tlc.addEventListener('mousemove', e => {
                    if (this.drag) return;
                    const p = this.tlPos(e);
                    this.hover = this.hitKf(p.x, p.y);
                    this.tlc.style.cursor = this.hover || this.hitEye(p.x, p.y) || this.inZoom(p) ? 'pointer' : p.x < this.G ? 'default' : 'crosshair';
                });
                this.tlc.addEventListener('mouseleave', () => { this.hover = null; });
                const players = [...R.ents.values()].filter(E => E.info.kind === 'player');
                players.sort((a, b) => (b.info.id === R.selfId) - (a.info.id === R.selfId) || String(a.info.name).localeCompare(String(b.info.name)));
                const seen = new Set();
                this.players = players.filter(E => { const k = E.info.name || E.info.id; if (seen.has(k)) return false; seen.add(k); return true; }).map(E => E.info.id);
                this.loadStart = now(); this.thumbAt = 0; this.loadDone = false; this.clockTxt = ''; this.tlSig = '';
                this.refresh();
            },
            playerIds() { return this.players; },
            dialogOpen() { return !!(this.el && this.el.querySelector('.mb-dlg')) || !!UI.settings.el; },
            closeDialogs() { if (this.el) this.el.querySelectorAll('.mb-dlg').forEach(d => { if (!d.dataset.busy) d.remove(); }); UI.settings.hide(); },
            toggleHidden() { this.hidden = !this.hidden; this.el.classList.toggle('mb-hidden', this.hidden); if (this.hidden) this.flash('Press Tab to show everything again'); },
            flash(msg) {
                const f = this.el && this.el.querySelector('.mb-flash'); if (!f) return;
                f.textContent = msg; f.style.opacity = '1';
                clearTimeout(this.flashT); this.flashT = setTimeout(() => { f.style.opacity = '0'; }, 1100);
            },
            toggleHelp() {
                const old = this.el.querySelector('.mb-dlg.help'); if (old) { old.remove(); return; }
                const K = (k, d) => `<div class="k">${k.split(' ').map(x => `<span class="mb-key">${esc(x)}</span>`).join('')}</div><div>${esc(d)}</div>`;
                const T = (k, d) => `<div class="k"><span class="mb-key">${esc(k)}</span></div><div>${esc(d)}</div>`;
                this.el.insertAdjacentHTML('beforeend', `<div class="mb-panel mb-dlg help" style="width:min(640px,94vw)">
                  <div class="mb-mhead">${ico('help', 'big')}<div class="mb-title">Controls</div><span class="mb-sp"></span><button class="mb-btn sq" data-act="dlg-close" title="Close (Esc)">${ico('close')}</button></div>
                  <div class="mb-help mb-scroll">
                  <span class="mb-label">Camera</span>
                  ${T('Click', 'Look around (Esc to stop)')}${K('W A S D', 'Fly')}${K('Space Shift', 'Up / down')}
                  ${K('Ctrl', 'Fly 3x faster')}${T('Wheel', 'Fly speed, with Alt the FOV')}${K('Q E', 'Roll')}${K('Z X', 'Zoom in / out')}${K('R', 'Reset roll and zoom')}
                  ${K('1 - 9', 'Spectate a player')}${K('F', '1st / 3rd person')}${K('0', 'Free camera')}
                  <span class="mb-label">Playback</span>
                  ${K('P', 'Play / pause')}${K('Left Right', '5 s back / forward (Shift 1 s, Ctrl 30 s)')}${K(', .', 'One tick back / forward')}${K('Home End', 'Start / end')}
                  <span class="mb-label">Keyframes</span>
                  ${K('K', 'Camera keyframe from the current view')}${K('U', 'Update the selected keyframe')}${K('Del', 'Delete the selected keyframe')}
                  ${K('[ ]', 'Previous / next keyframe')}${K('I O', 'In / Out marker (Shift clears)')}${K('C', 'Follow the camera path')}${K('V', 'Play the camera path')}${K('Ctrl+Z Ctrl+Y', 'Undo / redo')}
                  <span class="mb-label">Timeline</span>
                  ${T('Drag', 'Scrub, or move a keyframe (Shift snaps)')}${T('Right click', 'Delete a keyframe')}${T('Double click', 'Add a keyframe on that track')}${T('Wheel', 'Zoom (Shift scrolls)')}
                  <span class="mb-label">Walk and build</span>
                  ${K('G', 'Walk around in the replay')}${K('Space Space', 'Fly while walking')}${K('B', 'Build mode')}
                  ${T('Left click', 'Break a block')}${T('Right click', 'Place a block')}${T('Middle click', 'Pick a block')}${K('1 - 9', 'Hotbar slot')}
                  <span class="mb-label">Players</span>
                  ${T('Bag icon', 'Inventory, health and player edits')}${T('Export', 'The camera can be a player\'s own view')}
                  <span class="mb-label">Other</span>
                  ${K('Tab', 'Hide the interface')}${K('F2', 'Screenshot')}${K('Ctrl+E', 'Export a video')}${K('H', 'This list')}
                </div></div>`);
            },

            // panels
            refresh() {
                if (!this.el || !Viewer.R) return;
                const V = Viewer, R = V.R, q = s => this.el.querySelector(s);
                const top = q('.mb-top'); if (!top) return;
                top.querySelector('[data-act="mode-free"]').classList.toggle('on', V.mode === 'free');
                top.querySelector('[data-act="mode-follow"]').classList.toggle('on', V.mode === 'follow');
                top.querySelector('[data-act="mode-path"]').classList.toggle('on', V.mode === 'path');
                top.querySelector('[data-act="mode-walk"]').classList.toggle('on', V.mode === 'walk');
                top.querySelector('[data-act="undo"]').disabled = !V.undoStack.length;
                top.querySelector('[data-act="redo"]').disabled = !V.redoStack.length;
                const kf = V.kf;
                q('.mb-tlhead .iv').textContent = kf.inT != null ? fmtTime(kf.inT, true) : '-';
                q('.mb-tlhead .ov').textContent = kf.outT != null ? fmtTime(kf.outT, true) : '-';
                q('.mb-dock.l .cnt').textContent = this.players.length || '';
                q('.mb-dock.l .pls').innerHTML = this.players.length ? this.players.map((id, i) => {
                    const E = R.ents.get(id), inf = E.info, on = V.mode === 'follow' && V.follow === id;
                    const face = faceIcon(R, inf.skin);
                    return `<div class="mb-pl ${on ? 'on' : ''}" data-act="follow" data-id="${id}" title="Spectate${i < 9 ? ' (' + (i + 1) + ')' : ''}">
                        <img class="face" ${face ? `src="${face}"` : ''} data-face="${esc(inf.skin || '')}" alt="">
                        <span class="n">${esc(Flash.nameOf(id, inf.name || ('#' + id)))}</span>
                        ${on ? `<span class="tag">${V.third ? '3RD' : '1ST'}</span>` : id === R.selfId ? '<span class="tag you">YOU</span>' : ''}
                        ${i < 9 ? `<span class="mb-key sm">${i + 1}</span>` : ''}
                        <span class="eye${Flash.invId === id ? ' on' : ''}" data-act="fb-inv" data-id="${id}" title="Inventory and player edits">${ico('bag')}</span><span class="eye" data-act="hide" data-id="${id}" title="Show / hide">${ico(Actors.hidden.has(id) ? 'eyeoff' : 'eye')}</span></div>`;
                }).join('') : '<div class="mb-note" style="padding:12px">No players were recorded.</div>';
                this.el.querySelectorAll('.mb-tabs button').forEach(b => b.classList.toggle('on', b.dataset.tab === this.tab));
                q('.insp').innerHTML = this.tab === 'cam' ? this.camTab() : this.tab === 'vis' ? this.visTab() : this.tab === 'edit' ? Flash.editTab() : this.keyTab();
                this.lastSlow = 0;
            },
            keyTab() {
                const V = Viewer, sel = V.findKf(V.sel), kf = V.kf;
                const adders = `<div class="mb-btns"><button class="mb-btn go" data-act="kf-add">${ico('key', 'm')}Camera</button><button class="mb-btn" data-act="kf-tod">${ico('sun', 'm')}Time</button><button class="mb-btn" data-act="kf-speed">${ico('clock', 'm')}Speed</button></div>`;
                const nk = kf.cam.length + kf.tod.length + kf.speed.length;
                if (!sel) return `<div class="mb-sec"><div class="mb-note">Press <span class="mb-key sm">K</span>, move the playhead and the camera, then press <span class="mb-key sm">K</span> again. <span class="mb-key sm">V</span> plays it.</div></div>
                    <div class="mb-sec"><span class="mb-label">Add at playhead</span>${adders}</div>
                    ${nk ? `<div class="mb-sec"><span class="mb-label">${nk} keyframe${nk === 1 ? '' : 's'}</span>
                    <div class="mb-btns"><button class="mb-btn bad" data-act="kf-clear">${ico('trash', 'm')}Clear all</button></div></div>` : ''}`;
                const tr = V.sel.track;
                let html = `<div class="mb-sec"><span class="mb-label">${tr === 'cam' ? 'Camera' : tr === 'tod' ? 'Time of day' : 'Speed'} keyframe</span>
                    <div class="mb-row"><span class="l">Time</span><input class="mb-in" data-field="kf.t" value="${fmtTime(sel.t, true)}"></div>`;
                if (tr === 'cam') {
                    html += ['x', 'y', 'z'].map(a => `<div class="mb-row"><span class="l">${a.toUpperCase()}</span><input class="mb-in" type="number" step="0.1" data-field="kf.${a}" value="${sel[a].toFixed(2)}"></div>`).join('')
                        + [['yaw', 'Yaw'], ['pitch', 'Pitch'], ['roll', 'Roll']].map(([a, l]) => `<div class="mb-row"><span class="l">${l}</span><input class="mb-in" type="number" step="1" data-field="kf.${a}" value="${deg(sel[a])}"></div>`).join('')
                        + `<div class="mb-row"><span class="l">FOV</span><input class="mb-in" type="number" min="5" max="150" step="1" data-field="kf.fov" value="${Math.round(sel.fov)}"></div>
                           <div class="mb-row"><span class="l">To next</span><select class="mb-in" data-field="kf.ease">${[['smooth', 'Smooth'], ['linear', 'Linear'], ['hold', 'Hold (cut)']].map(([v, l]) => `<option value="${v}" ${sel.ease === v ? 'selected' : ''}>${l}</option>`).join('')}</select></div>`;
                } else if (tr === 'tod') {
                    html += `<div class="mb-row"><span class="l">Ticks</span><input class="mb-in" type="number" step="100" data-field="kf.v" value="${Math.round(sel.v)}"></div>
                        <div class="mb-note" style="margin-top:6px">0 is sunrise, 6000 noon, 12000 sunset and 18000 midnight. Go past 24000 for a time-lapse.</div>`;
                } else {
                    html += `<div class="mb-row"><span class="l">Speed</span><input class="mb-in" type="number" min="0.05" max="20" step="0.05" data-field="kf.v" value="${sel.v}"></div>
                        <div class="mb-note" style="margin-top:6px">0.25 is slow motion, 4 is fast forward.</div>`;
                }
                html += `<div class="mb-btns"><button class="mb-btn" data-act="kf-goto">Go to</button>${tr !== 'speed' ? '<button class="mb-btn" data-act="kf-update" title="Set it from the current view / time (U)">Update</button>' : ''}<span class="mb-sp"></span><button class="mb-btn bad sq" data-act="kf-del" title="Delete (Del)">${ico('trash')}</button></div></div>
                    <div class="mb-sec"><span class="mb-label">Add at playhead</span>${adders}</div>`;
                return html;
            },
            camTab() {
                const V = Viewer, c = V.cam;
                return `<div class="mb-sec"><span class="mb-label">Lens</span>
                    <div class="mb-row"><span class="l">FOV</span>${rng('data-live="cam.fov"', 10, 130, 1, Math.round(c.fov))}<span class="v">${Math.round(c.fov)}</span></div>
                    <div class="mb-row"><span class="l">Roll</span>${rng('data-live="cam.roll"', -90, 90, 0.5, deg(c.roll))}<span class="v">${deg(c.roll)}</span></div>
                    <div class="mb-btns"><button class="mb-btn" data-act="cam-reset">Reset <span class="mb-key sm">R</span></button></div></div>
                  <div class="mb-sec"><span class="mb-label">Free camera</span>
                    <div class="mb-row"><span class="l">Speed</span>${rng('data-live="fly"', 0.5, 60, 0.5, V.flySpeed)}<span class="v">${V.flySpeed.toFixed(1)}</span></div>
                    <div class="mb-row"><span class="l">Mouse</span>${rng('data-live="set.mouseSens"', 0.2, 3, 0.05, S.mouseSens)}<span class="v">${S.mouseSens}</span></div>
                    <div class="mb-row"><span class="l w">Smooth movement</span>${tog('data-live="set.smoothCam"', S.smoothCam)}</div></div>
                  <div class="mb-sec"><span class="mb-label">Spectating</span>
                    <div class="mb-row"><span class="l">View</span><div class="mb-seg" style="height:26px"><button data-act="pov-1" class="${V.third ? '' : 'on'}">1st</button><button data-act="pov-3" class="${V.third ? 'on' : ''}">3rd</button></div></div>
                    <div class="mb-row"><span class="l">Distance</span>${rng('data-live="orbit"', 1, 20, 0.5, V.orbit.dist)}<span class="v">${V.orbit.dist.toFixed(1)}</span></div></div>`;
            },
            visTab() {
                const kf = Viewer.kf;
                return `<div class="mb-sec"><span class="mb-label">World</span>
                    <div class="mb-row"><span class="l">Graphics</span><select class="mb-in" data-live="set.graphics" style="flex:1;min-width:0">${GFX_PICK.map(([v, l]) => `<option value="${v}" ${v === S.graphics ? 'selected' : ''}>${l}</option>`).join('')}</select></div>
                    <div class="mb-row"><span class="l">Distance</span>${rng('data-live="set.renderDistance"', 2, 24, 1, Gfx.chunks())}<span class="v">${Gfx.chunks()}</span></div>
                    <div class="mb-row"><span class="l w">Time-of-day keyframes</span>${tog('data-live="off.tod"', !kf.off.tod)}</div>
                    <div class="mb-row"><span class="l w">Speed keyframes</span>${tog('data-live="off.speed"', !kf.off.speed)}</div>
                    <div class="mb-row"><span class="l w">Game exposure</span>${tog('data-live="set.matchExposure"', S.matchExposure)}</div>
                    <div class="mb-row"><span class="l">Textures</span><select class="mb-in" data-live="pack" style="flex:1;min-width:0">${[['', 'Same as the game'], ...Packs.cached.map(p => [p.id, p.name])].map(([v, l]) => `<option value="${esc(v)}"${v === S.pack ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></div>
                    <div class="mb-row"><span class="l">Preview</span><select class="mb-in" data-live="set.previewScale" style="flex:1;min-width:0">${[[1, 'Full resolution'], [0.75, '75%'], [0.5, 'Half (fastest)']].map(([v, l]) => `<option value="${v}"${+S.previewScale === v ? ' selected' : ''}>${l}</option>`).join('')}</select></div></div>
                  <div class="mb-sec"><span class="mb-label">Overlays</span>
                    ${[['showNames', 'Name tags'], ['showParticles', 'Particles'], ['showChat', 'Chat'], ['showPath', 'Camera path']].map(([k, l]) => `<div class="mb-row"><span class="l w">${l}</span>${tog(`data-live="set.${k}"`, S[k])}</div>`).join('')}
                    <div class="mb-note" style="margin-top:6px">Chat and the camera path don't show up in exported videos.</div></div>`;
            },
            onClick(e) {
                const tb = e.target.closest('[data-tab]');
                if (tb) { this.tab = tb.dataset.tab; this.refresh(); return; }
                const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
                const V = Viewer, a = b.dataset.act;
                if (a.startsWith('fb-')) { Flash.onAct(a, b, e); if (b.blur) b.blur(); return; }
                switch (a) {
                    case 'close': if (V.loading) V.cancel(); else V.close(); break;
                    case 'start': V.playing = false; V.seek(V.kf.inT != null && V.t > V.kf.inT ? V.kf.inT : 0); break;
                    case 'end': V.playing = false; V.seek(V.kf.outT != null && V.t < V.kf.outT ? V.kf.outT : V.end); break;
                    case 'back': V.playing = false; V.seek(V.t - 5000); break;
                    case 'fwd': V.playing = false; V.seek(V.t + 5000); break;
                    case 'play': V.togglePlay(); break;
                    case 'mode-free': V.toFree(); break;
                    case 'mode-follow': {
                        const id = V.follow != null ? V.follow : this.players[0];
                        if (id == null) UI.toast('No players were recorded');
                        else if (V.mode !== 'follow') V.setMode('follow', id);
                        break;
                    }
                    case 'mode-path': V.mode === 'path' ? V.toFree() : V.setMode('path'); break;
                    case 'mode-walk': Flash.toggleWalk(); break;
                    case 'kf-add': V.addCamKf(); break;
                    case 'kf-tod': V.addScalarKf('tod'); break;
                    case 'kf-speed': V.addScalarKf('speed', 1); break;
                    case 'kf-goto': V.selectKf(V.sel, true); break;
                    case 'kf-update': V.updateSelected(); break;
                    case 'kf-del': V.deleteSelected(); break;
                    case 'kf-clear': if (confirm('Delete every keyframe in this replay?')) V.edit(kf => { kf.cam = []; kf.tod = []; kf.speed = []; }); break;
                    case 'preview': V.previewPath(); break;
                    case 'undo': V.undo(); break;
                    case 'redo': V.redo(); break;
                    case 'shot': V.screenshot(); break;
                    case 'export': this.openExport(); break;
                    case 'settings': UI.settings.show(); break;
                    case 'help': this.toggleHelp(); break;
                    case 'in': V.setIn(e.shiftKey); break;
                    case 'out': V.setOut(e.shiftKey); break;
                    case 'cam-reset': V.cam.roll = 0; V.cam.fov = 70; this.refresh(); break;
                    case 'pov-1': case 'pov-3': V.third = a === 'pov-3'; this.refresh(); break;
                    case 'follow': if (!e.target.closest('.eye')) V.setMode('follow', +b.dataset.id); break;
                    case 'hide': Flash.toggleHide(+b.dataset.id); break;
                    case 'dlg-close': { const d = b.closest('.mb-dlg'); if (d && !d.dataset.busy) d.remove(); break; }
                    case 'export-start': Exporter.start(b.closest('.mb-dlg')); break;
                    case 'export-cancel': Exporter.cancel = true; break;
                }
                if (b.blur) b.blur();
            },
            onField(e, live) {
                const el = e.target, V = Viewer;
                const f = live ? el.dataset.live : el.dataset.field;
                if (!f) return;
                const val = el.type === 'checkbox' ? el.checked : el.value;
                const show = el.parentElement && el.parentElement.querySelector('.v');
                if (show && el.type === 'range') show.textContent = val;
                if (f.startsWith('fb.')) { Flash.onField(f.slice(3), val, el); return; }
                if (f === 'rate') { V.rate = Number(val) || 1; el.blur(); return; }
                if (f === 'pack') { S.pack = String(val || ''); saveSettings(); Atlas.setPack(S.pack).then(ok => { if (!ok && S.pack) UI.toast('That texture pack could not be loaded'); }); el.blur(); return; }
                if (f === 'cam.fov') { V.cam.fov = Number(val); return; }
                if (f === 'cam.roll') { V.cam.roll = rad(Number(val)); return; }
                if (f === 'fly') { V.flySpeed = Number(val); return; }
                if (f === 'orbit') { V.orbit.dist = Number(val); return; }
                if (f.startsWith('off.')) { const k = f.slice(4); V.edit(kf => { kf.off[k] = !val; }); return; }
                if (f.startsWith('set.')) {
                    const k = f.slice(4); S[k] = typeof val === 'boolean' || k === 'graphics' ? val : Number(val);
                    if (k === 'renderDistance') { S.rdOwn = true; WorldView.lastScan = 0; }
                    saveSettings(); V.lastSig = '';
                    if (k === 'graphics') { Gfx.fresh(); V.resize(); el.blur(); }
                    if (k === 'previewScale') V.resize();
                    return;
                }
                if (f.startsWith('kf.')) {
                    const k = V.findKf(V.sel); if (!k) return;
                    const key = f.slice(3);
                    let v;
                    if (key === 't') { v = parseTime(val); if (!isFinite(v)) { this.refresh(); return; } v = clamp(v, 0, V.end); }
                    else if (key === 'ease') v = val;
                    else if (key === 'yaw' || key === 'pitch' || key === 'roll') v = rad(Number(val));
                    else v = Number(val);
                    if (key !== 'ease' && !isFinite(v)) { this.refresh(); return; }
                    if (key === 'pitch') v = clamp(v, -Math.PI / 2, Math.PI / 2);
                    if (key === 'fov') v = clamp(v, 5, 150);
                    if (key === 'v' && V.sel.track === 'speed') v = clamp(v, 0.01, 20);
                    V.edit(() => { k[key] = v; });
                }
            },

            // per frame
            setHint(icon, label, text, keyTxt) {
                const hn = this.el.querySelector('.mb-hint'), sig = icon + '|' + label + '|' + text + '|' + keyTxt;
                if (hn.dataset.sig === sig) return;
                hn.dataset.sig = sig;
                if (!label) { hn.style.display = 'none'; return; }
                hn.style.display = '';
                hn.querySelector('.ib').innerHTML = ico(icon);
                hn.querySelector('.mb-label').textContent = label;
                hn.querySelector('.tx').innerHTML = esc(text) + (keyTxt ? ` <span class="mb-key sm">${esc(keyTxt)}</span>` : '');
            },
            tick() {
                if (!this.el || !this.tlc) return;
                const V = Viewer, R = V.R;
                const L = this.loadDone ? null : this.el.querySelector('.mb-load');
                if (!L) this.loadDone = true;
                if (L) {   // the loading screen stays up until the terrain around the camera has meshed
                    const st = WorldView.stats(), queued = WorldView.pending ? WorldView.pending.length : 0, need = Math.min(st.loaded + queued, 25);
                    this.progress(0.95 + 0.05 * (need ? Math.min(1, st.meshed / need) : 0), 'Building terrain ' + st.meshed + ' / ' + (st.loaded + queued) + ' chunks');
                    if ((need && !queued && st.meshed >= need) || now() - this.loadStart > 10000 || !R.chunkSnaps.size) { L.remove(); this.thumbAt = now() + 900; }
                }
                const ct = fmtTime(V.t, true);
                if (ct !== this.clockTxt || !this.clockEl || !this.clockEl.isConnected) { this.clockTxt = ct; this.clockEl = this.el.querySelector('.mb-clock .cur'); if (this.clockEl) this.clockEl.textContent = ct; }
                Flash.tick();
                const pb = this.el.querySelector('[data-act="play"]'), pv = V.playing ? 'pause' : 'play';
                if (pb.dataset.ic !== pv) { pb.dataset.ic = pv; pb.innerHTML = ico(pv); }
                if (V.playing && (V.t > this.v1 || V.t < this.v0)) { const span = this.v1 - this.v0; this.v0 = V.t - span * 0.1; this.v1 = this.v0 + span; }
                this.drawTimeline();
                this.updateChat();
                const locked = document.pointerLockElement === this.canvas;
                if (V.mode === 'follow') { const E = R.ents.get(V.follow); this.setHint('user', 'Spectating', (E ? Flash.nameOf(V.follow, E.info.name || '#' + V.follow) : '') + ', ' + (V.third ? '3rd' : '1st') + ' person', 'F'); }
                else if (V.mode === 'walk') this.setHint('walk', Walk.fly ? 'Flying' : 'Walking', locked ? (Flash.build ? 'Left click breaks, right click places' : 'Press Space twice to fly, B to build') : 'Click the view to walk around', locked ? 'G' : 'Click');
                else if (V.mode === 'path') this.setHint('path', 'Camera path', V.playing ? 'Playing' : 'Move to leave it', V.playing ? '' : 'WASD');
                else if (!locked) this.setHint('move', 'Free camera', 'Click the view to fly around', 'Click');
                else this.setHint('', '', '', '');
                if (this.thumbAt && now() > this.thumbAt && !L) {
                    this.thumbAt = 0;
                    if (!R.meta.thumb && V.renderer) { const tb = thumbOf(V.renderer.domElement); if (tb) { R.meta.thumb = tb; V.saveKf(true); } }
                }
                if (now() - this.lastSlow > 400) {
                    this.lastSlow = now();
                    for (const el of this.el.querySelectorAll('.mb-pl[data-id]')) { const E = R.ents.get(+el.dataset.id); el.classList.toggle('gone', !E || !entityAlive(E, V.t)); }
                    const st = WorldView.stats(), all = [...R.ents.values()];
                    const mobs = all.filter(E => E.info.kind !== 'player' && E.info.kind !== 'item').length;
                    this.el.querySelector('.mb-dock.l .stats').innerHTML = `<span class="mb-label" style="font-size:8.5px">World</span><br>${st.meshed} / ${st.loaded} chunks<br>${V.fps} fps, ${mobs} mobs`;
                }
            },
            updateChat() {
                const box = this.el.querySelector('.mb-chat'), V = Viewer, chat = V.R.chat;
                if (!S.showChat || !chat.length || V.exporting) { if (box.childElementCount) box.innerHTML = ''; this.chatKey = ''; return; }
                let lo = 0, hi = chat.length;
                while (lo < hi) { const m = (lo + hi) >> 1; if (chat[m][0] <= V.t) lo = m + 1; else hi = m; }
                const end = lo; let start = end;
                while (start > 0 && end - start < 8 && V.t - chat[start - 1][0] < 12000) start--;
                const key = start + ':' + end;
                if (key === this.chatKey) return;
                this.chatKey = key;
                box.innerHTML = chat.slice(start, end).map(c => `<div>${esc(c[1])}</div>`).join('');
            },

            // timeline
            // Flashback-style: track headers on the left, ruler on top, keyframe lanes, a zoom bar underneath.
            G: 136, RH: 22, ZH: 14,
            TRACKS: [['cam', 'Camera', '#14b8a6'], ['tod', 'Time of day', '#fde047'], ['speed', 'Speed', '#4ade80']],
            tlPos(e) { const r = this.tlc.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top, w: r.width, h: r.height }; },
            tx(t, W) { return this.G + (t - this.v0) / Math.max(1, this.v1 - this.v0) * (W - this.G - 10); },
            tAt(x, W) { return this.v0 + (x - this.G) / (W - this.G - 10) * (this.v1 - this.v0); },
            rowH(H) { return (H - this.RH - this.ZH) / 3; },
            rowAt(y, H) { if (y < this.RH || y > H - this.ZH) return null; const i = Math.floor((y - this.RH) / this.rowH(H)); return (this.TRACKS[i] || [])[0] || null; },
            inZoom(p) { return p.y > p.h - this.ZH && p.x >= this.G; },
            hitEye(x, y) { if (!this.tlc || x < this.G - 30 || x > this.G - 4) return null; return this.rowAt(y, this.tlc.clientHeight); },
            hitKf(x, y) {
                if (!this.tlc || !Viewer.kf) return null;
                const W = this.tlc.clientWidth, H = this.tlc.clientHeight, tr = this.rowAt(y, H);
                if (!tr || x < this.G) return null;
                let best = null, bd = 7;
                for (const k of Viewer.kf[tr]) { const d = Math.abs(this.tx(k.t, W) - x); if (d <= bd) { bd = d; best = k; } }
                return best ? { track: tr, id: best.id, k: best } : null;
            },
            pix(c, name, x, y, s, col) {
                c.fillStyle = col;
                ICONS[name].forEach((row, j) => { for (let i = 0; i < row.length; i++) if (row[i] === '#') c.fillRect(x + i * s, y + j * s, s, s); });
            },
            /** the lanes, ruler and keyframes are drawn once into a buffer and only redrawn when they change;
             *  each frame copies the buffer and adds the playhead (or does nothing while paused) */
            drawTimeline() {
                const cv = this.tlc, V = Viewer;
                const dpr = Math.min(2, window.devicePixelRatio || 1), W = cv.clientWidth, H = cv.clientHeight;
                if (!W || !H) return;
                const pw = Math.round(W * dpr), ph = Math.round(H * dpr);
                if (cv.width !== pw || cv.height !== ph) { cv.width = pw; cv.height = ph; this.tlSig = ''; }
                const kf = V.kf, sel = V.sel, hv = this.hover;
                const sig = pw + '|' + ph + '|' + this.v0 + '|' + this.v1 + '|' + V.kfVer + '|' + (sel ? sel.id : '') + '|' + (hv ? hv.id : '') + '|' + (V.mode === 'path') + '|' + kf.off.tod + '|' + kf.off.speed + '|' + kf.inT + '|' + kf.outT + '|' + (this.drag ? this.drag.type : '') + '|' + V.R.chat.length + '|' + V.end;
                if (sig === this.tlSig && V.t === this.tlT) return;
                const buf = this.tlBuf || (this.tlBuf = document.createElement('canvas'));
                if (sig !== this.tlSig) {
                    this.tlSig = sig;
                    if (buf.width !== pw || buf.height !== ph) { buf.width = pw; buf.height = ph; }
                    this.drawTimelineStatic(buf.getContext('2d'), dpr, W, H);
                }
                this.tlT = V.t;
                const c = cv.getContext('2d');
                c.setTransform(1, 0, 0, 1, 0, 0);
                c.globalCompositeOperation = 'copy'; c.drawImage(buf, 0, 0); c.globalCompositeOperation = 'source-over';
                c.setTransform(dpr, 0, 0, dpr, 0, 0);
                const G = this.G, RH = this.RH, ZH = this.ZH, px = Math.round(this.tx(V.t, W));
                c.save(); c.beginPath(); c.rect(G, 0, W - G, H - ZH); c.clip();
                c.fillStyle = '#fde047'; c.fillRect(px - 1, RH - 2, 2, H - RH - ZH + 2);
                c.beginPath(); c.moveTo(px - 6, 1); c.lineTo(px + 6, 1); c.lineTo(px + 6, RH - 8); c.lineTo(px, RH - 2); c.lineTo(px - 6, RH - 8); c.closePath(); c.fill();
                c.restore();
                const zw = W - G - 10, total = Math.max(1, V.end);
                c.fillStyle = '#fde047'; c.fillRect(G + clamp(V.t / total, 0, 1) * zw - 1, H - ZH + 2, 2, ZH - 4);
            },
            drawTimelineStatic(c, dpr, W, H) {
                const V = Viewer;
                c.setTransform(dpr, 0, 0, dpr, 0, 0);
                c.clearRect(0, 0, W, H);
                const G = this.G, RH = this.RH, ZH = this.ZH, rh = this.rowH(H), X = t => this.tx(t, W), end = V.end, kf = V.kf;
                c.font = '10.2px "Miniblox-Regular", monospace'; c.textBaseline = 'middle';
                // lanes and track headers
                this.TRACKS.forEach(([tr, label, col], i) => {
                    const y = RH + i * rh, off = tr === 'cam' ? V.mode !== 'path' : kf.off[tr];
                    c.fillStyle = i % 2 ? 'rgba(255,255,255,.035)' : 'rgba(255,255,255,.065)'; c.fillRect(G, y, W - G, rh);
                    c.fillStyle = 'rgba(255,255,255,.1)'; c.fillRect(0, y, W, 1);
                    c.fillStyle = col; c.fillRect(12, y + rh / 2 - 4, 8, 8);
                    c.fillStyle = 'rgba(255,255,255,.9)'; c.fillText(label, 28, y + rh / 2 + 1);
                    this.pix(c, off ? 'eyeoff' : 'eye', G - 25, Math.round(y + rh / 2 - 8), 1.5, off ? 'rgba(255,255,255,.35)' : 'rgba(255,255,255,.85)');
                });
                c.fillStyle = 'rgba(255,255,255,.14)'; c.fillRect(G - 2, 0, 2, H - ZH);
                // ruler
                const span = this.v1 - this.v0, pxms = (W - G - 10) / Math.max(1, span);
                const steps = [50, 100, 250, 500, 1000, 2000, 5000, 10000, 15000, 30000, 60000, 120000, 300000, 600000, 1200000];
                const step = steps.find(s => s * pxms >= 80) || steps[steps.length - 1], minor = step / 5;
                c.save(); c.beginPath(); c.rect(G, 0, W - G, H - ZH); c.clip();
                // outside the recording
                c.fillStyle = 'rgba(0,0,0,.42)';
                if (X(0) > G) c.fillRect(G, RH, X(0) - G, H - RH - ZH);
                if (X(end) < W) c.fillRect(X(end), RH, W - X(end), H - RH - ZH);
                for (let t = Math.max(0, Math.ceil(this.v0 / minor) * minor); t <= this.v1; t += minor) {
                    const x = Math.round(X(t)), major = Math.abs(t / step - Math.round(t / step)) < 1e-6;
                    if (major) { c.fillStyle = 'rgba(255,255,255,.28)'; c.fillRect(x, 3, 1, RH - 3); c.fillStyle = 'rgba(255,255,255,.06)'; c.fillRect(x, RH, 1, H - RH - ZH); }
                    else { c.fillStyle = 'rgba(255,255,255,.22)'; c.fillRect(x, RH - 5, 1, 5); }
                }
                c.fillStyle = 'rgba(255,255,255,.62)';
                for (let t = Math.max(0, Math.ceil(this.v0 / step) * step); t <= this.v1; t += step) c.fillText(fmtTime(t, step < 1000), X(t) + 4, 10);
                // chat ticks on the ruler
                c.fillStyle = 'rgba(255,255,255,.45)';
                for (const m of V.R.chat) { if (m[0] < this.v0 || m[0] > this.v1) continue; c.fillRect(Math.round(X(m[0])), RH - 3, 2, 3); }
                // in / out
                if (kf.inT != null || kf.outT != null) {
                    c.fillStyle = 'rgba(0,0,0,.38)';
                    if (kf.inT != null) c.fillRect(G, RH, Math.max(0, X(kf.inT) - G), H - RH - ZH);
                    if (kf.outT != null) c.fillRect(X(kf.outT), RH, W, H - RH - ZH);
                    c.fillStyle = '#14b8a6';
                    for (const [t, d] of [[kf.inT, 1], [kf.outT, -1]]) if (t != null) { const x = Math.round(X(t)); c.fillRect(x - 1, RH, 2, H - RH - ZH); c.fillRect(d > 0 ? x : x - 7, RH, 7, 2); c.fillRect(d > 0 ? x : x - 7, H - ZH - 2, 7, 2); }
                }
                // keyframes
                const sel = V.sel;
                this.TRACKS.forEach(([tr, , col], i) => {
                    const list = kf[tr], y = Math.round(RH + i * rh + rh / 2), off = tr !== 'cam' && kf.off[tr];
                    c.globalAlpha = off ? 0.35 : 1;
                    if (list.length > 1) { c.fillStyle = col + '40'; c.fillRect(X(list[0].t), y - 2, X(list[list.length - 1].t) - X(list[0].t), 4); }
                    for (const k of list) {
                        const x = Math.round(X(k.t)); if (x < G - 8 || x > W + 8) continue;
                        const s = sel && sel.id === k.id, hv = this.hover && this.hover.id === k.id, r = s || hv ? 7 : 6;
                        c.beginPath();
                        if (tr === 'cam' && k.ease === 'hold') c.rect(x - r + 1, y - r + 1, 2 * r - 2, 2 * r - 2);
                        else { c.moveTo(x, y - r); c.lineTo(x + r, y); c.lineTo(x, y + r); c.lineTo(x - r, y); c.closePath(); }
                        c.lineWidth = 4; c.strokeStyle = 'rgba(5,6,12,.9)'; c.stroke();
                        c.fillStyle = s ? '#fff' : col; c.fill();
                        if (s) { c.lineWidth = 2; c.strokeStyle = col; c.stroke(); }
                        if (tr === 'cam' && k.ease === 'linear') { c.fillStyle = 'rgba(5,6,12,.9)'; c.fillRect(x - 1, y - 1, 2, 2); }
                        if (tr !== 'cam' && (s || hv || list.length < 30)) { c.fillStyle = 'rgba(255,255,255,.8)'; c.fillText(tr === 'tod' ? String(Math.round(k.v)) : k.v + 'x', x + r + 4, y + 1); }
                    }
                    c.globalAlpha = 1;
                });
                c.restore();
                // zoom bar
                const zy = H - ZH, zw = W - G - 10, total = Math.max(1, end);
                c.fillStyle = 'rgba(0,0,0,.35)'; c.fillRect(0, zy, W, ZH);
                c.fillStyle = 'rgba(255,255,255,.1)'; c.fillRect(G, zy + 3, zw, ZH - 6);
                const a = G + clamp(this.v0 / total, 0, 1) * zw, b = G + clamp(this.v1 / total, 0, 1) * zw;
                c.fillStyle = this.drag && this.drag.type === 'zoom' ? 'rgba(255,255,255,.65)' : 'rgba(255,255,255,.42)'; c.fillRect(a, zy + 3, Math.max(6, b - a), ZH - 6);
                c.fillStyle = 'rgba(255,255,255,.45)'; c.fillText('ZOOM', 12, zy + ZH / 2 + 1);
            },
            tlDown(e) {
                const p = this.tlPos(e), V = Viewer;
                e.preventDefault();
                if (this.inZoom(p)) {
                    const zw = p.w - this.G - 10, total = Math.max(1, V.end), span = this.v1 - this.v0;
                    const a = this.G + this.v0 / total * zw, b = this.G + this.v1 / total * zw;
                    if (p.x < a || p.x > b) { const c = (p.x - this.G) / zw * total; this.v0 = c - span / 2; this.v1 = c + span / 2; this.clampView(); }
                    this.drag = { type: 'zoom', x: p.x, v0: this.v0, v1: this.v1, zw, total };
                } else if (e.button === 1) { this.drag = { type: 'pan', x: p.x, v0: this.v0, v1: this.v1 }; }
                else if (e.button === 2) { const hk = this.hitKf(p.x, p.y); if (hk) { V.sel = { track: hk.track, id: hk.id }; V.deleteSelected(); } return; }
                else if (p.x < this.G) {
                    const eye = this.hitEye(p.x, p.y);
                    if (eye === 'cam') V.mode === 'path' ? V.toFree() : V.setMode('path');
                    else if (eye) V.edit(kf => { kf.off[eye] = !kf.off[eye]; });
                    return;
                } else {
                    const hk = this.hitKf(p.x, p.y);
                    if (hk) { V.selectKf({ track: hk.track, id: hk.id }, true); if (this.tab !== 'key') { this.tab = 'key'; this.refresh(); } this.drag = { type: 'kf', k: hk.k, x: p.x, moved: false }; }
                    else { this.drag = { type: 'scrub' }; V.playing = false; V.seek(this.tAt(p.x, p.w)); }
                }
                const mv = ev => this.tlMove(ev), up = ev => { window.removeEventListener('mousemove', mv, true); window.removeEventListener('mouseup', up, true); this.tlUp(ev); };
                window.addEventListener('mousemove', mv, true); window.addEventListener('mouseup', up, true);
            },
            tlMove(e) {
                const d = this.drag; if (!d || !this.tlc) return;
                const p = this.tlPos(e), V = Viewer;
                if (d.type === 'scrub') V.seek(this.tAt(p.x, p.w));
                else if (d.type === 'pan') { const dt = (p.x - d.x) / (p.w - this.G - 10) * (d.v1 - d.v0); this.v0 = d.v0 - dt; this.v1 = d.v1 - dt; }
                else if (d.type === 'zoom') { const dt = (p.x - d.x) / d.zw * d.total; this.v0 = d.v0 + dt; this.v1 = d.v1 + dt; this.clampView(); }
                else if (d.type === 'kf') {
                    if (!d.moved && Math.abs(p.x - d.x) > 3) { d.moved = true; V.undoStack.push(JSON.stringify(V.kf)); V.redoStack.length = 0; }
                    if (d.moved) {
                        let t = clamp(this.tAt(p.x, p.w), 0, V.end);
                        t = e.shiftKey ? Math.round(t / 1000) * 1000 : Math.round(t / 50) * 50;
                        d.k.t = t; V.seek(t); V.kfVer++;
                        if (V.sel && V.sel.track === 'cam' && V.mode !== 'path') { const k = d.k; Object.assign(V.cam, { x: k.x, y: k.y, z: k.z, yaw: k.yaw, pitch: k.pitch, roll: k.roll, fov: k.fov }); }
                    }
                }
            },
            tlUp() {
                const d = this.drag; this.drag = null;
                if (d && d.type === 'kf' && d.moved) Viewer.kfChanged();
            },
            tlDbl(e) {
                const p = this.tlPos(e); if (p.x < this.G || this.inZoom(p)) return;
                const tr = this.rowAt(p.y, p.h); if (!tr || this.hitKf(p.x, p.y)) return;
                Viewer.playing = false; Viewer.seek(this.tAt(p.x, p.w));
                if (tr === 'cam') Viewer.addCamKf(); else Viewer.addScalarKf(tr, tr === 'speed' ? 1 : undefined);
            },
            clampView() {
                const end = Viewer.end, pad = (this.v1 - this.v0) * 0.05;
                if (this.v0 < -pad) { this.v1 -= this.v0 + pad; this.v0 = -pad; }
                if (this.v1 > end + pad) { this.v0 -= this.v1 - end - pad; this.v1 = end + pad; }
            },
            tlWheel(e) {
                const p = this.tlPos(e), V = Viewer;
                const span = this.v1 - this.v0, inner = p.w - this.G - 10;
                if (e.shiftKey || Math.abs(e.deltaX) > Math.abs(e.deltaY)) {
                    const d = (e.shiftKey ? e.deltaY : e.deltaX) / inner * span;
                    this.v0 += d; this.v1 += d;
                } else {
                    const ns = clamp(span * Math.pow(1.0018, e.deltaY), 400, Math.max(2000, V.end * 1.1));
                    const cx = clamp(p.x, this.G, p.w), at = this.tAt(cx, p.w), f = (cx - this.G) / inner;
                    this.v0 = at - f * ns; this.v1 = this.v0 + ns;
                }
                this.clampView();
            },

            // export dialog
            openExport() {
                if (!this.el || Viewer.exporting) return;
                const old = this.el.querySelector('.mb-dlg.export'); if (old) { old.remove(); return; }
                if (document.pointerLockElement) document.exitPointerLock();
                Viewer.playing = false;
                const kf = Viewer.kf, cams = kf.cam.length;
                const ranges = [];
                if (kf.inT != null || kf.outT != null) ranges.push(['io', 'In to Out (' + fmtTime(kf.inT || 0, true) + ' to ' + fmtTime(kf.outT != null ? kf.outT : Viewer.end, true) + ')']);
                if (cams > 1) ranges.push(['path', 'Camera path (' + fmtTime(kf.cam[0].t, true) + ' to ' + fmtTime(kf.cam[cams - 1].t, true) + ')']);
                ranges.push(['all', 'Whole replay (' + fmtTime(Viewer.end) + ')']);
                const sup = typeof VideoEncoder !== 'undefined';
                const row = (l, inp) => `<div class="mb-row"><span class="l">${l}</span>${inp}</div>`;
                const sel = (name, opts, cur) => `<select class="mb-in" name="${name}">${opts.map(([v, l]) => `<option value="${v}" ${String(v) === String(cur) ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
                this.el.insertAdjacentHTML('beforeend', `<div class="mb-panel mb-dlg export">
                  <div class="mb-mhead">${ico('film', 'big')}<div class="mb-title">Export video</div><span class="mb-sp"></span><button class="mb-btn sq" data-act="dlg-close" title="Close (Esc)">${ico('close')}</button></div>
                  <div class="mb-form mb-scroll">
                    ${sup ? '' : '<div class="mb-note" style="color:#fca5a5;margin-top:10px">This browser cannot make videos. Use Chrome or Edge.</div>'}
                    <span class="mb-label">Shot</span>
                    ${row('Range', sel('range', ranges, ranges[0][0]))}
                    ${row('Camera', sel('camera', Flash.cameraOptions(cams), Flash.cameraDefault(cams)))}
                    <span class="mb-label">Output</span>
                    ${row('Resolution', sel('res', ['1280x720', '1920x1080', '2560x1440', '3840x2160', '1080x1920', '1080x1080'].map(r => [r, r.replace('x', ' x ')]), S.exportRes))}
                    ${row('Frame rate', sel('fps', [[24, '24 fps'], [30, '30 fps'], [60, '60 fps']], S.exportFps))}
                    ${row('Bitrate', `<input class="mb-in" name="mbps" type="number" min="1" max="200" value="${S.exportMbps}" style="flex:none;width:80px"><span class="mb-dim" style="font-size:11.9px">Mbit/s</span>`)}
                    ${row('Codec', sel('codec', [['vp9', 'VP9 (smaller file)'], ['vp8', 'VP8 (faster)']], S.exportCodec))}
                    <span class="mb-label">Include</span>
                    <div class="mb-row"><span class="l w">Name tags</span><input type="checkbox" class="mb-tog" name="names" ${S.showNames ? 'checked' : ''}></div>
                    <div class="mb-row"><span class="l w">Speed keyframes</span><input type="checkbox" class="mb-tog" name="speed" ${kf.off.speed ? '' : 'checked'}></div>
                    <div class="mb-row"><span class="l w">Hand, hotbar and health in first person</span><input type="checkbox" class="mb-tog" name="hud" ${S.fbHud !== false ? 'checked' : ''}></div>
                    <div class="mb-note" style="margin-top:10px">The video comes out smooth even if your PC lags. It is saved as a .webm file.</div>
                    <div class="prog" style="display:none;margin-top:12px"><div class="mb-xp" style="max-width:none"><i style="width:0"></i><span></span></div><div class="mb-note ptxt" style="margin-top:6px"></div></div>
                  </div>
                  <div class="act"><button class="mb-btn" data-act="dlg-close">Close</button><button class="mb-btn go" data-act="export-start" ${sup ? '' : 'disabled'}>${ico('film', 'm')}Render</button></div></div>`);
            }
        }
    };

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    // files
    const Library = { refresh() { UI.library.refresh(); } };
    const Files = {
        async exportReplay(id) {
            try {
                const meta = await DB.getMeta(id), segs = await DB.getSegs(id);
                if (!meta || !segs.length) { UI.toast('Nothing saved for this replay yet', 0, true); return; }
                const u8 = Codec.encode({ kind: 'mbreplay', v: 1, meta, segs: segs.map(s => s instanceof Uint8Array ? s : new Uint8Array(s)) });
                download(new Blob([u8], { type: 'application/octet-stream' }), fileSafe(meta.name) + '.mbreplay');
                UI.toast('Saved ' + fmtBytes(u8.byteLength));
            } catch (e) { UI.toast('Export failed: ' + e.message, 0, true); }
        },
        importDialog() {
            const inp = document.createElement('input');
            inp.type = 'file'; inp.accept = '.mbreplay'; inp.multiple = true;
            inp.onchange = async () => {
                for (const f of inp.files) {
                    try {
                        const o = Codec.decode(new Uint8Array(await f.arrayBuffer()));
                        if (!o || o.kind !== 'mbreplay' || !o.meta || !Array.isArray(o.segs)) throw new Error('not a Miniblox replay file');
                        const meta = o.meta;
                        if (await DB.getMeta(meta.id)) meta.id = uid();
                        if (meta.status === 'recording') { meta.status = 'done'; meta.partial = true; }
                        meta.segs = o.segs.length;
                        for (let i = 0; i < o.segs.length; i++) await DB.putSeg(meta.id, i, new Uint8Array(o.segs[i]));
                        await DB.putMeta(meta);
                        UI.toast('Imported ' + (meta.name || f.name));
                    } catch (e) { UI.toast('Could not import ' + f.name + ': ' + e.message, 0, true); }
                }
                UI.library.refresh();
            };
            inp.click();
        }
    };

    // webm
    // Minimal WebM (Matroska) writer for one video track: EBML header, Segment with SeekHead,
    // Info, Tracks, one Cluster per keyframe, Cues. Elements are kept as lists of byte arrays.
    const EB = {
        num(v, len) { const b = new Uint8Array(len); for (let i = len - 1; i >= 0; i--) { b[i] = v % 256; v = Math.floor(v / 256); } return b; },
        id(id) { return EB.num(id, id > 0xFFFFFF ? 4 : id > 0xFFFF ? 3 : id > 0xFF ? 2 : 1); },
        size(n) { let len = 1; while (len < 8 && n >= Math.pow(2, 7 * len) - 1) len++; const b = EB.num(n, len); b[0] |= 1 << (8 - len); return b; }
    };
    const ebB = u8 => ({ n: u8.byteLength, a: [u8] });
    function ebEl(id, kids) {
        const a = []; let n = 0;
        for (const k of kids) { for (const x of k.a) a.push(x); n += k.n; }
        const i = EB.id(id), s = EB.size(n);
        a.unshift(i, s);
        return { n: n + i.byteLength + s.byteLength, a };
    }
    const ebUint = (id, v) => { let len = 1; while (len < 8 && v >= Math.pow(256, len)) len++; return ebEl(id, [ebB(EB.num(v, len))]); };
    const ebUint8 = (id, v) => ebEl(id, [ebB(EB.num(v, 8))]);
    const ebFloat = (id, v) => { const b = new Uint8Array(8); new DataView(b.buffer).setFloat64(0, v); return ebEl(id, [ebB(b)]); };
    const ebStr = (id, s) => ebEl(id, [ebB(new TextEncoder().encode(s))]);
    class WebMWriter {
        constructor(w, h, fps, codecId) { this.w = w; this.h = h; this.fps = fps; this.codecId = codecId; this.clusters = []; this.cur = null; this.lastMs = -1; this.bytes = 0; }
        add(chunk) {
            const data = new Uint8Array(chunk.byteLength); chunk.copyTo(data);
            let ms = Math.round(chunk.timestamp / 1000);
            if (ms <= this.lastMs) ms = this.lastMs + 1;
            this.lastMs = ms;
            const key = chunk.type === 'key';
            if (!this.cur || key || ms - this.cur.tc > 30000) { this.close(); this.cur = { tc: ms, key, blocks: [] }; }
            const rel = ms - this.cur.tc;
            this.cur.blocks.push(ebEl(0xA3, [ebB(new Uint8Array([0x81, (rel >> 8) & 0xff, rel & 0xff, key ? 0x80 : 0])), ebB(data)]));
            this.bytes += data.byteLength;
        }
        close() {
            if (!this.cur) return;
            this.clusters.push({ tc: this.cur.tc, key: this.cur.key, el: ebEl(0x1F43B675, [ebUint(0xE7, this.cur.tc), ...this.cur.blocks]) });
            this.cur = null;
        }
        finish(durMs) {
            this.close();
            const ebml = ebEl(0x1A45DFA3, [ebUint(0x4286, 1), ebUint(0x42F7, 1), ebUint(0x42F2, 4), ebUint(0x42F3, 8), ebStr(0x4282, 'webm'), ebUint(0x4287, 4), ebUint(0x4285, 2)]);
            const info = ebEl(0x1549A966, [ebUint(0x2AD7B1, 1000000), ebStr(0x4D80, 'Miniblox Replay'), ebStr(0x5741, 'Miniblox Replay ' + VERSION), ebFloat(0x4489, durMs)]);
            const tracks = ebEl(0x1654AE6B, [ebEl(0xAE, [ebUint(0xD7, 1), ebUint(0x73C5, 1), ebUint(0x9C, 0), ebStr(0x22B59C, 'und'), ebStr(0x86, this.codecId), ebUint(0x83, 1),
                ebUint(0x23E383, Math.round(1e9 / this.fps)), ebEl(0xE0, [ebUint(0xB0, this.w), ebUint(0xBA, this.h)])])]);
            const seekEntry = (id, pos) => ebEl(0x4DBB, [ebEl(0x53AB, [ebB(EB.id(id))]), ebUint8(0x53AC, pos)]);
            const shLen = ebEl(0x114D9B74, [seekEntry(0x1549A966, 0), seekEntry(0x1654AE6B, 0), seekEntry(0x1C53BB6B, 0)]).n;
            const infoPos = shLen, tracksPos = infoPos + info.n;
            let p = tracksPos + tracks.n;
            const cps = [];
            for (const c of this.clusters) { if (c.key) cps.push(ebEl(0xBB, [ebUint(0xB3, c.tc), ebEl(0xB7, [ebUint(0xF7, 1), ebUint(0xF1, p)])])); p += c.el.n; }
            const cues = ebEl(0x1C53BB6B, cps);
            const seek = ebEl(0x114D9B74, [seekEntry(0x1549A966, infoPos), seekEntry(0x1654AE6B, tracksPos), seekEntry(0x1C53BB6B, p)]);
            const kids = [seek, info, tracks, ...this.clusters.map(c => c.el), cues];
            let segN = 0; for (const k of kids) segN += k.n;
            const segHd = new Uint8Array(12); segHd.set(EB.id(0x18538067), 0); segHd[4] = 0x01; segHd.set(EB.num(segN, 7), 5);
            const parts = [...ebml.a, segHd];
            for (const k of kids) for (const x of k.a) parts.push(x);
            return new Blob(parts, { type: 'video/webm' });
        }
    }

    // exporter
    const VP9 = ['vp09.00.40.08', 'vp09.00.41.08', 'vp09.00.50.08', 'vp09.00.51.08', 'vp09.00.31.08', 'vp09.00.10.08'];
    const Exporter = {
        cancel: false, busy: false,
        async start(dlg) {
            if (this.busy || !dlg) return;
            const q = n => dlg.querySelector('[name="' + n + '"]');
            const o = { range: q('range').value, camera: q('camera').value, res: q('res').value, fps: +q('fps').value || 60, mbps: clamp(+q('mbps').value || 24, 1, 200), codec: q('codec').value, names: q('names').checked, speed: q('speed').checked, hud: !!(q('hud') && q('hud').checked) };
            S.exportRes = o.res; S.exportFps = o.fps; S.exportMbps = o.mbps; S.exportCodec = o.codec; saveSettings();
            dlg.dataset.busy = '1';
            const prog = dlg.querySelector('.prog'), form = dlg.querySelector('.mb-form'), btns = dlg.querySelector('.act');
            prog.style.display = ''; form.style.opacity = '0.5'; form.style.pointerEvents = 'none';
            btns.innerHTML = '<button class="mb-btn bad" data-act="export-cancel">Cancel <span class="mb-key sm">Esc</span></button>';
            const setP = (p, txt) => { prog.querySelector('i').style.width = (clamp(p, 0, 1) * 100).toFixed(1) + '%'; prog.querySelector('.ptxt').textContent = txt; };
            let res = null;
            try { res = await this.run(o, setP); }
            catch (e) { WARN('export', e); setP(0, (e && e.message === 'Cancelled') ? 'Cancelled.' : 'Export failed: ' + (e && e.message || e)); }
            dlg.dataset.busy = '';
            btns.innerHTML = '<button class="mb-btn" data-act="dlg-close">Close</button><button class="mb-btn go" data-act="export-start">Render again</button>';
            form.style.opacity = ''; form.style.pointerEvents = '';
            if (res) {
                const name = fileSafe(Viewer.R ? Viewer.R.meta.name : 'replay') + ' ' + res.w + 'x' + res.h + '.webm';
                download(res.blob, name);
                setP(1, 'Saved ' + name + ' (' + fmtBytes(res.blob.size) + ')');
                UI.toast('Video saved: ' + name, 6000);
            }
        },
        async run(o, setP) {
            const V = Viewer, kf = V.kf;
            if (typeof VideoEncoder === 'undefined') throw new Error('WebCodecs VideoEncoder is not available in this browser');
            let [w, h] = o.res.split('x').map(Number); w &= ~1; h &= ~1;
            let t0 = 0, t1 = V.end;
            if (o.range === 'io') { t0 = kf.inT != null ? kf.inT : 0; t1 = kf.outT != null ? kf.outT : V.end; }
            else if (o.range === 'path' && kf.cam.length > 1) { t0 = kf.cam[0].t; t1 = kf.cam[kf.cam.length - 1].t; }
            if (t1 - t0 < 50) throw new Error('The selected range is too short');
            const base = { width: w, height: h, bitrate: Math.round(o.mbps * 1e6), framerate: o.fps, latencyMode: 'quality' };
            let cfg = null;
            for (const c of (o.codec === 'vp8' ? ['vp8', ...VP9] : [...VP9, 'vp8'])) {
                for (const hw of ['prefer-hardware', 'no-preference']) {
                    const test = Object.assign({ codec: c, hardwareAcceleration: hw }, base);
                    try { const r = await VideoEncoder.isConfigSupported(test); if (r && r.supported) { cfg = test; break; } } catch (e) { /* try next */ }
                }
                if (cfg) break;
            }
            if (!cfg) throw new Error('No VP9/VP8 encoder supports ' + w + 'x' + h + ' here. Try a lower resolution');
            const mux = new WebMWriter(w, h, o.fps, cfg.codec === 'vp8' ? 'V_VP8' : 'V_VP9');
            let encErr = null;
            const enc = new VideoEncoder({ output: ch => { try { mux.add(ch); } catch (e) { encErr = e; } }, error: e => { encErr = e; } });
            enc.configure(cfg);
            const saved = { mode: V.mode, cam: Object.assign({}, V.cam), t: V.t, names: S.showNames, follow: V.follow, third: V.third };
            const pov = /^pov([13]):(-?\d+)$/.exec(o.camera || '');
            if (pov) { V.mode = 'follow'; V.follow = +pov[2]; V.third = pov[1] === '3'; }
            Flash.exportHud = !!o.hud; Flash.resetSmooth();
            const usePath = o.camera === 'path' && kf.cam.length > 0;
            const fdt = 1000 / o.fps, rate = t => (o.speed ? V.speedAt(t) : 1);
            let est = 0; for (let t = t0; t <= t1 && est < 2e6; t += fdt * rate(t)) est++;
            this.cancel = false; this.busy = true;
            V.exporting = true; V.playing = false; S.showNames = o.names;
            if (document.pointerLockElement) document.exitPointerLock();
            const r = V.renderer;
            r.setPixelRatio(1); r.setSize(w, h, false);
            V.camera.aspect = w / h; V.camera.updateProjectionMatrix();
            const started = now();
            let t = t0, i = 0;
            Post.reset = true; Post.dt = 1 / o.fps;
            try {
                setP(0, 'Loading the world');
                while (t <= t1 + 1e-6) {
                    if (this.cancel) throw new Error('Cancelled');
                    if (encErr) throw encErr;
                    V.t = t;
                    if (usePath) { V.mode = 'path'; Tracks.evalCam(kf.cam, t, V.cam); } else V.updateCamera(V.mode === 'follow' && i ? 1 / o.fps : 0);
                    V.applyCamera();
                    await this.settle(t, i === 0 ? 90000 : 10000);
                    V.render();
                    const vf = new VideoFrame(r.domElement, { timestamp: Math.round(i * 1e6 / o.fps), duration: Math.round(1e6 / o.fps) });
                    enc.encode(vf, { keyFrame: i % (o.fps * 2) === 0 });
                    vf.close();
                    i++;
                    while (enc.encodeQueueSize > 10) await sleep(1);
                    if (i === 1 || i % 4 === 0) {
                        const el = (now() - started) / 1000, eta = el / i * Math.max(0, est - i);
                        setP(i / est, 'Frame ' + i + ' / ' + est + ', about ' + fmtTime(eta * 1000) + ' left');
                        await sleep(0);
                    }
                    t += fdt * rate(t);
                }
                setP(1, 'Finishing');
                await enc.flush();
                if (encErr) throw encErr;
                return { blob: mux.finish(i * 1000 / o.fps), frames: i, w, h, codec: cfg.codec, secs: (now() - started) / 1000 };
            } finally {
                try { enc.close(); } catch (e) {}
                V.exporting = false; this.busy = false; S.showNames = saved.names;
                V.mode = saved.mode; Object.assign(V.cam, saved.cam); V.t = saved.t; V.follow = saved.follow; V.third = saved.third;
                Flash.exportHud = null; Flash.resetSmooth();
                if (V.mode === 'path' && !kf.cam.length) V.mode = 'free';
                V.resize(); V.last = now();
            }
        },
        // keep syncing until every chunk around the camera is meshed for time t
        async settle(t, timeout) {
            const V = Viewer, st = now();
            for (;;) {
                V.applyEnv(t, 1e9);
                if (!(WorldView.pending && WorldView.pending.length) && Mesher.busy() === 0 && WorldView.lastT === t) return;
                if (now() - st > timeout || this.cancel || !V.open) return;
                await sleep(Mesher.busy() ? 6 : 0);
            }
        }
    };

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    // input
    const Input = {
        install() {
            window.addEventListener('keydown', e => this.key(e, true), true);
            window.addEventListener('keyup', e => this.key(e, false), true);
            window.addEventListener('blur', () => Viewer.keys.clear());
            document.addEventListener('pointerlockchange', () => { if (!UI.viewer.canvas || document.pointerLockElement !== UI.viewer.canvas) Viewer.keys.clear(); });
            window.addEventListener('resize', () => Viewer.resize());
            for (const ev of ['pointerdown', 'pointermove', 'wheel', 'keydown', 'input', 'change']) window.addEventListener(ev, () => { Viewer.idle = 0; }, true);
        },
        key(e, down) {
            if (UI.settings.binding) { if (down) { e.preventDefault(); e.stopImmediatePropagation(); UI.settings.bindKey(e); } return; }
            const tgt = e.target;
            const ours = !!(tgt && tgt.closest && (tgt.closest('#mbr-viewer') || tgt.closest('#mbr-ui')));
            const field = ours && /^(INPUT|TEXTAREA|SELECT)$/.test(tgt.tagName) && !['checkbox', 'range', 'button'].includes(tgt.type);
            if (Viewer.open || Viewer.loading) {
                // the replay owns the keyboard: nothing reaches the game underneath
                e.stopImmediatePropagation();
                if (field) { if (down && (e.code === 'Escape' || (e.code === 'Enter' && tgt.tagName === 'INPUT'))) tgt.blur(); return; }
                if (['Tab', 'Space', 'F1', 'F2', 'ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End', 'Backspace'].includes(e.code) || ((e.ctrlKey || e.metaKey) && ['KeyZ', 'KeyY', 'KeyE', 'KeyS', 'KeyW'].includes(e.code))) e.preventDefault();
                if (Viewer.open) Viewer.onKey(e, down);
                return;
            }
            if (!down || field || !enabled()) return;
            if ((UI.library.open || UI.settings.el) && e.code === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); UI.settings.el ? UI.settings.hide() : UI.library.hide(); return; }
            if (Bridge.typing()) return;
            const id = keyId(e); if (!id) return;
            if (id === S.recordKey) { e.preventDefault(); e.stopImmediatePropagation(); if (Recorder.active) Recorder.stop('', true); else Recorder.start(); return; }
            if (id === S.libraryKey) { e.preventDefault(); e.stopImmediatePropagation(); UI.library.toggle(); return; }
            if (id === S.pauseKey) { e.preventDefault(); e.stopImmediatePropagation(); if (!Recorder.active) UI.toast('Not recording right now'); else if (Recorder.paused) Recorder.resume(); else Recorder.pause(); return; }
            if (id === S.clipKey) { e.preventDefault(); e.stopImmediatePropagation(); ClipRec.saveClip(); }
        }
    };

    // heartbeat
    const Heartbeat = {
        joinWorld: null, joinAt: 0, autoWorld: null, clipWorld: null, clipAt: 0,
        clip() {
            const want = enabled() && S.clipOn && !Viewer.open && !Viewer.loading && Bridge.inWorld();
            if (!want) { if (ClipRec.active) ClipRec.stop(); this.clipWorld = null; return; }
            if (ClipRec.active) return;
            const w = Bridge.game.world;
            if (this.clipWorld !== w) { this.clipWorld = w; this.clipAt = now(); return; }
            if (now() - this.clipAt > 2500) ClipRec.start();
        },
        tick() {
            if (!UI.ensure()) return;
            Bridge.find();
            UI.nav.update();
            this.clip();
            if (!enabled()) { if (Recorder.active) Recorder.stop('', true); return; }
            if (Recorder.active || !S.autoRecord || Viewer.open || Viewer.loading || !Bridge.inWorld()) { if (!Recorder.active) this.joinWorld = null; return; }
            const w = Bridge.game.world;
            if (w === Recorder.manualStopWorld || w === this.autoWorld) return;
            if (this.joinWorld !== w) { this.joinWorld = w; this.joinAt = now(); return; }
            if (now() - this.joinAt > 3000) { this.autoWorld = w; Recorder.start(); }
        }
    };
    // recordings left "recording" by a closed tab keep what was saved; they are marked partial
    async function recover() {
        try {
            let held = new Set();
            try { if (navigator.locks && navigator.locks.query) { const q = await navigator.locks.query(); held = new Set((q.held || []).map(l => l.name)); } } catch (e) {}
            for (const m of await DB.allMeta()) {
                if (m.status !== 'recording' || held.has('mbreplay-rec-' + m.id) || (Recorder.active && Recorder.id === m.id)) continue;
                if (!m.segs) { await DB.del(m.id); continue; }
                m.status = 'done'; m.partial = true;
                await DB.putMeta(m);
            }
        } catch (e) { WARN('recover', e); }
    }

    // flashback
    // Walk around inside a replay, build and break blocks, edit players, look through inventories and
    // film a player's own view with their hand, hotbar and health on screen.
    const nice = s => String(s || '').replace(/^#/, '').replace(/_/g, ' ').replace(/\b\w/g, c => c.toUpperCase());

    // Miniblox's own block list (names, and which blocks you can walk through)
    const Blocks = {
        reg: null, loading: null, solidM: new Map(), nameM: new Map(), texM: new Map(),
        load() {
            if (this.reg) return Promise.resolve(this.reg);
            if (this.loading) return this.loading;
            this.loading = (async () => {
                try {
                    const re = /\/assets\/index-[\w-]+\.js/;
                    const src = [...document.querySelectorAll('script[type="module"][src]')].map(s => s.src).find(s => re.test(s))
                        || performance.getEntriesByType('resource').map(e => e.name).find(s => re.test(s));
                    if (src) {
                        const ns = await importModule(src);
                        this.reg = window.__YETI__.exportsOf(ns).find(v => v && typeof v.fromBlockStateId === 'function') || null;
                    }
                } catch (e) { WARN('block list', e); }
                this.loading = null;
                return this.reg;
            })();
            return this.loading;
        },
        state(id) { try { return this.reg ? this.reg.fromBlockStateId(id) : null; } catch (e) { return null; } },
        name(id) {
            if (!id) return 'air';
            let n = this.nameM.get(id);
            if (n === undefined) { const s = this.state(id); n = s && s.block ? String(s.block.name || '') : ''; if (this.reg) this.nameM.set(id, n); }
            return n;
        },
        isFluid(id) { return !!id && /^(flowing_)?(water|lava)$/.test(this.name(id)); },
        isSolid(id) {
            if (!id) return false;
            let v = this.solidM.get(id);
            if (v === undefined) {
                const s = this.state(id);
                try { v = s && s.block ? !!s.block.blocksMovement() : !this.isFluid(id); } catch (e) { v = true; }
                if (this.reg) this.solidM.set(id, v);
            }
            return v;
        },
        idOf(name) { try { const b = this.reg && this.reg[name]; return b && b.defaultState ? b.defaultState.id : null; } catch (e) { return null; } },
        // atlas sprite for a block: '#name' draws as a cube, a plain name flat (torches, flowers)
        icon(id) {
            if (!id) return null;
            let t = this.texM.get(id);
            if (t === undefined) {
                t = null;
                const s = this.state(id), b = s && s.block, n = this.name(id);
                let flat = null;
                try { if (b && typeof b.getItemTexture === 'function') flat = b.getItemTexture(); } catch (e) { /* needs arguments */ }
                if (flat && Atlas.rect(flat)) t = String(flat);
                else if (n) {
                    const base = n.replace(/_(slab|stairs|wall|fence_gate|fence|pressure_plate|button|carpet)$/, '');
                    const cands = [n, n + '_side', n + '_top', n + '_front', base, base + '_planks', base + 's', base + '_block', base + '_side', base + '_top', n.replace(/_block$/, '')];
                    for (const c of cands) if (Atlas.rect(c)) { t = '#' + c; break; }
                }
                if (this.reg && Atlas.img) this.texM.set(id, t);
            }
            return t;
        },
        label(id) { return nice(this.name(id)) || ('Block ' + id); }
    };

    // the replay world as blocks at the playhead (recorded chunks, block changes and your edits)
    const Voxels = {
        cache: new Map(),
        chunk(k) {
            const V = Viewer, R = V.R;
            if (!R || !R.chunkSnaps.has(k)) return null;
            let c = this.cache.get(k);
            if (c && c.t === V.t && c.ev === Edits.ver) return c;
            const st = chunkStateKey(R, k, V.t), sig = st.si + '|' + st.a + '|' + st.b + '|' + st.e;
            if (!c || c.sig !== sig) {
                c = { sig, byY: new Map(), protos: buildChunkData(R, k, st).cells };
                this.cache.delete(k); this.cache.set(k, c);
                if (this.cache.size > 200) this.cache.delete(this.cache.keys().next().value);
            }
            c.t = V.t; c.ev = Edits.ver;
            return c;
        },
        get(x, y, z) {
            if (y < 0 || y > 255) return 0;
            const c = this.chunk(ck(x >> 4, z >> 4)); if (!c) return 0;
            const cy = y >> 4;
            let arr = c.byY.get(cy);
            if (arr === undefined) {
                const p = c.protos.find(q => (q.y >> 4) === cy);
                arr = p ? decodeCell({ b: p.bitsPerEntry, d: p.bitArray, p: p.palette }) : null;
                c.byY.set(cy, arr);
            }
            return arr ? arr[((y & 15) << 8) | ((z & 15) << 4) | (x & 15)] : 0;
        },
        known(x, z) { const R = Viewer.R; return !!(R && R.chunkSnaps.has(ck(Math.floor(x) >> 4, Math.floor(z) >> 4))); },
        clear() { this.cache.clear(); }
    };

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    // block edits, saved with the replay's keyframes so undo, redo and saving all work the same way
    const Edits = {
        byChunk: new Map(), ver: 1, sig: '',
        rebuild(force) {
            const list = (Viewer.kf && Viewer.kf.edits) || [];
            const sig = list.length + ':' + JSON.stringify(list).length + ':' + (list.length ? JSON.stringify(list[list.length - 1]) : '');
            if (!force && sig === this.sig) return;
            this.sig = sig;
            const touched = new Set(this.byChunk.keys());
            this.byChunk.clear(); this.ver++;
            for (const e of list) { const k = ck(e.x >> 4, e.z >> 4); touched.add(k); let a = this.byChunk.get(k); if (!a) this.byChunk.set(k, a = []); a.push(e); }
            for (const a of this.byChunk.values()) a.sort((p, q) => (p.t || 0) - (q.t || 0));
            Voxels.clear();
            for (const k of touched) { const L = WorldView.loaded.get(k); if (L) L.e = NaN; }   // NaN never matches: rebuilt next frame
            WorldView.lastT = -1;
            Viewer.idle = 0;
        },
        stateFor(k, t) {
            const a = this.byChunk.get(k); if (!a) return 0;
            let n = 0; while (n < a.length && (a[n].t || 0) <= t) n++;
            return n ? this.ver * 65536 + n : 0;
        },
        apply(k, cells, t) {
            const a = this.byChunk.get(k); if (!a) return cells;
            const mod = new Map();
            for (const e of a) {
                if ((e.t || 0) > t) break;
                if (e.y < 0 || e.y > 255) continue;
                const cy = e.y >> 4;
                let arr = mod.get(cy);
                if (!arr) { const p = cells.find(c => (c.y >> 4) === cy); arr = p ? decodeCell({ b: p.bitsPerEntry, d: p.bitArray, p: p.palette }) : new Uint16Array(4096); mod.set(cy, arr); }
                arr[((e.y & 15) << 8) | ((e.z & 15) << 4) | (e.x & 15)] = e.id;
            }
            for (const [cy, arr] of mod) {
                let cnt = 0; for (let i = 0; i < 4096; i++) if (arr[i] !== 0) cnt++;
                const ix = cells.findIndex(c => (c.y >> 4) === cy);
                const proto = { y: cy * 16, bitsPerEntry: 16, bitArray: new Uint8Array(arr.buffer), palette: [], blockRefCount: cnt };
                if (cnt === 0) { if (ix >= 0) cells.splice(ix, 1); } else if (ix >= 0) cells[ix] = proto; else cells.push(proto);
            }
            return cells;
        },
        add(x, y, z, id) {
            const V = Viewer;
            if (!V.R || !V.R.chunkSnaps.has(ck(x >> 4, z >> 4))) { UI.toast('That spot was never recorded'); return false; }
            const t0 = S.fbEditFrom === 'now' ? Math.round(V.t) : 0;
            V.edit(kf => { kf.edits.push({ x, y, z, id, t: t0 }); });
            return true;
        },
        count() { return ((Viewer.kf && Viewer.kf.edits) || []).length; }
    };

    // first block hit along a ray (fluids are looked through)
    function raycast(ox, oy, oz, dx, dy, dz, maxD) {
        let x = Math.floor(ox), y = Math.floor(oy), z = Math.floor(oz);
        const sx = Math.sign(dx), sy = Math.sign(dy), sz = Math.sign(dz);
        const tdx = sx ? Math.abs(1 / dx) : Infinity, tdy = sy ? Math.abs(1 / dy) : Infinity, tdz = sz ? Math.abs(1 / dz) : Infinity;
        let tmx = sx > 0 ? (x + 1 - ox) * tdx : sx < 0 ? (ox - x) * tdx : Infinity;
        let tmy = sy > 0 ? (y + 1 - oy) * tdy : sy < 0 ? (oy - y) * tdy : Infinity;
        let tmz = sz > 0 ? (z + 1 - oz) * tdz : sz < 0 ? (oz - z) * tdz : Infinity;
        let px = x, py = y, pz = z, t = 0;
        for (let i = 0; i < 600 && t <= maxD; i++) {
            const id = Voxels.get(x, y, z);
            if (id && !Blocks.isFluid(id)) return { x, y, z, id, px, py, pz };
            px = x; py = y; pz = z;
            if (tmx < tmy && tmx < tmz) { x += sx; t = tmx; tmx += tdx; }
            else if (tmy < tmz) { y += sy; t = tmy; tmy += tdy; }
            else { z += sz; t = tmz; tmz += tdz; }
        }
        return null;
    }

    // walking around inside the replay: gravity, jumping, step-up, sneaking, flying
    const Walk = {
        x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, ground: false, fly: false, lastSpace: 0,
        enter(V) {
            const c = V.cam;
            let x = c.x, y = c.y - 1.62, z = c.z;
            for (let i = 0; i < 80 && this.hits(x, y, z, 1.8); i++) y = Math.floor(y) + 1;
            this.x = x; this.y = y; this.z = z; this.vx = this.vy = this.vz = 0;
            this.fly = !Voxels.known(x, z);
            this.ground = false;
        },
        hits(x, y, z, hgt) {
            const w = 0.3;
            for (let bx = Math.floor(x - w); bx <= Math.floor(x + w - 1e-7); bx++)
                for (let by = Math.floor(y); by <= Math.floor(y + hgt - 1e-7); by++)
                    for (let bz = Math.floor(z - w); bz <= Math.floor(z + w - 1e-7); bz++)
                        if (Blocks.isSolid(Voxels.get(bx, by, bz))) return true;
            return false;
        },
        update(V, dt) {
            const K = V.keys, c = V.cam, locked = document.pointerLockElement === UI.viewer.canvas;
            dt = Math.min(dt, 0.1);
            const f = locked ? (K.has('KeyW') ? 1 : 0) - (K.has('KeyS') ? 1 : 0) : 0, r = locked ? (K.has('KeyD') ? 1 : 0) - (K.has('KeyA') ? 1 : 0) : 0;
            const up = locked && K.has('Space'), down = locked && (K.has('ShiftLeft') || K.has('ShiftRight')), fast = K.has('ControlLeft') || K.has('ControlRight');
            const sy = Math.sin(c.yaw), cy = Math.cos(c.yaw);
            let mx = -sy * f + cy * r, mz = -cy * f - sy * r;
            const L = Math.hypot(mx, mz); if (L > 1) { mx /= L; mz /= L; }
            const sneak = down && !this.fly, hgt = sneak ? 1.5 : 1.8;
            const speed = this.fly ? (fast ? 21.6 : 10.9) : sneak ? 1.3 : fast ? 5.6 : 4.32;
            const k = 1 - Math.exp(-dt * (this.fly ? 6 : this.ground ? 18 : 3.5));
            this.vx = lerp(this.vx, mx * speed, k); this.vz = lerp(this.vz, mz * speed, k);
            if (this.fly) this.vy = lerp(this.vy, ((up ? 1 : 0) - (down ? 1 : 0)) * (fast ? 15 : 7.5), 1 - Math.exp(-dt * 8));
            else {
                this.vy = Math.max(this.vy - 32 * dt, -78);
                if (up && this.ground) { this.vy = 8.9; this.ground = false; }
            }
            // move in small steps so nothing is skipped through at speed
            const dx = this.vx * dt, dy = this.vy * dt, dz = this.vz * dt;
            const n = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dz)) / 0.2));
            let landed = false;
            for (let i = 0; i < n; i++) {
                const ny = this.y + dy / n;
                if (!this.hits(this.x, ny, this.z, hgt)) this.y = ny;
                else { if (dy < 0) { landed = true; const top = Math.floor(ny) + 1; if (top <= this.y && !this.hits(this.x, top, this.z, hgt)) this.y = top; } this.vy = 0; }
                for (const ax of ['x', 'z']) {
                    const d = (ax === 'x' ? dx : dz) / n; if (!d) continue;
                    const nx = ax === 'x' ? this.x + d : this.x, nz = ax === 'z' ? this.z + d : this.z;
                    if (!this.hits(nx, this.y, nz, hgt)) {
                        // sneaking keeps you on the edge of a block, like the game
                        if (sneak && this.ground && !this.hits(nx, this.y - 0.6, nz, 0.5)) { if (ax === 'x') this.vx = 0; else this.vz = 0; continue; }
                        this.x = nx; this.z = nz; continue;
                    }
                    // step up onto slabs, stairs and single blocks while walking
                    const top = Math.floor(this.y) + 1;
                    if (!this.fly && this.ground && top - this.y <= 0.6 + 1e-6 && !this.hits(nx, top, nz, hgt) && !this.hits(this.x, top, this.z, hgt)) { this.y = top; this.x = nx; this.z = nz; }
                    else if (ax === 'x') this.vx = 0; else this.vz = 0;
                }
            }
            this.ground = landed || (!this.fly && this.vy <= 0 && this.hits(this.x, this.y - 0.05, this.z, 0.05));
            if (this.y < -40 || !Voxels.known(this.x, this.z)) { if (!this.fly) { this.fly = true; this.vy = 0; } }
            c.x = this.x; c.y = this.y + (sneak ? 1.27 : 1.62); c.z = this.z; c.roll = 0;
        }
    };

    // item icons drawn from the replay's texture atlas (blocks as small 3D cubes, like the game's inventory)
    const Icons = {
        cache: new Map(), ver: -1, face: null, names: new Map(),
        // the atlas has no sprite called 'tnt' or 'furnace': use the side texture the game draws instead
        resolve(name) {
            if (!name) return null;
            if (Atlas.rect(name)) return name;
            let r = this.names.get(name);
            if (r === undefined) {
                r = null;
                const block = name[0] === '#', n = name.replace(/^#/, '');
                for (const c of [n + '_side', n + '_front', n + '_top', n.replace(/_(slab|stairs|wall|fence_gate|fence|carpet)$/, '') + '_planks', n.replace(/_(slab|stairs|wall)$/, '') + 's', n.replace(/_(slab|stairs|wall)$/, '')]) if (Atlas.rect(c)) { r = (block ? '#' : '') + c; break; }
                if (!r && Blocks.reg) { const id = Blocks.idOf(n); if (id) r = Blocks.icon(id); }
                if (Atlas.img) this.names.set(name, r);
            }
            return r;
        },
        url(tex, size) {
            if (!tex || !Atlas.img) return '';
            if (this.ver !== Atlas.version) { this.cache.clear(); this.names.clear(); this.ver = Atlas.version; }
            const key = tex + '@' + size;
            let u = this.cache.get(key);
            if (u === undefined) {
                const cv = document.createElement('canvas'); cv.width = cv.height = size;
                u = this.draw(cv.getContext('2d'), tex, 0, 0, size) ? cv.toDataURL('image/png') : '';
                this.cache.set(key, u);
            }
            return u;
        },
        src(tex) {
            const r = Atlas.rect(this.resolve(tex)), im = Atlas.img;
            if (!r || !im || !im.width) return null;
            const k = im.width / (Atlas.baseW || im.width);
            return { im, sx: Math.round(r.bx * k), sy: Math.round(r.by * k), sw: Math.max(1, Math.round(r.bw * k)), sh: Math.max(1, Math.round(r.bh * k)) };
        },
        draw(c, tex, x, y, size) {
            const block = tex[0] === '#', s = this.src(tex);
            if (!s) return false;
            c.save(); c.imageSmoothingEnabled = false;
            if (!block) { c.drawImage(s.im, s.sx, s.sy, s.sw, s.sh, x, y, size, size); c.restore(); return true; }
            // three shaded faces of a cube
            const f = this.face || (this.face = document.createElement('canvas'));
            const q = size / 4, hs = size / 2, cx = x + hs;
            const faces = [
                [0, [hs / s.sw, q / s.sw, -hs / s.sh, q / s.sh, cx, y + size * 0.02]],                // top
                [0.28, [hs / s.sw, q / s.sw, 0, hs / s.sh, x + size * 0.0, y + q + size * 0.02]],      // left
                [0.45, [hs / s.sw, -q / s.sw, 0, hs / s.sh, cx, y + 2 * q + size * 0.02]]              // right
            ];
            for (const [shade, m] of faces) {
                f.width = s.sw; f.height = s.sh;
                const fc = f.getContext('2d'); fc.imageSmoothingEnabled = false;
                fc.clearRect(0, 0, s.sw, s.sh); fc.drawImage(s.im, s.sx, s.sy, s.sw, s.sh, 0, 0, s.sw, s.sh);
                if (shade) { fc.globalCompositeOperation = 'source-atop'; fc.fillStyle = 'rgba(0,0,0,' + shade + ')'; fc.fillRect(0, 0, s.sw, s.sh); fc.globalCompositeOperation = 'source-over'; }
                c.setTransform(m[0], m[1], m[2], m[3], m[4], m[5]);
                c.drawImage(f, 0, 0);
            }
            c.restore();
            return true;
        }
    };

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    // inventory record at time t ({ s: selected slot, slots: [[slot, texture, count, damage, maxDamage, name, enchanted]], h, f, l, x })
    function invAt(E, t) {
        const L = E && E.inv; if (!L || !L.length) return null;
        let lo = 0, hi = L.length - 1;
        if (t < L[0][0]) return L[0][1];
        while (lo < hi) { const m = (lo + hi + 1) >> 1; if (L[m][0] <= t) lo = m; else hi = m - 1; }
        return L[lo][1];
    }
    const durColor = f => 'hsl(' + Math.round(120 * f) + ',100%,45%)';

    // 9x9 pixel icons for the first-person health and food bars
    const HUD_PIX = {
        heart: ['.kk...kk.', 'krrkkrrrk', 'krwrrrrrk', 'krrrrrrrk', '.krrrrrk.', '..krrrk..', '...krk...', '....k....', '.........'],
        food: ['.....kkk.', '....kbbbk', '...kbbwbk', '..kbbbbbk', '.kbbbbbk.', 'kwkkbbk..', 'kwk.kk...', '.k.......', '.........']
    };
    const HUD_COL = { k: '#120808', r: '#e0262e', w: '#ffb3b3', b: '#a8622e', d: '#3b1d10' };

    const Flash = {
        build: false, slot: 0, invId: null, invKey: '', target: null, box: null, fp: null, hud: null, exportHud: null,
        sm: { yaw: 0, pitch: 0, t: -1e9 }, tmp: new Array(F).fill(0), cssOn: false, palette: null,

        // lifecycle
        init() {
            this.build = false; this.invId = null; this.invKey = ''; this.target = null; this.box = null; this.fp = null; this.hud = null;
            this.sm.t = -1e9; this.palette = null; this.defBar = null; this.exportHud = null; this.invEl = null; this.barEl = null; this.invRef = undefined; this.barKey = '';
            this.css();
            Edits.sig = ''; this.onKfChanged();
            Blocks.load().then(() => { Blocks.solidM.clear(); Voxels.clear(); if (UI.viewer.tab === 'edit') UI.viewer.refresh(); });
        },
        dispose() {
            if (this.box) { this.box.geometry.dispose(); this.box.material.dispose(); this.box = null; }
            if (this.fp && this.fp.mesh) { this.fp.pivot.remove(this.fp.mesh); }
            if (this.hud) { this.hud.tex.dispose(); this.hud.mesh.geometry.dispose(); this.hud.mesh.material.dispose(); }
            this.fp = null; this.hud = null; this.target = null; this.invId = null;
            Voxels.clear();
        },
        onKfChanged() {
            if (!Viewer.kf) return;
            Edits.rebuild(false);
            Actors.hidden.clear();
            for (const id in Viewer.kf.players || {}) if (Viewer.kf.players[id] && Viewer.kf.players[id].hide) Actors.hidden.add(+id);
            this.invKey = '';
        },
        css() {
            if (document.getElementById('mbr-fb-css')) return;
            const st = document.createElement('style'); st.id = 'mbr-fb-css';
            st.textContent = `
#mbr-viewer .fb-inv{position:absolute;left:252px;top:70px;width:396px;max-height:calc(100% - 286px);display:flex;flex-direction:column;z-index:6}
#mbr-viewer .fb-inv .fb-body{padding:8px 10px 10px;overflow:auto}
#mbr-viewer .fb-grid{display:grid;grid-template-columns:repeat(9,38px);gap:3px}
#mbr-viewer .fb-slot{position:relative;width:38px;height:38px;background:rgba(0,0,0,.42);border:2px solid rgba(255,255,255,.12);box-sizing:border-box;display:flex;align-items:center;justify-content:center}
#mbr-viewer .fb-slot.on{border-color:#fff}
#mbr-viewer .fb-slot img{width:28px;height:28px;image-rendering:pixelated;pointer-events:none}
#mbr-viewer .fb-slot b{position:absolute;right:2px;bottom:0;font-weight:normal;font-size:12px;color:#fff;text-shadow:1px 1px 0 #3f3f3f;pointer-events:none}
#mbr-viewer .fb-slot .du{position:absolute;left:4px;right:4px;bottom:3px;height:3px;background:#000;pointer-events:none}
#mbr-viewer .fb-slot .du i{display:block;height:2px}
#mbr-viewer .fb-slot.ench img{filter:drop-shadow(0 0 2px #c48bff)}
#mbr-viewer .fb-slot.pick{cursor:pointer}
#mbr-viewer .fb-slot.pick:hover{border-color:rgba(255,255,255,.5)}
#mbr-viewer .fb-slot .tx{font-size:8.5px;line-height:1;color:rgba(255,255,255,.75);text-align:center;padding:2px;word-break:break-all}
#mbr-viewer .mb-dock .fb-grid{grid-template-columns:repeat(9,minmax(0,1fr));gap:2px}
#mbr-viewer .mb-dock .fb-grid .fb-slot{width:100%;height:auto;aspect-ratio:1}
#mbr-viewer .mb-dock .fb-grid .fb-slot img{width:76%;height:76%}
#mbr-viewer .fb-split{height:8px}
#mbr-viewer .fb-stat{display:flex;gap:14px;font-size:11.9px;margin:2px 0 8px;color:rgba(255,255,255,.85)}
#mbr-viewer .fb-pal{display:grid;grid-template-columns:repeat(auto-fill,38px);gap:3px;max-height:250px;overflow:auto;margin-top:6px}
#mbr-viewer .fb-bar{position:absolute;left:50%;bottom:196px;transform:translateX(-50%);display:flex;gap:3px;padding:4px;background:rgba(15,16,26,.6);border:2px solid rgba(255,255,255,.18);z-index:5;pointer-events:none}
#mbr-viewer.mb-hidden .fb-inv,#mbr-viewer.mb-hidden .fb-bar{display:none}`;
            document.head.appendChild(st);
        },

        // names and player edits
        pe(id) { const p = Viewer.kf && Viewer.kf.players; return (p && p[id]) || null; },
        nameOf(id, fallback) { const p = this.pe(id); return p && p.name ? p.name : fallback; },
        tagOn(id) { const p = this.pe(id); return !(p && p.tag === false); },
        syncTag(A, a, id) {
            if (!a.tag || a.kind !== 'player') return;
            const want = this.nameOf(id, a.E.info.name || a.E.info.type);
            if (a.tagText === undefined) a.tagText = a.E.info.name || a.E.info.type;
            if (want === a.tagText) return;
            const fresh = A.nameSprite(want, '#ffffff');
            if (!fresh) return;
            fresh.position.copy(a.tag.position);
            a.root.remove(a.tag);
            if (a.tag.material) { if (a.tag.material.map) a.tag.material.map.dispose(); a.tag.material.dispose(); }
            a.root.add(fresh); a.tag = fresh; a.tagText = want;
        },
        setPlayer(id, key, val) {
            Viewer.edit(kf => {
                const p = kf.players[id] || (kf.players[id] = {});
                p[key] = val;
                if (!p.hide && p.tag !== false && !p.name) delete kf.players[id];
            });
        },
        toggleHide(id) { const p = this.pe(id); this.setPlayer(id, 'hide', !(p && p.hide)); },

        // camera
        povLook(c, yaw, pitch, dt, t) {
            const k = clamp(+S.fbSmooth || 0, 0, 0.95), sm = this.sm;
            if (!k || Math.abs(t - sm.t) > 400 || !dt) { sm.yaw = yaw; sm.pitch = pitch; }
            else {
                const a = 1 - Math.exp(-dt * lerp(40, 3, k));
                sm.yaw = sm.yaw + wrapPi(yaw - sm.yaw) * a; sm.pitch = lerp(sm.pitch, pitch, a);
            }
            sm.t = t;
            c.yaw = sm.yaw; c.pitch = sm.pitch;
        },
        resetSmooth() { this.sm.t = -1e9; },
        toggleWalk() {
            const V = Viewer;
            if (V.mode === 'walk') { V.toFree(); return; }
            if (!Blocks.reg) Blocks.load();
            Walk.enter(V);
            V.mode = 'walk'; V.cam.vx = V.cam.vy = V.cam.vz = 0;
            UI.viewer.refresh();
            UI.viewer.flash(Walk.fly ? 'Flying, this spot was never recorded' : 'Walking, press Space twice to fly');
        },
        cameraOptions(cams) {
            const V = Viewer, R = V.R, out = [];
            if (cams) out.push(['path', 'Keyframed camera path']);
            out.push(['current', 'Current camera (' + (V.mode === 'follow' ? 'spectating' : V.mode === 'path' ? 'path' : V.mode === 'walk' ? 'walking' : 'fixed') + ')']);
            for (const id of UI.viewer.playerIds()) {
                const E = R.ents.get(id); if (!E) continue;
                const n = this.nameOf(id, E.info.name || '#' + id);
                out.push(['pov1:' + id, n + ', first person'], ['pov3:' + id, n + ', third person']);
            }
            return out;
        },
        cameraDefault(cams) {
            const V = Viewer;
            if (V.mode === 'follow' && V.follow != null) return 'pov' + (V.third ? 3 : 1) + ':' + V.follow;
            return cams ? 'path' : 'current';
        },

        // input
        hotbar() {
            const hb = Array.isArray(S.fbHotbar) && S.fbHotbar.length === 9 ? S.fbHotbar : null;
            if (hb) return hb;
            if (!this.defBar && Blocks.reg && Viewer.R) {   // until you pick your own: the blocks this world is mostly made of
                const pal = this.paletteIds(), want = ['stone', 'grass_block', 'dirt', 'oak_planks', 'cobblestone', 'glass', 'oak_log', 'sand', 'glowstone'].map(n => Blocks.idOf(n)).filter(Boolean);
                const out = pal.filter(id => Blocks.isSolid(id)).slice(0, 5);
                for (const id of want) if (out.length < 9 && !out.includes(id)) out.push(id);
                while (out.length < 9) out.push(0);
                this.defBar = out;
            }
            return this.defBar || [0, 0, 0, 0, 0, 0, 0, 0, 0];
        },
        setSlotBlock(id) { const hb = this.hotbar().slice(); hb[this.slot] = id; S.fbHotbar = hb; saveSettings(); this.barKey = ''; Viewer.idle = 0; if (UI.viewer.tab === 'edit') UI.viewer.refresh(); },
        onKey(e, code, locked) {
            const V = Viewer;
            if (e.repeat) return false;
            if (code === 'KeyG' && !e.ctrlKey && !e.metaKey) { this.toggleWalk(); return true; }
            if (code === 'KeyB' && !e.ctrlKey && !e.metaKey) { this.build = !this.build; this.barKey = ''; UI.viewer.flash(this.build ? 'Build mode on' : 'Build mode off'); UI.viewer.refresh(); return true; }
            if (this.build && /^Digit[1-9]$/.test(code)) { this.slot = +code.slice(5) - 1; this.barKey = ''; return true; }
            if (V.mode === 'walk' && code === 'KeyF') { Walk.fly = !Walk.fly; Walk.vy = 0; UI.viewer.flash(Walk.fly ? 'Flying' : 'Walking'); return true; }
            if (V.mode === 'walk' && code === 'Space' && locked && !e.repeat) {
                const n = now();
                if (n - Walk.lastSpace < 300) { Walk.fly = !Walk.fly; Walk.vy = 0; Walk.lastSpace = 0; UI.viewer.flash(Walk.fly ? 'Flying' : 'Walking'); }
                else Walk.lastSpace = n;
            }
            return false;
        },
        bindCanvas(cv) {
            cv.addEventListener('mousedown', e => {
                if (!this.build || document.pointerLockElement !== cv || Viewer.exporting) return;
                e.preventDefault();
                const T = this.pickTarget();
                if (e.button === 1) { if (T) { this.setSlotBlock(T.id); UI.viewer.flash('Picked ' + Blocks.label(T.id)); } return; }
                if (!T) return;
                if (e.button === 0) Edits.add(T.x, T.y, T.z, 0);
                else if (e.button === 2) {
                    const id = this.hotbar()[this.slot];
                    if (!id) { UI.viewer.flash('Empty slot, middle click a block to pick it'); return; }
                    if (Viewer.mode === 'walk') {   // never place a block inside yourself
                        const w = 0.3, W = Walk;
                        if (T.px + 1 > W.x - w && T.px < W.x + w && T.pz + 1 > W.z - w && T.pz < W.z + w && T.py + 1 > W.y && T.py < W.y + 1.8) return;
                    }
                    Edits.add(T.px, T.py, T.pz, id);
                }
            });
        },
        pickTarget() {
            const c = Viewer.cam, cp = Math.cos(c.pitch);
            return raycast(c.x, c.y, c.z, -Math.sin(c.yaw) * cp, Math.sin(c.pitch), -Math.cos(c.yaw) * cp, Viewer.mode === 'walk' ? 5 : 48);
        },

        // per frame
        frame() {
            const V = Viewer, C = V.C;
            const T = this.build && document.pointerLockElement === UI.viewer.canvas ? this.pickTarget() : null;
            const key = T ? T.x + ',' + T.y + ',' + T.z : '';
            if (key !== this.targetKey) { this.targetKey = key; V.idle = 0; }
            this.target = T;
            if (T && !this.box && C.LineSegments && C.LineBasicMaterial) {
                const g = new C.BufferGeometry(), p = [], a = -0.002, b = 1.002;
                const v = [[a, a, a], [b, a, a], [b, a, b], [a, a, b], [a, b, a], [b, b, a], [b, b, b], [a, b, b]];
                for (const [i, j] of [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4], [0, 4], [1, 5], [2, 6], [3, 7]]) p.push(...v[i], ...v[j]);
                g.setAttribute('position', new C.BufferAttribute(new Float32Array(p), 3));
                this.box = new C.LineSegments(g, new C.LineBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.6 }));
                V.scene.add(this.box);
            }
            if (this.box) { this.box.visible = !!T && !V.exporting; if (T) this.box.position.set(T.x, T.y, T.z); }
        },
        heldNow() {
            const V = Viewer, s = this.tmp;
            if (V.mode === 'follow' && !V.third) {
                const E = V.R.ents.get(V.follow);
                if (E && entityState(E, V.t, s)) return { E, name: s[9] >= 0 ? V.R.strings[s[9] | 0] : null, punch: !!(s[7] & FL.PUNCH), limb: s.limb || 0, speed: s.speed || 0 };
                return null;
            }
            if (V.mode === 'walk' && this.build) { const id = this.hotbar()[this.slot]; return { E: null, name: Blocks.icon(id), punch: false, limb: 0, speed: 0 }; }
            return null;
        },
        afterRender(r) {
            const V = Viewer;
            const hudOn = V.exporting ? !!this.exportHud : S.fbHud !== false;
            const H = this.heldNow();
            if (!H || (H.E && !hudOn)) return;
            r.setRenderTarget(null);
            const ac = r.autoClear; r.autoClear = false;
            try {
                if (H.name) this.drawHand(r, H);
                if (H.E && hudOn) this.drawHud(r, H.E);
            } catch (e) { WARN('first person', e); }
            r.autoClear = ac;
        },
        drawHand(r, H) {
            const V = Viewer, C = V.C;
            if (!this.fp) { const scene = new C.Scene(), cam = new C.PerspectiveCamera(70, 1, 0.01, 10), pivot = new C.Group(); scene.add(pivot); this.fp = { scene, cam, pivot, mesh: null, name: null, ver: -1 }; }
            const fp = this.fp;
            if (fp.name !== H.name || fp.ver !== Atlas.version) {
                if (fp.mesh) fp.pivot.remove(fp.mesh);
                fp.mesh = null; fp.name = H.name; fp.ver = Atlas.version;
                const nm = Icons.resolve(H.name), rr = nm && Atlas.rect(nm);
                if (rr) {
                    const block = nm[0] === '#';
                    fp.mesh = new C.Mesh(Actors.itemGeometry(nm, rr, block), Actors.atlasMat);
                    if (block) { fp.mesh.scale.setScalar(0.4); fp.mesh.rotation.set(0, Math.PI / 4, 0); }
                    else { fp.mesh.scale.setScalar(0.62); fp.mesh.rotation.set(0.12, -1.2, 0.22); }
                    fp.block = block;
                    fp.pivot.add(fp.mesh);
                }
            }
            if (!fp.mesh) return;
            const t = V.t, amt = clamp(H.speed * 0.2, 0, 1), bob = H.limb * 2.6 * 0.6662;
            let x = 0.56, y = -0.5, z = -0.78, rx = 0, ry = 0, rz = 0;
            x += Math.sin(bob) * 0.03 * amt; y -= Math.abs(Math.cos(bob)) * 0.035 * amt;
            if (H.punch) {
                const p = (t % 250) / 250, sp = Math.sin(Math.sqrt(p) * Math.PI);
                x -= 0.35 * sp; y += 0.18 * Math.sin(Math.sqrt(p) * TAU); z -= 0.2 * Math.sin(p * Math.PI);
                rx = -0.9 * sp; ry = 0.35 * sp; rz = -0.3 * Math.sin(p * p * Math.PI);
            }
            fp.pivot.position.set(x, y, z); fp.pivot.rotation.set(rx, ry, rz);
            fp.cam.aspect = V.camera.aspect; fp.cam.updateProjectionMatrix();
            r.clearDepth();
            r.render(fp.scene, fp.cam);
        },
        drawHud(r, E) {
            const V = Viewer, C = V.C, inv = invAt(E, V.t);
            if (!inv || !C.CanvasTexture) return;
            const w = r.domElement.width, h = r.domElement.height;
            if (!this.hud) {
                const cv = document.createElement('canvas'), tex = new C.CanvasTexture(cv);
                tex.magFilter = 1003; tex.minFilter = 1003; tex.generateMipmaps = false;
                const g = new C.BufferGeometry();
                g.setAttribute('position', new C.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3));
                g.setAttribute('uv', new C.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2));
                g.setIndex([0, 1, 2, 0, 2, 3]);
                const m = new C.Mesh(g, new C.ShaderMaterial({
                    uniforms: { map: { value: tex } }, transparent: true, depthTest: false, depthWrite: false,
                    vertexShader: 'varying vec2 vUv; void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
                    fragmentShader: 'uniform sampler2D map; varying vec2 vUv; void main() { gl_FragColor = texture2D(map, vUv); }'
                }));
                m.frustumCulled = false;
                const scene = new C.Scene(); scene.add(m);
                this.hud = { cv, tex, mesh: m, scene, cam: new C.PerspectiveCamera(), key: '' };
            }
            const hd = this.hud, key = w + 'x' + h + '|' + JSON.stringify(inv) + '|' + Atlas.version + '|' + Icons.ver;
            if (hd.key !== key) {
                hd.key = key;
                if (hd.cv.width !== w || hd.cv.height !== h) { hd.cv.width = w; hd.cv.height = h; hd.tex.dispose(); }
                this.paintHud(hd.cv.getContext('2d'), w, h, inv);
                hd.tex.needsUpdate = true;
            }
            r.render(hd.scene, hd.cam);
        },
        // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.
        paintHud(c, w, h, inv) {
            c.clearRect(0, 0, w, h);
            c.imageSmoothingEnabled = false;
            const u = Math.max(1, Math.floor(Math.min(w / 320, h / 240)));
            const bw = 182 * u, bx = Math.round((w - bw) / 2), by = h - 22 * u - 2 * u;
            const slots = new Map(inv.slots.map(sl => [sl[0], sl]));
            // hotbar
            for (let i = 0; i < 9; i++) {
                const x = bx + i * 20 * u + u, y = by + u;
                c.fillStyle = 'rgba(0,0,0,.45)'; c.fillRect(x, y, 20 * u, 20 * u);
                c.fillStyle = 'rgba(255,255,255,.14)'; c.fillRect(x, y, 20 * u, u); c.fillRect(x, y, u, 20 * u);
                const sl = slots.get(i);
                if (sl) this.paintStack(c, sl, x + 2 * u, y + 2 * u, u);
            }
            if (inv.full) {
                const sx = bx + num(inv.s, 0) * 20 * u;
                c.fillStyle = '#ffffff';
                c.fillRect(sx, by, 22 * u, u); c.fillRect(sx, by + 21 * u, 22 * u, u); c.fillRect(sx, by, u, 22 * u); c.fillRect(sx + 21 * u, by, u, 22 * u);
            }
            // experience
            if (inv.l != null) {
                const xy = by - 6 * u;
                c.fillStyle = 'rgba(0,0,0,.6)'; c.fillRect(bx, xy, bw, 5 * u);
                c.fillStyle = '#7efc20'; c.fillRect(bx + u, xy + u, Math.round((bw - 2 * u) * clamp(num(inv.x, 0), 0, 1)), 3 * u);
                if (inv.l > 0) {
                    c.font = (8 * u) + 'px "Miniblox-Regular", monospace'; c.textAlign = 'center'; c.textBaseline = 'alphabetic';
                    const tx = w / 2, ty = xy - u;
                    c.fillStyle = '#000'; for (const [ox, oy] of [[u, 0], [-u, 0], [0, u], [0, -u]]) c.fillText(String(inv.l), tx + ox, ty + oy);
                    c.fillStyle = '#80ff20'; c.fillText(String(inv.l), tx, ty);
                }
            }
            // health (left) and food (right), 10 icons each
            const iy = by - 6 * u - 10 * u;
            if (inv.h != null) {
                const hp = clamp(num(inv.h, 20), 0, 40), mh = clamp(num(inv.mh, 20), 2, 40);
                for (let i = 0; i < Math.ceil(mh / 2) && i < 20; i++) {
                    const row = Math.floor(i / 10), x = bx + (i % 10) * 8 * u, y = iy - row * 10 * u, v = hp - i * 2;
                    this.pix(c, 'heart', x, y, u, v >= 2 ? 2 : v >= 1 ? 1 : 0);
                }
            }
            if (inv.f != null) {
                const food = clamp(num(inv.f, 20), 0, 20);
                for (let i = 0; i < 10; i++) {
                    const x = bx + bw - 9 * u - i * 8 * u, v = food - i * 2;
                    this.pix(c, 'food', x, iy, u, v >= 2 ? 2 : v >= 1 ? 1 : 0);
                }
            }
        },
        pix(c, name, x, y, u, fill) {   // fill: 0 empty, 1 half, 2 full
            const P = HUD_PIX[name];
            for (let j = 0; j < 9; j++) for (let i = 0; i < 9; i++) {
                const ch = P[j][i]; if (ch === '.') continue;
                let col = HUD_COL[ch];
                if (ch !== 'k' && (fill === 0 || (fill === 1 && i > 4))) col = 'rgba(20,10,10,.75)';
                c.fillStyle = col; c.fillRect(x + i * u, y + j * u, u, u);
            }
        },
        paintStack(c, sl, x, y, u) {
            const [, tex, cnt, dmg, max] = sl;
            Icons.draw(c, tex || '', x, y, 16 * u);
            c.setTransform(1, 0, 0, 1, 0, 0);
            if (max > 0 && dmg > 0) {
                const f = clamp(1 - dmg / max, 0, 1);
                c.fillStyle = '#000'; c.fillRect(x + 2 * u, y + 13 * u, 13 * u, 2 * u);
                c.fillStyle = durColor(f); c.fillRect(x + 2 * u, y + 13 * u, Math.max(u, Math.round(13 * u * f)), u);
            }
            if (cnt > 1) {
                c.font = (8 * u) + 'px "Miniblox-Regular", monospace'; c.textAlign = 'right'; c.textBaseline = 'alphabetic';
                c.fillStyle = '#3f3f3f'; c.fillText(String(cnt), x + 17 * u + u, y + 16 * u + u);
                c.fillStyle = '#ffffff'; c.fillText(String(cnt), x + 17 * u, y + 16 * u);
            }
        },

        // panels
        tick() {
            const V = Viewer, el = UI.viewer.el;
            if (!el || !V.R) return;
            // inventory / player panel follows the playhead (records are shared objects, so a reference check is enough)
            if (this.invId != null) {
                const E = V.R.ents.get(this.invId), inv = invAt(E, V.t);
                if (!this.invEl || !this.invEl.isConnected || inv !== this.invRef || this.invShown !== this.invId || this.invKv !== V.kfVer || this.invAv !== Atlas.version) {
                    this.invRef = inv; this.invShown = this.invId; this.invKv = V.kfVer; this.invAv = Atlas.version;
                    this.renderInv(E, inv);
                }
            } else if (this.invEl) { this.invEl.remove(); this.invEl = null; this.invShown = null; }
            // build hotbar
            if (this.build) {
                const hb = this.hotbar(), key = hb.join(',') + '|' + this.slot + '|' + Atlas.version;
                if (!this.barEl || !this.barEl.isConnected || this.barKey !== key) {
                    this.barKey = key;
                    const html = hb.map((id, i) => this.slotHtml(Blocks.icon(id), 0, 0, 0, id ? Blocks.label(id) : 'Empty', i === this.slot, '', id ? Blocks.label(id) : '')).join('');
                    if (!this.barEl || !this.barEl.isConnected) { this.barEl = document.createElement('div'); this.barEl.className = 'fb-bar'; el.appendChild(this.barEl); }
                    this.barEl.innerHTML = html;
                }
            } else if (this.barEl) { this.barEl.remove(); this.barEl = null; }
        },
        slotHtml(tex, cnt, dmg, max, tip, on, cls, txt) {
            const u = tex ? Icons.url(tex, 32) : '';
            const f = max > 0 && dmg > 0 ? clamp(1 - dmg / max, 0, 1) : -1;
            return `<div class="fb-slot ${on ? 'on' : ''} ${cls || ''}" title="${esc(tip || '')}">${u ? `<img src="${u}" alt="">` : txt ? `<span class="tx">${esc(String(txt).slice(0, 14))}</span>` : ''}${cnt > 1 ? `<b>${cnt}</b>` : ''}${f >= 0 ? `<span class="du"><i style="width:${Math.max(8, Math.round(f * 100))}%;background:${durColor(f)}"></i></span>` : ''}</div>`;
        },
        stackHtml(sl, on) {
            if (!sl) return this.slotHtml(null, 0, 0, 0, '', on);
            const [, tex, cnt, dmg, max, name, ench] = sl;
            const label = name || nice(String(tex || '').replace(/^#/, ''));
            const tip = label + (cnt > 1 ? ' × ' + cnt : '') + (max > 0 ? '\nDurability ' + Math.max(0, max - dmg) + ' / ' + max : '') + (ench ? '\nEnchanted' : '');
            return this.slotHtml(tex, cnt, dmg, max, tip, on, ench ? 'ench' : '', label);
        },
        renderInv(E, inv) {
            const id = this.invId, el = UI.viewer.el;
            let panel = this.invEl && this.invEl.isConnected ? this.invEl : null;
            if (!E) { this.invId = null; if (panel) panel.remove(); this.invEl = null; return; }
            const name = this.nameOf(id, E.info.name || '#' + id), pe = this.pe(id) || {};
            const slots = new Map((inv ? inv.slots : []).map(sl => [sl[0], sl]));
            let body = '';
            if (!inv) body += `<div class="mb-note" style="margin-bottom:8px">There's no inventory for ${esc(name)} in this replay.</div>`;
            else {
                const st = [];
                if (inv.h != null) st.push('Health ' + (Math.round(inv.h * 2) / 2) + ' / ' + (inv.mh || 20));
                if (inv.f != null) st.push('Food ' + inv.f + ' / 20');
                if (inv.l != null) st.push('Level ' + inv.l);
                if (st.length) body += `<div class="fb-stat">${st.map(x => `<span>${esc(x)}</span>`).join('')}</div>`;
                body += `<span class="mb-label">Armor and off hand</span><div class="fb-grid">${[100, 101, 102, 103].map(i => this.stackHtml(slots.get(i))).join('')}<div></div><div></div><div></div><div></div>${this.stackHtml(slots.get(200))}</div><div class="fb-split"></div>`;
                if (inv.full) {
                    body += `<span class="mb-label">Inventory</span><div class="fb-grid">${Array.from({ length: 27 }, (_, i) => this.stackHtml(slots.get(9 + i))).join('')}</div><div class="fb-split"></div>`;
                    body += `<span class="mb-label">Hotbar</span><div class="fb-grid">${Array.from({ length: 9 }, (_, i) => this.stackHtml(slots.get(i), i === inv.s)).join('')}</div>`;
                } else {
                    const held = [...slots.values()].find(sl => sl[0] < 100);
                    body += `<span class="mb-label">In hand</span><div class="fb-grid">${this.stackHtml(held, true)}</div>
                        <div class="mb-note" style="margin-top:8px">Miniblox only shows what other players hold and wear.</div>`;
                }
            }
            body += `<div class="fb-split"></div><span class="mb-label">Edit this player</span>
                <div class="mb-row"><span class="l w">Show</span>${tog(`data-live="fb.p.hide" data-id="${id}"`, !pe.hide)}</div>
                <div class="mb-row"><span class="l w">Name tag</span>${tog(`data-live="fb.p.tag" data-id="${id}"`, pe.tag !== false)}</div>
                <div class="mb-row"><span class="l">Name</span><input class="mb-in" data-field="fb.p.name" data-id="${id}" value="${esc(pe.name || '')}" placeholder="${esc(E.info.name || '')}"></div>
                <div class="mb-btns"><button class="mb-btn" data-act="fb-follow" data-id="${id}">${ico('user', 'm')}Spectate</button><button class="mb-btn" data-act="fb-pov" data-id="${id}">${ico('film', 'm')}Film their view</button></div>`;
            const html = `<div class="mb-dhead mb-h">${ico('bag')}<span>${esc(name)}</span><span class="mb-sp"></span><button class="mb-btn sq" data-act="fb-inv-close" title="Close">${ico('close')}</button></div><div class="fb-body mb-scroll">${body}</div>`;
            const active = document.activeElement;
            if (panel && active && panel.contains(active) && active.tagName === 'INPUT' && active.type !== 'checkbox') { this.invRef = undefined; return; }   // don't rebuild under the cursor
            if (!panel) { panel = this.invEl = document.createElement('div'); panel.className = 'mb-panel fb-inv'; el.appendChild(panel); }
            const sc = panel.querySelector('.fb-body'), top = sc ? sc.scrollTop : 0;
            panel.innerHTML = html;
            const ns = panel.querySelector('.fb-body'); if (ns) ns.scrollTop = top;
        },
        editTab() {
            const V = Viewer, n = Edits.count();
            let html = `<div class="mb-sec"><span class="mb-label">Walk around</span>
                <div class="mb-note">Starts where the camera is. Same controls as the game, and Space twice flies.</div>
                <div class="mb-btns"><button class="mb-btn ${V.mode === 'walk' ? '' : 'go'}" data-act="fb-walk">${ico('walk', 'm')}${V.mode === 'walk' ? 'Stop walking' : 'Walk here'} <span class="mb-key sm">G</span></button></div></div>
              <div class="mb-sec"><span class="mb-label">Blocks</span>
                <div class="mb-row"><span class="l w">Build mode <span class="mb-key sm">B</span></span>${tog('data-live="fb.build"', this.build)}</div>
                <div class="mb-row"><span class="l">Changes last</span><select class="mb-in" data-live="fb.from" style="flex:1;min-width:0"><option value="all"${S.fbEditFrom !== 'now' ? ' selected' : ''}>The whole replay</option><option value="now"${S.fbEditFrom === 'now' ? ' selected' : ''}>From the playhead on</option></select></div>
                <div class="mb-note" style="margin:6px 0">Break, place and pick blocks like in creative.</div>`;
            if (!Blocks.reg) html += `<div class="mb-note">Loading blocks</div>`;
            else {
                const hb = this.hotbar();
                html += `<span class="mb-label">Hotbar</span><div class="fb-grid">${hb.map((id, i) => `<div data-act="fb-slot" data-i="${i}">${this.slotHtml(Blocks.icon(id), 0, 0, 0, id ? Blocks.label(id) : 'Empty slot', i === this.slot, 'pick', id ? Blocks.label(id) : '')}</div>`).join('')}</div>
                    <span class="mb-label" style="margin-top:8px">Blocks in this replay</span><div class="fb-pal">${this.paletteIds().map(id => `<div data-act="fb-pal" data-id="${id}">${this.slotHtml(Blocks.icon(id), 0, 0, 0, Blocks.label(id), false, 'pick', Blocks.label(id))}</div>`).join('')}</div>`;
            }
            html += `<div class="mb-note" style="margin-top:8px">${n ? n + ' block change' + (n > 1 ? 's' : '') + '' : 'No block changes'}</div>
                <div class="mb-btns"><button class="mb-btn bad" data-act="fb-clear-edits" ${n ? '' : 'disabled'}>${ico('trash', 'm')}Undo all block changes</button></div></div>
              <div class="mb-sec"><span class="mb-label">First person</span>
                <div class="mb-row"><span class="l w">Hand, hotbar and health</span>${tog('data-live="fb.hud"', S.fbHud !== false)}</div>
                <div class="mb-row"><span class="l">Smooth look</span>${rng('data-live="fb.smooth"', 0, 0.9, 0.05, +S.fbSmooth || 0)}<span class="v">${(+S.fbSmooth || 0)}</span></div>
                <div class="mb-note" style="margin-top:6px">To film someone's view, pick them as the camera when you export.</div></div>`;
            return html;
        },
        paletteIds() {
            if (this.palette) return this.palette;
            const R = Viewer.R, count = new Map();
            for (const l of R.chunkSnaps.values()) for (const c of l[0].cells) for (const id of c.p || []) if (id) count.set(id, (count.get(id) || 0) + 1);
            const out = [...count.entries()].filter(([id]) => !Blocks.isFluid(id) && Blocks.name(id) && Blocks.name(id) !== 'air').sort((a, b) => b[1] - a[1]).map(x => x[0]);
            const seen = new Set(), res = [];
            for (const id of out) { const n = Blocks.name(id); if (seen.has(n)) continue; seen.add(n); res.push(id); if (res.length >= 96) break; }
            return (this.palette = res);
        },
        onAct(a, b, e) {
            const V = Viewer, id = b.dataset.id != null ? +b.dataset.id : null;
            switch (a) {
                case 'fb-inv': this.invId = this.invId === id ? null : id; this.invKey = ''; break;
                case 'fb-inv-close': this.invId = null; break;
                case 'fb-follow': V.setMode('follow', id); break;
                case 'fb-pov': V.setMode('follow', id); V.third = false; UI.viewer.refresh(); UI.viewer.openExport(); break;
                case 'fb-walk': this.toggleWalk(); break;
                case 'fb-slot': this.slot = +b.dataset.i; this.barKey = ''; UI.viewer.refresh(); break;
                case 'fb-pal': this.setSlotBlock(id); break;
                case 'fb-clear-edits': if (confirm('Undo every block change in this replay?')) V.edit(kf => { kf.edits = []; }); break;
            }
        },
        onField(f, val, el) {
            const id = el.dataset.id != null ? +el.dataset.id : null;
            if (f === 'build') { this.build = !!val; this.barKey = ''; return; }
            if (f === 'from') { S.fbEditFrom = val === 'now' ? 'now' : 'all'; saveSettings(); return; }
            if (f === 'hud') { S.fbHud = !!val; saveSettings(); Viewer.idle = 0; return; }
            if (f === 'smooth') { S.fbSmooth = Number(val) || 0; saveSettings(); return; }
            if (f === 'p.hide') { this.setPlayer(id, 'hide', !val); return; }
            if (f === 'p.tag') { this.setPlayer(id, 'tag', val ? undefined : false); return; }
            if (f === 'p.name') { this.setPlayer(id, 'name', String(val || '').trim().slice(0, 32) || undefined); return; }
        }
    };

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    // init
    window.__MBREPLAY__ = {
        version: VERSION,
        status() {
            const g = Bridge.find();
            return {
                version: VERSION, gameFound: !!g, inWorld: Bridge.inWorld(),
                clip: ClipRec.active ? { seconds: Math.round(ClipRec.t() / 1000), chunks: ClipRec.chunks.size, entities: ClipRec.ents.size, snaps: ClipRec.snaps | 0, msPerTick: ClipRec.ticks ? +(ClipRec.tickMs / ClipRec.ticks).toFixed(3) : 0 } : false,
                recording: Recorder.active ? { id: Recorder.id, seconds: Math.round(Recorder.t() / 1000), chunks: Recorder.chunks.size, entities: Recorder.ents.size, blockHook: Recorder.hookInstalled, savedBytes: Recorder.meta && Recorder.meta.bytes, segments: Recorder.segIndex } : false,
                viewer: Viewer.open ? { id: Viewer.R && Viewer.R.id, t: Math.round(Viewer.t), mode: Viewer.mode, fps: Viewer.fps, world: WorldView.stats(), meshJobs: Mesher.jobs, meshWait: Mesher.waitMs, meshRequeued: Mesher.requeued, edits: Edits.count(), meshUploads: WorldView.meshUploads, mesherErrors: Mesher.errors, actors: Actors.items.size, keyframes: Viewer.kf.cam.length } : false,
                settings: Object.assign({}, S)
            };
        },
        record() { return Recorder.active ? Recorder.stop('', true) : Recorder.start(); },
        pause() { return Recorder.paused ? Recorder.resume() : Recorder.pause(); },
        clip: () => ClipRec.saveClip(),
        library() { UI.library.show(); },
        list: () => DB.allMeta(),
        open: id => Viewer.openReplay(id),
        _: { Recorder, ClipRec, Packs, Viewer, WorldView, Actors, Mesher, Tracks, Atlas, DB, Bridge, Three, UI, Exporter, Post, loadReplay, Flash, Walk, Edits, Voxels, Blocks, Icons, FxRec, Particles }
    };
    // false while YetiClient has Replay switched off
    function enabled() { const Y = window.__YETI__; return !Y || !Y.mods.get('replay') || Y.mods.isOn('replay'); }
    (function registerWithYeti() {
        const Y = window.__YETI__;
        if (!Y) return;
        const kb = (k, label) => ({ label, get: () => S[k], set: v => { S[k] = v || ''; saveSettings(); } });
        const controls = (into, ui) => {
            const st = Y.h('<div class="yt-row"><div class="yt-l"><b></b><small></small></div></div>');
            const row = ui.buttonsRow('', '', [
                { label: 'Start', icon: 'rec', iconColor: '#ff6b6b', onClick: () => { Recorder.start().then(paint); } },
                { label: 'Pause', icon: 'pause', onClick: () => { if (Recorder.paused) Recorder.resume(); else Recorder.pause(); paint(); } },
                { label: 'Stop and save', icon: 'stop', onClick: () => { Recorder.stop('', true); paint(); } },
                { label: 'Save clip', icon: 'clip', onClick: () => ClipRec.saveClip() },
                { label: 'Replays', icon: 'film', onClick: () => { Y.menu.close(); UI.library.show(); } }
            ]);
            const [bStart, bPause, bStop, bClip] = row.querySelectorAll('button');
            function paint() {
                const rec = Recorder.active, w = Bridge.inWorld();
                st.querySelector('b').textContent = rec ? (Recorder.paused ? 'Paused at ' : 'Recording ') + fmtTime(Recorder.t()) : 'Not recording';
                st.querySelector('small').textContent = rec ? Recorder.chunks.size + ' chunks, ' + fmtBytes(Recorder.meta ? Recorder.meta.bytes : 0)
                    : (w ? '' : 'Join a world to record.');
                bStart.disabled = rec || !w; bPause.disabled = !rec; bStop.disabled = !rec;
                bPause.querySelector('span').textContent = Recorder.paused ? 'Resume' : 'Pause';
                bClip.disabled = !ClipRec.active;
                bClip.querySelector('span').textContent = 'Save last ' + clamp(+S.clipSeconds || 30, 5, 600) + 's';
            }
            into.appendChild(st); into.appendChild(row);
            const tm = setInterval(() => { if (!st.isConnected) { clearInterval(tm); return; } paint(); }, 500);
            paint();
        };
        const settingRows = (into, ui) => {
            const set = (k, v) => { S[k] = v; saveSettings(); };
            into.appendChild(ui.toggleRow({ label: 'Auto-record every world', desc: 'Starts a few seconds after you join.', get: () => S.autoRecord, set: v => set('autoRecord', v) }));
            into.appendChild(ui.toggleRow({ label: 'Clips', desc: 'Lets you save what just happened. Turn it off if it lags.', get: () => S.clipOn, set: v => { set('clipOn', v); Heartbeat.clip(); } }));
            into.appendChild(ui.rangeRow({ label: 'Clip length', min: 10, max: 300, step: 5, get: () => S.clipSeconds, set: v => set('clipSeconds', v), fmt: v => v + 's' }));
            into.appendChild(ui.rangeRow({ label: 'Stop recording after', min: 0, max: 240, step: 5, get: () => S.maxMinutes, set: v => set('maxMinutes', v), fmt: v => v ? v + ' min' : 'Never' }));
        };
        const page = el => {
            const a = Y.ui.section('');
            controls(a.rows, Y.ui); el.appendChild(a);
            const b = Y.ui.section('Settings'); settingRows(b.rows, Y.ui); el.appendChild(b);
            const c = Y.ui.section('Keys');
            for (const [k, l, act] of [['recordKey', 'Start / stop recording', 'record'], ['pauseKey', 'Pause / resume', 'pause'], ['clipKey', 'Save clip', 'clip'], ['libraryKey', 'Open replays', 'library']])
                c.rows.appendChild(Y.ui.keyRow({ label: l, full: 'replay.' + act, get: () => S[k], set: v => { S[k] = v || ''; saveSettings(); } }));
            el.appendChild(c);
        };
        Y.define({
            id: 'replay', name: 'Replay', icon: 'film', cat: 'utility', page: 'replay', desc: 'Records your games so you can film them later.', defaultOn: true,
            keys: { record: kb('recordKey', 'Start / stop recording'), pause: kb('pauseKey', 'Pause / resume recording'), clip: kb('clipKey', 'Save clip'), library: kb('libraryKey', 'Open replays') },
            extraRows: (into, ui) => { controls(into, ui); settingRows(into, ui); },
            disable() { if (Recorder.active) Recorder.stop('', true); if (ClipRec.active) ClipRec.stop(); }
        });
        Y.menu.addPage({ id: 'replay', label: 'Replay', icon: 'film', color: '#ff8a7a', group: 'mods', order: 5, render: page });
        Y.tabs.add({ id: 'replay', label: 'Replay', icon: 'film', color: '#ff8a7a', render: page });
        Y.recording = () => !!Recorder.active;
        Y.nav.add({ id: 'replays', label: 'Replays', icon: 'film', order: 9, own: true, show: () => Y.mods.isOn('replay'), onClick: () => UI.library.show() });
    })();
    Input.install();
    const boot = () => { UI.ensure(); recover(); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true }); else boot();
    setInterval(() => { try { Heartbeat.tick(); } catch (e) { WARN('heartbeat', e); } }, 1000);
    document.addEventListener('visibilitychange', () => { if (document.hidden && Recorder.active) Recorder.flush(false); });
    window.addEventListener('pagehide', () => { if (Recorder.active) Recorder.stop('page closed'); });
    LOG('v' + VERSION + ' ready, ' + S.recordKey + ' to record, ' + S.libraryKey + ' for replays');
})();
