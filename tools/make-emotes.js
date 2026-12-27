/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// node tools/make-emotes.js <folder with the .glb files> <folder from fetch-mocap.js> [preview.png]
// Turns Mesh2Motion's human animations (CC0, github.com/Mesh2Motion/mesh2motion-app, static/assets/human/animations)
// and motion capture from the CMU Graphics Lab (mocap.cs.cmu.edu, see mocap-list.js) into src/data/emotes.js, posed for
// Miniblox's player model.
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib');
const DIR = process.argv[2], CAPTURE = process.argv[3], PREVIEW = process.argv[4];
const { KEYS } = require('./fetch-mocap.js');
const FPS = 20;

// file, name, group, options
// hold: stay on the last frame. trim: [from, to] in seconds. still: ignore the walking distance. loops: how often to play it
const LIST = [
    ['dance-simple', 'Two Step', 'dance', { loops: 5 }],
    ['dance-charleston', 'Charleston', 'dance', { loops: 5 }],
    ['dance-body-roll', 'Body Roll', 'dance', {}],
    ['dance-reach-hip', 'Hip Reach', 'dance', { loops: 3 }],
    ['dance-arm-pump', 'Arm Pump', 'dance', { loops: 5 }],
    ['moonwalk', 'Moonwalk', 'dance', { loops: 4 }],
    ['dab', 'Dab', 'dance', {}],
    ['guitar-playing', 'Air Guitar', 'dance', { loops: 2 }],
    ['drumming', 'Drums', 'dance', { loops: 2 }],
    ['singing', 'Sing', 'dance', {}],

    ['greeting', 'Wave', 'chat', {}],
    ['yes', 'Yes', 'chat', {}],
    ['reject', 'No Way', 'chat', {}],
    ['head-nod', 'Nod', 'chat', { loops: 2 }],
    ['confused', 'Confused', 'chat', {}],
    ['salute', 'Salute', 'chat', {}],
    ['clapping', 'Clap', 'chat', { loops: 4 }],
    ['cheer-one-arms', 'Fist Up', 'chat', { loops: 2 }],
    ['cheer-two-arms', 'Cheer', 'chat', { loops: 2 }],
    ['victory', 'Victory', 'chat', { loops: 2 }],
    ['victory-fist-pump', 'Fist Pump', 'chat', {}],
    ['help-two-arms', 'Over Here', 'chat', { loops: 2 }],
    ['angry', 'Angry', 'chat', { loops: 2 }],
    ['idle-talking', 'Chat', 'chat', {}],
    ['idle-talkingphone', 'Phone Call', 'chat', {}],
    ['idle-foldarms', 'Fold Arms', 'chat', { loops: 3 }],
    ['pray', 'Pray', 'chat', { loops: 3 }],
    ['help-one-arm', 'Hey You', 'chat', { loops: 'auto' }],
    ['insult', 'Taunt', 'chat', {}],
    ['idle-listening', 'Listen', 'chat', { loops: 'auto' }],
    ['knock', 'Knock', 'chat', {}],

    ['sit-ground-idle', 'Sit', 'rest', { stay: true }],
    ['sit-ground-crying', 'Sit and Cry', 'rest', { stay: true }],
    ['meditate', 'Meditate', 'rest', { stay: true }],
    ['levitate-idle', 'Levitate', 'rest', { stay: true }],
    ['sleeping', 'Sleep', 'rest', { stay: true }],
    ['kneel', 'Kneel', 'rest', {}],
    ['tired-hunched', 'Out of Breath', 'rest', { loops: 3 }],
    ['tired-kneeling', 'Worn Out', 'rest', { loops: 3 }],
    ['shiver', 'Shiver', 'rest', { loops: 6 }],
    ['idle-shakeoff', 'Shake Off', 'rest', {}],
    ['dizzy', 'Dizzy', 'rest', { loops: 2 }],
    ['sitting-idle', 'Sit on a Chair', 'rest', { loops: 'auto' }],
    ['sitting-talking', 'Sit and Talk', 'rest', { loops: 'auto' }],
    ['sitting-writing', 'Write', 'rest', { loops: 'auto' }],
    ['crouch-idle', 'Crouch', 'rest', { loops: 'auto' }],
    ['fixing-kneeling', 'Fix It', 'rest', { loops: 'auto' }],
    ['idle-hurt', 'Hurt', 'rest', { loops: 'auto' }],
    ['swim-idle', 'Tread Water', 'rest', { loops: 'auto' }],
    ['freefall', 'Freefall', 'rest', { loops: 'auto' }],
    ['rope-hang', 'Hang On', 'rest', { loops: 'auto' }],
    ['idle-torch', 'Hold a Torch', 'rest', { loops: 'auto' }],
    ['consume', 'Eat', 'rest', {}],
    ['laytoidle', 'Get Up', 'rest', {}],

    ['backflip', 'Backflip', 'move', {}],
    ['burpee', 'Burpee', 'move', { loops: 2 }],
    ['pushup', 'Push-ups', 'move', { loops: 5 }],
    ['jumping-jacks', 'Jumping Jacks', 'move', { loops: 6 }],
    ['kick-spin', 'Spin Kick', 'move', {}],
    ['kick-roundhouse', 'Roundhouse', 'move', {}],
    ['punch-cross', 'Punch', 'move', { loops: 3 }],
    ['fighting-idle', 'Boxing Stance', 'move', { loops: 4 }],
    ['land-three-point', 'Superhero Landing', 'move', {}],
    ['power-up', 'Power Up', 'move', { loops: 3 }],
    ['power-burst', 'Power Burst', 'move', {}],
    ['flying-forward-super', 'Superhero Flight', 'move', { loops: 4, lift: 0.7 }],
    ['staff-spin', 'Staff Spin', 'move', { loops: 4 }],
    ['throw-ball', 'Throw a Snowball', 'move', {}],
    ['golf-drive', 'Golf Swing', 'move', {}],
    ['fishing-cast', 'Cast a Line', 'move', {}],
    ['shovel-dig', 'Dig', 'move', { loops: 2 }],
    ['hammering', 'Hammer', 'move', { loops: 4 }],
    ['driving', 'Drive', 'move', { loops: 4 }],
    ['rope-swing', 'Rope Swing', 'move', { loops: 2 }],
    ['chop-tree', 'Chop a Tree', 'move', { loops: 'auto' }],
    ['chop-wood', 'Chop Wood', 'move', { loops: 'auto' }],
    ['mining', 'Mine', 'move', { loops: 'auto' }],
    ['climb-ladder', 'Climb a Ladder', 'move', { loops: 'auto' }],
    ['climb-wall', 'Climb a Wall', 'move', { loops: 'auto' }],
    ['farm-harvest', 'Harvest', 'move', {}],
    ['farm-plantseed', 'Plant Seeds', 'move', {}],
    ['farm-watering', 'Water the Plants', 'move', {}],
    ['fishing-reel', 'Reel It In', 'move', { loops: 'auto' }],
    ['fishing-catch', 'Big Catch', 'move', {}],
    ['roll', 'Roll', 'move', {}],
    ['tumbling', 'Tumble', 'move', { loops: 'auto' }],
    ['dodge-back', 'Dodge', 'move', {}],
    ['jump-2', 'Jump', 'move', {}],
    ['kick-front', 'Front Kick', 'move', {}],
    ['kick-side', 'Side Kick', 'move', {}],
    ['kick-breach', 'Kick the Door', 'move', {}],
    ['fighting-left-jab', 'Jab', 'move', {}],
    ['melee-hook', 'Hook', 'move', {}],
    ['attack-ground-pound', 'Ground Pound', 'move', {}],
    ['staff-combo', 'Staff Combo', 'move', {}],
    ['sword-regular-combo', 'Sword Combo', 'move', {}],
    ['dual-wield-combo', 'Two Swords', 'move', {}],
    ['two-handed-overhead-slam', 'Hammer Slam', 'move', {}],
    ['spear-throw', 'Throw a Spear', 'move', {}],
    ['overhandthrow', 'Overhand Throw', 'move', {}],
    ['spell-simple-shoot', 'Quick Spell', 'move', {}],
    ['two-hand-blast', 'Energy Blast', 'move', {}],
    ['glide', 'Glide', 'move', { loops: 'auto' }],
    ['push', 'Push', 'move', { loops: 'auto' }],
    ['rope-pull', 'Tug of War', 'move', { loops: 'auto' }],
    ['open-door', 'Open a Door', 'move', {}],
    ['pick-up', 'Pick Up', 'move', {}],
    ['slide', 'Slide', 'move', { loops: 'auto' }],
    ['jump-attack', 'Jump Attack', 'move', {}],

    ['walk-happy', 'Happy Walk', 'walk', { loops: 5, still: true }],
    ['run-anime', 'Anime Run', 'walk', { loops: 8, still: true }],
    ['drunk-walk', 'Wobbly Walk', 'walk', { loops: 3, still: true }],
    ['tightrope-walk', 'Tightrope', 'walk', { loops: 3, still: true }],
    ['texting-walk', 'Texting', 'walk', { loops: 4, still: true }],
    ['walk-formal', 'March', 'walk', { loops: 5, still: true }],
    ['swim-fwd', 'Swim', 'walk', { loops: 4, still: true, lift: 0.5 }],
    ['zombie-walk', 'Zombie Walk', 'walk', { loops: 4, still: true }],
    ['zombie-yell', 'Zombie Yell', 'walk', {}],
    ['zombie-rise', 'Zombie Rise', 'walk', {}],
    ['crawl', 'Crawl', 'walk', { loops: 4, still: true }],
    ['death-a', 'Play Dead', 'walk', { hold: 2.5 }],
    ['death-spin-rm', 'Dramatic Death', 'walk', { hold: 2.5 }],
    ['crouch-walk', 'Sneak', 'walk', { loops: 'auto', still: true }],
    ['jog', 'Jog', 'walk', { loops: 'auto', still: true }],
    ['sprint', 'Sprint', 'walk', { loops: 'auto', still: true }],
    ['run-stealth', 'Ninja Run', 'walk', { loops: 'auto', still: true }],
    ['walk-carry', 'Carry a Box', 'walk', { loops: 'auto', still: true }],
    ['walk-cautious', 'Careful Steps', 'walk', { loops: 'auto', still: true }],
    ['walk-injured', 'Limp', 'walk', { loops: 'auto', still: true }],
    ['walk-large', 'Giant Walk', 'walk', { loops: 'auto', still: true }],
    ['walk-relaxed', 'Stroll', 'walk', { loops: 'auto', still: true }],
    ['zombie-walk-2', 'Zombie Shuffle', 'walk', { loops: 'auto', still: true }],
    ['zombie-walk-3', 'Zombie Drag', 'walk', { loops: 'auto', still: true }],
    ['zombie-run', 'Zombie Run', 'walk', { loops: 'auto', still: true }],
    ['zombie-scratch', 'Zombie Scratch', 'walk', {}],
    ['swim-2', 'Front Crawl', 'walk', { loops: 'auto', still: true, lift: 0.5 }],
    ['death-b', 'Fall Over', 'walk', { hold: 2.5 }],
    ['death-c', 'Collapse', 'walk', { hold: 2.5 }],
    ['death-d', 'Faint', 'walk', { hold: 2.5 }]
];

// Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

// vectors and quaternions
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = a => Math.hypot(a[0], a[1], a[2]), norm = a => { const l = len(a) || 1; return mul(a, 1 / l); };
const lerp = (a, b, t) => a + (b - a) * t, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const qmul = (a, b) => [a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1], a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0], a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3], a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2]];
const qinv = q => [-q[0], -q[1], -q[2], q[3]];
const qnorm = q => { const l = Math.hypot(...q) || 1; return q.map(v => v / l); };
const qrot = (q, v) => { const u = [q[0], q[1], q[2]], t = mul(cross(u, v), 2); return add(add(v, mul(t, q[3])), cross(u, t)); };
const qaxis = (ax, an) => { const s = Math.sin(an / 2); return [ax[0] * s, ax[1] * s, ax[2] * s, Math.cos(an / 2)]; };
const slerp = (a, b, t) => { let d = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3]; if (d < 0) { b = b.map(v => -v); d = -d; } if (d > 0.9995) return qnorm(a.map((v, i) => lerp(v, b[i], t))); const th = Math.acos(d), s = Math.sin(th); return a.map((v, i) => (v * Math.sin((1 - t) * th) + b[i] * Math.sin(t * th)) / s); };
// the shortest turn from one direction to another
function qfrom(a, b) { a = norm(a); b = norm(b); const d = dot(a, b); if (d < -0.99999) { const ax = Math.abs(a[0]) < 0.9 ? cross(a, [1, 0, 0]) : cross(a, [0, 1, 0]); return qaxis(norm(ax), Math.PI); } const c = cross(a, b); return qnorm([c[0], c[1], c[2], 1 + d]); }
// from three axes (columns)
function qbasis(x, y, z) {
    const m00 = x[0], m10 = x[1], m20 = x[2], m01 = y[0], m11 = y[1], m21 = y[2], m02 = z[0], m12 = z[1], m22 = z[2], tr = m00 + m11 + m22;
    if (tr > 0) { const s = Math.sqrt(tr + 1) * 2; return qnorm([(m21 - m12) / s, (m02 - m20) / s, (m10 - m01) / s, s / 4]); }
    if (m00 > m11 && m00 > m22) { const s = Math.sqrt(1 + m00 - m11 - m22) * 2; return qnorm([s / 4, (m01 + m10) / s, (m02 + m20) / s, (m21 - m12) / s]); }
    if (m11 > m22) { const s = Math.sqrt(1 + m11 - m00 - m22) * 2; return qnorm([(m01 + m10) / s, s / 4, (m12 + m21) / s, (m02 - m20) / s]); }
    const s = Math.sqrt(1 + m22 - m00 - m11) * 2; return qnorm([(m02 + m20) / s, (m12 + m21) / s, s / 4, (m10 - m01) / s]);
}
const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

// EXT_meshopt_compression, attribute mode: bytes are split per column and stored as small steps from the row above
function unpack(src, count, stride, filter) {
    const out = Buffer.alloc(count * stride), prev = src.slice(src.length - stride), row = Buffer.from(prev), size = Math.min((0x2000 / stride) & ~15, 256);
    if (src[0] !== 0xa0) throw new Error('not a version 0 attribute stream');
    let at = 1;
    for (let base = 0; base < count; base += size) {
        const n = Math.min(size, count - base), groups = Math.ceil(n / 16);
        for (let k = 0; k < stride; k++) {
            const head = at; at += Math.ceil(groups / 4);
            for (let g = 0; g < groups; g++) {
                const mode = (src[head + (g >> 2)] >> ((g & 3) * 2)) & 3, bits = [0, 2, 4, 8][mode], from = at; at += bits * 2;
                for (let i = 0; i < 16; i++) {
                    let v = 0;
                    if (mode === 3) v = src[from + i];
                    else if (mode) { const per = 8 / bits, mask = (1 << bits) - 1; v = (src[from + Math.floor(i / per)] >> (8 - bits - (i % per) * bits)) & mask; if (v === mask) v = src[at++]; }
                    if (g * 16 + i >= n) continue;
                    row[k] = (row[k] + ((v & 1) ? ~(v >> 1) : v >> 1)) & 255;
                    out[(base + g * 16 + i) * stride + k] = row[k];
                }
            }
        }
    }
    if (filter === 'QUATERNION') for (let i = 0; i < count; i++) {
        const o = i * 8, w = out.readInt16LE(o + 6), big = w & 3, s = Math.SQRT1_2 / (w | 3), c = [0, 2, 4].map(x => out.readInt16LE(o + x) * s);
        const last = Math.sqrt(Math.max(0, 1 - c[0] * c[0] - c[1] * c[1] - c[2] * c[2]));
        [...c, last].forEach((v, q) => out.writeInt16LE(Math.round(v * 32767), o + ((big + 1 + q) % 4) * 2));
    } else if (filter === 'EXPONENTIAL') for (let o = 0; o < out.length; o += 4) { const v = out.readInt32LE(o); out.writeFloatLE(Math.pow(2, v >> 24) * ((v << 8) >> 8), o); }
    return out;
}
function load(file) {
    const b = fs.readFileSync(file), jl = b.readUInt32LE(12), j = JSON.parse(b.slice(20, 20 + jl)), raw = b.slice(20 + jl + 8), views = {};
    const view = i => {
        if (views[i]) return views[i];
        const v = j.bufferViews[i], z = v.extensions && v.extensions.EXT_meshopt_compression;
        return (views[i] = z ? unpack(raw.slice(z.byteOffset || 0, (z.byteOffset || 0) + z.byteLength), z.count, z.byteStride, z.filter) : raw.slice(v.byteOffset || 0));
    };
    const SIZE = { SCALAR: 1, VEC3: 3, VEC4: 4 };
    const acc = i => {
        const a = j.accessors[i], v = j.bufferViews[a.bufferView], bin = view(a.bufferView), n = SIZE[a.type], off = a.byteOffset || 0, out = new Float32Array(a.count * n);
        const T = { 5126: ['readFloatLE', 4, 1], 5122: ['readInt16LE', 2, 32767], 5120: ['readInt8', 1, 127], 5123: ['readUInt16LE', 2, 65535], 5121: ['readUInt8', 1, 255] }[a.componentType];
        const st = v.byteStride || n * T[1];
        for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) out[k * n + c] = bin[T[0]](off + k * st + c * T[1]) / (a.normalized ? T[2] : 1);
        return out;
    };
    const parent = []; j.nodes.forEach((n, i) => (n.children || []).forEach(c => { parent[c] = i; }));
    const id = {}; j.nodes.forEach((n, i) => { id[n.name] = i; });
    const an = j.animations[0], ch = {};
    let end = 0;
    for (const c of an.channels) {
        const s = an.samplers[c.sampler], t = acc(s.input), v = acc(s.output);
        (ch[c.target.node] = ch[c.target.node] || {})[c.target.path] = { t, v, step: s.interpolation === 'STEP' };
        end = Math.max(end, t[t.length - 1]);
    }
    const at = (c, time, n, isQ) => {
        const { t, v } = c; let i = 0; while (i < t.length - 1 && t[i + 1] <= time) i++;
        const a = Array.from(v.slice(i * n, i * n + n)); if (i >= t.length - 1 || c.step || time <= t[0]) return a;
        const b2 = Array.from(v.slice((i + 1) * n, (i + 1) * n + n)), f = (time - t[i]) / (t[i + 1] - t[i]);
        return isQ ? slerp(a, b2, f) : a.map((x, k) => lerp(x, b2[k], f));
    };
    // world position and rotation of every bone (time null = the rest pose)
    const pose = time => {
        const W = {};
        const get = i => {
            if (W[i]) return W[i];
            const n = j.nodes[i], c = (time !== null && ch[i]) || {};
            const p = c.translation ? at(c.translation, time, 3) : n.translation || [0, 0, 0];
            const q = c.rotation ? at(c.rotation, time, 4, true) : n.rotation || [0, 0, 0, 1];
            const s = n.scale ? n.scale[0] : 1;
            if (parent[i] === undefined) return (W[i] = { p, q: qnorm(q), s });
            const u = get(parent[i]);
            return (W[i] = { p: add(u.p, mul(qrot(u.q, p), u.s)), q: qnorm(qmul(u.q, q)), s: u.s * s });
        };
        const out = {};
        for (const k in id) { const w = get(id[k]); out[k] = { p: [-w.p[0], w.p[1], -w.p[2]], q: qmul([0, 1, 0, 0], qmul(w.q, [0, -1, 0, 0])) }; }   // turned around: Miniblox's player faces -z
        return out;
    };
    return { pose, end };
}

// a motion capture clip, cut to the part that is wanted and set down on the spot facing forward
function loadCapture(file, opt) {
    const b = fs.readFileSync(file), v = new Float32Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length)), J = KEYS.length * 7, n = v.length / J - 1;
    const read = f => { const o = {}; KEYS.forEach((k, i) => { const a = f * J + i * 7; o[k] = { p: [-v[a], v[a + 1], -v[a + 2]], q: qmul([0, 1, 0, 0], qmul(Array.from(v.slice(a + 3, a + 7)), [0, -1, 0, 0])) }; }); return o; };
    const rest = read(0), all = []; for (let i = 1; i <= n; i++) all.push(read(i));
    const FEET = ['ball_l', 'ball_r'], down = Math.min(...FEET.map(k => rest[k].p[1])) - 0.02;
    for (const k in rest) rest[k].p[1] -= down;
    const side = P => norm(sub(P.thigh_r.p, P.thigh_l.p)), face = P => { const s = side(P); return Math.atan2(-s[2], s[0]); };   // 0 = looking at -z
    let a = 0, e = all.length - 1;
    if (opt.from !== undefined) { a = Math.round(opt.from * FPS); e = Math.min(e, Math.round(opt.to * FPS)); }
    else if (opt.loops || opt.stay) [a, e] = bestLoop(all, face, opt);
    else [a, e] = busyPart(all, opt);
    // blend the end into what came before the start, so a loop has no jump in it
    const seg = all.slice(a, e + 1).map(P => { const o = {}; for (const k in P) o[k] = { p: P[k].p.slice(), q: P[k].q }; return o; });
    const heads = seg.map(face); for (let i = 1; i < heads.length; i++) { while (heads[i] - heads[i - 1] > Math.PI) heads[i] -= 2 * Math.PI; while (heads[i] - heads[i - 1] < -Math.PI) heads[i] += 2 * Math.PI; }
    const avg = (arr, r) => arr.map((_, i) => { let s = 0, c = 0; for (let k = Math.max(0, i - r); k <= Math.min(arr.length - 1, i + r); k++) { s += arr[k]; c++; } return s / c; });
    const yaw = opt.walk ? avg(heads, FPS) : heads.map(() => opt.face !== undefined ? opt.face : avg(heads.slice(0, 6), 6)[0]);
    const floors = seg.map(P => Math.min(...FEET.map(k => P[k].p[1]))).sort((x, y) => x - y), floor = floors[Math.floor(floors.length * 0.15)] - 0.02;
    seg.forEach((P, i) => {
        const t = qaxis([0, 1, 0], -yaw[i]), c = P.pelvis.p.slice(); 
        for (const k in P) { const r = qrot(t, [P[k].p[0] - c[0], 0, P[k].p[2] - c[2]]); P[k] = { p: [r[0], P[k].p[1] - floor, r[2]], q: qmul(t, P[k].q) }; }
        P.path = qrot(qaxis([0, 1, 0], -yaw[0]), [c[0], 0, c[2]]);
    });
    if (!opt.walk) {   // small steps stay, wandering off doesn't
        const px = avg(seg.map(P => P.path[0]), FPS), pz = avg(seg.map(P => P.path[2]), FPS);
        seg.forEach((P, i) => { const d = [clamp(P.path[0] - px[i], -0.5, 0.5), 0, clamp(P.path[2] - pz[i], -0.5, 0.5)]; for (const k of KEYS) P[k].p = add(P[k].p, d); });
    }
    return { pose: t => t === null ? rest : seg[Math.min(seg.length - 1, Math.round(t * FPS))], end: (seg.length - 1) / FPS, fixed: true };
}
// the stretch whose last pose looks most like its first one, with something happening in between
function bestLoop(all, face, opt) {
    const lo = Math.round((opt.min || 3) * FPS), hi = Math.round((opt.max || 8) * FPS), KS = ['head', 'hand_l', 'hand_r', 'lowerarm_l', 'lowerarm_r', 'calf_l', 'calf_r', 'foot_l', 'foot_r'];
    const f = all.map(P => { const t = qaxis([0, 1, 0], -face(P)), o = []; for (const k of KS) o.push(...qrot(t, sub(P[k].p, P.pelvis.p))); return o; });
    const d = (a, b) => { let s = 0; for (let i = 0; i < f[a].length; i++) s += (f[a][i] - f[b][i]) ** 2; return Math.sqrt(s); };
    const mv = f.map((_, i) => i ? d(i, i - 1) : 0), sum = [0]; for (const m of mv) sum.push(sum[sum.length - 1] + m);
    let best = [0, Math.min(all.length - 1, hi)], bs = Infinity;
    const A = Math.round((opt.after || 0.5) * FPS), Z = Math.min(all.length - 2, opt.before ? Math.round(opt.before * FPS) : Infinity);
    for (let a = A; a < Z - lo; a++) for (let e = a + lo; e <= Math.min(Z, a + hi); e++) {
        const act = (sum[e] - sum[a]) / (e - a);
        let s = d(a, e) + 0.6 * d(Math.max(0, a - 2), e - 2) + 0.6 * d(a + 2, Math.min(all.length - 1, e + 2)) - act * 6 - (e - a) / hi * 0.12;
        if (!opt.walk) { let h = Math.abs(face(all[a]) - face(all[e])) % (2 * Math.PI); if (h > Math.PI) h = 2 * Math.PI - h; s += h * 0.7; }
        if (s < bs) { bs = s; best = [a, e]; }
    }
    return best;
}

// a one-off move without the standing around before and after it
function busyPart(all, opt) {
    const KS = ['head', 'hand_l', 'hand_r', 'foot_l', 'foot_r', 'pelvis'];
    const v = all.map((P, i) => i ? KS.reduce((s, k) => s + len(sub(P[k].p, all[i - 1][k].p)), 0) * FPS : 0);
    const sm = v.map((_, i) => { let s = 0, c = 0; for (let k = Math.max(0, i - 2); k <= Math.min(v.length - 1, i + 2); k++) { s += v[k]; c++; } return s / c; });
    const lim = Math.max(...sm) * 0.12, on = sm.map(x => x > lim), most = Math.round((opt.max || 6) * FPS);
    let a = on.indexOf(true), e = on.lastIndexOf(true); a = Math.max(0, a - 4); e = Math.min(all.length - 1, e + 5);
    if (e - a > most) {   // keep the busiest stretch
        let s = 0, best = -1, at = a; for (let i = a; i <= e; i++) { s += sm[i]; if (i - a >= most) s -= sm[i - most]; if (i - a >= most - 1 && s > best) { best = s; at = i - most + 1; } }
        a = at; e = at + most;
    }
    return [a, e];
}

// Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

// Miniblox's player, in the model's own units (the hips are the root)
const M = { hip: 0.125, hipDown: 0.35, shX: 0.375, shUp: 0.30, neck: 0.375, elbow: 0.3, armEnd: 0.675, armTop: 0.075, knee: 0.4, legEnd: 0.775, stand: 0.775 };
const DOWN = [0, -1, 0];

// bends a limb: natural turn of the upper part, twisted so the joint folds the way Miniblox's does (arms forward, legs back)
function limb(R, lowerDir, fwd) {
    const l = qrot(qinv(R), lowerDir), bend = Math.acos(clamp(-l[1], -1, 1));
    const tw = fwd ? Math.atan2(-l[0], -l[2]) : Math.atan2(l[0], l[2]);
    const w = smooth(0.2, 0.7, bend) * (1 - smooth(1.9, 2.8, Math.abs(tw)));
    const U = qmul(R, qaxis([0, 1, 0], tw * w));
    const l2 = qrot(qinv(U), lowerDir);
    return { U, J: qfrom(DOWN, l2) };
}
// where every corner of the boxes ends up, to put the lowest one on the ground
function corners(T, H, LA, RA, LL, RL) {
    const out = [];
    const box = (o, q, x0, x1, y0, y1, z0, z1) => { for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) out.push(add(o, qrot(q, [x, y, z]))); };
    const tc = qrot(T, [0, M.hipDown, 0]);
    box(tc, T, -0.25, 0.25, -0.375, 0.375, -0.125, 0.125);
    box(add(tc, qrot(T, [0, M.neck, 0])), H, -0.25, 0.25, 0, 0.5, -0.25, 0.25);
    const lim = (o, l, j, end, jz) => {
        const e = add(o, qrot(l.U, [0, -j, jz])), q = qmul(l.U, l.J);
        box(e, q, -0.125, 0.125, -(end - j), 0, -0.125 - jz, 0.125 - jz);
    };
    lim(add(tc, qrot(T, [-M.shX, M.shUp, 0])), LA, M.elbow, M.armEnd, 0.125); lim(add(tc, qrot(T, [M.shX, M.shUp, 0])), RA, M.elbow, M.armEnd, 0.125);
    lim(qrot(T, [-M.hip, 0, 0]), LL, M.knee, M.legEnd, -0.125); lim(qrot(T, [M.hip, 0, 0]), RL, M.knee, M.legEnd, -0.125);
    return out;
}

function convert(file, opt) {
    const g = /\.mo$/.test(file) ? loadCapture(file, opt) : load(file), R0 = g.pose(null);
    const frames = Math.max(2, Math.round(g.end * FPS) + 1);
    const axes = P => {
        const up = norm(sub(P.neck_01.p, P.pelvis.p));
        let r = add(norm(sub(P.upperarm_r.p, P.upperarm_l.p)), norm(sub(P.thigh_r.p, P.thigh_l.p)));
        r = norm(sub(r, mul(up, dot(r, up))));
        return qbasis(r, up, cross(r, up));
    };
    const B0 = qinv(axes(R0)), k = M.stand / (R0.thigh_l.p[1] - 0);
    const low = ['ball_l', 'ball_r', 'foot_l', 'foot_r'], other = { hand_l: 0.05, hand_r: 0.05, middle_03_l: 0.02, middle_03_r: 0.02, head: 0.05, head_leaf: 0, pelvis: 0.11, spine_02: 0.11, lowerarm_l: 0.05, lowerarm_r: 0.05, calf_l: 0.06, calf_r: 0.06 };
    const src = [];
    for (let i = 0; i < frames; i++) src.push(g.pose(Math.min(g.end, i / FPS)));
    const first = src[0].pelvis.p, last = src[frames - 1].pelvis.p;
    const out = [];
    src.forEach((P, i) => {
        const D = n => qmul(P[n].q, qinv(R0[n].q));
        const T = qmul(axes(P), B0), H = D('head');
        const part = (a, b, c, fwd) => { const d0 = sub(R0[b].p, R0[a].p); return limb(qmul(D(a), qfrom(DOWN, d0)), norm(sub(P[c].p, P[b].p)), fwd); };
        const LA = part('upperarm_l', 'lowerarm_l', 'hand_l', true), RA = part('upperarm_r', 'lowerarm_r', 'hand_r', true);
        const LL = part('thigh_l', 'calf_l', 'foot_l', false), RL = part('thigh_r', 'calf_r', 'foot_r', false);
        let air = Infinity;
        for (const n of low) air = Math.min(air, P[n].p[1] - R0[n].p[1]);
        for (const n in other) if (P[n]) air = Math.min(air, P[n].p[1] - other[n]);
        air = Math.max(0, air - 0.02) * k + (opt.lift || 0);
        const min = Math.min(...corners(T, H, LA, RA, LL, RL).map(c => c[1]));
        const f = i / (frames - 1);
        const drift = g.fixed ? [0, 0] : opt.still || !opt.keep ? [lerp(0, last[0] - first[0], f), lerp(0, last[2] - first[2], f)] : [0, 0];
        const pos = [(P.pelvis.p[0] - first[0] - drift[0]) * k, air - min - M.stand, (P.pelvis.p[2] - first[2] - drift[1]) * k];
        out.push({ pos, q: [T, H, LA.U, LA.J, RA.U, RA.J, LL.U, LL.J, RL.U, RL.J] });
    });
    // take small jitters out of the height
    const ys = out.map(o => o.pos[1]);
    out.forEach((o, i) => { const a = ys[Math.max(0, i - 1)], b = ys[i], c = ys[Math.min(ys.length - 1, i + 1)]; o.pos[1] = (a + 2 * b + c) / 4; });
    // keep each rotation on the same side as the frame before
    for (let i = 0; i < out.length; i++) for (let b = 0; b < 10; b++) { const q = out[i].q[b], p = i ? out[i - 1].q[b] : [0, 0, 0, 1]; if (q[0] * p[0] + q[1] * p[1] + q[2] * p[2] + q[3] * p[3] < 0) out[i].q[b] = q.map(v => -v); }
    return out;
}

const manifest = [], blocks = [];
let at = 0;
const all = {};
const CLIPS = CAPTURE ? require('./mocap-list.js') : [];
for (const [f, name, group, opt] of [...LIST, ...CLIPS.map(c => [c[1], c[2], c[3], Object.assign({ clip: c[0] }, c[4])])]) {
    const file = opt.clip ? path.join(CAPTURE, opt.clip + '.mo') : path.join(DIR, f + '.glb');
    if (!fs.existsSync(file)) { console.log('missing ' + f); continue; }
    const fr = convert(file, opt);
    if (opt.loops === 'auto') opt.loops = Math.max(1, Math.round(5 * FPS / fr.length));
    all[f] = fr;
    // each frame is 3 position numbers and 10 quaternions, stored as steps from the frame before
    const W = 43, vals = new Int16Array(fr.length * W);
    fr.forEach((o, i) => { o.pos.forEach((v, k) => { vals[i * W + k] = Math.round(clamp(v, -3.9, 3.9) * 8192); }); o.q.forEach((q, b) => q.forEach((v, k) => { vals[i * W + 3 + b * 4 + k] = opt.clip ? Math.round(v * 1024) * 8 : Math.round(v * 8192); })); });   // recorded motion is noisy, finer steps only cost space
    const enc = Buffer.alloc(vals.length * 2);
    for (let c = 0; c < W; c++) for (let i = 0; i < fr.length; i++) {
        const d = (vals[i * W + c] - (i ? vals[(i - 1) * W + c] : 0)) & 0xffff, n = c * fr.length + i;
        enc[n] = d & 255; enc[vals.length + n] = d >> 8;
    }
    blocks.push(enc);
    const e = { id: f, name, group, n: fr.length };
    for (const k of ['loops', 'hold', 'stay']) if (opt[k]) e[k] = opt[k];
    manifest.push(e); at += enc.length;
}
const packed = zlib.deflateRawSync(Buffer.concat(blocks), { level: 9 }).toString('base64');
const dest = path.join(__dirname, '..', 'src', 'data', 'emotes.js');
fs.mkdirSync(path.dirname(dest), { recursive: true });
fs.writeFileSync(dest, `// Made by tools/make-emotes.js from Mesh2Motion's human animations (CC0)\n// https://github.com/Mesh2Motion/mesh2motion-app\n// and motion capture from mocap.cs.cmu.edu (free to use). The database was created with funding from NSF EIA-0196217.\nwindow.__YETI__ && (window.__YETI__.emoteData = { fps: ${FPS}, list: [\n${manifest.map(m => '    ' + JSON.stringify(m)).join(',\n')}\n], data: '${packed}' });\n`);
console.log(manifest.length + ' emotes, ' + Math.round(at / 1024) + ' KB of frames, ' + Math.round(packed.length / 1024) + ' KB packed');
if (PREVIEW) require('./emote-preview.js')(all, manifest.map(m => [m.id, m.name]), M, PREVIEW, { qrot, qmul, add });
