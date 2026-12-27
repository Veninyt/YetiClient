/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// node tools/fetch-mocap.js <folder to keep them in> [clip clip ...]
// Gets motion capture clips from the CMU Graphics Lab database (mocap.cs.cmu.edu, free for any use) in Bruce Hahne's
// BVH version (github.com/una-dinosauria/cmu-mocap) and keeps only what the emotes need: 17 joints, 20 times a second.
'use strict';
const fs = require('fs'), path = require('path');
const OUT = process.argv[2], FPS = 20, UNIT = 0.056444;   // their unit in metres
const WANT = () => process.argv.length > 3 ? process.argv.slice(3) : require('./mocap-list.js').map(x => x[0]);
const NAMES = { Hips: 'pelvis', Spine: 'spine_02', Neck: 'neck_01', Head: 'head', LeftArm: 'upperarm_l', LeftForeArm: 'lowerarm_l', LeftHand: 'hand_l', RightArm: 'upperarm_r', RightForeArm: 'lowerarm_r', RightHand: 'hand_r',
    LeftUpLeg: 'thigh_l', LeftLeg: 'calf_l', LeftFoot: 'foot_l', LeftToeBase: 'ball_l', RightUpLeg: 'thigh_r', RightLeg: 'calf_r', RightFoot: 'foot_r', RightToeBase: 'ball_r' };
const KEYS = Object.values(NAMES);
const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qrot = (q, v) => { const [x, y, z, w] = q, tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]); return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx]; };
const AX = { X: 0, Y: 1, Z: 2 };

function parse(text) {
    const cut = text.indexOf('MOTION'), tk = text.slice(0, cut).split(/\s+/).filter(Boolean), J = [], stack = [];
    let ch = 0;
    for (let i = 0; i < tk.length; i++) {
        if (tk[i] === 'ROOT' || tk[i] === 'JOINT') J.push({ name: tk[++i], up: stack.length ? stack[stack.length - 1] : -1, off: [0, 0, 0], ch: [] });
        else if (tk[i] === 'End') { let d = 0; do { i++; if (tk[i] === '{') d++; if (tk[i] === '}') d--; } while (d); }
        else if (tk[i] === '{') stack.push(J.length - 1);
        else if (tk[i] === '}') stack.pop();
        else if (tk[i] === 'OFFSET') J[J.length - 1].off = [+tk[i + 1], +tk[i + 2], +tk[i + 3]], i += 3;
        else if (tk[i] === 'CHANNELS') { const n = +tk[++i]; for (let k = 0; k < n; k++) J[J.length - 1].ch.push([tk[++i], ch++]); }
    }
    const lines = text.slice(cut).split(/\r?\n/), head = lines.findIndex(l => /^Frame Time/.test(l)), dt = +lines[head].split(':')[1];
    const rows = lines.slice(head + 1).filter(l => l.trim());
    const pose = v => {
        const w = [];
        J.forEach((j, i) => {
            let p = j.off.slice(), q = [0, 0, 0, 1];
            if (v) for (const [n, c] of j.ch) {
                if (/position/.test(n)) p[AX[n[0]]] = (j.up < 0 ? 0 : p[AX[n[0]]]) + v[c];
                else { const a = v[c] * Math.PI / 360, r = [0, 0, 0, Math.cos(a)]; r[AX[n[0]]] = Math.sin(a); q = qmul(q, r); }
            }
            if (j.up < 0) w[i] = { p, q };
            else { const u = w[j.up], r = qrot(u.q, p); w[i] = { p: [u.p[0] + r[0], u.p[1] + r[1], u.p[2] + r[2]], q: qmul(u.q, q) }; }
        });
        const out = []; for (const k in NAMES) { const at = w[J.findIndex(j => j.name === k)]; out.push(...at.p.map(x => x * UNIT), ...at.q); }
        return out;
    };
    const frames = [pose(null)];   // the first one is the rest pose
    const n = Math.min(Math.floor((rows.length - 1) * dt * FPS), FPS * 60);
    for (let i = 1; i <= n; i++) frames.push(pose(rows[Math.min(rows.length - 1, Math.round(i / FPS / dt))].trim().split(/\s+/).map(Number)));   // row 0 is a T-pose
    return frames;
}
async function one(id) {
    const file = path.join(OUT, id + '.mo'); if (fs.existsSync(file)) return;
    const url = `https://raw.githubusercontent.com/una-dinosauria/cmu-mocap/master/data/${id.slice(0, id.indexOf('_')).padStart(3, '0')}/${id}.bvh`;
    const r = await fetch(url); if (!r.ok) { console.log(id + ' ' + r.status); return; }
    const f = parse(await r.text()), a = new Float32Array(f.length * KEYS.length * 7); f.forEach((v, i) => a.set(v, i * KEYS.length * 7));
    fs.writeFileSync(file, Buffer.from(a.buffer)); console.log(id + ' ' + ((f.length - 1) / FPS).toFixed(1) + 's');
}
module.exports = { KEYS, FPS };
if (require.main === module) (async () => {
    fs.mkdirSync(OUT, { recursive: true });
    const q = WANT(); await Promise.all([1, 2, 3, 4].map(async () => { while (q.length) { const id = q.shift(); try { await one(id); } catch (e) { console.log(id + ' ' + e.message); } } }));
})();
