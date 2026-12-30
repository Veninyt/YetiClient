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
    if (!Y || Y.emoteProps || !Y.propData || !Y.hatData) return;
    const { make, use, small, behind } = Y.propData, FPS = Y.emoteData.fps, W = 43, GROUND = -0.775, HIP = -0.8;

    const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
    const turn = (q, x, y, z) => {
        const tx = 2 * (q[1] * z - q[2] * y), ty = 2 * (q[2] * x - q[0] * z), tz = 2 * (q[0] * y - q[1] * x);
        return [x + q[3] * tx + q[1] * tz - q[2] * ty, y + q[3] * ty + q[2] * tx - q[0] * tz, z + q[3] * tz + q[0] * ty - q[1] * tx];
    };
    const plus = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], minus = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], times = (a, s) => a.map(v => v * s);
    const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], unit = a => times(a, 1 / (Math.hypot(...a) || 1));
    const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
    const quat = (v, b) => [v[3 + b * 4], v[4 + b * 4], v[5 + b * 4], v[6 + b * 4]];
    const NONE = [0, 0, 0, 1];
    function axes(x, y, z) {
        const t = x[0] + y[1] + z[2]; let s;
        if (t > 0) { s = Math.sqrt(t + 1) * 2; return [(y[2] - z[1]) / s, (z[0] - x[2]) / s, (x[1] - y[0]) / s, s / 4]; }
        if (x[0] > y[1] && x[0] > z[2]) { s = Math.sqrt(1 + x[0] - y[1] - z[2]) * 2; return [s / 4, (y[0] + x[1]) / s, (z[0] + x[2]) / s, (y[2] - z[1]) / s]; }
        if (y[1] > z[2]) { s = Math.sqrt(1 + y[1] - x[0] - z[2]) * 2; return [(y[0] + x[1]) / s, s / 4, (z[1] + y[2]) / s, (z[0] - x[2]) / s]; }
        s = Math.sqrt(1 + z[2] - x[0] - y[1]) * 2; return [(z[0] + x[2]) / s, (z[1] + y[2]) / s, s / 4, (x[1] - y[0]) / s];
    }

    function body(v) {
        const T = quat(v, 0), root = [v[0], v[1], v[2]], mid = plus(root, turn(T, 0, 0.35, 0)), H = quat(v, 1), neck = plus(mid, turn(T, 0, 0.375, 0));
        const hand = (x, U, J) => { const u = quat(v, U), q = mul(u, quat(v, J)); return { q, o: plus(plus(plus(mid, turn(T, x, 0.3, 0)), turn(u, 0, -0.3, 0.125)), turn(q, 0, -0.33, -0.125)) }; };
        return { T, root, mid, H, neck, r: hand(0.375, 4, 5), l: hand(-0.375, 2, 3) };
    }
    const frame = (e, i) => e.v.subarray(i * W, i * W + W);
    const tip = h => plus(h.o, turn(h.q, 0, 0, -0.7));

    function places(e) {
        if (e.places) return e.places;
        let hands = [0, 0, 0], root = [0, 0, 0], far = null, low = null, hit = 0, hitY = 9, fast = 0, letGo = 0, was = null, n = 0;
        for (let i = 0; i < e.n; i++) {
            const b = body(frame(e, i)); n++;
            hands = plus(hands, times(plus(b.r.o, b.l.o), 0.5)); root = plus(root, b.root);
            for (const h of [b.r, b.l]) if (!far || h.o[2] < far[2]) far = h.o;
            const t = tip(b.r); if (!low || t[1] < low[1]) low = t;
            const y = Math.min(b.root[1], b.r.o[1], b.l.o[1]); if (y < hitY - 0.03) { hitY = y; hit = i / FPS; }
            if (was) { const s = Math.hypot(...minus(b.r.o, was)); if (s > fast && i < e.n * 0.9) { fast = s; letGo = i / FPS; } }
            was = b.r.o;
        }
        hands = times(hands, 1 / n); root = times(root, 1 / n);
        const first = body(frame(e, 0)), head = plus(first.neck, turn(first.H, 0, 0.25, 0));
        return e.places = {
            hit, letGo, seat: root, desk: [root[0], hands[1] - 0.02, hands[2] - 0.05], far: [root[0], far[1], Math.min(far[2], root[2] - 0.3) - 0.12], low: [low[0], Math.max(GROUND, low[1]), low[2]],
            feet: [root[0], GROUND, root[2]], head: [head[0], GROUND, head[2]], back: [root[0], GROUND + 0.2, root[2] + 0.6]
        };
    }

    const grown = (B, k, down) => ({ box: (a, b, c, d, e, f, paint, o) => B.box(a * k, b * k - down, c * k, d * k, e * k - down, f * k, paint, o) });
    const fromBehind = e => (use[e.id] || []).some(x => typeof x === 'string' && behind.some(b => x.startsWith(b)));
    const built = new Map();
    function look(what, h, left) {
        const id = [what, Math.round(h), left ? 'l' : ''].join('|');
        if (!built.has(id)) built.set(id, Y.hatData.build({ id, make: B => make[what](small[what] ? grown(B, ...small[what]) : B, { h: Math.round(h), left }) }));
        return built.get(id);
    }
    function across(b, o) {
        const x = unit(minus(b.r.o, b.l.o)), back = turn(b.T, 0, 0, 1), z = unit(minus(back, times(x, dot(back, x))));
        return { o, q: axes(x, cross(z, x), z) };
    }
    function spot(b, p, where) {
        const half = times(plus(b.r.o, b.l.o), 0.5);
        switch (where) {
            case 'r': return b.r; case 'l': return b.l;
            case 'two': return across(b, half);
            case 'strum': return across(b, plus(b.r.o, turn(b.T, 0, 0, 0.02)));
            case 'grab': return { o: half, q: NONE };
            case 'chin': { const z = unit(minus(b.l.o, plus(b.neck, turn(b.H, 0, 0.02, -0.2)))), x = unit(cross([0, 1, 0], z)); return { o: b.l.o, q: axes(x, cross(z, x), z) }; }
            default: return { o: p[where] || p.feet, q: NONE };
        }
    }
    const loopTime = (e, t) => e.stay || (e.loops || 1) > 1 ? t % e.dur : Math.min(t, e.dur + 5);
    function scene(e, t, v) {
        const list = use[e.id]; if (!list || !e.v || typeof list.find(x => typeof x === 'string') !== 'string') return null;
        const p = places(e), b = body(v), out = [], thrown = list.includes('throw'); t = loopTime(e, t);
        for (const s of list) {
            if (typeof s !== 'string' || s === 'throw') continue;
            const [what, where] = s.split('@'); let at = spot(b, p, where);
            if (thrown && where === 'r' && t > p.letGo) {
                const i = Math.max(1, Math.round(p.letGo * FPS)), a = body(frame(e, i)).r, c = body(frame(e, i - 1)).r, dt = t - p.letGo, g = what === 'frisbee' ? 1.5 : 9;
                const o = a.o.map((x, k) => x + Math.max(-9, Math.min(9, (x - c.o[k]) * FPS)) * dt); o[1] -= g * dt * dt / 2;
                if (dt > 1.4 || o[1] < GROUND) continue;
                at = { o, q: a.q };
            }
            out.push({ id: s, look: look(what, (at.o[1] - GROUND) * 16, where === 'l'), o: at.o, q: at.q });
        }
        return out;
    }

    const ON = new Map();
    function drop(m) {
        const s = ON.get(m); if (!s) return;
        ON.delete(m);
        for (const x of s.meshes.values()) { x.removeFromParent(); x.geometry.dispose(); x.material.map.dispose(); x.material.dispose(); }
        for (const h of s.hid) h.visible = true;
    }
    function show(m, e, t, v, amt, o) {
        let s = ON.get(m);
        if (s && s.id !== e.id) { drop(m); s = null; }
        if (!s) ON.set(m, s = { id: e.id, meshes: new Map(), next: new Map(), hid: [], last: 0 });
        const list = o.props && scene(e, t, v) || [], here = new Set();
        for (const x of list) {
            let mesh = s.meshes.get(x.id);
            if (!mesh) { mesh = Y.cosmetics.solid(x.look, m); if (!mesh) return; s.meshes.set(x.id, mesh); m.body.add(mesh); }
            here.add(x.id);
            mesh.position.set(x.o[0], x.o[1] + HIP, x.o[2]); mesh.quaternion.set(x.q[0], x.q[1], x.q[2], x.q[3]); mesh.scale.setScalar(Math.max(0.01, amt));
        }
        for (const [id, mesh] of s.meshes) mesh.visible = here.has(id);
        if (s.meshes.size && !s.hid.length) for (const h of [m.rightHand, m.leftHand]) if (h && h.visible) { h.visible = false; s.hid.push(h); }
        if (o.fx && amt > 0.5) sparks(m, s, e, t, v);
        s.last = t;
    }

    const FX = { note: 23, heart: 34, flame: 26, crit: 9, magic: 10, smoke: 11, cloud: 29, splash: 5, happy: 21, angry: 20, snow: 32, spark: 3, witch: 17, enchant: 25, boom: 1, dust: 0, crumb: 0, tear: 18 };
    const some = n => (Math.random() - 0.5) * n;
    function puff(m, name, at, go) {
        const g = Y.game(), er = g.gameScene.effectRenderer, id = FX[name], kind = er.particleTypes.get(id); if (!kind) return;
        if (typeof er.canSpawnParticle === 'function' && !er.canSpawnParticle()) return;
        const p = m.body.position.clone().set(at[0], at[1] + HIP, at[2]), d = p.clone().add({ x: go[0], y: go[1], z: go[2] });
        m.body.localToWorld(p); m.body.localToWorld(d); d.sub(p);
        const fx = kind.getEntityFX(id, g.world, p.x, p.y, p.z, name === 'note' ? Math.random() : d.x, d.y, d.z);
        if (fx) er.addEffect(fx);
    }
    function sparks(m, s, e, t, v) {
        const list = (use[e.id] || []).filter(x => Array.isArray(x)); if (!list.length || !m.visible) return;
        const b = body(v), p = places(e), lt = loopTime(e, t), before = loopTime(e, s.last);
        list.forEach(([name, where, every, count], i) => {
            let n = 0;
            if (every === 'hit') { if (before < p.hit && lt >= p.hit) n = count; }
            else if (Date.now() >= (s.next.get(i) || 0)) { n = 1; s.next.set(i, Date.now() + every * 1000 * (0.7 + Math.random() * 0.6)); }
            for (; n > 0; n--) {
                let at, go = [some(0.04), 0.02, some(0.04)];
                if (where === 'r' || where === 'l') at = b[where].o;
                else if (where === 'tip') at = tip(b.r);
                else if (where === 'chest') at = b.mid;
                else if (where === 'head') at = plus(b.neck, turn(b.H, some(0.4), name === 'tear' || name === 'crumb' || name === 'splash' ? 0.2 : 0.65, -0.28));
                else if (where === 'breath') { at = plus(b.neck, turn(b.H, 0, 0.15, -0.35)); go = turn(b.H, some(0.05), some(0.04), -0.22); }
                else if (where === 'aura') { const a = Math.random() * 7; at = plus(b.root, [Math.cos(a) * 0.6, Math.random() * 1.5 - 0.7, Math.sin(a) * 0.6]); go = [0, 0.04, 0]; }
                else at = p[where] || p.feet;
                if (every === 'hit') { const a = Math.random() * 7; go = [Math.cos(a) * 0.16, 0.03, Math.sin(a) * 0.16]; at = plus(at, [0, 0.08, 0]); }
                puff(m, name, plus(at, [some(0.12), some(0.12), some(0.12)]), go);
            }
        });
    }
    Y.on('leave', () => { for (const m of [...ON.keys()]) drop(m); });
    Y.emoteProps = { fromBehind, scene, show, drop, places, on: ON };
})();
