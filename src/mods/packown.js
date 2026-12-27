/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// Your own resource packs without Miniblox's upload. That one needs its Eternus rank, because it stores the pack on Miniblox's
// server. This reads the .zip here, keeps it in the browser and hands it to packstack.js. Nobody else gets to see it.
(function () {
    'use strict';
    const Y = window.__YETI__;
    if (!Y || !Y.packs || !Y.packs.sortZip || Y.packs.own) return;
    const M = Y.packs.game, BASE = 1024;
    const live = new Map();   // id -> what's saved for it

    // the browser's own database, one entry per pack
    let dbP = null;
    const db = () => dbP || (dbP = new Promise((res, rej) => {
        const r = indexedDB.open('yeti-packs', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('packs', { keyPath: 'id' });
        r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error);
    }).catch(e => { dbP = null; throw e; }));
    const ask = async (mode, f) => { const s = (await db()).transaction('packs', mode).objectStore('packs'); return new Promise((res, rej) => { const r = f(s); r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error); s.transaction.onabort = () => rej(s.transaction.error); }); };

    // where the textures are in the game's big picture changes with some updates, then a saved one doesn't fit anymore
    const layout = tiles => { let a = tiles.length; for (const t of tiles) for (const c of t.n + t.x + ',' + t.y) a = Math.imul(a ^ c.charCodeAt(0), 16777619) >>> 0; return a.toString(36); };
    const bitmap = data => createImageBitmap(new Blob([data], { type: 'image/png' }));
    const paper = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.imageSmoothingEnabled = false; return x; };
    function bytes(c) { const s = atob(c.toDataURL('image/png').split(',')[1] || ''), b = new Uint8Array(s.length); if (!s) throw new Error('This pack is too big for your PC, try a smaller size'); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); return b; }

    // One picture with all of the pack's textures, on top of Miniblox's.
    async function sheet(files, tiles) {
        const got = [];
        for (let i = 0; i < tiles.length; i += 80) await Promise.all(tiles.slice(i, i + 80).map(async t => {
            const d = files.get('block/' + t.n); if (!d) return;
            try { got.push([t, await bitmap(d)]); } catch (e) { /* broken picture, Miniblox's stays */ }
        }));
        if (!got.length) return { k: 1, n: 0, data: null };
        // packs mix sizes, so it's as big as the biggest quarter of them. Miniblox doesn't go over 64x either
        const sizes = got.map(([t, b]) => b.width / t.w).sort((a, b) => b - a), want = sizes[sizes.length >> 2];
        const gl = document.createElement('canvas').getContext('webgl'), most = Math.min(4, (gl ? gl.getParameter(gl.MAX_TEXTURE_SIZE) : 4096) / BASE); if (gl) { const x = gl.getExtension('WEBGL_lose_context'); if (x) x.loseContext(); }
        let k = 1; while (k < want && k < most) k *= 2;
        const out = paper(BASE * k, BASE * k); out.drawImage(await M.mgr.getDefaultImage(), 0, 0, BASE * k, BASE * k);
        for (const [t, b] of got) {
            const x = t.x * k, y = t.y * k, w = t.w * k, h = t.h * k;
            out.imageSmoothingEnabled = b.width > w; out.clearRect(x, y, w, h); out.drawImage(b, x, y, w, h); b.close();
        }
        return { k, n: got.length, data: bytes(out.canvas) };
    }

    // Minecraft has two pictures for a double chest, one per half, and Miniblox has one. A box in there is unfolded like this:
    // top and bottom next to each other, below that the four sides. The two halves touch where each of them has a side nobody sees.
    const CHEST = [[0, 5, 14, 15], [19, 10, 14, 15], [0, 4, 1, 1]];   // lid, bottom, lock: where it starts, height, depth, width of a half
    async function chest(left, right) {
        const [l, r] = await Promise.all([bitmap(left), bitmap(right)]), k = Math.max(1, Math.round(l.width / 64)), c = paper(128 * k, 64 * k);
        const put = (im, sx, sy, w, h, x, y) => c.drawImage(im, sx * im.width / 64, sy * im.height / 64, w * im.width / 64, h * im.height / 64, x * k, y * k, w * k, h * k);
        for (const [v, H, D, W] of CHEST) {
            const row = (im, from, to, y, h) => put(im, from, y, W, h, to, y);
            for (const [from, to] of [[D, D], [D + W, D + 2 * W]]) { row(r, from, to, v, D); row(l, from, to + W, v, D); }   // both flat sides
            row(r, D, D, v + D, H); row(l, D, D + W, v + D, H);                                       // one long side
            row(l, 2 * D + W, 2 * D + 2 * W, v + D, H); row(r, 2 * D + W, 2 * D + 3 * W, v + D, H);   // the other one, the halves swap there
            put(r, 0, v + D, D, H, 0, v + D); put(l, D + W, v + D, D, H, D + 2 * W, v + D);           // the ends
        }
        l.close(); r.close(); return bytes(c.canvas);
    }
    // Villagers come in layers since 1.14: the body, clothes, and something for the job
    const JOBS = { farmer: ['farmer'], librarian: ['librarian', 'cartographer'], priest: ['cleric'], smith: ['armorer', 'weaponsmith', 'toolsmith'], butcher: ['butcher', 'leatherworker'] };
    async function layers(list) { const all = await Promise.all(list.map(bitmap)), n = Math.max(...all.map(b => b.width)), c = paper(n, n); for (const b of all) { c.drawImage(b, 0, 0, n, n); b.close(); } return bytes(c.canvas); }

    // armor and mobs are files of their own in the game
    async function singles(files) {
        const armor = {}, mobs = {}, sk = Y.skins(), one = n => files.get(n);
        for (const m of Object.keys((sk && sk.armor) || {})) for (const [i, dir] of [[1, 'humanoid'], [2, 'humanoid_leggings']]) {
            const d = one(`entity/equipment/${dir}/${m}`) || one(`models/armor/${m}_layer_${i}`); if (d) armor[m + '_layer_' + i] = d;
        }
        for (const [n, d] of files) { const m = /^entity\/([a-z0-9_]+)\/([a-z0-9_]+)$/.exec(n) || /^entity\/((iron_golem|minecart))$/.exec(n); if (m && m[1] !== 'equipment') mobs[m[1] + '/' + m[2]] = d; }
        if (one('entity/snow_golem')) mobs['snowman/snowman'] = one('entity/snow_golem');
        try { const l = one('entity/chest/normal_left'), r = one('entity/chest/normal_right'); if (l && r && !mobs['chest/normal_double']) mobs['chest/normal_double'] = await chest(l, r); } catch (e) { Y.WARN('pack chest', e); }
        const body = one('entity/villager/villager'), clothes = one('entity/villager/type/plains');
        if (body) for (const job in JOBS) {
            const over = JOBS[job].map(j => one('entity/villager/profession/' + j)).find(Boolean); if (!over || mobs['villager/' + job]) continue;
            try { mobs['villager/' + job] = await layers([body, clothes, over].filter(Boolean)); } catch (e) { Y.WARN('pack villager', e); }
        }
        return { armor, mobs };
    }

    const urls = new Map();   // pack id -> links to its pictures
    function link(id, data) { const u = URL.createObjectURL(new Blob([data], { type: 'image/png' })); if (!urls.has(id)) urls.set(id, []); urls.get(id).push(u); return u; }
    function show(p) {
        const armor = new Map(), mobs = new Map();
        for (const n in p.armor) { const [, m, i] = /^(.+)_layer_([12])$/.exec(n); armor.set(m, { ...armor.get(m), ['layer' + i]: link(p.id, p.armor[n]) }); }
        for (const n in p.mobs) mobs.set(n, link(p.id, p.mobs[n]));
        live.set(p.id, p);
        M.mgr.packs.set(p.id, { id: p.id, name: p.name, resolution: p.k * 16, fallback: 'default', source: 'yeti', version: p.at, atlasUrl: p.sheet ? link(p.id, p.sheet) : M.mgr.packs.get('default').atlasImage, ytArmor: armor, ytMobs: mobs });
    }
    function drop(id) { for (const u of urls.get(id) || []) URL.revokeObjectURL(u); urls.delete(id); live.delete(id); M.mgr.packs.delete(id); }

    async function add(file) {
        const [files, tiles] = await Promise.all([Y.packs.sortZip(file), Y.packs.stack.frames()]);
        const { k, n, data } = await sheet(files, tiles), { armor, mobs } = await singles(files);
        if (!n && !Object.keys(armor).length && !Object.keys(mobs).length) throw new Error('Nothing in this pack fits Miniblox');
        const keep = {}; for (const [name, d] of files) if (name.startsWith('block/')) keep[name] = d;
        const name = Y.strip(file.name.replace(/\.zip$/i, '')).slice(0, 40).trim() || 'Resource pack';
        for (const p of [...live.values()]) if (p.name === name) await remove(p.id, true);   // the same pack again, like a new version
        const p = { id: 'yeti-' + Date.now().toString(36), name, at: Date.now(), k, layout: layout(tiles), sheet: data, armor, mobs, files: keep };
        show(p);
        let saved = true;
        try { await ask('readwrite', s => s.put(p)); } catch (e) { saved = false; Y.WARN('saving the pack', e); }
        Y.packs.stack.set([p.id, ...Y.packs.stack.on]);
        return { name, n, of: tiles.length, saved };
    }
    async function remove(id, quiet) {
        if (!live.has(id)) return;
        if (!quiet || Y.packs.stack.on.includes(id)) { Y.packs.stack.set(Y.packs.stack.on.filter(x => x !== id)); await Y.packs.stack.settled(); }
        await ask('readwrite', s => s.delete(id)); drop(id);
    }
    // before the game's packs get put together for the first time
    async function load() {
        let list = []; try { list = await ask('readonly', s => s.getAll()); } catch (e) { Y.WARN('your packs', e); }
        if (!list.length) return;
        const tiles = await Y.packs.stack.frames(), now = layout(tiles);
        for (const p of list) try {
            if (p.layout !== now && p.sheet) { const r = await sheet(new Map(Object.entries(p.files)), tiles); Object.assign(p, { k: r.k, sheet: r.data, layout: now, at: Date.now() }); ask('readwrite', s => s.put(p)).catch(() => {}); }
            show(p);
        } catch (e) { Y.WARN('pack ' + p.name, e); }
    }
    Y.packs.own = { add, remove, load, has: id => live.has(id) };
})();
