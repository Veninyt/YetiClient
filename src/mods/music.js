/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// Plays your own songs, or Spotify links through Spotify's embed player. YouTube Music and Spotify accounts are in
// music-online.js.
// Spotify only plays 30 second previews when you aren't logged in.
(function () {
    'use strict';
    const Y = window.__YETI__;
    if (!Y || Y.__music) return;
    Y.__music = true;
    const { esc, h, clamp } = Y;

    // the library (IndexedDB)
    const DB = { db: null };
    function open() {
        if (DB.db) return Promise.resolve(DB.db);
        return new Promise((res, rej) => {
            const r = indexedDB.open('yeti-music', 1);
            r.onupgradeneeded = () => { const d = r.result; if (!d.objectStoreNames.contains('tracks')) d.createObjectStore('tracks', { keyPath: 'id' }); };
            r.onsuccess = () => { DB.db = r.result; res(DB.db); };
            r.onerror = () => rej(r.error);
        });
    }
    const tx = async (mode, fn) => { const d = await open(); return new Promise((res, rej) => { const t = d.transaction('tracks', mode), s = t.objectStore('tracks'); const out = fn(s); t.oncomplete = () => res(out && out.result !== undefined ? out.result : out); t.onerror = () => rej(t.error); }); };
    let tracks = [];   // [{id, name, artist, len, art, size, added}], the songs themselves stay in the database until played
    const slim = t => ({ id: t.id, name: t.name, file: t.file, artist: t.artist || '', len: t.len || 0, art: t.art || '', size: t.size, added: t.added });
    async function loadList() {
        try { tracks = ((await tx('readonly', s => s.getAll())) || []).map(slim).sort((a, b) => a.added - b.added); } catch (e) { tracks = []; }
        order = [];
        repage();
    }
    async function patch(id, more) {
        const t = tracks.find(x => x.id === id); if (t) Object.assign(t, more);
        try { const rec = await tx('readonly', s => s.get(id)); if (rec) await tx('readwrite', s => s.put(Object.assign(rec, more))); } catch (e) {}
    }
    const onPage = () => { try { return Y.menu.isOpen() && Y.menu.page && Y.menu.page.id === 'music'; } catch (e) { return false; } };
    function repage() { if (onPage()) { Y.menu._keepScroll = true; Y.menu.refresh(); } }

    const AUDIO = /\.(mp3|m4a|aac|ogg|oga|opus|wav|flac|webm|weba)$/i;
    const nice = n => String(n || '').replace(AUDIO, '').replace(/[_]+/g, ' ').trim();
    // title, artist and cover from an mp3's ID3 tag
    async function tags(file) {
        const out = {};
        try {
            const head = new Uint8Array(await file.slice(0, 10).arrayBuffer());
            if (head[0] !== 73 || head[1] !== 68 || head[2] !== 51 || head[3] < 3) return out;   // "ID3", version 2.3 or 2.4
            const safe = (b, i) => b[i] << 21 | b[i + 1] << 14 | b[i + 2] << 7 | b[i + 3], plain = (b, i) => (b[i] << 24 | b[i + 1] << 16 | b[i + 2] << 8 | b[i + 3]) >>> 0;
            const b = new Uint8Array(await file.slice(10, 10 + Math.min(safe(head, 6), 6e6)).arrayBuffer());
            const text = (a, z) => new TextDecoder(['latin1', 'utf-16', 'utf-16be', 'utf-8'][b[a]] || 'latin1').decode(b.subarray(a + 1, z)).split('\0')[0].trim();
            for (let i = 0; i + 10 < b.length;) {
                const id = String.fromCharCode(b[i], b[i + 1], b[i + 2], b[i + 3]), len = head[3] === 4 ? safe(b, i + 4) : plain(b, i + 4), a = i + 10, z = a + len;
                if (!/^[A-Z0-9]{4}$/.test(id) || !len || z > b.length) break;
                if (id === 'TIT2') out.name = text(a, z);
                else if (id === 'TPE1') out.artist = text(a, z);
                else if (id === 'APIC' && !out.art) {
                    let p = a + 1; while (p < z && b[p]) p++;   // the picture's type
                    p += 2;
                    if (b[a] === 1 || b[a] === 2) { while (p + 1 < z && (b[p] || b[p + 1])) p += 2; p += 2; } else { while (p < z && b[p]) p++; p++; }   // its description
                    out.art = await thumb(new Blob([b.subarray(p, z)]));
                }
                i = z;
            }
        } catch (e) { /* no tag, the file name will do */ }
        return out;
    }
    async function thumb(blob) {
        try {
            const bm = await createImageBitmap(blob), s = Math.min(bm.width, bm.height), cv = document.createElement('canvas'); cv.width = cv.height = 96;
            const c = cv.getContext('2d'); c.imageSmoothingQuality = 'high'; c.drawImage(bm, (bm.width - s) / 2, (bm.height - s) / 2, s, s, 0, 0, 96, 96);
            return cv.toDataURL('image/jpeg', 0.8);
        } catch (e) { return ''; }
    }
    const lengthOf = file => new Promise(res => {
        const a = new Audio(), u = URL.createObjectURL(file), end = v => { clearTimeout(t); a.onerror = null; a.removeAttribute('src'); URL.revokeObjectURL(u); res(Number.isFinite(v) ? v : 0); };
        const t = setTimeout(end, 4000, 0);
        a.preload = 'metadata'; a.onloadedmetadata = () => end(a.duration); a.onerror = () => end(0); a.src = u;
    });
    async function addFiles(files) {
        let n = 0;
        for (const f of files) {
            if (!f || !(AUDIO.test(f.name) || /^audio\//.test(f.type))) continue;
            const file = nice(f.name);
            if (tracks.some(t => t.size === f.size && (t.name === file || t.file === file))) continue;
            const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8), tag = await tags(f), len = await lengthOf(f);
            const t = { id, name: tag.name || file, artist: tag.artist || '', art: tag.art || '', len, file, size: f.size, type: f.type, added: Date.now() + n };
            try { await tx('readwrite', s => s.put(Object.assign({ blob: f }, t))); tracks.push(t); n++; } catch (e) { Y.toast('Could not save ' + f.name); }
        }
        await loadList();
        Y.toast(n ? `Added ${n} song${n === 1 ? '' : 's'}` : 'No new songs found');
    }
    function pickFiles() {
        const i = document.createElement('input'); i.type = 'file'; i.multiple = true; i.accept = 'audio/*,.mp3,.m4a,.ogg,.wav,.flac,.opus';
        i.onchange = () => addFiles([...(i.files || [])]);
        i.click();
    }
    // a folder, opening in Downloads where the browser allows it; songs in sub-folders count too
    async function pickFolder() {
        if (window.showDirectoryPicker) {
            try {
                const dir = await window.showDirectoryPicker({ startIn: 'downloads', mode: 'read' });
                const files = [];
                const walk = async (d, depth) => { for await (const e of d.values()) { if (e.kind === 'file' && AUDIO.test(e.name)) files.push(await e.getFile()); else if (e.kind === 'directory' && depth < 3) await walk(e, depth + 1); } };
                await walk(dir, 0);
                return addFiles(files);
            } catch (e) { if (e && e.name === 'AbortError') return; }
        }
        const i = document.createElement('input'); i.type = 'file'; i.webkitdirectory = true;
        i.onchange = () => addFiles([...(i.files || [])]);
        i.click();
    }
    async function remove(id) {
        if (cur && cur.id === id) stop();
        try { await tx('readwrite', s => s.delete(id)); } catch (e) {}
        await loadList();
    }
    async function clearAll() { stop(); try { await tx('readwrite', s => s.clear()); } catch (e) {} await loadList(); }

    // playing
    const audio = new Audio();
    audio.preload = 'auto';
    let cur = null, url = null, order = [], past = [];
    const st = () => Object.assign({ vol: 0.6, shuffle: false, repeat: 'all' }, Y.data('music') || {});
    const save = (k, v) => { const s = st(); s[k] = v; Y.data('music', s); };
    audio.volume = st().vol;
    async function load(id) {
        const t = tracks.find(x => x.id === id); if (!t) return false;
        let rec = null; try { rec = await tx('readonly', s => s.get(id)); } catch (e) {}
        if (!rec || !rec.blob) { Y.toast('That song is missing'); return false; }
        if (url) URL.revokeObjectURL(url);
        url = URL.createObjectURL(rec.blob);
        cur = t; audio.src = url;
        return true;
    }
    // whichever played last is the one the buttons and keys control
    let via = 'local';
    // everything that plays without being a file of yours: {ready, playing, at, len, title, sub, art, toggle, pause, seek, skip, volume, close}
    const OUT = {};
    const far = () => via !== 'local' && OUT[via] && OUT[via].ready() ? OUT[via] : null;
    // only one of them plays at a time
    function only(id) {
        via = id;
        if (id !== 'local' && !audio.paused) audio.pause();
        for (const k in OUT) if (k !== id && OUT[k].ready() && OUT[k].playing()) { try { OUT[k].pause(); } catch (e) {} }
    }
    async function play(id, back) {
        const was = cur && cur.id;
        if (!await load(id)) return;
        if (was && was !== id && !back) { past.push(was); if (past.length > 100) past.shift(); }
        order = order.filter(x => x !== id);
        only('local');
        try { await audio.play(); } catch (e) { /* needs a click first */ }
        media(); refresh();
    }
    function stop() { audio.pause(); audio.removeAttribute('src'); if (url) URL.revokeObjectURL(url); url = null; cur = null; Y.data('musicLast', null); media(); refresh(); }
    // shuffle goes through every song once before any of them comes back
    function next(ended) {
        const o = far(); if (o) { o.skip(1, ended); return; }
        if (!tracks.length) { Y.toast('Add some songs first'); return; }
        const s = st(), i = cur ? tracks.findIndex(t => t.id === cur.id) : -1;
        if (s.shuffle && tracks.length > 1) {
            if (!order.length) {
                if (ended && s.repeat === 'off' && past.length >= tracks.length - 1) { refresh(); return; }
                order = tracks.map(t => t.id).filter(id => !cur || id !== cur.id);
                for (let k = order.length - 1; k > 0; k--) { const j = Math.floor(Math.random() * (k + 1)); [order[k], order[j]] = [order[j], order[k]]; }
            }
            play(order[0]); return;
        }
        if (ended && s.repeat === 'off' && i === tracks.length - 1) { refresh(); return; }
        play(tracks[(i + 1) % tracks.length].id);
    }
    // back starts the song over first, like every other player
    function prev() {
        const o = far(); if (o) { o.skip(-1); return; }
        if (cur && audio.currentTime > 3) { audio.currentTime = 0; refresh(); return; }
        while (past.length) { const id = past.pop(); if (tracks.some(t => t.id === id)) { play(id, true); return; } }
        if (!tracks.length) return;
        const i = cur ? tracks.findIndex(t => t.id === cur.id) : 0;
        play(tracks[(i - 1 + tracks.length) % tracks.length].id, true);
    }
    function toggle() {
        const o = far(); if (o) { try { o.toggle(); } catch (e) {} return; }
        if (!cur) { if (tracks.length) { if (st().shuffle) next(false); else play(tracks[0].id); } return; }
        if (audio.paused) audio.play().catch(() => {}); else audio.pause();
    }
    audio.addEventListener('ended', () => { if (st().repeat === 'one') { audio.currentTime = 0; audio.play().catch(() => {}); } else next(true); });
    audio.addEventListener('error', () => { if (cur && audio.getAttribute('src')) Y.toast('This browser can\'t play ' + cur.name); });
    audio.addEventListener('loadedmetadata', () => { if (cur && !cur.len && Number.isFinite(audio.duration)) { patch(cur.id, { len: audio.duration }); refresh(); } });
    audio.addEventListener('play', () => only('local'));
    for (const ev of ['play', 'pause']) audio.addEventListener(ev, () => { keep(); media(); refresh(); });
    // the song and the spot you were at, for next time
    function keep() { if (cur) Y.data('musicLast', { id: cur.id, at: Math.floor(audio.currentTime) }); }
    setInterval(() => { if (cur && !audio.paused) keep(); }, 5000);
    async function resume() {
        const l = Y.data('musicLast'); if (cur || !l || !await load(l.id)) return;
        audio.addEventListener('loadedmetadata', () => { if (l.at < audio.duration - 5) audio.currentTime = l.at; refresh(); }, { once: true });
        refresh();
    }
    function media() {
        const ms = navigator.mediaSession; if (!ms) return;
        try {
            ms.metadata = cur ? new MediaMetadata({ title: cur.name, artist: cur.artist || 'YetiClient', artwork: cur.art ? [{ src: cur.art, sizes: '96x96' }] : [] }) : null;
            ms.playbackState = !cur ? 'none' : audio.paused ? 'paused' : 'playing';
            ms.setActionHandler('play', () => toggle()); ms.setActionHandler('pause', () => toggle());
            ms.setActionHandler('nexttrack', () => next(false)); ms.setActionHandler('previoustrack', () => prev());
        } catch (e) {}
    }
    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.
    const fmt = s => { s = Math.max(0, Math.floor(s || 0)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };

    // spotify
    const spot = { api: null, ctrl: null, box: null, uri: '', playing: false, loading: null, small: false, high: 0, at: 0, len: 0, moving: 0, mini: false, now: '' };
    // Everything here goes through Spotify's own embedded player. It can't skip, so inside a playlist the skip button
    // jumps to the end of the song and Spotify goes on by itself. With a single song it's the next link you saved.
    const isList = uri => /:(playlist|album|artist|show):/.test(uri);
    function spotSkip(d, ended) {
        const s = st(), start = () => { spot.at = 0; spot.moving = Date.now(); try { spot.ctrl.seek(0); if (ended) spot.ctrl.resume(); } catch (e) {} refresh(); };
        if (ended && s.repeat === 'one' && !isList(spot.uri)) { start(); return; }
        if (isList(spot.uri)) {
            if (d < 0) start();
            else if (!ended && spot.len) { try { spot.ctrl.seek(Math.floor(spot.len)); spot.ctrl.resume(); } catch (e) {} }
            return;
        }
        const all = links(), i = all.findIndex(x => parseSpotify(x.url) === spot.uri);
        if (d < 0 && (spot.at > 3 || all.length < 2) || all.length < 2 && s.repeat !== 'off') { start(); return; }
        if (all.length < 2 || ended && s.repeat === 'off' && i === all.length - 1) return;
        let n = (i + d + all.length) % all.length;
        if (s.shuffle && d > 0) { n = Math.floor(Math.random() * (all.length - 1)); if (n >= i) n++; }
        openSpotify(all[n].url, true);
    }
    function onSpot(e) {
        const d = e && e.data; if (!d) return;
        const was = spot.playing, at = (d.position || 0) / 1000, len = (d.duration || 0) / 1000;
        if (d.playingURI && d.playingURI !== spot.now) { spot.now = d.playingURI; nameOf(spot.now); }
        // a song that stops within a second of its end has finished, one you pause has not
        const done = was && d.isPaused && spot.len > 5 && (at >= spot.len - 1.2 || (at < 0.5 && spot.at >= spot.len - 2.5)) && Date.now() - spot.moving > 4000;
        spot.playing = !d.isPaused; spot.at = at; if (len) spot.len = len;
        if (spot.playing && !was) only('spotify');
        if (done && !isList(spot.uri)) { spotSkip(1, true); return; }
        refresh();
    }
    function parseSpotify(s) {
        s = String(s || '').trim();
        let m = /open\.spotify\.com\/(?:intl-[a-z-]+\/)?(track|album|playlist|artist|episode|show)\/([A-Za-z0-9]{10,})/i.exec(s);
        if (!m) m = /^spotify:(track|album|playlist|artist|episode|show):([A-Za-z0-9]{10,})$/i.exec(s);
        return m ? 'spotify:' + m[1].toLowerCase() + ':' + m[2] : null;
    }
    function loadApi() {
        if (spot.api) return Promise.resolve(spot.api);
        if (spot.loading) return spot.loading;
        spot.loading = new Promise((res, rej) => {
            const prev = window.onSpotifyIframeApiReady;
            window.onSpotifyIframeApiReady = api => { spot.api = api; if (typeof prev === 'function') { try { prev(api); } catch (e) {} } res(api); };
            const sc = document.createElement('script');
            sc.src = 'https://open.spotify.com/embed/iframe-api/v1'; sc.async = true;
            sc.onerror = () => { spot.loading = null; rej(new Error('Spotify did not load')); };
            document.head.appendChild(sc);
        });
        return spot.loading;
    }
    const PCSS = `
/* YetiClient, (c) 2026 Venin. All rights reserved. */
.yt-spot{position:fixed;left:12px;bottom:12px;width:330px;pointer-events:auto;background:rgba(15,16,26,.86);border:3px solid rgba(255,255,255,.28);z-index:1}
.yt-spot .yt-sph{display:flex;align-items:center;gap:6px;padding:4px 6px;font-size:12px;letter-spacing:1px;cursor:move}
.yt-spot .yt-sph span{flex:1}
.yt-spot .yt-sph button{all:unset;cursor:pointer;padding:2px 6px;border:2px solid rgba(255,255,255,.2);font-size:11px}
.yt-spot .yt-sph button:hover{background:rgba(255,255,255,.12)}
.yt-spot iframe{display:block;border:0}
.yt-spot .yt-sph .s{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.yt-spot [data-a=play],.yt-spot [data-a=next]{display:none!important}
.yt-spot.mini{width:auto!important;max-width:300px;border-width:2px}
.yt-spot.mini [data-a=size],.yt-spot.mini [data-a=close]{display:none}
.yt-spot.mini [data-a=play],.yt-spot.mini [data-a=next]{display:flex!important;border-color:transparent}
.yt-spot.mini .yt-spe{position:absolute;left:0;bottom:0;width:260px;height:80px;opacity:0;pointer-events:none;overflow:hidden;z-index:-1}`;
    function panel() {
        if (spot.box && spot.box.isConnected) return spot.box;
        if (!document.getElementById('yt-spot-css')) { const s = document.createElement('style'); s.id = 'yt-spot-css'; s.textContent = PCSS; document.head.appendChild(s); }
        spot.box = h(`<div class="yt-spot"><div class="yt-sph">${Y.icon('note', '#1db954', 11)}<span class="s">Spotify</span><button type="button" data-a="play" title="Play / pause"></button><button type="button" data-a="next" title="Next">${Y.icon('next', '#fff', 10)}</button><button type="button" data-a="mini">Minimize</button><button type="button" data-a="size">Smaller</button><button type="button" data-a="close">Close</button></div><div class="yt-spe"></div></div>`);
        spot.box.querySelector('[data-a=size]').onclick = () => resize(!spot.small);
        spot.box.querySelector('[data-a=close]').onclick = () => closeSpotify();
        spot.box.querySelector('[data-a=mini]').onclick = () => minimize(!spot.mini);
        spot.box.querySelector('[data-a=play]').onclick = () => OUT.spotify.toggle();
        spot.box.querySelector('[data-a=next]').onclick = () => spotSkip(1);
        for (const t of ['keydown', 'keyup', 'mousedown', 'wheel']) spot.box.addEventListener(t, e => e.stopPropagation());
        // drag by the title bar
        const head = spot.box.querySelector('.yt-sph');
        head.addEventListener('mousedown', e => {
            if (e.target.closest('button')) return;
            const r = spot.box.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
            const mv = ev => { spot.box.style.left = clamp(ev.clientX - dx, 0, innerWidth - r.width) + 'px'; spot.box.style.top = clamp(ev.clientY - dy, 0, innerHeight - 40) + 'px'; spot.box.style.bottom = 'auto'; };
            const up = () => { window.removeEventListener('mousemove', mv, true); window.removeEventListener('mouseup', up, true); };
            window.addEventListener('mousemove', mv, true); window.addEventListener('mouseup', up, true);
        });
        (document.getElementById('yeti-root') || document.body).appendChild(spot.box);
        return spot.box;
    }
    // The player has to stay on the page or the music stops, so it goes behind its own title bar
    function minimize(on) {
        spot.mini = on; Y.data('spotMini', on); if (!spot.box) return;
        spot.box.classList.toggle('mini', on);
        spot.box.querySelector('[data-a=mini]').textContent = on ? 'Open' : 'Minimize';
        title();
        const r = spot.box.getBoundingClientRect(); if (r.bottom > innerHeight) spot.box.style.top = Math.max(0, innerHeight - r.height - 12) + 'px';
    }
    function title() {
        if (!spot.box) return;
        const l = links().find(x => parseSpotify(x.url) === spot.uri), t = spot.mini && l && l.name || 'Spotify', s = spot.box.querySelector('.s'), b = spot.box.querySelector('[data-a=play]'), k = spot.playing ? 'pause' : 'play';
        if (s.textContent !== t) s.textContent = t;
        if (b.dataset.k !== k) { b.dataset.k = k; b.innerHTML = Y.icon(k, '#fff', 10); }
    }
    // 80 is the smallest size Spotify makes its player for
    function resize(small) {
        spot.small = small; if (!spot.box) return;
        const f = spot.box.querySelector('iframe'); if (f) { f.height = small ? 80 : spot.high; f.style.height = f.height + 'px'; }
        spot.box.style.width = small ? '260px' : ''; spot.box.querySelector('[data-a=size]').textContent = small ? 'Bigger' : 'Smaller';
    }
    async function openSpotify(link, skipped) {
        const uri = parseSpotify(link);
        if (!uri) { Y.toast('That is not a Spotify link'); return false; }
        let api;
        try { api = await loadApi(); } catch (e) { Y.toast('Could not reach Spotify'); return false; }
        const high = isList(uri) ? 352 : 152;
        spot.at = 0; spot.len = 0; spot.moving = Date.now(); spot.now = isList(uri) ? '' : uri; only('spotify');
        if (spot.ctrl && spot.high !== high) closeSpotify(true);
        const box = panel();
        if (spot.ctrl && spot.ctrl.loadUri) {
            try { spot.ctrl.loadUri(uri); spot.uri = uri; spot.ctrl.play(); } catch (e) {}
        } else {
            const host = box.querySelector('.yt-spe'); host.innerHTML = '<div></div>';
            await new Promise(res => api.createController(host.firstChild, { uri, width: '100%', height: high }, c => {
                spot.ctrl = c; spot.uri = uri; spot.high = high;
                c.addListener('playback_update', onSpot);
                c.addListener('ready', () => { try { c.play(); } catch (e) {} });
                res();
            }));
        }
        resize(spot.small); minimize(skipped ? spot.mini : !!Y.data('spotMini'));
        if (!skipped) remember(link.trim());
        repage();   // the window's buttons work now
        return true;
    }
    // saved links keep the name Spotify gives them
    const links = () => (Y.data('spotify') || []).map(x => typeof x === 'string' ? { url: x, name: '' } : x);
    const kind = u => { const p = (parseSpotify(u) || '').split(':')[1] || 'link'; return p[0].toUpperCase() + p.slice(1); };
    async function remember(link) {
        const old = links(), have = old.find(x => x.url === link) || { url: link, name: '' };
        Y.data('spotify', [have, ...old.filter(x => x.url !== link)].slice(0, 12));
        if (have.name && have.art != null) return;
        try {
            const r = await (await fetch('https://open.spotify.com/oembed?url=' + encodeURIComponent(link.replace(/\?.*$/, '')))).json();
            const all = links(), it = all.find(x => x.url === link);
            if (it && r && r.title) { it.name = String(r.title).slice(0, 90); it.art = /^https:\/\/[\w./-]+$/.test(r.thumbnail_url || '') ? r.thumbnail_url : ''; Y.data('spotify', all); repage(); }
        } catch (e) { /* the link itself will do */ }
    }
    function closeSpotify(again) {
        try { if (spot.ctrl && spot.ctrl.destroy) spot.ctrl.destroy(); } catch (e) {}
        spot.ctrl = null; spot.playing = false; spot.uri = spot.now = '';
        if (!again && via === 'spotify') via = 'local';
        if (spot.box) { spot.box.remove(); spot.box = null; }
        refresh();
    }

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    const mine = () => links().find(x => parseSpotify(x.url) === spot.uri);
    // what a song in an album or playlist is called, the player only knows its link. With your own account Spotify also says who it's by
    const names = new Map();
    async function nameOf(uri) {
        const id = (/^spotify:track:(\w+)$/.exec(uri) || [])[1], me = Y.music.account; if (!id || names.has(uri)) return;
        names.set(uri, {});
        try {
            const t = me && me.t ? await me.track(id).catch(() => null) : null;
            const r = t || await (await fetch('https://open.spotify.com/oembed?url=https://open.spotify.com/track/' + id)).json();
            names.set(uri, { title: String(r && (r.name || r.title) || '').slice(0, 120), by: t && t.artists && t.artists[0] && t.artists[0].name || '' }); refresh();
        } catch (e) { names.delete(uri); }
    }
    const named = () => names.get(spot.now) || {};
    function spotSong() {
        if (!/^spotify:track:/.test(spot.now)) return null;
        if (!names.has(spot.now)) nameOf(spot.now);
        const cut = spot.len > 0 && spot.len < 31;   // only the preview
        return { id: spot.now, title: named().title || '', by: named().by || '', len: cut ? 0 : spot.len, cut };
    }
    OUT.spotify = {
        color: '#1db954', ready: () => !!spot.ctrl, playing: () => spot.playing, at: () => spot.at, len: () => spot.len, title: () => { const l = mine(); return isList(spot.uri) && named().title || l && l.name || 'Spotify'; }, song: spotSong,
        sub: () => kind(spot.uri) + ' on Spotify', art: () => { const l = mine(); return l && l.art || ''; }, toggle: () => spot.ctrl.togglePlay(), pause: () => spot.ctrl.pause(),
        seek: s => { spot.at = s; spot.ctrl.seek(Math.floor(s)); }, skip: spotSkip, close: () => closeSpotify()
    };

    // the song that's on and where it is, for the lyrics
    function song() { const o = far(); return o ? o.song ? o.song() : null : cur ? { id: cur.id, title: cur.name, by: cur.artist, len: audio.duration || cur.len || 0, mine: true } : null; }
    function clock() { const o = far(); return o ? { at: o.at(), on: o.playing() } : { at: audio.currentTime, on: !!cur && !audio.paused }; }
    function seek(s) { const o = far(); if (o) { try { o.seek(s); } catch (e) {} } else if (cur) { audio.currentTime = s; keep(); } refresh(); }

    // the page
    function refresh() { try { title(); if (onPage()) paintNow(); } catch (e) {} }
    let nowEl = null, listEl = null, find = '', sort = 'added', seeking = false;
    const MCSS = `
/* YetiClient, (c) 2026 Venin. All rights reserved. */
.yt-now{display:flex;align-items:center;gap:14px;padding:12px;background:rgba(255,255,255,.08);border:3px solid rgba(255,255,255,.28);margin-bottom:14px}
.yt-now .art{width:92px;height:92px;flex:none;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.4) center/cover;border:2px solid rgba(255,255,255,.16)}
.yt-now .mid{flex:1;min-width:0;display:flex;flex-direction:column;gap:7px}
.yt-now .t{font-size:17px;line-height:1.2;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.yt-now .a{font-size:12px;opacity:.7;margin-top:-4px;min-height:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.yt-now .seek{display:flex;align-items:center;gap:9px;font-size:11.5px;font-variant-numeric:tabular-nums}
.yt-now .bar{flex:1;height:16px;display:flex;align-items:center;cursor:pointer;touch-action:none}
.yt-now .bar u{position:relative;display:block;width:100%;height:4px;background:rgba(255,255,255,.22);text-decoration:none}
.yt-now .bar i{position:absolute;left:0;top:0;bottom:0;background:#7fd8d0}
.yt-now .bar i::after{content:'';position:absolute;right:-4px;top:-5px;width:9px;height:14px;background:#e6e6e6;border:2px solid rgba(0,0,0,.35);box-sizing:border-box}
.yt-now .ctl{display:flex;align-items:center;gap:6px}
.yt-now .ctl button{all:unset;box-sizing:border-box;width:32px;height:30px;display:flex;align-items:center;justify-content:center;border:2px solid transparent;cursor:pointer;opacity:.8}
.yt-now .ctl button:hover{opacity:1;background:rgba(255,255,255,.1)}
.yt-now .ctl button.big{width:44px;background:rgba(20,184,166,.4);border-color:rgba(255,255,255,.28);opacity:1}
.yt-now .ctl button.on{color:#7fd8d0;opacity:1}
.yt-now .ctl button.tx{width:auto;padding:0 10px;margin-right:6px;font-size:12px;border-color:rgba(255,255,255,.28)}
.yt-now .ctl .sp{flex:1}
.yt-now .ctl .yt-range{width:96px}
.yt-tracks{display:flex;flex-direction:column;gap:2px}
.yt-tracks.drop{outline:2px dashed #7fd8d0;outline-offset:3px}
.yt-song{display:flex;align-items:center;gap:10px;height:42px;padding:0 10px 0 6px;background:rgba(0,0,0,.22);cursor:pointer;font-size:13px}
.yt-song:hover{background:rgba(255,255,255,.1)}
.yt-song.cur{background:rgba(20,184,166,.28)}
.yt-song .c{width:32px;height:32px;flex:none;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.35) center/cover}
.yt-song .n{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.yt-song .n small{margin-left:8px;font-size:11.5px;opacity:.6}
.yt-song .l{font-size:12px;opacity:.7;font-variant-numeric:tabular-nums}
.yt-song button{all:unset;cursor:pointer;padding:5px;opacity:0;display:flex}
.yt-song:hover button{opacity:.6}.yt-song button:hover{opacity:1!important}`;
    const part = () => { const o = far(), at = o ? o.at() : audio.currentTime, len = o ? o.len() : audio.duration; return len ? clamp(at / len, 0, 1) : 0; };
    function paintNow() {
        if (!nowEl || !nowEl.isConnected) return;
        const s = st(), $ = q => nowEl.querySelector(q), o = far(), on = o ? o.playing() : !!cur && !audio.paused;
        const pic = o ? o.art() : cur && cur.art || '';
        $('.t').textContent = o ? o.title() : cur ? cur.name : 'Nothing playing';
        $('.a').textContent = o ? o.sub() : cur ? cur.artist : tracks.length ? '' : 'Add some songs below';
        const art = $('.art');
        if (art.dataset.k !== pic) { art.dataset.k = pic; art.style.backgroundImage = pic ? `url(${pic})` : ''; art.firstElementChild.style.display = pic ? 'none' : ''; }
        $('.seek').style.visibility = o ? o.len() ? '' : 'hidden' : cur ? '' : 'hidden';
        if (!seeking) { $('.bar i').style.width = (part() * 100).toFixed(2) + '%'; $('.s0').textContent = fmt(o ? o.at() : audio.currentTime); }
        $('.s1').textContent = fmt(o ? o.len() : audio.duration || cur && cur.len);
        const pb = $('[data-a=play]'), k = on ? 'pause' : 'play';
        if (pb.dataset.k !== k) { pb.dataset.k = k; pb.innerHTML = Y.icon(k, '#fff', on ? 11 : 12); pb.title = on ? 'Pause' : 'Play'; }
        $('[data-a=shuffle]').classList.toggle('on', s.shuffle);
        const r = $('[data-a=repeat]'); r.classList.toggle('on', s.repeat !== 'off');
        if (r.dataset.k !== s.repeat) { r.dataset.k = s.repeat; r.innerHTML = Y.icon(s.repeat === 'one' ? 'repeat1' : 'repeat', 'currentColor', 15); r.title = { all: 'Repeating every song', one: 'Repeating this song', off: 'Not repeating' }[s.repeat]; }
        if (listEl) for (const li of listEl.querySelectorAll('.yt-song')) li.classList.toggle('cur', !!cur && li.dataset.id === cur.id);
    }
    function fillList() {
        if (!listEl) return;
        const q = find.trim().toLowerCase(), list = tracks.filter(t => !q || (t.name + ' ' + t.artist).toLowerCase().includes(q));
        if (sort === 'name') list.sort((a, b) => a.name.localeCompare(b.name));
        else if (sort === 'artist') list.sort((a, b) => (a.artist || '~').localeCompare(b.artist || '~') || a.name.localeCompare(b.name));
        listEl.innerHTML = '';
        if (!list.length) listEl.appendChild(h(`<div class="yt-empty" style="padding:18px 6px;text-align:center">${tracks.length ? 'Nothing found' : 'Drop songs here, or add a folder'}</div>`));
        for (const t of list) {
            const li = h(`<div class="yt-song" data-id="${esc(t.id)}"><span class="c">${t.art ? '' : Y.icon('note', 'rgba(255,255,255,.45)', 11)}</span><span class="n">${esc(t.name)}${t.artist ? `<small>${esc(t.artist)}</small>` : ''}</span><button type="button" title="Rename" data-a="pen">${Y.icon('pen', '#fff', 11)}</button><button type="button" title="Remove" data-a="bin">${Y.icon('bin', '#fff', 11)}</button><span class="l">${t.len ? fmt(t.len) : ''}</span></div>`);
            if (t.art) li.firstChild.style.backgroundImage = `url(${t.art})`;
            li.onclick = async e => {
                const b = e.target.closest('button');
                if (!b) { if (cur && cur.id === t.id) toggle(); else play(t.id); return; }
                if (b.dataset.a === 'bin') { remove(t.id); return; }
                const n = prompt('Song name', t.name);
                if (n && n.trim()) { await patch(t.id, { name: n.trim().slice(0, 120) }); fillList(); paintNow(); }
            };
            listEl.appendChild(li);
        }
    }
    function render(el, ui) {
        if (!document.getElementById('yt-music-css')) { const s = document.createElement('style'); s.id = 'yt-music-css'; s.textContent = MCSS; document.head.appendChild(s); }
        const btn = (a, ic, title, cls) => `<button type="button" data-a="${a}" class="${cls || ''}" title="${title}">${ic ? Y.icon(ic, 'currentColor', 15) : ''}</button>`;
        nowEl = h(`<div class="yt-now"><div class="art">${Y.icon('note', 'rgba(255,255,255,.4)', 26)}</div><div class="mid"><div class="t"></div><div class="a"></div>
            <div class="seek"><span class="s0"></span><div class="bar"><u><i></i></u></div><span class="s1"></span></div>
            <div class="ctl">${btn('shuffle', 'shuffle', 'Shuffle')}${btn('prev', 'prev', 'Back')}${btn('play', '', 'Play', 'big')}${btn('next', 'next', 'Next')}${btn('repeat', '', 'Repeat')}<span class="sp"></span>${Y.icon('vol', 'rgba(255,255,255,.75)', 14)}<input class="yt-range" type="range" min="0" max="100" value="${Math.round(st().vol * 100)}" title="Volume"></div></div></div>`);
        if (Y.lyrics) nowEl.querySelector('.sp').after(Y.lyrics.button());
        const on = (a, f) => { nowEl.querySelector(`[data-a=${a}]`).onclick = f; };
        on('prev', () => prev()); on('next', () => next(false)); on('play', toggle);
        on('shuffle', () => { save('shuffle', !st().shuffle); order = []; paintNow(); });
        on('repeat', () => { const r = st().repeat; save('repeat', r === 'all' ? 'one' : r === 'one' ? 'off' : 'all'); paintNow(); });
        const vol = nowEl.querySelector('.yt-range'); vol.oninput = () => { audio.volume = vol.value / 100; for (const k in OUT) if (OUT[k].volume && OUT[k].ready()) OUT[k].volume(vol.value / 100); }; vol.onchange = () => save('vol', vol.value / 100);
        const bar = nowEl.querySelector('.bar');
        bar.onpointerdown = e => {
            const o = far(), len = o ? o.len() : cur && audio.duration; if (!len) return;
            const r = bar.getBoundingClientRect(); let f = 0; seeking = true; try { bar.setPointerCapture(e.pointerId); } catch (er) {}
            const mv = ev => { f = clamp((ev.clientX - r.left) / r.width, 0, 1); bar.querySelector('i').style.width = f * 100 + '%'; nowEl.querySelector('.s0').textContent = fmt(f * len); };
            const up = () => { bar.onpointermove = bar.onpointerup = bar.onpointercancel = null; seeking = false; if (o) { try { o.seek(f * len); } catch (er) {} } else { audio.currentTime = f * len; keep(); } paintNow(); };
            mv(e); bar.onpointermove = mv; bar.onpointerup = bar.onpointercancel = up;
        };
        el.appendChild(nowEl);
        clearInterval(render.t);
        render.t = setInterval(() => { if (!nowEl || !nowEl.isConnected) { clearInterval(render.t); return; } paintNow(); }, 500);
        listEl = null;
        if (Y.lyrics && Y.lyrics.open()) { Y.lyrics.render(el, ui); paintNow(); return; }

        const top = h(`<div class="yt-bar"><div class="yt-tabs"></div><input class="yt-in" type="text" placeholder="Search"><button type="button" class="yt-btn">Add files</button><button type="button" class="yt-btn go">Add a folder</button></div>`);
        for (const [k, l] of [['added', 'Added'], ['name', 'Name'], ['artist', 'Artist']]) {
            const b = h(`<button type="button" class="${sort === k ? 'on' : ''}">${l}</button>`);
            b.onclick = () => { sort = k; for (const x of b.parentElement.children) x.classList.toggle('on', x === b); fillList(); paintNow(); };
            top.firstChild.appendChild(b);
        }
        const inp = top.querySelector('input'); inp.value = find; inp.oninput = () => { find = inp.value; fillList(); paintNow(); };
        const bs = top.querySelectorAll('.yt-btn'); bs[0].onclick = pickFiles; bs[1].onclick = pickFolder;
        listEl = h('<div class="yt-tracks"></div>');
        listEl.addEventListener('dragover', e => { e.preventDefault(); e.stopPropagation(); listEl.classList.add('drop'); });
        listEl.addEventListener('dragleave', () => listEl.classList.remove('drop'));
        listEl.addEventListener('drop', e => { e.preventDefault(); e.stopPropagation(); listEl.classList.remove('drop'); addFiles([...e.dataTransfer.files]); });
        el.append(top, listEl);
        fillList();
        const foot = h('<div class="yt-foot" style="margin:8px 0 18px;display:flex"><span style="flex:1">They stay on this computer.</span></div>');
        if (tracks.length) {
            const all = tracks.reduce((n, t) => n + (t.len || 0), 0);
            foot.firstChild.textContent = `${tracks.length} song${tracks.length === 1 ? '' : 's'}${all ? ', ' + Math.max(1, Math.round(all / 60)) + ' min' : ''}. They stay on this computer.`;
            const a = h('<a style="cursor:pointer;text-decoration:underline">Remove all</a>'); a.onclick = () => { if (confirm('Remove every song from YetiClient?')) clearAll(); };
            foot.appendChild(a);
        }
        el.appendChild(foot);

        for (const f of pages) { try { f(el, ui); } catch (e) { Y.WARN('music page', e); } }
        const sp = ui.section('Spotify links', 'You only get previews unless you are logged in to Spotify in this browser.');
        const row = h('<div style="display:flex;gap:6.8px"><input class="yt-in" type="text" placeholder="Paste a link to a song, album or playlist" style="flex:1"><button type="button" class="yt-btn go">Play</button></div>');
        const link = row.querySelector('input'), go = () => openSpotify(link.value);
        row.querySelector('button').onclick = go; link.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
        sp.rows.appendChild(row);
        if (spot.ctrl) sp.rows.appendChild(ui.buttonsRow('Player window', '', [{ label: spot.mini ? 'Open' : 'Minimize', onClick: () => { minimize(!spot.mini); repage(); } }, { label: spot.small ? 'Bigger' : 'Smaller', onClick: () => { resize(!spot.small); repage(); } }, { label: 'Close', onClick: () => { closeSpotify(); repage(); } }]));
        const saved = links();
        if (saved.length) {
            const box = h('<div class="yt-tracks"></div>');
            for (const s of saved) {
                const r = h(`<div class="yt-song"><span class="c">${Y.icon('note', '#1db954', 11)}</span><span class="n">${esc(s.name || s.url.replace(/^https?:\/\/open\.spotify\.com\//, '').replace(/\?.*$/, ''))}<small>${esc(kind(s.url))}</small></span><button type="button" title="Remove">${Y.icon('bin', '#fff', 11)}</button></div>`);
                r.onclick = e => { if (e.target.closest('button')) { Y.data('spotify', links().filter(x => x.url !== s.url)); repage(); } else openSpotify(s.url); };
                box.appendChild(r);
            }
            sp.rows.appendChild(box);
        }
        el.appendChild(sp);
        const ks = ui.section('On screen and keys');
        ui.optionRows(mod, ks.rows);
        el.appendChild(ks);
        paintNow();
    }
    const mod = Y.define({
        id: 'music', name: 'Music', item: 'jukebox', cat: 'utility', defaultOn: true, page: 'music',
        desc: 'Your own songs, Spotify or YouTube Music.',
        options: [{ id: 'hud', label: 'Show the song on screen', type: 'bool', def: true }],
        keys: {
            play: { label: 'Play / pause', def: '', ctx: 'any', down: () => toggle() },
            next: { label: 'Next song', def: '', ctx: 'any', down: () => next(false) },
            prev: { label: 'Previous song', def: '', ctx: 'any', down: () => prev() },
            mini: { label: 'Minimize the player window', desc: 'For Spotify and YouTube Music links.', def: '', ctx: 'any', down: () => { if (via === 'youtube') Y.music.fold(); else if (spot.box) minimize(!spot.mini); } }
        },
        disable() { audio.pause(); for (const k in OUT) { try { if (OUT[k].ready()) OUT[k].close(); } catch (e) {} } }
    });
    Y.menu.addPage({ id: 'music', label: 'Music', icon: 'note', color: '#1db954', order: 46, render });
    const cutTo = (s, n) => esc(s.length > n ? s.slice(0, n - 2).trim() + '...' : s);
    Y.hud.add({ id: 'music', mod: 'music', anchor: 'tr', order: 30, every: 250, label: 'Now playing', render: () => {
        if (!mod.o.hud) return null;
        if (cur && !audio.paused) return `<div style="display:flex;align-items:center;gap:8px;text-align:left">${cur.art ? `<img src="${cur.art}" alt="" style="width:30px;height:30px;display:block">` : Y.icon('note', '#7fd8d0', 13)}<div style="min-width:118px"><div>${cutTo(cur.name, 30)}</div>${cur.artist ? `<div class="yt-dim" style="font-size:.84em">${cutTo(cur.artist, 30)}</div>` : ''}<div style="height:2px;margin-top:3px;background:rgba(255,255,255,.25)"><div style="height:2px;width:${Math.round(part() * 100)}%;background:#7fd8d0"></div></div></div></div>`;
        const o = far(); if (o && o.playing()) return `${Y.icon('note', o.color, 10)} ${cutTo(o.title(), 34)}`;
        return null;
    } });
    const pages = [];
    Y.music = { play, toggle, next: () => next(false), prev, spotify: openSpotify, add: addFiles, list: () => tracks.slice(), audio, now: () => cur, song, clock, seek,
        source(id, o) { OUT[id] = o; }, page: f => pages.push(f), only, refresh, repage, state: st, left: id => { if (via === id) via = 'local'; refresh(); } };
    loadList().then(resume);
})();
