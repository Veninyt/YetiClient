/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// YetiClient core: settings, mods, keybinds, menu, HUD and chat commands.
// The client and the single-mod extensions all ship it. Whichever loads first puts it on window.__YETI__ and the rest add their mods to that.
(function () {
    'use strict';
    const BUNDLE = (typeof YETI_BUNDLE === 'object' && YETI_BUNDLE) || { id: 'client', name: 'YetiClient' };
    if (window.__YETI__) { try { window.__YETI__.addBundle(BUNDLE); } catch (e) { /* older core */ } return; }

    // Signing in to Spotify comes back here, to a page without the game on it. Hand the answer to the tab that asked and close.
    if (location.pathname === '/robots.txt' && /[?&]state=yeti/.test(location.search)) {
        const q = new URLSearchParams(location.search), line = new BroadcastChannel('yeti-spotify');
        line.postMessage({ state: q.get('state'), code: q.get('code'), error: q.get('error') });
        history.replaceState(null, '', '/robots.txt');
        setTimeout(() => window.close(), 300);
        return;
    }

    const VERSION = '1.18.1', COPYRIGHT = 'Copyright (c) 2026 Venin. All rights reserved.', LICENCE = 'https://github.com/Veninyt/YetiClient/blob/main/LICENSE';
    const LOG = (...a) => console.log('%c[Yeti]', 'color:#7fd8d0;font-weight:bold', ...a);
    const WARN = (...a) => { trouble(a.map(x => x && x.message || String(x)).join(' ')); console.warn('[Yeti]', ...a); };
    // the last things that went wrong, for a bug report. They stay on this page until somebody sends one
    const troubles = [];
    function trouble(text) {
        text = String(text).replace(/\s+/g, ' ').slice(0, 160);
        const had = troubles.find(t => t.text === text); if (had) { had.n++; return; }
        troubles.push({ text, n: 1 }); if (troubles.length > 8) troubles.shift();
    }
    addEventListener('error', e => { if (/yeti\.js|YetiClient|^(chrome|moz|safari-web)-extension:/.test(e.filename || '')) trouble(`${e.message} (${e.lineno}:${e.colno})`); });
    const now = () => performance.now();
    const clamp = (v, a, b) => v < a ? a : v > b ? b : v;
    const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
    const CSS_OK = (p, v) => { try { return window.CSS.supports(p, v); } catch (e) { return false; } };
    // Miniblox writes colours as \red\, \bold\, \reset\ and so on. People also write \bold\red\ or \red=gold\
    const DARK = { gold: '#ffaa00', dark_red: '#aa0000', dark_green: '#00aa00', dark_blue: '#0000aa', dark_aqua: '#00aaaa', dark_purple: '#aa00aa', dark_gray: '#555555', light_purple: '#ff55ff' };
    const isStyle = t => t === t.toLowerCase() && (/^(|bold|italic|underline|glow|shiny|reset|[biu])$/.test(t) || t.split('=').every(c => DARK[c] || CSS_OK('color', c)));
    // the text when every piece between two backslashes is a style, null when there's more to it
    const allStyles = s => { const p = s.split('\\'); return p.length > 2 && p.slice(1, -1).every(isStyle) ? p[0] + p[p.length - 1] : null; };
    function strip(s) {
        s = String(s == null ? '' : s).replace(/§./g, ''); const t = s.replace(/\\[^\\]*\\/g, '');
        return (t.includes('\\') && allStyles(s) || t).trim();
    }
    function fmt(s, plain) {
        let out = '', col = '', bold = false, it = false, un = false;
        for (const [i, part] of String(s == null ? '' : s).split(/\\([a-z0-9_#=+]+)\\/i).entries()) {
            if (i % 2) {
                const k = part.toLowerCase().split('=')[0];
                if (k === 'reset') { col = ''; bold = it = un = false; } else if (k === 'bold' || k === 'b') bold = true; else if (k === 'italic' || k === 'i') it = true; else if (k === 'underline' || k === 'u') un = true;
                else if (DARK[k] || CSS_OK('color', k)) col = DARK[k] || k;
                continue;
            }
            if (!part) continue;
            const st = (col && !plain ? `color:${col};` : '') + (bold ? 'font-weight:700;' : '') + (it ? 'font-style:italic;' : '') + (un ? 'text-decoration:underline;' : '');
            out += st ? `<span style="${st}">${esc(part)}</span>` : esc(part);
        }
        return out;
    }
    const h = html => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
    const num = (v, d) => (typeof v === 'number' && isFinite(v)) ? v : d;

    // store
    const SKEY = 'yeti.v1';
    const Store = {
        d: null, timer: 0, last: '',
        load() {
            if (this.d) return this.d;
            try { this.last = localStorage.getItem(SKEY) || ''; this.d = JSON.parse(this.last || '{}') || {}; } catch (e) { this.d = {}; }
            for (const k of ['on', 'opt', 'keys', 'hud', 'data']) if (!this.d[k] || typeof this.d[k] !== 'object') this.d[k] = {};
            return this.d;
        },
        // Miniblox is open in another tab too and that one saved something. Whatever wasn't changed here comes from there
        join(saved) {
            let was, now; try { was = JSON.parse(this.last); now = JSON.parse(saved); } catch (e) { return; }
            for (const k of ['on', 'opt', 'keys', 'hud', 'data']) {
                const a = was[k] || {}, b = now[k] || {}, mine = this.d[k];
                for (const x of new Set([...Object.keys(a), ...Object.keys(b)])) {
                    if (JSON.stringify(mine[x]) !== JSON.stringify(a[x])) continue;
                    if (b[x] === undefined) delete mine[x]; else if (JSON.stringify(b[x]) !== JSON.stringify(a[x])) mine[x] = b[x];
                }
            }
        },
        save(soon) {
            clearTimeout(this.timer);
            const w = () => {
                try {
                    const saved = localStorage.getItem(SKEY);
                    if (saved && this.last && saved !== this.last) this.join(saved);
                    const s = JSON.stringify(this.d); localStorage.setItem(SKEY, s); this.last = s;
                } catch (e) { WARN('save failed', e); }
            };
            if (soon === false) w(); else this.timer = setTimeout(w, 250);
        }
    };
    Store.load();

    // bridge
    const Bridge = {
        game: null, next: 0,
        find() {
            if (this.game && this.game.gameScene !== undefined) return this.game;
            if (now() < this.next) return null;
            this.next = now() + 1200;
            const root = document.getElementById('react'); if (!root) return null;
            const key = Object.keys(root).find(k => k.startsWith('__reactContainer')); if (!key) return null;
            let found = null, visited = 0; const seen = new WeakSet();
            (function walk(f, d) {
                if (!f || found || d > 90 || visited > 30000) return; visited++;
                for (const s of [f.memoizedProps, f.memoizedState, f.stateNode]) {
                    if (!s || typeof s !== 'object' || seen.has(s)) continue; seen.add(s);
                    let g; try { g = s.game; } catch (e) { continue; }
                    if (g && typeof g === 'object' && 'world' in g && 'player' in g && 'gameScene' in g) { found = g; return; }
                }
                walk(f.child, d + 1); walk(f.sibling, d);
            })(root[key], 0);
            return (this.game = found);
        },
        inWorld() {
            const g = this.find(); if (!g) return false;
            try {
                if (typeof g.inGame === 'function' && !g.inGame()) return false;   // the old world object stays around after leaving
                const w = g.world, p = g.player;
                return !!(w && p && p.pos && w.chunkProvider && typeof w.chunkProvider.loadedChunks === 'function' && w.entities && g.serverInfo && (g.serverInfo.serverId || g.serverInfo.serverName));
            } catch (e) { return false; }
        },
        typing() {
            try { if (this.game && this.game.chat && this.game.chat.showInput) return true; } catch (e) {}
            const a = document.activeElement;
            return !!(a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable));
        },
        // in a world, mouse captured, nothing typed into, the moment gameplay keys should act
        playing() { return this.inWorld() && !this.typing() && !!document.pointerLockElement && !Menu.isOpen(); }
    };

    // game modules
    const _imports = new Map();
    function importModule(url) {
        const abs = new URL(url, location.origin).href;
        if (_imports.has(abs)) return _imports.get(abs);
        const p = import(abs);
        _imports.set(abs, p); p.catch(() => _imports.delete(abs));
        return p;
    }
    // What a game file exports. Leaves out the few things from its page library that claim to have whatever you ask
    // them for, "then" included: awaiting one of those never ends.
    function exportsOf(ns) {
        return Object.values(ns).filter(v => { try { return v != null && v.yetiAsks === undefined; } catch (e) { return false; } });
    }
    const Assets = {
        idxText: null,
        url(re) {
            try { for (const e of performance.getEntriesByType('resource')) { const m = e.name.match(re); if (m) return '/assets/' + m[1]; } } catch (e) {}
            for (const el of document.querySelectorAll('script[src],link[href]')) { const m = String(el.src || el.href || '').match(re); if (m) return '/assets/' + m[1]; }
            return null;
        },
        indexUrl() { return this.url(/\/assets\/(index-[\w-]+\.js)/); },
        /** the game's main script URL, once it is on the page. An installed extension starts before the game's
         *  scripts exist, so everything that needs the game waits here instead of failing once and giving up. */
        indexReady() {
            const u = this.indexUrl(); if (u) return Promise.resolve(u);
            if (this._idxWait) return this._idxWait;
            return (this._idxWait = new Promise(res => {
                const t0 = Date.now();
                const check = () => {
                    const v = this.indexUrl();
                    if (v) { this._idxWait = null; res(v); return; }
                    if (Date.now() - t0 > 180000) { this._idxWait = null; res(null); return; }
                    setTimeout(check, 200);
                };
                check();
            }));
        },
        async src() {
            if (this.idxText) return this.idxText;
            if (this._srcP) return this._srcP;
            this._srcP = (async () => {
                const u = await this.indexReady();
                let t = '';
                if (u) try { t = await (await fetch(u)).text(); } catch (e) { WARN('bundle fetch', e); }
                if (t) this.idxText = t;   // never cache an empty answer
                this._srcP = null;
                return t;
            })();
            return this._srcP;
        },
        async chunkUrl(name) {
            const re = new RegExp('(?:assets/|\\./)(' + name + '-[\\w-]+\\.js)');
            let u = this.url(re);
            if (!u) { const m = (await this.src()).match(re); if (m) u = '/assets/' + m[1]; }
            return u;
        },
        // Something the game exports, found by what it looks like. Its files get new names in updates, so names don't help.
        // Only looks in the main script and what that loads itself, those are running already.
        async part(test) {
            const main = await this.indexReady(); if (!main) return null;
            const urls = [...(await this.src()).slice(0, 60000).matchAll(/(?:from|import)\s*["'`]\.\/([\w.-]+\.js)["'`]/g)].map(m => '/assets/' + m[1]).filter(u => !/\/(three|gamedata|rolldown|preload)/.test(u));
            for (const u of new Set([...urls, main])) {
                let ns; try { ns = await importModule(u); } catch (e) { continue; }
                for (const v of exportsOf(ns)) { try { if (v && test(v)) return v; } catch (e) {} }
            }
            return null;
        }
    };
    let _settings = null, _settingsP = null, _threeP = null;
    let _skins = null;
    const Game = {
        // Miniblox's skin and cape textures: .skins[id].atlasMat.map, .capes[id]. Null until the game has started.
        async findSkins() {
            const ns = await importModule(await Assets.indexReady());
            for (const v of exportsOf(ns)) { try { if (v && v.skinManager && v.skinManager.skins) { _skins = v.skinManager; return; } } catch (e) {} }
        },
        // the game's static settings class: every option has .value / .onChange / .reset
        settingsReady() {
            if (_settingsP) return _settingsP;
            _settingsP = (async () => {
                for (let i = 0; i < 60 && !_settings; i++) {
                    try { _settings = await Assets.part(v => v.showHitboxes && typeof v.showHitboxes === 'object' && 'value' in v.showHitboxes); } catch (e) { /* not loaded yet */ }
                    if (!_settings) await new Promise(r => setTimeout(r, 2111));
                }
                return _settings;
            })();
            return _settingsP;
        },
        three() {
            if (_threeP) return _threeP;
            _threeP = (async () => {
                let url = null;
                for (let i = 0; i < 90 && !url; i++) { url = await Assets.chunkUrl('three'); if (!url) await new Promise(r => setTimeout(r, 2000)); }
                if (!url) throw new Error('three.js chunk not found');
                const ns = await importModule(url), C = {};
                const flags = { Mesh: 'isMesh', Group: 'isGroup', Object3D: 'isObject3D', BufferGeometry: 'isBufferGeometry', BufferAttribute: 'isBufferAttribute',
                    LineSegments: 'isLineSegments', LineBasicMaterial: 'isLineBasicMaterial', MeshBasicMaterial: 'isMeshBasicMaterial', Sprite: 'isSprite',
                    SpriteMaterial: 'isSpriteMaterial', CanvasTexture: 'isCanvasTexture', Texture: 'isTexture', ShaderMaterial: 'isShaderMaterial', Color: 'isColor' };
                const res = {}; for (const k in flags) res[k] = new RegExp('this\\.' + flags[k] + '\\s*=\\s*(!0|true)\\b');
                for (const v of Object.values(ns)) {
                    if (typeof v !== 'function') continue;
                    let s; try { s = Function.prototype.toString.call(v); } catch (e) { continue; }
                    for (const k in res) if (!C[k] && res[k].test(s)) C[k] = v;
                }
                if (C.Object3D) { const o = new C.Object3D(); C.Vector3 = o.position.constructor; C.Matrix4 = o.matrix.constructor; C.Quaternion = o.quaternion.constructor; }
                return C;
            })();
            _threeP.catch(() => { _threeP = null; });
            return _threeP;
        }
    };

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    // item icons
    // The game's own icon pipeline, the same one every inventory slot uses (<GuiItemStack>):
    //   describe(stack) -> { kind: 'canvas' | 'image' | 'atlas', backgroundImage, backgroundSize, backgroundPosition }
    //   draw(ctx, 0, 0, stack, size, false) paints 3D blocks for the 'canvas' kind.
    // Icons follow the active texture pack. html() returns a ready <span> (cached), or '' until the pipeline is found.
    const Items = {
        state: 'idle', describe: null, draw: null, ItemStack: null, cache: new Map(), tried: 0, redone: 0,
        importMap(src) {
            const m = src && src.match(/import\{([^}]*)\}from"\.\/index-[\w-]+\.js"/), map = {};
            if (m) for (const part of m[1].split(',')) { const [exp, , loc] = part.trim().split(/\s+/); if (exp) map[loc || exp] = exp; }
            return map;
        },
        async load() {
            if (this.state === 'loading' || this.state === 'ready') return;
            if (this.state === 'failed' && now() - this.tried < 15374) return;
            this.state = 'loading'; this.tried = now();
            try {
                const iu = await Assets.indexReady(), gu = await Assets.chunkUrl('GuiItemStack');
                if (!gu || !iu) throw new Error('item chunk not found');
                const src = await (await fetch(new URL(gu, location.origin).href)).text();
                const map = this.importMap(src), pick = re => { const m = src.match(re); return m ? map[m[1]] : null; };
                const names = { ItemStack: pick(/new ([\w$]+)\([\w$]+\.item\)/), describe: pick(/\(\)=>([\w$]+)\([\w$]+\),\[[\w$]+,/), draw: pick(/([\w$]+)\([\w$]+,0,0,[\w$]+,[\w$]+,!1\)/) };
                const ns = await importModule(iu);
                for (const k in names) { const v = names[k] && ns[names[k]]; if (typeof v === 'function') this[k] = v; }
                if (!this.describe || !this.draw) throw new Error('icon renderer not found ' + JSON.stringify(names));
                this.registry = exportsOf(ns).find(v => { try { return typeof v === 'function' && typeof v.getItemByName === 'function' && v.nameToItem; } catch (e) { return false; } }) || null;
                // the game counts this up whenever its texture sheet changes, also when the first one has loaded
                this.packs = exportsOf(ns).find(v => { try { return v && typeof v === 'object' && typeof v.importResourcePack === 'function' && 'epoch' in v; } catch (e) { return false; } }) || null;
                this.epoch = this.packs ? this.packs.epoch : 0;
                this.state = 'ready';
                Events.emit('items');
            } catch (e) { this.state = 'failed'; WARN('item icons', e); }
        },
        key(st, px) {
            let sub = 0; try { if (st.getHasSubtypes && st.getHasSubtypes()) sub = st.itemDamage || 0; } catch (e) {}
            let pack = ''; try { pack = _settings && _settings.texturePack ? _settings.texturePack.value : ''; } catch (e) {}
            let glint = ''; try { glint = st.isItemEnchanted && st.isItemEnchanted() ? 'e' : ''; } catch (e) {}
            let own = ''; try { own = Object.hasOwn(st.item, 'getTextureName') ? st.getTextureName() : ''; } catch (e) {}   // looks different by name (editor.js)
            return st.item.name + ':' + sub + ':' + px + ':' + pack + glint + own;
        },
        check() {
            if (this.state !== 'ready' || !this.packs || this.packs.epoch === this.epoch) return;
            this.epoch = this.packs.epoch; this.cache.clear(); Events.emit('items');
        },
        // Blocks come from one small 3D renderer the whole game shares. Asked too early it hands out an empty picture, and the
        // game remembers that one. Then its drawings get thrown away and made again.
        empty(c, s) { const d = c.getImageData(0, 0, s, s).data; for (let i = 3; i < d.length; i += 4) if (d[i]) return false; return true; },
        redo() {
            if (this.redoing || this.redone >= 4) return;
            this.redoing = setTimeout(() => {
                this.redoing = 0; this.redone++; this.cache.clear();
                try { this.packs.invalidateCaches(); this.epoch = this.packs.epoch; } catch (e) { /* no texture packs here */ }
                Events.emit('items');
            }, 1500 * (this.redone + 1));
        },
        // CSS background for a stack's icon, or null
        style(st, px) {
            if (!st || !st.item) return null;
            if (this.state !== 'ready') { this.load(); return null; }
            const k = this.key(st, px);
            if (this.cache.has(k)) return this.cache.get(k);
            let T = null; try { T = this.describe(st); } catch (e) { T = null; }
            let css = null;
            if (T && T.kind === 'canvas') {
                const dpr = Math.max(1, window.devicePixelRatio || 1), s = Math.round(px * dpr * 2);
                const cv = document.createElement('canvas'); cv.width = s; cv.height = s;
                const c = cv.getContext('2d');
                if (c) { c.imageSmoothingEnabled = false; try { this.draw(c, 0, 0, st, s, false); if (this.empty(c, s)) { this.redo(); return null; } css = `background-image:url(${cv.toDataURL()});background-size:100% 100%`; } catch (e) { css = null; } }
            } else if (T && (T.kind === 'image' || T.kind === 'atlas') && T.backgroundImage) {
                css = `background-image:${T.backgroundImage};background-size:${T.kind === 'image' ? '100% 100%' : (T.backgroundSize || '100% 100%')}` + (T.kind === 'atlas' && T.backgroundPosition ? `;background-position:${T.backgroundPosition}` : '');
            }
            if (css) css = css.replace(/"/g, "'");
            if (this.cache.size > 400) this.cache.clear();
            this.cache.set(k, css);
            return css;
        },
        // same, by item name ('diamond_sword')
        named(name, px) {
            if (this.state !== 'ready') { this.load(); return ''; }
            try { const it = this.registry.getItemByName(name); return it ? this.html(new this.ItemStack(it), px) : ''; } catch (e) { return ''; }
        },
        // a texture that isn't an item, like fire. An animated one shows its first picture. It sits in the same big picture
        // as the flat items, 64 squares wide, so one of those tells where that picture is
        texture(name, px) {
            const f = window.spriteMap && window.spriteMap.get && window.spriteMap.get(name);
            if (this.state !== 'ready') { this.load(); return ''; }
            if (!f) return '';
            try {
                const T = this.describe(new this.ItemStack(this.registry.getItemByName('stick')));
                if (!T || T.kind !== 'atlas') return '';
                return `<span class="yt-ic" style="${`width:${px}px;height:${px}px;background-image:${T.backgroundImage};background-size:${T.backgroundSize};background-position:${f.x / 63 * 100}% ${f.y / 63 * 100}%`.replace(/"/g, "'")}"></span>`;
            } catch (e) { return ''; }
        },
        // an inline icon <span> for a stack (empty string until icons are available)
        html(st, px = 18, extra = '') {
            const css = this.style(st, px);
            return css ? `<span class="yt-ic" style="width:${px}px;height:${px}px;${css}${extra ? ';' + extra : ''}"></span>` : '';
        }
    };

    // events
    const listeners = {};
    const Events = {
        on(ev, fn) { (listeners[ev] || (listeners[ev] = [])).push(fn); return () => this.off(ev, fn); },
        off(ev, fn) { const l = listeners[ev]; if (l) { const i = l.indexOf(fn); if (i >= 0) l.splice(i, 1); } },
        emit(ev, a, b) { const l = listeners[ev]; if (!l) return; for (const fn of l.slice()) { try { fn(a, b); } catch (e) { WARN(ev + ' handler', e); } } }
    };

    // keys
    const MODS = ['ShiftLeft', 'ShiftRight', 'ControlLeft', 'ControlRight', 'AltLeft', 'AltRight', 'MetaLeft', 'MetaRight'];
    function keyId(e) {
        const code = e.code || '';
        const p = [];
        if (!MODS.includes(code)) { if (e.ctrlKey) p.push('Ctrl'); if (e.altKey) p.push('Alt'); if (e.shiftKey) p.push('Shift'); }
        p.push(code.replace(/^Key/, '').replace(/^Digit/, ''));
        return p.join('+');
    }
    const KEY_NAMES = { ShiftLeft: 'L Shift', ShiftRight: 'R Shift', ControlLeft: 'L Ctrl', ControlRight: 'R Ctrl', AltLeft: 'L Alt', AltRight: 'R Alt',
        MetaLeft: 'L Meta', MetaRight: 'R Meta', Space: 'Space', Escape: 'Esc', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']',
        Backslash: '\\', Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', ArrowUp: 'Up', ArrowDown: 'Down', ArrowLeft: 'Left', ArrowRight: 'Right',
        PageUp: 'Pg Up', PageDown: 'Pg Dn', CapsLock: 'Caps Lock', Mouse3: 'Middle Click', Mouse4: 'Mouse 4', Mouse5: 'Mouse 5' };
    const keyLabel = id => !id ? 'None' : String(id).split('+').map(p => KEY_NAMES[p] || p.replace(/^Numpad/, 'Num ')).join(' + ');

    // Miniblox's own controls (its Settings -> Controls), so a Yeti key that would also open the shop or the emote
    // wheel shows up red. Miniblox maps key codes to action names and keeps changes in localStorage "keybinds".
    const GAME_ACTIONS = { w: 'Move', a: 'Move', s: 'Move', d: 'Move', up: 'Move', down: 'Move', left: 'Move', right: 'Move', space: 'Jump', shift: 'Sprint',
        alt: 'Sneak', e: 'Inventory', q: 'Drop item', f: 'Swap offhand', p: 'Release the mouse', m: 'Messages', x: 'Zoom', b: 'Shop', v: 'Emotes', g: 'Guide',
        r: 'Recipes', u: 'Uses', n: 'Next game', enter: 'Chat', slash: 'Commands', tab: 'Player list', esc: 'Pause menu', f1: 'Hide HUD', f2: 'Screenshot',
        f3: 'Debug screen', f5: 'Camera view', f8: 'Cinematic camera', f9: 'Streamer mode', minimapZoomIn: 'Minimap zoom', minimapZoomOut: 'Minimap zoom',
        1: 'Hotbar', 2: 'Hotbar', 3: 'Hotbar', 4: 'Hotbar', 5: 'Hotbar', 6: 'Hotbar', 7: 'Hotbar', 8: 'Hotbar', 9: 'Hotbar' };
    const GAME_SPECIAL = { Enter: 'enter', Escape: 'esc', Space: 'space', ArrowLeft: 'left', ArrowUp: 'up', ArrowRight: 'right', ArrowDown: 'down', ShiftLeft: 'shift',
        ControlLeft: 'ctrl', AltLeft: 'alt', Tab: 'tab', Slash: 'slash', BracketLeft: 'minimapZoomOut', BracketRight: 'minimapZoomIn', KeyC: 'alt' };
    const gameDefault = code => GAME_SPECIAL[code] || (/^Key[A-Z]$/.test(code) ? code.slice(3).toLowerCase() : /^Digit\d$/.test(code) ? code.slice(5) : /^F\d{1,2}$/.test(code) ? code.toLowerCase() : null);
    const GameKeys = {
        _raw: undefined, _map: null,
        // key code -> Miniblox action, the way Miniblox builds it (saved binds, then defaults whose action is still free)
        map() {
            let raw = null; try { raw = localStorage.getItem('keybinds'); } catch (e) {}
            if (raw === this._raw && this._map) return this._map;
            this._raw = raw;
            let saved = null; try { saved = raw ? JSON.parse(raw) : null; } catch (e) { saved = null; }
            this._map = { get: code => {
                if (!saved) return gameDefault(code);
                if (code in saved) return saved[code];
                const d = gameDefault(code); return d && !Object.values(saved).includes(d) ? d : null;
            }, codes: action => {
                const out = [];
                const all = new Set([...Object.keys(GAME_SPECIAL), ...(saved ? Object.keys(saved) : [])]);
                for (let i = 0; i < 26; i++) all.add('Key' + String.fromCharCode(65 + i));
                for (const c of all) if (this._map.get(c) === action) out.push(c);
                return out;
            } };
            return this._map;
        },
        // the Miniblox action a Yeti key id would also trigger, or null
        clash(id) {
            const last = String(id || '').split('+').pop(); if (!last || /^Mouse/.test(last)) return null;
            const code = /^[A-Z]$/.test(last) ? 'Key' + last : /^\d$/.test(last) ? 'Digit' + last : last;
            const a = this.map().get(code);
            return a && GAME_ACTIONS[a] ? GAME_ACTIONS[a] : null;
        },
        // key codes Miniblox uses for an action (e.g. 'alt' = sneak -> KeyC, AltLeft)
        codes(action) { return this.map().codes(action); }
    };
    const Keys = {
        binding: null, first: [],   // first: for two keys at once, they get to look before everybody else
        all() {   // [{mod, act, def, full}]
            const out = [];
            for (const m of Mods.list()) for (const act in m.keys) out.push({ mod: m, act, def: m.keys[act], full: m.id + '.' + act });
            return out;
        },
        get(mod, act) {
            const d = mod.keys[act]; if (!d) return '';
            if (d.get) { try { return d.get() || ''; } catch (e) { return ''; } }
            const v = Store.d.keys[mod.id + '.' + act];
            return v === undefined ? (d.def || '') : v;
        },
        set(mod, act, v) {
            const d = mod.keys[act]; if (!d) return;
            if (d.set) { try { d.set(v || ''); } catch (e) { WARN('key set', e); } }
            else { Store.d.keys[mod.id + '.' + act] = v || ''; Store.save(); }
            Events.emit('keys');
        },
        conflicts(id, except) {
            if (!id) return [];
            const out = this.all().filter(k => k.full !== except && this.live(k.mod, k.def) && this.get(k.mod, k.act) === id).map(k => k.mod.name + ' (' + k.def.label + ')');
            const mine = except && this.all().find(k => k.full === except);
            if (!(mine && mine.def.shared)) { const g = GameKeys.clash(id); if (g) out.push('Miniblox (' + g + ')'); }
            return out;
        },
        // wakes: also works while the mod is off, to turn it on with
        live: (m, d) => !!(Mods.isOn(m) || m.always || d.wakes),
        // Shift is sprint and Alt is sneak in Miniblox, so a plain key still has to work while you hold them
        plain: id => id.replace(/\b(Shift|Alt)\+/g, ''),
        hit(e, bind) {
            const id = keyId(e);
            if (!bind || id === bind) return !!bind;
            return this.plain(id) === bind && !this.all().some(k => this.get(k.mod, k.act) === id);
        },
        dispatch(e, down, id) {
            if (this.run(e, down, id)) return true;
            const p = this.plain(id);
            return down && p !== id && this.run(e, down, p);
        },
        run(e, down, id) {
            for (const m of Mods.list()) {
                for (const act in m.keys) {
                    const d = m.keys[act];
                    if (!this.live(m, d)) continue;
                    if (d.get || d.set || !(d.down || d.up)) continue;   // mods that read their own keys
                    const b = this.get(m, act); if (!b) continue;
                    const match = down ? b === id : (b.split('+').pop() === id.split('+').pop());
                    if (!match) continue;
                    const ctx = d.ctx || 'play';
                    if (!down) { if (!d.up) continue; }   // letting go always counts, or a held key gets stuck
                    else if (ctx === 'play' && !Bridge.playing()) continue;
                    else if (ctx === 'world' && (!Bridge.inWorld() || Bridge.typing())) continue;
                    else if (ctx === 'any' && Bridge.typing()) continue;
                    if (down && e.repeat && !d.repeat) { e.preventDefault(); return true; }
                    try { (down ? d.down : d.up) && (down ? d.down(e) : d.up(e)); } catch (err) { WARN(m.id + '.' + act, err); }
                    if (down && !d.down) continue;
                    if (d.consume !== false && !(Bridge.typing() && !down)) { e.preventDefault(); e.stopImmediatePropagation(); }
                    return true;
                }
            }
            return false;
        },
        install() {
            const onKey = (e, down) => {
                if (this.binding) {
                    if (!down) return;
                    if (MODS.includes(e.code) && this.binding.waitMod !== e.code) { this.binding.waitMod = e.code; return; }
                    e.preventDefault(); e.stopImmediatePropagation();
                    const b = this.binding; this.binding = null;
                    b.done(['Escape', 'Backspace', 'Delete'].includes(e.code) ? '' : keyId(e));   // Esc takes the key off
                    return;
                }
                for (const f of this.first) if (f(e, down)) { e.preventDefault(); e.stopImmediatePropagation(); return; }
                this.dispatch(e, down, keyId(e));
            };
            window.addEventListener('keydown', e => onKey(e, true), true);
            window.addEventListener('keyup', e => {
                if (this.binding && this.binding.waitMod === e.code) {   // a lone modifier (e.g. Right Shift) as the bind
                    e.preventDefault(); e.stopImmediatePropagation();
                    const b = this.binding; this.binding = null; b.done(e.code); return;
                }
                onKey(e, false);
            }, true);
            const mouse = (e, down) => {
                if (e.button < 1 || e.button > 4 || e.button === 2) return;
                const id = 'Mouse' + (e.button + 2 === 3 ? 3 : e.button + 1);   // 1 -> Mouse3 (middle), 3 -> Mouse4, 4 -> Mouse5
                if (this.binding) { if (down) { e.preventDefault(); e.stopImmediatePropagation(); const b = this.binding; this.binding = null; b.done(id); } return; }
                this.dispatch(e, down, id);
            };
            window.addEventListener('mousedown', e => mouse(e, true), true);
            window.addEventListener('mouseup', e => mouse(e, false), true);
        },
        // null means nothing was picked, '' means no key
        capture(done) { this.cancel(); this.binding = { done, waitMod: null }; },
        cancel() { const b = this.binding; this.binding = null; if (b) b.done(null); }
    };

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    // mods
    const mods = new Map();
    const CATS = [
        { id: 'hud', label: 'HUD', icon: 'hud' },
        { id: 'visual', label: 'Visuals', icon: 'eye' },
        { id: 'utility', label: 'Utility', icon: 'wrench' },
        { id: 'perf', label: 'Performance', icon: 'bolt' }
    ];
    const catOf = m => CATS.some(c => c.id === m.cat) ? m.cat : 'utility';
    const Mods = {
        list() { return [...mods.values()]; },
        get(id) { return mods.get(id); },
        isOn(m) { m = typeof m === 'string' ? mods.get(m) : m; return !!(m && m._on); },
        setOn(m, on) {
            m = typeof m === 'string' ? mods.get(m) : m; if (!m || m.always) return;
            on = !!on; if (m._on === on) return;
            Store.d.on[m.id] = on; Store.save();
            on ? this._enable(m) : this._disable(m);
            Events.emit('mod', m, on);
        },
        _enable(m) { m._on = true; try { m.enable && m.enable(); } catch (e) { WARN(m.id + ' enable', e); } HUD.sync(); },
        _disable(m) { m._on = false; try { m.disable && m.disable(); } catch (e) { WARN(m.id + ' disable', e); } HUD.sync(); },
        opt(m, id) {
            const o = (m.options || []).find(x => x.id === id);
            const st = Store.d.opt[m.id];
            if (st && st[id] !== undefined) return st[id];
            return o ? (typeof o.def === 'object' && o.def !== null ? JSON.parse(JSON.stringify(o.def)) : o.def) : undefined;
        },
        setOpt(m, id, v) {
            (Store.d.opt[m.id] || (Store.d.opt[m.id] = {}))[id] = v; Store.save();
            m.o[id] = v;
            try { m.onOption && m.onOption(id, v); } catch (e) { WARN(m.id + ' option', e); }
            Events.emit('opt', m, id);
        },
        define(def) {
            if (!def || !def.id || mods.has(def.id)) return null;
            const m = Object.assign({ name: def.id, cat: 'utility', desc: '', options: [], keys: {}, defaultOn: true }, def);
            m.o = {};
            for (const o of m.options) m.o[o.id] = this.opt(m, o.id);
            m._on = false;
            mods.set(m.id, m);
            const want = m.always || (Store.d.on[m.id] !== undefined ? Store.d.on[m.id] : m.defaultOn);
            try { m.setup && m.setup(Y); } catch (e) { WARN(m.id + ' setup', e); }
            if (want) this._enable(m);
            Events.emit('defined', m);
            Menu.refresh();
            return m;
        }
    };

    // icons
    // 12x12 icons. # is the color, + a darker one, r R w are red, dark red and white
    const ART = {
        yetiXmas: ['.........ww.', '.......rrww.', '....rrrrR...', '..rrrrrrrr..', '.wwwwwwwwww.', '.##########.', '##+##++##+##', '############', '#.##++++##.#', '#..######..#', '...######...', '...##..##...', '...##..##...', '..###..###..'],
        yeti: ['..########..', '.##########.', '##+##++##+##', '############', '#.##++++##.#', '#..######..#', '...######...', '...##..##...', '...##..##...', '..###..###..'],
        film: ['############', '#.#......#.#', '############', '#.#......#.#', '#.#......#.#', '############', '#.#......#.#', '############'],
        map: ['##..##..##..', '#+##+###+##.', '#+..#+..#+#.', '#+.+#+.+#+#.', '#+..#+..#+#.', '#+##+###+##.', '##..##..##..'],
        box: ['.##########.', '############', '#++++++++++#', '#+########+#', '#+##++++##+#', '#+########+#', '#++++++++++#', '############'],
        hit: ['####....####', '#..........#', '#..........#', '.....##.....', '.....##.....', '#..........#', '#..........#', '####....####'],
        chart: ['..........##', '..........##', '......##..##', '......##..##', '..##..##..##', '..##..##..##', '############'],
        hud: ['############', '#..........#', '#.###......#', '#..........#', '#......###.#', '#..........#', '############'],
        cam: ['..####......', '.######.....', '########..##', '###..###.###', '###..#######', '########.###', '########..##'],
        eye: ['...######...', '.##......##.', '#....##....#', '#...####...#', '#....##....#', '.##......##.', '...######...'],
        wrench: ['......####..', '.....##..#..', '.....#...##.', '....##..###.', '...###.##...', '..###.......', '.###........', '###.........', '##..........'],
        bolt: ['......###...', '.....###....', '....###.....', '...#######..', '......###...', '.....###....', '....###.....', '...##.......'],
        chest: ['############', '#++++++++++#', '#++++++++++#', '#####++#####', '#+++####+++#', '#++++++++++#', '############'],
        key: ['.####.......', '##..##......', '#....#######', '##..##..#.#.', '.####...#.#.'],
        flag: ['##........', '#######...', '##########', '##########', '##########', '#######...', '##........', '##........', '##........'],
        info: ['....####....', '....####....', '............', '...#####....', '....####....', '....####....', '....####....', '...######...'],
        gear: ['....##....', '.#.####.#.', '..######..', '.###..###.', '###....###', '###....###', '.###..###.', '..######..', '.#.####.#.', '....##....'],
        rec: ['...####...', '.########.', '.########.', '##########', '##########', '.########.', '.########.', '...####...'],
        pause: ['###..###', '###..###', '###..###', '###..###', '###..###', '###..###', '###..###'],
        stop: ['########', '########', '########', '########', '########', '########', '########'],
        down: ['...##...', '...##...', '...##...', '.######.', '..####..', '...##...', '........', '########'],
        clip: ['#..#.##.', '##.#.##.', '#.##.##.', '#..#....', '........', '########', '#......#', '########'],
        back: ['...##', '..##.', '.##..', '##...', '.##..', '..##.', '...##'],
        play: ['##......', '####....', '######..', '########', '######..', '####....', '##......'],
        higher: ['....##....', '...####...', '..######..', '.########.', '##########'],
        lower: ['##########', '.########.', '..######..', '...####...', '....##....'],
        close: ['##....##', '###..###', '.######.', '..####..', '..####..', '.######.', '###..###', '##....##'],
        plus: ['...##...', '...##...', '...##...', '########', '########', '...##...', '...##...', '...##...'],
        minus: ['........', '........', '........', '########', '########', '........', '........', '........'],
        pen: ['......##', '.....###', '....###.', '...###..', '..###...', '.###....', '#+#.....', '##......'],
        bin: ['..####..', '########', '........', '.######.', '.#.##.#.', '.#.##.#.', '.#.##.#.', '.######.'],
        skull: ['.######.', '########', '#..##..#', '#..##..#', '########', '.##..##.', '..####..', '..#..#..'],
        target: ['...##...', '...##...', '..####..', '###..###', '###..###', '..####..', '...##...', '...##...'],
        list: ['##.#####', '........', '##.#####', '........', '##.#####', '........', '##.#####'],
        mic: ['...####...', '...####...', '...####...', '#..####..#', '#..####..#', '#...##...#', '.#......#.', '..######..', '....##....', '...####...'],
        sword: ['......###', '.....###.', '....###..', '#..###...', '.####....', '..##.....', '.#.#.....', '#...#....'],
        heart: ['.##..##.', '########', '########', '########', '.######.', '..####..', '...##...'],
        clock: ['..####..', '.#....#.', '#..#...#', '#..#...#', '#..###.#', '#......#', '.#....#.', '..####..'],
        flake: ['....#....', '.#..#..#.', '..#.#.#..', '...###...', '#########', '...###...', '..#.#.#..', '.#..#..#.', '....#....'],
        note: ['...######', '...######', '...#....#', '...#....#', '...#....#', '.###..###', '####.####', '####.####', '.##...##.'],
        hat: ['..#####..', '..#+++#..', '..#+++#..', '..#+++#..', '..#####..', '..#+++#..', '#########', '#+++++++#', '#########'],
        shirt: ['..##...##..', '.#+#####+#.', '#+++++++++#', '#+#+++++#+#', '###+++++###', '..#+++++#..', '..#+++++#..', '..#+++++#..', '..#######..'],
        cape: ['#########', '#+++++++#', '#+#####+#', '#+#####+#', '#+#####+#', '#+#####+#', '#+#####+#', '#+#####+#', '##.###.##', '#...#...#'],
        smile: ['..######..', '.#......#.', '#..#..#..#', '#..#..#..#', '#........#', '#.#....#.#', '#..####..#', '.#......#.', '..######..'],
        star: ['.....#.....', '.....#.....', '....###....', '###########', '.#########.', '..#######..', '...#####...', '..#######..', '..###.###..', '.##.....##.'],
        prev: ['##.....##', '##...####', '##.######', '#########', '##.######', '##...####', '##.....##'],
        next: ['##.....##', '####...##', '######.##', '#########', '######.##', '####...##', '##.....##'],
        shuffle: ['.........#..', '###....#####', '...#..#..#..', '....##......', '....##......', '...#..#..#..', '###....#####', '.........#..'],
        repeat: ['........#...', '.##########.', '#.......#..#', '#..........#', '#..........#', '#..#.......#', '.##########.', '...#........'],
        repeat1: ['........#...', '.##########.', '#.......#..#', '#....##....#', '#.....#....#', '#..#..#....#', '.##########.', '...#........'],
        vol: ['....#.......', '...##..#....', '.####...#.#.', '#####.#..#.#', '#####.#..#.#', '.####...#.#.', '...##..#....', '....#.......'],
        search: ['..####...', '.#....#..', '#......#.', '#......#.', '#......#.', '.#....#..', '..#####..', '......##.', '.......##'],
        home: ['.....##.....', '....####....', '..########..', '.##########.', '############', '.##########.', '.###....###.', '.###....###.', '.###....###.'],
        users: ['..###...##..', '..###..####.', '..###..####.', '...#....##..', '.#####.####.', '#######.####', '#######.####', '#######.####'],
        cart: ['##..........', '.###########', '..#########.', '..########..', '..#######...', '..#.........', '..########..', '...##..##...'],
        cup: ['.########.', '##########', '#.######.#', '##.####.##', '.########.', '...####...', '....##....', '..######..'],
        planet: ['...####....#', '..######.##.', '.########...', '.#######.##.', '.#####.####.', '.##..#####..', '##.######...', '#..#####....'],
        news: ['###########.', '#.........##', '#.####.##.##', '#.####.##.##', '#.........##', '#.#######.##', '#.........##', '############'],
        chat: ['###########', '###########', '##.##.##.##', '###########', '###########', '..###......', '..##.......', '..#........'],
        medal: ['##......##', '.##....##.', '..##..##..', '...####...', '..######..', '.###..###.', '.##.##.##.', '.###..###.', '..######..'],
        globe: ['...####...', '.##.##.##.', '.#..##..#.', '##########', '#...##...#', '##########', '.#..##..#.', '.##.##.##.', '...####...'],
        headset: ['...####...', '..#....#..', '.#......#.', '.#......#.', '##......##', '##......##', '##......##', '........#.', '.....###..'],
        code: ['..##....##..', '.##......##.', '##........##', '##........##', '.##......##.', '..##....##..'],
        paper: ['########..', '#......##.', '#......###', '#.####...#', '#........#', '#.######.#', '#........#', '#.######.#', '#........#', '##########'],
        exit: ['######......', '##......#...', '##......##..', '##..#######.', '##..########', '##..#######.', '##......##..', '##......#...', '######......'],
        img: ['###########', '#.........#', '#..##.....#', '#..##..#..#', '#.....###.#', '#..#.######', '#.#########', '###########'],
        zz: ['#####....', '...#.....', '..#......', '.#..####.', '#####..#.', '......#..', '.....#...', '....####.'],
        again: ['..####.#..', '.#....##..', '#....###..', '#.........', '#........#', '.........#', '..###....#', '..##....#.', '..#.####..'],
        erase: ['......##..', '.....####.', '....######', '...#+####.', '..#+++##..', '.#+++++...', '.##+++#...', '..####....', '..........', '##########'],
        fill: ['....#.....', '...#.#....', '..#...#...', '.#+++++#..', '#+++++++#.', '.#+++++#.#', '..#+++#..#', '...#+#...#', '....#....#'],
        drop: ['......##', '.....###', '..##.##.', '...###..', '..#.##..', '.#+#.#..', '#++#....', '##......'],
        sun: ['....#....', '.#..#..#.', '...###...', '..#####..', '#########', '..#####..', '...###...', '.#..#..#.', '....#....'],
        moon: ['...###..', '..###...', '.###....', '.###....', '.####..#', '..######', '...####.'],
        undo: ['..#......', '.##......', '#######..', '.##...##.', '..#....##', '.......##', '......##.', '..#####..'],
        redo: ['......#..', '......##.', '..#######', '.##...##.', '##....#..', '##.......', '.##......', '..#####..'],
        mirror: ['....#....', '..#.#.#..', '.##.#.##.', '###.#.###', '.##.#.##.', '..#.#.#..', '....#....'],
        bulb: ['..#####..', '.#.....#.', '#..+.+..#', '#...+...#', '#...+...#', '.#..+..#.', '..#...#..', '..#####..', '...###...'],
        grid: ['###.###.###', '###.###.###', '###.###.###', '...........', '###.###.###', '###.###.###', '###.###.###', '...........', '###.###.###', '###.###.###']
    };
    const iconAlias = {};   // e.g. the snow theme sets yeti -> yetiXmas
    const FIXED = { r: '#d33b35', R: '#9c2722', w: '#f4f7ff' };
    const drawn = new Map();   // name -> the paths, so each picture is only worked out once
    function pxIcon(name, color, size) {
        const key = ART[iconAlias[name] || name] ? iconAlias[name] || name : 'info';
        let d = drawn.get(key);
        if (!d) {
            const rows = ART[key], w = Math.max(...rows.map(r => r.length)), by = {};
            rows.forEach((row, y) => { for (let x = 0; x < row.length;) { const c = row[x]; let n = 1; while (row[x + n] === c) n++; if (c === '#' || c === '+' || FIXED[c]) by[c] = (by[c] || '') + `M${x} ${y}h${n}v1h-${n}z`; x += n; } });
            d = { w, h: rows.length, svg: Object.keys(by).map(c => `<path d="${by[c]}"${c === '+' ? ' fill-opacity=".45"' : FIXED[c] ? ` fill="${FIXED[c]}"` : ''}/>`).join('') };
            drawn.set(key, d);
        }
        const s = size || 14;
        return `<svg class="yt-ico" viewBox="0 0 ${d.w} ${d.h}" width="${s}" height="${Math.round(s * d.h / d.w)}" fill="${color || 'currentColor'}" shape-rendering="crispEdges" style="flex:none">${d.svg}</svg>`;
    }

    // css
    const CSS = `
/* YetiClient, (c) 2026 Venin. All rights reserved. */
#yeti-root{position:fixed;inset:0;pointer-events:none;z-index:2147483000;font-family:'Miniblox-Regular',sans-serif;color:#fff;letter-spacing:1.088px;text-shadow:0 1px 2px rgba(0,0,0,.8)}
#yeti-root *,#yeti-root *::before,#yeti-root *::after,.yt-tabpanel *{box-sizing:border-box}
.yt-back{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.4);pointer-events:auto;padding:0 27.2px;animation:yt-in .09s ease-out}
@keyframes yt-in{from{opacity:0}}
.yt-dlg{position:relative;width:min(960px,100%);height:min(676px,calc(100vh - 54px));display:flex;flex-direction:column;background:rgba(17,19,28,.97);border:2px solid rgba(255,255,255,.22);font-size:13.6px}
.yt-dlg .yt-body{flex:1;min-height:0;display:flex}
.yt-side{width:210px;flex:none;display:flex;flex-direction:column;gap:2px;padding:8px;overflow-y:auto;background:rgba(0,0,0,.2);border-right:2px solid rgba(255,255,255,.1)}
.yt-side .yt-in{width:100%;flex:none;margin:0 0 6px;border-color:rgba(255,255,255,.16)}
.yt-side button,.yt-tabbtn{all:unset;box-sizing:border-box;display:flex;align-items:center;gap:10.2px;height:34px;flex:none;padding:0 9px;border:2px solid transparent;cursor:pointer;font:inherit;font-size:13.6px;letter-spacing:1.088px;color:rgba(255,255,255,.82);text-shadow:none}
.yt-tabbtn{height:42px;color:#fff}
.yt-side button:hover{background:rgba(255,255,255,.06)}
.yt-side button:hover,.yt-side button.on{color:#fff}
.yt-side button.on{background:rgba(20,184,166,.32);border-color:rgba(255,255,255,.16)}
.yt-side .yt-own{height:auto;margin-top:auto;padding:12px 9px 4px;font-size:11px;letter-spacing:.7px;opacity:.55}
.yt-side .yt-own:hover{background:none;opacity:.9}
.yt-side .yt-sep{height:2px;margin:6px 4px;flex:none;background:rgba(255,255,255,.09)}
.yt-main{flex:1;min-width:0;display:flex;flex-direction:column}
.yt-head{padding:13.6px 47.6px 17px 13.6px;display:flex;align-items:center;gap:10px}
.yt-title{font-size:25.5px;line-height:1.15;letter-spacing:1.088px}
.yt-backb{all:unset;box-sizing:border-box;width:30.6px;height:30.6px;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.1);border:2px solid rgba(255,255,255,.28);cursor:pointer;flex:none}
.yt-backb:hover{background:rgba(255,255,255,.2)}
.yt-bar{display:flex;align-items:center;gap:6.8px;margin:0 0 10.2px}
.yt-bar .yt-tabs{margin:0;flex:1;flex-wrap:wrap;min-width:0}
.yt-bar .yt-in{width:150px}
.yt-find{display:flex;flex-direction:column;gap:6.8px;align-self:flex-start}
.yt-rarity{font-size:10.8px;letter-spacing:.6px;line-height:1}
.yt-tiles{display:grid;grid-template-columns:repeat(auto-fill,minmax(130px,1fr));gap:6.8px}
.yt-tile{position:relative;display:flex;flex-direction:column;align-items:center;height:114px;background:rgba(255,255,255,.06);border:2px solid rgba(255,255,255,.13);cursor:pointer}
.yt-tile:hover{background:rgba(255,255,255,.1);border-color:rgba(255,255,255,.34)}
.yt-tile .yt-tg{position:absolute;right:6px;top:6px;opacity:.28;line-height:0}
.yt-tile:hover .yt-tg{opacity:.9}
.yt-tile .ic{height:50px;margin-top:8px;display:flex;align-items:center;justify-content:center}
.yt-tile .nm{flex:1;display:flex;align-items:center;text-align:center;padding:0 5px;font-size:13px;line-height:1.15;letter-spacing:.8px}
.yt-tile button{all:unset;box-sizing:border-box;align-self:stretch;height:24px;display:flex;align-items:center;justify-content:center;font:700 11px 'Miniblox-Regular',sans-serif;letter-spacing:1px;cursor:pointer;background:rgba(0,0,0,.35);color:rgba(255,255,255,.6)}
.yt-tile button.on{background:rgb(18,74,40);color:#fff}
.yt-tile button:hover{filter:brightness(1.25)}
.yt-tile.off .ic{opacity:.55}
.yt-moddesc{margin:0 0 10.2px;padding:0 1.785px;font-size:12.6px;line-height:1.4;opacity:.85}
.yt-foot{margin:14px 0 0;font-size:11.5px;opacity:.6}
.yt-scroll{flex:1;min-height:0;overflow-y:auto;padding:0 13.6px 13.6px 13.6px;margin-right:3.4px}
.yt-scroll::-webkit-scrollbar,.yt-side::-webkit-scrollbar,.yt-tabscroll::-webkit-scrollbar{width:9px}
.yt-scroll::-webkit-scrollbar-thumb,.yt-side::-webkit-scrollbar-thumb,.yt-tabscroll::-webkit-scrollbar-thumb{background:rgba(255,255,255,.28);border:2px solid transparent;background-clip:padding-box}
.yt-close{all:unset;position:absolute;top:6.8px;right:10.2px;width:30.6px;height:30.6px;display:flex;align-items:center;justify-content:center;background:rgba(155,44,44,.7);border:2px solid rgba(255,255,255,.18);box-sizing:border-box;cursor:pointer}
.yt-close:hover{background:rgba(185,54,54,.95)}
.yt-sec{margin:0 0 19px}
.yt-sec>h2{margin:0 0 3.4px;padding:0 1.785px;font:600 11.9px 'Miniblox-Regular',sans-serif;letter-spacing:1.428px;text-transform:uppercase}
.yt-sec>p.yt-d{margin:0 0 6.8px;padding:0 1.785px;font-size:11.9px;color:#fff;opacity:.92}
.yt-rows{display:flex;flex-direction:column;gap:4px}
.yt-row{display:flex;align-items:center;gap:10.2px;min-height:42px;padding:0 13px;background:rgba(255,255,255,.06);border:2px solid rgba(255,255,255,.1)}
.yt-row:hover{background:rgba(255,255,255,.085)}
.yt-row.k{min-height:46px}
.yt-row .yt-l{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px;padding:6px 0}
.yt-row .yt-l b{font:600 15.3px 'Miniblox-Regular',sans-serif;letter-spacing:1.088px}
.yt-row .yt-l small{font-size:11.2px;opacity:.72;letter-spacing:.8px;line-height:1.3}
.yt-row .yt-v{font-size:13.6px;min-width:38px;text-align:right}
.yt-tog{all:unset;box-sizing:border-box;position:relative;flex:none;width:51.68px;height:23.12px;border:2px solid rgba(255,255,255,.28);background:rgb(81,17,17);cursor:pointer;display:flex;align-items:center;padding:0 6.12px;justify-content:flex-end}
.yt-tog::after{content:'OFF';font:700 8.16px 'Miniblox-Regular',sans-serif;letter-spacing:.408px;color:#fff;text-shadow:none}
.yt-tog i{position:absolute;left:3px;top:3px;width:13px;height:13px;background:#e6e6e6;box-shadow:inset -2px -2px 0 rgba(0,0,0,.25)}
.yt-tog.on{background:rgb(18,74,40);justify-content:flex-start}
.yt-tog.on::after{content:'ON'}
.yt-tog.on i{left:auto;right:3px}
.yt-gear{all:unset;box-sizing:border-box;width:30px;height:23.12px;display:flex;align-items:center;justify-content:center;border:2px solid rgba(255,255,255,.28);background:rgba(255,255,255,.08);cursor:pointer;flex:none}
.yt-gear:hover,.yt-gear.on{background:rgba(255,255,255,.2)}
.yt-range{-webkit-appearance:none;appearance:none;width:200px;height:15.5px;background:transparent;cursor:pointer;margin:0}
.yt-range::-webkit-slider-runnable-track{height:2px;background:rgba(255,255,255,.45)}
.yt-range::-webkit-slider-thumb{-webkit-appearance:none;width:9.52px;height:15.47px;margin-top:-6.7px;background:rgba(210,210,210,.95);border:2px solid rgba(255,255,255,.28);box-sizing:border-box}
.yt-step{display:flex;align-items:center;gap:6px}
.yt-step button{all:unset;box-sizing:border-box;width:23px;height:23px;display:flex;align-items:center;justify-content:center;border:2px solid rgba(255,255,255,.28);background:rgba(0,0,0,.25);cursor:pointer;font-size:12px}
.yt-step span{min-width:150px;text-align:center;text-transform:uppercase;font-size:13.6px}
.yt-keybtn{all:unset;box-sizing:border-box;min-width:75px;height:34px;padding:0 10.2px;display:flex;align-items:center;justify-content:center;background:rgba(255,255,255,.1);border:2px solid rgba(255,255,255,.2);cursor:pointer;font:700 15.3px 'Miniblox-Regular',sans-serif;letter-spacing:.612px;color:rgba(255,255,255,.85);white-space:nowrap}
.yt-keyset{display:flex;align-items:center;gap:5px;flex:none}
.yt-keyx{all:unset;box-sizing:border-box;width:22px;height:34px;display:flex;align-items:center;justify-content:center;cursor:pointer;font:700 16px 'Miniblox-Regular',sans-serif;color:rgba(255,255,255,.45)}
.yt-keyx:hover{color:#ff8a8a}
.yt-keyset.none .yt-keyx{visibility:hidden}
.yt-keyset.none .yt-keybtn{color:rgba(255,255,255,.45)}
.yt-keybtn.wait{color:#ffd24a}
.yt-keybtn.clash{color:#ff8a8a}
.yt-btn{all:unset;box-sizing:border-box;height:30px;padding:0 12px;display:inline-flex;align-items:center;gap:8px;background:rgba(255,255,255,.1);border:2px solid rgba(255,255,255,.28);cursor:pointer;font:13.6px 'Miniblox-Regular',sans-serif;letter-spacing:1.088px;color:#fff;white-space:nowrap}
.yt-btn:hover{background:rgba(255,255,255,.2)}
.yt-btn.go{background:rgba(20,184,166,.35)}
.yt-btn.bad{background:rgba(155,44,44,.7)}
.yt-btn[disabled]{opacity:.4;pointer-events:none}
.yt-in{all:unset;box-sizing:border-box;height:30px;padding:0 9px;background:rgba(0,0,0,.35);border:2px solid rgba(255,255,255,.28);font:13.6px 'Miniblox-Regular',sans-serif;letter-spacing:.8px;color:#fff;min-width:0}
select.yt-in{line-height:26px;cursor:pointer;padding-right:22px;background:rgba(0,0,0,.35) url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='9' height='6' fill='white' shape-rendering='crispEdges'%3E%3Cpath d='M0 0h9v2H0zM1.5 2h6v2h-6zM3 4h3v2H3z'/%3E%3C/svg%3E") right 8px center no-repeat}
select.yt-in option{background:#14151f;color:#fff}
.yt-in:focus{border-color:rgba(20,184,166,.9)}
.yt-color{all:unset;box-sizing:border-box;width:51px;height:23px;border:2px solid rgba(255,255,255,.28);cursor:pointer;padding:0}
.yt-color::-webkit-color-swatch-wrapper{padding:0}.yt-color::-webkit-color-swatch{border:none}
.yt-list{display:flex;flex-direction:column;gap:4px;padding:6px 0}
.yt-li{display:flex;align-items:center;gap:8px;padding:4px 8px;background:rgba(0,0,0,.25);border:2px solid rgba(255,255,255,.12);font-size:12.6px}
.yt-li .yt-x{all:unset;cursor:pointer;padding:4px 6px;opacity:.7;display:flex}.yt-li .yt-x:hover{opacity:1;color:#ff8a8a}
.yt-empty{opacity:.6;font-size:12px;padding:6px 2px}
.yt-sp{flex:1}
.yt-dim{opacity:.7}
.yt-ic{display:inline-block;vertical-align:middle;image-rendering:pixelated;background-repeat:no-repeat;flex:none}
.yt-icbox{position:relative;display:inline-block;flex:none;vertical-align:middle}.yt-icbox>.yt-ic{width:100%!important;height:100%!important;display:block}
.yt-cnt{position:absolute;right:-3px;bottom:-3px;font-size:11px;line-height:1;text-shadow:1px 1px 0 #000,0 0 2px #000}
.yt-durbar{position:absolute;left:1px;right:1px;bottom:-1px;height:2px;background:#000}.yt-durbar>span{display:block;height:100%}
.yt-offer{position:fixed;left:50%;bottom:110px;transform:translateX(-50%);pointer-events:auto;display:flex;flex-wrap:wrap;align-items:center;gap:12px 14px;padding:12px 14px;width:max-content;max-width:min(560px,92vw);background:rgba(15,16,26,.96);border:2px solid rgba(255,255,255,.28);font-size:13px}
.yt-offer .yt-ot{flex:1 1 270px;line-height:1.4;white-space:normal;color:rgba(255,255,255,.78)}
.yt-offer .yt-ot b{display:block;font-weight:normal;font-size:14.5px;color:#fff;margin-bottom:3px}
.yt-offer .yt-ob{display:flex;gap:8px;flex:none}
.yt-toast{position:fixed;left:50%;bottom:120px;transform:translateX(-50%);padding:8px 14px;background:rgba(15,16,26,.78);border:2px solid rgba(255,255,255,.28);font-size:13px;pointer-events:none;animation:yt-fade 2.6s forwards;width:max-content;max-width:min(520px,90vw);text-align:center;line-height:1.35}
@keyframes yt-fade{0%{opacity:0;transform:translate(-50%,6px)}8%{opacity:1;transform:translate(-50%,0)}85%{opacity:1}100%{opacity:0}}
.yt-tabpanel{display:flex;flex-direction:column;min-width:0;flex:1}
.yt-tabscroll{flex:1;min-height:0;overflow-y:auto;padding:0 13.6px 13.6px;margin-right:3.4px;color:#fff;font-size:13.6px;letter-spacing:1.088px;text-shadow:0 1px 2px rgba(0,0,0,.8);font-family:'Miniblox-Regular',sans-serif}
#yeti-hud{position:fixed;inset:0;contain:strict;pointer-events:none;z-index:900;font-family:'Miniblox-Regular',sans-serif;color:#fff;letter-spacing:1px;text-shadow:0 1px 2px rgba(0,0,0,.8)}
#yeti-hud.edit{pointer-events:auto;z-index:2147482000;background:rgba(0,0,0,.25)}
.yt-hc{position:absolute;display:flex;flex-direction:column;gap:4px;align-items:flex-start}
.yt-hc.tl{left:var(--yt-left,8px);top:8px}
#yeti-hud.tab .yt-hc.tc,#yeti-hud.tab.narrow .yt-hc.tl{visibility:hidden}
.yt-hc.tr{right:8px;top:var(--yt-top,8px);align-items:flex-end}
.yt-hc.bl{left:8px;bottom:var(--yt-bot,90px);flex-direction:column-reverse}
.yt-hc.br{right:8px;bottom:var(--yt-bot,90px);flex-direction:column-reverse;align-items:flex-end}
.yt-hc.tc{left:50%;top:38px;transform:translateX(-50%);align-items:center}
.yt-hc.bc{left:50%;bottom:var(--yt-bot,90px);transform:translateX(-50%);flex-direction:column-reverse;align-items:center}
.yt-hc.mr{right:0;top:50%;transform:translateY(-50%);align-items:flex-end}
.yt-hel{contain:layout style;white-space:nowrap;font-size:var(--yt-hud-fs,13px);line-height:1.35;padding:3px 7px}
.yt-hel.bg{background:rgba(0,0,0,var(--yt-hud-bg,.32))}
#yeti-hud.edit .yt-hel{outline:2px dashed rgba(255,255,255,.55);cursor:move;min-width:30px;min-height:18px}
#yeti-hud.edit .yt-hel:hover{outline-color:#7fd8d0}
.yt-hudbar{position:fixed;top:14px;left:50%;transform:translateX(-50%);display:flex;gap:8px;padding:8px 10px;background:rgba(15,16,26,.78);border:3px solid rgba(255,255,255,.28);pointer-events:auto;align-items:center;font-size:13px}
.yt-tbl{width:100%;border-collapse:collapse;font-size:12.8px}
.yt-tbl td,.yt-tbl th{padding:5px 8px;text-align:left;border-bottom:2px solid rgba(255,255,255,.08)}
.yt-tbl th{font-size:11px;letter-spacing:1.3px;text-transform:uppercase;opacity:.8;font-weight:600}
.yt-tbl td.n{text-align:right;font-variant-numeric:tabular-nums}
.yt-tabs{display:flex;gap:4px;margin:0 0 10px}
.yt-tabs button{all:unset;padding:5px 11px;border:2px solid rgba(255,255,255,.13);cursor:pointer;font-size:12.5px;letter-spacing:1px;color:rgba(255,255,255,.82)}
.yt-tabs button:hover{background:rgba(255,255,255,.08);color:#fff}
.yt-tabs button.on{background:rgba(20,184,166,.35);border-color:rgba(255,255,255,.26);color:#fff}
`;
    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.
    let root = null;
    function ensureRoot() {
        if (root && root.isConnected) return root;
        if (!document.body) return null;
        if (!document.getElementById('yeti-css')) { const st = document.createElement('style'); st.id = 'yeti-css'; st.textContent = CSS; (document.head || document.documentElement).appendChild(st); }
        root = document.getElementById('yeti-root') || h('<div id="yeti-root"></div>');
        if (!root.isConnected) document.body.appendChild(root);
        return root;
    }
    const swallow = el => { for (const t of ['keydown', 'keyup', 'keypress', 'wheel', 'mousedown', 'mouseup', 'click', 'contextmenu', 'pointerdown', 'pointerup', 'dblclick']) el.addEventListener(t, e => { if (t.startsWith('key') && Keys.binding) return; e.stopPropagation(); }); };

    // a small card with buttons, for one-time questions; shown only while the mouse is free so it can be clicked
    function offer(o) {
        if (!ensureRoot()) return null;
        const el = h(`<div class="yt-offer" data-offer="${esc(o.id || '')}"><div class="yt-ot"><b>${esc(o.title || '')}</b>${esc(o.text || '')}</div><div class="yt-ob"></div></div>`);
        swallow(el);
        const close = () => el.remove();
        for (const a of o.actions || []) {
            const b = h(`<button class="yt-btn ${esc(a.kind || '')}">${esc(a.label)}</button>`);
            b.addEventListener('click', e => { e.preventDefault(); close(); try { a.onClick && a.onClick(); } catch (er) { WARN('offer', er); } });
            el.querySelector('.yt-ob').appendChild(b);
        }
        root.appendChild(el);
        return { el, close };
    }
    function toast(text, ms) {
        if (!ensureRoot()) return;
        const t = h(`<div class="yt-toast">${esc(text)}</div>`);
        if (ms) t.style.animationDuration = ms + 'ms';
        root.appendChild(t);
        // the newest one is at the bottom, older ones move up
        let up = 120;
        for (const [i, o] of [...root.querySelectorAll('.yt-toast')].reverse().entries()) {
            if (i > 3 || (o !== t && o.textContent === t.textContent)) { o.remove(); continue; }
            o.style.bottom = up + 'px'; up += o.offsetHeight + 6;
        }
        setTimeout(() => t.remove(), ms || 2700);
    }

    const hasOptions = m => !!(m.page || m.firstRows || m.extraRows || (m.options || []).some(o => !o.hidden) || Object.keys(m.keys || {}).length);

    // ui kit
    const UI = {
        icon: pxIcon,
        section(title, desc) {
            const s = h(`<div class="yt-sec">${title ? `<h2>${esc(title)}</h2>` : ''}${desc ? `<p class="yt-d">${esc(desc)}</p>` : ''}<div class="yt-rows"></div></div>`);
            s.rows = s.querySelector('.yt-rows');
            return s;
        },
        label(label, desc) { return `<div class="yt-l"><b>${esc(label)}</b>${desc ? `<small>${esc(desc)}</small>` : ''}</div>`; },
        toggle(get, set) {
            const b = h('<button class="yt-tog" type="button"><i></i></button>');
            const paint = () => b.classList.toggle('on', !!get());
            b.addEventListener('click', e => { e.preventDefault(); set(!get()); paint(); });
            b.paint = paint; paint();
            return b;
        },
        toggleRow(o) {
            const r = h(`<div class="yt-row">${this.label(o.label, o.desc)}</div>`);
            r.appendChild(this.toggle(o.get, o.set));
            return r;
        },
        rangeRow(o) {
            const r = h(`<div class="yt-row">${this.label(o.label, o.desc)}<span class="yt-v"></span><input class="yt-range" type="range"></div>`);
            const inp = r.querySelector('input'), v = r.querySelector('.yt-v');
            inp.min = o.min; inp.max = o.max; inp.step = o.step || 1; inp.value = o.get();
            const fmt = o.fmt || (x => String(x));
            const paint = () => { v.textContent = fmt(+inp.value); };
            inp.addEventListener('input', () => { o.set(+inp.value); paint(); });
            paint();
            return r;
        },
        stepRow(o) {
            const r = h(`<div class="yt-row">${this.label(o.label, o.desc)}<div class="yt-step"><button type="button">&lt;</button><span></span><button type="button">&gt;</button></div></div>`);
            const [a, b] = r.querySelectorAll('button'), sp = r.querySelector('span');
            const ch = o.choices.map(c => Array.isArray(c) ? c : [c, c]);
            const idx = () => Math.max(0, ch.findIndex(c => c[0] === o.get()));
            const paint = () => { sp.textContent = ch[idx()][1]; };
            a.onclick = () => { o.set(ch[(idx() - 1 + ch.length) % ch.length][0]); paint(); };
            b.onclick = () => { o.set(ch[(idx() + 1) % ch.length][0]); paint(); };
            paint();
            return r;
        },
        keyButton(get, set, full) {
            const w = h('<span class="yt-keyset"><button class="yt-keyx" type="button" title="Remove this key">×</button><button class="yt-keybtn" type="button"></button></span>');
            const b = w.lastChild, x = w.firstChild;
            const paint = () => {
                const v = get(); b.textContent = keyLabel(v); b.classList.remove('wait'); w.classList.toggle('none', !v);
                const c = Keys.conflicts(v, full); b.classList.toggle('clash', c.length > 0);
                b.title = c.length ? 'Also used by: ' + c.join(', ') : 'Click, then press a key. Esc removes it';
            };
            b.addEventListener('click', e => {
                e.preventDefault();
                if (b.classList.contains('wait')) { Keys.cancel(); return; }
                b.classList.add('wait');
                Keys.capture(v => { if (v !== null) set(v); paint(); });
                b.textContent = 'Press a key'; b.classList.add('wait'); w.classList.remove('none');
            });
            // while it waits for a key the x is the same as pressing Esc
            x.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); Keys.binding = null; set(''); paint(); });
            w.paint = paint; paint();
            return w;
        },
        keyRow(o) {
            const r = h(`<div class="yt-row k">${this.label(o.label, o.desc)}</div>`);
            r.appendChild(this.keyButton(o.get, o.set, o.full));
            return r;
        },
        colorRow(o) {
            const r = h(`<div class="yt-row">${this.label(o.label, o.desc)}<input class="yt-color" type="color"></div>`);
            const i = r.querySelector('input'); i.value = o.get() || '#ffffff';
            i.addEventListener('input', () => o.set(i.value));
            return r;
        },
        textRow(o) {
            const r = h(`<div class="yt-row">${this.label(o.label, o.desc)}<input class="yt-in" type="text" style="width:${o.width || 220}px"></div>`);
            const i = r.querySelector('input'); i.value = o.get() || ''; i.placeholder = o.placeholder || '';
            i.addEventListener('change', () => o.set(i.value));
            return r;
        },
        buttonsRow(label, desc, buttons) {
            const r = h(`<div class="yt-row">${label ? this.label(label, desc) : '<span class="yt-sp"></span>'}</div>`);
            for (const b of buttons) {
                const el = h(`<button class="yt-btn ${b.kind || ''}" type="button">${b.icon ? pxIcon(b.icon, b.iconColor, 12) : ''}<span>${esc(b.label)}</span></button>`);
                el.addEventListener('click', e => { e.preventDefault(); b.onClick(el, e); });
                if (b.disabled) el.disabled = true;
                r.appendChild(el);
            }
            return r;
        },
        // editable string list (items, sounds, players, particles ...)
        listEditor(o) {
            const box = h(`<div class="yt-row" style="flex-direction:column;align-items:stretch;padding:8px 12px"><div style="display:flex;gap:8px;align-items:center">${this.label(o.label, o.desc)}<input class="yt-in" type="text" style="width:220px" list=""><button class="yt-btn" type="button">Add</button></div><div class="yt-list"></div></div>`);
            const inp = box.querySelector('input'), list = box.querySelector('.yt-list');
            inp.placeholder = o.placeholder || '';
            if (o.suggest) {
                const id = 'ytdl' + Math.random().toString(36).slice(2, 8);
                const dl = document.createElement('datalist'); dl.id = id; inp.setAttribute('list', id); box.appendChild(dl);
                inp.addEventListener('focus', () => { dl.innerHTML = (o.suggest() || []).slice(0, 400).map(s => `<option value="${esc(s)}">`).join(''); });
            }
            const paint = () => {
                const items = o.get() || [];
                list.innerHTML = items.length ? '' : `<div class="yt-empty">${esc(o.empty || 'Empty')}</div>`;
                items.forEach((it, i) => {
                    const li = h(`<div class="yt-li"><span class="yt-sp">${esc(o.show ? o.show(it) : it)}</span></div>`);
                    if (o.extra) o.extra(li, it, i, paint);
                    const x = h('<button class="yt-x" type="button" title="Remove">' + pxIcon('close', '#fff', 9) + '</button>');
                    x.onclick = () => { const a = (o.get() || []).slice(); a.splice(i, 1); o.set(a); paint(); };
                    li.appendChild(x); list.appendChild(li);
                });
            };
            const add = () => { const v = (o.parse ? o.parse(inp.value) : inp.value.trim()); if (v === null || v === '' || v === undefined) return; const a = (o.get() || []).slice(); a.push(v); o.set(a); inp.value = ''; paint(); };
            box.querySelector('.yt-btn').onclick = add;
            inp.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); add(); } });
            paint();
            return box;
        },
        // rows for one mod's options + keys
        optionRows(m, into, only) {
            if (m.firstRows && !only) { try { m.firstRows(into, UI); } catch (e) { WARN(m.id + ' rows', e); } }
            for (const o of m.options || []) {
                if (o.hidden || (only && !only(o.label))) continue;
                const get = () => m.o[o.id], set = v => Mods.setOpt(m, o.id, v);
                let r = null;
                if (o.type === 'bool') r = this.toggleRow({ label: o.label, desc: o.desc, get, set });
                else if (o.type === 'range') r = this.rangeRow({ label: o.label, desc: o.desc, min: o.min, max: o.max, step: o.step, get, set, fmt: o.fmt });
                else if (o.type === 'select') r = this.stepRow({ label: o.label, desc: o.desc, choices: o.choices, get, set });
                else if (o.type === 'color') r = this.colorRow({ label: o.label, desc: o.desc, get, set });
                else if (o.type === 'text') r = this.textRow({ label: o.label, desc: o.desc, get, set, placeholder: o.placeholder, width: o.width });
                else if (o.type === 'list') r = this.listEditor({ label: o.label, desc: o.desc, get, set, placeholder: o.placeholder, suggest: o.suggest, show: o.show, parse: o.parse, empty: o.empty, extra: o.extra ? (li, it, i, paint) => o.extra(li, it, i, paint, m) : null });
                if (r) into.appendChild(r);
            }
            for (const act in m.keys) {
                const d = m.keys[act];
                if (only && !only(d.label)) continue;
                into.appendChild(this.keyRow({ label: d.label, desc: d.desc, full: m.id + '.' + act, get: () => Keys.get(m, act), set: v => Keys.set(m, act, v) }));
            }
            if (m.extraRows && !only) { try { m.extraRows(into, UI); } catch (e) { WARN(m.id + ' rows', e); } }
        },
        // a mod as one row: options button and switch
        modRow(m, into) {
            const r = h(`<div class="yt-row" data-mod="${esc(m.id)}">${this.label(m.name, m.desc)}</div>`);
            if (hasOptions(m)) {
                const g = h(`<button class="yt-gear" type="button" title="Options">${pxIcon('gear', '#fff', 12)}</button>`);
                g.onclick = () => Menu.openMod(m);
                r.appendChild(g);
            }
            if (!m.always) r.appendChild(this.toggle(() => Mods.isOn(m), v => Mods.setOn(m, v)));
            into.appendChild(r);
            return r;
        }
    };

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    // menu
    const pages = [];   // {id, label, icon, color, order, render(el, ui), show?()}
    const Menu = {
        el: null, page: null, mod: null, cat: 'all', q: '', box: null,
        isOpen() { return !!(this.el && this.el.style.display !== 'none'); },
        addPage(p) { if (pages.some(x => x.id === p.id)) return; pages.push(p); pages.sort((a, b) => (a.order || 50) - (b.order || 50)); this.refresh(); },
        visiblePages() { return pages.filter(p => !p.show || p.show()); },
        open(id) {
            if (!ensureRoot()) return;
            if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) {} }
            if (!this.el) {
                this.el = h(`<div class="yt-back"><div class="yt-dlg"><div class="yt-body"><div class="yt-side"></div><div class="yt-main"><div class="yt-head"><div class="yt-title"></div></div><div class="yt-scroll"></div></div></div>
                    <button class="yt-close" type="button" title="Close (Esc)"><svg viewBox="0 0 24 24" width="14" height="14" fill="#fff"><path d="M18.7 6.7a1 1 0 0 0-1.4-1.4L12 10.6 6.7 5.3a1 1 0 0 0-1.4 1.4l5.3 5.3-5.3 5.3a1 1 0 1 0 1.4 1.4l5.3-5.3 5.3 5.3a1 1 0 0 0 1.4-1.4L13.4 12z"/></svg></button></div></div>`);
                swallow(this.el);
                this.el.addEventListener('mousedown', e => { if (e.target === this.el) this.close(); });
                this.el.querySelector('.yt-close').onclick = () => this.close();
                this.el.addEventListener('keydown', e => { if (e.key === 'Escape' && !Keys.binding) { e.preventDefault(); this.close(); } });
                root.appendChild(this.el);
            }
            this.el.style.display = 'flex'; this.q = '';
            const vis = this.visiblePages();
            if (CATS.some(c => c.id === id) && !vis.some(p => p.id === id)) { this.cat = id; id = 'mods'; }
            if (id) this.mod = null;
            this.page = (id && vis.find(p => p.id === id)) || vis.find(p => p === this.page) || vis[0];
            this.render();
            Events.emit('menu', true);
        },
        openMod(m) {
            m = typeof m === 'string' ? mods.get(m) : m; if (!m) return;
            if (m.page) { this.open(m.page); return; }
            this.open('mods'); this.mod = m; this.render();
        },
        close() { if (this.el) this.el.style.display = 'none'; Keys.cancel(); Events.emit('menu', false); },
        toggle(id) { this.isOpen() ? this.close() : this.open(id); },
        refresh() { if (this.isOpen()) this.render(); },
        render() {
            const side = this.el.querySelector('.yt-side'), sc = this.el.querySelector('.yt-scroll');
            const vis = this.visiblePages();
            for (const x of [...side.children]) if (x !== this.box) x.remove();
            if (!this.box && Mods.list().length > 9) {
                this.box = h('<input class="yt-in" type="text" placeholder="Search">');
                this.box.oninput = () => { this.q = this.box.value; this.render(); };
                side.appendChild(this.box);
            }
            if (this.box && this.box.value !== this.q) this.box.value = this.q;
            let lastGroup = null;
            for (const p of vis) {
                if (lastGroup !== null && p.group !== lastGroup) side.appendChild(h('<div class="yt-sep"></div>'));
                lastGroup = p.group;
                const b = h(`<button type="button" class="${!this.q && p.id === (this.page && this.page.id) ? 'on' : ''}">${pxIcon(p.icon, p.color, 14)}<span>${esc(p.label)}</span></button>`);
                b.onclick = () => { this.page = p; this.mod = null; this.q = ''; this.render(); };
                side.appendChild(b);
            }
            const own = h('<button type="button" class="yt-own">&copy; 2026 Venin</button>');
            own.onclick = () => { if (Y.legal) Y.legal.open('COPYRIGHT'); else window.open(LICENCE, '_blank', 'noopener'); };
            side.appendChild(own);
            const p = this.q.trim() ? { id: '', label: 'Search', render: searchPage } : this.page || vis[0];
            const head = this.el.querySelector('.yt-head'), old = head.querySelector('.yt-backb');
            if (old) old.remove();
            head.querySelector('.yt-title').textContent = p ? (p.title || p.label) : Y.brand;
            const top = sc.scrollTop; sc.innerHTML = '';
            if (p) { try { p.render(sc, UI); } catch (e) { WARN('page ' + p.id, e); sc.appendChild(h(`<div class="yt-empty">This page failed to load: ${esc(e.message)}</div>`)); } }
            if (this._keepScroll) sc.scrollTop = top; this._keepScroll = false;
        }
    };

    // mod tile, laid out like the mod menus of the usual Minecraft clients: icon, name, on/off bar
    function tile(m) {
        const t = h(`<div class="yt-tile" data-mod="${esc(m.id)}" title="${esc(m.desc || '')}"><div class="ic"></div><div class="nm">${esc(m.name)}</div>${hasOptions(m) && !m.always ? `<span class="yt-tg">${pxIcon('gear', '#fff', 11)}</span>` : ''}<button type="button"></button></div>`);
        t.querySelector('.ic').innerHTML = (m.texture && Items.texture(m.texture, 34)) || (m.item && Items.named(m.item, 34)) || pxIcon(m.icon || CATS.find(c => c.id === catOf(m)).icon, '#dfe6ee', 28);
        const b = t.querySelector('button');
        const paint = () => {
            const on = Mods.isOn(m);
            b.textContent = m.always ? 'OPTIONS' : on ? 'ON' : 'OFF';
            b.classList.toggle('on', on && !m.always); t.classList.toggle('off', !on);
        };
        b.onclick = e => { e.stopPropagation(); if (m.always) Menu.openMod(m); else { Mods.setOn(m, !Mods.isOn(m)); paint(); } };
        t.onclick = () => { if (hasOptions(m)) Menu.openMod(m); else { Mods.setOn(m, !Mods.isOn(m)); paint(); } };
        paint();
        return t;
    }
    // finds pages, mods and single settings by what they are called
    function searchPage(el) {
        const q = Menu.q.trim().toLowerCase(), has = t => !!t && t.toLowerCase().includes(q);
        const a = UI.section(''), found = [];
        for (const p of Menu.visiblePages()) if (has(p.label)) a.rows.appendChild(UI.buttonsRow(p.label, '', [{ label: 'Open', onClick: () => Menu.open(p.id) }]));
        for (const m of Mods.list().sort((x, y) => x.name.localeCompare(y.name))) {
            if (m.hiddenInMenu) continue;
            if (has(m.name)) UI.modRow(m, a.rows);
            const s = UI.section(m.name); UI.optionRows(m, s.rows, has);
            if (s.rows.children.length) found.push(s);
            else if (!has(m.name) && has(m.desc)) UI.modRow(m, a.rows);
        }
        if (a.rows.children.length) el.appendChild(a);
        for (const s of found.slice(0, 25)) el.appendChild(s);
        if (!el.children.length) el.appendChild(h('<div class="yt-empty">Nothing found</div>'));
    }
    function modGrid(el) {
        const all = Mods.list().filter(m => !m.hiddenInMenu).sort((a, b) => a.name.localeCompare(b.name));
        const bar = h('<div class="yt-bar"><div class="yt-tabs"></div></div>'), box = h('<div class="yt-tiles"></div>');
        const tabs = bar.querySelector('.yt-tabs');
        const fill = () => {
            for (const b of tabs.children) b.classList.toggle('on', b.dataset.c === Menu.cat);
            box.innerHTML = '';
            for (const m of all) if (Menu.cat === 'all' || catOf(m) === Menu.cat) box.appendChild(tile(m));
            if (!box.children.length) box.appendChild(h('<div class="yt-empty">No mods found</div>'));
        };
        for (const [id, label] of [['all', 'All'], ...CATS.filter(c => all.some(m => catOf(m) === c.id)).map(c => [c.id, c.label])]) {
            const b = h(`<button type="button" data-c="${id}">${label}</button>`);
            b.onclick = () => { Menu.cat = id; fill(); };
            tabs.appendChild(b);
        }
        if (all.length > 6) el.appendChild(bar); else Menu.cat = 'all';
        el.appendChild(box);
        fill();
    }
    Menu.addPage({
        id: 'mods', label: 'Mods', icon: 'yeti', color: '#7fd8d0', group: 'mods', order: 1,
        show: () => Mods.list().some(m => !m.hiddenInMenu && !m.page),
        render(el) {
            const shown = Mods.list().filter(m => !m.hiddenInMenu), m = Menu.mod || (shown.length === 1 ? shown[0] : null);
            if (!m) { modGrid(el); return; }
            const head = Menu.el.querySelector('.yt-head'), back = h(`<button class="yt-backb" type="button" title="Back">${pxIcon('back', '#fff', 10)}</button>`);
            back.onclick = () => { Menu.mod = null; Menu.render(); };
            if (Menu.mod) head.prepend(back);
            head.querySelector('.yt-title').textContent = m.name;
            if (m.desc) el.appendChild(h(`<p class="yt-moddesc">${esc(m.desc)}</p>`));
            const s = UI.section('');
            if (!m.always) s.rows.appendChild(UI.toggleRow({ label: 'Enabled', get: () => Mods.isOn(m), set: v => Mods.setOn(m, v) }));
            UI.optionRows(m, s.rows);
            el.appendChild(s);
        }
    });
    Events.on('items', () => { if (Menu.isOpen() && !Menu.q && Menu.page && Menu.page.id === 'mods' && !Menu.mod) { Menu._keepScroll = true; Menu.render(); } });

    Menu.addPage({
        id: 'keys', label: 'Keybinds', icon: 'key', color: '#f2b34b', group: 'cfg', order: 80,
        render(el) {
            el.appendChild(h('<p class="yt-moddesc">A red key is used twice. Hover it to see where.</p>'));
            const s = UI.section('');
            const row = (m, act, d) => {
                const name = m.id === 'yeti' ? '' : m.name;
                const plain = !name || d.label.toLowerCase().includes(name.toLowerCase());
                s.rows.appendChild(UI.keyRow({ label: plain ? d.label : name + ': ' + d.label[0].toLowerCase() + d.label.slice(1), full: m.id + '.' + act, get: () => Keys.get(m, act), set: v => Keys.set(m, act, v) }));
            };
            const all = Keys.all().sort((a, b) => (b.mod.id === 'yeti') - (a.mod.id === 'yeti') || a.mod.name.localeCompare(b.mod.name));
            for (const k of all) if (Keys.live(k.mod, k.def)) row(k.mod, k.act, k.def);
            el.appendChild(s);
            const off = [...new Set(all.filter(k => !Keys.live(k.mod, k.def)).map(k => k.mod.name))];
            if (off.length) el.appendChild(h(`<div class="yt-empty">Turned off, so not listed: ${esc(off.join(', '))}</div>`));
        }
    });
    Menu.addPage({
        id: 'settings', label: 'Settings', icon: 'gear', color: '#c4ccd6', group: 'cfg', order: 95,
        render(el) {
            if (huds.some(o => mods.has(o.mod))) {
                const s = UI.section('HUD');
                s.rows.appendChild(UI.buttonsRow('Layout', '', [
                    { label: 'Reset', onClick: () => { Store.d.hud = {}; Store.save(); HUD.layout(); toast('HUD layout reset'); } },
                    { label: 'Move things around', kind: 'go', onClick: () => { Menu.close(); HUD.edit(true); } }]));
                s.rows.appendChild(UI.rangeRow({ label: 'Text size', min: 10, max: 20, step: 1, get: () => Store.d.data.hudSize || 13, set: v => { Store.d.data.hudSize = v; Store.save(); HUD.style(); }, fmt: v => v + 'px' }));
                s.rows.appendChild(UI.rangeRow({ label: 'Background', min: 0, max: 80, step: 2, get: () => Math.round((Store.d.data.hudBg == null ? 0.32 : Store.d.data.hudBg) * 100), set: v => { Store.d.data.hudBg = v / 100; Store.save(); HUD.style(); }, fmt: v => v + '%' }));
                el.appendChild(s);
            }
            const s = UI.section('Your settings');
            s.rows.appendChild(UI.buttonsRow('Move to another computer', 'Copy here, paste there.', [
                { label: 'Copy', onClick: async () => { try { await navigator.clipboard.writeText(JSON.stringify(Store.d, (k, v) => ['netKey', 'termsSent', 'earned', 'isOwner'].includes(k) ? undefined : v)); toast('Settings copied'); } catch (e) { toast('Your browser blocked copying'); } } },
                { label: 'Paste', onClick: async () => { try { const d = JSON.parse(await navigator.clipboard.readText()); if (!d || typeof d !== 'object' || !d.on) throw 0; localStorage.setItem(SKEY, JSON.stringify(d)); location.reload(); } catch (e) { toast('Copy your settings on the other computer first'); } } }]));
            s.rows.appendChild(UI.buttonsRow('Reset everything', '', [{ label: 'Reset', kind: 'bad', onClick: () => { if (confirm('Reset every ' + Y.brand + ' setting and keybind?')) { localStorage.removeItem(SKEY); location.reload(); } } }]));
            el.appendChild(s);
            el.appendChild(h(`<p class="yt-foot">${esc(Y.brand)} ${VERSION}. ${COPYRIGHT.replace('(c)', '&copy;')} Not affiliated with Miniblox.</p>`));
        }
    });

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    // game settings-modal tabs
    const tabs = [];   // {id, label, icon, color, render(el)}
    const SettingsTabs = {
        active: null, panel: null, body: null, quietUntil: 0,
        add(t) { if (!tabs.some(x => x.id === t.id)) tabs.push(t); },
        findBody() {
            for (const b of document.querySelectorAll('.chakra-dialog__body')) {
                if (b.children.length < 2) continue;
                const side = b.children[0], txt = side.textContent || '';
                if (side.querySelectorAll('button').length >= 6 && (/Graphics/.test(txt) && /Controls/.test(txt) || side.querySelectorAll('button').length >= 9)) return b;
            }
            return null;
        },
        scan() {
            if (!tabs.length) return;
            const body = this.findBody();
            if (!body) { this.active = null; this.panel = null; this.body = null; return; }
            const side = body.children[0];
            if (this.body !== body) { this.body = body; this.active = null; this.panel = null; }
            if (side.querySelector('[data-yeti-tab]')) return;
            const btns = [...side.querySelectorAll('button')];
            const tpl = btns.find(b => getComputedStyle(b).backgroundColor === 'rgba(0, 0, 0, 0)') || btns[btns.length - 1];
            if (!tpl) return;
            if (!side.__ytHooked) {
                side.__ytHooked = true;
                side.addEventListener('click', e => { const b = e.target.closest('button'); if (b && !b.hasAttribute('data-yeti-tab')) this.deactivate(); }, true);
            }
            const sep = h('<div data-yeti-tab="sep" style="height:2px;margin:5px 10px;background:rgba(255,255,255,.12);flex:none"></div>');
            side.appendChild(sep);
            for (const t of tabs) {
                const b = tpl.cloneNode(true);
                b.setAttribute('data-yeti-tab', t.id); b.removeAttribute('id'); b.removeAttribute('aria-selected');
                const label = [...b.querySelectorAll('*')].reverse().find(x => !x.children.length && x.textContent.trim());
                if (label) label.textContent = t.label;
                const art = b.querySelector('svg,img');
                if (art) { const r = art.getBoundingClientRect(); const ic = h(pxIcon(t.icon, t.color, Math.round(r.width) || 14)); art.replaceWith(ic); }
                b.style.background = 'transparent'; b.style.borderColor = 'transparent';
                b.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); this.activate(t); }, true);
                side.appendChild(b);
            }
            if (this.active) this.activate(this.active, true);
        },
        activate(t, keep) {
            const body = this.body || this.findBody(); if (!body) return;
            this.active = t;
            const side = body.children[0];
            const native = [...body.children].find(c => c !== side && !c.classList.contains('yt-tabpanel'));
            for (const b of side.querySelectorAll('button')) {
                const mine = b.getAttribute('data-yeti-tab') === t.id;
                if (b.hasAttribute('data-yeti-tab')) { b.style.background = mine ? 'rgba(20,184,166,0.35)' : 'transparent'; b.style.borderColor = mine ? 'rgba(255,255,255,0.22)' : 'transparent'; }
                else { b.style.background = 'transparent'; b.style.borderColor = 'transparent'; }
            }
            if (native) native.style.display = 'none';
            if (!this.panel || !this.panel.isConnected) {
                const head = native && native.children[0], title = head && [...head.querySelectorAll('p,h1,h2')].find(x => x.textContent.trim());
                this.panel = h(`<div class="yt-tabpanel"><div class="${head ? esc(head.className) : 'yt-head'}"><p class="${title ? esc(title.className) : 'yt-title'}"></p></div><div class="yt-tabscroll"></div></div>`);
                swallow(this.panel);
                body.appendChild(this.panel);
            }
            this.panel.querySelector('p').textContent = t.title || t.label;
            const sc = this.panel.querySelector('.yt-tabscroll');
            if (!keep || !sc.childElementCount) { sc.innerHTML = ''; try { t.render(sc, UI); } catch (e) { WARN('tab ' + t.id, e); } }
        },
        deactivate() {
            if (!this.active) return;
            this.active = null;
            const body = this.body; if (!body) return;
            if (this.panel) { this.panel.remove(); this.panel = null; }
            for (const c of body.children) if (c.style && c.style.display === 'none') c.style.display = '';
            for (const b of body.children[0].querySelectorAll('button')) { b.style.background = ''; b.style.borderColor = ''; if (b.hasAttribute('data-yeti-tab')) { b.style.background = 'transparent'; b.style.borderColor = 'transparent'; } }
        }
    };

    // main-menu buttons
    const navBtns = [];   // {id, label, icon, color, onClick, order}
    const Nav = {
        items: navBtns,
        add(b) { if (!navBtns.some(x => x.id === b.id)) { navBtns.push(b); navBtns.sort((x, y) => (x.order || 50) - (y.order || 50)); } },
        find() {
            const btns = [...document.querySelectorAll('#react button')].filter(b => b.offsetParent && !b.hasAttribute('data-yeti-nav') && !b.hasAttribute('data-mbr'));
            const byText = t => btns.find(b => b.textContent.trim() === t);
            const a = byText('Settings'), b = byText('Home') || byText('Planets');
            if (!a || !b) return null;
            let wa = a, wb = b;
            for (let i = 0; i < 3 && wa.parentElement && wa.parentElement !== wb.parentElement; i++) { wa = wa.parentElement; wb = wb.parentElement; }
            if (!wa.parentElement || wa.parentElement !== wb.parentElement || wa === wb) return null;
            let after = byText('Planets');
            while (after && after.parentElement && after.parentElement !== wa.parentElement) after = after.parentElement;
            return { box: wa.parentElement, tpl: wa, after: after && after.parentElement === wa.parentElement ? after : null };
        },
        update() {
            const show = !Bridge.inWorld() && !!Bridge.find();
            for (const b of navBtns) {
                if (b.own) continue;   // puts itself in the menu
                const want = show && (!b.show || b.show());
                if (!want) { if (b.el) b.el.style.display = 'none'; continue; }
                if (!b.el || !b.el.isConnected) {
                    b.el = null;
                    const f = this.find(); if (!f) continue;
                    const el = f.tpl.cloneNode(true);
                    el.removeAttribute('id'); el.setAttribute('data-yeti-nav', b.id);
                    const label = [...el.querySelectorAll('*')].reverse().find(x => !x.children.length && x.textContent.trim() === 'Settings');
                    const art = el.querySelector('svg,img'), orig = f.tpl.querySelector('svg,img');
                    if (art) {
                        const r = orig ? orig.getBoundingClientRect() : null;
                        const ic = h(pxIcon(b.icon, b.color || '#fff', r && r.width ? Math.round(r.width) : 22));
                        art.replaceWith(ic);
                    }
                    if (label) label.textContent = b.label;
                    el.title = b.title || b.label;
                    el.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); b.onClick(); }, true);
                    // after Planets, then after any Yeti / Replays buttons already placed
                    let anchor = f.after;
                    if (b.underNews) { let n = [...document.querySelectorAll('#react button')].find(x => x.offsetParent && x.textContent.trim() === 'News'); while (n && n.parentElement && n.parentElement !== f.box) n = n.parentElement; if (n && n.parentElement === f.box) anchor = n; }
                    if (anchor) { while (anchor.nextElementSibling && (anchor.nextElementSibling.hasAttribute('data-yeti-nav') || anchor.nextElementSibling.hasAttribute('data-mbr'))) anchor = anchor.nextElementSibling; anchor.after(el); }
                    else f.box.appendChild(el);
                    b.el = el;
                }
                b.el.style.display = '';
            }
        }
    };

    // esc menu: yeti button
    // Miniblox keeps its Game Menu mounted and hides it with visibility, so a button put inside it shows and
    // hides together with it. It goes at the right end of the bottom-right row (Report Player, Copy Invite),
    // cloned from one of those so it looks the same; without that row, in the menu's bottom-right corner.
    const Pause = {
        el: null, ov: null,   // ov: the Game Menu's own fixed layer
        isOpen() { try { return !!(this.el && this.el.isConnected && getComputedStyle(this.el).visibility === 'visible'); } catch (e) { return false; } },
        dress(el, label) {
            for (const a of [...el.attributes]) if (a.name === 'id' || a.name.startsWith('data-') || a.name.startsWith('aria-')) el.removeAttribute(a.name);
            const art = el.querySelector('svg,img');
            if (art) { const sz = Math.max(12, Math.round(parseFloat(getComputedStyle(art).width) || 14)); art.replaceWith(h(pxIcon('yeti', '#fff', sz))); }
            const tw = document.createTreeWalker(el, NodeFilter.SHOW_TEXT); const texts = [];
            while (tw.nextNode()) if (tw.currentNode.nodeValue.trim()) texts.push(tw.currentNode);
            texts.forEach((t, i) => { if (i === 0) t.nodeValue = label; else if (t.parentElement && t.parentElement !== el && t.parentElement.children.length === 0 && t.parentElement.textContent === t.nodeValue) t.parentElement.remove(); else t.nodeValue = ''; });
            el.setAttribute('data-yeti-esc', '');
            el.title = 'Open ' + Y.brand;
            el.style.background = 'rgba(22, 122, 134, 0.85)';
            el.addEventListener('click', e => { e.preventDefault(); e.stopPropagation(); Menu.open(); }, true);
            return el;
        },
        update() {
            if (!Bridge.inWorld()) return;
            if (this.el && this.el.isConnected) { const l = [...this.el.childNodes].find(n => n.nodeType === 3 && n.nodeValue.trim()); if (l && l.nodeValue !== Y.brand) l.nodeValue = Y.brand; return; }
            this.el = null;
            const btns = [...document.querySelectorAll('#react button')];
            const back = btns.find(b => /^Back to game/i.test(b.textContent.trim())) || btns.find(b => /ESC$/.test(b.textContent.trim()));
            if (!back) return;
            let ov = back;
            while (ov && ov !== document.body && getComputedStyle(ov).position !== 'fixed') ov = ov.parentElement;
            if (!ov || ov === document.body) return;
            this.ov = ov;
            const H = ov.getBoundingClientRect().height || innerHeight;
            const mine = btns.filter(b => ov.contains(b) && b !== back && !b.hasAttribute('data-yeti-esc'));
            // the bottom-right row: the lowest, right-most button and its siblings
            let corner = null, best = -1;
            for (const b of mine) { const r = b.getBoundingClientRect(); if (!r.width || r.bottom < H * 0.8) continue; const sc = r.bottom * 4 + r.right; if (sc > best) { best = sc; corner = b; } }
            if (corner && corner.parentElement) {
                const row = corner.parentElement;
                const tpl = [...row.children].find(b => b.tagName === 'BUTTON' && /report/i.test(b.textContent)) || [...row.children].find(b => b.tagName === 'BUTTON') || corner;
                this.el = this.dress(tpl.cloneNode(true), Y.brand);
                row.appendChild(this.el);
            } else {
                const tpl = mine.find(b => /^settings$/i.test(b.textContent.trim())) || back;
                const el = this.dress(tpl.cloneNode(true), Y.brand);
                el.style.position = 'absolute'; el.style.right = '13.6px'; el.style.bottom = '13.6px'; el.style.width = 'auto'; el.style.paddingLeft = el.style.paddingRight = '14px';
                ov.appendChild(el);
                this.el = el;
            }
        }
    };

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    // hud
    const huds = [];   // {id, mod, anchor:'tl'|'tr'|'bl'|'br'|'tc'|'bc'|'mr', order, every (ms between redraws, 100 if left out), render() -> html|null, bg?}
    const HUD = {
        el: null, editing: false, drag: null, box: {}, hidden: new Set(),   // hidden: ids streamer mode keeps off the screen
        add(o) { if (!huds.some(x => x.id === o.id)) huds.push(o); },
        ensure() {
            if (this.el && this.el.isConnected) return this.el;
            if (!document.body) return null;
            this.el = document.getElementById('yeti-hud') || h('<div id="yeti-hud"></div>');
            if (!this.el.isConnected) document.body.appendChild(this.el);
            for (const a of ['tl', 'tr', 'bl', 'br', 'tc', 'bc', 'mr']) this.el.appendChild(this.box[a] = h(`<div class="yt-hc ${a}"></div>`));
            this.style();
            this.el.addEventListener('mousedown', e => this.down(e));
            this.el.addEventListener('wheel', e => {
                const o = this.at(e); if (!o) return;
                e.preventDefault(); e.stopPropagation();
                const p = Store.d.hud[o.id] || (Store.d.hud[o.id] = {});
                p.s = clamp(Math.round(((p.s || 1) + (e.deltaY < 0 ? 0.1 : -0.1)) * 10) / 10, 0.5, 3);
                Store.save(); this.layout();
            }, { passive: false });
            this.el.addEventListener('contextmenu', e => {
                const o = this.at(e); if (!o) return;
                e.preventDefault(); e.stopPropagation();
                const m = o.mod && mods.get(o.mod); if (m && !m.always) { Mods.setOn(m, false); toast(m.name + ' is off'); }
            });
            window.addEventListener('mousemove', e => this.move(e));
            window.addEventListener('mouseup', () => { if (this.drag) { this.drag = null; Store.save(); } });
            return this.el;
        },
        style() { if (!this.el) return; this.el.style.setProperty('--yt-hud-fs', (Store.d.data.hudSize || 13) + 'px'); this.el.style.setProperty('--yt-hud-bg', String(Store.d.data.hudBg == null ? 0.32 : Store.d.data.hudBg)); },
        active(o) { const m = o.mod && mods.get(o.mod); return (!m || Mods.isOn(m)) && !this.hidden.has(o.id); },
        sync() { this.layoutSoon = true; },
        frame() {
            const el = this.ensure(); if (!el) return;
            const inWorld = Bridge.inWorld();
            let f1 = false; try { f1 = !!(_settings && _settings.f1Mode && _settings.f1Mode.value); } catch (e) {}
            // the inventory and chests cover the screen, so the readouts step aside (they sat on top of the creative items)
            let inv = false; try { inv = inWorld && !!Bridge.game.info.menus.isOpen('inventory'); } catch (e) {}
            const showAll = (inWorld && !f1 && !inv) || this.editing;
            const disp = showAll ? '' : 'none';
            if (this._disp !== disp) { el.style.display = disp; this._disp = disp; }
            if (!showAll) return;
            // the player list opens at the top in the middle, so what is under it waits
            let tab = false; try { tab = !!Bridge.game.info.displayPlayerTab && !this.editing; } catch (e) {}
            if (this._tab !== tab) {
                this._tab = tab;
                el.classList.toggle('narrow', tab && this.box.tl.getBoundingClientRect().right > window.innerWidth / 2 - 225);
                el.classList.toggle('tab', tab);
            }
            // each readout has its own pace, and they start a little apart so they don't all land on the same frame
            const t = now(), all = this.editing || this.layoutSoon;
            if (this.layoutSoon || t - (this._insAt || 0) > 5000) { this._insAt = t; this.insets(); }
            for (let i = 0; i < huds.length; i++) {
                const o = huds[i];
                if (!all && t < (o.due || 0)) continue;
                o.due = t + (o.due ? o.every || 100 : i * 9);
                const on = this.active(o);
                let html = null;
                if (on) { try { html = o.render ? o.render(this.editing) : null; } catch (e) { html = null; } }
                if ((html == null || html === '') && this.editing && on) html = `<span class="yt-dim">${esc(o.label || o.id)}</span>`;
                if (html == null || html === '') { if (o.el) { o.el.remove(); o.el = null; } continue; }
                if (!o.el) { o.el = h(`<div class="yt-hel${o.bg !== false ? ' bg' : ''}" data-hud="${esc(o.id)}"></div>`); o.el.style.order = o.order || 50; this.place(o); }
                else if (this.layoutSoon) this.place(o);
                if (o.el.__html !== html) { o.el.innerHTML = html; o.el.__html = html; }
            }
            this.layoutSoon = false;
        },
        // room taken by Miniblox's own HUD: the hotbar strip along the bottom, the minimap in the top right and the guide for new players on the left
        insets() {
            const W = window.innerWidth, H = window.innerHeight;
            let bottom = 90, top = 8, left = 8;
            try {
                let best = 0;
                for (const x of [W / 2, W - 24]) for (const e of document.elementsFromPoint(x, H - 10)) {
                    if (e.closest && e.closest('#yeti-root')) continue;
                    const r = e.getBoundingClientRect();
                    if (r.top > H * 0.55 && r.height < H * 0.4 && r.bottom >= H - 2) best = Math.max(best, H - r.top);
                }
                if (best) bottom = best + 6;
            } catch (e) { /* keep the default */ }
            try {
                const s = _settings;
                if (s && s.showMinimap && s.showMinimap.value) top = Math.round((+s.minimapSize.value || 160) * ((+s.guiScale.value || 100) / 100)) + 20;
            } catch (e) {}
            for (const b of document.getElementsByTagName('button')) {
                if (!/^.{0,4}survival guide/i.test(b.textContent)) continue;
                const r = b.getBoundingClientRect();
                if (r.width > 60 && r.left < 60 && r.top < H * 0.6) left = r.right + 8;
            }
            for (const [k, v] of [['--yt-bot', clamp(bottom, 8, 220)], ['--yt-top', clamp(top, 8, 400)], ['--yt-left', clamp(left, 8, W * 0.5)]]) {
                const px = Math.round(v) + 'px';
                if (this[k] !== px) this.el.style.setProperty(k, this[k] = px);
            }
        },
        // CSS does the stacking, so nothing here has to be measured
        place(o) {
            const p = Store.d.hud[o.id], st = o.el.style, moved = !!(p && p.moved);
            const home = moved ? this.el : this.box[o.anchor || 'tl'];
            if (o.el.parentNode !== home) home.appendChild(o.el);
            st.zoom = p && p.s && p.s !== 1 ? p.s : '';
            st.position = moved ? 'absolute' : '';
            st.left = moved ? clamp(p.x, 0, 1) * 100 + '%' : ''; st.top = moved ? clamp(p.y, 0, 1) * 100 + '%' : '';
            st.transform = moved ? `translate(${p.ax ? -100 : 0}%,${p.ay ? -100 : 0}%)` : '';
        },
        layout() { this.layoutSoon = true; for (const o of huds) if (o.el) this.place(o); },
        edit(on) {
            this.editing = on;
            const el = this.ensure(); if (!el) return;
            el.classList.toggle('edit', on);
            if (on) {
                if (document.pointerLockElement) { try { document.exitPointerLock(); } catch (e) {} }
                if (!this.bar) {
                    this.bar = h(`<div class="yt-hudbar"><span>Drag to move, scroll to resize, right-click to turn off</span><button class="yt-btn" data-a="reset" type="button">Reset</button><button class="yt-btn go" data-a="done" type="button">Done</button></div>`);
                    swallow(this.bar);
                    this.bar.addEventListener('click', e => { const a = e.target.closest('[data-a]'); if (!a) return; if (a.dataset.a === 'done') this.edit(false); else { Store.d.hud = {}; Store.save(); this.layout(); } });
                }
                el.appendChild(this.bar);
                this.escH = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); this.edit(false); } };
                window.addEventListener('keydown', this.escH, true);
            } else {
                if (this.bar) this.bar.remove();
                if (this.escH) window.removeEventListener('keydown', this.escH, true);
            }
            this.layoutSoon = true;
        },
        at(e) { const t = this.editing && e.target.closest && e.target.closest('.yt-hel'); return t ? huds.find(x => x.el === t) : null; },
        down(e) {
            const o = !e.button && this.at(e); if (!o) return;
            e.preventDefault();
            const r = o.el.getBoundingClientRect();
            this.drag = { o, dx: e.clientX - r.left, dy: e.clientY - r.top };
        },
        move(e) {
            if (!this.drag) return;
            const { o, dx, dy } = this.drag, r = o.el.getBoundingClientRect(), W = window.innerWidth, H = window.innerHeight;
            let x = clamp(e.clientX - dx, 0, W - r.width), y = clamp(e.clientY - dy, 0, H - r.height);
            // snap to edges and centre lines
            if (Math.abs(x) < 8) x = 0; if (Math.abs(W - r.width - x) < 8) x = W - r.width;
            if (Math.abs(x + r.width / 2 - W / 2) < 8) x = W / 2 - r.width / 2;
            if (Math.abs(y) < 8) y = 0; if (Math.abs(H - r.height - y) < 8) y = H - r.height;
            const ax = x + r.width / 2 > W / 2 ? 1 : 0, ay = y + r.height / 2 > H / 2 ? 1 : 0;
            Store.d.hud[o.id] = { s: (Store.d.hud[o.id] || {}).s, moved: true, ax, ay, x: (x + ax * r.width) / W, y: (y + ay * r.height) / H };
            this.place(o);
        }
    };
    window.addEventListener('resize', () => { HUD.layoutSoon = true; });

    // chat + cmds
    const cmds = new Map();   // name -> {fn(args, raw), help}
    const Chat = {
        hooked: null,
        local(text) {
            const g = Bridge.find();
            try { if (g && g.chat && typeof g.chat.addChat === 'function') { g.chat.addChat({ text: String(text), yeti: true }); return true; } } catch (e) {}
            toast(strip(text)); return false;
        },
        // sends a chat line or /command exactly as if typed
        send(text) {
            const g = Bridge.find(); if (!g || !g.chat) return false;
            const c = g.chat;
            try {
                if (typeof c.setInputValue === 'function') c.setInputValue(text); else c.inputValue = text;
                c.__ytBypass = true;
                c.submit(g);   // Miniblox's Enter key calls chat.submit(game); without the game it quietly does nothing
                c.__ytBypass = false;
                if (c.showInput && typeof c.closeInput === 'function') c.closeInput();
                return true;
            } catch (e) { c.__ytBypass = false; WARN('chat send', e); return false; }
        },
        open(text) { const g = Bridge.find(); try { g.chat.openWithText(text); return true; } catch (e) { return false; } },
        hook() {
            const g = Bridge.find(); if (!g || !g.chat || g.chat === this.hooked) return;
            const c = g.chat;
            if (c.__ytHooked) { this.hooked = c; return; }
            const orig = c.submit;
            if (typeof orig !== 'function') return;
            c.submit = function () {
                let v = '';
                try { v = (this.isInputCommandMode ? (this.isInputWorldEditMode ? '//' : '/') : '') + String(this.inputValue == null ? '' : this.inputValue); } catch (e) {}   // Miniblox keeps the leading / as a flag
                if (!this.__ytBypass && v.startsWith('/')) {
                    const m = v.slice(1).match(/^(\S+)\s*([\s\S]*)$/);
                    const cmd = m && cmds.get(m[1].toLowerCase());
                    if (cmd) {
                        try { if (Array.isArray(this.inputHistory)) this.inputHistory.push(v); } catch (e) {}
                        try { if (typeof this.setInputValue === 'function') this.setInputValue(''); else this.inputValue = ''; } catch (e) {}
                        try { if (typeof this.closeInput === 'function') this.closeInput(); } catch (e) {}
                        try { cmd.fn(m[2].trim().split(/\s+/).filter(Boolean), m[2]); } catch (e) { Chat.local('\\red\\' + m[1] + ': ' + e.message); }
                        return;
                    }
                }
                Events.emit('chatsend', v);
                return orig.apply(this, arguments);
            };
            c.__ytHooked = true; this.hooked = c;
        }
    };
    const Cmd = { add(name, fn, help) { cmds.set(String(name).toLowerCase(), { fn, help }); }, list: () => [...cmds.entries()] };

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    // heartbeat
    let lastWorld = null, lastInWorld = false;
    function tick() {
        Bridge.find();
        const inW = Bridge.inWorld();
        const w = inW ? Bridge.game.world : null;
        if (w !== lastWorld) { const prev = lastWorld; lastWorld = w; if (prev) Events.emit('leave', prev); if (w) Events.emit('join', w); }
        if (inW !== lastInWorld) lastInWorld = inW;
        Chat.hook();
        try { SettingsTabs.scan(); } catch (e) {}
        try { Nav.update(); } catch (e) {}
        try { Pause.update(); } catch (e) {}
        Items.check();
        Events.emit('tick');
    }
    let lastFrame = 0;
    function frame(t) {
        const dt = lastFrame ? Math.min(0.25, (t - lastFrame) / 1000) : 0;
        lastFrame = t;
        Events.emit('frame', dt, t);
        try { HUD.frame(); } catch (e) {}
        requestAnimationFrame(frame);
    }

    // asks the extension's worker something, through bridge.js. '' when nobody answers
    function askWorker(what) {
        return new Promise(res => {
            const id = Math.random().toString(36).slice(2), on = e => { if (e.source === window && e.data && e.data.yetiAnswer === id) end(e.data.data); };
            const end = v => { clearTimeout(t); window.removeEventListener('message', on); res(v || ''); }, t = setTimeout(end, 15000);   // the worker may have to wake up first
            window.addEventListener('message', on);
            window.postMessage({ yetiAsk: id, what }, location.origin);
        });
    }

    // api
    const Y = {
        version: VERSION, copyright: COPYRIGHT, licence: LICENCE, troubles, bundles: new Map(), brand: 'YetiClient',
        clamp, esc, strip, allStyles, fmt, mask: s => s, learnName() {}, h, num, now, LOG, WARN, keyId, keyLabel,
        store: Store, events: Events, on: (e, f) => Events.on(e, f), emit: (e, a, b) => Events.emit(e, a, b),
        game: () => Bridge.find(), inWorld: () => Bridge.inWorld(), playing: () => Bridge.playing(), typing: () => Bridge.typing(),
        settings: () => _settings, settingsReady: () => Game.settingsReady(), skins: () => _skins, three: () => Game.three(), src: () => Assets.src(), chunkUrl: n => Assets.chunkUrl(n), part: test => Assets.part(test),
        indexUrl: () => Assets.indexUrl(), indexReady: () => Assets.indexReady(), importModule, exportsOf,
        define: d => Mods.define(d), mods: Mods, items: Items, keys: Keys, gameKeys: GameKeys, ui: UI, menu: Menu, hud: HUD, tabs: SettingsTabs, nav: Nav, chat: Chat, cmd: Cmd, toast, offer, askWorker, icon: pxIcon, iconAlias, pause: Pause,
        // redraws everything that has icons baked in (after a theme changes iconAlias)
        restyle() { for (const b of navBtns) if (b.el) { b.el.remove(); b.el = null; } if (Pause.el) { Pause.el.remove(); Pause.el = null; } try { Nav.update(); Pause.update(); } catch (e) {} SettingsTabs.restyle && SettingsTabs.restyle(); Menu.refresh(); Events.emit('restyle'); },
        data(k, v) { if (v === undefined) return Store.d.data[k]; Store.d.data[k] = v; Store.save(); return v; },
        addBundle(b) {
            this.bundles.set(b.id, b);
            if (this.bundles.has('client')) this.brand = 'YetiClient';
            else if (this.bundles.size === 1) this.brand = b.name;
            else this.brand = 'Yeti';
            Menu.refresh();
        },
        status() {
            return { version: VERSION, bundles: [...this.bundles.keys()], brand: this.brand, game: !!Bridge.find(), inWorld: Bridge.inWorld(), settings: !!_settings,
                mods: Mods.list().map(m => m.id + (m._on ? '' : ' (off)')) };
        }
    };
    window.__YETI__ = Y;
    Y.addBundle(BUNDLE);

    // the core "mod": menu key + the two Settings tabs
    Mods.define({
        id: 'yeti', name: 'YetiClient', always: true, hiddenInMenu: true,
        keys: { menu: { label: 'Open menu', def: 'ShiftRight', ctx: 'any', down: () => { if (Menu.isOpen()) Menu.close(); else if (!Bridge.typing()) Menu.open(); } } }
    });
    SettingsTabs.add({
        id: 'yeti', label: 'YetiClient', icon: 'yeti', color: '#7fd8d0', get title() { return Y.brand; },
        render(el) {
            const top = UI.section('');
            const k = Keys.get(mods.get('yeti'), 'menu');
            top.rows.appendChild(UI.buttonsRow('Full menu', k ? keyLabel(k) + ' opens it too.' : '', [{ label: 'Open', kind: 'go', onClick: () => Menu.open() }]));
            el.appendChild(top);
            modGrid(el);
        }
    });
    Nav.add({ id: 'yeti', label: 'Yeti', icon: 'yeti', color: '#e8f6ff', order: 10, title: 'YetiClient', onClick: () => Menu.open() });

    Keys.install();
    Game.settingsReady().then(s => {
        Game.findSkins().catch(e => WARN('skins', e));
        if (s) Events.emit('settings', s);
        setTimeout(() => Items.load(), 2000);   // so the menu has its icons the first time it opens
    });
    const boot = () => { ensureRoot(); HUD.ensure(); };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true }); else boot();
    setInterval(() => { try { tick(); } catch (e) { WARN('tick', e); } }, 500);
    requestAnimationFrame(frame);
    LOG(`${Y.brand} ${VERSION}. ${COPYRIGHT}\nYou can read this code, but copying it needs permission: ${LICENCE}`);
})();
