/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// Sending kits to other YetiClient players. The Yeti server keeps a kit for two weeks, until the other one looks at it
// or throws it away. They're for creative mode, like all kits.
(function () {
    'use strict';
    const Y = window.__YETI__;
    if (!Y || Y.kitShare || !Y.hub || !Y.kits) return;
    const { esc, h } = Y, { post, allowed, locked, repaint, noAnswer } = Y.hub;
    const low = s => String(s || '').trim().toLowerCase();
    const S = { list: [], known: -1, busy: false, wait: 0, to: '', state: '' };
    const blocked = () => Y.data('kitBlock') || [];
    const me = () => ({ n: Y.online.myName(), s: Y.online.state.sid, k: Y.online.myKey() });
    const ready = () => allowed() && Y.online.state.said;

    // Two kits can come in at the same moment, or you press Delete while it's still asking. Then it asks once more
    let again = false; const gone = [];
    async function load(del) {
        if (del) gone.push(...del);
        if (!ready()) return;
        if (S.busy) { again = true; return; }
        S.busy = true; again = false;
        const out = gone.splice(0); let done = false;
        try {
            let r = await post('/kits', Object.assign(me(), out.length ? { del: out } : {}), true);
            done = r.ok;
            // kits from players you don't want any from are thrown away right here
            const no = r.ok ? (r.kits || []).filter(k => !mod.o.get || blocked().includes(low(k.by))).map(k => k.id) : [];
            if (no.length) r = await post('/kits', Object.assign(me(), { del: no }), true);
            if (r.ok) {
                S.list = (r.kits || []).map(k => ({ id: String(k.id), at: +k.at || 0, by: String(k.by || ''), name: String(k.name || 'Kit'), kit: Y.kits.tidy(k.kit) })).filter(k => k.kit && !no.includes(k.id) && !gone.includes(k.id));
                S.known = (r.kits || []).length; S.state = 'ok';
                const seen = Y.data('kitsSeen') || [], fresh = S.list.filter(k => !seen.includes(k.id));
                if (fresh.length) {
                    Y.data('kitsSeen', [...seen, ...fresh.map(k => k.id)].slice(-80));
                    Y.toast(fresh.length === 1 ? `${Y.mask(fresh[0].by)} sent you a kit: ${fresh[0].name}. It's on the Kits page` : `You got ${fresh.length} kits from other players. They're on the Kits page`, 6000);
                }
            } else S.state = r.status === 404 ? 'old' : 'error';
        } catch (e) { S.state = 'error'; }
        if (!done) gone.push(...out);
        S.busy = false; repaint('kits');
        if (again) load();
    }
    Y.on('kit', () => load());
    Y.on('me', m => { const n = +m.kits || 0; if (n !== Math.max(0, S.known) && !(S.known < 0 && !n)) load(); });
    Y.on('leave', () => { S.known = -1; });
    const drop = id => { S.list = S.list.filter(k => k.id !== id); repaint('kits'); return load([id]); };

    async function send(name, kit) {
        const to = S.to.trim();
        if (!/^[A-Za-z0-9_.]{1,32}$/.test(to)) { Y.toast('Pick a player or type their name'); return; }
        if (low(to) === low(Y.online.myName())) { Y.toast('That\'s you'); return; }
        const body = { main: kit.main, armor: kit.armor, off: kit.off || [] };
        if (JSON.stringify(body).length > 7900) { Y.toast('This kit is too big to send. Written books are the usual reason', 5000); return; }
        try {
            const r = await post('/kit', Object.assign(me(), { to, name: name.replace(/_/g, ' ').slice(0, 32), kit: body }));
            if (r.wait) S.wait = Date.now() + r.wait;
            Y.toast(r.ok ? `Sent to ${Y.mask(to)}` : r.error === 'no yeti' ? `${Y.mask(to)} doesn't have YetiClient, or wasn't on lately. Copy it as text instead` : r.error === 'full' ? `${Y.mask(to)} has to look at the other kits first`
                : r.status === 429 ? 'You sent a lot of kits. Wait a bit' : r.status === 404 ? 'The Yeti server can\'t do this yet, try again tomorrow' : r.status === 400 || r.status === 413 ? 'This kit can\'t be sent' : 'That didn\'t work, try again in a minute', 4500);
        } catch (e) { Y.toast(noAnswer(e)); }
    }
    // opens under a kit when you press Share
    function form(name, kit, ui) {
        if (!allowed()) { const d = document.createElement('div'); locked(d, ui, 'Sending kits to other players'); return d; }
        if (!Y.inWorld()) return h('<div class="yt-row"><div class="yt-l"><b>Send it to a player</b><small>Join a world first.</small></div></div>');
        const here = [...Y.online.list.values()].map(p => p.n).filter(n => low(n) !== low(Y.online.myName())).sort((a, b) => a.localeCompare(b)), id = 'ytkit' + Math.random().toString(36).slice(2, 7);
        const r = h(`<div class="yt-row"><div class="yt-l"><b>Send it to a player</b><small>${here.length ? `With YetiClient here: ${esc(here.slice(0, 6).map(n => Y.mask(n)).join(', '))}${here.length > 6 ? ` and ${here.length - 6} more` : ''}` : 'They need YetiClient too. They can be in another world.'}</small></div><input class="yt-in" type="text" maxlength="32" spellcheck="false" list="${id}" placeholder="Name" style="width:180px"><datalist id="${id}">${here.map(n => `<option value="${esc(n)}">`).join('')}</datalist><button class="yt-btn go" type="button">Send</button></div>`);
        const i = r.querySelector('input'), b = r.querySelector('button'); i.value = S.to; i.oninput = () => { S.to = i.value; };
        let busy = false;
        const show = () => { const s = Math.ceil((S.wait - Date.now()) / 1000); b.disabled = busy || s > 0; b.textContent = busy ? 'Sending' : s > 0 ? `Wait ${s} s` : 'Send'; };
        const go = async () => { if (b.disabled) return; busy = true; show(); await send(name, kit); busy = false; show(); };
        b.onclick = go; i.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
        show(); const t = setInterval(() => { if (b.isConnected) show(); else clearInterval(t); }, 500);
        return r;
    }
    // a small picture of the first items
    function items(kit) {
        const box = h('<div style="display:flex;flex-wrap:wrap;gap:3px;padding:0 12px 9px"></div>'), all = [...kit.main, ...kit.armor, ...kit.off].filter(Boolean);
        for (const s of all.slice(0, 18)) { const e = h(`<span title="${esc(s.n.replace(/_/g, ' '))}" style="display:flex;width:26px;height:26px;align-items:center;justify-content:center;background:rgba(255,255,255,.08)">${Y.items.named(s.n, 20)}</span>`); box.append(e); }
        if (all.length > 18) box.append(h(`<span class="yt-dim" style="align-self:center;font-size:12px;padding-left:4px">+${all.length - 18}</span>`));
        return box;
    }
    function list(el, ui) {
        if (!allowed()) return;
        const s = ui.section('Shared kits', 'Kits other YetiClient players sent you. They stay here for two weeks.');
        for (const k of S.list) {
            s.rows.append(ui.buttonsRow(k.name, `From ${Y.mask(k.by)}, ${Y.kits.count(k.kit)} items, ${new Date(k.at).toLocaleDateString()}`, [
                { label: 'Load', kind: 'go', onClick: async () => { try { await Y.kits.use(k.kit); Y.toast('Loaded ' + k.name); } catch (e) { Y.toast('Could not load: ' + e.message); } } },
                { label: 'Keep', onClick: () => { Y.toast('Saved as ' + Y.kits.put(k.name, k.kit)); drop(k.id); } },
                { label: 'Delete', onClick: () => drop(k.id) },
                { label: 'Block', kind: 'bad', onClick: () => { if (!confirm(`Don't get kits from ${Y.mask(k.by)} anymore?`)) return; Y.data('kitBlock', [...new Set([...blocked(), low(k.by)])]); load(); } }
            ]), items(k.kit));
        }
        if (!S.list.length) s.rows.append(h(`<div class="yt-empty">${!Y.inWorld() ? 'Join a world to see them.' : !mod.o.get ? 'You turned this off.' : S.state === 'error' ? 'The Yeti server doesn\'t answer right now.' : 'Nothing yet.'}</div>`));
        s.rows.append(ui.toggleRow({ label: 'Let others send me kits', get: () => mod.o.get, set: v => { Y.mods.setOpt(mod, 'get', v); if (!v) S.list = []; load(); } }));
        if (blocked().length) s.rows.append(ui.listEditor({ label: 'Blocked', desc: 'Kits from these players are thrown away.', get: blocked, set: v => Y.data('kitBlock', v.map(low)), placeholder: 'Name' }));
        el.append(s);
    }
    const mod = Y.define({ id: 'kitshare', name: 'Shared Kits', cat: 'utility', always: true, hiddenInMenu: true, options: [{ id: 'get', label: 'Let others send me kits', type: 'bool', def: true, hidden: true }] });
    Y.kitShare = { S, load, send, form, list };
})();
