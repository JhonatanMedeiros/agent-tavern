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
