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
    if (!Y || Y.__plus) return;
    Y.__plus = true;
    const { esc, h } = Y;
    const GOLD = '#ffd24a', KOFI = 'https://ko-fi.com/yeticlient';
    const PERKS = [
        ['Cosmetics', [
            ['leather_chestplate', 'Your own skins', 'Every YetiClient player sees them'],
            ['item_frame', 'Your own capes', 'From a picture, for everybody to see'],
            ['clock', 'Animated capes', 'From a GIF or a few pictures'],
            ['armor_stand', 'Your own emotes', 'Make them and use them in game'],
            ['ender_chest', 'New ones monthly', 'A cape only Yeti+ gets, yours to keep']]],
        ['Planets', [
            ['compass', 'Download worlds', 'Keep a copy of your own planets'],
            ['chest', 'Send worlds', 'Give a copy to a friend'],
            ['grass_block', 'Minecraft worlds', 'Turn one into a planet script']]],
        ['Client', [
            ['ender_pearl', 'Early access', 'Try new mods and updates first'],
            ['command_block', 'More mod uploads', 'More slots and a quicker review'],
            ['writable_book', 'Vote', 'Help pick what gets made next'],
            ['oak_sign', 'Quicker help', 'Your Discord tickets get answered first'],
            ['name_tag', 'Badge and role', 'A yellow plus on your badge, and a role in the Discord']]]
    ];
    const style = () => {
        if (document.getElementById('yt-plus-css')) return;
        const s = document.createElement('style'); s.id = 'yt-plus-css';
        s.textContent = `
.yt-plus{display:flex;align-items:center;gap:20px;margin:0 0 17px;padding:16px 20px;background:rgba(255,210,74,.07);border:2px solid rgba(255,210,74,.45)}
.yt-plus .pic{position:relative;flex:none;line-height:0;padding:0 13px 6px 0}
.yt-plus .pic svg+svg{position:absolute;right:0;bottom:0}
.yt-plus b{display:block;font-weight:normal;font-size:27px;line-height:1.1}
.yt-plus b i{font-style:normal;color:${GOLD}}
.yt-plus small{display:block;margin-top:5px;font-size:12.6px;line-height:1.4;opacity:.85}
.yt-plus .soon{margin-left:auto;flex:none;padding:7px 12px;border:2px solid rgba(255,255,255,.2);background:rgba(0,0,0,.3);font-size:13px;color:rgba(255,255,255,.75)}
.yt-perks{display:grid;grid-template-columns:repeat(auto-fill,minmax(205px,1fr));gap:6.8px}
.yt-perk{display:flex;align-items:center;gap:11px;min-height:62px;padding:7px 11px;background:rgba(255,255,255,.06);border:2px solid rgba(255,255,255,.12)}
.yt-perk .ic{width:32px;flex:none;display:flex;justify-content:center}
.yt-perk b{display:block;font-weight:normal;font-size:13.6px;line-height:1.2}
.yt-perk small{display:block;margin-top:3px;font-size:11px;letter-spacing:.7px;line-height:1.3;opacity:.7}
.yt-soon{height:100%;min-height:260px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;text-align:center}
.yt-soon b{font-weight:normal;font-size:25.5px}
.yt-soon small{font-size:12.6px;opacity:.7}`;
        document.head.appendChild(s);
    };

    const own = () => Y.own, repaint = () => { try { if (Y.menu.isOpen() && Y.menu.page && Y.menu.page.id === 'plus') { Y.menu._keepScroll = true; Y.menu.refresh(); } } catch (e) {} };
    const day = t => new Date(t).toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' });
    const copy = (what, said) => navigator.clipboard.writeText(what).then(() => Y.toast(said), () => Y.toast('Your browser blocked that'));
    let proof = '';

    function typed(ui, label, desc, get, set, button, act, hide) {
        const r = h(`<div class="yt-row"><div class="yt-l"><b>${esc(label)}</b><small>${esc(desc)}</small></div><input class="yt-in" type="${hide ? 'password' : 'text'}" autocomplete="off" maxlength="120" style="width:200px"><button type="button" class="yt-btn go">${esc(button)}</button></div>`), i = r.querySelector('input'), b = r.querySelector('button');
        i.value = get(); i.oninput = () => set(i.value); b.onclick = async () => { b.disabled = true; await act(i.value.trim()); b.disabled = false; }; return r;
    }
    const paid = ui => typed(ui, 'Paid already?', 'Type in the email Ko-fi sent your receipt to. That\'s the one from your Ko-fi account, not the one from PayPal.', () => proof, v => { proof = v; }, 'Check', async v => { const r = await own().ask('/plus-claim', { proof: v }); if (r && r.on) { proof = ''; Y.toast('You have Yeti+ now. Thank you!', 6000); } repaint(); }, true);
    function buy(el, ui, P) {
        const s = ui.section('Get Yeti+');
        s.rows.append(ui.buttonsRow('Pay on Ko-fi', '1 month or Lifetime. The month is one payment and doesn\'t renew by itself. If you are under 18, ask a parent first.', [{ label: 'Open Ko-fi', kind: 'go', onClick: () => window.open(KOFI + '/shop', '_blank', 'noopener') }]),
            paid(ui));
        el.appendChild(s);
    }
    const STATE = { '': ['Waiting for Venin to look at it', '#ffe08a'], ok: ['Everybody can see it', '#8fe0a0'], no: ['Not approved', '#ffb09f'] };
    function things(el, ui, P) {
        const s = ui.section('Your own', 'Up to 3 of each.');
        s.rows.appendChild(ui.buttonsRow('Make something', '', [['skin', 'Skin'], ['cape', 'Cape']].map(([k, l]) => ({ label: l, kind: 'go', onClick: async () => { if (await own().add(k)) repaint(); } })).concat({ label: 'Emote', kind: 'go', onClick: () => Y.menu.open('emotemaker') })));
        s.rows.lastChild.title = 'For a cape that moves, pick a GIF or a few pictures at once';
        for (const p of P.pics) {
            const [say, color] = STATE[p.st] || STATE[''], r = ui.buttonsRow(p.name, '', [{ label: 'Delete', kind: 'bad', onClick: async () => { if (confirm(`Delete ${p.name}?`)) { await own().ask('/pic-del', { id: p.id }); repaint(); } } }]);
            r.querySelector('.yt-l').appendChild(h(`<small style="color:${color}">${esc(p.kind[0].toUpperCase() + p.kind.slice(1))}. ${say}${p.st === 'no' && p.re ? ': ' + esc(p.re) : ''}</small>`)); s.rows.appendChild(r);
        }
        s.rows.appendChild(h('<div class="yt-foot">A GIF, or a few pictures at once, makes a cape that moves.</div>'));
        el.appendChild(s);
    }
    function vote(el, ui, P) {
        const p = P.poll, s = ui.section(p ? p.q : 'Vote', p ? 'Until ' + day(p.to) + '. You can change your mind.' : ''); el.appendChild(s);
        if (!p) { s.rows.appendChild(h('<div class="yt-empty">Nothing to vote on right now</div>')); return; }
        const all = p.votes ? p.votes.reduce((a, b) => a + b, 0) || 1 : 0;
        p.o.forEach((o, i) => s.rows.appendChild(ui.buttonsRow(o, p.votes ? `${Math.round(p.votes[i] / all * 100)}%, ${p.votes[i]} ${p.votes[i] === 1 ? 'vote' : 'votes'}` : '', [{ label: p.my === i ? 'Your vote' : 'Vote', kind: p.my === i ? '' : 'go', disabled: p.my === i, onClick: async () => { await own().ask('/vote', { poll: p.id, pick: i }); repaint(); } }])));
    }
    function member(el, ui, P) {
        if (!P.me) { const s = ui.section(''); s.rows.appendChild(typed(ui, 'Is this your Yeti+?', 'It was bought in another browser. Type in the email Ko-fi sent your receipt to, to change your things here.', () => proof, v => { proof = v; }, 'Check', async v => { if (await own().ask('/plus-claim', { proof: v })) proof = ''; repaint(); }, true)); el.appendChild(s); return; }
        things(el, ui, P); vote(el, ui, P);
        if (P.discord) {
            const s = ui.section('Discord');
            const on = P.discord > 1;
            s.rows.appendChild(ui.buttonsRow(P.discord === 3 ? 'You have the role' : on ? 'Connected' : 'Get your role', on ? P.discord === 3 ? 'Was it another account? Connect that one instead.' : 'The role comes once you are on the Discord.' : 'Copies a code. In the Discord type /yetiplus, press code and paste it there.', [{ label: on ? 'Connect again' : 'Connect Discord', kind: on ? '' : 'go', onClick: async () => { const r = await own().ask('/plus-link', {}); if (r && r.link) copy(r.link, 'Copied. In the Discord type /yetiplus, press code and paste it. It works for 10 minutes'); } }]));
            el.appendChild(s);
        }
        if (!P.life) { const s = ui.section('Your payments'); s.rows.append(ui.buttonsRow('Another month, or Lifetime', `A month gets added to the time you have left.${P.once ? ' With the same email that happens by itself.' : ''}`, [{ label: 'Open Ko-fi', onClick: () => window.open(KOFI + '/shop', '_blank', 'noopener') }]), paid(ui)); el.appendChild(s); }
    }
    Y.on('plus', repaint);
    Y.menu.addPage({
        id: 'plus', label: 'Yeti+', icon: 'plus', color: GOLD, group: 'mods', order: 6,
        render(el, ui) {
            style();
            const P = own() ? own().P : {}, can = own() && own().allowed();
            if (can && Date.now() - P.asked > 60000 && !P.busy && Date.now() - (P.tried || 0) > 20000) { P.tried = Date.now(); own().refresh(); }
            const badge = P.on ? P.life ? 'You have it for good' : P.until ? (P.until < Date.now() ? 'Ran out on ' : 'Until ') + day(P.until) : 'You have it' : P.open ? 'On Ko-fi' : 'Coming soon';
            el.appendChild(h(`<div class="yt-plus"><div class="pic">${ui.icon('yeti', '#e8f6ff', 62)}${ui.icon('plus', GOLD, 25)}</div><div><b>Yeti<i>+</i></b><small>More for your planets and your looks. Nothing in it helps you win a fight.</small></div><div class="soon">${esc(badge)}</div></div>`));
            if (P.on) member(el, ui, P);
            else if (P.open && P.code) buy(el, ui, P);
            else if (P.err && can) el.appendChild(h(`<div class="yt-empty">${esc(P.err)}</div>`));
            for (const [name, perks] of PERKS) {
                const s = ui.section(name), box = h('<div class="yt-perks"></div>');
                for (const [item, what, text] of perks) box.appendChild(h(`<div class="yt-perk"><div class="ic">${Y.items.named(item, 30) || ui.icon('star', GOLD, 24)}</div><div><b>${esc(what)}</b><small>${esc(text)}</small></div></div>`));
                s.rows.appendChild(box); el.appendChild(s);
            }
        }
    });
})();
