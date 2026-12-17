"""Build local, front-facing NPCs from the first south-facing overworld frame.

Requires Pillow and the two upstream archives in .cache/front-trainers/.
Archives: https://codeload.github.com/pret/{pokeemerald,pokefirered}/zip/refs/heads/master
Original trainer IDs are retained so saves and the 400-person rotation stay compatible.
"""
from colorsys import rgb_to_hsv, hsv_to_rgb
from hashlib import sha256
from io import BytesIO
from pathlib import Path
from zipfile import ZipFile
import json
import re
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
CACHE = ROOT / '.cache/front-trainers'
OUT = ROOT / 'public/trainers/front'
OUT.mkdir(parents=True, exist_ok=True)
sources, bases, seen = [], [], set()
excluded = re.compile(r'(_bike|acro_bike|mach_bike|cycling|field_move|_item\.|fishing|_fish\.|surf|underwater|watering|decorating|running|hot_springs|swimmer|tuber|lying|sitting|quinty|unused)')
for game, repo in [('emerald', 'pokeemerald'), ('firered', 'pokefirered')]:
    archive = CACHE / f'{game}.zip'
    sources.append({'repo': f'https://github.com/pret/{repo}', 'archiveSha256': sha256(archive.read_bytes()).hexdigest()})
    with ZipFile(archive) as z:
        for path in sorted(z.namelist()):
            if '/graphics/object_events/pics/people/' not in path or not path.endswith('.png'):
                continue
            relative = path.split('/graphics/object_events/pics/people/')[1]
            if excluded.search(relative):
                continue
            sheet = Image.open(BytesIO(z.read(path)))
            if sheet.height not in (16, 32) or sheet.width not in (16, 48, 64, 144, 160):
                continue
            indexed = sheet.crop((0, 0, 16, sheet.height))
            image = indexed.convert('RGBA')
            for y in range(image.height):
                for x in range(image.width):
                    if indexed.getpixel((x, y)) == 0:
                        image.putpixel((x, y), (0, 0, 0, 0))
            bounds = image.getbbox()
            if not bounds:
                continue
            image = image.crop(bounds)
            digest = sha256(image.tobytes()).hexdigest()
            if digest in seen:
                continue
            seen.add(digest)
            key = f'{game}-{relative.removesuffix(".png").replace("/", "-")}'
            bases.append({'key': key, 'image': image, 'source': f'https://github.com/pret/{repo}/blob/master/graphics/object_events/pics/people/{relative}', 'crop': [0, 0, 16, sheet.height]})

def outfit_variant(image, rotation):
    result = image.copy()
    if rotation == 0:
        return result
    for y in range(result.height):
        for x in range(result.width):
            r, g, b, a = result.getpixel((x, y))
            h, s, v = rgb_to_hsv(r / 255, g / 255, b / 255)
            # Preserve outlines, eyes, whites and warm skin; only change coloured clothing.
            skin = r > g * 1.08 and g > b * 1.12 and r > 170
            if a and s > .27 and .24 < v < .94 and not skin:
                color = hsv_to_rgb((h + rotation * .173) % 1, s, v)
                result.putpixel((x, y), (*[round(c * 255) for c in color], a))
    return result

variants, seen = [], set()
for rotation in range(6):
    for base in bases:
        image = outfit_variant(base['image'], rotation)
        digest = sha256(image.tobytes()).hexdigest()
        if digest in seen:
            continue
        seen.add(digest)
        variants.append({**base, 'image': image, 'paletteRotation': rotation})

old = json.loads((ROOT / 'src/data/trainer-sprites.json').read_text(encoding='utf-8'))['sprites']
aliases = {'red': 'firered-red_normal', 'leaf': 'firered-green_normal', 'brendan': 'emerald-brendan-walking', 'may': 'emerald-may-walking', 'gentleman': 'emerald-gentleman', 'professoroak': 'firered-prof_oak', 'surge': 'firered-lt_surge'}
assigned, used = {}, set()
for trainer in old:
    normalized = trainer['id'].replace('_', '')
    key = aliases.get(trainer['id'])
    if not key:
        found = next((b for b in bases if b['key'].split('-', 1)[1].replace('_', '') == normalized), None)
        key = found['key'] if found else None
    index = next((i for i, v in enumerate(variants) if v['key'] == key and v['paletteRotation'] == 0 and i not in used), None)
    if index is not None:
        assigned[trainer['id']] = index
        used.add(index)
remaining = iter(sorted((i for i in range(len(variants)) if i not in used), key=lambda i: (variants[i]['paletteRotation'], sha256(variants[i]['key'].encode()).digest())))
sprites = []
for trainer in old:
    index = assigned.get(trainer['id'])
    if index is None:
        index = next(remaining)
    variant = variants[index]
    image = variant['image']
    file = OUT / f'{trainer["id"]}.png'
    image.save(file, optimize=True)
    sprites.append({'id': trainer['id'], 'template': variant['key'], 'paletteRotation': variant['paletteRotation'], 'source': variant['source'], 'crop': variant['crop'], 'width': image.width, 'height': image.height, 'bounds': [0, 0, image.width, image.height], 'sha256': sha256(file.read_bytes()).hexdigest()})
manifest = {'version': 1, 'pose': 'south-standing', 'baseCount': len(bases), 'sources': sources, 'sprites': sprites}
(ROOT / 'src/data/trainer-front-sprites.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=2) + '\n', encoding='utf-8')
(ROOT / 'src/data/trainer-front-runtime.json').write_text(json.dumps([[s['id'], s['width'], s['height']] for s in sprites], separators=(',', ':')) + '\n', encoding='utf-8')

# A contact sheet is a development artifact, never shipped in the runtime.
preview = Image.new('RGB', (1000, ((len(sprites)+19)//20)*104), '#c7d9bc')
draw = ImageDraw.Draw(preview)
for i, sprite in enumerate(sprites):
    im = Image.open(OUT / f'{sprite["id"]}.png').convert('RGBA')
    im = im.resize((im.width*2, im.height*2), Image.Resampling.NEAREST)
    x, y = (i % 20)*50, (i // 20)*104
    preview.paste(im, (x + (50-im.width)//2, y+64-im.height), im)
    draw.text((x, y+69), sprite['id'][:8], fill='#334c40')
preview.save(CACHE / 'front-roster.png')
print(json.dumps({'templates': len(bases), 'localFrontPortraits': len(sprites), 'outfitVariants': sum(s['paletteRotation'] != 0 for s in sprites)}))
