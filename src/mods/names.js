/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// Readable names. After "/colors black" nobody can read a name, so black text is drawn white. In chat the name
// gets a black underline, so you can still tell it's meant to be black.
(function () {
    'use strict';
    const Y = window.__YETI__;
    if (!Y || Y.__names) return;
    Y.__names = true;

    const STYLE = `
[data-yt-dark]{color:#fff!important;-webkit-text-fill-color:#fff!important;background-image:none!important;filter:none!important}
[data-yt-dark=name]{text-decoration:underline 2px #000!important;text-underline-offset:3px}
::highlight(yt-dark){text-decoration:underline 2px #000}`;
    // Colors are codes in the text, like \black\ or \#101010\. The game keeps that text in the `data` attribute.
    const CODE = /\\[^\\]*(?:black|#(?:[0-2][0-9a-f]){3}|rgb\((?:\s*[0-4]?\d\s*,?){3}\))[^\\]*\\/i;
    const NAME = /^\s*<?[A-Za-z0-9_.]{1,32}>?\s*[:>»]?\s*$/, SAID = /^\s*<?([A-Za-z0-9_.]{1,32})>?\s*[:>»]/;
    const rgb = s => { const m = /rgba?\((\d+)[, ]+(\d+)[, ]+(\d+)(?:[, /]+([\d.]+))?/.exec(s || ''); return m && m[4] !== '0' ? [+m[1], +m[2], +m[3]] : null; };
    const dark = c => !!c && Math.max(c[0], c[1], c[2]) < 48;

    const seen = new WeakMap();   // span -> what it looked like when it was checked
    const marks = window.Highlight && CSS.highlights;
    const inline = new Map();     // span -> the part of it that is the name
    function isDark(sp) {
        sp.removeAttribute('data-yt-dark');
        const cs = getComputedStyle(sp);
        return dark(rgb(cs.color) || rgb(cs.backgroundImage));   // shiny names are see-through with a colored background
    }
    function check(sp) {
        const raw = sp.getAttribute('data');
        if (!CODE.test(raw)) { if (sp.hasAttribute('data-yt-dark')) sp.removeAttribute('data-yt-dark'); return; }
        const text = sp.textContent, sig = raw + '|' + sp.className + '|' + (sp.getAttribute('style') || '') + '|' + text.length;
        if (seen.get(sp) === sig) return;
        seen.set(sp, sig); inline.delete(sp);
        if (!text.trim() || !isDark(sp)) return;
        let kind = '1';
        if (sp.closest('[data-chat-ui]')) {
            let before = ''; for (let x = sp.previousSibling; x; x = x.previousSibling) before = x.textContent + before;
            const start = !/[:>»]/.test(before.replace(/\[[^\]]*\]|\d?\d:\d\d(:\d\d)?/g, ''));   // ranks and times may come first
            const said = SAID.exec(text);
            if (start && NAME.test(text)) kind = 'name';
            else if (start && said && sp.firstChild && sp.firstChild.nodeType === 3) {   // "Name: hello" in one piece, only the name gets the line
                const r = new Range(), at = said[0].indexOf(said[1]);
                r.setStart(sp.firstChild, at); r.setEnd(sp.firstChild, at + said[1].length); inline.set(sp, r);
            }
        }
        sp.setAttribute('data-yt-dark', kind);
    }
    function lines() {
        if (!marks) return;
        for (const sp of inline.keys()) if (!sp.isConnected) inline.delete(sp);
        if (inline.size) marks.set('yt-dark', new Highlight(...inline.values())); else marks.delete('yt-dark');
    }
    function scan() {
        for (const sp of document.querySelectorAll('span[data]')) check(sp);
        lines();
    }
    function clear() {
        for (const sp of document.querySelectorAll('[data-yt-dark]')) { sp.removeAttribute('data-yt-dark'); seen.delete(sp); }
        inline.clear(); lines();
    }

    // new chat lines are fixed as they come in, everything else four times a second
    let chat = null, timer = 0;
    const watch = new MutationObserver(() => { try { for (const sp of chat.querySelectorAll('span[data]')) check(sp); lines(); } catch (e) {} });
    function tick() {
        const c = document.querySelector('[data-chat-ui]');
        if (c !== chat) { watch.disconnect(); chat = c; if (c) watch.observe(c, { childList: true, subtree: true, characterData: true }); }
        scan();
    }
    const mod = Y.define({
        id: 'readable', name: 'Readable Names', item: 'name_tag', cat: 'visual', defaultOn: true,
        desc: 'Black names are white, with a black underline in chat.',
        enable() {
            if (!document.getElementById('yt-dark-css')) { const st = document.createElement('style'); st.id = 'yt-dark-css'; st.textContent = STYLE; (document.head || document.documentElement).appendChild(st); }
            clearInterval(timer); timer = setInterval(() => { try { tick(); } catch (e) {} }, 250);
        },
        disable() { clearInterval(timer); watch.disconnect(); chat = null; clear(); }
    });
    Y.readable = { scan, mod };
})();
