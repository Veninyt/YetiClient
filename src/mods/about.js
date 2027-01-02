/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// The Support, Discord, GitHub and Credits pages
(function () {
    'use strict';
    const Y = window.__YETI__;
    if (!Y || Y.__about || !Y.legal) return;
    Y.__about = true;
    const { esc, h } = Y;
    const INVITE = 'https://discord.gg/WgjUGPK3Gj', KOFI = 'https://ko-fi.com/yeticlient';
    const go = url => window.open(url, '_blank', 'noopener');
    const copy = async (text, said) => { try { await navigator.clipboard.writeText(text); Y.toast(said); } catch (e) { Y.toast('Your browser blocked copying'); } };

    Y.menu.addPage({
        id: 'discord', label: 'Discord', icon: 'headset', color: '#8b95f6', group: 'about', order: 96,
        render(el, ui) {
            const s = ui.section('', 'Come here with questions, bugs and ideas for the client.');
            s.rows.appendChild(ui.buttonsRow('YetiClient Discord', INVITE.replace('https://', ''), [
                { label: 'Copy link', onClick: () => copy(INVITE, 'Link copied') }, { label: 'Join', kind: 'go', onClick: () => go(INVITE) }]));
            el.appendChild(s);
            el.appendChild(h('<div class="yt-foot">This is the YetiClient server, not Miniblox\'s. You need to be old enough for a Discord account, 13 in most countries.</div>'));
        }
    });

    Y.menu.addPage({
        id: 'support', label: 'Support', icon: 'star', color: '#ffd24a', group: 'about', order: 95.5,
        render(el, ui) {
            const s = ui.section('', 'YetiClient is free. If you like it, you can leave a tip.');
            s.rows.appendChild(ui.buttonsRow('YetiClient on Ko-fi', KOFI.replace('https://', ''), [
                { label: 'Copy link', onClick: () => copy(KOFI, 'Link copied') }, { label: 'Tip', kind: 'go', onClick: () => go(KOFI) }]));
            el.appendChild(s);
            el.appendChild(h('<div class="yt-foot">Put your Miniblox name in the message and you get a supporter badge. Venin adds it by hand, so it can take a day or two. A tip doesn\'t include Yeti+. Ask a parent first if you\'re under 18.</div>'));
        }
    });

    const U = Y.update;
    Y.menu.addPage({
        id: 'github', get label() { return U.latest() ? 'GitHub (update)' : 'GitHub'; }, title: 'GitHub', icon: 'code', color: '#e6e9ee', group: 'about', order: 97,
        render(el, ui) {
            const l = U.latest(), st = U.U, url = st.state === 'none' ? U.OWNER : U.PAGE;
            const s = ui.section('Version');
            if (l) {
                const first = U.can(), files = U.PAGE + '/releases/latest';
                if (U.SCRIPT) s.rows.appendChild(ui.buttonsRow(`${l.v} is out, you are on ${Y.version}`, 'Press Update and install it over the old one. Some userscript apps also do that on their own.', [{ label: 'Update', kind: 'go', onClick: () => go(U.FILE) }]));
                else s.rows.appendChild(ui.buttonsRow(`${l.v} is out, you are on ${Y.version}`, st.note || (first ? 'Pick the folder YetiClient is in, the client does the rest.' : 'Download it, replace the files in the YetiClient folder, then press the reload arrow on chrome://extensions.'),
                    first ? [{ label: 'Download', onClick: () => go(files) }, { label: st.busy ? 'Updating' : 'Update', kind: 'go', onClick: () => U.install(false) }] : [{ label: 'Download', kind: 'go', onClick: () => go(files) }]));
            } else {
                const say = { checking: 'Looking...', error: 'Could not reach GitHub.', none: 'Nothing is published there yet.' }[st.state];
                s.rows.appendChild(ui.buttonsRow(`You are on ${Y.version}`, say || 'That is the newest one.', [{ label: 'Look again', onClick: U.check }]));
            }
            ui.optionRows(U.mod, s.rows);
            el.appendChild(s);
            if (l && l.text) {
                Y.legal.style();
                const n = ui.section('New in ' + l.v), box = h('<div class="yt-text"></div>');
                for (const line of l.text.split('\n')) if (line.trim()) box.appendChild(h(`<p>${esc(line.replace(/^#+\s*/, '').replace(/^[-*]\s+/, '- ').replace(/\*\*/g, ''))}</p>`));
                n.rows.appendChild(box); el.appendChild(n);
            }
            const g = ui.section('YetiClient on GitHub');
            g.rows.appendChild(ui.buttonsRow(url.replace('https://', ''), 'Every version, and what changed in it.', [{ label: 'Copy link', onClick: () => copy(url, 'Link copied') }, { label: 'Open', kind: 'go', onClick: () => go(url) }]));
            el.appendChild(g);
        }
    });

    Y.menu.addPage({
        id: 'credits', label: 'Credits', icon: 'heart', color: '#ff7a7a', group: 'about', order: 98,
        render(el) { Y.legal.style(); el.appendChild(Y.legal.article('CREDITS')); }
    });
})();
