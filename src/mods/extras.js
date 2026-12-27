/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// Anti AFK, Auto Respawn, Clear Chat, No Popups and the creative menu
(function () {
    'use strict';
    const Y = window.__YETI__;
    if (!Y || Y.__extras) return;
    Y.__extras = true;
    const { num } = Y;
    const G = () => Y.game();
    const P = () => { const g = G(); return g && g.player; };

    // pieces of the game found by shape: the movement keys and the mouse-look controller
    const X = { input: null, look: null, tried: 0 };
    async function find() {
        if ((X.input && X.look) || Date.now() - X.tried < 4297) return;
        X.tried = Date.now();
        try {
            const ns = await Y.importModule(await Y.indexReady());
            for (const v of Y.exportsOf(ns)) {
                if (!v || typeof v !== 'object') continue;
                try {
                    if (!X.input && 'jump' in v && 'sneak' in v && 'up' in v && 'left' in v) X.input = v;
                    else if (!X.look && 'yawObject' in v && 'pitchObject' in v) X.look = v;
                } catch (e) {}
            }
        } catch (e) {}
    }
    Y.on('join', find);

    // anti afk
    // Miniblox drops you after five minutes without looking around. Jumping alone doesn't count, tried it on 2026-12-22.
    // In a tab you can't see, browsers let timers run only once a minute, so the clock sits in a worker (those keep
    // their pace) and pushes the game's own ticks along too.
    const BEAT = 250, KICK = 5;
    let lastInput = Date.now(), lastAct = 0, acting = false, side = 1, jump = null, clock = null, unlock = null;
    // What the server gets to see of you. A mouse moving around in a menu isn't part of that, so it doesn't count.
    let seen = '';
    function look(p) {
        const i = p.currentInput || {}, now = [p.yaw, p.pitch, i.left, i.right, i.up, i.down, i.jump, i.sneak].join();
        if (now !== seen && !jump && Date.now() - lastAct > 1500) lastInput = Date.now();
        seen = now;
    }
    function letGo() { if (jump && X.input) X.input.jump = false; jump = null; }
    function move(p) {
        side = -side;
        const d = side * (0.25 + Math.random() * 0.2);
        if (X.look && typeof X.look.yaw === 'number') X.look.yaw += d;
        if (typeof p.yaw === 'number') p.yaw += d;   // the game copies it over once per frame, and a hidden tab has none
        // jumping would end an emote and make you climb while flying
        if (afk.o.action !== 'look' && X.input && p.getHealth() > 0 && !p.emote && !p.ridingEntity && !(p.abilities && p.abilities.flying)) { X.input.jump = true; jump = { seq: p.inputSequenceNumber || 0, t: Date.now() }; }
    }
    function beat() {
        const g = G(), p = P();
        if (!p || !Y.inWorld()) { acting = false; letGo(); lastInput = Math.max(lastInput, Date.now() - 6e4); return; }
        try {
            if (document.hidden && typeof g.pumpFixedUpdates === 'function') g.pumpFixedUpdates();
            // held until the server has had it at least twice
            if (jump && ((p.inputSequenceNumber || 0) - jump.seq >= 2 || Date.now() - jump.t > 2000)) letGo();
            look(p);
            acting = Date.now() - lastInput > Math.min(afk.o.after, KICK - 1) * 6e4;
            if (!acting || Date.now() - lastAct < afk.o.every * 1000) return;
            lastAct = Date.now(); find(); move(p);
        } catch (e) { Y.WARN('anti afk', e); }
    }
    function start() {
        if (clock) return;
        const plain = () => { const id = setInterval(beat, BEAT); return { stop: () => clearInterval(id) }; };
        try {
            const url = URL.createObjectURL(new Blob([`setInterval(()=>postMessage(0),${BEAT})`], { type: 'text/javascript' }));
            const w = new Worker(url); setTimeout(() => URL.revokeObjectURL(url), 5000);
            w.onmessage = beat; w.onerror = () => { w.terminate(); if (clock && clock.w === w) clock = plain(); };
            clock = { w, stop: () => w.terminate() };
        } catch (e) { clock = plain(); }
        // Chrome doesn't freeze a background tab that holds a lock
        try { navigator.locks.request('yeti-antiafk', { mode: 'shared' }, () => new Promise(r => { unlock = r; if (!clock) r(); })).catch(() => {}); } catch (e) {}
    }
    function stop() { if (clock) clock.stop(); clock = null; if (unlock) unlock(); unlock = null; acting = false; letGo(); }
    const afk = Y.define({
        id: 'antiafk', name: 'Anti AFK', item: 'red_bed', cat: 'utility', defaultOn: false,
        desc: 'Moves you now and then so Miniblox doesn\'t kick you for being away. Works in another tab and with a menu open too, just leave the tab open.',
        options: [
            { id: 'after', label: 'Start after', type: 'range', min: 1, max: KICK - 1, step: 1, def: 2, fmt: v => v + ' min' },
            { id: 'every', label: 'Move every', type: 'range', min: 10, max: 60, step: 5, def: 30, fmt: v => v + 's' },
            { id: 'action', label: 'How', type: 'select', def: 'both', choices: [['both', 'Turning and jumping'], ['look', 'Only turning']] },
            { id: 'show', label: 'Show a label', type: 'bool', def: true }
        ],
        enable() { if (afk.o.action === 'jump') Y.mods.setOpt(afk, 'action', 'both'); find(); lastInput = Date.now(); start(); },
        disable: stop
    });
    Y.hud.add({ id: 'antiafk', mod: 'antiafk', anchor: 'tc', order: 5, label: 'Anti AFK', render: () => acting && afk.o.show ? `<span style="display:flex;align-items:center;gap:6px">${Y.icon('zz', '#9fd3f5', 11)}Anti AFK</span>` : null });

    // auto respawn
    // Presses Miniblox's own Respawn button, so the game runs its normal respawn (and any ad it shows there).
    let deadSince = 0;
    function respawnButton() {
        for (const b of document.querySelectorAll('button')) {
            if (!b.offsetWidth) continue;
            let e = b;
            for (let i = 0; i < 8 && e && e !== document.body; i++, e = e.parentElement) {
                const bg = getComputedStyle(e).backgroundColor;
                if (bg === 'rgba(128, 0, 0, 0.4)') return b;
            }
        }
        return null;
    }
    function respawnStep() {
        if (!auto._on || !Y.inWorld()) { deadSince = 0; return; }
        const g = G(); let info = null; try { info = g.info; } catch (e) { return; }
        let hard = false; try { hard = !!g.serverInfo.hardcore; } catch (e) {}
        if (!info || !info.showDeathScreen || info.awaitingRespawn || hard) { deadSince = 0; return; }
        if (!deadSince) { deadSince = Date.now(); return; }
        if (Date.now() - deadSince < auto.o.delay * 1000) return;
        const b = respawnButton();
        if (b && !b.disabled) { b.click(); deadSince = Date.now() + 4000; }
    }
    const auto = Y.define({
        id: 'autorespawn', name: 'Auto Respawn', item: 'enchanted_golden_apple', cat: 'utility', defaultOn: false,
        desc: 'Clicks Respawn for you, except in hardcore.',
        options: [{ id: 'delay', label: 'Delay', type: 'range', min: 0, max: 5, step: 0.5, def: 1, fmt: v => v + 's' }]
    });
    setInterval(respawnStep, 250);

    // clear chat
    // Only empties the list on your screen, the way Miniblox does it between worlds. No message about it, that would be in your video
    const wipe = () => { const c = G() && G().chat; if (c && c.log && c.log.length) { if (c.clear) c.clear(); else c.log = []; } };
    Y.define({
        id: 'clearchat', name: 'Clear Chat', icon: 'chat', cat: 'utility', defaultOn: true,
        desc: 'Empties the chat on your screen when you press a key. Nobody else notices, and the Chat Log keeps its copy.',
        keys: { clear: { label: 'Clear the chat', def: '', ctx: 'world', down: wipe } },
        extraRows(into, ui) { into.appendChild(ui.buttonsRow('Clear it now', '', [{ label: 'Clear', icon: 'bin', onClick: wipe }])); }
    });

    // creative menu
    // Miniblox's item list (it calls it Blockopedia) squeezes into a fifth of the screen with a see-through
    // background, and the HUD used to sit on top of it. This widens it, gives it inventory-style slots and adds
    // category tabs. Clicking an item gives it to you in creative ("Cheat" on), as you would expect.
    const CCSS = `
/* YetiClient, (c) 2026 Venin. All rights reserved. */
html.yt-creative .yt-cpanel{max-width:none!important;width:clamp(260px,27vw,470px)!important;background:rgba(15,16,26,.86)!important;border-left:3px solid rgba(255,255,255,.28)!important;display:flex;flex-direction:column}
html.yt-creative .yt-cpanel #jei-search-input{height:40px;font-size:14px;letter-spacing:1px;padding-left:10px!important;background:rgba(0,0,0,.45)!important;border-bottom:3px solid rgba(255,255,255,.18)!important}
html.yt-creative .yt-cpanel #jei-search-input:focus{border-bottom-color:rgba(127,216,208,.8)!important}
html.yt-creative .yt-ccats{display:flex;flex-wrap:wrap;gap:3px;padding:6px 6px 4px;border-bottom:3px solid rgba(255,255,255,.12)}
html.yt-creative .yt-ccats button{all:unset;cursor:pointer;display:flex;align-items:center;gap:5px;padding:4px 8px;font:inherit;font-size:12px;letter-spacing:.8px;color:#fff;border:2px solid rgba(255,255,255,.18);background:rgba(255,255,255,.05);text-shadow:0 1px 2px rgba(0,0,0,.8)}
html.yt-creative .yt-ccats button:hover{background:rgba(255,255,255,.12)}
html.yt-creative .yt-ccats button.on{background:rgba(20,184,166,.4);border-color:rgba(255,255,255,.4)}
html.yt-creative .yt-ccats .n{margin-left:auto;align-self:center;font-size:11px;opacity:.6;padding-right:2px}
html.yt-creative .yt-cgrid{grid-template-columns:repeat(auto-fill,44px)!important;gap:3px!important;padding:6px!important;justify-content:start!important;max-height:calc(100vh - 92px)!important}
html.yt-creative .yt-cgrid > div{width:44px;height:44px;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,.38);box-shadow:inset 2px 2px 0 rgba(0,0,0,.45),inset -2px -2px 0 rgba(255,255,255,.08)}
html.yt-creative .yt-cgrid > div:hover{background:rgba(255,255,255,.22)!important}
html.yt-creative .yt-cgrid > div:not([data-yt-cat]){background:none!important;box-shadow:none}
${['blocks', 'redstone', 'tools', 'combat', 'food', 'misc'].map(c => `html.yt-creative .yt-cgrid[data-cat="${c}"] > div[data-yt-cat]:not([data-yt-cat="${c}"]){display:none}`).join('\n')}`;
    const CATS = [['all', 'All', 'grid'], ['blocks', 'Blocks', 'box'], ['tools', 'Tools', 'wrench'], ['combat', 'Combat', 'sword'], ['food', 'Food', 'heart'], ['redstone', 'Redstone', 'bolt'], ['misc', 'Other', 'list']];
    let cat = 'all';
    function category(st) {
        const it = st && st.item; if (!it) return 'misc';
        const n = String(it.name || '').replace(/^minecraft:/, '');
        if (/redstone|repeater|comparator|piston|lever|_button$|pressure_plate|observer|hopper|dispenser|dropper|^tnt$|rail$|daylight|note_block|redstone_lamp|tripwire|target$/.test(n)) return 'redstone';
        let block = false; try { block = typeof it.isItemBlock === 'function' && it.isItemBlock(); } catch (e) {}
        if (block || /_bed$|_door$|_sign$|banner|cauldron|brewing_stand|flower_pot|item_frame|painting|sugar_cane|_skull$|_head$/.test(n)) return 'blocks';
        if (/sword|bow$|arrow|helmet|chestplate|leggings|boots|shield|crossbow|trident|spear|mace|totem|fireball|fire_charge|snowball|^egg$|ender_pearl/.test(n)) return 'combat';
        if (/pickaxe|axe$|shovel|hoe$|shears|flint_and_steel|fishing_rod|bucket|compass|clock|lead$|name_tag|spyglass|brush|bone_meal|saddle|map$/.test(n)) return 'tools';
        let food = false; try { food = typeof it.getHealAmount === 'function' || /^Food|Food$/.test(it.constructor && it.constructor.name); } catch (e) {}
        if (food || /apple|bread|beef|porkchop|chicken|mutton|cod|salmon|fish|carrot|potato|melon_slice|cookie|cake|stew|soup|pie|berries|steak|rabbit|honey_bottle|beetroot|chorus_fruit|golden_carrot/.test(n)) return 'food';
        return 'misc';
    }
    function stackOf(cell) {
        const k = Object.keys(cell).find(x => x.startsWith('__reactFiber'));
        let f = k && cell[k];
        for (let i = 0; i < 4 && f; i++, f = f.child) {
            const p = f.memoizedProps;
            if (p && p.stack && p.stack.item) return p.stack;
            if (p && p.children && p.children.props && p.children.props.stack) return p.children.props.stack;
        }
        return null;
    }
    let tagged = null, watching = null, watcher = null;
    function tagCells(grid) {
        for (const cell of grid.children) {
            if (cell.dataset.ytCat) continue;
            const st = stackOf(cell);
            if (st) cell.dataset.ytCat = category(st);
        }
    }
    function creativeStep() {
        const on = cm._on;
        document.documentElement.classList.toggle('yt-creative', !!on);
        if (!on || !Y.inWorld()) return;
        const g = G(); let open = false; try { open = g.info.menus.isOpen('inventory'); } catch (e) { return; }
        if (!open) return;
        const inp = document.getElementById('jei-search-input');
        if (!inp) return;
        // the panel is the absolutely placed box that holds the search row and the grid
        let panel = inp.parentElement;
        for (let i = 0; i < 6 && panel && getComputedStyle(panel).position !== 'absolute'; i++) panel = panel.parentElement;
        if (!panel) return;
        panel.classList.add('yt-cpanel');
        const grid = [...panel.querySelectorAll('div')].find(d => getComputedStyle(d).display === 'grid');
        if (!grid) return;
        grid.classList.add('yt-cgrid');
        grid.dataset.cat = cat;
        const row = inp.parentElement;
        let bar = panel.querySelector('.yt-ccats');
        if (!bar) {
            bar = document.createElement('div'); bar.className = 'yt-ccats';
            for (const [id, label, icon] of CATS) {
                const b = document.createElement('button'); b.type = 'button'; b.dataset.c = id;
                b.innerHTML = Y.icon(icon, '#e8f6ff', 11) + '<span>' + label + '</span>';
                b.addEventListener('mousedown', e => { e.preventDefault(); e.stopPropagation(); cat = id; paintBar(bar); const gr = panel.querySelector('.yt-cgrid'); if (gr) { gr.dataset.cat = id; gr.scrollTop = 0; } });
                bar.appendChild(b);
            }
            const n = document.createElement('span'); n.className = 'n'; bar.appendChild(n);
            row.after(bar);
        }
        tagCells(grid);
        // more items load as you scroll: sort them before they are drawn, so nothing flashes
        if (watching !== grid) { if (watcher) watcher.disconnect(); watching = grid; watcher = new MutationObserver(() => tagCells(grid)); watcher.observe(grid, { childList: true }); }
        paintBar(bar, grid);
        // "Cheat" is what makes a click give you the item in creative
        if (cm.o.take) { try { const s = Y.settings(); if (g.info.gamemode.isCreative() && s && s.jeiCheatMode && !s.jeiCheatMode.value) s.jeiCheatMode.value = true; } catch (e) {} }
        tagged = panel;
    }
    function paintBar(bar, grid) {
        for (const b of bar.querySelectorAll('button')) b.classList.toggle('on', b.dataset.c === cat);
        const n = bar.querySelector('.n');
        if (n && grid) { const all = [...grid.children].filter(c => c.dataset.ytCat); const k = cat === 'all' ? all.length : all.filter(c => c.dataset.ytCat === cat).length; n.textContent = k + (grid.children.length > all.length ? '+' : '') + ' items'; }
    }
    const cm = Y.define({
        id: 'creative', name: 'Creative Menu', item: 'grass_block', cat: 'utility', defaultOn: true,
        desc: 'A bigger creative item list, with tabs.',
        options: [{ id: 'take', label: 'Clicking an item gives it to you', desc: 'Same as Miniblox\'s "Cheat" switch.', type: 'bool', def: true }],
        enable() { if (!document.getElementById('yt-creative-css')) { const st = document.createElement('style'); st.id = 'yt-creative-css'; st.textContent = CCSS; (document.head || document.documentElement).appendChild(st); } },
        disable() { document.documentElement.classList.remove('yt-creative'); if (tagged) { const b = tagged.querySelector('.yt-ccats'); if (b) b.remove(); } }
    });
    setInterval(() => { try { creativeStep(); } catch (e) {} }, 200);

    // no popups
    // Miniblox opens these two by itself: "Enter Fullscreen?" on every press of Ctrl and "Optimize FPS?" when it lags
    const POPS = { fullscreenSuggestion: 'full', optimizationSuggestion: 'fps' };
    const quiet = name => pops._on && POPS[name] && !pops.o[POPS[name]];
    const pops = Y.define({
        id: 'nopopups', name: 'No Popups', item: 'paper', cat: 'utility', defaultOn: true,
        desc: 'Miniblox stops asking you to change things while you play.',
        options: [
            { id: 'full', label: 'Ask to go fullscreen', desc: 'Pops up every time you press Ctrl.', type: 'bool', def: false },
            { id: 'fps', label: 'Ask to lower my graphics', desc: 'Pops up when the game lags.', type: 'bool', def: false }]
    });
    Y.on('tick', () => {
        const g = G(), m = g && g.info && g.info.menus;
        if (!m || m.__ytQuiet || typeof m.open !== 'function') return;
        const open = m.open;
        const mine = function (name) { if (quiet(name)) return; return open.apply(this, arguments); };
        try { Object.defineProperty(m, '__ytQuiet', { value: true }); Object.defineProperty(m, 'open', { value: mine, configurable: true, writable: true }); } catch (e) { Y.WARN('popups', e); }
    });
})();
