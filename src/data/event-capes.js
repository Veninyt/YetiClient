/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// The capes you can only get from an event. cosmetics.js draws them, the Yeti server knows who has which.
// One letter is one pixel of the 10×16 outside. Ids start with ev-c- so the server can tell them from the free ones.
(function () {
    'use strict';
    const Y = window.__YETI__;
    if (!Y || Y.eventCapes) return;

    const art = (map, rows) => p => rows.forEach((r, y) => { for (let x = 0; x < 10; x++) p(x, y, map[r[x]]); });
    const over = (first, map, rows, top) => p => { first(p); rows.forEach((r, y) => { for (let x = 0; x < 10; x++) if (map[r[x]]) p(x, y + top, map[r[x]]); }); };
    const LIST = [];
    const cape = (id, name, base, dark, paint, fine) => LIST.push({ id: 'ev-c-' + id, name, group: 'Events', base, dark, paint, px: fine || 1 });   // fine: 2 is 20×32

    // for winning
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
    // three places, one design: a medal on a ribbon with the number in it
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

    // the Yeti from the logo on red
    cape('redyeti', 'Red Yeti', '#c2241b', '#84130e', p => {
        for (let y = 0; y < 32; y++) for (let x = 0; x < 20; x++) p(x, y, x === 0 || x === 19 || y === 0 || y > 29 ? '#84130e' : '#c2241b');
        ['..########..', '.##########.', '##+##++##+##', '############', '#.##++++##.#', '#..######..#', '...######...', '...##..##...', '...##..##...', '..###..###..'].forEach((r, y) => {
            for (let x = 0; x < 12; x++) if (r[x] !== '.') p(x + 4, y + 8, r[x] === '#' ? '#eef2fb' : '#656c78');
        });
    }, 2);

    // for being there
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
    Y.eventCapes = LIST;
})();
