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
    if (!Y || Y.__plus) return;
    Y.__plus = true;
    const { esc, h } = Y;
    const GOLD = '#ffd24a';
    const PERKS = [
        ['Cosmetics', [
            ['leather_chestplate', 'Your own skins', 'Every YetiClient player sees them'],
            ['item_frame', 'Your own capes', 'Any picture you like'],
            ['clock', 'Animated capes', 'Capes that move'],
            ['armor_stand', 'Your own emotes', 'Make them and use them in game'],
            ['ender_chest', 'New ones monthly', 'Cosmetics only Yeti+ gets']]],
        ['Planets', [
            ['sea_lantern', 'Always on', 'Your PC keeps your planet open while it\'s on'],
            ['compass', 'Download worlds', 'Keep a copy of your own planets'],
            ['chest', 'Send worlds', 'Give a copy to a friend'],
            ['grass_block', 'Minecraft worlds', 'Upload one and play it here']]],
        ['Client', [
            ['ender_pearl', 'Early access', 'Try new mods and updates first'],
            ['command_block', 'More mod uploads', 'More slots and a quicker review'],
            ['writable_book', 'Vote', 'Help pick what gets made next'],
            ['oak_sign', 'Quicker help', 'Your Discord tickets get answered first'],
            ['name_tag', 'Badge and role', 'Next to your name and in the Discord']]]
    ];
    const style = () => {
        if (document.getElementById('yt-plus-css')) return;
        const s = document.createElement('style'); s.id = 'yt-plus-css';
        s.textContent = `
.yt-plus{display:flex;align-items:center;gap:20px;margin:0 0 17px;padding:16px 20px;background:rgba(255,210,74,.07);border:2px solid rgba(255,210,74,.45)}
.yt-plus .pic{position:relative;flex:none;line-height:0;padding:0 13px 6px 0}
.yt-plus .pic svg+svg{position:absolute;right:0;bottom:0}
.yt-plus b{display:block;font-weight:normal;font-size:27px;line-height:1.1}
.yt-plus b i{font-style:normal;color:${GOLD}}
.yt-plus small{display:block;margin-top:5px;font-size:12.6px;line-height:1.4;opacity:.85}
.yt-plus .soon{margin-left:auto;flex:none;padding:7px 12px;border:2px solid rgba(255,255,255,.2);background:rgba(0,0,0,.3);font-size:13px;color:rgba(255,255,255,.75)}
.yt-perks{display:grid;grid-template-columns:repeat(auto-fill,minmax(205px,1fr));gap:6.8px}
.yt-perk{display:flex;align-items:center;gap:11px;min-height:62px;padding:7px 11px;background:rgba(255,255,255,.06);border:2px solid rgba(255,255,255,.12)}
.yt-perk .ic{width:32px;flex:none;display:flex;justify-content:center}
.yt-perk b{display:block;font-weight:normal;font-size:13.6px;line-height:1.2}
.yt-perk small{display:block;margin-top:3px;font-size:11px;letter-spacing:.7px;line-height:1.3;opacity:.7}
.yt-soon{height:100%;min-height:260px;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:12px;text-align:center}
.yt-soon b{font-weight:normal;font-size:25.5px}
.yt-soon small{font-size:12.6px;opacity:.7}`;
        document.head.appendChild(s);
    };

    Y.menu.addPage({
        id: 'plus', label: 'Yeti+', icon: 'plus', color: GOLD, group: 'mods', order: 6,
        render(el, ui) {
            style();
            el.appendChild(h(`<div class="yt-plus"><div class="pic">${ui.icon('yeti', '#e8f6ff', 62)}${ui.icon('plus', GOLD, 25)}</div><div><b>Yeti<i>+</i></b><small>More for your planets and your looks. Nothing in it helps you win a fight.</small></div><div class="soon">Coming soon</div></div>`));
            for (const [name, perks] of PERKS) {
                const s = ui.section(name), box = h('<div class="yt-perks"></div>');
                for (const [item, what, text] of perks) box.appendChild(h(`<div class="yt-perk"><div class="ic">${Y.items.named(item, 30) || ui.icon('star', GOLD, 24)}</div><div><b>${esc(what)}</b><small>${esc(text)}</small></div></div>`));
                s.rows.appendChild(box); el.appendChild(s);
            }
        }
    });

    Y.menu.addPage({
        id: 'modshop', label: 'Community Mods', icon: 'users', color: '#8fd8ff', group: 'mods', order: 7,
        render(el, ui) {
            style();
            el.appendChild(h(`<div class="yt-soon">${ui.icon('users', '#8fd8ff', 54)}<b>Coming soon</b><small>Mods made by other players, and a place to share yours.</small></div>`));
        }
    });
})();
