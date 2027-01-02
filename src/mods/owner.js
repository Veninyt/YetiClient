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
    if (!Y || Y.__owner || !Y.hub) return;
    Y.__owner = true;
    const { esc, h } = Y;
    const SAVED = 'yeti.owner', KEY = { v: (() => { try { return localStorage.getItem(SAVED) || ''; } catch (e) { return ''; } })() };
    const mine = () => !!KEY.v || Y.badges && Y.badges.owners.has(Y.online.myName().toLowerCase());
    let D = null, busy = false, slow = false, err = '', tab = 'reports';
    const claimMe = () => { const n = Y.online.name(); if (D && D.plus && Y.own && !Y.own.P.me && Y.badges.owners.has(n.toLowerCase())) run('plus-me', { n, k: Y.online.myKey() }).then(() => Y.own.refresh()); };
    const paint = () => { if (Y.menu.isOpen() && Y.menu.page && Y.menu.page.id === 'owner') { Y.menu._keepScroll = true; Y.menu.refresh(); } };
    async function run(what, body, said) {
        const door = !D; busy = true; slow = false; if (door) paint();
        const late = door ? setTimeout(() => { slow = true; paint(); }, 4000) : 0;
        try {
            const r = await Y.hub.post('/admin', { key: KEY.v, do: what, ...body }, door);
            if (r.ok) { D = r; err = ''; if (said) Y.toast(said); } else { err = r.status === 403 ? 'That is not the right key' : r.status === 429 ? 'Too many wrong keys. Try again in an hour' : r.error || 'Error ' + r.status; if (r.status === 403) D = null; if (!door) Y.toast(err); }
        } catch (e) { err = Y.hub.noAnswer(e); if (!door) Y.toast(err); }
        clearTimeout(late); busy = false; paint();
        return !err;
    }
    const when = t => new Date(t).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    const field = (label, desc, html) => { const r = h(`<div class="yt-row"><div class="yt-l"><b>${esc(label)}</b>${desc ? `<small>${esc(desc)}</small>` : ''}</div>${html}</div>`); return r; };
    const F = {};
    const input = (id, label, desc, more) => { const r = field(label, desc, `<input class="yt-in" type="text" style="width:300px" ${more || ''}>`), i = r.querySelector('input'); i.value = F[id] || ''; i.oninput = () => { F[id] = i.value; }; return r; };
    const area = (id, label, desc) => { const r = field(label, desc, '<textarea class="yt-in" style="width:360px;height:110px;padding:7px 9px;white-space:pre-wrap;resize:vertical"></textarea>'), i = r.querySelector('textarea'); r.style.cssText = 'align-items:flex-start;padding-top:8px;padding-bottom:8px'; i.value = F[id] || ''; i.oninput = () => { F[id] = i.value; }; return r; };
    const select = (id, label, desc, list) => { if (!list.some(([v]) => String(v) === String(F[id]))) F[id] = list[0][0]; const r = field(label, desc, `<select class="yt-in" style="width:220px">${list.map(([v, l]) => `<option value="${esc(v)}"${String(F[id]) === String(v) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`), i = r.querySelector('select'); i.onchange = () => { F[id] = i.value; paint(); }; return r; };
    const LONG = [[1, '1 day'], [3, '3 days'], [7, '1 week'], [30, '30 days'], [365, '1 year'], [0, 'For good']];
    const KINDS = [['cape', 'Capes'], ['hat', 'Hats'], ['name style', 'Name styles'], ['emote', 'Emotes']];
    const gift = (id, label, desc) => {
        const all = Y.hub.gifts(); if (F[id] === undefined || F[id] && !all.some(g => g.id === F[id])) F[id] = '';
        const group = ([kind, name]) => `<optgroup label="${name}">${all.filter(g => g.kind === kind).map(g => `<option value="${esc(g.id)}"${F[id] === g.id ? ' selected' : ''}>${esc(g.name)} (${Y.rarity.of('', g.id).name})</option>`).join('')}</optgroup>`;
        const r = field(label, desc, `<select class="yt-in" style="width:220px"><option value="">Nothing</option>${KINDS.map(group).join('')}</select>`), i = r.querySelector('select');
        i.onchange = () => { F[id] = i.value; paint(); };
        const g = all.find(x => x.id === F[id]), pic = g && (g.kind === 'name style' ? h(`<span class="yt-nfx yt-nfx-${esc(g.id)}" style="font-size:15px">${esc(Y.online.myName() || 'YourName')}</span>`) : Y.cosmetics.preview(r, g.id));
        if (pic) i.before(pic);
        return r;
    };
    const colorPick = (id, label) => {
        const r = field(label, 'Everybody sees it next to the name.', `<label style="display:flex;align-items:center;gap:7px;font-size:12.5px;cursor:pointer"><input type="checkbox"${F[id + 'On'] ? ' checked' : ''}> Give one</label><input class="yt-color" type="color">`), [c, i] = r.querySelectorAll('input');
        i.value = F[id] || '#8fd8ff'; c.onchange = () => { F[id + 'On'] = c.checked; F[id] = i.value; }; i.oninput = () => { F[id] = i.value; F[id + 'On'] = true; c.checked = true; };
        return r;
    };
    const colorOf = id => F[id + 'On'] ? F[id] || '#8fd8ff' : '';
    const none = (s, t) => s.rows.appendChild(h(`<div class="yt-empty">${esc(t)}</div>`));

    function winners(el, ui, e) {
        const s = ui.section('Winners of ' + e.title), picked = new Set(F.winNames || []), all = e.who || [];
        const list = h('<div class="yt-picks" style="max-height:220px;overflow:auto"></div>');
        for (const n of all) { const b = h(`<button type="button" class="${picked.has(n) ? 'on' : ''}">${esc(n)}</button>`); b.onclick = () => { if (picked.has(n)) picked.delete(n); else picked.add(n); b.classList.toggle('on', picked.has(n)); F.winNames = [...picked]; }; list.appendChild(b); }
        s.rows.append(all.length ? list : h('<div class="yt-empty">Nobody with YetiClient was there</div>'), input('winMore', 'Somebody else', 'More than one name works too, with commas between them.'), gift('winItem', 'What they get'),
            ui.buttonsRow('', '', [{ label: 'Back', onClick: () => { F.winFor = ''; paint(); } }, { label: 'Give it to them', kind: 'go', onClick: async () => {
                const names = [...new Set([...(F.winNames || []), ...String(F.winMore || '').split(/[\s,]+/).filter(Boolean)])];
                if (await run('win', { id: e.id, names, item: F.winItem || '' }, names.length === 1 ? names[0] + ' got it' : names.length + ' players got it')) { F.winNames = []; F.winMore = ''; paint(); }
            } }]));
        el.appendChild(s);
        if (e.won && e.won.length) {
            const l = ui.section('Already given');
            for (const [n, item] of e.won) l.rows.appendChild(ui.buttonsRow(n, Y.hub.nameOf(item).replace(/^the /, ''), []));
            el.appendChild(l);
        }
    }

    const MODS = [['', 'New'], ['ok', 'Approved'], ['no', 'Not approved'], ['off', 'Taken down']];
    const ODD = [['sends something out', /\bfetch\b|XMLHttpRequest|WebSocket|sendBeacon|EventSource/], ['reads what is saved in the browser', /localStorage|sessionStorage|indexedDB|\.cookie/], ['runs hidden code', /\beval\b|\bFunction\s*\(|\bimport\s*\(|createElement\(\s*['"`]script/], ['has something encoded in it', /\batob\b|fromCharCode|(\\x[0-9a-f]{2}){6}|[A-Za-z0-9+/]{200}/i]];
    const lookAt = code => { const lines = code.split('\n'); return ODD.map(([what, re]) => { const at = lines.flatMap((l, i) => re.test(l) ? [i + 1] : []); return at.length ? `${what} (line ${at.slice(0, 5).join(', ')}${at.length > 5 ? '...' : ''})` : ''; }).filter(Boolean); };

    const TABS = {
        reports(el, ui) {
            const s = ui.section('Reports', 'Deleted by themselves after 60 days.');
            const list = D.reports.slice().sort((a, b) => !!a.done - !!b.done);
            for (const r of list.slice(0, 100)) {
                const why = (Y.feedback.WHY.find(w => w[0] === r.why) || [0, r.why])[1];
                const row = ui.buttonsRow(`${r.n}: ${why}`, `${r.note ? '"' + r.note + '" ' : ''}From ${r.by}${r.where ? ' in ' + r.where : ''}, ${when(r.at)}${r.yeti ? '' : '. Was not on YetiClient then'}`, [
                    { label: 'Ban', kind: 'bad', onClick: () => { F.banName = r.n; F.banReport = r.id; F.banWhy = why; tab = 'bans'; paint(); } },
                    r.done ? { label: 'Delete', onClick: () => run('report-del', { id: r.id }) } : { label: 'Done', onClick: () => run('report', { id: r.id, done: true }) }]);
                if (r.done) row.style.opacity = '.55'; s.rows.appendChild(row);
            }
            if (!list.length) none(s, 'No reports');
            el.appendChild(s);
        },
        bugs(el, ui) {
            if (!D.bugs) { el.appendChild(ui.section('Bugs', 'The Yeti server doesn\'t have these yet.')); return; }
            const s = ui.section('Bugs', 'Deleted by themselves after 90 days.');
            const list = D.bugs.slice().sort((a, b) => !!a.done - !!b.done || !!b.plus - !!a.plus);
            for (const b of list.slice(0, 100)) {
                const p = h(`<div class="yt-post"><b>${esc(b.mod || 'Not sure where')}</b><small>From ${esc(b.by)}${b.plus ? ' (Yeti+)' : ''}, ${when(b.at)}</small><p>${esc(b.text)}</p>${b.info ? `<details style="margin-top:6px;font-size:12px"><summary style="cursor:pointer;opacity:.75">Details</summary><pre style="margin:6px 0 0;white-space:pre-wrap;overflow-wrap:anywhere;font:12px/1.5 Consolas,monospace;letter-spacing:0;user-select:text">${esc(b.info)}</pre></details>` : ''}</div>`);
                p.append(ui.buttonsRow('', '', [{ label: 'Copy', onClick: () => navigator.clipboard.writeText(`${b.mod ? b.mod + ': ' : ''}${b.text}\n\n${b.info || ''}`.trim()).then(() => Y.toast('Copied'), () => Y.toast('Your browser blocked that')) }, { label: 'Delete', onClick: () => run('bug-del', { id: b.id }) }, { label: b.done ? 'Open again' : 'Done', kind: b.done ? '' : 'go', onClick: () => run('bug', { id: b.id, done: !b.done }) }]));
                if (b.done) p.style.opacity = '.55'; s.rows.appendChild(p);
            }
            if (!list.length) none(s, 'No bugs');
            el.appendChild(s);
        },
        ideas(el, ui) {
            if (!D.ideas) { el.appendChild(ui.section('Suggestions', 'The Yeti server doesn\'t have these yet.')); return; }
            const s = ui.section('Suggestions', 'The player sees your answer on their Suggestions page.'), kinds = [['', 'New'], ...Object.entries(Y.feedback.STATE).map(([id, x]) => [id, x[0]])];
            s.rows.append(select('ideaShow', 'Show', '', [['', 'New ones'], ...kinds.slice(1), ['all', 'Everything']])); s.rows.lastChild.querySelector('select').addEventListener('change', paint);
            const list = D.ideas.filter(i => F.ideaShow === 'all' || (i.st || '') === (F.ideaShow || '')).sort((a, b) => !!b.plus - !!a.plus);
            for (const i of list.slice(0, 100)) {
                const p = h(`<div class="yt-post"><b>${esc(i.title)}</b><small>From ${esc(i.by)}${i.plus ? ' (Yeti+)' : ''}, ${when(i.at)}</small>${i.text ? `<p>${esc(i.text)}</p>` : ''}</div>`), id = 'idea' + i.id;
                const r = h(`<div class="yt-row"><input class="yt-in" type="text" maxlength="200" placeholder="Answer, if you want" style="flex:1"><select class="yt-in" style="width:150px">${kinds.map(([v, l]) => `<option value="${v}"${v === (F[id + 's'] === undefined ? i.st || '' : F[id + 's']) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select><button class="yt-btn go" type="button">Save</button><button class="yt-btn" type="button">Delete</button></div>`), a = r.querySelector('input'), c = r.querySelector('select'), [ok, del] = r.querySelectorAll('button');
                a.value = F[id] === undefined ? i.re || '' : F[id]; a.oninput = () => { F[id] = a.value; }; c.onchange = () => { F[id + 's'] = c.value; };
                ok.onclick = async () => { if (await run('idea', { id: i.id, st: c.value || (a.value.trim() ? 'read' : ''), re: a.value }, 'Saved')) { delete F[id]; delete F[id + 's']; } };
                del.onclick = () => run('idea-del', { id: i.id });
                p.append(r); s.rows.appendChild(p);
            }
            if (!list.length) none(s, F.ideaShow ? 'None' : 'No new ones');
            el.appendChild(s);
        },
        mods(el, ui) {
            if (!D.mods) { el.appendChild(ui.section('Community mods', 'The Yeti server doesn\'t have these yet.')); return; }
            const s = ui.section('Community mods', 'Nobody can use a mod before you approved it. A new version has to be approved again.');
            s.rows.appendChild(ui.toggleRow({ label: 'Players can send mods', get: () => D.modsOpen, set: on => run('mods-open', { on }, on ? 'Open' : 'Closed') }));
            s.rows.append(select('modShow', 'Show', '', [['', 'New ones'], ...MODS.slice(1), ['all', 'Everything']])); s.rows.lastChild.querySelector('select').addEventListener('change', paint);
            const list = D.mods.filter(m => F.modShow === 'all' || (m.st || '') === (F.modShow || '')).sort((a, b) => !!b.plus - !!a.plus);
            for (const m of list.slice(0, 100)) {
                const p = h(`<div class="yt-post"><b>${esc(m.name)}</b><small>From ${esc(m.by)}${m.plus ? ' (Yeti+)' : ''}, ${when(m.at)}, ${(m.size / 1000).toFixed(1)} KB</small>${m.text ? `<p>${esc(m.text)}</p>` : ''}</div>`), id = 'mod' + m.id, code = D.code && D.code.id === m.id ? D.code.t : '';
                if (code) {
                    const odd = lookAt(code);
                    p.append(h(`<small style="display:block;margin-top:7px${odd.length ? ';color:#ffd9a0' : ''}">${odd.length ? 'Look at these first: ' + esc(odd.join(', ')) : 'Nothing in it stands out, but read it anyway.'}</small>`),
                        h(`<pre style="margin:6px 0 0;max-height:320px;overflow:auto;padding:8px;background:rgba(0,0,0,.35);font:12px/1.5 Consolas,monospace;letter-spacing:0;user-select:text">${code.split('\n').map((l, i) => `<span style="opacity:.45">${String(i + 1).padStart(4)}</span>  ${esc(l)}`).join('\n')}</pre>`));
                }
                const r = h(`<div class="yt-row"><input class="yt-in" type="text" maxlength="200" placeholder="Why, if you want" style="flex:1"><select class="yt-in" style="width:150px">${MODS.map(([v, l]) => `<option value="${v}"${v === (F[id + 's'] === undefined ? m.st || '' : F[id + 's']) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select><button class="yt-btn go" type="button">Save</button></div>`), [a, c, ok] = r.children;
                a.value = F[id] === undefined ? m.re || '' : F[id]; a.oninput = () => { F[id] = a.value; }; c.onchange = () => { F[id + 's'] = c.value; };
                ok.onclick = async () => { if (await run('mod', { id: m.id, at: m.at, st: c.value, re: a.value }, 'Saved')) { delete F[id]; delete F[id + 's']; } };
                p.append(ui.buttonsRow('', '', [{ label: code ? 'Hide the code' : 'Read the code', onClick: () => { if (code) { D.code = null; paint(); } else run('mod-code', { id: m.id }); } }, ...(code ? [{ label: 'Copy', onClick: () => navigator.clipboard.writeText(code).then(() => Y.toast('Copied'), () => Y.toast('Your browser blocked that')) }] : []),
                    { label: 'Ban the player', kind: 'bad', onClick: () => { F.banName = m.by; F.banReport = ''; F.banWhy = 'The mod ' + m.name; tab = 'bans'; paint(); } }, { label: 'Delete', kind: 'bad', onClick: () => { if (confirm(`Delete ${m.name}? This can't be undone.`)) run('mod-del', { id: m.id }, 'Deleted'); } }]), r);
                s.rows.appendChild(p);
            }
            if (!list.length) none(s, F.modShow ? 'None' : 'No new ones');
            el.appendChild(s);
        },
        plus(el, ui) {
            const X = D.plus; if (!X) { el.appendChild(ui.section('Yeti+', 'The Yeti server doesn\'t have this yet.')); return; }
            const WHAT = { month: 'Monthly', one: '1 month', life: 'Lifetime', tip: 'Tip', shop: 'Something from the shop' }, art = X.pics.filter(p => !p.st);
            const s = ui.section('Skins, capes and emotes to look at', 'Nobody else sees them before you approved them.');
            for (const p of art) {
                const post = h(`<div class="yt-post"><b>${esc(p.name)}</b><small>${esc(p.kind)} from ${esc(p.n)}, ${when(p.at)}</small></div>`);
                if (p.kind === 'emote') { const e = Y.emoteMaker.make(p.art, '', ''), v = new Float32Array(43); post.appendChild(Y.figure.stage({ w: 150, h: 170, yaw: 0.5, box: [-1.1, 1.1, -1.1, 1.9], look: t => { const i = Math.floor(t * 20) % e.n; v.set(e.v.subarray(i * 43, i * 43 + 43)); return { v }; } }).cv); }
                else if (p.art.frames > 1) {
                    const n = p.art.frames, all = h('<div style="display:flex;flex-wrap:wrap;gap:4px;margin-top:7px"></div>');
                    for (let i = 0; i < n; i++) { const f = h('<div style="width:60px;height:96px;image-rendering:pixelated"></div>'); f.style.background = `rgba(196,212,240,.13) url("${p.art.u}") 0 ${-96 * i}px / 60px ${96 * n}px`; all.appendChild(f); }
                    post.appendChild(all);
                }
                else { const im = new Image(); im.src = p.art.u; im.style.cssText = `display:block;margin-top:7px;image-rendering:pixelated;max-height:320px;${p.kind === 'skin' ? 'width:256px' : 'height:256px'};background:rgba(196,212,240,.13)`; post.appendChild(im); }
                const r = h('<div class="yt-row"><input class="yt-in" type="text" maxlength="120" placeholder="Why not, if you say no" style="flex:1"><button type="button" class="yt-btn bad">No</button><button type="button" class="yt-btn go">Approve</button></div>'), [i, no, yes] = r.children;
                no.onclick = () => run('pic', { id: p.id, st: 'no', re: i.value }, 'Not approved'); yes.onclick = () => run('pic', { id: p.id, st: 'ok' }, 'Approved'); post.appendChild(r); s.rows.appendChild(post);
            }
            if (!art.length) none(s, 'Nothing new');
            el.appendChild(s);
            const m = ui.section('Payments', 'The ones with a name are done. The others wait until somebody claims them, or you say who it was.'), open = X.pays.filter(p => !p.done);
            for (const p of [...open, ...X.pays.filter(p => p.done).slice(0, 30)]) {
                const row = ui.buttonsRow(`${WHAT[p.what === 'month' && p.type === 'Shop Order' ? 'one' : p.what]}, ${p.amount} ${p.cur}`, `${p.done ? 'For ' + p.done : 'Nobody yet'}${p.from ? ', from ' + p.from : ''}, ${when(p.at)}${!p.done && p.mail === false ? '. Ko-fi sent no email with it, so only you can give it out' : ''}`, p.done ? [] : p.what === 'shop' ? [{ label: 'This is 1 month', onClick: () => { if (confirm('Everybody who buys this item gets Yeti+ for a month. Is this the Yeti+ 1 Month item?')) run('pay-one', { id: p.id }, 'Saved'); } }, { label: 'This is Lifetime', kind: 'go', onClick: () => { if (confirm('Everybody who buys this item gets Yeti+ for good. Is this the Yeti+ Lifetime item?')) run('pay-life', { id: p.id }, 'Saved'); } }]
                    : [{ label: 'Give it to...', onClick: () => { const n = prompt('Miniblox name'); if (n) run('pay-for', { id: p.id, n }, n + ' got it'); } }]);
                if (p.done) row.style.opacity = '.6'; m.rows.appendChild(row);
            }
            if (!X.pays.length) none(m, 'No payments yet');
            el.appendChild(m);
            const g = ui.section('Give Yeti+');
            g.rows.append(input('plusName', 'Player'), select('plusDays', 'How long', '', [[31, '1 month'], [93, '3 months'], [365, '1 year'], [0, 'For good']]), ui.buttonsRow('', '', [{ label: 'Give', kind: 'go', onClick: () => run('plus-give', { n: F.plusName || '', days: +F.plusDays, life: !+F.plusDays }, 'Done') }]));
            el.appendChild(g);
            const l = ui.section(`Who has it (${X.list.filter(r => r.on).length})`, 'After a refund, take it back here. Ko-fi doesn\'t tell the server about those.');
            for (const r of X.list) { const row = ui.buttonsRow(r.n, `${r.life ? 'For good, since ' + when(r.life) : (r.on ? 'Until ' : 'Ran out ') + when(r.until)}${r.role ? '. Has the Discord role' : ''}`, [{ label: 'New browser', onClick: () => { if (confirm(`The next browser that says it is ${r.n} can change their things. Only do this if they asked you.`)) run('plus-free', { n: r.n }, 'Done'); } }, ...(r.on ? [{ label: 'Take back', kind: 'bad', onClick: () => { if (confirm(`Take Yeti+ from ${r.n}?`)) run('plus-take', { n: r.n }, 'Done'); } }] : [])]); if (!r.on) row.style.opacity = '.55'; l.rows.appendChild(row); }
            if (!X.list.length) none(l, 'Nobody yet');
            el.appendChild(l);
            const v = ui.section('Vote', X.poll ? X.poll.q : 'Only players with Yeti+ see it.');
            if (X.poll) { X.poll.o.forEach((o, i) => v.rows.appendChild(ui.buttonsRow(o, X.poll.votes[i] + (X.poll.votes[i] === 1 ? ' vote' : ' votes'), []))); v.rows.appendChild(ui.buttonsRow('', X.poll.to > Date.now() ? 'Until ' + when(X.poll.to) : 'Over', X.poll.to > Date.now() ? [{ label: 'End it', onClick: () => run('poll-end', {}, 'Over') }] : [])); }
            v.rows.append(input('pollQ', 'New question', '', 'maxlength="120"'), area('pollO', 'Answers', 'One per line, 2 to 6.'), select('pollDays', 'How long', '', [[3, '3 days'], [7, '1 week'], [14, '2 weeks']]), ui.buttonsRow('', X.poll ? 'The old one and its votes get deleted.' : '', [{ label: 'Start', kind: 'go', onClick: async () => { if (await run('poll', { q: F.pollQ || '', o: (F.pollO || '').split('\n'), days: +F.pollDays }, 'Started')) { F.pollQ = F.pollO = ''; paint(); } } }]));
            el.appendChild(v);
            const c = ui.section('This month\'s cosmetic', X.drop ? 'Right now it\'s ' + Y.hub.nameOf(X.drop) + '.' : 'Nothing picked, so Yeti+ players get nothing new this month.');
            c.rows.append(gift('dropItem', 'Another one'), ui.buttonsRow('', '', [{ label: 'Give it to everybody with Yeti+', kind: 'go', onClick: () => run('drop', { item: F.dropItem || '' }, 'Done') }]));
            el.appendChild(c);
            const o = ui.section('Selling it'), one = X.one || [];
            o.rows.append(input('oneLink', '1 month item', one.length ? 'Right now it\'s ko-fi.com/s/' + one[one.length - 1] + '.' : 'Paste the link of the shop item here, so the server knows what it is.', 'placeholder="ko-fi.com/s/..."'), ui.buttonsRow('', '', [{ label: 'Save', kind: 'go', onClick: async () => { if (await run('plus-item', { link: F.oneLink || '' }, 'Saved')) { F.oneLink = ''; paint(); } } }]),
                ui.toggleRow({ label: 'Show how to buy it', desc: 'Off says "Coming soon" on the Yeti+ page. Turn it on once the shop items are public on Ko-fi.', get: () => X.open, set: on => run('plus-open', { on }, on ? 'Everybody can see it now' : 'Hidden') }), ui.buttonsRow('Discord role', X.discord ? 'The bot is set up.' : 'Not set up yet. Run node set-bot.js in the yeti-store folder.', []));
            el.appendChild(o);
        },
        bans(el, ui) {
            const s = ui.section('Ban somebody', 'Keeps them out of the online parts and voice chat. The rest of YetiClient, and Miniblox itself, still work for them.');
            const n = input('banName', 'Player'); n.querySelector('input').addEventListener('input', () => { F.banReport = ''; });
            if (F.banNet === undefined) F.banNet = true;
            s.rows.append(n, select('banDays', 'How long', '', LONG), input('banWhy', 'Reason', 'They get to see this.', 'maxlength="120"'),
                ui.toggleRow({ label: 'Their internet connection too', desc: 'So a new name doesn\'t help. It can also hit others in the same house or school.', get: () => F.banNet, set: v => { F.banNet = v; } }),
                ui.buttonsRow('', '', [{ label: 'Ban', kind: 'bad', onClick: async () => { if (!(F.banName || '').trim()) { Y.toast('Type a name first'); return; } if (await run('ban', { n: F.banName, report: F.banReport || '', days: +F.banDays, why: F.banWhy || '', net: F.banNet }, F.banName + ' is banned')) { F.banName = F.banWhy = F.banReport = ''; paint(); } } }]));
            el.appendChild(s);
            const l = ui.section('Banned');
            for (const b of D.bans) l.rows.appendChild(ui.buttonsRow(b.n, `${b.why ? b.why + '. ' : ''}${!b.on ? 'Over since ' + when(b.until) : b.until ? 'Until ' + when(b.until) : 'For good'}${b.net ? ', with their connection' : ''}`, [{ label: b.on ? 'Unban' : 'Delete', onClick: () => run('unban', { id: b.id }, b.on ? b.n + ' can come back' : '') }]));
            if (!D.bans.length) none(l, 'Nobody is banned');
            el.appendChild(l);
            if (!Array.isArray(D.voice)) return;
            const a = ui.section('Voice chat auto mod', 'Hears slurs on the speaker\'s own computer. Three warnings with a 5 minute mute, then a week without voice chat. You only see that it happened, not what was said.'), now = Date.now();
            a.rows.appendChild(ui.toggleRow({ label: 'Give warnings', get: () => !D.cfg.off.includes('automod'), set: v => run('cfg', { off: v ? D.cfg.off.filter(x => x !== 'automod') : [...D.cfg.off, 'automod'], why: D.cfg.why }, v ? 'The auto mod is on' : 'The auto mod is off') }));
            for (const v of D.voice) a.rows.appendChild(ui.buttonsRow(v.n, v.ban > now ? 'Out of voice chat until ' + when(v.ban) : v.ban ? 'Was out until ' + when(v.ban) : `${v.s === 1 ? '1 warning' : v.s + ' warnings'}, the last one ${when(v.at)}${v.mute > now ? ', muted right now' : ''}`, [{ label: 'Take back', onClick: () => run('voice-undo', { id: v.id }, v.n + ' has a clean slate') }]));
            if (!D.voice.length) none(a, 'No warnings yet');
            el.appendChild(a);
        },
        news(el, ui) {
            const s = ui.section(F.newsId ? 'Change this post' : 'Write a post');
            s.rows.append(input('newsTitle', 'Title', '', 'maxlength="80"'), area('newsText', 'Text', 'Links turn into real links.'),
                ui.buttonsRow('', '', [...(F.newsId ? [{ label: 'Cancel', onClick: () => { F.newsId = F.newsTitle = F.newsText = ''; paint(); } }] : []), { label: F.newsId ? 'Save' : 'Post it', kind: 'go', onClick: async () => { if (await run('news', { id: F.newsId || '', title: F.newsTitle || '', text: F.newsText || '' }, 'Posted')) { F.newsId = F.newsTitle = F.newsText = ''; paint(); } } }]));
            el.appendChild(s);
            const m = ui.section('Short message', 'Pops up right now for everybody who is in a world.');
            m.rows.append(input('say', 'Message', '', 'maxlength="200"'), ui.buttonsRow('', '', [{ label: 'Send', kind: 'go', onClick: async () => { if (await run('say', { text: F.say || '' }, 'Sent')) { F.say = ''; paint(); } } }]));
            el.appendChild(m);
            const l = ui.section('Posts');
            for (const n of D.news) l.rows.appendChild(ui.buttonsRow(n.title, when(n.at), [{ label: 'Change', onClick: () => { F.newsId = n.id; F.newsTitle = n.title; F.newsText = n.text; paint(); } }, { label: 'Delete', kind: 'bad', onClick: () => run('news-del', { id: n.id }) }]));
            if (!D.news.length) none(l, 'Nothing posted yet');
            el.appendChild(l);
        },
        events(el, ui) {
            const win = D.events.find(e => e.id === F.winFor); if (win) { winners(el, ui, win); return; }
            const g = Y.game(), here = Y.inWorld() && Y.online.state.sid, s = ui.section('Start an event', 'Everybody with YetiClient who is in the world while it runs counts as being there. What they get is theirs to keep.');
            s.rows.append(input('evTitle', 'Name', '', 'maxlength="60"'), input('evText', 'What it is about', 'Shows in Yeti News.', 'maxlength="400"'),
                select('evWhere', 'Where', here ? '' : 'Join the world first to pick it.', [...(here ? [['here', 'The world I am in']] : []), ['all', 'Every world']]),
                select('evWait', 'Starts', '', [[0, 'Right now'], [10, 'In 10 minutes'], [30, 'In 30 minutes'], [60, 'In an hour'], [1440, 'Tomorrow at this time']]),
                select('evLong', 'Runs for', '', [[30, '30 minutes'], [60, '1 hour'], [180, '3 hours'], [1440, '1 day'], [4320, '3 days'], [10080, '1 week']]),
                gift('evItem', 'For everybody who is there'), colorPick('evColor', 'Badge color for everybody'), gift('evWin', 'For the winners', 'You pick them below once it is over.'),
                ui.buttonsRow('', '', [{ label: 'Start it', kind: 'go', onClick: async () => {
                    const inHere = F.evWhere === 'here' && here; let code = '', where = ''; try { code = inHere && g.serverInfo.accessControl !== 'private' && g.serverInfo.inviteCode || ''; where = inHere ? Y.strip(g.serverInfo.serverName).trim() : ''; } catch (e) {}
                    if (await run('event', { title: F.evTitle || '', text: F.evText || '', s: inHere ? here : '', code, where, wait: +F.evWait, minutes: +F.evLong, item: F.evItem || '', win: F.evWin || '', b: colorOf('evColor') }, 'The event is in Yeti News now')) { F.evTitle = F.evText = ''; paint(); }
                } }]));
            el.appendChild(s);
            const l = ui.section('Events');
            for (const e of D.events) { const on = e.to > Date.now(); l.rows.appendChild(ui.buttonsRow(e.title, `${on ? e.from > Date.now() ? 'Starts ' + when(e.from) : 'Until ' + when(e.to) : 'Over'}, ${e.s ? e.where || 'one world' : 'every world'}. ${e.n || 0} ${e.n === 1 ? 'was' : 'were'} there${e.won && e.won.length ? '. Won by ' + [...new Set(e.won.map(w => w[0]))].join(', ') : ''}`, [...(e.from < Date.now() ? [{ label: 'Winners', kind: e.win && !(e.won && e.won.length) && !on ? 'go' : '', onClick: () => { F.winFor = e.id; F.winItem = e.win || ''; F.winNames = []; F.winMore = ''; paint(); } }] : []), on ? { label: 'End it', onClick: () => run('event-end', { id: e.id }) } : { label: 'Delete', onClick: () => run('event-del', { id: e.id }) }])); }
            if (!D.events.length) none(l, 'No events yet');
            el.appendChild(l);
        },
        players(el, ui) {
            const s = ui.section('Give somebody something');
            s.rows.append(input('giveName', 'Player'), gift('giveItem', 'What they get'), colorPick('giveColor', 'Badge color'),
                ui.buttonsRow('', '', [{ label: 'Take everything back', onClick: () => run('give', { n: F.giveName || '', take: true }, 'Done') }, { label: 'Give', kind: 'go', onClick: () => run('give', { n: F.giveName || '', item: F.giveItem || '', b: colorOf('giveColor') }, 'Done') }]));
            el.appendChild(s);
            if (D.given && D.given.length) {
                const l = ui.section('Given by you');
                for (const o of D.given) l.rows.appendChild(ui.buttonsRow(o.n, [...o.items.map(x => Y.hub.nameOf(x).replace(/^the /, '')), ...(o.b ? ['a badge color'] : [])].join(', '), [{ label: 'Take back', onClick: () => { if (confirm(`Take everything back from ${o.n}?`)) run('give', { n: o.n, take: true }, 'Done'); } }]));
                el.appendChild(l);
            }
            const o = ui.section(`Online now (${D.players})`, 'Only players who turned Yeti Online on.');
            for (const w of D.online) o.rows.appendChild(h(`<div class="yt-post"><small>World ${esc(w.s)}</small><p>${esc(w.names.join(', '))}</p></div>`));
            if (!D.online.length) none(o, 'Nobody');
            el.appendChild(o);
            const d = ui.section('Delete what is stored', 'When a player or a parent asks for it. Deletes rewards, ratings, reports, suggestions, kits, Yeti+ with everything they made, and what they agreed to. A ban stays.');
            d.rows.append(input('forget', 'Player'), ui.buttonsRow('', '', [{ label: 'Delete', kind: 'bad', onClick: () => { if (F.forget && confirm(`Delete everything the server stores about ${F.forget}? This can't be undone.`)) run('forget', { n: F.forget }, 'Deleted'); } }]));
            el.appendChild(d);
        },
        terms(el, ui) {
            const t = D.terms, s = ui.section('Who agreed to the terms', t ? `${t.yes} agreed, ${t.no} took it back. It started with version 1.11.0, everybody gets asked again there.` : '');
            el.appendChild(s);
            if (!t) { none(s, 'The Yeti server doesn\'t have this list yet'); return; }
            if (!t.list.length) { none(s, 'Nobody yet'); return; }
            s.rows.append(input('termsName', 'Player'), select('termsWhat', 'Show', '', [['', 'Everybody'], ['yes', 'Agreed'], ['no', 'Took it back']]));
            const l = ui.section(''), find = s.rows.querySelector('input'), last = log => log[log.length - 1];
            const fill = () => {
                l.rows.innerHTML = '';
                const q = find.value.trim().toLowerCase(), all = t.list.filter(([n, log]) => n.toLowerCase().includes(q) && (!F.termsWhat || (F.termsWhat === 'yes') === !!last(log)[1]));
                for (const [n, log] of all.slice(0, 100)) {
                    const [at, v] = last(log), old = log.slice(0, -1).reverse(), said = ([x, k]) => (k ? 'agreed ' : 'took it back ') + when(x);
                    const row = ui.buttonsRow(n, `${v ? 'Agreed' : 'Took it back'} ${when(at)}${v && v < Y.legal.version ? ' to an older version' : ''}${old.length ? '. Before that: ' + old.map(said).join(', ') : ''}`, []);
                    if (!v) row.querySelector('small').style.color = '#ffb09f';
                    l.rows.appendChild(row);
                }
                if (!all.length) none(l, 'Nobody like that');
                if (all.length > 100) none(l, `And ${all.length - 100} more, type a name to find them`);
            };
            find.addEventListener('input', fill); fill(); el.appendChild(l);
        },
        client(el, ui) {
            const s = ui.section('Turn mods off for everybody', 'For when a Miniblox update breaks one. Players see your reason, and the mod comes back when you turn it on again here.');
            const off = new Set(D.cfg.off); if (F.offWhy === undefined) F.offWhy = D.cfg.why;
            s.rows.appendChild(input('offWhy', 'Reason', '', 'maxlength="160"'));
            const pick = h('<div class="yt-picks"></div>');
            for (const m of Y.mods.list().filter(m => !m.hiddenInMenu && !m.always).sort((a, b) => a.name.localeCompare(b.name))) { const b = h(`<button type="button" class="${off.has(m.id) ? 'on' : ''}">${esc(m.name)}</button>`); b.onclick = () => { if (off.has(m.id)) off.delete(m.id); else off.add(m.id); b.classList.toggle('on', off.has(m.id)); }; pick.appendChild(b); }
            s.rows.append(pick, ui.buttonsRow('', 'Marked ones are off.', [{ label: 'Save', kind: 'go', onClick: () => run('cfg', { off: [...off], why: F.offWhy || '' }, 'Saved') }]));
            el.appendChild(s);
            const r = ui.section(`Ratings (${D.ratings})`), at = Y.inWorld() && Y.online.place();
            r.rows.appendChild(ui.buttonsRow('Delete every rating of the server I am in', at || 'Join it first.', [{ label: 'Delete', kind: 'bad', disabled: !at, onClick: () => { if (confirm('Delete every rating of this server? This can\'t be undone.')) run('rate-del', { t: at }, 'Deleted'); } }]));
            el.appendChild(r);
        }
    };
    Y.menu.addPage({
        id: 'owner', label: 'Control Panel', icon: 'gear', color: '#4aa8ff', order: 94, group: 'about', show: mine,
        render(el, ui) {
            if (!D) {
                const s = ui.section('', 'Paste the owner key, the same one you set as OWNER_KEY on the server. It stays in this browser. Never show it to anybody.');
                const r = h('<div style="display:flex;gap:6.8px"><input class="yt-in" type="password" autocomplete="off" placeholder="Owner key" style="flex:1"><button type="button" class="yt-btn go">Open</button></div>'), i = r.querySelector('input');
                const go = async () => { const v = i.value.trim(); if (busy) return; if (!v) { err = 'Paste the key first'; paint(); return; } err = ''; KEY.v = v; if (await run('all')) { try { localStorage.setItem(SAVED, KEY.v); } catch (e) {} claimMe(); } };
                const b = r.querySelector('button'), say = busy ? slow ? 'The Yeti server was asleep and is starting, that takes about a minute...' : 'Opening...' : err;
                i.value = KEY.v; b.onclick = go; i.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
                i.disabled = b.disabled = busy;
                s.rows.appendChild(r); if (say) s.rows.appendChild(h(`<div class="yt-empty" style="opacity:.85;font-size:13px${busy ? '' : ';color:#ffb09f'}">${esc(say)}</div>`));
                el.appendChild(s);
                if (KEY.v && !busy && !err) queueMicrotask(() => { if (!busy && !D) run('all').then(claimMe); });
                return;
            }
            const open = D.reports.filter(r => !r.done).length, bugs = (D.bugs || []).filter(b => !b.done).length, ideas = (D.ideas || []).filter(i => !i.st).length, mods = (D.mods || []).filter(m => !m.st).length, bar = h('<div class="yt-bar" style="align-items:flex-start"><div class="yt-tabs" style="flex:1"></div><button type="button" class="yt-btn">Reload</button></div>');
            for (const [id, l] of [['reports', open ? `Reports (${open})` : 'Reports'], ['bugs', bugs ? `Bugs (${bugs})` : 'Bugs'], ['ideas', ideas ? `Suggestions (${ideas})` : 'Suggestions'], ['mods', mods ? `Community mods (${mods})` : 'Community mods'], ['plus', D.plus && D.plus.pics.some(p => !p.st) ? `Yeti+ (${D.plus.pics.filter(p => !p.st).length})` : 'Yeti+'], ['bans', 'Bans'], ['news', 'News'], ['events', 'Events'], ['players', 'Players'], ['terms', 'Terms'], ['client', 'Client']]) { const b = h(`<button type="button" class="${tab === id ? 'on' : ''}">${l}</button>`); b.onclick = () => { tab = id; Y.menu.refresh(); }; bar.firstChild.appendChild(b); }
            bar.lastChild.onclick = () => run('all'); el.appendChild(bar);
            if (!D.saved) { const w = ui.section(''); w.rows.appendChild(ui.buttonsRow('Nothing is being saved right now', D.error || 'The storage is not connected.', [])); el.appendChild(w); }
            TABS[tab](el, ui);
            el.appendChild(h('<div class="yt-foot" style="margin-top:14px"><a style="cursor:pointer;text-decoration:underline">Forget the key on this computer</a></div>')); el.lastChild.firstChild.onclick = () => { KEY.v = ''; D = null; try { localStorage.removeItem(SAVED); } catch (e) {} Y.menu.refresh(); };
        }
    });
})();
