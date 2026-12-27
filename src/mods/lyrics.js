/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// The words of the song that's playing: a page in the music player here, the lines in the world in lyrics-world.js.
// They come from LRCLIB (https://lrclib.net), a free collection people add to. It only gets asked while the page or the mod is on.
(function () {
    'use strict';
    const Y = window.__YETI__;
    if (!Y || Y.lyrics || !Y.music) return;
    const { esc, h } = Y, M = Y.music;
    const API = 'https://lrclib.net/api/';
    const now = () => performance.now();

    async function ask(path, params) {
        const c = new AbortController(), t = setTimeout(() => c.abort(), 16083);
        try {
            const r = await fetch(API + path + (params ? '?' + new URLSearchParams(params) : ''), { signal: c.signal, credentials: 'omit', referrerPolicy: 'no-referrer' });
            if (r.status === 404) return null;
            if (!r.ok) throw new Error('lrclib ' + r.status);
            return await r.json();
        } finally { clearTimeout(t); }
    }

    // finding the song
    // "Somebody - Something (Official Video) [4K]" is what videos are called
    const NOISE = /\s*[([][^)\]]*\b(official|video|audio|lyrics?|visuali[sz]er|hd|hq|4k|8k|m\/?v|remaster(ed)?|explicit|clip|colou?r coded|subtitles?|sub)\b[^)\]]*[)\]]/gi;
    const GUEST = /\s*[([]\s*(feat|ft|featuring|with|prod)\b[^)\]]*[)\]]|\s+(feat|ft|featuring)\.?\s.*$/gi;
    const VERSION = /\s+-\s+[^-]*\b(remaster(ed)?|version|edit|mix|mono|stereo|soundtrack)\b[^-]*$/i;
    const tidy = s => String(s || '').replace(NOISE, '').replace(GUEST, '').replace(/\s*\|.*$/, '').replace(VERSION, '').replace(/\s+/g, ' ').trim();
    const plain = s => String(s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    function like(a, b) {
        a = plain(a); b = plain(b); if (!a || !b) return 0; if (a === b) return 1;
        const x = a.split(' '), y = b.split(' '), both = x.filter(w => y.includes(w)).length;
        return Math.max(both / Math.max(x.length, y.length), (' ' + a + ' ').includes(' ' + b + ' ') || (' ' + b + ' ').includes(' ' + a + ' ') ? 0.7 : 0);
    }
    function wanted(s) {
        const w = { title: tidy(s.title), by: String(s.by || '').replace(/VEVO$/, '').trim(), len: s.len || 0, album: s.album || '' };
        const m = (s.video || s.mine && !w.by) && /^(.+?)\s+[-\u2013\u2014]\s+(.+)$/.exec(w.title);
        if (m) { w.by = m[1]; w.title = tidy(m[2]); }
        return w;
    }
    const off = (x, w) => w.len && x.duration ? Math.abs(x.duration - w.len) : null;
    function points(x, w, all) {
        const t = like(tidy(x.trackName), w.title), a = w.by ? like(x.artistName, w.by) : 0.5, d = off(x, w);
        if (t < 0.5 || w.by && a < 0.3) return -1;
        let p = t * 3 + a * 3 + (d === null ? 0 : d <= 2 ? 3 : d <= 5 ? 1.5 : d <= 15 ? 0 : -3) + (x.syncedLyrics ? 2 : x.plainLyrics ? 0.5 : 0) + (x.hasWordSync && (d === null || d <= 2) ? 0.8 : 0);
        // no idea who it's by: the one that is in there the most often is most likely it
        if (!w.by) p += all.filter(y => plain(y.artistName) === plain(x.artistName) && (d === null || off(y, w) <= 2)).length / all.length * 3;
        return p;
    }
    async function find(s) {
        const w = wanted(s), list = [], add = r => { for (const x of [].concat(r || [])) if (x && x.id && !list.some(y => y.id === x.id)) list.push(x); };
        const best = () => { let top = null, p = 0; for (const x of list) { const n = points(x, w, list); if (n > p) { p = n; top = x; } } return top; };
        const sure = () => { const x = best(), d = x && off(x, w); return x && (x.syncedLyrics || x.instrumental) && (d === null || d <= 2); };
        const tries = [() => ask('search', w.by ? { track_name: w.title, artist_name: w.by } : { track_name: w.title })];
        if (w.by && w.len) tries.push(() => ask('get', { track_name: w.title, artist_name: w.by, duration: Math.round(w.len) }));
        tries.push(() => ask('search', { q: (w.by + ' ' + w.title).trim() }));
        if (s.video && s.by && like(s.by, w.by) < 0.3) tries.push(() => ask('search', { track_name: w.by, artist_name: w.title }));   // "Song - Artist"
        let went = 0, err = null;
        for (const go of tries) { try { add(await go()); went++; } catch (e) { err = e; } if (sure()) break; }
        if (!went) throw err;
        return { list, pick: best() };
    }

    // reading the words: [{at, end, text, words: [{at, text}]}], times in seconds
    const CJK = /[\u3040-\u30ff\u3400-\u9fff]/, RTL = /[\u0590-\u08ff]/;
    const pieces = s => RTL.test(s) ? [s] : CJK.test(s) ? s.match(/[\u3040-\u30ff\u3400-\u9fff][^\w\u3040-\u30ff\u3400-\u9fff]*|[^\u3040-\u30ff\u3400-\u9fff]+/g) : s.match(/\S+\s*/g) || [];
    function unquote(v) {
        v = v.trim();
        if (v[0] === "'") return v.slice(1, -1).replace(/''/g, "'");
        if (v[0] === '"') return JSON.parse(v);
        return v;
    }
    // LRCLIB's own format has a time for every word, for some songs. It's YAML, but always these few keys
    function fromFile(y) {
        const out = []; let on = false, line = null, word = null;
        for (const raw of String(y || '').split('\n')) {
            if (!on) { on = /^lines:\s*$/.test(raw); continue; }
            if (!raw.trim()) continue;
            const m = /^(\s*)(- )?(\w+):(?: (.*))?$/.exec(raw); if (!m) return null;
            const [, pad, dash, key, val = ''] = m;
            if (!pad && !dash) break;   // the next part of the file
            if (dash && !pad) { line = { words: [] }; word = null; out.push(line); } else if (dash) { word = {}; line.words.push(word); }
            const o = word && pad.length + (dash ? 2 : 0) > 2 ? word : line;
            if (key === 'text') { if (/^[|>]/.test(val)) return null; o.text = unquote(val); } else if (key === 'start_ms') o.at = val / 1000; else if (key === 'end_ms') o.end = val / 1000;
        }
        return out.length && out.every(l => l.at >= 0 && l.text != null && l.words.every(w => w.at >= 0 && w.text)) ? out : null;
    }
    function fromLrc(t) {
        const out = [], stamp = (m, s) => m * 60 + +s.replace(':', '.');
        for (const raw of String(t || '').split(/\r?\n/)) {
            const m = /^\s*((?:\[\d+:\d+(?:[.:]\d+)?\]\s*)+)(.*)$/.exec(raw); if (!m) continue;
            const text = m[2].replace(/<\d+:\d+(?:[.:]\d+)?>/g, '').trim();
            for (const s of m[1].matchAll(/\[(\d+):(\d+(?:[.:]\d+)?)\]/g)) out.push({ at: stamp(+s[1], s[2]), text, words: [] });
        }
        return out.sort((a, b) => a.at - b.at);
    }
    // no times for the words: long ones take longer to sing
    function spread(l, till) {
        const p = pieces(l.text), all = p.reduce((n, w) => n + w.length + 1, 0), len = Math.min((till - l.at) * 0.9, 0.5 + all * 0.085);
        let n = 0;
        return p.map(text => { const at = l.at + len * n / all; n += text.length + 1; return { at, text }; });
    }
    function read(x) {
        if (!x) return { lines: [], timed: false };
        let lines = null; try { lines = x.hasWordSync ? fromFile(x.lyricsfile) : null; } catch (e) { /* the normal ones will do */ }
        lines = lines || fromLrc(x.syncedLyrics);
        if (!lines.length) return { lines: String(x.plainLyrics || '').split(/\r?\n/).map(t => ({ text: t.trim() })), timed: false };
        lines.forEach((l, i) => {
            const next = lines[i + 1] ? lines[i + 1].at : Math.max(l.at + 6, x.duration || 0);
            l.end = Math.max(l.at + 0.2, Math.min(l.end || next, next));
            l.text = l.text.trim();
            if (/^[\u266a\u266b\s]*$/.test(l.text)) { l.text = ''; l.words = []; }
            if (!l.words.length && l.text) { l.words = spread(l, l.end); l.guess = true; }
        });
        return { lines, timed: true };
    }
    // the same words with the times you pressed yourself, one for every line that isn't empty
    function retime(w, mine, len) {
        const L = w.lines.filter(l => l.text), n = Math.min(mine.length, L.length); if (!n) return w;
        // stopped halfway: the lines after that move along with the last one, or share what's left of the song
        const last = mine[n - 1], by = w.timed ? last - L[n - 1].at : 0, gap = Math.max(1.5, ((len || last + (L.length - n + 1) * 4) - last) / (L.length - n + 1));
        const at = []; L.forEach((l, i) => { const t = i < n ? mine[i] : w.timed ? l.at + by : last + (i - n + 1) * gap; at.push(i ? Math.max(t, at[i - 1] + 0.05) : Math.max(0, t)); });
        const lines = L.map((l, i) => {
            const o = { at: at[i], text: l.text, words: [] }, long = Math.max(w.timed ? l.end - l.at : 0, 1.2 + l.text.length * 0.11);
            o.end = Math.max(o.at + 0.2, Math.min(o.at + long, i + 1 < L.length ? at[i + 1] : len ? Math.max(len, o.at + 1) : Infinity));
            const own = w.timed && !l.guess && l.words.length, k = own ? Math.min(1, (o.end - o.at) / Math.max(0.2, l.end - l.at)) : 1;
            o.words = own ? l.words.map(x => ({ at: o.at + (x.at - l.at) * k, text: x.text })) : spread(o, o.end); o.guess = !own;
            return o;
        });
        return { lines, timed: true, mine: true };
    }

    // the song that's on
    const S = { id: '', song: null, since: 0, state: '', list: [], pick: null, words: read(null), shift: 0, speed: 1, i: -1 };
    const cache = new Map();
    const fixes = () => Y.data('lyricFixes') || {};   // what you changed: other words, or earlier and later
    function fix(more) {
        const f = fixes(), had = f[S.id] || {}, all = Object.keys(f);
        delete f[S.id]; f[S.id] = Object.assign(had, more); if (all.length > 100) delete f[all[0]];
        Y.data('lyricFixes', f);
    }
    const page = () => V.box && V.box.isConnected, on = () => page() || !!(mod && mod._on);
    function reset() { Object.assign(S, { id: '', song: null, state: '', list: [], pick: null, words: read(null), shift: 0, speed: 1, i: -1 }); ck.pos = 0; V.tap = null; V.aim = false; }
    function use(x) {
        S.pick = x; S.words = read(x); S.i = -1; V.tap = null; V.aim = false;
        const f = fixes()[S.id] || {}; if (x && f.times && f.of === x.id) S.words = retime(S.words, f.times, S.song && S.song.len || x.duration);
        S.state = S.words.lines.some(l => l.text) ? 'ok' : x && x.instrumental ? 'silent' : 'none';
        fill();
    }
    async function start(again) {
        const id = S.id, f = fixes()[id] || {};
        S.state = 'looking'; S.shift = f.shift || 0; S.speed = f.speed || 1; fill();
        try {
            let r = again ? null : cache.get(id);
            if (!r) { r = await find(S.song); cache.set(id, r); if (cache.size > 40) cache.delete(cache.keys().next().value); }
            let x = f.pick && r.list.find(y => y.id === f.pick) || null;
            if (f.pick && !x && S.id === id) { x = await ask('get/' + f.pick); if (x) r.list.push(x); }
            if (S.id === id) { S.list = r.list; use(x || r.pick); }
        } catch (e) { if (S.id === id) { S.state = 'error'; fill(); } }
    }
    setInterval(() => {
        if (!on()) return;
        const s = M.song(), t = now();
        if (!s) { if (S.id) { reset(); fill(); } return; }
        if (s.id !== S.id) { reset(); Object.assign(S, { id: s.id, since: t, state: 'wait' }); fill(); }
        S.song = s;
        // the players say what's on a moment before they know how long it is
        if (S.state === 'wait' && s.title && t - S.since > (s.mine ? 0 : 900) && (s.len || s.cut || t - S.since > 4303)) start();
    }, 250);

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    // Where the song is. The players only say it now and then, so count on by yourself in between
    const ck = { raw: NaN, t: 0, pos: 0, on: false };
    function where() {
        const c = M.clock(), t = now();
        if (c.at !== ck.raw || c.on !== ck.on) { ck.raw = c.at; ck.t = t; ck.on = c.on; }
        let p = c.at + (c.on ? Math.min((t - ck.t) / 1000, 1.5) : 0);
        if (c.on && p < ck.pos && ck.pos - p < 0.4) p = ck.pos;
        return (ck.pos = p) * S.speed + lead();
    }
    const lead = () => S.shift - (mod.o.late || 0);
    const seekTo = l => { V.hands = 0; ck.pos = 0; M.seek(Math.max(0, (l.at - lead()) / S.speed)); };
    // timing
    const say = v => { v = Math.round(v * 100) / 100; return v ? Math.abs(v) + 's ' + (v > 0 ? 'earlier' : 'later') : 'on time'; };
    function shiftTo(v) { S.shift = Math.round(Math.min(600, Math.max(-600, v)) * 100) / 100; S.i = -1; fix({ shift: S.shift }); clocks(); }
    const lineNow = l => shiftTo(S.shift + l.at - where());
    function closest() {
        const p = where(); let best = null;
        for (const l of S.words.lines) if (l.text && (!best || Math.abs(l.at - p) < Math.abs(best.at - p))) best = l;
        if (best) lineNow(best);
        return best;
    }
    const byKey = f => () => { if (!follows()) { Y.toast('No words with times right now'); return; } f(); Y.toast('Words ' + say(S.shift)); };
    // the line for that spot, -1 before the first one
    function lineAt(p) {
        const L = S.words.lines; let i = S.i;
        if (i >= L.length || i >= 0 && L[i].at > p) i = -1;
        while (i + 1 < L.length && L[i + 1].at <= p) i++;
        return S.i = i;
    }
    const follows = () => S.state === 'ok' && S.words.timed && !(S.song && S.song.cut);

    // the page
    const CSS = `
/* YetiClient, (c) 2026 Venin. All rights reserved. */
.yt-lyr{height:min(420px,48vh);min-height:180px;overflow-y:auto;background:rgba(0,0,0,.22);padding:14px 8px}
.yt-lyr p{margin:0;padding:6px 12px;font-size:19px;line-height:1.35;opacity:.5;overflow-wrap:anywhere}
.yt-lyr.timed p{cursor:pointer}
.yt-lyr.timed p:hover{opacity:.85}
.yt-lyr p.was{opacity:.32}
.yt-lyr p.cur{opacity:1;color:#7fd8d0}
.yt-lyr:not(.timed) p{opacity:.85;font-size:16px;padding:3px 12px}
.yt-lyr .yt-empty{padding:26px 12px;text-align:center}
.yt-lyr::-webkit-scrollbar{width:9px}
.yt-lyr::-webkit-scrollbar-thumb{background:rgba(255,255,255,.28);border:2px solid transparent;background-clip:padding-box}
.yt-lyb{display:flex;flex-wrap:wrap;align-items:center;gap:6.8px;margin:8px 0 18px;font-size:12px}
.yt-lyb span{flex:1;opacity:.7}
.yt-lyb a{text-decoration:underline;color:inherit}
.yt-lyr p.next{opacity:1;box-shadow:inset 3px 0 #ffd24a}
.yt-lyr.aim p:hover{opacity:1;background:rgba(255,255,255,.1)}
.yt-lyt{display:flex;align-items:center;gap:4px}
.yt-lyt .yt-in{width:74px;text-align:center}`;
    const V = { open: false, box: null, foot: null, time: null, rows: [], cur: -2, hands: 0, other: false, q: '', found: null, aim: false, tap: null };
    const SAY = {
        '': 'Play a song and its words show up here.', wait: 'Looking for the words', looking: 'Looking for the words', silent: 'This song has no words.',
        none: 'Nobody has added the words of this song yet.', error: 'Could not reach lrclib.net.'
    };
    const mins = s => Math.floor(s / 60) + ':' + String(Math.floor(s % 60)).padStart(2, '0');
    const btn = (label, title, f) => { const b = h(`<button type="button" class="yt-btn" title="${esc(title)}">${esc(label)}</button>`); b.onclick = f; return b; };
    function show(yes) { V.open = yes; V.other = false; V.found = null; if (Y.menu.isOpen() && Y.menu.page && Y.menu.page.id === 'music') Y.menu.refresh(); else if (yes) Y.menu.open('music'); }
    function button() {
        const b = h(`<button type="button" class="tx${V.open ? ' on' : ''}" title="${V.open ? 'Back to your songs' : 'The words of this song'}">Lyrics</button>`);
        b.onclick = () => show(!V.open);
        return b;
    }
    function fill() {
        if (!page()) return;
        const box = V.box; box.textContent = ''; V.rows = []; V.cur = -2; V.hands = 0;
        box.classList.toggle('timed', follows() && !V.other && !V.tap); box.classList.toggle('aim', V.aim);
        if (V.other) others(box);
        else if (S.state !== 'ok') {
            box.appendChild(h(`<div class="yt-empty">${SAY[S.state] || ''}</div>`));
            if (S.state === 'error') { const r = h('<div style="text-align:center"></div>'); r.appendChild(btn('Try again', '', () => start(true))); box.appendChild(r); }
        } else S.words.lines.forEach((l, i) => {
            const p = h(`<p dir="auto">${l.text ? esc(l.text) : S.words.timed ? Y.icon('note', 'currentColor', 11) : '&nbsp;'}</p>`);
            if (follows()) p.onclick = () => { if (V.tap) return; if (V.aim) { V.aim = false; lineNow(l); fill(); } else seekTo(l); };
            V.rows[i] = p; box.appendChild(p);
        });
        box.scrollTop = 0;
        foot(); timing(); follow();
    }
    function foot() {
        const f = V.foot; if (!f) return; f.textContent = '';
        if (V.tap) { taps(f); return; }
        const cut = S.song && S.song.cut, x = S.pick;
        const say = S.state !== 'ok' ? '' : cut ? 'You only hear the 30 second preview, so the words can\'t follow it.' : !S.words.timed ? 'These have no times, so they can\'t follow the song.' : '';
        f.appendChild(h(`<span>${say || (x ? esc(x.trackName + ' by ' + x.artistName) + '. ' : '')}${say ? ' ' : ''}Words from <a href="https://lrclib.net" target="_blank" rel="noopener noreferrer">lrclib.net</a>.</span>`));
        if (S.id && S.state !== 'wait' && S.state !== 'looking') f.appendChild(btn(V.other ? 'Back' : 'Wrong song?', '', () => { V.other = !V.other; V.found = null; V.q = ''; fill(); }));
    }
    // everything about when the words come
    let clocks = () => {};   // puts the numbers in there right again
    function timing() {
        const box = V.time; if (!box) return; box.textContent = ''; clocks = () => {};
        if (S.state !== 'ok' || V.other || V.tap || S.song && S.song.cut) return;
        const ui = Y.ui, s = ui.section('Timing');
        if (follows()) {
            const r = h(`<div class="yt-row">${ui.label('This song', 'x')}<div class="yt-lyt"><input class="yt-in" type="text" inputmode="decimal" title="Seconds, with a minus for earlier"></div></div>`), i = r.querySelector('input'), d = r.querySelector('small');
            const by = v => btn((v < 0 ? '-' : '+') + Math.abs(v), `${Math.abs(v)} second${Math.abs(v) === 1 ? '' : 's'} ${v < 0 ? 'earlier' : 'later'}`, () => shiftTo(S.shift - v));
            i.before(by(-1), by(-0.1)); i.after(by(0.1), by(1));
            clocks = () => { i.value = -S.shift || 0; d.textContent = S.shift ? `The words come ${say(S.shift)}.` : 'Minus is earlier, plus is later.'; };
            i.onchange = () => { const v = parseFloat(i.value.replace(',', '.')); if (isFinite(v)) shiftTo(-v); else clocks(); };
            clocks(); s.rows.appendChild(r);
            s.rows.appendChild(ui.buttonsRow('Match it by ear', V.aim ? 'Now click the line you hear.' : 'Press "Line starts now" when one does. Way off? Pick the line you hear.', [
                { label: 'Line starts now', onClick: () => closest() },
                { label: V.aim ? 'Cancel' : 'Pick a line', onClick: () => { V.aim = !V.aim; V.box.classList.toggle('aim', V.aim); timing(); if (V.aim) V.box.scrollIntoView({ block: 'center', behavior: 'smooth' }); } }]));
            s.rows.appendChild(ui.rangeRow({ label: 'Speed of the words', desc: 'For sped up and slowed versions.', min: 50, max: 200, step: 1, get: () => Math.round(S.speed * 100), fmt: v => v + '%', set: v => { S.speed = v / 100; S.i = -1; fix({ speed: S.speed }); } }));
        }
        s.rows.appendChild(ui.buttonsRow('Time every line yourself', S.words.mine ? 'This song has your own times.' : 'The song starts over and you press a button at every line. Works without times too.', [
            ...(S.words.mine ? [{ label: 'Remove mine', onClick: () => { fix({ times: undefined, of: undefined }); use(S.pick); } }] : []),
            { label: S.words.mine ? 'Again' : 'Start', onClick: tapStart }]));
        ui.optionRows(mod, s.rows, l => /every song|Words earlier|Words later|starts now/.test(l));
        box.appendChild(s);
    }
    // your own times: the song starts over, and every press is the next line
    function tapStart() {
        const rows = []; S.words.lines.forEach((l, i) => { if (l.text) rows.push(i); });
        V.aim = false; V.tap = { rows, at: [] }; ck.pos = 0; M.seek(0); if (!M.clock().on) M.toggle();
        fill();
    }
    function tapDraw() {
        const T = V.tap, k = T.rows[T.at.length];
        V.rows.forEach((p, i) => { p.classList.toggle('next', i === k); p.classList.toggle('was', i < k); p.classList.remove('cur'); });
        const p = V.rows[k]; if (p && V.box) V.box.scrollTo({ top: p.offsetTop - V.box.offsetTop - V.box.clientHeight / 2 + p.offsetHeight / 2, behavior: 'smooth' });
    }
    function tapEnd(save) {
        const T = V.tap; V.tap = null;
        if (save && T.at.length) { S.shift = 0; S.speed = 1; fix({ times: T.at, of: S.pick.id, shift: 0, speed: undefined }); use(S.pick); Y.toast('Your times are saved'); } else fill();
    }
    function taps(f) {
        const T = V.tap;
        const hit = () => { if (V.tap !== T) return; where(); T.at.push(Math.round((ck.pos - (mod.o.late || 0)) * 100) / 100); if (T.at.length === T.rows.length) tapEnd(true); else tapDraw(); };
        const b = btn('Next line', 'Space does the same', null);
        // when it goes down, not when it comes back up
        b.addEventListener('pointerdown', e => { if (e.button === 0) hit(); });
        b.addEventListener('keydown', e => { if (['Space', 'Enter', 'ArrowDown'].includes(e.code)) { e.preventDefault(); e.stopPropagation(); if (!e.repeat) hit(); } });
        b.addEventListener('keyup', e => { if (e.code === 'Space') e.preventDefault(); });
        const back = btn('Back', 'One line back', () => { if (T.at.length) { const t = T.at.pop(); ck.pos = 0; M.seek(Math.max(0, t - 3)); tapDraw(); } b.focus(); });
        f.append(h('<span>Press Space or the button when the yellow line starts.</span>'), b, back, btn('Save', 'Lines you didn\'t get to follow the last one', () => tapEnd(true)), btn('Cancel', '', () => tapEnd(false)));
        b.focus({ preventScroll: true }); V.box.scrollIntoView({ block: 'start' }); tapDraw();
    }
    // pick the right song yourself
    function others(box) {
        const w = S.song ? wanted(S.song) : { title: '', by: '' };
        const r = h('<div style="display:flex;gap:6.8px;margin:0 6px 10px"><input class="yt-in" type="text" placeholder="Song and artist" style="flex:1"><button type="button" class="yt-btn go">Search</button></div>'), i = r.querySelector('input');
        i.value = V.q || (w.by + ' ' + w.title).trim();
        const go = async () => { V.q = i.value.trim(); if (!V.q) return; try { V.found = await ask('search', { q: V.q }) || []; } catch (e) { Y.toast('Could not reach lrclib.net'); return; } if (V.other) fill(); };
        r.querySelector('button').onclick = go; i.addEventListener('keydown', e => { if (e.key === 'Enter') go(); });
        box.appendChild(r);
        const list = h('<div class="yt-tracks" style="margin:0 6px"></div>');
        for (const x of (V.found || S.list).filter(y => y.syncedLyrics || y.plainLyrics)) {
            const li = h(`<div class="yt-song${S.pick && x.id === S.pick.id ? ' cur' : ''}"><span class="n">${esc(x.trackName)}<small>${esc(x.artistName)}</small></span>${x.syncedLyrics ? '' : '<span class="l">no times</span>'}<span class="l">${mins(x.duration || 0)}</span></div>`);
            li.onclick = () => { if (!S.list.includes(x)) S.list.push(x); S.shift = 0; S.speed = 1; fix({ pick: x.id, shift: 0, speed: undefined, times: undefined, of: undefined }); V.other = false; use(x); };
            list.appendChild(li);
        }
        if (!list.children.length) list.appendChild(h('<div class="yt-empty">Nothing found</div>'));
        box.appendChild(list);
    }
    // keeps the line in the middle, unless you scrolled a moment ago
    function follow() {
        if (!page() || V.other || V.tap || !follows()) return;
        const i = lineAt(where()); if (i === V.cur) return;
        const first = V.cur === -2; V.cur = i;
        V.rows.forEach((p, k) => { p.classList.toggle('cur', k === i); p.classList.toggle('was', k < i); });
        const p = V.rows[Math.max(i, 0)]; if (!p || now() - V.hands < 4000 && !first) return;
        V.box.scrollTo({ top: p.offsetTop - V.box.offsetTop - V.box.clientHeight / 2 + p.offsetHeight / 2, behavior: first ? 'auto' : 'smooth' });
    }
    function render(el, ui) {
        if (!document.getElementById('yt-lyr-css')) { const s = document.createElement('style'); s.id = 'yt-lyr-css'; s.textContent = CSS; document.head.appendChild(s); }
        V.box = h('<div class="yt-lyr"></div>'); V.foot = h('<div class="yt-lyb"></div>'); V.time = h('<div></div>'); V.aim = false; V.tap = null;
        for (const ev of ['wheel', 'pointerdown']) V.box.addEventListener(ev, () => { V.hands = now(); }, { passive: true });
        el.append(V.box, V.foot, V.time); fill();
        const s = ui.section('In your world', 'Only you see them.');
        s.rows.appendChild(ui.toggleRow({ label: 'Show the words while you play', get: () => Y.mods.isOn(mod), set: v => Y.mods.setOn(mod, v) }));
        ui.optionRows(mod, s.rows, l => !/every song|Words earlier|Words later|starts now/.test(l));
        el.appendChild(s);
    }
    setInterval(() => { try { follow(); } catch (e) { Y.WARN('lyrics page', e); } }, 100);

    // nothing playing: next time the page starts with your songs again
    Y.on('menu', shown => { if (!shown && !M.song()) V.open = false; });

    const mod = Y.define({
        id: 'lyrics', name: 'Lyrics', item: 'writable_book', cat: 'visual', defaultOn: false,
        desc: 'The words of your song in the world around you, or up in the sky.',
        options: [
            { id: 'world', label: 'In the world', desc: 'A few blocks in front of you.', type: 'bool', def: true },
            { id: 'sky', label: 'Above the horizon', desc: 'Behind the hills. They turn with you.', type: 'bool', def: false },
            { id: 'high', label: 'Up in the sky', desc: 'Huge, behind the clouds. They stay where they are, so look up.', type: 'bool', def: false },
            { id: 'words', label: 'One word at a time', desc: 'Off shows the whole line at once.', type: 'bool', def: true },
            { id: 'around', label: 'Colors from what is around you', desc: 'Green in a forest, red in the Nether, and so on.', type: 'bool', def: true },
            { id: 'color', label: 'Color when that\'s off', type: 'color', def: '#ffffff' },
            { id: 'size', label: 'Size', type: 'range', min: 50, max: 200, step: 10, def: 100, fmt: v => v + '%' },
            { id: 'pvp', label: 'Adapt to PvP', desc: 'In a fight the words bend around the player you hit, so you can still see them.', type: 'bool', def: true },
            { id: 'late', label: 'Timing of every song', desc: 'When the words are always off, for example with Bluetooth headphones.', type: 'range', min: -3, max: 3, step: 0.05, def: 0, fmt: v => say(-v) }],
        keys: {
            toggle: { label: 'Turn lyrics on / off', def: '', ctx: 'any', wakes: true, down: () => { const on = !Y.mods.isOn(mod); Y.mods.setOn(mod, on); Y.toast('Lyrics ' + (on ? 'on' : 'off')); } },
            high: { label: 'Up in the sky on / off', def: '', ctx: 'any', wakes: true, down: () => { const on = !(Y.mods.isOn(mod) && mod.o.high); Y.mods.setOpt(mod, 'high', on); if (on) Y.mods.setOn(mod, true); Y.toast('Lyrics up in the sky ' + (on ? 'on' : 'off')); } },
            earlier: { label: 'Words earlier', desc: 'A tenth of a second. Hold it for more.', def: '', ctx: 'any', repeat: true, down: byKey(() => shiftTo(S.shift + 0.1)) },
            later: { label: 'Words later', def: '', ctx: 'any', repeat: true, down: byKey(() => shiftTo(S.shift - 0.1)) },
            now: { label: 'The closest line starts now', def: '', ctx: 'any', down: byKey(closest) },
            page: { label: 'Open the lyrics page', def: '', ctx: 'any', wakes: true, down: () => show(true) }
        },
        extraRows(into, ui) { if (!V.open) into.appendChild(ui.buttonsRow('The whole song', 'Also on the Music page.', [{ label: 'Open', onClick: () => show(true) }])); }
    });
    // this was one setting before
    const old = Y.mods.opt(mod, 'where');
    if (old) { Y.mods.setOpt(mod, 'world', old !== 'sky'); Y.mods.setOpt(mod, 'sky', old !== 'world'); Y.mods.setOpt(mod, 'where', undefined); }
    Y.lyrics = { mod, open: () => V.open, show, button, render, state: S, where, lineAt, follows, read, retime, closest, shiftTo, find, wanted };
})();
