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
    if (!Y || Y.worlds) return;
    const { esc, h } = Y;
    const MOST = 7e6;

    const text = new TextDecoder();
    function nbt(u) {
        const v = new DataView(u.buffer, u.byteOffset, u.byteLength); let at = 0;
        const str = () => { const n = v.getUint16(at); at += 2; const s = text.decode(u.subarray(at, at + n)); at += n; return s; };
        const read = t => {
            switch (t) {
                case 1: return v.getInt8(at++);
                case 2: at += 2; return v.getInt16(at - 2);
                case 3: at += 4; return v.getInt32(at - 4);
                case 4: at += 8; return v.getBigInt64(at - 8);
                case 5: at += 4; return v.getFloat32(at - 4);
                case 6: at += 8; return v.getFloat64(at - 8);
                case 7: { const n = v.getInt32(at); at += 4 + n; return u.subarray(at - n, at); }
                case 8: return str();
                case 9: { const k = v.getUint8(at++), n = v.getInt32(at), out = []; at += 4; for (let i = 0; i < n; i++) out.push(read(k)); return out; }
                case 10: { const o = {}; for (let k; (k = v.getUint8(at++));) { const name = str(); o[name] = read(k); } return o; }
                case 11: { const n = v.getInt32(at), out = new Int32Array(n); at += 4; for (let i = 0; i < n; i++, at += 4) out[i] = v.getInt32(at); return out; }
                case 12: { const n = v.getInt32(at), out = new Uint32Array(n * 2); at += 4; for (let i = 0; i < n; i++, at += 8) { out[i * 2] = v.getUint32(at + 4); out[i * 2 + 1] = v.getUint32(at); } return out; }
                default: throw new Error('That file is broken');
            }
        };
        if (v.getUint8(at++) !== 10) throw new Error('That file is not from Minecraft');
        str(); return read(10);
    }
    const squeeze = async (u, how) => new Uint8Array(await new Response(new Blob([u]).stream().pipeThrough(how)).arrayBuffer());
    const unzip = u => u[0] === 0x1f && u[1] === 0x8b ? squeeze(u, new DecompressionStream('gzip')) : u;

    function unpack(longs, count, bits, tight) {
        const out = new Uint16Array(count), mask = (1 << bits) - 1, per = Math.floor(64 / bits);
        for (let i = 0; i < count; i++) {
            const bit = tight ? i * bits : Math.floor(i / per) * 64 + i % per * bits, w = bit >>> 5, s = bit & 31;
            let x = longs[w] >>> s; if (s + bits > 32) x |= longs[w + 1] << 32 - s; out[i] = x & mask;
        }
        return out;
    }
    const width = n => Math.max(1, 32 - Math.clz32(Math.max(0, n - 1)));
    const named = p => p.Name.replace(/^minecraft:/, '') + (p.Properties ? '[' + Object.keys(p.Properties).sort().map(k => k + '=' + p.Properties[k]).join(',') + ']' : '');

    function volume(w, hh, l) {
        if (!(w > 0 && hh > 0 && l > 0)) throw new Error('There is nothing in there');
        if (w * hh * l > MOST) throw new Error(`That is ${w}x${hh}x${l} blocks, more than fits. Pick a smaller part`);
        const pal = ['air'], at = new Map([['air', 0]]);
        const no = s => { if (/^(cave_|void_)?air$/.test(s)) return 0; let i = at.get(s); if (i === undefined) { at.set(s, i = pal.length); pal.push(s); } return i; };
        return { w, h: hh, l, pal, no, d: new Uint16Array(w * hh * l) };
    }
    function schem(root) {
        const s = root.Schematic || root, W = s.Width & 65535, H = s.Height & 65535, L = s.Length & 65535;
        if (s.Blocks && !s.Blocks.Palette) throw new Error('That schematic is from before Minecraft 1.13. Save it again with a newer version');
        const pal = s.Palette || s.Blocks && s.Blocks.Palette, d = s.BlockData || s.Blocks && s.Blocks.Data; if (!pal || !d) throw new Error('There are no blocks in that file');
        const V = volume(W, H, L), map = []; for (const k in pal) map[pal[k]] = V.no(k.replace(/^minecraft:/, ''));
        for (let i = 0, p = 0; i < V.d.length; i++) { let n = 0, s = 0, b; do { b = d[p++]; n |= (b & 127) << s; s += 7; } while (b & 128); V.d[i] = map[n] || 0; }
        V.ours = !!(s.Metadata && s.Metadata.Author === 'YetiClient'); return V;
    }
    function litematic(root) {
        const all = Object.values(root.Regions || {}).map(r => { const lo = k => Math.min(r.Position[k], r.Position[k] + r.Size[k] + 1), n = k => Math.abs(r.Size[k]); return { r, x: r.Size.x < 0 ? lo('x') : r.Position.x, y: r.Size.y < 0 ? lo('y') : r.Position.y, z: r.Size.z < 0 ? lo('z') : r.Position.z, w: n('x'), h: n('y'), l: n('z') }; });
        if (!all.length) throw new Error('There are no blocks in that file');
        const [x, y, z] = ['x', 'y', 'z'].map(k => Math.min(...all.map(a => a[k]))), end = (k, n) => Math.max(...all.map(a => a[k] + a[n])), V = volume(end('x', 'w') - x, end('y', 'h') - y, end('z', 'l') - z);
        for (const a of all) {
            const map = a.r.BlockStatePalette.map(p => V.no(named(p))), d = unpack(a.r.BlockStates, a.w * a.h * a.l, Math.max(2, width(map.length)), true);
            for (let i = 0, yy = 0; yy < a.h; yy++) for (let zz = 0; zz < a.l; zz++) for (let xx = 0; xx < a.w; xx++, i++) if (map[d[i]]) V.d[((yy + a.y - y) * V.l + zz + a.z - z) * V.w + xx + a.x - x] = map[d[i]];
        }
        return V;
    }
    async function region(get, x0, y0, z0, w, hh, l) {
        const V = volume(w, hh, l), files = new Map(); let found = 0, old = false;
        for (let cz = z0 >> 4; cz <= z0 + l - 1 >> 4; cz++) for (let cx = x0 >> 4; cx <= x0 + w - 1 >> 4; cx++) {
            const key = (cx >> 5) + ',' + (cz >> 5); if (!files.has(key)) files.set(key, await get(cx >> 5, cz >> 5));
            const f = files.get(key); if (!f || f.length < 8192) continue;
            const i = ((cz & 31) * 32 + (cx & 31)) * 4, off = (f[i] << 16 | f[i + 1] << 8 | f[i + 2]) * 4096; if (!off || off + 5 > f.length) continue;
            const n = new DataView(f.buffer, f.byteOffset + off).getUint32(0), how = f[off + 4], raw = f.subarray(off + 5, off + 4 + n);
            if (how > 3) throw new Error('That world is packed in a way this can\'t read');
            const c = nbt(how === 3 ? raw : await squeeze(raw, new DecompressionStream(how === 1 ? 'gzip' : 'deflate'))), lv = c.Level || c, tight = (c.DataVersion || 0) < 2529;
            for (const s of c.sections || lv.Sections || []) {
                const b = s.block_states, p = b ? b.palette : s.Palette, d = b ? b.data : s.BlockStates, Y0 = s.Y * 16;
                if (s.Blocks) old = true;
                if (!p || Y0 > y0 + hh - 1 || Y0 + 15 < y0) continue; found++;
                const map = p.map(q => V.no(named(q))); if (map.every(q => !q)) continue;
                const a = d && d.length ? unpack(d, 4096, Math.max(4, width(p.length)), tight) : null;
                for (let y = Math.max(0, y0 - Y0); y < 16 && Y0 + y < y0 + hh; y++) for (let z = 0; z < 16; z++) {
                    const gz = cz * 16 + z - z0; if (gz < 0 || gz >= l) continue;
                    for (let x = 0; x < 16; x++) { const gx = cx * 16 + x - x0; if (gx >= 0 && gx < w) V.d[((Y0 + y - y0) * l + gz) * w + gx] = map[a ? a[(y * 16 + z) * 16 + x] : 0]; }
                }
            }
        }
        if (!found) throw new Error(old ? 'That world is from before Minecraft 1.13. Open it once in a newer version first' : 'Nobody has been in that part of the world yet');
        return V;
    }
    async function around(get, cx, cz, n, deep) {
        const LOW = -64, V = await region(get, cx - (n >> 1), LOW, cz - (n >> 1), n, 384, n), row = n * n, tops = []; let high = -1;
        for (let i = 0; i < row; i++) for (let y = 383; y >= 0; y--) if (V.d[y * row + i]) { tops.push(y); if (y > high) high = y; break; }
        if (!tops.length) throw new Error('That part of the world is empty');
        tops.sort((a, b) => a - b); const low = Math.max(0, tops[Math.floor(tops.length * 0.1)] - deep);
        return { ...V, h: high - low + 1, d: V.d.slice(low * row, (high + 1) * row), y: low + LOW };
    }
    const spawn = d => { const D = d.Data || d, s = D.spawn && D.spawn.pos; return s ? [s[0], s[2]] : [D.SpawnX || 0, D.SpawnZ || 0]; };
    const open = async u => { const o = nbt(await unzip(u)); return o.Regions ? litematic(o) : schem(o); };
    async function toSchem(V, name) {
        const parts = [], enc = new TextEncoder(), num = (n, v) => { const b = new DataView(new ArrayBuffer(n)); if (n === 2) b.setInt16(0, v); else b.setInt32(0, v); parts.push(new Uint8Array(b.buffer)); };
        const str = s => { const b = enc.encode(s); num(2, b.length); parts.push(b); }, tag = (t, s) => { parts.push(Uint8Array.of(t)); str(s); };
        tag(10, 'Schematic'); tag(3, 'Version'); num(4, 2); tag(3, 'DataVersion'); num(4, 3465);
        for (const [k, v] of [['Width', V.w], ['Height', V.h], ['Length', V.l]]) { tag(2, k); num(2, v); }
        tag(10, 'Metadata'); tag(8, 'Name'); str(name); tag(8, 'Author'); str('YetiClient'); parts.push(Uint8Array.of(0));
        tag(3, 'PaletteMax'); num(4, V.pal.length); tag(10, 'Palette'); V.pal.forEach((p, i) => { tag(3, (p.startsWith('miniblox:') ? '' : 'minecraft:') + p); num(4, i); }); parts.push(Uint8Array.of(0));
        const d = new Uint8Array(V.d.length * 3); let n = 0; for (let x of V.d) { while (x > 127) { d[n++] = x & 127 | 128; x >>>= 7; } d[n++] = x; }
        tag(7, 'BlockData'); num(4, n); parts.push(d.subarray(0, n), Uint8Array.of(0));
        return new Blob([await squeeze(new Uint8Array(await new Blob(parts).arrayBuffer()), new CompressionStream('gzip'))]);
    }

    const SAME = { netherrack: 'hellstone', crafting_table: 'workbench', mycelium: 'muck', nether_wart: 'hell_fungus', nether_wart_block: 'hell_fungus_block', daylight_detector: 'oak_slab', short_grass: 'grass', grass_path: 'dirt_path', quartz_block: 'marble_block', quartz_bricks: 'marble_bricks', smooth_quartz: 'smooth_marble', nether_quartz_ore: 'hell_marble_ore', ancient_debris: 'infernium_ore', sign: 'oak_sign', wall_sign: 'oak_wall_sign' };
    const WORDS = [[/quartz/g, 'marble'], [/nether_brick/g, 'hell_brick'], [/nether_/g, 'hell_'], [/dark_prismarine/g, 'dark_aquastone'], [/prismarine/g, 'aquastone'], [/netherite/g, 'infernium']];
    const NEAR = [[/^(pale_oak)/, 'birch'], [/^(cherry)/, 'birch'], [/^(mangrove)/, 'crimson'], [/^(bamboo)_(?=planks|slab|stairs|door|fence|trapdoor|button|pressure|sign|wall_sign)/, 'birch_'],
        [/^cobbled_deepslate$|^deepslate$|^infested_deepslate$/, 'blackstone'], [/^deepslate_(?=\w+_ore$)/, ''], [/^chiseled_deepslate$/, 'chiseled_polished_blackstone'], [/^(deepslate_(bricks|tiles)|cracked_deepslate_(bricks|tiles))$/, 'polished_blackstone_bricks'], [/^deepslate_(brick|tile)_/, 'polished_blackstone_brick_'], [/^polished_deepslate/, 'polished_blackstone'], [/^cobbled_deepslate_/, 'blackstone_'],
        [/^(polished_|chiseled_)?(tuff|tuff_bricks)$/, 'andesite'], [/^(polished_)?tuff(_brick)?_/, 'andesite_'], [/^calcite$|^diorite$/, 'diorite'], [/^dripstone_block$/, 'brown_terracotta'], [/^(mud|packed_mud|muddy_mangrove_roots)$/, 'coarse_dirt'], [/^mud_bricks$/, 'bricks'], [/^mud_brick_/, 'brick_'], [/^rooted_dirt$/, 'coarse_dirt'], [/^(moss_block|pale_moss_block)$/, 'green_concrete_powder'], [/^(moss_carpet|pale_moss_carpet)$/, 'green_carpet'],
        [/^(waxed_)?(exposed_)?(cut_|chiseled_)?copper(_block|_grate)?$|^raw_copper_block$/, 'orange_terracotta'], [/^(waxed_)?(weathered|oxidized)_(cut_|chiseled_)?copper(_grate)?$/, 'cyan_terracotta'], [/^(waxed_)?(exposed_|weathered_|oxidized_)?cut_copper_/, 'red_sandstone_'], [/^(waxed_)?(exposed_|weathered_|oxidized_)?copper_(door|trapdoor)$/, 'iron_$3'], [/copper_ore$/, 'iron_ore'], [/^raw_(iron|gold)_block$/, '$1_block'],
        [/^powder_snow$/, 'snow_block'], [/^amethyst_block$|^budding_amethyst$/, 'purple_concrete_powder'], [/^sculk$/, 'blue_concrete'], [/^tinted_glass$/, 'black_stained_glass'], [/^smooth_basalt$/, 'basalt'], [/^(ochre|verdant|pearlescent)_froglight$/, 'glowstone'], [/^(azalea|flowering_azalea)_leaves$|^flowering_azalea$|^azalea$/, 'oak_leaves'], [/^chiseled_bookshelf$/, 'bookshelf'], [/^suspicious_(sand|gravel)$/, '$1'],
        [/^(smoker|blast_furnace)$/, 'furnace'], [/^trapped_chest$/, 'chest'], [/^(stonecutter|grindstone|lectern|composter)$/, 'barrel'], [/^(purpur_block|end_stone_bricks)$/, '$1'], [/^\w+_hanging_sign$/, ''], [/^(iron_|copper_)?chain$/, 'iron_bars'], [/^(white|orange|magenta|light_blue|yellow|lime|pink|gray|light_gray|cyan|purple|blue|brown|green|red|black)_(wall_)?banner$/, ''], [/^(seagrass|tall_seagrass|kelp|kelp_plant|bubble_column)$/, 'water'], [/^(.+)_coral(_wall)?(_fan)?$/, 'water'],
        [/^(dead_)?(bush|firefly_bush)$/, 'dead_bush'], [/^(short|tall)_dry_grass$/, 'grass'], [/^lava_cauldron$|^powder_snow_cauldron$/, 'cauldron'], [/^(candle|\w+_candle)$/, 'torch'], [/_wood$/, '_log'], [/_hyphae$/, '_stem']];
    const THIN = /sapling|flower|tulip|torch|lantern|candle|banner|sign|rail|carpet|button|pressure|plate|vine|roots|sprouts|petals|litter|head|skull|pot|coral|fan|fungus|mushroom$|bud|cluster|string|tripwire|frame|light$|structure|jigsaw|portal|rod|bell|egg|pickle|dripleaf|blossom|lichen|vein|pointed|berr|crop|stem|shelf$|eyeblossom|end_gateway|conduit|scaffold/;
    function near(name, known) {
        const own = SAME[name]; if (own && known(own)) return own;
        let n = name; for (const [a, b] of WORDS) n = n.replace(a, b);
        if (known(n)) return n;
        for (const [a, b] of NEAR) if (a.test(name)) { const r = name.replace(a, b); if (!r) return ''; if (known(r)) return r; let q = r; for (const [c, d] of WORDS) q = q.replace(c, d); if (known(q)) return q; if (!a.source.startsWith('^(pale') && !/^\^\((cherry|mangrove)/.test(a.source)) return 'stone'; }
        for (const k of ['leaves', 'planks', 'log', 'slab', 'stairs', 'fence', 'fence_gate', 'door', 'trapdoor', 'button', 'pressure_plate']) if (name.endsWith('_' + k)) return 'oak_' + k;
        if (name.endsWith('_wall')) return 'cobblestone_wall';
        if (name.endsWith('_glass')) return 'glass';
        return THIN.test(name) ? '' : 'stone';
    }
    const FALLS = /^(sand|red_sand|gravel|dragon_egg|slipsand)$|_powder$|anvil$/, LIQUID = /^(water|lava)$/;
    const SOLID = /(_planks|_log|_wood|_leaves|_concrete|_wool|_ore|_block|_bricks|_terracotta|_stem|_hyphae|glass|stone|dirt|ite|_slab|_stairs|_wall|_fence|_pane|bars|obsidian|clay|netherrack|ice|basalt|sponge|bookshelf|glowstone|sea_lantern|melon|pumpkin|lantern|deepslate|nylium|bricks|hay_block|barrel|furnace|workbench)$/;
    const turnOf = (name, solid) => LIQUID.test(name) ? 2 : FALLS.test(name) ? 1 : solid(name) ? 0 : 1;
    function translate(V, known, states, solid) {
        const swapped = new Map(), count = new Uint32Array(V.pal.length); for (const x of V.d) count[x]++;
        const pal = V.pal.map((s, i) => {
            const m = /^([^[]+)(?:\[(.*)\])?$/.exec(s), from = m[1].replace(/^\w+:/, ''), to = i ? near(from, known) : 'air', turn = to ? turnOf(to, solid || (n => SOLID.test(n))) : 0;
            if (i && count[i] && to !== from && !(SAME[from] === to || WORDS.some(([a]) => (a.lastIndex = 0, a.test(from)) && to === WORDS.reduce((n, [c, d]) => n.replace(c, d), from)))) swapped.set(from + '|' + (to || 'air'), (swapped.get(from + '|' + (to || 'air')) || 0) + count[i]);
            if (!to || to === 'air') return { b: 'air', s: '', turn: 0 };
            const have = states ? states(to) : null, st = {};
            for (const kv of (m[2] || '').split(',')) { const [k, v] = kv.split('='); if (!v || have && !have.includes(k) || k === 'waterlogged' && v === 'false' || k === 'distance' || k === 'persistent') continue; st[k] = v; }
            if (/_leaves$/.test(to) && (!have || have.includes('persistent'))) st.persistent = 'true';
            if (from === 'snow' && !st.layers) st.layers = '1';
            return { b: to, s: Object.keys(st).sort().map(k => k + '=' + st[k]).join(','), turn };
        });
        const first = new Map(), to = [], list = [{ b: 'air', s: '', turn: 0 }]; first.set('air|', 0);
        pal.forEach((p, i) => { const k = p.b + '|' + p.s; if (!first.has(k)) { first.set(k, list.length); list.push(p); } to[i] = first.get(k); });
        const d = new Uint16Array(V.d.length); for (let i = 0; i < d.length; i++) d[i] = to[V.d[i]];
        return { w: V.w, h: V.h, l: V.l, list, d, swapped: [...swapped].map(([k, n]) => [...k.split('|'), n]).sort((a, b) => b[2] - a[2]) };
    }

    const ABC = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
    const pack = (x, y, z, a, b, c) => { const n = x << 20 | y << 16 | z << 12 | a << 8 | b << 4 | c; return ABC[n >>> 18] + ABC[n >>> 12 & 63] + ABC[n >>> 6 & 63] + ABC[n & 63]; };
    function boxes(T) {
        const out = [[], [], []], used = new Uint8Array(4096), cell = new Uint16Array(4096);
        for (let sy = 0; sy < T.h; sy += 16) for (let sz = 0; sz < T.l; sz += 16) for (let sx = 0; sx < T.w; sx += 16) {
            cell.fill(0); used.fill(0); let any = false;
            for (let y = 0; y < 16 && sy + y < T.h; y++) for (let z = 0; z < 16 && sz + z < T.l; z++) for (let x = 0; x < 16 && sx + x < T.w; x++) { const v = T.d[((sy + y) * T.l + sz + z) * T.w + sx + x]; if (v) { cell[y << 8 | z << 4 | x] = v; any = true; } }
            if (!any) continue;
            const by = [new Map(), new Map(), new Map()];
            for (let i = 0; i < 4096; i++) {
                const v = cell[i]; if (!v || used[i]) continue;
                const y = i >> 8, z = i >> 4 & 15, x = i & 15, free = (a, b, c) => cell[b << 8 | c << 4 | a] === v && !used[b << 8 | c << 4 | a], turn = T.list[v].turn;
                let X = x, Z = z, Q = y; while (X < 15 && free(X + 1, y, z)) X++;
                wide: while (Z < 15) { for (let a = x; a <= X; a++) if (!free(a, y, Z + 1)) break wide; Z++; }
                if (turn !== 1) high: while (Q < 15) { for (let c = z; c <= Z; c++) for (let a = x; a <= X; a++) if (!free(a, Q + 1, c)) break high; Q++; }
                for (let b = y; b <= Q; b++) for (let c = z; c <= Z; c++) for (let a = x; a <= X; a++) used[b << 8 | c << 4 | a] = 1;
                const m = by[turn]; if (!m.has(v)) m.set(v, []); m.get(v).push(pack(x, y, z, X - x, Q - y, Z - z));
            }
            by.forEach((m, t) => { if (m.size) out[t].push([sx >> 4, sy >> 4, sz >> 4, m]); });
        }
        return out;
    }
    const RUN = `
var ABC = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_", VAL = {};
for (var i = 0; i < 64; i++) VAL[ABC[i]] = i;
var busy = false, who = null, size = 256, missed = [], todo = [], strip = 0, level = 0, pos = 0, layer = 0, held = "";

function say(t) { try { who.sendMessage(t); } catch (e) { } }
// keeps the place loaded while blocks go in
function hold(x, z) {
  var cx = Math.floor(x / 16), cz = Math.floor(z / 16), key = cx + "," + cz;
  if (key === held) return;
  letGo();
  try { game.world.forceChunk(cx, cz, true); } catch (e) { }
  held = key;
}
function letGo() {
  if (!held) return;
  var c = held.split(",");
  try { game.world.forceChunk(+c[0], +c[1], false); } catch (e) { }
  held = "";
}
function place(x1, y1, z1, x2, y2, z2, p) {
  var t = Date.now();
  if (p[1]) game.world.fill(x1, y1, z1, x2, y2, z2, p[0], p[1]); else game.world.fill(x1, y1, z1, x2, y2, z2, p[0]);
  size = Date.now() - t > 2 ? Math.max(64, size >> 1) : Math.min(1800, size + 64);
}

function empty(left) {
  var c = CLEAR[strip], area = (c[2] - c[0] + 1) * (c[3] - c[1] + 1), rows = Math.max(1, Math.floor(Math.min(size, left) / area)), y = Y + level, top = Math.min(Y + H - 1, y + rows - 1);
  hold(c[0], c[1]);
  place(c[0], y, c[1], c[2], top, c[3], ["air"]);
  level = top - Y + 1;
  if (level >= H) { level = 0; strip++; }
  return area * (top - y + 1);
}
// a group is [cube x, y, z, block, boxes], a box is 4 letters
function build(left) {
  var g = DATA[todo[0]], s = g[4], p = BLOCKS[g[3]], n = VAL[s[pos]] << 18 | VAL[s[pos + 1]] << 12 | VAL[s[pos + 2]] << 6 | VAL[s[pos + 3]];
  var x = X + g[0] * 16 + (n >> 20 & 15), y = Y + g[1] * 16 + (n >> 16 & 15), z = Z + g[2] * 16 + (n >> 12 & 15), a = n >> 8 & 15, b = n >> 4 & 15, c = n & 15;
  var area = (a + 1) * (c + 1), rows = Math.max(1, Math.floor(Math.min(size, left) / area)), top = Math.min(b, layer + rows - 1);
  hold(x, z);
  place(x, y + layer, z, x + a, y + top, z + c, p);
  var done = area * (top - layer + 1);
  layer = top + 1;
  if (layer > b) { layer = 0; pos += 4; }
  if (pos >= s.length) {
    // far away from everybody it may not be loaded, then the blocks didn't arrive
    if (game.world.getBlock(x, y, z) !== p[0]) missed.push(todo[0]);
    pos = 0; todo.shift();
    if (todo.length && todo.length % 250 === 0) say("\\\\gray\\\\" + todo.length + " of " + DATA.length + " left");
  }
  return done;
}
game.on("tick", function () {
  if (!busy) return;
  var start = Date.now(), left = 1800, n = 0;
  while (left >= 256 && n++ < 40 && Date.now() - start < 2) {
    if (strip < CLEAR.length) left -= empty(left);
    else if (todo.length) left -= build(left);
    else return finish();
  }
});
function finish() {
  busy = false; letGo();
  if (missed.length) return say("\\\\yellow\\\\Done, but " + missed.length + " of " + DATA.length + " groups of blocks didn't arrive. Walk over there and type /buildworld yes again, it only does those.");
  say("\\\\green\\\\Part " + PART + " of " + PARTS + " is done. " + (PART < PARTS ? "Put part " + (PART + 1) + " in the editor instead of this one and do the same again." : "You can delete this script now."));
}
game.commands.register("buildworld", { usage: "/buildworld yes", hint: "Build the world from YetiClient", permission: "admin" }, function (p, args) {
  who = p;
  if (busy) return p.sendMessage("\\\\yellow\\\\Still building, " + todo.length + " of " + DATA.length + " left.");
  if (!args || args[0] !== "yes") return p.sendMessage("\\\\yellow\\\\It goes from " + [X, Y, Z].join(" ") + " to " + [X + W - 1, Y + H - 1, Z + L - 1].join(" ") + (CLEAR.length ? " and deletes everything that is there now" : "") + ". Type /buildworld yes to start.");
  if (missed.length) todo = missed; else { todo = DATA.map(function (_, i) { return i; }); strip = 0; }
  missed = []; level = pos = layer = 0; busy = true;
  p.sendMessage("\\\\green\\\\Building part " + PART + " of " + PARTS + ". Stay close to it.");
});`;
    function scripts(T, o) {
        const turns = boxes(T), parts = [], [X0, Y0, Z0] = o.at, limit = o.kb * 1024 - RUN.length - 1500, clear = [];
        if (o.clear) for (let z = 0; z < T.l; z += 16) for (let x = 0; x < T.w; x += 16) clear.push([X0 + x, Z0 + z, X0 + Math.min(T.w, x + 16) - 1, Z0 + Math.min(T.l, z + 16) - 1]);
        let list = [], data = [], size = 0, no = new Map(), count = 0;
        const close = () => { if (data.length) parts.push({ list, data }); list = []; data = []; no = new Map(); size = 0; };
        for (const turn of turns) for (const [x, y, z, m] of turn) for (const [v, all] of m) for (let i = 0; i < all.length;) {
            const p = T.list[v], word = no.has(v) ? 0 : p.b.length + p.s.length * 1.3 + 14;
            const room = Math.floor((limit - size - word - 26) / 4); if (room < 20 && size) { close(); continue; }
            if (!no.has(v)) { no.set(v, list.length); list.push(p); size += word; }
            const some = all.slice(i, i + Math.min(room, 3000)); i += some.length; count += some.length; size += some.length * 4 + 22; data.push([x, y, z, no.get(v), some.join('')]);
        }
        close();
        const val = (b, k, v) => { const is = o.type ? o.type(b, k) : /^(layers|delay)$/.test(k) ? 'string' : ''; return is !== 'string' && (v === 'true' || v === 'false' || /^\d+$/.test(v)) ? v : JSON.stringify(v); };
        const block = p => `["${p.b}"${p.s ? ', { ' + p.s.split(',').map(kv => { const [k, v] = kv.split('='); return k + ': ' + val(p.b, k, v); }).join(', ') + ' }' : ''}]`;
        return { count, parts: parts.map((p, i) => `// ${o.name.replace(/[^\w .,'()+-]/g, '')}, part ${i + 1} of ${parts.length}. Made with YetiClient.
// Paste it into your planet's script editor, save, and type /buildworld
var PART = ${i + 1}, PARTS = ${parts.length}, X = ${X0}, Y = ${Y0}, Z = ${Z0}, W = ${T.w}, H = ${T.h}, L = ${T.l};
var CLEAR = ${JSON.stringify(i ? [] : clear)};
var BLOCKS = [${p.list.map(block).join(', ')}];
var DATA = [
${p.data.map(d => `[${d.slice(0, 4).join(',')},"${d[4]}"]`).join(',\n')}
];
${RUN}
`) };
    }
    const BACK = Object.fromEntries(Object.entries(SAME).filter(([a]) => !/sign|grass_path|daylight/.test(a)).map(([a, b]) => [b, a])), OURS = /^aether|cloud|skystone|sunstone|storm_|lucky|_vault|_altar|backpack|levium|azurite|lumen|skybloom|duskbell|frostrock|slipsand|^iron_ladder$/;
    const vanilla = s => {
        const [, n, more] = /^([^[]+)(.*)$/.exec(s); if (OURS.test(n)) return 'miniblox:' + s;
        return (BACK[n] || n.replace(/hell_brick/g, 'nether_brick').replace(/^hell_/, 'nether_').replace(/marble/g, 'quartz').replace(/aquastone/g, 'prismarine').replace(/infernium/g, 'netherite')) + more;
    };
    function fromChunks(list, name) {
        const xs = list.map(c => c.x), zs = list.map(c => c.z), cells = list.flatMap(c => c.cells); if (!cells.length) throw new Error('There are no blocks here');
        const x0 = Math.min(...xs), z0 = Math.min(...zs), w = (Math.max(...xs) - x0 + 1) * 16, l = (Math.max(...zs) - z0 + 1) * 16, y0 = Math.min(...cells.map(c => c.y)), V = volume(w, Math.max(...cells.map(c => c.y)) - y0 + 16, l), ids = new Map();
        const no = id => { let n = ids.get(id); if (n === undefined) ids.set(id, n = V.no(name(id))); return n; };
        for (const c of list) for (const q of c.cells) {
            if (!q.bits) { if (q.pal.length && no(q.pal[0])) for (let y = 0; y < 16; y++) for (let z = 0; z < 16; z++) { const i = ((q.y - y0 + y) * l + (c.z - z0) * 16 + z) * w + (c.x - x0) * 16; V.d.fill(no(q.pal[0]), i, i + 16); } continue; }
            const a = unpack(q.longs, 4096, q.bits, false);
            for (let i = 0; i < 4096; i++) { const n = no(q.pal.length ? q.pal[a[i]] || 0 : a[i]); if (n) V.d[((q.y - y0 + (i >> 8)) * l + (c.z - z0) * 16 + (i >> 4 & 15)) * w + (c.x - x0) * 16 + (i & 15)] = n; }
        }
        return Object.assign(V, { x: x0 * 16, y: y0, z: z0 * 16 });
    }
    function trim(V) {
        let a = V.w, b = -1, c = V.h, d = -1, e = V.l, f = -1;
        for (let i = 0, y = 0; y < V.h; y++) for (let z = 0; z < V.l; z++) for (let x = 0; x < V.w; x++, i++) if (V.d[i]) { if (x < a) a = x; if (x > b) b = x; if (y < c) c = y; if (y > d) d = y; if (z < e) e = z; if (z > f) f = z; }
        if (b < 0) throw new Error('There are no blocks here');
        const w = b - a + 1, hh = d - c + 1, l = f - e + 1, out = new Uint16Array(w * hh * l);
        for (let y = 0; y < hh; y++) for (let z = 0; z < l; z++) { const i = ((y + c) * V.l + z + e) * V.w + a; out.set(V.d.subarray(i, i + w), (y * l + z) * w); }
        return { ...V, w, h: hh, l, d: out, x: (V.x || 0) + a, y: (V.y || 0) + c, z: (V.z || 0) + e };
    }
    Y.worlds = { vanilla, fromChunks, trim, nbt, unzip, open, schem, litematic, region, around, spawn, toSchem, translate, scripts, near, volume };
})();
