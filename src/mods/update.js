/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// Looks for new versions on GitHub. Chrome only updates extensions from its own store, so for everybody else
// the client can do it: with your OK it writes the new files into its own folder and reloads itself.
(function () {
    'use strict';
    const Y = window.__YETI__;
    if (!Y || Y.update) return;
    const REPO = 'Veninyt/YetiClient', HOUR = 3600000;
    const OWNER = 'https://github.com/Veninyt', PAGE = 'https://github.com/' + REPO;
    const CLIENT = Y.bundles.has('client');
    // Safari and Firefox run it as a userscript, and the app for those does the updates
    const SCRIPT = document.documentElement.dataset.yetiFrom === 'script', FILE = `https://raw.githubusercontent.com/${REPO}/main/YetiClient.user.js`;
    const U = { state: '', at: 0, busy: false, note: '' };   // state: '' | 'checking' | 'ok' | 'none' (nothing published yet) | 'error'

    const parts = v => String(v).split('.').map(n => +n || 0);
    function newer(a, b) { const x = parts(a), y = parts(b); for (let i = 0; i < 4; i++) if ((x[i] || 0) !== (y[i] || 0)) return (x[i] || 0) > (y[i] || 0); return false; }
    const latest = () => { const l = Y.data('newest'); return l && newer(l.v, Y.version) ? l : null; };
    const paint = () => { try { if (Y.menu.isOpen() && Y.menu.page && Y.menu.page.id === 'github') { Y.menu._keepScroll = true; Y.menu.refresh(); } } catch (e) {} };

    async function check() {
        if (U.state === 'checking') return;
        U.state = 'checking'; Y.data('looked', Date.now()); paint();
        try {
            const r = await fetch(`https://api.github.com/repos/${REPO}/releases/latest`, { credentials: 'omit', cache: 'no-store' });
            if (r.status === 404) U.state = 'none';
            else if (!r.ok) U.state = 'error';
            else {
                const j = await r.json(), v = (/^v?(\d+(?:\.\d+){1,3})$/.exec(j.tag_name) || [])[1];
                if (v) Y.data('newest', { v, tag: j.tag_name, text: String(j.body || '').replace(/\r/g, '').slice(0, 1500) });
                U.state = v ? 'ok' : 'none';
            }
        } catch (e) { U.state = 'error'; }
        paint();
    }

    // the folder YetiClient is in, remembered by the browser
    function db(mode, f) {
        return new Promise((res, rej) => {
            const r = indexedDB.open('yeti-update', 1);
            r.onupgradeneeded = () => r.result.createObjectStore('kv');
            r.onerror = () => rej(r.error);
            r.onsuccess = () => { const t = r.result.transaction('kv', mode), q = f(t.objectStore('kv')); t.oncomplete = () => { r.result.close(); res(q.result); }; t.onerror = () => rej(t.error); };
        });
    }
    const folder = () => db('readonly', s => s.get('folder')).catch(() => null);
    const can = () => CLIENT && document.documentElement.dataset.yetiFrom === 'folder' && typeof window.showDirectoryPicker === 'function';
    async function write(dir, path, data) {
        const steps = path.split('/'), name = steps.pop();
        for (const s of steps) dir = await dir.getDirectoryHandle(s, { create: true });
        const w = await (await dir.getFileHandle(name, { create: true })).createWritable();
        await w.write(data); await w.close();
    }
    async function isOurs(dir) {
        try { if (JSON.parse(await (await (await dir.getFileHandle('manifest.json')).getFile()).text()).name !== 'YetiClient') return false; } catch (e) { return false; }
        const word = Math.random().toString(36).slice(2);
        await write(dir, 'folder-check.txt', word);
        const got = await Y.askWorker('check');
        await dir.removeEntry('folder-check.txt').catch(() => {});
        return got.trim() === word;
    }
    const hex = b => [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join('');
    async function download(l) {
        const base = `https://raw.githubusercontent.com/${REPO}/${encodeURIComponent(l.tag)}/YetiClient/`;
        const get = async p => { const r = await fetch(base + p, { credentials: 'omit', cache: 'no-store' }); if (!r.ok) throw new Error('GitHub did not send ' + p); return r.arrayBuffer(); };
        const list = JSON.parse(new TextDecoder().decode(await get('files.json')));
        if (list.version !== l.v) throw new Error('The files on GitHub are from another version');
        const out = [];
        for (const [p, sum] of Object.entries(list.files)) {
            if (!/^[\w-]+(\.[\w-]+)*(\/[\w-]+(\.[\w-]+)*)*$/.test(p)) throw new Error('Strange file name: ' + p);
            const data = await get(p);
            if (hex(await crypto.subtle.digest('SHA-256', data)) !== sum) throw new Error(p + ' arrived broken');
            out.push([p, data]);
        }
        // the manifest goes last, so a half finished update still has the old version number
        return out.sort((a, b) => (a[0] === 'manifest.json') - (b[0] === 'manifest.json'));
    }
    // quiet: only if the browser already lets us, without any window popping up
    async function install(quiet, dir) {
        const l = latest(); if (!l || U.busy || (!can() && !dir)) return false;
        U.busy = true; U.note = '';
        try {
            dir = dir || await folder();
            let may = dir && (dir.queryPermission ? await dir.queryPermission({ mode: 'readwrite' }) : 'granted');
            if (quiet && may !== 'granted') return false;
            if (dir && may !== 'granted') may = await dir.requestPermission({ mode: 'readwrite' });
            if (!dir || may !== 'granted') dir = await window.showDirectoryPicker({ id: 'yeticlient', mode: 'readwrite' });
            U.note = 'Checking the folder'; paint();
            if (!await isOurs(dir)) {
                await db('readwrite', s => s.delete('folder')).catch(() => {});
                U.note = 'That is not the folder your browser loads YetiClient from. Press Details on chrome://extensions, it says "Loaded from" there.';
                return false;
            }
            await db('readwrite', s => s.put(dir, 'folder')).catch(() => {});
            U.note = 'Downloading ' + l.v; paint();
            const files = await download(l);
            for (const [p, data] of files) await write(dir, p, data);
            Y.data('updating', l.v); Y.store.save(false);
            U.note = 'Restarting'; paint();
            Y.askWorker('reload');
            setTimeout(() => location.reload(), 1500);
            return true;
        } catch (e) {
            U.note = e && e.name === 'AbortError' ? '' : 'The update did not work: ' + (e && e.message || e);
            if (!quiet && U.note) Y.toast('The update did not work', 4000);
            return false;
        } finally { U.busy = false; paint(); }
    }

    const mod = Y.define({
        id: 'updates', name: 'Updates', icon: 'down', cat: 'utility', always: true, hiddenInMenu: true, page: 'github',
        options: [
            { id: 'look', label: 'Look for new versions', type: 'bool', def: true },
            ...CLIENT && !SCRIPT ? [{ id: 'auto', label: 'Install them without asking', desc: 'Works once your browser may always write to the YetiClient folder.', type: 'bool', def: true }] : []
        ]
    });
    let said = false, tried = false;
    Y.on('tick', () => {
        if (!said && document.body && Y.game()) {
            said = true;
            const v = Y.data('updating');
            if (v) { Y.data('updating', null); Y.toast(v === Y.version ? 'YetiClient was updated to ' + v : 'The update to ' + v + ' did not work', 4500); }
        }
        if (!mod.o.look || document.documentElement.dataset.yetiFrom === 'store') return;
        if (Date.now() - (Y.data('looked') || 0) > 3 * HOUR) { check(); return; }
        const l = latest();
        if (!l || U.busy || !Y.game() || Y.inWorld() || !document.body) return;
        if (!tried && mod.o.auto && can()) { tried = true; install(true).then(done => { if (!done) tell(l); }); return; }
        if (!tried) { tried = true; tell(l); }
    });
    // a card on the main menu, once a day for every version
    let due = null;
    function tell(l) { const key = l.v + ' ' + new Date().toDateString(); if (Y.data('told') !== key) due = [l, key]; }
    Y.on('tick', () => {
        if (!due || Y.inWorld() || Y.menu.isOpen() || document.pointerLockElement || document.querySelector('.yt-offer')) return;
        const [l, key] = due; due = null; Y.data('told', key);
        Y.offer({ id: 'update', title: `${Y.brand} ${l.v} is out`, text: `You are on an old version, ${Y.version}.`, actions: [{ label: 'Update', kind: 'go', onClick: () => Y.menu.open('github') }, { label: 'Later' }] });
    });

    Y.update = { SCRIPT, FILE, U, mod, latest, newer, check, install, can, folder, PAGE, OWNER, isOurs, write };
})();
