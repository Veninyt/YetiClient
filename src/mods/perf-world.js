/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// More performance mods. Each one goes after something that showed up in Miniblox's own profiler.
(function () {
    'use strict';
    const Y = window.__YETI__;
    if (!Y || Y.__perfw) return;
    Y.__perfw = true;
    const G = () => Y.game();
    const P = () => { const g = G(); return g && g.player; };
    const none = () => {};

    // FPS counted here, so far away mobs can be animated less the more frames you have
    let fps = 60, n = 0, acc = 0, frame = 0;
    Y.on('frame', dt => { frame++; n++; acc += dt; if (acc >= 1) { fps = Math.round(n / acc); n = 0; acc = 0; } });

    // minimap
    // Four times a second it looks up 384 columns of blocks again in case one changed, which is a small freeze
    // each time. This does fewer per round. Ground you walk into is new to the map and is still read at once.
    const ALL = 384;
    const mapMod = Y.define({
        id: 'minimapfps', name: 'Lighter Minimap', item: 'item_frame', cat: 'perf', defaultOn: true,
        desc: 'Stops the small freezes the minimap causes. Changed blocks take a bit longer to show up on it.',
        options: [{ id: 'cols', label: 'Changed blocks show up', type: 'select', def: '64', choices: [['128', 'Within 5 seconds'], ['64', 'Within 10 seconds'], ['32', 'Within 20 seconds']] }],
        disable() { if (map) { delete map.sampleColumn; delete map.rebuildTerrain; map = null; } }
    });
    let map = null, mapEl = null;
    function hookMap() {
        const s = Y.settings();
        if (!mapMod._on || (mapEl && mapEl.isConnected) || !s || !s.showMinimap || !s.showMinimap.value) return;
        for (const c of document.querySelectorAll('canvas')) {
            const key = Object.keys(c).find(k => k.startsWith('__reactFiber'));
            let f = key && c[key];
            for (let up = 0; f && up < 6; up++, f = f.return) {
                for (let h = f.memoizedState, i = 0; h && typeof h === 'object' && i < 40; h = h.next, i++) {
                    const v = h.memoizedState, m = v && (v.current || v);
                    if (m && typeof m.rebuildTerrain === 'function' && typeof m.sampleColumn === 'function') { mapEl = c; slim(m); return; }
                }
            }
        }
    }
    function slim(m) {
        if (m === map) return;
        map = m;
        const sample = m.sampleColumn, build = m.rebuildTerrain;
        let old = 0, n = 0;
        m.rebuildTerrain = function (w, x, z, r) {
            n = 0; old = Math.min(ALL, (r * 2 + 1) ** 2);   // the re-checks come first, new ground after them
            try { return build.call(this, w, x, z, r); } finally { old = 0; }
        };
        m.sampleColumn = function (w, x, z) {
            if (n < old && n++ >= mapMod.o.cols) return undefined;
            return sample.call(this, w, x, z);
        };
    }

    // chests, signs, heads and banners
    const teMod = Y.define({
        id: 'chestcull', name: 'Hidden Chests', item: 'chest', cat: 'perf', defaultOn: true,
        desc: 'Chests, signs and heads you can\'t see stop using FPS.',
        options: [{ id: 'dist', label: 'Show them up to', type: 'range', min: 4, max: 16, step: 1, def: 16, fmt: v => v + ' blocks' }],
        disable() { const t = tiles(); if (t) for (const m of t.tileEntityModels.values()) if (m.__ytOff) { delete m.updateMatrixWorld; m.__ytOff = false; } }
    });
    const tiles = () => { const g = G(); return g && g.gameScene && g.gameScene.tileEntityRenderer; };
    function hookTiles() {
        const t = tiles();
        if (!t || t.__ytCull || typeof t.renderTileEntities !== 'function' || !t.tileEntityModels) return;
        const orig = t.renderTileEntities;
        t.renderTileEntities = function () {
            orig.apply(this, arguments);
            if (!teMod._on) return;
            const p = P(), at = p && p.pos, far = teMod.o.dist < 16 && at ? teMod.o.dist ** 2 : 0;
            // Only go over the values. The keys of this map are packed numbers, not positions, and anything that
            // throws in here stops the whole picture.
            for (const m of this.tileEntityModels.values()) {
                if (far && m.visible && m.pos) {
                    const x = m.pos.x + 0.5 - at.x, y = m.pos.y + 0.5 - at.y, z = m.pos.z + 0.5 - at.z;
                    if (x * x + y * y + z * z > far) m.visible = false;
                }
                const off = !m.visible;
                if (off === !!m.__ytOff) continue;
                m.__ytOff = off;
                if (off) m.updateMatrixWorld = none; else delete m.updateMatrixWorld;
            }
        };
        Object.defineProperty(t, '__ytCull', { value: true });
    }

    // name tags (Miniblox collects them here every frame, then moves one page element for each)
    let tags = null, Pos = null;
    const near = { on: false, ids: new Set(), look: null, off: false, all: false, dim: new Map(), copy: new Map() };
    const plain = e => Y.strip((e.profile && e.profile.username) || e.name || '').trim();
    const tagMod = Y.define({
        id: 'taglimit', name: 'Name Tag Limit', item: 'name_tag', cat: 'perf', defaultOn: false,
        desc: 'Only shows the name tags closest to you. Helps in full lobbies.',
        options: [{ id: 'max', label: 'Most tags', type: 'range', min: 1, max: 40, step: 1, def: 12 },
            { id: 'dist', label: 'Distance', type: 'range', min: 8, max: 96, step: 4, def: 40, fmt: v => v + ' blocks' },
            { id: 'start', label: 'Only in full lobbies', desc: 'With fewer players than this you see every tag.', type: 'range', min: 0, max: 40, step: 2, def: 0, fmt: v => v ? v + ' players' : 'Off' },
            { id: 'who', label: 'Tags of', type: 'select', def: 'all', choices: [['all', 'Everything'], ['players', 'Only players'], ['mobs', 'Only mobs']] },
            { id: 'walls', label: 'Tags behind walls', type: 'bool', def: true },
            { id: 'look', label: 'Always the one I look at', desc: 'Also when it\'s too far away.', type: 'bool', def: true },
            { id: 'yeti', label: 'Always other YetiClient players', type: 'bool', def: false, get hidden() { return !Y.online; } },
            { id: 'keep', label: 'Always these players', type: 'list', def: [], placeholder: 'player name', empty: 'Nobody yet', suggest: () => { const me = P(), out = []; try { for (const e of G().world.entities.values()) if (e.profile && e.id !== me.id) out.push(plain(e)); } catch (e) { /* menu */ } return out.filter(Boolean).sort(); } },
            { id: 'own', label: 'My own tag', desc: 'In third person.', type: 'bool', def: true },
            { id: 'size', label: 'Tag size', type: 'range', min: 50, max: 200, step: 10, def: 100, fmt: v => v + '%' },
            { id: 'fade', label: 'Fade out far tags', type: 'bool', def: false }],
        keys: { hide: { label: 'Hide or show every tag', def: '', ctx: 'world', down() { near.off = !near.off; Y.toast(near.off ? 'Name tags are hidden' : 'Name tags are back'); } } },
        disable() { near.off = false; }
    });
    // is there a full block between your eyes and their head?
    function hidden(w, a, b) {
        const dx = b.pos.x - a.pos.x, dy = b.pos.y + (b.height || 1.8) * 0.9 - a.pos.y - 1.6, dz = b.pos.z - a.pos.z, n = Math.ceil(Math.hypot(dx, dy, dz) * 2.5);
        for (let i = 1; i < n; i++) {
            const t = i / n; Pos.setInt(Math.floor(a.pos.x + dx * t), Math.floor(a.pos.y + 1.6 + dy * t), Math.floor(a.pos.z + dz * t));
            if (w.getBlockState(Pos).getBlock().getLightOpacity() > 14) return true;
        }
        return false;
    }
    function pickTags(p, w, list) {
        const o = tagMod.o, far = o.dist ** 2, keep = new Set((o.keep || []).map(n => String(n).toLowerCase())), ids = new Set();
        let players = 0; try { players = G().playerList.playerDataMap.size; } catch (e) { /* loading */ }
        near.all = players < o.start; near.dim.clear();
        list.sort((a, b) => a[0] - b[0]);
        for (const [d, e] of list) {
            const isPlayer = !!e.profile; if (e.id === p.id || o.who !== 'all' && isPlayer !== (o.who === 'players')) continue;
            if (o.fade) near.dim.set(e.id, Math.max(0.25, 1 - Math.sqrt(d) / o.dist * 0.75));
            if (near.all) { ids.add(e.id); continue; }
            const name = isPlayer && (keep.size || o.yeti) ? plain(e) : '';
            if (name && (keep.has(name.toLowerCase()) || o.yeti && Y.online && Y.online.has(name))) { ids.add(e.id); continue; }
            if (d >= far || ids.size >= o.max) continue;
            try { if (!o.walls && Pos && hidden(w, p, e)) continue; } catch (er) { /* that chunk isn't there */ }
            ids.add(e.id);
        }
        if (o.own) ids.add(p.id);
        near.ids = ids;
    }
    // the one closest to the crosshair, at any distance
    let lookAt = 0;
    Y.on('frame', (dt, t) => {
        if (!near.on || t < lookAt) return;
        lookAt = t + 100; near.look = null;
        if (!tagMod.o.look || !Y.inWorld()) return;
        const p = P(), cos = Math.cos(p.pitch), x = -Math.sin(p.yaw) * cos, y = Math.sin(p.pitch), z = -Math.cos(p.yaw) * cos;
        let best = 0;
        for (const e of G().world.entities.values()) {
            if (e.id === p.id || !e.pos || !e.mesh || tagMod.o.who !== 'all' && !!e.profile !== (tagMod.o.who === 'players')) continue;
            const dx = e.pos.x - p.pos.x, dy = e.pos.y + (e.height || 1) / 2 - p.pos.y - 1.6, dz = e.pos.z - p.pos.z, d = Math.hypot(dx, dy, dz) || 1, c = (dx * x + dy * y + dz * z) / d;
            if (c > Math.cos(Math.atan(0.9 / d) + 0.015) && c > best) { best = c; near.look = e.id; }
        }
    });
    async function findTags() {
        if (tags) return;
        const ns = await Y.importModule(await Y.indexReady());
        for (const v of Y.exportsOf(ns)) {
            try {
                if (!tags && v && typeof v === 'object' && v.current instanceof Map && v.next instanceof Map && typeof v.submit === 'function') tags = v;
                else if (!Pos && typeof v === 'function' && v.prototype && typeof v.prototype.setInt === 'function' && typeof v.prototype.cellPos === 'function') Pos = new v(0, 0, 0);
            } catch (e) {}
        }
        if (!tags) return;
        const orig = tags.submit;
        tags.submit = function (id, data) {
            if (!near.on) return orig.call(this, id, data);
            if (near.off || !near.ids.has(id) && id !== near.look) return;
            const k = tagMod.o.size / 100, f = id === near.look ? undefined : near.dim.get(id);
            if (data && (k !== 1 || f !== undefined)) {   // a copy, the game keeps using its own one
                let c = near.copy.get(id); if (!c) { if (near.copy.size > 200) near.copy.clear(); near.copy.set(id, c = {}); }
                Object.assign(c, data); c.scale = (data.scale || 1) * k; if (f !== undefined) c.opacity = (data.opacity === undefined ? 1 : data.opacity) * f;
                data = c;
            }
            return orig.call(this, id, data);
        };
    }
    Y.on('settings', () => { findTags().catch(e => Y.WARN('name tags', e)); });

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    // players and mobs far away
    const farMod = Y.define({
        id: 'faranim', name: 'Far Animations', item: 'armor_stand', cat: 'perf', defaultOn: true,
        desc: 'Players and mobs far away move at a lower frame rate.',
        options: [{ id: 'dist', label: 'Starts at', type: 'range', min: 12, max: 64, step: 4, def: 28, fmt: v => v + ' blocks' }],
        disable() { const g = G(); if (g && g.world) for (const e of g.world.entities.values()) if (e.mesh && e.mesh.__ytFar) { delete e.mesh.render; delete e.mesh.__ytFar; } }
    });
    function slowDown(e) {
        const m = e.mesh, orig = m.render;
        if (typeof orig !== 'function' || Object.prototype.hasOwnProperty.call(m, 'render')) return;
        m.__ytFar = { every: 1 };
        m.render = function () {
            const f = m.__ytFar;
            if (f && f.every > 1 && (frame + e.id) % f.every) {
                if (tags && tags.current.has(e.id)) tags.submit(e.id, m.nameTagData);   // the tag list starts empty every frame
                return;
            }
            return orig.apply(this, arguments);
        };
    }
    Y.on('tick', () => {
        if (!Y.inWorld()) return;
        hookTiles(); hookMap();
        const p = P(), w = G().world; if (!p || !w || !w.entities) return;
        near.on = tagMod._on;
        if (!farMod._on && !near.on) return;
        const list = [], d1 = farMod.o.dist ** 2;
        for (const e of w.entities.values()) {
            if (e.id === p.id || !e.mesh || !e.pos) continue;
            const d = p.pos.distanceToSquared(e.pos);
            if (near.on) list.push([d, e]);
            if (!farMod._on) continue;
            if (!e.mesh.__ytFar) slowDown(e);
            if (e.mesh.__ytFar) e.mesh.__ytFar.every = d < d1 ? 1 : Math.max(1, Math.min(6, Math.round(fps / (d < d1 * 4 ? 24 : 12))));
        }
        if (near.on) pickTags(p, w, list);
    });

    // particles
    const capMod = Y.define({
        id: 'particlecap', name: 'Particle Limit', item: 'gunpowder', cat: 'perf', defaultOn: false,
        desc: 'Limits how many particles there can be at once.',
        options: [{ id: 'max', label: 'At once', type: 'range', min: 0, max: 1000, step: 25, def: 200 }]
    });
    // torch smoke, dripping leaves and so on. Miniblox looks at up to 1000 random blocks for these, 20 times a second.
    const fxMod = Y.define({
        id: 'blockfx', name: 'Fewer Block Effects', item: 'torch', cat: 'perf', defaultOn: false,
        desc: 'Less torch smoke, dripping water and other effects blocks make.',
        options: [{ id: 'keep', label: 'Keep', type: 'select', def: '4', choices: [['2', 'Half'], ['4', 'A quarter'], ['0', 'None']] }]
    });
    const rainMod = Y.define({
        id: 'norain', name: 'No Rain', item: 'water_bucket', cat: 'perf', defaultOn: false, desc: 'Hides the rain, the snow or both.',
        options: [{ id: 'hide', label: 'Hide', type: 'select', def: 'rain', choices: [['rain', 'Rain'], ['snow', 'Snow'], ['both', 'Rain and snow']] }]
    });
    const hides = kind => rainMod._on && (rainMod.o.hide === 'both' || rainMod.o.hide === kind);
    // rain you can't see shouldn't splash or make noise. The Snow Theme turns rain into snow, same thing there.
    const dry = () => { if (hides('rain')) return true; const s = Y.mods.get('snow'); return !!(s && s._on && s.o.world); };
    let turn = 0;
    function hookWorld(w) {
        const gs = G().gameScene, er = gs && gs.effectRenderer, wt = gs && gs.weather;
        if (er && !er.__ytCap && typeof er.addEffect === 'function' && er.fxLayers) {
            const orig = er.addEffect;
            er.addEffect = function () {
                if (capMod._on) { let c = 0; for (const l of this.fxLayers) c += l[0].length + l[1].length; if (c >= capMod.o.max) return; }
                return orig.apply(this, arguments);
            };
            Object.defineProperty(er, '__ytCap', { value: true });
        }
        if (w && !w.__ytFx && typeof w.displayBarrierParticles === 'function') {
            const orig = w.displayBarrierParticles;
            w.displayBarrierParticles = function () {
                if (fxMod._on) {
                    let bar = false; try { bar = P().getActiveItemStack().item.name === 'barrier'; } catch (e) {}   // barriers show up through this too
                    const k = +fxMod.o.keep; if (!bar && (!k || ++turn % k)) return;
                }
                return orig.apply(this, arguments);
            };
            Object.defineProperty(w, '__ytFx', { value: true });
        }
        if (wt && !wt.__ytRain && typeof wt.update === 'function') {
            const orig = wt.update;
            // hidden through the material: with the meshes themselves off, Miniblox would build them again every frame
            wt.update = function () {
                for (const k of ['rain', 'snow']) if (this[k] && this[k].mesh) this[k].mesh.material.visible = !hides(k);
                return orig.apply(this, arguments);
            };
            Object.defineProperty(wt, '__ytRain', { value: true });
        }
        // The rain's sound and splashes come right after this in the world's update, and first ask how hard it rains.
        // That one question gets a zero for an answer.
        if (w && !w.__ytDry && typeof w.updateWeatherStrengths === 'function' && typeof w.getRainStrength === 'function' && /updateWeatherStrengths\(\),[\w$]+\(this\)/.test(String(w.update))) {
            const step = w.updateWeatherStrengths, ask = w.getRainStrength;
            let next = false;
            w.updateWeatherStrengths = function () { next = false; const r = step.apply(this, arguments); next = dry(); return r; };
            w.getRainStrength = function () { if (next) { next = false; return 0; } return ask.apply(this, arguments); };
            Object.defineProperty(w, '__ytDry', { value: true });
        }
    }
    Y.on('join', w => { hookTiles(); hookWorld(w); });

    // menus and the window being behind another one
    // Both ask for a lower limit. It goes on top of the FPS setting, which stays what you set it to.
    const limits = new Map();
    let hooked = false;
    function hookFps() {
        const s = Y.settings();
        if (hooked || !s || typeof s.maxFramerateMinFrameMs !== 'function') return;
        const orig = s.maxFramerateMinFrameMs;
        s.maxFramerateMinFrameMs = function () {
            const own = orig.apply(this, arguments);
            if (!limits.size) return own;
            let ms = own; for (const v of limits.values()) ms = Math.max(ms, 1000 / v);
            return ms;
        };
        hooked = true;
    }
    Y.on('settings', hookFps);
    const menuMod = Y.define({
        id: 'menufps', name: 'Lighter Menus', item: 'iron_bars', cat: 'perf', defaultOn: true,
        desc: 'Limits the FPS behind open menus.',
        options: [{ id: 'cap', label: 'Limit', type: 'select', def: '60', choices: [['30', '30 FPS'], ['60', '60 FPS'], ['75', '75 FPS']] }]
    });
    const bgMod = Y.define({
        id: 'bgfps', name: 'Background FPS', item: 'clock', cat: 'perf', defaultOn: false,
        desc: 'Lowers the FPS while you are in another window.',
        options: [{ id: 'cap', label: 'Limit', type: 'select', def: '15', choices: [['5', '5 FPS'], ['15', '15 FPS'], ['30', '30 FPS']] }]
    });
    const ask = (id, v) => { if (v) limits.set(id, v); else limits.delete(id); };
    let menuSince = 0, awaySince = 0;
    Y.on('frame', (dt, t) => {
        if (frame % 6) return;
        const inW = Y.inWorld();
        const menu = inW && menuMod._on && !document.pointerLockElement && !Y.typing();
        menuSince = menu ? menuSince || t : 0;
        ask('menu', menu && t - menuSince > 150 ? +menuMod.o.cap : 0);
        // a replay being recorded, or a stream running in the other window, should stay smooth
        const away = inW && bgMod._on && !document.hasFocus() && !(Y.recording && Y.recording()) && !Y.mods.isOn('streamer');
        awaySince = away ? awaySince || t : 0;
        ask('away', away && t - awaySince > 1500 ? +bgMod.o.cap : 0);
    });
    // 1.3 and older changed the setting itself, and so did the Unlock FPS mod until 1.14. Put it back if that was still going on.
    Y.settingsReady().then(s => {
        const was = Y.data('menuFpsSaved'), before = Y.data('fpsWas');
        if (before && s && s.maxFramerate) { if (s.maxFramerate.value === 'Unlimited') s.maxFramerate.value = before; Y.data('fpsWas', null); }
        if (was != null && s && s.maxFramerate) { if (s.maxFramerate.value === menuMod.o.cap) s.maxFramerate.value = was; Y.data('menuFpsSaved', null); Y.store.save(false); }
    });
})();
