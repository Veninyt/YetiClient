/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// YouTube Music through YouTube's own player, and Spotify with your own account.
(function () {
    'use strict';
    const Y = window.__YETI__;
    if (!Y || Y.__musicOnline) return;
    Y.__musicOnline = true;
    const { esc, h, clamp } = Y;
    const M = Y.music;
    const script = src => new Promise((res, rej) => { const s = document.createElement('script'); s.src = src; s.async = true; s.onload = res; s.onerror = () => rej(new Error(src + ' did not load')); document.head.appendChild(s); });

    // youtube music
    // YouTube wants its video on screen while it plays, so minimized it's still there as a little picture in the bar
    const yt = { player: null, box: null, playing: false, at: 0, len: 0, name: '', by: '', id: '', list: '', small: false, mini: false, loading: null };
    function parseTube(s) {
        let u; try { u = new URL(String(s || '').trim()); } catch (e) { return null; }
        const host = u.hostname.replace(/^(www|m|music)\./, ''); if (host !== 'youtube.com' && host !== 'youtu.be') return null;
        const ok = v => /^[\w-]{6,64}$/.test(v || '') ? v : '';
        const id = ok(host === 'youtu.be' ? u.pathname.slice(1) : u.searchParams.get('v') || (/^\/(?:shorts|embed|live)\/([\w-]+)/.exec(u.pathname) || [])[1]), list = ok(u.searchParams.get('list'));
        return id || list ? { id, list } : null;
    }
    function tubeApi() {
        if (window.YT && window.YT.Player) return Promise.resolve(window.YT);
        if (yt.loading) return yt.loading;
        yt.loading = new Promise((res, rej) => {
            const was = window.onYouTubeIframeAPIReady;
            window.onYouTubeIframeAPIReady = () => { if (typeof was === 'function') { try { was(); } catch (e) {} } res(window.YT); };
            script('https://www.youtube.com/iframe_api').catch(e => { yt.loading = null; rej(e); });
        });
        return yt.loading;
    }
    const css = document.createElement('style');
    css.textContent = `
.yt-tube{position:fixed;right:12px;bottom:12px;width:330px;pointer-events:auto;background:rgba(15,16,26,.86);border:3px solid rgba(255,255,255,.28);z-index:1}
.yt-tube.small{width:206px}
.yt-tube .hd{display:flex;align-items:center;gap:6px;padding:4px 6px;font-size:12px;letter-spacing:1px;cursor:move}
.yt-tube .hd span{flex:1;min-width:0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.yt-tube .hd button{all:unset;cursor:pointer;padding:2px 6px;border:2px solid rgba(255,255,255,.2);font-size:11px}
.yt-tube .hd button:hover{background:rgba(255,255,255,.12)}
.yt-tube iframe{display:block;border:0;width:100%;height:200px}
.yt-tube .hd [data-a=play],.yt-tube .hd [data-a=next]{display:none}
.yt-tube.mini{display:flex;align-items:center;width:auto;max-width:330px;border-width:2px}
.yt-tube.mini .hd{flex:1;min-width:0}
.yt-tube.mini .hd>svg,.yt-tube.mini .hd [data-a=size],.yt-tube.mini .hd [data-a=close]{display:none}
.yt-tube.mini .hd [data-a=play],.yt-tube.mini .hd [data-a=next]{display:flex;border-color:transparent}
.yt-tube.mini .pl{order:-1;flex:none;width:64px;height:36px;overflow:hidden;pointer-events:none}
.yt-tube.mini iframe{width:356px;height:200px;transform:scale(.18);transform-origin:0 0}
.yt-acc{display:flex;align-items:center;gap:10px;padding:8px 10px;background:rgba(0,0,0,.22);font-size:13px}
.yt-acc img{width:30px;height:30px;display:block}
.yt-acc span{flex:1}
.yt-plh{display:flex;flex-wrap:wrap;align-items:center;gap:8px 10px;padding:8px 10px;background:rgba(0,0,0,.22);font-size:13px}
.yt-plh .c{width:44px;height:44px;flex:none;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.35) center/cover}
.yt-plh .n{flex:1 1 170px;min-width:0}
.yt-plh .n b{display:block;font-weight:normal;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.yt-plh .n small{display:block;margin-top:3px;font-size:11.5px;opacity:.6;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.yt-plh .yt-in{flex:1 1 150px;width:0;max-width:220px}
.yt-pl{max-height:436px;overflow-y:auto}
.yt-pl .yt-song{flex:none}
.yt-pl .yt-song.no{opacity:.45;cursor:default}
.yt-pl::-webkit-scrollbar{width:9px}
.yt-pl::-webkit-scrollbar-thumb{background:rgba(255,255,255,.28);border:2px solid transparent;background-clip:padding-box}
.yt-plf{display:flex;align-items:center;justify-content:center;gap:12px;min-height:30px;text-align:center}
.yt-plf:empty{display:none}`;
    (document.head || document.documentElement).appendChild(css);
    function tubeBox() {
        if (yt.box && yt.box.isConnected) return yt.box;
        const b = yt.box = h(`<div class="yt-tube"><div class="hd">${Y.icon('note', '#ff4b4b', 11)}<span>YouTube Music</span><button type="button" data-a="play" title="Play / pause"></button><button type="button" data-a="next" title="Next">${Y.icon('next', '#fff', 10)}</button><button type="button" data-a="mini">Minimize</button><button type="button" data-a="size">Smaller</button><button type="button" data-a="close">Close</button></div><div class="pl"></div></div>`);
        b.querySelector('[data-a=size]').onclick = () => { yt.small = !yt.small; fitTube(); };
        b.querySelector('[data-a=mini]').onclick = () => fold(!yt.mini);
        b.querySelector('[data-a=play]').onclick = () => { if (yt.player && yt.player.playVideo) { if (yt.playing) yt.player.pauseVideo(); else yt.player.playVideo(); } };
        b.querySelector('[data-a=next]').onclick = () => tubeSkip(1);
        b.querySelector('[data-a=close]').onclick = () => closeTube();
        for (const t of ['keydown', 'keyup', 'mousedown', 'wheel']) b.addEventListener(t, e => e.stopPropagation());
        b.querySelector('.hd').addEventListener('mousedown', e => {
            if (e.target.closest('button')) return;
            const r = b.getBoundingClientRect(), dx = e.clientX - r.left, dy = e.clientY - r.top;
            const mv = ev => { Object.assign(b.style, { left: clamp(ev.clientX - dx, 0, innerWidth - r.width) + 'px', top: clamp(ev.clientY - dy, 0, innerHeight - r.height) + 'px', right: 'auto', bottom: 'auto' }); };
            const up = () => { window.removeEventListener('mousemove', mv, true); window.removeEventListener('mouseup', up, true); };
            window.addEventListener('mousemove', mv, true); window.addEventListener('mouseup', up, true);
        });
        (document.getElementById('yeti-root') || document.body).appendChild(b);
        yt.mini = !!Y.data('tubeMini'); fitTube();
        return b;
    }
    function fitTube() {
        const b = yt.box; if (!b) return;
        const was = b.getBoundingClientRect();
        b.classList.toggle('small', yt.small && !yt.mini); b.classList.toggle('mini', yt.mini);
        b.querySelector('[data-a=size]').textContent = yt.small ? 'Bigger' : 'Smaller'; b.querySelector('[data-a=mini]').textContent = yt.mini ? 'Open' : 'Minimize';
        tubeTitle();
        // when you moved it, it keeps the side of the screen it's on
        if (b.style.left) {
            const r = b.getBoundingClientRect(), x = was.left + was.width / 2 > innerWidth / 2 ? was.right - r.width : was.left, y = was.top + was.height / 2 > innerHeight / 2 ? was.bottom - r.height : was.top;
            b.style.left = clamp(x, 0, Math.max(0, innerWidth - r.width)) + 'px'; b.style.top = clamp(y, 0, Math.max(0, innerHeight - r.height)) + 'px';
        }
    }
    function fold(on) { yt.mini = on; Y.data('tubeMini', on); fitTube(); }
    function tubeTitle() {
        const b = yt.box; if (!b) return;
        b.querySelector('.hd span').textContent = yt.mini && yt.name || 'YouTube Music';
        b.querySelector('[data-a=play]').innerHTML = Y.icon(yt.playing ? 'pause' : 'play', '#fff', 10);
    }
    const songs = () => Y.data('youtube') || [];
    function info() {
        try {
            const d = yt.player.getVideoData() || {}; if (!d.title) return;
            yt.name = d.title; yt.by = String(d.author || '').replace(/ - Topic$/, ''); yt.id = d.video_id || yt.id; tubeTitle();
            const all = songs(), it = all.find(x => x.url === yt.url);
            if (it && !it.name) { it.name = (yt.list && !yt.first ? '' : d.title).slice(0, 90) || d.title.slice(0, 90); Y.data('youtube', all); M.repage(); }
        } catch (e) { /* not ready */ }
    }
    const TUBE_ERR = { 100: 'That video is gone or private', 101: 'Its owner only allows it on YouTube itself', 150: 'Its owner only allows it on YouTube itself' };
    function tubeState(e) {
        const s = e.data; yt.playing = s === 1 || s === 3;
        if (s === 1) M.only('youtube');
        tubeTitle(); info();
        if (s === 0) { if (M.state().repeat === 'one') { yt.player.seekTo(0); yt.player.playVideo(); } else if (!yt.list) tubeSkip(1, true); }
        M.refresh();
    }
    function tubeSkip(d, ended) {
        if (yt.list) { if (d > 0) yt.player.nextVideo(); else yt.player.previousVideo(); return; }
        const all = songs(), i = all.findIndex(x => x.url === yt.url), s = M.state();
        if (d < 0 && yt.at > 3 || all.length < 2) { if (ended && s.repeat === 'off') return; yt.player.seekTo(0); yt.player.playVideo(); return; }
        if (ended && s.repeat === 'off' && i === all.length - 1) return;
        let n = (i + d + all.length) % all.length; if (s.shuffle && d > 0) { n = Math.floor(Math.random() * (all.length - 1)); if (n >= i) n++; }
        openTube(all[n].url);
    }
    async function openTube(link) {
        const w = parseTube(link); if (!w) { Y.toast('That is not a YouTube Music link'); return; }
        let api; try { api = await tubeApi(); } catch (e) { Y.toast('Could not reach YouTube'); return; }
        Object.assign(yt, { url: link.trim(), list: w.list, id: w.id, name: '', by: '', at: 0, len: 0 });
        const have = songs().find(x => x.url === yt.url) || { url: yt.url, name: '' };
        Y.data('youtube', [have, ...songs().filter(x => x.url !== yt.url)].slice(0, 12));
        M.only('youtube');
        const b = tubeBox();
        if (yt.player && yt.player.loadVideoById) { if (w.list) yt.player.loadPlaylist({ list: w.list, listType: 'playlist' }); else yt.player.loadVideoById(w.id); M.repage(); return; }
        const pl = b.querySelector('.pl'); pl.innerHTML = '<div></div>';
        yt.player = new api.Player(pl.firstChild, {
            width: '100%', height: 200, videoId: w.id || undefined,
            playerVars: Object.assign({ autoplay: 1, playsinline: 1, origin: location.origin }, w.list ? { list: w.list, listType: 'playlist' } : {}),
            events: {
                onReady: () => { try { yt.player.setVolume(M.state().vol * 100); yt.player.playVideo(); } catch (e) {} info(); M.repage(); }, onStateChange: tubeState,
                onError: e => { Y.toast(TUBE_ERR[e.data] || 'YouTube could not play that'); yt.playing = false; M.refresh(); }
            }
        });
    }
    function closeTube() { try { if (yt.player) yt.player.destroy(); } catch (e) {} yt.player = null; yt.playing = false; if (yt.box) { yt.box.remove(); yt.box = null; } M.left('youtube'); M.repage(); }
    setInterval(() => { if (!yt.player || !yt.player.getCurrentTime) return; try { yt.at = yt.player.getCurrentTime() || 0; yt.len = yt.player.getDuration() || 0; } catch (e) {} }, 500);
    M.source('youtube', {
        color: '#ff4b4b', ready: () => !!(yt.player && yt.player.playVideo), playing: () => yt.playing, at: () => yt.at, len: () => yt.len, title: () => yt.name || 'YouTube Music', sub: () => (yt.by ? yt.by + ', ' : '') + 'YouTube Music',
        song: () => yt.id && yt.name ? { id: 'youtube:' + yt.id, title: yt.name, by: yt.by, len: yt.len, video: true } : null,
        art: () => yt.id ? `https://i.ytimg.com/vi/${yt.id}/mqdefault.jpg` : '', toggle: () => yt.playing ? yt.player.pauseVideo() : yt.player.playVideo(), pause: () => yt.player.pauseVideo(),
        seek: s => { yt.at = s; yt.player.seekTo(s, true); }, skip: tubeSkip, volume: v => yt.player.setVolume(v * 100), close: closeTube
    });

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    // your spotify account
    // Spotify only lets an app play whole songs for up to 5 people its owner put on a list. So there is no YetiClient app:
    // everybody makes their own one, which is free, and pastes its Client ID here. Nothing of this goes to the Yeti server.
    const BACK = 'https://miniblox.io/robots.txt', KEY = 'yeti.spotify';   // an empty page, so signing in doesn't load the game twice
    const SCOPE = 'streaming user-read-email user-read-private user-read-playback-state user-modify-playback-state playlist-read-private user-library-read';
    const keep = v => { try { if (v) localStorage.setItem(KEY, JSON.stringify(v)); else localStorage.removeItem(KEY); } catch (e) {} return v; };
    const me = { t: (() => { try { return JSON.parse(localStorage.getItem(KEY) || 'null'); } catch (e) { return null; } })(), who: null, sdk: null, dev: '', st: null, stAt: 0, found: null, lists: null, waiting: null, q: '', open: null, run: null };
    const b64 = b => btoa(String.fromCharCode(...new Uint8Array(b))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    async function token(body) {
        const r = await fetch('https://accounts.spotify.com/api/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(body) });
        const j = await r.json().catch(() => ({}));
        if (!r.ok || !j.access_token) { const e = new Error(j.error_description || j.error || 'Spotify said no'); e.gone = j.error === 'invalid_grant'; throw e; }
        me.t = keep({ id: body.client_id, a: j.access_token, r: j.refresh_token || (me.t && me.t.r), till: Date.now() + (j.expires_in - 60) * 1000 });
        return me.t.a;
    }
    let renewing = null;
    function access() {
        if (!me.t) return Promise.reject(new Error('Sign in first'));
        if (Date.now() < me.t.till) return Promise.resolve(me.t.a);
        renewing = renewing || token({ grant_type: 'refresh_token', refresh_token: me.t.r, client_id: me.t.id }).catch(e => { if (e.gone) signOut(); throw e; }).finally(() => { renewing = null; });
        return renewing;
    }
    const wait = ms => new Promise(res => setTimeout(res, ms));
    async function api(path, method, body, tries) {
        const r = await fetch('https://api.spotify.com/v1' + path, { method: method || 'GET', headers: Object.assign({ Authorization: 'Bearer ' + await access() }, body ? { 'Content-Type': 'application/json' } : {}), body: body ? JSON.stringify(body) : undefined });
        if (r.status === 204 || r.status === 202) return null;
        const t = await r.text(); let j = null; try { j = t ? JSON.parse(t) : null; } catch (e) { /* some answers are plain text */ }
        if (r.ok) return j;
        const full = r.status === 429 && /QUOTA_EXCEEDED/.test(t);
        // long playlists take a lot of requests, so wait when Spotify asks for it
        if (r.status === 429 && !method && !full && (tries || 0) < 4) {
            const secs = +r.headers.get('Retry-After') || 2 ** ((tries || 0) + 1);
            if (secs <= 30) { await wait(secs * 1000); return api(path, method, body, (tries || 0) + 1); }
        }
        const er = new Error(full ? 'Your Spotify app reached its limit, try again later' : r.status === 403 ? 'Spotify didn\'t allow that. You need Premium, and your account has to be on your app\'s list' : r.status === 429 ? 'Too fast for Spotify, wait a bit' : j && j.error && j.error.message || 'Spotify error ' + r.status);
        er.status = r.status; throw er;
    }
    const say = e => Y.toast(String(e && e.message || e));
    async function signIn(id) {
        id = String(id || '').trim(); if (!/^[0-9a-f]{32}$/i.test(id)) { Y.toast('A Client ID is 32 letters and numbers long'); return; }
        const v = b64(crypto.getRandomValues(new Uint8Array(48))), state = 'yeti' + b64(crypto.getRandomValues(new Uint8Array(12)));
        // open the window right away, browsers block it when you wait
        const w = window.open('about:blank', 'yeti-spotify', 'width=480,height=720'); if (!w) { Y.toast('Allow pop-ups for Miniblox, then try again'); return; }
        const c = b64(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(v)));
        me.waiting = { v, state, id }; Y.data('spotifyApp', id);
        w.location.href = 'https://accounts.spotify.com/authorize?' + new URLSearchParams({ client_id: id, response_type: 'code', redirect_uri: BACK, state, scope: SCOPE, code_challenge_method: 'S256', code_challenge: c });
    }
    const line = 'BroadcastChannel' in window ? new BroadcastChannel('yeti-spotify') : null;
    if (line) line.onmessage = async e => {
        const d = e.data || {}, w = me.waiting; if (!w || d.state !== w.state) return; me.waiting = null;
        if (!d.code) { Y.toast(d.error === 'access_denied' ? 'You didn\'t sign in' : 'Spotify: ' + d.error); return; }
        try { await token({ grant_type: 'authorization_code', code: d.code, redirect_uri: BACK, client_id: w.id, code_verifier: w.v }); await start(); Y.toast('Signed in to Spotify'); } catch (er) { say(er); }
        M.repage();
    };
    function signOut() { try { if (me.sdk) me.sdk.disconnect(); } catch (e) {} Object.assign(me, { t: keep(null), who: null, sdk: null, dev: '', st: null, found: null, lists: null, open: null, run: null }); accountPart.asked = false; M.left('account'); M.repage(); }
    // this browser tab shows up as a speaker in Spotify
    let starting = null;
    function start() {
        if (me.dev) return Promise.resolve();
        starting = starting || (async () => {
            me.who = await api('/me');
            if (!window.Spotify) await new Promise((res, rej) => { window.onSpotifyWebPlaybackSDKReady = res; script('https://sdk.scdn.co/spotify-player.js').catch(rej); });
            await new Promise((res, rej) => {
                const p = me.sdk = new window.Spotify.Player({ name: 'YetiClient', getOAuthToken: cb => { access().then(cb, () => {}); }, volume: M.state().vol });
                const t = setTimeout(() => rej(new Error('Spotify took too long')), 15841);
                p.addListener('ready', d => { clearTimeout(t); me.dev = d.device_id; res(); });
                p.addListener('not_ready', () => { me.dev = ''; });
                p.addListener('initialization_error', e => rej(new Error(e.message))); p.addListener('authentication_error', e => rej(new Error(e.message)));
                p.addListener('account_error', () => rej(new Error('Playing whole songs needs Spotify Premium')));
                p.addListener('playback_error', e => say(e));
                p.addListener('player_state_changed', s => { const old = me.st, was = old && !old.paused; me.st = s; me.stAt = Date.now(); if (s && !s.paused && !was) M.only('account'); if (ranOut(old, s)) runOn(); M.refresh(); mark(); });
                p.connect();
            });
        })().finally(() => { starting = null; });
        return starting;
    }
    async function put(body, run) {
        try { await start(); try { me.sdk.activateElement(); } catch (e) {} me.run = run || null; await api('/me/player/play?device_id=' + encodeURIComponent(me.dev), 'PUT', body); M.only('account'); } catch (e) { say(e); }
    }
    const song = () => me.st && me.st.track_window && me.st.track_window.current_track;
    M.source('account', {
        color: '#1db954', ready: () => !!(me.sdk && song()), playing: () => !!me.st && !me.st.paused, len: () => me.st ? me.st.duration / 1000 : 0,
        at: () => !me.st ? 0 : Math.min(me.st.duration, me.st.position + (me.st.paused ? 0 : Date.now() - me.stAt)) / 1000,
        title: () => (song() || {}).name || 'Spotify',
        song: () => { const s = song(); return s && !/:episode:/.test(s.uri) ? { id: s.uri, title: s.name, by: ((s.artists || [])[0] || {}).name || '', album: (s.album || {}).name || '', len: me.st.duration / 1000 } : null; },
        sub: () => ((song() || {}).artists || []).map(a => a.name).join(', '), art: () => { const a = song() && song().album, i = a && a.images || []; return i.length ? i[0].url : ''; },
        toggle: () => me.sdk.togglePlay(), pause: () => me.sdk.pause(), seek: s => me.sdk.seek(Math.floor(s * 1000)), volume: v => me.sdk.setVolume(v),
        skip: d => d > 0 ? me.run && atLast(me.st) && moreIn(me.run) ? runOn() : me.sdk.nextTrack() : me.st && me.st.position > 3225 ? me.sdk.seek(0) : me.sdk.previousTrack(), close: () => { try { me.sdk.disconnect(); } catch (e) {} me.sdk = null; me.dev = ''; me.st = null; me.run = null; M.left('account'); }
    });
    const pic = o => { const i = o && o.images || []; const u = i.length ? i[i.length - 1].url : ''; return /^https:\/\/[\w./-]+$/.test(u) ? u : ''; };
    async function search(q) {
        me.q = q; if (!q.trim()) { me.found = null; return; }
        const r = await api('/search?' + new URLSearchParams({ q, type: 'track', limit: 10 }));
        me.found = (r && r.tracks && r.tracks.items || []).filter(Boolean).map(t => ({ uri: t.uri, name: t.name, by: (t.artists || []).map(a => a.name).join(', '), art: pic(t.album), len: t.duration_ms / 1000 }));
    }
    async function lists() {
        const all = [];
        for (let i = 0; i < 40; i++) {
            const r = await api('/me/playlists?limit=50&offset=' + i * 50);
            all.push(...(r && r.items || []).filter(Boolean)); if (!r || !r.next) break;
        }
        me.lists = [{ liked: true, name: 'Liked Songs', by: '' }, ...all.map(p => ({ ctx: p.uri, id: p.id, name: p.name, by: p.owner && p.owner.display_name || '', art: pic(p), total: (p.items || p.tracks || {}).total }))];
    }

    // the songs in a playlist, loaded while you scroll. A search needs all of them
    const FIELDS = 'next,total,items(is_local,item(uri,name,type,duration_ms,artists(name),album(images),show(name),images))';
    const count = n => n + (n === 1 ? ' song' : ' songs');
    const time = s => { s = Math.round(s || 0); const m = Math.floor(s / 60); return (m > 59 ? Math.floor(m / 60) + ':' + String(m % 60).padStart(2, '0') : m) + ':' + String(s % 60).padStart(2, '0'); };
    function more(l) {
        if (l.done) return Promise.resolve();
        l.busy = l.busy || (async () => {
            l.err = '';
            try {
                const r = await api(l.liked ? '/me/tracks?limit=50&offset=' + l.from : `/playlists/${encodeURIComponent(l.id)}/items?` + new URLSearchParams({ limit: 100, offset: l.from, additional_types: 'track,episode', fields: FIELDS }));
                if (!r || !Array.isArray(r.items)) throw Object.assign(new Error('no songs'), { status: 403 });
                r.items.forEach((i, n) => {
                    const t = i && (i.item || i.track); if (!t || !t.uri) return;   // taken off Spotify
                    l.songs.push({ uri: t.uri, at: l.from + n, name: t.name || 'Unknown', by: (t.artists || []).map(a => a.name).filter(Boolean).join(', ') || t.show && t.show.name || '', art: pic(t.album || t), len: t.duration_ms / 1000, local: !!i.is_local || /^spotify:local:/.test(t.uri) });
                });
                l.from += r.items.length; if (r.total != null) l.total = r.total;
                l.done = !r.next || !r.items.length;
            } catch (e) {
                l.shut = !l.liked && (e.status === 403 || e.status === 404);
                l.err = l.shut ? 'Spotify doesn\'t let your app see the songs in this playlist. Play still works.' : String(e && e.message || e);
                throw e;
            }
        })().finally(() => { l.busy = null; });
        return l.busy;
    }
    const uris = t => t ? [t.uri, t.linked_from && t.linked_from.uri].filter(Boolean) : [];
    const current = st => uris(st && st.track_window && st.track_window.current_track);
    // Liked Songs isn't a playlist Spotify can start by itself. It gets 100 songs at a time, and the next 100 after the last one
    const moreIn = r => r.to < r.l.songs.length || !r.l.done;
    const inRun = st => !!me.run && current(st).some(u => me.run.uris.includes(u));
    const atLast = st => inRun(st) && (st.shuffle ? !(st.track_window.next_tracks || []).length : current(st).includes(me.run.uris[me.run.uris.length - 1]));
    function ranOut(old, s) {
        if (!me.run || !s || !old || old.paused || !atLast(old)) return false;
        if (/^spotify:(playlist|album|artist):/.test(s.context && s.context.uri || '')) { me.run = null; return false; }   // you started something else
        return s.paused ? s.position === 0 : !inRun(s);
    }
    function runOn() { const r = me.run; me.run = null; if (r && moreIn(r)) playFrom(r.l, r.to); }
    async function playFrom(l, i) {
        const x = l.songs[i];
        if (!l.liked) {
            if (!x) return;
            // by its link, so it's still the right song when the playlist changed. The same song twice needs its number
            return put({ context_uri: l.ctx, offset: l.songs.findIndex(y => y.uri === x.uri) < i ? { position: x.at } : { uri: x.uri } });
        }
        try { while (!l.done && l.songs.length < i + 50) await more(l); } catch (e) { if (!l.songs[i]) return say(e); }
        draw(l);
        const to = Math.min(i + 100, l.songs.length), list = l.songs.slice(i, to).filter(y => !y.local).map(y => y.uri);
        if (list.length) return put({ uris: list }, { l, to, uris: list });
    }
    function openList(x) {
        me.open = Object.assign({ from: 0, done: false, busy: null, err: '', shut: false, songs: [], q: '', want: 100, top: 0 }, x);
        const sc = document.querySelector('.yt-scroll'); me.back = sc ? sc.scrollTop : 0;
        M.repage(); if (me.sec) me.sec.scrollIntoView({ block: 'start' });
    }
    function closeList() { me.open = null; M.repage(); const sc = document.querySelector('.yt-scroll'); if (sc) sc.scrollTop = me.back || 0; }
    const pick = x => {
        if (x.ctx || x.liked) return openList(x);
        const i = me.found.indexOf(x); put({ uris: me.found.slice(i).concat(me.found.slice(0, i)).map(t => t.uri) });
    };
    // the song that's playing
    function mark() {
        const l = me.open; if (!l || !l.box) return;
        const now = current(me.st); for (const r of l.box.children) r.classList.toggle('cur', now.includes(r.dataset.uri));
    }
    function draw(l, again) {
        const box = l.box; if (!box) return;
        if (again) { box.textContent = ''; l.seen = l.shown = 0; }
        const q = l.q.trim().toLowerCase(), now = current(me.st);
        while (l.seen < l.songs.length && l.shown < l.want) {
            const i = l.seen++, x = l.songs[i]; if (q && !(x.name + ' ' + x.by).toLowerCase().includes(q)) continue;
            const r = row(x, '#1db954'); r.dataset.uri = x.uri; r.appendChild(h(`<span class="l">${x.len ? time(x.len) : ''}</span>`));
            r.classList.toggle('cur', now.includes(x.uri)); r.classList.toggle('no', x.local);
            r.onclick = () => { if (x.local) Y.toast('That file is only on your computer, Spotify can\'t play it here'); else playFrom(l, i); };
            box.appendChild(r); l.shown++;
        }
        const n = l.total != null ? l.total : l.done ? l.songs.length : null;
        l.sub.textContent = [n != null ? count(n) : '', l.by].filter(Boolean).join(', ');
        l.foot.textContent = l.err || (!l.done && (q || !l.songs.length) ? l.songs.length ? `Searching, ${l.songs.length} of ${l.total}` : 'Loading' : l.shown ? '' : q ? 'Nothing found' : 'No songs in here');
        if (l.err && !l.shut) { const b = h('<button type="button" class="yt-btn">Try again</button>'); b.onclick = () => { l.err = ''; draw(l); fill(l); }; l.foot.appendChild(b); }
    }
    // goes on until the list is full or, when you search, until every song was looked at
    async function fill(l) {
        if (l.filling) return; l.filling = true;
        try {
            while (me.open === l && l.box && l.box.isConnected && !l.err) {
                const low = l.box.scrollHeight - l.box.scrollTop - l.box.clientHeight < 400;
                if (low && l.seen < l.songs.length) { l.want += 100; draw(l); } else if (!l.done && (low || l.q.trim())) { await more(l); draw(l); } else break;
            }
        } catch (e) { draw(l); }
        l.filling = false;
    }
    const row = (x, color) => {
        const r = h(`<div class="yt-song"><span class="c">${x.art ? '' : Y.icon('note', color, 11)}</span><span class="n">${esc(x.name)}${x.by ? `<small>${esc(x.by)}</small>` : ''}</span></div>`);
        if (x.art) r.firstChild.style.backgroundImage = `url(${x.art})`;
        return r;
    };

    // the page
    const input = (hint, button, go) => {
        const r = h(`<div style="display:flex;gap:6.8px"><input class="yt-in" type="text" placeholder="${esc(hint)}" style="flex:1"><button type="button" class="yt-btn go">${esc(button)}</button></div>`), i = r.querySelector('input');
        r.querySelector('button').onclick = () => go(i.value); i.addEventListener('keydown', e => { if (e.key === 'Enter') go(i.value); });
        return r;
    };
    function tubePart(el, ui) {
        const s = ui.section('YouTube Music', 'Copy a link in YouTube Music with Share. The video stays on screen while it plays.');
        s.rows.appendChild(input('Paste a link to a song or playlist', 'Play', openTube));
        if (yt.box) s.rows.appendChild(ui.buttonsRow('Player window', '', [{ label: yt.mini ? 'Open' : 'Minimize', onClick: () => { fold(!yt.mini); M.repage(); } }, { label: yt.small ? 'Bigger' : 'Smaller', onClick: () => { yt.small = !yt.small; fitTube(); M.repage(); } }, { label: 'Close', onClick: closeTube }]));
        const box = h('<div class="yt-tracks"></div>');
        for (const x of songs()) {
            const w = parseTube(x.url) || {}, r = row({ name: x.name || x.url.replace(/^https?:\/\/(www\.|music\.)?/, ''), by: w.list ? 'Playlist' : '' }, '#ff4b4b');
            r.appendChild(h(`<button type="button" title="Remove">${Y.icon('bin', '#fff', 11)}</button>`));
            r.onclick = e => { if (e.target.closest('button')) { Y.data('youtube', songs().filter(y => y.url !== x.url)); M.repage(); } else openTube(x.url); };
            box.appendChild(r);
        }
        if (box.children.length) s.rows.appendChild(box);
        el.appendChild(s);
    }
    function listPart(s, l) {
        const top = h(`<div class="yt-plh"><button type="button" class="yt-backb" title="All playlists">${Y.icon('back', '#fff', 10)}</button><span class="c">${l.art ? '' : Y.icon(l.liked ? 'heart' : 'note', '#1db954', 14)}</span><span class="n"><b>${esc(l.name)}</b><small></small></span><input class="yt-in" type="text" placeholder="Search"><button type="button" class="yt-btn go">Play</button></div>`);
        if (l.art) top.querySelector('.c').style.backgroundImage = `url(${l.art})`;
        top.querySelector('.yt-backb').onclick = closeList;
        top.querySelector('.go').onclick = () => { if (l.liked) playFrom(l, 0); else put({ context_uri: l.ctx }); };
        const q = top.querySelector('input'); q.value = l.q;
        q.oninput = () => { l.q = q.value; l.want = 100; draw(l, true); l.box.scrollTop = l.top = 0; clearTimeout(l.typing); l.typing = setTimeout(fill, 250, l); };
        l.box = h('<div class="yt-tracks yt-pl"></div>'); l.sub = top.querySelector('small'); l.foot = h('<div class="yt-empty yt-plf"></div>');
        l.box.onscroll = () => { l.top = l.box.scrollTop; fill(l); };
        s.rows.append(top, l.box, l.foot); draw(l, true);
    }
    function accountPart(el, ui) {
        const s = me.sec = ui.section('Your Spotify account', me.t ? '' : 'Play any song and your own playlists. Needs Spotify Premium.');
        if (!me.t) {
            const how = h(`<div class="yt-foot" style="margin:0 0 8px;line-height:1.6">Spotify wants everybody to use their own app for this. Make one at <a href="https://developer.spotify.com/dashboard" target="_blank" rel="noopener" style="text-decoration:underline">developer.spotify.com/dashboard</a>, it's free. Tick Web API and Web Playback SDK there, and add this as the Redirect URI:</div>`);
            s.rows.appendChild(how);
            s.rows.appendChild(ui.buttonsRow(BACK, '', [{ label: 'Copy', onClick: b => { navigator.clipboard.writeText(BACK).then(() => { b.firstElementChild.textContent = 'Copied'; }, () => Y.toast('Could not copy it')); } }]));
            const r = input('Client ID of your app', 'Sign in', signIn); r.querySelector('input').value = Y.data('spotifyApp') || ''; s.rows.appendChild(r);
            el.appendChild(s); return;
        }
        const head = h(`<div class="yt-acc">${Y.icon('users', '#1db954', 14)}<span>${esc(me.who && me.who.display_name || 'Signed in')}</span><button type="button" class="yt-btn">Sign out</button></div>`);
        head.querySelector('button').onclick = signOut; s.rows.appendChild(head);
        if (me.open) { listPart(s, me.open); el.appendChild(s); me.open.box.scrollTop = me.open.top; fill(me.open); return; }
        const find = input('Search for a song', 'Search', q => search(q).then(M.repage, say)); find.querySelector('input').value = me.q; s.rows.appendChild(find);
        const box = h('<div class="yt-tracks"></div>');
        for (const x of me.found || me.lists || []) { const r = row(x, '#1db954'); if (x.total != null) r.appendChild(h(`<span class="l">${count(x.total)}</span>`)); r.onclick = () => pick(x); box.appendChild(r); }
        if (me.found && !me.found.length) box.appendChild(h('<div class="yt-empty" style="padding:12px 6px;text-align:center">Nothing found</div>'));
        s.rows.appendChild(box);
        if (me.found) s.rows.appendChild(ui.buttonsRow('', '', [{ label: 'Back to your playlists', onClick: () => { me.found = null; me.q = ''; M.repage(); } }]));
        else if (!me.lists && !accountPart.asked) { accountPart.asked = true; Promise.all([me.who ? 0 : api('/me').then(w => { me.who = w; }), lists()]).then(M.repage, e => { accountPart.asked = false; say(e); }); }
        el.appendChild(s);
    }
    M.page(accountPart); M.page(tubePart);
    me.track = id => api('/tracks/' + id);
    Object.assign(M, { youtube: openTube, account: me, fold: () => { if (yt.box) fold(!yt.mini); } });
})();
