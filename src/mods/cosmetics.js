/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// Skins, capes, hats, name styles and menu backgrounds. online.js shows them to other YetiClient players.
// Most capes are free art from the internet, see tools/make-capes.py.
(function () {
    'use strict';
    const Y = window.__YETI__;
    if (!Y || Y.__cosmetics) return;
    Y.__cosmetics = true;
    const { esc, h, num, clamp } = Y;
    const G = () => Y.game();
    const P = () => { const g = G(); return g && g.player; };

    const equip = () => Object.assign({ skin: '', cape: '', hat: '', nameFx: '', bg: '' }, Y.data('equip'));
    function setEquip(k, v) { const e = equip(); e[k] = v; Y.data('equip', e); Y.emit('equip', k); }
    // things that start with ev- come from events (community.js knows what you got, and the server checks it)
    const isEvent = id => String(id || '').startsWith('ev-'), owned = id => !isEvent(id) || !!(Y.hub && Y.hub.has(id));
    const worn = k => { const id = equip()[k]; return owned(id) ? id : ''; };
    const NOT_YOURS = 'You get this one from an event, see Yeti News';
    // these used to be for everybody and are prizes now. About one in seven of everything is
    const these = s => new Set(s.split(' ')), PRE = { cape: 'ev-c-', hat: 'ev-h-', nameFx: 'ev-n-' };
    const MOVED = {
        cape: these('crown trophy trident andromeda2 royal kiss scream wanderer unicorn zodiac saintgeorge lilies parliament tightrope koheiji carp peacock summit moonbridge underwater samurai ' +
            'mystic cliffs horsehead antarctic flower saturn snakeshead silkpanel purplenebula city spartan hourglass spellbook sparkles knight flame potion rook lattice greek ember night'),
        hat: these('crown icecrown halo unicorn samurai astronaut xmastree wizard'), nameFx: these('gold rainbow')
    };
    const taken = [];   // what you had on that you need to win now
    for (const k in MOVED) { const id = equip()[k]; if (MOVED[k].has(id)) { setEquip(k, PRE[k] + id); taken.push(k); } }

    // pixel art helpers
    function rng(seed) { let a = seed >>> 0; return () => { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
    const mix = (a, b, t) => { const p = x => [parseInt(x.slice(1, 3), 16), parseInt(x.slice(3, 5), 16), parseInt(x.slice(5, 7), 16)]; const A = p(a), B = p(b); return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join(''); };

    // capes
    // Each design paints the 10×16 outside of the cape; the lining, edges and top are filled in from its colors.
    // The texture uses the usual cape layout (outside at 1,1; lining at 12,1; sides at 0 and 11; top and bottom on row 0).
    const OWN = [
        { id: 'frost', name: 'Frost', base: '#9fd3f5', dark: '#4f87b8', paint(p) {
            for (let y = 0; y < 16; y++) for (let x = 0; x < 10; x++) p(x, y, y < 2 ? '#c4e6fb' : '#9fd3f5');
            ['....##....', '.#..##..#.', '..#.##.#..', '...####...', '.########.', '...####...', '..#.##.#..', '.#..##..#.', '....##....'].forEach((r, y) => { for (let x = 0; x < 10; x++) if (r[x] === '#') p(x, y + 4, '#ffffff'); });
            for (let x = 0; x < 10; x++) { p(x, 15, x % 2 ? '#4f87b8' : '#ffffff'); if (x % 3 === 1) p(x, 14, '#ffffff'); }
        } },
        { id: 'holly', name: 'Holly', base: '#1f6b3a', dark: '#123f22', paint(p) {
            const r = rng(7);
            for (let y = 0; y < 16; y++) for (let x = 0; x < 10; x++) p(x, y, r() < 0.25 ? '#185a30' : '#1f6b3a');
            const leaf = (cx, cy) => { for (const [dx, dy] of [[-2, 0], [-1, -1], [-1, 0], [0, 0], [1, 0], [1, 1], [2, 0]]) p(cx + dx, cy + dy, '#2f9150'); };
            leaf(3, 4); leaf(6, 10); leaf(2, 13);
            for (const [x, y] of [[4, 3], [5, 3], [4, 4], [7, 9], [6, 9], [3, 12]]) p(x, y, '#d33b35');
            for (const [x, y] of [[5, 3], [7, 9]]) p(x, y, '#ff8a80');
        } },
        { id: 'candy', name: 'Candy Cane', base: '#f4f7ff', dark: '#9c2722', paint(p) {
            for (let y = 0; y < 16; y++) for (let x = 0; x < 10; x++) p(x, y, ((x + y) % 6) < 3 ? '#d33b35' : '#f4f7ff');
        } },
        { id: 'night', name: 'Night Sky', base: '#0d1630', dark: '#070c1c', paint(p) {
            const r = rng(21);
            for (let y = 0; y < 16; y++) for (let x = 0; x < 10; x++) p(x, y, y > 12 ? '#081022' : y > 8 ? '#111d3d' : '#0d1630');
            for (let i = 0; i < 9; i++) { const x = Math.floor(r() * 10), y = Math.floor(r() * 12); p(x, y, r() < 0.3 ? '#ffe9a0' : '#ffffff'); }
            for (const [x, y] of [[5, 2], [6, 2], [4, 3], [5, 3], [4, 4], [5, 4], [4, 5], [5, 5], [5, 6], [6, 6], [7, 6], [7, 5]]) p(x, y, '#ffe9a0');
            p(4, 4, '#fff6d0'); p(5, 3, '#fff6d0');
            for (let x = 0; x < 10; x++) p(x, 13 + (x % 4 === 0 ? 0 : 1), '#1c2c55');
        } },
        { id: 'ember', name: 'Ember', base: '#7a1d0e', dark: '#3a0b07', paint(p) {
            const rows = ['#3a0b07', '#3a0b07', '#4a100a', '#5a140b', '#6a180c', '#7a1d0e', '#8a220f', '#9a2810', '#aa2e12', '#ba3415', '#c4361b', '#c4361b', '#d04a1c', '#d04a1c', '#e0621e', '#e0621e'];
            for (let y = 0; y < 16; y++) for (let x = 0; x < 10; x++) p(x, y, rows[y]);
            const fl = [4, 6, 3, 7, 5, 4, 6, 3, 5, 6];
            for (let x = 0; x < 10; x++) for (let k = 0; k < fl[x]; k++) p(x, 15 - k, k > fl[x] - 3 ? '#f28c28' : '#ffd24a');
        } },
        { id: 'ev-c-aurora', name: 'Aurora', base: '#101a3a', dark: '#090f24', paint(p) {
            for (let y = 0; y < 16; y++) for (let x = 0; x < 10; x++) p(x, y, '#101a3a');
            for (let x = 0; x < 10; x++) {
                const a = 4 + Math.round(1.6 * Math.sin(x * 0.75)), b = 9 + Math.round(1.6 * Math.sin(x * 0.6 + 2));
                p(x, a, '#3fdc9a'); p(x, a + 1, '#2bb7c9'); p(x, a + 2, '#1d6f8a');
                p(x, b, '#9a6bff'); p(x, b + 1, '#5b3fb0');
            }
            for (const [x, y] of [[1, 1], [7, 2], [4, 14], [8, 13]]) p(x, y, '#ffffff');
        } },
        { id: 'royal', name: 'Royal', base: '#4b2a7a', dark: '#2a1647', paint(p) {
            for (let y = 0; y < 16; y++) for (let x = 0; x < 10; x++) p(x, y, x === 0 || x === 9 || y === 15 ? '#f2c84b' : '#4b2a7a');
            ['#.#..#.#', '########', '########', '.######.'].forEach((r, y) => { for (let x = 0; x < 8; x++) if (r[x] === '#') p(x + 1, y + 5, '#f2c84b'); });
            p(4, 6, '#d33b35'); p(5, 6, '#4aa8ff');
        } },
        { id: 'yeti', name: 'Yeti Fur', base: '#eef2fb', dark: '#b9c7dd', paint(p) {
            const r = rng(3);
            for (let y = 0; y < 16; y++) for (let x = 0; x < 10; x++) p(x, y, r() < 0.3 ? '#d5deef' : '#eef2fb');
            ['ffffffffff', 'ffbbbbbbff', 'fbbkbbkbbf', 'fbbkbbkbbf', 'fbbbbbbbbf', 'fbbmwwmbbf', 'ffbbbbbbff'].forEach((rw, y) => {
                for (let x = 0; x < 10; x++) { const c = { b: '#8fb8de', k: '#1a1f33', m: '#2b2f4a', w: '#ffffff' }[rw[x]]; if (c) p(x, y + 3, c); }
            });
        } }
    ];
    OWN.forEach(c => { c.group = 'Yeti'; });
    const CAPES = [...(Y.capeData || []), ...OWN, ...(Y.eventCapes || [])];
    for (const c of CAPES) { if (MOVED.cape.has(c.id)) c.id = PRE.cape + c.id; if (isEvent(c.id)) c.group = 'Events'; }
    const mine = () => { const d = Y.data('ownCape'); return d ? { id: 'own', name: 'Your picture', url: d.url, base: d.base, dark: d.dark, w: d.w } : null; };
    let ownCape = mine();
    const capeById = id => id === 'own' ? ownCape : CAPES.find(c => c.id === id);
    const capeUrl = c => c.url || 'data:image/' + (c.img.startsWith('UklG') ? 'webp' : 'png') + ';base64,' + c.img;
    function capeCanvas(c, done) {
        if (c._cv) { if (done && c._ok) done(); else if (done) c._wait.push(done); return c._cv; }
        const cv = c._cv = document.createElement('canvas'); c._wait = done ? [done] : [];
        const x = cv.getContext('2d');
        const fill = (k, art) => {
            cv.width = 64 * k; cv.height = 32 * k;
            const box = (a, b, w, hh, col) => { x.fillStyle = col; x.fillRect(a * k, b * k, w * k, hh * k); };
            box(0, 0, 23, 17, c.base);
            box(12, 1, 10, 16, mix(c.dark, c.base, 0.35)); box(13, 1, 8, 15, c.dark);   // lining with a lighter rim
            art(box);
            c._ok = true; for (const f of c._wait.splice(0)) f();
        };
        if (c.paint) { const k = c.px || 1; fill(k, () => c.paint((px, py, col) => { if (px >= 0 && px < 10 * k && py >= 0 && py < 16 * k) { x.fillStyle = col; x.fillRect(k + px, k + py, 1, 1); } })); }
        else {
            const im = new Image();
            im.onload = () => { const k = Math.max(1, Math.round(im.width / 10)); c.px = k; fill(k, () => { x.imageSmoothingEnabled = false; x.drawImage(im, k, k, 10 * k, 16 * k); }); };
            im.src = capeUrl(c);
        }
        return cv;
    }
    // a picture of your own as a cape: the middle of it, cut to a cape's shape
    function pickCape() {
        const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
        inp.onchange = () => {
            const f = inp.files && inp.files[0]; if (!f) return;
            const url = URL.createObjectURL(f), im = new Image();
            im.onerror = () => { URL.revokeObjectURL(url); Y.toast('Could not open that picture'); };
            im.onload = () => {
                URL.revokeObjectURL(url);
                const w = Math.min(im.width, im.height / 1.6), hh = w * 1.6, k = clamp(Math.round(w / 10), 1, 12);
                const cv = document.createElement('canvas'); cv.width = 10 * k; cv.height = 16 * k;
                const c = cv.getContext('2d'); c.imageSmoothingEnabled = w / 10 > 12; c.imageSmoothingQuality = 'high';
                c.drawImage(im, (im.width - w) / 2, (im.height - hh) / 2, w, hh, 0, 0, cv.width, cv.height);
                const one = document.createElement('canvas'); one.width = one.height = 1; const o = one.getContext('2d'); o.imageSmoothingQuality = 'high'; o.drawImage(cv, 0, 0, 1, 1);
                const d = o.getImageData(0, 0, 1, 1).data, base = '#' + [d[0], d[1], d[2]].map(n => n.toString(16).padStart(2, '0')).join('');
                Y.data('ownCape', { url: k > 4 ? cv.toDataURL('image/jpeg', 0.88) : cv.toDataURL(), base, dark: mix(base, '#000000', 0.45) });
                for (const m of [...CAPES_ON.keys()]) dropCape(m);
                ownCape = mine(); wear('own'); redraw();
            };
            im.src = url;
        };
        inp.click();
    }
    function wear(id) { setEquip('cape', id); if (id && !capeMod._on) Y.mods.setOn(capeMod, true); }
    // what the previews need: the picture on the outside and a color for the rest
    function capeLook(c, done) {
        if (!c._im) { if (c.paint) { const k = c.px || 1, w = 10 * k, hh = 16 * k; c._im = document.createElement('canvas'); c._im.width = w; c._im.height = hh; c._im.getContext('2d').drawImage(capeCanvas(c), k, k, w, hh, 0, 0, w, hh); } else { c._im = new Image(); c._im.onload = () => { c._im.ok = true; for (const f of c._need.splice(0)) f(); }; c._need = []; c._im.src = capeUrl(c); } }
        if (!c.paint && !c._im.ok) { if (done) c._need.push(done); return null; }
        return { img: c._im, base: c.base };
    }

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    // a cape mesh with the same size and pivot as Miniblox's own, cut into 16 rows so it can bend
    function capeGeometry(C) {
        const W = 0.6, T = 0.0375, ROWS = 16, top = 0.06, rh = 0.06;
        const pos = [], uv = [], idx = [];
        const U = px => px / 64, V = py => 1 - py / 32;
        const quad = (a, b, c, d) => { const i = pos.length / 3; for (const q of [a, b, c, d]) { pos.push(q[0], q[1], q[2]); uv.push(U(q[3]), V(q[4])); } idx.push(i, i + 2, i + 1, i + 1, i + 2, i + 3); };
        for (let r = 0; r < ROWS; r++) {
            const y1 = top - r * rh, y2 = y1 - rh;
            quad([-W / 2, y1, T / 2, 1, 1 + r], [W / 2, y1, T / 2, 11, 1 + r], [-W / 2, y2, T / 2, 1, 2 + r], [W / 2, y2, T / 2, 11, 2 + r]);            // outside
            quad([W / 2, y1, -T / 2, 12, 1 + r], [-W / 2, y1, -T / 2, 22, 1 + r], [W / 2, y2, -T / 2, 12, 2 + r], [-W / 2, y2, -T / 2, 22, 2 + r]);     // lining
            quad([-W / 2, y1, -T / 2, 0, 1 + r], [-W / 2, y1, T / 2, 1, 1 + r], [-W / 2, y2, -T / 2, 0, 2 + r], [-W / 2, y2, T / 2, 1, 2 + r]);         // left side
            quad([W / 2, y1, T / 2, 11, 1 + r], [W / 2, y1, -T / 2, 12, 1 + r], [W / 2, y2, T / 2, 11, 2 + r], [W / 2, y2, -T / 2, 12, 2 + r]);         // right side
        }
        const yb = top - ROWS * rh;
        quad([-W / 2, top, -T / 2, 1, 0], [W / 2, top, -T / 2, 11, 0], [-W / 2, top, T / 2, 1, 1], [W / 2, top, T / 2, 11, 1]);
        quad([-W / 2, yb, T / 2, 11, 0], [W / 2, yb, T / 2, 21, 0], [-W / 2, yb, -T / 2, 11, 1], [W / 2, yb, -T / 2, 21, 1]);
        const g = new C.BufferGeometry();
        g.setAttribute('position', new C.BufferAttribute(new Float32Array(pos), 3));
        g.setAttribute('uv', new C.BufferAttribute(new Float32Array(uv), 2));
        g.setIndex(idx);
        g.computeVertexNormals();
        return g;
    }
    let THREE = null;
    Y.three().then(c => { THREE = c; }).catch(() => { /* capes stay off */ });

    const myModel = () => { try { const g = G(); const me = g.world.entities.get(g.player.id); return me && me.mesh && me.mesh.body ? me.mesh : null; } catch (e) { return null; } };
    // everybody's capes: yours, and the ones other YetiClient players picked (online.js)
    const CAPES_ON = new Map();   // model -> { group, id, theirs: Miniblox's own cape, which is hidden meanwhile }
    const CLEAR = o => o.traverse(x => { if (x.geometry) x.geometry.dispose(); if (x.material) { if (x.material.map) x.material.map.dispose(); x.material.dispose(); } });
    // The game darkens the skin's material for shade and night and turns it red when somebody is hit. `unlit` keeps it from
    // doing that a second time to ours, which takes the skin's color right before it is drawn instead.
    function litLike(mesh, skin) {
        mesh.userData.unlit = true;
        mesh.onBeforeRender = () => { const s = skin(); if (s && s.material && s.material.color) mesh.material.color.copy(s.material.color); };
    }
    // On low graphics Miniblox leaves out everybody's hats and capes. These stay, but never on somebody who is invisible or spectating.
    const onlyIf = (o, f) => Object.defineProperty(o, 'visible', { configurable: true, get: f, set() {} });
    const seen = m => !m.renderArmorOnly && !(m.entity && m.entity.isSpectator && m.entity.isSpectator());
    function dropCape(m) {
        const c = CAPES_ON.get(m); if (!c) return;
        CAPES_ON.delete(m);
        try { c.group.removeFromParent(); CLEAR(c.group); } catch (e) {}
        if (m.capeMesh === c.group) m.capeMesh = c.theirs || undefined;
        if (c.theirs) c.theirs.visible = true;
    }
    // How big your cape and hat are, in percent. While you drag it changes for you, the others get it when you let go.
    const pct = v => Math.min(150, Math.max(50, Math.round((+v || 100) / 5) * 5)), size = { cape: pct(equip().capeSize), hat: pct(equip().hatSize) };
    function putCape(m, id, me, big) {
        const cape = capeById(id); if (!cape) return;
        let c = CAPES_ON.get(m);
        if (!c) {
            const C = THREE;
            // borrow the skin's material so the cape is lit the same way as the player
            let skin = null;
            m.body.traverse(o => { if (!skin && o.isMesh && o.material && !Array.isArray(o.material) && o.material.map) skin = o.material; });
            if (!skin) return;
            if (!cape._ok) { capeCanvas(cape, syncCape); return; }   // still decoding
            const tex = new C.Texture(capeCanvas(cape)), fine = cape.px >= 4;
            tex.magFilter = 1003; tex.minFilter = fine ? 1008 : 1003;   // crisp up close; detailed ones are smoothed far away
            tex.generateMipmaps = fine; tex.colorSpace = skin.map.colorSpace; tex.needsUpdate = true;
            const mat = skin.clone(); mat.map = tex; mat.side = 2; mat.needsUpdate = true;
            const mesh = new C.Mesh(capeGeometry(C), mat);
            mesh.castShadow = true;
            litLike(mesh, () => m.skinnedBody || (m.meshes && m.meshes.head));
            const grp = new C.Group();
            grp.add(mesh); grp.cape = mesh;
            grp.position.z = 0.15;
            if (!me) onlyIf(grp, () => seen(m) && !(m.elytraMesh && m.elytraMesh.visible));
            CAPES_ON.set(m, c = { group: grp, id, theirs: null });
        }
        // Miniblox may hand the model its own cape later (it loads in the background): keep that one hidden
        if (m.capeMesh && m.capeMesh !== c.group) { c.theirs = m.capeMesh; c.theirs.visible = false; }
        if (c.group.parent !== m.body) m.body.add(c.group);
        c.group.cape.scale.set(big, big, 1);
        m.capeMesh = c.group;   // so the game swings it when they walk, sneak or fly, and hides it when they are invisible
    }
    // what each model should wear: [model, id, is it you]
    function wearers(mod, k, others) {
        const out = new Map();
        if (!mod || !mod._on || !THREE || !Y.inWorld()) return out;
        const mine = worn(k === 'c' ? 'cape' : 'hat'), m = mine && myModel();
        if (m) out.set(m, [mine, true, size[k === 'c' ? 'cape' : 'hat'] / 100]);
        if (Y.online && Y.online.shows(others)) for (const [o, p] of Y.online.around()) if (p[k] && p[k] !== 'own' && !out.has(o)) out.set(o, [p[k], false, p.z && Y.online.shows('sizes') ? p.z[k === 'c' ? 0 : 1] : 1]);
        return out;
    }
    function syncCape() {
        const want = wearers(capeMod, 'c', 'capes');
        for (const [m, c] of CAPES_ON) { const w = want.get(m); if (!w || w[0] !== c.id) dropCape(m); }
        for (const [m, [id, me, big]] of want) putCape(m, id, me, big);
    }
    const capeMod = Y.define({
        id: 'yeticape', name: 'Yeti Capes', icon: 'cape', cat: 'visual', defaultOn: true,
        desc: 'Wear any cape you like.', page: 'cosmetics',
        options: [],
        enable() { queueMicrotask(syncCape); }, disable() { syncCape(); }
    });
    Y.on('tick', syncCape);
    Y.on('others', () => { syncCape(); syncHat(); });
    Y.on('equip', k => { if (k === 'cape') syncCape(); });

    // hats: one mesh on the head, lit like the skin
    const HATS = Y.hatData.list, HATS_ON = new Map();   // model -> { mesh, id, me, theirs: Miniblox's own hat }
    const hatById = Y.hatData.find;
    if (equip().hat && !hatById(equip().hat)) setEquip('hat', '');   // a hat that isn't in the client anymore
    function hatGeometry(C, d) {
        const pos = [], uv = [], idx = [], W = d.atlas.width, H = d.atlas.height;
        const CORNER = { front: [1, 1, 0, 0, 1, 0, 1, 0, 0, 0, 0, 0], right: [1, 1, 1, 1, 1, 0, 1, 0, 1, 1, 0, 0], left: [0, 1, 0, 0, 1, 1, 0, 0, 0, 0, 0, 1], back: [0, 1, 1, 1, 1, 1, 0, 0, 1, 1, 0, 1], top: [1, 1, 1, 0, 1, 1, 1, 1, 0, 0, 1, 0], bottom: [1, 0, 0, 0, 0, 0, 1, 0, 1, 0, 0, 1] };
        const q = new C.Quaternion(), v = new C.Vector3();
        for (const x of d.boxes) for (const n in x.r) {
            const c = CORNER[n], [u0, v0, w, h] = x.r[n], i = pos.length / 3;
            for (let k = 0; k < 4; k++) {
                v.set(x.b[c[k * 3]], x.b[2 + c[k * 3 + 1]], x.b[4 + c[k * 3 + 2]]);
                if (x.q) { q.set(x.q[0], x.q[1], x.q[2], x.q[3]); v.applyQuaternion(q); v.x += x.at[0]; v.y += x.at[1]; v.z += x.at[2]; }
                pos.push(v.x, v.y, v.z); uv.push((u0 + (k & 1 ? w - 0.02 : 0.02)) / W, 1 - (v0 + (k > 1 ? h - 0.02 : 0.02)) / H);
            }
            idx.push(i, i + 2, i + 1, i + 1, i + 2, i + 3);
        }
        const g = new C.BufferGeometry();
        g.setAttribute('position', new C.BufferAttribute(new Float32Array(pos), 3)); g.setAttribute('uv', new C.BufferAttribute(new Float32Array(uv), 2));
        g.setIndex(idx); g.computeVertexNormals();
        return g;
    }
    function dropHat(m) {
        const s = HATS_ON.get(m); if (!s) return;
        HATS_ON.delete(m);
        try { s.mesh.removeFromParent(); CLEAR(s.mesh); } catch (e) {}
        if (m.hatMesh === s.mesh) m.hatMesh = s.theirs || undefined;
        if (s.theirs) s.theirs.visible = true;
    }
    function putHat(m, id, me, grown) {
        const d = hatById(id), head = m.meshes && m.meshes.head;
        if (!d || !m.headPivot || !head) { dropHat(m); return; }
        let s = HATS_ON.get(m);
        if (!s) {
            const C = THREE, b = Y.hatData.build(d), skin = head.material;
            if (!skin || !skin.map) return;
            const tex = new C.Texture(b.atlas); tex.magFilter = tex.minFilter = 1003; tex.generateMipmaps = false; tex.colorSpace = skin.map.colorSpace; tex.needsUpdate = true;
            const mat = skin.clone(); mat.map = tex; mat.side = 2; mat.alphaTest = 0.5; mat.transparent = false; mat.needsUpdate = true;
            const mesh = new C.Mesh(hatGeometry(C, b), mat); mesh.castShadow = true;
            litLike(mesh, () => m.meshes && m.meshes.head);
            if (!me) onlyIf(mesh, () => seen(m) && !m.lodFar);
            HATS_ON.set(m, s = { mesh, id, look: b, theirs: null });
        }
        if (s.mesh.parent !== m.headPivot) m.headPivot.add(s.mesh);
        // Miniblox's own hat would poke through
        if (m.hatMesh && m.hatMesh !== s.mesh) { s.theirs = m.hatMesh; s.theirs.visible = false; }
        if (me) s.mesh.visible = head.visible !== false;
        else m.hatMesh = s.mesh;
        const h = (m.skinnedArmor || m.armorMesh || {}).helmet, big = !!(h && h.visible);   // a helmet needs a little more room
        const [x, y, z, up] = Y.figure.hatFit(s.look, grown), k = big ? 1.1 : 1;
        s.mesh.scale.set(x * k, y * k, z * k); s.mesh.position.y = big ? up * k - 0.025 : up;
    }
    function syncHat() {
        const want = wearers(hatMod, 'h', 'hats');
        for (const [m, s] of HATS_ON) { const w = want.get(m); if (!w || w[0] !== s.id) dropHat(m); }
        for (const [m, [id, me, big]] of want) putHat(m, id, me, big);
    }
    const hatMod = Y.define({
        id: 'yetihat', name: 'Yeti Hats', icon: 'hat', cat: 'visual', defaultOn: true,
        desc: 'Wear a hat.', page: 'cosmetics',
        options: [],
        enable() { queueMicrotask(syncHat); }, disable() { syncHat(); }
    });
    Y.on('tick', syncHat);
    Y.on('equip', k => { if (k === 'hat') syncHat(); });
    // things you can dye remember their color
    const inColor = id => { const c = (Y.data('dyes') || {})[id], d = hatById(id); return d && d.tint && c ? id + '-' + c : id; };
    const plainId = id => { const d = hatById(id); return d ? d.of || d.id : ''; };
    function dye(color) {
        const id = plainId(equip().hat), c = String(color).replace('#', '').toLowerCase(); if (!id || !/^[0-9a-f]{6}$/.test(c)) return;
        Y.data('dyes', Object.assign({}, Y.data('dyes'), { [id]: c }));
        setEquip('hat', id + '-' + c);
    }
    // skins.js does the rest
    function wearSkin(id) { setEquip('skin', id); if (id && !Y.skin.mod._on) Y.mods.setOn(Y.skin.mod, true); }
    if (equip().skin && !Y.skin.find(equip().skin)) setEquip('skin', '');
    function wearHat(id) { setEquip('hat', id); if (id && !hatMod._on) Y.mods.setOn(hatMod, true); }

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    // wavy cape
    const BASE = new WeakMap();   // geometry -> its resting vertex positions
    function capeMeshOf(obj) { if (!obj) return null; if (obj.isMesh) return obj; return (obj.children || []).find(c => c.isMesh) || null; }
    function baseOf(g) {
        let b = BASE.get(g);
        if (b && b.p.length === g.attributes.position.array.length) return b;
        const a = g.attributes.position.array, p = Float32Array.from(a);
        let top = -Infinity, bot = Infinity;
        for (let i = 1; i < p.length; i += 3) { if (p[i] > top) top = p[i]; if (p[i] < bot) bot = p[i]; }
        b = { p, top, bot };
        BASE.set(g, b);
        return b;
    }
    function waveCape(capeObj, t, amp, speed) {
        const mesh = capeMeshOf(capeObj); const g = mesh && mesh.geometry;
        if (!g || !g.attributes || !g.attributes.position) return;
        const b = baseOf(g), a = g.attributes.position.array, H = (b.top - b.bot) || 1;
        for (let i = 0; i < a.length; i += 3) {
            const d = (b.top - b.p[i + 1]) / H;
            a[i + 2] = b.p[i + 2] + amp * Math.pow(d, 1.35) * Math.sin(t * speed - d * 6 + b.p[i] * 3);
        }
        g.attributes.position.needsUpdate = true;
        try { g.computeVertexNormals(); } catch (e) {}
        g.__ytWaved = true;
    }
    function restCape(capeObj) {
        const mesh = capeMeshOf(capeObj); const g = mesh && mesh.geometry;
        if (!g || !g.__ytWaved) return;
        const b = BASE.get(g); if (!b) return;
        g.attributes.position.array.set(b.p); g.attributes.position.needsUpdate = true;
        try { g.computeVertexNormals(); } catch (e) {}
        g.__ytWaved = false;
    }
    const waved = new Set();
    Y.on('frame', (dt, t) => {
        if (!wavy || (!wavy._on && !waved.size)) return;
        const on = wavy._on && Y.inWorld();
        const seen = new Set();
        if (on) {
            const g = G(); const amp = wavy.o.size * 0.02, speed = wavy.o.speed * 1.25, tt = t / 1000;
            const mine = myModel();
            const list = [];
            if (mine && mine.capeMesh) list.push([mine, mine.capeMesh]);
            if (wavy.o.everyone) { try { for (const e of g.world.entities.values()) if (e.mesh && e.mesh !== mine && e.mesh.capeMesh) list.push([e.mesh, e.mesh.capeMesh]); } catch (e) {} }
            for (const [m, c] of list) {
                let a = amp;
                if (wavy.o.motion) { const en = m.entity, v = en && en.motion ? Math.hypot(num(en.motion.x, 0), num(en.motion.z, 0)) : 0; a = amp * (0.7 + Math.min(1.3, v * 6)); }
                waveCape(c, tt + (m.entity ? m.entity.id * 0.7 : 0), a, speed);
                seen.add(c);
            }
        }
        for (const c of waved) if (!seen.has(c)) restCape(c);
        waved.clear(); for (const c of seen) waved.add(c);
    });
    const wavy = Y.define({
        id: 'wavycape', name: 'Wavy Cape', item: 'white_wool', cat: 'visual', defaultOn: true,
        desc: 'Makes your cape wave.',
        options: [
            { id: 'size', label: 'Wave size', type: 'range', min: 1, max: 10, step: 1, def: 4 },
            { id: 'speed', label: 'Wave speed', type: 'range', min: 1, max: 10, step: 1, def: 5 },
            { id: 'motion', label: 'Bigger waves while running', type: 'bool', def: true },
            { id: 'everyone', label: 'Everyone\'s capes', type: 'bool', def: false }
        ]
    });

    // name styles
    const FX = [
        { id: 'frost', name: 'Frost Shimmer' },
        { id: 'aurora', name: 'Aurora' },
        { id: 'ev-n-gold', name: 'Gold' },
        { id: 'ev-n-rainbow', name: 'Rainbow' },
        { id: 'ev-n-fire', name: 'Fire' },
        { id: 'ev-n-galaxy', name: 'Galaxy' }
    ];
    const NCSS = `
/* YetiClient, (c) 2026 Venin. All rights reserved. */
.yt-nfx{-webkit-background-clip:text!important;background-clip:text!important;-webkit-text-fill-color:transparent!important;background-size:220% 100%!important;text-shadow:none!important;filter:none!important;animation:yt-nfx 3s linear infinite!important}
.yt-nfx-frost{background-image:linear-gradient(90deg,#9fd3f5,#ffffff,#7fc0ef,#ffffff,#9fd3f5)!important}
.yt-nfx-ev-n-gold{background-image:linear-gradient(90deg,#c9962b,#ffe9a0,#f2c84b,#fff3c4,#c9962b)!important}
.yt-nfx-aurora{background-image:linear-gradient(90deg,#3fdc9a,#2bb7c9,#9a6bff,#2bb7c9,#3fdc9a)!important}
.yt-nfx-ev-n-fire{background-image:linear-gradient(90deg,#ff5a2a,#ffb13a,#ffe27a,#ff8a2a,#ff5a2a)!important}
.yt-nfx-ev-n-galaxy{background-image:linear-gradient(90deg,#7b6bff,#e07bff,#6fd0ff,#ff8ad0,#7b6bff)!important}
.yt-nfx-ev-n-rainbow{background-image:linear-gradient(90deg,#ff5a5a,#ffd24a,#6fe06f,#4aa8ff,#c98cff,#ff5a5a)!important}
@keyframes yt-nfx{from{background-position:0 0}to{background-position:-220% 0}}`;
    const nameOf = () => { try { const p = P(); return String((p && (p.name || (p.profile && p.profile.username))) || '').trim(); } catch (e) { return ''; } };
    function styleCss() { if (!document.getElementById('yt-nfx-css')) { const st = document.createElement('style'); st.id = 'yt-nfx-css'; st.textContent = NCSS; (document.head || document.documentElement).appendChild(st); } }
    Y.nameFx = { list: FX, css: styleCss, mine: () => worn('nameFx'), myName: () => { try { return P().profile.username || nameOf(); } catch (e) { return nameOf(); } } };   // namecolors.js puts them on names

    // backgrounds
    // Miniblox's own title screen keeps a custom picture (Settings -> Title Screen). Yeti hands its pictures to the
    // same store, so they show up exactly where Miniblox's would and its Reset button still works.
    const BGS = [
        { id: 'yeti-night', name: 'Snowy Yeti', v: 'night' },
        { id: 'yeti-dawn', name: 'Yeti at Dawn', v: 'dawn' },
        { id: 'yeti-aurora', name: 'Yeti Aurora', v: 'aurora' }
    ];
    let titleStore = null;
    async function store() {
        if (titleStore) return titleStore;
        try { const ns = await Y.importModule(await Y.indexReady()); for (const v of Y.exportsOf(ns)) if (v && typeof v === 'object' && typeof v.captureFromGame === 'function' && typeof v.subscribe === 'function') { titleStore = v; break; } } catch (e) {}
        return titleStore;
    }
    const TKEY = 'Custom Title Screen', DKEY = 'Custom Title Screen Depth';
    async function setTitle(url) {
        const s = await store();
        try { localStorage.setItem(TKEY, url); localStorage.removeItem(DKEY); } catch (e) { Y.toast('That picture is too big to save'); return false; }
        if (s) { try { if (s.current) { s.previous = s.current; s.previousDepth = s.currentDepth; } s.current = url; s.currentDepth = null; s.emit(); } catch (e) { /* shows after a reload */ } }
        return true;
    }
    // Miniblox brightens its own panorama with a strong filter; a picture you chose should look like the picture
    function bgCss() {
        let st = document.getElementById('yt-bg-css');
        const id = equip().bg;
        if (!id) { if (st) st.remove(); return; }
        if (!st) { st = document.createElement('style'); st.id = 'yt-bg-css'; (document.head || document.documentElement).appendChild(st); }
        st.textContent = 'img.titleBg{filter:none!important' + (id === 'upload' ? '' : ';image-rendering:pixelated') + '}';
    }
    Y.on('equip', k => { if (k === 'bg') bgCss(); });
    // reset in Miniblox's own settings
    try { if (equip().bg && !localStorage.getItem(TKEY)) setEquip('bg', ''); } catch (e) {}
    bgCss();
    async function resetTitle() {
        const s = await store();
        if (s && typeof s.reset === 'function') { try { s.reset(); } catch (e) {} }
        else { try { localStorage.removeItem(TKEY); localStorage.removeItem(DKEY); } catch (e) {} }
        setEquip('bg', '');
    }
    // shrinks a picture to at most 1920 wide and stores it as JPEG, like Miniblox does with its own captures
    function fitImage(file) {
        return new Promise((res, rej) => {
            const url = URL.createObjectURL(file), img = new Image();
            img.onload = () => {
                const s = Math.min(1, 1920 / Math.max(img.width, img.height));
                const cv = document.createElement('canvas'); cv.width = Math.max(1, Math.round(img.width * s)); cv.height = Math.max(1, Math.round(img.height * s));
                cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
                URL.revokeObjectURL(url);
                res(cv.toDataURL('image/jpeg', 0.86));
            };
            img.onerror = () => { URL.revokeObjectURL(url); rej(new Error('not a picture')); };
            img.src = url;
        });
    }
    function pickImage() {
        const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
        inp.onchange = async () => {
            const f = inp.files && inp.files[0]; if (!f) return;
            try { const url = await fitImage(f); if (await setTitle(url)) { setEquip('bg', 'upload'); Y.toast('Background set'); redraw(); } } catch (e) { Y.toast('Could not open that picture'); }
        };
        inp.click();
    }

    /* The snowy Yeti scene: 480×270 pixel art, scaled up 4× with hard edges. Sky bands are dithered like old games. */
    const YETI_HALF = [
        '..........WWWWWW', '........WWWWWWWW', '......WWWWWWWWWW', '.....WWWWWWWWWWW', '....wWWWWWWWWWWW',
        '....WWWWbbbbbbbb', '...wWWWbBBBBBBBB', '...WWWbBBBkkBBBB', '...WWWbBBBkeBBBB', '...wWWbBBBkkBBBB',
        '...WWWbBBBBBBBBB', '...WWWbBBmmmmmmm', '...wWWbBBmttmttm', '...WWWWbBBmmmmmm', '....WWWWbbbbbbbb',
        '..wWWWWWWWWWWWWW', '.wWWWWWWWWWWWWWW', 'wWWWWWWWWWWWWWWW', 'WWWWwWWWWWWWWWWW', 'WWWWwWWWWWwWWWWW',
        'WWWw.wWWWWWWWWWW', 'WWWw.WWWWWWWWWWW', 'WWWw.wWWWWWwWWWW', 'WWWW.WWWWWWWWWWW', 'WWWw.wWWWWWWWWWW',
        'wWWW.WWWWWWWwWWW', 'BBBB.wWWWWWWWWWW', 'BBBB.WWWWWWWWWWW', 'bBBb.wWWWWWWWWWW', '....wWWWWWWWWWWW',
        '....WWWWWWWWWWWW', '....wWWWWWWWWWWW', '.....WWWWWWW....', '.....WWWWWWW....', '.....wWWWWWW....',
        '.....WWWWWWW....', '.....wWWWWWW....', '....BBBBBBBB....', '....bBBBBBBB....'
    ];
    const YETI_HAT = ['............rr..', '..........rrrr..', '........rrrrRr..', '......rrrrrrr...', '....wwwwwwwwwwww', '....wwwwwwwwwwww'];
    function drawScene(v) {
        const Wd = 480, Ht = 270, cv = document.createElement('canvas'); cv.width = Wd; cv.height = Ht;
        const x = cv.getContext('2d'), R = rng(v === 'dawn' ? 11 : v === 'aurora' ? 23 : 5);
        const px = (a, b, c) => { x.fillStyle = c; x.fillRect(a, b, 1, 1); };
        const rect = (a, b, w, hh, c) => { x.fillStyle = c; x.fillRect(a, b, w, hh); };
        const SKY = {
            night: ['#070b1f', '#0b1230', '#101a40', '#16234f', '#1d2d5e', '#24386c', '#2d4579', '#375386'],
            dawn: ['#1e1f45', '#2d2a5a', '#48346c', '#6a4078', '#924d7c', '#bd6378', '#e2846f', '#f4a979'],
            aurora: ['#050a1a', '#081028', '#0b1633', '#0f1d40', '#13244c', '#182c58', '#1e3563', '#253f6e']
        }[v];
        const bayer = [[0, 8, 2, 10], [12, 4, 14, 6], [3, 11, 1, 9], [15, 7, 13, 5]];
        const skyH = 190;
        for (let y = 0; y < skyH; y++) {
            const f = y / skyH * (SKY.length - 1), i = Math.floor(f), fr = f - i;
            for (let a = 0; a < Wd; a++) px(a, y, fr * 16 > bayer[y & 3][a & 3] + 0.5 ? SKY[Math.min(i + 1, SKY.length - 1)] : SKY[i]);
        }
        // stars, moon or sun
        const starN = v === 'dawn' ? 40 : 160;
        for (let i = 0; i < starN; i++) { const a = Math.floor(R() * Wd), b = Math.floor(R() * (v === 'dawn' ? 70 : 140)); px(a, b, R() < 0.15 ? '#ffe9a0' : R() < 0.5 ? '#c9d6ff' : '#ffffff'); if (R() < 0.08) { px(a + 1, b, '#7f8fc0'); px(a - 1, b, '#7f8fc0'); px(a, b + 1, '#7f8fc0'); px(a, b - 1, '#7f8fc0'); } }
        if (v === 'night' || v === 'aurora') {
            const mx = 92, my = 46;
            for (let dy = -9; dy <= 9; dy++) for (let dx = -9; dx <= 9; dx++) { const d = dx * dx + dy * dy; if (d <= 81) px(mx + dx, my + dy, d > 64 ? '#d8dcc0' : '#f1eed2'); }
            for (const [dx, dy, s] of [[-3, -2, 2], [3, 3, 3], [-1, 5, 1], [4, -4, 1]]) rect(mx + dx, my + dy, s, s, '#d6d3b4');
        } else {
            for (let dy = -14; dy <= 0; dy++) for (let dx = -14; dx <= 14; dx++) if (dx * dx + dy * dy <= 196) px(360 + dx, 176 + dy, dx * dx + dy * dy > 150 ? '#ffc98a' : '#ffe2a6');
        }
        if (v === 'aurora') {
            const bands = [['#3fdc9a', 30, 0.021, 14], ['#2bb7c9', 46, 0.017, 10], ['#9a6bff', 62, 0.013, 9]];
            for (const [c, base, k, amp] of bands) for (let a = 0; a < Wd; a++) {
                const y0 = Math.round(base + Math.sin(a * k + base) * amp + Math.sin(a * k * 2.7) * 4);
                const len = 10 + Math.round(6 * Math.sin(a * 0.05 + base));
                for (let b = 0; b < len; b++) if ((a + b) % (b > len * 0.6 ? 3 : 1) === 0) px(a, y0 + b, c);
            }
        }
        // mountain ridges
        const ridge = (baseY, amp, rough, col, snow, seed) => {
            const r = rng(seed); let y = baseY; const ys = [];
            for (let a = 0; a < Wd; a++) { y += (r() - 0.5) * rough; y += (baseY - y) * 0.04; const peak = Math.sin(a * 0.018 + seed) * amp; ys.push(Math.round(y - peak)); }
            for (let a = 0; a < Wd; a++) { rect(a, ys[a], 1, Ht - ys[a], col); const cap = ys[a] < baseY - amp * 0.35 ? 4 + Math.round(r() * 3) : 0; if (cap) rect(a, ys[a], 1, cap, snow); }
            return ys;
        };
        const far = { night: ['#2a3c6e', '#c9d7f0'], dawn: ['#7a5a8c', '#f6d6c8'], aurora: ['#1d2c58', '#a9bfe6'] }[v];
        const mid = { night: ['#1c2a52', '#e8eefa'], dawn: ['#4d3a6a', '#f8e4dc'], aurora: ['#141f42', '#cfdcf2'] }[v];
        ridge(150, 34, 3, far[0], far[1], 3);
        ridge(178, 22, 4, mid[0], mid[1], 9);
        // snowy ground with drifts
        const snow = { night: ['#8fa5cb', '#7a91ba', '#647ba6'], dawn: ['#c4a3b5', '#ab8aa2', '#8e6f8e'], aurora: ['#7794be', '#617dab', '#4b6592'] }[v];   // dim, so white menu text stays readable on it
        const gy = a => Math.round(206 + Math.sin(a * 0.02) * 5 + Math.sin(a * 0.07 + 1) * 2);
        for (let a = 0; a < Wd; a++) { const y0 = gy(a); rect(a, y0, 1, Ht - y0, snow[0]); px(a, y0, '#ffffff'); }
        for (let i = 0; i < 260; i++) { const a = Math.floor(R() * Wd), b = gy(a) + 3 + Math.floor(R() * 60); if (b < Ht) px(a, b, R() < 0.6 ? snow[1] : '#c9d8ef'); }
        // the hill the Yeti stands on: its top sits in the one gap the main menu leaves open
        const hillY = a => { const s = t => t * t * (3 - 2 * t), k = a < 292 ? s(clamp((a - 196) / 96, 0, 1)) : 1, r = a > 366 ? (a - 366) * 0.16 : 0; return Math.round(gy(a) + (114 - gy(a)) * k + r + Math.sin(a * 0.11) * 1.5 * k); };
        for (let a = 196; a < Wd; a++) {
            const y0 = hillY(a), y1 = gy(a); if (y0 >= y1) continue;
            for (let b = y0; b < y1; b++) { const d = (b - y0) / 90 + ((a + b) % 2) * 0.06; px(a, b, d < 0.3 ? snow[0] : d < 0.7 ? snow[1] : snow[2]); }
            rect(a, y0, 1, 2, '#eef4ff');
        }
        for (const [a, b, w] of [[236, 168, 9], [268, 146, 7], [402, 150, 10], [440, 176, 8], [350, 158, 8], [306, 182, 11]]) { rect(a, b, w, 3, '#46506e'); rect(a + 1, b - 1, w - 2, 1, '#eef4ff'); rect(a + 2, b + 3, w - 4, 1, '#333b55'); }
        // pine trees with snow on the branches
        const tree = (cx, by, s, dark) => {
            rect(cx - 1, by - 3, 2, 3, '#3a2a22');
            for (let tier = 0; tier < 3; tier++) {
                const top = by - 3 - (tier + 1) * s * 2.2, w = (3 - tier) * s + 2;
                for (let r = 0; r < s * 3; r++) { const ww = Math.round((r / (s * 3)) * w); rect(cx - ww, Math.round(top + r), ww * 2 + 1, 1, dark); if (r % 3 === 0 && ww > 1) { px(cx - ww, Math.round(top + r), '#ffffff'); px(cx + ww, Math.round(top + r), '#e8eefa'); } }
            }
            rect(cx - 1, Math.round(by - 3 - 3 * s * 2.2) - 1, 3, 2, '#ffffff');
        };
        const tc = v === 'dawn' ? '#2d3c3a' : '#16302f';
        for (const [cx, s] of [[18, 4], [44, 3], [150, 3], [176, 4], [214, 3], [262, 2], [430, 4], [458, 3], [470, 2]]) tree(cx, (cx > 200 ? hillY(cx) : gy(cx)) + 2, s, tc);
        // a cabin with a warm window and smoke
        const cxb = 96, cyb = gy(96) + 1;
        rect(cxb - 22, cyb - 22, 44, 22, '#5a3a28'); for (let r = 0; r < 22; r += 4) rect(cxb - 22, cyb - 22 + r, 44, 1, '#4a2f20');
        for (let r = 0; r < 14; r++) rect(cxb - 26 + r, cyb - 22 - r, 52 - r * 2, 1, r < 3 ? '#ffffff' : '#e8eefa');
        rect(cxb - 6, cyb - 15, 10, 8, '#ffd27a'); rect(cxb - 1, cyb - 15, 1, 8, '#5a3a28'); rect(cxb - 6, cyb - 11, 10, 1, '#5a3a28');
        rect(cxb + 12, cyb - 38, 5, 10, '#6b6b78'); rect(cxb + 12, cyb - 39, 5, 2, '#ffffff');
        for (let i = 0; i < 6; i++) rect(cxb + 13 + Math.round(Math.sin(i) * 3), cyb - 44 - i * 6, 4 - (i > 3 ? 1 : 0), 3, 'rgba(220,226,240,' + (0.6 - i * 0.08) + ')');
        // the Yeti, big enough that its face shows between Miniblox's cards and side panel
        const YS = 2, art = YETI_HALF.map(r => r + r.split('').reverse().join(''));
        const pal = { W: '#f4f7ff', w: '#cfdcee', B: '#8fb8de', b: '#6e98c4', k: '#1a1f33', e: '#ffffff', m: '#2b2f4a', t: '#ffffff', r: '#d33b35', R: '#9c2722' };
        const yx = 292, yy = 117 - art.length * YS;
        for (let dx = -8; dx <= 72; dx++) { const d = Math.abs(dx - 32) / 40; if (d < 1) rect(yx + dx, yy + art.length * YS - 1, 1, d < 0.7 ? 2 : 1, snow[2]); }
        const sprite = (rows, ox, oy) => rows.forEach((row, r) => { for (let c = 0; c < row.length; c++) {
            const k = row[c], col = pal[k]; if (!col) continue;
            rect(ox + c * YS, oy + r * YS, YS, YS, col);
            // tufts of fur and knit, so it is not made of flat squares
            const alt = { W: ['#ffffff', '#e2eaf7'], w: ['#e4edf8', '#b9cae0'], B: ['#9cc4e8', '#84add4'], r: ['#e04a43', '#b9322c'] }[k];
            if (alt && R() < 0.4) px(ox + c * YS + Math.floor(R() * YS), oy + r * YS + Math.floor(R() * YS), alt[R() < 0.5 ? 0 : 1]);
        } });
        sprite(art, yx, yy);
        if (v === 'night') { const hat = YETI_HAT.map(r => r + r.split('').reverse().join('')); sprite(hat, yx, yy - 5 * YS); rect(yx + 29, yy - 8 * YS, 6, 6, '#ffffff'); rect(yx + 30, yy - 8 * YS + 5, 5, 1, '#cfdcee'); }
        // falling snow
        for (let i = 0; i < 220; i++) { const a = Math.floor(R() * Wd), b = Math.floor(R() * Ht), s = R() < 0.2 ? 2 : 1; rect(a, b, s, s, R() < 0.3 ? 'rgba(255,255,255,.6)' : '#ffffff'); }
        // scale up with hard edges
        const big = document.createElement('canvas'); big.width = 1920; big.height = 1080;
        const bx = big.getContext('2d'); bx.imageSmoothingEnabled = false; bx.drawImage(cv, 0, 0, 1920, 1080);
        return { small: cv, big };
    }
    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.
    const bgCache = {};
    function bgThumb(b) { if (!bgCache[b.id]) bgCache[b.id] = drawScene(b.v); const t = document.createElement('canvas'); t.width = 240; t.height = 135; const c = t.getContext('2d'); c.imageSmoothingEnabled = false; c.drawImage(bgCache[b.id].small, 0, 0, 240, 135); return t.toDataURL(); }
    async function useBg(id) {
        const b = BGS.find(x => x.id === id); if (!b) return;
        if (!bgCache[id]) bgCache[id] = drawScene(b.v);
        if (await setTitle(bgCache[id].big.toDataURL('image/png'))) { setEquip('bg', id); Y.toast(b.name + ' is on the main menu now'); redraw(); }
    }
    const bgMod = Y.define({
        id: 'menubg', name: 'Menu Background', icon: 'img', cat: 'visual', always: true,
        desc: 'Puts your own picture on the main menu.',
        extraRows(into, ui) {
            into.appendChild(ui.buttonsRow('Your own picture', '', [{ label: 'Upload', kind: 'go', onClick: pickImage }]));
            into.appendChild(ui.buttonsRow('Yeti backgrounds', '', BGS.map(b => ({ label: b.name, onClick: () => useBg(b.id) }))));
            into.appendChild(ui.buttonsRow('Miniblox\'s background', '', [{ label: 'Reset', onClick: () => { resetTitle(); Y.toast('Background reset'); } }]));
        }
    });
    Y.background = { set: setTitle, reset: resetTitle, use: useBg, pick: pickImage, draw: drawScene };

    // the page in the menu
    const PCSS = `
/* YetiClient, (c) 2026 Venin. All rights reserved. */
.yt-wear{display:grid;grid-template-columns:repeat(auto-fill,minmax(98px,1fr));gap:6.8px}
.yt-capebtn{all:unset;box-sizing:border-box;display:flex;flex-direction:column;align-items:center;gap:6px;padding:0 0 7px;background:rgba(255,255,255,.06);border:2px solid rgba(255,255,255,.13);cursor:pointer;font-size:11.8px;letter-spacing:.5px;line-height:1.2;text-align:center}
.yt-capebtn:hover{background:rgba(255,255,255,.15);border-color:rgba(255,255,255,.45)}
.yt-capebtn.on{border-color:#7fd8d0;background:rgba(20,184,166,.22)}
.yt-capebtn canvas{width:100%!important}
.yt-capebtn.no span,.yt-card.no b{opacity:.6}
.yt-capebtn.no canvas,.yt-card.no .pv{opacity:.5}
.yt-capebtn span svg,.yt-card b svg{display:inline-block;vertical-align:-1px;margin-right:4px}
.yt-capebtn canvas,.yt-mirror canvas{background:rgba(196,212,240,.13)}
.yt-bar.wrap .yt-tabs{flex-wrap:wrap}
.yt-bar.wrap{align-items:flex-start}
.yt-try{display:flex;gap:10.2px;align-items:flex-start}
.yt-try>.yt-wear{flex:1;min-width:0}
.yt-mirror{position:sticky;top:0;width:196px;flex:none;box-sizing:border-box;padding:8px 8px 10px;background:rgba(0,0,0,.28);border:2px solid rgba(255,255,255,.13);font-size:12.4px;letter-spacing:.5px}
.yt-mirror div{display:flex;align-items:center;gap:6px;min-height:24px}
.yt-mirror div span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.yt-mirror div .yt-size{flex:1;width:0;min-width:0;margin:0 0 4px 20px}
.yt-mirror div small{width:36px;text-align:right;opacity:.8;margin-bottom:4px}
.yt-mirror div button{all:unset;cursor:pointer;opacity:.6;padding:3px;display:flex}
.yt-mirror div button:hover{opacity:1}
@media (max-width:760px){.yt-mirror{display:none}}
.yt-shopgrid{display:grid;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:6.8px;margin:0 0 10px}
.yt-card{display:flex;flex-direction:column;background:rgba(255,255,255,.06);border:2px solid rgba(255,255,255,.13);cursor:pointer}
.yt-card:hover{border-color:rgba(255,255,255,.45)}
.yt-card.on{border-color:#7fd8d0}
.yt-card .pv{height:106px;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.28);overflow:hidden}
.yt-card .pv img{width:100%;height:100%;object-fit:cover;image-rendering:pixelated}
.yt-card .pv .nm{font-size:20px;letter-spacing:1px}
.yt-card b{font-weight:400;font-size:13px;padding:7px 9px;display:flex;align-items:baseline;gap:8px}
.yt-card b span{flex:1;min-width:0}
.yt-capebtn .yt-rarity{margin-top:-2px}
.yt-dye{width:34px;height:20px;flex:none}`;
    const V = { tab: 'skin', group: '', find: '', hats: '', rare: '' };
    const GROUPS = ['Paintings', 'Japanese prints', 'Space', 'Scenes', 'Fabrics', 'Patterns', 'Emblems', 'Flags', 'Yeti', 'Events'];
    // what other players get to see: only things from the lists, and only what is switched on
    function shown() {
        const c = worn('cape'), d = worn('hat');
        return { skin: Y.skin.mod._on ? worn('skin') : '', cape: capeMod._on && c !== 'own' && capeById(c) ? c : '', hat: hatMod._on && hatById(d) ? d : '', nameFx: Y.mods.isOn('namecolor') ? worn('nameFx') : '', size: size.cape === 100 && size.hat === 100 ? '' : size.cape + ',' + size.hat };
    }
    // what you have on, or the thing the mouse is over
    const TRY = { skin: null, cape: null, hat: null };
    function outfit(over) {
        const c = capeById(over && over.cape !== undefined ? over.cape : worn('cape')), d = hatById(over && over.hat !== undefined ? over.hat : worn('hat'));
        const cape = c && capeLook(c), s = TRY.skin && Y.skin.look(Y.skin.find(TRY.skin));
        return { ...(s ? { skin: s } : {}), cape: cape ? { ...cape, size: size.cape / 100 } : null, hat: d ? { ...Y.hatData.build(d), size: size.hat / 100 } : null };
    }
    // you in front of a mirror, next to the list
    function mirror(back) {
        const box = h('<div class="yt-mirror"></div>');
        const st = Y.figure.stage({ w: 174, h: 262, yaw: back ? Math.PI - 0.5 : 0.45, get box() { return size.hat > 115 && worn('hat') ? [-0.86, 0.86, -0.92, 2.2] : [-0.74, 0.74, -0.92, 1.76]; }, look: t => { const o = outfit({ cape: TRY.cape === null ? undefined : TRY.cape, hat: TRY.hat === null ? undefined : TRY.hat }); o.sway = 0.05 + Math.sin(t * 1.7) * 0.05; return o; } });
        const rows = h('<div style="display:block"></div>'); box.append(st.cv, rows);
        const fill = () => {
            rows.innerHTML = '';
            for (const [k, it, none, off] of [['skin', Y.skin.find(worn('skin')), 'Your own skin', wearSkin], ['cape', capeById(worn('cape')), 'No cape', wear], ['hat', hatById(worn('hat')), 'No hat', wearHat]]) {
                const r = h(`<div>${Y.icon(k === 'skin' ? 'shirt' : k, '#fff', 14)}<span>${esc(it ? it.name : none)}</span></div>`);
                if (it) { const b = h(`<button type="button" title="Take off">${Y.icon('close', '#fff', 11)}</button>`); b.onclick = () => off(''); r.appendChild(b); }
                rows.appendChild(r);
                if (it && k !== 'skin') {
                    const z = h(`<div title="Double-click for the normal size"><input type="range" class="yt-range yt-size" min="50" max="150" step="5" value="${size[k]}"><small>${size[k]}%</small></div>`), i = z.querySelector('input');
                    i.oninput = () => { size[k] = pct(i.value); i.nextSibling.textContent = size[k] + '%'; (k === 'cape' ? syncCape : syncHat)(); };
                    i.onchange = () => setEquip(k + 'Size', size[k]);
                    z.ondblclick = () => { i.value = 100; i.oninput(); i.onchange(); };
                    rows.appendChild(z);
                }
                if (k === 'hat' && it && it.tint) {
                    const p = h(`<div>${Y.icon('pen', '#fff', 14)}<span>Color</span><input type="color" class="yt-color yt-dye" value="${it.color || it.tint}" title="Pick a color"></div>`), i = p.querySelector('input');
                    let wait = 0; i.oninput = () => { clearTimeout(wait); wait = setTimeout(() => dye(i.value), 60); };
                    rows.appendChild(p);
                }
            }
        };
        fill(); box.fill = fill;
        return box;
    }
    let pageBox = null;   // the open list and mirror, so putting something on doesn't rebuild the page
    Y.on('equip', k => {
        if (!pageBox || !pageBox.isConnected || !/^(skin|cape|hat)$/.test(k)) return;
        const now = k === 'hat' ? plainId(worn('hat')) : worn(k);
        for (const b of pageBox.querySelectorAll('[data-' + k + ']')) b.classList.toggle('on', b.dataset[k] === now);
        if (document.activeElement && document.activeElement.classList.contains('yt-dye') && pageBox.contains(document.activeElement)) return;   // the color window is open
        const m = pageBox.querySelector('.yt-mirror'); if (m) m.fill();
    });
    function redraw() { try { if (Y.menu.isOpen() && Y.menu.page && Y.menu.page.id === 'cosmetics') { Y.menu._keepScroll = true; Y.menu.refresh(); } } catch (e) {} }
    function tabRow(items, get, set) {
        const t = h('<div class="yt-tabs"></div>');
        for (const [k, l] of items) {
            const b = h(`<button type="button" class="${get() === k ? 'on' : ''}">${esc(l)}</button>`);
            b.onclick = () => { set(k); for (const x of t.children) x.classList.toggle('on', x === b); };
            t.appendChild(b);
        }
        return t;
    }
    const lock = id => owned(id) ? '' : Y.icon('medal', '#fff', 11);
    // in "All": what you got from events comes first, what you don't have is only on the Events tab
    const yoursFirst = list => [...list.filter(x => isEvent(x.id) && owned(x.id)), ...list.filter(x => !isEvent(x.id))];
    const rare = (kind, x) => Y.rarity.of(kind, x.id, x.group), tag = (kind, x) => Y.rarity.tag(rare(kind, x));
    const fits = (kind, x) => !V.rare || rare(kind, x).id === V.rare;
    const claim = () => { const d = h('<div></div>'), r = Y.hub && Y.hub.claimRow(Y.ui); if (r) { d.appendChild(r); d.style.marginBottom = '10px'; } return d; };
    function capesTab(el) {
        const bar = h('<div class="yt-bar wrap"></div>'), inp = h('<input class="yt-in" type="text" placeholder="Search">'), grid = h('<div class="yt-wear"></div>'), won = claim();
        const fill = () => {
            const q = V.find.trim().toLowerCase(), now = worn('cape');
            grid.innerHTML = '';
            const put = (c, name) => {
                const b = h(`<button type="button" class="yt-capebtn${now === c.id ? ' on' : ''}${owned(c.id) ? '' : ' no'}" data-cape="${esc(c.id)}"><span>${lock(c.id)}${esc(name)}</span>${tag('cape', c)}</button>`);
                const cv = Y.figure.picture(b, { w: 92, h: 118, yaw: Math.PI - 0.38, spin: 0.7, shadow: false, box: [-0.62, 0.62, -0.84, 0.94], look: t => { const cape = capeLook(c, () => cv.redraw()); if (!cape) return null; const d = hatById(worn('hat')); return { cape, hat: d ? Y.hatData.build(d) : null, sway: t === null ? 0.02 : 0.08 + Math.sin(t * 3) * 0.07 }; } });
                b.insertBefore(cv, b.firstChild);
                b.onclick = pick(c.id); b.onmouseenter = () => { TRY.cape = c.id; }; b.onmouseleave = () => { TRY.cape = null; };
                grid.appendChild(b);
            };
            const pick = id => () => { if (!owned(id)) Y.toast(NOT_YOURS); else wear(worn('cape') === id ? '' : id); };
            if (!q && !V.group && !V.rare) {
                const up = h(`<button type="button" class="yt-capebtn"><div style="width:92px;height:118px;display:flex;align-items:center;justify-content:center">${Y.icon('img', '#fff', 26)}</div><span>${ownCape ? 'Change picture' : 'Use a picture'}</span></button>`);
                up.onclick = pickCape; grid.appendChild(up);
                if (ownCape) put(ownCape, ownCape.name);
            }
            won.style.display = V.group === 'Events' ? '' : 'none';
            for (const c of V.group || V.rare ? CAPES : yoursFirst(CAPES)) if (fits('cape', c) && (!V.group || c.group === V.group) && (!q || (c.name + ' ' + c.group).toLowerCase().includes(q))) put(c, c.name);
            if (!grid.children.length) grid.appendChild(h('<div class="yt-empty">Nothing here</div>'));
        };
        inp.value = V.find; inp.oninput = () => { V.find = inp.value; fill(); };
        bar.append(tabRow([['', 'All'], ...GROUPS.map(g => [g, g])], () => V.group, k => { V.group = k; fill(); }), Y.rarity.pick(inp, V.rare, l => { V.rare = l; fill(); }));
        const both = h('<div class="yt-try"></div>'); both.append(grid, mirror(true)); pageBox = both;
        el.append(bar, won, both);
        fill();
        el.appendChild(h('<div class="yt-foot">Pictures from the Art Institute of Chicago, NASA, Wikimedia Commons, OpenGameArt, Kenney and Flagpedia, all free to use.' + seenBy(' Your own picture is only shown to you.') + '</div>'));
    }
    function skinsTab(el) {
        const grid = h('<div class="yt-wear"></div>'), now = worn('skin'), both = h('<div class="yt-try"></div>');
        for (const s of Y.skin.list) {
            const b = h(`<button type="button" class="yt-capebtn${now === s.id ? ' on' : ''}" data-skin="${s.id}"><span>${esc(s.name)}</span>${tag('skin', s)}</button>`);
            const cv = Y.figure.picture(b, { w: 92, h: 126, yaw: 0.42, spin: 0.9, shadow: false, box: [-0.66, 0.66, -0.93, 1.33], look: () => { const l = Y.skin.look(s, () => cv.redraw()); return l && { skin: l }; } });
            b.insertBefore(cv, b.firstChild);
            b.onclick = () => wearSkin(worn('skin') === s.id ? '' : s.id); b.onmouseenter = () => { TRY.skin = s.id; }; b.onmouseleave = () => { TRY.skin = null; };
            grid.appendChild(b);
        }
        both.append(grid, mirror(false)); pageBox = both;
        el.append(both, h('<div class="yt-foot">Crimson is by discra, all the others are by kokumei.' + (Y.online && Y.online.shows('share') ? ' Other YetiClient players see the skin you pick. Everybody else sees the one you have in Miniblox. A skin you painted yourself is only shown to you.' : ' Only you see the skin, Yeti Online is off.') + '</div>'));
    }
    const seenBy = more => (Y.online && Y.online.shows('share') ? ' Other YetiClient players see what you wear.' + more : ' Only you see what you wear, Yeti Online is off.');
    function hatsTab(el) {
        const bar = h('<div class="yt-bar wrap"></div>'), inp = h('<input class="yt-in" type="text" placeholder="Search">'), grid = h('<div class="yt-wear"></div>'), won = claim();
        const fill = () => {
            const q = V.find.trim().toLowerCase(), now = plainId(worn('hat'));
            grid.innerHTML = '';
            won.style.display = V.hats === 'Events' ? '' : 'none';
            for (const d of V.hats || V.rare ? HATS : yoursFirst(HATS)) {
                if (!fits('hat', d) || (V.hats && d.group !== V.hats) || (q && !(d.name + ' ' + d.group).toLowerCase().includes(q))) continue;
                const b = h(`<button type="button" class="yt-capebtn${now === d.id ? ' on' : ''}${owned(d.id) ? '' : ' no'}" data-hat="${esc(d.id)}"><span>${lock(d.id)}${esc(d.name)}</span>${tag('hat', d)}</button>`);
                b.insertBefore(Y.figure.picture(b, { w: 92, h: 100, yaw: 0.5, spin: 0.8, shadow: false, box: Y.figure.HEAD, look: () => ({ hat: Y.hatData.build(hatById(inColor(d.id))) }) }), b.firstChild);
                b.onclick = () => { if (!owned(d.id)) Y.toast(NOT_YOURS); else wearHat(plainId(worn('hat')) === d.id ? '' : inColor(d.id)); }; b.onmouseenter = () => { TRY.hat = inColor(d.id); }; b.onmouseleave = () => { TRY.hat = null; };
                grid.appendChild(b);
            }
            if (!grid.children.length) grid.appendChild(h('<div class="yt-empty">Nothing here</div>'));
        };
        inp.value = V.find; inp.oninput = () => { V.find = inp.value; fill(); };
        bar.append(tabRow([['', 'All'], ...Y.hatData.groups.map(g => [g, g])], () => V.hats, k => { V.hats = k; fill(); }), Y.rarity.pick(inp, V.rare, l => { V.rare = l; fill(); }));
        const both = h('<div class="yt-try"></div>'); both.append(grid, mirror(false)); pageBox = both;
        el.append(bar, won, both);
        fill();
        el.appendChild(h('<div class="yt-foot">You can pick the color of a blindfold under your player once you wear it.' + seenBy('') + '</div>'));
    }
    function cards(el, kind, list, now, pic, use) {
        const grid = h('<div class="yt-shopgrid"></div>');
        for (const it of list) {
            const c = h(`<div class="yt-card${now === it.id ? ' on' : ''}${owned(it.id) ? '' : ' no'}"><div class="pv">${pic(it)}</div><b><span>${lock(it.id)}${esc(it.name)}</span>${tag(kind, it)}</b></div>`);
            c.onclick = () => { if (owned(it.id)) use(it); else Y.toast(NOT_YOURS); }; grid.appendChild(c);
        }
        el.appendChild(grid);
    }
    Y.menu.addPage({
        id: 'cosmetics', label: 'Cosmetics', icon: 'cape', color: '#8fc7ff', order: 44,
        render(el, ui) {
            if (!document.getElementById('yt-cos-css')) { const st = document.createElement('style'); st.id = 'yt-cos-css'; st.textContent = PCSS + NCSS; document.head.appendChild(st); }
            el.appendChild(tabRow([['skin', 'Skins'], ['cape', 'Capes'], ['hat', 'Hats'], ['name', 'Name styles'], ['bg', 'Menu backgrounds']], () => V.tab, k => { V.tab = k; V.find = ''; Y.menu.refresh(); }));
            const eq = equip();
            TRY.skin = TRY.cape = TRY.hat = null;
            if (V.tab === 'skin') skinsTab(el);
            else if (V.tab === 'cape') capesTab(el);
            else if (V.tab === 'hat') hatsTab(el);
            else if (V.tab === 'name') cards(el, 'name', [{ id: '', name: 'Plain' }, ...FX], worn('nameFx'), f => `<span class="nm${f.id ? ' yt-nfx yt-nfx-' + f.id : ''}">${esc(nameOf() || 'YourName')}</span>`, f => { setEquip('nameFx', f.id); redraw(); });
            else {
                cards(el, 'bg', BGS, eq.bg, b => `<img src="${bgThumb(b)}" alt="">`, b => useBg(b.id));
                el.appendChild(ui.buttonsRow('Your own picture', '', [{ label: 'Upload', kind: 'go', onClick: pickImage }]));
                el.lastChild.style.marginBottom = '6.8px';
                el.appendChild(ui.buttonsRow('Miniblox\'s background', '', [{ label: 'Reset', onClick: () => { resetTitle(); redraw(); } }]));
            }
        }
    });
    // what events can give away. The emotes are in emotes.js
    const EVENT = [...CAPES.map(c => ['cape', c]), ...HATS.map(d => ['hat', d]), ...FX.map(f => ['name style', f])].filter(([, x]) => isEvent(x.id)).map(([kind, x]) => ({ id: x.id, name: x.name, kind }));
    // a small picture of one of them, or nothing for a name style
    function preview(host, id) {
        const c = capeById(id), d = c ? null : hatById(id); if (!c && !d) return null;
        const cv = Y.figure.picture(host, { w: 54, h: 62, yaw: c ? Math.PI - 0.38 : 0.5, spin: 0.7, shadow: false, box: c ? [-0.62, 0.62, -0.84, 0.94] : Y.figure.HEAD, look: () => { if (d) return { hat: Y.hatData.build(d) }; const cape = capeLook(c, () => cv.redraw()); return cape ? { cape, sway: 0.03 } : null; } });
        return cv;
    }
    // something came in or was taken back
    if (taken.length) {
        const off = Y.on('tick', () => {
            if (!Y.game() || Y.inWorld() || document.querySelector('.yt-offer')) return; off();
            const name = { cape: capeById, hat: hatById, nameFx: id => FX.find(f => f.id === id) }, lost = taken.filter(k => isEvent(equip()[k]) && !owned(equip()[k])).map(k => name[k](equip()[k]).name);
            if (lost.length) Y.toast(lost.length > 1 ? `${lost.join(' and ')} are event prizes now. If you win them, you have them on again` : `${lost[0]} is an event prize now. If you win it, you have it on again`, 9000);
        });
    }
    Y.on('earned', () => { styleCss(); syncCape(); syncHat(); redraw(); if (Y.online) Y.emit('equip', 'cape'); });
    Y.cosmetics = { capes: CAPES, hats: HATS, equip, wear, wearHat, wearSkin, sync: syncCape, onCapes: CAPES_ON, onHats: HATS_ON, outfit, shown, event: EVENT, preview };
})();
