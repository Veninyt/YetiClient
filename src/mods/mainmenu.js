/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// A new main menu. Miniblox's own menu stays loaded but hidden, and everything you click here clicks the real button
// there, so nothing about playing, friends or your account works differently. The right side is still Miniblox's own.
(function () {
    'use strict';
    const Y = window.__YETI__;
    if (!Y || Y.__mainmenu) return;
    Y.__mainmenu = true;
    const { esc, h } = Y;
    const html = document.documentElement;
    const text = e => (e ? e.textContent : '').replace(/\s+/g, ' ').trim();
    const RIGHT = 312;

    const CSS = `
/* YetiClient, (c) 2026 Venin. All rights reserved. */
html.ytm .mb-snowflake,html.ytm canvas.titleBg,html.ytm .titleScrim{display:none!important}
html.ytm:not(.ytm-pic) img.titleBg{display:none!important}
html.ytm img.titleBg{transform:none!important}
html.ytm .titleDash{display:block!important;background:#0f1217!important}
html.ytm.ytm-pic .titleDash{background:rgba(13,16,21,.84)!important}
html.ytm .titleDash>:nth-child(1),html.ytm .titleDash>:nth-child(2){display:none!important}
html.ytm .titleDash>:nth-child(3){display:flex!important;flex-direction:column!important;position:fixed!important;top:0;right:0;bottom:0;width:${Math.round(RIGHT / 0.84)}px!important;zoom:.84;max-width:none!important;height:auto!important;box-sizing:border-box;margin:0!important;padding:21px 21px 21px 0!important;gap:12px!important;overflow:hidden auto!important;scrollbar-width:none}
html.ytm .titleDash>:nth-child(3) *{backdrop-filter:none!important;-webkit-backdrop-filter:none!important;text-shadow:none!important;letter-spacing:0!important;font-family:'Segoe UI',system-ui,-apple-system,Roboto,Arial,sans-serif!important}
html.ytm .ytm-card{background:#171b22!important;border:1px solid #262c37!important;border-radius:6px!important;box-shadow:none!important;clip-path:none!important;width:100%!important;max-width:none!important;min-width:0!important;box-sizing:border-box!important}
html.ytm .ytm-hide{display:none!important}
html.ytm.ytm-dlg .chakra-dialog__backdrop{backdrop-filter:none!important;-webkit-backdrop-filter:none!important;background:rgba(7,9,12,.74)!important}
html.ytm.ytm-dlg .chakra-dialog__content{backdrop-filter:none!important;-webkit-backdrop-filter:none!important;background:#151920!important;border:1px solid #2b323f!important;border-radius:8px!important}
html.ytm.ytm-dlg .yt-back .yt-dlg{backdrop-filter:none!important;-webkit-backdrop-filter:none!important;background:#151920!important;border:1px solid #2b323f!important;border-radius:8px!important}
.ytm-root{position:fixed;left:0;top:0;bottom:0;right:${RIGHT}px;z-index:3;display:flex;color:#e7ebf2;font:14px/1.35 'Segoe UI',system-ui,-apple-system,Roboto,Arial,sans-serif;letter-spacing:0;text-shadow:none;user-select:none}
.ytm-root *{box-sizing:border-box}
.ytm-root button,.ytm-root input{font:inherit;color:inherit;letter-spacing:0;margin:0}
.ytm-nav{width:196px;flex:none;display:flex;flex-direction:column;gap:2px;padding:18px 10px 12px 14px;border-right:1px solid #20262f;overflow:hidden auto;scrollbar-width:none}
.ytm-logo{display:flex;align-items:center;gap:10px;height:38px;margin:0 0 14px 8px;font:21px 'Miniblox-Regular',sans-serif;letter-spacing:.5px;flex:none}
.ytm-nav button{all:unset;display:flex;align-items:center;gap:12px;height:36px;padding:0 10px;border-radius:5px;cursor:pointer;color:#a3adbd;font-size:14px;flex:none;box-sizing:border-box}
.ytm-nav button:hover{background:#1a1f28;color:#fff}
.ytm-nav button.on{background:#1f2631;color:#fff}
.ytm-nav button.on svg{color:#8fc7ff}
.ytm-nav button svg{width:16px;height:16px}
.ytm-nav button em{margin-left:auto;min-width:18px;height:18px;padding:0 5px;border-radius:9px;background:#d9534f;color:#fff;font:600 11px/18px 'Segoe UI',sans-serif;text-align:center}
.ytm-nav hr{border:0;border-top:1px solid #20262f;margin:9px 8px;width:auto;flex:none}
.ytm-nav .sp{flex:1;min-height:8px}
.ytm-main{flex:1;min-width:0;display:flex;flex-direction:column}
.ytm-top{display:flex;align-items:center;gap:10px;padding:18px 22px 0;flex:none}
.ytm-find{flex:1;max-width:460px;height:38px;display:flex;align-items:center;gap:10px;padding:0 12px;background:#171b22;border:1px solid #262c37;border-radius:6px;color:#8a94a5}
.ytm-find:focus-within{border-color:#5d93c4}
.ytm-find input{all:unset;flex:1;min-width:0;height:100%;color:#fff;cursor:text}
.ytm-find input::placeholder{color:#77818f}
.ytm-root .ytm-btn{all:unset;box-sizing:border-box;height:38px;padding:0 14px;display:inline-flex;align-items:center;gap:8px;background:#1c212a;border:1px solid #2a313d;border-radius:6px;cursor:pointer;white-space:nowrap;color:#dfe4ec}
.ytm-root .ytm-btn:hover{background:#252c38;color:#fff}
.ytm-btn small{color:#8a94a5;font-size:12.5px}
.ytm-ev{display:flex;min-width:0}
.ytm-ev .ytm-btn{min-width:0;max-width:100%}
.ytm-ev small{overflow:hidden;text-overflow:ellipsis}
.ytm-btn .dot{flex:none;width:7px;height:7px;border-radius:50%;background:#f0c24a}
.ytm-tabs{display:flex;flex-wrap:wrap;gap:0 2px;padding:14px 22px 0;border-bottom:1px solid #20262f;flex:none}
.ytm-tabs button{all:unset;padding:8px 12px 10px;cursor:pointer;color:#98a2b2;border-bottom:2px solid transparent;margin-bottom:-1px;white-space:nowrap}
.ytm-tabs button:hover{color:#fff}
.ytm-tabs button.on{color:#fff;border-color:#8fc7ff}
.ytm-body{flex:1;min-height:0;overflow:hidden auto;padding:18px 22px 14px;scrollbar-width:thin;scrollbar-color:#323a47 transparent}
.ytm-head{display:flex;align-items:baseline;gap:12px;margin:0 0 10px}
.ytm-head b{font-size:16px;font-weight:600}
.ytm-head button{all:unset;cursor:pointer;color:#8fc7ff;font-size:13px}
.ytm-head button:hover{text-decoration:underline}
.ytm-head .sp{flex:1}
.ytm-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(178px,1fr));gap:14px 12px;margin:0 0 26px}
.ytm-tile{cursor:pointer;min-width:0}
.ytm-tile .im{position:relative;aspect-ratio:16/9;border-radius:6px;overflow:hidden;background:#1c222c;display:flex;align-items:center;justify-content:center;color:#3b4554}
.ytm-tile img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;display:block}
.ytm-tile:hover .im{outline:2px solid #8fc7ff;outline-offset:-2px}
.ytm-tile .im>span{position:absolute;left:6px;top:6px;padding:1px 6px;border-radius:3px;background:#0f1217d9;font-size:11.5px;color:#ffd77a}
.ytm-tile .im>button{all:unset;position:absolute;right:7px;bottom:7px;height:28px;padding:0 12px;border-radius:4px;background:#2f7d4f;color:#fff;font-size:13px;font-weight:600;display:none;align-items:center}
.ytm-tile:hover .im>button{display:flex}
.ytm-tile .im>button:hover{background:#38945e}
.ytm-tile p{display:flex;align-items:center;gap:8px;margin:7px 1px 0;line-height:1.3}
.ytm-tile p b{flex:1;min-width:0;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ytm-tile p i{font-style:normal;font-size:12.5px;color:#8a94a5;display:flex;align-items:center;gap:4px;flex:none}
.ytm-tile p i svg{width:12px;height:12px}
.ytm-recent{display:grid;grid-template-columns:repeat(auto-fill,minmax(196px,1fr));gap:8px;margin:0 0 26px}
.ytm-recent>div{display:flex;align-items:center;gap:11px;height:54px;padding:0 12px 0 0;background:#171b22;border:1px solid #242a35;border-radius:6px;overflow:hidden;cursor:pointer}
.ytm-recent>div:hover{background:#1e242e;border-color:#38424f}
.ytm-recent .im{position:relative;width:76px;height:100%;flex:none;background:#1c222c;display:flex;align-items:center;justify-content:center;color:#3b4554}
.ytm-recent img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover}
.ytm-recent b{font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.ytm-none{padding:44px 0;text-align:center;color:#8a94a5}
.ytm-none button{margin-top:14px}
.ytm-legal{display:flex;flex-wrap:wrap;gap:4px 14px;padding-top:4px}
.ytm-legal button{all:unset;cursor:pointer;font-size:12px;color:#6f7988}
.ytm-legal button:hover{color:#c3cad6}`;

    const mod = Y.define({
        id: 'mainmenu', name: 'New Main Menu', icon: 'home', cat: 'visual', defaultOn: true,
        desc: 'A cleaner and lighter main menu with search and tabs.',
        options: [
            { id: 'pic', label: 'Show the menu background', type: 'bool', def: true },
            { id: 'windows', label: 'Restyle the other windows too', desc: 'Settings, Shop, Social and so on.', type: 'bool', def: true },
            { id: 'quick', label: 'Play button on games', desc: 'Skips the info window.', type: 'bool', def: true }
        ],
        enable() { queueMicrotask(sync); }, disable() { queueMicrotask(sync); }, onOption() { sig = ''; sync(); }
    });

    // Miniblox only moves its title picture and logo when the system allows animations. Say no while this menu is on,
    // so their drawing loops never start.
    const realMedia = window.matchMedia;
    if (typeof realMedia === 'function') window.matchMedia = function (q) {
        const m = realMedia.call(window, q);
        if (!mod._on || Y.inWorld() || !/prefers-reduced-motion:\s*reduce/.test(String(q))) return m;
        return { matches: true, media: m.media, onchange: null, addListener() {}, removeListener() {}, addEventListener() {}, removeEventListener() {}, dispatchEvent: () => false };
    };

    // Miniblox downloads the picture of every planet at once, about 50 of them. Ours load when you scroll to them, so stop
    // the ones it is still waiting for, and give them back when the old menu returns.
    const held = new Map();
    function holdPictures(d) {
        for (const im of d.querySelectorAll('.titleTile img')) {
            const src = im.getAttribute('src');
            if (src && !im.complete && im.style.display === 'none') { held.set(im, src); im.removeAttribute('src'); }
        }
    }
    function givePictures() {
        for (const [im, src] of held) if (im.isConnected) im.setAttribute('src', src);
        held.clear();
    }

    // reading Miniblox's menu
    const dash = () => { const d = document.querySelector('.titleDash'); return d && d.children.length >= 3 ? d : null; };
    const SHORT = { 'Top Games': 'Games', 'Top Custom Games': 'Custom games', 'New Games': 'New' };
    // the picture a planet's owner picked, even when Miniblox gave up on loading it
    function art(t) {
        let f = t[Object.keys(t).find(k => k.startsWith('__reactFiber$'))];
        for (let i = 0; f && i < 5; i++, f = f.return) for (const v of Object.values(f.memoizedProps || {})) if (v && typeof v === 'object' && typeof v.splashArtUrl === 'string') return v.splashArtUrl;
        return '';
    }
    const rating = place => { const s = place && Y.hub.stars(place); return s ? s[0].toFixed(1) : ''; };
    function readTile(t) {
        const img = t.querySelector('img'), label = t.querySelector('.titleTileLabel');
        // Miniblox's own games can have a description under the title
        const title = t.tagName === 'A' && label && [...label.querySelectorAll('*')].find(e => !e.children.length && text(e)), name = text(title || label) || text(t.querySelector('p')) || text(t);
        const n = [...t.querySelectorAll('p')].filter(p => (!label || !label.contains(p)) && /^\d[\d.,]*\s*[kmb]?$/i.test(text(p))).pop();   // the player count, big tiles have a description instead
        const badge = [...t.querySelectorAll('div,span')].find(e => !e.children.length && text(e) && !(label && label.contains(e)) && e.tagName !== 'P');
        const ico = n && n.parentElement && n.parentElement.querySelector('svg');
        const back = (/url\(["']?(.*?)["']?\)/.exec(getComputedStyle(t).backgroundImage) || [])[1] || '';
        const place = Y.hub ? Y.hub.placeOf(t) : '';
        const pic = art(t) || (img && (held.get(img) || img.getAttribute('src'))) || back;
        return { el: t, name, img: pic, back: back === pic ? '' : back, count: text(n), ico: ico ? ico.outerHTML : '', badge: text(badge), place, stars: rating(place), game: t.tagName === 'A' ? t.getAttribute('href') : '' };
    }
    function read() {
        const d = dash(); if (!d) return null;
        const [left, mid, right] = d.children, out = { nav: [], secs: [], legal: [], event: null, right };
        for (const b of left.querySelectorAll('button,a,[role=button]')) {
            if (b.closest('[data-yeti-nav],[data-mbr]') || b.parentElement.closest('button,a,[role=button]')) continue;
            const m = /^(.*?)\s*(\d+\+?)?$/.exec(text(b)); if (m && m[1]) out.nav.push({ el: b, name: m[1], n: m[2] || '' });
        }
        const at = new Map();
        for (const t of mid.querySelectorAll('.titleTile')) {
            let e = t.parentElement, head = null;
            for (; e && e !== mid && !head; e = head ? e : e.parentElement) head = [...e.querySelectorAll('p,h1,h2,h3')].find(x => !x.closest('.titleTile') && !x.closest('[role=button],button'));
            if (!head) continue;
            const key = text(head);
            if (!at.has(key)) {
                const s = { name: SHORT[key] || key, tiles: [], more: [] }; at.set(key, s); out.secs.push(s);
                let box = head; while (box && !box.contains(t)) box = box.parentElement;
                for (const b of box ? box.querySelectorAll('button,a') : []) if (!b.closest('.titleTile') && text(b)) s.more.push({ el: b, name: text(b) });
            }
            at.get(key).tiles.push(readTile(t));
        }
        for (const b of mid.querySelectorAll('a,button')) if (!b.closest('.titleTile') && /^(Privacy|Terms|Partner Sites|Cookies|Privacy Settings|Game Rules|How to Play|Scripting)$/i.test(text(b))) out.legal.push({ el: b, name: text(b) });
        const ev = [...mid.querySelectorAll('[role=button]')].find(e => !e.closest('.titleTile') && e.querySelectorAll('p').length >= 2);
        if (ev) { const p = [...ev.querySelectorAll('p')].map(text); out.event = { el: ev, name: p[0], time: p[1], ready: p.slice(2, 6).some(x => /ready|claim|open now/i.test(x)) }; }
        return out;
    }

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    // drawing ours
    const ICONS = { Settings: 'gear', Social: 'users', Messages: 'chat', Planets: 'planet', Achievements: 'cup', Shop: 'cart', Rankings: 'medal', Unblocked: 'globe', Discord: 'headset', News: 'news' };
    const ORDER = ['Planets', 'Social', 'Messages', 'Achievements', 'Rankings', 'Shop'];
    let root = null, data = null, sig = '', tab = 'home', find = '', shownAt = 0, bad = false;
    const RATED = 'Rated', hasRated = () => !!(Y.hub && Y.hub.ratings());
    const press = el => { if (el && el.isConnected) el.click(); };
    // a tile can be replaced by Miniblox at any time, so look it up again when it's clicked
    function open(t) {
        if (!t.el) { Y.hub.join(t.place); return; }
        if (t.el.isConnected) { t.el.click(); return; }
        const now = read(), hit = now && now.secs.flatMap(s => s.tiles).find(x => x.name === t.name);
        if (hit) hit.el.click();
    }
    function quick(t) {
        open(t);
        const until = Date.now() + 5000;
        (function look() {
            const box = document.querySelector('.chakra-dialog__content');   // a button, or a row in games with a list of worlds
            const b = box && ([...box.querySelectorAll('button')].find(x => /^(quick play|play|play now)$/i.test(text(x)) && !x.disabled) || [...box.querySelectorAll('p,span')].find(x => /^jump into the best/i.test(text(x))));
            if (b) b.click(); else if (Date.now() < until && !Y.inWorld()) setTimeout(look, 80);
        })();
    }
    const blank = game => Y.icon(game ? 'box' : 'planet', 'currentColor', 30);
    function picture(box, t) {
        box.innerHTML = blank(t.game);
        if (!t.img) return;
        const im = new Image(); im.alt = ''; im.loading = 'lazy'; im.decoding = 'async';
        im.onerror = () => { if (t.back && im.src !== t.back) im.src = t.back; else im.remove(); };
        im.src = t.img; box.appendChild(im);
    }
    function tile(t) {
        const e = h(`<div class="ytm-tile" title="${esc(t.name)}"><div class="im"></div><p><b>${esc(t.name)}</b>${t.stars ? `<i class="st">${Y.hub.star(true, 11)}${t.stars}${t.votes ? ` (${t.votes})` : ''}</i>` : ''}${t.count ? `<i>${t.ico}${esc(t.count)}</i>` : ''}</p></div>`), im = e.firstChild;
        picture(im, t);
        if (t.badge) im.appendChild(h(`<span>${esc(t.badge)}</span>`));
        if (t.game && mod.o.quick) { const b = h('<button type="button">Play</button>'); b.onclick = ev => { ev.stopPropagation(); quick(t); }; im.appendChild(b); }
        e.onclick = () => open(t);
        return e;
    }
    function section(s, max) {
        const box = h('<div></div>'), head = h(`<div class="ytm-head"><b>${esc(s.name)}</b><span class="sp"></span></div>`);
        for (const m of s.more) { const b = h(`<button type="button">${esc(tidy(m.name))}</button>`); b.onclick = () => press(m.el); head.appendChild(b); }
        if (max && s.tiles.length > max) { const b = h('<button type="button">See more</button>'); b.onclick = () => go(s.name); head.appendChild(b); }
        const grid = h('<div class="ytm-grid"></div>');
        for (const t of s.tiles.slice(0, max || 99)) grid.appendChild(tile(t));
        box.append(head, grid);
        return box;
    }
    // Everything other players rated, best first. What isn't on this page can still be a planet Miniblox can take you to
    function rated() {
        const at = new Map(); for (const s of data.secs) for (const t of s.tiles) if (t.place && !(at.has(t.place) && (at.get(t.place).game || !t.game))) at.set(t.place, t);
        return Y.hub.best().filter(r => at.has(r.place) || r.can).map(r => ({
            ...(at.get(r.place) || { name: r.name, img: r.pic, back: '', count: r.live ? String(r.live.playerCount) : '', ico: r.live ? Y.icon('users', 'currentColor', 12) : '', badge: '', game: '' }),
            place: r.place, stars: r.stars.toFixed(1), votes: r.votes }));
    }
    function ratedBody(el) {
        const list = rated();
        if (list.length) { el.appendChild(section({ name: 'Rated by YetiClient players', tiles: list, more: [] })); return; }
        const [say, label, fn] = Y.hub.starsNote(), none = h(`<div class="ytm-none">${esc(say)}${label ? `<br><button type="button" class="ytm-btn">${esc(label)}</button>` : ''}</div>`);
        if (label) none.querySelector('button').onclick = fn;
        el.appendChild(none);
    }
    const tidy = s => { s = s.replace(/[→»]/g, '').trim(); return s === s.toUpperCase() ? s[0] + s.slice(1).toLowerCase() : s; };
    function body() {
        const el = root.querySelector('.ytm-body'); el.innerHTML = '';
        const q = find.trim().toLowerCase(), secs = data.secs, recent = secs.find(s => /^jump back/i.test(s.name)), rest = secs.filter(s => s !== recent);
        if (q) {
            const seen = new Set(), hits = secs.flatMap(s => s.tiles).filter(t => t.name.toLowerCase().includes(q) && !seen.has(t.name) && seen.add(t.name)).sort((a, b) => !!b.game - !!a.game);
            if (hits.length) el.appendChild(section({ name: 'Results', tiles: hits, more: [] }));
            else {
                const none = h(`<div class="ytm-none">Nothing called "${esc(find.trim())}" here<br><button type="button" class="ytm-btn">Search every planet</button></div>`);
                const all = data.nav.find(n => n.name === 'Planets'); none.querySelector('button').onclick = () => { if (all) press(all.el); };
                el.appendChild(none);
            }
        } else if (tab === 'home') {
            if (recent && recent.tiles.length) {
                el.appendChild(h('<div class="ytm-head"><b>Jump back in</b></div>'));
                const row = h('<div class="ytm-recent"></div>');
                for (const t of recent.tiles.slice(0, 8)) { const c = h(`<div title="${esc(t.name)}"><span class="im"></span><b>${esc(t.name)}</b></div>`); picture(c.firstChild, t); c.onclick = () => open(t); row.appendChild(c); }
                el.appendChild(row);
            }
            // Miniblox tries out different pages on new players. In some its own games come after everybody's planets
            const own = rest.filter(s => s.tiles.filter(t => t.game).length > s.tiles.length / 2).slice(0, 3), planets = rest.find(s => !own.includes(s));
            for (const s of own) el.appendChild(section(s));
            if (planets) el.appendChild(section(planets, 10));
        } else if (tab === RATED) ratedBody(el);
        else { const s = rest.find(x => x.name === tab); if (s) el.appendChild(section(s)); }
        const legal = h('<div class="ytm-legal"></div>');
        for (const l of data.legal) { const b = h(`<button type="button">${esc(l.name)}</button>`); b.onclick = () => press(l.el); legal.appendChild(b); }
        el.appendChild(legal);
    }
    function go(name) { tab = name; find = ''; const i = root.querySelector('input'); i.value = ''; tabs(); body(); root.querySelector('.ytm-body').scrollTop = 0; }
    function tabs() {
        const el = root.querySelector('.ytm-tabs'); el.innerHTML = '';
        for (const n of ['home', ...data.secs.filter(s => !/^jump back/i.test(s.name)).map(s => s.name), ...(hasRated() ? [RATED] : [])]) {
            const b = h(`<button type="button" class="${n === tab && !find ? 'on' : ''}">${n === 'home' ? 'Home' : esc(n)}</button>`); b.onclick = () => go(n); el.appendChild(b);
        }
    }
    function nav() {
        const el = root.querySelector('.ytm-nav'); el.innerHTML = '';
        el.appendChild(h(`<div class="ytm-logo">${Y.icon('yeti', '#e8f6ff', 24)}<span>Miniblox</span></div>`));
        const add = (name, icon, fn, n, on) => { const b = h(`<button type="button" class="${on ? 'on' : ''}">${Y.icon(icon, 'currentColor', 16)}<span>${esc(name)}</span>${n ? `<em>${esc(n)}</em>` : ''}</button>`); b.onclick = fn; el.appendChild(b); };
        const theirs = n => add(n.name, ICONS[n.name] || 'info', () => press(n.el), n.n), line = () => el.appendChild(h('<hr>'));
        const main = ORDER.map(k => data.nav.find(n => n.name === k)).filter(Boolean), last = data.nav.find(n => n.name === 'Settings');
        add('Play', 'home', () => go('home'), '', true);
        main.forEach(theirs); line();
        const ours = under => { for (const b of Y.nav.items) if (!!b.underNews === under && (!b.show || b.show())) add(b.label, b.icon, () => b.onClick(), b.n); };
        ours(false); line();
        const others = data.nav.filter(n => !main.includes(n) && n !== last), news = others.find(n => n.name === 'News');
        for (const n of others) { theirs(n); if (n === news) ours(true); }
        if (!news) ours(true);
        el.appendChild(h('<div class="sp"></div>'));
        if (last) theirs(last);
        add('Old menu', 'exit', () => { Y.mods.setOn(mod, false); Y.toast('You can turn the new menu back on under Yeti > Mods'); });
    }
    function eventButton() {
        const el = root.querySelector('.ytm-ev'); el.innerHTML = '';
        const e = data.event; if (!e || !e.name) return;
        const b = h(`<button type="button" class="ytm-btn">${e.ready ? '<span class="dot"></span>' : ''}<span>${esc(e.name)}</span><small>${esc(e.time || '')}</small></button>`);
        b.onclick = () => { const now = read(); press(now && now.event ? now.event.el : e.el); };
        el.appendChild(b);
    }
    function build() {
        if (!document.getElementById('ytm-css')) { const st = document.createElement('style'); st.id = 'ytm-css'; st.textContent = CSS; (document.head || html).appendChild(st); }
        root = h(`<div class="ytm-root"><div class="ytm-nav"></div><div class="ytm-main"><div class="ytm-top"><label class="ytm-find">${Y.icon('search', 'currentColor', 15)}<input type="text" placeholder="Search games and planets" spellcheck="false"></label><span style="flex:1"></span><span class="ytm-ev"></span></div><div class="ytm-tabs"></div><div class="ytm-body"></div></div></div>`);
        const i = root.querySelector('input');
        i.addEventListener('input', () => { find = i.value; tabs(); body(); });
        for (const ev of ['keydown', 'keyup', 'keypress']) i.addEventListener(ev, e => {
            e.stopPropagation();
            if (ev !== 'keydown') return;
            if (e.key === 'Escape') go(tab);
            else if (e.key === 'Enter' && find.trim()) { const first = root.querySelector('.ytm-tile'); if (first) first.click(); }
        });
    }
    // the cards on the right have scrambled class names, so they are found by their border
    function rightSide(el) {
        const walk = (e, d) => { for (const c of e.children) { if (c.tagName !== 'BUTTON' && c.offsetWidth > 180 && c.offsetHeight > 40 && !c.classList.contains('ytm-card')) { const s = getComputedStyle(c); if (parseFloat(s.borderTopWidth) >= 0.8 && parseFloat(s.borderLeftWidth) >= 0.8 && s.borderTopStyle === 'solid') { c.classList.add('ytm-card'); continue; } } if (c.classList.contains('ytm-card') || d >= 3) continue; walk(c, d + 1); } };
        walk(el, 0);
        for (const p of el.querySelectorAll('p')) if (/^why create an account/i.test(text(p))) { const card = p.closest('.ytm-card'); if (card) card.classList.add('ytm-hide'); }
    }
    const fits = () => innerWidth >= 960 && innerHeight >= 480 && !(innerWidth < 1100 && matchMedia('(pointer: coarse)').matches);
    function hide() { html.classList.remove('ytm', 'ytm-pic', 'ytm-dlg'); if (root) root.remove(); givePictures(); }
    function sync() {
        const d = mod._on && !bad && fits() && !Y.inWorld() ? dash() : null;
        if (!d) { hide(); shownAt = 0; return; }
        if (!root) build();
        html.classList.add('ytm'); html.classList.toggle('ytm-pic', !!mod.o.pic); html.classList.toggle('ytm-dlg', !!mod.o.windows);
        const next = read();
        if (!shownAt) shownAt = Date.now();
        if (!next || !next.nav.length || !next.secs.length) {
            // Miniblox changed its menu too much, so give the old one back instead of an empty page
            if (Date.now() - shownAt > 9000) { bad = true; hide(); Y.WARN('main menu: could not read the page'); }
            return;
        }
        if (root.parentElement !== d.parentElement) { d.after(root); sig = ''; }
        rightSide(next.right); holdPictures(d);
        let s = JSON.stringify([next.nav.map(n => [n.name, n.n]), Y.nav.items.map(b => b.n), next.secs.map(x => [x.name, x.more.map(m => m.name), x.tiles.map(t => [t.name, t.img, t.count, t.badge, t.stars])]), next.event && [next.event.name, next.event.time, next.event.ready], Y.nav.items.length, hasRated()]);
        data = next;
        if (tab === RATED && hasRated()) s += JSON.stringify([Y.hub.starsNote()[0], rated().map(t => [t.place, t.stars, t.votes, t.count, t.img])]);
        if (s === sig) return;
        sig = s;
        if (tab !== 'home' && !(tab === RATED && hasRated()) && !data.secs.some(x => x.name === tab)) tab = 'home';
        const b = root.querySelector('.ytm-body'), top = b.scrollTop;
        nav(); tabs(); eventButton(); body();
        b.scrollTop = top;
    }
    if (mod._on && fits()) { html.classList.add('ytm'); if (mod.o.pic) html.classList.add('ytm-pic'); }   // so the old menu never flashes up
    build();
    const safe = () => { try { sync(); } catch (e) { bad = true; hide(); Y.WARN('main menu', e); } };
    let queued = false;
    const soon = () => { if (!queued) { queued = true; setTimeout(() => { queued = false; safe(); }, 60); } };
    (function watch() {
        const r = document.getElementById('react');
        if (!r) { setTimeout(watch, 100); return; }
        new MutationObserver(soon).observe(r, { childList: true });
        soon();
    })();
    setInterval(() => { if (!document.hidden) safe(); }, 1634);
    window.addEventListener('resize', soon);
    Y.on('join', soon); Y.on('leave', soon);
    Y.mainMenu = { sync, read, get root() { return root; } };
})();
