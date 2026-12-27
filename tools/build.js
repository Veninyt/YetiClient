/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// node tools/build.js
// Puts the client and the single-mod extensions in dist/, and the client as a userscript for Safari and Firefox.
// All it does is put the files from src behind each other. Nothing gets shortened or scrambled.
'use strict';
const fs = require('fs'), path = require('path'), zlib = require('zlib'), crypto = require('crypto');
const ROOT = path.join(__dirname, '..'), SRC = path.join(ROOT, 'src'), DIST = path.join(ROOT, 'dist');
const read = f => fs.readFileSync(path.join(SRC, f), 'utf8');
const OWNER = 'Copyright (c) 2026 Venin. All rights reserved.', HOME = 'https://github.com/Veninyt/YetiClient';

// icons
// the same pixel art the menu uses, read straight out of core.js
const core = read('core.js');
const VERSION = core.match(/const VERSION = '([^']+)'/)[1];
const ART = (() => {
    const m = core.match(/const ART = \{([\s\S]*?)\n {4}\};/);
    if (!m) throw new Error('ART not found in core.js');
    return Function('return {' + m[1] + '}')();
})();
function crc32(buf) {
    let c, crc = 0xffffffff;
    for (let n = 0; n < buf.length; n++) {
        c = (crc ^ buf[n]) & 0xff;
        for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
        crc = (crc >>> 8) ^ c;
    }
    return (crc ^ 0xffffffff) >>> 0;
}
function png(w, h, rgba) {
    const chunk = (type, data) => {
        const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
        const td = Buffer.concat([Buffer.from(type), data]);
        const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td));
        return Buffer.concat([len, td, crc]);
    };
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
    const raw = Buffer.alloc((w * 4 + 1) * h);
    for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; rgba.copy(raw, y * (w * 4 + 1) + 1, y * w * 4, (y + 1) * w * 4); }
    return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('tEXt', Buffer.from('Copyright\0' + OWNER, 'latin1')), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const hex = c => [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16)];
// a Miniblox-style tile: dark glass, light 3px-ish frame, the pixel glyph in the middle
function icon(size, art, color) {
    const buf = Buffer.alloc(size * size * 4);
    const put = (x, y, [r, g, b], a) => {
        if (x < 0 || y < 0 || x >= size || y >= size) return;
        const i = (y * size + x) * 4, sa = a / 255, da = buf[i + 3] / 255, oa = sa + da * (1 - sa);
        if (oa <= 0) return;
        buf[i] = Math.round((r * sa + buf[i] * da * (1 - sa)) / oa);
        buf[i + 1] = Math.round((g * sa + buf[i + 1] * da * (1 - sa)) / oa);
        buf[i + 2] = Math.round((b * sa + buf[i + 2] * da * (1 - sa)) / oa);
        buf[i + 3] = Math.round(oa * 255);
    };
    const bw = Math.max(1, Math.round(size * 0.07));
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const edge = x < bw || y < bw || x >= size - bw || y >= size - bw;
        put(x, y, edge ? [196, 200, 214] : [22, 24, 38], edge ? 235 : 240);
    }
    const rows = ART[art], gw = Math.max(...rows.map(r => r.length)), gh = rows.length;
    const px = Math.max(1, Math.floor((size * 0.66) / Math.max(gw, gh)));
    const ox = Math.floor((size - gw * px) / 2), oy = Math.floor((size - gh * px) / 2);
    const col = hex(color);
    rows.forEach((row, y) => {
        for (let x = 0; x < row.length; x++) {
            const c = row[x]; if (c !== '#' && c !== '+') continue;
            for (let yy = 0; yy < px; yy++) for (let xx = 0; xx < px; xx++) put(ox + x * px + xx, oy + y * px + yy, col, c === '#' ? 255 : 110);
        }
    });
    return png(size, size, buf);
}

// bundles
const MATCHES = ['https://miniblox.io/*', 'https://*.miniblox.io/*'];
const BUILDS = [
    { dir: 'YetiClient', id: 'client', name: 'YetiClient', art: 'yeti', color: '#e8f6ff',
        ext: true,
        desc: 'A Miniblox client with replays, voice chat, a world map, HUD mods, cosmetics, emotes and more FPS.',
        mods: ['perf.js', 'perf-world.js', 'perf-lag.js', 'sync.js', 'ping.js', 'fire.js', 'data/effects.js', 'data/effect-art.js', 'screen.js', 'combat.js', 'mainmenu.js', 'figure.js', 'rarity.js', 'data/skins.js', 'skins.js', 'data/capes.js', 'data/hats.js', 'data/event-capes.js', 'online.js', 'names.js', 'cosmetics.js', 'namecolors.js', 'data/emotes.js', 'emotes.js', 'extras.js', 'accounts.js', 'chatlog.js', 'gamemode.js', 'music.js', 'music-online.js', 'lyrics.js', 'lyrics-world.js', 'voice.js', 'automod.js', 'stats.js', 'worldmap.js', 'perf-chunks.js', 'shulker.js', 'replay.js', 'snow.js', 'sky.js', 'badges.js', 'community.js', 'feedback.js', 'kitshare.js', 'owner.js', 'data/packnames.js', 'packs.js', 'packstack.js', 'packzip.js', 'packown.js', 'editor.js', 'streamer.js'] },
    { dir: 'Yeti-Replay', id: 'replay', name: 'Yeti Replay', art: 'film', color: '#ff7a7a',
        desc: 'Record your Miniblox games and turn them into videos.', mods: ['replay.js'] },
    { dir: 'Yeti-WorldMap', id: 'worldmap', name: 'Yeti World Map', art: 'map', color: '#7fd8d0',
        desc: 'A world map with waypoints for Miniblox.', mods: ['worldmap.js'] },
    { dir: 'Yeti-ShulkerTooltip', id: 'shulker', name: 'Yeti Shulker Tooltip', art: 'box', color: '#c98cff',
        desc: 'See what is inside a shulker box or backpack in Miniblox without opening it.', mods: ['shulker.js'] },
    { dir: 'Yeti-VoiceChat', id: 'voice', name: 'Yeti Voice Chat', art: 'mic', color: '#ffaa5a',
        desc: 'Talk to the players near you in Miniblox.', mods: ['voice.js', 'automod.js'] },
    { dir: 'Yeti-CombatHitboxes', id: 'hitboxes', name: 'Yeti Combat Hitboxes', art: 'hit', color: '#ff5a5a',
        desc: 'Hitboxes, crosshair and health bars for Miniblox PvP.', mods: ['combat.js'] },
    { dir: 'Yeti-Statistics', id: 'stats', name: 'Yeti Statistics', art: 'chart', color: '#7fd8d0',
        desc: 'Your kills, deaths and playtime on every Miniblox planet.', mods: ['stats.js'] },
    { dir: 'Yeti-Performance', id: 'perf', name: 'Yeti Performance', art: 'bolt', color: '#6fd08a',
        desc: 'More FPS in Miniblox.', mods: ['perf.js', 'perf-world.js', 'perf-lag.js'] }
];

// the terms and so on, for the pages in the menu
const TEXTS = {};
for (const f of ['TERMS', 'PRIVACY', 'COPYRIGHT', 'CREDITS']) TEXTS[f] = read('legal/' + f + '.txt').replace(/\r/g, '').trim() + '\n';
// what the auto mod in voice chat downloads from GitHub: name, size and checksum. tools/make-auto-mod.js makes these files
const EAR = Object.fromEntries(Object.entries({ listen: 'listen.mjs', ort: 'ort.wasm.min.mjs', glue: 'ort-wasm-simd-threaded.mjs', wasm: 'ort-wasm-simd-threaded.wasm.gz', encoder: 'encoder.onnx.gz', decoder: 'decoder.onnx.gz', words: 'words.txt' })
    .map(([k, f]) => { const b = fs.readFileSync(path.join(ROOT, 'auto-mod', f)); return [k, [f, b.length, crypto.createHash('sha256').update(b).digest('hex')]]; }));
// every extension has these, in front of its own mods and behind them
const FIRST = ['legal.js'], LAST = ['update.js', 'about.js'];

// on top of every finished file
const NOTICE = b => `/*!
 * ${b.name} ${VERSION}
 * ${OWNER}
 * ${HOME}
 *
 * This is the real source code, nothing in it is shortened or scrambled. Being able to read it doesn't make it
 * free to take. Without written permission from Venin you may not
 *   - publish, upload, share or sell it, changed or not
 *   - put any part of it in another client, extension, userscript, website or game
 *   - scramble it, rename things in it or have it rewritten, and pass that on
 *   - take out or change the copyright notices, or say that you made it
 * Stolen copies get reported to the site they are on.
 * The full licence: ${HOME}/blob/main/LICENSE
 *
 * Some art, animations and programs belong to other people and have their own licences, see CREDITS.txt.
 * Do you want to use something? Ask on the Discord: https://discord.gg/WgjUGPK3Gj
 */`;
// a new file without a notice doesn't get in by accident
const own = f => { const s = read(f); if (!/Copyright \(c\) 2026 Venin|belongs to the people named here/.test(s.slice(0, 400))) throw new Error('There is no copyright notice on top of ' + f); return s; };
function bundle(b) {
    const parts = [
        NOTICE(b),
        '(function () {',
        `const YETI_BUNDLE = ${JSON.stringify({ id: b.id, name: b.name })};`,
        core,
        '})();',
        `window.__YETI__ && (window.__YETI__.texts = window.__YETI__.texts || ${JSON.stringify(TEXTS)});`
    ];
    for (const m of [...FIRST, ...b.mods, ...LAST]) parts.push(`\n// src/${m.includes('/') ? m : 'mods/' + m}\n` + own(m.includes('/') ? m : 'mods/' + m).replace('{/* auto mod files */}', () => JSON.stringify(EAR)) + '\n;');
    parts.push(`\n// End of ${b.name} ${VERSION}. ${OWNER}`);
    return parts.join('\n');
}
const KEYS = {
    replay: 'F4 starts and stops a recording, F7 pauses it, F6 saves a clip, Shift+F4 opens your replays',
    worldmap: 'J opens the map, K adds a waypoint',
    shulker: 'Hold Left Shift over a shulker box or backpack',
    voice: 'Hold Caps Lock to talk, or T to whisper. Comma mutes you, period deafens you, I opens the menu',
    hitboxes: 'H turns hitboxes on and off'
};
const CLIENT_KEYS = [KEYS.replay, KEYS.worldmap, KEYS.shulker, KEYS.voice, KEYS.hitboxes, 'Hold Z for freelook (or press it once, there is a switch for that)', 'Your sprint key turns sprinting off and on', 'O opens the emote wheel', 'Hold F3 and press F4 to change your game mode, where you may do that', 'L puts your coordinates in chat, Y says gg'];
const README = b => {
    const keys = b.id === 'client' ? CLIENT_KEYS : KEYS[b.id] ? [KEYS[b.id]] : [];
    return `${b.name} ${VERSION}
${b.desc}

How to install (Chrome, Edge, Brave or Opera)
1. Unzip this somewhere it can stay. The browser loads it from that folder. On a Mac, double click the zip.
2. Go to chrome://extensions and turn on Developer mode in the top right.
3. Press Load unpacked and pick this folder, the one with manifest.json in it. Click it once, then press Select.
4. Reload Miniblox.

Updating: ${b.id === 'client' ? 'open the menu, go to GitHub and press Update. The first time you pick this folder. Or do it by hand: replace' : 'replace'} the files in the folder, press the reload arrow on chrome://extensions, then reload Miniblox.

Right Shift opens the menu. There's also a Yeti button on Miniblox's main menu.
${keys.length ? '\nKeys\n' + keys.map(k => '- ' + k).join('\n') + '\n' : ''}
Every key can be changed in the menu under Keybinds. Press Esc while setting one to leave it empty. /yeti help in chat lists the commands.

${OWNER}
You can read the code and change it for yourself. Don't publish it, sell it or put parts of it in something else. LICENSE.txt has all the rules.
By using this you agree to TERMS.txt. PRIVACY.txt says what is sent and what is not. CREDITS.txt lists the art and animations made by other people.
Not made by, approved by or connected to Miniblox Inc.
`;
};

// Part of YetiClient, (c) 2026 Venin. Copying it needs written permission, see LICENSE.

// Safari and Firefox don't keep an extension from a folder. A userscript stays, and its app also updates it
const RAW = 'https://raw.githubusercontent.com/Veninyt/YetiClient/main/';
const scriptHead = b => `// ==UserScript==
// @name         ${b.name}
// @namespace    https://github.com/Veninyt/YetiClient
// @version      ${VERSION}
// @description  ${b.desc}
// @author       Venin
// @copyright    2026, Venin (https://github.com/Veninyt). All rights reserved.
// @license      YetiClient Source Licence, ${HOME}/blob/main/LICENSE
// @homepageURL  ${HOME}
// @supportURL   https://discord.gg/WgjUGPK3Gj
${MATCHES.map(m => '// @match        ' + m).join('\n')}
// @icon         ${RAW}YetiClient/icons/icon128.png
// @run-at       document-start
// @inject-into  page
// @grant        none
// @noframes
// @downloadURL  ${RAW}YetiClient.user.js
// @updateURL    ${RAW}YetiClient.meta.js
// ==/UserScript==
`;
const userscript = (b, code) => `${scriptHead(b)}if (!window.__YETI__) document.documentElement.dataset.yetiFrom = 'script';
${code}`;
// The effect icons are CC BY-SA, so everybody gets them as normal pictures too, with the licence next to them
function icons(dir) {
    const box = { __YETI__: {} };
    Function('window', read('data/effects.js'))(box);
    fs.mkdirSync(path.join(dir, 'effect-icons'), { recursive: true });
    for (const [id, img] of Object.entries(box.__YETI__.effectIcons)) fs.writeFileSync(path.join(dir, 'effect-icons', id + '.png'), Buffer.from(img, 'base64'));
    fs.writeFileSync(path.join(dir, 'effect-icons', 'LICENCE.txt'), `These icons are from VoxeLibre (https://github.com/VoxeLibre/VoxeLibre), based on the Pixel Perfection texture pack by XSSheep.
They are licensed under Creative Commons Attribution-ShareAlike 4.0: https://creativecommons.org/licenses/by-sa/4.0/
The pictures are unchanged, only their file names are different: the number is the one Miniblox uses for the effect.
You may copy, share and change them, also for money, as long as you name the authors and keep this licence.
`);
}
function build(b) {
    const out = path.join(DIST, b.dir);
    fs.mkdirSync(path.join(out, 'icons'), { recursive: true });
    const code = bundle(b) + '\n';
    fs.writeFileSync(path.join(out, 'yeti.js'), code);
    if (b.id === 'client') {
        fs.writeFileSync(path.join(DIST, 'YetiClient.user.js'), userscript(b, code));
        fs.writeFileSync(path.join(DIST, 'YetiClient.meta.js'), scriptHead(b));   // only the head, to look for a new version without loading all of it
    }
    for (const s of [16, 32, 48, 128]) fs.writeFileSync(path.join(out, 'icons', `icon${s}.png`), icon(s, b.art, b.color));
    const manifest = {
        manifest_version: 3, name: b.name, version: VERSION, description: b.desc + ' (c) 2026 Venin', homepage_url: HOME,
        icons: { 16: 'icons/icon16.png', 32: 'icons/icon32.png', 48: 'icons/icon48.png', 128: 'icons/icon128.png' },
        content_scripts: [{ matches: MATCHES, js: ['yeti.js'], run_at: 'document_start', world: 'MAIN', all_frames: false }]
    };
    if (b.ext) {   // for the updater and the account switcher
        manifest.permissions = ['cookies', 'storage'];
        manifest.host_permissions = ['https://miniblox.io/*'];
        manifest.background = { service_worker: 'worker.js' };
        manifest.content_scripts.push({ matches: MATCHES, js: ['bridge.js'], run_at: 'document_start' });
        for (const f of ['bridge.js', 'worker.js']) fs.writeFileSync(path.join(out, f), own('ext/' + f));
    }
    fs.writeFileSync(path.join(out, 'manifest.json'), JSON.stringify(manifest, null, 2));
    fs.writeFileSync(path.join(out, 'README.txt'), README(b));
    fs.copyFileSync(path.join(ROOT, 'LICENSE'), path.join(out, 'LICENSE.txt'));
    for (const f in TEXTS) fs.writeFileSync(path.join(out, f + '.txt'), TEXTS[f]);
    if (b.mods.includes('data/effects.js')) icons(path.join(out, 'licences'));
    if (b.ext) {   // what the updater downloads
        const files = {};
        const walk = d => { for (const e of fs.readdirSync(path.join(out, d), { withFileTypes: true })) { const p = d + e.name; if (e.isDirectory()) walk(p + '/'); else files[p] = crypto.createHash('sha256').update(fs.readFileSync(path.join(out, p))).digest('hex'); } };
        walk('');
        fs.writeFileSync(path.join(out, 'files.json'), JSON.stringify({ version: VERSION, files }, null, 1));
    }
    const kb = Math.round(fs.statSync(path.join(out, 'yeti.js')).size / 1024);
    console.log(`${b.dir.padEnd(22)} ${String(kb).padStart(4)} KB  (${b.mods.join(', ')})`);
}
fs.rmSync(DIST, { recursive: true, force: true });
for (const b of BUILDS) build(b);
