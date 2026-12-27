/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// Several resource packs at once, and the 32x Texture Pack Fixer.
// The game draws every block and item from one big picture. With more than one pack on, that picture gets put together
// here, texture by texture: the highest pack in the list that has one wins, and Miniblox's own fill the rest.
(function () {
    'use strict';
    const Y = window.__YETI__;
    if (!Y || !Y.packs || Y.packs.stack) return;
    const M = Y.packs.game, N = Y.packNames, BASE = 1024;
    const GRASS = [120, 172, 48];   // the green the game puts on grass
    const FRAMES = { watch_atlas: 'clock_', compass_atlas: 'compass_' };   // one long picture here, a file per frame in packs
    const sleep = ms => new Promise(r => setTimeout(r, ms));
    const setting = () => (Y.settings() || {}).texturePack;

    // the packs that are on, top one first
    let on = Y.data('packs');
    const fresh = !Array.isArray(on);
    if (fresh) on = [];
    const save = () => Y.data('packs', on.slice());
    const known = () => on.map(id => M.mgr.packs.get(id)).filter(p => p && p.id !== 'default');

    // where each texture sits in the big picture
    let framesP = null, sheet = null;
    const frames = () => framesP || (framesP = (async () => {
        const ns = await Y.importModule(await Y.chunkUrl('spritesheet'));
        for (const v of Object.values(ns)) if (v && v.frames && v.frames['stone.png']) return Object.entries(sheet = v.frames).map(([n, f]) => ({ n: n.replace(/\.png$/, ''), x: f.frame.x, y: f.frame.y, w: f.frame.w, h: f.frame.h }));
        throw new Error('no texture list');
    })().catch(e => { framesP = null; throw e; }));

    // Some pictures of yours need a place of their own: the mace, and items that look different because of their name. They get one of
    // the 900 or so empty squares, starting at the end because the game puts the items of mods into the first ones. Our squares go
    // into its two lists as well, or it would take them.
    const rooms = new Map();
    function room(n) {
        if (rooms.has(n)) return rooms.get(n);
        const taken = new Set();
        for (const { frame: f } of Object.values(sheet)) for (let y = f.y >> 4; y < (f.y + f.h) / 16; y++) for (let x = f.x >> 4; x < (f.x + f.w) / 16; x++) taken.add(y * 64 + x);
        let i = 4095; while (i >= 0 && taken.has(i)) i--;
        if (i < 0) return null;
        const f = { n, x: i % 64 * 16, y: (i >> 6) * 16, w: 16, h: 16 };
        sheet[n + '.png'] = { frame: { x: f.x, y: f.y, w: 16, h: 16 }, sourceSize: { w: 16, h: 16 } };
        window.spriteMap.set(n, { x: i % 64, y: i >> 6, animation: 1, frameTime: 1, size: 16 });
        rooms.set(n, f); return f;
    }

    const picture = url => new Promise((res, rej) => { const i = new Image(); i.crossOrigin = 'anonymous'; i.onload = () => res(i); i.onerror = () => rej(new Error('could not load the pack')); i.src = url; });
    function canvas(w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d', { willReadFrequently: true }); x.imageSmoothingEnabled = false; return x; }
    // one pixel out of each of the 1024 x 1024 squares, whatever size the pack is
    function small(img) { const x = canvas(BASE, BASE); x.drawImage(img, 0, 0, BASE, BASE); return x.getImageData(0, 0, BASE, BASE).data; }

    // how much of square a differs from square b, 0 to 1
    function differs(p, a, q, b, w, h) {
        let n = 0;
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const i = ((a.y + y) * BASE + a.x + x) * 4, j = ((b.y + y) * BASE + b.x + x) * 4, u = p[i + 3], v = q[j + 3];
            if (Math.abs(u - v) > 30 || (u > 20 || v > 20) && Math.abs(p[i] - q[j]) + Math.abs(p[i + 1] - q[j + 1]) + Math.abs(p[i + 2] - q[j + 2]) > 12) n++;
        }
        return n / (w * h);
    }
    function blank(p, f) { for (let y = 0; y < f.h; y++) for (let x = 0; x < f.w; x++) if (p[((f.y + y) * BASE + f.x + x) * 4 + 3] > 20) return false; return true; }

    // The textures a pack really has. The rest of its picture is empty or a copy of Miniblox's.
    const has = new Map();
    function own(pack, img, list, base) {
        const key = pack.id + ':' + (pack.version || ''); if (has.has(key)) return has.get(key);
        const px = small(img), s = new Set();
        for (const f of list) if (!blank(px, f) && differs(base, f, px, f, f.w, f.h) >= 0.002) s.add(f.n);
        has.set(key, s); return s;
    }

    // Textures the game keeps twice under two names, like the front of a dispenser. Packs only fill one of them.
    let twinP = null;
    function twins(list, base) {
        if (twinP) return twinP;
        const seen = new Map(), out = new Map();
        const key = (f, dy) => {
            let s = '', colors = new Set();
            for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) { const i = ((f.y + dy + y) * BASE + f.x + x) * 4, c = base[i + 3] < 20 ? 0 : (base[i] << 16 | base[i + 1] << 8 | base[i + 2]) + 1; s += c + ','; colors.add(c); }
            return colors.size > 3 ? s : null;   // one flat color says nothing
        };
        for (const f of list) if (f.w === 16 && f.h === 16) { const k = key(f, 0); if (k) { if (!seen.has(k)) seen.set(k, []); seen.get(k).push(f); } }
        for (const f of list) {
            if (f.w !== 16 || f.h % 16) continue;
            const parts = [];
            for (let y = 0; y < f.h; y += 16) { const k = key(f, y), t = k && (seen.get(k) || []).filter(o => o !== f); parts.push(t && t.length ? t : null); }
            if (parts.every(Boolean)) out.set(f.n, parts);
        }
        return (twinP = out);
    }

    // Scale2x, the usual way to double pixel art without blurring it: https://www.scale2x.it/algorithm
    function twice(src, w, h) {
        const out = new Uint32Array(w * h * 4), W = w * 2;
        for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
            const i = y * w + x, e = src[i], b = y ? src[i - w] : e, d = x ? src[i - 1] : e, f = x < w - 1 ? src[i + 1] : e, k = y < h - 1 ? src[i + w] : e, o = y * 2 * W + x * 2, go = b !== k && d !== f;
            out[o] = go && d === b ? d : e; out[o + 1] = go && b === f ? f : e; out[o + W] = go && d === k ? d : e; out[o + W + 1] = go && k === f ? f : e;
        }
        return out;
    }
    function bigger(base32, f, k) {
        let w = Math.min(f.w, f.h) === 16 ? 16 : f.w, n = f.h / w; if (n % 1) { w = f.w; n = 1; }
        const h = n > 1 ? w : f.h, all = new Uint32Array(f.w * k * f.h * k);
        for (let i = 0; i < n; i++) {   // frame by frame, so they don't run into each other
            let a = new Uint32Array(w * h), aw = w, ah = h;
            for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) a[y * w + x] = base32[(f.y + i * h + y) * BASE + f.x + x];
            for (let s = 1; s < k; s *= 2) { a = twice(a, aw, ah); aw *= 2; ah *= 2; }
            all.set(a, i * a.length);
        }
        return new ImageData(new Uint8ClampedArray(all.buffer), f.w * k, f.h * k);
    }

    // mean brightness of what you can see of a texture, and the level only its brightest pixels reach
    function light(d) {
        const hist = new Uint32Array(256); let n = 0, sum = 0, gray = 0;
        for (let i = 0; i < d.length; i += 4) { if (d[i + 3] < 40) continue; const v = Math.round(0.3 * d[i] + 0.59 * d[i + 1] + 0.11 * d[i + 2]); hist[v]++; n++; sum += v; if (Math.max(d[i], d[i + 1], d[i + 2]) - Math.min(d[i], d[i + 1], d[i + 2]) < 24) gray++; }
        let top = 255; for (let left = n * 0.01; top > 0 && (left -= hist[top]) > 0;) top--;
        return { mean: n ? sum / n : 0, top, gray: n ? gray / n : 0 };
    }

    // `art` is what you painted in the editor: { key, pics: texture name -> picture, names }. It goes over everything else
    async function build(list, fix, art) {
        const all = await frames(), def = await M.mgr.getDefaultImage(), base = small(def), base32 = new Uint32Array(base.buffer);
        const packs = [];
        for (const p of list) {
            try { const img = await picture(p.source === 'builtin' ? p.atlasImage : p.atlasUrl); packs.push({ p, img, k: img.width / BASE, own: own(p, img, all, base) }); }
            catch (e) { if (list.length < 2) throw e; Y.WARN('pack ' + p.name, e); }
        }
        if (!packs.length && list.length) throw new Error('none of the packs loaded');
        const at = new Map(all.map(f => [f.n, f])), mine = art ? [...art.pics].map(([n, p]) => [at.get(n) || room(n), p]).filter(x => x[0]) : [];
        const k = Math.max(1, ...packs.map(x => Math.round(x.k)), ...mine.map(([f, p]) => p.width / f.w)), out = canvas(BASE * k, BASE * k), copy = fix.names ? twins(all, base) : new Map(), pow = (k & (k - 1)) === 0;
        out.drawImage(def, 0, 0, BASE * k, BASE * k);
        const find = n => fix.names && n === 'tipped_arrow' ? null : packs.find(x => x.own.has(n));   // packs have the flying arrow under that name, not the item
        const draw = (x, f, sy, sh, t, dy) => { out.clearRect(t.x * k, (t.y + dy) * k, f.w * k, sh * k); out.drawImage(x.img, f.x * x.k, (f.y + sy) * x.k, f.w * x.k, sh * x.k, t.x * k, (t.y + dy) * k, f.w * k, sh * k); };
        for (const f of all) {
            const x = find(f.n);
            if (x) {
                draw(x, f, 0, f.h, f, 0);
                if (fix.grass && N.tinted.has(f.n)) brighten(out, f, k, base);
                continue;
            }
            const each = fix.names && FRAMES[f.n], one = each && packs.find(x => x.own.has(each + '00') && x.own.has(each + '01'));
            if (one) { for (let i = 0; i < f.h / 16; i++) { const o = at.get(each + String(i).padStart(2, '0')); if (o) draw(one, o, 0, 16, f, i * 16); } continue; }
            const parts = copy.get(f.n), other = parts && parts.map(t => { for (const o of t) { const y = find(o.n); if (y) return [y, o]; } return null; });
            if (other && other.every(Boolean)) other.forEach(([y, o], i) => draw(y, o, 0, 16, f, i * 16));
            else if (fix.smooth && packs.length && k > 1 && pow) out.putImageData(bigger(base32, f, k), f.x * k, f.y * k);
        }
        // The green edge of a grass block. Miniblox doesn't color that in like the top, so it gets done here.
        const side = find('grass_block_side'), edge = at.get('grass_block_side_overlay'), to = at.get('grass_block_side');
        if (fix.grass && side && edge && side.own.has(edge.n)) {
            const w = 16 * k, a = out.getImageData(edge.x * k, edge.y * k, w, w).data, im = out.getImageData(to.x * k, to.y * k, w, w), d = im.data;
            for (let i = 0; i < d.length; i += 4) if (a[i + 3] > 127) for (let c = 0; c < 3; c++) d[i + c] = a[i + c] * GRASS[c] / 255;
            out.putImageData(im, to.x * k, to.y * k);
        }
        for (const [f, p] of mine) { out.clearRect(f.x * k, f.y * k, f.w * k, f.h * k); out.drawImage(p, f.x * k, f.y * k, f.w * k, f.h * k); }
        return out;
    }
    // toBlob waits until the browser has nothing else to do, which took 2 to 7 seconds with a game running. This is done right away.
    function png(out) {
        const s = atob(out.canvas.toDataURL('image/png').split(',')[1] || ''), b = new Uint8Array(s.length); if (!s) throw new Error('could not save the picture');
        for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i);
        return new Blob([b], { type: 'image/png' });
    }
    // one texture the way it looks without your drawing on it
    async function plain(name) {
        const out = await build(known(), fixes()), f = (await frames()).find(x => x.n === name), k = out.canvas.width / BASE, n = Math.min(64, f.w * k), c = canvas(n, n);
        c.drawImage(out.canvas, f.x * k, f.y * k, f.w * k, f.h * k, 0, 0, n, n);
        return c.canvas;
    }
    function brighten(out, f, k, base) {
        const im = out.getImageData(f.x * k, f.y * k, f.w * k, f.h * k), d = im.data, now = light(d), own = canvas(f.w, f.h).createImageData(f.w, f.h);
        for (let y = 0; y < f.h; y++) own.data.set(base.subarray(((f.y + y) * BASE + f.x) * 4, ((f.y + y) * BASE + f.x + f.w) * 4), y * f.w * 4);
        if (now.gray < 0.8 || !now.mean) return;   // the pack colored it in itself
        const m = Math.min(light(own.data).mean / now.mean, 255 / Math.max(1, now.top));
        if (m < 1.05) return;
        for (let i = 0; i < d.length; i += 4) { d[i] *= m; d[i + 1] *= m; d[i + 2] *= m; }
        out.putImageData(im, f.x * k, f.y * k);
    }

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    // Armor and mobs are single files, so there the higher pack's file wins.
    async function stacked(list, fix) {
        const m = M.mgr, armor = new Map(), mobs = new Map();
        const art = painted(), blob = png(await build(list, fix, art));
        for (const p of list.slice().reverse()) {
            for (const [k, v] of p.ytArmor || m.armorOverridesForPack(p)) armor.set(k, { ...armor.get(k), ...v });
            for (const [k, v] of p.ytMobs || m.entityOverridesForPack(p)) mobs.set(k, v);
        }
        if (Y.itemArt) Y.itemArt.use(art);
        await m.applyLocalBlob(list[0] || m.packs.get('default'), blob, { armor, entities: mobs });
    }

    // Miniblox keeps the models of the items in your hand, on the ground and in item frames when the big picture changes, and you
    // would see the old ones until you switch to another item and back. So they get made again here.
    let hand = null;   // your own hand is in a little scene of its own
    async function findHand() {
        if (hand) return;
        for (const v of Y.exportsOf(await Y.importModule(await Y.indexReady()))) { const c = v && typeof v === 'object' && v.camera; hand = c && c.children && c.children.find(x => typeof x.invalidateHeldItem === 'function') || null; if (hand) return; }
    }
    async function remake() {
        const g = Y.game(); if (!g || !g.world || !Y.inWorld()) return;
        for (const m of new Set([...g.world.entities.values(), g.player].map(e => e && e.mesh))) {
            if (!m) continue;
            try {
                const main = m.lastActiveItem, other = m.lastOffHandItem;
                if (main && m.renderHand) { m.lastActiveItem = null; m.renderHand(main); }
                if (other && m.renderOffHand) { m.lastOffHandItem = null; m.renderOffHand(other); }
                if (m.itemHolder && m.recreate) m.recreate();
                else if (m.inner && m.entity && typeof m.entity.getEntityItem === 'function') { const n = new m.constructor(m.entity); m.inner.clear(); m.inner.add(...n.inner.children.slice()); }
            } catch (e) { if (!remake.bad) { remake.bad = true; Y.WARN('item models', e); } }
        }
        await findHand(); if (hand) { hand.invalidateHeldItem(); hand.offHandCurrentItem = null; }
    }

    // putting it on
    const fixes = () => fixer._on ? fixer.o : {};
    const painted = () => Y.itemArt ? Y.itemArt.now() : null;
    const wants = list => !!painted() || list.length > 1 || list.some(p => p.ytMobs) || (list.length === 1 && !!(fixes().names || fixes().grass || fixes().smooth));
    const sign = list => { const f = fixes(); return list.map(p => p.id + ':' + (p.version || '')).join() + (wants(list) ? '|' + [f.names, f.grass, f.smooth].map(Number) : '') + (painted() ? '|' + painted().key : ''); };
    let done = null, busy = false, inside = 0, again = false, run = null;
    function apply() {
        if (!M.mgr) return Promise.resolve();
        if (busy) { again = true; return run; }
        return (run = go());
    }
    async function go() {
        busy = true;
        try {
            do {
                again = false;
                const list = known(), key = sign(list), top = list[0] ? list[0].id : 'default';
                if (key === done) break;
                done = key;
                for (let i = 0; i < 100 && M.mgr.applying; i++) await sleep(100);
                M.mgr.setOption(top); await M.mgr.applyPack(top, true);
            } while (again || sign(known()) !== done);
        } catch (e) { Y.WARN('packs', e); }
        busy = false; Y.emit('packs');
    }
    function hook() {
        const m = M.mgr, load = m.loadAndSwap;
        m.loadAndSwap = async function (pack) {
            // picked in Miniblox's own settings instead of here
            if (!busy && !inside && (on[0] || 'default') !== pack.id) { on = pack.id === 'default' ? [] : [pack.id]; save(); }
            const list = known(); inside++;
            try {
                if ((list[0] || m.packs.get('default')) === pack && wants(list)) {
                    try { await stacked(list, { ...fixes() }); done = sign(list); return; } catch (e) { Y.WARN('putting the packs together', e); }
                }
                if (Y.itemArt) Y.itemArt.use(null);
                await load.call(this, pack);
                if (!busy) done = sign(list);
            } finally { inside--; remake().catch(e => Y.WARN('item models', e)); if (!busy) Y.emit('packs'); }
        };
        const take = m.importResourcePack;
        m.importResourcePack = async function (file, id) {
            if (fixes().names) { try { file = await Y.packs.fixZip(file); } catch (e) { Y.WARN('pack zip', e); } }
            const r = await take.call(this, file, id);
            setTimeout(look); return r;
        };
        const now = setting().value;
        if (fresh || (on[0] || 'default') !== now && !dropped(now)) { on = now === 'default' ? [] : [now]; save(); }
        done = m.activeId === 'default' && !known().length ? '' : null;
        setInterval(look, 3021); look();
    }
    // While it loads, Miniblox doesn't know the packs on this PC yet and goes back to its own one. That wasn't you, so yours comes back
    let tries = 3;
    function dropped(now) {
        if (now !== 'default' || !tries || !Y.packs.own || !Y.packs.own.has(on[0])) return false;
        tries--; M.mgr.setOption(on[0]); done = null; return true;
    }
    // packs of your own come in later than the rest, and the game's import switches without asking
    function look() {
        if (busy || inside || M.mgr.applying) return;
        const v = setting().value;
        if (v !== (on[0] || 'default') && M.mgr.packs.has(v) && !dropped(v)) { on = v === 'default' ? [] : [v, ...on.filter(x => x !== v)]; save(); done = null; }
        if (sign(known()) !== done) apply();
    }
    function set(ids) { on = [...new Set(ids)].filter(x => x !== 'default'); save(); if (!busy) apply(); else again = true; }

    const fixer = Y.define({
        id: 'packfix', name: '32x Texture Pack Fixer', item: 'painting', cat: 'visual', defaultOn: true,
        desc: 'Fixes what looks wrong with 32x resource packs. Does nothing while you use Miniblox\'s normal textures.',
        options: [
            { id: 'grass', label: 'Bright grass and leaves', desc: 'Packs make them a lot darker than Miniblox does.', type: 'bool', def: true },
            { id: 'names', label: 'Fix missing and wrong textures', desc: 'Miniblox renamed some, so packs miss them. Also reads packs made for 1.8 when you add one.', type: 'bool', def: true },
            { id: 'smooth', label: 'Smooth out the rest', desc: 'For blocks and items the pack doesn\'t have, so they stick out less.', type: 'bool', def: true }
        ],
        enable: () => M.ready && look(), disable: () => M.ready && look(), onOption: () => M.ready && look()
    });

    (async () => {
        await Y.settingsReady();
        for (let i = 0; i < 600 && !M.mgr; i++) await sleep(200);
        if (!M.mgr || !setting()) return;
        if (Y.packs.own) await Y.packs.own.load();   // the ones from this PC have to be there first
        M.ready = true; hook();
    })().catch(e => Y.WARN('packs', e));

    Y.packs.stack = { get on() { return on.slice(); }, set, apply, busy: () => busy, settled: () => run || Promise.resolve(), build, frames, plain, remake, reset: () => { done = null; look(); } };
})();
