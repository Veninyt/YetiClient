/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// Snow in the world and on the menus, icicles, and the ice / Christmas colors for the Yeti menu
(function () {
    'use strict';
    const Y = window.__YETI__;
    if (!Y || Y.__snow) return;
    Y.__snow = true;

    // pixel art
    const svgUrl = (w, hh, rects) => 'url("data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${hh}" width="${w}" height="${hh}" shape-rendering="crispEdges">${rects}</svg>`) + '")';
    // a lumpy drift of snow, 32 px wide, tiled along the top of a button or window
    const CAP = (() => {
        const hts = [3, 4, 4, 5, 5, 4, 3, 3, 4, 5, 6, 6, 5, 4, 3, 3, 3, 4, 4, 5, 4, 4, 3, 3, 4, 5, 5, 6, 5, 4, 4, 3];
        let r = '';
        hts.forEach((v, x) => {
            r += `<rect x="${x}" y="${7 - v}" width="1" height="${v}" fill="#f4f8ff"/>`;
            r += `<rect x="${x}" y="6" width="1" height="1" fill="#c9dcf2"/>`;   // shade on the underside
            if (v >= 5 && x % 3 === 0) r += `<rect x="${x}" y="${7 - v}" width="1" height="1" fill="#ffffff"/>`;
        });
        return svgUrl(32, 7, r);
    })();
    // icicles of different lengths, hanging from an edge; 40 px wide, 12 tall
    const ICE = (() => {
        let r = '<rect x="0" y="0" width="40" height="1" fill="#eaf4ff"/>';
        for (const [x, w, len] of [[1, 3, 8], [6, 2, 4], [10, 3, 11], [15, 2, 5], [19, 3, 7], [24, 2, 3], [28, 3, 10], [33, 2, 6], [37, 2, 4]]) {
            for (let y = 0; y < len; y++) {
                const ww = Math.max(1, Math.round(w * (1 - y / len)));
                r += `<rect x="${x}" y="${y}" width="${ww}" height="1" fill="#cfe6fb"/><rect x="${x}" y="${y}" width="1" height="1" fill="#ffffff"/>`;
            }
            r += `<rect x="${x}" y="${len}" width="1" height="1" fill="#9cc7ea"/>`;
        }
        return svgUrl(40, 12, r);
    })();
    // a string of lights: wire plus bulbs in two sets that blink in turn
    const wire = c => svgUrl(48, 8, `<rect x="0" y="2" width="48" height="1" fill="${c}"/><rect x="11" y="1" width="2" height="1" fill="${c}"/><rect x="35" y="3" width="2" height="1" fill="${c}"/>`);
    const bulb = (x, c, hi) => `<rect x="${x}" y="3" width="2" height="1" fill="#2a2a2a"/><rect x="${x}" y="4" width="2" height="3" fill="${c}"/><rect x="${x}" y="4" width="1" height="1" fill="${hi}"/>`;
    const lights2 = (a, b) => svgUrl(48, 8, bulb(5, a[0], a[1]) + bulb(29, b[0], b[1]));
    const lights3 = (a, b) => svgUrl(48, 8, bulb(17, a[0], a[1]) + bulb(41, b[0], b[1]));

    const CSS = `
/* YetiClient, (c) 2026 Venin. All rights reserved. */
html.yt-ice .yt-dlg,html.yt-xmas .yt-dlg{border-color:rgba(220,238,255,.55)}
html.yt-snowy .yt-dlg::before{content:'';position:absolute;left:-6px;right:-6px;top:-15px;height:16px;background:${CAP} repeat-x 0 0/64px 14px;image-rendering:pixelated;pointer-events:none;z-index:2}
html.yt-snowy .yt-dlg::after{content:'';position:absolute;left:0;right:0;bottom:-25px;height:24px;background:${ICE} repeat-x 0 0/80px 24px;image-rendering:pixelated;pointer-events:none;z-index:2}
.yt-lights,.yt-lights::before,.yt-lights::after{position:absolute;left:0;right:0;top:0;height:16px;background-repeat:repeat-x;background-size:96px 16px;image-rendering:pixelated;pointer-events:none}
.yt-lights{top:-3px;z-index:3;background-image:${wire('#1c3a22')}}
.yt-lights::before,.yt-lights::after{content:'';animation:yt-blink 1.4s steps(1) infinite}
.yt-lights::after{animation-delay:.7s}
.yt-lights::before{background-image:${lights2(['#e8433b', '#ffb0a8'], ['#f2c84b', '#fff2b8'])}}
.yt-lights::after{background-image:${lights3(['#3fbf5a', '#b8f5c4'], ['#4aa8ff', '#c4e4ff'])}}
html.yt-ice .yt-lights{background-image:${wire('#2f4a66')}}
html.yt-ice .yt-lights::before{background-image:${lights2(['#eaf6ff', '#ffffff'], ['#8fc8f2', '#e2f3ff'])}}
html.yt-ice .yt-lights::after{background-image:${lights3(['#bfe2fa', '#ffffff'], ['#5fa8e0', '#d4ecff'])}}
@keyframes yt-blink{0%{opacity:1}50%{opacity:.35}}
html.yt-ice .yt-side button.on,html.yt-ice .yt-tabs button.on{background:rgba(96,158,210,.5)}
html.yt-ice .yt-btn.go{background:rgba(70,140,200,.62)}
html.yt-ice .yt-in:focus{border-color:rgba(160,212,250,.95)}
html.yt-ice .yt-sec{border-color:rgba(190,222,250,.32)}
html.yt-xmas .yt-side button.on,html.yt-xmas .yt-tabs button.on{background:rgba(178,34,34,.5)}
html.yt-xmas .yt-btn.go{background:rgba(31,122,62,.6)}
html.yt-xmas .yt-in:focus{border-color:rgba(214,59,53,.9)}
.yt-cap::before{content:'';position:absolute;left:calc(-1*var(--yt-cb,0px));right:calc(-1*var(--yt-cb,0px));top:calc(-7px - var(--yt-cb,0px));height:10px;background:${CAP} repeat-x 0 0/46px 10px;image-rendering:pixelated;pointer-events:none;z-index:1}
.yt-cap.yt-cap-in::before{top:-2px}
.yt-cap.yt-cap-s::before{top:calc(-5px - var(--yt-cb,0px));height:7px;background-size:32px 7px}
.yt-cap.yt-cap-l::before{top:calc(-11px - var(--yt-cb,0px));height:14px;background-size:64px 14px}
.yt-icy::after{content:'';position:absolute;left:0;right:0;top:100%;height:18px;background:${ICE} repeat-x 0 0/60px 18px;image-rendering:pixelated;pointer-events:none;z-index:1}
#yt-snow{position:fixed;inset:0;width:100vw;height:100vh;pointer-events:none;z-index:2147481500}
#yt-ice{position:fixed;left:0;right:0;top:0;height:30px;background:${ICE} repeat-x 0 0/100px 30px;image-rendering:pixelated;pointer-events:none;z-index:2147481400;display:none}
`;
    function addCss() {
        let st = document.getElementById('yt-snow-css');
        if (!st) { st = document.createElement('style'); st.id = 'yt-snow-css'; (document.head || document.documentElement).appendChild(st); }
        if (st.textContent !== CSS) st.textContent = CSS;
    }

    // snowfall on the menus
    let cv = null, ctx = null, flakes = [], raf = 0, lastT = 0, W = 0, H = 0, dpr = 1, pile = [], pileTo = [];
    const COL = 6, PILE_MAX = 15;
    function canvas() {
        if (cv && cv.isConnected) return cv;
        if (!document.body) return null;
        cv = document.getElementById('yt-snow') || document.createElement('canvas');
        cv.id = 'yt-snow';
        if (!cv.isConnected) document.body.appendChild(cv);
        ctx = cv.getContext('2d');
        size();
        return cv;
    }
    function size() {
        if (!cv) return;
        dpr = Math.min(2, window.devicePixelRatio || 1); W = innerWidth; H = innerHeight;
        cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr);
        const n = Math.ceil(W / COL) + 1;
        pile = new Array(n).fill(0);
        // the shape the drift grows towards: two slow waves plus a little noise
        pileTo = Array.from({ length: n }, (_, i) => PILE_MAX * (0.45 + 0.3 * Math.sin(i * 0.05) + 0.2 * Math.sin(i * 0.13 + 2) + Math.random() * 0.12));
    }
    window.addEventListener('resize', size);
    function spawn(f, top) {
        const z = Math.random();   // 0 far ... 1 near
        f.x = Math.random() * (W + 40) - 20;
        f.y = top ? -8 - Math.random() * 30 : Math.random() * H;
        f.s = z > 0.85 ? 5 : z > 0.5 ? 4 : z > 0.2 ? 3 : 2;
        f.vy = 16 + z * 40;
        f.sw = 6 + Math.random() * 16; f.ph = Math.random() * 6.283; f.fr = 0.35 + Math.random() * 0.8;
        f.a = 0.4 + z * 0.5;
        return f;
    }
    const count = () => Math.round(Math.min(320, W * H / 7000) * (mod.o.amount / 100));
    function draw(t) {
        raf = 0;
        if (!menuSnow()) { stop(); return; }
        raf = requestAnimationFrame(draw);
        const dt = lastT ? Math.min(0.05, (t - lastT) / 1000) : 0; lastT = t;
        const n = count();
        while (flakes.length < n) flakes.push(spawn({}, false));
        if (flakes.length > n) flakes.length = n;
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        ctx.clearRect(0, 0, W, H);
        ctx.fillStyle = '#fff';
        const tt = t / 1000, piling = mod.o.pile;
        for (const f of flakes) {
            f.y += f.vy * dt;
            const x = f.x + Math.sin(tt * f.fr + f.ph) * f.sw, i = Math.max(0, Math.min(pile.length - 1, Math.floor(x / COL)));
            if (f.y > H - pile[i]) {
                if (piling) for (let k = -2; k <= 2; k++) { const j = i + k; if (j >= 0 && j < pile.length && pile[j] < pileTo[j]) pile[j] = Math.min(pileTo[j], pile[j] + (k ? 0.7 : 1.4) * f.s / 3); }
                spawn(f, true); continue;
            }
            ctx.globalAlpha = f.a;
            ctx.fillRect(Math.round(x), Math.round(f.y), f.s, f.s);
        }
        ctx.globalAlpha = 1;
        if (piling) {
            for (let i = 0; i < pile.length; i++) {
                const hh = Math.round(pile[i]); if (hh < 1) continue;
                ctx.fillStyle = '#eef4ff'; ctx.fillRect(i * COL, H - hh, COL, hh);
                ctx.fillStyle = '#ffffff'; ctx.fillRect(i * COL, H - hh, COL, 2);
                if (hh > 7) { ctx.fillStyle = '#d3e2f5'; ctx.fillRect(i * COL, H - 3, COL, 3); }
            }
        }
    }
    function start() { if (raf || !canvas()) return; cv.style.display = ''; lastT = 0; raf = requestAnimationFrame(draw); }
    function stop() { if (raf) cancelAnimationFrame(raf); raf = 0; if (cv) { if (ctx) ctx.clearRect(0, 0, cv.width, cv.height); cv.style.display = 'none'; } pile.fill(0); }

    // it snows over the menus: the main menu, the Game Menu and the Yeti menu
    const onMenu = () => !Y.inWorld() || (Y.pause && Y.pause.isOpen());
    function menuSnow() {
        if (!mod._on || document.hidden || !mod.o.menus) return false;
        return Y.menu.isOpen() || onMenu();
    }

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    // snow in the world
    // Miniblox already draws falling snow in cold biomes when it rains, stopping at roofs. This makes every column
    // near you a snowy one, using that same effect, so it falls outside and not through your ceiling.
    let weatherOf = null;
    const worldSnow = () => !!(mod && mod._on && mod.o.world);
    function topOf(chunk, x, z, pos) {
        const cells = chunk.cells;
        for (let i = cells.length - 1; i >= 0; i--) {
            const c = cells[i]; if (!c || c.isEmpty()) continue;
            for (let y = (i << 4) + 15; y >= i << 4; y--) { pos.setInt(x, y, z); if (chunk.getBlockState(pos).block.getLightOpacity() !== 0) return y + 1; }
        }
        return 0;
    }
    // Better flakes. They sit on the same sheets Miniblox draws its snow on, so it's still one draw call. To keep it
    // cheap the drifting is worked out per corner, and a pixel only looks at the picture once ("Detailed") or twice.
    const FLAKES = [
        [1, ['#']], [1, ['##', '##']],
        [2, ['.#.', '###', '.#.']], [2, ['#.#', '.#.', '#.#']], [2, ['.##.', '####', '####', '.##.']],
        [3, ['..#..', '#.#.#', '.###.', '#.#.#', '..#..']], [3, ['#..#..#', '.#.#.#.', '..###..', '#######', '..###..', '.#.#.#.', '#..#..#']], [3, ['...#...', '.#.#.#.', '..###..', '###.###', '..###..', '.#.#.#.', '...#...']]
    ];
    const SHEET_W = 64, SHEET_H = 256;   // one block wide, four blocks tall
    function flakeSheet() {
        let seed = 7;
        const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
        const cv = document.createElement('canvas'); cv.width = SHEET_W; cv.height = SHEET_H;
        const c = cv.getContext('2d'), img = c.createImageData(SHEET_W, SHEET_H), d = img.data;
        for (let i = 3; i < d.length; i += 4) d[i] = 255;
        // red: all sizes together. green: small ones. blue: big ones, they get their own speed with "Very detailed"
        for (const [ch, sizes] of [[0, [[3, 4], [2, 14], [1, 34]]], [1, [[2, 16], [1, 40]]], [2, [[3, 7]]]]) {
            const taken = [];
            for (const [size, n] of sizes) {
                const kinds = FLAKES.filter(f => f[0] === size);
                for (let i = 0, tries = 0; i < n && tries < 400; tries++) {
                    const art = kinds[Math.floor(rnd() * kinds.length)][1], w = art[0].length;
                    const x = 1 + Math.floor(rnd() * (SHEET_W - w - 2)), y = Math.floor(rnd() * SHEET_H);
                    if (taken.some(t => Math.abs(t[0] - x) < 9 && Math.min(Math.abs(t[1] - y), SHEET_H - Math.abs(t[1] - y)) < 12)) continue;
                    taken.push([x, y]); i++;
                    const v = Math.round((size === 1 ? 130 : 180) + rnd() * 75);
                    art.forEach((row, dy) => { for (let dx = 0; dx < w; dx++) if (row[dx] === '#') d[((y + dy) % SHEET_H * SHEET_W + x + dx) * 4 + ch] = v; });
                }
            }
        }
        c.putImageData(img, 0, 0);
        return cv;
    }
    // the time only goes in through fract() of things that are the same for a whole sheet, so nothing jumps inside one
    const FLAKE_VS = `
  attribute float phase;
  uniform float uTime;
  varying vec2 vA;
  varying vec2 vB;
  void main() {
    float turn = phase * 6.2831;
    float fast = 0.17 + 0.1 * fract(phase * 5.0), gust = 0.06 + 0.05 * sin(uTime * 0.31 + turn);
    vA = vec2(uv.x + phase * 7.0 + gust * sin(uTime * 0.9 + turn + uv.y * 0.35), uv.y + phase * 3.0 + fract(uTime * fast));
    vB = vec2(uv.x + phase * 13.0 + 2.0 * gust * sin(uTime * 0.6 + turn * 2.0 + uv.y * 0.3), uv.y + phase * 11.0 + fract(uTime * fast * 0.7));
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
    const FLAKE_FS = `
  uniform sampler2D map;
  uniform float uOpacity;
  uniform vec3 uTint;
  varying vec2 vA;
  varying vec2 vB;
  void main() {
#ifdef BIG
    float s = max(texture2D(map, vA).g, texture2D(map, vB).b);
#else
    float s = texture2D(map, vA).r;
#endif
    if (s < 0.05) discard;
    s *= clamp(1.0 / gl_FragCoord.w - 0.8, 0.0, 1.0);
    gl_FragColor = vec4(uTint, min(1.0, s * uOpacity * 1.3));
  }
`;
    let better = null;   // { layer, plain, more, most }
    function swapFlakes(w) {
        const l = w.snow, kind = worldSnow() && mod.o.detail !== 'normal' ? mod.o.detail : 'plain';
        if (better && better.layer !== l) better = null;
        if (!better) {
            if (kind === 'plain') return;
            const plain = l.mesh.material, map = plain.uniforms.map.value;
            const tex = new map.constructor(flakeSheet());
            tex.wrapS = tex.wrapT = 1000; tex.magFilter = 1003; tex.minFilter = 1004;   // repeat, and always one look at one pixel
            tex.needsUpdate = true;
            const make = defines => new plain.constructor({ defines, uniforms: Object.assign({}, plain.uniforms, { map: { value: tex } }),
                vertexShader: FLAKE_VS, fragmentShader: FLAKE_FS, transparent: true, depthWrite: false, side: plain.side });
            better = { layer: l, plain, more: make({}), most: make({ BIG: 1 }) };
        }
        const now = l.mesh.material, want = better[kind];
        if (want && now !== want) { want.visible = now.visible; l.mesh.material = want; }
    }

    function patchWeather() {
        const g = Y.game(), w = g && g.gameScene && g.gameScene.weather;
        if (!w || w === weatherOf) return;
        weatherOf = w;
        if (w.__ytSnow || typeof w.update !== 'function' || typeof w.rebuild !== 'function' || typeof w.computeColumn !== 'function' || !w.snow || !w.snow.uniforms || !w.scratch) return;
        const upd = w.update, comp = w.computeColumn;
        let was = false, lx = NaN, ly = NaN, lz = NaN, lastAt = 0, bad = false;
        w.computeColumn = function (world, x, z, y, tick, key) {
            const d = comp.apply(this, arguments);
            if (d && worldSnow() && d.kind !== 2) {
                try { this.scratch.setInt(x, y, z); d.surface = topOf(world.getChunk(this.scratch), x, z, this.scratch); d.kind = 2; } catch (e) { /* leave it dry */ }
            }
            return d;
        };
        w.update = function () {
            const on = worldSnow();
            if (on !== was) { was = on; try { this.columnCache.clear(); } catch (e) {} lx = NaN; }
            upd.apply(this, arguments);
            try { swapFlakes(this); } catch (e) { if (!bad) { bad = true; Y.WARN('snowflakes', e); } }
            if (!on) return;
            try {
                const g2 = this.gameScene.game, world = g2.world, p = g2.player;
                if (!world || !p || !p.pos) return;
                const raining = typeof world.getRainStrength === 'function' ? world.getRainStrength(1) : 0;
                if (!(raining > 0)) {
                    const x = Math.floor(p.pos.x), y = Math.floor(p.pos.y), z = Math.floor(p.pos.z), now = performance.now();
                    if (x !== lx || y !== ly || z !== lz || now - lastAt > 1000) { this.rebuild(x, y, z, typeof this.sheetRadius === 'function' ? this.sheetRadius() : 6); lx = x; ly = y; lz = z; lastAt = now; }
                    this.rain.mesh.visible = false;
                    this.snow.mesh.visible = this.snow.vertCount > 0;
                    this.snow.uniforms.uTime.value = now / 1000;
                    // darker at night, like Miniblox does it when it really snows
                    const sun = this.gameScene.sun && this.gameScene.sun.sunIntensity, day = sun ? 0.18 + 0.82 * Math.max(0, Math.min(1, sun.value)) : 1;
                    this.snow.uniforms.uTint.value.setScalar(0.55 + 0.45 * day);
                }
                this.snow.uniforms.uOpacity.value = Math.min(0.9, 0.45 * mod.o.amount / 100);
            } catch (e) {}
        };
        w.__ytSnow = true;
    }

    // snow and ice on things
    const marks = new Map();   // element -> {cls: [...]}
    function setMark(el, cls) {
        const want = cls.filter(Boolean), had = marks.get(el);
        if (had && had.join() === want.join() && el.classList.contains(want[0])) return;   // React drops our classes when it restyles a button
        if (had) el.classList.remove(...had);
        el.classList.add(...want);
        marks.set(el, want);
    }
    function clearMark(el) { const c = marks.get(el); if (c) { el.classList.remove(...c); el.style.removeProperty('--yt-cb'); if (el.dataset.ytPos) { el.style.position = ''; delete el.dataset.ytPos; } } marks.delete(el); }
    // adds the drift, unless the element already uses ::before; makes room for it to sit on the top edge
    function cap(el, size) {
        if (!marks.has(el)) {
            const cs = getComputedStyle(el);
            if (getComputedStyle(el, '::before').content !== 'none') return false;
            if (cs.position === 'static') { el.style.position = 'relative'; el.dataset.ytPos = '1'; }
            el.style.setProperty('--yt-cb', cs.borderTopWidth || '0px');
            el.__ytClip = cs.overflow !== 'visible' || cs.clipPath !== 'none';
            el.__ytIce = !el.__ytClip && getComputedStyle(el, '::after').content === 'none';   // asked once, before ours is there
        }
        setMark(el, ['yt-cap', el.__ytClip ? 'yt-cap-in' : '', size === 's' ? 'yt-cap-s' : size === 'l' ? 'yt-cap-l' : '', size === 'l' && el.__ytIce ? 'yt-icy' : '']);
        return true;
    }
    const big = (b, w, hh) => { const r = b.getBoundingClientRect(); return r.width >= w && r.height >= hh && r.bottom > 0 && r.top < innerHeight && r.right > 0 && r.left < innerWidth; };
    // Miniblox's cards and panels on the main menu: boxes with a border. Checked once per element, since the page is big.
    const boxy = new WeakMap();
    function isPanel(e) {
        let v = boxy.get(e);
        if (v === undefined) { const s = getComputedStyle(e); v = s.borderTopStyle === 'solid' && parseFloat(s.borderTopWidth) >= 1 && parseFloat(s.borderBottomWidth) >= 1; boxy.set(e, v); }
        return v;
    }
    let panels = [], panelsAt = 0;
    function menuPanels() {
        if (Date.now() - panelsAt > 2046) { panelsAt = Date.now(); panels = [...document.querySelectorAll('.titleTile,div')].filter(e => (e.classList.contains('titleTile') || (e.offsetWidth >= 300 && e.offsetHeight >= 60 && e.offsetHeight < innerHeight * 0.8 && isPanel(e)))); }
        return panels.filter(e => e.isConnected && big(e, 100, 50));
    }
    function targets() {
        const out = new Map();
        if (!mod._on || !mod.o.caps) return out;
        for (const b of document.querySelectorAll('[data-yeti-nav],[data-yeti-esc]')) out.set(b, '');
        const inYeti = e => e.closest('#yeti-root,#yeti-hud,.ytm-root');
        // Miniblox windows get a deep drift and icicles; the small buttons inside them stay clean
        const windows = [...document.querySelectorAll('.chakra-modal__content,.chakra-dialog__content')].filter(e => big(e, 200, 100) && !inYeti(e));
        for (const w of windows) out.set(w, 'l');
        const inWindow = e => windows.some(w => w.contains(e));
        let dead = false; try { dead = Y.inWorld() && !!Y.game().info.showDeathScreen; } catch (e) {}
        if (onMenu() || dead) {
            // main menu, Game Menu and the death screen: every proper button
            for (const b of document.querySelectorAll('button,a.chakra-button')) if (big(b, 80, 26) && b.textContent.trim() && !inWindow(b) && !inYeti(b)) out.set(b, '');
            for (const e of document.querySelectorAll('.ytm-tile .im')) if (big(e, 100, 50)) out.set(e, '');   // our own main menu: the pictures
            if (!Y.inWorld()) for (const e of menuPanels()) if (!inWindow(e) && !inYeti(e)) out.set(e, '');
        } else if (Y.inWorld()) {
            const bar = document.querySelector('[data-bottom-hud] .hotbar') || document.querySelector('[data-hotbar]') || hotbar();
            if (bar) out.set(bar, 's');
            // an open inventory or chest
            let open = false; try { open = Y.game().info.menus.isOpen('inventory'); } catch (e) {}
            if (open) { const w = [...document.querySelectorAll('div')].find(e => e.offsetWidth >= 300 && e.offsetWidth < innerWidth * 0.9 && e.offsetHeight >= 200 && isPanel(e) && !inYeti(e) && !e.closest('.yt-cpanel') && big(e, 300, 200) && getComputedStyle(e).visibility === 'visible'); if (w) out.set(w, 'l'); }
        }
        for (const e of document.querySelectorAll('#yeti-hud .yt-hel.bg')) if (e.offsetWidth) out.set(e, 's');
        return out;
    }
    let bar = null;
    // Miniblox's hotbar: the row of 9 equal slots along the bottom of the screen
    function hotbar() {
        if (bar && bar.isConnected && bar.offsetWidth) return bar;
        bar = null;
        const root = document.querySelector('[data-bottom-hud]'); if (!root) return null;
        for (const e of root.querySelectorAll('div')) if (e.children.length === 9 && big(e, 200, 20) && [...e.children].every(c => Math.abs(c.offsetWidth - e.children[0].offsetWidth) < 3)) { bar = e; break; }
        return bar;
    }
    function capAll() {
        const t = targets();
        for (const el of [...marks.keys()]) if (!t.has(el) || !el.isConnected) clearMark(el);
        for (const [el, sz] of t) cap(el, sz);
    }
    function ice() {
        let e = document.getElementById('yt-ice');
        const on = mod._on && mod.o.ice && onMenu() && !document.hidden;
        if (!e) { if (!on || !document.body) return; e = document.createElement('div'); e.id = 'yt-ice'; document.body.appendChild(e); }
        e.style.display = on ? 'block' : 'none';
    }
    function lights() {
        const d = Y.menu.el && Y.menu.el.querySelector('.yt-dlg');
        if (!d) return;
        let l = d.querySelector(':scope > .yt-lights');
        if (mod._on && mod.o.lights) { if (!l) d.appendChild(Object.assign(document.createElement('div'), { className: 'yt-lights' })); }
        else if (l) l.remove();
    }

    function apply() {
        const on = mod._on, c = document.documentElement.classList;
        c.toggle('yt-snowy', on);
        c.toggle('yt-ice', on && mod.o.look === 'ice');
        c.toggle('yt-xmas', on && mod.o.look === 'xmas');
        const hat = on && mod.o.hat;
        if (!!Y.iconAlias.yeti !== hat) { if (hat) Y.iconAlias.yeti = 'yetiXmas'; else delete Y.iconAlias.yeti; Y.restyle(); }
        step();
    }
    function step() {
        capAll(); lights(); ice(); patchWeather();
        if (menuSnow()) start(); else if (raf) stop();
    }

    const mod = Y.define({
        id: 'snow', name: 'Snow Theme', item: 'snowball', cat: 'visual', defaultOn: false,
        desc: 'Snow in the world and all over the menus.',
        options: [
            { id: 'world', label: 'Snow in the world', type: 'bool', def: true },
            { id: 'detail', label: 'Snowflakes', desc: 'For the snow in the world.', type: 'select', def: 'normal', choices: [['normal', 'Miniblox\'s'], ['more', 'Detailed'], ['most', 'Very detailed']] },
            { id: 'menus', label: 'Snow on the menus', type: 'bool', def: true },
            { id: 'pile', label: 'Let it pile up', type: 'bool', def: true },
            { id: 'amount', label: 'How much snow', type: 'range', min: 20, max: 200, step: 10, def: 100, fmt: v => v + '%' },
            { id: 'caps', label: 'Snow on buttons and the HUD', type: 'bool', def: true },
            { id: 'ice', label: 'Icicles', type: 'bool', def: true },
            { id: 'look', label: 'Yeti menu colors', type: 'select', def: 'ice', choices: [['ice', 'Icy blue'], ['xmas', 'Christmas'], ['none', 'Normal']] },
            { id: 'lights', label: 'Fairy lights on the Yeti menu', type: 'bool', def: true },
            { id: 'hat', label: 'Santa hat on the Yeti', type: 'bool', def: true }
        ],
        enable() { addCss(); queueMicrotask(apply); },   // Y.define calls this before `mod` is assigned
        disable() { apply(); },
        onOption() { apply(); }
    });
    Y.on('tick', () => { if (mod._on) step(); });
    Y.on('menu', () => { if (mod._on) step(); });
    document.addEventListener('visibilitychange', () => { if (mod._on) step(); });
})();
