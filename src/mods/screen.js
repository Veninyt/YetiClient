/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// Effects, the scoreboard and WAILA (the box that says what you look at). They hide Miniblox's own version and draw
// one you can move and resize.
(function () {
    'use strict';
    const Y = window.__YETI__;
    if (!Y || Y.__screen) return;
    Y.__screen = true;
    const { esc, h, now } = Y;
    const G = () => Y.game();
    const P = () => { const g = G(); return g && g.player; };

    const css = document.createElement('style');
    css.textContent = `
.yt-hide-fx [data-yt-orig="fx"],.yt-hide-sb [data-yt-orig="sb"]{display:none!important}
.yt-fx{display:flex;gap:4px;font-size:12px;line-height:1.1}
.yt-fx.col{flex-direction:column}
.yt-fxr{display:flex;gap:4px}
.yt-fx.col .yt-fxr{flex-direction:column}
.yt-fxi{display:flex;align-items:center;gap:7px}
.yt-fx.right .yt-fxr{justify-content:flex-end}
.yt-fx.under .yt-fxi{flex-direction:column;gap:2px}
.yt-fxb{position:relative;box-sizing:border-box;background:rgba(24,24,28,.72);border:2px solid;border-color:#8b8b8b #3a3a3a #3a3a3a #8b8b8b;display:flex;align-items:center;justify-content:center;flex:none}
.yt-fx.bare .yt-fxb{background:none;border-color:transparent}
.yt-fxb.amb{border-color:#7fc6d8 #2c5966 #2c5966 #7fc6d8}
.yt-fxb img{width:84%;height:84%;object-fit:contain;image-rendering:pixelated;display:block}
.yt-fxb img.own{image-rendering:auto}
.yt-fxpick{display:grid;grid-template-columns:repeat(auto-fill,minmax(148px,1fr));gap:5px;margin:2px 0 8px}
.yt-fxpick>div{display:flex;align-items:center;gap:9px;padding:6px 8px;background:rgba(255,255,255,.06);border:2px solid rgba(255,255,255,.13);cursor:pointer;font-size:12.4px;letter-spacing:.4px}
.yt-fxpick>div:hover{background:rgba(255,255,255,.14);border-color:rgba(255,255,255,.36)}
.yt-fxpick .yt-fxb{width:36px;height:36px}
.yt-fxpick span{flex:1;min-width:0;line-height:1.2}
.yt-fxpick button{all:unset;cursor:pointer;opacity:.65;padding:4px;display:flex}
.yt-fxpick button:hover{opacity:1}
.yt-fxb b{position:absolute;right:1px;bottom:0;font:700 .92em 'Miniblox-Regular',sans-serif;letter-spacing:0;text-shadow:1px 1px 0 #000,-1px 0 0 #000,0 -1px 0 #000}
.yt-fxt{display:flex;flex-direction:column;gap:3px}
.yt-fxt small{font-size:.9em;color:#b8b8b8}
.yt-fxi.low .yt-fxb img{animation:yt-fxlow .8s steps(2,jump-none) infinite}
@keyframes yt-fxlow{0%,100%{opacity:1}50%{opacity:.25}}
.yt-sb{padding:3px 6px;font-size:13.5px;line-height:1.5}
.yt-sb.bd{outline:1px solid #000}
.yt-sb.ns,.yt-sb.ns *{text-shadow:none}
.yt-sbt{text-align:center;padding:0 4px}
.yt-sbl{display:flex;justify-content:space-between;gap:10px;white-space:pre}
.yt-hel[data-hud="effects"],.yt-hel[data-hud="scoreboard"],.yt-hel[data-hud="waila"]{padding:0}
.yt-wa{display:flex;align-items:center;gap:.7em;padding:.55em .8em;border:2px solid rgba(255,255,255,.16)}
.yt-wa.bare{border-color:transparent}
.yt-wa img{width:2em;height:2em;image-rendering:pixelated;display:block}
.yt-wa i{display:block;width:8em;height:.45em;margin-top:.35em;background:rgba(0,0,0,.55)}
.yt-wa i b{display:block;height:100%;background:#e53e3e}
`;
    (document.head || document.documentElement).appendChild(css);
    const flag = (cls, on) => document.documentElement.classList.toggle(cls, on);

    // finds Miniblox's own box once and marks it, so the style above can hide it
    const orig = {
        fx: { el: null, t: 0, hit: (e, s) => e.classList.contains('chakra-container') && s.maxWidth !== 'none' && parseFloat(s.top) < 80 && parseFloat(s.left) < 80 && !e.querySelector('[data-bottom-hud],input') && s.pointerEvents === 'none' && s.bottom !== '0px' },
        sb: { el: null, t: 0, hit: (e, s) => s.right === '0px' && s.pointerEvents === 'none' && e.children.length === 2 && !!e.querySelector('span[data]') && e.getBoundingClientRect().left > innerWidth / 2 }
    };
    function mark(k) {
        const o = orig[k];
        if (o.el && o.el.isConnected) return;
        const t = now(); if (t - o.t < 100) return; o.t = t;
        o.el = null;
        const from = k === 'fx' ? document.querySelectorAll('.chakra-container') : new Set([...document.querySelectorAll('span[data]')].map(s => s.closest('div') && s.parentElement.parentElement));
        for (const e of from) {
            if (!e || e.closest('#yeti-hud,#yeti-root')) continue;
            const s = getComputedStyle(e);
            if (s.position === 'fixed' && o.hit(e, s)) { e.dataset.ytOrig = k; o.el = e; return; }
        }
    }

    // effects
    const NAMES = { 1: 'Speed', 2: 'Slowness', 3: 'Haste', 4: 'Mining Fatigue', 5: 'Strength', 8: 'Jump Boost', 9: 'Nausea', 10: 'Regeneration', 11: 'Resistance', 12: 'Fire Resistance', 13: 'Water Breathing', 14: 'Invisibility', 15: 'Blindness', 16: 'Night Vision', 17: 'Hunger', 18: 'Weakness', 19: 'Poison', 20: 'Wither', 21: 'Health Boost', 22: 'Absorption', 23: 'Saturation', 24: 'Glowing', 25: 'Levitation', 26: 'Luck', 27: 'Bad Luck', 28: 'Slow Falling' };
    const BAD = new Set([2, 4, 7, 9, 15, 17, 18, 19, 20, 25, 27]);
    const ROMAN = ['', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X'];
    const time = t => { if (t >= 20000) return '**:**'; const s = Math.ceil(t / 20), m = Math.floor(s / 60); return m >= 60 ? Math.floor(m / 60) + 'h ' + (m % 60) + 'm' : m + ':' + String(s % 60).padStart(2, '0'); };
    const SAMPLE = [{ id: 1, amp: 1, t: 1720 }, { id: 5, amp: 0, t: 460 }, { id: 19, amp: 0, t: 160 }];
    function effects(editing) {
        const p = P(), out = [];
        if (p && p.activePotionsMap) for (const e of p.activePotionsMap.values()) {
            try { const t = e.getDuration(); if (t > 0) out.push({ id: e.getPotionID(), amp: e.getAmplifier(), t, amb: e.getIsAmbient && e.getIsAmbient(), n: e.getEffectName && e.getEffectName() }); } catch (er) {}
        }
        return out.length || !editing ? out : SAMPLE;
    }
    // the picture for an effect: your own, one of ours (data/effect-art.js) or the plain symbol
    const ART = Y.effectArt || {}, OWN = 'yeti.effectpics', drawn = new Map();
    let own = {}; try { own = JSON.parse(localStorage.getItem(OWN) || '{}') || {}; } catch (e) { /* start over */ }
    function paint(id) {
        if (drawn.has(id)) return drawn.get(id);
        const rows = ART[id]; if (!rows) return '';
        const cv = document.createElement('canvas'), c = cv.getContext('2d'); cv.width = cv.height = 16;
        rows.slice(1).forEach((r, y) => { for (let x = 0; x < 16; x++) if (ART.colors[r[x]]) { c.fillStyle = ART.colors[r[x]]; c.fillRect(x, y, 1, 1); } });
        const url = cv.toDataURL(); drawn.set(id, url); return url;
    }
    const dark = hex => 'rgba(' + [1, 3, 5].map(i => Math.round(parseInt(hex.slice(i, i + 2), 16) * 0.42)).join() + ',.86)';
    function tile(id, name, o, more) {
        const old = (Y.effectIcons || {})[id], mine = own[id], url = mine || (o.look === 'old' && old ? 'data:image/png;base64,' + old : paint(id)), col = o.tint && o.frame && ART[id] && ART[id][0], px = Math.max(1, Math.floor(((o.size || 36) - 4) / 16)) * 16;
        return `<div class="yt-fxb${more.cls || ''}" style="${more.css || ''}${col && !more.cls ? 'border-color:' + col + ';' : ''}${col ? 'background:' + dark(col) : ''}">${url ? `<img${mine ? ' class="own"' : ` style="width:${px}px;height:${px}px"`} src="${url}" alt="">` : esc(name.slice(0, 2))}${more.html || ''}</div>`;
    }
    function choosePic(id, done) {
        const inp = document.createElement('input'); inp.type = 'file'; inp.accept = 'image/*';
        inp.onchange = () => {
            const f = inp.files && inp.files[0]; if (!f) return;
            const url = URL.createObjectURL(f), im = new Image();
            im.onerror = () => { URL.revokeObjectURL(url); Y.toast('Could not open that picture'); };
            im.onload = () => {
                URL.revokeObjectURL(url);
                const cv = document.createElement('canvas'), c = cv.getContext('2d'), k = Math.max(im.width, im.height), n = k <= 64 ? k : 64, w = im.width * n / k, hh = im.height * n / k;
                cv.width = cv.height = n; c.imageSmoothingEnabled = k > 64; c.imageSmoothingQuality = 'high';
                c.drawImage(im, (n - w) / 2, (n - hh) / 2, w, hh);
                own[id] = cv.toDataURL(); if (keepPics()) done();
            };
            im.src = url;
        };
        inp.click();
    }
    function keepPics() { try { localStorage.setItem(OWN, JSON.stringify(own)); return true; } catch (e) { Y.toast('There is no space left for more pictures'); return false; } }
    function pickRows(into, ui) {
        const grid = Y.h('<div class="yt-fxpick"></div>'), list = Object.keys(NAMES).map(Number);
        const fill = () => {
            grid.innerHTML = '';
            for (const id of list) {
                const b = Y.h(`<div title="Pick a picture">${tile(id, NAMES[id], { look: fx.o.look, tint: true, frame: true }, {})}<span>${esc(NAMES[id])}</span></div>`);
                b.onclick = () => choosePic(id, fill);
                if (own[id]) { const x = Y.h(`<button type="button" title="Back to the normal one">${Y.icon('close', '#fff', 11)}</button>`); x.onclick = e => { e.stopPropagation(); delete own[id]; keepPics(); fill(); }; b.appendChild(x); }
                grid.appendChild(b);
            }
        };
        fill(); redoPics = fill;
        into.append(ui.buttonsRow('Your own icons', 'Click an effect to give it your own picture.', [{ label: 'Reset all', onClick: () => { own = {}; keepPics(); fill(); } }]), grid);
        into.appendChild(Y.h('<div class="yt-foot">The symbols are from VoxeLibre and Pixel Perfection by XSSheep, CC BY-SA 4.0.</div>'));
    }
    let redoPics = null;
    const fx = Y.define({
        id: 'effects', name: 'Effects', item: 'potion', cat: 'hud', defaultOn: true, desc: 'Your effects as icons with a timer. Miniblox\'s text list is hidden.',
        options: [
            { id: 'look', label: 'Icons', type: 'select', def: 'new', choices: [['new', 'Pictures'], ['old', 'Symbols']] },
            { id: 'size', label: 'Icon size', type: 'range', min: 18, max: 64, step: 2, def: 36, fmt: v => v + 'px' },
            { id: 'dir', label: 'Direction', type: 'select', def: 'col', choices: [['row', 'Side by side'], ['col', 'On top of each other']] },
            { id: 'text', label: 'Text', type: 'select', def: 'full', choices: [['full', 'Name and timer'], ['time', 'Timer'], ['none', 'None']] },
            { id: 'lvl', label: 'Show the level', type: 'bool', def: true },
            { id: 'frame', label: 'Frame around the icons', type: 'bool', def: true },
            { id: 'tint', label: 'Frame in the color of the effect', type: 'bool', def: true },
            { id: 'split', label: 'Bad effects on their own line', type: 'bool', def: true },
            { id: 'low', label: 'Blink when it runs out', type: 'range', min: 0, max: 30, step: 1, def: 10, fmt: v => v ? 'Last ' + v + 's' : 'Off' }],
        extraRows: pickRows,
        onOption(id) { if (id === 'look' && redoPics) redoPics(); },
        enable() { flag('yt-hide-fx', true); }, disable() { flag('yt-hide-fx', false); }
    });
    if (fx) Y.hud.add({
        id: 'effects', mod: 'effects', label: 'Effects', anchor: 'tr', order: 5, bg: false, every: 200,
        render(editing) {
            const list = effects(editing), o = fx.o; if (!list.length) return null;
            mark('fx');
            list.sort((a, b) => (BAD.has(a.id) - BAD.has(b.id)) || b.t - a.t);
            const one = e => {
                const name = NAMES[e.id] || e.n || 'Effect', lv = e.amp > 0 ? ROMAN[e.amp + 1] || e.amp + 1 : '';
                const txt = o.text === 'none' ? '' : o.text === 'full' ? `<div class="yt-fxt"><span>${esc(name)}</span><small>${time(e.t)}</small></div>` : `<span>${time(e.t)}</span>`;
                return `<div class="yt-fxi${o.low && e.t < o.low * 20 ? ' low' : ''}">${tile(e.id, name, o, { cls: e.amb ? ' amb' : '', css: `width:${o.size}px;height:${o.size}px;font-size:${Math.round(o.size * 0.36)}px;`, html: o.lvl && lv ? `<b>${lv}</b>` : '' })}${txt}</div>`;
            };
            const rows = o.split ? [list.filter(e => !BAD.has(e.id)), list.filter(e => BAD.has(e.id))].filter(r => r.length) : [list];
            // the rows run the other way from the icons in them
            const pos = Y.store.d.hud.effects, right = !(pos && pos.moved) || pos.ax === 1;
            const wrap = o.split && rows.length > 1 ? ` style="flex-direction:${o.dir === 'row' || o.text === 'full' ? 'column' : 'row'};gap:${o.dir === 'col' && o.text === 'full' ? 9 : 4}px"` : '';
            return `<div class="yt-fx ${o.dir}${o.text === 'time' && o.dir === 'row' ? ' under' : ''}${o.frame ? '' : ' bare'}${right ? ' right' : ''}"${wrap}>${rows.map(r => `<div class="yt-fxr">${r.map(one).join('')}</div>`).join('')}</div>`;
        }
    });

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    // scoreboard
    const board = () => { const g = G(); const s = g && g.info && g.info.scoreboard; return s && (s.title || (s.content && s.content.length)) ? s : null; };
    const TIMED = ['pvp', 'kitpvp', 'oitq', 'parkour'];
    const plain = row => row.map(c => Y.strip(c)).join(' ').trim();
    const sb = Y.define({
        id: 'scoreboard', name: 'Scoreboard', item: 'oak_sign', cat: 'hud', defaultOn: false, desc: 'Move, resize or hide the scoreboard, or just some of its lines.',
        options: [
            { id: 'hide', label: 'Hide the scoreboard', type: 'bool', def: false },
            { id: 'size', label: 'Size', type: 'range', min: 50, max: 250, step: 5, def: 100, fmt: v => v + '%' },
            { id: 'title', label: 'Show the title', type: 'bool', def: true },
            { id: 'bg', label: 'Background', type: 'range', min: 0, max: 100, step: 5, def: 45, fmt: v => v ? v + '%' : 'None' },
            { id: 'color', label: 'Background color', type: 'color', def: '#000000' },
            { id: 'border', label: 'Border', type: 'bool', def: true },
            { id: 'shadow', label: 'Text shadow', type: 'bool', def: true },
            { id: 'plain', label: 'White text only', type: 'bool', def: false },
            { id: 'gap', label: 'Line spacing', type: 'range', min: 100, max: 220, step: 10, def: 150, fmt: v => v + '%' },
            { id: 'width', label: 'Smallest width', type: 'range', min: 0, max: 400, step: 10, def: 0, fmt: v => v ? v + 'px' : 'Fits the text' },
            { id: 'max', label: 'Most lines', type: 'range', min: 0, max: 20, step: 1, def: 0, fmt: v => v || 'All' },
            { id: 'not', label: 'Hide lines with these words', type: 'list', def: [], placeholder: 'e.g. miniblox.io', empty: 'Every line is shown', suggest: () => { const b = board(); return b ? (b.content || []).map(plain).filter(Boolean) : []; } }],
        enable() { flag('yt-hide-sb', true); }, disable() { flag('yt-hide-sb', false); },
        extraRows(into, ui) { into.appendChild(ui.buttonsRow('Position', '', [{ label: 'Move it', kind: 'go', onClick: () => { Y.menu.close(); Y.hud.edit(true); } }])); }
    });
    const rgba = (hex, a) => `rgba(${parseInt(hex.slice(1, 3), 16)},${parseInt(hex.slice(3, 5), 16)},${parseInt(hex.slice(5, 7), 16)},${a})`;
    if (sb) Y.hud.add({
        id: 'scoreboard', mod: 'scoreboard', label: 'Scoreboard', anchor: 'mr', order: 10, bg: false, every: 250,
        render(editing) {
            const o = sb.o, real = board();
            if (real) mark('sb');
            if (o.hide) return null;
            const b = real || (editing ? { title: '\\yellow\\\\bold\\SKYWARS', content: [['\\white\\Players: ', '\\green\\8'], ['\\white\\Kills: ', '\\red\\3'], ['\\yellow\\miniblox.io']] } : null);
            if (!b) return null;
            const words = (o.not || []).map(w => String(w).toLowerCase()).filter(Boolean);
            let rows = Array.from(b.content || [], r => Array.from(r));
            if (words.length) rows = rows.filter(r => { const t = plain(r).toLowerCase(); return !words.some(w => t.includes(w)); });
            const g = G(), si = g && g.serverInfo;
            if (real && si && TIMED.includes(si.serverCategory || '') && si.startTime) {
                const left = Math.max(0, si.startTime + 3600e3 - Date.now());
                rows.push([`\\aqua\\\\bold\\Game ends in: \\reset\\${Math.floor(left / 60000)}:${String(Math.floor(left / 1000 % 60)).padStart(2, '0')}`]);
            }
            if (o.max) rows = rows.slice(0, o.max);
            const cell = t => `<span>${Y.fmt(Y.mask(t, 'board'), o.plain)}</span>`;
            const title = o.title && b.title ? `<div class="yt-sbt">${Y.fmt(Y.mask(b.title, 'board'), o.plain)}</div>` : '';
            if (!title && !rows.length) return null;
            const k = o.size / 100;
            return `<div class="yt-sb${o.border && o.bg ? ' bd' : ''}${o.shadow ? '' : ' ns'}" style="font-size:${(13.5 * k).toFixed(1)}px;line-height:${o.gap / 100};padding:${(3 * k).toFixed(1)}px ${(6 * k).toFixed(1)}px;background:${rgba(o.color, o.bg / 100)};${o.width ? `min-width:${o.width}px;box-sizing:border-box;` : ''}">${title}${rows.map(r => `<div class="yt-sbl">${r.map(cell).join('') || '&nbsp;'}</div>`).join('')}</div>`;
        }
    });

    // waila
    const faces = new WeakMap();   // skin picture -> the face cut out of it
    function face(e) {
        try {
            const im = e.mesh.meshes.head.material.map.image; if (!im || !im.width) return '';
            if (faces.has(im)) return faces.get(im);
            const k = im.width / 64, cv = document.createElement('canvas'); cv.width = cv.height = 8;
            const c = cv.getContext('2d'); c.imageSmoothingEnabled = false;
            for (const x of [8, 40]) c.drawImage(im, x * k, 8 * k, 8 * k, 8 * k, 0, 0, 8, 8);
            const url = cv.toDataURL(); faces.set(im, url);
            return url;
        } catch (err) { return ''; }
    }
    function target() {
        const g = G(), w = g.world, hit = g.controller && g.controller.objectMouseOver;
        if (!hit || g.info.spectating) return null;
        if (hit.block) {
            const it = w.getBlockState(hit.block).getBlock().getItem(w, hit.block); if (!it) return null;
            const st = new Y.items.ItemStack(it);
            return { st, name: st.getDisplayName() };
        }
        const e = hit.entity; if (!e) return null;
        if (typeof e.getEntityItem === 'function') { const st = e.getEntityItem(); return { st, name: st.getDisplayName() + (st.stackSize > 1 ? ' (x' + st.stackSize + ')' : '') }; }
        const tag = typeof e.getCustomNameTag === 'function' && e.getCustomNameTag();
        const name = e.profile && typeof e.getDisplayName === 'function' ? e.getDisplayName() : tag || e.getName();
        let hp = -1; try { hp = Math.max(0, Math.min(1, e.getHealth() / (e.getMaxHealth() || 1))); } catch (err) { /* boats and the like */ }
        return { name, hp, pic: e.profile ? face(e) : '' };
    }
    const wa = Y.define({
        id: 'waila', name: 'WAILA', item: 'spider_eye', cat: 'hud', defaultOn: false, desc: 'Move, resize or hide the box at the top that says what you look at.',
        options: [
            { id: 'show', label: 'Show the box', type: 'bool', def: true },
            { id: 'size', label: 'Size', type: 'range', min: 40, max: 250, step: 5, def: 100, fmt: v => v + '%' },
            { id: 'icon', label: 'Picture', type: 'bool', def: true },
            { id: 'hp', label: 'Health bar', type: 'bool', def: true },
            { id: 'blocks', label: 'For blocks', type: 'bool', def: true },
            { id: 'mobs', label: 'For players, mobs and items', type: 'bool', def: true },
            { id: 'bg', label: 'Background', type: 'range', min: 0, max: 100, step: 5, def: 55, fmt: v => v ? v + '%' : 'None' }],
        // Miniblox has its own switch for its box, so use that and put it back later
        enable() { Y.settingsReady().then(s => { if (!s || !s.hoverTooltip || !this._on) return; if (Y.data('wailaWas') == null) Y.data('wailaWas', !!s.hoverTooltip.value); s.hoverTooltip.value = false; Y.items.load(); }); },
        disable() { const s = Y.settings(), was = Y.data('wailaWas'); if (s && s.hoverTooltip && was != null) { s.hoverTooltip.value = was; Y.data('wailaWas', null); } },
        extraRows(into, ui) { into.appendChild(ui.buttonsRow('Position', '', [{ label: 'Move it', kind: 'go', onClick: () => { Y.menu.close(); Y.hud.edit(true); } }])); }
    });
    // 1.7.0 could lose Miniblox's settings halfway and leave its box switched off
    Y.settingsReady().then(s => { const was = Y.data('wailaWas'); if (s && s.hoverTooltip && wa && !wa._on && was != null) { s.hoverTooltip.value = was; Y.data('wailaWas', null); } });
    if (wa) Y.hud.add({
        id: 'waila', mod: 'waila', label: 'WAILA', anchor: 'tc', order: 5, bg: false, every: 80,
        render(editing) {
            const o = wa.o; if (!o.show) return null;
            const t = target() || (editing ? { name: 'Grass Block' } : null);
            if (!t || (!editing && !(t.hp === undefined && !(t.st && G().controller.objectMouseOver.entity) ? o.blocks : o.mobs))) return null;
            const px = Math.round(13 * o.size / 100 * 10) / 10, big = Math.round(px * 2.2);
            const pic = !o.icon ? '' : t.st ? Y.items.html(t.st, big) : t.pic ? `<img src="${t.pic}" alt="">` : '';
            const bar = o.hp && t.hp >= 0 ? `<i><b style="width:${Math.round(t.hp * 100)}%"></b></i>` : '';
            return `<div class="yt-wa${o.bg ? '' : ' bare'}" style="font-size:${px}px;background:rgba(14,16,20,${o.bg / 100})">${pic}<div>${Y.fmt(Y.mask(t.name, 'tags'))}${bar}</div></div>`;
        }
    });
})();
