/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// Name Colors: pick how anybody's ranks and name look in the tab list, on name tags and in chat. Only you see it.
//
// The game cuts a line like "[YOUTUBE] Steve: hello" into <span data> pieces wherever the color changes, so the name can be
// its own piece or sit in the same one as the message. Everything here works on the whole line and then finds the pieces.
(function () {
    'use strict';
    const Y = window.__YETI__;
    if (!Y || !Y.nameFx || Y.nameColors) return;
    const { h, esc } = Y, G = () => Y.game();
    const FX = Y.nameFx.list, low = s => String(s || '').trim().toLowerCase();

    // what you picked: name -> { n: the name as written, c: name color, p: paid rank { t: text, c: color }, g: in-game rank }
    const ME = '@me', REST = '@rest';
    const saved = () => Y.data('names') || {};
    function lookOf(who, me) {
        const a = saved(), o = a[me ? ME : low(who)] || {}, r = me ? {} : a[REST] || {};
        const rank = k => ({ t: (o[k] && o[k].t) || '', c: (o[k] && o[k].c) || (r[k] && r[k].c) || '' });
        return { c: o.c || r.c || '', p: rank('p'), g: rank('g') };
    }
    function change(key, name, part, field, v) {
        const a = Object.assign({}, saved()), o = a[key] = Object.assign({}, a[key]);
        if (part === 'c') { if (v) o.c = v; else delete o.c; }
        else { const q = o[part] = Object.assign({}, o[part]); if (v) q[field] = v; else delete q[field]; if (!q.t && !q.c) delete o[part]; }
        if (o.c || o.p || o.g) o.n = name; else delete a[key];
        Y.data('names', a);
        if (!mod._on && Object.keys(a).length) Y.mods.setOn(mod, true);
        scan();
    }

    // Miniblox's own ranks and their colors
    const RANK = { owner: '#ff5555', admin: '#ff5555', mod: '#55ff55', helper: '#00ffff', youtube: '#e94d51', builder: '#4169e1', og: '#00ffff', retired: '#a020f0', eternus: '#ff2d55', immortal: '#ffa500', legend: '#55ff55', pro: '#ff55ff', bot: '#808080' };

    // everybody on the server. Somebody's name can come with a rank from the planet in front, like "[Mayor] Steve"
    let book = new Map(), bookOf = null;
    function people() {
        let pl; try { pl = G().playerList; } catch (e) { return book; }
        if (!pl) return book;
        if (pl.sortedPlayerData === bookOf) return book;
        bookOf = pl.sortedPlayerData; book = new Map();
        for (const d of pl.playerDataMap.values()) {
            const raw = String((d && d.name) || ''); if (!raw) continue;
            let code = d.namePrefix && raw.startsWith(d.namePrefix) ? d.namePrefix : '';
            const words = Y.strip(raw.slice(code.length)).split(/\s+/), name = words.filter(w => /^[\w.]{2,32}$/.test(w)).pop() || words.pop();
            if (!code) { const at = raw.lastIndexOf(name); if (at > 0) code = raw.slice(0, at); }
            if (name) book.set(name, { id: d.id, name, pre: Y.strip(code), code, rank: d.rank || '', ping: d.ping, skin: d.skin });
        }
        return book;
    }
    const myName = () => Y.nameFx.myName();

    // where a line is shown
    let tagBox = null;
    function tags() {
        if (tagBox && tagBox.isConnected) return tagBox;
        tagBox = null;
        for (const e of document.body.children) { const s = e.style; if (e.tagName === 'DIV' && s.position === 'fixed' && s.zIndex === '3' && s.pointerEvents === 'none' && s.overflow === 'hidden') { tagBox = e; break; } }
        return tagBox;
    }
    const inTab = new WeakSet();
    function isTab(line) {   // rows in the tab list end in the ping
        if (inTab.has(line)) return true;
        let e = line;
        for (let i = 0; i < 4 && e && e !== document.body; i++, e = e.parentElement) if (/\d\s*ms\s*$/.test(e.textContent || '')) { inTab.add(line); return true; }
        return false;
    }
    const placeOf = line => line.closest('[data-chat-ui]') ? 'chat' : tags() && tagBox.contains(line) ? 'tags' : isTab(line) ? 'tab' : '';

    // painting. The game's glow is a text shadow, and a filter on the shiny ranks, both in the old color
    const PROPS = ['color', '-webkit-text-fill-color', 'background-image', 'animation', 'text-shadow', 'filter'];
    const PLAIN = ['none', 'none', '0 1px 2px rgba(0,0,0,.8)', 'none'];
    function paint(el, color, fx) {
        if (fx) el.classList.add('yt-nfx', 'yt-nfx-' + fx);
        else if (color) PROPS.forEach((p, i) => el.style.setProperty(p, i < 2 ? color : PLAIN[i - 2], 'important'));
        if (fx || color) el.dataset.ytNc = fx || color;
    }
    function wash(el) {
        if (el.dataset.ytNc === undefined) return;
        for (const p of PROPS) el.style.removeProperty(p);
        el.classList.remove('yt-nfx', ...FX.map(f => 'yt-nfx-' + f.id));
        delete el.dataset.ytNc;
    }

    const kept = new WeakMap();   // piece -> { was: the game's text, now: ours }
    const done = new WeakMap();   // line -> { sig, list }
    const wasText = sp => { const k = kept.get(sp), t = sp.textContent; return k && k.now === t ? k.was : t; };
    function putBack(sp) {
        const k = kept.get(sp);
        if (k) { kept.delete(sp); if (sp.textContent === k.now) sp.textContent = k.was; }
        wash(sp);
    }
    const intact = sp => {
        const k = kept.get(sp); if (k && sp.textContent !== k.now) return false;
        return sp.dataset.ytNc === undefined || sp.classList.contains('yt-nfx') || sp.style.getPropertyPriority('color') === 'important';
    };

    // the first name in a line, and the ranks in front of it
    function read(full, place) {
        const all = people(), word = /[\w.]{2,32}/g;
        for (let m; (m = word.exec(full));) {
            const p = all.get(m[0]) || all.get(m[0].replace(/\.+$/, '')); if (!p) continue;
            const at = m.index, lead = full.slice(0, at), paid = [], game = [];
            for (const b of lead.matchAll(/\[([^[\]]*)\]/g)) {
                if (/^[\d:.\s]*$/.test(b[1])) continue;   // a time or a level
                (p.rank && low(b[1]) === low(p.rank) ? paid : game).push([b.index, b.index + b[0].length]);
            }
            if (!game.length && p.pre && lead.trimEnd().endsWith(p.pre)) { const e = lead.trimEnd().length; game.push([e - p.pre.length, e]); }
            // a rank they don't have can go in front of the name, but not in the middle of a sentence
            const front = place !== 'chat' || (/^\s*[:>»]/.test(full.slice(at + p.name.length)) && !/[:>»]/.test(lead.replace(/\[[^\]]*\]/g, '')));
            return { p, at, paid, game, front };
        }
        return null;
    }
    // [from, to, new text or null, color, name style]
    function changes(f, look, fx) {
        const out = [], end = f.at + f.p.name.length, before = f.game.length ? f.game[0][0] : f.at;
        for (const [spots, r, at] of [[f.paid, look.p, before], [f.game, look.g, f.at]]) {
            if (!r.t && !r.c) continue;
            spots.forEach(([a, b], i) => out.push([a, b, r.t ? (i ? '' : `[${r.t}]`) : null, r.c, '']));
            if (!spots.length && r.t && f.front) out.push([at, at, `[${r.t}] `, r.c || '#ffffff', '']);
        }
        if (look.c || fx) out.push([f.at, end, null, fx ? '' : look.c, fx]);
        return out;
    }
    function apply(list, texts, edits) {
        let from = 0;
        list.forEach((sp, i) => {
            const t = texts[i], to = from + t.length, start = from; from = to;
            const mine = edits.filter(e => e[0] === e[1] ? e[0] >= start && e[0] < to : e[0] < to && e[1] > start);
            if (!mine.length) return;
            const a = start + t.length - t.trimStart().length, b = start + t.trimEnd().length;
            if (mine.length === 1 && mine[0][0] !== mine[0][1] && mine[0][0] <= a && mine[0][1] >= b) {   // the whole piece
                const e = mine[0];
                if (e[2] !== null) { sp.textContent = e[0] >= start ? t.slice(0, a - start) + e[2] + t.slice(b - start) : ''; kept.set(sp, { was: t, now: sp.textContent }); }
                paint(sp, e[3], e[4]);
                return;
            }
            const nodes = []; let x = start;
            for (const e of mine) {
                const f = Math.max(e[0], start), u = Math.min(e[1], to);
                if (f > x) nodes.push(t.slice(x - start, f - start));
                const n = document.createElement('span');
                n.textContent = e[2] === null ? t.slice(f - start, u - start) : e[0] >= start ? e[2] : '';
                paint(n, e[3], e[4]); nodes.push(n); x = Math.max(x, u);
            }
            if (x < to) nodes.push(t.slice(x - start));
            sp.replaceChildren(...nodes); kept.set(sp, { was: t, now: sp.textContent });
        });
    }
    function doLine(line) {
        const list = [...line.children].filter(e => e.tagName === 'SPAN' && e.hasAttribute('data')); if (!list.length) return;
        const texts = list.map(wasText), full = texts.join(''), place = placeOf(line), old = done.get(line);
        const own = mod && mod._on, wanted = place && (!own || mod.o[place]), f = wanted ? read(full, place) : null;
        let edits = [];
        if (f) {
            const me = f.p.name === myName(), other = me || !Y.online || !Y.online.shows('names') ? null : Y.online.look(low(f.p.name));
            const look = own ? lookOf(f.p.name, me) : { c: '', p: {}, g: {} };
            let fx = me ? (own ? Y.nameFx.mine() : '') : other && !(saved()[low(f.p.name)] || {}).c ? other.f : '';
            if (!FX.some(x => x.id === fx)) fx = '';
            edits = changes(f, look, fx);
        }
        const sig = full + JSON.stringify(edits);
        if (old ? old.sig === sig && old.list.length === list.length && old.list.every((s, i) => s === list[i]) && list.every(intact) : !edits.length) return;
        for (const sp of old ? new Set([...old.list, ...list]) : list) putBack(sp);
        if (!edits.length) { done.delete(line); return; }
        apply(list, texts, edits.sort((a, b) => a[0] - b[0] || a[1] - b[1])); done.set(line, { sig, list });
    }

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    // new lines are painted before the browser draws them, so the old rank never shows for a moment
    const eye = new MutationObserver(list => {
        const lines = new Set(), add = sp => { if (sp && sp.parentElement && sp.hasAttribute('data')) lines.add(sp.parentElement); };
        for (const r of list) {
            if (r.type === 'characterData') { add(r.target.parentElement); continue; }
            if (r.target.nodeType === 1 && r.target.tagName === 'SPAN') add(r.target);
            for (const n of r.addedNodes) if (n.nodeType === 1) { if (n.tagName === 'SPAN') add(n); if (n.firstElementChild) n.querySelectorAll('span[data]').forEach(add); }
        }
        if (!lines.size) return;
        for (const l of lines) { try { doLine(l); } catch (e) { /* the next scan gets it */ } }
        eye.takeRecords();
    });
    let looking = false;
    function clean() {
        for (const sp of document.querySelectorAll('span[data]')) { if (kept.has(sp) || sp.dataset.ytNc !== undefined) putBack(sp); if (sp.parentElement) done.delete(sp.parentElement); }
    }
    function scan() {
        const styled = Y.online && Y.online.shows('names') && [...Y.online.list.values()].some(p => p.f);
        const on = Y.inWorld() && ((mod && mod._on && (Object.keys(saved()).length || Y.nameFx.mine())) || styled);
        if (!on) { if (looking) { looking = false; eye.disconnect(); clean(); } return; }
        Y.nameFx.css();
        const lines = new Set(); for (const sp of document.querySelectorAll('span[data]')) if (sp.parentElement) lines.add(sp.parentElement);
        for (const l of lines) doLine(l);
        if (!looking) { looking = true; eye.observe(document.body, { childList: true, subtree: true, characterData: true }); } else eye.takeRecords();
    }

    // the page: a tab list where every row opens
    const PAGE = `
.yt-pl{display:flex;flex-direction:column;gap:2px;padding:6px;background:rgba(0,0,0,.35);border:2px solid rgba(255,255,255,.1)}
.yt-pl .r{display:flex;align-items:center;gap:8px;min-height:28px;padding:0 8px;background:rgba(255,255,255,.08);cursor:pointer;white-space:nowrap}
.yt-pl .r:hover,.yt-pl .r.on{background:rgba(255,255,255,.17)}
.yt-pl .r canvas{width:20px;height:20px;image-rendering:pixelated;flex:none}
.yt-pl .r .t{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;font-size:14px;letter-spacing:.6px}
.yt-pl .r .m{font-size:12px;opacity:.75}
.yt-pl .e{display:grid;grid-template-columns:112px 1fr 51px 22px;gap:6px 10px;align-items:center;padding:9px 8px 11px 36px;background:rgba(255,255,255,.05);font-size:13px}
.yt-pl .e .yt-in{height:28px;width:100%}
.yt-pl .e .n{opacity:.75;overflow:hidden;text-overflow:ellipsis}
.yt-pl .e .yt-keyx{height:26px}
.yt-pl .e .off{visibility:hidden}
.yt-pl .h{padding:8px 4px 3px;font-size:11.5px;letter-spacing:1px;opacity:.75}`;
    const pen = document.createElement('canvas').getContext('2d', { willReadFrequently: true });
    const hex = c => { pen.fillStyle = '#ffffff'; pen.fillStyle = c || '#ffffff'; return /^#/.test(pen.fillStyle) ? pen.fillStyle : '#ffffff'; };
    function face(id) {
        const cv = document.createElement('canvas'); cv.width = cv.height = 8;
        const draw = () => {
            const m = Y.skins(), s = m && m.skins && m.skins[id], im = s && s.atlas && s.atlas.image; if (!im || !im.width) return false;
            const k = im.width / 64, c = cv.getContext('2d'); c.imageSmoothingEnabled = false;
            c.drawImage(im, 8 * k, 8 * k, 8 * k, 8 * k, 0, 0, 8, 8); c.drawImage(im, 40 * k, 8 * k, 8 * k, 8 * k, 0, 0, 8, 8); return true;
        };
        try { if (id && !draw()) { const m = Y.skins(); if (m && m.downloadSkin) Promise.resolve(m.downloadSkin(id)).then(draw).catch(() => {}); } } catch (e) { /* no picture */ }
        return cv;
    }
    Y.face = face;
    let open = '', find = '';
    function row(p, key) {
        const el = h(`<div class="r"><span class="t"></span><span class="m"></span></div>`), t = el.firstChild;
        if (key !== REST) el.prepend(face(p.skin));
        el.lastChild.textContent = key === ME ? 'You' : key === REST ? '' : p.ping === undefined ? '' : p.ping + ' ms';
        const colorIn = /\\(#?[a-z0-9]+)\\/i.exec(p.code || '');
        const base = { p: p.rank ? RANK[low(p.rank)] || '#ffffff' : '#ffffff', g: hex(colorIn && colorIn[1]), c: '#ffffff' };
        el.fill = () => {
            t.textContent = '';
            const look = key === REST ? Object.assign({ c: '', p: {}, g: {} }, saved()[REST]) : lookOf(p.name, key === ME), fx = key === ME && Y.nameFx.mine();
            const put = (text, color, style) => { const s = document.createElement('span'); s.textContent = text; paint(s, hex(color), style); t.append(s, ' '); };
            if (key === REST) { put('[Rank]', look.p.c || '#ffffff'); put('[In-game rank]', look.g.c || '#ffffff'); put('Everybody else', look.c || '#ffffff'); return; }
            if (look.p.t || p.rank) put(`[${look.p.t || p.rank.toUpperCase()}]`, look.p.c || base.p);
            if (look.g.t || p.pre) put(look.g.t ? `[${look.g.t}]` : p.pre, look.g.c || base.g);
            put(p.name, look.c || base.c, fx);
        };
        el.fill();
        el.edit = () => {
            const box = h('<div class="e"></div>'), mine = () => saved()[key] || {};
            for (const [part, label, now] of [['p', 'Paid rank', (p.rank || '').toUpperCase()], ['g', 'In-game rank', (p.pre || '').replace(/^\[|\]$/g, '')], ['c', 'Name', '']]) {
                const text = part !== 'c' && key !== REST, get = () => part === 'c' ? { c: mine().c } : mine()[part] || {};
                const mid = text ? h(`<input class="yt-in" type="text" maxlength="20" spellcheck="false" placeholder="${esc(now || 'None')}">`) : h(`<span class="n">${esc(part === 'c' ? (key === REST ? '' : p.name) : '')}</span>`);
                const col = h('<input class="yt-color" type="color" title="Color">'), x = h('<button class="yt-keyx" type="button" title="Back to normal">×</button>');
                const show = () => { const g = get(); if (text && document.activeElement !== mid) mid.value = g.t || ''; col.value = hex(g.c || base[part]); x.classList.toggle('off', !g.c && !g.t); };
                const set = (f, v) => { change(key, p.name, part, f, v); el.fill(); show(); };
                if (text) mid.oninput = () => set('t', mid.value.replace(/[[\]\\]/g, '').trim());
                col.oninput = () => set('c', col.value);
                x.onclick = () => { if (text) mid.value = ''; if (part !== 'c') change(key, p.name, part, 't', ''); set('c', ''); };
                show(); box.append(h(`<span>${label}</span>`), mid, col, x);
            }
            if (key === ME && Y.nameFx.mine()) box.append(h('<span></span>'), h('<span class="yt-dim" style="grid-column:2/5">Your name style from Cosmetics goes over the name color.</span>'));
            return box;
        };
        return el;
    }
    function page(into, ui) {
        if (!document.getElementById('yt-pl-css')) { const st = document.createElement('style'); st.id = 'yt-pl-css'; st.textContent = PAGE; document.head.appendChild(st); }
        Y.nameFx.css();
        const bar = h('<div class="yt-bar" style="margin:2px 0 4px"><span class="yt-sp yt-dim" style="font-size:12.6px">Click a player to change their ranks and colors.</span><input class="yt-in" type="text" style="width:190px" maxlength="32" spellcheck="false" placeholder="Find or add a player"></div>');
        const list = h('<div class="yt-pl"></div>'), box = bar.querySelector('input'); box.value = find;
        const fill = () => {
            list.textContent = '';
            const here = people(), me = myName(), q = low(find), a = saved(), hit = n => !q || low(n).includes(q);
            const add = (p, key) => {
                const r = row(p, key); list.append(r);
                const toggle = () => { r.classList.add('on'); r.after(r.box = r.edit()); };
                r.onclick = () => { const was = open === key; for (const o of list.querySelectorAll('.r.on')) { o.classList.remove('on'); o.box.remove(); } open = was ? '' : key; if (!was) toggle(); };
                if (open === key) toggle();
            };
            if (hit(me)) add(here.get(me) || { name: me || 'You', rank: '', pre: '' }, ME);
            if (!q) add({ name: '', rank: '', pre: '' }, REST);
            const names = [...here.keys()].filter(n => n !== me && hit(n)).sort((x, y) => !!here.get(y).rank - !!here.get(x).rank || x.localeCompare(y));
            for (const n of names) add(here.get(n), low(n));
            const lows = new Set([...here.keys()].map(low)), away = Object.keys(a).filter(k => k[0] !== '@' && !lows.has(k) && hit(a[k].n || k));
            if (away.length) { list.append(h('<div class="h">Not on this server</div>')); for (const k of away) add({ name: a[k].n || k, rank: '', pre: '' }, k); }
            if (/^[\w.]{2,32}$/.test(find) && ![...lows, ...Object.keys(a), low(me)].includes(q)) {
                list.append(h('<div class="h">Not on this server</div>')); add({ name: find, rank: '', pre: '' }, q);
            }
            list.now = [...here.keys()].join() + me;
        };
        box.oninput = () => { find = box.value.trim(); fill(); };
        fill();
        // people come and go, but the list stays still while you type or pick a color
        const t = setInterval(() => { if (!list.isConnected) { clearInterval(t); return; } if (!list.contains(document.activeElement) && list.now !== [...people().keys()].join() + myName()) fill(); }, 1500);
        into.append(bar, list);
        const back = ui.buttonsRow('Put everything back', '', [{ label: 'Reset', onClick: () => { Y.data('names', {}); open = ''; scan(); fill(); } }]);
        back.style.marginTop = '6px'; into.append(back);
    }

    const mod = Y.define({
        id: 'namecolor', name: 'Name Colors', item: 'name_tag', cat: 'visual', defaultOn: false,
        desc: 'Change the ranks and colors of anybody\'s name. Only you see it.',
        options: [
            { id: 'tab', label: 'In the tab list', type: 'bool', def: true },
            { id: 'tags', label: 'On name tags', type: 'bool', def: true },
            { id: 'chat', label: 'In chat', type: 'bool', def: true }
        ],
        firstRows: page,
        disable() { queueMicrotask(scan); }, onOption() { scan(); }
    });
    // what was picked before the list was there
    if (!Y.data('names')) {
        const o = (id, def) => { const v = Y.mods.opt(mod, id); return v === undefined ? def : v; }, a = {}, was = {}, rest = {}, isHex = c => /^#[0-9a-f]{6}$/i.test(c || '');
        if (Y.mods.isOn(mod)) {
            if (o('me', true)) was.c = o('meColor', '#7fd8d0'); if (o('meRank')) was.p = { c: o('meRankColor', '#ffd24a') };
            if (o('others')) rest.c = o('othersColor', '#ffffff'); if (o('othersRank')) rest.p = { c: o('othersRankColor', '#c9c9c9') };
        }
        if (was.c || was.p) a[ME] = was; if (rest.c || rest.p) a[REST] = rest;
        for (const l of o('list', [])) { const [n, c, r] = String(l).trim().split(/\s+/); if (n && (isHex(c) || isHex(r))) a[low(n)] = Object.assign({ n }, isHex(c) && { c }, isHex(r) && { p: { c: r } }); }
        Y.data('names', a);
    }
    setInterval(() => { try { scan(); } catch (e) { /* the page is changing */ } }, 500);
    Y.on('equip', k => { if (k !== 'nameFx') return; if (!mod._on && Y.nameFx.mine()) Y.mods.setOn(mod, true); scan(); });
    Y.on('earned', scan);
    Y.nameColors = { mod, scan, people, line: doLine };
})();
