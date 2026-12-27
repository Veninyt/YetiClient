# YetiClient, a client for Miniblox. https://github.com/Veninyt/YetiClient
# Copyright (c) 2026 Venin. All rights reserved.
#
# You can read this code and change it for yourself. Without written permission from Venin you may not publish it,
# sell it or put any part of it in something else. This notice has to stay where it is. The rules are in LICENSE.

# python tools/make-capes.py <folder with the downloaded art> [sheet.png]
# Cuts free art into capes and writes src/data/capes.js. Where each picture comes from is in SOURCES below.
import base64, glob, io, json, os, sys
from PIL import Image, ImageDraw, ImageEnhance, ImageFile

ImageFile.LOAD_TRUNCATED_IMAGES = True   # some museum downloads miss their last two bytes

SRC = sys.argv[1]
OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'src', 'data', 'capes.js')

SOURCES = [
    'Paintings: public domain, from Wikimedia Commons. Blue Marble: NASA, public domain',
    'Japanese prints, fabrics and more paintings: CC0, Art Institute of Chicago (artic.edu)',
    'Space: NASA image library (images.nasa.gov), public domain; the Cosmic Cliffs by NASA, ESA, CSA and STScI',
    'Scenes: CC0 pixel art by ansimuz, MatiasVME, Shepardskin, zwonky and Screaming Brain Studios (opengameart.org)',
    'Emblems and patterns: Kenney 1-Bit Pack and Pattern Pack Pixel, CC0 (kenney.nl)',
    'Flags: public domain, from flagpedia.net',
]

capes = []


def add(cid, name, group, im, colors=32, photo=False):
    im = im.convert('RGB')
    s = im.width // 10
    assert im.size == (10 * s, 16 * s), (cid, im.size)
    small = im.resize((10, 16), Image.BOX)
    edge = [small.getpixel(p) for p in [(0, y) for y in range(16)] + [(9, y) for y in range(16)]]
    base = tuple(sum(c[i] for c in edge) // len(edge) for i in range(3))
    dark = tuple(int(c * 0.55) for c in base)
    buf = io.BytesIO()
    if photo:
        im.save(buf, 'WEBP', quality=84, method=6)
    else:
        im.quantize(colors, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).save(buf, 'PNG', optimize=True)
    capes.append({'id': cid, 'name': name, 'group': group, 'base': '#%02x%02x%02x' % base, 'dark': '#%02x%02x%02x' % dark,
                  'img': base64.b64encode(buf.getvalue()).decode(), '_im': im})


def p(*a):
    return os.path.join(SRC, *a)


# paintings: file, name, left, top, width of the cut (height follows)
S = 6
for f, name, x, y, w in [
    ('wave', 'The Great Wave', 60, 0, 208), ('starry', 'Starry Night', 20, 0, 246), ('cafe', 'Cafe Terrace', 90, 0, 390),
    ('sunflowers', 'Sunflowers', 60, 6, 385), ('almond', 'Almond Blossom', 130, 0, 246), ('scream', 'The Scream', 70, 0, 385),
    ('pearl', 'Pearl Earring', 85, 20, 350), ('mona', 'Mona Lisa', 60, 60, 390), ('kiss', 'The Kiss', 120, 0, 312),
    ('wanderer', 'Above the Fog', 52, 0, 396), ('fuji', 'Red Fuji', 210, 0, 208), ('rain', 'Rain on the Bridge', 20, 20, 460),
    ('unicorn', 'The Unicorn', 40, 20, 425), ('earth', 'Blue Marble', 94, 0, 312),
]:
    im = Image.open(p('art', f + '.jpg')).convert('RGB')
    h = w * 1.6
    if h > im.height:
        w, h = im.height / 1.6, im.height
    x = min(x, im.width - w); y = min(y, im.height - h)
    im = im.crop((int(x), int(y), int(x + w), int(y + h))).resize((10 * S, 16 * S), Image.LANCZOS)
    add(f, name, 'Paintings', ImageEnhance.Color(im).enhance(1.12), 40)


# file, id, name, middle of the cut (0 to 1 across and down), how much of the picture it takes, turned
def cut(folder, group, rows, colour=1.1):
    for f, cid, name, cx, cy, z, *turn in rows:
        im = Image.open(p(folder, str(f) + '.jpg')).convert('RGB')
        if turn:
            im = im.rotate(90, expand=True)
        w = min(im.width, im.height / 1.6) * z; h = w * 1.6
        x = min(max(0, im.width * cx - w / 2), im.width - w); y = min(max(0, im.height * cy - h / 2), im.height - h)
        im = im.crop((int(x), int(y), int(x + w), int(y + h))).resize((10 * S, 16 * S), Image.LANCZOS)
        add(cid, name, group, ImageEnhance.Color(im).enhance(colour), photo=True)


cut('aic', 'Japanese prints', [
    (26577, 'plum', 'Plum Garden', .5, .5, .9), (18366, 'riverbank', 'Night Ferry', .5, .45, .9), (13192, 'windowcat', 'Cat at the Window', .45, .62, .75),
    (34277, 'ryogoku', 'Ryogoku Bridge', .5, .5, .9), (13188, 'maples', 'Red Maples', .5, .5, .9), (13171, 'snowhill', 'Snowy Hilltop', .5, .55, .88),
    (34096, 'lantern', 'Big Lantern', .5, .45, .9), (26605, 'eagle', 'Eagle in the Snow', .5, .45, .9), (196735, 'surugacho', 'Fuji over Town', .5, .45, .9),
    (13198, 'moonbridge', 'Moon Bridge', .5, .45, .9), (26615, 'drumbridge', 'Drum Bridge', .5, .55, .88), (21720, 'cranes', 'Snowy Cranes', .5, .5, .95),
    (87008, 'summit', 'Fuji in a Storm', .42, .5, .94), (47398, 'koheiji', 'Koheiji the Ghost', .5, .42, .9), (25110, 'mums', 'Chrysanthemum', .55, .5, .9),
    (3652, 'togetsu', 'Mountain Bridge', .4, .5, .92), (19006, 'satta', 'Satta Peak', .35, .5, .92), (24790, 'tama', 'Tama River', .6, .5, .92),
    (24573, 'barrel', 'Barrel Maker', .42, .55, .92), (196867, 'heron', 'Heron Maiden', .5, .5, .88), (53874, 'underwater', 'Underwater Fight', .5, .4, .95),
    (89740, 'moonlit', 'Moonlit Night', .5, .5, .9), (197414, 'smoke', 'Moon and Smoke', .5, .5, .9), (11229, 'samurai', 'Samurai', .5, .5, .95),
    (7610, 'carp', 'Blue Carp', .5, .5, .95), (21504, 'peacock', 'Peacock', .5, .35, .95), (77601, 'umbrella', 'Blossom Rain', .5, .5, .9),
    (25873, 'swallows', 'Swallows', .5, .4, .95), (87064, 'blossombird', 'Bird and Blossom', .5, .6, .95), (23374, 'sunrise', 'Rising Sun', .5, .4, .92),
])
cut('aic', 'Paintings', [
    (28560, 'bedroom', 'The Bedroom', .72, .55, .95), (80607, 'vincent', 'Van Gogh', .5, .4, .95), (27954, 'terrace', 'Montmartre Terrace', .4, .5, .95),
    (16568, 'lilies', 'Water Lilies', .5, .5, .8), (87088, 'lilypond', 'Lily Pond', .5, .4, .9), (16571, 'train', 'Gare Saint-Lazare', .45, .5, .98),
    (14620, 'cliffwalk', 'Cliff Walk', .3, .5, .98), (4783, 'poppies', 'Poppy Field', .6, .5, .98), (81545, 'haystacks', 'Haystacks', .4, .5, .98),
    (16584, 'parliament', 'Foggy Parliament', .55, .5, .95), (61616, 'sunday', 'Sunday in the Park', .6, .5, .98), (80594, 'sita', 'Blue Dream', .5, .5, .95),
    (38666, 'waterfan', 'The Water Fan', .4, .5, .98), (113100, 'northwoods', 'North Woods', .35, .5, .98), (60812, 'tehamana', 'Tehamana', .5, .4, .95),
    (218855, 'saxoleine', 'Saxoleine Poster', .5, .3, .98), (111986, 'zodiac', 'Zodiac', .5, .5, .9), (13598, 'bruant', 'Aristide Bruant', .4, .5, .95),
    (63620, 'ambassadeurs', 'Ambassadeurs', .5, .4, .95), (142537, 'bloom', 'Tree in Bloom', .5, .5, .98), (9021, 'mill', 'Bewitched Mill', .5, .5, .95),
    (8987, 'greencenter', 'Green Center', .5, .5, .95), (8983, 'troika', 'Troika', .5, .5, .95), (129849, 'murnau', 'Houses at Murnau', .45, .5, .95),
    (16907, 'samaritaine', 'La Samaritaine', .5, .22, .98), (15468, 'saintgeorge', 'George and the Dragon', .5, .5, .95), (889, 'barks', 'Before the Storm', .35, .5, .98),
    (110867, 'tightrope', 'Tightrope Walker', .5, .45, .95), (16439, 'morning', 'Morning Harbour', .6, .5, .98), (111559, 'goatboy', 'Boy on a Ram', .5, .45, .95),
])
cut('nasa', 'Space', [
    (2, 'infernos', 'Towering Infernos', .5, .5, .98), (3, 'mystic', 'Mystic Mountain', .5, .5, .98), (4, 'eaglenebula', 'Eagle Nebula', .5, .5, .9),
    (9, 'andromeda2', 'Red Andromeda', .5, .5, .9), (11, 'saturn', 'Saturn', .55, .5, .98),
    (15, 'cliffs', 'Cosmic Cliffs', .5, .5, .98), (25, 'mars', 'Mars', .5, .5, .9), (28, 'jupiter', 'Jupiter', .3, .5, .75), (36, 'sun', 'The Sun', .5, .5, .8),
    (40, 'aurora', 'Aurora', .5, .55, .8), (47, 'milkyway', 'Milky Way', .5, .5, .98), (48, 'bowshock', 'Orion Bow Shock', .5, .5, .98), (54, 'crab', 'Crab Nebula', .5, .5, .9),
    (60, 'launch', 'Rocket Launch', .4, .5, .98), (69, 'flower', 'Cosmic Flower', .5, .5, .8), (70, 'bluering', 'Blue Ring Nebula', .5, .5, .85),
    (72, 'bluering2', 'Twin Rings', .5, .5, .95), (74, 'antarctic', 'Antarctic Night', .5, .5, .98), (79, 'neptune', 'Neptune', .5, .5, .75), (83, 'nightlaunch', 'Launch Pad', .5, .6, .8),
    (94, 'horsehead', 'Horsehead Nebula', .5, .5, .98), (96, 'greenorion', 'Green Horsehead', .5, .5, .98),
])
cut('aic', 'Fabrics', [
    (47947, 'swanhouse', 'Swan House', .5, .5, .8), (47661, 'cray', 'Cray', .5, .5, .8), (52412, 'acanthus', 'Acanthus', .5, .5, .8), (39170, 'snakeshead', 'Snakeshead', .5, .5, .6),
    (39146, 'windrush', 'Windrush', .5, .5, .8), (39149, 'tulip', 'Tulip', .5, .5, .8), (56658, 'bluetowel', 'Blue Towel', .5, .5, .85), (77816, 'pheasants', 'Pheasants', .5, .5, .9),
    (1908, 'damask', 'Green Damask', .5, .5, .9), (100741, 'silkpanel', 'Silk Panel', .5, .4, .95), (7998, 'toilette', 'Venus Wallpaper', .5, .3, .98),
])


# pixel art scenes
def one(pattern):
    return Image.open(glob.glob(p(pattern))[0]).convert('RGBA')


def stack(*files):
    out = one(files[0]).copy()
    for f in files[1:]:
        im = one(f)
        for x in range(0, out.width, im.width):
            out.alpha_composite(im.crop((0, 0, min(im.width, out.width - x), out.height)), (x, 0))
    return out


dusk = stack('x/mountain/*mountain-bg.png', 'x/mountain/*montain-far.png', 'x/mountain/*mountain-mountains.png', 'x/mountain/*mountain-trees.png', 'x/mountain/*foreground-trees.png')
add('dusk', 'Mountain Dusk', 'Scenes', dusk.crop((78, 0, 178, 160)))
city = stack('x/warped/*bg-1.png', 'x/warped/*bg-2.png')
add('city', 'Night City', 'Scenes', city.crop((118, 40, 218, 200)))
road = one('x/road/*env-preview.png')
add('pines', 'Pine Road', 'Scenes', road.crop((190, 80, 290, 240)))
woods = one('x/adventure/*room5.png')
add('woods', 'Blue Woods', 'Scenes', woods.crop((180, 0, 280, 160)))
river = one('x/adventure/*room6.png')
add('river', 'River Bridge', 'Scenes', river.crop((96, 0, 196, 160)))
canyon = one('x/adventure/*room2.png')
add('canyon', 'Red Canyon', 'Scenes', canyon.crop((120, 0, 220, 160)))
tall = Image.open(p('raw/tallforest.png')).convert('RGB')
add('tallforest', 'Tall Forest', 'Scenes', tall.crop((150, 130, 220, 242)))
meadow = Image.open(p('raw/forest.png')).convert('RGB').resize((320, 90), Image.NEAREST)
add('meadow', 'Meadow', 'Scenes', meadow.crop((206, 6, 256, 86)))
neb = Image.open(p('raw/nebula.png')).convert('RGB')
add('greennebula', 'Green Nebula', 'Scenes', neb.crop((40, 60, 200, 316)))
for f, n in (('purplenebula', 'Purple Nebula'), ('bluenebula', 'Blue Nebula')):
    im = Image.open(p('raw', f + '.png')).convert('RGB').crop((60, 0, 380, 512)).resize((80, 128), Image.LANCZOS)
    add(f, n, 'Scenes', ImageEnhance.Brightness(ImageEnhance.Color(im).enhance(1.4)).enhance(1.7))

# emblems: a 16 pixel icon on a plain cape with a hem
sheet = Image.open(p('onebit.png')).convert('RGBA')
for cid, name, col, row, bg, hem, ink in [
    ('skull', 'Skull', 38, 11, '#1b1c22', '#101116', '#e9e6da'), ('heart', 'Heart', 39, 10, '#f3e9e4', '#d9c6bf', '#c8323c'),
    ('sword', 'Sword', 34, 8, '#23304f', '#18223a', '#dfe6ee'), ('crown', 'Crown', 43, 2, '#5a1f2c', '#41141f', '#f0c24a'),
    ('dino', 'Dino', 31, 7, '#2f5b35', '#224428', '#cfe39a'), ('bat', 'Bat', 26, 8, '#2b2036', '#1d1526', '#b99ad6'),
    ('slime', 'Slime', 27, 8, '#234c33', '#183725', '#7ed36b'), ('snake', 'Snake', 28, 8, '#4a3a1c', '#362a13', '#a9c24a'),
    ('croc', 'Croc', 29, 8, '#e2d6a8', '#c7b981', '#3f7a45'), ('cat', 'Cat', 30, 7, '#f0a35a', '#d1843d', '#2a2320'),
    ('duck', 'Duck', 25, 7, '#3f86b5', '#2f6a92', '#ffd84d'), ('dog', 'Dog', 27, 7, '#7b4f33', '#5d3a24', '#f1dfc4'),
    ('horse', 'Horse', 28, 7, '#c9b48c', '#ab966e', '#4c3222'), ('spider', 'Spider', 31, 5, '#151518', '#0b0b0d', '#c03a34'),
    ('octopus', 'Octopus', 25, 8, '#123a4a', '#0c2935', '#ff8f6b'), ('bomb', 'Bomb', 45, 9, '#b5332b', '#8e251f', '#1b1b1e'),
    ('rocket', 'Rocket', 33, 21, '#141a33', '#0c1023', '#f4f4f4'), ('bow', 'Bow', 37, 5, '#3a4a2a', '#2a371e', '#e6cf9a'),
    ('note', 'Note', 39, 16, '#1d1d1d', '#0f0f0f', '#49c06a'), ('trophy', 'Trophy', 40, 16, '#1f2c46', '#151f33', '#f0c24a'),
    ('koi', 'Koi', 33, 17, '#e8eef0', '#c9d5d9', '#e0562f'), ('key', 'Key', 32, 11, '#3b2b52', '#2a1e3c', '#e7c65a'),
    ('potion', 'Potion', 33, 13, '#22263a', '#161a2a', '#ff6fae'), ('flame', 'Flame', 28, 11, '#2a1512', '#1a0c0a', '#ff8a2a'),
    ('shield', 'Shield', 37, 3, '#6d2323', '#521818', '#e9e2d0'), ('pickaxe', 'Pickaxe', 43, 5, '#4a4d52', '#37393d', '#6fe3e0'),
    ('knight', 'Chess Knight', 47, 20, '#e9e4d6', '#cfc8b4', '#2b2b2b'), ('clover', 'Clover', 44, 13, '#1f4a2c', '#15351f', '#69c95e'),
    ('burst', 'Snow Burst', 28, 12, '#4d8fc4', '#3a739f', '#ffffff'), ('gate', 'Torii Gate', 21, 11, '#f2ede4', '#dcd3c4', '#c8372d'),
    ('smile', 'Smile', 35, 14, '#f7c948', '#d9a92c', '#2d2412'), ('dice', 'Dice', 46, 15, '#a32c36', '#7f2029', '#f5f1e8'),
    ('bone', 'Bone', 32, 12, '#6a4a3a', '#50372b', '#f3ead6'), ('fossil', 'Fossil', 33, 12, '#c4a572', '#a5885a', '#3a2c1e'),
    ('cheese', 'Cheese', 34, 16, '#7a2f2a', '#5d221e', '#f7c74a'), ('apple', 'Apple', 33, 18, '#e9efd9', '#cad3b4', '#cc3434'),
    ('pear', 'Pear', 34, 18, '#2c4a3a', '#1f372a', '#c9d64a'), ('egg', 'Egg', 34, 17, '#6fa7c9', '#558bab', '#fff6e2'),
    ('carrot', 'Carrot', 34, 20, '#3d5a2a', '#2d441f', '#ff9232'), ('bottle', 'Bottle', 33, 19, '#2a2238', '#1d1729', '#67d6a5'),
    ('spartan', 'Spartan Helmet', 32, 0, '#7c1f1f', '#5b1616', '#e7bd55'), ('helm', 'Knight Helmet', 36, 0, '#2d3a55', '#1f293f', '#cfd6df'),
    ('tophat', 'Top Hat', 45, 2, '#e6dccb', '#c9bda8', '#1d1b1f'), ('cowboy', 'Cowboy Hat', 46, 2, '#4f7d8c', '#3b626f', '#e9c88f'),
    ('spellbook', 'Spell Book', 45, 5, '#33214a', '#241735', '#d9a6ff'), ('hammer', 'Hammer', 37, 7, '#3c3f45', '#2b2d32', '#f2a33c'),
    ('axe', 'Battle Axe', 39, 7, '#542a1d', '#3d1e14', '#d5dade'), ('trident', 'Trident', 35, 5, '#0f4a5c', '#0a3543', '#8fe5dc'),
    ('hourglass', 'Hourglass', 40, 12, '#e7d7b1', '#cbb98e', '#8a5a2b'), ('house', 'House', 41, 16, '#3b6e4c', '#2b5238', '#f4ead2'),
    ('floppy', 'Floppy Disk', 42, 16, '#c9ccd2', '#abafb7', '#2a4fa3'), ('gamepad', 'Gamepad', 31, 15, '#26262b', '#18181c', '#f05c5c'),
    ('angry', 'Angry Face', 36, 14, '#c5382f', '#9e2a23', '#ffe9d6'), ('grin', 'Grin', 37, 14, '#2f86c4', '#236897', '#ffe169'),
    ('ace', 'Ace of Hearts', 20, 16, '#14532f', '#0d3d22', '#ffffff'), ('rook', 'Chess Rook', 43, 20, '#26221e', '#181512', '#e9e0cc'),
    ('sparkles', 'Sparkles', 36, 11, '#4a2a6b', '#371e51', '#ffe58a'), ('compass', 'Compass', 37, 0, '#e4e0d3', '#c8c3b2', '#a3362c'),
    ('critter', 'Critter', 19, 7, '#17313a', '#0f2229', '#8ee04e'), ('campfire', 'Tent', 31, 11, '#22344f', '#17253a', '#f2b66a'),
    ('fist', 'Hand', 43, 0, '#24272e', '#171a1f', '#f2f2f2'), ('ghost', 'Pup', 26, 9, '#2e3f5c', '#212e45', '#f7f3e9'),
]:
    if cid in ('fist', 'ghost'):
        continue
    im = Image.new('RGB', (20, 32), bg)
    d = ImageDraw.Draw(im)
    d.rectangle((0, 28, 19, 31), fill=hem); d.line((0, 26, 19, 26), fill=ink)
    d.line((0, 0, 0, 31), fill=hem); d.line((19, 0, 19, 31), fill=hem); d.line((0, 0, 19, 0), fill=hem)
    icon = sheet.crop((col * 16, row * 16, col * 16 + 16, row * 16 + 16))
    im.paste(Image.new('RGB', (16, 16), ink), (2, 6), icon.getchannel('A'))
    add(cid, name, 'Emblems', im, 8)

# patterns: Kenney's three greys turned into three colours
tiles = one('x/patterns/*tilemap_grayscale_packed.png').convert('L')
for cid, name, col, row, dark, midc, light in [
    ('hearts', 'Little Hearts', 2, 4, '#d8435a', '#f7d9dc', '#ffffff'), ('crosses', 'Crosses', 3, 4, '#e8eef4', '#7c93a8', '#ffffff'),
    ('checkers', 'Checkers', 1, 0, '#1c1c1f', '#ececec', '#ffffff'), ('greek', 'Greek Key', 0, 3, '#1c4a8a', '#f4f1e8', '#ffffff'),
    ('stripes', 'Candy Stripes', 5, 1, '#d2383f', '#f8f4ee', '#ffffff'), ('peaks', 'Peaks', 7, 1, '#3a5c78', '#7fa6bf', '#f4f8fb'),
    ('plaid', 'Plaid', 1, 7, '#5a1c1f', '#a5332f', '#e9c9a0'), ('greenplaid', 'Green Plaid', 6, 6, '#143d2a', '#2c7a4d', '#e6d27a'),
    ('lattice', 'Lattice', 1, 2, '#c9a24a', '#26324a', '#ffffff'), ('dots', 'Dots', 6, 5, '#f4e04d', '#2a5d8c', '#ffffff'),
    ('bars', 'Pinstripe', 5, 0, '#23262e', '#4c525f', '#ffffff'), ('squares', 'Dither', 0, 5, '#2b1b3f', '#6b4a96', '#ffffff'),
]:
    t = tiles.crop((col * 16, row * 16, col * 16 + 16, row * 16 + 16))
    levels = {}
    hexrgb = lambda c: tuple(int(c[i:i + 2], 16) for i in (1, 3, 5))
    im = Image.new('RGB', (40, 64))
    for y in range(64):
        for x in range(40):
            v = t.getpixel((x % 16, y % 16))
            im.putpixel((x, y), hexrgb(dark if v < 60 else light if v > 200 else midc))
    add(cid, name, 'Patterns', im, 8)

# flags hang from their left side, so they are turned with the corner on top
FLAGS = 'us:United States gb:United Kingdom ca:Canada mx:Mexico br:Brazil ar:Argentina cl:Chile co:Colombia pe:Peru fr:France de:Germany it:Italy es:Spain pt:Portugal nl:Netherlands be:Belgium ch:Switzerland at:Austria se:Sweden no:Norway fi:Finland dk:Denmark is:Iceland ie:Ireland pl:Poland ua:Ukraine cz:Czechia ro:Romania hu:Hungary gr:Greece tr:Turkey jp:Japan kr:South_Korea in:India id:Indonesia ph:Philippines vn:Vietnam au:Australia nz:New_Zealand za:South_Africa eg:Egypt ng:Nigeria ma:Morocco jm:Jamaica il:Israel pk:Pakistan gb-eng:England gb-sct:Scotland gb-wls:Wales'
FLAGS += (' cu:Cuba do:Dominican Republic pr:Puerto Rico cr:Costa Rica pa:Panama gt:Guatemala hn:Honduras sv:El Salvador ec:Ecuador bo:Bolivia py:Paraguay'
          ' uy:Uruguay ve:Venezuela ht:Haiti tt:Trinidad and Tobago bs:Bahamas bb:Barbados ru:Russia by:Belarus kz:Kazakhstan uz:Uzbekistan ge:Georgia am:Armenia'
          ' az:Azerbaijan rs:Serbia hr:Croatia si:Slovenia sk:Slovakia bg:Bulgaria lt:Lithuania lv:Latvia ee:Estonia al:Albania mk:North Macedonia ba:Bosnia and'
          ' Herzegovina me:Montenegro md:Moldova cy:Cyprus mt:Malta lu:Luxembourg li:Liechtenstein mc:Monaco sm:San Marino ad:Andorra va:Vatican City cn:China'
          ' tw:Taiwan mn:Mongolia th:Thailand my:Malaysia sg:Singapore mm:Myanmar kh:Cambodia la:Laos bd:Bangladesh lk:Sri Lanka np:Nepal bt:Bhutan mv:Maldives'
          ' iq:Iraq lb:Lebanon jo:Jordan sa:Saudi Arabia ae:UAE qa:Qatar kw:Kuwait om:Oman bh:Bahrain ps:Palestine dz:Algeria tn:Tunisia ly:Libya et:Ethiopia'
          ' ke:Kenya tz:Tanzania ug:Uganda rw:Rwanda gh:Ghana ci:Ivory Coast sn:Senegal cm:Cameroon cd:DR Congo ao:Angola zm:Zambia zw:Zimbabwe bw:Botswana'
          ' na:Namibia mz:Mozambique mg:Madagascar mu:Mauritius so:Somalia fj:Fiji pg:Papua New Guinea ws:Samoa to:Tonga')
names, cur = [], None
for word in FLAGS.split(' '):
    if ':' in word:
        k, v = word.split(':'); names.append([k, v.replace('_', ' ')])
    else:
        names[-1][1] += ' ' + word
for code, name in names:
    f = p('fl', code + '.png')
    if not os.path.exists(f):
        print('no flag', code); continue
    im = Image.open(f).convert('RGB')
    # cut the long side so the shape fits a cape, keeping the corner by the pole
    want = im.height * 1.6
    if im.width > want:
        cut = im.width - want
        left = 0 if code in 'us cl au nz gr cz ph za pk by my uy tw cn sg ws to fj mt pa cu pr jo ps bs mz zw kw ae qa bh om'.split() else cut / 2
        im = im.crop((int(left), 0, int(left + want), im.height))
    im = im.resize((64, 40), Image.LANCZOS).transpose(Image.Transpose.TRANSPOSE)
    add('flag-' + code, name, 'Flags', im, 24)

body = ',\n'.join('    ' + json.dumps({k: v for k, v in c.items() if k[0] != '_'}, separators=(',', ':')) for c in capes)
os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, 'w', encoding='utf-8', newline='\n') as f:
    f.write('// Made by tools/make-capes.py from free art:\n' + ''.join('// ' + s + '\n' for s in SOURCES))
    f.write('window.__YETI__ && (window.__YETI__.capeData = [\n' + body + '\n]);\n')
print(len(capes), 'capes,', os.path.getsize(OUT) // 1024, 'KB')

if len(sys.argv) > 2:
    cols, w, h = 20, 72, 124
    sh = Image.new('RGB', (cols * w, ((len(capes) + cols - 1) // cols) * h), (44, 46, 54)); d = ImageDraw.Draw(sh)
    for i, c in enumerate(capes):
        x, y = (i % cols) * w, (i // cols) * h
        sh.paste(c['_im'].resize((64, 102), Image.NEAREST if c['_im'].width < 64 else Image.BOX), (x + 4, y + 4)); d.text((x + 4, y + 109), c['name'][:11], fill=(230, 230, 230))
    sh.save(sys.argv[2])
