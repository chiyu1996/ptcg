"""Rebuild original, front-facing counter visitors. Requires Pillow; no network.

Saved trainer IDs are identities, not poses. Each ID receives the same layered
64 x 112 portrait on every build; hands, eyes and feet all face the counter.
"""
from pathlib import Path
from hashlib import sha256
from PIL import Image, ImageDraw
import json

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / 'public/trainers/standing'
OUT.mkdir(parents=True, exist_ok=True)
PREVIEW = ROOT / '.cache/standing-trainers'
PREVIEW.mkdir(parents=True, exist_ok=True)
OUTLINE = '#303747'
SKINS = [('#f5d1af', '#dba081', '#ffe2c5'), ('#e8b58e', '#bf8369', '#f8ceaa'),
         ('#c58d67', '#996447', '#dca57e'), ('#9b6a50', '#744b3d', '#b78460')]
HAIR = [('#49352f', '#78503b', '#a87550'), ('#273345', '#44556b', '#6a7d8a'),
        ('#865b36', '#ba8a4d', '#e4bb72'), ('#572f49', '#8b4e65', '#bc7e88'),
        ('#354735', '#5c7152', '#829575'), ('#747984', '#adb2ba', '#d9d8d3')]
COATS = [('#c9494d', '#f17a67', '#8d3746'), ('#3e79ae', '#72b4d1', '#33547d'),
         ('#508364', '#8cbb82', '#375e50'), ('#bd8640', '#edbb68', '#8b5d36'),
         ('#83629f', '#b594c8', '#5d496f'), ('#bc6b87', '#e9a1ad', '#884a6a'),
         ('#3e9297', '#80c5b9', '#31666c'), ('#ede1bd', '#fff4d7', '#c3ac90')]
TROUSERS = [('#3f526d', '#607795', '#2f3d56'), ('#59634c', '#7b8663', '#3b493b'),
            ('#66556b', '#8a7290', '#493c53'), ('#675244', '#8b7058', '#4c3d36')]


def portrait(identity, serial):
    seed = sha256(('counter-standing-v1:' + identity).encode()).digest()
    female = seed[0] % 2 == 0
    haircut, outfit = seed[1] % 10, seed[2] % 10
    skin, skin_shade, skin_light = SKINS[seed[3] % len(SKINS)]
    hair_dark, hair, hair_light = HAIR[seed[4] % len(HAIR)]
    coat, light, shade = COATS[seed[5] % len(COATS)]
    pants, pants_light, pants_dark = TROUSERS[seed[6] % len(TROUSERS)]
    hat, glasses = seed[7] % 7, seed[8] % 8 == 0
    if identity == 'gentleman':
        female, haircut, outfit, hat, glasses = False, 0, 7, 0, True
        hair_dark, hair, hair_light = HAIR[5]
        coat, light, shade = '#71887a', '#a5b39a', '#4c635a'
    if identity == 'red':
        female, haircut, outfit, hat = False, 1, 0, 1
        hair_dark, hair, hair_light = HAIR[0]
        coat, light, shade = COATS[0]
    if identity in ('leaf', 'cynthia'):
        female, haircut = True, 8 if identity == 'cynthia' else 6
    im = Image.new('RGBA', (64, 112))
    d = ImageDraw.Draw(im)
    def poly(points, fill, outline=OUTLINE):
        d.polygon(points, fill=fill)
        if outline:
            d.line(points + [points[0]], fill=outline, width=1)
    def rect(box, fill):
        d.rectangle(box, fill=fill)
    def line(points, fill, width=1):
        d.line(points, fill=fill, width=width)

    # Rear hair and optional low ponytail stay behind the shoulders.
    if haircut in (6, 7, 8, 9):
        poly([(22, 14), (41, 14), (44, 24), (45, 49), (40, 53), (36, 40), (25, 42), (19, 51), (18, 36)], hair_dark)
        line([(20, 28), (21, 44)], hair, 2)
        line([(42, 29), (43, 47)], hair, 2)
    if haircut == 9:
        poly([(43, 23), (48, 23), (50, 30), (48, 46), (44, 51), (44, 34)], hair)
        rect((44, 27, 49, 29), light)

    # Parallel legs and flat shoes: a shared baseline for every visitor.
    if outfit in (3, 6) and female:
        poly([(23, 71), (31, 71), (30, 103), (23, 103)], skin)
        poly([(33, 71), (41, 71), (41, 103), (34, 103)], skin)
        rect((24, 87, 29, 101), '#f1e6d0')
        rect((35, 87, 40, 101), '#f1e6d0')
    else:
        poly([(22, 67), (42, 67), (41, 87), (41, 104), (34, 104), (32, 81), (30, 104), (23, 104), (23, 87)], pants)
        line([(25, 76), (26, 100)], pants_light, 2)
        line([(36, 80), (37, 99)], pants_light, 2)
        line([(31, 72), (32, 81), (33, 89)], pants_dark)
        line([(24, 102), (29, 102)], pants_dark)
        line([(35, 102), (40, 102)], pants_dark)
    for x in (22, 34):
        poly([(x+1, 102), (x+7, 102), (x+8, 106), (x+8, 109), (x-1, 109), (x-1, 106)], '#454152')
        rect((x, 106, x+7, 107), '#768196')
        rect((x-1, 109, x+8, 109), '#d4cbb8')

    # Arms hang naturally at the sides, with visible front-facing palms.
    for mirror in (False, True):
        def flip(points):
            return [(63-x if mirror else x, y) for x, y in points]
        poly(flip([(18, 41), (22, 43), (22, 59), (19, 71), (19, 77), (15, 79), (13, 76), (14, 63), (14, 48)]), skin)
        line(flip([(15, 66), (15, 75)]), skin_light)
        line(flip([(18, 73), (18, 76)]), skin_shade)
        sleeve_end = 52 if outfit in (0, 2, 3, 5) else 68
        poly(flip([(19, 40), (24, 43), (21, sleeve_end), (14, sleeve_end), (14, 49), (16, 43)]), coat)
        line(flip([(16, 46), (16, sleeve_end-2)]), light)
        line(flip([(20, 48), (19, sleeve_end-2)]), shade)
        line(flip([(14, sleeve_end), (21, sleeve_end)]), shade)
        if sleeve_end == 68:
            line(flip([(15, 66), (20, 66)]), '#f6e9ca', 2)

    # Neck, shoulders and fitted torso; no battle poses or waving hands.
    rect((28, 32, 35, 41), skin_shade)
    rect((29, 34, 34, 40), skin)
    waist = 39 if female else 41
    poly([(27, 38), (21, 40), (19, 46), (22, 59), (22, 70), (waist, 70), (42, 47), (41, 41), (36, 38), (34, 42), (29, 42)], coat)
    line([(23, 46), (24, 58), (24, 65)], light, 2)
    line([(40, 47), (38, 64), (38, 68)], shade, 2)
    rect((25, 69, 38, 70), shade)
    poly([(27, 38), (31, 42), (28, 46), (25, 40)], '#fff0cf', None)
    poly([(36, 38), (32, 42), (35, 46), (38, 40)], '#fff0cf', None)
    if outfit == 0:  # Open trainer vest over a light T-shirt.
        poly([(29, 43), (34, 43), (35, 68), (28, 68)], '#f6e8c6', None)
        line([(28, 46), (27, 67)], shade)
        line([(35, 46), (36, 67)], shade)
        rect((23, 53, 26, 54), light)
        rect((37, 53, 39, 54), light)
    elif outfit == 1:  # Zip jacket and shoulder stripe.
        line([(32, 43), (32, 69)], '#eedbb6')
        rect((29, 49, 31, 50), shade)
        line([(23, 45), (27, 46)], light, 2)
        line([(36, 46), (40, 45)], light, 2)
        line([(25, 61), (28, 59)], shade)
        line([(35, 59), (38, 61)], shade)
    elif outfit in (2, 6):  # Layered cardigan / vest.
        poly([(28, 42), (32, 49), (35, 42), (35, 67), (28, 67)], '#f4e9d5', None)
        line([(27, 44), (31, 51), (31, 68)], shade)
        line([(36, 44), (33, 51), (33, 68)], shade)
        for y in (54, 60, 66): rect((32, y, 32, y), '#ffe5a6')
    elif outfit == 3:  # Sailor collar and ribbon.
        poly([(25, 39), (31, 43), (38, 39), (38, 44), (32, 49), (25, 44)], '#e9e7dc', None)
        line([(26, 41), (32, 46), (37, 41)], shade)
        poly([(32, 46), (28, 48), (31, 52), (32, 49), (34, 52), (36, 48)], '#d95662', None)
    elif outfit == 4:  # Work shirt with pockets.
        line([(32, 44), (32, 69)], shade)
        for x in (24, 35):
            rect((x, 51, x+4, 57), shade)
            rect((x, 51, x+4, 52), light)
        for y in (47, 61, 66): rect((33, y, 33, y), '#fff1bf')
    elif outfit == 5:  # Sport shirt, clean broad stripe.
        poly([(22, 49), (40, 49), (39, 55), (23, 55)], '#f8e9ca', None)
        line([(24, 56), (38, 56)], shade)
    elif outfit == 7:  # Tailored blazer.
        poly([(29, 42), (34, 42), (34, 67), (29, 67)], '#f4ebd8', None)
        poly([(31, 43), (33, 43), (34, 55), (32, 58), (30, 55)], '#aa6257', None)
        poly([(26, 39), (31, 48), (28, 52), (32, 58), (25, 53)], light, None)
        poly([(37, 39), (33, 48), (36, 52), (32, 58), (39, 53)], shade, None)
        rect((33, 61, 34, 62), '#eac479')
        line([(24, 62), (28, 62)], shade)
    elif outfit == 8:  # Dungarees over shirt.
        rect((26, 47, 37, 68), pants)
        rect((25, 41, 27, 57), pants_light)
        rect((36, 41, 38, 57), pants_light)
        rect((26, 48, 27, 49), '#f3c76d')
        rect((36, 48, 37, 49), '#f3c76d')
        line([(29, 53), (34, 53), (34, 59), (29, 59), (29, 53)], pants_light)
    else:  # Scarf and sweater.
        poly([(25, 38), (38, 38), (37, 44), (27, 44)], '#f5cc72', None)
        poly([(33, 42), (38, 42), (37, 57), (33, 55)], '#e9ac58', None)
        line([(24, 65), (38, 65)], shade)
        line([(25, 67), (37, 67)], light)
    if outfit in (3, 6) and female:
        poly([(23, 65), (39, 65), (44, 82), (20, 82)], pants)
        for x in (24, 29, 35, 40):
            line([(x, 69), (x-1 if x < 32 else x+1, 80)], pants_light)
        rect((21, 81, 43, 82), pants_dark)
    else:
        rect((23, 70, 40, 72), pants_dark)
        rect((30, 70, 33, 72), '#dfbd74')

    # Both ears and both eyes are visible in a single front-facing head.
    rect((20, 22, 22, 28), skin_shade)
    rect((41, 22, 43, 28), skin_shade)
    poly([(24, 13), (39, 13), (42, 19), (41, 28), (38, 33), (34, 36), (29, 36), (25, 33), (22, 28), (22, 19)], skin)
    line([(24, 23), (24, 29), (28, 33), (34, 34), (38, 32)], skin_light)
    line([(40, 23), (39, 29), (35, 34)], skin_shade)
    rect((25, 22, 28, 23), hair_dark)
    rect((35, 22, 38, 23), hair_dark)
    rect((25, 24, 28, 27), '#fff3dd')
    rect((35, 24, 38, 27), '#fff3dd')
    eye = ('#456f82', '#5a7752', '#895d4c', '#776181')[seed[10] % 4]
    for x in (26, 36):
        rect((x, 24, x+1, 27), eye)
        rect((x, 24, x+1, 25), OUTLINE)
        rect((x, 24, x, 24), '#fdf4dc')
    rect((31, 28, 32, 29), skin_shade)
    line([(30, 32), (33, 32)], '#aa6f62')
    if female:
        rect((25, 29, 27, 29), '#e5a092')
        rect((36, 29, 38, 29), '#e5a092')

    # Ten hair silhouettes with a common frontal face anchor.
    hair_shapes = [
        [(21, 23), (20, 14), (23, 10), (28, 8), (37, 8), (41, 12), (43, 18), (41, 25), (38, 20), (36, 16), (31, 18), (25, 18), (24, 24)],
        [(21, 24), (20, 17), (17, 15), (22, 12), (22, 8), (28, 10), (32, 5), (35, 9), (40, 8), (42, 13), (45, 14), (41, 18), (41, 24), (38, 20), (36, 16), (31, 20), (31, 16), (26, 20), (24, 18), (24, 25)],
        [(21, 24), (20, 16), (23, 10), (28, 7), (37, 7), (42, 12), (43, 21), (40, 25), (39, 18), (34, 16), (29, 17), (25, 21), (24, 26)],
        [(21, 24), (19, 18), (21, 14), (20, 11), (25, 10), (27, 7), (33, 8), (38, 7), (40, 11), (43, 12), (43, 18), (42, 25), (39, 23), (38, 18), (35, 20), (32, 17), (29, 20), (26, 18), (24, 24)],
        [(21, 24), (20, 16), (23, 9), (29, 7), (38, 9), (41, 13), (43, 22), (40, 25), (38, 17), (29, 16), (25, 20), (24, 26)],
        [(21, 25), (20, 17), (23, 11), (27, 9), (36, 8), (41, 12), (43, 19), (41, 26), (39, 22), (38, 16), (35, 16), (33, 20), (30, 16), (27, 20), (24, 20), (24, 26)],
        [(20, 31), (20, 16), (23, 10), (29, 7), (36, 8), (41, 12), (43, 19), (43, 32), (39, 31), (39, 21), (36, 17), (31, 20), (26, 18), (24, 23), (24, 32)],
        [(20, 35), (19, 20), (21, 13), (26, 8), (36, 7), (41, 12), (44, 23), (43, 35), (39, 33), (39, 20), (33, 16), (28, 18), (24, 23), (24, 34)],
        [(19, 39), (19, 18), (23, 10), (29, 7), (35, 8), (40, 10), (44, 18), (44, 39), (40, 37), (39, 22), (36, 15), (32, 17), (27, 16), (24, 23), (23, 37)],
        [(20, 28), (19, 17), (24, 9), (30, 7), (37, 9), (42, 14), (43, 24), (40, 28), (39, 19), (35, 15), (29, 17), (25, 22), (24, 28)],
    ]
    poly(hair_shapes[haircut], hair_dark)
    poly([(23, 14), (27, 11), (35, 10), (39, 13), (36, 14), (29, 13), (25, 16)], hair, None)
    line([(26, 12), (31, 10), (36, 11)], hair_light)
    line([(23, 17), (23, 21)], hair)
    line([(40, 17), (41, 22)], hair)
    if haircut in (6, 7, 8):
        line([(21, 26), (21, 34)], hair, 2)
        line([(42, 26), (42, 35)], hair, 2)
    if hat == 1:
        poly([(21, 14), (23, 8), (27, 6), (37, 6), (41, 10), (42, 15)], coat)
        rect((28, 7, 34, 12), '#f8edce')
        poly([(20, 14), (44, 14), (44, 16), (39, 18), (21, 17)], shade)
        line([(23, 14), (38, 14)], light)
    elif hat == 2:
        poly([(21, 15), (21, 11), (25, 7), (36, 6), (41, 9), (43, 13), (40, 16)], coat)
        line([(23, 10), (28, 8), (36, 8)], light, 2)
        rect((23, 15, 40, 16), shade)
    elif hat == 3:
        poly([(22, 13), (23, 7), (26, 5), (38, 5), (41, 9), (41, 14)], coat)
        rect((21, 12, 42, 16), light)
        for x in range(24, 40, 4): line([(x, 13), (x, 15)], coat)
    elif hat == 4 and female:
        line([(23, 12), (28, 9), (36, 9), (40, 13)], light, 2)
        poly([(39, 14), (43, 11), (45, 15), (42, 18), (39, 17)], coat)
    if glasses:
        for x in (24, 34):
            line([(x, 23), (x+5, 23), (x+5, 28), (x, 28), (x, 23)], '#4c4d57')
            rect((x+1, 24, x+1, 24), '#fff4d1')
        line([(29, 24), (34, 24)], '#4c4d57')
    # Small outfit detailing is deterministic and unrelated to customer psychology.
    if seed[12] % 3 == 0 and outfit not in (0, 3, 7, 8):
        rect((36, 48, 38, 50), '#f5d27a')
        rect((37, 49, 37, 49), '#fff4ce')
    bounds = im.getbbox()
    return im, {'hair': haircut, 'outfit': outfit, 'hat': hat, 'glasses': glasses,
                'body': 'slender' if female else 'regular', 'bounds': [bounds[0], bounds[1], bounds[2]-bounds[0], bounds[3]-bounds[1]]}


identities = json.loads((ROOT / 'src/data/trainer-sprites.json').read_text(encoding='utf8'))['sprites']
sprites, seen = [], set()
for serial, old in enumerate(identities):
    im, parts = portrait(old['id'], serial)
    bounds = parts.pop('bounds')
    x, y, w, h = bounds
    visual = sha256(f'{w}:{h}:'.encode() + im.crop((x,y,x+w,y+h)).tobytes()).hexdigest()
    if visual in seen:
        raise ValueError(f'Duplicate portrait: {old["id"]}')
    seen.add(visual)
    file = OUT / (old['id'] + '.png')
    im.save(file, optimize=True)
    sprites.append({'id':old['id'], 'width':64, 'height':112, 'bounds':bounds,
                    'sha256':sha256(file.read_bytes()).hexdigest(), 'visualHash':visual, 'parts':parts})
manifest = {'version':1, 'pose':'front-standing', 'source':'scripts/build-standing-trainers.py', 'sprites':sprites}
(ROOT / 'src/data/trainer-standing-sprites.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2)+'\n', encoding='utf8')
(ROOT / 'src/data/trainer-standing-runtime.json').write_text(json.dumps([[s['id'], *s['bounds']] for s in sprites], separators=(',',':'))+'\n', encoding='utf8')
for name, subset, columns, scale in [('sample', sprites[:24], 8, 3), ('roster', sprites, 20, 2)]:
    cw, ch = 64*scale+12, 112*scale+24
    sheet = Image.new('RGB', (columns*cw, ((len(subset)+columns-1)//columns)*ch), '#d2e2ca')
    draw = ImageDraw.Draw(sheet)
    for i, s in enumerate(subset):
        im = Image.open(OUT / (s['id']+'.png')).convert('RGBA').resize((64*scale,112*scale),Image.Resampling.NEAREST)
        x, y = i%columns*cw+6, i//columns*ch+3
        sheet.paste(im, (x,y), im)
        draw.text((x,y+112*scale+3),s['id'][:19],fill='#35464e')
    sheet.save(PREVIEW / (name+'.png'))
print(json.dumps({'portraits':len(sprites), 'unique':len(seen), 'pose':'front-standing'}))
