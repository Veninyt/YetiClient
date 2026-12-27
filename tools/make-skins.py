# YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
# Copyright (c) 2026 Venin. All rights reserved.
#
# You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
# sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.

# Puts the skins in src/data/skins into src/data/skins.js. Run it after adding or changing one.
import base64
import os
from PIL import Image

HERE = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'data')
LIST = [('crimson', 'Crimson'), ('spider', 'Spider Zip'), ('rugby', 'Rugby Stripes'), ('bunny', 'Bunny Knit'), ('purplestar', 'Purple Star'),
        ('ginger', 'Ginger Cardigan'), ('skull', 'Skull Tee'), ('bones', 'Bones Zip'), ('techfleece', 'Tech Fleece'), ('starbelt', 'Star Belt'),
        ('greenstripes', 'Green Stripes'), ('whitehair', 'White Hair'), ('greenjacket', 'Green Jacket'), ('camo', 'Camo Pants'), ('graphictee', 'Graphic Tee')]

rows = []
for name, label in LIST:
    file = os.path.join(HERE, 'skins', name + '.png')
    im = Image.open(file).convert('RGBA')
    if im.size != (64, 64):
        raise SystemExit(f'{name} is {im.width}x{im.height}, it has to be 64x64')
    slim = not im.crop((54, 20, 56, 32)).getchannel('A').getbbox()   # nothing there means thin arms
    rows.append("        { id: '%s', name: '%s',%s png: '%s' }" % (name, label, ' slim: true,' if slim else '', base64.b64encode(open(file, 'rb').read()).decode()))
with open(os.path.join(HERE, 'skins.js'), 'w', newline='\n') as f:
    f.write("""// The skins in the Cosmetics page. tools/make-skins.py writes this file, the pictures are in src/data/skins.
// Crimson is by discra, the others are by kokumei: https://www.planetminecraft.com/member/kokumei/
(function () {
    'use strict';
    const Y = window.__YETI__;
    if (!Y || Y.skinList) return;
    Y.skinList = [
%s
    ];
    for (const s of Y.skinList) s.png = 'data:image/png;base64,' + s.png;
})();
""" % ',\n'.join(rows))
