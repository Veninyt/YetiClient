/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// How rare every cosmetic is. What comes from events is epic or legendary, what everybody has is rare at most.
(function () {
    'use strict';
    const Y = window.__YETI__;
    if (!Y || Y.rarity) return;

    // blue, purple and gold like in Miniblox's own boxes
    const LEVELS = [
        { id: 'common', name: 'Common', color: '#b8bfca' },
        { id: 'uncommon', name: 'Uncommon', color: '#6fd08a' },
        { id: 'rare', name: 'Rare', color: '#5aa8ff' },
        { id: 'epic', name: 'Epic', color: '#c07bff' },
        { id: 'legendary', name: 'Legendary', color: '#f2c84b' }
    ];
    const these = s => new Set(s.split(' '));

    // the prizes that aren't just epic
    const LEGENDARY = these('ev-c-redyeti ev-c-champion ev-c-first ev-c-trophy ev-c-crown ev-c-royal ev-c-andromeda2 ' +
        'ev-h-champion ev-h-trophy ev-h-yetiking ev-h-crown ev-h-icecrown ev-n-rainbow ev-n-galaxy ' +
        'ev-flying-forward-super ev-dragon ev-power-burst ev-power-moves ev-fly ev-pterosaur');
    // everything else: what its group is, and the ones that are something else
    const FREE = {
        cape: {
            group: { Paintings: 'uncommon', 'Japanese prints': 'uncommon', Space: 'uncommon', Scenes: 'uncommon', Yeti: 'rare' },
            rare: these('wave starry mona pearl sunflowers fuji tama eagle cranes earth milkyway aurora jupiter greenorion bluenebula canyon'),
            uncommon: these('skull sword dino rocket octopus spider bomb shield campfire acanthus pheasants tulip')
        },
        hat: {
            group: { Food: 'uncommon', Animals: 'uncommon', Costume: 'uncommon', Seasonal: 'uncommon', Silly: 'uncommon', Blindfolds: 'uncommon' },
            rare: these('yetihood shark penguin knight viking pirate santa snowman robot scubamask blindfold-torn'),
            uncommon: these('tophat propeller detective headphones glasses3d moustache'),
            common: these('cone bucket boxhead paperbag egg')
        },
        skin: { any: 'uncommon', rare: these('crimson purplestar starbelt techfleece whitehair skull') },
        name: { any: 'rare' },
        bg: { any: 'uncommon', rare: these('yeti-aurora') },
        emote: {
            group: { dance: 'uncommon', move: 'uncommon' },
            rare: these('moonwalk dab ballet indian-1 lindy-hop dancing-bear guitar-playing drumming backflip kick-flip side-flip handspring staff-spin staff-combo zombie-rise run-anime penguin elephant snake robot dinosaur devil'),
            common: these('push pick-up open-door throw-ball glide hop row')
        }
    };

    function of(kind, id, group) {
        id = String(id || '');
        if (id.startsWith('ev-')) return LEVELS[LEGENDARY.has(id) ? 4 : 3];
        const f = FREE[kind]; if (!f || !id || id === 'own') return null;
        const is = ['rare', 'uncommon', 'common'].find(l => f[l] && f[l].has(id)) || f.any || (f.group && f.group[group]) || 'common';
        return LEVELS.find(l => l.id === is);
    }
    const tag = l => l ? `<small class="yt-rarity" style="color:${l.color}">${l.name}</small>` : '';
    // the search box with a list for the level under it. now: the picked level or ''
    function pick(search, now, change) {
        const box = document.createElement('div'), s = document.createElement('select'); box.className = 'yt-find'; s.className = 'yt-in'; s.title = 'Rarity';
        for (const l of [{ id: '', name: 'Any rarity' }, ...LEVELS]) s.add(new Option(l.name, l.id, false, l.id === now));
        s.onchange = () => change(s.value);
        box.append(search, s);
        return box;
    }
    Y.rarity = { levels: LEVELS, of, tag, pick, free: FREE, legendary: LEGENDARY };
})();
