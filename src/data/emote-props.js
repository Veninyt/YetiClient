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
    if (!Y || Y.propData) return;
    const WOOD = '#8f6537', DARK = '#4a3320', IRON = '#d3d8de', STEEL = '#8a919b', BLACK = '#24262d', WHITE = '#eceff2', RED = '#b8322e', GOLD = '#e3b341', STONE = '#7d7f82';
    const handle = (B, a, b, c = WOOD, t = 0.6) => B.box(-t, -t, -b, t, t, -a, c);
    const KEY = (n, x, y, w) => n === 'top' ? (x % 2 ? '#1c1d22' : '#f3f1ea') : '#d8d4c8';

    const MAKE = {
        pickaxe(B) { handle(B, -3, 13); B.box(-0.7, -4.5, -13.6, 0.7, 4.5, -11.4, IRON); B.box(-0.65, -6.5, -12.4, 0.65, -4.5, -10, STEEL); B.box(-0.65, 4.5, -12.4, 0.65, 6.5, -10, STEEL); },
        axe(B) { handle(B, -3, 13); B.box(-0.6, -5, -13.4, 0.6, 1.4, -10, IRON); B.box(-0.5, -6, -14.2, 0.5, -4.6, -9, WHITE); },
        shovel(B) { handle(B, -9, 11); B.box(-2, -0.7, -18, 2, 0.7, -11, IRON); B.box(-1.4, -0.6, -19, 1.4, 0.6, -18, STEEL); B.box(-2, -0.6, 8.4, 2, 0.6, 9.6, DARK); },
        hammer(B) { handle(B, -2, 9); B.box(-1.5, -3.2, -11, 1.5, 3.2, -8, STEEL); B.box(-1.7, -4, -11.2, 1.7, -3.2, -7.8, IRON); },
        sledge(B) { handle(B, -6, 14, DARK, 0.8); B.box(-3, -5, -20, 3, 5, -14, STEEL); B.box(-3.3, -5.4, -19, 3.3, -4.4, -15, GOLD); B.box(-3.3, 4.4, -19, 3.3, 5.4, -15, GOLD); },
        wrench(B) { handle(B, -2, 7, STEEL); B.box(-0.6, -1.8, -9, 0.6, -0.7, -6.6, IRON); B.box(-0.6, 0.7, -9, 0.6, 1.8, -6.6, IRON); },
        sword(B) { handle(B, -2.6, 1.6, DARK); B.box(-0.8, -0.8, 2.4, 0.8, 0.8, 3.6, GOLD); B.box(-0.8, -3, -2.8, 0.8, 3, -1.6, GOLD); B.box(-0.35, -1.3, -17, 0.35, 1.3, -2.8, '#8fe3df'); B.box(-0.3, -0.7, -18.6, 0.3, 0.7, -17, '#d8fbf8'); },
        staff(B) { handle(B, -17, 17, '#7a4b2a', 0.7); for (const z of [-17.4, 15.4]) B.box(-0.95, -0.95, z, 0.95, 0.95, z + 2, GOLD); },
        spear(B) { handle(B, -11, 14); B.box(-0.5, -1.4, -17, 0.5, 1.4, -14, IRON); B.box(-0.4, -0.7, -19.4, 0.4, 0.7, -17, WHITE); B.box(-0.8, -0.8, -14, 0.8, 0.8, -12.6, RED); },
        wizard(B) { handle(B, -14, 13, '#5b3a22', 0.8); B.box(-1.8, -1.8, -17.4, 1.8, 1.8, -13.8, '#9a5cff'); B.box(-1.1, -1.1, -18.4, 1.1, 1.1, -12.8, '#d7b8ff'); },
        torch(B) { handle(B, -3, 7); B.box(-1, -1, -9.4, 1, 1, -7, '#ffb52e'); B.box(-0.6, -0.6, -10.6, 0.6, 0.6, -9.4, '#fff2a8'); },
        light(B) { handle(B, -2, 1, BLACK, 0.7); B.box(-0.9, -0.9, -8, 0.9, 0.9, -1, '#ff7a1c'); B.box(-0.6, -0.6, -8.6, 0.6, 0.6, -8, '#ffd9a8'); },
        rod(B) { handle(B, -5, 2, DARK, 0.7); handle(B, 2, 20, WOOD, 0.4); B.box(-1.2, 0.6, -1.4, 1.2, 2.6, 0.8, STEEL); B.box(-0.12, -0.3, -20, 0.12, -0.1, -2, WHITE); B.box(-0.12, -10, -20.2, 0.12, 0, -20, WHITE); B.box(-0.6, -11.4, -20.7, 0.6, -10, -19.5, RED); },
        fish(B) { B.box(-1.2, -2.2, -7, 1.2, 2.2, 1, '#6c8fa8'); B.box(-1, -1.6, -9, 1, 1.6, -7, '#7ea3bd'); B.box(-0.4, -2.8, 1, 0.4, 2.8, 3.6, '#4f7189'); B.box(-1.25, 0.4, -7.8, 1.25, 1.2, -7, BLACK); B.box(-0.9, -2.5, -6, 0.9, -2.1, 0, '#d9e4ea'); },
        club(B) { handle(B, -2, 2, BLACK, 0.6); handle(B, 2, 17, IRON, 0.35); B.box(-0.8, -3, -18.4, 0.8, 0.6, -16.8, STEEL); },
        bat(B) { handle(B, -2.4, 3, WOOD, 0.6); B.box(-0.9, -0.9, 2.2, 0.9, 0.9, 3, WOOD); handle(B, 3, 8, '#b98a52', 0.95); handle(B, 8, 16, '#c79a61', 1.35); },
        mic(B) { handle(B, -2.6, 2.6, BLACK, 0.75); B.box(-1.4, -1.4, -5.4, 1.4, 1.4, -2.6, (n, x, y) => (x + y) % 2 ? '#a9adb5' : '#7c8089'); B.box(-0.9, -0.9, -2.8, 0.9, 0.9, -2.2, GOLD); },
        phone(B) { B.box(-1.4, -0.5, -3.2, 1.4, 0.3, 2.4, n => n === 'top' ? '#7fd0ff' : '#1d1f26', { flat: true }); B.box(-0.9, -0.62, -2.8, -0.2, -0.5, -2.1, STEEL); },
        baton(B) { B.box(-0.6, -0.6, -0.6, 0.6, 0.6, 2, DARK); handle(B, 0, 9, WHITE, 0.25); },
        can(B) { B.box(-2.6, -6, -6, 2.6, -1, 1, '#4c8a6b'); B.box(-0.6, -1, -4.6, 0.6, 0.6, -3.6, '#3a6d54'); B.box(-0.6, -1, -0.6, 0.6, 0.6, 0.6, '#3a6d54'); B.box(-0.6, 0, -4.6, 0.6, 0.8, 0.6, '#3a6d54'); B.box(-0.7, -4, -10, 0.7, -2.7, -6, '#4c8a6b'); B.box(-1.4, -4.2, -11, 1.4, -1.6, -10, '#7fb79b'); },
        apple(B) { B.box(-1.7, -1.7, -3.2, 1.7, 1.7, 0.2, '#c8252b'); B.box(-0.3, -0.3, -4.2, 0.3, 0.3, -3.2, DARK); B.box(0.3, -0.3, -4, 1.4, 0.3, -3.4, '#5aa33a'); },
        bottle(B) { B.box(-1.4, -1.4, -3, 1.4, 1.4, 2.6, '#5ec2e8'); B.box(-0.8, -0.8, -5, 0.8, 0.8, -3, '#c9eefb'); B.box(-0.95, -0.95, -5.8, 0.95, 0.95, -5, RED); },
        fork(B) { handle(B, -2, 3, IRON, 0.3); B.box(-0.8, -0.2, -4, 0.8, 0.2, -3, IRON); for (const x of [-0.8, -0.15, 0.5]) B.box(x, -0.2, -5.6, x + 0.3, 0.2, -4, IRON); },
        toothbrush(B) { handle(B, -2.5, 4, '#39a0e0', 0.35); B.box(-0.4, 0.3, -4, 0.4, 1.1, -2, WHITE); },
        comb(B) { B.box(-0.35, -0.6, -4.6, 0.35, 0.4, 2, BLACK); for (let z = -4.4; z < 0; z += 0.9) B.box(-0.3, 0.4, z, 0.3, 1.6, z + 0.45, BLACK); },
        chalk(B) { handle(B, -0.6, 1.8, WHITE, 0.35); },
        pen(B) { handle(B, -2, 1.4, '#2c5fc4', 0.3); handle(B, 1.4, 2, GOLD, 0.2); },
        camera(B) { B.box(-2, -0.6, -4, 2, 3.4, 3, BLACK); B.box(-1.2, 0.2, -6.4, 1.2, 2.6, -4, STEEL); B.box(-0.8, 0.6, -6.6, 0.8, 2.2, -6.4, '#7fd0ff'); B.box(-0.6, 3.4, -2.4, 0.6, 4.6, 1, '#33363f'); B.box(1.2, 2.4, -4.1, 1.7, 2.9, -3.9, RED); },
        swatter(B) { handle(B, -2, 9, WHITE, 0.3); B.box(-2.4, -0.25, -14, 2.4, 0.25, -9, (n, x, y) => (x + y) % 2 ? '#e3573f' : '#b53f2c'); },
        stick(B) { handle(B, -2.4, 9, '#d8b17a', 0.35); B.box(-0.55, -0.55, -10, 0.55, 0.55, -9, '#eccf9f'); },
        snowball(B) { B.box(-1.4, -1.4, -2, 1.4, 1.4, 0.8, '#f5fbff'); },
        baseball(B) { B.box(-1.1, -1.1, -1.6, 1.1, 1.1, 0.6, (n, x) => x === 1 ? '#d5433c' : WHITE); },
        basketball(B) { B.box(-2.8, -4, -3.4, 2.8, 1.6, 2.2, (n, x, y, w, h) => x === (w >> 1) || y === (h >> 1) ? '#3b2418' : '#dc7430'); },
        frisbee(B) { B.box(-3, -0.4, -5, 3, 0.4, 1, (n, x, y, w, h) => (x === 0 || x === w - 1) && (y === 0 || y === h - 1) ? null : n === 'top' && x > 1 && x < w - 2 && y > 1 && y < h - 2 ? WHITE : '#2f9ae0'); },
        bow(B) { B.box(-0.6, -0.7, -3, 0.6, 0.7, 3, DARK); for (const s of [-1, 1]) { B.box(-0.5, -0.2, s > 0 ? 3 : -7, 0.5, 1, s > 0 ? 7 : -3, WOOD); B.box(-0.5, 1, s > 0 ? 7 : -10.4, 0.5, 2.6, s > 0 ? 10.4 : -7, WOOD); } B.box(-0.12, 2.5, -10, 0.12, 2.75, 10, WHITE); },
        oar(B, i) { const s = i.left ? -1 : 1; B.box(s > 0 ? -4 : -14, -0.6, -0.6, s > 0 ? 14 : 4, 0.6, 0.6, WOOD, { rz: s * -22, at: [0, 0, 0] }); B.box(s > 0 ? 14 : -20, -0.4, -1.8, s > 0 ? 20 : -14, 0.4, 1.8, '#a87a45', { rz: s * -22, at: [0, 0, 0] }); },

        barbell(B) { B.box(-16, -0.5, -0.5, 16, 0.5, 0.5, STEEL); for (const s of [-1, 1]) { B.box(s > 0 ? 12 : -13.6, -4.4, -4.4, s > 0 ? 13.6 : -12, 4.4, 4.4, BLACK); B.box(s > 0 ? 13.6 : -14.8, -3, -3, s > 0 ? 14.8 : -13.6, 3, 3, RED); } },
        crate(B) { B.box(-5, -4.6, -5, 5, 5, 5, (n, x, y, w) => n === 'top' && x >= (w >> 1) - 1 && x <= (w >> 1) ? '#d9c08c' : (n === 'front' || n === 'back') && y < 3 && x >= (w >> 1) - 1 && x <= (w >> 1) ? '#d9c08c' : '#b98d56'); },
        wheel(B) { for (const s of [-1, 1]) { B.box(-3, s * 4 - 0.6, -0.6, 3, s * 4 + 0.6, 0.6, BLACK); B.box(s * 4 - 0.6, -3, -0.6, s * 4 + 0.6, 3, 0.6, BLACK); for (const t of [-1, 1]) B.box(s * 3.3 - 0.7, t * 3.3 - 0.7, -0.6, s * 3.3 + 0.7, t * 3.3 + 0.7, 0.6, BLACK); } B.box(-3.6, -0.5, -0.4, 3.6, 0.5, 0.4, STEEL); B.box(-1.1, -1.1, -0.7, 1.1, 1.1, 0.7, RED); },
        pole(B) { B.box(-26, -0.5, -0.5, 26, 0.5, 0.5, '#d9c9a4'); for (const x of [-26, 23]) B.box(x, -0.7, -0.7, x + 3, 0.7, 0.7, RED); },
        guitar(B) {
            B.box(-6, -4, -1.2, 4, 3.6, 1.2, '#c4571f'); B.box(-8.4, -3, -1.15, -6, 2.6, 1.15, '#a8461a'); B.box(4, -3.2, -1.15, 5.4, 2.8, 1.15, '#a8461a');
            B.box(-3.4, -1.6, -1.35, -0.2, 1.4, -1.2, BLACK); B.box(-19, -0.9, -1, -8.4, 0.7, 0.4, DARK); B.box(-22.6, -1.5, -0.9, -19, 1.3, 0.3, BLACK); B.box(-20, -0.4, -1.5, 3, 0.2, -1.35, WHITE);
        },
        violin(B) { B.box(-2.4, -0.9, -9, 2.4, 0.9, -5.6, '#a5521f'); B.box(-1.7, -0.85, -5.8, 1.7, 0.85, -4.4, '#8f4519'); B.box(-2.1, -0.9, -4.6, 2.1, 0.9, -1.8, '#a5521f'); B.box(-0.5, 0.2, -4, 0.5, 1.1, 4, BLACK); B.box(-0.8, -0.2, 4, 0.8, 1, 6, DARK); },
        ropeUp(B) { B.box(-0.6, -14, -0.6, 0.6, 46, 0.6, (n, x, y) => y % 3 ? '#c9a66b' : '#a07f4a'); B.box(-1, -15.4, -1, 1, -14, 1, '#a07f4a'); },
        ropeOut(B) { B.box(-0.6, -0.6, -46, 0.6, 0.6, 9, (n, x, y) => (x + y) % 3 ? '#c9a66b' : '#a07f4a'); B.box(-1.1, -1.1, -23, 1.1, 1.1, -21, RED); },

        kit(B, i) {
            const g = -i.h;
            B.box(-5.5, g + 1, -11, 5.5, g + 11, -4, (n, x, y, w, h) => n === 'front' || n === 'back' ? (x < 1 || y < 1 || x > w - 2 || y > h - 2 ? '#c02b2b' : WHITE) : '#c02b2b');
            const drum = (x, y, z, r, t) => { B.box(x - r, y - t, z - r, x + r, y, z + r, n => n === 'top' ? '#f4f1e8' : '#c02b2b'); B.box(x - r - 0.2, y - 0.7, z - r - 0.2, x + r + 0.2, y - 0.1, z + r + 0.2, STEEL, { skip: ['top', 'bottom'] }); };
            drum(-4, -2, -3.4, 3, 3); drum(4, -2, -3.4, 3, 3); drum(-10, -4, 0, 3.4, 3.4); drum(10.4, -5, 1, 4, 7);
            for (const x of [-13, 13]) { B.box(x - 0.3, g, -6.3, x + 0.3, 3.4, -5.7, STEEL); B.box(x - 4, 3.4, -10, x + 4, 3.9, -2, GOLD); B.box(x - 0.6, 3.9, -6.6, x + 0.6, 4.5, -5.4, STEEL); }
            for (const [x, z] of [[-10, 0], [10.4, 1]]) B.box(x - 0.4, g, z - 0.4, x + 0.4, -6, z + 0.4, STEEL);
        },
        piano(B, i) {
            const g = -i.h; B.box(-14, -3, -4, 14, -1.4, 3, KEY); B.box(-15, -5, -5, 15, -3, 3.4, BLACK); B.box(-15, g, -10, 15, 10, -4, BLACK); B.box(-15.6, 10, -10.6, 15.6, 11, -3.4, '#33363f');
            for (const x of [-15, 13.4]) B.box(x, g, 1.6, x + 1.6, -5, 3.2, BLACK); B.box(-4, 2, -4, 4, 7, -3.4, '#f7f3e6');
        },
        chair(B, i) { const g = -i.h; B.box(-5, -3.4, -5, 5, -2.1, 5, WOOD); for (const x of [-5, 3.8]) { for (const z of [-5, 3.8]) B.box(x, g, z, x + 1.2, -3.4, z + 1.2, DARK); B.box(x, -2.1, 3.8, x + 1.2, 12, 5, DARK); } B.box(-3.8, 4, 4, 3.8, 6, 4.8, WOOD); B.box(-3.8, 8.6, 4, 3.8, 11, 4.8, WOOD); },
        stool(B, i) { const g = -i.h; B.box(-4, -3.6, -4, 4, -2.1, 4, '#2f3138'); for (const x of [-3.4, 2.4]) for (const z of [-3.4, 2.4]) B.box(x, g, z, x + 1, -3.6, z + 1, STEEL); },
        desk(B, i) { const g = -i.h; B.box(-12, -3.2, -9, 12, -2, 3, WOOD); for (const x of [-11.4, 10.2]) for (const z of [-8.4, 1.2]) B.box(x, g, z, x + 1.2, -3.2, z + 1.2, DARK); },
        paper(B) { B.box(-3, -2, -4, 4, -1.8, 2, (n, x, y) => n === 'top' && y % 2 && x > 0 ? '#b9c3d6' : '#f7f7f2'); },
        laptop(B) { B.box(-5, -2, -3, 5, -1.3, 3, (n, x, y, w, h) => n === 'top' && x > 0 && x < w - 1 && y > 0 && y < h - 2 ? '#33363f' : STEEL); B.box(-5, -1.4, -3.4, 5, 5.4, -2.8, (n, x, y, w, h) => n === 'back' && x > 0 && x < w - 1 && y > 0 && y < h - 1 ? (y % 2 ? '#1b2a44' : x % 3 ? '#5fd3a4' : '#1b2a44') : STEEL, { rx: 12, at: [0, -1.4, -3] }); },
        plate(B) { B.box(-3.4, -2, -4.4, 3.4, -1.5, 2.4, WHITE); B.box(-2, -1.5, -3, 1.6, -0.2, 0.6, '#8a4a26'); B.box(0.6, -1.5, -0.4, 2.6, -0.6, 1.6, '#6fb243'); B.box(6, -2, -5, 8.4, 2, -2.6, '#bfe6f5'); },
        kart(B, i) {
            const g = -i.h; B.box(-6, g + 2, -20, 6, -2.2, 7, '#c22c2c'); B.box(-4.4, -2.3, -19, 4.4, -0.6, -12, '#d84040'); B.box(-1, -0.7, -19, 1, -0.4, -12, WHITE); B.box(-6, -2.2, 5, 6, 7, 7, '#2a2c33'); B.box(-7, 5, 7, 7, 6, 9.4, '#c22c2c');
            for (const x of [-8.6, 6]) for (const z of [-17, 1]) { B.box(x, g, z, x + 2.6, g + 5.6, z + 5.6, BLACK); B.box(x - 0.1, g + 1.8, z + 1.8, x + 2.7, g + 3.8, z + 3.8, IRON); }
            for (const x of [-4, 2]) B.box(x, -2, -20.4, x + 2, -0.8, -19.9, '#fff2a8');
        },
        boat(B, i) { const g = -i.h; B.box(-7, g, -15, 7, g + 1.4, 12, '#6e4a28'); for (const x of [-8, 6.6]) B.box(x, g + 0.8, -15, x + 1.4, g + 7, 12, WOOD); B.box(-6.6, g + 0.8, -16.4, 6.6, g + 7, -15, WOOD); B.box(-6.6, g + 0.8, 12, 6.6, g + 7, 13.4, WOOD); },
        ladder(B, i) { for (const x of [-5.4, 4.2]) B.box(x, -i.h, -1.6, x + 1.2, 40 - i.h, 0, WOOD); for (let y = 3; y < 40; y += 5) B.box(-4.2, y - i.h, -1.4, 4.2, y + 1.1 - i.h, -0.3, '#a87a45'); },
        wall(B, i) { B.box(-11, -i.h, -8, 11, 42 - i.h, -1, (n, x, y) => y % 5 === 0 || (x + (y / 5 | 0) * 4) % 8 === 0 ? '#5f6164' : STONE); },
        door(B, i) { const g = -i.h; B.box(-8, g, -2.4, 8, g + 32, 0, (n, x, y, w, h) => x < 2 || x > w - 3 || y < 2 || y > h - 3 || y === 15 || y === 16 ? DARK : WOOD); B.box(4.6, g + 14, 0, 6, g + 15.4, 1, GOLD); for (const x of [-10, 8]) B.box(x, g, -3, x + 2, g + 34, 0.4, '#5c5f66'); B.box(-8, g + 32, -3, 8, g + 34, 0.4, '#5c5f66'); },
        tree(B, i) { B.box(-4, -i.h, -8, 4, 34 - i.h, 0, (n, x, y) => n === 'top' ? '#b8935a' : (x * 3 + y) % 5 === 0 ? '#4b3821' : '#6b5232'); B.box(-13, 30 - i.h, -17, 13, 42 - i.h, 9, (n, x, y) => (x * 5 + y * 3) % 4 ? '#3f7a34' : '#2f6128'); },
        stump(B, i) { const g = -i.h; B.box(-5, g, -8, 5, g + 5, 2, n => n === 'top' ? '#b8935a' : '#6b5232'); for (const x of [-2.4, 0.2]) B.box(x, g + 5, -5, x + 2.2, g + 11, -1, n => n === 'left' || n === 'right' ? '#d2ad72' : '#6b5232'); },
        ore(B, i) { const g = -i.h; const o = (n, x, y) => [[3, 3], [4, 3], [4, 4], [10, 5], [11, 5], [10, 6], [6, 10], [7, 10], [7, 11], [12, 12], [2, 13]].some(p => p[0] === x && p[1] === y % 16) ? '#5fe0e0' : (x * 7 + y * 5) % 6 ? STONE : '#6b6d70'; B.box(-8, g, -17, 8, g + 16, -1, o); B.box(-8, g + 16, -17, 8, g + 32, -1, o); },
        dirt(B, i) { const g = -i.h; B.box(-5, g, -7, 5, g + 2.4, 3, '#7a5534'); B.box(-3, g + 2.4, -5, 3, g + 4.4, 1, '#8a623d'); },
        soil(B, i) { const g = -i.h; B.box(-12, g, -11, 12, g + 0.8, 3, (n, x, y) => n === 'top' && y % 4 < 2 ? '#4d3320' : '#664529'); },
        wheat(B, i) { const g = -i.h; MAKE.soil(B, i); for (let x = -10; x < 11; x += 4) for (const z of [-9, -4]) { B.box(x, g + 0.8, z, x + 0.7, g + 8, z + 0.7, '#b9a23e'); B.box(x - 0.4, g + 8, z - 0.4, x + 1.1, g + 11.4, z + 1.1, '#e0c653'); } },
        sprouts(B, i) { const g = -i.h; MAKE.soil(B, i); for (let x = -10; x < 11; x += 4) for (const z of [-9, -4]) { B.box(x, g + 0.8, z, x + 0.6, g + 3, z + 0.6, '#5aa33a'); B.box(x - 0.8, g + 3, z, x + 1.4, g + 3.6, z + 0.6, '#7cc751'); } },
        anvil(B, i) { const g = -i.h; B.box(-4, g, -6, 4, g + 2.4, 2, '#3c3f46'); B.box(-2, g + 2.4, -4, 2, -5, 0, '#4a4d55'); B.box(-3.6, -5, -8, 3.6, -1.6, 4, '#555963'); B.box(-0.8, -1.6, -6, 0.8, -0.8, 1, '#ff8a3a'); },
        machine(B, i) { const g = -i.h; B.box(-6, g, -13, 6, g + 12, -1, (n, x, y, w) => n === 'back' ? (y > 2 && y < 7 && x > 2 && x < 9 ? ((x + y) % 2 ? '#5b6069' : '#33363f') : STEEL) : '#767d88'); B.box(3, g + 9, -1, 4.4, g + 10.4, -0.4, RED); B.box(1, g + 9, -1, 2.4, g + 10.4, -0.4, '#5fd36a'); },
        board(B, i) { const g = -i.h; B.box(-16, g + 13, -1.6, 14, g + 33, -0.4, (n, x, y, w, h) => (n !== 'back' && n !== 'front') || x < 1 || y < 1 || x > w - 2 || y > h - 2 ? WOOD : '#2e5a43', { flat: true }); for (const z of [-1.75, -0.4]) { B.box(-10, g + 27, z, -2, g + 27.7, z + 0.15, WHITE); B.box(-10, g + 24, z, 2, g + 24.7, z + 0.15, WHITE); } for (const x of [-14, 11]) B.box(x, g, -2.6, x + 1.4, g + 33, -1.6, DARK); },
        stand(B, i) { const g = -i.h; B.box(-0.4, g, -14, 0.4, g + 17, -13.2, BLACK); B.box(-3, g, -16, 3, g + 0.8, -11, BLACK); B.box(-5, g + 17, -14, 5, g + 24, -13.4, (n, x, y) => n === 'back' && y % 2 && x > 0 && x < 9 ? '#6b7080' : '#f7f3e6', { rx: -20, at: [0, 17 - i.h, -13.7] }); },
        mat(B, i) { B.box(-7, -i.h, -16, 7, 0.6 - i.h, 16, (n, x, y, w, h) => n === 'top' && (x < 1 || x > w - 2 || y < 1 || y > h - 2) ? '#2b7a76' : '#3aa39d'); },
        rug(B, i) { B.box(-9, -i.h, -13, 9, 0.7 - i.h, 13, (n, x, y, w, h) => n !== 'top' ? '#7c2330' : x < 2 || x > w - 3 || y < 2 || y > h - 3 ? GOLD : (x + y) % 6 ? '#9c2d3c' : '#d9b45a'); },
        pillow(B, i) { B.box(-6, -i.h, -4, 6, 2 - i.h, 4, '#eef1f7'); },
        squares(B, i) { const y = -i.h, L = (a, b, c, d) => B.box(a, y, b, c, y + 0.25, d, WHITE); for (const z of [0, -9, -18, -27]) { L(-5, z - 0.4, 5, z + 0.4); } for (const x of [-5, 4.2]) L(x, -27, x + 0.8, 0); },
        wire(B, i) { B.box(-0.7, -i.h - 1, -48, 0.7, -i.h, 48, (n, x, y) => (x + y) % 3 ? '#c9a66b' : '#a07f4a'); },
        tee(B, i) { const g = -i.h; B.box(-0.3, g, -0.3, 0.3, g + 1.4, 0.3, RED); B.box(-0.9, g + 1.4, -0.9, 0.9, g + 3.2, 0.9, WHITE); },
        peel(B, i) { const g = -i.h; B.box(-1.2, g, -1.2, 1.2, g + 1.6, 1.2, '#f0d23c'); for (const [a, b, c, d] of [[1.2, -0.7, 4.2, 0.7], [-4.2, -0.7, -1.2, 0.7], [-0.7, 1.2, 0.7, 4.2], [-0.7, -4.2, 0.7, -1.2]]) B.box(a, g, b, c, g + 0.6, d, '#e3c02e'); },
        target(B, i) { const g = -i.h; B.box(-7, g + 12, -40, 7, g + 26, -38, (n, x, y, w, h) => { const r = Math.max(Math.abs(x - (w - 1) / 2), Math.abs(y - (h - 1) / 2)); return n !== 'back' ? '#c9a66b' : r < 1.6 ? GOLD : r < 3.6 ? RED : r < 5.4 ? '#3f7fd0' : WHITE; }); for (const x of [-6, 4.6]) B.box(x, g, -40.6, x + 1.4, g + 14, -39, DARK); }
    };

    const SMALL = { mic: [1.35, 1.6], phone: [1.35, 3], toothbrush: [1.6, 2.6], comb: [1.6, 2.6], chalk: [1.9, 2.8], pen: [1.6, 2.6], bottle: [1.2, 1.8], fork: [1.4, 2.4], baton: [1.2, 1.6] };
    const BEHIND = ['wall', 'ladder', 'door', 'tree', 'ore', 'piano', 'machine', 'board@far'];

    const USE = {
        'guitar-playing': ['guitar@strum', ['note', 'r', 0.35]], drumming: ['stick@r', 'stick@l', 'kit@desk', 'stool@seat', ['note', 'r', 0.3]], singing: ['mic@r', ['note', 'head', 0.4]],
        'idle-talkingphone': ['phone@r'], 'texting-walk': ['phone@r'], consume: ['apple@r', ['crumb', 'head', 0.35]], 'idle-torch': ['torch@r', ['flame', 'tip', 0.25]],
        'sitting-idle': ['chair@seat'], 'sitting-talking': ['chair@seat'], 'sitting-writing': ['chair@seat', 'desk@desk', 'paper@desk', 'pen@r'], 'fixing-kneeling': ['machine@far', 'wrench@r', ['crit', 'r', 0.5]],
        'rope-hang': ['ropeUp@grab'], 'rope-swing': ['ropeUp@grab'], 'rope-pull': ['ropeOut@grab'], 'swim-idle': [['splash', 'chest', 0.12]], 'swim-fwd': [['splash', 'r', 0.12], ['splash', 'l', 0.12]], 'swim-2': [['splash', 'r', 0.1], ['splash', 'l', 0.1]],
        sleeping: ['pillow@head'], 'sit-ground-crying': [['tear', 'head', 0.12]], cry: [['tear', 'head', 0.12]], sad: [['tear', 'head', 0.4]], meditate: ['mat@feet', ['magic', 'aura', 0.25]], 'ev-levitate-idle': [['magic', 'feet', 0.08], ['enchant', 'aura', 0.15]],
        dizzy: [['crit', 'head', 0.2]], shiver: [['snow', 'aura', 0.15]], angry: [['angry', 'head', 0.7]], upset: [['angry', 'head', 1.1]], 'very-happy': [['heart', 'head', 0.5]], laugh: [['happy', 'head', 0.4]], victory: [['spark', 'aura', 0.1]], 'cheer-two-arms': [['spark', 'aura', 0.15]],
        pushup: ['mat@feet'], burpee: ['mat@feet'], 'yoga-1': ['mat@feet'], 'ev-land-three-point': [['cloud', 'feet', 'hit', 26]], 'power-up': [['flame', 'aura', 0.04], ['crit', 'aura', 0.1]], 'ev-power-burst': [['flame', 'aura', 0.05], ['boom', 'chest', 'hit', 2]], 'ev-flying-forward-super': [['cloud', 'feet', 0.08]],
        'staff-spin': ['staff@r'], 'staff-combo': ['staff@r'], 'throw-ball': ['snowball@r', 'throw'], overhandthrow: ['baseball@r', 'throw'], pitch: ['baseball@r', 'throw'], 'spear-throw': ['spear@r', 'throw'], frisbee: ['frisbee@r', 'throw'], basketball: ['basketball@r', 'throw'], dribble: ['basketball@r'],
        'golf-drive': ['club@r', 'tee@low', ['dust', 'low', 'hit', 8]], batting: ['bat@r'], 'fishing-cast': ['rod@r'], 'fishing-reel': ['rod@r'], 'fishing-catch': ['fish@r', ['splash', 'r', 0.15]], 'shovel-dig': ['shovel@r', 'dirt@far', ['dust', 'far', 0.25]], hammering: ['hammer@r', 'anvil@low', ['crit', 'low', 0.3]],
        driving: ['wheel@two', 'kart@seat', ['smoke', 'back', 0.12]], 'chop-tree': ['axe@r', 'tree@far', ['crit', 'far', 0.4]], 'chop-wood': ['axe@r', 'stump@far', ['crit', 'far', 0.5]], mining: ['pickaxe@r', 'ore@far', ['crit', 'far', 0.35], ['dust', 'far', 0.4]],
        'climb-ladder': ['ladder@far'], 'climb-wall': ['wall@far'], 'farm-harvest': ['wheat@feet', ['happy', 'low', 0.4]], 'farm-plantseed': ['sprouts@feet', ['happy', 'low', 0.5]], 'farm-watering': ['can@r', 'sprouts@feet', ['splash', 'tip', 0.05]],
        'kick-breach': ['door@far', ['dust', 'far', 'hit', 20]], 'open-door': ['door@far'], knock: ['door@far'], 'attack-ground-pound': [['cloud', 'feet', 'hit', 30], ['boom', 'feet', 'hit', 2]], 'sword-regular-combo': ['sword@r', ['crit', 'tip', 0.15]], 'ev-dual-wield-combo': ['sword@r', 'sword@l', ['crit', 'tip', 0.12]],
        'two-handed-overhead-slam': ['sledge@r', ['cloud', 'feet', 'hit', 24]], 'spell-simple-shoot': [['magic', 'r', 0.05], ['witch', 'r', 0.08]], 'ev-two-hand-blast': [['flame', 'r', 0.05], ['flame', 'l', 0.05], ['magic', 'far', 0.05]], glide: [['cloud', 'feet', 0.2]], push: ['crate@far'], 'jump-attack': ['sword@r', ['cloud', 'feet', 'hit', 12]],
        slide: [['cloud', 'feet', 0.08]], roll: [['cloud', 'feet', 0.15]], 'tightrope-walk': ['pole@two', 'wire@feet'], 'walk-carry': ['crate@two'], 'run-anime': [['cloud', 'feet', 0.1]], sprint: [['cloud', 'feet', 0.15]], 'run-stealth': [['smoke', 'feet', 0.1]], 'zombie-rise': ['dirt@feet', ['dust', 'feet', 0.1]],
        'ev-conductor': ['baton@r', 'stand@feet', ['note', 'far', 0.3]], traffic: ['light@r', 'light@l'], teach: ['baton@r', 'board@back'], 'ev-piano': ['piano@desk', 'stool@seat', ['note', 'desk', 0.3]], 'ev-violin': ['violin@chin', 'baton@r', ['note', 'l', 0.4]], laptop: ['laptop@desk', 'desk@desk'], film: ['camera@r'],
        chalkboard: ['board@far', 'chalk@r', ['dust', 'r', 0.5]], 'brush-teeth': ['toothbrush@r', ['cloud', 'head', 0.4]], 'comb-hair': ['comb@r'], chug: ['bottle@r', ['splash', 'head', 0.3]], dinner: ['fork@r', 'desk@desk', 'plate@desk'], banana: ['peel@feet'], 'ev-rug-pull': ['rug@feet'],
        weights: ['barbell@two', ['tear', 'head', 0.6]], row: ['boat@seat', 'oar@r', 'oar@l', ['splash', 'r', 0.15], ['splash', 'l', 0.15]], archery: ['bow@l', 'target@feet'], hopscotch: ['squares@feet'], 'ev-ghost': [['smoke', 'aura', 0.1]], 'ev-dragon': [['flame', 'breath', 0.03]], elephant: [['splash', 'breath', 0.06]],
        'ev-wizard': ['wizard@r', ['witch', 'tip', 0.06], ['enchant', 'aura', 0.15]], 'ev-fly': ['swatter@r'], devil: [['flame', 'aura', 0.12]], 'ev-breakdance': [['note', 'aura', 0.5]], 'ev-party-animal': [['spark', 'aura', 0.12], ['note', 'aura', 0.4]]
    };
    Y.propData = { make: MAKE, use: USE, small: SMALL, behind: BEHIND };
})();
