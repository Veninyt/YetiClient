/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// Lyrics in 3D. In the world a line stands a few blocks in front of you and stays there while you walk around it.
// Above the horizon it's bent around you behind everything else, so hills and houses cover it.
// And up in the sky it's painted on the sky itself, a few times around you, with the clouds in front.
// Look up high and it turns towards you. In a fight it bends around the player you hit.
(function () {
    'use strict';
    const Y = window.__YETI__;
    if (!Y || !Y.lyrics || Y.__lyrics3d) return;
    Y.__lyrics3d = true;
    const { clamp } = Y, L = Y.lyrics, mod = L.mod;
    const now = () => performance.now();
    const EM = 72, PAD = 14, ROW = 1.22;   // the letters in the picture: size, room around them, line height

    // colors of what's around you
    const TAU = Math.PI * 2, GREY = 12;
    const seen = { bins: new Float32Array(13 * 4), sky: 0, all: 0, next: 0, detect: 0 };
    let near = { w: null, k: '', c: null };
    // the map already knows a color for every block
    function block(w, x, y, z) {
        const B = window.__BLOXMAP__; if (!B || !B.scanner.access || y < 0) return null;
        const k = (x >> 4) + ',' + (z >> 4);
        if (near.w !== w || near.k !== k) near = { w, k, c: w.getChunkByID(x >> 4, z >> 4) };
        if (!near.c || near.c.isDummyChunk) return null;
        const b = B.scanner.access(near.c, x & 15, y, z & 15, x, z), o = b && B.colors.of(b);
        return o && typeof o.rgb === 'object' ? o : null;
    }
    const f3 = [0, 0, 0], eye = [0, 0, 0];
    let yaw = 0, rise = 0;   // which way you look, and how high up
    // a few looks in every direction, more of them to the front. Old ones fade, so the colors change while you walk
    function look(g) {
        const w = g.world, B = window.__BLOXMAP__, b = seen.bins; near.k = '';
        if (B && !B.scanner.access && now() > seen.detect) { seen.detect = now() + 2000; try { B.scanner.detect(); } catch (e) { /* the world isn't there yet */ } }
        for (let i = 0; i < b.length; i++) b[i] *= 0.75;
        seen.sky *= 0.75; seen.all *= 0.75;
        for (let n = 0; n < 34; n++) {
            const wide = n % 2 ? 1 : 0.45, a = Math.random() * TAU, up = Math.random() * 1.3 - 0.8;
            let dx = f3[0] + Math.cos(a) * wide * 1.4, dy = f3[1] * 0.6 + up * wide, dz = f3[2] + Math.sin(a) * wide * 1.4;
            const l = Math.hypot(dx, dy, dz) || 1; dx /= l; dy /= l; dz /= l;
            let hit = null, d = 1.5;
            for (; d < 24 && !hit; d++) hit = block(w, Math.floor(eye[0] + dx * d), Math.floor(eye[1] + dy * d), Math.floor(eye[2] + dz * d));
            seen.all++;
            if (!hit) { seen.sky++; continue; }
            const [r, gr, bl] = hit.rgb, mx = Math.max(r, gr, bl), c = (mx - Math.min(r, gr, bl)) / 255;
            const i = (c < 0.08 ? GREY : Math.floor(hue(r, gr, bl) * 12) % 12) * 4, v = (0.25 + c * 2) / (1 + d * 0.04);
            b[i] += r * v; b[i + 1] += gr * v; b[i + 2] += bl * v; b[i + 3] += v;
        }
    }
    function hue(r, g, b) {
        const x = Math.max(r, g, b), d = x - Math.min(r, g, b); if (!d) return 0;
        return ((x === r ? (g - b) / d + 6 : x === g ? (b - r) / d + 2 : (r - g) / d + 4) % 6) / 6;
    }
    // the same color, but bright enough to read
    function bright(r, g, b, light) {
        const x = Math.max(r, g, b) / 255, n = Math.min(r, g, b) / 255, l0 = (x + n) / 2, d = x - n, h = hue(r, g, b);
        let s = d ? d / (1 - Math.abs(2 * l0 - 1)) : 0, l = light;
        if (d < 0.08) { s = Math.min(s, 0.18); l = 0.87; } else { s = clamp(s * 1.2 + 0.2, 0.45, 0.95); if (h > 0.55 && h < 0.8) l += 0.05; }   // blue looks darker than it is
        const c = (1 - Math.abs(2 * l - 1)) * s, m = l - c / 2, k = h * 6, t = c * (1 - Math.abs(k % 2 - 1));
        return [[c, t, 0], [t, c, 0], [0, c, t], [0, t, c], [t, 0, c], [c, 0, t]][Math.floor(k) % 6].map(v => v + m);
    }
    const hexOf = s => { const n = parseInt(String(s || '#ffffff').slice(1), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; };
    // up to four colors, the most common one first
    function palette(g, sky) {
        const b = seen.bins, got = [], light = sky ? 0.76 : 0.63;
        for (let i = 0; i < 13; i++) if (b[i * 4 + 3] > 0.4) got.push([b[i * 4 + 3], b[i * 4] / b[i * 4 + 3], b[i * 4 + 1] / b[i * 4 + 3], b[i * 4 + 2] / b[i * 4 + 3]]);
        got.sort((x, y) => y[0] - x[0]);
        const out = got.filter(x => x[0] > got[0][0] * 0.16).slice(0, 3).map(x => bright(x[1], x[2], x[3], light));
        // and the sky, when you see enough of it: orange in the evening, blue during the day
        const gs = g.gameScene, sun = gs.sun, col = gs.sky && gs.sky.color;
        if (seen.all && seen.sky / seen.all > 0.12 && sun && sun.sun && sun.sun.visible) {
            const up = sun.offset.y / (sun.sunDist || 1);
            if (up > -0.2 && up < 0.24) out.splice(1, 0, bright(255, 140, 70, light));
            else if (!sky && col) out.splice(1, 0, bright(col.r * 255, col.g * 255, col.b * 255, light));
        }
        return out.length ? out : [[1, 1, 1]];
    }

    // the picture of one line, with the spot of every word in it
    const font = px => `${px}px 'Miniblox-Regular', sans-serif`;
    const pen = document.createElement('canvas').getContext('2d');
    function lay(line, wide) {
        pen.font = font(EM);
        const words = line.words.map(w => ({ at: w.at, text: w.text, w: pen.measureText(w.text).width })), all = words.reduce((n, w) => n + w.w, 0);
        const rows = [[]], fit = all / Math.max(1, Math.ceil(all / wide)) * 1.08;   // rows of about the same length
        let x = 0;
        for (const w of words) {
            if (x && x + pen.measureText(w.text.trimEnd()).width > fit) { rows.push([]); x = 0; }
            w.x = x; x += w.w; rows[rows.length - 1].push(w);
        }
        for (const r of rows) { const z = r[r.length - 1]; z.w = pen.measureText(z.text.trimEnd()).width; r.wide = z.x + z.w; }
        return rows;
    }
    function paint(cv, rows, sky) {
        const w = Math.max(...rows.map(r => r.wide)) + PAD * 2, k = Math.min(1, 2048 / w);
        cv.width = Math.ceil(w * k); cv.height = Math.ceil((rows.length * EM * ROW + PAD * 2) * k);
        const c = cv.getContext('2d'); c.scale(k, k); c.font = font(EM); c.textBaseline = 'middle'; c.lineJoin = 'round';
        rows.forEach((r, i) => {
            const y = PAD + (i + 0.5) * EM * ROW, text = r.map(x => x.text).join('').trimEnd(), x = (w - r.wide) / 2;
            r.left = x; c.direction = 'ltr';
            c.strokeStyle = sky ? 'rgba(0,0,0,.4)' : 'rgba(0,0,0,.75)'; c.lineWidth = sky ? 7 : 10; c.strokeText(text, x, y + (sky ? 2 : 3));
            c.fillStyle = '#fff'; c.fillText(text, x, y);
        });
        return { w, h: rows.length * EM * ROW + PAD * 2 };
    }

    // One line in 3D. Every word is its own strip, so it can light up by itself.
    // There are two of these for each place: the line that's on and the one that's fading out
    let C = null, loading = false;
    function slot(k) {
        const sky = k === 'sky' || k === 'high';
        const cv = document.createElement('canvas'); cv.width = cv.height = 4;
        const mat = new C.MeshBasicMaterial({ map: new C.CanvasTexture(cv), transparent: true, vertexColors: true, depthWrite: false, side: 2, fog: false, toneMapped: false });
        if (sky) {
            // as far away as it gets
            mat.onBeforeCompile = s => { s.vertexShader = s.vertexShader.replace('#include <project_vertex>', '#include <project_vertex>\ngl_Position.z = gl_Position.w * 0.999995;'); };
            mat.customProgramCacheKey = () => 'yt-sky-words';
        }
        return { sky, high: k === 'high', ring: k === 'fight', cv, mat, mesh: null, line: null, words: [], born: 0, dying: 0, yaw: 0, away: 0 };
    }
    let shape = 1.78;   // the screen, wide or tall
    const BEND = 100;   // how far out the sky ones are, it only has to be more than the camera can cut off
    // How to fit a line on the sky four times around you, or three times when that makes it a lot bigger.
    // The higher up, the less room there is until the next one
    function around(line, want, low) {
        let best = null;
        for (const times of [4, 3]) {
            let top = null;
            for (const wide of [300, 420, 560, 740, 980, 1300, 1700]) {
                const r = lay(line, wide); let e = want;
                const fits = () => r.length * ROW * e < 0.95 && r.every((x, i) => {
                    const a = (x.wide / 2 + PAD) / EM * e, up = Math.min(1.5, low + (r.length - i) * ROW * e);
                    return a < 1 && Math.atan2(Math.sin(a), Math.cos(a) * Math.cos(up)) < Math.PI / times - 0.04;
                });
                while (e > 0.02 && !fits()) e *= 0.96;
                if (!top || e > top.em * 0.98) top = { rows: r, em: e, times, tilt: low + r.length * ROW * e / 2 };   // fewer rows when the letters are the same size
            }
            if (!best || top.em > best.em * 1.15) best = top;
        }
        return best;
    }
    // How to fit it on an arch: how big the letters get when the inside of the arch is 1
    const SPAN = 3.5;
    function arch(line, want) {
        let top = null;
        for (const wide of [420, 620, 900, 1300, 1900]) {
            const r = lay(line, wide); if (r.length > 3) continue;
            let e = want; while (e > 0.03 && (r.length * ROW * e > 0.52 || !r.every((x, i) => (x.wide + PAD * 2) / EM * e / (1 + (r.length - i - 0.5) * ROW * e) < SPAN))) e *= 0.96;
            if (!top || e > top.em * 1.12) top = { rows: r, em: e };
        }
        return top || { rows: lay(line, 1900), em: 0.1 };
    }
    function build(s, line, size) {
        drop(s);
        const o = mod.o; let tilt = o.world ? 0.6 : 0.4;   // how high up, out of the way of the ones below
        // em: radians per letter height up there, blocks down here
        let rows, em, times = 1;
        if (s.high) ({ rows, em, times, tilt } = around(line, 0.13 * size, o.sky ? tilt + 0.05 + 0.05 * Math.max(1, size) : o.world ? 0.5 : 0.45));
        else if (s.ring) ({ rows, em } = arch(line, 0.27 * size));
        else {
            rows = lay(line, (s.sky ? 1500 : 980) * clamp(shape / 1.78, s.sky ? 0.5 : 0.7, 1.1) / Math.max(1, size));
            em = (s.sky ? 0.075 : 0.7) * size;
        }
        const pic = paint(s.cv, rows, s.sky);
        const old = s.mat.map, tex = s.mat.map = new C.CanvasTexture(s.cv); if (old) old.dispose();
        tex.minFilter = 1008; tex.magFilter = 1006; tex.generateMipmaps = true; tex.anisotropy = 4;
        const pos = [], uv = [], idx = [], u = em / EM; s.words = [];
        for (let c = 0; c < times; c++) rows.forEach((r, i) => {
            const mid = pic.h / 2 - PAD - (i + 0.5) * EM * ROW, far = 1 + (rows.length - i - 0.5) * ROW * em;   // the arch: middle of the row, and how far out that is
            const y1 = pic.h / 2 - (i ? PAD + i * EM * ROW : 0), y0 = pic.h / 2 - (i === rows.length - 1 ? pic.h : PAD + (i + 1) * EM * ROW);
            r.forEach((w, n) => {
                const next = r[n + 1], back = q => /\s$/.test(q.text) ? 7 : 0;   // the outline starts a little before the word
                const x0 = r.left + w.x - (n ? back(r[n - 1]) : PAD), x1 = next ? r.left + next.x - back(w) : r.left + w.x + w.w + PAD;
                const cuts = s.sky || s.ring ? Math.max(1, Math.ceil((x1 - x0) * u / 0.06)) : 1, from = pos.length / 3;
                for (let q = 0; q <= cuts; q++) {
                    const x = x0 + (x1 - x0) * q / cuts, a = (x - pic.w / 2) * u;
                    for (const y of [y0, y1]) {
                        if (s.sky) {
                            // around you at eye height and then tilted up, so it stays straight when you look at it
                            const e = y * u, up = Math.sin(e), out = Math.cos(a) * Math.cos(e);
                            const px = Math.sin(a) * Math.cos(e) * BEND, pz = (up * Math.sin(tilt) - out * Math.cos(tilt)) * BEND, tc = Math.cos(c / times * TAU), ts = Math.sin(c / times * TAU);
                            pos.push(px * tc + pz * ts, (up * Math.cos(tilt) + out * Math.sin(tilt)) * BEND, pz * tc - px * ts);
                        } else if (s.ring) { const q = far + (y - mid) * u; pos.push(Math.sin(a / far) * q, Math.cos(a / far) * q, 0); } else pos.push(a, y * u, 0);
                        uv.push(x / pic.w, 0.5 + y / pic.h);
                    }
                    if (q) { const v = from + q * 2; idx.push(v - 2, v, v - 1, v - 1, v, v + 1); }
                }
                s.words.push({ at: w.at, from, to: pos.length / 3, copy: c });
            });
        });
        const geo = new C.BufferGeometry(), n = pos.length / 3;
        geo.setAttribute('position', new C.BufferAttribute(new Float32Array(pos), 3)); geo.setAttribute('uv', new C.BufferAttribute(new Float32Array(uv), 2));
        geo.setAttribute('color', new C.BufferAttribute(new Float32Array(n * 4), 4)); geo.setIndex(idx);
        const m = s.mesh = new C.Mesh(geo, s.mat); m.name = 'yt-lyrics'; m.frustumCulled = false; m.renderOrder = s.high ? -1.5 : s.sky ? -0.5 : 6; m.userData.unlit = true; m.rotation.order = 'YXZ';
        s.line = line; s.born = now(); s.dying = 0; s.away = 0; s.times = times; s.tilt = tilt; s.q = s.aim = null; s.facing = false; s.turned = 0; s.copy = 0; s.half = pic.w * u / 2; s.tall = pic.h * u;
    }
    function drop(s) { if (s.mesh) { s.mesh.removeFromParent(); s.mesh.geometry.dispose(); s.mesh = null; } s.line = null; }

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    // where it goes: in front of you, a bit above what you look at, closer when there's a wall
    const spot = { x: 0, y: 0, z: 0, yaw: 0, k: 1, d: 0, on: false };   // on: right on a wall
    const upThere = () => mod.o.sky || mod.o.high;   // then the ones in the world stay low, out of the way
    let flip = 1;
    const last = { x: 0, z: 0, t: 0, v: 0 };
    const SOFT = /grass$|^(tall_|short_)|fern|flower|tulip|dandelion|poppy|orchid|allium|daisy|lilac|rose|peony|sapling|torch|vine|snow$|carpet|rail|sign|button|lever|wheat|carrot|potato|beetroot|sugar_cane|bush|mushroom$/;
    const solid = (w, x, y, z) => { const o = block(w, Math.floor(x), Math.floor(y), Math.floor(z)); return !!o && !o.liquid && !SOFT.test(o.name || ''); };
    function place(g, half, side, tall) {
        const w = g.world, a = side * 0.16, sx = -Math.sin(yaw), sz = -Math.cos(yaw), dx = sx * Math.cos(a) - sz * Math.sin(a), dz = sz * Math.cos(a) + sx * Math.sin(a);
        near.k = '';
        if (rise > 0.5 && !upThere()) {
            // you look up: right where you look, as far as there's room
            const c = Math.cos(Math.min(rise, 1.45)), n = Math.sin(Math.min(rise, 1.45));
            let q = 1; while (q < 8 && !solid(w, eye[0] + dx * c * q, eye[1] + n * q, eye[2] + dz * c * q)) q += 0.25;
            spot.on = q < 2; q = spot.on ? 1.2 : q - 0.5;
            const k = Math.min(q / 7.5, 1);
            spot.x = eye[0] + dx * c * q; spot.y = eye[1] + n * q - tall * k / 2; spot.z = eye[2] + dz * c * q; spot.k = k; spot.d = c * q; spot.yaw = yaw;
            return spot;
        }
        const want = 7.5 + clamp(last.v * 1.2, 0, 7), steep = clamp(Math.tan(clamp(rise, -1, 1)), -0.25, upThere() ? 0 : 0.7) * 0.8;
        // lower when there's a ceiling
        let d = 0, up = 0.9; const y = q => eye[1] + up + q * (0.05 + steep) * (up > 0.5 ? 1 : 0.4);
        for (const h of [0.9, 0.3, -0.2]) {
            const was = up; up = h;
            let q = 0.5; while (q < want && !solid(w, eye[0] + dx * q, y(q), eye[2] + dz * q) && !solid(w, eye[0] + dx * q, y(q) + 0.5, eye[2] + dz * q)) q += 0.25;
            if (q > d) d = q; else up = was;
            if (d > want * 0.6) break;
        }
        spot.on = d < 1.5; d = spot.on ? 1.2 : d < want ? d - 0.6 : want;
        up *= clamp(d / 4, 0.3, 1);   // up close that would be over your head
        // and room to the left and right
        const k0 = Math.min(d / 7.5, 1.25), side0 = half * k0;
        const room = s => { let n = 0; while (n < side0 && !solid(w, eye[0] + dx * d - dz * n * s, y(d), eye[2] + dz * d + dx * n * s)) n += 0.25; return Math.min(n, side0); };
        const lf = spot.on ? side0 : room(-1), rt = spot.on ? side0 : room(1), k = k0 * clamp((lf + rt) / 2 / side0, 0.55, 1), off = (rt - lf) / 2;
        spot.x = eye[0] + dx * d - dz * off; spot.y = y(d); spot.z = eye[2] + dz * d + dx * off; spot.k = k; spot.d = d; spot.yaw = Math.atan2(-dx, -dz);
        return spot;
    }
    const turn = (a, b) => ((b - a) % TAU + TAU * 1.5) % TAU - Math.PI;

    // The ones in the sky turn around you when you look up high, so the closest one is straight in front of you
    const spin = (y, x, y2) => {   // around the up axis, then tilted, then around the up axis again, as a quaternion
        const a = Math.sin(y / 2), b = Math.cos(y / 2), c = Math.sin(x / 2), d = Math.cos(x / 2), e = Math.sin(y2 / 2), f = Math.cos(y2 / 2);
        const qx = b * c, qy = a * d, qz = -a * c, qw = b * d;
        return [qx * f - qz * e, qy * f + qw * e, qz * f + qx * e, qw * f - qy * e];
    };
    const dot4 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
    function face(s, dt) {
        const up = rise > (s.high ? s.facing ? 0.22 : 0.36 : s.facing ? 0.5 : 0.75) && (s.high || !mod.o.high);
        if (up) {
            const step = TAU / s.times;
            if (!s.facing) { let best = 9; for (let c = 0; c < s.times; c++) { const d = Math.abs(turn(yaw, s.yaw + c * step)); if (d < best) { best = d; s.copy = c; } } }
            const to = spin(yaw, Math.max(rise, s.tilt) - s.tilt, -s.copy * step);
            if (!s.facing || !s.aim || 2 * Math.acos(Math.min(1, Math.abs(dot4(s.aim, to)))) > 0.35) s.aim = to;
        } else s.aim = spin(s.yaw, 0, 0);
        s.facing = up;
        if (!s.q) { s.q = s.aim.slice(); s.turned = up ? 1 : 0; return; }
        const k = 1 - Math.exp(-dt * 5), sign = dot4(s.q, s.aim) < 0 ? -1 : 1; let n = 0;
        for (let i = 0; i < 4; i++) { s.q[i] += (s.aim[i] * sign - s.q[i]) * k; n += s.q[i] * s.q[i]; }
        n = Math.sqrt(n); for (let i = 0; i < 4; i++) s.q[i] /= n;
        s.turned += ((up ? 1 : 0) - s.turned) * k;   // the other ones go away meanwhile
    }

    // A fight starts when you hit another player, or one close to you hits you. It never follows somebody you can't see
    const F = { who: null, t: 0, hit: 0, x: 0, y: 0, z: 0, r: 0, lost: 0, hurt: 0 };
    const FIGHT = 5218;
    const tellsOn = e => { const m = e.mesh; try { return !!m && !m.renderArmorOnly && !(e.isInvisible && e.isInvisible()) && !(e.isSpectator && e.isSpectator()); } catch (er) { return false; } };
    const chest = e => { const p = e.mesh && e.mesh.position || e.pos; return [p.x, p.y + (e.height || 1.8) * 0.55, p.z]; };
    function clearTo(w, c) {
        const dx = c[0] - eye[0], dy = c[1] - eye[1], dz = c[2] - eye[2], d = Math.hypot(dx, dy, dz); near.k = '';
        for (let q = 0.5; q < d - 0.3; q += 0.4) if (solid(w, eye[0] + dx * q / d, eye[1] + dy * q / d, eye[2] + dz * q / d)) return false;
        return true;
    }
    function hit(e) {
        const t = now(); if (!e || !e.profile || !tellsOn(e)) return;
        if (F.who !== e) { F.who = e; F.r = 0; }
        F.t = F.hit = t; F.lost = 0;
    }
    Y.on('hit', e => { if (mod._on && mod.o.pvp) hit(e); });
    function fight(g, dt) {
        const t = now(), p = g.player, hurt = p && +p.hurtTime || 0;
        if (hurt > F.hurt) {
            if (F.who) F.t = F.hit = t;
            else {
                let best = null, d0 = 5;
                for (const e of g.world.entities.values()) { if (!e.profile || e === p || e.id === p.id || !tellsOn(e)) continue; const c = chest(e), d = Math.hypot(c[0] - eye[0], c[1] - eye[1], c[2] - eye[2]); if (d < d0 && (c[0] - eye[0]) * f3[0] + (c[2] - eye[2]) * f3[2] > 0 && clearTo(g.world, c)) { best = e; d0 = d; } }
                if (best) hit(best);
            }
        }
        F.hurt = hurt;
        const e = F.who; if (!e) return false;
        const c = chest(e), d = Math.hypot(c[0] - eye[0], c[1] - eye[1], c[2] - eye[2]), dead = e.dead || e.deathTime > 0 || e.getHealth && e.getHealth() <= 0;
        F.lost = tellsOn(e) && clearTo(g.world, c) ? 0 : F.lost + dt;
        if (dead || t - F.t > FIGHT || d > 14 || F.lost > 1.2) { F.who = null; return false; }
        const r = clamp(d * 0.48, 1.12, 3.2), k = F.r ? Math.min(1, dt * 12) : 1;
        if (!F.lost) { F.x += (c[0] - F.x) * k; F.y += (c[1] - F.y) * k; F.z += (c[2] - F.z) * k; }
        F.r += (r - F.r) * (F.r ? Math.min(1, dt * 6) : 1);
        return true;
    }

    const sets = { world: null, sky: null, high: null, fight: null }, LAST = s => s.high ? 1300 : 450;   // how long a line takes to go away
    let north = null;
    let pal = { world: null, sky: null, t: 0 };
    function shadeOf(s, i) {
        if (!mod.o.around) return hexOf(mod.o.color).map(v => v / 255);
        const p = pal[s.sky ? 'sky' : 'world']; return p[i % p.length];
    }
    function color(s, i, p, t) {
        const c = shadeOf(s, i), one = mod.o.words, a = s.mesh.geometry.attributes.color, d = a.array, dying = s.dying ? clamp(1 - (t - s.dying) / LAST(s), 0, 1) : 1;
        // slowly to a new color, not from one frame to the next
        s.c = s.c && !s.fresh ? s.c.map((v, k) => v + (c[k] - v) * 0.04) : c.slice(); s.fresh = false;
        const beat = s.ring ? Math.max(0, 1 - (t - F.hit) / 260) * 0.7 : 0;   // lights up when somebody gets hit
        const [R, G, B] = beat ? s.c.map(v => v + (1 - v) * beat) : s.c, born = clamp((t - s.born) / (s.high ? 500 : 250), 0, 1);
        for (const w of s.words) {
            const f = s.dying && one && p < w.at ? 0 : clamp((p - w.at) / (s.high ? 0.35 : 0.16), 0, 1), up = one ? 0 : 0.62;   // before it's sung: not there yet, or white and see-through
            const al = (up + (1 - up) * f) * born * dying * (s.turned && w.copy !== s.copy ? 1 - s.turned : 1);
            for (let v = w.from; v < w.to; v++) { d[v * 4] = 0.9 + (R - 0.9) * f; d[v * 4 + 1] = 0.9 + (G - 0.9) * f; d[v * 4 + 2] = 0.9 + (B - 0.9) * f; d[v * 4 + 3] = al; }
        }
        a.needsUpdate = true;
    }
    function clear() { north = null; for (const k in sets) if (sets[k]) for (const s of sets[k]) drop(s); }

    function frame(dt) {
        const g = Y.game(), gs = g && g.gameScene, cam = gs && gs.camera;
        if (!cam || !g.world || !Y.inWorld()) { clear(); return; }
        if (!C) { if (!loading) { loading = true; Y.three().then(c => { if (c.Mesh && c.BufferGeometry && c.BufferAttribute && c.MeshBasicMaterial && c.CanvasTexture) C = c; }).catch(() => { loading = false; }); } return; }
        const t = now(), e = cam.matrixWorld.elements; shape = cam.aspect || 1.78;
        eye[0] = e[12]; eye[1] = e[13]; eye[2] = e[14]; f3[0] = -e[8]; f3[1] = -e[9]; f3[2] = -e[10];
        yaw = Math.atan2(-e[2], e[0]); rise = Math.asin(clamp(f3[1], -1, 1));
        if (t - last.t > 200) { const s = (t - last.t) / 1000, v = ((eye[0] - last.x) * f3[0] + (eye[2] - last.z) * f3[2]) / s; last.v = s < 1 && Math.abs(v) < 60 ? last.v * 0.5 + v * 0.5 : 0; last.x = eye[0]; last.z = eye[2]; last.t = t; }
        const p = L.where(), i = L.follows() ? L.lineAt(p) : -1, line = i >= 0 ? L.state.words.lines[i] : null, live = line && line.text && p < line.end + 0.6 ? line : null;
        if (mod.o.around && (live || !pal.world) && t > seen.next) { seen.next = t + 450; try { look(g); if (!pal.world) { look(g); look(g); } } catch (er) { if (!look.bad) { look.bad = true; Y.WARN('lyrics colors', er); } } }
        if (!pal.world || t - pal.t > 1000) pal = { world: palette(g, false), sky: palette(g, true), t };
        const war = mod.o.pvp && fight(g, dt);
        for (const k in sets) {
            const want = (k === 'fight' ? war : mod.o[k] && !(war && k === 'world')) ? live : null;
            if (!want && !sets[k]) continue;
            const S = sets[k] = sets[k] || [slot(k), slot(k)], home = gs.ambientMeshes || gs.scene;
            if (S[0].line !== want) {
                if (S[0].mesh && !S[0].dying) S[0].dying = t;
                if (want) {
                    S.reverse(); const s = S[0]; build(s, want, mod.o.size / 100); s.no = i; s.fresh = true;
                    if (s.high) { if (north === null) north = yaw; s.yaw = north; } else if (s.sky) s.yaw = yaw; else if (!s.ring) { flip = -flip; const o = place(g, s.half, flip, s.tall); Object.assign(s, o, { to: null }); s.mat.depthTest = !o.on; }
                    home.add(s.mesh);
                }
            }
            for (const s of S) {
                if (!s.mesh) continue;
                if (s.dying && t - s.dying > LAST(s)) { drop(s); continue; }
                if (s.mesh.parent !== home) home.add(s.mesh);
                const m = s.mesh;
                if (s.ring) {
                    const dx = F.x - eye[0], dy = F.y - eye[1], dz = F.z - eye[2], b = Math.max(0, 1 - (t - F.hit) / 220);
                    m.position.set(F.x, F.y, F.z); m.rotation.set(Math.atan2(dy, Math.hypot(dx, dz)) * 0.8, Math.atan2(-dx, -dz), 0);
                    m.scale.setScalar(F.r * (1 + b * b * 0.1 + (s.dying ? (t - s.dying) / LAST(s) * 0.25 : 0)));
                } else if (s.high) {
                    // the old line goes up a little while it fades
                    face(s, dt); m.position.set(eye[0], eye[1], eye[2]); m.quaternion.set(s.q[0], s.q[1], s.q[2], s.q[3]); m.scale.y = s.dying ? 1 + (t - s.dying) / LAST(s) * 0.12 : 1;
                } else if (s.sky) {
                    s.away = Math.abs(turn(s.yaw, yaw)) > 1 ? s.away + dt : 0; if (s.away > 0.8) s.going = true;
                    if (s.going) { const d = turn(s.yaw, yaw); s.yaw += d * Math.min(1, dt * 4); if (Math.abs(d) < 0.08) s.going = false; }
                    face(s, dt); m.position.set(eye[0], eye[1], eye[2]); m.quaternion.set(s.q[0], s.q[1], s.q[2], s.q[3]);
                } else {
                    const dx = s.x - eye[0], dz = s.z - eye[2], d = Math.hypot(dx, dz), up = Math.atan2(s.y + s.tall * s.k / 2 - eye[1], d);
                    const face = up > 0.8 ? yaw : Math.atan2(-dx, -dz), a = Math.abs(turn(yaw, face)), lean = clamp((up - 0.3) / 0.35, 0, 1);   // the higher up, the more it turns to you
                    if (lean && !s.dying) s.yaw += turn(s.yaw, face) * Math.min(1, dt * 5) * lean;
                    // you push it along when you walk up to it, until there's a wall
                    if (!s.dying && !s.to && last.v > 1 && a < 1 && up < 0.7 && d < Math.min(5.5, s.d * 0.7)) {
                        const q = last.v * dt, l = Math.hypot(f3[0], f3[2]) || 1, fx = f3[0] / l, fz = f3[2] / l; near.k = '';
                        if (!solid(g.world, s.x + fx * (q + 0.4), s.y, s.z + fz * (q + 0.4))) { s.x += fx * q; s.z += fz * q; s.y += (eye[1] + 0.9 - s.y) * Math.min(1, dt * 2); s.yaw += turn(s.yaw, face) * Math.min(1, dt * 3); }
                    }
                    const over = !upThere() && (rise > 0.55 && rise - up > 0.55 || up > 0.9 && up - rise > 0.75);   // you look over it, or under it
                    s.away = a > 0.95 || d > 26 || over ? s.away + dt : 0;
                    if (!s.dying && s.away > (over ? 0.25 : 0.5)) { Object.assign(s, place(g, s.half, flip, s.tall), { to: null, away: 0, born: t }); s.mat.depthTest = !s.on; }   // you look somewhere else, so it shows up there
                    else if (!s.dying && !s.to && d < s.d * 0.25 && last.v > 1) { s.to = Object.assign({}, place(g, s.half, flip, s.tall)); s.d = s.to.d; s.mat.depthTest = !s.to.on; }
                    if (s.to) { const q = Math.min(1, dt * 6); s.x += (s.to.x - s.x) * q; s.y += (s.to.y - s.y) * q; s.z += (s.to.z - s.z) * q; s.k += (s.to.k - s.k) * q; s.yaw += turn(s.yaw, s.to.yaw) * q; if (Math.hypot(s.to.x - s.x, s.to.z - s.z) < 0.15) s.to = null; }
                    m.position.set(s.x, s.y + s.tall * s.k / 2 + (s.dying ? (t - s.dying) / 450 * 0.5 * s.k : 0), s.z); m.rotation.set(up * lean, s.yaw, 0); m.scale.setScalar(s.k);
                }
                color(s, s.no, p, t);
            }
        }
    }
    let busy = false;
    Y.on('frame', dt => {
        if (!mod._on) { if (busy) { busy = false; clear(); } return; }
        busy = true;
        try { frame(dt); } catch (e) { if (!frame.bad) { frame.bad = true; Y.WARN('lyrics', e); } }
    });
    Y.on('leave', () => { F.who = null; clear(); seen.bins.fill(0); seen.sky = seen.all = 0; pal.world = null; });
    // a new size needs new letters
    Y.on('opt', (m, id) => { if (m === mod && (id === 'size' || id === 'pvp' || id in sets)) clear(); });
    L.world = { sets, palette: () => pal, seen, clear, fight: F, hit };
})();
