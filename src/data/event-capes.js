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
    if (!Y || Y.eventCapes) return;

    const art = (map, rows) => p => rows.forEach((r, y) => { for (let x = 0; x < 10; x++) p(x, y, map[r[x]]); });
    const over = (first, map, rows, top) => p => { first(p); rows.forEach((r, y) => { for (let x = 0; x < 10; x++) if (map[r[x]]) p(x, y + top, map[r[x]]); }); };
    const LIST = [];
    const cape = (id, name, base, dark, paint, fine) => LIST.push({ id: 'ev-c-' + id, name, group: 'Events', base, dark, paint, px: fine || 1 });

    cape('m-aurora', 'Northern Lights', '#0d1630', '#070c1c', p => {
        for (let y = 0; y < 32; y++) for (let x = 0; x < 20; x++) p(x, y, y < 11 ? '#0d1630' : y < 19 ? '#121f40' : '#182a50');
        for (const [x, y] of [[2, 2], [7, 5], [12, 1], [17, 4], [15, 9], [4, 9], [10, 7], [18, 13]]) p(x, y, '#dfe9ff');
        for (let x = 0; x < 20; x++) {
            const a = Math.round(10 + Math.sin(x * 0.55) * 3), b = Math.round(15 + Math.sin(x * 0.42 + 2) * 2.4);
            ['#2f6f7f', '#3fae8f', '#63e0a3', '#b8ffd0', '#4cc59a', '#2b7f7c', '#1e4e63'].forEach((c, i) => p(x, a - 4 + i, c));
            ['#4b3f8f', '#7a58c4', '#a985ea', '#5b4aa3'].forEach((c, i) => p(x, b + i, c));
        }
        const hill = [25, 24, 23, 22, 23, 24, 24, 23, 21, 20, 19, 20, 21, 22, 23, 24, 23, 22, 23, 24];
        hill.forEach((top, x) => { for (let y = top; y < 32; y++) p(x, y, y < top + 2 ? '#f2f7ff' : y < top + 5 ? '#b9cbe8' : '#7d95bf'); });
        for (const [x, y] of [[3, 27], [14, 26], [8, 28]]) for (let r = 0; r < 4; r++) for (let d = -r; d <= r; d++) if (Math.abs(d) * 2 <= r + 1) p(x + d, y + r - 1, r ? '#1f4a47' : '#2f6b60');
    }, 2);
    cape('m-embers', 'Embers', '#241416', '#150b0d', p => {
        for (let y = 0; y < 32; y++) for (let x = 0; x < 20; x++) p(x, y, (x * 7 + y * 13) % 11 ? '#241416' : '#2d191a');
        const flame = [13, 11, 9, 12, 14, 10, 7, 5, 8, 11, 13, 9, 6, 8, 12, 15, 11, 8, 10, 13];
        flame.forEach((up, x) => { for (let y = 32 - up; y < 32; y++) { const k = (y - 32 + up) / up; p(x, y, k < 0.18 ? '#8c2a1e' : k < 0.45 ? '#d4492a' : k < 0.72 ? '#f0862f' : k < 0.9 ? '#ffc04d' : '#fff0a6'); } });
        for (const [x, y, c] of [[3, 14, '#f0862f'], [7, 20, '#ffc04d'], [12, 17, '#d4492a'], [16, 11, '#f0862f'], [9, 8, '#8c2a1e'], [5, 5, '#d4492a'], [14, 4, '#8c2a1e'], [18, 16, '#ffc04d'], [1, 9, '#8c2a1e'], [11, 12, '#ffc04d']]) p(x, y, c);
    }, 2);
    cape('m-blossom', 'Blossom', '#a8d3ea', '#5f93b4', p => {
        for (let y = 0; y < 32; y++) for (let x = 0; x < 20; x++) p(x, y, y < 12 ? '#a8d3ea' : y < 22 ? '#bfe0ee' : '#d8edf0');
        for (const [x, y, w] of [[17, 0, 3], [16, 3, 3], [14, 5, 3], [12, 7, 3], [10, 9, 2], [8, 10, 2], [15, 8, 2], [16, 10, 2], [17, 12, 2], [6, 11, 2], [4, 13, 2]]) for (let i = 0; i < w; i++) { p(x + i, y, '#5c3b2e'); p(x + i, y + 1, '#6f4938'); }
        const flower = (x, y) => { for (const [a, b] of [[0, -1], [1, 0], [0, 1], [-1, 0]]) p(x + a, y + b, '#f4a6c4'); for (const [a, b] of [[1, -1], [-1, 1]]) p(x + a, y + b, '#ffd3e2'); p(x, y, '#fff0b8'); };
        for (const [x, y] of [[15, 3], [11, 6], [7, 9], [3, 12], [17, 8], [14, 11], [9, 13], [18, 15]]) flower(x, y);
        for (const [x, y] of [[5, 19], [12, 18], [8, 23], [15, 22], [2, 26], [10, 28], [17, 27], [6, 30], [13, 25]]) { p(x, y, '#f4a6c4'); p(x + 1, y, '#ffd3e2'); }
    }, 2);

    cape('champion', 'Champion', '#8f1f24', '#4d0f13', art({ g: '#d9a62e', G: '#f7d35c', W: '#fff2b8', s: '#a8761c', r: '#8f1f24', R: '#a3282d', d: '#741519' }, [
        'gsgsgsgsgs',
        'srrrrrrrrs',
        'srrRrrrRrs',
        'srrrrrrrrs',
        'sGGWGGGGGs',
        'sGrWGGgrGs',
        'sGrWGGgrGs',
        'sgGWGGgGgs',
        'srrWGGgrrs',
        'srRrGgrRrs',
        'srrrGgrrrs',
        'srrGGGgrrs',
        'srrddddrrs',
        'srRrrrrRrs',
        'srrrrrrrrs',
        'gsgsgsgsgs'
    ]));
    const DIGIT = { 1: ['.##.', '###.', '.##.', '.##.', '####'], 2: ['####', '..##', '####', '##..', '####'], 3: ['####', '..##', '.###', '..##', '####'] };
    const medal = (n, cloth, ribbon, light, metal, shade, ink) => p => {
        for (let y = 0; y < 16; y++) for (let x = 0; x < 10; x++) p(x, y, x === 0 || x === 9 || y === 15 ? cloth[1] : cloth[0]);
        for (let y = 0; y < 6; y++) for (const x of [1 + (y >> 1), 2 + (y >> 1), 8 - (y >> 1), 7 - (y >> 1)]) p(x, y, (x + y) % 3 ? ribbon[0] : ribbon[1]);
        ['..####..', '.######.', '########', '########', '########', '########', '########', '.######.', '..####..'].forEach((r, y) => {
            for (let x = 0; x < 8; x++) if (r[x] === '#') { const edge = r[x - 1] !== '#' || r[x + 1] !== '#' || y === 0 || y === 8; p(x + 1, y + 5, edge ? (x + y < 7 ? light : shade) : metal); }
        });
        DIGIT[n].forEach((r, y) => { for (let x = 0; x < 4; x++) if (r[x] === '#') p(x + 3, y + 7, ink); });
    };
    cape('first', 'First Place', '#1d2b52', '#111a35', medal(1, ['#1d2b52', '#15203f'], ['#c8373a', '#e8ecf5'], '#fff0a8', '#f2c23c', '#b57f1d', '#7a4d0c'));
    cape('second', 'Second Place', '#1d2b52', '#111a35', medal(2, ['#1d2b52', '#15203f'], ['#3f7fd0', '#e8ecf5'], '#ffffff', '#c3ccd8', '#8490a3', '#4b566a'));
    cape('third', 'Third Place', '#1d2b52', '#111a35', medal(3, ['#1d2b52', '#15203f'], ['#3f9a5a', '#e8ecf5'], '#f6c79a', '#c98046', '#8b5227', '#56300f'));
    cape('duelist', 'Duelist', '#2a2c36', '#17181f', art({ k: '#2a2c36', K: '#32353f', r: '#a92b30', R: '#7f1d23', w: '#e9edf4', s: '#aab3c2', g: '#d9a62e', b: '#6b4327' }, [
        'rRrRrRrRrR',
        'kkkkkkkkkk',
        'wkkkKkkkkw',
        'wwkkkkkkws',
        'kwskkkkwsk',
        'kkwskkwskk',
        'KkkwswskkK',
        'kkkkwskkkk',
        'kkkwswskkk',
        'kgwskkwsgk',
        'kkgkkkkgkk',
        'kbkgkkgkbk',
        'bkkkkkkkkb',
        'kkKkkkkKkk',
        'kkkkkkkkkk',
        'RrRrRrRrRr'
    ]));
    cape('builder', 'Master Builder', '#2b5da0', '#193a68', over(p => {
        for (let y = 0; y < 16; y++) for (let x = 0; x < 10; x++) p(x, y, x % 3 === 0 || y % 3 === 0 ? '#376cb2' : '#2b5da0');
    }, { w: '#eef4ff', y: '#ffd35a' }, [
        '....ww....',
        '...w..w...',
        '..w....w..',
        '.w......w.',
        'wwwwwwwwww',
        '.w......w.',
        '.w.yy...w.',
        '.w.yy.www.',
        '.w....w.w.',
        '.w....w.w.',
        '.wwwwwwww.'
    ], 3));
    cape('racer', 'Racer', '#d2343a', '#7c1a1f', over(p => {
        for (let y = 0; y < 16; y++) for (let x = 0; x < 10; x++) p(x, y, y < 8 ? ((x >> 1) + (y >> 1)) % 2 ? '#22242a' : '#f1f2f4' : y === 8 ? '#a8242a' : '#d2343a');
    }, { y: '#ffd35a' }, [
        '....yy....',
        '...yyyy...',
        '..yy..yy..',
        '.yy.yy.yy.',
        '...yyyy...',
        '..yy..yy..'
    ], 10));

    cape('redyeti', 'Red Yeti', '#c2241b', '#84130e', p => {
        for (let y = 0; y < 32; y++) for (let x = 0; x < 20; x++) p(x, y, x === 0 || x === 19 || y === 0 || y > 29 ? '#84130e' : '#c2241b');
        ['..########..', '.##########.', '##+##++##+##', '############', '#.##++++##.#', '#..######..#', '...######...', '...##..##...', '...##..##...', '..###..###..'].forEach((r, y) => {
            for (let x = 0; x < 12; x++) if (r[x] !== '.') p(x + 4, y + 8, r[x] === '#' ? '#eef2fb' : '#656c78');
        });
    }, 2);

    cape('there', 'I Was There', '#e9f0fa', '#a9bdd6', over(p => {
        for (let y = 0; y < 16; y++) for (let x = 0; x < 10; x++) p(x, y, (x * 7 + y * 11 + x * y) % 13 < 2 ? '#dbe5f3' : '#e9f0fa');
    }, { b: '#5f8fc4', d: '#4a76a8' }, [
        '.....b.b.b',
        '.....b.b.b',
        '......bbb.',
        '.....bbbbb',
        '.....dbbbd',
        '......ddd.',
        '..........',
        '..........',
        'b.b.b.....',
        'b.b.b.....',
        '.bbb......',
        'bbbbb.....',
        'dbbbd.....',
        '.ddd......'
    ], 1));
    cape('winter26', 'Winter 2026', '#16264a', '#0c1630', over(p => {
        for (let y = 0; y < 16; y++) for (let x = 0; x < 10; x++) p(x, y, y > 13 ? (y === 14 && x % 3 === 1 ? '#c9d9ee' : '#f3f7fd') : y > 8 ? '#1d3160' : '#16264a');
        for (const [x, y] of [[0, 3], [9, 1], [8, 7], [1, 8]]) p(x, y, '#8fb3e0');
    }, { w: '#f3f7fd', b: '#a9ccf0', y: '#ffd35a' }, [
        '....w.....',
        '.w..w..w..',
        '..w.b.w...',
        '...bwb....',
        'wwbwwwbww.',
        '...bwb....',
        '..w.b.w...',
        '.w..w..w..',
        '....w.....',
        '.yyy.yyy..',
        '...y.y....',
        '.yyy.yyy..',
        '.y...y.y..',
        '.yyy.yyy..'
    ], 0));
    const TOOLS = {
        sword: ['............ooo', '...........oLwo', '..........oLwmo', '.........oLwmo.', '........oLwmo..', '.......oLwmo...', '......oLwmo....', '.oo..oLwmo.....', '.ogooLwmo......', '..ogGwmo.......', '..oogGo........', '..oboggo.......', '.obBo.ogo......', 'ogBo...oo......', 'oGgo...........', '.oo............'],
        pickaxe: ['.....ooooo.....', '....oLLwwwoo...', '.....oowwwwwo..', '.......owwoobo.', '........oobBwo.', '........obBowwo', '.......obBowwmo', '......obBo.owmo', '.....obBo..owmo', '....obBo...owmo', '...obBo....owmo', '..obBo......oo.', '.obBo..........', 'obBo...........', 'obo............', '.o.............'],
        axe: ['.......oo......', '......oLwo.....', '.....oLwwwo....', '....oLwwwwoo...', '....owwwwobBo..', '.....oowobBwo..', '.......obBwwmo.', '......obBowwmo.', '.....obBo.omo..', '....obBo...o...', '...obBo........', '..obBo.........', '.obBo..........', 'obBo...........', 'obo............', '.o.............'],
        mace: ['.........oooo..', '........oLLwwo.', '.......oLwwwwmo', '......oLwggwwmo', '......owwggwmmo', '......owwwwmmo.', '.......obmmmo..', '......obBooo...', '.....obBo......', '....obBo.......', '...obBo........', '..obBo.........', '.obBo..........', 'ogBo...........', 'oGgo...........', '.oo............'],
        bow: ['......ooooo....', '.....obbbBBoo..', '......ooobBBbo.', '.....s...obBBBo', '....s.....oobBo', '....s.......obo', '...s.........oo', '...s........obo', '..s.........oBo', '..s........obBo', '.s.........oBo.', '.s........obBo.', 's.......oobBo..', 'os...ooobBBo...', '.oooobbBBoo....', '....ooooo......']
    };
    const METAL = { iron: { L: '#ffffff', w: '#d5dae2', m: '#98a1af' }, gem: { L: '#c9fff7', w: '#54dfd2', m: '#259c94' }, gold: { L: '#fff6b8', w: '#f7cf4a', m: '#bf8420' }, dark: { L: '#81767d', w: '#524950', m: '#332c32' }, blood: { L: '#ff9d8f', w: '#d8433c', m: '#8a1f22' } };
    const BASE = { o: '#17151a', g: '#c08a2a', G: '#f2c84b', b: '#8d5f35', B: '#613d20', s: '#e9e4da' };
    const CLOTHS = {
        plain: (x, y, a, b) => (x * 7 + y * 11 + x * y) % 9 ? a : b,
        halves: (x, y, a, b) => x + y * 0.62 < 20 ? a : b,
        bands: (x, y, a, b) => x < 4 || x > 15 ? b : a,
        rays: (x, y, a, b) => Math.floor((Math.atan2(y - 14.5, x - 9.5) + Math.PI) * 16 / (2 * Math.PI)) % 2 ? a : b,
        checks: (x, y, a, b) => ((x >> 2) + (y >> 2)) % 2 ? a : b
    };
    const FIGHT = [];
    const fight = (id, name, cloth, a, b, hem, draw) => FIGHT.push({
        id, name, group: 'Combat', base: a, dark: hem[1], px: 2, paint(p) {
            for (let y = 0; y < 32; y++) for (let x = 0; x < 20; x++) p(x, y, y > 28 ? hem[y === 30 ? 1 : 0] : y < 2 ? hem[1] : CLOTHS[cloth](x, y, a, b));
            for (const [tool, metal, left, top, turned] of draw) {
                const c = { ...BASE, ...METAL[metal] };
                TOOLS[tool].forEach((r, y) => { for (let x = 0; x < 15; x++) if (c[r[x]]) p(left + (turned ? 14 - x : x), top + y, c[r[x]]); });
            }
        }
    });
    const GOLD = ['#d9a62e', '#a8761c'], STEEL = ['#8b94a3', '#5c6472'];
    fight('crossswords', 'Crossed Swords', 'plain', '#8f2228', '#9c2a30', GOLD, [['sword', 'iron', 2, 8, true], ['sword', 'iron', 3, 8]]);
    fight('gemsword', 'Diamond Sword', 'rays', '#17394a', '#1c4659', ['#54dfd2', '#259c94'], [['sword', 'gem', 2, 7]]);
    fight('goldsword', 'Golden Sword', 'halves', '#4a2a68', '#3b2054', GOLD, [['sword', 'gold', 2, 7]]);
    fight('darksword', 'Dark Sword', 'rays', '#6b2219', '#7f2c1e', ['#d8622c', '#8a2f1c'], [['sword', 'dark', 2, 7]]);
    fight('gempick', 'Diamond Pickaxe', 'checks', '#3d424b', '#444a54', ['#54dfd2', '#259c94'], [['pickaxe', 'gem', 2, 7]]);
    fight('crosspicks', 'Crossed Pickaxes', 'bands', '#4b3a2c', '#3c2d21', ['#c9782a', '#8a4f1a'], [['pickaxe', 'iron', 1, 8, true], ['pickaxe', 'iron', 4, 8]]);
    fight('swordpick', 'Sword And Pickaxe', 'halves', '#27517a', '#1f4263', STEEL, [['pickaxe', 'gold', 1, 8, true], ['sword', 'gem', 4, 8]]);
    fight('battleaxe', 'Battle Axe', 'bands', '#2f4a35', '#253b2a', STEEL, [['axe', 'iron', 2, 7]]);
    fight('mace', 'Mace', 'rays', '#3b3f57', '#454a65', ['#c3ccd8', '#8490a3'], [['mace', 'iron', 2, 7]]);
    fight('bow', 'Archer', 'halves', '#3f6b3a', '#345a30', ['#8d5f35', '#613d20'], [['bow', 'iron', 2, 7]]);
    fight('redblade', 'Red Blade', 'plain', '#1f1d24', '#26232c', ['#8a1f22', '#55100f'], [['sword', 'blood', 2, 7]]);

    Y.eventCapes = LIST.concat(FIGHT);
})();
