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
    if (!Y || !Y.worlds || Y.worlds.page || !Y.own) return;
    const { esc, h } = Y, W = Y.worlds, G = () => Y.game();
    const S = { copy: null, world: null, V: null, T: null, name: '', busy: '', made: null, x: 0, z: 0, n: 64, deep: 10, at: null, kb: 128, clear: true };
    const onPage = () => { try { return Y.menu.isOpen() && Y.menu.page && Y.menu.page.id === 'worlds'; } catch (e) { return false; } };
    const redo = () => { if (onPage()) { Y.menu._keepScroll = true; Y.menu.refresh(); } };
    const plus = () => Y.own.P.on;

    let R = null, info = new Map();
    async function blocks() {
        if (R) return R;
        const ns = await Y.importModule(await Y.indexReady()); R = Y.exportsOf(ns).find(v => v && typeof v.fromBlockStateId === 'function'); if (!R) throw new Error('This doesn\'t work with the new Miniblox version yet');
        for (const s of R.blockStateIterator()) { const n = s.block && s.block.name; if (!n) continue; let i = info.get(n); if (!i) { const d = s.block.defaultState || s; i = { solid: !!(d.blocksMovement && d.blocksMovement()), props: {} }; for (const k in d.properties || {}) { const v = d.properties[k]; i.props[k] = v && typeof v === 'object' ? 'string' : typeof v; } info.set(n, i); } }
        return R;
    }
    const nameOf = id => {
        const s = R.fromBlockStateId(id), n = s && s.block && s.block.name; if (!n || n === 'air') return 'air';
        const p = Object.entries(s.properties || {}).map(([k, v]) => k + '=' + (v && typeof v === 'object' ? v.name : v)).sort().join(','); return W.vanilla(n + (p ? '[' + p + ']' : ''));
    };
    const ready = V => { S.V = V; S.T = W.translate(V, n => info.has(n), n => Object.keys((info.get(n) || { props: {} }).props), n => (info.get(n) || {}).solid); S.made = null; if (!S.at) { try { const p = G().player.pos; S.at = [Math.floor(p.x) + 2, Math.floor(p.y), Math.floor(p.z) + 2]; } catch (e) { S.at = [0, 64, 0]; } } };
    async function work(say, f) { if (S.busy) return; S.busy = say; redo(); await new Promise(r => setTimeout(r, 60)); try { await f(); } catch (e) { Y.toast(e && e.message || 'That didn\'t work', 6000); Y.WARN('worlds', e); } S.busy = ''; redo(); }

    function myPlanet() {
        try {
            const g = G(), id = g.currentPlanetId; if (id == null || !Y.inWorld()) return { no: 'Join your planet first' };
            const clean = s => Y.strip(String(s || '')).trim().toLowerCase(), me = clean(g.player.profile.username), all = JSON.parse(localStorage.getItem('recentlyPlayedV2') || '[]').filter(r => r && r.kind === 'planet');
            const same = all.filter(r => Object.values(r).some(v => String(v) === String(id))), here = same.length ? same : all.filter(r => clean(r.worldName) === clean(g.serverInfo.serverName));
            if (!here.length) return { no: 'Can\'t see whose planet this is. Leave, and join it again from the main menu' };
            return here.every(r => clean(r.ownerUsername) === me) ? { name: Y.strip(g.serverInfo.serverName || 'My planet').trim() } : { no: 'This only works on planets that are yours' };
        } catch (e) { return { no: 'Join your planet first' }; }
    }
    function gather() {
        const C = S.copy; if (!C) return;
        let here = null; try { here = G().currentPlanetId; } catch (e) {}
        if (here !== C.id) { C.left = true; redo(); return; }
        for (const c of G().world.chunkProvider.loadedChunks()) {
            if (!c || c.isDummyChunk) continue; const k = c.xPosition + ',' + c.zPosition, old = C.map.get(k); if (old && old.mod === c.modCount && old.of === c) continue;
            if (!old && C.map.size >= 900) { C.full = true; continue; }
            const cells = []; for (const q of c.cells || []) { const p = q && q.toProto && q.toProto(); if (!p) continue; const b = p.bitArray ? new Uint8Array(p.bitArray) : new Uint8Array(0); cells.push({ y: p.y, bits: p.bitsPerEntry, longs: new Uint32Array(b.buffer, 0, b.length >> 2), pal: p.palette ? Array.from(p.palette) : [] }); }
            C.map.set(k, { x: c.xPosition, z: c.zPosition, cells, mod: c.modCount, of: c });
        }
    }
    let last = 0;
    Y.on('tick', () => { if (!S.copy || S.copy.left || Date.now() - last < 1000) return; last = Date.now(); const n = S.copy.map.size; try { gather(); } catch (e) { Y.WARN('worlds', e); } if (S.copy.map.size !== n) redo(); });
    const save = (blob, name) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 20000); };
    const fileName = (n, end) => (n.replace(/[^\w -]/g, '').trim() || 'world') + end;

    const pick = more => new Promise(res => { const i = document.createElement('input'); i.type = 'file'; Object.assign(i, more); i.onchange = () => res([...i.files]); i.click(); });
    const bytes = async f => new Uint8Array(await f.arrayBuffer());
    async function openFile() {
        const [f] = await pick({ accept: '.schem,.litematic,.schematic,.zip' }); if (!f) return;
        await work('Opening it...', async () => {
            await blocks(); S.name = f.name.replace(/\.\w+$/, '');
            if (/\.mcworld$/i.test(f.name)) throw new Error('That one is from Bedrock. Only Java worlds work');
            if (!/\.zip$/i.test(f.name)) { S.world = null; const u = await bytes(f), V = await W.open(u); if (!plus() && !V.ours) throw new Error('Minecraft files need Yeti+. Worlds from a friend with Yeti+ open for everybody'); ready(V); return; }
            if (!plus()) throw new Error('Minecraft worlds need Yeti+');
            if (f.size > 6e8) throw new Error('That .zip is too big. Unpack it and open the folder instead');
            const all = Y.packs.zip.read(await f.arrayBuffer()); await world(all.map(x => ({ path: x.name, get: () => Y.packs.zip.unpack(x) })));
        });
    }
    async function openFolder() {
        if (!plus()) { Y.menu.open('plus'); return; }
        const files = await pick({ webkitdirectory: true }); if (!files.length) return;
        await work('Looking through it...', async () => { await blocks(); S.name = files[0].webkitRelativePath.split('/')[0]; await world(files.map(f => ({ path: f.webkitRelativePath, get: () => bytes(f) }))); });
    }
    async function world(files) {
        const level = files.filter(f => /(^|\/)level\.dat$/.test(f.path)).sort((a, b) => a.path.length - b.path.length)[0]; if (!level) throw new Error('There is no Minecraft world in there. It\'s the folder with level.dat in it');
        const root = level.path.replace(/level\.dat$/, ''), at = new Map(); for (const d of ['region/', 'dimensions/minecraft/overworld/region/']) for (const f of files) if (f.path.startsWith(root + d) && /\/r\.-?\d+\.-?\d+\.mca$/.test(f.path)) at.set(f.path.split('/').pop(), f);
        if (!at.size) throw new Error('That world has no places in it');
        [S.x, S.z] = W.spawn(W.nbt(await W.unzip(await level.get()))); S.world = { get: async (x, z) => { const f = at.get(`r.${x}.${z}.mca`); return f ? f.get() : null; } }; S.V = S.T = S.made = null;
    }

    const number = (label, desc, list) => { const r = h(`<div class="yt-row"><div class="yt-l"><b>${esc(label)}</b>${desc ? `<small>${esc(desc)}</small>` : ''}</div></div>`); for (const [ph, get, set] of list) { const i = h(`<input class="yt-in" type="number" step="1" placeholder="${ph}" title="${ph}" style="width:84px">`); i.value = get(); i.oninput = () => { set(Math.round(+i.value) || 0); S.made = null; }; r.appendChild(i); } return r; };
    const choice = (label, desc, list, get, set) => { const r = h(`<div class="yt-row"><div class="yt-l"><b>${esc(label)}</b>${desc ? `<small>${esc(desc)}</small>` : ''}</div><select class="yt-in" style="width:190px">${list.map(([v, l]) => `<option value="${v}"${v === get() ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></div>`); r.querySelector('select').onchange = e => { set(+e.target.value); S.made = null; }; return r; };
    function render(el, ui) {
        if (S.busy) { el.appendChild(h(`<div class="yt-empty">${esc(S.busy)}</div>`)); return; }
        const p = ui.section('Copy your planet', plus() ? 'Saves the blocks. Signs are empty afterwards, and so are chests. Mobs and scripts aren\'t in it.' : 'Needs Yeti+.'), C = S.copy;
        if (C) {
            p.rows.appendChild(ui.buttonsRow(C.name, `${C.map.size} chunks so far. ${C.left ? 'You left the planet.' : C.full ? 'That\'s the most that fits.' : 'Walk around to get the rest of it.'}`, [{ label: 'Stop', onClick: () => { S.copy = null; redo(); } }, { label: 'Done', kind: 'go', disabled: !C.map.size, onClick: () => work('Putting it together...', async () => { await blocks(); const V = W.trim(W.fromChunks([...C.map.values()], nameOf)); S.name = C.name; S.world = null; S.copy = null; S.at = [V.x, V.y, V.z]; ready(V); }) }]));
        } else { const mine = plus() ? myPlanet() : { no: '' }; p.rows.appendChild(ui.buttonsRow(mine.name || 'Nothing to copy right now', mine.no || '', plus() ? [{ label: 'Start', kind: 'go', disabled: !mine.name, onClick: () => { S.copy = { id: G().currentPlanetId, name: mine.name, map: new Map() }; try { gather(); } catch (e) { Y.WARN('worlds', e); } redo(); } }] : [{ label: 'Yeti+', onClick: () => Y.menu.open('plus') }])); }
        el.appendChild(p);
        const o = ui.section('Open a world', 'A copy from here or from a friend, or something from Minecraft Java 1.13 and newer.');
        o.rows.append(ui.buttonsRow('A file', '.schem, .litematic, or a world as a .zip', [{ label: 'Open', kind: 'go', onClick: openFile }]), ui.buttonsRow('A Minecraft world', 'They are in .minecraft, in the saves folder. Your browser asks if it may upload it, but nothing leaves your computer.', [{ label: 'Pick the folder', kind: 'go', onClick: openFolder }]));
        el.appendChild(o);
        if (S.world) {
            const s = ui.section(S.name, 'Only a part fits. It starts out around the spawn.');
            s.rows.append(number('The middle', 'Press F3 in Minecraft to see where you are.', [['X', () => S.x, v => { S.x = v; }], ['Z', () => S.z, v => { S.z = v; }]]), choice('Size', '', [[48, '48 x 48'], [64, '64 x 64'], [96, '96 x 96'], [128, '128 x 128']], () => S.n, v => { S.n = v; }), choice('Below the ground', '', [[3, '3 blocks'], [10, '10 blocks'], [30, '30 blocks'], [400, 'Everything']], () => S.deep, v => { S.deep = v; }),
                ui.buttonsRow('', '', [{ label: 'Use this part', kind: 'go', onClick: () => work('Reading it...', async () => ready(W.trim(await W.around(S.world.get, S.x, S.z, S.n, S.deep)))) }]));
            el.appendChild(s);
        }
        if (!S.T) return;
        const T = S.T, s = ui.section(`${S.name}, ${T.w} x ${T.h} x ${T.l}`);
        s.rows.appendChild(ui.buttonsRow('Save as a file', 'Keep it, or send it to a friend. They open it on this page, without Yeti+ too. It also opens in Minecraft with WorldEdit.', [{ label: 'Save', kind: 'go', onClick: async () => { save(await W.toSchem(S.V, S.name), fileName(S.name, '.schem')); } }]));
        if (T.swapped.length) s.rows.appendChild(h(`<details style="margin:6px 2px;font-size:12.4px"><summary style="cursor:pointer">${T.swapped.length} kinds of blocks aren't in Miniblox</summary><div style="margin-top:6px;line-height:1.6;opacity:.8">${T.swapped.slice(0, 60).map(([a, b, n]) => `${esc(a.replace(/_/g, ' '))}: ${b === 'air' ? 'left out' : esc(b.replace(/_/g, ' '))} (${n})`).join('<br>')}</div></details>`));
        el.appendChild(s);
        const b = ui.section('Put it in a planet', 'You get a script for your planet that builds it, block by block. It needs a planet where you can edit scripts.');
        b.rows.append(number('Where', 'The corner with the lowest numbers.', [0, 1, 2].map(i => ['XYZ'[i], () => S.at[i], v => { S.at[i] = v; }])), choice('Your Miniblox rank', 'How long a script can be depends on it.', [[64, 'None'], [128, 'Legend'], [256, 'Immortal'], [512, 'Eternus']], () => S.kb, v => { S.kb = v; Y.data('worldKb', v); }),
            ui.toggleRow({ label: 'Empty the place first', desc: 'Deletes what is there now. Off builds into it.', get: () => S.clear, set: v => { S.clear = v; S.made = null; } }), ui.buttonsRow('', '', [{ label: 'Make the script', kind: 'go', onClick: () => work('Making it...', async () => { S.made = W.scripts(T, { at: S.at, kb: S.kb, clear: S.clear, name: S.name, type: (n, k) => (info.get(n) || { props: {} }).props[k] }); }) }]));
        if (S.made) {
            const many = S.made.parts.length; if (!many) b.rows.appendChild(h('<div class="yt-empty">There are no blocks in it</div>'));
            S.made.parts.forEach((code, i) => b.rows.appendChild(ui.buttonsRow(many > 1 ? `Part ${i + 1} of ${many}` : 'Your script', `${Math.ceil(code.length / 1024)} KB`, [{ label: 'Save', onClick: () => save(new Blob([code]), fileName(S.name, many > 1 ? ` ${i + 1}.js` : '.js')) }, { label: 'Copy', kind: 'go', onClick: () => navigator.clipboard.writeText(code).then(() => Y.toast('Copied'), () => Y.toast('Your browser blocked that')) }])));
            if (many) b.rows.appendChild(h(`<div class="yt-foot">Paste it into your planet's script editor and save. Stand close to the place and type /buildworld${many > 1 ? '. When it says it is done, put the next part in instead' : ''}.</div>`));
        }
        el.appendChild(b);
    }
    S.kb = Y.data('worldKb') || 128;
    Y.menu.addPage({ id: 'worlds', label: 'Worlds', icon: 'map', color: '#8fe0a0', group: 'mods', order: 6.5, render });
    W.page = { S, render, ready, blocks };
})();
