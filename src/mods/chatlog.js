/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// Chat Log: keeps the chat of every world you were in, on your own computer.
// A line only goes into a list when it comes in. Every few seconds, when the browser has nothing to do, that list is
// written to the browser's database in one piece, so there is no work while you play.
(function () {
    'use strict';
    const Y = window.__YETI__;
    if (!Y || Y.chatlog) return;
    const { esc, h } = Y;
    const DAY = 86400000, SHOWN = 250, FLUSH = 6458;
    const dayOf = t => { const d = new Date(t); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
    const clock = t => new Date(t).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

    // one record is a few seconds of chat from one world: { day, at, w: visit, name: world, l: [[time, text, is a player], ...] }
    let opened = null;
    const db = () => opened || (opened = new Promise((res, rej) => {
        const r = indexedDB.open('yeti-chat', 1);
        r.onupgradeneeded = () => { const s = r.result.createObjectStore('chat', { keyPath: 'id', autoIncrement: true }); s.createIndex('day', 'day'); s.createIndex('at', 'at'); };
        r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); opened = null; }; res(r.result); };
        r.onerror = () => rej(r.error);
    }).catch(e => { opened = null; throw e; }));
    const run = async (mode, f) => {
        const d = await db();
        return new Promise((res, rej) => { const t = d.transaction('chat', mode), out = f(t.objectStore('chat')); t.oncomplete = () => res(out && 'result' in out ? out.result : undefined); t.onerror = t.onabort = () => rej(t.error); });
    };

    let lines = [], visit = 0, world = '', timer = 0, full = false;
    const worldName = () => { try { const i = Y.game().serverInfo; return Y.strip(i.serverName || '') || i.minigameId || 'World'; } catch (e) { return 'World'; } };
    function save() {
        clearTimeout(timer); timer = 0;
        if (!lines.length) return Promise.resolve();
        const byDay = new Map(); for (const l of lines) { const d = dayOf(l[0]); byDay.has(d) ? byDay.get(d).push(l) : byDay.set(d, [l]); }
        const recs = [...byDay].map(([day, l]) => ({ day, at: l[0][0], w: visit, name: world, l }));
        lines = [];
        return run('readwrite', s => { for (const r of recs) s.add(r); }).then(() => { full = false; }, e => { full = true; Y.WARN('chat log', e); });
    }
    const idle = window.requestIdleCallback ? f => requestIdleCallback(f, { timeout: 4000 }) : f => setTimeout(f, 0);   // Safari doesn't have it
    function heard(m) {
        if (!mod._on || !m || m.yeti || typeof m.text !== 'string' || !m.text.trim()) return;
        const player = !!m.from;
        if (!player && !mod.o.system) return;
        if (!visit) { visit = Date.now(); world = worldName(); }
        lines.push([Date.now(), m.text.replace(/\\(?:cmd:|https?:|\/\/)[^\\]*\\/g, '').slice(0, 500), player ? 1 : 0]);
        if (!timer) timer = setTimeout(() => idle(save), FLUSH);
    }
    function hook() {
        const g = Y.game(), c = g && g.chat;
        if (!c || c.__ytLog || typeof c.addChat !== 'function') return;
        const orig = c.addChat;
        Object.defineProperty(c, '__ytLog', { value: true });
        c.addChat = function (m) {
            const r = orig.apply(this, arguments);
            // only what Miniblox really shows. Messages from players you blocked never get into its list
            try { const l = this.log[this.log.length - 1]; if (l && m && l.text === m.text) heard(m); } catch (e) { /* not worth breaking the chat */ }
            return r;
        };
    }
    Y.on('tick', hook);
    Y.on('join', () => { save(); visit = Date.now(); world = worldName(); });
    Y.on('leave', () => { save(); visit = 0; });
    addEventListener('pagehide', save);
    document.addEventListener('visibilitychange', () => { if (document.hidden) save(); });
    async function clean() {
        const days = +mod.o.keep; if (!days) return;
        const old = IDBKeyRange.upperBound(Date.now() - days * DAY);
        await run('readwrite', s => { s.index('at').openCursor(old).onsuccess = e => { const c = e.target.result; if (c) { c.delete(); c.continue(); } }; });
    }

    // the page
    let day = dayOf(Date.now()), find = '', more = SHOWN, only = false, turn = 0;
    const days = async () => { const out = []; await run('readonly', s => { s.index('day').openKeyCursor(null, 'prevunique').onsuccess = e => { const c = e.target.result; if (c) { out.push(c.key); c.continue(); } }; }); return out; };
    const readDay = d => run('readonly', s => s.index('day').getAll(d));
    async function search(q, mine) {
        const out = []; let n = 0;
        await run('readonly', s => {
            s.index('at').openCursor(null, 'prev').onsuccess = e => {
                const c = e.target.result; if (!c || mine !== turn || n >= SHOWN) return;
                const l = c.value.l.filter(x => (!only || x[2]) && Y.strip(x[1]).toLowerCase().includes(q));
                if (l.length) { n += l.length; out.unshift(Object.assign({}, c.value, { l })); }
                c.continue();
            };
        });
        return out;
    }
    // records of the same visit go together
    function visits(recs) {
        const out = [];
        for (const r of recs) { const last = out[out.length - 1], l = only ? r.l.filter(x => x[2]) : r.l; if (!l.length) continue; if (last && last.w === r.w && last.day === r.day) last.l.push(...l); else out.push({ w: r.w, day: r.day, name: r.name, l: l.slice() }); }
        return out;
    }
    const plain = v => v.map(x => `${x.name}, ${x.day}\n` + x.l.map(l => `[${clock(l[0])}] ${Y.strip(l[1])}`).join('\n')).join('\n\n');
    const CSS = `
/* YetiClient, (c) 2026 Venin. All rights reserved. */
.yt-cl{border:2px solid rgba(255,255,255,.12);background:rgba(0,0,0,.35);padding:8px 10px;max-height:min(430px,56vh);overflow:auto;font-size:13px;line-height:1.55;letter-spacing:.5px;user-select:text}
.yt-cl h4{margin:12px 0 4px;font-weight:normal;font-size:12px;letter-spacing:.9px;opacity:.75}
.yt-cl h4:first-child{margin-top:0}
.yt-cl p{margin:0;overflow-wrap:anywhere}
.yt-cl p i{font-style:normal;opacity:.5;margin-right:8px}
.yt-cl button{margin:4px 0 8px}`;
    function render(el, ui) {
        if (!document.getElementById('yt-cl-css')) { const s = document.createElement('style'); s.id = 'yt-cl-css'; s.textContent = CSS; document.head.appendChild(s); }
        if (!mod._on) el.append(ui.buttonsRow('The chat log is off', 'Nothing new is saved until you turn it on.', [{ label: 'Turn on', kind: 'go', onClick: () => { Y.mods.setOn(mod, true); Y.menu.refresh(); } }]));
        if (full) el.append(h('<p class="yt-d">Your browser has no space left for the chat log. Delete some days or free up space on your disk.</p>'));
        const bar = h(`<div class="yt-bar" style="margin-top:8px"><button class="yt-btn" type="button" title="Day before">&lt;</button><span style="min-width:132px;text-align:center"></span><button class="yt-btn" type="button" title="Day after">&gt;</button><span class="yt-sp"></span><input class="yt-in" type="text" style="width:210px" maxlength="60" spellcheck="false" placeholder="Search all days"></div>`);
        const [back, next] = bar.querySelectorAll('button'), label = bar.querySelector('span'), box = bar.querySelector('input'), list = h('<div class="yt-cl"></div>');
        let shown = [], known = [];
        async function fill() {
            const mine = ++turn, q = find.trim().toLowerCase();
            try {
                await save(); known = await days();
                const v = visits(q ? await search(q, mine) : await readDay(day)); if (mine !== turn || !list.isConnected) return;
                shown = v;
                const today = dayOf(Date.now()), all = v.reduce((n, x) => n + x.l.length, 0); let skip = Math.max(0, all - more);
                label.textContent = q ? 'All days' : day === today ? 'Today' : new Date(day + 'T12:00').toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });
                back.disabled = !!q || !known.some(d => d < day); next.disabled = !!q || day >= today;
                // Streamer Mode only knows who is here now, so tell it who wrote these
                if (Y.learnName && Y.mods.isOn('streamer')) for (const x of v) for (const y of x.l) { const n = y[2] && /^(?:\[[^\]]*\]\s*|\([^)]*\)\s*)*([\w.]{3,32})\s*[:>»]/.exec(Y.strip(y[1])); if (n) Y.learnName(n[1]); }
                list.textContent = '';
                if (!all) { list.append(h(`<div class="yt-empty">${q ? 'Nothing found.' : mod._on ? 'No chat saved on this day.' : 'Nothing saved.'}</div>`)); return; }
                if (skip) { const b = h('<button class="yt-btn" type="button">Show older lines</button>'); b.onclick = () => { more += SHOWN * 2; fill(); }; list.append(b); }
                for (const x of v) {
                    if (skip >= x.l.length) { skip -= x.l.length; continue; }
                    const l = x.l.slice(skip); skip = 0;
                    list.append(h(`<h4>${esc(Y.mask(x.name))}${q ? ', ' + esc(new Date(x.day + 'T12:00').toLocaleDateString()) : ''}</h4>`));
                    const part = document.createElement('div'); part.innerHTML = l.map(y => `<p><i>${clock(y[0])}</i>${Y.fmt(Y.mask(y[1]))}</p>`).join(''); list.append(part);
                }
                if (more === SHOWN) list.scrollTop = list.scrollHeight;
            } catch (e) { Y.WARN('chat log', e); list.textContent = ''; list.append(h('<div class="yt-empty">Your browser didn\'t let the chat log open its storage.</div>')); }
        }
        const step = d => { const t = dayOf(Date.now()), l = [...new Set([t, ...known])].sort(), at = d < 0 ? l.filter(x => x < day).pop() : l.find(x => x > day); if (at) { day = at; more = SHOWN; fill(); } };
        back.onclick = () => step(-1); next.onclick = () => step(1);
        box.value = find; let wait = 0;
        box.oninput = () => { find = box.value; more = SHOWN; clearTimeout(wait); wait = setTimeout(fill, 250); };
        el.append(bar, list);
        el.append(ui.toggleRow({ label: 'Only show what players said', get: () => only, set: v => { only = v; fill(); } }));
        const sure = (b, fn) => { const s = b.querySelector('span'); if (!b.sure) { b.sure = s.textContent; s.textContent = 'Really delete?'; setTimeout(() => { if (b.sure) { s.textContent = b.sure; b.sure = ''; } }, 4000); return; } s.textContent = b.sure; b.sure = ''; fn(); };
        el.append(ui.buttonsRow('', '', [
            { label: 'Copy', icon: 'paper', onClick: () => { if (!shown.length) return; navigator.clipboard.writeText(plain(shown)).then(() => Y.toast('Copied'), () => Y.toast('Your browser blocked that')); } },
            { label: 'Save as file', icon: 'down', onClick: () => { if (!shown.length) return; const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([plain(shown).replace(/\n/g, '\r\n')], { type: 'text/plain' })); a.download = `miniblox-chat-${find.trim() ? 'search' : day}.txt`; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); } },
            { label: 'Delete this day', icon: 'bin', onClick: b => sure(b, () => run('readwrite', s => { s.index('day').openCursor(day).onsuccess = e => { const c = e.target.result; if (c) { c.delete(); c.continue(); } }; }).then(fill)) },
            { label: 'Delete everything', icon: 'bin', kind: 'bad', onClick: b => sure(b, () => { lines = []; run('readwrite', s => s.clear()).then(fill); }) }
        ]));
        const set = ui.section('Settings'); set.style.marginTop = '14px';
        ui.optionRows(mod, set.rows, l => l !== 'On');
        el.append(set);
        fill();
    }
    const mod = Y.define({
        id: 'chatlog', name: 'Chat Log', icon: 'chat', cat: 'utility', defaultOn: false, page: 'chatlog',
        desc: 'Saves the chat on your computer, so you can read and search it later.',
        options: [
            { id: 'keep', label: 'Delete old chat after', type: 'select', choices: [['1', '1 day'], ['7', '1 week'], ['30', '1 month'], ['90', '3 months'], ['365', '1 year'], ['0', 'Never']], def: '30' },
            { id: 'system', label: 'Save joins, deaths and other messages too', type: 'bool', def: true }
        ],
        disable() { save(); }, onOption() { clean().catch(() => {}); }
    });
    Y.menu.addPage({ id: 'chatlog', label: 'Chat Log', icon: 'chat', color: '#c9d2e0', order: 41, render });
    setTimeout(() => idle(() => clean().catch(e => Y.WARN('chat log', e))), 22194);
    Y.chatlog = { save, heard, readDay, days, search, visits, clean, mod };
})();
