/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// Yeti News, events and server ratings. All of it goes over the Yeti server (online.js), so nothing is
// loaded or sent before somebody agreed to the terms.
(function () {
    'use strict';
    const Y = window.__YETI__;
    if (!Y || Y.hub || !Y.online) return;
    const { esc, h, clamp } = Y;
    const G = () => Y.game();
    const allowed = () => (!Y.legal || Y.legal.ok()) && Y.mods.isOn('online') && !!Y.online.address();
    const H = { news: [], events: [], off: [], why: '', at: 0, stars: {}, starsAt: 0, starsState: '', state: '' };
    const onPage = id => { try { return Y.menu.isOpen() && Y.menu.page && Y.menu.page.id === id; } catch (e) { return false; } };
    const repaint = id => { if (onPage(id)) { Y.menu._keepScroll = true; Y.menu.refresh(); } };
    // The server falls asleep when nobody plays, and starting it again takes a minute. Without a limit a request to a
    // server that never wakes up would wait forever
    const WAIT = 90000, noAnswer = e => e && e.name === 'TimeoutError' ? 'The Yeti server doesn\'t answer. Try again in a few minutes' : 'Could not reach the Yeti server';
    async function get(path) {
        const r = await fetch(Y.online.address() + path, { credentials: 'omit', signal: AbortSignal.timeout(WAIT) });
        if (!r.ok) throw new Error('The Yeti server said ' + r.status);
        return r.json();
    }
    async function post(path, body, quiet) {
        const slow = quiet ? 0 : setTimeout(() => Y.toast('The Yeti server is waking up, give it a minute', 6000), 4000);
        try {
            const r = await fetch(Y.online.address() + path, { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify(body), credentials: 'omit', signal: AbortSignal.timeout(WAIT) }), j = await r.json().catch(() => ({}));
            return { ok: r.ok, status: r.status, ...j };
        } finally { clearTimeout(slow); }
    }

    async function load() {
        if (!allowed()) return;
        try {
            const j = await get('/hub'); H.at = Date.now(); H.state = 'ok';
            H.news = (j.news || []).filter(n => n && n.title); H.events = (j.events || []).filter(e => e && e.title); H.off = j.off || []; H.why = j.why || '';
            applyOff();
        } catch (e) { H.state = 'error'; }
        repaint('news'); Y.emit('hub');
    }
    async function loadStars(now) {
        if (!allowed() || !now && Date.now() - H.starsAt < 600000) return;
        H.starsAt = Date.now(); H.starsState = 'loading';
        const show = () => { repaint('ratings'); if (Y.mainMenu) Y.mainMenu.sync(); };
        const slow = setTimeout(() => { H.starsState = 'slow'; show(); }, 4000);
        try { H.stars = await get('/ratings'); H.starsState = 'ok'; await findPages().catch(() => {}); } catch (e) { H.starsState = 'error'; H.starsAt = Date.now() - 540000; }   // again in a minute
        clearTimeout(slow); show();
    }
    // the server sleeps when nobody plays, so the first try can take a minute
    let first = false;
    setInterval(() => {
        if (document.hidden || !allowed()) return;
        if (!first) { first = true; load(); loadStars(); return; }
        const old = Date.now() - H.at; if (old > 900000 || H.state === 'error' && old > 90000) { H.at = Date.now(); load(); }
        if (!Y.inWorld()) loadStars();
    }, 3000);
    Y.on('hub-changed', () => setTimeout(load, 200 + Math.random() * 4000));   // not everybody at once
    Y.on('say', t => Y.toast('Yeti News: ' + t, 9000));

    // a mod that a Miniblox update broke can be turned off for everybody until there's a fix. It comes back by itself
    function applyOff() {
        const mine = (Y.data('offByServer') || []).slice();
        for (const id of H.off) {
            const m = Y.mods.get(id); if (!m || !m._on || m.always) continue;
            Y.mods.setOn(m, false); if (!mine.includes(id)) mine.push(id);
            Y.toast(m.name + ' is turned off for now' + (H.why ? ': ' + H.why : ''), 6000);
        }
        for (const id of mine.slice()) if (!H.off.includes(id)) { mine.splice(mine.indexOf(id), 1); const m = Y.mods.get(id); if (m && !m._on) Y.mods.setOn(m, true); }
        Y.data('offByServer', mine);
    }
    Y.on('mod', (m, on) => { if (on && allowed() && H.off.includes(m.id)) setTimeout(applyOff, 0); });

    // what you got from events
    const OWNER = new Set(['shinyyeti', 'shinyyetiv2']);
    const gifts = () => [...(Y.cosmetics ? Y.cosmetics.event : []), ...(Y.emotes ? Y.emotes.list.filter(e => e.group === 'event').map(e => ({ id: e.id, name: e.name, kind: 'emote' })) : [])];
    // the owner has everything. There's no name in the main menu, so remember who it was last
    const isOwner = () => { const n = Y.online.myName().toLowerCase(); if (n && !!Y.data('isOwner') !== OWNER.has(n)) Y.data('isOwner', OWNER.has(n)); return n ? OWNER.has(n) : !!Y.data('isOwner'); };
    const has = id => (Y.data('earned') || []).includes(id) || isOwner();
    // with Yeti Online on this happens by itself
    const claimRow = ui => Y.mods.isOn('online') && Y.online.shows('share') ? null : ui.buttonsRow('Did you win something?', 'With Yeti Online off, your client doesn\'t hear about it. This asks the Yeti server once, with your player name. Only you will see what you wear.', [{ label: 'Look', kind: 'go', onClick: Y.online.mine }]);
    const nameOf = id => { const e = gifts().find(x => x.id === id); return e ? 'the ' + e.name.replace(/^The /, '') + ' ' + e.kind : 'something new'; };
    Y.on('me', j => {
        if (!('items' in j)) return;   // a server from before events, or one that just woke up
        const had = Y.data('earned'), now = j.items || [], won = j.won || [];
        Y.data('myBadge', j.b || ''); Y.data('earned', now);
        for (const w of won) Y.toast(`${w.title}: you got ${[w.item && nameOf(w.item), w.b && 'a new badge color'].filter(Boolean).join(' and ')}`, 9000);
        const more = had ? now.filter(id => !had.includes(id) && !won.some(w => w.item === id)) : [];
        if (more.length) Y.toast(`You got ${more.map(nameOf).join(', ').replace(/, ([^,]*)$/, ' and $1')}! Look on the ${/emote$/.test(nameOf(more[0])) ? 'Emotes' : 'Cosmetics'} page`, 9000);
        if (!had || had.length !== now.length || more.length) Y.emit('earned');
        if (j.won && Y.badges) Y.badges.refresh();
    });
    Y.on('banned', b => {
        const until = b.until ? 'until ' + new Date(b.until).toLocaleString([], { dateStyle: 'medium', timeStyle: 'short' }) : 'for good';
        const key = b.until + b.why; if (Y.data('banSaid') === key) return; Y.data('banSaid', key);
        Y.offer({ title: 'You can\'t use the online parts of YetiClient ' + until, text: (b.why ? 'Reason: ' + b.why + '. ' : '') + 'Everything else still works. If you think this is a mistake, ask on the Discord.', actions: [{ label: 'Discord', onClick: () => Y.menu.open('discord') }, { label: 'OK', kind: 'go' }] });
    });

    const css = document.createElement('style');
    css.textContent = `
.yt-post{padding:11px 13px 12px;background:rgba(255,255,255,.06);border:2px solid rgba(255,255,255,.1);font-size:13px;line-height:1.55;letter-spacing:.5px}
.yt-post b{display:block;font-weight:normal;font-size:15px;letter-spacing:.8px}
.yt-post small{font-size:11.5px;opacity:.6}
.yt-post p{margin:6px 0 0;white-space:pre-wrap;overflow-wrap:anywhere;color:rgba(255,255,255,.86);user-select:text}
.yt-post a{color:#8fd8d2;text-decoration:underline}
.yt-post .yt-btn{margin-top:9px}
.yt-post .yt-row{margin-top:10px;padding:0;background:none;border:0;gap:8px}
.yt-post .yt-row .yt-btn{margin-top:0}
.yt-stars{display:inline-flex;gap:3px;flex:none}
.yt-stars button{all:unset;cursor:pointer;padding:2px;line-height:0;opacity:.28}
.yt-stars button.on{opacity:1}
.yt-picks{display:flex;flex-wrap:wrap;gap:6px;padding:10px 13px;background:rgba(255,255,255,.06);border:2px solid rgba(255,255,255,.1)}
.yt-picks button{all:unset;box-sizing:border-box;cursor:pointer;padding:4px 9px;border:2px solid rgba(255,255,255,.2);font-size:12.4px;letter-spacing:.6px}
.yt-picks button:hover{background:rgba(255,255,255,.1)}
.yt-picks button.on{background:rgba(20,184,166,.35);border-color:rgba(255,255,255,.4)}
.yt-star1{display:inline-flex;align-items:center;gap:5px;white-space:nowrap}
.titleTile .yt-tilestar{position:absolute;left:6px;top:6px;padding:2px 6px;background:rgba(10,12,20,.75);font:12px 'Miniblox-Regular',sans-serif;color:#fff;display:flex;align-items:center;gap:4px;z-index:2;pointer-events:none}
.yt-rated{width:100%;font-family:'Miniblox-Regular',sans-serif;color:#fff}
.yt-rh{display:flex;align-items:center;gap:8px;margin:0 0 10px;font-size:14px;letter-spacing:1px;text-transform:uppercase;text-shadow:0 1px 3px rgba(0,0,0,.9)}
.yt-rh b{font-weight:normal;flex:1}
.yt-rh button{all:unset;cursor:pointer;font-size:12px;opacity:.8}
.yt-rh button:hover{opacity:1;text-decoration:underline}
.yt-rg{display:grid;grid-template-columns:repeat(auto-fill,minmax(178px,1fr));gap:12px}
.yt-rt{position:relative;box-sizing:border-box;border:2px solid #fff;border-radius:8px;overflow:hidden;cursor:pointer;background:#1b1e24 center/cover no-repeat;transition:transform .18s ease,border-color .18s ease}
.yt-rt:hover{transform:translateY(-3px);border-color:#14b8a6}
.yt-rt b{position:absolute;left:9px;right:9px;bottom:8px;font-weight:normal;font-size:14px;line-height:1.15;letter-spacing:1px;text-shadow:0 1px 2px rgba(0,0,0,.8);overflow-wrap:anywhere}
.yt-rt span,.yt-rt em{position:absolute;top:6px;height:17px;padding:0 6px;display:flex;align-items:center;gap:4px;background:rgba(0,0,0,.6);border:1px solid rgba(255,255,255,.25);font-size:12px;font-style:normal}
.yt-rt span{left:6px}.yt-rt em{right:6px}.yt-rt i{font-style:normal;opacity:.7}`;
    (document.head || document.documentElement).appendChild(css);
    const ago = t => { const m = (Date.now() - t) / 60000; return m < 60 ? Math.max(1, Math.round(m)) + ' min ago' : m < 1440 ? Math.round(m / 60) + ' h ago' : new Date(t).toLocaleDateString([], { day: 'numeric', month: 'long', year: 'numeric' }); };
    const link = s => esc(s).replace(/https:\/\/[^\s<]*[^\s<.,:;)]/g, u => `<a href="${u}" target="_blank" rel="noopener noreferrer">${u.replace(/^https:\/\//, '').replace(/\/$/, '')}</a>`);
    function locked(el, ui, what) {
        const s = ui.section('');
        s.rows.appendChild(ui.buttonsRow(what, Y.mods.isOn('online') ? 'This runs over the Yeti server, so you have to agree to the terms first.' : 'It needs the Yeti Online mod.', [
            Y.mods.isOn('online') ? { label: 'Read and agree', kind: 'go', onClick: () => Y.menu.open('legal') } : { label: 'Turn it on', kind: 'go', onClick: () => { Y.mods.setOn(Y.mods.get('online'), true); Y.menu.refresh(); } }]));
        el.appendChild(s);
    }

    // news
    const unseen = () => { const seen = Y.data('newsSeen') || 0; return H.news.filter(n => n.at > seen).length; };
    Y.menu.addPage({
        id: 'news', get label() { const n = unseen(); return n ? `Yeti News (${n})` : 'Yeti News'; }, title: 'Yeti News', icon: 'news', color: '#ffb454', order: 47,
        render(el, ui) {
            if (!allowed()) { locked(el, ui, 'News and events'); return; }
            if (Date.now() - H.at > 60000 && H.state !== 'loading') { H.state = 'loading'; load(); }
            if (H.events.length) {
                const s = ui.section('Events');
                for (const e of H.events) {
                    const soon = e.from > Date.now(), level = id => Y.rarity.of('', id), prize = id => `${esc(nameOf(id))} <span style="color:${level(id).color}">(${level(id).name})</span>`, gets = [e.item && prize(e.item), e.b && 'a badge color'].filter(Boolean).join(' and '), t = x => new Date(x).toLocaleString([], { weekday: 'short', hour: '2-digit', minute: '2-digit' });
                    const p = h(`<div class="yt-post"><b>${esc(e.title)}</b><small>${soon ? 'Starts ' + esc(t(e.from)) : 'Until ' + esc(t(e.to))}${e.any ? ', in every world' : e.where ? ', in ' + esc(e.where) : ''}</small>${e.text ? `<p>${link(e.text)}</p>` : ''}<p>${gets ? `You get ${gets}${e.b ? ` <span class="yt-star1">${Y.icon('yeti', '#' + e.b, 14)}</span>` : ''}` : ''}${e.win ? `${gets ? '. ' : ''}Winners get ${prize(e.win)}` : ''}</p></div>`);
                    if (e.code && !soon) { const b = h('<button type="button" class="yt-btn go">Join</button>'); b.onclick = () => { location.href = '/join/' + encodeURIComponent(e.code); }; p.appendChild(b); }
                    s.rows.appendChild(p);
                }
                el.appendChild(s);
            }
            const s = ui.section(H.events.length ? 'News' : '');
            for (const n of H.news) s.rows.appendChild(h(`<div class="yt-post"><b>${esc(n.title)}</b><small>${esc(ago(n.at))}</small>${n.text ? `<p>${link(n.text)}</p>` : ''}</div>`));
            if (!H.news.length) s.rows.appendChild(h(`<div class="yt-empty">${H.state === 'ok' ? 'No news yet' : H.state === 'error' ? 'Could not reach the Yeti server. It wakes up in about a minute.' : 'Loading...'}</div>`));
            el.appendChild(s);
            if (H.news.length) Y.data('newsSeen', Math.max(...H.news.map(n => n.at)));
        }
    });
    Y.nav.add({ id: 'yeti-news', label: 'Yeti News', icon: 'news', color: '#8fd8ff', order: 12, underNews: true, get n() { return unseen() + H.events.filter(e => e.from < Date.now()).length || ''; }, onClick: () => Y.menu.open('news') });

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    // ratings
    const TAGS = [['fun', 'Really fun'], ['friendly', 'Nice people'], ['pretty', 'Looks great'], ['smooth', 'Runs smoothly'], ['fair', 'Fair'], ['beginner', 'Good for beginners'], ['laggy', 'Laggy'], ['empty', 'Too empty'], ['unfair', 'Unfair'], ['rude', 'Rude people'], ['confusing', 'Confusing'], ['boring', 'Gets boring']];
    const tagName = id => (TAGS.find(t => t[0] === id) || [0, ''])[1];
    const star = (on, size) => Y.icon('star', on ? '#ffd24a' : '#ffffff', size || 17);
    const names = () => Y.data('placeNames') || {};
    function learn(place, name) {
        name = Y.strip(name).replace(/\p{Extended_Pictographic}/gu, '').replace(/\s+/g, ' ').trim().slice(0, 40); if (!place || !name) return;
        const all = names(); if (all[place] === name) return;
        const keys = Object.keys(all); if (keys.length > 400) delete all[keys.find(k => !H.stars[k]) || keys[0]];
        all[place] = name; Y.data('placeNames', all);
    }
    // Miniblox's names in the address of a game and inside of it aren't always the same
    const SLUG = { 'murder-mystery': 'murder', 'one-in-the-quiver': 'oitq', 'bridge-duels': 'duelsbridge' };
    function placeOf(tile) {
        const href = /\/game\/([a-z0-9-]+)/.exec(tile.getAttribute('href') || ''); if (href) return 'game:' + (SLUG[href[1]] || href[1].replace(/[^a-z0-9]/g, ''));
        let f = tile[Object.keys(tile).find(k => k.startsWith('__reactFiber$'))];
        for (let i = 0; f && i < 6; i++, f = f.return) for (const v of Object.values(f.memoizedProps || {})) {
            if (!v || typeof v !== 'object' || typeof v.worldName !== 'string') continue;
            const id = v.planetId || v.worldId || (/(?:planet|world):(\d+)/.exec(v.id || '') || /world-splash\/(\d+)/.exec(v.splashArtUrl || '') || [])[1];
            return id ? 'planet:' + id : '';
        }
        return '';
    }
    const rated = () => Y.data('rated') || {};
    // the planets that are running right now, from the list Miniblox loads for its menu
    function running() {
        const el = document.querySelector('.titleDash'), out = new Map(); let f = el && el[Object.keys(el).find(k => k.startsWith('__reactFiber$'))];
        for (let i = 0; f && i < 120; i++, f = f.return) {
            const v = f.memoizedProps && f.memoizedProps.value; if (!v || !Array.isArray(v.servers)) continue;
            for (const s of v.servers) if (s && s.planetId != null && s.worldName) { const k = 'planet:' + s.planetId, old = out.get(k); if (!old || s.playerCount > old.playerCount) out.set(k, s); }
            break;
        }
        return out;
    }
    // Miniblox doesn't list all of its games every day, but each one still has a page and a picture
    const pages = {}; let gotPages = false;
    async function findPages() {
        if (gotPages || !Object.keys(H.stars).some(k => k.startsWith('game:'))) return;
        gotPages = true; const src = await Y.src(); if (!src) { gotPages = false; return; }
        for (const [, slug, key] of src.matchAll(/slug:`([a-z0-9-]+)`,catalogKey:`(\w+)`/g)) {
            const place = 'game:' + key.replace(/_/g, ''), pic = H.stars[place] && new RegExp('`(/assets/' + key.replace(/_/g, '-') + '-[\\w-]{8}\\.webp)`').exec(src);
            pages[place] = { slug, pic: pic ? pic[1] : '' };
        }
    }
    // everything with a rating, best first
    function best() {
        const live = running(); for (const [k, s] of live) if (H.stars[k]) learn(k, s.worldName);
        const all = names();
        // a planet that isn't running and that you never saw only has its number
        const nameFor = p => { const [kind, id] = p.split(':'); return all[p] || (kind === 'planet' ? 'Planet ' + id : id.charAt(0).toUpperCase() + id.slice(1)); };
        return Object.entries(H.stars).map(([place, s]) => ({ place, name: nameFor(place), stars: s[0], votes: s[1], tags: s[2], live: live.get(place), pic: live.has(place) ? live.get(place).splashArtUrl || '' : (pages[place] || {}).pic || '', can: place.startsWith('planet:') || !!pages[place] }))
            .sort((a, b) => b.stars - a.stars || b.votes - a.votes || a.name.localeCompare(b.name));
    }
    // the same things Miniblox does for a link to a game or a planet
    function join(place) {
        if (pages[place]) {
            const slug = pages[place].slug, lang = (/^\/[a-z]{2}(?=\/|$)/.exec(location.pathname) || [''])[0], state = { modeDetail: slug };
            history.pushState(state, '', lang + '/game/' + slug); window.dispatchEvent(new PopStateEvent('popstate', { state })); return;
        }
        const id = +place.split(':')[1], g = G(); if (g && typeof g.joinPlanet === 'function') g.joinPlanet(id); else location.href = '/?planet=' + id;
    }
    // what to say while there's nothing to show: [text, button, what the button does]
    function starsNote() {
        if (!Y.mods.isOn('online')) return ['Ratings need the Yeti Online mod.', 'Turn it on', () => { Y.mods.setOn(Y.mods.get('online'), true); if (Y.mainMenu) Y.mainMenu.sync(); }];
        if (!allowed()) return ['Ratings come from the Yeti server, so you have to agree to the terms first.', 'Read and agree', () => Y.menu.open('legal')];
        if (H.starsState === 'error') return ['The Yeti server doesn\'t answer right now.', 'Try again', () => loadStars(true)];
        if (H.starsState === 'slow') return ['The Yeti server is waking up, that takes about a minute...'];
        return [H.starsState === 'ok' ? 'Nothing is rated yet. Join a game or a planet to be the first.' : 'Loading...'];
    }
    function rateForm(place, name, done) {
        const mine = rated()[place] || [0, []]; let n = mine[0], tags = mine[1].slice();
        const box = h(`<div class="yt-rows"><div class="yt-row"><div class="yt-l"><b>${esc(name)}</b><small>${mine[0] ? 'You can change your rating at any time.' : 'How do you like it?'}</small></div><span class="yt-stars"></span></div><div class="yt-picks"></div></div>`), st = box.querySelector('.yt-stars'), pk = box.querySelector('.yt-picks');
        const paint = () => { [...st.children].forEach((b, i) => b.classList.toggle('on', i < n)); for (const b of pk.children) b.classList.toggle('on', tags.includes(b.dataset.t)); };
        for (let i = 1; i <= 5; i++) { const b = h(`<button type="button" title="${i} of 5">${star(true, 21)}</button>`); b.onclick = () => { n = i; paint(); }; st.appendChild(b); }
        for (const [id, label] of TAGS) { const b = h(`<button type="button" data-t="${id}">${label}</button>`); b.onclick = () => { if (tags.includes(id)) tags = tags.filter(x => x !== id); else if (tags.length < 3) tags.push(id); else Y.toast('Three at most'); paint(); }; pk.appendChild(b); }
        const go = async (v, label) => {
            if (v === 0 && label === 'Rate' || !v && label !== 'Remove') { Y.toast('Pick some stars first'); return; }
            try {
                const r = await post('/rate', { k: Y.online.myKey(), t: place, stars: v, tags });
                if (!r.ok) { Y.toast(r.error === 'play first' ? 'Play here for two minutes first' : r.status === 404 ? 'The Yeti server doesn\'t have ratings yet' : 'That didn\'t work, try again later'); return; }
                const all = rated(); if (v) all[place] = [v, tags]; else delete all[place]; Y.data('rated', all);
                if (r.now) H.stars[place] = r.now; else delete H.stars[place];
                Y.toast(v ? 'Thanks for rating it' : 'Your rating is gone'); done && done();
            } catch (e) { Y.toast(noAnswer(e)); }
        };
        const row = h(`<div class="yt-row"><span class="yt-sp"></span></div>`);
        if (mine[0]) { const x = h('<button type="button" class="yt-btn">Remove</button>'); x.onclick = () => go(0, 'Remove'); row.appendChild(x); }
        const b = h(`<button type="button" class="yt-btn go">${mine[0] ? 'Save' : 'Rate'}</button>`); b.onclick = () => go(n); row.appendChild(b);
        box.appendChild(row); paint();
        return box;
    }
    const line = r => h(`<div class="yt-row"><div class="yt-l"><b>${esc(r.name)}</b><small>${esc(r.tags.map(tagName).filter(Boolean).join(', '))}</small></div><span class="yt-star1">${star(true, 13)} ${r.stars.toFixed(1)}</span><span class="yt-dim" style="font-size:12px">${r.votes} rating${r.votes === 1 ? '' : 's'}</span></div>`);
    function here() {
        if (!Y.inWorld()) return null;
        const place = Y.online.place(); if (!place) return null;
        let name = ''; try { const i = G().serverInfo; name = place.startsWith('planet:') ? i.serverName : (names()[place] || i.serverCategory); } catch (e) { /* loading */ }
        if (place.startsWith('planet:')) learn(place, name);
        name = Y.strip(name).trim(); return { place, name: name ? name[0].toUpperCase() + name.slice(1) : 'This server' };
    }
    Y.menu.addPage({
        id: 'ratings', label: 'Server Ratings', icon: 'star', color: '#ffd24a', order: 48,
        render(el, ui) {
            if (!allowed()) { locked(el, ui, 'Server ratings'); return; }
            loadStars();
            const at = here();
            if (at) { const s = ui.section('Where you are'); s.appendChild(rateForm(at.place, at.name, () => repaint('ratings'))); el.appendChild(s); }
            const list = best();
            const s = ui.section('Best rated', 'By other YetiClient players, after playing there.');
            for (const r of list.slice(0, 60)) s.rows.appendChild(line(r));
            if (!list.length) s.rows.appendChild(h(`<div class="yt-empty">${esc(starsNote()[0])}</div>`));
            el.appendChild(s);
            const o = ui.section(''); ui.optionRows(mod, o.rows); el.appendChild(o);
        }
    });
    // after a while somewhere, ask once
    let stay = null, card = null;
    Y.on('tick', () => {
        if (!Y.inWorld()) return;
        if (card) { card.remove(); card = null; }
        const at = here(); if (!at) return;
        if (!stay || stay.place !== at.place) stay = { ...at, from: Date.now() };
        stay.at = Date.now();
    });
    Y.on('leave', () => setTimeout(() => {
        const s = stay; stay = null;
        if (!s || !mod.o.ask || !allowed() || Y.inWorld() || s.at - s.from < 300000 || rated()[s.place]) return;
        const asked = Y.data('askedRate') || {}; if (Date.now() - (asked[s.place] || 0) < 30 * 86400000 || Date.now() - Math.max(0, ...Object.values(asked)) < 1800000) return;
        asked[s.place] = Date.now(); Y.data('askedRate', asked);
        const o = Y.offer({ id: 'rate', title: 'How was ' + s.name + '?', actions: [{ label: 'Not now' }] }); if (!o) return;
        card = o.el; const st = h('<span class="yt-stars"></span>');
        for (let i = 1; i <= 5; i++) {
            const b = h(`<button type="button" class="on" title="${i} of 5">${star(true, 21)}</button>`);
            b.onmouseenter = () => [...st.children].forEach((x, k) => x.classList.toggle('on', k < i));
            b.onclick = async () => { o.close(); try { const r = await post('/rate', { k: Y.online.myKey(), t: s.place, stars: i, tags: [] }); if (r.ok) { const all = rated(); all[s.place] = [i, []]; Y.data('rated', all); if (r.now) H.stars[s.place] = r.now; Y.toast('Thanks for rating it'); } } catch (e) { Y.toast(noAnswer(e)); } };
            st.appendChild(b);
        }
        card.querySelector('.yt-ob').prepend(st);
    }, 1500));
    // stars on the games and planets of Miniblox's own menu, the new menu draws its own
    setInterval(() => {
        if (document.hidden || Y.inWorld()) return;
        const on = mod._on && mod.o.tiles && allowed();
        for (const t of document.querySelectorAll('.titleTile')) {
            const place = placeOf(t); if (!place) continue;
            const l = t.querySelector('.titleTileLabel'); learn(place, (l && l.textContent || t.textContent || '').replace(/\s+/g, ' '));
            const s = on && !Y.mods.isOn('mainmenu') && H.stars[place], old = t.querySelector('.yt-tilestar');
            if (!s) { if (old) old.remove(); continue; }
            const text = s[0].toFixed(1); if (old) { if (old.dataset.v !== text) old.remove(); else continue; }
            const b = h(`<span class="yt-tilestar" data-v="${text}">${star(true, 11)}${text}</span>`); if (getComputedStyle(t).position === 'static') t.style.position = 'relative'; t.appendChild(b);
        }
        try { oldMenu(on && !document.documentElement.classList.contains('ytm')); } catch (e) { Y.WARN('rated servers', e); }
    }, 2500);
    // the rated servers under everything else in Miniblox's own menu
    let low = null, lowSig = '', lowAll = false;
    function oldMenu(on) {
        const tiles = on ? [...document.querySelectorAll('.titleDash>:nth-child(2) .titleTile')] : [], last = tiles[tiles.length - 1];
        const at = new Map(); for (const t of tiles) { const p = placeOf(t); if (p && !at.has(p)) at.set(p, t); }
        const list = last ? best().filter(r => at.has(r.place) || r.can) : [];
        if (!list.length) { if (low) { low.remove(); low = null; } return; }
        let box = last.parentElement; while (!box.contains(tiles[0]) || box.closest('.titleTile')) box = box.parentElement;
        const sig = JSON.stringify([lowAll, last.offsetHeight, list.map(r => [r.place, r.stars, r.votes, r.pic, r.live ? r.live.playerCount : 0])]);
        if (!low || sig !== lowSig) {
            const el = h(`<div class="yt-rated"><div class="yt-rh">${star(true, 14)}<b>Rated servers</b>${list.length > 8 ? `<button type="button">${lowAll ? 'Show less' : 'Show all ' + list.length}</button>` : ''}</div><div class="yt-rg"></div></div>`), more = el.querySelector('button');
            if (more) more.onclick = () => { lowAll = !lowAll; oldMenu(true); };
            for (const r of lowAll ? list : list.slice(0, 8)) {
                const t = at.get(r.place), im = t && t.querySelector('img'), pic = r.pic || im && im.getAttribute('src') || t && (/url\(["']?(.*?)["']?\)/.exec(getComputedStyle(t).backgroundImage) || [])[1] || '';
                const e = h(`<div class="yt-rt" role="button" title="${esc(r.name)}"><span>${star(true, 11)}${r.stars.toFixed(1)} <i>(${r.votes})</i></span>${r.live ? `<em>${Y.icon('users', '#ffffff', 11)}${+r.live.playerCount || 0}</em>` : ''}<b>${esc(r.name)}</b></div>`);
                e.style.height = (last.offsetHeight || 145) + 'px'; if (pic) e.style.backgroundImage = `linear-gradient(to top,rgba(0,0,0,.85),rgba(0,0,0,0) 55%),url("${pic.replace(/["\\\n]/g, encodeURIComponent)}")`;
                e.onclick = () => { if (t && t.isConnected) t.click(); else join(r.place); };
                el.lastChild.appendChild(e);
            }
            if (low) low.replaceWith(el); low = el; lowSig = sig;
        }
        if (low.parentElement !== box || low !== box.lastElementChild) box.appendChild(low);
    }
    const mod = Y.define({
        id: 'ratings', name: 'Server Ratings', icon: 'star', cat: 'utility', defaultOn: true, page: 'ratings', desc: 'Rate games and planets, and see what other YetiClient players think of them.',
        options: [{ id: 'tiles', label: 'Show the stars in the main menu', type: 'bool', def: true }, { id: 'ask', label: 'Ask me after playing', desc: 'Once per server, when you leave after five minutes or more.', type: 'bool', def: true }]
    });

    Y.cmd.add('rate', () => Y.menu.open('ratings'), 'rate - rate this server');

    Y.hub = { H, load, best, join, starsNote, noAnswer, ratings: () => mod._on, has, nameOf, gifts, claimRow, placeOf, here, allowed, locked, repaint, stars: p => mod._on && mod.o.tiles ? H.stars[p] : null, star, get, post, unseen };
})();
