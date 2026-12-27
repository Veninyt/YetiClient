/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// Gets a pack's .zip ready for Miniblox's import: textures under the names it looks for, and animations cut to the
// number of frames it plays. Files it doesn't use stay out, one odd file in there makes the whole import fail.
(function () {
    'use strict';
    const Y = window.__YETI__;
    if (!Y || !Y.packs || Y.packs.fixZip) return;
    const TEX = 'assets/minecraft/textures/', N = Y.packNames;
    // mobs, armor and so on that Miniblox reads
    const KEEP = /^(?:entity\/(?:equipment\/.+|(?:iron_golem|snow_golem|minecart)$|(?:pig|cow|chicken|sheep|spider|zombie|skeleton|creeper|slime|snowman|ghost|wolf|horse|armorstand|cat|villager|iron_golem|bed|boat|chest)\/.+)|models\/armor\/.+)/;

    function read(buf) {
        const v = new DataView(buf), u = new Uint8Array(buf), text = new TextDecoder(), out = [];
        let e = buf.byteLength - 22;
        while (e >= 0 && v.getUint32(e, true) !== 0x06054b50) e--;
        if (e < 0) throw new Error("This isn't a .zip file");
        for (let n = v.getUint16(e + 10, true), at = v.getUint32(e + 16, true); n-- && v.getUint32(at, true) === 0x02014b50;) {
            const flags = v.getUint16(at + 8, true), method = v.getUint16(at + 10, true), size = v.getUint32(at + 20, true), len = v.getUint16(at + 28, true), off = v.getUint32(at + 42, true);
            const f = { name: text.decode(u.subarray(at + 46, at + 46 + len)).replace(/\\/g, '/'), method, crc: v.getUint32(at + 16, true), full: v.getUint32(at + 24, true) };
            at += 46 + len + v.getUint16(at + 30, true) + v.getUint16(at + 32, true);
            if (f.name.endsWith('/') || flags & 1 || (method !== 0 && method !== 8)) continue;
            const start = off + 30 + v.getUint16(off + 26, true) + v.getUint16(off + 28, true);
            f.data = u.subarray(start, start + size); out.push(f);
        }
        return out;
    }
    function write(files) {
        const enc = new TextEncoder(), parts = [], dir = []; let at = 0;
        for (const f of files) {
            const name = enc.encode(f.name), h = new DataView(new ArrayBuffer(30)), c = new DataView(new ArrayBuffer(46));
            h.setUint32(0, 0x04034b50, true); h.setUint16(4, 20, true); h.setUint16(8, f.method, true); h.setUint32(14, f.crc, true); h.setUint32(18, f.data.length, true); h.setUint32(22, f.full, true); h.setUint16(26, name.length, true);
            c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(10, f.method, true); c.setUint32(16, f.crc, true); c.setUint32(20, f.data.length, true); c.setUint32(24, f.full, true); c.setUint16(28, name.length, true); c.setUint32(42, at, true);
            parts.push(h, name, f.data); dir.push(c, name); at += 30 + name.length + f.data.length;
        }
        const size = dir.reduce((s, x) => s + x.byteLength, 0), end = new DataView(new ArrayBuffer(22));
        end.setUint32(0, 0x06054b50, true); end.setUint16(8, files.length, true); end.setUint16(10, files.length, true); end.setUint32(12, size, true); end.setUint32(16, at, true);
        return [...parts, ...dir, end];
    }
    const unpack = async f => f.method ? new Uint8Array(await new Response(new Blob([f.data]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer()) : f.data;
    async function dims(f) {
        if (!f.size) { const p = f.png = await unpack(f), v = new DataView(p.buffer, p.byteOffset, p.byteLength); f.size = p.length > 24 && v.getUint32(0) === 0x89504e47 ? [v.getUint32(16), v.getUint32(20)] : [0, 0]; }
        return f.size;
    }
    // n pictures below each other; pick(i) says which file and which of its frames goes in place i
    async function strip(n, pick) {
        const first = pick(0)[0], [w] = await dims(first), cv = document.createElement('canvas'), open = new Map(); cv.width = w; cv.height = w * n;
        const c = cv.getContext('2d'); c.imageSmoothingEnabled = false;
        for (let i = 0; i < n; i++) {
            const [f, k] = pick(i); await dims(f);
            if (!open.has(f)) open.set(f, await createImageBitmap(new Blob([f.png], { type: 'image/png' })));
            const im = open.get(f); c.drawImage(im, 0, k * im.width, im.width, im.width, 0, i * w, w, w);
        }
        for (const im of open.values()) im.close();
        const data = Uint8Array.from(atob(cv.toDataURL('image/png').split(',')[1]), ch => ch.charCodeAt(0));   // toBlob waits for a quiet moment every time
        return { method: 0, crc: 0, full: data.length, data };   // Miniblox doesn't look at the checksum
    }

    // which file in the pack belongs to each of the game's textures
    function match(files, tiles) {
        const by = new Map(), short = new Map(), out = new Map();
        for (const f of files) {
            const m = f.name.toLowerCase().match(/(?:^|\/)assets\/minecraft\/textures\/(.+)\.png$/); if (!m) continue;
            f.rel = m[1].replace(/^(block|item)s\//, '$1/');
            if (!by.has(f.rel)) by.set(f.rel, f);
            const [, dir, name] = f.rel.match(/^(block|item)\/(?:.*\/)?([^/]+)$/) || [];
            if (dir && (!short.has(name) || (dir === 'block' && short.get(name).dir === 'item'))) short.set(name, { f, dir });
        }
        for (const t of tiles) {
            const same = t === 'brick' && by.has('item/brick') ? { f: by.get('item/brick') } : short.get(t), other = (N.from.get(t) || []).filter(p => by.has(p));
            // In 1.8 blocks/brick is the whole block. It also has the block as repeater_off and the item as repeater,
            // the block is the one that's wanted then
            const block = same && same.dir === 'item' && other.find(p => p.startsWith('block/'));
            const f = block ? by.get(block) : same ? same.f : other.length ? by.get(other[0]) : t.includes('/') ? by.get('entity/' + t) : null;
            if (f) out.set(t, f);
        }
        return { out, by };
    }

    // the files Miniblox has a use for, under its names
    async function sorted(file) {
        const files = read(await file.arrayBuffer()), tiles = await Y.packs.stack.frames();
        const { out, by } = match(files, tiles.map(t => t.n)), made = [], pad = i => String(i).padStart(2, '0');
        for (const [one, all] of [['clock', 'watch_atlas'], ['compass', 'compass_atlas']]) {   // one long picture in old packs, one file per frame in new ones
            const t = tiles.find(x => x.n === all), n = t ? t.h / t.w : 0, long = by.get('item/' + one);
            if (long) { const [w, h] = await dims(long), have = Math.floor(h / w) || 1; if (have > 1) { out.set(all, long); for (let i = 0; i < n; i++) if (!out.has(one + '_' + pad(i))) out.set(one + '_' + pad(i), { ...await strip(1, () => [long, Math.floor(i * have / n)]) }); } }
            else if (n && Array.from({ length: n }, (_, i) => out.get(one + '_' + pad(i))).every(Boolean)) out.set(all, await strip(n, i => [out.get(one + '_' + pad(i)), 0]));
        }
        await Promise.all(tiles.map(async t => {
            const f0 = out.get(t.n); let f = f0; if (!f) return;
            try {
                const [w, h] = await dims(f), want = t.h / t.w, have = h / w; if (!w) return;
                // Miniblox stretches a picture to fit. That is only right when it has as many frames as the game.
                if (want % 1 === 0 && have % 1 === 0 && want !== have) f = await strip(want, i => [f0, want % have === 0 ? i % have : Math.floor(i * have / want)]);
            } catch (e) { return; }   // broken picture, the pack does without it
            made.push({ method: f.method, crc: f.crc, full: f.full, data: f.data, name: TEX + 'block/' + t.n + '.png' });
        }));
        for (const [rel, f] of by) { const to = N.entity[rel] || rel; if (KEEP.test(to) && (to === rel || !by.has(to))) made.push({ ...f, name: TEX + to + '.png' }); }
        return { made, files };
    }
    async function fixZip(file) {
        const { made, files } = await sorted(file); if (!made.length) return file;
        for (const n of ['pack.mcmeta', 'pack.png']) { const f = files.find(x => x.name === n) || files.find(x => x.name.endsWith('/' + n)); if (f) made.push({ ...f, name: n }); }
        return new File(write(made), file.name, { type: 'application/zip' });
    }
    // the same, unpacked: 'block/stone' -> its .png
    async function sortZip(file) { const { made } = await sorted(file); return new Map(await Promise.all(made.map(async f => [f.name.slice(TEX.length, -4), await unpack(f)]))); }
    Object.assign(Y.packs, { fixZip, sortZip, matchZip: match });
})();
