/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// Lag Detector and Smooth Hits
(function () {
    'use strict';
    const Y = window.__YETI__;
    if (!Y || Y.__lag) return;
    Y.__lag = true;
    const { now, h, esc } = Y;
    const G = () => Y.game();
    const P = () => { const g = G(); return g && g.player; };
    const S = () => Y.settings();
    const wait = ms => new Promise(r => setTimeout(r, ms));

    // lag detector
    // When the FPS drop it lists what is around, tries the likeliest thing first and leaves it off only if that helped.
    const mod = Y.define({
        id: 'lagfinder', name: 'Lag Detector', item: 'observer', cat: 'perf', defaultOn: false,
        desc: 'Finds out what makes you lag and turns it off until you leave the world.',
        options: [
            { id: 'below', label: 'Step in below', type: 'range', min: 10, max: 120, step: 5, def: 30, fmt: v => v + ' FPS' },
            { id: 'things', label: 'May hide items, mobs and chests', desc: 'Only the ones farther away. Players always stay.', type: 'bool', def: true },
            { id: 'gfx', label: 'May turn graphics down', type: 'bool', def: true },
            { id: 'say', label: 'Tell me what it did', type: 'bool', def: true }],
        extraRows(into, ui) {
            into.appendChild(ui.buttonsRow('Look for lag now', '', [{ label: running ? 'Looking...' : 'Look', onClick: () => { if (!Y.inWorld()) return Y.toast('Join a world first'); Y.menu.close(); Y.toast('Looking for lag, keep playing'); look(true); } }]));
            for (const o of off) into.appendChild(ui.buttonsRow(o.label, o.gain ? 'Off, that gave you ' + o.gain + ' FPS' : 'Off', [{ label: 'Turn back on', onClick: (b) => { undo(o); const row = b.closest('.yt-row'); if (row) row.remove(); } }]));
        },
        disable() { undoAll(); }
    });

    let frames = [], running = false, lowFor = 0, joined = 0, nextLook = 0, seenAt = 0;
    const off = [], tried = new Map();
    Y.on('frame', dt => { if (!mod._on && !running) return; if (dt > 0) frames.push(dt); if (frames.length > 400) frames.splice(0, 200); });
    const fpsNow = n => { const f = frames.slice(-n); if (f.length < 5) return 0; let t = 0; for (const x of f) t += x; return f.length / t; };
    // average over a stretch of play, without the odd single hiccup
    async function measure(ms) {
        frames = []; await wait(ms);
        const f = frames.slice().sort((a, b) => a - b).slice(0, Math.max(3, Math.floor(frames.length * 0.94)));
        let t = 0; for (const x of f) t += x;
        return f.length >= 3 ? f.length / t : 0;
    }

    // hiding things
    const hidden = new Map();   // entity id -> kind
    const root = e => e.mesh && (e.mesh.isObject3D ? e.mesh : e.mesh.group || e.mesh.object);
    const kindOf = e => { if (e === P() || e.profile || !e.mesh) return ''; if (typeof e.getEntityItem === 'function') return 'items'; return typeof e.getHealth === 'function' ? 'mobs' : 'other'; };
    function show(e) {
        const m = e.mesh; if (!m || !m.__ytLag) return;
        const was = m.__ytLag; delete m.__ytLag; delete m.render; if (was.render) m.render = was.render;
        for (const [o, mask] of was.masks) o.layers.mask = mask;
    }
    function hide(e) {
        const m = e.mesh, r = root(e); if (!m || m.__ytLag || !r || !r.traverse) return;
        const masks = []; r.traverse(o => { if (o.layers) { masks.push([o, o.layers.mask]); o.layers.mask = 0; } });
        m.__ytLag = { masks, render: Object.prototype.hasOwnProperty.call(m, 'render') ? m.render : null };
        m.render = () => {};
    }
    const KEEP = { items: 16, mobs: 10, other: 10 };
    function hideFar() {
        const w = G() && G().world, p = P(); if (!w || !p) return;
        const kinds = new Set(off.filter(o => o.kind).map(o => o.kind)); if (testing) kinds.add(testing);
        const by = {};
        for (const e of w.entities.values()) { const k = kindOf(e); if (!k) continue; if (!kinds.has(k)) { if (e.mesh.__ytLag) show(e); continue; } (by[k] = by[k] || []).push([p.pos.distanceToSquared(e.pos), e]); }
        for (const k in by) by[k].sort((a, b) => a[0] - b[0]).forEach(([d, e], i) => (i < KEEP[k] && d < 40 * 40 ? show : hide)(e));
    }
    let testing = '';
    const count = kind => { let n = 0; try { for (const e of G().world.entities.values()) if (kindOf(e) === kind) n++; } catch (e) { /* loading */ } return n; };
    const chests = () => { try { return G().gameScene.tileEntityRenderer.tileEntityModels.size || 0; } catch (e) { return 0; } };

    // what could be it. "cost" is only a guess for the order, the test decides.
    const setting = (id, label, value, cost) => ({
        id, label, cost: () => { const s = S()[id]; return s && s.value !== value(s) ? cost : 0; },
        off() { const s = S()[id]; this.was = s.value; s.value = value(s); keepNote(id, this.was); },
        on() { const s = S()[id]; if (s && this.was !== undefined) s.value = this.was; keepNote(id); }
    });
    const thing = (kind, name, from, each) => ({
        id: kind, kind, get label() { return this.n + ' ' + name; }, cost() { const n = this.n = count(kind); return n >= from ? n * each : 0; },
        off() { testing = kind; hideFar(); }, on() { if (testing === kind) testing = ''; hideFar(); }
    });
    const none = v => () => v;
    const THINGS = [
        thing('items', 'dropped items', 40, 0.12), thing('mobs', 'mobs', 25, 0.35), thing('other', 'boats, arrows and other things', 40, 0.12),
        { id: 'chests', get label() { return this.n + ' chests and signs'; }, cost() { this.n = chests(); const m = Y.mods.get('chestcull'); return this.n >= 40 && (!m._on || m.o.dist > 6) ? this.n * 0.08 : 0; },
            off() { const m = Y.mods.get('chestcull'); this.was = [m._on, m.o.dist]; Y.mods.setOpt(m, 'dist', 6); if (!m._on) Y.mods.setOn(m, true); },
            on() { const m = Y.mods.get('chestcull'); if (!this.was) return; Y.mods.setOpt(m, 'dist', this.was[1]); if (!this.was[0]) Y.mods.setOn(m, false); } }
    ];
    const lower = to => s => Math.min(+s.value, to);
    const GFX = [
        setting('globalIllumination', 'Global illumination', none('Off'), 14), setting('volumetricFog', 'Volumetric fog', none(false), 12), setting('godRays', 'God rays', none('Off'), 10),
        setting('shadows', 'Shadows', none('None'), 11), setting('waterShaders', 'Water shaders', none(false), 8), setting('motionBlur', 'Motion blur', none(false), 7), setting('bloom', 'Bloom', none(0), 7),
        setting('antialiasing', 'Antialiasing', none(false), 6), setting('particles', 'Particles', lower(20), 6), setting('clouds', 'Clouds', none('None'), 4), setting('dynamicLighting', 'Dynamic lighting', none(false), 4),
        setting('grassWave', 'Waving grass', none(false), 3), setting('resolution', 'Sharpness (now 75%)', lower(75), 3), setting('renderDistance', 'Render distance (now 4)', lower(4), 2.5)
    ];
    // Miniblox saves its settings, so remember the old ones in case the tab closes before they are back
    function keepNote(id, was) { const n = Object.assign({}, Y.data('lagWas')); if (was === undefined) delete n[id]; else if (!(id in n)) n[id] = was; Y.data('lagWas', Object.keys(n).length ? n : null); }
    Y.settingsReady().then(s => { const n = Y.data('lagWas'); if (!s || !n) return; for (const k in n) if (s[k]) s[k].value = n[k]; Y.data('lagWas', null); });

    function undo(o) { const i = off.indexOf(o); if (i >= 0) off.splice(i, 1); try { o.on(); } catch (e) { Y.WARN('lag undo', e); } hideFar(); }
    function undoAll() { for (const o of off.slice().reverse()) undo(o); testing = ''; }

    async function look(asked) {
        if (running) return; running = true;
        const w = G().world, found = [];
        const over = () => !Y.inWorld() || G().world !== w || document.hidden || (!mod._on && !asked);
        try {
            let base = await measure(1000); const start = base, goal = Math.max(mod.o.below * 1.25, asked ? 0 : 1);
            const list = [...(mod.o.things ? THINGS : []), ...(mod.o.gfx ? GFX : [])].filter(o => !off.includes(o)).map(o => { let c = 0; try { c = o.cost(); } catch (e) { /* not in this version */ } return [c, o]; })
                .filter(([c, o]) => c > 0 && !(tried.get(o.id) > now() - (asked ? 0 : 240000))).sort((a, b) => b[0] - a[0]).slice(0, asked ? 14 : 6);
            for (const [, o] of list) {
                if (over()) break;
                if (!asked && base >= goal) break;
                tried.set(o.id, now());
                o.off(); await wait(650);
                const fps = over() ? 0 : await measure(900);
                if (over()) { o.on(); testing = ''; break; }
                if (fps > base * 1.07 && fps - base >= 1.5) { o.gain = Math.round(fps - base); off.push(o); found.push(o); base = fps; }
                else o.on();
                testing = '';
            }
            hideFar();
            if (!over() && (mod.o.say || asked)) {
                if (found.length) Y.toast('Off for now: ' + found.map(o => o.label.toLowerCase()).join(', ') + '. ' + Math.round(start) + ' to ' + Math.round(base) + ' FPS');
                else if (asked) Y.toast(list.length ? 'Nothing here costs you much. ' + Math.round(start) + ' FPS' : 'There is nothing left to turn off');
            }
        } catch (e) { Y.WARN('lag detector', e); }
        running = false; lowFor = 0; nextLook = now() + (found.length ? 30000 : 90000);
    }
    Y.on('join', () => { joined = now(); lowFor = 0; tried.clear(); });
    Y.on('leave', () => { undoAll(); hidden.clear(); });
    Y.on('tick', () => {
        if (!Y.inWorld()) return;
        if (off.some(o => o.kind) || testing) hideFar();
        const t = now(), gap = Math.min(1000, t - seenAt); seenAt = t;
        // menus have their own FPS limit and a window in the back gets hardly any frames, neither of that is lag
        if (!mod._on || running || t - joined < 12000 || t < nextLook || document.hidden || !document.hasFocus() || !Y.playing()) { lowFor = 0; return; }
        const f = fpsNow(40); if (!f) return;
        lowFor = f < mod.o.below ? lowFor + gap : 0;
        if (lowFor > 3500) look(false);
    });

    // smooth hits
    // Around a hit a lot happens in the same frame: chunks that just came in, the map being drawn, crit particles if you want those gone.
    // Your hits themselves are left alone, they go out at the same moment with or without this.
    const hits = Y.define({
        id: 'smoothhits', name: 'Smooth Hits', item: 'diamond_sword', cat: 'perf', defaultOn: false,
        desc: 'Keeps the game from stuttering while you fight. It doesn\'t change your hits.',
        options: [
            { id: 'crit', label: 'Crit and magic particles', type: 'bool', def: true },
            { id: 'chunks', label: 'Load chunks while you fight', desc: 'Off waits for a break in the fight, 2 seconds at most.', type: 'bool', def: false },
            { id: 'map', label: 'Update the map while you fight', type: 'bool', def: false }]
    });
    let fightTill = 0, waiting = 0;
    const fighting = () => hits._on && now() < fightTill;
    Y.fighting = () => fighting() && !hits.o.map;
    const isCrit = t => { try { return /^(magic_?)?crit(_?magic)?$/i.test(t.particleName || t.getParticleName()); } catch (e) { return false; } };
    // Crit stars only for a hit that landed, and once for each. hurtTime starts at 10 when somebody gets hit and goes down one per
    // tick, so it says when that was. The stars can come in a moment before it, then they wait for up to 3 ticks.
    const starred = new WeakMap();   // who -> when the hit was that already got its stars, for both kinds
    function landed(e, kind) {
        const dead = e.deathTime > 0 || typeof e.getHealth === 'function' && e.getHealth() <= 0;
        if (!(e.hurtTime > 0) && !dead) return 0;
        const at = now() - (dead ? 0 : Math.max(0, 10 - e.hurtTime) * 50); let s = starred.get(e); if (!s) starred.set(e, s = {});
        if (Math.abs(at - s[kind]) < 300) return -1;
        s[kind] = at; return 1;
    }
    function hookHits() {
        const g = G(), c = g.controller, er = g.gameScene && g.gameScene.effectRenderer, cm = g.chunkManager;
        if (c && !c.__ytHits && typeof c.attackEntity === 'function') {
            const attack = c.attackEntity;
            c.attackEntity = function () { fightTill = now() + 700; return attack.apply(this, arguments); };
            Object.defineProperty(c, '__ytHits', { value: true });
        }
        if (er && !er.__ytHits && typeof er.emitParticleAtEntity === 'function') {
            const emit = er.emitParticleAtEntity, spawn = er.spawnEffectParticle, yes = () => true;
            let burst = false;   // the server said somebody crit, and these are the particles for it
            const during = f => function () { const was = burst; burst = true; try { return f.apply(this, arguments); } finally { burst = was; } };
            const emitCrit = during(emit);
            er.emitParticleAtEntity = function (w, who, type) {
                if (!isCrit(type)) return emit.apply(this, arguments);
                if (hits._on && !hits.o.crit && this === er) return;
                const show = () => {
                    emitCrit.call(this, w, who, type);
                    const e = (this.particleEmitters || []).at(-1);
                    if (e && e.attachedEntity === who && typeof e.update === 'function') e.update = during(e.update);   // it goes on for two more ticks
                };
                if (this !== er || !who || typeof who.hurtTime !== 'number') return show();
                const kind = /magic/i.test(type.particleName || type.getParticleName()) ? 'magic' : 'crit';
                let left = 3; const look = () => { const r = landed(who, kind); if (r > 0) show(); else if (!r && left--) setTimeout(look, 55); };
                look();
            };
            // The particle setting is a dice roll for each particle, and Max FPS puts it at 20%. That's fine for smoke, but you
            // want to see every crit. Only the real ones: arrows and some trails use the same little stars, those follow the setting.
            // Block Hunt never shows particles because they would give players away, so nothing changes there.
            if (typeof spawn === 'function') er.spawnEffectParticle = function () {
                const s = burst && Y.settings(), full = s && s.particles && s.particles.value > 0 && G().serverInfo.serverCategory !== 'blockhunt';
                if (!full) return spawn.apply(this, arguments);
                this.canSpawnParticle = yes;
                try { return spawn.apply(this, arguments); } finally { delete this.canSpawnParticle; }
            };
            Object.defineProperty(er, '__ytHits', { value: true });
        }
        if (cm && !cm.__ytHits && typeof cm.fixedUpdate === 'function') {
            const upd = cm.fixedUpdate;
            cm.fixedUpdate = function () {
                if (fighting() && !hits.o.chunks) { if (!waiting) waiting = now(); if (now() - waiting < 2000) return; if (now() - waiting > 2600) waiting = 0; } else waiting = 0;
                return upd.apply(this, arguments);
            };
            Object.defineProperty(cm, '__ytHits', { value: true });
        }
    }
    Y.on('tick', () => { if (Y.inWorld()) { try { hookHits(); } catch (e) { if (!hits.bad) { hits.bad = true; Y.WARN('smooth hits', e); } } } });
})();
