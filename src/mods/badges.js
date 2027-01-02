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
    if (!Y || Y.__badges) return;
    Y.__badges = true;
    const { strip } = Y;
    const G = () => Y.game();

    const OWNERS = new Set(['shinyyeti', 'shinyyetiv2']), TESTERS = new Set(['violation']);
    const COLOR = { owner: '#4aa8ff', tester: '#f0453f', user: '#ffffff' };
    const TITLE = { owner: 'Founder of YetiClient', tester: 'YetiClient beta tester', user: 'Uses YetiClient' };
    const base = kind => kind.replace('+', ''), special = kind => !!kind && kind !== 'user';
    const colorOf = kind => COLOR[base(kind)] || (/^#[0-9a-f]{6}$/.test(base(kind)) ? base(kind) : COLOR.user);

    const low = s => String(s || '').trim().toLowerCase();
    const plain = raw => strip(raw).replace(/\s+/g, ' ').trim();
    const lastWord = raw => { const w = plain(raw).split(' '); return w[w.length - 1] || ''; };
    const myName = () => Y.online.myName();

    function kindOf(name) {
        const n = low(name); if (!n) return null;
        const p = Y.online.look(n), me = n === low(myName()), given = p ? p.b : me ? Y.data('myBadge') : '', plus = (p ? p.plus : me && Y.data('myPlus')) ? '+' : '';
        if (OWNERS.has(n)) return 'owner' + plus;
        if (TESTERS.has(n)) return 'tester' + plus;
        if (given && /^[0-9a-f]{6}$/.test(given)) return '#' + given + plus;
        if (plus) return 'user+';
        if (mod.o.users && (Y.online.has(n) || n === low(myName()))) return 'user';
        return null;
    }
    function players() {
        const out = new Map();
        try { const m = G().playerList.playerDataMap; const w = G().world; if (m) for (const [id, d] of m) { const n = d && Y.online.nameOf(d, w.entities.get(+id)); if (n) out.set(+id, n); } } catch (e) {}
        return out;
    }
    const PLUS = '<svg class="yt-bp" viewBox="0 0 7 7" shape-rendering="crispEdges"><path fill="#1b1a22" d="M2 0h3v2h2v3h-2v2h-3v-2h-2v-3h2z"/><path fill="#ffd21f" d="M3 1h1v2h2v1h-2v2h-1v-2h-2v-1h2z"/></svg>';
    function badge(kind, cls) {
        const s = document.createElement('span');
        s.className = 'yt-badge ' + cls;
        s.dataset.kind = kind;
        const plus = kind.endsWith('+');
        s.title = (TITLE[base(kind)] || 'Uses YetiClient') + (plus ? ', has Yeti+' : '');
        s.innerHTML = Y.icon('yeti', colorOf(kind), 12) + (plus ? PLUS : ''); if (plus) s.classList.add('plus');
        return s;
    }
    const CSS = `
/* YetiClient, (c) 2026 Venin. All rights reserved. */
.yt-badge{display:inline-flex;align-items:center;flex:none;pointer-events:none;line-height:0}
.yt-badge svg{width:100%!important;height:auto!important;filter:drop-shadow(1px 1px 0 rgba(0,0,0,.6))}
.yt-badge svg.yt-bp{position:absolute;right:-32%;bottom:-28%;width:64%!important;filter:none}
.yt-badge.tab{position:relative;width:13px;margin-right:5px;align-self:center}
.yt-badge.tag{position:absolute;right:100%;top:50%;transform:translateY(-55%);width:.95em;margin-right:.25em}
.yt-badge.tab.plus{margin-right:8px}
.yt-badge.tag.plus{margin-right:.45em}
`;
    function addCss() { if (document.getElementById('yt-badge-css')) return; const st = document.createElement('style'); st.id = 'yt-badge-css'; st.textContent = CSS; (document.head || document.documentElement).appendChild(st); }

    const rowOk = new WeakMap();
    function isTabRow(grp) {
        if (rowOk.has(grp)) return rowOk.get(grp);
        let ok = false, e = grp;
        for (let i = 0; i < 4 && e && e !== document.body; i++, e = e.parentElement) if (/\d\s*ms\s*$/.test(e.textContent || '')) { ok = true; break; }
        rowOk.set(grp, ok);
        return ok;
    }
    function tabList() {
        const want = new Map();
        let open = false; try { open = !!G().info.displayPlayerTab; } catch (e) {}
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

    let layerEl = null, tagBuf = null;
    (async () => {
        try {
            const ns = await Y.importModule(await Y.indexReady());
            for (const v of Y.exportsOf(ns)) if (v && typeof v === 'object' && v.current instanceof Map && v.next instanceof Map && typeof v.submit === 'function') { tagBuf = v; break; }
        } catch (e) {}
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
        desc: 'Blue is the founder, red a beta tester, white everybody else on YetiClient. A yellow plus is Yeti+.',
        options: [
            { id: 'users', label: 'White badges in the tab list', type: 'bool', def: true },
            { id: 'tagUsers', label: 'White badges on name tags', type: 'bool', def: false }
        ],
        enable() { addCss(); },
        disable() { tabList(); nameTags(); },
        onOption() { tabList(); nameTags(); }
    });
    setInterval(() => { try { tabList(); nameTags(); } catch (e) {} }, 250);
    Y.badges = { owners: OWNERS, kindOf, colorOf, refresh: () => { tabList(); nameTags(); } };
})();
