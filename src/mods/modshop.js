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
    if (!Y || Y.modshop || !Y.hub) return;
    const { esc, h } = Y, HUB = Y.hub, CODE = 'yeti.mod.';
    const S = { list: null, wait: [], at: 0, state: '', mine: null, tab: 'all', find: '', busy: false };
    const mods = () => Y.data('cmods') || {}, keep = m => { Y.data('cmods', m); Y.store.save(); };
    const redo = () => HUB.repaint('modshop');

    const INSIDE = `const yeti=(()=>{let port;const fns={tick:[]},keys={},early=[],send=(a,b)=>port?port.postMessage([a,b]):early.push([a,b]);const y={me:{},saved:{},text:(t,o)=>send('text',{t:t==null?'':String(t),c:o&&o.color}),toast:t=>send('toast',String(t)),save:v=>{y.saved=v;send('save',v)},on:(e,f)=>{if(fns[e])fns[e].push(f)},key:(k,f)=>{keys[k]=f;send('key',k)}};self.onmessage=e=>{port=e.data.port;y.saved=e.data.saved||{};port.onmessage=m=>{const[a,b]=m.data;if(a==='tick'){y.me=b;try{for(const f of fns.tick)f(b)}finally{send('ok')}}else if(a==='key'&&keys[b])keys[b]()};self.onmessage=null;run();for(const x of early.splice(0))port.postMessage(x);send('ok')};return y})();`;
    const FRAME = `<!doctype html><meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval' blob:; worker-src blob:; webrtc 'block'"><script>onmessage=e=>{onmessage=null;const d=e.data,w=new Worker(URL.createObjectURL(new Blob([d.code],{type:'text/javascript'})));w.onerror=x=>{x.preventDefault();d.port2.postMessage(['error',(x.message||'It does not start')+(x.lineno>1?' (line '+(x.lineno-1)+')':'')])};w.postMessage({port:d.port,saved:d.saved},[d.port])}<\/script>`;
    const live = new Map();
    function stop(id, why) {
        const r = live.get(id); if (!r) return; live.delete(id);
        try { r.port.close(); r.err.close(); r.frame.remove(); } catch (e) {}
        if (!why) return;
        const all = mods(); if (all[id]) { all[id].on = false; all[id].err = why; keep(all); }
        if (r.test) S.err = why; Y.toast(`${r.name}: ${why}`, 6000); redo();
    }
    function start(id, name, code, test) {
        stop(id);
        const a = new MessageChannel(), b = new MessageChannel(), frame = document.createElement('iframe'), r = { id, name, test, frame, port: a.port1, err: b.port1, text: '', color: '', keys: new Set(), wait: Date.now(), n: 0, from: Date.now(), said: 0 };
        frame.setAttribute('sandbox', 'allow-scripts'); frame.style.display = 'none'; frame.srcdoc = FRAME;
        r.err.onmessage = e => stop(id, String(e.data[1]).replace(/^Uncaught /, '').slice(0, 200));
        r.port.onmessage = e => {
            const t = Date.now(), [what, v] = Array.isArray(e.data) ? e.data : [];
            if (t - r.from > 1000) { r.from = t; r.n = 0; } if (++r.n > 300) return stop(id, 'It did too much at once, so it was turned off');
            if (what === 'ok') r.wait = 0;
            else if (what === 'text' && v) { r.text = String(v.t).slice(0, 300); r.color = /^#[0-9a-f]{6}$/i.test(v.c) ? v.c : ''; }
            else if (what === 'toast' && t - r.said > 2000) { r.said = t; Y.toast(`${name}: ${String(v).slice(0, 120)}`); }
            else if (what === 'key' && typeof v === 'string' && r.keys.size < 20) r.keys.add(v.slice(0, 20));
            else if (what === 'save' && !test) { let s = ''; try { s = JSON.stringify(v) || ''; } catch (x) {} const all = mods(); if (s && s.length <= 4000 && all[id]) { all[id].saved = JSON.parse(s); keep(all); } }
        };
        frame.onload = () => { frame.onload = null; if (live.get(id) === r) frame.contentWindow.postMessage({ code: INSIDE + 'function run(){\n' + code + '\n}', port: a.port2, port2: b.port2, saved: (mods()[id] || {}).saved || {} }, '*', [a.port2, b.port2]); };
        live.set(id, r); document.body.appendChild(frame); box(id, name);
    }
    const boxes = new Set();
    function box(id, name) {
        if (boxes.has(id)) return; boxes.add(id);
        Y.hud.add({ id: 'cm-' + id, anchor: 'tl', order: 60, label: name, off: () => { const all = mods(); if (all[id]) { all[id].on = false; keep(all); } stop(id); redo(); },
            render: () => { const r = live.get(id); return r && r.text ? `<span style="white-space:pre-line${r.color ? ';color:' + r.color : ''}">${esc(r.text)}</span>` : null; } });
    }

    let frames = 0, fps = 0, second = 0, last = 0;
    Y.on('frame', () => {
        if (!live.size) return;
        const t = Date.now(); frames++; if (t - second >= 1000) { fps = Math.round(frames * 1000 / (t - second)); frames = 0; second = t; }
        if (t - last < 100) return; last = t;
        let me = null; if (Y.inWorld()) try { const g = Y.game(), p = g.player, r = n => Math.round(n * 100) / 100; me = { x: r(p.pos.x), y: r(p.pos.y), z: r(p.pos.z), yaw: r(p.yaw || 0), health: p.getHealth ? r(p.getHealth()) : 0, sneaking: !!(p.isSneaking && p.isSneaking()), world: Y.strip(g.serverInfo && g.serverInfo.serverName || ''), fps, cps: Y.stats ? Y.stats.cps() : 0 }; } catch (e) {}
        for (const [id, r] of [...live]) {
            if (r.wait) { if (t - r.wait > 8000 && !document.hidden) stop(id, 'It got stuck, so it was turned off'); continue; }
            if (me) { r.wait = t; r.port.postMessage(['tick', me]); }
        }
    });
    window.addEventListener('keydown', e => { if (e.repeat || !live.size || !Y.inWorld() || Y.typing() || Y.menu.isOpen()) return; for (const r of live.values()) if (r.keys.has(e.code)) r.port.postMessage(['key', e.code]); }, true);

    const codeOf = id => { try { return localStorage.getItem(CODE + id) || ''; } catch (e) { return ''; } };
    function turn(id, on) { const all = mods(), m = all[id]; if (!m) return; m.on = on; m.err = ''; keep(all); if (on) start(id, m.name, codeOf(id)); else stop(id); redo(); }
    function remove(id) { stop(id); const all = mods(); delete all[id]; keep(all); try { localStorage.removeItem(CODE + id); } catch (e) {} redo(); }
    async function install(m) {
        try {
            const r = await HUB.get('/mod?id=' + encodeURIComponent(m.id)), all = mods(), old = all[m.id] || {};
            try { localStorage.setItem(CODE + m.id, r.code); } catch (e) { Y.toast('Your browser has no room left for it'); return; }
            all[m.id] = { id: m.id, name: r.name, by: r.by, text: r.text, at: r.at, on: true, saved: old.saved }; keep(all); start(m.id, r.name, r.code); redo();
        } catch (e) { Y.toast(HUB.noAnswer(e)); }
    }
    async function load(force) {
        if (S.busy || !HUB.allowed() || !force && Date.now() - S.at < 60000) return;
        S.busy = true; S.at = Date.now();
        try {
            const r = await HUB.get('/mods'); S.list = r.mods; S.wait = r.wait; S.state = '';
            for (const id of Object.keys(mods())) if (!S.list.some(m => m.id === id) && !S.wait.includes(id)) { const all = mods(); if (all[id].on || !all[id].gone) { all[id].on = false; all[id].gone = true; all[id].err = 'This one was taken down'; keep(all); stop(id); } }
        } catch (e) { S.state = /404/.test(e.message) ? 'The Yeti server doesn\'t have these yet' : HUB.noAnswer(e); }
        S.busy = false; redo();
    }
    async function mine(path, body) {
        const r = await HUB.post(path, { k: Y.online.myKey(), ...body }).catch(e => ({ error: HUB.noAnswer(e) }));
        if (r.ok) { S.mine = r.mine; redo(); return true; }
        const WHY = { 'not open yet': 'Mods are closed right now', 'too short': 'It needs a name with 3 letters and some code', 'too big': 'That is too big, 60 KB is the most', 'name taken': 'There is a mod with that name already', full: 'That\'s the most you can have. Delete one first', 'name in use': 'Somebody else is using your name right now' };
        Y.toast(r.status === 429 ? 'That was a lot, try again later' : WHY[r.error] || r.error || 'That didn\'t work', 5000); return false;
    }

    const FIRST = `// Shows how far you walked
let last = null, walked = yeti.saved.walked || 0;

yeti.on('tick', me => {
  const step = last ? Math.hypot(me.x - last.x, me.z - last.z) : 0;
  if (step < 5) walked += step;   // more than that was a teleport
  last = me;
  yeti.text('Walked ' + Math.round(walked) + ' blocks');
});

yeti.key('KeyJ', () => { walked = 0; yeti.toast('Back to 0'); });
setInterval(() => yeti.save({ walked }), 5000);
`;
    const HELP = [['yeti.on(\'tick\', me => { })', 'Ten times a second. me has x, y, z, yaw, health, sneaking, world, fps and cps'], ['yeti.text(\'Hi\', { color: \'#8fe0a0\' })', 'Your box on the screen. Players can move it. Empty hides it'], ['yeti.key(\'KeyJ\', () => { })', 'When that key gets pressed in a world'], ['yeti.toast(\'Done\')', 'A short message'], ['yeti.save({ }) and yeti.saved', 'Is still there next time, up to 4 KB']];
    const draft = () => ({ name: '', text: '', code: FIRST, ...(Y.data('modDraft') || {}) });
    const STATE = { '': ['Waiting for Venin to look at it', '#ffe08a'], ok: ['Everybody can get it', '#8fe0a0'], no: ['Not approved', '#ffb09f'], off: ['Taken down', '#ffb09f'] };
    const date = t => new Date(t).toLocaleDateString([], { day: 'numeric', month: 'short', year: 'numeric' });

    const TABS = {
        all(el, ui) {
            load();
            const s = ui.section('', 'Venin reads every one before it gets in here. They can\'t reach your account or the internet.'), have = mods();
            const i = h('<input class="yt-in" type="text" placeholder="Search" style="width:100%;margin-bottom:7px">'); i.value = S.find; i.oninput = () => { S.find = i.value; fill(); }; s.rows.before(i);
            function fill() {
                s.rows.textContent = ''; const list = (S.list || []).filter(m => !q0() || (m.name + ' ' + m.by + ' ' + m.text).toLowerCase().includes(q0()));
                for (const m of list) { const old = have[m.id], up = old && old.at !== m.at; s.rows.appendChild(ui.buttonsRow(m.name, `From ${m.by}, ${date(m.at)}. ${m.text}`, [old && !up ? { label: 'You have it', disabled: true } : { label: up ? 'Update' : 'Get it', kind: 'go', onClick: () => install(m) }])); }
                if (!list.length) s.rows.appendChild(h(`<div class="yt-empty">${esc(S.list ? q0() ? 'Nothing found' : 'No mods yet. Yours could be the first' : S.state || 'Loading...')}</div>`));
            }
            const q0 = () => S.find.trim().toLowerCase(); fill(); el.appendChild(s);
        },
        have(el, ui) {
            const s = ui.section('', 'Right-click a box on the screen to turn it off. Move them under Edit HUD.'), all = Object.values(mods());
            for (const m of all) {
                const r = ui.buttonsRow(m.name, `From ${m.by}`, [...(m.gone ? [] : [{ label: m.on ? 'Turn off' : 'Turn on', kind: m.on ? '' : 'go', onClick: () => turn(m.id, !m.on) }]), { label: 'Remove', kind: 'bad', onClick: () => { if (confirm(`Remove ${m.name}?`)) remove(m.id); } }]);
                if (m.err) r.querySelector('.yt-l').appendChild(h(`<small style="color:#ffb09f">${esc(m.err)}</small>`)); s.rows.appendChild(r);
            }
            if (!all.length) s.rows.appendChild(h('<div class="yt-empty">You have none yet</div>')); el.appendChild(s);
        },
        make(el, ui) {
            const d = draft(), put = (k, v) => Y.data('modDraft', { ...draft(), [k]: v }), s = ui.section('Your mod', 'Written in JavaScript. It can show things and react to keys, but not play for you.');
            const line = (k, label, more) => { const r = h(`<div class="yt-row"><div class="yt-l"><b>${label}</b></div><input class="yt-in" type="text" ${more}></div>`), i = r.querySelector('input'); i.value = d[k]; i.oninput = () => put(k, i.value); return r; };
            const a = h('<textarea class="yt-in" spellcheck="false" style="width:100%;height:270px;box-sizing:border-box;resize:vertical;font:12.5px/1.5 Consolas,Menlo,monospace;letter-spacing:0;white-space:pre;tab-size:2"></textarea>'); a.value = d.code; a.oninput = () => put('code', a.value);
            a.onkeydown = e => { e.stopPropagation(); if (e.key === 'Tab') { e.preventDefault(); a.setRangeText('  ', a.selectionStart, a.selectionEnd, 'end'); a.oninput(); } };
            const on = live.has('test'); if (S.err && !on) s.rows.appendChild(h(`<div class="yt-foot" style="color:#ffb09f">${esc(S.err)}</div>`));
            s.rows.append(line('name', 'Name', 'maxlength="40" style="width:230px"'), line('text', 'What it does', 'maxlength="300" style="width:330px"'), a, ui.buttonsRow(on ? 'It\'s running' : 'Try it', on ? 'Join a world to see it.' : 'Only for you, nothing gets sent.', [{ label: on ? 'Stop' : 'Start', kind: on ? '' : 'go', onClick: () => { S.err = ''; if (on) stop('test'); else start('test', draft().name || 'Your mod', draft().code, true); redo(); } }]),
                ui.buttonsRow('Share it', 'Venin reads it first. The same name again sends a new version.', [{ label: 'Send', kind: 'go', onClick: async () => { const x = draft(), n = Y.online.name(); if (!n) return Y.toast('Join a world first, so it knows your name'); if (await mine('/mod', { n, name: x.name, text: x.text, code: x.code })) Y.toast('Sent! Venin looks at it first', 5000); } }]));
            el.appendChild(s);
            const c = ui.section('What you can use'); for (const [x, y] of HELP) c.rows.appendChild(h(`<div style="margin:5px 2px;font-size:12.6px;line-height:1.45"><code style="font-family:Consolas,Menlo,monospace;letter-spacing:0;color:#9fe0ff;user-select:text">${esc(x)}</code><br>${esc(y)}</div>`)); el.appendChild(c);
            if (!S.mine) { S.mine = []; mine('/mods-mine', {}); }
            if (S.mine.length) {
                const m = ui.section('What you sent'); el.appendChild(m);
                for (const x of S.mine) { const [say, color] = STATE[x.st] || STATE[''], r = ui.buttonsRow(x.name, '', [{ label: 'Delete', kind: 'bad', onClick: () => { if (confirm(`Delete ${x.name}? Players who have it lose it too.`)) mine('/mod-del', { id: x.id }); } }]); r.querySelector('.yt-l').appendChild(h(`<small style="color:${color}">${esc(say + (x.re ? ': ' + x.re : ''))}</small>`)); m.rows.appendChild(r); }
            }
        }
    };
    Y.menu.addPage({
        id: 'modshop', label: 'Community Mods', icon: 'users', color: '#8fd8ff', group: 'mods', order: 7,
        render(el, ui) {
            if (!HUB.allowed()) return HUB.locked(el, ui, 'Mods from other players');
            const bar = h('<div class="yt-bar"><div class="yt-tabs"></div></div>');
            for (const [id, label] of [['all', 'All mods'], ['have', 'Yours'], ['make', 'Make one']]) { const b = h(`<button type="button"${S.tab === id ? ' class="on"' : ''}>${label}</button>`); b.onclick = () => { S.tab = id; Y.menu.refresh(); }; bar.firstChild.appendChild(b); }
            el.appendChild(bar); TABS[S.tab](el, ui);
        }
    });
    let begun = false;
    Y.on('tick', () => {
        if (begun || !Y.inWorld()) return; begun = true;
        const on = Object.values(mods()).filter(m => m.on && !m.gone); for (const m of on) { const c = codeOf(m.id); if (c) start(m.id, m.name, c); }
        if (on.length) load(true);
    });
    Y.modshop = { S, live, start, stop, install, load };
})();
