/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// Graphics presets, entity culling and the fast inventory. The rest is in perf-world.js.
// Don't touch the resolution every second or remove fog here, both made chunks flash.
(function () {
    'use strict';
    const Y = window.__YETI__;
    if (!Y || Y.__perf) return;
    Y.__perf = true;
    const { h, esc, num } = Y;
    const G = () => Y.game();
    const S = () => Y.settings();

    // GPU choice (must run before the game makes its canvas)
    const early = (() => { try { return JSON.parse(localStorage.getItem('yeti.v1') || '{}') || {}; } catch (e) { return {}; } })();
    const wantGpu = !early.on || early.on.gpu !== false;
    if (wantGpu) {
        try {
            const orig = HTMLCanvasElement.prototype.getContext;
            HTMLCanvasElement.prototype.getContext = function (type, attrs) {
                if ((type === 'webgl2' || type === 'webgl') && !this.__ytGpu) {
                    this.__ytGpu = true;
                    const a = Object.assign({}, attrs || {});
                    if (!a.powerPreference || a.powerPreference === 'default') a.powerPreference = 'high-performance';
                    return orig.call(this, type, a);
                }
                return orig.apply(this, arguments);
            };
        } catch (e) { Y.WARN('gpu hook', e); }
    }
    Y.define({ id: 'gpu', name: 'Fast GPU', item: 'redstone_block', cat: 'perf', defaultOn: true,
        desc: 'For laptops with two graphics cards. Reload after changing it.',
        enable() { if (!wantGpu) Y.toast('Reload the page to switch GPUs'); }, disable() { if (wantGpu) Y.toast('Reload the page to switch GPUs'); } });

    // presets
    const PRESETS = {
        max: { label: 'Max FPS', desc: 'Every heavy effect off.', v: {
            renderDistance: 3, particles: 20, footstepParticles: false, inventoryParticles: false, otherPlayerEffects: false, clouds: 'None', stars: false,
            atmosphericSky: false, godRays: 'Off', bloom: 0, eyeAdaptation: 0, waterShaders: false, grassWave: false, lighting: 'Fast', coloredLighting: false,
            dynamicLighting: false, globalIllumination: 'Off', volumetricFog: false, motionBlur: false, shadows: 'None', shadowQuality: 'Blob', entities: 'Fast',
            acrylicEffect: false, dynamicResolution: true, antialiasing: false, chunkCache: true, maxFramerate: 'Unlimited' } },
        balanced: { label: 'Balanced', desc: 'Only the heavy effects go off.', v: {
            renderDistance: 5, particles: 50, footstepParticles: true, inventoryParticles: false, otherPlayerEffects: true, clouds: 'Fast', stars: true,
            atmosphericSky: true, godRays: 'Low', bloom: 0, eyeAdaptation: 50, waterShaders: true, grassWave: true, lighting: 'Fancy', coloredLighting: true,
            dynamicLighting: false, globalIllumination: 'Off', volumetricFog: false, motionBlur: false, shadows: 'Low', shadowQuality: 'Blob', entities: 'Normal',
            acrylicEffect: false, dynamicResolution: true, antialiasing: false, chunkCache: true } },
        quality: { label: 'Quality', desc: 'Everything on.', v: {
            renderDistance: 7, particles: 100, footstepParticles: true, inventoryParticles: true, otherPlayerEffects: true, clouds: 'Fancy', stars: true,
            atmosphericSky: true, godRays: 'Medium', bloom: 30, eyeAdaptation: 70, waterShaders: true, grassWave: true, lighting: 'Fancy', coloredLighting: true,
            dynamicLighting: true, globalIllumination: 'Medium', volumetricFog: true, motionBlur: false, shadows: 'Medium', shadowQuality: 'Ultra', entities: 'Normal',
            acrylicEffect: true, dynamicResolution: false, antialiasing: true, chunkCache: true } }
    };
    function backup(s) {
        if (Y.data('perfBackup')) return;
        const b = {}; for (const p of Object.values(PRESETS)) for (const k in p.v) if (s[k]) b[k] = s[k].value;
        Y.data('perfBackup', b);
    }
    async function applyPreset(id) {
        const s = await Y.settingsReady(); if (!s) return Y.toast('Miniblox is still loading, try again');
        backup(s);
        const p = PRESETS[id], changed = [];
        for (const k in p.v) {
            const st = s[k]; if (!st) continue;
            let v = p.v[k];
            if (st.options && !st.options.includes(v)) continue;
            if (typeof st.max === 'number' && typeof v === 'number') v = Math.max(st.min, Math.min(st.max, v));
            if (st.value !== v) { try { st.value = v; changed.push(k); } catch (e) {} }
        }
        Y.data('perfPreset', id);
        Y.toast(p.label + ' is on');
    }
    async function restore() {
        const s = await Y.settingsReady(), b = Y.data('perfBackup');
        if (!s || !b) return Y.toast('Nothing to undo');
        for (const k in b) if (s[k]) { try { s[k].value = b[k]; } catch (e) {} }
        Y.data('perfBackup', null); Y.data('perfPreset', null);
        Y.toast('Your old graphics settings are back');
    }

    // entity culling
    const cull = { hidden: new WeakMap(), roots: new Set(), frame: 0 };
    const cullMod = Y.define({
        id: 'entcull', name: 'Entity Culling', item: 'creeper_spawn_egg', cat: 'perf', defaultOn: false,
        desc: 'Hides mobs and items that are far away.',
        options: [{ id: 'dist', label: 'Distance', type: 'range', min: 16, max: 128, step: 8, def: 64, fmt: v => v + ' blocks' },
            { id: 'players', label: 'Never hide players', type: 'bool', def: true }],
        disable() { for (const o of cull.roots) setHidden(o, false); cull.roots.clear(); }
    });
    function setHidden(o, hide) {
        o.traverse(c => {
            if (!c.layers) return;
            if (hide) { if (!cull.hidden.has(c)) { cull.hidden.set(c, c.layers.mask); c.layers.mask = 0; } }
            else if (cull.hidden.has(c)) { c.layers.mask = cull.hidden.get(c); cull.hidden.delete(c); }
        });
    }
    Y.on('frame', () => {
        if (!Y.mods.isOn(cullMod) || !Y.inWorld() || (++cull.frame % 10)) return;
        const g = G(), gs = g.gameScene, ents = gs && gs.entityMeshes, cam = gs && gs.camera;
        if (!ents || !ents.children || !cam) return;
        const m = cam.matrixWorld.elements, cx = m[12], cy = m[13], cz = m[14];
        const hide2 = (cullMod.o.dist + 4) ** 2, show2 = (cullMod.o.dist - 4) ** 2;
        let players = null;
        if (cullMod.o.players) { players = new Set(); try { for (const e of g.world.entities.values()) if (e.profile && e.mesh) players.add(e.mesh.isObject3D ? e.mesh : e.mesh.group || e.mesh.object); } catch (er) {} }
        for (const o of ents.children) {
            const e = o.matrixWorld.elements, dx = e[12] - cx, dy = e[13] - cy, dz = e[14] - cz, d2 = dx * dx + dy * dy + dz * dz;
            const was = cull.roots.has(o);
            const keep = players && players.has(o);
            if (!was && !keep && d2 > hide2) { setHidden(o, true); cull.roots.add(o); }
            else if (was && (keep || d2 < show2)) { setHidden(o, false); cull.roots.delete(o); }
        }
        for (const o of cull.roots) if (o.parent !== ents) cull.roots.delete(o);
    });

    // fast inventory
    const inv = { css: null, animate: null };
    // Up to 1.5.1 these three were worded the other way around ("Turn off the blur"), so on meant off
    const oldInv = Y.store.d.opt.fastinv;
    if (oldInv) {
        for (const [was, is] of [['blur', 'showBlur'], ['particles', 'showParticles'], ['anim', 'showAnim']]) {
            if (typeof oldInv[was] === 'boolean' && oldInv[is] === undefined) oldInv[is] = !oldInv[was];
            delete oldInv[was];
        }
        Y.store.save();
    }
    const fastMod = Y.define({
        id: 'fastinv', name: 'Fast Inventory', item: 'ender_chest', cat: 'perf', defaultOn: true,
        desc: 'Inventories open right away. Turn on the effects you want to keep.',
        options: [{ id: 'showAnim', label: 'Opening animation', type: 'bool', def: false }, { id: 'showBlur', label: 'Blur behind menus', type: 'bool', def: false },
            { id: 'showParticles', label: 'Item particles', type: 'bool', def: false }],
        enable() { this.apply(); }, disable() { this.unapply(); }, onOption() { if (this._on) { this.unapply(); this.apply(); } },
        apply() {
            if (!this.o.showAnim) {
                inv.css = document.createElement('style');
                inv.css.id = 'yeti-fastinv';
                inv.css.textContent = '.chakra-modal__overlay,.chakra-modal__content,.chakra-modal__content-container,.chakra-portal [role="dialog"],.chakra-popover__content,.chakra-menu__menu-list{transition-duration:0s!important;animation-duration:0s!important;animation-delay:0s!important}';
                (document.head || document.documentElement).appendChild(inv.css);
                if (!inv.animate) {
                    const orig = Element.prototype.animate;
                    inv.animate = orig;
                    Element.prototype.animate = function (kf, opt) {
                        try {
                            if (Y.mods.isOn('fastinv') && !fastMod.o.showAnim && this.closest && this.closest('.chakra-modal__content-container,.chakra-modal__overlay,.chakra-portal,[role="dialog"],.chakra-popover__popper')) {
                                const o = typeof opt === 'number' ? { duration: 0 } : Object.assign({}, opt || {}, { duration: 0, delay: 0 });
                                return orig.call(this, kf, o);
                            }
                        } catch (e) { /* fall through */ }
                        return orig.apply(this, arguments);
                    };
                }
            }
            Y.settingsReady().then(s => {
                if (!s || !Y.mods.isOn('fastinv')) return;
                const prev = Y.data('fastinvPrev') || {};   // what you had in Miniblox's own settings
                for (const [k, want] of [['acrylicEffect', this.o.showBlur], ['inventoryParticles', this.o.showParticles]]) {
                    if (!s[k] || s[k].value === want) continue;
                    if (prev[k] === undefined) prev[k] = s[k].value;
                    s[k].value = want;
                }
                Y.data('fastinvPrev', prev);
            });
        },
        unapply() {
            if (inv.css) { inv.css.remove(); inv.css = null; }
            const s = S(), prev = Y.data('fastinvPrev');
            if (this._on || !s || !prev) return;
            for (const k in prev) if (s[k]) s[k].value = prev[k];
            Y.data('fastinvPrev', null);
        }
    });

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    // FPS meter for the page
    let fps = 0, n = 0, acc = 0;
    Y.on('frame', dt => { n++; acc += dt; if (acc >= 1) { fps = Math.round(n / acc); n = 0; acc = 0; } });

    // first run: offer Max FPS once (never changes settings without a click)
    let offerShown = false;
    Y.on('tick', () => {
        if (offerShown || Y.data('perfOffered') || Y.data('perfPreset')) return;
        if (document.pointerLockElement || Y.typing() || !document.body) return;   // wait until the mouse is free to click it
        offerShown = true;
        Y.settingsReady().then(s => {
            if (!s || !s.renderDistance) { offerShown = false; return; }
            const done = () => { Y.data('perfOffered', true); Y.store.save(false); };
            Y.offer({ id: 'perf', title: 'Want more FPS?',
                text: 'This turns off shadows, god rays and bloom and lowers your render distance a bit. You can undo it on the Performance page.',
                actions: [{ label: 'Turn them off', kind: 'go', onClick: () => { done(); applyPreset('max'); } }, { label: 'No thanks', onClick: done }] });
        });
    });

    // no shiny names
    // Miniblox's shiny, flair and glow texts are a moving gradient clipped to the letters, painted again every frame.
    // This stops each one the moment it starts (the browser's animationstart event, so nothing runs in a loop) and
    // gives the text one plain color. The options say what is stopped, and where.
    const SHINY = new Set(['shine', 'shineUp', 'flair', 'flairUp', 'glow']);
    const stillProps = ['animation', 'background-image', '-webkit-text-fill-color', 'color', 'box-shadow', 'filter'];
    const RANKS = /^\s*\[?(owner|admin|mod|helper|youtube|builder|og|retired|eternus|immortal|legend|pro|bot)\]?\s*$/i;
    function firstColor(bg) { const m = String(bg || '').match(/(rgba?\([^)]*\)|#[0-9a-f]{3,8})/i); return m ? m[1] : null; }
    // a rank, somebody's name, or the shine around names and boxes, like the cosmetics in the shop
    function whatIs(el, name) {
        if (name === 'glow') return 'boxes';
        const t = (el.textContent || '').trim();
        if (RANKS.test(t)) return 'ranks';
        const n = t.replace(/^\[[^\]]*\]\s*/, '').replace(/\s*[:>»]\s*$/, '');
        try { for (const d of Y.game().playerList.playerDataMap.values()) if (d && d.name && (d.name === n || Y.strip(d.name) === n)) return 'names'; } catch (e) { /* not in a world */ }
        return /^[\w.]{3,32}$/.test(n) ? 'names' : 'boxes';
    }
    function whereIs(el) {
        if (el.closest('[data-chat-ui]')) return 'chat';
        const box = el.closest('body>div'), s = box && box.style;
        if (s && s.position === 'fixed' && s.zIndex === '3' && s.pointerEvents === 'none') return 'tags';
        for (let e = el, i = 0; i < 6 && e && e !== document.body; i++, e = e.parentElement) if (/\d\s*ms\s*$/.test(e.textContent || '')) return 'tab';   // rows in the tab list end in the ping
        return 'menus';
    }
    const was = new WeakMap();   // what the text was when it got its plain color
    const look = el => el.className + '|' + el.textContent;
    function thaw(el) { for (const p of stillProps) el.style.removeProperty(p); delete el.dataset.ytStill; }
    function freeze(el, name) {
        if (!el || !el.style || el.dataset.ytStill) return;
        const o = shiny.o;
        if (!o[whatIs(el, name)] || !o[whereIs(el)]) return;
        el.dataset.ytStill = name; was.set(el, look(el));
        el.style.setProperty('animation', 'none', 'important');
        if (name === 'glow') { el.style.setProperty('box-shadow', '0 0 8px var(--shiny-glow)', 'important'); return; }
        const c = firstColor(getComputedStyle(el).backgroundImage) || '#ffffff';
        el.style.setProperty('background-image', 'none', 'important');
        el.style.setProperty('-webkit-text-fill-color', c, 'important');
        el.style.setProperty('color', c, 'important');
        if (!o.glow) el.style.setProperty('filter', 'none', 'important');
    }
    function onShinyStart(e) { if (SHINY.has(e.animationName)) freeze(e.target, e.animationName); }
    function freezeAll() { try { for (const a of document.getAnimations()) if (SHINY.has(a.animationName)) freeze(a.effect && a.effect.target, a.animationName); } catch (e) { /* older browser */ } }
    const thawAll = () => { for (const el of document.querySelectorAll('[data-yt-still]')) thaw(el); };
    const shiny = Y.define({
        id: 'noshiny', name: 'No Shiny Names', item: 'emerald', cat: 'perf', defaultOn: false,
        desc: 'Shiny names and ranks get a plain color. You can pick which ones and where.',
        options: [
            { id: 'names', label: 'Names', type: 'bool', def: true },
            { id: 'ranks', label: 'Ranks', desc: 'Like [IMMORTAL].', type: 'bool', def: true },
            { id: 'boxes', label: 'Everything else', desc: 'Shiny titles, and frames in the shop and the wardrobe.', type: 'bool', def: true },
            { id: 'tab', label: 'In the tab list', type: 'bool', def: true },
            { id: 'tags', label: 'On name tags', desc: 'Above players\' heads.', type: 'bool', def: true },
            { id: 'chat', label: 'In chat', type: 'bool', def: true },
            { id: 'menus', label: 'In menus', type: 'bool', def: true },
            { id: 'glow', label: 'Keep the soft glow', desc: 'Costs a little FPS when there are many names.', type: 'bool', def: false }
        ],
        enable() { document.addEventListener('animationstart', onShinyStart, true); freezeAll(); },
        disable() { document.removeEventListener('animationstart', onShinyStart, true); thawAll(); },
        // put everything back first. The animations run again after that, so the new choice finds them all
        onOption() { if (shiny._on) { thawAll(); requestAnimationFrame(() => { if (shiny._on) freezeAll(); }); } }
    });

    // Miniblox uses the same piece of the page again for the next name, that one may have another color or none
    Y.on('tick', () => { if (shiny._on) for (const el of document.querySelectorAll('[data-yt-still]')) if (was.get(el) !== look(el)) thaw(el); });

    // page
    Y.define({
        id: 'perf', name: 'Graphics Presets', cat: 'perf', always: true, hiddenInMenu: true,
        extraRows(into, ui) { presetRows(into, ui); }
    });
    function presetRows(into, ui) {
        const cur = Y.data('perfPreset');
        into.appendChild(ui.buttonsRow('Graphics', cur && PRESETS[cur] ? PRESETS[cur].desc : 'Changes Miniblox\'s own graphics settings.', Object.keys(PRESETS).map(id => (
            { label: PRESETS[id].label, kind: cur === id ? 'go' : '', onClick: () => applyPreset(id).then(() => Y.menu.refresh()) }))));
        if (Y.data('perfBackup')) into.appendChild(ui.buttonsRow('Your old graphics settings', '', [{ label: 'Put them back', onClick: () => restore().then(() => Y.menu.refresh()) }]));
    }
    function page(el, ui) {
        const top = ui.section('');
        presetRows(top.rows, ui);
        const s = S();
        if (s && s.resolution) top.rows.appendChild(ui.rangeRow({ label: 'Resolution', min: 25, max: 100, step: 5, get: () => +s.resolution.value || 100, set: v => { s.resolution.value = v; }, fmt: v => v + '%' }));
        if (s && s.renderDistance) top.rows.appendChild(ui.rangeRow({ label: 'Render distance', min: s.renderDistance.min || 2, max: s.renderDistance.max || 8, step: 1, get: () => +s.renderDistance.value, set: v => { s.renderDistance.value = v; }, fmt: v => v + ' chunks' }));
        el.appendChild(top);
        const mods = ui.section('Mods');
        for (const m of Y.mods.list()) if (m.cat === 'perf' && !m.hiddenInMenu) ui.modRow(m, mods.rows);
        el.appendChild(mods);
        if (!s) return;
        const raw = ui.section('Miniblox', 'If the world looks broken, turn some of these off.');
        for (const [k, l] of [['dynamicResolution', 'Dynamic resolution'], ['chunkCache', 'Chunk cache'], ['fastRender', 'Fast render'], ['wasmMesher', 'WASM mesher'], ['fastEntities', 'Fast entities'], ['offscreenRendering', 'Offscreen rendering']]) {
            if (s[k]) raw.rows.appendChild(ui.toggleRow({ label: l, get: () => !!s[k].value, set: v => { s[k].value = v; } }));
        }
        el.appendChild(raw);
    }
    Y.menu.addPage({ id: 'perf', label: 'Performance', icon: 'bolt', color: '#6fd08a', order: 38, render: page });
    Y.tabs.add({ id: 'perf', label: 'Performance', icon: 'bolt', color: '#6fd08a', render: page });
    Y.perf = { applyPreset, restore, PRESETS };
})();
