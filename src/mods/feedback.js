/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// Reports and suggestions. They go to the Yeti server and only Venin reads them, in the Control Panel.
// After sending one there is a short break before the next, the server keeps to that as well.
(function () {
    'use strict';
    const Y = window.__YETI__;
    if (!Y || Y.feedback || !Y.hub) return;
    const { esc, h } = Y, { post, allowed, locked, repaint, noAnswer, here } = Y.hub;
    const G = () => Y.game();

    // when the next one can go out: { idea: time, report: time }
    const left = kind => Math.max(0, ((Y.data('cool') || {})[kind] || 0) - Date.now());
    const hold = (kind, ms) => Y.data('cool', Object.assign({}, Y.data('cool'), { [kind]: Date.now() + Math.min(86400000, Math.max(0, +ms || 0)) }));
    const time = ms => { const s = Math.ceil(ms / 1000), hr = Math.floor(s / 3600); return hr ? `${hr} h ${Math.ceil(s % 3600 / 60)} min` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
    // a send button that counts down while there's a break
    function sender(ui, label, kind, onClick) {
        const row = ui.buttonsRow('', '', [{ label, kind: 'go', onClick: async () => {
            if (left(kind) || row.busy) return;
            row.busy = true; show(); try { await onClick(); } finally { row.busy = false; show(); }
        } }]), b = row.querySelector('button'), text = b.querySelector('span');
        const show = () => { const ms = left(kind); b.disabled = !!ms || !!row.busy; text.textContent = row.busy ? 'Sending' : ms ? `Next one in ${time(ms)}` : label; };
        show();
        const t = setInterval(() => { if (b.isConnected) show(); else clearInterval(t); }, 1000);
        return row;
    }
    // the same answers for all three
    async function send(path, body, kind, thanks) {
        const n = Y.online.name(); if (!/^[A-Za-z0-9_.]{1,32}$/.test(n)) { Y.toast('Join a world first, so it knows your name'); return null; }
        try {
            const r = await post(path, Object.assign({ n, k: Y.online.myKey() }, body));
            if (r.wait) hold(kind, r.wait);
            if (r.ok) { if (!r.wait) hold(kind, 120000); Y.toast(thanks); return r; }
            Y.toast(r.status === 429 ? 'You sent a lot in a short time. Wait a bit' : r.error === 'banned' ? 'You are banned from the online parts, so this doesn\'t work' : r.error === 'name in use' ? 'Somebody else is using your name right now'
                : r.error === 'sent already' ? 'You already sent that one' : r.status === 404 ? 'The Yeti server can\'t do this yet, try again tomorrow' : 'That didn\'t work, try again later');
        } catch (e) { Y.toast(noAnswer(e)); }
        return null;
    }
    const line = (label, desc, more) => h(`<div class="yt-row"><div class="yt-l"><b>${esc(label)}</b>${desc ? `<small>${esc(desc)}</small>` : ''}</div>${more}</div>`);
    const box = (F, id, max, rows, place) => { const t = h(`<textarea class="yt-in" maxlength="${max}" placeholder="${esc(place || '')}" style="width:360px;height:${rows * 20 + 16}px;padding:7px 9px;white-space:pre-wrap;resize:vertical"></textarea>`); t.value = F[id]; t.oninput = () => { F[id] = t.value; }; return t; };
    const tall = r => { r.style.cssText = 'align-items:flex-start;padding-top:8px;padding-bottom:8px'; return r; };

    // reports
    const WHY = [['voice', 'Rude or hateful in voice chat'], ['fake', 'Pretends to be somebody else'], ['name', 'Offensive name'], ['spam', 'Spams emotes or kits'], ['cheat', 'Cheats with YetiClient'], ['other', 'Something else']];
    const P = { who: '', why: 'voice', note: '' }, B = { mod: '', text: '', info: true };
    let tab = 'player';
    const around = () => { const out = []; try { const me = G().player.id; for (const [id, d] of G().playerList.playerDataMap) { const n = +id !== me && d && Y.strip(d.name || d.username).replace(/\s+/g, ' ').trim(); if (n && /^[A-Za-z0-9_.]{1,32}$/.test(n)) out.push(n); } } catch (e) { /* menu */ } return [...new Set(out)].sort((a, b) => a.localeCompare(b)); };
    function player(el, ui) {
        const s = ui.section('', 'For trouble in the online parts of YetiClient, like voice chat. Cheating or bad chat messages go to Miniblox: press Esc in a world, then Report Player.');
        const list = around();
        if (!Y.inWorld() || !list.length) { s.rows.appendChild(h(`<div class="yt-empty">${Y.inWorld() ? 'Nobody else is here' : 'Join the world the player is in first'}</div>`)); el.appendChild(s); return; }
        if (P.who && !list.includes(P.who)) P.who = '';
        const p = line('Player', '', `<select class="yt-in" style="width:220px"><option value="">Pick one</option>${list.map(n => `<option${n === P.who ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>`); p.querySelector('select').onchange = e => { P.who = e.target.value; };
        const w = line('What happened', '', `<select class="yt-in" style="width:280px">${WHY.map(([id, l]) => `<option value="${id}"${id === P.why ? ' selected' : ''}>${l}</option>`).join('')}</select>`); w.querySelector('select').onchange = e => { P.why = e.target.value; };
        const n = line('More about it', 'If you want. Leave out private things.', '<input class="yt-in" type="text" maxlength="200" style="width:280px">'); n.querySelector('input').value = P.note; n.querySelector('input').oninput = e => { P.note = e.target.value; };
        s.rows.append(p, w, n, sender(ui, 'Send report', 'report', async () => {
            if (!P.who) { Y.toast('Pick a player first'); return; }
            if (!Y.online.state.said) { Y.toast('Not connected to the Yeti server yet, try again in a minute'); return; }
            const at = here();
            if (await send('/report', { s: Y.online.state.sid, who: P.who, why: P.why, note: P.note, where: at ? at.name : '' }, 'report', 'Thanks, Venin will look at it')) { P.note = ''; P.who = ''; repaint('report'); }
        }));
        el.appendChild(s);
    }
    function browser() {
        const u = navigator.userAgent, m = /(Firefox|Edg|OPR)\/(\d+)/.exec(u) || /(Chrome)\/(\d+)/.exec(u) || /Version\/(\d+).*(Safari)/.exec(u);
        const name = !m ? 'Unknown browser' : m[2] === 'Safari' ? 'Safari ' + m[1] : ({ Edg: 'Edge', OPR: 'Opera' }[m[1]] || m[1]) + ' ' + m[2];
        return name + ', ' + (/Windows/.test(u) ? 'Windows' : /CrOS/.test(u) ? 'ChromeOS' : /Android/.test(u) ? 'Android' : /iPhone|iPad/.test(u) ? 'iOS' : /Mac/.test(u) ? 'Mac' : 'Linux');
    }
    const info = () => [
        `YetiClient ${Y.version}, ${browser()}`, Y.inWorld() ? 'In a world' : 'On the main menu',
        'Mods on: ' + Y.mods.list().filter(m => m._on && !m.hiddenInMenu && !m.always).map(m => m.name).join(', '),
        ...(Y.troubles.length ? ['Errors:', ...Y.troubles.map(t => '- ' + t.text + (t.n > 1 ? ` (${t.n} times)` : ''))] : [])
    ].join('\n').slice(0, 1500);
    function bug(el, ui) {
        const s = ui.section('', 'Something in YetiClient doesn\'t work? Say what you did and what happened. It helps a lot if Venin can try the same thing.');
        const mods = [...new Set([...Y.mods.list().filter(m => !m.hiddenInMenu).map(m => m.name)])].sort((a, b) => a.localeCompare(b));
        const w = line('Where is it', '', `<select class="yt-in" style="width:280px"><option value="">Not sure, or somewhere else</option>${mods.map(n => `<option${n === B.mod ? ' selected' : ''}>${esc(n)}</option>`).join('')}</select>`); w.querySelector('select').onchange = e => { B.mod = e.target.value; };
        const t = tall(line('What is broken', '', '')); t.append(box(B, 'text', 1000, 6, 'I opened the map, and then...'));
        const pre = h('<pre style="margin:0;padding:8px 12px;max-height:120px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;font:12px/1.5 Consolas,monospace;letter-spacing:0;opacity:.75;user-select:text"></pre>'); pre.textContent = info(); pre.style.display = B.info ? '' : 'none';
        s.rows.append(w, t, ui.toggleRow({ label: 'Send these details too', desc: 'Only what you see here.', get: () => B.info, set: v => { B.info = v; pre.style.display = v ? '' : 'none'; } }), pre, sender(ui, 'Send bug report', 'report', async () => {
            if (B.text.trim().length < 10) { Y.toast('Write a bit more about what happens'); return; }
            if (await send('/bug', { mod: B.mod, text: B.text, info: B.info ? pre.textContent : '' }, 'report', 'Thanks! Venin will look at it')) { B.text = ''; B.mod = ''; repaint('report'); }
        }));
        el.appendChild(s);
    }
    Y.menu.addPage({
        id: 'report', label: 'Report', icon: 'flag', color: '#ff8a7a', order: 49,
        render(el, ui) {
            if (!allowed()) { locked(el, ui, 'Reports'); return; }
            const tabs = h('<div class="yt-tabs"></div>');
            for (const [id, l] of [['player', 'A player'], ['bug', 'A bug']]) { const b = h(`<button type="button" class="${tab === id ? 'on' : ''}">${l}</button>`); b.onclick = () => { tab = id; Y.menu.refresh(); }; tabs.appendChild(b); }
            el.appendChild(tabs); (tab === 'bug' ? bug : player)(el, ui);
        }
    });
    Y.cmd.add('report', a => { P.who = a[0] || ''; tab = 'player'; Y.menu.open('report'); }, 'report <name> - report a player to Venin');
    Y.cmd.add('bug', () => { tab = 'bug'; Y.menu.open('report'); }, 'bug - report something that is broken');

    // suggestions
    const I = { title: '', text: '' }, STATE = { read: ['Venin read it', '#c4ccd6'], planned: ['Planned', '#ffd24a'], done: ['It\'s in YetiClient', '#6fd08a'], no: ['Not planned', '#ff9b8a'] };
    let mine = null, asked = 0, state = '';
    async function load() {
        if (state === 'busy' || Date.now() - asked < 60000) return;
        asked = Date.now(); state = 'busy';
        try { const r = await post('/ideas', { k: Y.online.myKey() }, true); if (r.ok) { mine = r.mine || []; if (r.wait > left('idea')) hold('idea', r.wait); state = ''; } else state = 'error'; } catch (e) { state = 'error'; }
        repaint('ideas');
    }
    Y.menu.addPage({
        id: 'ideas', label: 'Suggestions', icon: 'bulb', color: '#ffe08a', order: 48.5,
        render(el, ui) {
            if (!allowed()) { locked(el, ui, 'Suggestions'); return; }
            load();
            const s = ui.section('', 'What should be in YetiClient? Venin reads all of them. One idea per suggestion is best.');
            const t = line('Your idea in a few words', '', '<input class="yt-in" type="text" maxlength="80" style="width:360px" placeholder="A mod that...">'), i = t.querySelector('input'); i.value = I.title; i.oninput = () => { I.title = i.value; };
            const d = tall(line('How should it work', 'If you want.', '')); d.append(box(I, 'text', 1000, 5));
            s.rows.append(t, d, sender(ui, 'Send', 'idea', async () => {
                if (I.title.trim().length < 4) { Y.toast('Write your idea first'); return; }
                const r = await send('/idea', { title: I.title, text: I.text }, 'idea', 'Thanks! You see here what happens with it');
                if (r) { I.title = ''; I.text = ''; if (r.mine) { mine = r.mine; asked = Date.now(); } repaint('ideas'); }
            }));
            el.appendChild(s);
            const l = ui.section('Your suggestions');
            for (const x of mine || []) {
                const st = STATE[x.st], row = ui.buttonsRow(x.title, `${new Date(x.at).toLocaleDateString()}${x.re ? '. Venin says: ' + x.re : ''}`, []);
                row.append(h(`<span style="font-size:12.6px;white-space:nowrap;color:${st ? st[1] : 'rgba(255,255,255,.6)'}">${st ? esc(st[0]) : 'Sent'}</span>`)); l.rows.appendChild(row);
            }
            if (!mine || !mine.length) l.rows.appendChild(h(`<div class="yt-empty">${mine ? 'None yet' : state === 'error' ? 'The Yeti server doesn\'t answer right now' : 'Loading...'}</div>`));
            el.appendChild(l);
        }
    });
    Y.cmd.add('suggest', (a, raw) => { if (raw && raw.trim()) I.title = raw.trim().slice(0, 80); Y.menu.open('ideas'); }, 'suggest <idea> - send Venin an idea for the client');

    Y.feedback = { WHY, STATE, left, hold, time, sender, info, post: send, open(what) { tab = what; Y.menu.open('report'); } };
})();
