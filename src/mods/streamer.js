/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// Streamer mode. Miniblox has one on F9 that hides name tags and pop-ups, this one lets you pick what to hide.
// Nothing is changed for anyone else and nothing is sent anywhere: names are swapped right before they are drawn.
(function () {
    'use strict';
    const Y = window.__YETI__;
    if (!Y || Y.__stream) return;
    Y.__stream = true;
    const G = () => Y.game();
    const P = () => { const g = G(); return g && g.player; };
    const low = s => String(s).toLowerCase();
    const clean = s => Y.strip(String(s == null ? '' : s)).trim();
    const quote = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

    const NOTE = 'hidden';
    var ready = false;   // it can be switched on while this file is still loading
    const S = Y.define({
        id: 'streamer', name: 'Streamer Mode', icon: 'cam', cat: 'utility', page: 'streamer', defaultOn: false,
        desc: 'Hides names, servers, codes and friends while you record or stream.',
        options: [
            { id: 'me', label: 'Change your name', type: 'bool', def: true },
            { id: 'myName', label: 'Your name on screen', type: 'text', def: 'Me', placeholder: 'Me' },
            { id: 'others', label: 'Other players', type: 'select', def: 'fake', choices: [['fake', 'Made up names'], ['num', 'Player 1, 2, 3'], ['blank', 'Blanked out'], ['off', 'Real names']] },
            { id: 'who', label: 'Who gets a new name', type: 'select', def: 'all', choices: [['all', 'Everyone'], ['friends', 'Friends and party']] },
            { id: 'tags', label: 'Name tags above players', type: 'select', def: 'names', choices: [['names', 'New names'], ['hide', 'Hidden']] },
            { id: 'skins', label: 'Give other players a plain skin', type: 'bool', def: false },
            { id: 'server', label: 'Hide the planet\'s name', type: 'bool', def: true },
            { id: 'serverName', label: 'Show this instead', type: 'text', def: 'Planet', placeholder: 'Planet' },
            { id: 'code', label: 'Hide join codes and invite links', desc: 'In the tab list, menus and the address bar', type: 'bool', def: true },
            { id: 'coords', label: 'Hide your coordinates', type: 'bool', def: true },
            { id: 'friends', label: 'Hide the friends list', type: 'bool', def: true },
            { id: 'dms', label: 'Hide whispers and party chat', type: 'bool', def: true },
            { id: 'account', label: 'Hide your level and coins', desc: 'The box at the top right of the main menu', type: 'bool', def: false },
            { id: 'chat', label: 'Hide what other players write in chat', type: 'bool', def: false },
            { id: 'links', label: 'Hide links, emails and IPs in chat', type: 'bool', def: true },
            { id: 'popups', label: 'Hide pop-ups', desc: 'Invites, friend requests, level ups', type: 'bool', def: false },
            { id: 'song', label: 'Hide the song you are playing', type: 'bool', def: false }
        ],
        keys: { toggle: { label: 'Turn it on or off', def: '', ctx: 'any', down: () => flip() } },
        enable() { if (ready) start(); }, disable() { stop(); },
        onOption() { if (S && S._on) again(); }
    });
    if (!S) return;
    const on = () => S._on;
    const flip = () => { Y.mods.setOn(S, !S._on); Y.toast(S._on ? 'Streamer mode is on' : 'Streamer mode is off'); Y.menu.refresh(); };

    const css = document.createElement('style');
    css.textContent = `
html.yt-sm-friends .titleDash>:last-child>:last-child>*>:nth-child(2),html.yt-sm-friends .titleDash>:last-child>:last-child>*>:first-child p+p,html.yt-sm [data-yt-friends]{visibility:hidden!important}
.yt-sm-note{display:none;position:absolute;inset:0;flex-direction:column;align-items:center;justify-content:center;gap:12px;font-size:15px;background:rgba(17,19,28,.97);border:2px solid rgba(255,255,255,.2)}
html.yt-sm [data-yt-friends]>.yt-sm-note{display:flex;visibility:visible}
.yt-sm-note button{padding:6px 14px;background:rgba(255,255,255,.12);border:2px solid rgba(255,255,255,.3);cursor:pointer}
html.yt-sm-account .titleDash>:last-child>:first-child>:first-child{visibility:hidden!important}
html.yt-sm-popups [data-scope="toast"][data-part="group"]{visibility:hidden!important}
html.yt-sm-coords .bm-coords{visibility:hidden!important}
html.yt-sm-skins img.yt-sm-head{visibility:hidden!important}
.yt-sm-dots{-webkit-text-security:disc!important}
.yt-sm-p{display:flex;align-items:center;gap:10px}
.yt-sm-p .real{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis}
.yt-sm-p .real.no{opacity:.45}
.yt-sm-p i{font-style:normal;opacity:.5;font-size:11px;margin-left:6px}
`;
    (document.head || document.documentElement).appendChild(css);

    // who is who
    // name (lowercase) -> {name, kind}. A friend who is also in your game counts as a friend.
    const RANK = { other: 0, friend: 1, me: 2 };
    const known = new Map(), codes = new Set(), places = new Set();
    const picked = () => Y.data('streamNames') || {};   // names you typed yourself: real (lowercase) -> fake
    let dirty = true;
    function learn(name, kind) {
        name = clean(name);
        if (name.length < 3 || name.length > 40) return;
        const k = low(name), was = known.get(k);
        if (was && RANK[was.kind] >= RANK[kind || 'other']) return;
        known.set(k, { name, kind: kind || 'other' }); dirty = true;
    }
    function addCode(c) { c = clean(c); if (/^[A-Za-z0-9-]{4,40}$/.test(c) && !codes.has(c)) { codes.add(c); dirty = true; } }
    function addPlace(n) {
        n = clean(n); if (!n) return;
        const bare = n.replace(/[^\p{L}\p{N}\s()'!&-]/gu, '').trim();
        for (const v of [n, bare, bare.replace(/\s*\([^)]*\)\s*$/, '')]) if (v.length > 3 && !places.has(v)) { places.add(v); dirty = true; }
    }
    function look() {
        const g = G(); if (!g) return;
        const p = g.player, pr = p && p.profile;
        if (p) { learn(p.name, 'me'); if (pr) { learn(pr.username, 'me'); learn(pr.prevUsername, 'me'); if (pr.email) codes.has(pr.email) || (codes.add(pr.email), dirty = true); if (pr.uuid) addCode(pr.uuid); } }
        try { for (const d of g.playerList.playerDataMap.values()) learn(d && (d.name || d.username)); } catch (e) { /* not in a game */ }
        try { for (const e of g.world.players.values()) if (e !== p) learn((e.profile && e.profile.username) || e.name); } catch (e) { /* not in a game */ }
        const pt = g.party;
        if (pt) {
            for (const list of [pt.members, pt.inviteMembers]) try { for (const m of list || []) learn(m && (m.username || m.name), 'friend'); } catch (e) { /* no party */ }
            for (const one of [pt.friendRequest, pt.gameInvite, pt.pendingInvite]) if (one) walk(one, 'friend', 0);
            addCode(pt.code); addCode(pt.inviteCode);
        }
        try { for (const c of g.whispers.conversations.values()) learn(c && (c.username || c.name), 'friend'); } catch (e) { /* none yet */ }
        const si = g.serverInfo;
        if (si && Y.inWorld()) { addPlace(si.serverName); addCode(si.inviteCode); }
    }
    // friends only exist in what the server answers, so the names are read from those answers
    function walk(v, kind, deep) {
        if (!v || typeof v !== 'object' || deep > 5) return;
        if (Array.isArray(v)) { for (let i = 0; i < v.length && i < 500; i++) walk(v[i], kind, deep + 1); return; }
        if (typeof v.username === 'string') learn(v.username, kind);
        for (const k in v) if (v[k] && typeof v[k] === 'object') walk(v[k], kind, deep + 1);
    }
    (async () => {
        await Y.settingsReady();
        const c = await Y.part(v => typeof v === 'function' && Object.prototype.hasOwnProperty.call(v, 'userRequest'));
        if (!c || c.__ytNames) return;
        const orig = c.userRequest; c.__ytNames = true;
        c.userRequest = function (path) {
            const r = orig.apply(this, arguments);
            if (r && r.then && /^\/(friends|party)\//.test(path)) r.then(v => { walk(v, /search|recent|block/.test(path) ? 'other' : 'friend', 0); if (on() && dirty) soon(); }, () => {});
            return r;
        };
    })().catch(e => Y.WARN('streamer names', e));

    // made up names
    const A = 'Sunny Rusty Quiet Lucky Fuzzy Icy Sleepy Speedy Dusty Mossy Salty Cosmic Tiny Turbo Minty Foggy Sneaky Golden Hidden Wavy Crispy Stormy Pixel Neon'.split(' ');
    const B = 'Otter Panda Falcon Turnip Badger Pickle Comet Waffle Beetle Llama Raven Cactus Goblin Noodle Walrus Pebble Lynx Muffin Yak Gecko Acorn Squid Moth Biscuit'.split(' ');
    const given = new Map();
    let count = 0;
    const roll = a => a[Math.floor(Math.random() * a.length)];
    function invent() {
        for (let i = 0; i < 50; i++) {
            const a = roll(A), b = roll(B), n = Math.floor(Math.random() * 90) + 10;
            const s = [a + b, a + b + n, low(a) + '_' + low(b), b + n, low(a) + b][Math.floor(Math.random() * 5)];
            if (!known.has(low(s)) && ![...given.values()].some(g => g.fake === s)) return s;
        }
        return 'Player' + Math.floor(Math.random() * 9000 + 1000);
    }
    function fakeFor(k, kind) {
        const own = picked()[k]; if (own) return own;
        if (kind === 'me') return S.o.me ? String(S.o.myName || 'Me') : null;
        if (S.o.others === 'off' || (S.o.who === 'friends' && kind !== 'friend')) return null;
        if (S.o.others === 'blank') return '------';
        let g = given.get(k); if (!g) given.set(k, g = { n: ++count, fake: invent() });
        return S.o.others === 'num' ? 'Player ' + g.n : g.fake;
    }

    // finding them in text
    let RE = null; const swap = new Map(), cache = new Map();
    function build() {
        dirty = false; swap.clear(); cache.clear();
        for (const [k, v] of known) { const f = fakeFor(k, v.kind); if (f != null && low(f) !== k) swap.set(k, { to: f, name: v.name, kind: v.kind }); }
        if (S.o.server) for (const v of places) if (!swap.has(low(v))) swap.set(low(v), { to: String(S.o.serverName || 'Planet'), name: v, kind: 'place' });
        if (S.o.code) for (const v of codes) swap.set(low(v), { to: '******', name: v, kind: 'code' });
        const all = [...swap.values()].map(v => v.name).sort((a, b) => b.length - a.length).map(quote);
        // color codes like \green\ are skipped so a player called Green doesn't break them
        RE = all.length ? new RegExp('(\\\\[a-z_]+\\\\|\\\\#[0-9a-f]{3,8}\\\\)|(?<![A-Za-z0-9_])(' + all.join('|') + ')(?![A-Za-z0-9_])', 'gi') : null;
    }
    const LINK = /(?:https?:\/\/|www\.|discord\.gg\/)[^\s\\]+/gi, MAIL = /[\w.+-]+@[\w-]+\.[a-z]{2,}/gi, IP = /(?<![\d.])\d{1,3}(?:\.\d{1,3}){3}(?::\d+)?(?![\d.])/g;
    const JOIN = /(\/join\/)[A-Za-z0-9]+(?:\?ref=[\w-]+)?/gi, XYZ = /-?\d+(?:\.\d+)?(\s*\/\s*)-?\d+(?:\.\d+)?\s*\/\s*-?\d+(?:\.\d+)?/g;
    // text the game made (names, chat) is swapped freely. In buttons and labels a player called "Play" shouldn't rename Play.
    const sure = (v, hit, whole) => v.kind === 'code' || (hit === v.name && (whole || v.kind !== 'other' || /[^a-z]/.test(v.name) || v.name.length > 6));
    function hits(s, game) {
        const out = []; if (!RE) return out;
        RE.lastIndex = 0;
        for (let m; (m = RE.exec(s));) {
            if (m[1] || !m[2]) continue;
            const v = swap.get(low(m[2]));
            if (v && (game || sure(v, m[2], s.trim() === m[2]))) out.push([m.index, m.index + m[2].length, v.to, v.kind]);
        }
        return out;
    }
    function patterns(s, game) {
        if (S.o.code && s.includes('/join/')) s = s.replace(JOIN, '$1******');
        if (S.o.coords && s.includes('/')) s = s.replace(XYZ, NOTE);
        if (S.o.links && game && s.length > 5) s = s.replace(LINK, '[link]').replace(MAIL, '[email]').replace(IP, '[ip]');
        return s;
    }
    const cut = (s, list) => { let o = '', at = 0; for (const [a, b, to] of list) { o += s.slice(at, a) + to; at = b; } return o + s.slice(at); };
    function maskText(s, game) {
        if (!s || s.length < 3) return s;
        return patterns(cut(s, hits(s, game)), game);
    }
    // for names that end up on a canvas (world map, replays, the scoreboard)
    Y.mask = s => { if (!on() || typeof s !== 'string') return s; if (dirty) build(); return maskText(s, true); };
    Y.learnName = (n, kind) => { learn(n, kind); };

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    // the page's own text
    const was = new WeakMap();   // text node -> what it said and what we wrote
    const SKIP = /^(SCRIPT|STYLE|TEXTAREA|NOSCRIPT)$/;
    const said = n => { const w = was.get(n), v = n.nodeValue; return w && w.now === v ? w.real : v; };
    function write(n, real, now) {
        if (now === real) { was.delete(n); if (n.nodeValue !== real) n.nodeValue = real; return; }
        was.set(n, { real, now }); if (n.nodeValue !== now) n.nodeValue = now;
    }
    // a head next to a name gives the player away too. Its picture usually loads a moment after the text.
    const named = new WeakSet();   // lines with a swapped name in them
    function head(im) {
        if (im.tagName !== 'IMG' || !/^blob:/.test(im.src) || im.closest('#yeti-root')) return;
        for (let el = im.parentElement, i = 0; el && i < 5; i++, el = el.parentElement) {
            for (const s of el.querySelectorAll('span[data]')) if (named.has(s.parentElement)) { if (el.querySelectorAll('img').length === 1) im.classList.add('yt-sm-head'); return; }
        }
    }
    const heads = el => { if (S.o.skins && el.nodeType === 1) { if (el.tagName === 'IMG') head(el); else el.querySelectorAll('img[src^="blob:"]').forEach(head); } };
    function run(box) {   // one line of game text. A name can be split over several colored pieces, so they are read as one
        const nodes = [];
        for (const c of box.children) if (c.tagName === 'SPAN' && c.hasAttribute('data')) for (const t of c.childNodes) if (t.nodeType === 3) nodes.push(t);
        const real = nodes.map(said), all = real.join('');
        const list = all.length < 3 ? [] : hits(all, true);
        if (list.some(h => h[3] === 'other' || h[3] === 'friend')) named.add(box); else named.delete(box);
        let at = 0;
        nodes.forEach((n, i) => {
            const a = at, b = at + real[i].length; at = b;
            let o = '', p = a;
            for (const [x, y, to] of list) {
                if (y <= a || x >= b) continue;
                if (x >= a) o += all.slice(p, x) + to;
                p = Math.min(b, y);
            }
            write(n, real[i], patterns(o + all.slice(p, b), true));
        });
    }
    const done = new Set();
    function one(n) {
        const el = n.parentElement; if (!el || SKIP.test(el.tagName)) return;
        if (el.tagName === 'SPAN' && el.hasAttribute('data')) { const box = el.parentElement; if (box && !done.has(box)) { done.add(box); run(box); } return; }
        const real = said(n);
        if (real.length > 2) write(n, real, maskText(real, false));
    }
    function sweep(el) {
        if (el.nodeType === 3) { if (!mine(el.parentElement)) one(el); return; }
        if (el.nodeType !== 1 || SKIP.test(el.tagName) || mine(el)) return;
        const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
        for (let n; (n = w.nextNode());) if (!n.parentElement.closest('[data-yt-real]')) one(n);
    }
    const mine = el => !!(el && el.closest('[data-yt-real]'));
    const eyes = new MutationObserver(list => {
        done.clear();
        for (const m of list) { if (m.type === 'characterData') sweep(m.target); else if (m.type === 'childList') for (const n of m.addedNodes) sweep(n); }
        if (S.o.skins) for (const m of list) { if (m.type === 'attributes') { m.target.classList.remove('yt-sm-head'); head(m.target); } else for (const n of m.addedNodes) heads(n); }
        done.clear(); eyes.takeRecords();   // those were ours
    });
    function sweepAll() { if (!document.body) return; if (dirty) build(); done.clear(); sweep(document.body); done.clear(); heads(document.body); inputs(); eyes.takeRecords(); }
    let queued = false;
    const soon = () => { if (queued) return; queued = true; setTimeout(() => { queued = false; if (on()) sweepAll(); }, 0); };

    // boxes you can type or copy from
    const holders = new WeakMap();
    function inputs() {
        for (const i of document.querySelectorAll('input,textarea')) {
            if (mine(i)) continue;
            const v = i.value || '', hide = on() && v.length > 2 && maskText(v, false) !== v;
            if (hide !== i.classList.contains('yt-sm-dots')) i.classList.toggle('yt-sm-dots', hide);
            const h = holders.get(i), ph = i.placeholder; if (!ph) continue;
            const real = h && h.now === ph ? h.real : ph, now = on() ? maskText(real, false) : real;
            if (now !== ph) i.placeholder = now;
            if (now !== real) holders.set(i, { real, now }); else holders.delete(i);
        }
    }

    // the address bar has the join code in it
    let realUrl = null;
    const isJoin = u => { try { return /^\/join\//.test(new URL(u, location.origin).pathname); } catch (e) { return false; } };
    for (const k of ['pushState', 'replaceState']) {
        const orig = history[k];
        history[k] = function (st, t, u) {
            if (u != null && on() && S.o.code && isJoin(u)) { realUrl = String(u); u = '/'; }
            else if (u != null) realUrl = null;
            return orig.call(this, st, t, u);
        };
    }
    function address() {
        if (on() && S.o.code) { if (isJoin(location.href)) history.replaceState(history.state, '', location.pathname + location.search); }
        else if (realUrl && location.pathname === '/' && Y.inWorld()) { const u = realUrl; realUrl = null; history.replaceState(history.state, '', u); }
    }

    // name tags
    let tags = null;
    async function hookTags() {
        if (tags) return;
        const ns = await Y.importModule(await Y.indexReady());
        for (const v of Y.exportsOf(ns)) { try { if (v && typeof v === 'object' && v.current instanceof Map && v.next instanceof Map && typeof v.submit === 'function') { tags = v; break; } } catch (e) { /* not this one */ } }
        if (!tags) return;
        const orig = tags.submit;
        tags.submit = function (id, d) {
            if (on() && d && d.text) {
                if (S.o.tags === 'hide') return;
                let t = cache.get(d.text); if (t === undefined) { if (dirty) build(); cache.set(d.text, t = maskText(d.text, true)); }
                d.text = t;
            }
            return orig.call(this, id, d);
        };
    }
    Y.on('settings', () => { hookTags().catch(e => Y.WARN('streamer tags', e)); });

    // skins
    const swapped = new Map();   // material -> the skin it had
    function skins() {
        const g = G(); if (!g || !g.world || !g.world.players) return;
        const want = on() && S.o.skins;
        if (!want) { for (const [m, t] of swapped) m.map = t; swapped.clear(); return; }
        const sm = Y.skins && Y.skins(), plain = sm && sm.skins && (sm.skins.bob || sm.skins.alice), tex = plain && ((plain.atlasMat && plain.atlasMat.map) || plain.atlas);
        if (!tex) return;
        const live = new Set();
        for (const e of g.world.players.values()) {
            const me = e === g.player, v = e.mesh; if (me || !v || !v.meshes || !v.meshes.head) continue;
            if (S.o.who === 'friends') { const k = known.get(low(clean((e.profile && e.profile.username) || e.name))); if (!k || k.kind !== 'friend') continue; }
            const hm = v.meshes.head.material, skin = hm && (swapped.get(hm) || hm.map); if (!skin) continue;
            for (const part of [...Object.values(v.meshes), v.skinnedBody]) {
                const m = part && part.material; if (!m || !m.map) continue;
                if (swapped.has(m)) { live.add(m); if (m.map !== tex) { swapped.set(m, m.map); m.map = tex; } }
                else if (m.map === skin) { swapped.set(m, m.map); m.map = tex; live.add(m); }
            }
        }
        for (const m of swapped.keys()) if (!live.has(m)) swapped.delete(m);
    }

    // chat, whispers and desktop notifications
    // Somebody who left is not in the player list any more, but their name is still in the chat
    const FRONT = '^(?:\\[[^\\]]*\\] ?|\\(\\d+\\) ?)*([A-Za-z0-9_.]{3,24})';
    const SAID = new RegExp(FRONT + ' ?[:>»]');
    const DID = new RegExp(FRONT + ' (?:(?:has )?(?:joined|left)|was|died|fell|burned|drowned|tried|went|walked|hit|blew|suffocated|starved|froze)\\b');
    const NOT_NAMES = /^(?:server|party|whisper|from|you|your|planet|map|team|game|round|match|the|this|that|there|everyone|nobody|someone|red|blue|green|yellow|aqua|pink|gray|white|black|orange|purple)$/i;
    // "Map: Castle" looks just like somebody talking, but only real players come with a sender
    function heard(c) { const m = (c.from ? SAID : DID).exec(Y.fmt(c.text, true).trim()); if (m && !NOT_NAMES.test(m[1])) learn(m[1], 'other'); }
    const PRIVATE = /^(?:\\[^\\]+\\)*(?:Whisper|Party) ?>/i;
    function hookChat() {
        const g = G(); if (!g) return;
        const c = g.chat;
        if (c && !c.__ytStream && typeof c.addChat === 'function') {
            const orig = c.addChat; Object.defineProperty(c, '__ytStream', { value: true });
            try { for (const m of c.log || []) if (m && typeof m.text === 'string') heard(m); } catch (e) { /* nothing said yet */ }
            c.addChat = function (m) { try { if (m && typeof m.text === 'string') heard(m); } catch (e) {} if (on() && S.o.dms && m && typeof m.text === 'string' && PRIVATE.test(m.text)) return; return orig.apply(this, arguments); };
        }
        const w = g.whispers;
        if (w && !w.__ytStream && typeof w.showAlert === 'function') {
            const orig = w.showAlert; Object.defineProperty(w, '__ytStream', { value: true });
            w.showAlert = function () { if (on() && S.o.dms) return; return orig.apply(this, arguments); };
        }
        // Miniblox has a setting for this one. What you had it on is kept, also over a reload.
        const s = Y.settings(), hc = s && s.hideChat, kept = Y.data('chatWas');
        if (!hc) return;
        if (on() && S.o.chat) { if (kept == null) Y.data('chatWas', !!hc.value); if (!hc.value) hc.value = true; }
        else if (kept != null) { hc.value = kept; Y.data('chatWas', null); }
    }
    if (window.Notification) window.Notification = new Proxy(window.Notification, { construct: (T, a) => on() && S.o.dms ? new EventTarget() : new T(...a) });

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    // the Social window has the friends list, messages and requests in it
    const MAIL_TITLE = /^(Messages|Mensajes|Mensagens|Nachrichten|Messaggi|Berichten|Wiadomości|Сообщения|Mesajlar|Pesan|Tin nhắn|メッセージ|메시지|消息|訊息)/;
    function social() {
        if (!on() || !(S.o.friends || S.o.dms)) return;
        for (const d of document.querySelectorAll('[role=dialog]')) {
            if (d.dataset.ytSeen || d.closest('#yeti-root')) continue;
            const f = d[Object.keys(d).find(k => k.startsWith('__reactFiber'))];
            const text = (d.textContent || '').trim(), dms = S.o.dms && MAIL_TITLE.test(text);
            let hit = false;
            if (S.o.friends) for (let q = f, i = 0; q && i < 60 && !hit; q = q.return, i++) {
                const v = q.memoizedProps && q.memoizedProps.value; if (!v || typeof v !== 'object') continue;
                if ('outlet' in v) break;   // from here on it is the whole page
                hit = 'inboundRequests' in v && 'friends' in v;
            }
            if (hit || dms) {
                d.dataset.ytFriends = '';
                const note = Y.h('<div class="yt-sm-note"><p>Hidden in streamer mode</p><button type="button">Show anyway</button></div>');
                note.lastChild.onclick = () => { delete d.dataset.ytFriends; note.remove(); };
                d.appendChild(note);
            }
            d.dataset.ytSeen = '1';
        }
    }

    function flags() {
        const c = document.documentElement.classList; c.toggle('yt-sm', !!on());
        for (const k of ['friends', 'account', 'popups', 'coords', 'skins']) c.toggle('yt-sm-' + k, !!(on() && S.o[k]));
        const h = Y.hud.hidden; h.clear();
        if (on() && S.o.coords) { h.add('coords'); h.add('highest'); }
        if (on() && S.o.song) h.add('music');
        Y.hud.sync();
    }
    function start() { look(); dirty = true; flags(); if (!document.body) { document.addEventListener('DOMContentLoaded', start, { once: true }); return; } sweepAll(); eyes.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['src'] }); address(); hookChat(); }
    function again() { dirty = true; flags(); sweepAll(); address(); hookChat(); skins(); }
    function stop() {
        eyes.disconnect(); flags(); cache.clear();
        if (document.body) { const w = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT); for (let n; (n = w.nextNode());) if (was.has(n)) write(n, said(n), said(n)); inputs(); }
        address(); hookChat(); skins();
    }
    Y.on('tick', () => { hookChat(); if (!on()) return; look(); social(); if (dirty) sweepAll(); else inputs(); address(); skins(); });

    // settings page
    let show = false;
    function people(into, ui, el) {
        look();
        const names = picked(), list = [...known].filter(([, v]) => v.kind !== 'me').sort((a, b) => (RANK[b[1].kind] - RANK[a[1].kind]) || a[1].name.localeCompare(b[1].name)).slice(0, 80);
        for (const k in names) if (!known.has(k)) list.push([k, { name: k, kind: 'other' }]);
        if (!list.length) { into.appendChild(Y.h('<div class="yt-row"><div class="yt-l"><small>Nobody here yet. Join a planet and the players in it show up here.</small></div></div>')); return; }
        for (const [k, v] of list) {
            const r = Y.h(`<div class="yt-row yt-sm-p"><span class="real${show ? '' : ' no'}">${show ? Y.esc(v.name) : 'Name hidden'}${v.kind === 'friend' ? '<i>friend</i>' : ''}</span><input class="yt-in" type="text" maxlength="24" style="width:200px"></div>`);
            const i = r.querySelector('input'); i.value = names[k] || ''; i.placeholder = fakeFor(k, v.kind) || (show ? v.name : 'Real name');
            i.addEventListener('change', () => { const all = Object.assign({}, picked()), t = i.value.trim(); if (t) all[k] = t; else delete all[k]; Y.data('streamNames', all); if (on()) again(); i.placeholder = fakeFor(k, v.kind) || 'Real name'; });
            into.appendChild(r);
        }
    }
    function render(el, ui) {
        const part = (title, ids, keys) => {
            const s = ui.section(title);
            ui.optionRows(Object.create(S, { options: { value: S.options.filter(o => ids.includes(o.id)) }, keys: { value: keys ? S.keys : {} }, extraRows: { value: null } }), s.rows);
            el.appendChild(s); return s;
        };
        const top = ui.section('', 'Only your screen changes. Other players still see your real name.');
        top.rows.appendChild(ui.toggleRow({ label: 'Streamer mode', get: () => S._on, set: v => Y.mods.setOn(S, v) }));
        ui.optionRows(Object.create(S, { options: { value: [] }, extraRows: { value: null } }), top.rows);
        el.appendChild(top);
        part('Names', ['me', 'myName', 'others', 'who', 'tags', 'skins']);
        part('Planet', ['server', 'serverName', 'code', 'coords']);
        part('Friends and messages', ['friends', 'dms', 'popups']);
        part('Screen', ['chat', 'links', 'account', 'song']);
        const ps = ui.section('Pick names yourself', 'Type a name for someone and they keep it. Leave it empty for an automatic one.');
        ps.dataset.ytReal = '';
        ps.rows.appendChild(ui.buttonsRow('Real names', 'Careful, your viewers can read them too', [{ label: show ? 'Hide' : 'Show', onClick: () => { show = !show; Y.menu.refresh(); } }]));
        people(ps.rows, ui, el);
        el.appendChild(ps);
    }
    Y.menu.addPage({ id: 'streamer', label: 'Streamer', icon: 'cam', color: '#e0787f', order: 42, render });
    Y.on('menu', () => { show = false; });
    ready = true;
    if (S._on) start();
    Y.streamer = { S, known, swap, build, maskText, sweepAll, look };
})();
