/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// Hitboxes, crosshair and health bars. Only changes what you see, hits are left alone.
(function () {
    'use strict';
    const Y = window.__YETI__;
    if (!Y || Y.__combat) return;
    Y.__combat = true;
    const { num, clamp } = Y;
    const G = () => Y.game();
    const P = () => { const g = G(); return g && g.player; };
    const now = () => performance.now();

    // pieces of the game, found by shape
    const X = { hb: null, tags: null, tried: 0 };
    async function find() {
        if (X.hb && X.tags) return;
        if (Date.now() - X.tried < 4000) return;
        X.tried = Date.now();
        try {
            const ns = await Y.importModule(await Y.indexReady());
            for (const v of Y.exportsOf(ns)) {
                if (!v || typeof v !== 'object') continue;
                try {
                    if (!X.hb && 'showHitboxes' in v && 'hidePlayers' in v) X.hb = v;
                    else if (!X.tags && v.current instanceof Map && v.next instanceof Map && typeof v.submit === 'function') X.tags = v;
                } catch (e) {}
            }
        } catch (e) { /* try again on the next world */ }
    }
    find();
    Y.on('join', find);

    // who can be hit
    const isPlayer = e => !!(e && e.profile);
    const health = e => { try { if (typeof e.getHealth === 'function') return num(e.getHealth(), NaN); } catch (er) {} return num(e && e.health, NaN); };
    const maxHealth = e => { try { if (typeof e.getMaxHealth === 'function') return num(e.getMaxHealth(), 20); } catch (er) {} return num(e && e.maxHealth, 20) || 20; };
    const absorb = e => { try { if (typeof e.getAbsorptionAmount === 'function') return num(e.getAbsorptionAmount(), 0); } catch (er) {} return num(e && e.absorptionAmount, 0); };
    function hittable(e, me) {
        if (!e || !me || e.id === me.id || e.dead) return false;
        try { if (typeof e.canBeCollidedWith === 'function' && !e.canBeCollidedWith()) return false; } catch (er) {}
        try { if (e.mode && e.mode.isSpectator && e.mode.isSpectator()) return false; } catch (er) {}
        const hp = health(e);
        return !(hp <= 0);
    }
    // the game's reach: 5 in creative, otherwise what the held item allows (at least 3), never past the 4.5 pick ray
    function reachOf(p) {
        try { if (p.abilities && p.abilities.creative) return 5; } catch (e) {}
        let r = 0;
        try { const s = p.inventory.getCurrentItem(); if (s && s.item && typeof s.item.getAttackReach === 'function') r = num(s.item.getAttackReach(), 0); } catch (e) {}
        return Math.min(4.5, Math.max(3, r));
    }
    function eyeOf(p) {
        let h = 1.62;
        try { if (typeof p.getEyeHeight === 'function') h = num(p.getEyeHeight(), 1.62); } catch (e) {}
        return { x: p.pos.x, y: p.pos.y + h, z: p.pos.z };
    }
    // distance from a point to a box w wide and h tall standing at (x, y, z)
    function boxDist(e, x, y, z, w, h) {
        const hw = w / 2;
        const dx = Math.max(x - hw - e.x, 0, e.x - x - hw), dy = Math.max(y - e.y, 0, e.y - y - h), dz = Math.max(z - hw - e.z, 0, e.z - z - hw);
        return Math.sqrt(dx * dx + dy * dy + dz * dz);
    }
    function targeted(me) {
        try { const o = G().controller.objectMouseOver, e = o && o.entity; return e && hittable(e, me) ? e : null; } catch (er) { return null; }
    }
    // this frame's view of the fight, worked out at most once per frame
    const F = { t: -1, me: null, eye: null, reach: 3, target: null, byPos: new Map() };
    function frameState() {
        const t = now();
        if (t - F.t < 6) return F;
        F.t = t; F.byPos.clear(); F.me = null; F.target = null;
        const g = G(), p = g && g.player;
        if (!p || !p.pos || !Y.inWorld()) return F;
        F.me = p; F.eye = eyeOf(p); F.reach = reachOf(p); F.target = targeted(p);
        try { for (const e of g.world.entities.values()) if (e && e.mesh) F.byPos.set(e.mesh.position, e); } catch (e) {}
        return F;
    }
    const hexRgb = c => { const m = /^#?([0-9a-f]{6})$/i.exec(String(c || '')); const n = m ? parseInt(m[1], 16) : 0xffffff; return [(n >> 16 & 255) / 255, (n >> 8 & 255) / 255, (n & 255) / 255]; };

    // combat hitboxes
    const HB = { r: null, col: null, rgb: { base: [1, 1, 1], reach: [1, 0.13, 0.13], aim: [1, 0.13, 0.13] } };
    function hbColors() { HB.rgb = { base: hexRgb(hb.o.base), reach: hexRgb(hb.o.color), aim: hexRgb(hb.o.aim ? hb.o.aimColor : hb.o.color) }; }
    function colorFor(pos, w, h) {
        const base = hb && hb._on ? HB.rgb.base : null;
        if (!hb || !hb._on) return null;
        const f = frameState();
        const e = F.byPos.get(pos);
        if (!f.me || !e || !hittable(e, f.me) || (hb.o.players && !isPlayer(e))) return base;
        if (e === f.target) return HB.rgb.aim;
        return boxDist(f.eye, pos.x, pos.y, pos.z, w, h) <= f.reach ? HB.rgb.reach : base;
    }
    // gives Miniblox's hitbox renderer a color per box. Its submit/commit/grow are wrapped on the one instance.
    function hbPatch() {
        const g = G(), r = g && g.gameScene && g.gameScene.debugHitboxRenderer;
        if (!r) return false;
        if (r.__yt) { HB.r = r; return r.__yt === true; }
        const proto = Object.getPrototypeOf(r), names = Object.getOwnPropertyNames(proto).filter(n => n !== 'constructor');   // the constructor's text is the whole class
        const src = n => { try { return typeof proto[n] === 'function' ? String(proto[n]) : ''; } catch (e) { return ''; } };
        const commit = names.find(n => /instanceCount\s*=\s*this\.count/.test(src(n)));
        const grow = names.find(n => /this\.capacity\s*\*\s*2/.test(src(n)));
        const mat = r.object && r.object.material;
        if (!commit || !mat || typeof mat.vertexShader !== 'string' || typeof r.submit !== 'function' || !r.offsets) { r.__yt = 'no'; Y.WARN('combat hitboxes: Miniblox changed its hitbox renderer'); return false; }
        const vs = mat.vertexShader.replace(/void\s+main\s*\(\s*\)\s*\{/, 'attribute vec3 ytColor;\nvarying vec3 vYtColor;\nvoid main() {\n  vYtColor = ytColor;');
        if (vs === mat.vertexShader) { r.__yt = 'no'; return false; }
        const fs = 'uniform vec3 color;\nvarying vec3 vYtColor;\nvoid main() { gl_FragColor = vec4(vYtColor, 1.0); }';
        const Attr = r.offsets.constructor;
        const make = cap => { const a = new Attr(new Float32Array(cap * 3).fill(1), 3); try { a.setUsage(r.offsets.usage); } catch (e) {} return a; };
        HB.col = make(r.capacity);
        r.geometry.setAttribute('ytColor', HB.col);
        mat.vertexShader = vs; mat.fragmentShader = fs; mat.needsUpdate = true;
        const submit = r.submit;
        r.submit = function (pos, w, h) {
            const i = this.count;
            submit.call(this, pos, w, h);
            let c = null;
            try { c = colorFor(pos, w, h); } catch (e) { /* draw it plain */ }
            if (!c) { const u = mat.uniforms && mat.uniforms.color && mat.uniforms.color.value; c = u ? [u.r, u.g, u.b] : [1, 1, 1]; }
            const a = HB.col.array, k = i * 3;
            a[k] = c[0]; a[k + 1] = c[1]; a[k + 2] = c[2];
        };
        if (grow) {
            const og = proto[grow];
            r[grow] = function () { og.call(this); const n = make(this.capacity); n.array.set(HB.col.array.subarray(0, Math.min(HB.col.array.length, n.array.length))); HB.col = n; this.geometry.setAttribute('ytColor', n); };
        }
        const oc = proto[commit];
        r[commit] = function () { oc.call(this); if (this.count > 0) { try { HB.col.addUpdateRange(0, this.count * 3); } catch (e) { /* older three */ } HB.col.needsUpdate = true; } };
        r.__yt = true; HB.r = r;
        return true;
    }
    function showingHitboxes() { try { return !!(X.hb && (X.hb.showHitboxes || X.hb.debug)); } catch (e) { return false; } }
    /** Goes through Miniblox's setting. Flipping the renderer alone only reaches the players standing there right now:
     *  anyone who respawns or walks back into view gets a new model, and that one reads the setting. */
    function setHitboxes(on) {
        const s = Y.settings();
        try { if (s && s.showHitboxes) s.showHitboxes.value = on; } catch (e) {}
        try { if (X.hb && X.hb.showHitboxes !== on) X.hb.showHitboxes = on; } catch (e) {}
        return !!((s && s.showHitboxes) || X.hb);
    }
    // models that were made while the setting and the renderer disagreed
    function hbCatchUp() {
        if (!showingHitboxes()) return;
        try { for (const e of G().world.entities.values()) if (e && e.mesh && e.mesh.debugVisible === false) e.mesh.debug = true; } catch (e) {}
    }

    const hb = Y.define({
        id: 'combathb', name: 'Combat Hitboxes', item: 'diamond_sword', cat: 'visual', defaultOn: true,
        desc: 'Hitboxes turn red when you are close enough to hit.',
        options: [
            { id: 'color', label: 'In reach', type: 'color', def: '#ff2a2a' },
            { id: 'base', label: 'Out of reach', type: 'color', def: '#ffffff' },
            { id: 'aim', label: 'Another color for who you aim at', type: 'bool', def: false },
            { id: 'aimColor', label: 'Aiming at', type: 'color', def: '#ffd24a' },
            { id: 'players', label: 'Players only', type: 'bool', def: false }
        ],
        keys: { toggle: { label: 'Show hitboxes', get: () => { const v = Y.data('hitboxKey'); return v === undefined ? 'H' : v; }, set: v => Y.data('hitboxKey', v || '') } },
        enable() { queueMicrotask(() => { hbColors(); hbPatch(); }); },
        onOption() { hbColors(); }
    });
    if (Y.data('hitboxKey') === 'F8') Y.data('hitboxKey', 'H');
    // the key flips Miniblox's own "Show hitboxes", so it works the same with the mod on or off
    window.addEventListener('keydown', e => {
        if (e.repeat || Y.keys.binding || !Y.inWorld() || Y.typing() || Y.menu.isOpen()) return;
        if (!Y.keys.hit(e, Y.keys.get(hb, 'toggle'))) return;
        e.preventDefault(); e.stopImmediatePropagation();
        const on = !showingHitboxes();
        if (!setHitboxes(on)) { find(); Y.toast('Hitboxes are still loading, try again'); return; }
        Y.toast(on ? 'Hitboxes on' : 'Hitboxes off');
        hbPatch();
    }, true);
    Y.on('join', () => { if (hb && hb._on) setTimeout(hbPatch, 500); });
    Y.on('tick', () => { if (hb && hb._on && (!HB.r || HB.r !== (G() && G().gameScene && G().gameScene.debugHitboxRenderer))) hbPatch(); hbCatchUp(); });
    Y.combat = { reach: () => frameState().reach, showingHitboxes };

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    // crosshair indicator
    const XCSS = `
/* YetiClient, (c) 2026 Venin. All rights reserved. */
svg.yt-xh > g:last-of-type{fill:var(--yt-xh)!important}
svg.yt-xh > g:last-of-type circle{stroke:var(--yt-xh)!important}
svg.yt-xh.yt-xg{transform:scale(1.18)}
svg.yt-xhb{transition:transform 80ms linear}`;
    let xsvg = null, xNext = 0;
    function crosshair() {
        if (xsvg && xsvg.isConnected) return xsvg;
        xsvg = null;
        if (now() < xNext) return null;
        xNext = now() + 600;
        const cx = innerWidth / 2, cy = innerHeight / 2;
        for (const s of document.querySelectorAll('svg[shape-rendering]')) {
            if (s.closest('#yeti-root,#yeti-hud')) continue;
            const r = s.getBoundingClientRect();
            if (r.width > 0 && r.width < 260 && Math.abs(r.left + r.width / 2 - cx) < 4 && Math.abs(r.top + r.height / 2 - cy) < 4) { xsvg = s; s.classList.add('yt-xhb'); return s; }
        }
        return null;
    }
    function anyInReach(f) {
        for (const [pos, e] of f.byPos) {
            if (!hittable(e, f.me) || (xh.o.players && !isPlayer(e))) continue;
            const w = num(e.width, 0.6), h = num(e.height, 1.8);
            if (boxDist(f.eye, pos.x, pos.y, pos.z, w, h) <= f.reach) return true;
        }
        return false;
    }
    function xhFrame() {
        const s = crosshair();
        if (!s) return;
        let on = false;
        if (xh._on && Y.inWorld()) {
            const f = frameState();
            if (f.me) on = !!(f.target && (!xh.o.players || isPlayer(f.target))) || (xh.o.mode === 'reach' && anyInReach(f));
        }
        if (on) s.style.setProperty('--yt-xh', xh.o.color);
        s.classList.toggle('yt-xh', on);
        s.classList.toggle('yt-xg', on && xh.o.grow);
    }
    const xh = Y.define({
        id: 'xhair', name: 'Crosshair Indicator', item: 'bow', cat: 'visual', defaultOn: true,
        desc: 'Your crosshair turns red when you are close enough to hit.',
        options: [
            { id: 'mode', label: 'Turns red when', type: 'select', def: 'aim', choices: [['aim', 'Aiming at someone'], ['reach', 'Anyone is close enough']] },
            { id: 'color', label: 'Color', type: 'color', def: '#ff2a2a' },
            { id: 'grow', label: 'Make it bigger too', type: 'bool', def: false },
            { id: 'players', label: 'Players only', type: 'bool', def: false }
        ],
        enable() { if (!document.getElementById('yt-xh-css')) { const st = document.createElement('style'); st.id = 'yt-xh-css'; st.textContent = XCSS; (document.head || document.documentElement).appendChild(st); } },
        disable() { if (xsvg) xsvg.classList.remove('yt-xh', 'yt-xg'); }
    });
    Y.on('frame', () => { if (xh && (xh._on || (xsvg && xsvg.classList.contains('yt-xh')))) { try { xhFrame(); } catch (e) {} } });

    // health indicator
    const HCSS = `
/* YetiClient, (c) 2026 Venin. All rights reserved. */
.yt-hpb{position:absolute;left:50%;bottom:100%;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:.1em;pointer-events:none;line-height:1;margin-bottom:.15em}
.yt-hpb.below{bottom:auto;top:100%;margin:.15em 0 0}
.yt-hpb .yt-hpbar{position:relative;width:calc(var(--w,3.4) * 1em);height:calc(var(--h,.32) * 1em);background:rgba(0,0,0,var(--bg,.55));box-shadow:0 0 0 .07em rgba(0,0,0,.85)}
.yt-hpb .yt-hpfill{position:absolute;left:0;top:0;bottom:0}
.yt-hpb .yt-hpabs{position:absolute;top:0;bottom:0;background:#ffd24a}
.yt-hpb .yt-hpnum{display:flex;align-items:center;gap:.2em;font-size:.62em;color:#fff;text-shadow:.08em .08em 0 rgba(0,0,0,.75);white-space:nowrap}
.yt-hpb .yt-hpnum svg{width:.85em!important;height:auto!important}`;
    let layerEl = null;
    function tagLayer() {
        if (layerEl && layerEl.isConnected) return layerEl;
        layerEl = null;
        if (!document.body) return null;
        for (const e of document.body.children) { const s = e.style; if (e.tagName === 'DIV' && s.position === 'fixed' && s.zIndex === '3' && s.pointerEvents === 'none' && s.overflow === 'hidden') { layerEl = e; break; } }
        return layerEl;
    }
    const hpColor = p => p > 0.6 ? '#4ade55' : p > 0.3 ? '#ffd24a' : '#ff4d4d';
    function hpBars() {
        const L = tagLayer();
        if (!L) return;
        const want = hp._on && Y.inWorld() && X.tags;
        if (!want) { for (const b of L.querySelectorAll('.yt-hpb')) b.remove(); if (hp._on && !X.tags) find(); return; }
        const g = G(), ents = g.world.entities, o = hp.o;
        const byText = new Map();
        for (const [id, d] of X.tags.current) if (d && d.text != null) { const l = byText.get(d.text); if (l) l.push(id); else byText.set(d.text, [id]); }
        for (const div of L.children) {
            const t = div.querySelector('[data]'), raw = t ? t.getAttribute('data') : null;
            const ids = raw != null ? byText.get(raw) : null;
            let ent = null;
            if (ids) for (const id of ids) { const e = ents.get(id) || ents.get(+id); if (e) { ent = e; break; } }
            let bar = div.querySelector(':scope > .yt-hpb');
            const hpv = ent ? health(ent) : NaN, max = ent ? maxHealth(ent) : 0;
            const show = ent && Number.isFinite(hpv) && max > 0 && (isPlayer(ent) || o.mobs) && !(o.hideFull && hpv >= max && absorb(ent) <= 0);
            if (!show) { if (bar) bar.remove(); continue; }
            if (!bar) {
                bar = Y.h('<div class="yt-hpb"><div class="yt-hpbar"><i class="yt-hpfill"></i><i class="yt-hpabs"></i></div></div>');
                div.appendChild(bar);
            }
            const pct = clamp(hpv / max, 0, 1), ab = absorb(ent), abPct = clamp(ab / max, 0, 1);
            const key = [Math.round(pct * 500), Math.round(abPct * 100), o.scale, o.width, o.height, o.bg, o.number, o.color, o.colorBy, o.where].join('|') + '|' + (o.number ? Math.round(hpv * 2) : '');
            if (bar.__k === key) continue;
            bar.__k = key;
            bar.classList.toggle('below', o.where === 'below');
            bar.style.fontSize = o.scale + '%';
            bar.style.setProperty('--w', o.width); bar.style.setProperty('--h', o.height); bar.style.setProperty('--bg', o.bg / 100);
            const fill = bar.querySelector('.yt-hpfill'), abs = bar.querySelector('.yt-hpabs');
            fill.style.width = (pct * 100).toFixed(1) + '%';
            fill.style.background = o.colorBy === 'health' ? hpColor(pct) : o.color;
            abs.style.left = (pct * 100).toFixed(1) + '%'; abs.style.width = (Math.min(abPct, 1 - pct) * 100).toFixed(1) + '%';
            let n = bar.querySelector('.yt-hpnum');
            if (o.number) {
                if (!n) { n = document.createElement('span'); n.className = 'yt-hpnum'; bar.insertBefore(n, bar.firstChild); }
                const v = Math.round(hpv * 2) / 2;
                n.innerHTML = Y.icon('heart', '#ff5a5a', 8) + '<span>' + (v % 1 ? v.toFixed(1) : v) + (ab > 0 ? ' <span style="color:#ffd24a">+' + Math.round(ab) + '</span>' : '') + '</span>';
            } else if (n) n.remove();
        }
    }
    const hp = Y.define({
        id: 'hpbar', name: 'Health Bars', item: 'golden_apple', cat: 'visual', defaultOn: true,
        desc: 'Shows everyone\'s health by their name.',
        options: [
            { id: 'scale', label: 'Size', type: 'range', min: 50, max: 250, step: 10, def: 100, fmt: v => v + '%' },
            { id: 'width', label: 'Width', type: 'range', min: 1.5, max: 8, step: 0.1, def: 3.4, fmt: v => v.toFixed(1) },
            { id: 'height', label: 'Thickness', type: 'range', min: 0.1, max: 1, step: 0.02, def: 0.3, fmt: v => v.toFixed(2) },
            { id: 'number', label: 'Number', type: 'bool', def: true },
            { id: 'where', label: 'Position', type: 'select', def: 'above', choices: [['above', 'Above the name'], ['below', 'Under the name']] },
            { id: 'colorBy', label: 'Color', type: 'select', def: 'health', choices: [['health', 'Green to red'], ['fixed', 'One color']] },
            { id: 'color', label: 'One color', type: 'color', def: '#ff4d4d' },
            { id: 'bg', label: 'Background', type: 'range', min: 0, max: 100, step: 5, def: 55, fmt: v => v + '%' },
            { id: 'hideFull', label: 'Hide at full health', type: 'bool', def: false },
            { id: 'mobs', label: 'Mobs too', type: 'bool', def: true }
        ],
        enable() { if (!document.getElementById('yt-hp-css')) { const st = document.createElement('style'); st.id = 'yt-hp-css'; st.textContent = HCSS; (document.head || document.documentElement).appendChild(st); } find(); },
        disable() { hpBars(); },
        onOption() { const L = tagLayer(); if (L) for (const b of L.querySelectorAll('.yt-hpb')) b.__k = ''; }
    });
    setInterval(() => { try { hpBars(); } catch (e) {} }, 100);
})();
