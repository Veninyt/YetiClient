/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// Yeti badges. Blue for the founder, red for beta testers, white in the tab list for everyone else on YetiClient.
// The server can also hand out a color, for example for being at an event.
// Who is on YetiClient comes from online.js.
(function () {
    'use strict';
    const Y = window.__YETI__;
    if (!Y || Y.__badges) return;
    Y.__badges = true;
    const { strip } = Y;
    const G = () => Y.game();

    const OWNERS = new Set(['shinyyeti', 'shinyyetiv2']), TESTERS = new Set(['violation']);   // lower case
    const COLOR = { owner: '#4aa8ff', tester: '#f0453f', user: '#ffffff' };
    const TITLE = { owner: 'Founder of YetiClient', tester: 'YetiClient beta tester', user: 'Uses YetiClient' };
    const special = kind => !!kind && kind !== 'user';
    const colorOf = kind => COLOR[kind] || (/^#[0-9a-f]{6}$/.test(kind) ? kind : COLOR.user);

    const low = s => String(s || '').trim().toLowerCase();
    const plain = raw => strip(raw).replace(/\s+/g, ' ').trim();
    const lastWord = raw => { const w = plain(raw).split(' '); return w[w.length - 1] || ''; };
    const myName = () => Y.online.myName();

    // who is who
    function kindOf(name) {
        const n = low(name); if (!n) return null;
        if (OWNERS.has(n)) return 'owner';
        if (TESTERS.has(n)) return 'tester';
        const p = Y.online.look(n), given = p ? p.b : n === low(myName()) ? Y.data('myBadge') : '';
        if (given && /^[0-9a-f]{6}$/.test(given)) return '#' + given;
        if (mod.o.users && (Y.online.has(n) || n === low(myName()))) return 'user';
        return null;
    }
    // entity id -> username, from the game's player list
    function players() {
        const out = new Map();
        try { const m = G().playerList.playerDataMap; if (m) for (const [id, d] of m) { const n = d && (d.name || d.username); if (n) out.set(+id, plain(n)); } } catch (e) { /* not in a world */ }
        return out;
    }
    function badge(kind, cls) {
        const s = document.createElement('span');
        s.className = 'yt-badge ' + cls;
        s.dataset.kind = kind;
        s.title = TITLE[kind] || 'Uses YetiClient';
        s.innerHTML = Y.icon('yeti', colorOf(kind), 12);
        return s;
    }
    const CSS = `
/* YetiClient, (c) 2026 Venin. All rights reserved. */
.yt-badge{display:inline-flex;align-items:center;flex:none;pointer-events:none;line-height:0}
.yt-badge svg{width:100%!important;height:auto!important;filter:drop-shadow(1px 1px 0 rgba(0,0,0,.6))}
.yt-badge.tab{width:13px;margin-right:5px;align-self:center}
.yt-badge.tag{position:absolute;right:100%;top:50%;transform:translateY(-55%);width:.95em;margin-right:.25em}
`;
    function addCss() { if (document.getElementById('yt-badge-css')) return; const st = document.createElement('style'); st.id = 'yt-badge-css'; st.textContent = CSS; (document.head || document.documentElement).appendChild(st); }

    // tab list
    // Each row's name is a little stack of spans that all carry the raw name text in a `data` attribute. A row is
    // told apart from chat and the scoreboard by its ping ("102ms") a few levels up.
    const rowOk = new WeakMap();
    function isTabRow(grp) {
        if (rowOk.has(grp)) return rowOk.get(grp);
        let ok = false, e = grp;
        for (let i = 0; i < 4 && e && e !== document.body; i++, e = e.parentElement) if (/\d\s*ms\s*$/.test(e.textContent || '')) { ok = true; break; }
        rowOk.set(grp, ok);
        return ok;
    }
    function tabList() {
        const want = new Map();   // name group -> kind
        let open = false; try { open = !!G().info.displayPlayerTab; } catch (e) { /* menu */ }
        if (open && mod._on) {
            const kinds = new Map();
            for (const n of players().values()) { const k = kindOf(n); if (k) kinds.set(low(n), k); }
            if (kinds.size) for (const sp of document.querySelectorAll('span[data]')) {
                const grp = sp.parentElement;
                if (!grp || want.has(grp) || sp.closest('[data-chat-ui]')) continue;
                const k = kinds.get(low(lastWord(sp.getAttribute('data'))));
                if (k && isTabRow(grp)) want.set(grp, k);
            }
        }
        for (const b of document.querySelectorAll('.yt-badge.tab')) if (want.get(b.parentElement) !== b.dataset.kind) b.remove();
        for (const [grp, k] of want) if (!grp.querySelector(':scope > .yt-badge.tab')) grp.insertBefore(badge(k, 'tab'), grp.firstChild);
    }

    // name tags
    // Miniblox draws name tags as page elements in one fixed layer, one div per entity. The game's tag buffer
    // (entity id -> shown text) says whose tag each one is, even for players with a nickname.
    let layerEl = null, tagBuf = null;
    (async () => {
        try {
            const ns = await Y.importModule(await Y.indexReady());
            for (const v of Y.exportsOf(ns)) if (v && typeof v === 'object' && v.current instanceof Map && v.next instanceof Map && typeof v.submit === 'function') { tagBuf = v; break; }
        } catch (e) { /* falls back to reading the name off the tag */ }
    })();
    function layer() {
        if (layerEl && layerEl.isConnected) return layerEl;
        layerEl = null;
        if (!document.body) return null;
        for (const e of document.body.children) { const s = e.style; if (e.tagName === 'DIV' && s.position === 'fixed' && s.zIndex === '3' && s.pointerEvents === 'none' && s.overflow === 'hidden') { layerEl = e; break; } }
        return layerEl;
    }
    function nameTags() {
        const L = Y.inWorld() ? layer() : null;
        if (!L) return;
        const byText = new Map();
        if (mod._on && tagBuf) { const ps = players(); for (const [id, d] of tagBuf.current) { const n = ps.get(+id); if (n && d && d.text) byText.set(d.text, n); } }
        for (const div of L.children) {
            let k = null;
            if (mod._on) {
                const t = div.querySelector('[data]'), raw = t ? t.getAttribute('data') : '';
                const name = raw ? (byText.get(raw) || lastWord(raw)) : '';
                const kind = name ? kindOf(name) : null;
                k = special(kind) || (kind === 'user' && mod.o.tagUsers) ? kind : null;
            }
            const b = div.querySelector(':scope > .yt-badge.tag');
            if (b && b.dataset.kind !== k) b.remove();
            if (k && (!b || b.dataset.kind !== k)) div.appendChild(badge(k, 'tag'));
        }
    }

    const mod = Y.define({
        id: 'badges', name: 'Yeti Badges', icon: 'yeti', cat: 'visual', defaultOn: true,
        desc: 'Blue is the founder, red a beta tester, white everybody else on YetiClient.',
        options: [
            { id: 'users', label: 'White badges in the tab list', type: 'bool', def: true },
            { id: 'tagUsers', label: 'White badges on name tags', type: 'bool', def: false }
        ],
        enable() { addCss(); },
        disable() { tabList(); nameTags(); },
        onOption() { tabList(); nameTags(); }
    });
    // light work: a few element checks four times a second, only while there is something to badge
    setInterval(() => { try { tabList(); nameTags(); } catch (e) {} }, 250);
    Y.badges = { owners: OWNERS, kindOf, colorOf, refresh: () => { tabList(); nameTags(); } };
})();
