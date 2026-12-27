/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// Draws every emote as a strip of small box people, to check them without starting the game
'use strict';
const fs = require('fs'), zlib = require('zlib');
function png(w, h, rgb) {
    const table = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
    const crc = b => { let c = 0xffffffff; for (const v of b) c = table[(c ^ v) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
    const chunk = (t, d) => { const l = Buffer.alloc(4), e = Buffer.alloc(4), td = Buffer.concat([Buffer.from(t), d]); l.writeUInt32BE(d.length); e.writeUInt32BE(crc(td)); return Buffer.concat([l, td, e]); };
    const hd = Buffer.alloc(13); hd.writeUInt32BE(w, 0); hd.writeUInt32BE(h, 4); hd[8] = 8; hd[9] = 2;
    const raw = Buffer.alloc((w * 3 + 1) * h); for (let y = 0; y < h; y++) rgb.copy(raw, y * (w * 3 + 1) + 1, y * w * 3, (y + 1) * w * 3);
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', hd), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
module.exports = (all, list, M, file, { qrot, qmul, add }) => {
    const CW = 96, CH = 104, N = 8, PER = 18;
    const items = list.filter(l => all[l[0]]);
    for (let page = 0; page * PER < items.length; page++) {
        const set = items.slice(page * PER, (page + 1) * PER), cols = 2, rows = Math.ceil(set.length / cols), W = CW * N * cols, Hh = CH * rows;
        const rgb = Buffer.alloc(W * Hh * 3, 40), z = new Float32Array(W * Hh).fill(-1e9);
        set.forEach(([id], n) => {
            const fr = all[id], ox0 = (n % cols) * CW * N, oy0 = Math.floor(n / cols) * CH;
            for (let i = 0; i < N; i++) {
                const f = fr[Math.round(i / N * (fr.length - 1))], ox = ox0 + i * CW, [T, H, lu, lj, ru, rj, llu, llj, rlu, rlj] = f.q;
                const S = 38, a = Math.PI + 0.55, ca = Math.cos(a), sa = Math.sin(a), root = add(f.pos, [0, M.stand, 0]);
                const view = p => { const x = p[0] * ca + p[2] * sa, zz = -p[0] * sa + p[2] * ca; return [ox + CW / 2 + x * S, oy0 + CH - 16 - (p[1] * 0.97 - zz * 0.25) * S, zz * 0.97 + p[1] * 0.25]; };
                const box = (o, q, b, col) => {
                    const c = (x, y, zz) => view(add(o, qrot(q, [b[x], b[y + 2], b[zz + 4]])));
                    const faces = [[[0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0], 1.0], [[0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1], 0.62], [[0, 0, 0], [0, 0, 1], [0, 1, 1], [0, 1, 0], 0.8], [[1, 0, 0], [1, 0, 1], [1, 1, 1], [1, 1, 0], 0.8], [[0, 1, 0], [1, 1, 0], [1, 1, 1], [0, 1, 1], 1.15], [[0, 0, 0], [1, 0, 0], [1, 0, 1], [0, 0, 1], 0.5]];
                    for (const [p, q2, r, s, sh] of faces) { const v = [p, q2, r, s].map(k => c(...k)); tri(v[0], v[1], v[2], col, sh); tri(v[0], v[2], v[3], col, sh); }
                };
                const tri = (A, B, C, col, sh) => {
                    const x0 = Math.max(ox, Math.floor(Math.min(A[0], B[0], C[0]))), x1 = Math.min(ox + CW - 1, Math.ceil(Math.max(A[0], B[0], C[0]))), y0 = Math.max(oy0, Math.floor(Math.min(A[1], B[1], C[1]))), y1 = Math.min(oy0 + CH - 1, Math.ceil(Math.max(A[1], B[1], C[1])));
                    const d = (B[1] - C[1]) * (A[0] - C[0]) + (C[0] - B[0]) * (A[1] - C[1]); if (Math.abs(d) < 1e-6) return;
                    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
                        const u = ((B[1] - C[1]) * (x - C[0]) + (C[0] - B[0]) * (y - C[1])) / d, v = ((C[1] - A[1]) * (x - C[0]) + (A[0] - C[0]) * (y - C[1])) / d, w = 1 - u - v;
                        if (u < -0.01 || v < -0.01 || w < -0.01) continue;
                        const zz = u * A[2] + v * B[2] + w * C[2], k = y * W + x; if (zz <= z[k]) continue; z[k] = zz;
                        for (let c = 0; c < 3; c++) rgb[k * 3 + c] = Math.min(255, col[c] * sh);
                    }
                };
                // the ground
                for (let x = ox + 6; x < ox + CW - 6; x++) { const k = (oy0 + CH - 16) * W + x; rgb[k * 3] = 90; rgb[k * 3 + 1] = 90; rgb[k * 3 + 2] = 100; }
                const tc = add(root, qrot(T, [0, M.hipDown, 0]));
                box(tc, T, [-0.25, 0.25, -0.375, 0.375, -0.125, 0.125], [70, 170, 190]);
                const hd = add(tc, qrot(T, [0, M.neck, 0]));
                box(hd, H, [-0.25, 0.25, 0, 0.5, -0.25, 0.25], [214, 164, 120]);
                box(hd, H, [-0.17, 0.17, 0.2, 0.3, -0.27, -0.24], [30, 30, 60]);
                const lim = (o, U, J, j, top, end, jz, c1, c2) => { box(o, U, [-0.125, 0.125, -j, top, -0.125, 0.125], c1); box(add(o, qrot(U, [0, -j, jz])), qmul(U, J), [-0.12, 0.12, -(end - j), 0, -0.12 - jz, 0.12 - jz], c2); };
                lim(add(tc, qrot(T, [-M.shX, M.shUp, 0])), lu, lj, M.elbow, M.armTop, M.armEnd, 0.125, [230, 120, 90], [214, 164, 120]);
                lim(add(tc, qrot(T, [M.shX, M.shUp, 0])), ru, rj, M.elbow, M.armTop, M.armEnd, 0.125, [90, 190, 120], [214, 164, 120]);
                lim(add(root, qrot(T, [-M.hip, 0, 0])), llu, llj, M.knee, 0, M.legEnd, -0.125, [70, 80, 170], [50, 60, 130]);
                lim(add(root, qrot(T, [M.hip, 0, 0])), rlu, rlj, M.knee, 0, M.legEnd, -0.125, [90, 100, 190], [70, 80, 150]);
            }
            for (let y = oy0; y < oy0 + CH; y++) { const k = y * W + ox0; rgb[k * 3] = rgb[k * 3 + 1] = rgb[k * 3 + 2] = 120; }
            for (let x = ox0; x < ox0 + CW * N; x++) { const k = oy0 * W + x; rgb[k * 3] = rgb[k * 3 + 1] = rgb[k * 3 + 2] = 120; }
        });
        fs.writeFileSync(file.replace(/\.png$/, '-' + (page + 1) + '.png'), png(W, Hh, rgb));
        console.log('page ' + (page + 1) + ': ' + set.map((s, i) => (i + 1) + ' ' + s[1]).join(', '));
    }
};
