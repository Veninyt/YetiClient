// YetiClient. Copyright (c) 2026 Venin, all rights reserved. What you may do with this is in LICENSE.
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
