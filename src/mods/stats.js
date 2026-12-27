/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// Kills, deaths, playtime, blocks and clicks per planet, per day and in total
(function () {
    'use strict';
    const Y = window.__YETI__;
    if (!Y || Y.__stats) return;
    Y.__stats = true;
    const { num, clamp, esc, h, strip } = Y;
    const G = () => Y.game();
    const now = () => performance.now();

    // counters
    const FIELDS = [
        // id, label, kind
        ['play', 'Time played', 'time'],
        ['kills', 'Kills', 'n'],
        ['deaths', 'Deaths', 'n'],
        ['kd', 'K/D', 'ratio'],
        ['streak', 'Best kill streak', 'n'],
        ['hits', 'Hits landed', 'n'],
        ['swings', 'Left clicks', 'n'],
        ['acc', 'Accuracy', 'pct'],
        ['cps', 'Best CPS', 'n'],
        ['dmg', 'Damage taken', 'hp'],
        ['placed', 'Blocks placed', 'n'],
        ['broken', 'Blocks broken', 'n'],
        ['walked', 'Distance moved', 'dist'],
        ['jumps', 'Jumps', 'n'],
        ['chat', 'Messages sent', 'n'],
        ['joins', 'Games joined', 'n'],
        ['games', 'Matches finished', 'n']
    ];
    const blank = () => ({ play: 0, kills: 0, deaths: 0, streak: 0, hits: 0, swings: 0, cps: 0, dmg: 0, placed: 0, broken: 0, walked: 0, jumps: 0, chat: 0, joins: 0, games: 0 });
    const modeName = id => ({ kitpvp: 'KitPvP', skywars: 'SkyWars', bedwars: 'BedWars', duels: 'Duels', survival: 'Survival', creative: 'Creative', blockhunt: 'Block Hunt', parkour: 'Parkour', oneinthequiver: 'One in the Quiver', oitq: 'One in the Quiver', eggwars: 'Egg Wars', planet: 'Planet', adventure: 'Adventure', unknown: 'Other' })[id] || String(id || 'Other').replace(/[_-]/g, ' ').replace(/\b\w/g, c => c.toUpperCase());
    const load = () => {
        const d = Y.data('stats') || {};
        const o = { all: Object.assign(blank(), d.all || {}), modes: d.modes || {}, days: d.days || {}, planets: d.planets || {}, since: d.since || Date.now(), migrated: d.migrated || 0 };
        // statistics from before planets were tracked: keep them, labelled by the game mode they were counted in
        if (o.migrated < 1) {
            for (const [mid, m] of Object.entries(o.modes)) {
                if (!m || !num(m.play, 0) && !num(m.kills, 0) && !num(m.deaths, 0)) continue;
                o.planets['earlier:' + mid] = Object.assign(blank(), m, { name: modeName(mid), cat: mid, earlier: 1, first: o.since, last: Date.now(), visits: num(m.joins, 0) });
            }
            o.migrated = 1;
        }
        return o;
    };
    let saved = load();
    Y.data('stats', saved);
    let session = blank(), sessionStart = Date.now(), curStreak = 0;
    let dirty = false;
    const save = () => { if (!dirty) return; dirty = false; Y.data('stats', saved); };
    setInterval(save, 15598);
    window.addEventListener('beforeunload', save);

    const modeId = () => { try { const g = G(); const m = g.info && g.info.gamemode; return String((m && (m.id || m)) || 'unknown'); } catch (e) { return 'unknown'; } };
    // the planet (world or server) you are on: name from the server, keyed so every instance of the same world adds up
    const cleanName = n => strip(String(n || '')).replace(/^[^\p{L}\p{N}]+/u, '').replace(/\s+/g, ' ').trim();
    function planetNow() {
        try {
            const g = G(), si = g && g.serverInfo; if (!si) return null;
            const name = cleanName(si.serverName) || cleanName(si.serverId); if (!name) return null;
            return { key: 'p:' + name.toLowerCase(), name, cat: String(si.serverCategory || modeId() || ''), type: String(si.worldType || '') };
        } catch (e) { return null; }
    }
    function planetEntry() {
        const p = planetNow(); if (!p) return null;
        let e = saved.planets[p.key];
        if (!e) e = saved.planets[p.key] = Object.assign(blank(), { name: p.name, cat: p.cat, type: p.type, first: Date.now(), last: Date.now(), visits: 0 });
        else { e.name = p.name; if (p.cat) e.cat = p.cat; if (p.type) e.type = p.type; }
        return e;
    }
    function trimPlanets() {
        const keys = Object.keys(saved.planets);
        if (keys.length <= 250) return;
        keys.sort((a, b) => num(saved.planets[a].last, 0) - num(saved.planets[b].last, 0));
        for (const k of keys.slice(0, keys.length - 250)) if (!saved.planets[k].earlier) delete saved.planets[k];
    }
    const today = () => new Date().toISOString().slice(0, 10);
    function bump(k, v = 1, max) {
        if (!Y.mods.isOn('stats')) return;
        const mid = modeId(), day = today();
        const m = saved.modes[mid] || (saved.modes[mid] = blank());
        const d = saved.days[day] || (saved.days[day] = blank());
        const p = Y.inWorld() ? planetEntry() : null;
        if (p) p.last = Date.now();
        for (const o of p ? [session, saved.all, m, d, p] : [session, saved.all, m, d]) {
            if (max) o[k] = Math.max(num(o[k], 0), v);
            else o[k] = num(o[k], 0) + v;
        }
        dirty = true;
    }
    function trimDays() { const keys = Object.keys(saved.days).sort(); while (keys.length > 60) delete saved.days[keys.shift()]; }

    // watchers
    const myName = () => { const g = G(), p = g && g.player; return strip(String((p && (p.name || (p.profile && p.profile.username))) || (g && g.info && g.info.username) || '')).trim(); };
    const health = e => { try { if (typeof e.getHealth === 'function') return e.getHealth(); } catch (er) {} return num(e.health, NaN); };
    let ctrl = null;
    (async () => { try { const ns = await Y.importModule(await Y.indexReady()); for (const v of Y.exportsOf(ns)) if (v && typeof v === 'object' && typeof v.giveHotbarItem === 'function') { ctrl = v; break; } } catch (e) {} })();
    const looked = () => { try { const o = ctrl && ctrl.objectMouseOver; return o || null; } catch (e) { return null; } };

    // clicks, CPS and hits
    const clicks = [];
    let leftDown = false, lastRight = 0;
    const recent = new Map();   // entity -> {t, name}
    let feedSeen = false;
    window.addEventListener('mousedown', e => {
        if (!Y.playing()) return;
        if (e.button === 2) { lastRight = now(); return; }
        if (e.button !== 0) return;
        leftDown = true;
        const t = now(); clicks.push(t); while (clicks.length && t - clicks[0] > 1000) clicks.shift();
        bump('swings'); bump('cps', clicks.length, true);
        const o = looked(), ent = o && o.entity;
        if (!ent) return;
        const hurt = e => num(e.hurtTime, 0), h0 = hurt(ent), most = Y.hitTries ? Y.hitTries() : 6;
        let tries = 0;
        const check = () => {
            const h1 = hurt(ent);
            if (h1 > h0 || (h0 === 0 && h1 > 0)) {
                const r = recent.get(ent); if (r && now() - r.t < 400) return;   // a click before this one got it
                bump('hits');
                recent.set(ent, { t: now(), name: strip(String(ent.name || (ent.profile && ent.profile.username) || '')).trim(), player: !!ent.profile });
                Y.emit('hit', ent);
            } else if (++tries < most) setTimeout(check, 50);
        };
        setTimeout(check, 40);
    }, true);
    window.addEventListener('mouseup', e => { if (e.button === 0) leftDown = false; }, true);
    window.addEventListener('blur', () => { leftDown = false; });
    Y.stats = { cps: () => { const t = now(); while (clicks.length && t - clicks[0] > 1000) clicks.shift(); return clicks.length; } };

    // kills: the game's kill feed, with hit tracking as a backup on servers that have none
    function addKill(name) {
        bump('kills'); curStreak++; bump('streak', curStreak, true);
        Y.emit('kill', name);
    }
    function addDeath() {
        if (now() - lastDeath < 3000) return;
        lastDeath = now(); bump('deaths'); curStreak = 0;
    }
    let lastDeath = 0;
    function onFeed(text) {
        feedSeen = true;
        const me = myName(); if (!me) return;
        const t = strip(String(text || '')).replace(/\s+/g, ' ').trim();
        const i = t.toLowerCase().indexOf(me.toLowerCase());
        if (i < 0) return;
        const VERB = /^(killed|eliminated|slew|slain|destroyed|knocked out|finished|shot|defeated|pummeled|pushed)\b/i;
        const kill = victim => { victim = String(victim || '').replace(/[^\w]/g, ''); for (const [e, r] of recent) if (r.name && r.name.toLowerCase() === victim.toLowerCase()) recent.delete(e); addKill(victim); };
        if (i === 0) {
            // "<me> killed <victim>" is a kill, "<me> was killed by <x>" / "<me> fell..." is a death
            const rest = t.slice(me.length).trim();
            if (VERB.test(rest)) kill(rest.split(/\s+/).pop());
            else addDeath();
        } else {
            const before = t.slice(0, i).trim();
            if (/\b(by|to)$/i.test(before) || /\bwhile fighting$/i.test(before)) kill(t.split(/\s+/)[0]);   // "<victim> was killed by <me>"
            else if (/\b(killed|eliminated|slew|destroyed|knocked out|finished|shot|defeated)$/i.test(before)) addDeath();   // "<x> killed <me>"
        }
    }
    function hookChat() {
        const g = G(), c = g && g.chat;
        if (!c || c.__ytStats || typeof c.addChat !== 'function') return;
        const orig = c.addChat;
        c.addChat = function (msg) {
            try { if (msg && msg.killFeed) onFeed(msg.text); } catch (e) {}
            return orig.apply(this, arguments);
        };
        c.__ytStats = true;
    }
    Y.on('chatsend', v => { if (v && v.trim() && v[0] !== '/') bump('chat'); });

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    // blocks
    function hookWorld(w) {
        if (!w || w.__ytStats || typeof w.setBlockState !== 'function') return;
        const orig = w.setBlockState;
        w.setBlockState = function (pos, state) {
            let before = null;
            try { before = this.getBlockState(pos); } catch (e) {}
            const r = orig.apply(this, arguments);
            try { judgeBlock(pos, before, state); } catch (e) {}
            return r;
        };
        Object.defineProperty(w, '__ytStats', { value: true });
    }
    const isAir = st => { try { const b = st && st.getBlock ? st.getBlock() : null; return !b || (b.isAir && b.isAir()); } catch (e) { return true; } };
    function judgeBlock(pos, before, after) {
        if (!pos || !Y.inWorld()) return;
        const p = G().player; if (!p || !p.pos) return;
        const dx = pos.x + 0.5 - p.pos.x, dy = pos.y + 0.5 - (p.pos.y + 1.6), dz = pos.z + 0.5 - p.pos.z;
        if (dx * dx + dy * dy + dz * dz > 7 * 7) return;
        const wasAir = isAir(before), nowAir = isAir(after);
        if (wasAir && !nowAir && now() - lastRight < 350) bump('placed');
        else if (!wasAir && nowAir && leftDown) {
            const o = looked();
            const b = o && o.blockPos; if (b && (b.x !== pos.x || b.y !== pos.y || b.z !== pos.z)) return;
            bump('broken');
        }
    }

    // time, distance, jumps, damage, deaths, matches
    let last = null, lastHp = null, lastTick = 0, wasGround = true, lastSummary = null, wasDead = false;
    Y.on('join', w => {
        hookWorld(w); bump('joins');
        setTimeout(() => { const p = planetEntry(); if (p) { p.visits = num(p.visits, 0) + 1; p.last = Date.now(); dirty = true; trimPlanets(); } }, 1500);
        last = null; lastHp = null; recent.clear(); feedSeen = false;
        try { lastSummary = G().info.lastGameSummary || null; } catch (e) { lastSummary = null; }
    });
    Y.on('leave', () => { last = null; lastHp = null; save(); });
    Y.on('tick', () => {
        hookChat();
        const g = G(), p = g && g.player;
        const t = now(), dt = lastTick ? Math.min(2000, t - lastTick) : 0; lastTick = t;
        if (!Y.inWorld() || !p || !p.pos) return;
        if (!document.hidden && dt) bump('play', dt);
        // movement (ignores teleports and riding)
        if (last) {
            const d = Math.hypot(p.pos.x - last.x, p.pos.z - last.z);
            if (d < 12 && !p.ridingEntity) bump('walked', d);
        }
        last = { x: p.pos.x, z: p.pos.z };
        // damage + deaths
        const hp = health(p), dead = !!(g.info && g.info.showDeathScreen) || (Number.isFinite(hp) && hp <= 0);
        if (Number.isFinite(hp) && lastHp != null && hp < lastHp && !dead) bump('dmg', lastHp - hp);
        if (dead && !wasDead) addDeath();
        wasDead = dead;
        lastHp = Number.isFinite(hp) ? hp : lastHp;
        // matches
        try { const s = g.info.lastGameSummary; if (s && s !== lastSummary) { lastSummary = s; bump('games'); } } catch (e) {}
        // backup kill tracking
        for (const [e, r] of recent) {
            const age = t - r.t;
            const died = num(e.deathTime, 0) > 0 || (Number.isFinite(health(e)) && health(e) <= 0) || e.dead || !g.world.entities.has(e.id);
            if (died && age < 6000) { if (!feedSeen) addKill(r.name); recent.delete(e); }
            else if (age > 6000) recent.delete(e);
        }
        trimDays();
    });
    // jumps: count take-offs from the ground while moving up
    Y.on('frame', () => {
        if (!Y.inWorld()) return;
        const p = G().player; if (!p) return;
        const ground = !!p.onGround;
        if (wasGround && !ground && num(p.motion && p.motion.y, 0) > 0.2 && !(p.abilities && p.abilities.flying)) bump('jumps');
        wasGround = ground;
    });

    // display
    const fmt = (kind, o) => {
        if (kind === 'ratio') { const d = num(o.deaths, 0), k = num(o.kills, 0); return d ? (k / d).toFixed(2) : k ? k.toFixed(2) : '0.00'; }
        if (kind === 'pct') { const s = num(o.swings, 0); return s ? Math.round(num(o.hits, 0) / s * 100) + '%' : '-'; }
        return null;
    };
    function value(id, kind, o) {
        const f = fmt(kind, o); if (f != null) return f;
        const v = num(o[id], 0);
        if (kind === 'time') { const s = Math.floor(v / 1000), hh = Math.floor(s / 3600), mm = Math.floor(s / 60) % 60; return hh ? `${hh}h ${mm}m` : mm ? `${mm}m ${s % 60}s` : `${s % 60}s`; }
        if (kind === 'dist') return v >= 1000 ? (v / 1000).toFixed(2) + ' km' : Math.round(v) + ' m';
        if (kind === 'hp') return (Math.round(v / 2 * 10) / 10) + ' hearts';
        return Math.round(v).toLocaleString();
    }

    function grid(o, keys) {
        const el = h('<div class="yt-stats"></div>');
        for (const [id, label, kind] of FIELDS) {
            if (keys && !keys.includes(id)) continue;
            el.appendChild(h(`<div><span>${esc(label)}</span><span>${esc(value(id, kind, o))}</span></div>`));
        }
        return el;
    }
    // saved data
    // Planets Miniblox itself remembers you playing (its "Jump back in" list), its own play-time counter,
    // and the replays you recorded on each planet. Read when the page opens, never sent anywhere.
    function gamePlanets() {
        const out = new Map();
        try {
            const list = JSON.parse(localStorage.getItem('recentlyPlayedV2') || '[]');
            for (const r of Array.isArray(list) ? list : []) {
                if (!r || r.kind !== 'planet' || !r.worldName) continue;
                const name = cleanName(r.worldName);
                if (name) out.set('p:' + name.toLowerCase(), { name, owner: r.ownerUsername ? String(r.ownerUsername) : '', cat: String(r.gameMode || 'planet'), type: String(r.worldType || '') });
            }
        } catch (e) { /* not there */ }
        return out;
    }
    const gamePlayMs = () => { const v = num(+localStorage.getItem('rl_play_ms'), 0); return v > 0 ? v : 0; };
    let recCache = null, recAt = 0;
    async function recordings() {
        if (recCache && now() - recAt < 30000) return recCache;
        const out = new Map();
        try {
            const R = window.__MBREPLAY__;
            const list = R && typeof R.list === 'function' ? await R.list() : [];
            for (const m of list || []) {
                const name = cleanName(m.server); if (!name) continue;
                const k = 'p:' + name.toLowerCase(), o = out.get(k) || { ms: 0, n: 0, last: 0 };
                o.ms += num(m.duration, 0); o.n++; o.last = Math.max(o.last, num(m.created, 0) + num(m.duration, 0));
                out.set(k, o);
            }
        } catch (e) { /* replay mod off */ }
        recCache = out; recAt = now();
        return out;
    }
    const ago = t => {
        if (!t) return '-';
        const s = (Date.now() - t) / 1000;
        if (s < 90) return 'now';
        if (s < 3600) return Math.round(s / 60) + 'm ago';
        if (s < 86400) return Math.round(s / 3600) + 'h ago';
        if (s < 86400 * 30) return Math.round(s / 86400) + 'd ago';
        return new Date(t).toLocaleDateString();
    };
    // every planet with numbers, plus the ones only Miniblox or your replays remember
    async function planetRows() {
        const rec = await recordings(), game = gamePlanets(), rows = new Map();
        for (const [k, e] of Object.entries(saved.planets)) rows.set(k, { k, e, owner: '', rec: rec.get(k) || null });
        for (const [k, g] of game) {
            const r = rows.get(k);
            if (r) r.owner = g.owner; else rows.set(k, { k, e: Object.assign(blank(), { name: g.name, cat: g.cat, type: g.type, last: 0 }), owner: g.owner, rec: rec.get(k) || null, onlyGame: true });
        }
        for (const [k, o] of rec) if (!rows.has(k)) rows.set(k, { k, e: Object.assign(blank(), { name: '', last: 0 }), rec: o, onlyRec: true });
        for (const r of rows.values()) {
            if (r.onlyRec) { try { const list = await window.__MBREPLAY__.list(); const m = list.find(x => 'p:' + cleanName(x.server).toLowerCase() === r.k); r.e.name = cleanName(m && m.server) || r.k.slice(2); r.e.cat = m && m.category || ''; } catch (e) { r.e.name = r.k.slice(2); } }
            r.last = Math.max(num(r.e.last, 0), r.rec ? r.rec.last : 0);
        }
        const here = planetNow();
        return [...rows.values()].sort((a, b) => (here && b.k === here.key) - (here && a.k === here.key) || (b.e.earlier ? -1 : 0) - (a.e.earlier ? -1 : 0) || b.last - a.last || num(b.e.play, 0) - num(a.e.play, 0));
    }
    function planetsTable(rows, onPick) {
        if (!rows.length) return h('<div class="yt-empty">You haven\'t joined any planets yet</div>');
        const here = planetNow();
        const t = h(`<table class="yt-tbl yt-ptbl"><thead><tr><th>Planet</th><th class="n">Played</th><th class="n">Kills</th><th class="n">Deaths</th><th class="n">K/D</th><th class="n">Blocks</th><th class="n">Recorded</th><th class="n">Last</th></tr></thead><tbody></tbody></table>`);
        const tb = t.querySelector('tbody');
        for (const r of rows) {
            const e = r.e, none = r.onlyGame || r.onlyRec;
            const sub = [e.earlier ? 'older games' : modeName(e.cat || ''), r.owner ? 'by ' + r.owner : '', here && r.k === here.key ? 'you are here' : ''].filter(Boolean).join(', ');
            const tr = h(`<tr class="yt-prow"><td><div class="yt-pn">${esc(e.name || '?')}</div><div class="yt-ps">${esc(sub)}</div></td>
                <td class="n">${none ? '-' : value('play', 'time', e)}</td><td class="n">${none ? '-' : value('kills', 'n', e)}</td><td class="n">${none ? '-' : value('deaths', 'n', e)}</td>
                <td class="n">${none ? '-' : fmt('ratio', e)}</td><td class="n">${none ? '-' : (num(e.placed, 0) + num(e.broken, 0)).toLocaleString()}</td>
                <td class="n">${r.rec ? value('play', 'time', { play: r.rec.ms }) : '-'}</td><td class="n">${e.earlier ? '-' : esc(ago(r.last))}</td></tr>`);
            tr.onclick = () => onPick(r);
            tb.appendChild(tr);
        }
        const wrap = h('<div class="yt-pwrap"></div>');   // scrolls sideways in a narrow window instead of cutting columns off
        wrap.appendChild(t);
        return wrap;
    }
    function daysTable() {
        const keys = Object.keys(saved.days).sort().reverse().slice(0, 14);
        if (!keys.length) return h('<div class="yt-empty">Nothing yet</div>');
        const t = h(`<table class="yt-tbl"><thead><tr><th>Day</th><th class="n">Played</th><th class="n">Kills</th><th class="n">Deaths</th><th class="n">Hits</th><th class="n">Moved</th></tr></thead><tbody></tbody></table>`);
        const tb = t.querySelector('tbody');
        for (const k of keys) {
            const o = saved.days[k], d = new Date(k + 'T12:00:00');
            tb.appendChild(h(`<tr><td>${esc(d.toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' }))}</td><td class="n">${value('play', 'time', o)}</td><td class="n">${value('kills', 'n', o)}</td><td class="n">${value('deaths', 'n', o)}</td><td class="n">${value('hits', 'n', o)}</td><td class="n">${value('walked', 'dist', o)}</td></tr>`));
        }
        return t;
    }

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    let view = 'planets', picked = null;
    // draws into its own box, so a page switch (which reuses the scroll area) stops the live refresh
    function render(host, ui) {
        const el = h('<div class="yt-statsbox"></div>');
        host.appendChild(el);
        paint(el, ui);
    }
    async function paint(el, ui) {
        save();
        const seq = el.__seq = (el.__seq || 0) + 1;
        const rows = view === 'planets' || view === 'here' ? await planetRows() : null;
        if (seq !== el.__seq || !el.isConnected) return;
        el.innerHTML = '';
        const tabs = h('<div class="yt-tabs"></div>');
        for (const [id, l] of [['planets', 'Planets'], ['here', 'This planet'], ['all', 'All time'], ['days', 'By day']]) {
            const b = h(`<button type="button" class="${view === id ? 'on' : ''}">${l}</button>`);
            b.onclick = () => { view = id; picked = null; paint(el, ui); };
            tabs.appendChild(b);
        }
        el.appendChild(tabs);
        const here = planetNow();
        if (view === 'planets' && picked) {
            const r = rows.find(x => x.k === picked) || null;
            const e = r ? r.e : blank();
            const bits = [];
            if (r && r.e.earlier) bits.push('From before YetiClient counted each planet on its own.');
            else {
                if (r && r.owner) bits.push('Made by ' + r.owner + '.');
                if (num(e.first, 0)) bits.push('First played ' + new Date(e.first).toLocaleDateString() + '.');
                if (num(e.visits, 0)) bits.push('Joined ' + e.visits + ' time' + (e.visits === 1 ? '' : 's') + '.');
                if (r && r.rec) bits.push(r.rec.n + ' replay' + (r.rec.n === 1 ? '' : 's') + ', ' + value('play', 'time', { play: r.rec.ms }) + ' recorded.');
                if (r && (r.onlyGame || r.onlyRec)) bits.push('No numbers yet, they start the next time you join.');
            }
            const s = ui.section(e.name || 'Planet', bits.join(' '));
            s.rows.appendChild(grid(e));
            el.appendChild(s);
            const back = h('<div style="margin-top:8px"></div>');
            back.appendChild(ui.buttonsRow('', '', [{ label: 'All planets', onClick: () => { picked = null; paint(el, ui); } }]));
            el.appendChild(back);
        } else if (view === 'planets') {
            const n = rows.filter(r => !r.e.earlier).length;
            const s = ui.section('', n ? 'Click a planet to see everything.' : '');
            s.rows.appendChild(planetsTable(rows, r => { picked = r.k; paint(el, ui); }));
            el.appendChild(s);
        } else if (view === 'here') {
            const r = here ? rows.find(x => x.k === here.key) : null;
            const s = ui.section(here ? here.name : 'This planet', here ? (r && num(r.e.first, 0) ? 'Since ' + new Date(r.e.first).toLocaleDateString() + (num(r.e.visits, 0) ? ', joined ' + r.e.visits + ' time' + (r.e.visits === 1 ? '' : 's') : '') + (curStreak ? ', on a ' + curStreak + ' kill streak' : '') : 'You just started here.') : 'You\'re not on a planet.');
            s.rows.appendChild(grid(r ? r.e : blank()));
            el.appendChild(s);
        } else if (view === 'all') {
            const gm = gamePlayMs();
            const s = ui.section('All time', 'Since ' + new Date(saved.since).toLocaleDateString() + '.' + (gm ? ' Miniblox says you played ' + value('play', 'time', { play: gm }) + ' in this browser.' : ''));
            s.rows.appendChild(grid(saved.all)); el.appendChild(s);
        } else {
            const s = ui.section('Last two weeks'); s.rows.appendChild(daysTable()); el.appendChild(s);
        }
        const opts = ui.section('Options');
        opts.rows.appendChild(ui.toggleRow({ label: 'Keep counting', get: () => Y.mods.isOn('stats'), set: v => Y.mods.setOn('stats', v) }));
        opts.rows.appendChild(ui.buttonsRow('Reset', '', [
            { label: 'This planet', onClick: () => { const p = planetNow(); if (!p || !saved.planets[p.key]) return; if (!confirm('Reset the statistics for ' + p.name + '?')) return; delete saved.planets[p.key]; dirty = true; save(); paint(el, ui); } },
            { label: 'Everything', kind: 'bad', onClick: () => { if (!confirm('Reset all your statistics? You can\'t undo this.')) return; saved = { all: blank(), modes: {}, days: {}, planets: {}, since: Date.now(), migrated: 1 }; dirty = true; save(); session = blank(); paint(el, ui); } }
        ]));
        el.appendChild(opts);
        if (!document.getElementById('yt-stats-css')) {
            const st = document.createElement('style'); st.id = 'yt-stats-css';
            st.textContent = '.yt-stats{columns:2;column-gap:24px}.yt-stats>div{display:flex;justify-content:space-between;gap:10px;padding:5px 8px;font-size:13.5px;break-inside:avoid}.yt-stats>div:nth-child(odd){background:rgba(255,255,255,.07)}.yt-stats span+span{color:#ffe98a}.yt-ptbl .yt-prow{cursor:pointer}.yt-ptbl .yt-prow:hover td{background:rgba(255,255,255,.07)}.yt-pn{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:220px}.yt-ps{font-size:10.5px;opacity:.6;margin-top:2px;white-space:nowrap}.yt-pwrap{overflow-x:auto;max-width:100%}.yt-pwrap::-webkit-scrollbar{height:9px}.yt-pwrap::-webkit-scrollbar-thumb{background:rgba(255,255,255,.28)}.yt-ptbl td.n,.yt-ptbl th.n{white-space:nowrap}';
            document.head.appendChild(st);
        }
        // live refresh while a counting view is open
        clearTimeout(el.__t);
        if (view === 'here' || view === 'all' || (view === 'planets' && picked && here && picked === here.key)) el.__t = setTimeout(() => { if (el.isConnected) paint(el, ui); }, 3000);
    }

    Y.define({ id: 'stats', name: 'Statistics', item: 'paper', cat: 'utility', defaultOn: true, page: 'stats', desc: 'Kills, deaths and playtime for every planet.' });
    Y.menu.addPage({ id: 'stats', label: 'Statistics', icon: 'chart', color: '#7fd8d0', order: 40, render });
    Y.tabs.add({ id: 'stats', label: 'Statistics', icon: 'chart', color: '#7fd8d0', render });

    Y.cmd.add('stats', () => Y.menu.open('stats'), 'stats - your statistics');
})();
