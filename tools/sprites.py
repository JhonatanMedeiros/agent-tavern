"""Turns the generated art in mockup/assets into the plugin's images. Needs Pillow."""
from pathlib import Path
from PIL import Image

root = Path(__file__).resolve().parent.parent
source, target = root / 'mockup' / 'assets', root / 'assets'
SHEETS = {'heroes.png': ['mage', 'smith', 'ranger'], 'heroes2.png': ['knight', 'healer', 'rogue']}


def cut(sheet, names):
    image = Image.open(source / sheet).convert('RGBA')
    pixels = image.load()
    width, height = image.size
    for y in range(height):
        for x in range(width):
            r, g, b, _ = pixels[x, y]
            magenta = min(r, b) - g
            if r > 170 and b > 170 and magenta > 110:
                pixels[x, y] = (0, 0, 0, 0)
            elif magenta > 45 and abs(r - b) < 60 and r > 150 and b > 150:
                pixels[x, y] = (g, g, g, 90)
    alpha = image.getchannel('A').point(lambda v: 255 if v > 100 else 0)
    runs = []
    for x in range(width):
        if alpha.crop((x, 0, x + 1, height)).getbbox():
            if runs and x - runs[-1][1] <= 8:
                runs[-1][1] = x
            else:
                runs.append([x, x])
    widest = sorted(sorted(runs, key=lambda run: run[0] - run[1])[:len(names)])
    assert len(widest) == len(names), f'{sheet}: found {len(widest)} characters'
    for name, (left, right) in zip(names, widest):
        _, top, _, bottom = alpha.crop((left, 0, right + 1, height)).getbbox()
        hero = image.crop((left, top, right + 1, bottom))
        hero.thumbnail((240, 320), Image.LANCZOS)
        hero.save(target / f'{name}.webp', quality=90)


for sheet, names in SHEETS.items():
    if (source / sheet).exists():
        cut(sheet, names)
Image.open(source / 'tavern.png').save(target / 'tavern.webp', quality=88)

def icon(image, size, name):
    box = image.getchannel('A').point(lambda v: 255 if v > 100 else 0).getbbox()
    image = image.crop(box)
    image.thumbnail((size, size), Image.LANCZOS)
    image.save(target / f'{name}.webp', quality=90)


def keyed(sheet):
    image = Image.open(source / sheet).convert('RGBA')
    pixels = image.load()
    for y in range(image.height):
        for x in range(image.width):
            r, g, b, _ = pixels[x, y]
            magenta = min(r, b) - g
            if r > 170 and b > 170 and magenta > 110:
                pixels[x, y] = (0, 0, 0, 0)
            elif magenta > 45 and abs(r - b) < 60 and r > 150 and b > 150:
                pixels[x, y] = (g, g, g, 90)
    return image


if (source / 'monsters.png').exists():
    cut('monsters.png', ['monster-slime', 'monster-goblin', 'monster-golem', 'monster-dragon'])
if (source / 'items.png').exists():
    sheet = keyed('items.png')
    width, height = sheet.width // 4, sheet.height // 3
    names = 'sword staff bow hammer helmet armor boots ring hp mp book gold'.split()
    for index, name in enumerate(names):
        if name in ('mp', 'gold'):
            continue
        x, y = index % 4 * width, index // 4 * height
        icon(sheet.crop((x, y, x + width, y + height)), 96, f'item-{name}')
for name, output in [('worldmap', 'worldmap')] + [(f'battle_{r}', f'battle-{r}') for r in ('forest', 'mine', 'tower', 'ruins', 'swamp')]:
    if (source / f'{name}.png').exists():
        Image.open(source / f'{name}.png').convert('RGB').save(target / f'{output}.webp', quality=86)
