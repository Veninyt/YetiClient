/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
(function () {
    'use strict';
    const Y = window.__YETI__;
    if (!Y || Y.__fixes) return;
    Y.__fixes = true;
    const G = () => Y.game();
    let hover = null, screens = null, looking = false;

    async function find() {
        looking = true;
        screens = await Y.part(v => typeof v === 'object' && typeof v.displayGuiScreen === 'function' && 'currentScreen' in v);
        hover = await Y.part(v => typeof v === 'object' && 'hoveredSlot' in v && 'hoveredItemStack' in v);
        if (!screens) looking = false;
    }

    let last = [], late = 0;
    function look() {
        const p = G().player, inv = p.inventory, out = [p.openContainer, inv.currentItem];
        const add = s => { if (s) out.push(s, s.stackSize, s.itemDamage); else out.push(null); };
        add(inv.itemStack);
        for (const list of [inv.main, inv.armor, inv.offHand, inv.extra]) if (list) for (const s of list) add(s);
        for (const s of (p.openContainer && p.openContainer.inventorySlots) || []) add(s.getStack());
        return out;
    }
    const same = (a, b) => a.length === b.length && a.every((v, i) => v === b[i]);

    function hookInfo(info) {
        if (info.__ytInv || typeof info.touchInventory !== 'function') return;
        const touch = info.touchInventory;
        const mine = function () {
            let now = null;
            try { if (info.menus.isOpen('inventory')) now = look(); } catch (e) {}
            if (now && same(now, last)) {
                if (!late) late = setTimeout(() => { late = 0; touch.call(info); }, 250);
                return;
            }
            last = now || [];
            clearTimeout(late); late = 0;
            return touch.apply(this, arguments);
        };
        Object.defineProperty(info, 'touchInventory', { value: mine, configurable: true, writable: true });
        Object.defineProperty(info, '__ytInv', { value: true });
    }
    function hookScreen(s) {
        let C = s; while (C && !Object.prototype.hasOwnProperty.call(C, 'hotbarSwapReact')) C = Object.getPrototypeOf(C);
        if (!C || C.__ytInv) return;
        for (const k of ['hotbarSwapReact', 'offhandSwapReact', 'dropHoveredReact']) {
            const move = C[k]; if (typeof move !== 'function') continue;
            C[k] = function (slot) {
                const out = move.apply(this, arguments);
                try {
                    if (hover && hover.hoveredSlot && hover.hoveredSlot === slot) hover.hoveredItemStack = slot.getStack();
                    G().info.touchInventory();
                } catch (e) { Y.WARN('inventory', e); }
                return out;
            };
        }
        Object.defineProperty(C, '__ytInv', { value: true });
    }

    function letGo() {
        const g = G(), c = g && g.controller, p = g && g.player; if (!c || !g.info || !Y.inWorld()) return;
        g.info.shiftDown = g.info.altDown = false;
        try {
            if (typeof c.leftClick === 'function') c.leftClick(true);
            c.rightClick = c.rightClickInitial = false;
            if (p.isUsingItem()) c.onStoppedUsingItem(p);
        } catch (e) { Y.WARN('let go', e); }
    }
    window.addEventListener('blur', letGo);

    Y.on('tick', () => {
        const g = G(); if (!g || !g.info || !Y.inWorld()) return;
        if (!looking) find();
        hookInfo(g.info);
        if (screens && screens.currentScreen) hookScreen(screens.currentScreen);
    });
})();
