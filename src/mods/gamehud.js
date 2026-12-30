/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
(function () {
    'use strict';
    const Y = window.__YETI__;
    if (!Y || Y.gameHud) return;

    const root = () => document.querySelector('#react > div:has(> canvas)');
    const fixed = e => getComputedStyle(e).position === 'fixed';
    const INFO = /^\d+ FPS$|^\d+\s*ms( ±|$)|^XYZ -?\d|^\d+ CPS$/;
    function info() {
        const r = root(); if (!r) return null;
        for (const e of r.children) if (e.childElementCount && !e.firstElementChild.childElementCount && INFO.test(e.firstElementChild.textContent.trim()) && fixed(e)) return e;
        return null;
    }
    function minimap() {
        const r = root(); if (!r) return null;
        for (const e of r.children) { const c = e.firstElementChild; if (c && c.tagName === 'CANVAS' && c.clientWidth < innerWidth * 0.8 && fixed(e)) return e; }
        return null;
    }
    const chat = () => {
        const all = [...document.querySelectorAll('[data-chat-ui]:not([role="dialog"])')], line = all.find(e => e.querySelector('input'));
        return [line, all.find(e => e !== line)];
    };
    const switchOff = (...names) => () => { const s = Y.settings(); for (const n of names) if (s && s[n]) s[n].value = false; };
    const PARTS = [
        { id: 'mb-info', label: 'Miniblox info', from: 'left top', find: info, off: switchOff('showFps', 'showCoordinates', 'showCps', 'showNetwork') },
        { id: 'mb-map', label: 'Minimap', from: 'right top', find: minimap, off: switchOff('showMinimap') },
        { id: 'mb-kills', label: 'Kill feed', from: 'right top', empty: [384, 44], find: () => document.querySelector('[data-scope="toast"][data-part="group"][data-placement="top-end"]'), off: switchOff('showKillFeed') },
        { id: 'mb-hotbar', label: 'Hotbar', from: 'center bottom', find: () => document.querySelector('[data-bottom-hud] > [data-hud-touch], [data-bottom-hud] div[data-hud-touch]') },
        { id: 'mb-chat', label: 'Chat', from: 'left bottom', find: () => chat()[0], more: () => chat()[1] }
    ];

    function box(part) {
        const r = part.el.getBoundingClientRect();
        if (!part.empty || r.width > 1) return r;
        const s = (saved(part.id) || {}).s || 1, w = part.empty[0] * s;
        return { left: r.right - w, top: r.top, width: w, height: part.empty[1] * s };
    }
    const saved = id => Y.hud.saved(id);
    function put(part) {
        const e = part.el, p = saved(part.id); if (!e) return;
        const at = p && (p.dx || p.dy) ? `${(p.dx * 100).toFixed(3)}vw ${(p.dy * 100).toFixed(3)}vh` : '', size = p && p.s && p.s !== 1 ? String(p.s) : '';
        move(e, at, size, part.from);
        const log = part.more && part.more(); if (!log) return;
        const wide = at || size ? `${(100 - (p.dx || 0) * 100) / (p.s || 1)}vw` : '';
        if (e.__wide !== wide) e.style.maxWidth = e.__wide = wide;
        const a = getComputedStyle(e), b = getComputedStyle(log), px = v => parseFloat(v) || 0;
        move(log, at, size, `${px(a.left) - px(b.left)}px calc(100% + ${px(b.bottom) - px(a.bottom)}px)`);
    }
    function move(e, at, size, from) {
        if (e.style.translate !== at) e.style.translate = at;
        if (e.style.scale !== size) { e.style.scale = size; e.style.transformOrigin = size ? from : ''; }
    }
    function look() {
        for (const part of PARTS) {
            if (!part.el || !part.el.isConnected || part.el.closest('#react') === null) part.el = saved(part.id) || Y.hud.editing ? part.find() : null;
            put(part);
        }
    }
    let n = 0;
    Y.on('tick', () => { if (Y.inWorld() && (Y.hud.editing || ++n % 5 === 0)) look(); });

    for (const part of PARTS) Y.hud.add({
        id: part.id, label: part.label, bg: false, off: part.off,
        render: editing => editing && part.el && part.el.isConnected && (part.empty || part.el.offsetWidth) ? `<span class="yt-dim">${part.label}</span>` : null,
        after(el) { this.place(el); },
        place(el) {
            put(part);
            if (!part.el) return;
            const r = box(part), s = el.style;
            s.position = 'absolute'; s.boxSizing = 'border-box';
            s.left = r.left + 'px'; s.top = r.top + 'px'; s.width = r.width + 'px'; s.height = r.height + 'px';
        },
        drop(x, y, p) {
            const r = box(part);
            p.dx = (p.dx || 0) + (x - r.left) / innerWidth; p.dy = (p.dy || 0) + (y - r.top) / innerHeight;
        }
    });
    Y.gameHud = { parts: PARTS };
})();
