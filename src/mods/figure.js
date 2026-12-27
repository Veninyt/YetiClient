/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// Draws your own player on a small canvas: skin, cape, hat and any emote pose. Used by the Cosmetics and Emotes pages.
// Everything is a box seen without perspective, so each side is one stretched drawImage and no 3D scene is needed.
(function () {
    'use strict';
    const Y = window.__YETI__;
    if (!Y || Y.figure) return;
    const G = () => Y.game();

    // rotations as [x, y, z, w]
    const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
    const turn = (q, x, y, z) => {
        const tx = 2 * (q[1] * z - q[2] * y), ty = 2 * (q[2] * x - q[0] * z), tz = 2 * (q[0] * y - q[1] * x);
        return [x + q[3] * tx + q[1] * tz - q[2] * ty, y + q[3] * ty + q[2] * tx - q[0] * tz, z + q[3] * tz + q[0] * ty - q[1] * tx];
    };
    const plus = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
    const spinX = a => [Math.sin(a / 2), 0, 0, Math.cos(a / 2)];

    // your skin
    const SKIN = { id: '', cv: null, slim: false, k: 1, wait: new Set(), busy: false };
    // white fur and a blue face, until the real skin is there
    function yetiSkin() {
        const cv = document.createElement('canvas'); cv.width = cv.height = 64;
        const c = cv.getContext('2d'); let s = 9;
        const rnd = () => (s = s * 16807 % 2147483647) / 2147483647;
        for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) { c.fillStyle = ['#eef3fb', '#e3eaf6', '#f7f9fe'][Math.floor(rnd() * 3)]; c.fillRect(x, y, 1, 1); }
        c.clearRect(32, 0, 32, 16); c.clearRect(0, 32, 64, 16); c.clearRect(0, 48, 16, 16); c.clearRect(48, 48, 16, 16);
        c.fillStyle = '#80acd6'; c.fillRect(9, 10, 6, 5);
        for (const x of [40, 32]) c.fillRect(x, x === 40 ? 28 : 60, 16, 4);
        for (const [x, y] of [[0, 28], [16, 60]]) c.fillRect(x, y, 16, 4);
        c.fillStyle = '#1e243c'; c.fillRect(10, 11, 1, 2); c.fillRect(13, 11, 1, 2); c.fillRect(11, 14, 2, 1);
        return cv;
    }
    function skinId() {
        const g = G();
        for (const p of [g && g.player && g.player.profile, g && g.profile, g && g.party && g.party.profile]) { const s = p && p.cosmetics && p.cosmetics.skin; if (s) return s; }
        return Y.data('lastSkin') || '';
    }
    // the one you put on in the menu (skins.js), as long as you wear it
    function useSkin(cv, slim) {
        SKIN.own = !!cv; SKIN.id = '';
        if (cv) { const c = document.createElement('canvas'); c.width = cv.width; c.height = cv.height; c.getContext('2d').drawImage(cv, 0, 0); Object.assign(SKIN, { cv: c, k: cv.width / 64, slim: !!slim }); for (const f of [...SKIN.wait]) { try { f(); } catch (e) { SKIN.wait.delete(f); } } }
        else loadSkin();
    }
    async function loadSkin() {
        if (SKIN.own) return;
        const id = skinId(), m = Y.skins();
        if (!m || !id || id === SKIN.id || SKIN.busy) return;
        SKIN.busy = true;
        try {
            if (!m.skins[id] && m.downloadSkin) await m.downloadSkin(id);
            const s = m.skins[id], im = s && s.atlas && s.atlas.image;
            if (!im || !im.width) return;
            const k = Math.max(1, Math.round(im.width / 64)), cv = square(im);
            Y.data('lastSkin', id);
            if (SKIN.own) return;
            Object.assign(SKIN, { id, cv, k, slim: !!s.skinny });
            for (const f of [...SKIN.wait]) { try { f(); } catch (e) { SKIN.wait.delete(f); } }
        } catch (e) { /* keep the yeti */ } finally { SKIN.busy = false; }
    }
    // a skin as a canvas in today's square layout
    function square(im) {
        const k = Math.max(1, Math.round(im.width / 64)), cv = document.createElement('canvas'); cv.width = cv.height = 64 * k;
        const c = cv.getContext('2d'); c.imageSmoothingEnabled = false; c.drawImage(im, 0, 0);
        if (im.height < im.width) {   // the old half height skins: the left arm and leg are mirrored right ones
            const flip = (sx, sy, dx, dy) => { for (const [a, b, w, h, t] of [[4, 0, 4, 4, 4], [8, 0, 4, 4, 8], [0, 4, 4, 12, 8], [4, 4, 4, 12, 4], [8, 4, 4, 12, 0], [12, 4, 4, 12, 12]]) { c.save(); c.translate((dx + t + w) * k, (dy + b) * k); c.scale(-1, 1); c.drawImage(im, (sx + a) * k, (sy + b) * k, w * k, h * k, 0, 0, w * k, h * k); c.restore(); } };
            flip(0, 16, 16, 48); flip(40, 16, 32, 48);
        }
        return cv;
    }
    const skin = () => { if (!SKIN.cv) SKIN.cv = yetiSkin(); return SKIN; };
    Y.on('tick', () => { if (Y.menu.isOpen() || !SKIN.id) loadSkin(); });

    // darker copies of a picture with see-through parts (those can't be shaded by painting over them)
    const shades = new WeakMap();
    function shaded(img, level) {
        if (level > 8) return img;
        let l = shades.get(img); if (!l) shades.set(img, l = []);
        if (!l[level]) {
            const cv = document.createElement('canvas'); cv.width = img.width; cv.height = img.height;
            const c = cv.getContext('2d'); c.drawImage(img, 0, 0); c.globalCompositeOperation = 'source-atop'; c.fillStyle = `rgba(6,8,24,${(1 - level / 9.5).toFixed(2)})`; c.fillRect(0, 0, cv.width, cv.height);
            l[level] = cv;
        }
        return l[level];
    }

    // the sides of a box: top left, top right and bottom left corner as seen from outside, and where they are in a skin
    // (0 and 1 pick the low or high end of x, y, z; the player looks towards -z, so their right hand is at +x)
    const SIDES = {
        front: [[1, 1, 0], [0, 1, 0], [1, 0, 0], [0, 0, -1]], right: [[1, 1, 1], [1, 1, 0], [1, 0, 1], [1, 0, 0]], left: [[0, 1, 0], [0, 1, 1], [0, 0, 0], [-1, 0, 0]],
        back: [[0, 1, 1], [1, 1, 1], [0, 0, 1], [0, 0, 1]], top: [[1, 1, 1], [0, 1, 1], [1, 1, 0], [0, 1, 0]], bottom: [[1, 0, 0], [0, 0, 0], [1, 0, 1], [0, -1, 0]]
    };
    const NAMES = Object.keys(SIDES);
    const skinRect = (n, u, v, w, h, d) => n === 'right' ? [u, v + d, d, h] : n === 'front' ? [u + d, v + d, w, h] : n === 'left' ? [u + d + w, v + d, d, h] : n === 'back' ? [u + 2 * d + w, v + d, w, h] : n === 'top' ? [u + d, v, w, d] : [u + d + w, v, w, d];

    // the whole figure as a list of sides. `look` is { v: emote frame, cape: { img, base, size }, hat: { atlas, boxes, size }, sway }
    // and for the editor also { skin: { cv, k, slim }, bare: true to leave out the outer layer }
    const STAND = new Float32Array(43); for (let b = 0; b < 10; b++) STAND[6 + b * 4] = 1;
    STAND.set([0, 0, 0.035, 0.9994], 3 + 2 * 4); STAND.set([0, 0, -0.035, 0.9994], 3 + 4 * 4);
    // How a hat sits at a size: scale x, y and z, and how far it moves up. One that sits on the head grows from where it touches it,
    // one that goes around the head from the middle. Making those smaller would put them inside the head. So caps and crowns
    // move up until they sit on top of it, and blindfolds and helmets stay tight around it and only get less tall.
    const shapes = new WeakMap();
    function hatShape(hat) {
        let f = shapes.get(hat.boxes); if (f) return f;
        const low = Math.min(...hat.boxes.map(x => (x.at ? x.at[1] : 0) + x.b[2]));
        f = { low, around: low < 0.44, x: 0, z: 0, from: 0.5 }; let top = 0, wide = 0;
        for (const x of hat.boxes) {
            const lo = [9, 9, 9], hi = [-9, -9, -9];
            for (let i = 0; i < 8; i++) { let p = [x.b[i & 1], x.b[2 + (i >> 1 & 1)], x.b[4 + (i >> 2)]]; if (x.q) p = plus(x.at, turn(x.q, p[0], p[1], p[2])); p.forEach((v, k) => { lo[k] = Math.min(lo[k], v); hi[k] = Math.max(hi[k], v); }); }
            top = Math.max(top, hi[1]);
            if (lo[1] >= 0.5) continue;
            for (const [k, n] of [[0, 'x'], [2, 'z']]) {   // stays outside of the hair, which goes out to 0.281
                const out = Math.max(-lo[k], hi[k]), inner = Math.max(lo[k], -hi[k]); if (out > 0.25) f[n] = Math.min(1, Math.max(f[n], 0.287 / (inner > 0.26 ? (inner + out) / 2 : out)));
            }
            if (hi[1] < 0.5 && hi[0] - lo[0] > wide) { wide = hi[0] - lo[0]; f.face = Math.max(0.05, (lo[1] + hi[1]) / 2); }
        }
        if (hat.face || top <= 0.5) f.from = f.face || 0.25; else f.onTop = low >= 0.26;
        shapes.set(hat.boxes, f); return f;
    }
    function hatFit(hat, s) {
        const f = hatShape(hat);
        if (!f.around) return [s, s, s, f.low * (1 - s)];
        if (s >= 1) return [s, s, s, 0.25 * (1 - s)];
        if (f.onTop) return [s, s, s, f.low + (0.49 - f.low) * Math.min(1, (1 - s) / 0.13) - f.low * s];
        return [Math.max(s, f.x), s, Math.max(s, f.z), f.from * (1 - s)];
    }
    const quat = (v, b) => [v[3 + b * 4], v[4 + b * 4], v[5 + b * 4], v[6 + b * 4]];
    function sides(look) {
        const v = look.v || STAND, S = look.skin || skin(), k = S.k, out = [];
        const add = (o, q, b, name, img, r, clear, lift) => out.push({ o, q, b, s: SIDES[name], img, r, clear, lift: lift || 0 });
        // a piece of the skin; `from` and `to` cut a limb in two halves
        const piece = (o, q, b, uv, size, from, to, grow) => {
            if (grow && look.bare) return;
            const [w, h, d] = size, g = grow || 0, bb = g ? [b[0] - g, b[1] + g, b[2] - (to === 1 ? g : 0), b[3] + (from === 0 ? g : 0), b[4] - g, b[5] + g] : b;
            for (const n of NAMES) {
                const flat = n === 'top' || n === 'bottom';
                if (g && ((n === 'top' && from > 0) || (n === 'bottom' && to < 1))) continue;
                const r = skinRect(flat ? (n === 'top' ? 'top' : to < 1 ? 'top' : 'bottom') : n, uv[0], uv[1], w, h, d);
                add(o, q, bb, n, S.cv, flat ? r.map(x => x * k) : [r[0] * k, (r[1] + h * from) * k, r[2] * k, h * (to - from) * k], g > 0, g ? 0.012 : 0);
            }
        };
        const T = quat(v, 0), root = [v[0], v[1], v[2]], mid = plus(root, turn(T, 0, 0.35, 0));
        piece(mid, T, [-0.25, 0.25, -0.375, 0.375, -0.125, 0.125], [16, 16], [8, 12, 4], 0, 1);
        piece(mid, T, [-0.25, 0.25, -0.375, 0.375, -0.125, 0.125], [16, 32], [8, 12, 4], 0, 1, 0.016);
        const H = quat(v, 1), neck = plus(mid, turn(T, 0, 0.375, 0)), hd = [-0.25, 0.25, 0, 0.5, -0.25, 0.25];
        piece(neck, H, hd, [0, 0], [8, 8, 8], 0, 1);
        piece(neck, H, hd, [32, 0], [8, 8, 8], 0, 1, 0.031);
        const limb = (o, U, J, j, top, end, jz, x0, x1, uv, uv2, w) => {
            const e = plus(o, turn(U, 0, -j, jz)), q = mul(U, J), cut = (top + j) / (top + end), a = [x0, x1, -j, top, -0.125, 0.125], b = [x0, x1, -(end - j), 0, -0.125 - jz, 0.125 - jz];
            piece(o, U, a, uv, [w, 12, 4], 0, cut); piece(e, q, b, uv, [w, 12, 4], cut, 1);
            piece(o, U, a, uv2, [w, 12, 4], 0, cut, 0.016); piece(e, q, b, uv2, [w, 12, 4], cut, 1, 0.016);
        };
        const w = S.slim ? 3 : 4, thin = S.slim ? 0.0625 : 0;
        limb(plus(mid, turn(T, 0.375, 0.3, 0)), quat(v, 4), quat(v, 5), 0.3, 0.075, 0.675, 0.125, -0.125, 0.125 - thin, [40, 16], [40, 32], w);
        limb(plus(mid, turn(T, -0.375, 0.3, 0)), quat(v, 2), quat(v, 3), 0.3, 0.075, 0.675, 0.125, -0.125 + thin, 0.125, [32, 48], [48, 48], w);
        limb(plus(root, turn(T, 0.125, 0, 0)), quat(v, 8), quat(v, 9), 0.4, 0, 0.775, -0.125, -0.125, 0.125, [0, 16], [0, 32], 4);
        limb(plus(root, turn(T, -0.125, 0, 0)), quat(v, 6), quat(v, 7), 0.4, 0, 0.775, -0.125, -0.125, 0.125, [16, 48], [0, 48], 4);
        if (look.cape) {
            const c = look.cape, o = plus(mid, turn(T, 0, 0.37, 0.13)), q = mul(T, spinX(-0.09 - (look.sway || 0))), s = c.size || 1, b = [-0.3 * s, 0.3 * s, -0.96 * s, 0, 0, 0.04];
            for (const n of NAMES) add(o, q, b, n, n === 'back' && c.img && c.img.width ? c.img : null, n === 'back' && c.img && c.img.width ? [0, 0, c.img.width, c.img.height] : c.base, false, 0.02);
        }
        if (look.hat) {
            const k = hatFit(look.hat, look.hat.size || 1);
            for (const x of look.hat.boxes) {
                const fit = p => { if (x.q) p = plus(x.at, turn(x.q, p[0], p[1], p[2])); return [p[0] * k[0], p[1] * k[1] + k[3], p[2] * k[2]]; };
                for (const n in x.r) { add(neck, H, x.b, n, look.hat.atlas, x.r[n], true, 0.01); Object.assign(out[out.length - 1], { fit, nq: x.q ? mul(H, x.q) : H }); }
            }
        }
        return out;
    }

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    // view: turned by yaw and looked at a little from above. `box` is the part to fit, [left, right, bottom, top] in blocks
    const FULL = [-0.72, 0.72, -0.86, 1.4];
    function draw(cv, look, yaw, box, opt) {
        const c = cv.getContext('2d'), W = cv.width, Hh = cv.height, up = opt && opt.up !== undefined ? opt.up : 0.2, cu = Math.cos(up), su = Math.sin(up);
        const a = Math.PI + yaw, ca = Math.cos(a), sa = Math.sin(a);
        const see = p => { const x = p[0] * ca + p[2] * sa, z = -p[0] * sa + p[2] * ca; return [x, -(p[1] * cu - z * su), z * cu + p[1] * su]; };
        const list = [];
        for (const f of sides(look)) {
            const b = f.b, at = s => { let p = [b[s[0]], b[2 + s[1]], b[4 + s[2]]]; if (f.fit) p = f.fit(p); return see(plus(f.o, turn(f.q, p[0], p[1], p[2]))); };
            const A = at(f.s[0]), B = at(f.s[1]), C = at(f.s[2]);
            if ((B[0] - A[0]) * (C[1] - A[1]) - (B[1] - A[1]) * (C[0] - A[0]) <= 1e-5) continue;   // facing away
            const n = turn(f.nq || f.q, f.s[3][0], f.s[3][1], f.s[3][2]), nx = n[0] * ca + n[2] * sa, nz = -n[0] * sa + n[2] * ca;
            f.z = (B[2] + C[2]) / 2 + f.lift; f.A = A; f.B = B; f.C = C;
            f.light = Math.max(0.42, Math.min(1, 0.74 + n[1] * 0.26 + nz * 0.2 - nx * 0.13));
            list.push(f);
        }
        list.sort((p, q) => p.z - q.z);
        const s = Math.min(W / (box[1] - box[0]), Hh / (box[3] - box[2])), ox = W / 2 - (box[0] + box[1]) / 2 * s, oy = Hh / 2 + (box[2] + box[3]) / 2 * s;
        c.setTransform(1, 0, 0, 1, 0, 0);
        if (!opt || !opt.keep) c.clearRect(0, 0, W, Hh);
        if (!opt || opt.shadow !== false) { c.fillStyle = 'rgba(0,0,0,.22)'; c.beginPath(); c.ellipse(ox, oy + 0.79 * s, 0.42 * s, 0.13 * s, 0, 0, 7); c.fill(); }
        for (const f of list) {
            const x = ox + f.A[0] * s, y = oy + f.A[1] * s, ux = (f.B[0] - f.A[0]) * s, uy = (f.B[1] - f.A[1]) * s, vx = (f.C[0] - f.A[0]) * s, vy = (f.C[1] - f.A[1]) * s;
            if (f.img) {
                const [sx, sy, sw, sh] = f.r, e = f.clear ? 0 : 0.03 * Math.max(1, sw / 12);   // solid sides overlap a hair so no gaps show
                c.setTransform(ux / sw, uy / sw, vx / sh, vy / sh, x, y);
                c.imageSmoothingEnabled = sw > Math.hypot(ux, uy) * 1.3; c.imageSmoothingQuality = 'medium';
                c.drawImage(f.clear ? shaded(f.img, Math.round(f.light * 9)) : f.img, sx + 0.01, sy + 0.01, sw - 0.02, sh - 0.02, -e, -e, sw + 2 * e, sh + 2 * e);
            } else { c.setTransform(ux, uy, vx, vy, x, y); c.fillStyle = f.r; c.fillRect(-0.01, -0.01, 1.02, 1.02); }
            if (!f.clear) { c.setTransform(ux, uy, vx, vy, x, y); c.fillStyle = `rgba(6,8,24,${(1 - f.light) * 0.95})`; c.fillRect(-0.01, -0.01, 1.02, 1.02); }
        }
        c.setTransform(1, 0, 0, 1, 0, 0);
        cv.shown = { list, s, ox, oy };
    }
    // which pixel of the skin is at this place of a drawing. `outer` looks at the outer layer, otherwise at the skin below it
    function hit(cv, img, mx, my, outer) {
        const d = cv.shown; if (!d) return null;
        const x = (mx - d.ox) / d.s, y = (my - d.oy) / d.s;
        for (let i = d.list.length - 1; i >= 0; i--) {
            const f = d.list[i]; if (f.img !== img || !!f.clear !== !!outer) continue;
            const ux = f.B[0] - f.A[0], uy = f.B[1] - f.A[1], vx = f.C[0] - f.A[0], vy = f.C[1] - f.A[1], n = ux * vy - uy * vx, px = x - f.A[0], py = y - f.A[1];
            const a = (px * vy - py * vx) / n, b = (ux * py - uy * px) / n;
            if (a >= 0 && a < 1 && b >= 0 && b < 1) return [Math.floor(f.r[0] + a * f.r[2]), Math.floor(f.r[1] + b * f.r[3])];
        }
        return null;
    }

    // a small canvas that draws itself once it scrolls into view, and moves while the mouse is over `host`
    //   opt: { w, h, box, yaw, look: t => look, moves: seconds a full move takes, 0 for a slow turn }
    // it lets go of its pixels again once it is far out of view, there can be hundreds of these
    let watcher = null;
    const seen = new WeakMap();
    function picture(host, opt) {
        const k = Math.max(1.5, Math.min(2, window.devicePixelRatio || 1)), cv = document.createElement('canvas');
        cv.width = cv.height = 1; cv.style.cssText = `width:${opt.w}px;height:${opt.h}px;display:block;object-fit:contain`;
        let on = false, near = false;
        const still = () => { if (!near) return; if (!cv.isConnected) { SKIN.wait.delete(still); return; } const l = opt.look(null); if (l) draw(cv, l, opt.yaw, opt.box || FULL, opt); };
        const show = yes => {
            if (yes === near) return; near = yes;
            if (yes) { cv.width = Math.round(opt.w * k); cv.height = Math.round(opt.h * k); SKIN.wait.add(still); still(); }
            else { cv.width = cv.height = 1; SKIN.wait.delete(still); }
        };
        if (!watcher) watcher = new IntersectionObserver(es => { for (const e of es) { const f = seen.get(e.target); if (f) f(e.isIntersecting); } }, { rootMargin: '250px' });
        seen.set(cv, show); watcher.observe(cv);
        host.addEventListener('mouseenter', () => {
            if (on || !near) return; on = true; const t0 = performance.now(); let last = 0;
            const go = now => {
                if (!on || !cv.isConnected) { on = false; return; }
                requestAnimationFrame(go);
                if (now - last < 30) return; last = now;
                const t = (performance.now() - t0) / 1000, l = opt.look(t);
                if (l) draw(cv, l, opt.spin ? opt.yaw + Math.sin(t * 1.6) * opt.spin : opt.yaw, opt.box || FULL, opt);
            };
            requestAnimationFrame(go);
        });
        host.addEventListener('mouseleave', () => { if (!on) return; on = false; still(); });
        cv.redraw = still;
        return cv;
    }

    // the big preview next to a list: drag it to turn it around.
    // With opt.paint(pixel, first) it gets told when you draw on the player, dragging next to them still turns
    function stage(opt) {
        const k = Math.min(2, window.devicePixelRatio || 1), cv = document.createElement('canvas');
        cv.width = opt.w * k; cv.height = opt.h * k; cv.style.cssText = `width:${opt.w}px;height:${opt.h}px;display:block;cursor:grab;touch-action:none`;
        const st = { cv, yaw: opt.yaw || 0, up: opt.up, look: opt.look, t0: performance.now() };
        let drag = null, last = 0, painting = false;
        const at = e => { const r = cv.getBoundingClientRect(); return opt.paint ? opt.find((e.clientX - r.left) / r.width * cv.width, (e.clientY - r.top) / r.height * cv.height) : null; };
        cv.addEventListener('pointerdown', e => {
            cv.setPointerCapture(e.pointerId); e.preventDefault();
            const p = e.button === 0 && at(e); if (p) { painting = true; opt.paint(p, true); return; }
            drag = [e.clientX, st.yaw, e.clientY, st.up]; cv.style.cursor = 'grabbing';
        });
        cv.addEventListener('pointermove', e => {
            if (painting) { const p = at(e); if (p) opt.paint(p, false); }
            else if (drag) { st.yaw = drag[1] - (e.clientX - drag[0]) / 70; if (opt.up !== undefined) st.up = Math.max(-0.7, Math.min(1.1, drag[3] + (e.clientY - drag[2]) / 90)); }
            else if (opt.paint) cv.style.cursor = at(e) ? 'crosshair' : 'grab';
        });
        const drop = () => { if (painting && opt.done) opt.done(); painting = false; drag = null; cv.style.cursor = 'grab'; };
        cv.addEventListener('pointerup', drop); cv.addEventListener('pointercancel', drop);
        if (opt.paint) cv.addEventListener('contextmenu', e => e.preventDefault());
        const go = now => {
            if (!cv.isConnected) return;
            requestAnimationFrame(go);
            if (now - last < 30 || document.hidden) return; last = now;
            const l = st.look((now - st.t0) / 1000); if (l) draw(cv, l, st.yaw, opt.box || FULL, st.up === undefined ? opt : { ...opt, up: st.up });
        };
        requestAnimationFrame(() => requestAnimationFrame(go));
        return st;
    }

    Y.figure = { hatFit, skinId, square, fresh: img => shades.delete(img), hit, useSkin, rect: skinRect, draw, picture, stage, skin: loadSkin, state: SKIN, FULL, HEAD: [-0.62, 0.62, 0.42, 1.86], STAND };
})();
