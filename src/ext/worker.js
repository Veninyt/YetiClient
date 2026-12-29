/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
chrome.runtime.onMessage.addListener((msg, from, reply) => {
    if (msg === 'reload') { chrome.runtime.reload(); return; }
    if (msg === 'check') { fetch(chrome.runtime.getURL('folder-check.txt'), { cache: 'no-store' }).then(r => r.text()).then(reply, () => reply('')); return true; }
    if (!msg || typeof msg.accounts !== 'string') return;
    queue = queue.then(() => accounts(msg, from)).then(reply, e => reply({ error: String(e && e.message || e) }));
    return true;
});

const SITE = 'https://miniblox.io/', COOKIE = 'mb_session';
let queue = Promise.resolve();
const cookie = () => chrome.cookies.get({ url: SITE, name: COOKIE });
const stamp = async c => c ? [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode('yeti ' + c.value)))].slice(0, 6).map(b => b.toString(16).padStart(2, '0')).join('') : '';
const text = (s, n) => String(s == null ? '' : s).slice(0, n);
async function accounts(m, from) {
    if (!from.url || !from.url.startsWith(SITE)) return { error: 'wrong page' };
    if (from.tab && from.tab.incognito) return { error: 'private' };
    if (chrome.storage.local.setAccessLevel) await chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' });
    const got = await chrome.storage.local.get(['accounts', 'now']);
    let list = Array.isArray(got.accounts) ? got.accounts : [], now = got.now || '';
    const c = await cookie(), id = text(m.id, 64), a = list.find(x => x.id === id);
    let error = '';
    if (m.accounts === 'save') {
        if (!c || !id || await stamp(c) !== m.stamp) error = 'changed';
        else {
            const who = { id, name: text(m.name, 40), skin: text(m.skin, 60), rank: text(m.rank, 20), guest: !!m.guest, at: Date.now(), login: { value: c.value, path: c.path, secure: c.secure, httpOnly: c.httpOnly, sameSite: c.sameSite, domain: c.hostOnly ? undefined : c.domain, expirationDate: c.expirationDate } };
            if (a) Object.assign(a, who, { out: false }); else if (list.length < 30) list.push(who);
            now = id;
        }
    } else if (m.accounts === 'use') {
        if (!a) error = 'gone';
        else if (a.login.expirationDate && a.login.expirationDate * 1000 < Date.now()) { a.out = true; error = 'out'; }
        else { await chrome.cookies.set(Object.assign({ url: SITE, name: COOKIE }, a.login)); now = id; }
    } else if (m.accounts === 'fresh') {
        if (c) await chrome.cookies.remove({ url: SITE + c.path.replace(/^\//, ''), name: COOKIE });
        now = '';
    } else if (m.accounts === 'out') {
        if (a) a.out = true;
        if (now === id) now = '';
    } else if (m.accounts === 'forget') list = list.filter(x => x.id !== id);
    if (m.accounts !== 'list') await chrome.storage.local.set({ accounts: list, now });
    return { error, now, stamp: await stamp(await cookie()), list: list.map(({ id, name, skin, rank, guest, out, at }) => ({ id, name, skin, rank, guest, out: !!out, at })) };
}
