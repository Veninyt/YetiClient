/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// Account switcher: remembers the Miniblox accounts you log in to and changes between them with one click.
// The logins themselves are kept by the extension (src/ext/worker.js), in here there are only names.
(function () {
    'use strict';
    const Y = window.__YETI__;
    if (!Y || Y.accounts) return;
    const { esc, h } = Y;
    const NEXT = 'yeti.account';   // what to do after the page has loaded again: an id, or 'new'
    const A = { list: [], now: '', stamp: '', busy: false, adding: false };
    const can = () => document.documentElement.dataset.yetiAccounts === '1';
    const profile = () => { try { return Y.game().player.profile; } catch (e) { return null; } };
    const WHY = { gone: 'That account isn\'t saved anymore.', out: 'You have to log in to that account again.', private: 'This doesn\'t work in a private window.', changed: 'Your login just changed. Try again.' };

    async function tell(m) {
        const r = await Y.askWorker(m);
        if (!r || !Array.isArray(r.list)) throw new Error(r && WHY[r.error] || 'The extension didn\'t answer. Reload the page and try again.');
        A.list = r.list; A.now = r.now; A.stamp = r.stamp; paint();
        return r;
    }
    // asks Miniblox whose login this is. Null when nobody is logged in
    async function me() {
        const r = await fetch('/auth-api/accounts/me', { method: 'POST', credentials: 'same-origin', headers: { 'Content-Type': 'application/json' }, body: '{}' });
        if (r.status >= 500 || r.status === 429) throw new Error('Miniblox didn\'t answer. Try again in a moment.');
        const j = r.ok ? await r.json() : null;
        return j && j.uuid ? { id: j.uuid, name: j.username, skin: j.skin, rank: j.rank, guest: !!j.isGuest } : null;
    }
    async function save(guests) {
        for (let i = 0; i < 3; i++) {
            const { stamp } = await tell({ accounts: 'list' });
            const who = stamp ? await me() : null;
            if (!who || (who.guest && !guests && !A.list.some(a => a.id === who.id))) return who;
            if (!(await tell(Object.assign({ accounts: 'save', stamp }, who))).error) return who;
        }
        throw new Error(WHY.changed);
    }
    async function go(what, id) {
        if (A.busy) return;
        A.busy = true; paint();
        try {
            await save(true);   // the one you're leaving, a guest can only come back this way
            const r = await tell({ accounts: what, id });
            if (r.error) throw new Error(WHY[r.error] || r.error);
            sessionStorage.setItem(NEXT, id || 'new');
            location.assign('/');
            setTimeout(() => { A.busy = false; paint(); }, 8766);   // when you stay on the page after all
        } catch (e) { A.busy = false; paint(); Y.toast(e.message, 4500); }
    }
    const use = id => go('use', id), add = () => go('fresh');
    const forget = id => tell({ accounts: 'forget', id }).catch(e => Y.toast(e.message, 4000));

    // a message right after a reload is over before the loading screen is
    async function say(t, ms) {
        for (let i = 0; i < 80 && !(document.querySelector('.titleDash') && Y.game()); i++) await new Promise(r => setTimeout(r, 250));
        Y.toast(t, ms);
    }

    // Miniblox's own login window
    async function login() {
        for (let i = 0; i < 40; i++) {
            const d = document.querySelector('.titleDash'), side = d && d.children[2];
            const b = side && [...side.querySelectorAll('button')].filter(x => x.offsetWidth && !x.hasAttribute('data-yeti-acc'));
            const hit = b && (b.find(x => /^log ?in$/i.test(x.textContent.trim())) || (Y.game() && i > 8 && b[0]));
            if (hit) { hit.click(); Y.toast('Log in to the account you want to add.', 5000); return; }
            await new Promise(r => setTimeout(r, 500));
        }
    }
    let last;
    async function start() {
        let next = ''; try { next = sessionStorage.getItem(NEXT) || ''; sessionStorage.removeItem(NEXT); } catch (e) {}
        for (let i = 0; i < 20 && !can(); i++) await new Promise(r => setTimeout(r, 250));
        if (!can()) return;
        await tell({ accounts: 'list' });
        if (next === 'new') { A.adding = true; last = ''; login(); return; }
        if (!A.list.length) return;
        const a = A.list.find(x => x.id === next), who = await save();
        if (a && who && who.id === a.id) say('You are ' + Y.mask(who.name) + ' now.', 3000);
        else if (a && !who) { await tell({ accounts: 'out', id: a.id }); say(Y.mask(a.name) + ' has to log in again.', 5000); }
        else if (!who && A.now) await tell({ accounts: 'out', id: A.now });
    }
    // you logged in or out without a reload
    async function changed() {
        if (!A.list.length && !A.adding) return;
        const who = await save();
        if (!who && A.now && !A.stamp) await tell({ accounts: 'out', id: A.now });
        if (who && !who.guest && A.adding) { A.adding = false; Y.toast(Y.mask(who.name) + ' is saved. Switch in the top right of the main menu.', 5000); }
    }

    // the button next to your account on the main menu, with the list under it
    let button = null, pop = null;
    const CSS = `
/* YetiClient, (c) 2026 Venin. All rights reserved. */
.yt-acb{all:unset;box-sizing:border-box;display:flex;align-items:center;justify-content:center;gap:8px;width:100%;height:32px;margin:6px 0 0;padding:0 10px;flex:none;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.18);cursor:pointer;color:#dfe4ec;font:13px 'Miniblox-Regular',sans-serif}
.yt-acb:hover{background:rgba(255,255,255,.16);color:#fff}
html.ytm .yt-acb{border-radius:5px;height:36px;font-size:15px}
.yt-acl{position:fixed;z-index:20;width:264px;max-height:60vh;overflow:auto;padding:5px;background:#171a22;border:2px solid rgba(255,255,255,.24);pointer-events:auto;color:#fff;font:13.6px 'Miniblox-Regular',sans-serif;letter-spacing:.8px;text-shadow:0 1px 2px rgba(0,0,0,.8)}
.yt-ac{display:flex;align-items:center;gap:9px;min-height:36px;padding:0 8px;box-sizing:border-box}
.yt-acl .yt-ac{cursor:pointer}
.yt-acl .yt-ac:hover{background:rgba(255,255,255,.12)}
.yt-ac canvas{width:24px;height:24px;image-rendering:pixelated;flex:none;background:rgba(255,255,255,.1)}
.yt-ac span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.yt-ac small{font-size:11.6px;opacity:.7;white-space:nowrap}
.yt-acl hr{border:0;border-top:1px solid rgba(255,255,255,.16);margin:5px 3px}`;
    const style = () => { if (!document.getElementById('yt-acc-css')) { const s = document.createElement('style'); s.id = 'yt-acc-css'; s.textContent = CSS; document.head.appendChild(s); } };
    // the account that is logged in comes first, also when it isn't saved yet
    function all() {
        const p = profile(), id = p && p.persistData && p.uuid || '', l = A.list.slice().sort((a, b) => (b.id === id) - (a.id === id) || a.name.localeCompare(b.name));
        if (id && !l.some(a => a.id === id)) l.unshift({ id, name: p.username, skin: p.cosmetics && p.cosmetics.skin, rank: p.rank, guest: p.isGuest });
        // so Streamer Mode hides these names as well
        if (Y.learnName) for (const a of l) if (a.id !== id) Y.learnName(a.name, 'friend');
        return l.map(a => Object.assign({ here: a.id === id }, a));
    }
    const note = a => a.here ? 'Playing' : a.out ? 'Log in again' : a.guest ? 'Guest' : (a.rank || '').toUpperCase();
    function row(a) {
        const r = h(`<div class="yt-ac"><span>${esc(Y.mask(a.name))}</span><small>${esc(note(a))}</small></div>`);
        r.prepend(Y.face(a.skin));
        return r;
    }
    const pick = a => a.out ? go('fresh') : use(a.id);
    function close() { if (pop) { pop.remove(); pop = null; removeEventListener('mousedown', away, true); removeEventListener('keydown', onEsc, true); } }
    const away = e => { if (pop && !pop.contains(e.target) && !(button && button.contains(e.target))) close(); };
    const onEsc = e => { if (e.key === 'Escape') { e.stopPropagation(); close(); } };
    Y.on('menu', shown => { if (shown) close(); });
    function drop() {
        if (pop) { close(); return; }
        const root = document.getElementById('yeti-root'); if (!root) return;
        style(); pop = h('<div class="yt-acl"></div>');
        for (const a of all()) { const r = row(a); if (!a.here) r.onclick = () => { close(); pick(a); }; pop.append(r); }
        pop.append(document.createElement('hr'));
        for (const [icon, label, fn] of [['plus', 'Add account', add], ['gear', 'Manage accounts', () => Y.menu.open('accounts')]]) {
            const r = h(`<div class="yt-ac">${Y.icon(icon, '#fff', 14)}<span>${label}</span></div>`); r.onclick = () => { close(); fn(); }; pop.append(r);
        }
        root.append(pop);
        const b = button.getBoundingClientRect(); pop.style.top = b.bottom + 4 + 'px'; pop.style.right = Math.max(6, innerWidth - b.right) + 'px';
        addEventListener('mousedown', away, true); addEventListener('keydown', onEsc, true);
    }
    function place() {
        const d = mod._on && can() && !Y.inWorld() ? document.querySelector('.titleDash') : null, side = d && d.children[2], p = profile();
        if (!side || !p || !p.username) { if (button) button.remove(); close(); return; }
        if (button && button.isConnected) return;
        close();
        const at = [...side.querySelectorAll('p,span')].find(e => !e.children.length && e.textContent.trim() === p.username) || side.firstElementChild;
        let card = at; while (card && card.parentElement !== side) card = card.parentElement;
        if (!card) return;
        style();
        button = h(`<button class="yt-acb" type="button" data-yeti-acc="1">${Y.icon('users', '#fff', 14)}<span>Switch account</span></button>`);
        button.onclick = e => { e.preventDefault(); e.stopPropagation(); drop(); };
        card.after(button);
    }
    Y.on('tick', () => {
        try { place(); } catch (e) { /* the next one */ }
        if (!can() || Y.inWorld()) return;
        const p = profile(), id = p && p.persistData && p.uuid || '';
        if (last === undefined) { if (p) last = id; return; }
        if (id !== last) { last = id; if (!A.busy) changed().catch(e => Y.WARN('accounts', e)); }
    });

    const paint = () => { try { if (Y.menu.isOpen() && Y.menu.page && Y.menu.page.id === 'accounts') { Y.menu._keepScroll = true; Y.menu.refresh(); } } catch (e) {} };
    Y.menu.addPage({
        id: 'accounts', label: 'Accounts', icon: 'users', color: '#9fc6ff', order: 47, show: can,
        render(el, ui) {
            style();
            const s = ui.section('', 'Accounts you add stay logged in on this computer. YetiClient never sees your passwords, and the logins are not sent anywhere.');
            for (const a of all()) {
                const li = h('<div class="yt-li"></div>'), r = row(a); r.style.cssText = 'flex:1;min-width:0;padding:0'; li.append(r);
                if (!a.here) {
                    const b = h(`<button class="yt-btn" type="button">${a.out ? 'Log in' : 'Switch'}</button>`);
                    b.disabled = A.busy;
                    b.onclick = () => { if (Y.inWorld() && !b.sure) { b.sure = true; b.textContent = 'Leave this world?'; return; } pick(a); };
                    const x = h(`<button class="yt-x" type="button" title="Remove from the list">${Y.icon('close', '#fff', 9)}</button>`);
                    x.onclick = () => forget(a.id);
                    li.append(b, x);
                }
                s.rows.append(li);
            }
            const plus = ui.buttonsRow('Add another account', 'You log in on Miniblox\'s own window, then it shows up here.', [{ label: 'Add', kind: 'go', disabled: A.busy, onClick: (b) => { if (Y.inWorld() && !b.sure) { b.sure = true; b.querySelector('span').textContent = 'Leave this world?'; return; } add(); } }]);
            plus.style.marginTop = '8px'; s.rows.append(plus);
            s.append(h('<p class="yt-d" style="margin-top:10px">Miniblox\'s own Log Out button ends the login for good, so that account has to log in again next time. To change accounts, use the buttons here.</p>'));
            el.append(s);
        }
    });
    const mod = Y.define({
        id: 'accounts', name: 'Account Switcher', icon: 'users', cat: 'utility', defaultOn: true,
        desc: 'Change between your Miniblox accounts without typing passwords.', page: 'accounts',
        disable() { if (button) button.remove(); close(); }
    });
    // only the extension can do this, in a userscript there is nothing behind it
    Object.defineProperty(mod, 'hiddenInMenu', { get: () => !can() });
    start().catch(e => Y.WARN('accounts', e));
    Y.accounts = { A, all, use, add, forget, save, start, tell };
})();
