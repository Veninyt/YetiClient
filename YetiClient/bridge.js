// Passes update.js's two questions on to the worker, a page can't talk to an extension by itself
(() => {
    // the Chrome Web Store updates its extensions on its own
    document.documentElement.dataset.yetiFrom = 'update_url' in chrome.runtime.getManifest() ? 'store' : 'folder';
    window.addEventListener('message', e => {
        const m = e.data;
        if (e.source !== window || !m || typeof m.yetiAsk !== 'string' || (m.what !== 'check' && m.what !== 'reload')) return;
        const answer = data => window.postMessage({ yetiAnswer: m.yetiAsk, data: String(data || '') }, location.origin);
        try { chrome.runtime.sendMessage(m.what, r => { void chrome.runtime.lastError; answer(r); }); } catch (err) { answer(''); }
    });
})();
