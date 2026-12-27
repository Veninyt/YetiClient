/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// F3 + F4: change your game mode the way Minecraft does it. Hold F3, tap F4 until you're on the right one, let go of F3.
(function () {
    'use strict';
    const Y = window.__YETI__;
    if (!Y || Y.__gamemode) return;
    Y.__gamemode = true;
    const { h } = Y;
    const G = () => Y.game();
    const MODES = [['creative', 'Creative', 'grass_block'], ['survival', 'Survival', 'iron_sword'], ['adventure', 'Adventure', 'compass'], ['spectator', 'Spectator', 'ender_pearl']];
    const current = () => { try { const m = G().info.gamemode; return String(m && m.id || m || ''); } catch (e) { return ''; } };
    const admin = () => { try { return !!G().player.isAdmin(); } catch (e) { return false; } };

    // Admins may always do it, everybody else only where cheats are on. Nothing in the game says so, but the server only
    // completes commands you can use, so this asks for it the way pressing Tab in the chat would.
    let may = null, at = 0, waiting = [];   // may: null means no answer yet
    function answer(yes) { may = yes; at = Date.now(); for (const f of waiting.splice(0)) f(); }
    function ask() {
        const c = G().chat;
        if (may !== null && Date.now() - at < 30000 || waiting.asked) return;
        if (admin()) { answer(true); return; }
        if (typeof c.sendTabComplete !== 'function' || c.showInput) { answer(false); return; }
        if (!c.__ytTab) {
            const got = c.autoCompleteReceived;
            Object.defineProperty(c, 'autoCompleteReceived', { configurable: true, writable: true, value: function (e) {
                if (waiting.asked) { waiting.asked = false; let yes = false; try { yes = e.matches.some(m => /^\/?gamemode$/i.test(m)); } catch (er) { /* something new */ } answer(yes); }
                return got.apply(this, arguments);
            } });
            Object.defineProperty(c, '__ytTab', { value: true });
        }
        may = null; waiting.asked = true;
        const text = c.inputValue, slash = c.isInputCommandMode;
        try { c.isInputCommandMode = true; c.inputValue = 'gamemode'; c.sendTabComplete(true); } finally { c.inputValue = text; c.isInputCommandMode = slash; }
        setTimeout(() => { if (waiting.asked) { waiting.asked = false; answer(false); } }, 1526);
    }
    const known = f => { if (may === null) waiting.push(f); else f(); };

    let held = false, used = false, passing = false, box = null, pick = 0, before = '', seen = '';
    // the first F4 goes back to the mode you had last, so two taps are enough to go there and back
    Y.on('tick', () => { const m = Y.inWorld() ? current() : ''; if (m !== seen) { before = m && seen ? seen : ''; seen = m; } });

    function draw() {
        if (!box) {
            if (!document.getElementById('yt-gm-css')) {
                const st = document.createElement('style'); st.id = 'yt-gm-css';
                st.textContent = `
.yt-gm{position:fixed;left:50%;top:50%;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;gap:9px;padding:11px 14px 10px;background:rgba(12,13,22,.8);border:3px solid rgba(255,255,255,.22);color:#fff;font:15px 'Miniblox-Regular',sans-serif;letter-spacing:.7px;pointer-events:none;z-index:60}
.yt-gm div{display:flex;gap:6px}
.yt-gm i{display:flex;align-items:center;justify-content:center;width:46px;height:46px;background:rgba(255,255,255,.07);border:3px solid rgba(255,255,255,.14)}
.yt-gm i.on{background:rgba(255,255,255,.2);border-color:#fff}
.yt-gm small{font-size:11.5px;opacity:.65}`;
                document.head.appendChild(st);
            }
            box = h('<div class="yt-gm"><b style="font-weight:normal"></b><div></div><small>F4 for the next one</small></div>');
            box.children[1].innerHTML = MODES.map(m => `<i>${Y.items.named(m[2], 30) || Y.esc(m[1][0])}</i>`).join('');
            (document.getElementById('yeti-root') || document.body).appendChild(box);
        }
        box.firstChild.textContent = MODES[pick][1];
        [...box.children[1].children].forEach((c, i) => c.classList.toggle('on', i === pick));
    }
    function next() {
        if (!may) { Y.toast('You can\'t change the game mode here'); return; }
        const now = current();
        if (box) pick = (pick + 1) % MODES.length;
        else pick = Math.max(0, MODES.findIndex(m => m[0] === (before || (now === 'creative' ? 'survival' : 'creative'))));
        draw();
    }
    function close(go) {
        if (!box) return;
        box.remove(); box = null;
        const to = MODES[pick][0];
        if (!go || to === current() || !Y.inWorld()) return;
        const cmd = '/gamemode ' + to;
        Y.chat.send(cmd);
        try { const l = G().chat.inputHistory; if (l[l.length - 1] === cmd) l.pop(); } catch (e) { /* no history */ }   // you didn't type it
    }
    // F3 on its own opens Miniblox's debug info. It only gets there when you let go, in case F4 comes after it.
    function key(e, down) {
        if (e.code !== 'F3' && e.code !== 'F4' || passing) return false;
        if (e.code === 'F4') {
            if (!held) return false;
            if (down && !e.repeat) { used = true; known(next); }
            return true;
        }
        if (down) {
            if (held) return true;
            if (!mod._on || e.ctrlKey || e.altKey || e.metaKey || !Y.playing()) return false;
            held = true; used = false;
            try { ask(); } catch (er) { answer(admin()); }
            return true;
        }
        if (!held) return false;
        held = false;
        if (used) { known(() => close(true)); return true; }
        passing = true;
        const to = e.target && e.target.dispatchEvent ? e.target : document.body;
        try { for (const type of ['keydown', 'keyup']) to.dispatchEvent(new KeyboardEvent(type, { key: 'F3', code: 'F3', keyCode: 114, bubbles: true, cancelable: true })); } finally { passing = false; }
        return true;
    }
    const drop = () => { held = false; close(false); };
    window.addEventListener('blur', drop);
    Y.on('leave', () => { drop(); before = seen = ''; may = null; waiting = []; });
    Y.keys.first.push(key);

    const mod = Y.define({
        id: 'gamemode', name: 'Game Mode Switcher', item: 'compass', cat: 'utility', defaultOn: true,
        desc: 'Hold F3 and press F4 to go through the game modes, like in Minecraft. For worlds where you may change it.',
        options: [], disable: drop
    });
})();
