/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// Passes questions from update.js and accounts.js on to the worker, a page can't talk to an extension by itself
(() => {
    const html = document.documentElement;
    // the Chrome Web Store updates its extensions on its own
    html.dataset.yetiFrom = 'update_url' in chrome.runtime.getManifest() ? 'store' : 'folder';
    if (location.hostname === 'miniblox.io') html.dataset.yetiAccounts = '1';
    window.addEventListener('message', e => {
        const m = e.data;
        if (e.source !== window || !m || typeof m.yetiAsk !== 'string') return;
        const what = m.what === 'check' || m.what === 'reload' ? m.what : m.what && typeof m.what.accounts === 'string' ? m.what : null;
        if (!what) return;
        const answer = data => window.postMessage({ yetiAnswer: m.yetiAsk, data: data || '' }, location.origin);
        try { chrome.runtime.sendMessage(what, r => { void chrome.runtime.lastError; answer(r); }); } catch (err) { answer(''); }
    });
})();
