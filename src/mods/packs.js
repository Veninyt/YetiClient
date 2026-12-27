/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// Resource packs: search Modrinth, look at the pictures, use them or save the .zip.
// With Miniblox's Eternus rank "Use" hands the pack to the game's own import, the same as picking the file in its settings,
// and Miniblox keeps it for you. For everybody else the pack stays on this PC (packown.js).
(function () {
    'use strict';
    const Y = window.__YETI__;
    if (!Y || Y.packs) return;
    const { esc, h } = Y;
    const API = 'https://api.modrinth.com/v2';
    const KINDS = [['blocks', 'Blocks'], ['items', 'Items'], ['equipment', 'Armor'], ['entities', 'Mobs'], ['', 'All']];
    const SORTS = [['downloads', 'Popular'], ['relevance', 'Best match'], ['follows', 'Followed'], ['updated', 'Updated'], ['newest', 'New']];
    const SIZES = [['', 'Any size'], ['8x-', '8x or less'], ['16x', '16x'], ['32x', '32x'], ['48x', '48x'], ['64x', '64x'], ['128x', '128x'], ['256x', '256x']];
    const STYLES = [['', 'Any style'], ['vanilla-like', 'Like vanilla'], ['simplistic', 'Simple'], ['realistic', 'Realistic'], ['themed', 'Themed'], ['combat', 'PvP'], ['decoration', 'Decoration'], ['tweaks', 'Tweaks'], ['cursed', 'Cursed']];
    const PAGE = 20;
    const V = { tab: 'find', q: '', kind: 'blocks', sort: 'downloads', size: '', style: '', open: null, hits: [], total: 0, busy: false, error: '', scroll: 0 };

    // the game's own side
    const M = { mgr: null, may: null };
    (async () => {
        await Y.settingsReady();
        const ns = await Y.importModule(await Y.indexReady());
        for (const v of Y.exportsOf(ns)) if (v && typeof v === 'object' && typeof v.importResourcePack === 'function' && v.packs instanceof Map) { M.mgr = v; break; }
        // the check its settings screen makes before it shows the upload button
        M.may = await Y.part(v => typeof v === 'function' && /^function [\w$]+\(\w\)\{return [\w$]+\(\w\)>=[\w$]+\([`"']eternus[`"']\)\}$/.test(String(v)));
    })().catch(e => Y.WARN('packs', e));
    const profile = () => { const g = Y.game(); return g && g.player && g.player.profile; };
    const canUse = () => { try { const p = profile(); return !!(M.mgr && M.may && p && p.uuid && M.may(p.rank)); } catch (e) { return false; } };

    const seen = new Map();
    async function get(path) {
        const had = seen.get(path); if (had && Date.now() - had.t < 6e5) return had.v;
        const r = await fetch(API + path);
        if (!r.ok) throw new Error(r.status === 429 ? 'Too many searches, wait a minute' : 'Modrinth answered ' + r.status);
        const v = await r.json(); seen.set(path, { t: Date.now(), v });
        if (seen.size > 60) seen.delete(seen.keys().next().value);
        return v;
    }
    let turn = 0;
    async function search(more) {
        const my = ++turn;
        V.busy = true; V.error = ''; if (!more) { V.hits = []; V.total = 0; } list();
        const f = [['project_type:resourcepack'], V.kind ? ['categories:' + V.kind] : KINDS.filter(k => k[0]).map(k => 'categories:' + k[0])];
        // models, mod textures and shaders do nothing in Miniblox, so they only come up when you search for them
        if (!V.q.trim()) for (const c of ['models', 'modded', 'core-shaders', 'fonts', 'locale']) f.push(['categories!=' + c]);
        if (V.size) f.push(['categories:' + V.size]); if (V.style) f.push(['categories:' + V.style]);
        try {
            const r = await get(`/search?limit=${PAGE}&offset=${V.hits.length}&index=${V.sort}&query=${encodeURIComponent(V.q.trim())}&facets=${encodeURIComponent(JSON.stringify(f))}`);
            if (my !== turn) return;
            V.total = r.total_hits; V.hits = V.hits.concat(r.hits.filter(x => !V.hits.some(y => y.project_id === x.project_id)));
        } catch (e) { if (my !== turn) return; V.error = navigator.onLine === false ? 'You are offline' : e.message === 'Failed to fetch' ? 'Could not reach Modrinth' : e.message; }
        V.busy = false; list();
    }

    const count = n => n >= 1e6 ? (n / 1e6).toFixed(n < 1e7 ? 1 : 0) + 'M' : n >= 1e3 ? Math.round(n / 1e3) + 'k' : String(n);
    const size = b => b > 1048576 ? (b / 1048576).toFixed(b > 1e7 ? 0 : 1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB';
    const pic = u => /^https:\/\/cdn\.modrinth\.com\//.test(u || '') ? esc(u) : '';
    const zip = v => { const f = (v.files || []).find(f => f.primary) || (v.files || [])[0]; return f && /\.zip$/i.test(f.filename) && /^https:\/\/cdn\.modrinth\.com\//.test(f.url) ? f : null; };
    // Miniblox looks for the texture names Minecraft used around 1.20 and 1.21
    const best = list => list.find(v => v.version_type === 'release' && v.game_versions.some(g => /^1\.2[01](\.|$)/.test(g))) || list.find(v => v.version_type === 'release') || list[0];

    async function fetchZip(f, tell) {
        const r = await fetch(f.url); if (!r.ok) throw new Error('Modrinth answered ' + r.status);
        const all = +r.headers.get('content-length') || f.size, rd = r.body.getReader(), parts = [];
        let got = 0, last = 0;
        for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); got += value.length; if (got - last > 2e5) { last = got; tell(Math.min(99, Math.floor(got / all * 100)) + '%'); } }
        return new File(parts, f.filename, { type: 'application/zip' });
    }
    function save(file) {
        const a = document.createElement('a'); a.href = URL.createObjectURL(file); a.download = file.name;
        document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 3e4);
    }
    const why = e => /no usable textures/.test(e && e.message) ? 'Nothing in this pack fits Miniblox' : /too large/.test(e && e.message) ? 'This pack is too big for Miniblox, try a smaller size' : (e && e.message) || 'That did not work';
    async function use(file) {
        if (!canUse()) {
            const r = await Y.packs.own.add(file);
            Y.toast(`${r.name} is on, ${r.n} of ${r.of} textures` + (r.saved ? '' : ". Your browser had no room to save it, so it's gone when you close the game"), r.saved ? 4000 : 8000); return;
        }
        const r = await M.mgr.importResourcePack(file, profile().uuid), c = r.coverage && r.coverage.textures;
        Y.toast(c && c.total ? `${r.pack.name} is on, ${c.total - c.missing.length} of ${c.total} textures` : r.pack.name + ' is on', 4000);
    }
    let working = false;
    async function run(btn, job) {
        if (working) return; working = true;
        const lab = btn.querySelector('span'), was = lab.textContent; btn.disabled = true;
        const tell = t => { lab.textContent = t; };
        try { tell('0%'); await job(tell); } catch (e) { Y.toast(why(e), 4000); }
        working = false; btn.disabled = false; tell(was);
    }

    const CSS = `
/* YetiClient, (c) 2026 Venin. All rights reserved. */
.yt-pkbar{display:flex;flex-wrap:wrap;gap:6.8px;margin:0 0 10.2px}
.yt-pkbar .yt-in{flex:1 1 230px}
.yt-pkbar select.yt-in{flex:1 0 108px;max-width:none;font-size:12.4px}
.yt-pk{display:flex;align-items:center;gap:12px;padding:8px 12px 8px 8px;margin:0 0 5px;background:rgba(255,255,255,.06);border:2px solid rgba(255,255,255,.13);cursor:pointer}
.yt-pk:hover{background:rgba(255,255,255,.14);border-color:rgba(255,255,255,.36)}
.yt-pk.on{background:rgba(20,184,166,.28);border-color:rgba(130,240,225,.75)}
.yt-pk>img,.yt-pk>i{width:58px;height:58px;flex:none;object-fit:cover;background:rgba(0,0,0,.3);display:flex;align-items:center;justify-content:center}
.yt-pk div{flex:1;min-width:0}
.yt-pk b{display:block;font-weight:400;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.yt-pk b small{font-size:11.4px;opacity:.6;margin-left:7px}
.yt-pk p{margin:4px 0 0;font-size:11.8px;line-height:1.35;letter-spacing:.6px;opacity:.78;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.yt-pk em{font-style:normal;font-size:11.8px;opacity:.7;flex:none;text-align:right;line-height:1.5}
.yt-pqs{display:flex;flex-wrap:wrap;gap:12px;margin:0 0 12px}
.yt-pqs>div{flex:1 1 230px;min-width:0;padding:8px;background:rgba(0,0,0,.22);border:2px solid rgba(255,255,255,.13)}
.yt-pqs h2{margin:0 0 8px;font-weight:400;font-size:14px;text-align:center}
.yt-pq{display:flex;align-items:center;gap:5px;padding:5px;min-height:34px}
.yt-pq.go{cursor:pointer}.yt-pq.go:hover{background:rgba(255,255,255,.14)}
.yt-pq i{width:34px;height:34px;flex:none;margin-right:5px;image-rendering:pixelated;background-color:rgba(0,0,0,.3)}
.yt-pq div{flex:1;min-width:0}
.yt-pq b{display:block;font-weight:400;font-size:13.6px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.yt-pq small{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.yt-pq small,.yt-pq em{font-style:normal;font-size:11.4px;opacity:.65}
.yt-pq .yt-btn{padding:0 7px;min-width:0}
.yt-pktop{display:flex;gap:13px;align-items:center;margin:0 0 12px}
.yt-pktop img{width:72px;height:72px;object-fit:cover;flex:none}
.yt-pktop h3{margin:0;font-weight:400;font-size:19px}
.yt-pktop p{margin:5px 0 0;font-size:12.4px;line-height:1.4;opacity:.8}
.yt-pkgo{display:flex;flex-wrap:wrap;gap:6.8px;align-items:center;margin:0 0 12px}
.yt-pkgo a{color:#8fd8cf;font-size:12.4px;margin-left:auto}
.yt-pkbig{display:block;width:100%;height:322px;object-fit:contain;background:rgba(0,0,0,.35)}
.yt-pkpics{display:flex;gap:5px;margin:5px 0 0;overflow-x:auto;padding-bottom:4px}
.yt-pkpics img{height:56px;width:98px;object-fit:cover;flex:none;cursor:pointer;opacity:.6;border:2px solid transparent}
.yt-pkpics img:hover,.yt-pkpics img.on{opacity:1}.yt-pkpics img.on{border-color:#fff}
`;
    let box = null, out = null;   // the page body and the list inside it
    const button = (label, icon, kind) => h(`<button type="button" class="yt-btn ${kind || ''}">${Y.icon(icon, '#fff', 13)}<span>${esc(label)}</span></button>`);
    const choose = (list, cur, go) => { const s = h('<select class="yt-in"></select>'); for (const [v, l] of list) { const o = document.createElement('option'); o.value = v; o.textContent = l; o.selected = v === cur; s.appendChild(o); } s.onchange = () => go(s.value); return s; };

    function list() {
        if (!out || !out.isConnected) return;
        out.innerHTML = '';
        for (const p of V.hits) {
            const u = pic(p.icon_url);
            const r = h(`<div class="yt-pk">${u ? `<img src="${u}" alt="" loading="lazy" decoding="async">` : `<i>${Y.icon('img', '#fff', 22)}</i>`}<div><b>${esc(p.title)}<small>by ${esc(p.author)}</small></b><p>${esc(p.description)}</p></div><em>${count(p.downloads)}<br>downloads</em></div>`);
            r.onclick = () => { const sc = box.closest('.yt-scroll'); V.scroll = sc ? sc.scrollTop : 0; V.open = p; draw(); if (sc) sc.scrollTop = 0; };
            out.appendChild(r);
        }
        if (V.error) { const b = button('Try again', 'again'); b.onclick = () => search(V.hits.length > 0); out.append(h(`<div class="yt-empty">${esc(V.error)}</div>`), b); }
        else if (V.busy) out.appendChild(h('<div class="yt-empty">Looking...</div>'));
        else if (!V.hits.length) out.appendChild(h('<div class="yt-empty">No packs found</div>'));
        else if (V.hits.length < V.total) { const b = button('Show more', 'plus'); b.onclick = () => search(true); out.appendChild(b); }
    }

    function drawFind() {
        const bar = h('<div class="yt-pkbar"></div>'), q = h('<input class="yt-in" type="text" placeholder="Search packs">');
        let wait = 0; q.value = V.q;
        q.oninput = () => { clearTimeout(wait); wait = setTimeout(() => { if (V.q !== q.value) { V.q = q.value; search(); } }, 350); };
        const pick = k => v => { V[k] = v; search(); };
        bar.append(q, choose(SORTS, V.sort, pick('sort')), choose(SIZES, V.size, pick('size')), choose(STYLES, V.style, pick('style')));
        const tabs = h('<div class="yt-tabs"></div>');
        for (const [k, l] of KINDS) { const b = h(`<button type="button" class="${V.kind === k ? 'on' : ''}">${l}</button>`); b.onclick = () => { V.kind = k; for (const x of tabs.children) x.classList.toggle('on', x === b); search(); }; tabs.appendChild(b); }
        out = h('<div></div>');
        box.append(bar, tabs, out);
        if (!V.hits.length && !V.busy) search(); else list();
    }

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    async function drawPack(p) {
        const u = pic(p.icon_url), place = document.createElement('div'); box.appendChild(place);
        const back = button('Back', 'prev'); back.style.marginBottom = '12px';
        back.onclick = () => { V.open = null; draw(); const sc = box.closest('.yt-scroll'); if (sc) sc.scrollTop = V.scroll; };
        const go = h('<div class="yt-pkgo"><span class="yt-dim">Looking...</span></div>'), pics = h('<div></div>');
        place.append(back, h(`<div class="yt-pktop">${u ? `<img src="${u}" alt="">` : ''}<div><h3>${esc(p.title)}</h3><p>by ${esc(p.author)}, ${count(p.downloads)} downloads</p><p>${esc(p.description)}</p></div></div>`), go, pics);
        const id = encodeURIComponent(p.project_id);
        try {
            const [vs, full] = await Promise.all([get(`/project/${id}/version`), get(`/project/${id}`).catch(() => null)]);
            if (!place.isConnected) return;
            const list = vs.filter(zip); go.innerHTML = '';
            if (!list.length) go.appendChild(h('<span class="yt-dim">This one has no .zip to download</span>'));
            else {
                let cur = best(list);
                const down = button('', 'down'), label = () => { down.querySelector('span').textContent = 'Download, ' + size(zip(cur).size); };
                down.onclick = () => run(down, async tell => { const f = await fetchZip(zip(cur), tell); save(f); Y.toast('Saved ' + f.name, 3500); }).then(label);
                label();
                const sel = choose(list.slice(0, 60).map(v => [v.id, `${v.version_number.slice(0, 26)} (${v.game_versions[v.game_versions.length - 1] || ''})`]), cur.id, v => { cur = list.find(x => x.id === v); label(); });
                sel.style.width = '190px';
                { const b = button('Use', 'play', 'go'); b.disabled = !M.ready; b.onclick = () => run(b, async tell => { const f = await fetchZip(zip(cur), tell); tell('Loading'); await use(f); }); go.appendChild(b); }
                go.append(down, sel);
            }
            const link = h(`<a href="https://modrinth.com/resourcepack/${encodeURIComponent(p.slug || p.project_id)}" target="_blank" rel="noopener noreferrer">Open on Modrinth</a>`); go.appendChild(link);
            const shots = ((full && full.gallery) || []).slice().sort((a, b) => (b.featured - a.featured) || (a.ordering - b.ordering)).filter(g => pic(g.url)).slice(0, 16);
            if (shots.length) {
                const big = h(`<img class="yt-pkbig" src="${pic(shots[0].url)}" alt="">`), row = h('<div class="yt-pkpics"></div>');
                for (const g of shots) { const t = h(`<img src="${pic(g.url)}" alt="${esc(g.title || '')}" loading="lazy" decoding="async">`); t.classList.toggle('on', g === shots[0]); t.onclick = () => { big.src = g.url; for (const x of row.children) x.classList.toggle('on', x === t); }; row.appendChild(t); }
                pics.append(big); if (shots.length > 1) pics.append(row);
            }
        } catch (e) { if (go.isConnected) go.innerHTML = `<span class="yt-dim">${esc(e.message === 'Failed to fetch' ? 'Could not reach Modrinth' : e.message)}</span>`; }
    }

    // The packs that are in the game: the ones that are on to the right, the top one counts first.
    let places = null;
    function face(el, p) {   // a grass block out of the pack's own picture
        const url = p.source === 'builtin' ? p.atlasImage : p.atlasUrl, f = places && places.find(f => f.n === 'grass_block_side'), s = 34 / 16;
        if (url && f) el.style.cssText = `background-image:url("${encodeURI(url)}");background-size:${1024 * s}px;background-position:${-f.x * s}px ${-f.y * s}px`;
    }
    function drawMine() {
        const m = M.mgr, st = Y.packs.stack;
        if (!M.ready || !st) { box.appendChild(h('<div class="yt-empty">Still loading, try again in a second</div>')); return; }
        if (!places) st.frames().then(f => { places = f; draw(); }, () => {});
        const on = st.on, all = m.listPacks().filter(p => p.id !== 'default'), sel = on.map(id => m.packs.get(id)).filter(Boolean), off = all.filter(p => !on.includes(p.id));
        const go = ids => { st.set(ids); draw(); };
        const row = p => { const r = h(`<div class="yt-pq"><i></i><div><b>${esc(p.name)}</b><small>${esc(p.resolution || 16)}x${p.source === 'user' || p.source === 'yeti' ? ', yours' : ''}</small></div></div>`); face(r.firstChild, p); return r; };
        const small = (icon, tip, fn, dead) => { const b = h(`<button type="button" class="yt-btn sm" title="${tip}">${Y.icon(icon, '#fff', 12)}</button>`); b.disabled = !!dead; b.onclick = e => { e.stopPropagation(); fn(b); }; return b; };
        const cols = h('<div class="yt-pqs"><div><h2>Available</h2></div><div><h2>Selected</h2></div></div>'), [left, right] = cols.children;
        for (const p of off) {
            const r = row(p); r.classList.add('go'); r.title = 'Turn on'; r.onclick = () => go([p.id, ...on]);
            if (p.source === 'user') r.appendChild(small('bin', 'Delete from Miniblox', b => { b.disabled = true; m.deletePack(p.id).catch(e => Y.toast(why(e), 4000)).then(() => go(on)); }));
            if (p.source === 'yeti') r.appendChild(small('bin', 'Delete from this PC', b => { b.disabled = true; Y.packs.own.remove(p.id).catch(e => Y.toast(why(e), 4000)).then(draw); }));
            left.appendChild(r);
        }
        if (!off.length) left.appendChild(h('<div class="yt-empty">All of them are on</div>'));
        sel.forEach((p, i) => {
            const ids = sel.map(x => x.id), swap = j => { [ids[i], ids[j]] = [ids[j], ids[i]]; go(ids); }, r = row(p);
            r.append(small('higher', 'Move up', () => swap(i - 1), !i), small('lower', 'Move down', () => swap(i + 1), i === sel.length - 1), small('close', 'Turn off', () => go(ids.filter(x => x !== p.id))));
            right.appendChild(r);
        });
        const base = m.packs.get('default'); if (base) { const r = row({ ...base, name: 'Miniblox' }); r.appendChild(h('<em>always on</em>')); right.appendChild(r); }
        box.append(h('<div class="yt-moddesc">Where two packs have the same texture you see the one higher up. What none of them have comes from Miniblox.</div>'), cols);
        if (st.busy()) box.appendChild(h('<div class="yt-foot">Putting them on...</div>'));
        const b = button('Add a .zip', 'plus'), f = h('<input type="file" accept=".zip" style="display:none">');
        b.onclick = () => f.click(); f.onchange = () => { const x = f.files[0]; f.value = ''; if (x) run(b, async tell => { tell('Loading'); await use(x); }).then(draw); };
        box.append(b, f);
        if (!canUse()) box.appendChild(h('<div class="yt-foot">Packs you add stay on this PC and only you see them.</div>'));
    }
    Y.on('packs', () => { if (V.tab === 'mine') draw(); });

    function draw() {
        if (!box || !box.isConnected) return;
        box.innerHTML = ''; out = null;
        if (V.tab === 'find' && V.open) { drawPack(V.open); return; }
        const tabs = h('<div class="yt-tabs"></div>');
        for (const [k, l] of [['find', 'Find packs'], ['mine', 'Your packs']]) { const b = h(`<button type="button" class="${V.tab === k ? 'on' : ''}">${l}</button>`); b.onclick = () => { V.tab = k; draw(); }; tabs.appendChild(b); }
        box.appendChild(tabs);
        V.tab === 'find' ? drawFind() : drawMine();
        if (V.tab === 'find') box.appendChild(h('<div class="yt-foot">Packs come from Modrinth and belong to the people who made them.</div>'));
    }
    Y.menu.addPage({
        id: 'packs', label: 'Resource Packs', icon: 'img', color: '#9ad86f', order: 43,
        render(el) {
            if (!document.getElementById('yt-pk-css')) { const st = document.createElement('style'); st.id = 'yt-pk-css'; st.textContent = CSS; document.head.appendChild(st); }
            box = h('<div></div>'); el.appendChild(box); draw();
        }
    });
    Y.packs = { state: V, search, game: M, canUse };
})();
