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
    if (!Y || Y.hatData) return;

    const LIST = [];
    const hat = (id, name, group, make, tint) => LIST.push({ id, name, group, make, tint });

    const NAMES = ['front', 'right', 'left', 'back', 'top', 'bottom'];
    const toRgb = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
    function build(h) {
        if (h.built) return h.built;
        let seed = 7; for (const ch of h.id) seed = (seed * 31 + ch.charCodeAt(0)) % 2147483647;
        const rnd = () => (seed = seed * 16807 % 2147483647) / 2147483647;
        const boxes = [], patches = [];
        const B = {
            box(x0, y0, z0, x1, y1, z1, paint, o) {
                const b = { b: [x0 / 16, x1 / 16, y0 / 16, y1 / 16, z0 / 16, z1 / 16], r: {} };
                if (o && (o.rx || o.ry || o.rz)) {
                    const p = o.at || [(x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2], q = turnBy(o.rx, o.ry, o.rz);
                    b.at = p.map(v => v / 16); b.q = q; b.b = [(x0 - p[0]) / 16, (x1 - p[0]) / 16, (y0 - p[1]) / 16, (y1 - p[1]) / 16, (z0 - p[2]) / 16, (z1 - p[2]) / 16];
                }
                const w = x1 - x0, hh = y1 - y0, d = z1 - z0;
                for (const n of NAMES) {
                    if (o && o.skip && o.skip.includes(n)) continue;
                    const pw = Math.max(1, Math.round(n === 'left' || n === 'right' ? d : w)), ph = Math.max(1, Math.round(n === 'top' || n === 'bottom' ? d : hh));
                    const px = [];
                    for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) {
                        const c = typeof paint === 'function' ? paint(n, x, y, pw, ph) : paint;
                        if (!c) { px.push(null); continue; }
                        const f = (o && o.flat ? 1 : 0.95 + rnd() * 0.09) * (ph > 3 && n !== 'top' && n !== 'bottom' ? 1.03 - 0.07 * y / ph : 1);
                        px.push(toRgb(c).map(v => Math.min(255, Math.round(v * f))));
                    }
                    patches.push({ b, n, w: pw, h: ph, px });
                }
                boxes.push(b);
            },
            ring(y0, y1, g, t, paint) {
                B.box(-g, y0, -g, g, y1, -g + t, paint); B.box(-g, y0, g - t, g, y1, g, paint);
                B.box(-g, y0, -g + t, -g + t, y1, g - t, paint, { skip: ['front', 'back'] }); B.box(g - t, y0, -g + t, g, y1, g - t, paint, { skip: ['front', 'back'] });
            },
            brim(y, r, t, paint) { B.box(-r, y, -r + 1.5, r, y + t, r - 1.5, paint); B.box(-r + 1.5, y + 0.03, -r, r - 1.5, y + t - 0.03, r, paint); }
        };
        h.make(B, h.color || h.tint);
        patches.sort((a, b) => b.h - a.h);
        const W = 128; let x = 0, y = 0, row = 0;
        for (const p of patches) { if (x + p.w > W) { x = 0; y += row; row = 0; } p.x = x; p.y = y; x += p.w; row = Math.max(row, p.h); }
        let H = 16; while (H < y + row) H *= 2;
        const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
        const c = cv.getContext('2d'), im = c.createImageData(W, H);
        for (const p of patches) {
            p.b.r[p.n] = [p.x, p.y, p.w, p.h];
            p.px.forEach((v, i) => { if (!v) return; const k = ((p.y + (i / p.w | 0)) * W + p.x + i % p.w) * 4; im.data[k] = v[0]; im.data[k + 1] = v[1]; im.data[k + 2] = v[2]; im.data[k + 3] = 255; });
        }
        c.putImageData(im, 0, 0);
        return h.built = { atlas: cv, boxes, face: h.group === 'Face' || h.group === 'Blindfolds' };
    }
    function turnBy(rx = 0, ry = 0, rz = 0) {
        const f = a => [Math.sin(a * Math.PI / 360), Math.cos(a * Math.PI / 360)], [sx, cx] = f(rx), [sy, cy] = f(ry), [sz, cz] = f(rz);
        return [sx * cy * cz + cx * sy * sz, cx * sy * cz - sx * cy * sz, cx * cy * sz + sx * sy * cz, cx * cy * cz - sx * sy * sz];
    }

    const stripes = (a, b, n) => (s, x, y) => (x + y) % (n * 2) < n ? a : b;
    const upright = (a, b, n) => (s, x) => x % (n * 2) < n ? a : b;
    const spots = (base, dot, list) => (s, x, y) => list.some(([a, b]) => a === x && b === y) ? dot : base;
    const rows = (map, art, other) => (s, x, y) => { const r = art[s]; if (!r) return other; const ch = r[Math.min(r.length - 1, y)][x]; return ch === undefined ? other : ch === '.' ? null : map[ch] || other; };
    const seeded = (list, n) => { const v = [...list].map((c, i) => c.charCodeAt(1) + i * 7); return (s, x, y) => list[(x * 7 + y * 13 + (x * y * 5) + v[0] + s.length * n) % list.length]; };

    hat('tophat', 'Top Hat', 'Everyday', b => { const k = '#23212b'; b.brim(7.5, 6.5, 0.8, k); b.box(-4, 8.2, -4, 4, 15, 4, k); b.box(-4.15, 8.3, -4.15, 4.15, 10, 4.15, '#a62b33'); });
    hat('bowler', 'Bowler', 'Everyday', b => { const k = '#3a2c25'; b.brim(7.4, 5.9, 0.8, k); b.box(-4.2, 8.2, -4.2, 4.2, 11.4, 4.2, k); b.box(-3.2, 11.4, -3.2, 3.2, 12.4, 3.2, k); b.box(-4.35, 8.2, -4.35, 4.35, 9.3, 4.35, '#1c1613'); });
    hat('cap', 'Baseball Cap', 'Everyday', b => { const r = '#c13b38'; b.box(-4.6, 6.6, -4.6, 4.6, 9.4, 4.6, (s, x, y, w) => s === 'front' && x > 2 && x < w - 3 && y < 2 ? '#f3efe6' : r); b.box(-4, 6.5, -9, 4, 7.2, -4.5, '#9d2d2c'); b.box(-0.6, 9.4, -0.6, 0.6, 9.9, 0.6, '#9d2d2c'); });
    hat('capback', 'Backwards Cap', 'Everyday', b => { const r = '#2d4f8a'; b.box(-4.6, 6.6, -4.6, 4.6, 9.4, 4.6, r); b.box(-4, 6.2, 4.5, 4, 6.9, 9, '#223d6d'); b.box(-0.6, 9.4, -0.6, 0.6, 9.9, 0.6, '#223d6d'); b.box(-2.5, 6.7, -4.75, 2.5, 7.6, -4.5, '#e9e4d6'); });
    hat('beanie', 'Beanie', 'Everyday', b => { b.box(-4.6, 7, -4.6, 4.6, 9.8, 4.6, '#3d7a5b'); b.box(-3.6, 9.8, -3.6, 3.6, 10.8, 3.6, '#3d7a5b'); b.box(-4.9, 5.4, -4.9, 4.9, 7.4, 4.9, upright('#4d9470', '#36704f', 1)); b.box(-1.3, 10.8, -1.3, 1.3, 13.2, 1.3, seeded(['#f1ece0', '#ddd6c6', '#fbf8f0'], 3)); });
    hat('stripebeanie', 'Striped Beanie', 'Everyday', b => { const p = (s, x, y) => s === 'top' ? '#26324a' : ['#f0b53c', '#26324a', '#e05b3a'][y % 3]; b.box(-4.6, 5.6, -4.6, 4.6, 10, 4.6, p); b.box(-3.6, 10, -3.6, 3.6, 11, 3.6, '#26324a'); });
    hat('propeller', 'Propeller Hat', 'Everyday', b => {
        const c = ['#d23c3c', '#f0c23c', '#3a7bd0', '#3da85a'];
        b.box(-4.5, 7, -4.5, 4.5, 9.8, 4.5, (s, x, y, w, h) => s === 'top' ? c[(x < w / 2 ? 0 : 1) + (y < h / 2 ? 0 : 2)] : c[(['front', 'right', 'back', 'left'].indexOf(s) + (x < w / 2 ? 0 : 1)) & 3]);
        b.box(-5, 6.8, -7.4, 5, 7.4, -4.4, '#d23c3c'); b.box(-0.4, 9.8, -0.4, 0.4, 11.6, 0.4, '#8c8f96');
        b.box(-4.4, 11.6, -0.8, 4.4, 12.1, 0.8, (s, x, y, w) => x < w / 2 ? '#f0c23c' : '#3a7bd0', { ry: 30, at: [0, 11.8, 0] });
    });
    hat('cowboy', 'Cowboy Hat', 'Everyday', b => {
        const t = '#8a5a33', d = '#6f4627'; b.box(-5, 7.4, -7.6, 5, 8.2, 7.6, t); b.box(-6.9, 7.8, -6, -4.9, 8.6, 6, t, { rz: -24 }); b.box(4.9, 7.8, -6, 6.9, 8.6, 6, t, { rz: 24 });
        b.box(-3.9, 8.2, -4.4, 3.9, 11.6, 4.4, t); b.box(-3.9, 11.6, -4.4, -0.9, 12.8, 4.4, t); b.box(0.9, 11.6, -4.4, 3.9, 12.8, 4.4, t); b.box(-4.05, 8.2, -4.55, 4.05, 9.4, 4.55, d);
    });
    hat('sombrero', 'Sombrero', 'Everyday', b => {
        const s = '#e0b45c'; b.brim(7.4, 10, 0.8, s); b.ring(7.9, 9, 10.1, 1, (n, x) => ['#c8372d', '#2f8a4c', '#f4efe2'][x % 3]);
        b.box(-3.9, 8.2, -3.9, 3.9, 11, 3.9, s); b.box(-2.8, 11, -2.8, 2.8, 13.4, 2.8, s); b.box(-4.05, 8.4, -4.05, 4.05, 9.6, 4.05, (n, x) => ['#c8372d', '#f4efe2', '#2f8a4c', '#f4efe2'][x % 4]);
    });
    hat('straw', 'Straw Hat', 'Everyday', b => { const p = (s, x, y) => (x + y) % 2 ? '#e4c474' : '#d6b25e'; b.brim(7.4, 7.2, 0.7, p); b.box(-4.1, 8.1, -4.1, 4.1, 11.2, 4.1, p); b.box(-4.25, 8.1, -4.25, 4.25, 9.4, 4.25, '#b5322c'); });
    hat('beret', 'Beret', 'Everyday', b => { b.box(-4.5, 7.3, -4.5, 4.5, 8.4, 4.5, '#7d1f2b'); b.box(-5.2, 8.4, -4.8, 6.2, 10, 5, '#a02a38', { rz: -7, at: [0, 8.4, 0] }); b.box(0.2, 10, -0.4, 0.9, 11, 0.4, '#7d1f2b'); });
    hat('fez', 'Fez', 'Everyday', b => { b.box(-3.4, 8, -3.4, 3.4, 12.6, 3.4, '#b02c2c'); b.box(-0.4, 12.6, -0.4, 0.4, 13.1, 0.4, '#22201f'); b.box(0.2, 12.6, -0.2, 3.9, 12.9, 0.2, '#22201f'); b.box(3.5, 9.6, -0.5, 4.3, 12.9, 0.5, '#2f2b29'); });
    hat('flatcap', 'Flat Cap', 'Everyday', b => { const p = (s, x, y) => x % 3 === 0 || y % 3 === 0 ? '#6a665d' : '#827d72'; b.box(-4.7, 7, -4.2, 4.7, 9.2, 5, p); b.box(-4.6, 7, -6.6, 4.6, 8.4, -4.2, p); b.box(-3.6, 6.8, -7.2, 3.6, 7.4, -4.4, '#5b574f'); });
    hat('detective', 'Detective Hat', 'Everyday', b => { const p = (s, x, y) => (x + y) % 4 === 0 ? '#6b4b2f' : (x - y + 40) % 4 === 0 ? '#c3a071' : '#a07d50'; b.box(-4.6, 6.8, -4.6, 4.6, 10, 4.6, p); b.box(-3.6, 6.4, -8, 3.6, 7.1, -4.5, p); b.box(-3.6, 6.4, 4.5, 3.6, 7.1, 8, p); b.box(-4.95, 7.4, -2.4, -4.6, 10.2, 2.4, p); b.box(4.6, 7.4, -2.4, 4.95, 10.2, 2.4, p); b.box(-1.4, 10, -0.6, 1.4, 11, 0.6, '#6b4b2f'); });
    hat('sailor', 'Sailor Cap', 'Everyday', b => { b.box(-4.3, 7.4, -4.3, 4.3, 9.6, 4.3, '#eef1f4'); b.ring(7.2, 10.2, 5, 0.7, (s, x, y) => y === 1 ? '#2a4a86' : '#f6f8fa'); });
    hat('chef', 'Chef Hat', 'Everyday', b => { b.box(-4.4, 7.2, -4.4, 4.4, 10.4, 4.4, '#f2f2ee'); b.box(-5.4, 10.4, -5.4, 5.4, 14, 5.4, upright('#fbfbf8', '#e6e6e0', 2)); b.box(-4.2, 14, -4.2, 4.2, 15, 4.2, '#fbfbf8'); });
    hat('hardhat', 'Hard Hat', 'Everyday', b => { const y = '#f2b81e'; b.box(-4.8, 6.8, -4.8, 4.8, 9.4, 4.8, y); b.box(-3.9, 9.4, -3.9, 3.9, 10.4, 3.9, y); b.box(-1, 9.4, -4.9, 1, 11, 4.9, '#dba312'); b.box(-5.1, 6.4, -7, 5.1, 7.1, 5.4, y); });
    hat('miner', 'Miner Helmet', 'Everyday', b => { const y = '#c9782a'; b.box(-4.8, 6.6, -4.8, 4.8, 9.6, 4.8, y); b.box(-3.6, 9.6, -3.6, 3.6, 10.5, 3.6, y); b.box(-5, 6.3, -6.4, 5, 7, 5, '#a8601d'); b.box(-1.5, 7.4, -6.2, 1.5, 10.2, -4.7, '#55585e'); b.box(-1, 7.9, -6.5, 1, 9.7, -6.2, '#fff3b0', { flat: true }); });
    hat('graduate', 'Graduation Cap', 'Everyday', b => { b.box(-4.4, 7, -4.4, 4.4, 9, 4.4, '#23232b'); b.box(-6.4, 9, -6.4, 6.4, 9.8, 6.4, '#2c2c36'); b.box(-0.5, 9.8, -0.5, 0.5, 10.3, 0.5, '#e0b33a'); b.box(0, 9.8, -0.25, 6.6, 10.1, 0.25, '#e0b33a'); b.box(6.2, 6.4, -0.5, 7, 10.1, 0.5, upright('#e0b33a', '#c4962a', 1)); });
    hat('ushanka', 'Ushanka', 'Everyday', b => { const f = seeded(['#8d7a66', '#7d6b58', '#9c8a75'], 5), g = '#4c5a3f'; b.box(-4.5, 7, -4.5, 4.5, 10.8, 4.5, g); b.box(-4.9, 7, -5.4, 4.9, 10.4, -4.4, f); b.box(-5.5, 2.6, -2.6, -4.4, 9.4, 2.6, f); b.box(4.4, 2.6, -2.6, 5.5, 9.4, 2.6, f); b.box(-4.9, 5, 4.4, 4.9, 9.4, 5.3, f); b.box(-0.8, 8.2, -5.6, 0.8, 9.8, -5.4, '#c8372d'); });
    hat('bandana', 'Bandana', 'Everyday', b => { b.box(-4.6, 6.2, -4.6, 4.6, 9, 4.6, (s, x, y) => (x * 3 + y * 5) % 11 === 0 ? '#f3efe6' : '#b9312f'); b.box(-1.2, 6.2, 4.6, 1.2, 7.8, 5.8, '#962625'); b.box(-2.4, 3.4, 4.9, -0.6, 6.8, 5.4, '#b9312f', { rz: -14 }); b.box(0.6, 3, 4.9, 2.2, 6.8, 5.4, '#b9312f', { rz: 12 }); });
    hat('headphones', 'Headphones', 'Everyday', b => { b.box(-4.9, 8.6, -0.9, 4.9, 9.6, 0.9, '#2a2b31'); b.box(-5.3, 5, -0.8, -4.7, 9.4, 0.8, '#2a2b31'); b.box(4.7, 5, -0.8, 5.3, 9.4, 0.8, '#2a2b31'); b.box(-6, 1.8, -2, -4.6, 5.8, 2, '#d24b3e'); b.box(4.6, 1.8, -2, 6, 5.8, 2, '#d24b3e'); b.box(-6.3, 2.6, -1.2, -6, 5, 1.2, '#35363d'); b.box(6, 2.6, -1.2, 6.3, 5, 1.2, '#35363d'); });

    hat('ev-h-crown', 'Crown', 'Events', b => {
        const g = '#f0bf35'; b.ring(7, 8.8, 4.8, 0.8, (s, x, y, w) => y === 1 && s === 'front' && x === (w >> 1) ? '#d3363c' : g);
        for (const [x, z] of [[-4.8, -4.8], [3.4, -4.8], [-4.8, 3.4], [3.4, 3.4]]) b.box(x, 8.8, z, x + 1.4, 11.2, z + 1.4, g);
        for (const [x, z] of [[-0.8, -4.8], [-0.8, 4], [-4.8, -0.8], [4, -0.8]]) b.box(x, 8.8, z, x + (z === -0.8 ? 0.8 : 1.6), 11.8, z + (z === -0.8 ? 1.6 : 0.8), g);
        for (const [x, z] of [[-0.5, -5], [-0.5, 4.1]]) b.box(x, 9.4, z, x + 1, 10.4, z + 0.9, '#3a7bd0');
    });
    hat('ev-h-icecrown', 'Ice Crown', 'Events', b => {
        const g = seeded(['#bfe4f7', '#a6d5f0', '#d9f1fc'], 2); b.ring(7, 8.6, 4.8, 0.8, g);
        [[-4.7, -4.7, 11], [-2, -4.8, 12.6], [1, -4.8, 13.4], [3.5, -4.7, 11.4], [-4.8, -1, 12.2], [4, -0.6, 12.8], [-4.7, 3.4, 11.4], [-1, 4, 13], [3.4, 3.5, 11.8]].forEach(([x, z, h], i) => b.box(x, 8.6, z, x + 1, h, z + 1, g, { rz: (i % 3 - 1) * 5, rx: (i % 2 ? 4 : -4) }));
    });
    hat('witch', 'Witch Hat', 'Costume', b => { const k = '#38264d'; b.brim(7.4, 7.6, 0.7, k); b.box(-4, 8.1, -4, 4, 10.6, 4, k); b.box(-4.15, 8.1, -4.15, 4.15, 9.6, 4.15, (s, x, y, w) => s === 'front' && x >= (w >> 1) - 1 && x <= (w >> 1) ? '#e0b33a' : '#74b843'); b.box(-3, 10.4, -3, 3, 12.6, 3, k, { rx: -4 }); b.box(-2, 12.3, -1.6, 2, 14.8, 2.4, k, { rx: -12 }); b.box(-1, 14.2, 0, 1, 16.6, 2, k, { rx: -34 }); });
    hat('ev-h-wizard', 'Wizard Hat', 'Events', b => { const st = (s, x, y) => s !== 'top' && (x * 5 + y * 3) % 13 === 2 ? '#ffe27a' : '#2b4a9c'; b.brim(7.4, 6.6, 0.7, '#223c82'); b.box(-4, 8.1, -4, 4, 10.8, 4, st); b.box(-3, 10.8, -3, 3, 13.4, 3, st); b.box(-2, 13.4, -2, 2, 15.8, 2, st); b.box(-1, 15.8, -1, 1, 18.2, 1, st); });
    hat('pirate', 'Pirate Hat', 'Costume', b => {
        const k = '#26232a', art = ['..wwww..', '..w..w..', '..wwww..', '...ww...'];
        b.box(-4.6, 7, -4.6, 4.6, 9.6, 4.6, k); b.box(-7, 7.4, -5.6, 7, 10.6, -4.6, (s, x, y, w) => s === 'front' && art[y] && art[y][x - 3] === 'w' ? '#f1ede2' : y === 0 ? '#d9b13b' : k); b.box(-4.4, 10.6, -5.6, 4.4, 12, -4.6, (s, x, y) => y === 0 ? '#d9b13b' : k); b.box(-6, 7.4, 4.6, 6, 10.4, 5.6, (s, x, y) => y === 0 ? '#d9b13b' : k);
    });
    hat('viking', 'Viking Helmet', 'Costume', b => {
        const i = '#8b9099', h = '#eadfc6'; b.box(-4.7, 6.8, -4.7, 4.7, 9.4, 4.7, i); b.box(-3.6, 9.4, -3.6, 3.6, 10.4, 3.6, i); b.ring(6.4, 7.6, 4.95, 0.6, '#a9792f'); b.box(-0.8, 4.4, -5.1, 0.8, 7, -4.6, '#a9792f');
        for (const s of [-1, 1]) { const x = (a, c) => s < 0 ? [-c, -a] : [a, c]; let r = x(4.6, 7); b.box(r[0], 7.4, -1.1, r[1], 9.6, 1.1, h); r = x(6, 7.8); b.box(r[0], 9.2, -0.9, r[1], 11.6, 0.9, h); r = x(6.4, 7.6); b.box(r[0], 11.6, -0.6, r[1], 13.2, 0.6, '#c9bb9a'); }
    });
    hat('knight', 'Knight Helmet', 'Costume', b => { const i = '#9aa1ab'; b.box(-4.7, -0.3, -4.7, 4.7, 9.4, 4.7, (s, x, y, w) => s === 'front' && ((y === 4 && x > 1 && x < w - 2) || (y > 5 && y < 9 && (x === (w >> 1) - 1 || x === (w >> 1) + 1))) ? '#23262c' : s === 'bottom' ? null : y === 0 ? '#b8bec7' : i); b.box(-0.7, 9.4, -3, 0.7, 12.4, 5.6, '#b5313a'); b.box(-0.7, 6, 5, 0.7, 11, 6.6, '#962631'); });
    hat('ev-h-samurai', 'Samurai Helmet', 'Events', b => { const k = '#2a2f3d'; b.box(-4.7, 6.4, -4.7, 4.7, 9.6, 4.7, upright('#2a2f3d', '#363d4f', 2)); b.box(-3.4, 9.6, -3.4, 3.4, 10.5, 3.4, k); b.box(-5.8, 3.6, -1.6, -4.6, 7.2, 5.8, stripes('#a5282d', '#7d1e23', 1)); b.box(4.6, 3.6, -1.6, 5.8, 7.2, 5.8, stripes('#a5282d', '#7d1e23', 1)); b.box(-5.8, 3.6, 4.6, 5.8, 7.2, 5.8, stripes('#a5282d', '#7d1e23', 1)); b.box(-4, 6, -6.2, 4, 6.7, -4.6, k); b.box(-4.6, 8, -5.4, -3.2, 13.4, -4.8, '#e5b93c', { rz: 22 }); b.box(3.2, 8, -5.4, 4.6, 13.4, -4.8, '#e5b93c', { rz: -22 }); b.box(-1.2, 7.4, -5.5, 1.2, 9.4, -4.8, '#e5b93c'); });
    hat('archer', 'Archer Hat', 'Costume', b => { const g = '#3f7a39'; b.box(-4.6, 7, -4.6, 4.6, 9.4, 4.6, g); b.box(-3.4, 9.4, -2.6, 3.4, 10.8, 4.6, g); b.box(-3.4, 6.8, -8, 3.4, 7.6, -4.4, '#2f5f2b'); b.box(-5, 6.8, -4.6, -4.4, 8.4, 5, '#2f5f2b'); b.box(4.4, 6.8, -4.6, 5, 8.4, 5, '#2f5f2b'); b.box(4.8, 8, 0, 5.4, 13, 1.6, '#c8372d', { rx: -28 }); });
    hat('spartan', 'Spartan Helmet', 'Combat', b => {
        const g = '#b5832f', k = '#241a10', r = seeded(['#a3262a', '#b83034', '#8d1f24'], 6);
        b.box(-4.7, -0.2, -4.7, 4.7, 9.3, 4.7, (s, x, y, w, h) => s === 'bottom' ? null : s !== 'front' ? (y === h - 1 && s !== 'top' ? '#8f6522' : g) : y > 3 && y < 6 && x > 0 && x < w - 1 && x !== w >> 1 ? k : y >= 6 && Math.abs(x - (w - 1) / 2) < 1.5 ? null : y === 3 ? '#d3a04a' : g);
        b.box(-0.7, 9.3, -4.4, 0.7, 10, 5, '#8f6522'); b.box(-0.6, 10, -5, 0.6, 13, 5.6, r); b.box(-0.6, 3.4, 4.8, 0.6, 10, 7, r);
    });
    hat('gladiator', 'Gladiator Helmet', 'Combat', b => {
        const g = '#8b9099', d = '#5f646d', y = '#c79a3c';
        b.box(-4.7, 6.2, -4.7, 4.7, 9.5, 4.7, g); b.brim(5.7, 6.4, 0.7, d);
        b.box(-4.7, 0, -5.1, 4.7, 5.7, -4.6, (s, x, yy, w, h) => yy === 0 || yy === h - 1 || x === 0 || x === w - 1 ? d : x % 2 ? g : null);
        b.box(-4.9, 0, -4.6, -4.5, 5.7, 1, d); b.box(4.5, 0, -4.6, 4.9, 5.7, 1, d);
        b.box(-0.7, 9.5, -5, 0.7, 11.6, 5, (s, x, yy) => yy === 0 ? '#a3262a' : y); b.box(-1, 7, -5.2, 1, 9, -4.7, y);
    });
    hat('crusader', 'Crusader Helmet', 'Combat', b => {
        const i = '#c3c8cf', k = '#1d2026', y = '#d9ab3f';
        b.box(-4.8, -0.6, -4.8, 4.8, 9.5, 4.8, (s, x, yy, w) => { const m = Math.abs(x - (w - 1) / 2) < 1; if (s !== 'front') return s === 'top' ? '#d3d7dd' : i; return yy === 4 ? m ? y : k : m ? y : yy === 5 && x > 0 && x < w - 1 ? y : yy > 6 && yy < 10 && x > w / 2 + 1 && (x + yy) % 2 ? k : i; });
    });
    hat('netherhelm', 'Horned Helmet', 'Combat', b => {
        const m = seeded(['#3a3438', '#453e43', '#322c30'], 8), h = '#d9cdb4', e = '#ff8a2b';
        b.box(-4.8, 3.6, -4.8, 4.8, 9.6, 4.8, (s, x, y, w, hh) => s === 'bottom' ? null : s === 'front' && y === hh - 1 && x > 1 && x < w - 2 ? e : m(s, x, y, w, hh));
        b.box(-4.8, -0.2, -4.8, -2.8, 3.6, -3.8, m); b.box(2.8, -0.2, -4.8, 4.8, 3.6, -3.8, m);
        for (const s of [-1, 1]) { const f = (a, c) => s < 0 ? [-c, -a] : [a, c]; let q = f(4.6, 6.8); b.box(q[0], 7, -3.4, q[1], 8.8, -1.6, h); q = f(5.6, 7); b.box(q[0], 8.8, -4.2, q[1], 11.4, -2.6, h); q = f(5.2, 6.2); b.box(q[0], 11.4, -5.4, q[1], 13, -3.8, '#f3ead6'); }
    });
    hat('swordhead', 'Sword Through Helmet', 'Combat', b => {
        const i = '#9aa1ab'; b.box(-4.7, 5.8, -4.7, 4.7, 9.5, 4.7, (s, x, y) => s === 'top' || y ? i : '#b9bfc8');
        const o = { rz: 24, at: [0, 9, 0] }; b.box(-0.9, 9, -0.3, 0.9, 14, 0.3, (s, x) => x ? '#3fc4bd' : '#8af0e6', o); b.box(-2.6, 14, -0.5, 2.6, 15, 0.5, '#237f7a', o); b.box(-0.5, 15, -0.4, 0.5, 17.6, 0.4, '#6b4427', o); b.box(-0.8, 17.6, -0.6, 0.8, 18.8, 0.6, '#237f7a', o);
    });
    hat('swords', 'Crossed Swords', 'Combat', b => {
        for (const s of [-1, 1]) { const o = { rz: s * 45, at: [0, 13, s * 0.35] }, z = s * 0.35; b.box(-0.8, 11, z - 0.3, 0.8, 20, z + 0.3, (n, x) => x ? '#b9c0ca' : '#eef1f5', o); b.box(-2.2, 10.1, z - 0.4, 2.2, 11, z + 0.4, '#d9ab3f', o); b.box(-0.5, 7.6, z - 0.35, 0.5, 10.1, z + 0.35, '#6b4427', o); }
    });
    hat('pickhead', 'Pickaxe In Helmet', 'Combat', b => {
        const y = '#c9782a'; b.box(-4.8, 6.4, -4.8, 4.8, 9.6, 4.8, y); b.box(-5.2, 6.2, -6, 5.2, 7, 5.2, '#a45f1e');
        const o = { rz: -28, at: [0, 9.6, 0] }; b.box(-0.5, 9.4, -0.5, 0.5, 17, 0.5, '#7d5430', o); b.box(-4, 15.2, -0.6, 4, 16.6, 0.6, '#5fd6cd', o); b.box(-5.2, 14, -0.55, -3.6, 15.6, 0.55, '#3fa8a1', o); b.box(3.6, 14, -0.55, 5.2, 15.6, 0.55, '#3fa8a1', o);
    });
    hat('jester', 'Jester Hat', 'Costume', b => {
        const p = '#7b3aa6', y = '#e7b92f'; b.box(-4.6, 7, -4.6, 0, 9.6, 4.6, p); b.box(0, 7, -4.6, 4.6, 9.6, 4.6, y);
        b.box(-8, 9, -1.4, -3.6, 11, 1.4, p, { rz: 28 }); b.box(3.6, 9, -1.4, 8, 11, 1.4, y, { rz: -28 }); b.box(-1.4, 9.6, -2.4, 1.4, 13, 0.4, (s, x, yy, w) => x < w / 2 ? p : y);
        for (const [x, yy, z] of [[-8.6, 7.6, 0], [8.6, 7.6, 0], [0, 13.6, -1]]) b.box(x - 0.8, yy - 0.8, z - 0.8, x + 0.8, yy + 0.8, z + 0.8, '#f4dd7a');
    });
    hat('ev-h-halo', 'Halo', 'Events', b => { const g = '#ffe68a'; b.box(-3.6, 11.4, -4.6, 3.6, 12.3, -3.6, g, { flat: true }); b.box(-3.6, 11.4, 3.6, 3.6, 12.3, 4.6, g, { flat: true }); b.box(-4.6, 11.4, -3.6, -3.6, 12.3, 3.6, g, { flat: true }); b.box(3.6, 11.4, -3.6, 4.6, 12.3, 3.6, g, { flat: true }); });
    hat('ev-h-unicorn', 'Unicorn Horn', 'Events', b => { const c = ['#f7b8d6', '#b9d7f7', '#fbe5a0', '#c9efc6']; [[1.5, 8, 9.6], [1.2, 9.6, 11.2], [0.9, 11.2, 12.8], [0.55, 12.8, 14.4]].forEach(([r, y0, y1], i) => b.box(-r, y0, -3.4 - r, r, y1, -3.4 + r, c[i], { rx: 14, at: [0, 8, -3.4] })); });
    hat('ev-h-astronaut', 'Space Helmet', 'Events', b => { b.box(-5.2, -0.6, -5.2, 5.2, 9.4, 5.2, (s, x, y, w, h) => s === 'front' && x > 0 && x < w - 1 && y > 1 && y < h - 1 ? (y === 2 || x === 1 ? '#f2b648' : (x + y) % 9 === 0 ? '#f7d38a' : null) : s === 'bottom' ? null : '#e9ecf0'); b.box(-6.2, 2.4, -1.4, -5.2, 5.4, 1.4, '#c8372d'); b.box(5.2, 2.4, -1.4, 6.2, 5.4, 1.4, '#c8372d'); b.box(4, 9.4, 2, 4.5, 12.6, 2.5, '#8a8f98'); });

    hat('bunny', 'Bunny Ears', 'Animals', b => { for (const s of [-1, 1]) { const x0 = s < 0 ? -3.4 : 1.2; b.box(x0, 8, -0.7, x0 + 2.2, 15.4, 0.5, (n, x, y, w, h) => n === 'front' && y > 0 && y < h - 1 && x === 1 ? '#f0a9b8' : '#f4f0ea', { rz: s * -7, at: [x0 + 1.1, 8, 0] }); } b.box(-4.7, 7.6, -0.6, 4.7, 8.5, 0.6, '#e3ddd3'); });
    const ears = (id, name, c, inner, tip) => hat(id, name, 'Animals', b => { for (const s of [-1, 1]) { const f = (a, d) => s < 0 ? [-d, -a] : [a, d]; let x = f(1.4, 4.6); b.box(x[0], 7.8, -1.6, x[1], 9.6, 0, (n, xx, y, w) => n === 'front' && xx > 0 && xx < w - 1 ? inner : c); x = f(2, 4.5); b.box(x[0], 9.6, -1.5, x[1], 10.9, -0.2, c); x = f(2.8, 4.4); b.box(x[0], 10.9, -1.4, x[1], 12, -0.4, tip || c); } });
    ears('catears', 'Cat Ears', '#2c2a30', '#e59aa8'); ears('foxears', 'Fox Ears', '#d9702a', '#f5e9da', '#2c2420'); ears('wolfears', 'Wolf Ears', '#8b9099', '#c9a9a4', '#5c6068');
    hat('bearears', 'Bear Ears', 'Animals', b => { for (const s of [-1, 1]) { const x0 = s < 0 ? -5 : 2; b.box(x0, 7.6, -1.4, x0 + 3, 10.4, 0.4, (n, x, y) => n === 'front' && x === 1 && y > 0 ? '#c79a6d' : '#7a5232'); } });
    hat('antlers', 'Antlers', 'Animals', b => { const c = '#8a6440'; for (const s of [-1, 1]) { const f = (a, d) => s < 0 ? [-d, -a] : [a, d]; const p = (x0, x1, y0, y1, z0, z1) => { const x = f(x0, x1); b.box(x[0], y0, z0, x[1], y1, z1, c); }; p(1.8, 2.9, 8, 11, -0.6, 0.5); p(2.4, 5.6, 10.6, 11.6, -0.6, 0.5); p(5, 6, 11.4, 14.4, -0.6, 0.5); p(3.2, 4.1, 11.6, 13.6, -0.5, 0.4); p(6, 7.4, 12.4, 13.2, -0.5, 0.4); } });
    hat('frog', 'Frog Hat', 'Animals', b => { const g = '#6fae45'; b.box(-4.7, 5.8, -4.7, 4.7, 9.6, 4.7, (s, x, y, w, h) => s === 'front' && y === h - 1 ? '#4f8430' : g); for (const x of [-3.9, 1.1]) { b.box(x, 9.4, -4.4, x + 2.8, 12, -1.6, (s, xx, y) => s === 'front' && xx === 1 && y > 0 ? '#1f2a18' : s === 'front' ? '#f3f3e6' : g); } });
    hat('duck', 'Rubber Duck', 'Animals', b => { const y = '#f6cf2e'; b.box(-2.6, 8, -2.6, 2.6, 11, 3.4, y); b.box(-1.6, 9.6, 3.2, 1.6, 11.6, 4.4, y); b.box(-1.9, 11, -3.4, 1.9, 14.4, 0.4, (s, x, yy, w) => (s === 'left' || s === 'right') && yy === 1 && (s === 'right' ? x === w - 2 : x === 1) ? '#1d1b1a' : y); b.box(-1.2, 11.7, -4.8, 1.2, 12.6, -3.4, '#ee8428'); });
    hat('penguin', 'Penguin', 'Animals', b => { const k = '#2a2d38'; b.box(-2.3, 8, -2, 2.3, 14.4, 2, (s, x, y, w) => s === 'front' && x > 0 && x < w - 1 && y > 0 ? (y === 1 && (x === 1 || x === w - 2) ? '#17181d' : '#f5f5f0') : k); b.box(-0.7, 11.8, -2.9, 0.7, 12.6, -2, '#f09a2c'); b.box(-3, 9.2, -1.2, -2.3, 12.4, 1.2, k); b.box(2.3, 9.2, -1.2, 3, 12.4, 1.2, k); b.box(-2, 8, -3, -0.4, 8.6, -1.8, '#f09a2c'); b.box(0.4, 8, -3, 2, 8.6, -1.8, '#f09a2c'); });
    hat('shark', 'Shark Hat', 'Animals', b => { const g = '#6f8596'; b.box(-4.8, 5.6, -4.8, 4.8, 10, 4.8, (s, x, y, w, h) => s === 'front' && y === h - 1 ? (x % 2 ? '#fafaf5' : null) : s === 'bottom' ? null : g); b.box(-4.4, 7.4, -7, 4.4, 10, -4.8, g); b.box(-4, 6.6, -7, 4, 7.4, -4.8, (s, x) => x % 2 ? '#fafaf5' : null); b.box(-0.6, 10, -0.6, 0.6, 14, 3, g, { rx: -14 }); for (const x of [-4.6, 3.6]) b.box(x, 8.6, -6, x + 1, 9.6, -5, '#1a1c20'); });
    hat('chicken', 'Chicken', 'Animals', b => { const w = '#f2f0ea'; b.box(-2.6, 8.8, -2.4, 2.6, 12.4, 3, w); b.box(-1.5, 11.6, -4, 1.5, 15, -1.6, (s, x, y, ww) => (s === 'left' || s === 'right') && y === 1 && x === (ww >> 1) ? '#1d1b1a' : w); b.box(-0.9, 12.6, -5, 0.9, 13.5, -4, '#efa12f'); b.box(-0.5, 11.4, -4.4, 0.5, 12.6, -3.8, '#c8372d'); b.box(-0.5, 15, -3.4, 0.5, 15.9, -2, '#c8372d'); b.box(-3.1, 9.6, -1.4, -2.6, 11.8, 2.2, w); b.box(2.6, 9.6, -1.4, 3.1, 11.8, 2.2, w); for (const x of [-1.6, 0.8]) b.box(x, 8, -0.4, x + 0.8, 8.8, 0.4, '#efa12f'); });
    hat('yetihood', 'Yeti Hood', 'Animals', b => { const f = seeded(['#f4f7ff', '#dfe8f5', '#ffffff'], 4); b.box(-4.9, -0.2, -4.6, 4.9, 9.6, 5, (s, x, y, w, h) => s === 'bottom' ? null : s === 'front' && x > 1 && x < w - 2 && y > 2 ? null : f(s, x, y)); b.box(-3.6, 9.6, -3.4, 3.6, 10.6, 3.6, f); for (const s of [-1, 1]) { const g = (a, d) => s < 0 ? [-d, -a] : [a, d]; let x = g(4.9, 6.6); b.box(x[0], 7, -1, x[1], 8.8, 1, '#7f93ad'); x = g(5.8, 6.8); b.box(x[0], 8.8, -0.6, x[1], 10.8, 0.6, '#5f7390'); } });

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    hat('burger', 'Burger', 'Food', b => { b.box(-4.6, 8, -4.6, 4.6, 9.6, 4.6, '#c98a45'); b.box(-5, 9.6, -5, 5, 10.2, 5, seeded(['#6fae3d', '#86c24d', '#5b9a30'], 2)); b.box(-4.7, 10.2, -4.7, 4.7, 11.4, 4.7, '#6b3d23'); b.box(-4.9, 11.4, -4.9, 4.9, 11.9, 4.9, '#f0b429'); b.box(-4.6, 11.9, -4.6, 4.6, 13.6, 4.6, '#d6984f'); b.box(-3.7, 13.6, -3.7, 3.7, 14.8, 3.7, (s, x, y) => s === 'top' && (x * 3 + y * 5) % 7 === 0 ? '#f6e3bb' : '#d6984f'); });
    hat('donut', 'Donut', 'Food', b => { const p = (s, x, y) => s === 'bottom' ? '#d9a15c' : (x * 7 + y * 11) % 9 === 0 ? ['#ffe27a', '#7fd0f0', '#ffffff'][(x + y) % 3] : '#ee8fb4'; for (const [x0, z0, x1, z1] of [[-5, -5, 5, -2], [-5, 2, 5, 5], [-5, -2, -2, 2], [2, -2, 5, 2]]) { b.box(x0, 8.2, z0, x1, 9.6, z1, '#d9a15c'); b.box(x0 - 0.1, 9.6, z0 - 0.1, x1 + 0.1, 11, z1 + 0.1, p); } });
    hat('cake', 'Birthday Cake', 'Food', b => { b.box(-4.4, 8, -4.4, 4.4, 11.6, 4.4, (s, x, y) => y === 0 || (y === 1 && x % 3 === 1) ? '#fbf6ee' : y === 2 ? '#d9484f' : '#c98a5a'); b.box(-4.5, 11.4, -4.5, 4.5, 12, 4.5, '#fbf6ee'); [[-2.4, -2.4, '#e2574c'], [1.4, -2.4, '#4a90d9'], [-2.4, 1.4, '#f0b93a'], [1.4, 1.4, '#58b368']].forEach(([x, z, c]) => { b.box(x, 12, z, x + 1, 14.2, z + 1, c); b.box(x + 0.2, 14.2, z + 0.2, x + 0.8, 15.2, z + 0.8, '#ffc93c', { flat: true }); }); });
    hat('melon', 'Watermelon', 'Food', b => { b.box(-4.8, 6, -4.8, 4.8, 9.8, 4.8, upright('#3f8f3a', '#2c6b2a', 2)); b.box(-3.8, 9.8, -3.8, 3.8, 11, 3.8, upright('#3f8f3a', '#2c6b2a', 2)); b.box(-4.6, 5.4, -4.6, 4.6, 6, 4.6, '#e5493f'); });
    hat('icecream', 'Ice Cream', 'Food', b => { const s = seeded(['#f6b7c9', '#f2a5bb', '#fac6d4'], 3); b.brim(7.6, 5.4, 1, s); b.box(-4, 8.6, -4, 4, 10, 4, s); const c = (n, x, y) => (x + y) % 3 === 0 || (x - y + 30) % 3 === 0 ? '#c4873f' : '#e0a858'; b.box(-3, 10, -3, 3, 12.4, 3, c); b.box(-2.1, 12.4, -2.1, 2.1, 14.6, 2.1, c); b.box(-1.1, 14.6, -1.1, 1.1, 16.6, 1.1, c); });
    hat('mushroom', 'Mushroom Cap', 'Food', b => { const p = (s, x, y) => (x * 5 + y * 7) % 13 < 2 ? '#fbf7ee' : '#cf3a34'; b.box(-6, 7, -6, 6, 10, 6, (s, x, y) => s === 'bottom' ? '#efe4d0' : p(s, x, y)); b.box(-4.8, 10, -4.8, 4.8, 12, 4.8, p); b.box(-3, 12, -3, 3, 13, 3, p); });
    hat('egg', 'Fried Egg', 'Food', b => { b.box(-5.6, 8, -4, 4.6, 8.7, 5, '#fbfaf5'); b.box(-4, 8.02, -5.6, 5.4, 8.65, 3.4, '#fbfaf5'); b.box(-2, 8.7, -2.4, 1.8, 10, 1.4, '#f5b32a'); });
    hat('pancakes', 'Pancakes', 'Food', b => { for (let i = 0; i < 4; i++) b.box(-4.6 + i % 2 * 0.4, 8 + i * 1.1, -4.5 + (i >> 1) * 0.3, 4.6 - i % 2 * 0.2, 9 + i * 1.1, 4.5, i % 2 ? '#d9a052' : '#c98d3f'); b.box(-3, 12.3, -5, 3, 12.8, 3, '#a8621d'); b.box(-2, 11, -5, -0.6, 12.6, -4.6, '#a8621d'); b.box(-1.2, 12.8, -1.2, 1.2, 13.8, 1.2, '#f7e08a'); });

    hat('santa', 'Santa Hat', 'Seasonal', b => { const r = '#c62f31', w = seeded(['#fbfbf8', '#eceae4', '#ffffff'], 3); b.box(-4.2, 7.6, -4.2, 4.2, 10.4, 4.2, r); b.ring(6.6, 8.6, 5.1, 1, w); b.box(-2.9, 10.2, -2.9, 3.7, 12.2, 2.9, r, { rz: -10 }); b.box(0, 11.4, -1.9, 5, 13.2, 1.9, r, { rz: -26 }); b.box(3.8, 8.8, -1.2, 5.8, 12, 1.2, r, { rz: -8 }); b.box(4, 7, -1.4, 6.8, 9.6, 1.4, w); });
    hat('elf', 'Elf Hat', 'Seasonal', b => { const g = '#2f8a43'; b.ring(6.8, 8.4, 5, 0.9, upright('#c8372d', '#f3efe6', 2)); b.box(-4.2, 7.8, -4.2, 4.2, 10.4, 4.2, g); b.box(-3, 10.4, -3, 3, 12.6, 3, g); b.box(-1.8, 12.4, -1.8, 1.8, 14.8, 1.8, g, { rx: -10 }); b.box(-0.9, 14.4, -0.4, 0.9, 16.4, 1.4, g, { rx: -24 }); b.box(-0.9, 15.8, 1, 0.9, 17.6, 2.8, '#f0c23c'); });
    hat('reindeer', 'Red Nose', 'Seasonal', b => { b.box(-1.1, 2.6, -6.2, 1.1, 4.8, -4.2, '#d8262c', { flat: true }); });
    hat('ev-h-xmastree', 'Christmas Tree', 'Events', b => { const t = (s, x, y) => (x * 7 + y * 5) % 11 === 0 ? ['#e0413c', '#f0c23c', '#4a90d9'][(x + y) % 3] : '#2c6e3b'; b.box(-0.9, 8, -0.9, 0.9, 9.4, 0.9, '#6b4427'); b.box(-4.2, 9.2, -4.2, 4.2, 11.4, 4.2, t); b.box(-3, 11.4, -3, 3, 13.6, 3, t); b.box(-1.8, 13.6, -1.8, 1.8, 15.8, 1.8, t); b.box(-0.8, 15.8, -0.8, 0.8, 17.2, 0.8, t); b.box(-1, 17.2, -0.3, 1, 19.2, 0.3, '#ffd84a', { flat: true }); });
    hat('snowman', 'Snowman', 'Seasonal', b => { const w = '#f6f9ff'; b.box(-3, 8, -3, 3, 12, 3, (s, x, y, ww) => s === 'front' && x === (ww >> 1) && y % 2 ? '#2a2c33' : w); b.box(-2.1, 12, -2.1, 2.1, 15.4, 2.1, (s, x, y, ww) => s === 'front' && y === 1 && (x === 0 || x === ww - 1) ? '#1d1e23' : w); b.box(-0.4, 13.1, -3.8, 0.4, 13.9, -2.1, '#ee8428'); b.box(-2.6, 15.4, -2.6, 2.6, 15.9, 2.6, '#25262d'); b.box(-1.7, 15.9, -1.7, 1.7, 18.4, 1.7, '#25262d'); b.box(-2.3, 11.6, -2.3, 2.3, 12.4, 2.3, '#c8372d'); });
    hat('present', 'Present', 'Seasonal', b => { b.box(-3.6, 8, -3.6, 3.6, 14, 3.6, (s, x, y, w, h) => Math.abs(x - (w - 1) / 2) < 1 || (s === 'top' && Math.abs(y - (h - 1) / 2) < 1) ? '#f0c23c' : '#b8313a'); b.box(-2.4, 14, -0.6, -0.2, 15.6, 0.6, '#f0c23c', { rz: 16 }); b.box(0.2, 14, -0.6, 2.4, 15.6, 0.6, '#f0c23c', { rz: -16 }); });
    hat('party', 'Party Hat', 'Seasonal', b => { const p = stripes('#e84f8a', '#f7d34a', 2), q = stripes('#4aa3df', '#f7d34a', 2); b.box(-3, 8, -3, 3, 10.4, 3, p); b.box(-2.1, 10.4, -2.1, 2.1, 12.8, 2.1, q); b.box(-1.2, 12.8, -1.2, 1.2, 15, 1.2, p); b.box(-1, 15, -1, 1, 17, 1, '#ffffff'); });
    hat('pumpkin', 'Pumpkin Lid', 'Seasonal', b => { b.box(-5, 7, -5, 5, 10, 5, upright('#e07f22', '#c96c17', 2)); b.box(-4, 10, -4, 4, 11, 4, upright('#e07f22', '#c96c17', 2)); b.box(-0.9, 11, -0.9, 0.9, 13.4, 0.9, '#5a7a35', { rz: 10 }); });
    hat('flowers', 'Flower Crown', 'Seasonal', b => { b.ring(7, 8, 4.7, 0.7, seeded(['#4c8a3f', '#5c9c4b', '#3e7534'], 4)); [[-4, -4.9, '#ef7ba6'], [-1, -5.2, '#f7d24a'], [2, -4.9, '#ffffff'], [-5.2, -1, '#9a7bdc'], [3.2, -1, '#ef7ba6'], [-4.8, 2.6, '#ffffff'], [-1, 3.4, '#ef7ba6'], [2.6, 3, '#f7d24a']].forEach(([x, z, c]) => { b.box(x, 7.2, z, x + 2, 9.2, z + 2, (s, xx, y) => s === 'top' ? c : c); b.box(x + 0.6, 9.2, z + 0.6, x + 1.4, 9.6, z + 1.4, '#f2b233'); }); });

    const lens = (b, c, w) => { for (const x of [-3.7, 0.5]) b.box(x, 3.2, -5, x + 3.2, 5.4, -4.6, c); b.box(-0.6, 4.6, -5, 0.6, 5.2, -4.6, w); b.box(-4.7, 4.6, -4.9, -4.2, 5.3, 1.4, w); b.box(4.2, 4.6, -4.9, 4.7, 5.3, 1.4, w); b.box(-4.6, 4.7, -4.9, -3.6, 5.3, -4.6, w); b.box(3.6, 4.7, -4.9, 4.6, 5.3, -4.6, w); };
    hat('sunglasses', 'Sunglasses', 'Face', b => lens(b, (s, x, y) => s === 'front' && x === 0 && y === 0 ? '#5d6473' : '#1c1d23', '#1c1d23'));
    hat('roseglasses', 'Rose Glasses', 'Face', b => lens(b, (s, x, y) => s === 'front' && x === 0 && y === 0 ? '#ffd0dc' : '#ee7f9d', '#d9b24a'));
    hat('glasses3d', '3D Glasses', 'Face', b => { b.box(-4.7, 2.8, -5, 4.7, 5.8, -4.6, (s, x, y, w, h) => s === 'front' && y === 1 && x > 0 && x < w - 1 && x !== (w >> 1) ? (x < w / 2 ? '#3aa0e0' : '#e0393a') : '#f5f3ec'); b.box(-4.9, 4.4, -4.9, -4.5, 5.4, 1.6, '#f5f3ec'); b.box(4.5, 4.4, -4.9, 4.9, 5.4, 1.6, '#f5f3ec'); });
    hat('eyepatch', 'Eyepatch', 'Face', b => { b.box(0.6, 3.2, -4.95, 3.6, 5.8, -4.6, '#1b1a1f'); b.box(-4.65, 5.6, -4.75, 4.65, 6.2, 4.65, '#1b1a1f', { skip: ['top', 'bottom'] }); });
    hat('clown', 'Clown', 'Face', b => { const h = seeded(['#e2532f', '#f0692f', '#cf4426'], 3); b.box(-1.1, 2.6, -6.2, 1.1, 4.8, -4.2, '#d8262c'); b.box(-6.8, 4.4, -2.6, -4.4, 8.6, 3, h); b.box(4.4, 4.4, -2.6, 6.8, 8.6, 3, h); b.box(-1.6, 8, -1.6, 1.6, 8.6, 1.6, '#3d8fd6'); b.box(-1.1, 8.6, -1.1, 1.1, 11, 1.1, '#3d8fd6'); });
    hat('moustache', 'Moustache', 'Face', b => { const k = '#3b2618'; b.box(-2.8, 1.7, -4.95, 2.8, 2.7, -4.55, k); b.box(-3.9, 2.1, -4.95, -2.8, 3.3, -4.55, k); b.box(2.8, 2.1, -4.95, 3.9, 3.3, -4.55, k); });
    hat('beard', 'Long Beard', 'Face', b => { const w = seeded(['#e9e7e1', '#dad7cf', '#f5f3ee'], 3); b.box(-4.7, -1, -5, 4.7, 2.6, -4.4, (s, x, y, ww) => s === 'front' && y === 1 && Math.abs(x - (ww - 1) / 2) < 1.5 ? '#9b5a4c' : w(s, x, y)); b.box(-3.4, -3.6, -5, 3.4, -1, -4.4, w); b.box(-1.8, -5.2, -5, 1.8, -3.6, -4.4, w); b.box(-4.8, 0, -4.6, -4.3, 5, -2, w); b.box(4.3, 0, -4.6, 4.8, 5, -2, w); });
    hat('scubamask', 'Diving Mask', 'Face', b => { b.box(-4, 2.6, -5.6, 4, 6.2, -4.5, (s, x, y, w, h) => s === 'front' && x > 0 && x < w - 1 && y > 0 && y < h - 1 ? (x + y === 3 ? '#d5f2fb' : '#7cc7e2') : '#e0a02c'); b.box(-4.65, 4, -4.6, 4.65, 5, 4.65, '#2a2d34', { skip: ['top', 'bottom', 'front'] }); b.box(4.6, 2, -2, 5.6, 11.6, -1, '#e0a02c'); });

    hat('cone', 'Traffic Cone', 'Silly', b => { const o = '#ea6a1f'; b.box(-4.8, 8, -4.8, 4.8, 8.8, 4.8, o); b.box(-3, 8.8, -3, 3, 11, 3, o); b.box(-2.3, 11, -2.3, 2.3, 13, 2.3, '#f6f4ee'); b.box(-1.6, 13, -1.6, 1.6, 15, 1.6, o); b.box(-0.9, 15, -0.9, 0.9, 16.8, 0.9, o); });
    hat('bucket', 'Bucket', 'Silly', b => { const i = '#a3a9b2'; b.box(-4.9, 5, -4.9, 4.9, 6.2, 4.9, '#868c96'); b.box(-4.6, 6.2, -4.6, 4.6, 10.4, 4.6, i); b.box(-4, 10.4, -4, 4, 12.4, 4, i); b.box(-5.3, 4.2, -0.4, -4.9, 6, 0.4, '#5f646d'); b.box(4.9, 4.2, -0.4, 5.3, 6, 0.4, '#5f646d'); });
    hat('boxhead', 'Cardboard Box', 'Silly', b => { b.box(-5.2, -0.6, -5.2, 5.2, 9.6, 5.2, (s, x, y, w) => s === 'bottom' ? null : s === 'front' && y > 3 && y < 6 && ((x > 1 && x < 4) || (x > w - 5 && x < w - 2)) ? null : (s === 'top' || y < 2) && Math.abs(x - (w - 1) / 2) < 1 ? '#d9c08d' : '#b98d56'); b.box(-5.2, 9.4, -9, 5.2, 9.8, -5.2, '#a87d48', { rx: 24, at: [0, 9.6, -5.2] }); });
    hat('paperbag', 'Paper Bag', 'Silly', b => { const f = ['..........', '..........', '..........', '..kk..kk..', '..kk..kk..', '..........', '...kkkk...', '..k....k..', '..........', '..........']; b.box(-5, -0.8, -5, 5, 9.4, 5, (s, x, y) => s === 'bottom' ? null : s === 'front' && f[y] && f[y][x] === 'k' ? '#33271c' : x % 5 === 0 ? '#b99663' : '#c9a673'); });
    hat('plant', 'Cactus Pot', 'Silly', b => { b.box(-2.6, 8, -2.6, 2.6, 11, 2.6, '#b5623a'); b.box(-3, 11, -3, 3, 12, 3, '#c97148'); const c = (s, x, y) => (x * 3 + y * 5) % 7 === 0 ? '#cfe3a0' : '#4b8f45'; b.box(-1.4, 12, -1.4, 1.4, 17, 1.4, c); b.box(1.4, 13.4, -0.6, 3, 14.6, 0.6, c); b.box(2, 14.6, -0.6, 3, 16, 0.6, c); b.box(-0.7, 17, -0.7, 0.7, 17.9, 0.7, '#ee7ba6'); });
    hat('bulb', 'Bright Idea', 'Silly', b => { b.box(-1, 10.4, -1, 1, 11.8, 1, '#8f949c'); b.box(-1.9, 11.8, -1.9, 1.9, 15.6, 1.9, '#ffe88a', { flat: true }); b.box(-1.2, 15.6, -1.2, 1.2, 16.4, 1.2, '#fff4bf', { flat: true }); });
    hat('umbrella', 'Umbrella Hat', 'Silly', b => { const c = ['#d8403c', '#f3efe6']; b.box(-0.4, 8, -0.4, 0.4, 14, 0.4, '#8f949c'); b.box(-7, 12.6, -7, 7, 13.4, 7, (s, x, y, w, h) => c[((x > w / 2) + (y > h / 2)) & 1]); b.box(-4.6, 13.4, -4.6, 4.6, 14.4, 4.6, (s, x, y, w, h) => c[((x > w / 2) + (y > h / 2)) & 1]); b.box(-0.5, 14.4, -0.5, 0.5, 15.6, 0.5, '#8f949c'); b.ring(7.4, 8.2, 4.5, 0.5, '#33353c'); });
    hat('robot', 'Antenna', 'Silly', b => { b.box(-1.6, 8, -1.6, 1.6, 9, 1.6, '#7c828c'); b.box(-0.35, 9, -0.35, 0.35, 13, 0.35, '#a7adb6'); b.box(-1, 13, -1, 1, 15, 1, '#e0393a', { flat: true }); b.box(-5.6, 3, -1.2, -4.6, 5.6, 1.2, '#7c828c'); b.box(4.6, 3, -1.2, 5.6, 5.6, 1.2, '#7c828c'); });
    hat('arrow', 'Arrow Through Head', 'Silly', b => { b.box(-9, 5.2, -0.35, 9, 5.9, 0.35, '#8a6440'); b.box(-10.4, 4.7, -0.7, -9, 6.4, 0.7, '#a3a9b2'); b.box(7.4, 4.4, -0.2, 9.8, 6.7, 0.2, '#e9e5da'); b.box(7.4, 5.4, -1.2, 9.8, 5.7, 1.2, '#e9e5da'); });
    hat('campfire', 'Campfire', 'Silly', b => { b.box(-4, 8, -2.6, 4, 9.2, -1.2, '#6b4427', { ry: 10 }); b.box(-4, 8, 1.2, 4, 9.2, 2.6, '#6b4427', { ry: -8 }); b.box(-2.4, 9.1, -4, -1.2, 10.2, 4, '#7c5130'); b.box(1.2, 9.1, -4, 2.4, 10.2, 4, '#7c5130'); b.box(-1.7, 10, -1.7, 1.7, 12, 1.7, '#ee7a1f', { flat: true }); b.box(-1.1, 12, -1.1, 1.1, 13.8, 1.1, '#f7a72a', { flat: true }); b.box(-0.6, 13.8, -0.6, 0.6, 15.2, 0.6, '#ffdf6b', { flat: true }); });

    const shade = (c, k) => '#' + toRgb(c).map(v => Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k)))).toString(16).padStart(2, '0')).join('');
    const folds = c => { const a = shade(c, 0.1), b = shade(c, -0.16); return (s, x, y) => s === 'top' || s === 'bottom' ? b : (y + ((x * 5 + s.length) % 7 === 0 ? 1 : 0)) % 3 === 1 ? b : (x * 3 + y) % 11 === 0 ? a : c; };
    const band = (b, paint) => b.ring(1.8, 5, 4.7, 0.6, paint);
    const knot = (b, c) => { b.box(-1.1, 2.4, 4.6, 1.1, 4.4, 5.7, shade(c, -0.1)); };
    const tail = (b, x, len, c, rz, rx) => b.box(x - 0.8, 2.8 - len, 4.9, x + 0.8, 2.8, 5.3, folds(c), { rz, rx, at: [x, 2.8, 5] });
    hat('blindfold', 'Blindfold', 'Blindfolds', (b, c) => { band(b, folds(c)); knot(b, c); tail(b, -0.8, 3.6, c, -12, -8); tail(b, 0.9, 4.4, c, 10, -8); }, '#24232b');
    hat('blindfold-long', 'Long Blindfold', 'Blindfolds', (b, c) => { band(b, folds(c)); knot(b, c); tail(b, -0.9, 9, c, -9, -14); tail(b, 1, 10.4, c, 7, -20); }, '#a3262d');
    hat('blindfold-bow', 'Bow Blindfold', 'Blindfolds', (b, c) => { band(b, folds(c)); knot(b, c); b.box(-4.4, 2.2, 4.8, -1, 5.2, 5.6, folds(c), { rz: 14 }); b.box(1, 2.2, 4.8, 4.4, 5.2, 5.6, folds(c), { rz: -14 }); tail(b, -1, 4, c, -16, -6); tail(b, 1, 4, c, 16, -6); }, '#e58fae');
    hat('blindfold-trim', 'Royal Blindfold', 'Blindfolds', (b, c) => { const f = folds(c), g = '#d9ab3f'; b.ring(2.2, 4.6, 4.7, 0.6, f); b.ring(1.7, 2.2, 4.8, 0.7, g); b.ring(4.6, 5.1, 4.8, 0.7, g); knot(b, c); tail(b, -0.9, 5.4, c, -10, -8); tail(b, 1, 5.4, c, 10, -8); b.box(-0.8, 2.7, -5.1, 0.8, 4.1, -4.6, g); }, '#4a3187');
    hat('blindfold-torn', 'Torn Blindfold', 'Blindfolds', (b, c) => { const f = folds(c); band(b, (s, x, y, w, h) => s !== 'top' && s !== 'bottom' && ((y === 0 && (x * 7 + s.length) % 5 === 1) || (y === h - 1 && (x * 5 + s.length) % 4 === 2)) ? null : f(s, x, y)); knot(b, c); tail(b, -0.8, 2.4, c, -20, -6); tail(b, 0.9, 5.2, c, 13, -10); }, '#cdc5b2');
    hat('blindfold-stripe', 'Striped Blindfold', 'Blindfolds', (b, c) => { const l = shade(c, 0.72); band(b, (s, x, y) => s === 'top' || s === 'bottom' ? c : y % 2 ? l : c); knot(b, c); tail(b, -0.8, 4.4, c, -12, -8); tail(b, 0.9, 4.4, l, 12, -8); }, '#2d6cab');

    const gold = seeded(['#f0c040', '#e2ad2c', '#f7d35c'], 3);
    hat('ev-h-champion', 'Champion\'s Crown', 'Events', b => {
        b.ring(5.9, 7.5, 4.8, 0.9, (s, x, y) => (x * 5 + y * 3 + s.length) % 7 === 0 ? '#2b2a30' : '#f4f1ea');
        b.box(-4, 7.4, -4, 4, 11.4, 4, seeded(['#9c2430', '#8a1d28', '#a92c38'], 1)); b.box(-3, 11.4, -3, 3, 12.4, 3, '#9c2430');
        b.ring(7.5, 9.2, 5, 0.8, (s, x, y, w) => y === 0 && s !== 'top' && x % 4 === 2 ? (x % 8 === 2 ? '#3a7bd0' : '#2f9e5f') : gold(s, x, y));
        for (const [x, z] of [[-0.7, -5.1], [-0.7, 3.7], [-5.1, -0.7], [3.7, -0.7]]) b.box(x, 9.2, z, x + 1.4, 12.6, z + 1.4, gold);
        b.box(-5.1, 12.3, -0.7, 5.1, 13.2, 0.7, gold); b.box(-0.7, 12.3, -5.1, 0.7, 13.2, 5.1, gold);
        b.box(-1, 13.2, -1, 1, 15, 1, '#d3363c'); b.box(-0.35, 15, -0.35, 0.35, 17, 0.35, '#f7d35c'); b.box(-1, 15.7, -0.35, 1, 16.4, 0.35, '#f7d35c');
    });
    hat('ev-h-laurel', 'Laurel Wreath', 'Events', b => {
        const g = ['#e2ad2c', '#f2c746', '#cf9a22'];
        b.ring(6.6, 7.2, 4.6, 0.4, '#a8761c');
        for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
            const a = 0.42 + i * 0.44, x = s * Math.sin(a) * 5.1, z = -Math.cos(a) * 5.1, turn = -s * a * 180 / Math.PI;
            b.box(x - 1.1, 7, z - 0.25, x + 1.1, 8.3, z + 0.25, g[i % 3], { ry: turn, rz: s * 28, at: [x, 7, z] });
            b.box(x - 1.1, 5.7, z - 0.25, x + 1.1, 6.9, z + 0.25, g[(i + 1) % 3], { ry: turn, rz: -s * 28, at: [x, 6.8, z] });
        }
    });
    hat('ev-h-trophy', 'Trophy', 'Events', b => {
        b.box(-2.6, 8, -2.6, 2.6, 9.2, 2.6, '#4a2f22'); b.box(-1.6, 9.2, -1.6, 1.6, 9.9, 1.6, gold); b.box(-0.7, 9.9, -0.7, 0.7, 11.6, 0.7, gold);
        b.box(-1.9, 11.6, -1.9, 1.9, 12.6, 1.9, gold); b.box(-2.9, 12.6, -2.9, 2.9, 16.4, 2.9, (s, x, y, w) => s === 'front' && x === 1 && y < 3 ? '#fff2b8' : s === 'top' ? '#8f6416' : gold(s, x, y));
        for (const s of [-1, 1]) { const g = (a, d, y0, y1) => b.box(s < 0 ? -d : a, y0, -0.4, s < 0 ? -a : d, y1, 0.4, '#e2ad2c'); g(2.9, 4.8, 15, 15.8); g(4.1, 4.9, 13.2, 15.8); g(2.9, 4.8, 12.8, 13.6); }
    });
    hat('ev-h-yetiking', 'Yeti King', 'Events', b => {
        const f = seeded(['#f4f7ff', '#dfe8f5', '#ffffff'], 4);
        b.box(-4.9, -0.2, -4.6, 4.9, 9.6, 5, (s, x, y, w) => s === 'bottom' ? null : s === 'front' && x > 1 && x < w - 2 && y > 2 ? null : f(s, x, y));
        for (const s of [-1, 1]) { b.box(s < 0 ? -6.6 : 4.9, 5.6, -1, s < 0 ? -4.9 : 6.6, 7.4, 1, '#7f93ad'); b.box(s < 0 ? -6.8 : 5.8, 7.4, -0.6, s < 0 ? -5.8 : 6.8, 9.6, 0.6, '#5f7390'); }
        const i = seeded(['#7fd0f0', '#a9e2f8', '#5fb8e0'], 2);
        b.box(-3.9, 9.6, -3.7, 3.9, 11, 4.1, (s, x, y) => s === 'top' ? '#e8f2fb' : i(s, x, y));
        for (const [x, z, h] of [[-3.9, -3.7, 12.6], [-1, -3.8, 14], [1.9, -3.7, 12.6], [-3.9, 0, 13], [2.6, 0, 13], [-3.9, 2.4, 12.4], [-1, 2.6, 13.4], [1.9, 2.4, 12.4]]) b.box(x, 11, z, x + 1.4, h, z + 1.4, i);
    });
    hat('ev-h-snowglobe', 'Snow Globe', 'Events', b => {
        b.box(-4.6, 8, -4.6, 4.6, 9.8, 4.6, (s, x, y) => y === 0 && s !== 'top' ? '#8a5a35' : '#6d4427'); b.box(-3.8, 9.8, -3.8, 3.8, 10.8, 3.8, '#f3f7fd');
        const snow = (s, x, y, w, h) => (x === 0 || x === w - 1 || y === 0) ? '#cfe6f6' : (x * 7 + y * 5 + s.length * 3) % 13 === 0 ? '#ffffff' : null;
        b.box(-3.9, 10.6, -3.9, 3.9, 17.4, 3.9, (s, x, y, w, h) => s === 'bottom' ? null : s === 'top' ? ((x + y) % 5 ? '#dff0fa' : '#ffffff') : snow(s, x, y, w, h));
        b.box(-0.4, 10.8, -0.4, 0.4, 11.8, 0.4, '#6b4427'); b.box(-2, 11.8, -2, 2, 13.2, 2, '#2f7a45'); b.box(-1.4, 13.2, -1.4, 1.4, 14.6, 1.4, '#36894f'); b.box(-0.7, 14.6, -0.7, 0.7, 15.8, 0.7, '#f3f7fd');
    });
    hat('ev-h-cap', 'Event Cap', 'Events', b => {
        const face = ['.wwwwwww.', '.wbkbkbw.', '.wbbbbbw.'], c = '#2f6fb3';
        b.box(-4.6, 6.6, -4.6, 4.6, 9.4, 4.6, (s, x, y) => s === 'front' && face[y] && face[y][x] !== '.' ? { w: '#f4f7ff', b: '#8fb8de', k: '#1a1f33' }[face[y][x]] : c);
        b.box(-4, 6.5, -9, 4, 7.2, -4.5, '#f4f7ff'); b.box(-0.6, 9.4, -0.6, 0.6, 9.9, 0.6, '#f4f7ff');
    });

    const dyed = new Map();
    function find(id) {
        const d = LIST.find(x => x.id === id); if (d) return d;
        if (dyed.has(id)) return dyed.get(id);
        const m = /^(.+)-([0-9a-f]{6})$/.exec(id || ''), of = m && LIST.find(x => x.id === m[1] && x.tint);
        if (!of) return undefined;
        const made = { id, name: of.name, group: of.group, make: of.make, tint: of.tint, color: '#' + m[2], of: of.id };
        if (dyed.size > 60) dyed.clear();
        dyed.set(id, made);
        return made;
    }
    Y.hatData = { list: LIST, find, build, groups: ['Everyday', 'Blindfolds', 'Costume', 'Combat', 'Animals', 'Food', 'Seasonal', 'Face', 'Silly', 'Events'] };
})();
