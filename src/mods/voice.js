/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// Voice chat. Talks to the same relay as the separate Miniblox Voice Chat extension (miniblox-voicechat-server),
// so both can hear each other. Everything goes through the relay, players never connect to each other.
(function () {
    'use strict';
    const Y = window.__YETI__;
    if (!Y || Y.__voice) return;
    Y.__voice = true;

    // The separate extension got here first. Two of them would fight over the mic, so stay out of its way.
    if (window.__MBVC__) {
        Y.menu.addPage({ id: 'voice', label: 'Voice Chat', icon: 'mic', color: '#ffaa5a', order: 44, render(el, ui) {
            const s = ui.section('');
            s.rows.appendChild(ui.buttonsRow('Miniblox Voice Chat is already installed', 'Remove that extension if you want to use this one instead.', [{ label: 'Open its menu', onClick: () => { Y.menu.close(); window.__MBVC__.openMenu(); } }]));
            el.appendChild(s);
        } });
        return;
    }

    const { h, esc, clamp, toast } = Y;
    const PROTO = 2;
    const SERVER_URL = 'wss://mbvc.mbvoice.workers.dev/v2';
    const RANGE = 48;            // blocks, same as Simple Voice Chat
    const WHISPER_RANGE = 24;
    const FULL_VOLUME_DIST = 3;
    const FRAME_MS = 60;         // Opus packet length
    const JITTER = 0.12;         // seconds of buffer for incoming voice
    const MAX_DELAY = 0.26;      // skip packets instead of falling further behind than this
    const now = () => performance.now();

    // settings

    const DEFAULTS = {
        enabled: false, mode: 'ptt', threshold: -50, micGain: 100, volume: 100, spatial: true, showIcons: true, muted: false, deafened: false,
        micId: '', speakerId: '', noiseSuppression: true, echoCancellation: true, autoGain: true, invites: true, playerVol: {}, playerMuted: {}
    };
    let old = null;   // what the separate extension saved, if it was ever used here
    try { old = JSON.parse(localStorage.getItem('mbvc.settings.v1')); } catch (e) { /* none */ }
    const S = { ...DEFAULTS };
    {
        const saved = Y.data('voice') || old || {};
        for (const k in DEFAULTS) if (saved[k] !== null && typeof saved[k] === typeof DEFAULTS[k]) S[k] = saved[k];
        S.playerVol = { ...S.playerVol }; S.playerMuted = { ...S.playerMuted };
        S.enabled = false;   // follows the mod's own switch
    }
    const save = () => Y.data('voice', S);
    const Keys = { down: { ptt: false, whisper: false } };
    window.addEventListener('blur', () => { Keys.down.ptt = Keys.down.whisper = false; });

    // who is around

    const cleanName = n => Y.strip(n);   // some servers put \red\ in names

    // which world, by its invite code (miniblox.io/join/CODE)
    function roomCode(g) {
        const m = /^\/join\/([A-Za-z0-9_-]{3,40})/.exec(location.pathname);
        if (m) return m[1].toLowerCase();
        const si = g && g.serverInfo;
        return si && si.inviteCode ? String(si.inviteCode).toLowerCase() : '';
    }

    function snapshot() {
        if (!Y.inWorld()) return null;
        const g = Y.game();
        try {
            const map = g.playerList && g.playerList.playerDataMap, me = g.player;
            if (!map || !map.size || !me || !map.has(me.id)) return null;
            const myName = cleanName(map.get(me.id).name), myLower = myName.toLowerCase();
            if (!myName) return null;
            const names = new Map(), ents = new Map();
            for (const [id, d] of map) {
                if (id === me.id || !d || !d.name) continue;
                const n = cleanName(d.name);
                if (n && n.toLowerCase() !== myLower) names.set(n.toLowerCase(), n);
            }
            const wp = g.world.players;
            if (wp) for (const [id, e] of wp) {
                if (id === me.id || !e || !e.pos) continue;
                const d = map.get(id), n = cleanName((d && d.name) || e.name);
                if (n && n.toLowerCase() !== myLower) ents.set(n.toLowerCase(), e);
            }
            return { g, me, myName, names, ents, room: roomCode(g) };
        } catch (e) { return null; }
    }

    // relay connection

    const te = new TextEncoder();
    const hex = buf => [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
    const sha = s => crypto.subtle.digest('SHA-256', te.encode(s));
    const b64url = a => btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    const safeText = (s, n) => String(s == null ? '' : s).replace(/[\u0000-\u001f\u007f]/g, '').slice(0, n);
    const r1 = v => Math.round(v * 10) / 10;
    const dist3 = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

    // The relay ties your name to this random key, so nobody else can talk as you.
    // It's kept out of the exported Yeti settings on purpose.
    const KEY_STORE = 'mbvc.voicekey.v2';
    const KEY_RE = /^[A-Za-z0-9_-]{32,64}$/;
    function voiceKey() {
        let k = '';
        try { k = localStorage.getItem(KEY_STORE) || ''; } catch (e) { k = ''; }
        if (!KEY_RE.test(k)) {
            k = b64url(crypto.getRandomValues(new Uint8Array(32)));
            try { localStorage.setItem(KEY_STORE, k); } catch (e) { /* private mode */ }
        }
        return k;
    }
    function setVoiceKey(k) {
        k = String(k || '').trim();
        if (!KEY_RE.test(k)) return false;
        try { localStorage.setItem(KEY_STORE, k); } catch (e) { return false; }
        Link.reconnect();
        return true;
    }

    const ERRORS = {
        'name-taken': n => `Someone already uses voice chat as ${n}. If that was you in another browser, copy your voice key from there.`,
        'elsewhere': () => 'Voice chat moved to your other Miniblox tab',
        'old-version': () => 'Voice chat is out of date, update the extension',
        'room-full': () => 'Voice chat is full in this world',
        'ip-limit': () => 'Too many people on your network are in voice chat here',
        'bad-name': () => 'Voice chat can\'t use your name',
        'bad-key': () => 'Your voice key doesn\'t work',
        'banned': () => banText(),
        'busy': () => 'The voice server is busy, trying again'
    };
    const day = t => new Date(t).toLocaleString([], { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
    function banText() {
        const b = Link.ban || {}, end = b.until ? ' until ' + day(b.until) : '';
        return b.auto ? `You had three warnings for slurs, so voice chat is off for you${end}` : `You are banned from voice chat${end}${b.why ? '. Reason: ' + b.why : ''}`;
    }
    const clock = ms => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + String(s % 60).padStart(2, '0'); };
    const FATAL = new Set(['name-taken', 'elsewhere', 'old-version', 'bad-name', 'bad-key', 'banned']);

    const Link = {
        active: false, ws: null, room: '', name: '', state: 'off', err: '', id: 0, startedAt: 0,
        peers: new Map(),   // server id -> { id, name, lower, m, d, dist, near, audible, sameGroup, speaking, whisper }
        groups: [],         // other groups in this world: [{ n, l, c }]
        group: null,        // your group: { name, members: Set<server id> }
        leaving: '',        // the group you just left, until the server says so too
        backoff: 0, retryAt: 0, sentKey: '', sentAt: 0, sentPos: null, pingAt: 0,
        invites: [],        // groups somebody asked you into: [{ n, from, till }]
        ban: null,          // { until, why, auto } while you're banned
        mute: 0, warn: 0,   // the auto mod muted you until then, and how many warnings you have
        muted() { return this.mute > Date.now(); },
        online() { return this.state === 'online' && !!this.ws; },
        byName(l) { for (const p of this.peers.values()) if (p.lower === l) return p; return null; },
        start(room, name) {
            this.stop();
            Object.assign(this, { active: true, room, name, startedAt: now(), backoff: 0, retryAt: 0, err: '' });
            this.open();
        },
        stop() {
            this.active = false;
            this.close();
            this.state = 'off'; this.err = '';
        },
        reconnect() {
            if (!this.active) return;
            this.close();
            this.state = 'off'; this.err = ''; this.backoff = 0; this.retryAt = 0;
            this.open();
        },
        close() {
            const ws = this.ws;
            this.ws = null;
            if (ws) {
                ws.onopen = ws.onmessage = ws.onclose = ws.onerror = null;
                try { ws.close(1000); } catch { /* already closed */ }
            }
            for (const id of this.peers.keys()) AudioEngine.dropRx(id);
            this.peers.clear(); this.groups = []; this.group = null; this.invites = []; this.id = 0;
            this.sentKey = ''; this.sentPos = null;
        },
        async open() {
            if (!this.active || this.ws) return;
            this.state = 'connecting';
            const room = hex(await sha('mbvc-room-v2:' + this.room)).slice(0, 32);
            if (!this.active || this.ws) return;
            let ws;
            try { ws = new WebSocket(SERVER_URL + '?room=' + room); } catch { this.retry(); return; }
            ws.binaryType = 'arraybuffer';
            this.ws = ws;
            ws.onopen = () => this.sendJson({ t: 'hello', v: PROTO, n: this.name, k: voiceKey() });
            ws.onmessage = ev => { try { this.onMessage(ev.data); } catch (e) { /* ignore bad messages */ } };
            ws.onclose = () => { if (this.ws === ws) { this.ws = null; this.close(); this.retry(); } };
            ws.onerror = () => {};
        },
        // Banned: hang up this second, then look once a minute if it's over. You never have to reload for it
        out(b) {
            const was = this.ban, t = Date.now(), until = +b.until || 0;
            this.ban = { until, why: safeText(b.why, 120), auto: !!b.auto };
            this.close();
            this.err = 'banned'; this.state = 'error'; this.mute = 0;
            this.retryAt = now() + (until > t ? Math.min(60000, until - t + 1500) : 60000);
            if (!was || was.until !== until) toast(banText(), 6000);
        },
        retry() {
            if (!this.active) return;
            if (this.err === 'banned') this.retryAt = now() + 60000;
            if (FATAL.has(this.err)) { this.state = 'error'; return; }
            this.state = 'connecting';
            this.backoff = Math.min(30000, this.backoff ? this.backoff * 2 : 1000);
            this.retryAt = now() + this.backoff * (0.7 + Math.random() * 0.6);
        },
        sendJson(o) {
            const ws = this.ws;
            if (ws && ws.readyState === 1) { try { ws.send(JSON.stringify(o)); } catch { /* closing */ } }
        },
        sendBin(u8) {
            const ws = this.ws;
            if (this.online() && ws.readyState === 1 && ws.bufferedAmount < 32768) { try { ws.send(u8); } catch { /* closing */ } }
        },
        addPeer(o) {
            if (!o || !Number.isInteger(o.id) || o.id === this.id || typeof o.n !== 'string') return;
            const name = safeText(o.n, 32);
            this.peers.set(o.id, {
                id: o.id, name, lower: name.toLowerCase(), m: !!o.m, d: !!o.d,
                dist: Infinity, near: false, audible: false, sameGroup: false, speaking: false, whisper: false,
            });
        },
        onMessage(data) {
            if (typeof data !== 'string') {
                const u = new Uint8Array(data);
                if (u.length < 7 || u.length > 1200 || u[0] !== 1) return;
                AudioEngine.onPacket((u[1] << 8) | u[2], u[3], u.subarray(6));
                return;
            }
            if (data === 'pong') return;
            const o = JSON.parse(data);
            if (!o || typeof o.t !== 'string') return;
            switch (o.t) {
                case 'welcome':
                    if (!Number.isInteger(o.id)) return;
                    this.peers.clear(); this.id = o.id;
                    for (const p of Array.isArray(o.peers) ? o.peers.slice(0, 100) : []) this.addPeer(p);
                    this.groups = Array.isArray(o.groups) ? o.groups.slice(0, 40) : [];
                    this.state = 'online'; this.err = ''; this.backoff = 0; this.sentKey = '';
                    this.mute = o.mute > 0 ? Date.now() + o.mute : 0; this.warn = +o.warn || 0;
                    if (this.ban) { this.ban = null; toast('You can use voice chat again'); }
                    break;
                case 'mute':
                    this.mute = o.mute > 0 ? Date.now() + o.mute : 0; this.warn = +o.warn || 0;
                    toast(this.warn > 2 ? 'No slurs. This was the last warning, the next one is a week without voice chat. You\'re muted for 5 minutes.' : `No slurs in voice chat. Warning ${this.warn} of 3, you're muted for 5 minutes.`, 7000);
                    break;
                case 'join': this.addPeer(o); break;
                case 'leave': this.peers.delete(o.id); AudioEngine.dropRx(o.id); break;
                case 'st': { const p = this.peers.get(o.id); if (p) { p.m = !!o.m; p.d = !!o.d; } break; }
                case 'groups': this.groups = Array.isArray(o.list) ? o.list.slice(0, 40) : []; break;
                case 'group': {
                    if (o.n && o.n === this.leaving) break;   // sent before it knew you left
                    this.leaving = '';
                    const was = this.group ? this.group.name : '';
                    this.group = o.n ? { name: safeText(o.n, 16), members: new Set((Array.isArray(o.members) ? o.members : []).filter(Number.isInteger)) } : null;
                    if (this.group && this.group.name !== was) { this.invites = this.invites.filter(i => i.n !== this.group.name); toast('Joined group ' + this.group.name); }
                    else if (!this.group && was) toast('Left group ' + was);
                    break;
                }
                case 'invite': Group.invited(o); break;
                case 'err': if (o.code === 'banned') this.out(o); else this.onErr(String(o.code)); break;
            }
        },
        // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.
        onErr(code) {
            if (ERRORS[code]) {
                this.err = code;
                if (FATAL.has(code)) this.state = 'error';
                toast(ERRORS[code](this.name));
            } else if (code === 'bad-pass') toast('Wrong group password');
            else if (code === 'group-rate') toast('Too many tries, wait a few seconds');
            else if (code === 'invite-gone') toast('That group is gone, or the player left');
            else if (code === 'group-bad') toast('Group names can only have letters, numbers and spaces');
        },
        // Tell the server our flags, where we are, and who our game sees in voice range (and where).
        // The server never passes any of this on. It only forwards voice when both players' games agree.
        tick(st) {
            const t = now();
            if (this.active && !this.ws && (this.state !== 'error' || this.err === 'banned') && t >= this.retryAt) this.open();
            if (!this.online() || !st) return;
            if (t - this.pingAt > 20000) { this.pingAt = t; try { this.ws.send('ping'); } catch { /* closing */ } }
            const key = (st.m ? 1 : 0) + '' + (st.d ? 1 : 0) + '|' + st.tg.map(e => e[0]).sort((a, b) => a - b).join(',');
            let moved = 0;
            const last = this.sentPos;
            if (!last || !!last.p !== !!st.p) moved = 99;
            else {
                if (st.p) moved = dist3(last.p, st.p);
                for (const e of st.tg) { const was = last.tg.get(e[0]); if (was) moved = Math.max(moved, dist3(was, e.slice(1))); }
            }
            const since = t - this.sentAt;
            const due = key !== this.sentKey ? since > 120 : (moved > 1 && since > 250) || since > 5000;
            if (!due) return;
            this.sentKey = key; this.sentAt = t;
            this.sentPos = { p: st.p, tg: new Map(st.tg.map(e => [e[0], e.slice(1)])) };
            this.sendJson({ t: 'st', m: st.m, d: st.d, p: st.p, tg: st.tg });
        },
    };

    // sound

    const falloff = (d, r) => d <= FULL_VOLUME_DIST ? 1 : d >= r ? 0 : Math.pow(1 - (d - FULL_VOLUME_DIST) / (r - FULL_VOLUME_DIST), 1.3);
    // Chrome, Edge, Opera and Brave have all of this. Firefox and Safari 26 can turn sound into Opus too, but they
    // have no MediaStreamTrackProcessor, so there a small audio worklet hands over the microphone's sound instead
    const HAS_CODECS = typeof AudioEncoder === 'function' && typeof AudioDecoder === 'function' && typeof EncodedAudioChunk === 'function' && typeof AudioData === 'function' &&
        (typeof MediaStreamTrackProcessor === 'function' || typeof AudioWorkletNode === 'function');
    const FIREFOX = /Firefox\//.test(navigator.userAgent), SAFARI = /^((?!Chrom|Android|Firefox|Edg|OPR).)*Safari\//.test(navigator.userAgent);
    const tooOld = () => SAFARI ? 'Voice chat needs Safari 26 or newer. You can update it with macOS or iOS.' : FIREFOX ? 'Voice chat needs a newer Firefox, on a computer.' : 'Your browser is too old for voice chat. Update it, or use Chrome, Edge, Firefox or Safari 26.';
    // runs on the browser's audio thread: 20 ms of sound at a time, always at 48000 Hz because Opus wants that
    const TAP = `registerProcessor('yeti-mic', class extends AudioWorkletProcessor {
        constructor() { super(); this.on = false; this.out = new Float32Array(960); this.n = 0; this.at = 0; this.last = 0; this.step = sampleRate / 48000; this.port.onmessage = e => { this.on = e.data; this.n = 0; }; }
        put(v) { this.out[this.n++] = v; if (this.n === 960) { this.port.postMessage(this.out); this.n = 0; } }
        process(inputs) {
            const s = inputs[0] && inputs[0][0];
            if (!this.on || !s) return true;
            if (this.step === 1) { for (let i = 0; i < s.length; i++) this.put(s[i]); return true; }
            while (this.at < s.length) { const i = Math.floor(this.at), a = i ? s[i - 1] : this.last; this.put(a + (s[i] - a) * (this.at - i)); this.at += this.step; }
            this.at -= s.length; this.last = s[s.length - 1];
            return true;
        }
    })`;
    // how much sound is in an Opus packet, in ms. The first byte says it (RFC 6716, 3.1)
    const opusMs = b => { const k = b[0] >> 3, one = k < 12 ? [10, 20, 40, 60][k & 3] : k < 16 ? [10, 20][k & 1] : [2.5, 5, 10, 20][k & 3], c = b[0] & 3; return one * (c === 0 ? 1 : c < 3 ? 2 : b[1] & 63); };
    // puts packets with one frame each into a single one (3.2.5). They have to be the same kind of frame
    function opusJoin(list) {
        if (list.length === 1) return list[0];
        const head = [list[0][0] & 0xfc | 3, 0x80 | list.length];
        for (const b of list.slice(0, -1)) { const n = b.length - 1; if (n < 252) head.push(n); else { const low = 252 + (n & 3); head.push(low, (n - low) >> 2); } }
        const out = new Uint8Array(head.length + list.reduce((n, b) => n + b.length - 1, 0)); out.set(head);
        let at = head.length; for (const b of list) { out.set(b.subarray(1), at); at += b.length - 1; }
        return out;
    }
    // sound from the decoder as numbers from -1 to 1. Not every browser can convert it by itself
    function samples(ad, out) {
        try { ad.copyTo(out, { planeIndex: 0, format: 'f32-planar' }); return; } catch { /* the slow way */ }
        const step = /planar$/.test(ad.format) ? 1 : ad.numberOfChannels, T = /^s16/.test(ad.format) ? Int16Array : /^s32/.test(ad.format) ? Int32Array : /^u8/.test(ad.format) ? Uint8Array : Float32Array;
        const raw = new T(ad.numberOfFrames * step), size = T === Int16Array ? 32768 : T === Int32Array ? 2147483648 : T === Uint8Array ? 128 : 1;
        ad.copyTo(raw, { planeIndex: 0 });
        for (let i = 0; i < out.length; i++) out[i] = T === Uint8Array ? raw[i * step] / size - 1 : raw[i * step] / size;
    }

    const Devices = {
        inputs: [], outputs: [],
        async refresh() {
            try {
                const list = await navigator.mediaDevices.enumerateDevices();
                this.inputs = list.filter(d => d.kind === 'audioinput' && d.deviceId !== 'default' && d.deviceId !== 'communications');
                this.outputs = list.filter(d => d.kind === 'audiooutput' && d.deviceId !== 'default' && d.deviceId !== 'communications');
            } catch { /* not allowed yet */ }
        },
    };
    try { navigator.mediaDevices.addEventListener('devicechange', () => Devices.refresh()); } catch { /* old browser */ }

    const Debug = { mock: null, fakeMic: false, worklet: false };

    const AudioEngine = {
        ctx: null, master: null, dest: null, gate: null, micGain: null, analyser: null, monitor: null, buf: null,
        micStream: null, micSrc: null, micState: 'off', micTok: 0, wantMic: false,
        level: -100, lastVoice: 0, vad: false, talking: false, whisper: false, testMic: false,
        sending: false, txUntil: 0, wake: null,
        codecOk: HAS_CODECS, txRunning: false, enc: null, encKey: '', encOpts: null, encOpen: false, seq: 0,
        rx: new Map(), // server id -> { dec, gain, pan, next, last, ts, whisper, on, dir }
        init() {
            if (this.ctx) return this.ctx;
            const AC = window.AudioContext || window.webkitAudioContext;
            if (!AC) return null;
            let ctx;
            // Firefox doesn't take a microphone in when the rates are different, so it picks its own
            try { ctx = new AC({ latencyHint: 'balanced', ...(FIREFOX ? {} : { sampleRate: 48000 }) }); } catch { ctx = new AC({ latencyHint: 'balanced' }); }
            this.ctx = ctx;
            this.master = ctx.createGain(); this.master.connect(ctx.destination);
            this.dest = ctx.createMediaStreamDestination();
            try { this.dest.channelCount = 1; this.dest.channelCountMode = 'explicit'; } catch { /* stays stereo */ }
            this.gate = ctx.createGain(); this.gate.gain.value = 0; this.gate.connect(this.dest);
            this.micGain = ctx.createGain(); this.micGain.gain.value = S.micGain / 100;
            this.analyser = ctx.createAnalyser(); this.analyser.fftSize = 1024;
            this.buf = new Float32Array(this.analyser.fftSize);
            this.micGain.connect(this.analyser); this.micGain.connect(this.gate);
            this.monitor = ctx.createGain(); this.monitor.gain.value = 0;
            this.micGain.connect(this.monitor); this.monitor.connect(ctx.destination);
            this.applySink();
            this.startTx();
            return ctx;
        },
        resume() { const c = this.ctx; if (c && c.state !== 'running' && c.state !== 'closed') c.resume().catch(() => {}); },   // Safari also has 'interrupted', after a call
        async applySink() {
            const c = this.ctx;
            if (!c || typeof c.setSinkId !== 'function') return;
            try { await c.setSinkId(S.speakerId || ''); } catch { /* device gone */ }
        },
        async startMic(force) {
            if (!force && this.micState !== 'off') return;
            if (!this.init()) { this.micState = 'error'; return; }
            this.stopMic();
            const tok = ++this.micTok;
            this.micState = 'asking';
            const audio = { echoCancellation: S.echoCancellation, noiseSuppression: S.noiseSuppression, autoGainControl: S.autoGain, channelCount: 1 };
            if (S.micId) audio.deviceId = { exact: S.micId };
            try {
                let stream;
                if (Debug.fakeMic) {
                    const d = this.ctx.createMediaStreamDestination(), o = this.ctx.createOscillator(), g = this.ctx.createGain();
                    o.frequency.value = 330; g.gain.value = 0.25; o.connect(g); g.connect(d); o.start();
                    stream = d.stream;
                } else {
                    try {
                        stream = await navigator.mediaDevices.getUserMedia({ audio });
                    } catch (e) {
                        if (!S.micId || !e || (e.name !== 'OverconstrainedError' && e.name !== 'NotFoundError')) throw e;
                        delete audio.deviceId;
                        stream = await navigator.mediaDevices.getUserMedia({ audio });
                    }
                }
                if (tok !== this.micTok || !this.wantMic) { stream.getTracks().forEach(t => t.stop()); if (tok === this.micTok) this.micState = 'off'; return; }
                this.micStream = stream;
                this.micSrc = this.ctx.createMediaStreamSource(stream);
                this.micSrc.connect(this.micGain);
                this.micState = 'ok';
                const tr = stream.getAudioTracks()[0];
                if (tr) tr.addEventListener('ended', () => { if (this.micStream === stream) { this.micState = 'error'; } });
                Devices.refresh();
            } catch (e) {
                if (tok !== this.micTok) return;
                const n = e && e.name;
                this.micState = n === 'NotAllowedError' || n === 'SecurityError' ? 'blocked' : n === 'NotFoundError' ? 'none' : 'error';
                if (this.micState === 'blocked') toast('Your microphone is blocked. Allow it next to the address bar, then hit Retry in the voice chat menu.');
                else if (this.micState === 'none') toast('No microphone found, but you can still hear people');
            }
        },
        stopMic() {
            this.micTok++;
            if (this.micSrc) { try { this.micSrc.disconnect(); } catch { /* gone */ } }
            if (this.micStream) this.micStream.getTracks().forEach(t => t.stop());
            this.micSrc = null; this.micStream = null;
            if (this.micState === 'ok' || this.micState === 'asking') this.micState = 'off';
        },

        // Sending: microphone -> Opus packets (WebCodecs) -> voice server. Only while you talk.
        async startTx() {
            if (!this.codecOk || this.txRunning) return;
            const track = this.dest && this.dest.stream.getAudioTracks()[0];
            if (!track) return;
            this.txRunning = true;
            try {
                const base = { codec: 'opus', sampleRate: 48000, numberOfChannels: 1, bitrate: 24000 };
                if (!(await AudioEncoder.isConfigSupported(base)).supported) throw new Error('Opus encoding unsupported');
                // 60 ms packets: a third of the messages of the default 20 ms, which keeps the free server plan happy.
                const opus = { frameDuration: FRAME_MS * 1000, complexity: 5, usedtx: false, useinbandfec: false };
                try { this.encOpts = (await AudioEncoder.isConfigSupported({ ...base, opus })).supported ? opus : null; } catch { this.encOpts = null; }
                const reader = typeof MediaStreamTrackProcessor === 'function' && !Debug.worklet ? new MediaStreamTrackProcessor({ track }).readable.getReader() : await this.tap();
                for (;;) {
                    // the mic makes 100 pieces a second, no need to look at them while you're quiet
                    if (!this.sending) { this.endTx(); if (reader.on) reader.on(false); await new Promise(r => { this.wake = r; }); if (reader.on) reader.on(true); }
                    const { value, done } = await reader.read();
                    if (done) break;
                    if (value) this.onPcm(value);
                }
            } catch (e) {
                this.codecOk = false;
                Y.WARN('voice encoder', e);
            }
            this.txRunning = false;
        },
        // the same as the reader above, for browsers without one
        async tap() {
            const ctx = this.ctx, url = URL.createObjectURL(new Blob([TAP], { type: 'text/javascript' }));
            try { await ctx.audioWorklet.addModule(url); } finally { URL.revokeObjectURL(url); }
            const node = new AudioWorkletNode(ctx, 'yeti-mic', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1], channelCount: 1, channelCountMode: 'explicit' });
            const quiet = ctx.createGain(); quiet.gain.value = 0;   // it only runs when it leads somewhere
            this.gate.connect(node); node.connect(quiet); quiet.connect(ctx.destination);
            const list = []; let want = null, time = 0;
            node.port.onmessage = e => {
                if (!this.sending) { if (want) { const f = want; want = null; f({}); } return; }   // you just stopped, the loop above has to see that
                const ad = new AudioData({ format: 'f32-planar', sampleRate: 48000, numberOfFrames: e.data.length, numberOfChannels: 1, timestamp: time, data: e.data }); time += 20000;
                if (want) { const f = want; want = null; f({ value: ad }); } else if (list.length < 10) list.push(ad); else ad.close();
            };
            return {
                read: () => list.length ? Promise.resolve({ value: list.shift() }) : new Promise(r => { want = r; }),
                on: v => { if (!v) for (const ad of list.splice(0)) ad.close(); node.port.postMessage(v); }
            };
        },
        ear: null,
        endTx() { if (this.ear) this.ear(null); if (this.enc && this.encOpen) { this.encOpen = false; try { this.enc.flush().then(() => this.flushTx(), () => {}); } catch { /* closed */ } } },
        onPcm(ad) {
            try {
                if (!this.sending) return;
                const key = ad.sampleRate + ':' + ad.numberOfChannels;
                if (!this.enc || this.enc.state === 'closed' || this.encKey !== key) this.makeEncoder(ad.sampleRate, ad.numberOfChannels, key);
                if (!this.enc || this.enc.encodeQueueSize > 20) return;
                this.encOpen = true;
                this.enc.encode(ad);
                if (this.ear) this.ear(ad);   // the auto mod
            } catch {
                this.enc = null;
            } finally {
                ad.close();
            }
        },
        makeEncoder(rate, channels, key) {
            try { if (this.enc && this.enc.state !== 'closed') this.enc.close(); } catch { /* closed */ }
            const enc = new AudioEncoder({ output: chunk => this.onChunk(chunk), error: () => { if (this.enc === enc) this.enc = null; } });
            const cfg = { codec: 'opus', sampleRate: rate, numberOfChannels: channels, bitrate: 24000 };
            if (this.encOpts) cfg.opus = this.encOpts;
            enc.configure(cfg);
            this.enc = enc; this.encKey = key;
        },
        few: [],
        // Not every browser's encoder can do 60 ms. Three packets of 20 ms go out as one then
        onChunk(chunk) {
            if (!chunk.byteLength || chunk.byteLength > 900) return;
            const b = new Uint8Array(chunk.byteLength); chunk.copyTo(b);
            const ms = opusMs(b);
            if (ms > 30 || (b[0] & 3)) { this.flushTx(); this.sendTx(b); return; }
            if (this.few.length && this.few[0][0] !== b[0]) this.flushTx();
            this.few.push(b);
            if (this.few.length * ms >= FRAME_MS) this.flushTx();
        },
        flushTx() { if (this.few.length) this.sendTx(opusJoin(this.few.splice(0))); },
        sendTx(data) {
            const b = new Uint8Array(4 + data.length);
            b[0] = 1; b[1] = this.txWhisper ? 1 : 0; b[2] = this.seq >> 8; b[3] = this.seq & 255;
            b.set(data, 4);
            this.seq = (this.seq + 1) & 65535;
            Link.sendBin(b);
        },

        // Receiving: Opus packet from the server -> decoder -> scheduled buffer -> volume -> 3D panner.
        onPacket(id, flags, data) {
            if (!this.ctx || !this.codecOk || !S.enabled || S.deafened) return;
            const p = Link.peers.get(id);
            if (!p || !p.audible) return;  // only players your own game sees in range, or your group
            let r = this.rx.get(id);
            if (!r) {
                if (this.rx.size >= 24) return;
                r = this.makeRx(id);
                if (!r) return;
            }
            if (r.dec.state !== 'configured' || r.dec.decodeQueueSize > 8) { this.dropRx(id); return; }
            r.last = now(); r.whisper = (flags & 1) === 1;
            try {
                r.dec.decode(new EncodedAudioChunk({ type: 'key', timestamp: r.ts, data }));
                r.ts += FRAME_MS * 1000;
            } catch { this.dropRx(id); }
        },
        // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.
        makeRx(id) {
            const ctx = this.ctx;
            const gain = ctx.createGain(); gain.gain.value = 0;
            const pan = ctx.createPanner();
            pan.panningModel = 'HRTF'; pan.distanceModel = 'inverse'; pan.refDistance = 1; pan.rolloffFactor = 0; pan.maxDistance = 10000;
            gain.connect(pan); pan.positionZ.value = -1;
            const r = { id, dec: null, gain, pan, next: 0, last: 0, ts: 0, whisper: false, on: false, dir: [0, 0, -1] };
            try {
                r.dec = new AudioDecoder({ output: ad => this.play(r, ad), error: () => this.dropRx(id) });
                r.dec.configure({ codec: 'opus', sampleRate: 48000, numberOfChannels: 1 });
            } catch {
                try { gain.disconnect(); pan.disconnect(); } catch { /* gone */ }
                return null;
            }
            this.rx.set(id, r);
            return r;
        },
        play(r, ad) {
            try {
                if (this.rx.get(r.id) !== r) return;
                const ctx = this.ctx, n = ad.numberOfFrames;
                if (!n || n > 48000) return;
                const buf = ctx.createBuffer(1, n, ad.sampleRate);
                const out = buf.getChannelData(0);
                samples(ad, out);
                const ct = ctx.currentTime;
                if (r.next < ct + 0.02) r.next = ct + JITTER;   // ran dry: buffer a little again
                else if (r.next > ct + MAX_DELAY) return;        // fell behind after a burst: skip a packet to catch up
                if (!r.on) { r.on = true; r.pan.connect(this.master); }
                const s = ctx.createBufferSource();
                s.buffer = buf; s.connect(r.gain); s.start(r.next);
                r.next += buf.duration;
            } catch { /* skip this packet */ } finally {
                ad.close();
            }
        },
        dropRx(id) {
            const r = this.rx.get(id);
            if (!r) return;
            this.rx.delete(id);
            try { if (r.dec && r.dec.state !== 'closed') r.dec.close(); } catch { /* closed */ }
            try { r.gain.disconnect(); r.pan.disconnect(); } catch { /* gone */ }
        },

        // puts a voice left, right, behind you and so on. pos is null for groups: those are straight ahead
        place(r, pos, eye) {
            let x = 0, y = 0, z = -1;
            if (pos) {
                const dx = pos.x - eye[12], dy = pos.y + 1.5 - eye[13], dz = pos.z - eye[14];
                const a = dx * eye[0] + dy * eye[1] + dz * eye[2], b = dx * eye[4] + dy * eye[5] + dz * eye[6], c = dx * eye[8] + dy * eye[9] + dz * eye[10], l = Math.hypot(a, b, c);
                if (l > 0.3) { x = a / l; y = b / l; z = c / l; }
            }
            const d = r.dir;
            if (x * d[0] + y * d[1] + z * d[2] > 0.999) return;   // less than 3 degrees, nobody hears that
            r.dir = [x, y, z];
            r.pan.positionX.value = x; r.pan.positionY.value = y; r.pan.positionZ.value = z;
        },

        // Runs 20 times a second. Returns the state the server needs (or null outside a world).
        tick(snap) {
            if (!this.ctx) return null;
            const t = now(), ct = this.ctx.currentTime;
            let rms = 0;
            if (this.micState === 'ok') {
                this.analyser.getFloatTimeDomainData(this.buf);
                let s = 0;
                for (let i = 0; i < this.buf.length; i++) s += this.buf[i] * this.buf[i];
                rms = Math.sqrt(s / this.buf.length);
            }
            this.level = rms > 0 ? Math.max(-100, 20 * Math.log10(rms)) : -100;
            if (this.level > S.threshold) this.lastVoice = t;
            this.vad = t - this.lastVoice < 350;
            const whisperHeld = Keys.down.whisper;
            const canTalk = !!snap && S.enabled && !S.muted && !S.deafened && this.micState === 'ok' && !Link.muted();
            const wants = S.mode === 'ptt' ? (Keys.down.ptt || whisperHeld) : this.vad;
            this.talking = canTalk && wants;
            this.whisper = this.talking && whisperHeld;
            if (this.talking) this.txWhisper = this.whisper; // the fade-out tail keeps the same range
            this.gate.gain.setTargetAtTime(this.talking ? 1 : 0, ct, this.talking ? 0.008 : 0.04);
            this.micGain.gain.setTargetAtTime(S.micGain / 100, ct, 0.05);
            const mon = this.testMic ? (S.mode === 'voice' ? (this.vad ? 1 : 0) : 1) : 0;
            this.monitor.gain.setTargetAtTime(mon, ct, 0.03);
            this.master.gain.setTargetAtTime(S.deafened || !S.enabled ? 0 : S.volume / 100, ct, 0.05);
            if (!snap) { this.sending = false; this.txUntil = 0; return null; }

            // Where your camera is and which way it points. The sound's own listener never moves: moving it makes the
            // browser work out every voice again for every single sample, and that was most of the lag.
            const cam = snap.g && snap.g.gameScene && snap.g.gameScene.camera, eye = cam && cam.matrixWorld ? cam.matrixWorld.elements : null;

            const mp = snap.me && snap.me.pos;
            const grp = Link.group;
            const tg = [];
            let anyNear = false;
            for (const p of Link.peers.values()) {
                // Only players in this world's player list count, and only where *your* game sees them.
                const ent = snap.names.has(p.lower) ? snap.ents.get(p.lower) : null;
                let dist = Infinity;
                if (ent && ent.pos && mp) {
                    const dx = ent.pos.x - mp.x, dy = ent.pos.y - mp.y, dz = ent.pos.z - mp.z;
                    dist = Math.sqrt(dx * dx + dy * dy + dz * dz);
                }
                p.dist = dist;
                p.sameGroup = !!grp && grp.members.has(p.id);
                p.near = isFinite(dist) && dist <= RANGE + (p.near ? 4 : 2);
                if (p.near) tg.push([p.id, r1(ent.pos.x), r1(ent.pos.y), r1(ent.pos.z)]);
                p.audible = !S.playerMuted[p.lower] && (p.sameGroup || p.near);
                if (!p.d && (p.sameGroup || (p.near && (!this.whisper || dist <= WHISPER_RANGE + 2)))) anyNear = true;

                const r = this.rx.get(p.id);
                p.speaking = !!r && t - r.last < 250;
                p.whisper = !!r && r.whisper;
                if (!r) continue;
                let g = 0, pos = null;
                if (!S.enabled || S.deafened || !p.audible) g = 0;
                else if (p.sameGroup) g = 1;
                else if (ent) { g = falloff(dist, p.whisper ? WHISPER_RANGE : RANGE); pos = ent.pos; }
                const pv = S.playerVol[p.lower];
                g *= (typeof pv === 'number' ? pv : 100) / 100;
                r.gain.gain.setTargetAtTime(g, ct, 0.06);

                this.place(r, S.spatial && eye ? pos : null, eye);
                // nobody talking costs nothing
                if (r.on && !p.speaking && r.next < ct - 0.3) { r.on = false; try { r.pan.disconnect(); } catch { /* wasn't connected */ } }
            }
            for (const [id, r] of this.rx) {
                if (!Link.peers.has(id) || (t - r.last > 10000 && r.next < ct)) this.dropRx(id);
            }

            // Keep sending a moment after you stop so the fade-out isn't cut off (longer if the browser
            // is running this loop slowly, e.g. in a background tab).
            const dt = this.lastTick ? t - this.lastTick : 50;
            this.lastTick = t;
            if (this.talking && anyNear && Link.online()) this.txUntil = t + Math.max(150, dt * 1.6);
            this.sending = t < this.txUntil && Link.online();
            if (this.sending && this.wake) { const go = this.wake; this.wake = null; go(); }
            return { m: S.muted || this.micState !== 'ok' || Link.muted(), d: !!S.deafened, p: mp ? [r1(mp.x), r1(mp.y), r1(mp.z)] : null, tg };
        },
    };

    // groups, kept on the relay

    const Group = {
        get name() { return Link.group ? Link.group.name : ''; },
        join(name, pass, invited) {
            name = String(name || '').replace(/\s+/g, ' ').trim().slice(0, 16);
            if (!name) return;
            if (!Link.online()) { toast('Voice chat is still connecting'); return; }
            Link.leaving = '';
            Link.sendJson({ t: 'gj', n: name, p: String(pass || '').slice(0, 32), ...(invited ? { i: 1 } : {}) });
        },
        leave() {
            const g = Link.group;
            if (!g) return;
            Link.sendJson({ t: 'gl' });
            Link.leaving = g.name; Link.group = null;   // don't wait for the server, you should stop hearing them right away
            toast('Left group ' + g.name);
        },
        invite(p) {
            if (!Link.group || !p) return;
            p.asked = now() + 15000;
            Link.sendJson({ t: 'gi', to: p.id });
            toast(`Invited ${Y.mask(p.name)} to ${Group.name}`);
        },
        // somebody wants you in their group. You have two minutes, and don't need the password
        invited(o) {
            const p = Link.peers.get(o.from), n = safeText(o.n, 16);
            if (!p || !n || !S.invites || S.playerMuted[p.lower] || (Link.group && Link.group.name === n)) return;
            const again = Link.invites.some(i => i.n === n && i.till > now()); if (!again) this.news = now();
            Link.invites = [...Link.invites.filter(i => i.n !== n && i.till > now()), { n, from: p.name, till: now() + Math.min(300000, +o.ms || 120000) }].slice(-4);
            if (!again) toast(`${Y.mask(p.name)} invites you to the voice group ${n}.${keyName('menu') ? ` Press ${keyName('menu')} to join.` : ' You can join on the Voice Chat page.'}`, 7000);
        },
        news: -1e9,
        waiting() { const t = now(); return Link.invites.filter(i => i.till > t); },
        members() {
            if (!Link.group) return [];
            return [...Link.group.members].filter(id => id !== Link.id).map(id => Link.peers.get(id)).filter(Boolean);
        },
        others() {
            const mine = Link.group ? Link.group.name.toLowerCase() : '';
            return Link.groups.filter(g => g && typeof g.n === 'string' && g.n.toLowerCase() !== mine)
                .map(g => ({ name: safeText(g.n, 16), locked: !!g.l, count: Number.isInteger(g.c) ? g.c : 0 }));
        },
    };

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    // icons

    const MIC = [
        '....XXXX....',
        '...XXXXXX...',
        '...XXXXXX...',
        '...XXXXXX...',
        '.X.XXXXXX.X.',
        '.X.XXXXXX.X.',
        '.X..XXXX..X.',
        '..X......X..',
        '...XXXXXX...',
        '.....XX.....',
        '....XXXX....',
        '............',
    ];
    const SPEAKER = [
        '....X.......',
        '...XX....X..',
        '..XXX..X..X.',
        'XXXXX...X.X.',
        'XXXXX.X.X..X',
        'XXXXX.X.X..X',
        'XXXXX.X.X..X',
        'XXXXX.X.X..X',
        'XXXXX...X.X.',
        '..XXX..X..X.',
        '...XX....X..',
        '....X.......',
    ];
    const ICONS = {
        mic: MIC,
        micOff: MIC.map((row, y) => row.split('').map((c, x) => (x === y || x === y + 1) ? 'R' : c).join('')),
        speaker: SPEAKER,
        whisper: SPEAKER.map(row => row.slice(0, 7) + '.....'),
        speakerOff: [
            '....X.......',
            '...XX.......',
            '..XXX.......',
            'XXXXX.R...R.',
            'XXXXX..R.R..',
            'XXXXX...R...',
            'XXXXX..R.R..',
            'XXXXX.R...R.',
            'XXXXX.......',
            '..XXX.......',
            '...XX.......',
            '....X.......',
        ],
        conn: [
            'R...R....GG.',
            '.R.R.....GG.',
            '..R......GG.',
            '.R.R..GG.GG.',
            'R...R.GG.GG.',
            '......GG.GG.',
            '...GG.GG.GG.',
            '...GG.GG.GG.',
            '...GG.GG.GG.',
            'GG.GG.GG.GG.',
            'GG.GG.GG.GG.',
            'GG.GG.GG.GG.',
        ],
    };
    const PAL = { X: '#ffffff', R: '#ff5555', G: '#b4b4b4' };
    const TINT = { green: '#6fd08a', grey: '#a0a0a0', dim: '#5c5c5c' };
    const iconCache = new Map();
    // 12x12 pixel art with the black 1px outline Minecraft HUD icons have, on a 14x14 canvas.
    function icon(name, tint) {
        const k = name + '|' + (tint || '');
        let c = iconCache.get(k);
        if (c) return c;
        const grid = ICONS[name];
        c = document.createElement('canvas');
        c.width = 14; c.height = 14;
        const g = c.getContext('2d');
        g.fillStyle = '#000';
        for (let y = 0; y < 12; y++) for (let x = 0; x < 12; x++) if (grid[y][x] !== '.') g.fillRect(x, y, 3, 3);
        for (let y = 0; y < 12; y++) {
            for (let x = 0; x < 12; x++) {
                const ch = grid[y][x];
                if (ch === '.') continue;
                g.fillStyle = ch === 'X' && tint ? tint : PAL[ch];
                g.fillRect(x + 1, y + 1, 1, 1);
            }
        }
        iconCache.set(k, c);
        return c;
    }
    const iconUrls = new Map();
    function iconUrl(name, tint) {
        const k = name + '|' + (tint || '');
        if (!iconUrls.has(k)) iconUrls.set(k, icon(name, tint).toDataURL());
        return iconUrls.get(k);
    }
    function iconImg(name, tint, size) {
        return `<img src="${iconUrl(name, tint)}" width="${size}" height="${size}" style="image-rendering:pixelated;flex:none;vertical-align:middle">`;
    }

    // status lines

    function statusText() {
        if (!S.enabled) return 'Off';
        if (!AudioEngine.codecOk) return tooOld();
        if (Link.ban) return banText();
        if (!Loop.snap) return 'Starts when you join a world';
        if (!Loop.snap.room) return 'Can\'t tell which world this is';
        if (Link.muted()) return `You said a slur, so you're muted for another ${clock(Link.mute - Date.now())}`;
        if (Link.state === 'error') return (ERRORS[Link.err] || (() => 'Voice chat stopped'))(Link.name);
        if (!Link.online()) return 'Connecting...';
        const n = [...Link.peers.values()].filter(p => Loop.snap.names.has(p.lower)).length;
        return !n ? 'Connected. Nobody else here has voice chat yet.' : n === 1 ? 'Connected with 1 other player' : `Connected with ${n} other players`;
    }
    function micText() {
        switch (AudioEngine.micState) {
            case 'ok': return S.muted ? 'Muted' : 'Working';
            case 'asking': return 'Click Allow at the top of the page';
            case 'blocked': return 'Blocked. Allow it next to the address bar.';
            case 'none': return 'No microphone found';
            case 'error': return 'Not working, try another one';
            default: return 'Turns on when you join a world';
        }
    }
    function playerText(l) {
        const p = Link.online() ? Link.byName(l) : null;
        if (!p) return Link.state === 'connecting' ? 'Connecting...' : 'Doesn\'t have voice chat';
        if (S.playerMuted[l]) return 'You muted them';
        if (p.d) return 'Deafened';
        if (p.m) return 'Muted';
        const where = p.sameGroup ? 'in your group' : p.near ? 'near you' : 'too far away';
        return p.speaking ? (p.whisper ? 'Whispering, ' : 'Talking, ') + where : where[0].toUpperCase() + where.slice(1);
    }
    const keyName = act => Y.keyLabel(Y.keys.get(mod, act));

    function toggleMute() {
        if (S.deafened) S.deafened = S.muted = false; else S.muted = !S.muted;
        save();
        toast(S.muted ? 'Mic muted' : 'Mic on');
    }
    function toggleDeafen() {
        S.deafened = !S.deafened;
        save();
        toast(S.deafened ? 'Deafened' : 'Undeafened');
    }

    // the Voice Chat page

    const CSS = `
/* YetiClient, (c) 2026 Venin. All rights reserved. */
.yt-vsel{width:230px;cursor:pointer;text-overflow:ellipsis}
.yt-vsel option{background:#0f101a;color:#fff}
.yt-vthr{position:relative;display:flex;align-items:center}
.yt-vthr i{position:absolute;left:0;top:50%;height:6px;margin-top:-3px;background:#858585;pointer-events:none}
.yt-vthr i.hot{background:#6fd08a}
.yt-vthr input{position:relative}
.yt-vgrp{display:flex;align-items:center;gap:6px;opacity:.75}
.yt-vgrp.on{opacity:1}
.yt-vmute{display:flex;align-items:center;gap:8px}
`;
    let live = [], page = null;
    const L = fn => { live.push(fn); fn(); };
    const bool = (k, after) => ({ get: () => S[k], set: v => { S[k] = v; save(); if (after) after(); } });
    const small = r => r.querySelector('.yt-l small');
    const restartMic = () => { if (AudioEngine.micState !== 'off') AudioEngine.startMic(true); };

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    function deviceRow(label, first, list, key, onPick) {
        const r = h(`<div class="yt-row"><div class="yt-l"><b>${esc(label)}</b></div><select class="yt-in yt-vsel"></select></div>`), sel = r.querySelector('select');
        let sig = null;
        L(() => {
            if (document.activeElement === sel) return;
            const opts = [['', first], ...list().map((d, i) => [d.deviceId, d.label || label + ' ' + (i + 1)])], s = JSON.stringify(opts) + S[key];
            if (s === sig) return;
            sig = s;
            sel.innerHTML = opts.map(o => `<option value="${esc(o[0])}">${esc(o[1])}</option>`).join('');
            sel.value = opts.some(o => o[0] === S[key]) ? S[key] : '';
        });
        sel.addEventListener('change', () => { S[key] = sel.value; save(); onPick(); });
        return r;
    }

    function asks(box, ui) {
        for (const i of Group.waiting()) box.appendChild(ui.buttonsRow(i.n, `${Y.mask(i.from)} invites you to this group`, [
            { label: 'No', onClick: () => { Link.invites = Link.invites.filter(x => x !== i); } }, { label: Link.group ? 'Switch to it' : 'Join', kind: 'go', onClick: () => { Link.invites = Link.invites.filter(x => x !== i); Group.join(i.n, '', true); } }]));
    }

    function groupRows(box, ui) {
        const members = Group.members().map(p => p.name).sort();
        if (Link.group) {
            box.appendChild(ui.buttonsRow(Group.name, (members.length ? 'With ' + members.join(', ') : 'Nobody else is in it yet') + '. Invite players in the list below.', [{ label: 'Leave group', onClick: () => Group.leave() }]));
            return;
        }
        const r = h(`<div class="yt-row"><div class="yt-l"><b>Join or make a group</b></div><input class="yt-in" placeholder="Name" maxlength="16" style="width:150px"><input class="yt-in" type="password" autocomplete="off" placeholder="Password (optional)" maxlength="32" style="width:190px"><button class="yt-btn" type="button">Join</button></div>`);
        const [name, pass] = r.querySelectorAll('input');
        const join = () => { if (name.value.trim()) { Group.join(name.value, pass.value); name.blur(); pass.blur(); } };
        r.querySelector('button').onclick = join;
        for (const i of [name, pass]) i.addEventListener('keydown', e => { if (e.key === 'Enter') join(); });
        box.appendChild(r);
        for (const g of Group.others()) {
            box.appendChild(ui.buttonsRow(g.name, (g.count === 1 ? '1 player' : g.count + ' players') + (g.locked ? ', needs a password' : ''),
                [{ label: 'Join', onClick: () => { if (g.locked) { name.value = g.name; pass.focus(); } else Group.join(g.name, ''); } }]));
        }
    }

    function playerRow(n, ui) {
        const l = n.toLowerCase();
        const r = ui.rangeRow({ label: n, desc: ' ', min: 0, max: 200, step: 5, fmt: v => v + '%',
            get: () => typeof S.playerVol[l] === 'number' ? S.playerVol[l] : 100,
            set: v => { if (v === 100) delete S.playerVol[l]; else S.playerVol[l] = v; save(); } });
        r.querySelector('.yt-range').style.width = '130px';
        const t = ui.toggle(() => !S.playerMuted[l], v => { if (v) delete S.playerMuted[l]; else S.playerMuted[l] = true; save(); });
        t.title = 'Hear this player';
        r.appendChild(t);
        const ic = h('<span style="width:28px;height:28px;flex:none"></span>'), ask = h('<button class="yt-btn" type="button">Invite</button>');
        r.prepend(ic); r.querySelector('.yt-l').after(ask);
        ask.onclick = () => { Group.invite(Link.byName(l)); r.paint(); };
        let was = null;
        r.paint = () => {
            const p = Link.online() ? Link.byName(l) : null;
            const html = p ? iconImg(p.whisper && p.speaking ? 'whisper' : 'speaker', p.speaking ? (p.sameGroup ? TINT.green : null) : TINT.dim, 28) : '';
            if (html !== was) { ic.innerHTML = html; was = html; }
            small(r).textContent = playerText(l);
            const can = p && Link.group && !p.sameGroup && !Link.group.members.has(p.id), wait = p && p.asked > now();
            ask.style.display = can ? '' : 'none'; ask.disabled = !!wait; ask.textContent = wait ? 'Invited' : 'Invite';
        };
        r.paint();
        return r;
    }

    function render(host, ui) {
        const el = host.appendChild(h('<div></div>'));
        const redraw = () => { const y = host.scrollTop; host.innerHTML = ''; render(host, ui); host.scrollTop = y; };
        live = []; page = el;
        Devices.refresh();

        // invites run out after two minutes, so they come first
        const asked = ui.section(''); let isig = '';
        L(() => {
            const sig = Group.waiting().map(i => i.n + i.from).join('|') + !!Link.group; if (sig === isig) return;
            isig = sig; asked.rows.innerHTML = ''; asks(asked.rows, ui); asked.style.display = asked.rows.firstChild ? '' : 'none';
        });
        el.appendChild(asked);

        const top = ui.section('');
        const main = ui.toggleRow({ label: 'Voice Chat', desc: ' ', get: () => Y.mods.isOn(mod), set: v => { Y.mods.setOn(mod, v); redraw(); } });
        L(() => { small(main).textContent = statusText(); });
        top.rows.appendChild(main);
        el.appendChild(top);
        if (!Y.mods.isOn(mod)) {
            el.appendChild(h(`<div class="yt-empty">Talk to players up to ${RANGE} blocks away. They need YetiClient or the voice chat extension too, and your browser will ask for your microphone.</div>`));
            return;
        }
        const again = ui.buttonsRow('Voice chat stopped', '', [{ label: 'Reconnect', onClick: () => Link.reconnect() }]);
        L(() => { again.style.display = Link.state === 'error' && !Link.ban ? '' : 'none'; });
        top.rows.appendChild(again);
        for (const [k, label, desc] of [['muted', 'Mute my mic', ''], ['deafened', 'Deafen', 'You don\'t hear anyone and they don\'t hear you.']]) {
            const r = ui.toggleRow({ label, desc, get: () => S[k], set: v => { S[k] = v; if (k === 'muted' && !v) S.deafened = false; save(); } });
            L(() => r.querySelector('.yt-tog').paint());
            top.rows.appendChild(r);
        }
        const inGroup = ui.buttonsRow('Group', ' ', [{ label: 'Leave group', onClick: () => Group.leave() }]);
        L(() => {
            inGroup.style.display = Link.group ? '' : 'none';
            if (Link.group) small(inGroup).textContent = 'You\'re in ' + Group.name;
        });
        top.rows.appendChild(inGroup);

        const mic = ui.section('Microphone');
        const micRow = ui.buttonsRow('Status', ' ', [{ label: 'Retry', onClick: () => { AudioEngine.wantMic = true; AudioEngine.startMic(true); } }]);
        L(() => { small(micRow).textContent = micText(); micRow.querySelector('.yt-btn').style.display = ['blocked', 'none', 'error'].includes(AudioEngine.micState) ? '' : 'none'; });
        mic.rows.appendChild(micRow);
        mic.rows.appendChild(ui.stepRow({ label: 'Talk with', choices: [['ptt', 'Push to talk'], ['voice', 'Voice activation']], get: () => S.mode, set: v => { S.mode = v; save(); redraw(); } }));
        if (S.mode === 'voice') {
            const thr = ui.rangeRow({ label: 'Sensitivity', desc: 'Your mic turns on when the bar passes the marker.', min: -80, max: -10, step: 1, get: () => S.threshold, set: v => { S.threshold = v; save(); }, fmt: v => v + ' dB' });
            const inp = thr.querySelector('.yt-range'), wrap = h('<span class="yt-vthr"><i></i></span>');
            inp.replaceWith(wrap); wrap.appendChild(inp);
            L(() => {
                const lv = AudioEngine.micState === 'ok' ? AudioEngine.level : -100;
                wrap.firstChild.style.width = clamp((lv + 80) / 70 * 100, 0, 100) + '%';
                wrap.firstChild.classList.toggle('hot', lv > S.threshold);
            });
            mic.rows.appendChild(thr);
        }
        mic.rows.appendChild(deviceRow('Microphone', 'Default', () => Devices.inputs, 'micId', restartMic));
        mic.rows.appendChild(ui.rangeRow({ label: 'Mic volume', min: 0, max: 200, step: 5, get: () => S.micGain, set: v => { S.micGain = v; save(); }, fmt: v => v + '%' }));
        const test = ui.toggleRow({ label: 'Hear yourself', desc: 'For testing. Use headphones or it will echo.', get: () => AudioEngine.testMic, set: v => { AudioEngine.testMic = v; } });
        L(() => test.querySelector('.yt-tog').paint());
        mic.rows.appendChild(test);
        el.appendChild(mic);

        const snd = ui.section('Other players');
        snd.rows.appendChild(ui.rangeRow({ label: 'Volume', min: 0, max: 200, step: 5, get: () => S.volume, set: v => { S.volume = v; save(); }, fmt: v => v + '%' }));
        if (window.AudioContext && typeof AudioContext.prototype.setSinkId === 'function') snd.rows.appendChild(deviceRow('Speakers', 'Default', () => Devices.outputs, 'speakerId', () => AudioEngine.applySink()));
        snd.rows.appendChild(ui.toggleRow({ label: '3D sound', desc: 'You can hear where people are.', ...bool('spatial') }));
        snd.rows.appendChild(ui.toggleRow({ label: 'Speaker icon over people talking', ...bool('showIcons') }));
        el.appendChild(snd);

        const grp = ui.section('Group', 'People in a group hear each other from any distance.');
        let gsig = null;
        L(() => {
            const sig = [Group.name, Link.online(), ...Group.members().map(p => p.name).sort(), ...Group.others().map(g => g.name + g.locked + g.count)].join('|');
            const typing = document.activeElement;   // not while you type a name. A button you just clicked has focus too, that one is fine
            if (sig === gsig || (typing && typing.tagName === 'INPUT' && grp.rows.contains(typing))) return;
            gsig = sig; grp.rows.innerHTML = '';
            groupRows(grp.rows, ui);
        });
        el.appendChild(grp);
        const asking = ui.section(''); asking.style.marginTop = '-8px';
        asking.rows.appendChild(ui.toggleRow({ label: 'Others can invite me to their group', ...bool('invites') }));
        el.appendChild(asking);

        if (Y.automod) {
            const am = ui.section('Auto mod', 'Listens for slurs while you talk. It runs on your own computer, and nothing you say is saved or sent for it.'), st = ui.buttonsRow(' ', 'Swearing is fine. A slur is a warning and a 5 minute mute, and after three warnings voice chat is off for a week. Warnings go away after 30 days.', [{ label: 'It got me wrong', onClick: () => Y.menu.open('discord') }]);
            const line = st.querySelector('.yt-l b'); L(() => { const t = Y.automod.status(); if (line.textContent !== t) line.textContent = t; });
            am.rows.appendChild(st); el.appendChild(am);
        }

        const who = ui.section('In this world');
        let psig = null, rows = [];
        L(() => {
            const all = Loop.snap ? [...Loop.snap.names.values()] : [], names = all.filter(n => Link.byName(n.toLowerCase())).sort((a, b) => a.localeCompare(b));
            const rest = all.length - names.length, sig = names.join('|') + rest + !!Loop.snap;
            if (sig !== psig) {
                psig = sig; who.rows.innerHTML = '';
                rows = names.map(n => who.rows.appendChild(playerRow(n, ui)));
                const note = !Loop.snap ? 'You\'re not in a world' : !all.length ? 'Nobody else is here' : rest ? (rest === 1 ? '1 player doesn\'t' : rest + ' players don\'t') + ' have voice chat' : '';
                if (note) who.rows.appendChild(h(`<div class="yt-empty">${note}</div>`));
            }
            for (const r of rows) r.paint();
        });
        el.appendChild(who);

        const keys = ui.section('Keys');
        for (const act in mod.keys) keys.rows.appendChild(ui.keyRow({ label: mod.keys[act].label, desc: mod.keys[act].desc, full: 'voice.' + act, get: () => Y.keys.get(mod, act), set: v => Y.keys.set(mod, act, v) }));
        el.appendChild(keys);

        const adv = ui.section('Advanced');
        adv.rows.appendChild(ui.toggleRow({ label: 'Noise suppression', ...bool('noiseSuppression', restartMic) }));
        adv.rows.appendChild(ui.toggleRow({ label: 'Echo cancellation', ...bool('echoCancellation', restartMic) }));
        adv.rows.appendChild(ui.toggleRow({ label: 'Automatic mic volume', ...bool('autoGain', restartMic) }));
        const vk = ui.buttonsRow('Voice key', 'Keeps your name yours. Only copy it to your own browsers.', [
            { label: 'Copy', onClick: async () => { try { await navigator.clipboard.writeText(voiceKey()); toast('Voice key copied'); } catch (e) { toast('Couldn\'t copy it'); } } },
            { label: 'Use', onClick: () => { const i = vk.querySelector('input'); if (setVoiceKey(i.value)) { i.value = ''; toast('Voice key saved'); } else toast('That isn\'t a voice key'); } }]);
        vk.lastElementChild.before(h('<input class="yt-in" type="password" autocomplete="off" placeholder="Paste a key" style="width:140px">'));
        adv.rows.appendChild(vk);
        el.appendChild(adv);
    }

    // Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

    // on screen

    function hudIcon() {
        if (!Loop.snap || !S.enabled) return '';
        if (Link.ban) return iconImg('micOff', null, 42);
        if (S.deafened) return iconImg('speakerOff', null, 42);
        if (Link.muted()) return `<div class="yt-vmute">${iconImg('micOff', null, 42)}<span>${clock(Link.mute - Date.now())}</span></div>`;
        if (S.muted) return iconImg('micOff', null, 42);
        if (!AudioEngine.codecOk || (Link.active && !Link.online() && now() - Link.startedAt > 8000)) return iconImg('conn', null, 42);
        if (['blocked', 'none', 'error'].includes(AudioEngine.micState)) return iconImg('micOff', null, 42);
        if (AudioEngine.talking) return iconImg('mic', AudioEngine.whisper ? TINT.grey : null, 42);
        return '';
    }
    function hudGroup() {
        if (!Loop.snap || !S.enabled || !Link.group) return '';
        const row = (name, on) => `<div class="yt-vgrp${on ? ' on' : ''}">${iconImg('speaker', on ? TINT.green : TINT.dim, 28)}<span>${esc(name)}</span></div>`;
        return `<div>${esc(Group.name)}</div>` + row(Link.name || 'You', AudioEngine.talking) + Group.members().map(p => row(p.name, p.speaking)).join('');
    }

    // Speaker icons above whoever is talking. They hang on the player's model in the world, so they go wherever that goes.
    // Like the name they shine through walls, but not for people who sneak, and never for somebody who is invisible.
    const Heads = {
        C: null, loading: false, looks: new Map(), on: new Map(),   // on: model -> its icon
        look(peer, m, through) {
            const name = peer.whisper ? 'whisper' : 'speaker', tint = peer.sameGroup ? TINT.green : peer.whisper ? TINT.grey : null, k = name + tint + through;
            if (!this.looks.has(k)) {
                const t = new this.C.CanvasTexture(icon(name, tint)), body = m.skinnedBody && m.skinnedBody.material;
                t.magFilter = t.minFilter = 1003; t.generateMipmaps = false; if (body && body.map) t.colorSpace = body.map.colorSpace;
                this.looks.set(k, new this.C.SpriteMaterial({ map: t, transparent: true, depthTest: !through, depthWrite: false, fog: false }));
            }
            return this.looks.get(k);
        },
        frame() {
            const snap = Loop.snap, cam = snap && snap.g && snap.g.gameScene && snap.g.gameScene.camera, want = new Map();
            if (cam && cam.projectionMatrix && mod._on && S.enabled && S.showIcons && !S.deafened) for (const peer of Link.peers.values()) {
                const e = peer.speaking ? snap.ents.get(peer.lower) : null, m = e && e.mesh;
                if (m && m.isObject3D && !m.renderArmorOnly && !(e.isSpectator && e.isSpectator())) want.set(m, [peer, e]);
            }
            for (const [m, s] of this.on) if (!want.has(m)) { s.removeFromParent(); this.on.delete(m); }
            if (!want.size) return;
            if (!this.C) { if (!this.loading) { this.loading = true; Y.three().then(C => { if (C.Sprite && C.SpriteMaterial && C.CanvasTexture) this.C = C; }, () => { this.loading = false; }); } return; }
            const hidden = (snap.g.serverInfo || {}).serverCategory === 'murder', hp = Y.mods.get('hpbar'), o = hp && hp._on && hp.o;
            const lift = 0.58 + (o && o.where !== 'below' ? o.scale / 100 * (o.number ? 0.4 : 0.16) : 0);   // above the health bar
            const c = cam.matrixWorld.elements, near = 28 / (cam.projectionMatrix.elements[5] * innerHeight);   // 14 pixels, at least
            for (const [m, [peer, e]] of want) {
                let s = this.on.get(m); const look = this.look(peer, m, !e.sneak && !hidden);
                if (!s) { s = new this.C.Sprite(look); s.center.set(0.5, 0); s.renderOrder = 999; s.userData.unlit = true; this.on.set(m, s); }
                s.material = look; if (s.parent !== m) m.add(s);
                s.position.y = (e.height || 1.8) + lift;
                s.scale.setScalar(Math.max(0.42, Math.hypot(m.position.x - c[12], m.position.y - c[13], m.position.z - c[14]) * near));
            }
        }
    };

    // main loop, 20 times a second while the mod is on

    const Loop = {
        snap: null, greeted: false,
        tick() {
            const open = !!(page && page.isConnected && page.offsetParent);
            if (!open) AudioEngine.testMic = false;
            let snap = null;
            if (S.enabled && (!Y.legal || Y.legal.ok())) { try { snap = Debug.mock ? Debug.mock() : snapshot(); } catch (e) { snap = null; } }
            this.snap = snap;
            if (!snap || !snap.room) {
                if (Link.active) Link.stop();
                const testing = AudioEngine.testMic;
                AudioEngine.wantMic = testing;
                if (testing && AudioEngine.micState === 'off') AudioEngine.startMic();
                if (!testing && (AudioEngine.micStream || AudioEngine.micState === 'asking')) AudioEngine.stopMic();
                AudioEngine.tick(null);
            } else {
                AudioEngine.init();
                if (!Link.active || Link.name !== snap.myName || Link.room !== snap.room) Link.start(snap.room, snap.myName);
                AudioEngine.wantMic = !Link.ban;
                if (Link.ban) { if (AudioEngine.micStream) AudioEngine.stopMic(); } else if (AudioEngine.micState === 'off') AudioEngine.startMic();
                Link.tick(AudioEngine.tick(snap));
                if (!this.greeted && Link.online()) {
                    this.greeted = true;
                    if (!Y.data('voiceGreeted')) { Y.data('voiceGreeted', true); toast(S.mode === 'ptt' ? `Voice chat is on, hold ${keyName('ptt')} to talk` : 'Voice chat is on'); }
                }
            }
            if (open) for (const f of live.slice()) { try { f(); } catch (e) { Y.WARN('voice page', e); } }
        }
    };
    let timer = 0;

    // on by default only for people who picked it: the Yeti Voice Chat extension, or the old one was in use here
    const wanted = Y.bundles.has('voice') || !!(old && old.welcomed && old.enabled !== false);
    const mod = Y.define({
        id: 'voice', name: 'Voice Chat', icon: 'mic', cat: 'utility', defaultOn: wanted, page: 'voice',
        desc: 'Talk to the players near you.',
        keys: {
            ptt: { label: 'Push to talk', def: 'CapsLock', ctx: 'world', down: () => { Keys.down.ptt = true; }, up: () => { Keys.down.ptt = false; } },
            whisper: { label: 'Whisper', desc: `Only people within ${WHISPER_RANGE} blocks hear you.`, def: 'T', ctx: 'world', down: () => { Keys.down.whisper = true; }, up: () => { Keys.down.whisper = false; } },
            mute: { label: 'Mute my mic', def: 'Comma', ctx: 'world', down: toggleMute },
            deafen: { label: 'Deafen', def: 'Period', ctx: 'world', down: toggleDeafen },
            leave: { label: 'Leave your group', def: '', ctx: 'world', down: () => { if (Link.group) Group.leave(); else toast('You\'re not in a group'); } },
            menu: { label: 'Voice chat menu', def: 'I', ctx: 'world', down: () => Y.menu.toggle('voice') }
        },
        enable() {
            S.enabled = true;
            clearInterval(timer);
            timer = setInterval(() => { try { Loop.tick(); } catch (e) { Y.WARN('voice', e); } }, 50);
        },
        disable() {
            S.enabled = false; Keys.down.ptt = Keys.down.whisper = false;
            clearInterval(timer); timer = 0;
            try { Loop.tick(); } catch (e) {}   // hangs up and lets go of the mic
        },
        extraRows(into, ui) { into.appendChild(ui.buttonsRow('Microphone, volume and groups', '', [{ label: 'Open', onClick: () => Y.menu.open('voice') }])); }
    });

    const css = () => { if (document.getElementById('yeti-voice-css')) return; const st = document.createElement('style'); st.id = 'yeti-voice-css'; st.textContent = CSS; (document.head || document.documentElement).appendChild(st); };
    css(); document.addEventListener('DOMContentLoaded', css);
    window.addEventListener('pointerdown', () => AudioEngine.resume(), true);
    window.addEventListener('keydown', () => AudioEngine.resume(), true);
    window.addEventListener('pagehide', () => { try { Link.stop(); } catch (e) { /* closing anyway */ } });
    Y.on('frame', () => { if (mod._on || Heads.on.size) Heads.frame(); });

    // banned from everything online: the Yeti server says so first, no need to wait for the relay
    Y.on('banned', b => { if (Link.active && !Link.ban) Link.out(b); });

    // ask once, since it needs the microphone
    let asked = false;
    Y.on('tick', () => {
        if (asked || mod._on || Y.data('voiceAsked') || (Y.legal && !Y.legal.ok())) return;
        if (document.pointerLockElement || Y.typing() || Y.menu.isOpen() || !document.body || !Y.game() || document.querySelector('.yt-offer')) return;
        if (Y.mods.get('perf') && !Y.data('perfOffered') && !Y.data('perfPreset')) return;   // one question at a time
        asked = true;
        const done = () => { Y.data('voiceAsked', true); Y.store.save(false); };
        Y.offer({ id: 'voice', title: 'Want voice chat?', text: `Hold ${keyName('ptt')} to talk to players near you. Your browser will ask for your microphone. Voice chat is for players who are 13 or older.`,
            actions: [{ label: 'Turn on', kind: 'go', onClick: () => { done(); Y.mods.setOn(mod, true); } }, { label: 'No thanks', onClick: done }] });
    });

    Y.menu.addPage({ id: 'voice', label: 'Voice Chat', icon: 'mic', color: '#ffaa5a', order: 44, render });
    Y.tabs.add({ id: 'voice', label: 'Voice Chat', icon: 'mic', color: '#ffaa5a', render });
    Y.hud.add({ id: 'voice', mod: 'voice', anchor: 'br', order: 5, bg: false, label: 'Mic icon', render: hudIcon });
    Y.hud.add({ id: 'voicegroup', mod: 'voice', anchor: 'tl', order: 70, bg: false, label: 'Voice group', render: hudGroup });

    // this also tells the separate extension that voice chat is already running
    // the message says to open the menu, so that has to end up at the invite
    Y.on('menu', shown => {
        if (!shown || now() - Group.news > 12000 || !Group.waiting().length) return;
        Group.news = -1e9; if (!Y.menu.page || Y.menu.page.id !== 'voice') Y.menu.open('voice');
    });
    window.__MBVC__ = { version: 'yeti', settings: S, Link, AudioEngine, Group, Debug, Loop, opus: { ms: opusMs, join: opusJoin }, openMenu: () => Y.menu.open('voice') };
})();
