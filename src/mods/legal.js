/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// The terms, the privacy policy and the copyright notice, and the question whether somebody agrees to them.
// The texts are in src/legal, tools/build.js puts them in here and next to the extension.
(function () {
    'use strict';
    const Y = window.__YETI__;
    if (!Y || Y.legal || !Y.texts) return;
    const { esc, h } = Y;
    const VERSION = 4;   // one higher when people should be asked again
    const ONLINE = ['online', 'voice'];   // the mods that send something to other players

    const ok = () => (Y.data('terms') || {}).v === VERSION;
    const using = () => ONLINE.map(id => Y.mods.get(id)).filter(m => m && m._on);
    let card = null;
    // online.js tells the Yeti server about both, so there is a record of who agreed and until when
    function agree() { Y.data('terms', { v: VERSION, on: Date.now() }); Y.store.save(false); paint(); Y.emit('terms', true); }
    function refuse() { Y.data('terms', { no: VERSION, off: Date.now() }); for (const m of using()) Y.mods.setOn(m, false); Y.store.save(false); paint(); Y.emit('terms', false); }
    function ask() {
        if (ok() || (card && card.isConnected)) return;
        const voice = !Y.mods.get('online');
        const again = (Y.data('terms') || {}).v;   // agreed to an older version
        const o = Y.offer({ id: 'terms', title: again ? 'The terms and the privacy policy changed' : voice ? 'Voice chat needs your OK' : 'Play together with other YetiClient players?',
            text: again ? (again < 2 ? 'New are events, ratings, reports and bans, and Spotify and YouTube in the music player. ' : again < 3 && !voice ? 'New: the Yeti server saves your player name and when you agreed or took it back, and only Venin sees that list. ' : '') + 'Voice chat has an auto mod now. While you talk it listens for slurs, on your own computer, and nothing you say is saved or sent for it. The online parts wait until you agree.' : (voice ? 'It sends your voice, your name and where you are to the voice chat relay. You have to be 13 or older.' : 'They see your Yeti skin, cape, hat and emotes, and you see theirs. For that, and for events, ratings and reports, the client sends your name and your world to the Yeti server. It also saves when you agreed.') + ' If you are fine with that, agree to the Terms and the Privacy Policy.',
            actions: [{ label: 'Agree', kind: 'go', onClick: agree }, { label: 'No thanks', onClick: refuse }, { label: 'Read them', onClick: () => { tab = 'PRIVACY'; asked = false; Y.menu.open('legal'); } }] });
        card = o && o.el;
    }
    // once, when the mouse is free
    let asked = false;
    Y.on('tick', () => {
        if (card && ok()) { card.remove(); card = null; }
        if (asked || ok() || (Y.data('terms') || {}).no === VERSION || !using().length) return;
        if (document.pointerLockElement || Y.typing() || Y.menu.isOpen() || !document.body || !Y.game() || document.querySelector('.yt-offer')) return;
        asked = true; ask();
    });
    Y.on('mod', (m, on) => { if (on && ONLINE.includes(m.id) && !ok()) ask(); });

    // texts: "# " starts a heading, "- " a list
    const link = s => esc(s).replace(/https:\/\/[^\s<]*[^\s<.,:;)]/g, u => `<a href="${u}" target="_blank" rel="noopener noreferrer">${u.replace(/^https:\/\//, '').replace(/\/$/, '')}</a>`);
    function article(name) {
        const box = h('<div class="yt-text"></div>');
        let ul = null;
        for (const line of Y.texts[name].split('\n')) {
            if (!line.trim()) { ul = null; continue; }
            if (line.startsWith('- ')) { if (!ul) box.appendChild(ul = h('<ul></ul>')); ul.appendChild(h('<li>' + link(line.slice(2)) + '</li>')); continue; }
            ul = null;
            box.appendChild(h(line.startsWith('# ') ? `<h3>${esc(line.slice(2))}</h3>` : `<p>${link(line)}</p>`));
        }
        return box;
    }
    const CSS = `
/* YetiClient, (c) 2026 Venin. All rights reserved. */
.yt-text{max-width:620px;font-size:13px;line-height:1.55;letter-spacing:.4px;user-select:text}
.yt-text h3{margin:18px 0 5px;font-weight:normal;font-size:14.5px;letter-spacing:.8px}
.yt-text>h3:first-child{margin-top:0}
.yt-text p{margin:0 0 7px;color:rgba(255,255,255,.86)}
.yt-text ul{margin:0 0 8px;padding:0 0 0 18px;list-style:square;color:rgba(255,255,255,.86)}
.yt-text li{margin:0 0 3px}
.yt-text a{color:#8fd8d2;text-decoration:underline;overflow-wrap:anywhere}`;
    let tab = 'TERMS';
    const paint = () => { try { if (Y.menu.isOpen() && Y.menu.page && Y.menu.page.id === 'legal') { Y.menu._keepScroll = true; Y.menu.refresh(); } } catch (e) {} };
    function style() { if (!document.getElementById('yt-text-css')) { const s = document.createElement('style'); s.id = 'yt-text-css'; s.textContent = CSS; document.head.appendChild(s); } }
    Y.menu.addPage({
        id: 'legal', label: 'Terms & Privacy', icon: 'paper', color: '#c4ccd6', group: 'about', order: 99,
        render(el, ui) {
            style();
            const tabs = h('<div class="yt-tabs"></div>');
            for (const [id, label] of [['TERMS', 'Terms'], ['PRIVACY', 'Privacy Policy'], ['COPYRIGHT', 'Copyright']]) {
                const b = h(`<button type="button" class="${tab === id ? 'on' : ''}">${label}</button>`);
                b.onclick = () => { tab = id; Y.menu.refresh(); };
                tabs.appendChild(b);
            }
            el.appendChild(tabs);
            if (tab !== 'COPYRIGHT' && ONLINE.some(id => Y.mods.get(id))) {
                const t = Y.data('terms') || {}, row = ok()
                    ? ui.buttonsRow('You agreed on ' + new Date(t.on).toLocaleDateString(), '', [{ label: 'Take it back', onClick: refuse }])
                    : ui.buttonsRow('You have not agreed yet', 'The online parts stay off until you do.', [{ label: 'Agree', kind: 'go', onClick: agree }]);
                row.style.marginBottom = '14px';
                el.appendChild(row);
            }
            el.appendChild(article(tab));
        }
    });
    const open = id => { tab = id; Y.menu.open('legal'); };
    Y.legal = { version: VERSION, using, ok, ask, agree, refuse, article, style, open };
})();
