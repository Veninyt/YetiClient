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
    if (!Y || Y.editor || !Y.figure) return;
    const { h, esc } = Y, F = Y.figure;
    const G = () => Y.game();
    const read = (k, d) => { try { return Object.assign(d, JSON.parse(localStorage.getItem(k) || '{}')); } catch (e) { return d; } };
    const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { Y.toast('There is no space left to save this'); return false; } };
    const canvas = (w, hh) => { const c = document.createElement('canvas'); c.width = w; c.height = hh || w; const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingEnabled = false; return x; };
    const picture = url => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = () => rej(new Error('Could not open that picture')); i.src = url; });
    function choose(accept, use) {
        const inp = document.createElement('input'); inp.type = 'file'; inp.accept = accept;
        inp.onchange = async () => {
            const f = inp.files && inp.files[0]; if (!f) return;
            const url = URL.createObjectURL(f);
            try { await use(await picture(url), f.name.replace(/\.\w+$/, '').slice(0, 24)); } catch (e) { Y.toast(e.message || 'Could not open that picture'); }
            URL.revokeObjectURL(url);
        };
        inp.click();
    }
    function download(cv, name) {
        cv.toBlob(b => { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = (name.replace(/[^\w -]/g, '').trim() || 'picture') + '.png'; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 2e4); }, 'image/png');
    }

    const PEN = { tool: 'pen', size: 1, color: '#3f8fd6', mirror: true };
    const TOOLS = [['pen', 'Draw'], ['erase', 'Erase'], ['fill', 'Fill'], ['drop', 'Pick a color (or right click)'], ['sun', 'Lighter'], ['moon', 'Darker']];
    const COLORS = ['#ffffff', '#c9ced6', '#8b919c', '#4e535e', '#24262c', '#0c0d10', '#f3c9a5', '#d79a6c', '#a5683f', '#6b3f24', '#3d2314', '#f7e08a', '#f2b91f', '#e8762b', '#d43a34', '#8c1d24', '#f08bb4', '#a653c9', '#5c2f91', '#2b3f9e', '#3f8fd6', '#6fd3e3', '#2f9e8a', '#4caf3f', '#256b2c'];
    const recent = () => Y.data('editorColors') || [];
    const toRgb = c => [1, 3, 5].map(i => parseInt(c.slice(i, i + 2), 16));
    const toHex = (r, g, b) => '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('');

    function board(o) {
        const all = canvas(o.n), b = { n: o.n, img: all.createImageData(o.n, o.n), all, undo: [], redo: [], el: null, over: null };
        const area = o.area || (() => 0), at = (x, y) => (y * b.n + x) * 4;
        let last = null, before = null, touched = null;
        const inside = (x, y) => x >= 0 && y >= 0 && x < b.n && y < b.n && area(x, y) >= 0, solid = p => !!(o.solid && o.solid(p[0], p[1]));
        let under = false;
        function put(x, y) {
            const i = at(x, y), d = b.img.data;
            if (PEN.tool === 'erase') { d[i] = d[i + 1] = d[i + 2] = d[i + 3] = 0; return; }
            if (PEN.tool === 'pen') { const c = toRgb(PEN.color); d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255; return; }
            if (touched.has(i) || !d[i + 3]) return;
            touched.add(i);
            for (let k = 0; k < 3; k++) d[i + k] = PEN.tool === 'sun' ? d[i + k] * 1.08 + 7 : d[i + k] * 0.88;
        }
        function both(x, y, f) { f(x, y); if (PEN.mirror && o.twin) { const t = o.twin(x, y); if (t) f(t[0], t[1]); } }
        function dot(x, y) {
            const s = PEN.size, a = area(x, y), from = -Math.floor((s - 1) / 2);
            for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) { const px = x + from + i, py = y + from + j; if (inside(px, py) && area(px, py) === a) both(px, py, put); }
        }
        function flood(x, y) {
            const d = b.img.data, u = new Uint32Array(d.buffer), old = u[y * b.n + x], c = toRgb(PEN.color), now = new Uint32Array(new Uint8ClampedArray([...c, 255]).buffer)[0], a = area(x, y), todo = [[x, y]];
            if (old === now) return;
            while (todo.length) { const [p, q] = todo.pop(); if (!inside(p, q) || area(p, q) !== a || u[q * b.n + p] !== old) continue; u[q * b.n + p] = now; todo.push([p + 1, q], [p - 1, q], [p, q + 1], [p, q - 1]); }
        }
        b.color = (x, y) => { const i = at(x, y), d = b.img.data; return d[i + 3] ? toHex(d[i], d[i + 1], d[i + 2]) : ''; };
        b.pick = p => { const c = p && b.color(p[0], p[1]); if (c) { PEN.color = c; if (PEN.tool === 'drop' || PEN.tool === 'erase') PEN.tool = 'pen'; bar(); } };
        b.start = p => {
            if (!p || !inside(p[0], p[1])) return;
            if (PEN.tool === 'drop') { b.pick(p); return; }
            under = solid(p);
            if (PEN.tool === 'erase' && under) { Y.toast('Only the outer layer can be see-through'); return; }
            before = b.img.data.slice(); touched = new Set(); last = p;
            if (PEN.tool === 'fill') both(p[0], p[1], flood); else dot(p[0], p[1]);
            b.draw();
        };
        b.move = p => {
            if (!before || PEN.tool === 'fill' || !p || !inside(p[0], p[1]) || solid(p) !== under || (last && p[0] === last[0] && p[1] === last[1])) return;
            const same = last && area(last[0], last[1]) === area(p[0], p[1]), n = same ? Math.max(Math.abs(p[0] - last[0]), Math.abs(p[1] - last[1])) : 1;
            for (let i = 1; i <= n; i++) dot(same ? Math.round(last[0] + (p[0] - last[0]) * i / n) : p[0], same ? Math.round(last[1] + (p[1] - last[1]) * i / n) : p[1]);
            last = p; b.draw();
        };
        b.end = () => {
            if (!before) return;
            b.undo.push(before); if (b.undo.length > 80) b.undo.shift(); b.redo = []; before = last = null;
            if (PEN.tool === 'pen' || PEN.tool === 'fill') { const r = [PEN.color, ...recent().filter(c => c !== PEN.color && !COLORS.includes(c))].filter(c => !COLORS.includes(c)).slice(0, 10); if (r.join() !== recent().join()) { Y.data('editorColors', r); bar(); } }
            steps(); o.changed();
        };
        b.back = (from, to) => { const d = b[from].pop(); if (!d) return; b[to].push(b.img.data.slice()); b.img.data.set(d); b.draw(); steps(); o.changed(); };
        b.set = (src, keep) => { if (keep) b.undo.push(b.img.data.slice()); else { b.undo = []; b.redo = []; } all.clearRect(0, 0, b.n, b.n); all.drawImage(src, 0, 0, b.n, b.n); b.img = all.getImageData(0, 0, b.n, b.n); b.draw(); steps(); };

        b.flat = (w, hh) => {
            const c = canvas(1), cv = c.canvas; b.el = cv; b.room = [w, hh]; b.c = c;
            cv.className = 'yt-board';
            const where = e => { const r = cv.getBoundingClientRect(), v = o.view(); return [v[0] + Math.floor((e.clientX - r.left) / r.width * v[2]), v[1] + Math.floor((e.clientY - r.top) / r.height * v[3])]; };
            let down = false;
            cv.oncontextmenu = e => { e.preventDefault(); b.pick(where(e)); };
            cv.onpointerdown = e => { if (e.button) return; e.preventDefault(); cv.setPointerCapture(e.pointerId); down = true; b.start(where(e)); };
            cv.onpointermove = e => { const p = where(e); if (!b.over || p[0] !== b.over[0] || p[1] !== b.over[1]) { b.over = p; if (down) b.move(p); b.draw(); } };
            cv.onpointerup = cv.onpointercancel = () => { if (down) { down = false; b.end(); } };
            cv.onpointerleave = () => { b.over = null; b.draw(); };
            return cv;
        };
        b.draw = () => {
            all.putImageData(b.img, 0, 0); if (o.drawn) o.drawn();
            if (!b.el) return;
            const [vx, vy, vw, vh] = o.view(), k = Math.max(4, Math.floor(Math.min(b.room[0] / vw, b.room[1] / vh))), c = b.c;
            if (b.el.width !== vw * k || b.el.height !== vh * k) { b.el.width = vw * k; b.el.height = vh * k; c.imageSmoothingEnabled = false; }
            c.clearRect(0, 0, vw * k, vh * k);
            const half = k / 2;
            for (let y = 0; y < vh; y++) for (let x = 0; x < vw; x++) {
                if (area(vx + x, vy + y) < 0) continue;
                c.fillStyle = '#5b606c'; c.fillRect(x * k, y * k, k, k); c.fillStyle = '#6b707d'; c.fillRect(x * k, y * k, half, half); c.fillRect(x * k + half, y * k + half, half, half);
            }
            const below = o.below && o.below(); if (below) { c.globalAlpha = 0.35; c.drawImage(all.canvas, below[0], below[1], vw, vh, 0, 0, vw * k, vh * k); c.globalAlpha = 1; }
            c.drawImage(all.canvas, vx, vy, vw, vh, 0, 0, vw * k, vh * k);
            for (let y = 0; y < vh; y++) for (let x = 0; x < vw; x++) {
                const a = area(vx + x, vy + y); if (a < 0) continue;
                c.fillStyle = 'rgba(0,0,0,.16)'; c.fillRect(x * k + k - 1, y * k, 1, k); c.fillRect(x * k, y * k + k - 1, k, 1);
                c.fillStyle = 'rgba(255,255,255,.75)';
                if (x && o.area && area(vx + x - 1, vy + y) !== a) c.fillRect(x * k - 1, y * k, 2, k);
                if (y && o.area && area(vx + x, vy + y - 1) !== a) c.fillRect(x * k, y * k - 1, k, 2);
            }
            if (o.names) o.names(c, k);
            if (b.over && inside(b.over[0], b.over[1])) {
                const s = PEN.tool === 'fill' || PEN.tool === 'drop' ? 1 : PEN.size, f = -Math.floor((s - 1) / 2), box = (x, y, n) => { c.strokeStyle = '#000'; c.strokeRect((x - vx) * k + 0.5, (y - vy) * k + 0.5, n * k - 1, n * k - 1); c.strokeStyle = '#fff'; c.strokeRect((x - vx) * k + 1.5, (y - vy) * k + 1.5, n * k - 3, n * k - 3); };
                c.lineWidth = 1; box(b.over[0] + f, b.over[1] + f, s);
                const t = PEN.mirror && o.twin && o.twin(b.over[0], b.over[1]); if (t && (t[0] !== b.over[0] || t[1] !== b.over[1])) box(t[0], t[1], 1);
            }
        };
        return b;
    }

    let now = null, barEl = null, colEl = null, stepEl = null;
    const small = (icon, tip, on, go) => { const b = h(`<button type="button" class="yt-btn sm${on ? ' go' : ''}" title="${tip}">${Y.icon(icon, '#fff', 14)}</button>`); b.onclick = go; return b; };
    function steps() { if (stepEl && now) { stepEl[0].disabled = !now.undo.length; stepEl[1].disabled = !now.redo.length; } }
    function bar() {
        if (barEl) {
            barEl.innerHTML = '';
            for (const [id, tip] of TOOLS) barEl.appendChild(small(id, tip, PEN.tool === id, () => { PEN.tool = id; bar(); }));
            barEl.appendChild(h('<i></i>'));
            for (const n of [1, 2, 3, 4]) { const b = h(`<button type="button" class="yt-btn sm${PEN.size === n ? ' go' : ''}" title="Brush size ${n}"><b style="width:${n * 3 + 1}px;height:${n * 3 + 1}px"></b></button>`); b.onclick = () => { PEN.size = n; bar(); }; barEl.appendChild(b); }
            if (V.tab === 'skin' || V.tab === 'armor') { barEl.appendChild(h('<i></i>')); barEl.appendChild(small('mirror', 'Draw on both sides at once', PEN.mirror, () => { PEN.mirror = !PEN.mirror; bar(); })); }
            barEl.appendChild(h('<i></i>'));
            stepEl = [small('undo', 'Undo (Ctrl+Z)', false, () => now.back('undo', 'redo')), small('redo', 'Redo (Ctrl+Y)', false, () => now.back('redo', 'undo'))];
            barEl.append(...stepEl); steps();
        }
        if (colEl) {
            colEl.innerHTML = '';
            const inp = h(`<input type="color" class="yt-color" title="Pick any color" value="${PEN.color}">`);
            inp.oninput = () => { PEN.color = inp.value; if (PEN.tool !== 'fill') PEN.tool = 'pen'; for (const x of colEl.querySelectorAll('.on')) x.classList.remove('on'); }; inp.onchange = bar;
            colEl.appendChild(inp);
            for (const c of [...COLORS, ...recent()]) { const b = h(`<button type="button" class="${c === PEN.color ? 'on' : ''}" style="background:${c}" title="${c}"></button>`); b.onclick = () => { PEN.color = c; if (PEN.tool !== 'fill') PEN.tool = 'pen'; bar(); }; colEl.appendChild(b); }
        }
    }
    window.addEventListener('keydown', e => {
        if (!(e.ctrlKey || e.metaKey) || !now || !now.el || !now.el.isConnected || /^(INPUT|TEXTAREA)$/.test((e.target || {}).tagName) && e.target.type !== 'color') return;
        const k = e.key.toLowerCase(); if (k !== 'z' && k !== 'y') return;
        e.preventDefault(); e.stopImmediatePropagation();
        if (k === 'y' || e.shiftKey) now.back('redo', 'undo'); else now.back('undo', 'redo');
    }, true);

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    const PARTS = { head: ['Head', 0, 0, 8, 8, 8, 32, 0, 'head'], body: ['Body', 16, 16, 8, 12, 4, 16, 32, 'body'], armR: ['Right arm', 40, 16, 4, 12, 4, 40, 32, 'armL'], armL: ['Left arm', 32, 48, 4, 12, 4, 48, 48, 'armR'], legR: ['Right leg', 0, 16, 4, 12, 4, 0, 32, 'legL'], legL: ['Left leg', 16, 48, 4, 12, 4, 0, 48, 'legR'] };
    const SIDES = ['front', 'back', 'left', 'right', 'top', 'bottom'], ids = Object.keys(PARTS);
    const width = (p, slim) => slim && p.startsWith('arm') ? 3 : PARTS[p][3];
    const side = (p, outer, s, slim) => { const q = PARTS[p]; return F.rect(s, outer ? q[6] : q[1], outer ? q[7] : q[2], width(p, slim), q[4], q[5]); };
    let areas = null, twins = null;
    function layout(slim) {
        areas = new Int16Array(4096).fill(-1); twins = new Int32Array(4096).fill(-1);
        ids.forEach((p, i) => { for (const outer of [0, 1]) SIDES.forEach((s, j) => {
            const [x, y, w, hh] = side(p, outer, s, slim), other = side(PARTS[p][8], outer, s === 'left' ? 'right' : s === 'right' ? 'left' : s, slim);
            for (let b = 0; b < hh; b++) for (let a = 0; a < w; a++) { const k = (y + b) * 64 + x + a; areas[k] = i * 12 + outer * 6 + j; twins[k] = (other[1] + b) * 64 + other[0] + w - 1 - a; }
        }); });
    }
    const S = read('yeti.skins', { on: '', open: '', list: [] });
    const saveSkins = () => write('yeti.skins', S);
    const V = { tab: 'skin', part: 'head', outer: 0, hide: false, q: '', item: '' };
    let cur = null, sk = null, later = 0;
    const isSlim = c => [[50, 16, 2, 4], [54, 20, 2, 12], [42, 48, 2, 4], [46, 52, 2, 12]].every(r => { const d = c.getImageData(...r).data; for (let i = 3; i < d.length; i += 4) if (d[i]) return false; return true; });
    function changeArms(src, slim) {
        const out = canvas(64); out.drawImage(src, 0, 0);
        for (const p of ['armR', 'armL']) for (const o of [0, 1]) { const q = PARTS[p]; out.clearRect(q[o ? 6 : 1], q[o ? 7 : 2], 16, 16); for (const s of SIDES) { const a = side(p, o, s, !slim), b = side(p, o, s, slim); out.drawImage(src, a[0], a[1], Math.min(a[2], b[2]), a[3], b[0], b[1], Math.min(a[2], b[2]), b[3]); if (b[2] > a[2]) out.drawImage(src, a[0] + a[2] - 1, a[1], 1, a[3], b[0] + a[2], b[1], 1, b[3]); } }
        return out.canvas;
    }
    const board64 = () => sk || (sk = board({
        n: 64, area: (x, y) => areas[y * 64 + x], solid: (x, y) => areas[y * 64 + x] % 12 < 6,
        twin: (x, y) => { const t = twins[y * 64 + x]; return t < 0 ? null : [t % 64, Math.floor(t / 64)]; },
        view: () => { const q = PARTS[V.part]; return [q[V.outer ? 6 : 1], q[V.outer ? 7 : 2], 2 * (width(V.part, cur && cur.slim) + q[5]), q[4] + q[5]]; },
        below: () => V.outer ? [PARTS[V.part][1], PARTS[V.part][2]] : null,
        names(c, k) {
            const q = PARTS[V.part], w = width(V.part, cur && cur.slim), d = q[5];
            c.font = `${Math.max(9, Math.min(13, k * 0.8))}px 'Miniblox-Regular',sans-serif`; c.fillStyle = '#c4cad6'; c.textBaseline = 'middle';
            c.textAlign = 'right'; c.fillText('Top', d * k - 7, d * k * 0.5); c.textAlign = 'left'; c.fillText('Bottom', (d + 2 * w) * k + 7, d * k * 0.5);
        },
        drawn() { F.fresh(sk.all.canvas); },
        changed() { if (!cur) return; cur.png = sk.all.canvas.toDataURL(); clearTimeout(later); later = setTimeout(() => { saveSkins(); if (S.on === cur.id) putOn(); tiles(); }, 500); }
    }));
    async function openSkin(id) {
        const s = S.list.find(x => x.id === id); if (!s) { cur = null; return; }
        clearTimeout(later); const im = await picture(s.png);
        cur = s; S.open = id; layout(s.slim); board64().set(im); saveSkins();
    }
    async function addSkin(cv, name, slim) {
        if (S.list.length >= 24) { Y.toast('That is the most you can keep, delete one first'); return; }
        const names = new Set(S.list.map(x => x.name)); let n = name, i = 2; while (names.has(n)) n = name + ' ' + i++;
        const s = { id: Date.now().toString(36), name: n, slim: !!slim, png: cv.toDataURL() };
        S.list.push(s); if (!saveSkins()) { S.list.pop(); return; }
        await openSkin(s.id); redraw();
    }
    async function fromMine() {
        const m = Y.skins(), id = F.skinId(); if (!m || !id) { Y.toast('Miniblox is still loading, try again'); return; }
        if (!m.skins[id] && m.downloadSkin) await m.downloadSkin(id);
        const s = m.skins[id], im = s && s.atlas && s.atlas.image; if (!im || !im.width) { Y.toast('Could not read your skin, try again'); return; }
        const c = canvas(64); c.drawImage(F.square(im), 0, 0, 64, 64);
        await addSkin(c.canvas, 'My skin', !!s.skinny);
    }
    function blank() {
        const c = canvas(64), paint = (x, y, w, hh, col) => { const [r, g, b] = toRgb(col); for (let j = 0; j < hh; j++) for (let i = 0; i < w; i++) { const n = (Math.random() - 0.5) * 12; c.fillStyle = `rgb(${r + n},${g + n},${b + n})`; c.fillRect(x + i, y + j, 1, 1); } };
        for (const p of ids) for (const s of SIDES) { const r = side(p, 0, s, false); paint(...r, p.startsWith('leg') ? '#46505f' : p === 'head' ? '#d9a37c' : '#b8493f'); if (p.startsWith('arm') && s !== 'top') { if (s === 'bottom') paint(...r, '#d9a37c'); else paint(r[0], r[1] + 5, r[2], r[3] - 5, '#d9a37c'); } if (p.startsWith('leg') && s !== 'top') { if (s === 'bottom') paint(...r, '#3a3d47'); else paint(r[0], r[1] + 10, r[2], 2, '#3a3d47'); } if (p === 'head') { if (s === 'top') paint(...r, '#a8703a'); else if (s === 'back') paint(r[0], r[1], 8, 6, '#a8703a'); else if (s !== 'bottom') paint(r[0], r[1], 8, 2, '#a8703a'); } }
        c.fillStyle = '#ffffff'; c.fillRect(9, 12, 1, 1); c.fillRect(14, 12, 1, 1); c.fillStyle = '#3f6b46'; c.fillRect(10, 12, 1, 1); c.fillRect(13, 12, 1, 1); c.fillStyle = '#8f5b44'; c.fillRect(11, 14, 2, 1);
        return c.canvas;
    }
    const openFile = () => choose('image/png', async (im, name) => {
        const w = im.naturalWidth, hh = im.naturalHeight;
        if (w % 64 || (hh !== w && hh !== w / 2)) throw new Error(`A skin is 64x64, this picture is ${w}x${hh}`);
        const c = canvas(64); c.drawImage(F.square(im), 0, 0, 64, 64); if (w > 64) Y.toast('It was made smaller, the editor works with 64x64');
        await addSkin(c.canvas, name || 'Skin', isSlim(c));
    });

    let worn = null, count = 0;
    async function putOn() {
        const my = ++count, d = mod._on ? S.list.find(x => x.id === S.on) : null;
        if (!d) { worn = null; Y.skin.paint(null); return; }
        const im = await picture(d.png); if (my !== count) return;
        const c = canvas(64); c.drawImage(im, 0, 0); Y.skin.paint({ cv: c.canvas, slim: d.slim, id: worn ? worn.id : '' });
        const m = Y.skins(); if (!m || !m.loadSkinFromUrl) return;
        const id = 'yeti-own-' + my; await m.loadSkinFromUrl(id, d.png);
        if (my !== count) { m.invalidateSkin(id); return; }
        if (!m.skins[id]) return;
        m.skins[id].skinny = !!d.slim;
        const old = worn; worn = { id }; Y.skin.paint({ cv: c.canvas, slim: d.slim, id });
        if (old) setTimeout(() => { try { m.invalidateSkin(old.id); } catch (e) {} }, 2000);
    }
    Y.on('tick', () => { if (!worn && mod._on && S.on && Y.skins() && !putOn.tried) { putOn.tried = true; putOn(); } });
    const wearIt = id => { S.on = id; saveSkins(); if (id && (Y.data('equip') || {}).skin) Y.cosmetics.wearSkin(''); };
    Y.on('equip', k => { if (k === 'skin' && S.on && (Y.data('equip') || {}).skin) { wearIt(''); putOn(); } });

    const I = read('yeti.items', { pics: {}, named: [], armor: {}, names: {} }), MOST = 60;
    const tidy = s => s.replace(/\\/g, '').replace(/\s+/g, ' ').trim(), plain = name => tidy(Y.strip(name)).toLowerCase();
    const also = name => tidy(Y.bareText(name)).toLowerCase(), same = (a, b) => plain(a) === plain(b) || also(a) === also(b);
    let art = null, artKey = 0;
    const flipped = im => { const c = canvas(im.width, im.height); c.translate(im.width, 0); c.scale(-1, 1); c.drawImage(im, 0, 0); return c.canvas; };
    async function loadArt() {
        const my = ++artKey, pics = new Map(), names = new Map(), hands = new Map(), armor = new Map();
        const add = async (n, url) => { try { pics.set(n, await picture(url)); return true; } catch (e) { return false; } };
        if (mod._on) {
            for (const [n, url] of Object.entries(I.pics)) await add(n, url);
            for (const [i, d] of I.named.entries()) {
                const t = 'yeti_item_' + i; if (!await add(t, d.png)) continue;
                for (const n of d.items) { const to = d.tex === n + HAND ? hands : names; if (!to.has(n)) to.set(n, new Map()); const by = to.get(n), k = also(d.name); by.set(plain(d.name), t); if (k && !by.has(k)) by.set(k, t); }
                if (d.items.includes('fishing_rod')) pics.set(t + '_hand', flipped(pics.get(t)));
            }
            for (const [n, url] of Object.entries(I.armor)) { const [, m, i] = /^(.+)_layer_([12])$/.exec(n); armor.set(m, { ...armor.get(m), ['layer' + i]: url }); }
            if (pics.size) await itemsReady();
            for (const n of alone()) if (names.has(n) && !pics.has(n)) await add(n, usual[n].icon);
            for (const n of spears()) if (names.has(n) || hands.has(n) || pics.has(n + HAND)) {
                if (!pics.has(n)) await add(n, usual[n].icon);
                if (!pics.has(n + HAND)) await add(n + HAND, usual[n].inHand);
            }
        }
        if (my !== artKey) return;
        art = pics.size || armor.size ? { key: String(my), pics, names, hands, armor } : null;
        if (Y.packs && Y.packs.stack) await Y.packs.stack.apply();
    }
    async function itemsReady() { for (let i = 0; i < 60 && Y.items.state !== 'ready'; i++) { Y.items.load(); await new Promise(r => setTimeout(r, 500)); } }

    const HAND = '_in_hand';
    let files = null, usual = {};
    function alone() {
        if (!files && Y.items.state === 'ready') {
            let list = null;
            Object.defineProperty(Object.prototype, 'yeti?', { configurable: true, get() { list = this; } });
            try { Y.items.describe({ item: { name: 'yeti?' } }); } catch (e) {} finally { delete Object.prototype['yeti?']; }
            files = list && Object.values(list).every(f => f && typeof f.icon === 'string') ? list : {}; usual = { ...files };
        }
        return Object.keys(usual).filter(n => !usual[n].inHand);
    }
    const spears = () => { alone(); return Object.keys(usual).filter(n => usual[n].inHand); };
    const held = () => /getItemMesh/.test(new Error().stack);

    const asking = new Set(); let bows = null;
    const warm = n => { try { const st = new Y.items.ItemStack(Y.items.registry.getItemByName(n)); Y.items.draw(canvas(16), 0, 0, st, 16, false); } catch (e) {} };
    const textureOf = (by, st) => { const n = st && st.data && st.data.display && st.data.display.Name; return n && (by.get(plain(n)) || by.get(also(n))) || ''; };
    function useArt(a) {
        for (const x of asking) { delete x.getRenderLayers; delete x.getTextureName; }
        asking.clear();
        for (const n of alone()) if (a && a.pics.has(n)) delete files[n]; else files[n] = usual[n];
        for (const n of spears()) if (!a || !a.pics.has(n)) files[n] = usual[n]; else if (a.pics.has(n + HAND)) delete files[n]; else { files[n] = { icon: I.pics[n], inHand: usual[n].inHand }; warm(n); }
        if (bows) bows();
        if (a && Y.items.state === 'ready') for (const n of spears()) {
            if (!a.pics.has(n + HAND)) continue;
            const x = Y.items.registry.getItemByName(n), icon = st => a.names.has(n) && textureOf(a.names.get(n), st) || n, hand = st => a.hands.has(n) && textureOf(a.hands.get(n), st) || n + HAND;
            x.getTextureName = icon; x.getRenderLayers = st => [{ texture: held() ? hand(st) : icon(st) }]; asking.add(x);
        }
        if (!a || !a.names.size || Y.items.state !== 'ready') return;
        const get = n => Y.items.registry.getItemByName(n);
        for (const [n, by] of a.names) {
            const x = get(n); if (!x || asking.has(x)) continue;
            const layers = x.getRenderLayers, tex = x.getTextureName, hand = n === 'fishing_rod' ? '_hand' : '';
            x.getRenderLayers = function (st) { let t = textureOf(by, st); if (t && hand && held()) t += hand; return t ? [st.data.color ? { texture: t, tint: 0xffffff } : { texture: t }] : layers.apply(this, arguments); };
            x.getTextureName = function (st) { return textureOf(by, st) || tex.apply(this, arguments); };
            asking.add(x);
        }
        const bow = get('bow'), rod = get('fishing_rod'), B = bow && bow.constructor.BOW_TEXTURES, R = rod && rod.constructor, P = Y.items.ItemStack.prototype;
        if (!Array.isArray(B) || !(a.names.has('bow') || a.names.has('fishing_rod'))) return;
        const was = B.slice(), cast = R.CAST_TEXTURE, clone = P.clone, set = (t, c) => { was.forEach((v, i) => { B[i] = t || v; }); R.CAST_TEXTURE = c || cast; };
        P.clone = function () {
            if (this.item === bow || this.item === rod) { const by = a.names.get(this.item.name), t = by ? textureOf(by, this) : ''; if (this.item === bow) set(t); else set('', t && t + '_hand'); }
            return clone.apply(this, arguments);
        };
        bows = () => { P.clone = clone; set(); bows = null; };
    }
    Y.itemArt = { now: () => art, use: useArt };

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    const real = new Map(), usualName = (x, st) => String((real.get(x) || x.getDisplayName).call(x, st) || x.name.replace(/_/g, ' '));
    async function rename() {
        const all = mod._on ? Object.entries(I.names) : [];
        if (all.length) await itemsReady();
        for (const x of real.keys()) delete x.getDisplayName;
        real.clear();
        if (Y.items.state !== 'ready') return;
        for (const [n, name] of all) { const x = Y.items.registry.getItemByName(n); if (!x) continue; real.set(x, x.getDisplayName); x.getDisplayName = () => name; }
    }

    const sides = b => { try { const t = b.getInventoryModel().textures || {}; return [...new Set(Object.values(t).map(v => { for (let i = 0; i < 5 && v && v[0] === '#'; i++) v = t[v.slice(1)]; return v; }))].filter(v => v && !/_overlay$/.test(v)); } catch (e) { return []; } };
    let list = null;
    async function items() {
        if (list) return list;
        const it = Y.items, out = new Map(), key = (x, y, w) => [x, y, w].map(v => v.toFixed(2)).join(), share = (v, w) => v / (1024 - w) * 100;
        const flat = (await Y.packs.stack.frames()).filter(f => f.w === f.h && f.w <= 64), at = new Map(flat.map(f => [key(share(f.x, f.w), share(f.y, f.w), 102400 / f.w), f.n])), known = new Set(flat.map(f => f.n)), own = alone();
        const names = it.registry.nameToItem instanceof Map ? [...it.registry.nameToItem.keys()] : Object.keys(it.registry.nameToItem);
        for (const name of names) {
            try {
                const x = it.registry.getItemByName(name), st = new it.ItemStack(x), T = it.describe(st); if (!T) continue;
                let tex = '', only = false; const label = Y.strip(usualName(x, st));
                if (usual[name] && usual[name].inHand) {
                    out.set(name, { name, tex: name, only, items: [name], at: 0, label, pair: name + HAND });
                    out.set(name + HAND, { name, tex: name + HAND, only, items: [name], at: 0, label: label + ' in your hand', pair: name });
                    continue;
                }
                if (own.includes(name)) tex = name;
                else if (T.kind === 'atlas') tex = at.get(key(...T.backgroundPosition.split(' ').map(parseFloat), parseFloat(T.backgroundSize)));
                else if (T.kind === 'canvas' && !x.isItemBlock()) { const l = x.getRenderLayers(st); if (l.every(o => known.has(o.texture))) { only = l.length > 1 || l[0].tint != null; tex = only ? '*' + name : l[0].texture; } }
                else if (T.kind === 'canvas' && !x.drawAsBlock()) { const n = x.getTextureName(st); if (known.has(n)) tex = n; }
                else if (x.block && known.size) {
                    for (const n of sides(x.block)) {
                        if (!known.has(n)) continue;
                        if (out.has(n)) { out.get(n).items.push(name); continue; }
                        const o = it.registry.getItemByName(n);
                        out.set(n, { name, tex: n, only, items: [name], at: 0, block: true, label: o ? Y.strip(usualName(o, new it.ItemStack(o))) : n.replace(/_/g, ' ').replace(/\b[a-z]/g, c => c.toUpperCase()) });
                    }
                    continue;
                }
                if (!tex) continue;
                if (out.has(tex)) { out.get(tex).items.push(name); continue; }
                const first = [/sword|^mace/, /bow$|trident|shield/, /axe|shovel|hoe|rod|shears|flint/, /helmet|chestplate|leggings|boots|elytra/].findIndex(r => r.test(name));
                out.set(tex, { name, tex, only, items: [name], at: first >= 0 ? first : /spawn_egg/.test(name) ? 10 : x.block ? 9 : 5, label });
            } catch (e) {}
        }
        return (list = [...out.values()].sort((a, b) => a.at - b.at));
    }
    let it = null, itBoards = {}, itOpen = null, dirty = null;
    const keyOf = (x, as) => x.tex + '|' + plain(as || ''), called = x => I.named.filter(d => d.tex === x.tex);
    const saved = x => x.as ? (called(x).find(d => same(d.name, x.as)) || {}).png : I.pics[x.tex];
    async function normal(x) {
        if (x.only) { const c = canvas(Y.packs.stack.on.length ? 32 : 16); Y.items.draw(c, 0, 0, new Y.items.ItemStack(Y.items.registry.getItemByName(x.name)), c.canvas.width, false); return c.canvas; }
        if (x.pair) return picture(usual[x.name][x.tex === x.name ? 'icon' : 'inHand']);
        return alone().includes(x.tex) ? picture(usual[x.tex].icon) : Y.packs.stack.plain(x.tex);
    }
    async function openItem(x, as) {
        if (x.only && !as && called(x).length) as = called(x)[0].name;
        const o = { ...x, as: as || '', key: keyOf(x, as) }; itOpen = o; V.item = o.key;
        if (o.only && !as) { redraw(); return; }
        const url = saved(o) || I.pics[o.tex], pic = url ? await picture(url) : await normal(o); if (itOpen !== o) return;
        useItem(pic); redraw();
    }
    function useItem(pic, keep) {
        const size = Math.max(pic.width, pic.height), n = size <= 16 ? 16 : size <= 32 ? 32 : 64;
        if (keep && it && it.n === n) { it.set(pic, true); return; }
        it = itBoards[n] || (itBoards[n] = board({ n, view: () => [0, 0, n, n], drawn() { if (preview) preview(); }, changed() { dirty = it.undo.length || saved(itOpen) ? itOpen : null; } }));
        it.set(pic);
    }
    let preview = null;
    async function keepItem(url, x = itOpen) {
        const before = { ...I, pics: { ...I.pics }, named: I.named.slice() }, i = x.as ? I.named.findIndex(d => d.tex === x.tex && same(d.name, x.as)) : -1; if (dirty === x) dirty = null;
        if (!x.as) { if (url) I.pics[x.tex] = url; else delete I.pics[x.tex]; }
        else if (!url) { if (i >= 0) I.named.splice(i, 1); }
        else if (i >= 0) I.named[i] = { ...I.named[i], png: url };
        else if (I.named.length >= MOST) { Y.toast('That is the most names you can have, delete one first'); return false; }
        else I.named.push({ tex: x.tex, items: x.items, name: x.as, png: url });
        if (!write('yeti.items', I)) { Object.assign(I, before); return false; }
        if (url && !mod._on) Y.mods.setOn(mod, true);
        await loadArt(); return true;
    }
    async function useDrawing() { useArmor(); const x = dirty; if (x && it && await keepItem(it.all.canvas.toDataURL(), x)) Y.toast((x.as ? `${x.label} "${tidy(Y.strip(x.as))}"` : x.label) + ' is changed in the game now'); }
    Y.on('menu', open => { if (!open) useDrawing(); });
    Y.on('tick', () => { if (dirty && !(box && box.isConnected && /item|block/.test(V.tab)) || unworn && !(box && box.isConnected && V.tab === 'armor')) useDrawing(); });

    const PIECES = { helmet: ['Helmet', 1, [0, 0, 32, 16], [[0, 0, 8, 8, 8]]], chestplate: ['Chestplate', 1, [16, 16, 40, 16], [[16, 16, 8, 12, 4], [40, 16, 4, 12, 4]]], leggings: ['Leggings', 2, [0, 16, 40, 16], [[0, 16, 4, 12, 4], [16, 16, 8, 12, 4]]], boots: ['Boots', 1, [0, 16, 16, 16], [[0, 16, 4, 12, 4]]] };
    const boxSide = (s, b) => F.rect(s, b[0], b[1], b[2], b[3], b[4]), across = s => s === 'left' ? 'right' : s === 'right' ? 'left' : s;
    const A = { mat: 'iron', piece: 'chestplate', key: '', pics: [], b: null, areas: null, twins: null }; let unworn = '';
    const armorKey = i => `${A.mat}_layer_${i}`, mats = () => Object.keys((Y.skins() || {}).armor || {});
    function cut() {
        A.areas = new Int16Array(4096).fill(-1); A.twins = new Int32Array(4096).fill(-1);
        PIECES[A.piece][3].forEach((q, i) => SIDES.forEach((s, j) => {
            const [x, y, w, hh] = boxSide(s, q), other = boxSide(across(s), q);
            for (let b = 0; b < hh; b++) for (let a = 0; a < w; a++) { A.areas[(y + b) * 64 + x + a] = i * 6 + j; A.twins[(y + b) * 64 + x + a] = (other[1] + b) * 64 + other[0] + w - 1 - a; }
        }));
    }
    async function armorPic(i) {
        const c = canvas(64), url = I.armor[armorKey(i)], m = Y.skins().armor[A.mat], im = url ? await picture(url) : m[i === 1 ? 'atlasMat' : 'atlasMat2'].map.image;
        c.drawImage(im, 0, 0, 64, 64 * im.height / im.width); return c.canvas;
    }
    async function openArmor() {
        const i = PIECES[A.piece][1], key = armorKey(i); cut();
        if (A.key !== key) {
            const mat = A.mat, pics = [await armorPic(1), await armorPic(2)]; if (mat !== A.mat) return;
            A.pics = pics; A.key = key;
            A.b = A.b || board({
                n: 64, area: (x, y) => A.areas[y * 64 + x], view: () => PIECES[A.piece][2], twin: (x, y) => { const t = A.twins[y * 64 + x]; return t < 0 ? null : [t % 64, Math.floor(t / 64)]; },
                drawn() { A.fresh = true; }, changed() { unworn = A.b.undo.length || I.armor[A.key] ? A.key : ''; }
            });
            A.b.set(pics[i - 1]);
        }
        redraw();
    }
    let plainSkin = null; const doll = canvas(64);
    function dress() {
        if (!plainSkin) { plainSkin = canvas(64); for (const p of ids) for (const s of SIDES) { plainSkin.fillStyle = p === 'head' ? '#8d929d' : '#7c818c'; plainSkin.fillRect(...side(p, 0, s, false)); } }
        const over = canvas(64), pic = i => A.b && A.key === armorKey(i) ? A.b.all.canvas : A.pics[i - 1];
        const put = (im, from, p) => { for (const s of SIDES) { const left = /L$/.test(p), a = boxSide(left ? across(s) : s, from), b = side(p, 1, s, false); over.save(); if (left) { over.translate(b[0] * 2 + b[2], 0); over.scale(-1, 1); } over.drawImage(im, a[0], a[1], a[2], a[3], b[0], b[1], b[2], b[3]); over.restore(); } };
        const LEG = [0, 16, 4, 12, 4], BODY = [16, 16, 8, 12, 4], ARM = [40, 16, 4, 12, 4], one = pic(1), two = pic(2); if (!one || !two) return;
        put(two, BODY, 'body'); put(one, BODY, 'body'); for (const l of ['L', 'R']) { put(two, LEG, 'leg' + l); put(one, LEG, 'leg' + l); put(one, ARM, 'arm' + l); } put(one, PIECES.helmet[3][0], 'head');
        if (A.mat === 'leather') { const c = canvas(64); c.drawImage(over.canvas, 0, 0); over.globalCompositeOperation = 'multiply'; over.fillStyle = '#a06540'; over.fillRect(0, 0, 64, 64); over.globalCompositeOperation = 'destination-in'; over.drawImage(c.canvas, 0, 0); }
        doll.clearRect(0, 0, 64, 64); doll.drawImage(plainSkin.canvas, 0, 0); doll.drawImage(over.canvas, 0, 0); F.fresh(doll.canvas);
    }
    async function keepArmor(key, url) {
        const before = { ...I.armor }; if (url) I.armor[key] = url; else delete I.armor[key];
        if (!write('yeti.items', I)) { I.armor = before; return false; }
        if (url && !mod._on) Y.mods.setOn(mod, true);
        await loadArt(); return true;
    }
    async function useArmor() {
        const key = unworn; if (!key || key !== A.key) return; unworn = '';
        const c = canvas(64, 32); c.drawImage(A.b.all.canvas, 0, 0);
        if (await keepArmor(key, c.canvas.toDataURL())) Y.toast('The armor is changed in the game now');
    }
    function drawArmor() {
        const all = mats(); if (!all.length) { box.appendChild(h('<div class="yt-empty">Still loading, try again in a second</div>')); setTimeout(() => { if (box && box.isConnected && V.tab === 'armor') redraw(); }, 1500); return; }
        const i = PIECES[A.piece][1]; if (A.key !== armorKey(i)) { openArmor().catch(e => Y.WARN('armor', e)); return; }
        const b = now = A.b, two = h('<div class="yt-ed"><div class="l"></div><div class="r"></div></div>'), [l, r] = two.children, mine = !!I.armor[A.key];
        const go = async f => { await useArmor(); f(); openArmor(); }, cap = m => m[0].toUpperCase() + m.slice(1);
        const top = h('<div class="yt-edrow"></div>'); top.append(tabs(all.map(m => [m, cap(m)]), () => A.mat, m => go(() => { A.mat = m; })));
        const pick = h('<div class="yt-edrow"></div>'); pick.append(tabs(Object.keys(PIECES).map(p => [p, PIECES[p][0]]), () => A.piece, p => PIECES[p][1] === i ? (A.piece = p, openArmor()) : go(() => { A.piece = p; })));
        barEl = h('<div class="yt-edbar"></div>'); colEl = h('<div class="yt-edcol"></div>');
        const flat = h('<div class="yt-edbox"></div>'), row = h('<div class="yt-edrow"></div>'); flat.appendChild(b.flat(440, 300)); l.append(barEl, flat, colEl, row);
        const st = F.stage({ w: 224, h: 330, yaw: 0.45, up: 0.2, box: [-0.75, 0.75, -0.98, 1.23], shadow: false, look() { if (A.fresh) { A.fresh = false; dress(); } return { skin: { cv: doll.canvas, k: 1, slim: false } }; } });
        A.fresh = true; const stand = h('<div class="yt-eddoll"></div>'); stand.appendChild(st.cv); r.appendChild(stand);
        const use = button('Use it', async () => { use.disabled = true; use.querySelector('span').textContent = 'One moment'; unworn = A.key; await useArmor(); redraw(); }, 'go'); row.append(use);
        if (mine) row.append(button('Back to normal', async () => { unworn = ''; await keepArmor(A.key, ''); A.key = ''; openArmor(); }));
        row.append(button('Open a picture', () => choose('image/png', im => { if (im.naturalWidth % 64 || im.naturalHeight * 2 !== im.naturalWidth && im.naturalHeight !== im.naturalWidth) throw new Error(`Armor is 64x32, this picture is ${im.naturalWidth}x${im.naturalHeight}`); const c = canvas(64); c.drawImage(im, 0, 0, 64, 64 * im.naturalHeight / im.naturalWidth); b.set(c.canvas, true); unworn = A.key; b.draw(); }), '', 'img'),
            button('Save as a file', () => { const c = canvas(64, 32); c.drawImage(b.all.canvas, 0, 0); download(c.canvas, A.key); }, '', 'down'));
        box.append(top, pick, two, h('<div class="yt-foot">This is the armor on players, for the icons go to Items. You see it on everybody who wears it, nobody else does. Helmet, chestplate and boots are one picture, so they are used together. Leather is gray here because the game colors it in.</div>'));
        bar(); b.draw();
    }

    const CSS = `
/* YetiClient, (c) 2026 Venin. All rights reserved. */
.yt-ed{display:flex;gap:12px;align-items:flex-start}
.yt-ed .l{flex:1;min-width:0}
.yt-ed .r{width:236px;flex:none}
.yt-edbar{display:flex;gap:4px;align-items:center;margin:0 0 8px;flex-wrap:wrap}
.yt-edbar .yt-btn.sm{width:32px;height:30px;padding:0;justify-content:center}
.yt-edbar i{width:8px}
.yt-edbar .yt-btn b{background:#fff;display:block}
.yt-edcol{display:flex;gap:3px;flex-wrap:wrap;margin:8px 0 10px;align-items:center}
.yt-edcol button{all:unset;width:21px;height:21px;cursor:pointer;border:2px solid rgba(0,0,0,.45)}
.yt-edcol button.on{border-color:#fff}
.yt-edcol button:hover{border-color:rgba(255,255,255,.7)}
.yt-board{display:block;cursor:crosshair;touch-action:none;max-width:100%}
.yt-edbox{display:flex;align-items:center;justify-content:center;min-height:300px;padding:10px;background:rgba(0,0,0,.28);border:2px solid rgba(255,255,255,.13)}
.yt-eddoll canvas{margin:0 auto}
.yt-eddoll{background:rgba(0,0,0,.28);border:2px solid rgba(255,255,255,.13);padding:4px;margin:0 0 8px}
.yt-edrow{display:flex;gap:6.8px;flex-wrap:wrap;align-items:center;margin:0 0 8px}
.yt-edrow .yt-in{flex:1;min-width:110px}
.yt-edrow .yt-tabs{margin:0;flex-wrap:wrap}
.yt-edname{flex:1 1 240px;display:flex;gap:6.8px}
.yt-edskins{display:flex;gap:6.8px;flex-wrap:wrap}
.yt-edskins button{all:unset;box-sizing:border-box;width:84px;padding:4px 4px 6px;background:rgba(255,255,255,.06);border:2px solid rgba(255,255,255,.13);cursor:pointer;font-size:11.4px;line-height:1.25;text-align:center;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.yt-edskins button:hover{background:rgba(255,255,255,.15)}
.yt-edskins button.on{border-color:#7fd8d0;background:rgba(20,184,166,.22)}
.yt-edskins canvas{margin:0 auto 4px}
.yt-editems{height:404px;overflow-y:auto;display:grid;grid-template-columns:repeat(auto-fill,minmax(42px,1fr));gap:3px;align-content:start;margin-top:6px}
.yt-editems button{all:unset;box-sizing:border-box;height:42px;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.25);border:2px solid rgba(255,255,255,.1);cursor:pointer}
.yt-editems button:hover{border-color:rgba(255,255,255,.6)}
.yt-editems button.on{border-color:#7fd8d0}
.yt-editems button.mine{background:rgba(20,184,166,.32)}
.yt-edslot{width:54px;height:54px;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.4);border:2px solid rgba(255,255,255,.25)}
.yt-edslot canvas{width:44px;height:44px;image-rendering:pixelated}
@media (max-width:760px){.yt-ed{flex-direction:column}.yt-ed .r{width:100%}}`;
    let box = null, tileEl = null, grid = null;
    const button = (label, go, kind, icon) => { const b = h(`<button type="button" class="yt-btn ${kind || ''}">${icon ? Y.icon(icon, '#fff', 12) : ''}<span>${esc(label)}</span></button>`); b.onclick = go; return b; };
    const tabs = (all, on, go) => { const t = h('<div class="yt-tabs"></div>'); for (const [k, l] of all) { const b = h(`<button type="button" class="${on() === k ? 'on' : ''}">${esc(l)}</button>`); b.onclick = () => { go(k); for (const x of t.children) x.classList.toggle('on', x === b); }; t.appendChild(b); } return t; };
    function redraw() { if (box && box.isConnected) draw(); }

    function drawSkin() {
        if (!cur && S.list.length) { openSkin((S.list.find(x => x.id === S.open) || S.list[0]).id).then(redraw, () => { S.list = S.list.filter(x => x.id !== S.open); saveSkins(); redraw(); }); return; }
        const start = () => [button('Start from my skin', fromMine, 'go'), button('Start with a plain one', () => addSkin(blank(), 'New skin', false)), button('Open a file', openFile)];
        if (!cur) {
            box.appendChild(h('<div class="yt-moddesc">Paint your own skin. You are the only one who sees it, but you can save it as a file.</div>'));
            const r = h('<div class="yt-edrow"></div>'); r.append(...start()); box.appendChild(r); return;
        }
        const b = now = board64(), two = h('<div class="yt-ed"><div class="l"></div><div class="r"></div></div>'), [l, r] = two.children;
        barEl = h('<div class="yt-edbar"></div>'); colEl = h('<div class="yt-edcol"></div>');
        const pick = h('<div class="yt-edrow" style="justify-content:space-between"></div>'), flat = h('<div class="yt-edbox"></div>');
        pick.append(tabs(ids.map(p => [p, PARTS[p][0]]), () => V.part, k => { V.part = k; b.draw(); }), tabs([[0, 'Skin'], [1, 'Outer layer']], () => V.outer, k => { V.outer = k; b.draw(); hide.style.display = k ? 'none' : ''; }));
        flat.appendChild(b.flat(440, 300)); l.append(barEl, flat, colEl);
        const spot = (x, y) => {
            const o = V.hide && !V.outer ? null : F.hit(st.cv, b.all.canvas, x, y, 1);
            return V.outer || o && b.color(o[0], o[1]) ? o : F.hit(st.cv, b.all.canvas, x, y, 0);
        };
        const st = F.stage({
            w: 224, h: 330, yaw: 0.45, up: 0.2, box: [-0.75, 0.75, -0.98, 1.23], shadow: false, look: () => ({ skin: { cv: b.all.canvas, k: 1, slim: cur && cur.slim }, bare: V.hide && !V.outer }),
            find: spot, paint: (p, first) => first ? b.start(p) : b.move(p), done: () => b.end()
        });
        st.cv.addEventListener('contextmenu', e => { const q = st.cv.getBoundingClientRect(); b.pick(spot((e.clientX - q.left) / q.width * st.cv.width, (e.clientY - q.top) / q.height * st.cv.height)); });
        const doll = h('<div class="yt-eddoll"></div>'); doll.appendChild(st.cv); r.appendChild(doll);
        const says = () => V.hide ? 'Show the outer layer' : 'Hide the outer layer', hide = h('<div class="yt-edrow"></div>'), flip = button(says(), () => { V.hide = !V.hide; flip.querySelector('span').textContent = says(); });
        hide.style.display = V.outer ? 'none' : ''; hide.appendChild(flip); r.appendChild(hide);
        const name = h(`<input class="yt-in" type="text" maxlength="24" value="${esc(cur.name)}" title="Name">`); name.onchange = () => { cur.name = name.value.trim() || 'Skin'; saveSkins(); tiles(); };
        const on = S.on === cur.id, row = h('<div class="yt-edrow"></div>'), more = h('<div class="yt-edrow"></div>');
        row.append(button(on ? 'Take it off' : 'Wear it', () => { wearIt(on ? '' : cur.id); if (!mod._on && S.on) Y.mods.setOn(mod, true); else putOn(); draw(); }, on ? '' : 'go'),
            button('Save as a file', () => download(b.all.canvas, cur.name), '', 'down'));
        more.append(button(cur.slim ? 'Slim arms' : 'Wide arms', () => { cur.slim = !cur.slim; const cv = changeArms(b.all.canvas, cur.slim); layout(cur.slim); b.set(cv); cur.png = b.all.canvas.toDataURL(); saveSkins(); if (S.on === cur.id) putOn(); draw(); }),
            button('Delete', () => { if (!confirmed) { confirmed = true; more.lastChild.querySelector('span').textContent = 'Really delete?'; return; } S.list = S.list.filter(x => x !== cur); if (S.on === cur.id) { S.on = ''; putOn(); } cur = null; S.open = ''; saveSkins(); draw(); }, 'bad'));
        let confirmed = false;
        r.append(name, row, more); name.style.cssText = 'width:100%;margin:0 0 8px';
        tileEl = h('<div class="yt-edskins"></div>');
        const add = h('<div class="yt-edrow" style="margin-top:10px"></div>'); add.append(...start());
        box.append(pick, two, tileEl, add, h('<div class="yt-foot">You can draw on the player too. Drag next to them to turn them around. Only you see the skin. If you have Eternus, you can upload the file as a custom skin in your Miniblox profile and everybody sees it.</div>'));
        bar(); tiles(); b.draw();
    }
    function tiles() {
        if (!tileEl || !tileEl.isConnected && !box) return;
        tileEl.innerHTML = '';
        for (const s of S.list) {
            const b = h(`<button type="button" class="${cur && s.id === cur.id ? 'on' : ''}" title="${esc(s.name)}${S.on === s.id ? ', you wear this one' : ''}"></button>`), cv = document.createElement('canvas'); cv.width = 72; cv.height = 96;
            b.append(cv, S.on === s.id ? '✔ ' + s.name : s.name); tileEl.appendChild(b);
            picture(s.png).then(im => { const c = canvas(64); c.drawImage(im, 0, 0); F.draw(cv, { skin: { cv: c.canvas, k: 1, slim: s.slim } }, 0.45, [-0.6, 0.6, -0.9, 1.1], { shadow: false }); }, () => {});
            b.onclick = () => openSkin(s.id).then(draw);
        }
    }

    const short = n => { const s = tidy(Y.strip(n)); return s.length > 22 ? s.slice(0, 20) + '...' : s; };
    function heldName(x) {
        try { const st = G().player.inventory.getCurrentItem(); return st && x.items.includes(st.item.name) && st.hasDisplayName() ? tidy(Y.strip(st.getDisplayName())).slice(0, 60) : ''; } catch (e) { return ''; }
    }
    function namesRow(x) {
        const row = h('<div class="yt-edrow"></div>'), more = h('<div class="yt-edname"></div>'), has = called(x).map(d => d.name), go = as => { useDrawing(); openItem(x, as); };
        if (x.as && !has.some(n => same(n, x.as))) has.push(x.as);
        if (has.length) row.appendChild(tabs([...(x.only ? [] : [['', 'All of them']]), ...has.map(n => [n, '"' + short(n) + '"'])], () => x.as, go));
        const inp = h('<input class="yt-in" type="text" maxlength="150" placeholder="Item name" title="The name of the item, like you gave it in an anvil">'), held = heldName(x);
        if (held && !has.some(n => same(n, held))) inp.value = held;
        const add = () => { const n = inp.value.trim(); if (!plain(n)) { inp.focus(); Y.toast('Type the name of the item first'); return; } go(has.find(o => same(o, n)) || n); };
        inp.onkeydown = e => { if (e.key === 'Enter') add(); };
        more.append(inp, button('Add a name', add)); row.appendChild(more); return row;
    }
    function nameRow(x) {
        const n = x.name, row = h('<div class="yt-edrow"></div>'), inp = h(`<input class="yt-in" type="text" maxlength="80" value="${esc(I.names[n] || '')}" placeholder="${esc(usualLabel(n))}" title="What this item is called for you">`);
        const save = async v => { if (v) I.names[n] = v; else delete I.names[n]; if (!write('yeti.items', I)) return; if (v && !mod._on) Y.mods.setOn(mod, true); await rename(); Y.toast(v ? `It's called ${tidy(Y.strip(v))} now` : 'It has its normal name again'); redraw(); };
        inp.onkeydown = e => { if (e.key === 'Enter') save(inp.value.trim()); };
        row.append(inp, button('Rename', () => save(inp.value.trim()))); if (I.names[n]) row.append(button('Normal name', () => save('')));
        return row;
    }
    const usualLabel = n => { const x = Y.items.registry.getItemByName(n); return Y.strip(usualName(x, new Y.items.ItemStack(x))); };
    function drawItems(blocks) {
        const st = Y.packs && Y.packs.stack;
        if (!st || Y.items.state !== 'ready' || !Y.packs.game.ready) { box.appendChild(h('<div class="yt-empty">Still loading, try again in a second</div>')); if (Y.items.load) Y.items.load(); setTimeout(() => { if (box && box.isConnected && /item|block/.test(V.tab) && !grid) redraw(); }, 1500); return; }
        const two = h('<div class="yt-ed"><div class="r"></div><div class="l"></div></div>'), [r, l] = two.children;
        const inp = h('<input class="yt-in" type="text" placeholder="Search" style="width:100%">'); inp.value = V.q; grid = h('<div class="yt-editems"></div>');
        const fill = () => {
            if (!list) return; const q = V.q.trim().toLowerCase(); grid.innerHTML = '';
            const tile = (x, as, icon, title) => {
                const k = keyOf(x, as), b = h(`<button type="button" class="${V.item === k ? 'on' : ''}${as || I.pics[x.tex] ? ' mine' : ''}" title="${esc(title)}">${icon}</button>`);
                b.onclick = () => { if (V.item === k && itOpen) return; useDrawing(); openItem(x, as); }; grid.appendChild(b);
            };
            for (const d of blocks ? [] : I.named) {
                const x = list.find(o => o.tex === d.tex); if (!x || q && !x.label.toLowerCase().includes(q) && !plain(d.name).includes(q)) continue;
                const s = new Y.items.ItemStack(Y.items.registry.getItemByName(x.name)); s.setDisplayName(d.name);
                tile(x, d.name, Y.items.html(s, 30), `${x.label} "${tidy(Y.strip(d.name))}"`);
            }
            const show = list.filter(x => !!x.block === !!blocks).filter(x => !q || I.names[x.name] && plain(I.names[x.name]).includes(q) || x.label.toLowerCase().includes(q) || x.name.includes(q)).sort((a, b) => !!I.pics[b.tex] - !!I.pics[a.tex]);
            for (const x of show) if (x.tex === x.name || !x.pair) tile(x, '', Y.items.named(x.name, 30), x.label);
            if (!grid.firstChild) grid.appendChild(h('<div class="yt-empty">Nothing here</div>'));
        };
        inp.oninput = () => { V.q = inp.value; fill(); };
        r.append(inp, grid); grid.fill = fill;
        items().then(() => { if (grid && grid.isConnected) fill(); }, e => Y.WARN('item list', e));
        const x = itOpen && !!itOpen.block === !!blocks ? itOpen : null;
        if (x && x.only && !x.as) {
            l.append(namesRow(x), h(`<div class="yt-edbox"><div class="yt-empty">${esc(x.label)} is made of several pictures, so it can only look different by name. Add the name above.</div></div>`), nameRow(x));
        } else if (it && x) {
            now = it; barEl = h('<div class="yt-edbar"></div>'); colEl = h('<div class="yt-edcol"></div>');
            const flat = h('<div class="yt-edbox"></div>'), slot = h('<div class="yt-edslot"></div>'), small = canvas(it.n), row = h('<div class="yt-edrow"></div>'), mine = !!saved(x);
            slot.appendChild(small.canvas); preview = () => { small.clearRect(0, 0, it.n, it.n); small.drawImage(it.all.canvas, 0, 0); };
            flat.appendChild(it.flat(448, 336));
            if (x.pair) { const pair = h('<div class="yt-edrow"></div>'); pair.append(tabs([[x.name, 'Inventory'], [x.name + HAND, 'In your hand']], () => x.tex, t => { useDrawing(); openItem(list.find(o => o.tex === t), x.as); })); l.append(pair); }
            if (!x.block) l.append(namesRow(x));
            l.append(barEl, flat, colEl);
            row.append(slot, h(`<div style="flex:1;min-width:90px"><b style="font-weight:400;font-size:15px">${esc(x.label)}</b><br><small style="opacity:.7">${x.as ? `Only if it's called "${esc(short(x.as))}"` : it.n + 'x' + it.n + (mine ? ', yours is on' : '')}</small></div>`));
            const use = button('Use it', async () => { use.disabled = true; use.querySelector('span').textContent = 'One moment'; dirty = x; await useDrawing(); if (itOpen === x) redraw(); }, 'go');
            row.append(use);
            if (mine) row.append(button(x.as ? 'Delete' : 'Back to normal', async () => { await keepItem(''); await openItem(x, ''); }));
            row.append(button('Open a picture', () => choose('image/*', im => { useItem(fit(im), true); dirty = x; redraw(); }), '', 'img'), button('Save as a file', () => download(it.all.canvas, x.as || x.name), '', 'down'));
            l.append(row, nameRow(x)); bar(); it.draw();
        } else l.appendChild(h('<div class="yt-edbox"><div class="yt-empty">Pick ' + (blocks ? 'a block' : 'an item') + ' to paint it</div></div>'));
        if (blocks) box.append(two, h('<div class="yt-foot">Only you see your blocks. They look like this in the world too, and so does everything else with the same picture, like stairs and slabs.</div>'));
        else box.append(two, h('<div class="yt-foot">Only you see your items. They go on top of the resource packs you use. A drawing goes into the game when you press Use it or close the menu.<br>Add a name to change only the items that are called that, like one you renamed in an anvil. It has to be the whole name, but colors and capital letters don\'t matter.</div>'));
        const n = Object.keys(I.pics).length + I.named.length + Object.keys(I.names).length;
        if (n) { const a = h('<div class="yt-edrow" style="margin-top:8px"></div>'); let sure = false; const b = button(`Put all ${n} back to normal`, async () => { if (!sure) { sure = true; b.querySelector('span').textContent = 'Really? Your drawings get deleted'; return; } I.pics = {}; I.named = []; I.names = {}; dirty = null; write('yeti.items', I); rename(); await loadArt(); if (itOpen) await openItem(itOpen, ''); redraw(); }, 'bad'); a.appendChild(b); box.appendChild(a); }
    }
    function fit(im) {
        const w = im.naturalWidth, hh = im.naturalHeight, m = Math.max(w, hh), n = m <= 16 ? 16 : m <= 32 ? 32 : 64, k = Math.min(1, n / m), c = canvas(n);
        c.imageSmoothingEnabled = m > 64; c.imageSmoothingQuality = 'high'; c.drawImage(im, Math.round((n - w * k) / 2), Math.round((n - hh * k) / 2), Math.round(w * k), Math.round(hh * k));
        return c.canvas;
    }
    Y.on('items', () => { if (grid && grid.isConnected && grid.fill) grid.fill(); });

    function draw() {
        const sc = box.closest('.yt-scroll'), top = sc ? sc.scrollTop : 0;
        box.innerHTML = ''; now = null; barEl = colEl = stepEl = tileEl = grid = preview = null;
        const t = tabs([['skin', 'Skin'], ['item', 'Items'], ['block', 'Blocks'], ['armor', 'Armor']], () => V.tab, k => { useDrawing(); V.tab = k; draw(); }); t.style.marginBottom = '10px'; box.appendChild(t);
        if (V.tab === 'skin') drawSkin(); else if (V.tab === 'armor') drawArmor(); else drawItems(V.tab === 'block');
        if (sc) sc.scrollTop = top;
    }
    Y.menu.addPage({
        id: 'editor', label: 'Skin & Item Editor', icon: 'pen', color: '#f2a65a', order: 44.5,
        render(el) {
            if (!document.getElementById('yt-ed-css')) { const st = document.createElement('style'); st.id = 'yt-ed-css'; st.textContent = CSS; document.head.appendChild(st); }
            box = h('<div></div>'); el.appendChild(box); draw();
        }
    });
    const mod = Y.define({
        id: 'editor', name: 'Skin and Item Editor', item: 'item_frame', cat: 'visual', defaultOn: true, page: 'editor',
        desc: 'Paint your own skin, items, blocks and armor, and give items another name. Only you see them.', options: [],
        enable() { queueMicrotask(() => { if (S.on) putOn(); if (Object.keys(I.pics).length || I.named.length || Object.keys(I.armor).length) loadArt(); if (Object.keys(I.names).length) rename(); }); },
        disable() { putOn(); loadArt(); rename(); }
    });
    Y.editor = { state: V, skins: S, items: I, wear: id => { wearIt(id); return putOn(); }, open: openSkin, add: addSkin, blank, listItems: items, openItem, keepItem, board: () => now, worn: () => worn, pen: PEN };
})();
