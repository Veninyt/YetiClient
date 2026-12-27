/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// Custom time: the sky shows the time you pick. The world keeps its own time, only the drawing gets another one.
(function () {
    'use strict';
    const Y = window.__YETI__;
    if (!Y || Y.__sky) return;
    Y.__sky = true;
    const DAY = 24000;

    // Miniblox starts its day at sunrise: 0 is 6 AM, 6000 is noon
    const ticksOf = hour => ((hour - 6) * 1000 + DAY) % DAY;
    const NAMES = { 0: 'midnight', 6: 'sunrise', 12: 'noon', 18: 'sunset', 24: 'midnight' };
    function clock(v) {
        const hh = Math.floor(v) % 24, mm = Math.round((v % 1) * 60);
        return `${hh % 12 || 12}:${String(mm).padStart(2, '0')} ${hh < 12 ? 'AM' : 'PM'}${NAMES[v] ? ', ' + NAMES[v] : ''}`;
    }

    let since = 0;   // the world's age when the clock started, for "Time keeps going"
    const age = () => { const g = Y.game(); return (g && g.world && g.world.totalTime) || 0; };
    const mod = Y.define({
        id: 'customtime', name: 'Custom Time', item: 'clock', cat: 'visual', defaultOn: false,
        desc: 'Pick the time of day you see. Nobody else sees it.',
        options: [
            { id: 'hour', label: 'Time', type: 'range', min: 0, max: 24, step: 0.25, def: 12, fmt: clock },
            { id: 'moving', label: 'Time keeps going', desc: 'It starts at the time you picked.', type: 'bool', def: false }
        ],
        enable() { since = age(); },
        onOption() { since = age(); }
    });
    Y.on('join', () => { since = age(); });

    function shown(w) {
        let t = ticksOf(mod.o.hour);
        if (mod.o.moving) t += w.totalTime - since;
        // keep the day it is, the moon goes by that
        return Math.floor(w.worldTime / DAY) * DAY + ((t % DAY) + DAY) % DAY;
    }
    // runs fn while the world says it's our time, then puts the real one back
    function withTime(w, fn, self, args) {
        if (!mod || !mod._on || !w || typeof w.worldTime !== 'number') return fn.apply(self, args);
        const real = w.worldTime;
        w.worldTime = shown(w);
        try { return fn.apply(self, args); } finally { w.worldTime = real; }
    }
    function hook(o, name) {
        const orig = o[name], w = () => { const g = Y.game(); return g && g.world; };
        o[name] = function () { return withTime(w(), orig, this, arguments); };
        Object.defineProperty(o, '__ytTime', { value: true });
    }

    // the sun, moon, stars, sky and light
    function hookScene() {
        const g = Y.game(), s = g && g.gameScene;
        if (s && !s.__ytTime && typeof s.update === 'function') hook(s, 'update');
    }
    // the fog looks at the time by itself while the picture is drawn
    let looked = false;
    async function hookFog() {
        if (looked) return;
        looked = true;
        const ns = await Y.importModule(await Y.indexReady());
        for (const v of Y.exportsOf(ns)) {
            let is = false; try { is = typeof v === 'function' && typeof v.sampleFogTimeDensity === 'function'; } catch (e) {}
            if (is) { if (!v.__ytTime) hook(v, 'sampleFogTimeDensity'); break; }
        }
    }
    Y.on('tick', () => {
        if (!mod._on || !Y.inWorld()) return;
        hookScene();
        hookFog().catch(e => Y.WARN('fog time', e));
    });
})();
