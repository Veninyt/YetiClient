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
    if (!Y || Y.emoteMaker || !Y.own || !Y.emotes) return;
    const { esc, h } = Y;
    const PARTS = [['Body', 0], ['Head', 1], ['Left arm', 2], ['Left elbow', 3], ['Right arm', 4], ['Right elbow', 5], ['Left leg', 6], ['Left knee', 7], ['Right leg', 8], ['Right knee', 9]];
    const AXES = ['Forward', 'Turn', 'Sideways'], W = 43, FPS = 20, RAD = Math.PI / 180;
    const empty = () => ({ d: 400, y: 0, a: Array(30).fill(0) });
    const STARTS = {
        Empty: () => ({ k: [empty(), empty()], loop: true }),
        Wave: () => { const a = empty(), b = empty(); a.d = b.d = 300; a.a[14] = 150; b.a[14] = 150; a.a[17] = 25; b.a[17] = -25; return { k: [a, b], loop: true }; },
        Jump: () => { const a = empty(), b = empty(); a.d = 250; b.d = 300; a.y = -10; a.a[18] = a.a[24] = -35; a.a[21] = a.a[27] = 60; b.y = 45; b.a[8] = -140; b.a[14] = 140; return { k: [a, b, empty()], loop: true }; }
    };

    const quat = (x, y, z) => {
        const [a, b, c] = [x, y, z].map(v => v * RAD / 2), [s1, s2, s3] = [a, b, c].map(Math.sin), [c1, c2, c3] = [a, b, c].map(Math.cos);
        return [s1 * c2 * c3 + c1 * s2 * s3, c1 * s2 * c3 - s1 * c2 * s3, c1 * c2 * s3 + s1 * s2 * c3, c1 * c2 * c3 - s1 * s2 * s3];
    };
    const pose = p => { const v = new Float32Array(W); v[1] = p.y / 100; for (let b = 0; b < 10; b++) v.set(quat(p.a[b * 3], p.a[b * 3 + 1], p.a[b * 3 + 2]), 3 + b * 4); return v; };
    function between(a, b, f, out, at) {
        const t = f * f * (3 - 2 * f);
        for (let k = 0; k < 3; k++) out[at + k] = a[k] + (b[k] - a[k]) * t;
        for (let q = 3; q < W; q += 4) {
            let d = 0; for (let k = 0; k < 4; k++) d += a[q + k] * b[q + k];
            const s = d < 0 ? -1 : 1; let l = 0; for (let k = 0; k < 4; k++) { const v = a[q + k] + (b[q + k] * s - a[q + k]) * t; out[at + q + k] = v; l += v * v; }
            l = Math.sqrt(l) || 1; for (let k = 0; k < 4; k++) out[at + q + k] /= l;
        }
    }
    function make(art, id, name) {
        const keys = art.k.map(pose), steps = art.loop || keys.length < 2 ? keys.length : keys.length - 1, out = [];
        for (let i = 0; i < steps; i++) { const n = Math.max(2, Math.round(art.k[i].d / 1000 * FPS)); for (let f = 0; f < n; f++) { const v = new Float32Array(W); between(keys[i], keys[(i + 1) % keys.length], f / n, v, 0); out.push(v); } }
        out.push(art.loop ? out[0] : keys[keys.length - 1]);
        const v = new Float32Array(out.length * W); out.forEach((x, i) => v.set(x, i * W));
        const dur = (out.length - 1) / FPS; return { id, name, group: 'own', n: out.length, v, dur, loops: art.loop ? Math.max(1, Math.round(6 / dur)) : 1 };
    }

    const E = { art: null, name: '', at: 0, part: 2, play: true };
    const save = () => Y.data('emoteDraft', { art: E.art, name: E.name });
    const redo = () => { try { if (Y.menu.isOpen() && Y.menu.page.id === 'emotemaker') { Y.menu._keepScroll = true; Y.menu.refresh(); } } catch (e) {} };
    const css = `
.yt-maker{display:flex;gap:14px;align-items:flex-start}
.yt-maker .side{flex:1;min-width:0}
.yt-maker .see{flex:none;width:224px;background:rgba(196,212,240,.1);border:2px solid rgba(255,255,255,.13)}
.yt-maker .keys{display:flex;flex-wrap:wrap;gap:5px;margin-bottom:10px}
.yt-maker .keys button{min-width:34px}
.yt-maker .keys .on,.yt-maker .parts .on{border-color:#ffd24a;color:#ffd24a}
.yt-maker .parts{display:grid;grid-template-columns:repeat(auto-fill,minmax(104px,1fr));gap:5px;margin:0 0 10px}
.yt-maker label{display:flex;align-items:center;gap:10px;font-size:12.6px;margin:7px 0}
.yt-maker label span{width:88px;flex:none}
.yt-maker label input{flex:1}
.yt-maker label small{width:54px;text-align:right;opacity:.75}`;
    function render(el, ui) {
        if (!document.getElementById('yt-maker-css')) { const st = document.createElement('style'); st.id = 'yt-maker-css'; st.textContent = css; document.head.appendChild(st); }
        if (!E.art) { const d = Y.data('emoteDraft'); E.art = d && d.art && d.art.k ? d.art : STARTS.Wave(); E.name = d && d.name || ''; }
        const A = E.art; E.at = Math.min(E.at, A.k.length - 1); let built = null; const K = () => A.k[E.at];
        const change = () => { built = null; save(); };
        const box = h('<div class="yt-maker"><div class="side"><div class="keys"></div><div class="parts"></div><div class="sl"></div></div><div class="see"></div></div>'), [keys, parts, sl] = box.querySelector('.side').children;
        const btn = (label, on, f, title) => { const b = h(`<button type="button" class="yt-btn${on ? ' on' : ''}"${title ? ` title="${esc(title)}"` : ''}>${esc(label)}</button>`); b.onclick = f; return b; };
        A.k.forEach((_, i) => keys.appendChild(btn(String(i + 1), i === E.at, () => { E.at = i; E.play = false; redo(); }, 'Pose ' + (i + 1))));
        if (A.k.length < 12) keys.appendChild(btn('Add', false, () => { A.k.splice(E.at + 1, 0, { ...K(), a: [...K().a] }); E.at++; E.play = false; change(); redo(); }, 'Another pose, starting from this one'));
        if (A.k.length > 1) keys.appendChild(btn('Delete', false, () => { A.k.splice(E.at, 1); change(); redo(); }, 'Delete this pose'));
        keys.appendChild(btn('Mirror', false, () => { const a = K().a, b = [...a]; for (const [l, r] of [[2, 4], [3, 5], [6, 8], [7, 9]]) for (const [x, y] of [[l, r], [r, l]]) { b[x * 3] = a[y * 3]; b[x * 3 + 1] = -a[y * 3 + 1]; b[x * 3 + 2] = -a[y * 3 + 2]; } for (const c of [0, 1]) { b[c * 3 + 1] = -a[c * 3 + 1]; b[c * 3 + 2] = -a[c * 3 + 2]; } K().a = b; change(); redo(); }, 'Swap left and right'));
        keys.appendChild(btn(E.play ? 'Stop' : 'Play', false, () => { E.play = !E.play; redo(); }));
        for (const [name, i] of PARTS) parts.appendChild(btn(name, i === E.part, () => { E.part = i; redo(); }));
        const slide = (label, min, max, step, get, set, say) => {
            const r = h(`<label title="Double-click to reset"><span>${esc(label)}</span><input type="range" class="yt-range" min="${min}" max="${max}" step="${step}" value="${get()}"><small>${say(get())}</small></label>`), i = r.querySelector('input');
            i.oninput = () => { set(+i.value); r.lastChild.textContent = say(+i.value); E.play = false; change(); }; r.ondblclick = () => { i.value = label === 'Time' ? 400 : 0; i.oninput(); }; sl.appendChild(r);
        };
        AXES.forEach((l, x) => slide(l, -180, 180, 5, () => K().a[E.part * 3 + x], v => { K().a[E.part * 3 + x] = v; }, v => v + '°'));
        slide('Height', -80, 80, 5, () => K().y, v => { K().y = v; }, v => (v / 100).toFixed(2));
        slide('Time', 100, 3000, 50, () => K().d, v => { K().d = v; }, v => (v / 1000).toFixed(2) + ' s');
        const wear = Y.cosmetics ? Y.cosmetics.outfit : () => ({}), one = new Float32Array(W);
        const st = Y.figure.stage({ w: 220, h: 300, yaw: 0.5, up: 0.2, box: [-1.1, 1.1, -1.1, 1.9], look: t => {
            const o = wear(); o.sway = 0.05; if (!E.play) { o.v = pose(K()); return o; }
            built = built || make(A, '', ''); const f = Math.min(t % (built.dur + (A.loop ? 0 : 0.6)), built.dur - 0.001) * FPS, i = Math.floor(f); between(built.v.subarray(i * W, i * W + W), built.v.subarray((i + 1) * W, (i + 2) * W), f - i, one, 0); o.v = one; return o;
        } });
        box.querySelector('.see').appendChild(st.cv); el.appendChild(box);
        const s = ui.section(''); s.style.marginTop = '14px';
        const r = h('<div class="yt-row"><div class="yt-l"><b>Name</b></div><input class="yt-in" type="text" maxlength="24" placeholder="My emote" style="width:220px"></div>'), i = r.querySelector('input'); i.value = E.name; i.oninput = () => { E.name = i.value; save(); };
        s.rows.append(r, ui.toggleRow({ label: 'Repeat', desc: 'Goes from the last pose back to the first.', get: () => A.loop, set: v => { A.loop = v; change(); } }),
            ui.buttonsRow('Start over', '', Object.keys(STARTS).map(n => ({ label: n, onClick: () => { if (!confirm('Throw this one away and start over?')) return; E.art = STARTS[n](); E.at = 0; E.play = n !== 'Empty'; save(); redo(); } }))),
            ui.buttonsRow('Use it in game', Y.own.P.on ? 'Venin looks at it first. After that it is on your emote wheel and everybody sees it.' : 'You can try this out, but using it needs Yeti+.', [Y.own.P.on ? { label: 'Send', kind: 'go', onClick: () => { if (confirm(Y.own.RULES)) Y.own.send('emote', E.name.trim() || 'My emote', { k: A.k, loop: A.loop }); } } : { label: 'Yeti+', onClick: () => Y.menu.open('plus') }]));
        el.appendChild(s);
    }
    Y.menu.addPage({ id: 'emotemaker', label: 'Emote Maker', icon: 'pen', color: '#ffd24a', order: 45.5, render });
    Y.emoteMaker = { make };
    Y.emit('own-art', { kind: 'emote' });
})();
