/*
 * YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
 * Copyright (c) 2026 Venin. All rights reserved.
 *
 * You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
 * sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.
 */
// node tools/make-effects.js <folder with the mcl_potions_effect_*.png files, named swiftness.png and so on>
// The icons are VoxeLibre's (github.com/VoxeLibre/VoxeLibre), based on Pixel Perfection by XSSheep, CC BY-SA 4.0.
const fs = require('fs'), path = require('path');
// Miniblox's effect number -> icon
const IDS = { 1: 'swiftness', 2: 'slowness', 3: 'haste', 4: 'fatigue', 5: 'strength', 8: 'leaping', 9: 'nausea', 10: 'regeneration', 11: 'resistance', 12: 'fire_resistance', 13: 'water_breathing', 14: 'invisibility', 15: 'blindness', 16: 'night_vision', 17: 'food_poisoning', 18: 'weakness', 19: 'poison', 20: 'withering', 21: 'health_boost', 22: 'absorption', 23: 'saturation', 24: 'glowing', 25: 'levitation', 26: 'luck', 27: 'bad_luck', 28: 'slow_falling' };
const out = Object.entries(IDS).map(([id, f]) => `    ${id}: '${fs.readFileSync(path.join(process.argv[2], f + '.png')).toString('base64')}'`);
fs.writeFileSync(path.join(__dirname, '..', 'src', 'data', 'effects.js'), `// Made by tools/make-effects.js. Icons from VoxeLibre and Pixel Perfection, CC BY-SA 4.0.
window.__YETI__ && (window.__YETI__.effectIcons = {
${out.join(',\n')}
});
`);
