/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// Emotes. The animations come from Mesh2Motion (CC0) and the CMU motion capture library, see tools/make-emotes.js.
// online.js tells other YetiClient players which one you are doing.
(function () {
    'use strict';
    const Y = window.__YETI__;
    if (!Y || Y.__emotes || !Y.emoteData) return;
    Y.__emotes = true;
    const { esc, h, num } = Y;
    const D = Y.emoteData, LIST = D.list, FPS = D.fps, W = 43;
    const G = () => Y.game();
    const P = () => { const g = G(); return g && g.player; };
    const own = id => { const x = Y.own && Y.emoteMaker && Y.own.kind(id, 'emote'); return x ? x.emote = x.emote || Y.emoteMaker.make(x.art, id, x.name) : undefined; };
    const ownList = () => Y.own && Y.own.P.on ? Y.own.P.pics.filter(p => p.kind === 'emote' && p.st !== 'no').map(p => own('own-' + p.id)).filter(Boolean) : [];
    const byId = id => LIST.find(e => e.id === id) || (String(id).startsWith('own-') ? own(id) : undefined);
    const GROUPS = [['dance', 'Dances'], ['chat', 'Talking'], ['rest', 'Resting'], ['move', 'Moves'], ['walk', 'Walks'], ['own', 'Yours'], ['event', 'Events']];
    const MOVED = new Set(('breakdance power-moves helicopter handstand-kicks cossack hippo-ballet party-animal whirl conductor hero-pose teapot levitate-idle violin piano tai-chi power-burst ' +
        'flying-forward-super land-three-point two-hand-blast kata dual-wield-combo backflip-high rug-pull t-rex dragon ghost gorilla roadrunner flamingo').split(' '));
    for (const e of LIST) if (MOVED.has(e.id)) { e.id = 'ev-' + e.id; e.group = 'event'; }
    const oldFavs = Y.data('emoteFavs'); if (oldFavs && oldFavs.some(id => MOVED.has(id))) Y.data('emoteFavs', oldFavs.map(id => MOVED.has(id) ? 'ev-' + id : id));
    const mine = e => e.group === 'own' ? Y.own.owns(e.id) : e.group !== 'event' || !!(Y.hub && Y.hub.has(e.id));
    const DEFAULTS = ['greeting', 'dance-simple', 'dab', 'clapping', 'backflip', 'sit-ground-idle', 'moonwalk', 'salute'];

    let ready = null;
    function unpack() {
        if (ready) return ready;
        ready = (async () => {
            const bin = Uint8Array.from(atob(D.data), c => c.charCodeAt(0));
            const buf = new Uint8Array(await new Response(new Blob([bin]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());
            let at = 0;
            for (const e of LIST) {
                const len = e.n * W, v = new Float32Array(len);
                for (let c = 0; c < W; c++) for (let i = 0, a = 0; i < e.n; i++) {
                    const k = at + c * e.n + i;
                    a = (a + (buf[k] | buf[k + len] << 8)) & 0xffff;
                    v[i * W + c] = (a > 32767 ? a - 65536 : a) / 8192;
                }
                e.v = v; e.dur = (e.n - 1) / FPS;
                at += len * 2;
            }
            D.data = '';
        })().catch(e => { ready = null; Y.WARN('emotes', e); throw e; });
        return ready;
    }

    const tmp = new Float32Array(W);
    function mixFrames(e, a, b, f, out) {
        const v = e.v;
        for (let k = 0; k < W; k++) out[k] = v[a * W + k] + (v[b * W + k] - v[a * W + k]) * f;
        for (let q = 3; q < W; q += 4) { const l = Math.hypot(out[q], out[q + 1], out[q + 2], out[q + 3]) || 1; for (let k = 0; k < 4; k++) out[q + k] /= l; }
    }
    function sample(e, t, out) {
        const loop = e.stay || (e.loops || 1) > 1;
        if (loop) t %= e.dur; else t = Math.min(t, e.dur);
        const f = t * FPS, i = Math.min(e.n - 1, Math.floor(f));
        mixFrames(e, i, Math.min(e.n - 1, i + 1), f - i, out);
        const left = e.dur - t;
        if (loop && left < 0.2) {
            const w = 1 - left / 0.2;
            for (let q = 3; q < W; q += 4) { let d = 0; for (let k = 0; k < 4; k++) d += out[q + k] * e.v[q + k]; const s = d < 0 ? -1 : 1; let l = 0; for (let k = 0; k < 4; k++) { out[q + k] += (e.v[q + k] * s - out[q + k]) * w; l += out[q + k] * out[q + k]; } l = Math.sqrt(l) || 1; for (let k = 0; k < 4; k++) out[q + k] /= l; }
            for (let k = 0; k < 3; k++) out[k] += (e.v[k] - out[k]) * w;
        }
        return out;
    }
    const length = e => e.stay ? Infinity : e.dur * (e.loops || 1) + (e.hold || 0);

    const mul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
    const inv = q => [-q[0], -q[1], -q[2], q[3]];
    const turn = (q, x, y, z) => {
        const tx = 2 * (q[1] * z - q[2] * y), ty = 2 * (q[2] * x - q[0] * z), tz = 2 * (q[0] * y - q[1] * x);
        return [x + q[3] * tx + q[1] * tz - q[2] * ty, y + q[3] * ty + q[2] * tx - q[0] * tz, z + q[3] * tz + q[0] * ty - q[1] * tx];
    };
    const plus = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
    const quat = (v, b) => [v[3 + b * 4], v[4 + b * 4], v[5 + b * 4], v[6 + b * 4]];
    const arr = q => [q.x, q.y, q.z, q.w];

    const HIP = -0.8, TORSO = 0.35, SHOULDER = 0.3, NECK = 0.375;
    const E = { cur: null, last: null, start: 0, amt: 0, cam: false, model: null, input: null, cape: null, pos: null };
    const OTHERS = new Map();
    function place(bone, pos, q, r) {
        if (!bone) return;
        const p = bone.position;
        if (pos) { p.x += (pos[0] - p.x) * r; p.y += (pos[1] - p.y) * r; p.z += (pos[2] - p.z) * r; }
        if (!q) return;
        const c = bone.quaternion, s = c.x * q[0] + c.y * q[1] + c.z * q[2] + c.w * q[3] < 0 ? -r : r;
        const x = c.x * (1 - r) + q[0] * s, y = c.y * (1 - r) + q[1] * s, z = c.z * (1 - r) + q[2] * s, w = c.w * (1 - r) + q[3] * s, l = Math.hypot(x, y, z, w) || 1;
        c.set(x / l, y / l, z / l, w / l);
    }
    function unwind(m, s) {
        for (const b of [m.leftElbowJoint, m.rightElbowJoint, m.leftKneeJoint, m.rightKneeJoint, m.leftHip, m.rightHip, m.headPivot]) if (b) { b.rotation.y = 0; b.rotation.z = 0; }
        for (const b of [m.leftShoulder, m.rightShoulder, m.torso]) if (b) b.rotation.y = 0;
        const c = s.cape;
        if (c && c.mesh === m.capeMesh) { c.mesh.position.x = c.x; c.mesh.position.z = c.z; c.mesh.rotation.y = 0; c.mesh.rotation.z = 0; }
    }
    function pose(m, v, r, s) {
        unwind(m, s);
        const T = quat(v, 0), root = [v[0], HIP + v[1], v[2]], mid = plus(root, turn(T, 0, TORSO, 0));
        const arm = Math.abs(m.rightShoulder.position.x) || 0.375, armL = Math.abs(m.leftShoulder.position.x) || 0.375;
        const cape = m.capeMesh;
        if (cape && cape.parent === m.body) {
            if (!s.cape || s.cape.mesh !== cape) s.cape = { mesh: cape, x: cape.position.x, z: cape.position.z };
            const p = cape.position, a = cape.rotation.x / 2;
            place(cape, plus(mid, turn(T, p.x, p.y - HIP - TORSO, p.z)), mul(T, [Math.sin(a), 0, 0, Math.cos(a)]), r);
        }
        place(m.torso, mid, T, r);
        place(m.leftShoulder, plus(mid, turn(T, -armL, SHOULDER, 0)), quat(v, 2), r); place(m.leftElbowJoint, null, quat(v, 3), r);
        place(m.rightShoulder, plus(mid, turn(T, arm, SHOULDER, 0)), quat(v, 4), r); place(m.rightElbowJoint, null, quat(v, 5), r);
        place(m.leftHip, plus(root, turn(T, -0.125, 0, 0)), quat(v, 6), r); place(m.leftKneeJoint, null, quat(v, 7), r);
        place(m.rightHip, plus(root, turn(T, 0.125, 0, 0)), quat(v, 8), r); place(m.rightKneeJoint, null, quat(v, 9), r);
        const B = arr(m.body.quaternion), n = plus(mid, turn(T, 0, NECK, 0));
        place(m.neck, turn(B, n[0], n[1], n[2]), null, r);
        place(m.headPivot, null, mul(inv(arr(m.neck.quaternion)), mul(B, quat(v, 1))), r);
    }

    const myModel = () => { try { const g = G(), me = g.world.entities.get(g.player.id); return me && me.mesh && me.mesh.body ? me.mesh : null; } catch (e) { return null; } };
    function hook(m) {
        if (!m || m.__ytPose || typeof m.applyEmote !== 'function') return;
        const o = m.applyEmote;
        m.applyEmote = function () {
            o.apply(this, arguments);
            const s = this === E.model ? E : OTHERS.get(this);
            if (s) { try { step(this, s); } catch (e) { s.cur = null; s.amt = 0; } }
        };
        m.__ytPose = true;
    }
    function step(m, s) {
        const e = s.cur || s.last; if (!e || (!s.cur && !s.amt)) return;
        const t = Math.max(0, (Date.now() - s.start) / 1000);
        if (s.cur && t >= length(s.cur)) { if (s === E) stop(); else over(s); }
        const dt = Math.min(0.1, num(G().delta, 0.016));
        s.amt += ((s.cur ? 1 : 0) - s.amt) * Math.min(1, dt * 10);
        if (!s.cur) { if (s.amt < 0.02) { s.amt = 0; unwind(m, s); if (Y.emoteProps) Y.emoteProps.drop(m); s.cape = null; if (s !== E) OTHERS.delete(m); return; } } else s.t = t;
        const at = e.stay ? s.t : Math.min(s.t, e.dur * (e.loops || 1) - 0.001);
        pose(m, sample(e, at, tmp), s.amt, s);
        if (Y.emoteProps) Y.emoteProps.show(m, e, at, tmp, s.amt, mod.o);
    }
    function over(s) { s.cur = null; if (s.look && s.look.at === s.start) s.look.e = ''; }
    function others() {
        const list = mod._on && Y.online && Y.online.shows('emotes') ? Y.online.around() : [];
        const here = new Set();
        for (const [m, p] of list) {
            here.add(m);
            const s = OTHERS.get(m), e = p.e && byId(p.e);
            if (!e) { if (s && s.cur) s.cur = null; continue; }
            if (s && s.start === p.at) continue;
            if (Date.now() - p.at >= length(e) * 1000) { p.e = ''; continue; }
            if (!e.v) { unpack().then(others, () => {}); return; }
            hook(m);
            const at = m.entity && m.entity.pos;
            OTHERS.set(m, { cur: e, last: e, start: p.at, t: 0, amt: s ? Math.max(s.amt, 0.03) : 0.03, cape: s ? s.cape : null, x: at ? at.x : 0, z: at ? at.z : 0, look: p });
        }
        for (const [m, s] of OTHERS) {
            const at = m.entity && m.entity.pos;
            if (!here.has(m)) { s.cur = null; if (!Y.inWorld() || !m.parent) { OTHERS.delete(m); if (Y.emoteProps) Y.emoteProps.drop(m); } }
            else if (s.cur && at && Math.hypot(at.x - s.x, at.z - s.z) > 1.5) over(s);
        }
    }
    Y.on('others-emote', others); Y.on('others', others); Y.on('tick', others);
    Y.on('own-art', x => { if (x.kind === 'emote') others(); });
    Y.on('leave', () => OTHERS.clear());
    async function play(id) {
        const e = byId(id), p = P(), m = myModel();
        if (!e || !p || !m) return false;
        if (!mine(e)) { Y.toast('You get this one from an event, see Yeti News'); return false; }
        try { if (p.getHealth() <= 0) return false; } catch (er) {}
        await unpack();
        hook(m);
        E.model = m; E.cur = E.last = e; E.start = Date.now(); E.t = 0; E.amt = Math.max(E.amt, 0.03);
        E.pos = p.pos ? { x: p.pos.x, z: p.pos.z } : null;
        if (Y.online) Y.online.emote(e.id);
        if (mod.o.camera && num(p.perspective, 0) === 0) { try { p.perspective = 2; p.toggleCameraPerspective(); E.cam = true; } catch (er) {} }
        return true;
    }
    function stop() {
        const p = P(), was = E.cur;
        E.cur = null;
        if (was && Y.online && !(Date.now() - E.start >= length(was) * 1000)) Y.online.emote('');
        if (E.cam) { E.cam = false; try { if (p && p.perspective === 2) { p.perspective = 0; p.toggleCameraPerspective(); } } catch (e) {} }
    }
    (async () => { try { const ns = await Y.importModule(await Y.indexReady()); for (const v of Y.exportsOf(ns)) if (v && typeof v === 'object' && 'jump' in v && 'sneak' in v && 'up' in v && 'left' in v) { E.input = v; break; } } catch (e) {} })();
    Y.on('frame', () => {
        if (!E.cur) return;
        const p = P(), i = E.input;
        let end = !p || !Y.inWorld() || (i && (i.up || i.down || i.left || i.right || i.jump));
        if (!end && E.pos && p.pos) end = Math.hypot(p.pos.x - E.pos.x, p.pos.z - E.pos.z) > 0.6;
        if (!end) { try { end = p.getHealth() <= 0; } catch (e) {} }
        if (end) stop();
    });
    Y.on('tick', () => { const m = myModel(); if (m) { hook(m); if (E.model && E.model !== m) { E.model = null; E.cur = null; E.amt = 0; } } });
    Y.on('join', () => setTimeout(() => { if (mod._on) unpack().catch(() => {}); }, 4057));

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    function still(e) {
        if (e.pic !== undefined) return e.pic;
        let best = -1;
        for (let i = 0; i < e.n; i += 2) {
            let s = 0; for (const b of [0, 2, 3, 4, 5, 6, 8]) s += (1 - Math.abs(e.v[i * W + 6 + b * 4])) * (b < 2 ? 1.5 : 1);
            s -= Math.max(0, e.v[i * W + 1]) * 0.4;
            if (s > best) { best = s; e.pic = i / FPS; }
        }
        return e.pic;
    }
    function room(e) {
        if (e.box) return e.box;
        let x = 0.62, lo = -0.86, hi = 1.3;
        for (let i = 0; i < e.n; i += 3) {
            const o = i * W, T = [e.v[o + 3], e.v[o + 4], e.v[o + 5], e.v[o + 6]], top = turn(T, 0, 1.15, 0), leg = turn(T, 0, -0.8, 0), y = e.v[o + 1];
            const side = Math.abs(e.v[o]) + Math.max(Math.abs(top[0]), Math.abs(top[2])) * 0.8;
            x = Math.max(x, Math.min(1.15, side + 0.32)); hi = Math.max(hi, Math.min(2.6, y + Math.max(top[1], leg[1]) + 0.2)); lo = Math.min(lo, Math.max(-1.1, y + Math.min(leg[1] * 0.9, top[1]) - 0.1));
        }
        const things = Y.propData && Y.propData.use[e.id];
        if (things && things.some(t => /@(far|desk|seat|two)$/.test(t))) { x = Math.max(x, 1.05); lo = Math.min(lo, -0.98); }
        return e.box = [-x, x, lo, hi];
    }
    const vbuf = new Float32Array(W);
    function picture(e, w, hh, host) {
        const wear = Y.cosmetics ? Y.cosmetics.outfit : () => ({});
        const cv = Y.figure.picture(host, { w, h: hh, yaw: Y.emoteProps && mod.o.props && Y.emoteProps.fromBehind(e) ? 2.5 : 0.5, get box() { return e.v ? room(e) : null; }, look(t) {
            if (!e.v) { unpack().then(() => cv.redraw(), () => {}); return null; }
            const o = wear(), at = t === null ? still(e) : t % (e.dur + (e.loops || e.stay ? 0 : 0.6)); o.v = sample(e, at, vbuf); o.sway = 0.05;
            if (Y.emoteProps && mod.o.props) o.props = Y.emoteProps.scene(e, at, o.v);
            return o;
        } });
        return cv;
    }

    const CSS = `
/* YetiClient, (c) 2026 Venin. All rights reserved. */
.yt-wheel{position:fixed;inset:0;pointer-events:auto;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.3)}
.yt-wheel .yt-ring{position:relative;width:480px;height:440px}
.yt-wheel .yt-wc{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);width:170px;text-align:center;font-size:17px}
.yt-wheel .yt-wc small{display:block;font-size:11.5px;line-height:1.45;opacity:.7;margin-top:5px}
.yt-wheel .yt-ring button{all:unset;box-sizing:border-box;position:absolute;width:104px;height:98px;margin:-49px 0 0 -52px;display:flex;flex-direction:column;align-items:center;justify-content:flex-end;padding-bottom:7px;background:rgba(15,16,26,.78);border:3px solid rgba(255,255,255,.28);cursor:pointer;font-size:11.5px;letter-spacing:.6px;text-align:center;color:#fff}
.yt-wheel .yt-ring button:hover{background:rgba(40,52,74,.92);border-color:rgba(255,255,255,.7)}
.yt-wheel .yt-ring button i{font-style:normal;position:absolute;top:4px;left:6px;font-size:11px;opacity:.55}
.yt-emotes{display:grid;grid-template-columns:repeat(auto-fill,minmax(116px,1fr));gap:6.8px}
.yt-wheel canvas{background:rgba(196,212,240,.13)}
.yt-emote canvas{width:100%!important;object-fit:contain;background:rgba(196,212,240,.13);margin-bottom:6px}
.yt-emote{position:relative;display:flex;flex-direction:column;align-items:center;padding:0 0 7px;background:rgba(255,255,255,.06);border:2px solid rgba(255,255,255,.13);cursor:pointer;font-size:12.4px;letter-spacing:.6px;text-align:center}
.yt-emote:hover{background:rgba(255,255,255,.15);border-color:rgba(255,255,255,.45)}
.yt-emote .yt-rarity{margin-top:5px}
.yt-emote button{all:unset;position:absolute;top:2px;right:2px;padding:4px;cursor:pointer;opacity:.35;display:flex}
.yt-emote button:hover{opacity:.8}
.yt-emote button.on{opacity:1}
.yt-emote.locked{opacity:.5}`;
    const css = () => { if (!document.getElementById('yt-emote-css')) { const st = document.createElement('style'); st.id = 'yt-emote-css'; st.textContent = CSS; document.head.appendChild(st); } };
    const favs = () => (Y.data('emoteFavs') || DEFAULTS).filter(id => byId(id) && mine(byId(id))).slice(0, 8);
    let wheel = null, relock = null, onKey = null;
    function closeWheel(lock) {
        if (!wheel) return;
        wheel.remove(); wheel = null;
        window.removeEventListener('keydown', onKey, true);
        if (lock && relock && relock.isConnected) { try { const r = relock.requestPointerLock(); if (r && r.catch) r.catch(() => {}); } catch (e) {} }
    }
    function openWheel() {
        if (wheel) { closeWheel(true); return; }
        if (!Y.inWorld()) return;
        css();
        const pages = [{ name: 'Favorites', list: favs().map(byId) }];
        for (const [g, name] of GROUPS) { const all = [...LIST, ...ownList()].filter(e => e.group === g && mine(e)), n = Math.ceil(all.length / 8); for (let i = 0; i < n; i++) pages.push({ name, part: n > 1 ? `${i + 1} of ${n}` : '', list: all.slice(i * 8, i * 8 + 8) }); }
        if (!pages[0].list.length) pages.shift();
        relock = document.pointerLockElement;
        if (relock) { try { document.exitPointerLock(); } catch (e) {} }
        wheel = h('<div class="yt-wheel"><div class="yt-ring"></div></div>');
        const ring = wheel.firstChild;
        let page = 0;
        const pick = e => { closeWheel(true); play(e.id); };
        const show = () => {
            ring.innerHTML = '';
            const { name, part, list } = pages[page];
            const mid = h(`<div class="yt-wc">${esc(name)}<small>${part ? part + '<br>' : ''}Scroll for more</small></div>`); ring.appendChild(mid);
            list.forEach((e, i) => {
                const a = -Math.PI / 2 + i * 2 * Math.PI / Math.max(5, list.length);
                const b = h(`<button type="button"><i>${i + 1}</i><span>${esc(e.name)}</span></button>`);
                b.style.left = 240 + Math.cos(a) * 186 + 'px'; b.style.top = 220 + Math.sin(a) * 170 + 'px';
                b.insertBefore(picture(e, 78, 68, b), b.lastChild);
                b.onclick = ev => { ev.preventDefault(); pick(e); };
                ring.appendChild(b);
            });
        };
        let wait = 0;
        wheel.addEventListener('wheel', ev => { ev.preventDefault(); ev.stopPropagation(); if (Date.now() - wait < 120) return; wait = Date.now(); page = (page + (ev.deltaY > 0 ? 1 : -1) + pages.length) % pages.length; show(); }, { passive: false });
        wheel.addEventListener('mousedown', ev => { ev.stopPropagation(); if (ev.target === wheel) closeWheel(true); });
        onKey = ev => {
            const n = /^Digit([1-8])$/.exec(ev.code), list = pages[page].list;
            if (n && list[+n[1] - 1]) { ev.preventDefault(); ev.stopImmediatePropagation(); pick(list[+n[1] - 1]); }
            else if (ev.code === 'Escape' || Y.keyId(ev) === Y.keys.get(mod, 'wheel')) { ev.preventDefault(); ev.stopImmediatePropagation(); closeWheel(ev.code !== 'Escape'); }
        };
        window.addEventListener('keydown', onKey, true);
        show();
        (document.getElementById('yeti-root') || document.body).appendChild(wheel);
    }

    let tab = 'all', find = '', rare = '';
    const level = e => Y.rarity.of('emote', e.id, e.group);
    function render(el, ui) {
        css();
        const bar = h('<div class="yt-bar"><div class="yt-tabs"></div><input class="yt-in" type="text" placeholder="Search"></div>'), box = h('<div class="yt-emotes"></div>'), won = h('<div style="margin-bottom:10px"></div>'), row = Y.hub && Y.hub.claimRow(ui);
        if (row) won.appendChild(row);
        const inp = bar.querySelector('input'); inp.value = find;
        const fill = () => {
            box.innerHTML = '';
            won.style.display = tab === 'event' ? '' : 'none';
            const fav = favs(), q = find.trim().toLowerCase();
            const list = [...ownList(), ...LIST].filter(e => (tab === 'all' ? rare || mine(e) : (tab === 'fav' ? fav.includes(e.id) : e.group === tab)) && (!rare || level(e).id === rare) && (!q || e.name.toLowerCase().includes(q)));
            for (const e of list) {
                const c = h(`<div class="yt-emote"><span>${esc(e.name)}</span>${Y.rarity.tag(level(e))}<button type="button" class="${fav.includes(e.id) ? 'on' : ''}" title="Put on the wheel">${Y.icon('star', '#ffd24a', 13)}</button></div>`);
                c.insertBefore(picture(e, 100, 104, c), c.firstChild);
                if (!mine(e)) { c.classList.add('locked'); c.querySelector('button').style.display = 'none'; }
                c.onclick = ev => {
                    if (ev.target.closest('button')) return;
                    if (!mine(e)) { Y.toast('You get this one from an event, see Yeti News'); return; }
                    if (!Y.inWorld()) { Y.toast('Join a world to play it'); return; }
                    Y.menu.close(); setTimeout(() => play(e.id), 120);
                };
                c.querySelector('button').onclick = ev => {
                    ev.stopPropagation();
                    let f = favs();
                    if (f.includes(e.id)) f = f.filter(x => x !== e.id);
                    else if (f.length >= 8) { Y.toast('The wheel is full, take one off first'); return; }
                    else f.push(e.id);
                    Y.data('emoteFavs', f);
                    ev.currentTarget.classList.toggle('on', f.includes(e.id));
                    if (tab === 'fav') fill();
                };
                box.appendChild(c);
            }
            if (tab === 'own') box.appendChild(ui.buttonsRow('', '', [{ label: 'Make one', kind: 'go', onClick: () => Y.menu.open('emotemaker') }]));
            else if (!list.length) box.appendChild(h('<div class="yt-empty">Nothing here</div>'));
        };
        for (const [k, l] of [['all', 'All'], ['fav', 'Wheel'], ...GROUPS]) {
            const b = h(`<button type="button" class="${tab === k ? 'on' : ''}">${l}</button>`);
            b.onclick = () => { tab = k; for (const x of b.parentElement.children) x.classList.toggle('on', x === b); fill(); };
            bar.firstChild.appendChild(b);
        }
        inp.oninput = () => { find = inp.value; fill(); };
        bar.appendChild(Y.rarity.pick(inp, rare, l => { rare = l; fill(); }));
        el.appendChild(bar);
        const s = ui.section('');
        ui.optionRows(mod, s.rows);
        s.style.marginBottom = '10px';
        el.append(won, box);
        s.style.marginTop = '17px'; el.appendChild(s);
        el.appendChild(h('<div class="yt-foot">Animations by Mesh2Motion and recorded by the Carnegie Mellon motion capture lab, mocap.cs.cmu.edu.' + (Y.online && Y.online.shows('share') ? ' Other YetiClient players see them.' : ' Only you see them, Yeti Online is off.') + '</div>'));
        fill();
    }

    const mod = Y.define({
        id: 'emotes', name: 'Emotes', icon: 'smile', cat: 'visual', defaultOn: true, page: 'emotes',
        desc: `${LIST.length} emotes, a few of them are event prizes. Walking stops them.`,
        options: [{ id: 'camera', label: 'Turn the camera around', type: 'bool', def: true },
            { id: 'props', label: 'Things in your hands', desc: 'A guitar, a pickaxe, a chair to sit on.', type: 'bool', def: true }, { id: 'fx', label: 'Particles', type: 'bool', def: true }],
        keys: { wheel: { label: 'Emote wheel', def: 'O', down: () => openWheel() } },
        disable() { closeWheel(false); stop(); }
    });
    Y.menu.addPage({ id: 'emotes', label: 'Emotes', icon: 'smile', color: '#ffd24a', order: 45, render });
    Y.cmd.add('emote', a => {
        const flat = s => s.toLowerCase().replace(/[^a-z0-9]/g, ''), n = flat(a.join(''));
        const e = n && (LIST.find(x => flat(x.name) === n || flat(x.id) === n) || LIST.find(x => flat(x.name).includes(n)));
        if (e) play(e.id); else Y.chat.local('Emotes: ' + LIST.filter(mine).map(x => x.name).join(', '));
    }, 'emote <name> - play an emote');
    Y.emotes = { play, stop, list: LIST, state: E, unpack, wheel: openWheel, others: OTHERS };
})();
