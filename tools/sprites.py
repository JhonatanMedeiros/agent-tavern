"""Turns the generated art in mockup/assets into the plugin's images. Needs Pillow."""
from pathlib import Path
from PIL import Image, ImageFilter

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


def keyed_close(sheet, reach=100):
    """For art with purple of its own: only what is near pure magenta is background, and only the
    pixels touching it are cleared of its tinge."""
    image = Image.open(source / sheet).convert('RGBA')
    pixels = image.load()
    width, height = image.size
    gone = set()
    for y in range(height):
        for x in range(width):
            r, g, b, _ = pixels[x, y]
            if (255 - r) ** 2 + g ** 2 + (255 - b) ** 2 < reach ** 2:
                pixels[x, y] = (0, 0, 0, 0)
                gone.add((x, y))
    near = {(x + dx, y + dy) for x, y in gone for dx in range(-2, 3) for dy in range(-2, 3)} - gone
    for x, y in near:
        if 0 <= x < width and 0 <= y < height:
            r, g, b, _ = pixels[x, y]
            if min(r, b) - g > 60 and abs(r - b) < 60:
                pixels[x, y] = (g, g, g, 120)
    return image


def blobs(alpha):
    """The separate shapes of a picture, as lists of pixels."""
    width, height = alpha.size
    solid = bytearray(1 if value > 100 else 0 for value in alpha.tobytes())
    found = []
    for start in range(len(solid)):
        if not solid[start]:
            continue
        solid[start] = 0
        shape, todo = [], [start]
        while todo:
            at = todo.pop()
            y, x = divmod(at, width)
            shape.append((x, y))
            for near, ok in ((at - 1, x > 0), (at + 1, x < width - 1), (at - width, y > 0), (at + width, y < height - 1)):
                if ok and solid[near]:
                    solid[near] = 0
                    todo.append(near)
        found.append(shape)
    return found


def separate(image, count):
    """The `count` figures of a row, left to right, each with its loose bits."""
    shapes = sorted(blobs(image.getchannel('A')), key=len, reverse=True)
    middle = lambda shape: sum(x for x, _ in shape) / len(shape)
    bodies = sorted(shapes[:count], key=middle)
    for loose in shapes[count:]:
        if len(loose) > 40:
            min(bodies, key=lambda body: abs(middle(body) - middle(loose))).extend(loose)
    return bodies


def lifted(image, shape):
    """One shape alone on a transparent picture of its own size."""
    pixels = image.load()
    left, top = min(x for x, _ in shape), min(y for _, y in shape)
    result = Image.new('RGBA', (max(x for x, _ in shape) - left + 1, max(y for _, y in shape) - top + 1))
    out = result.load()
    for x, y in shape:
        out[x - left, y - top] = pixels[x, y]
    return result


def grid(sheet, names, size, columns=3, rows=2):
    """Figures laid out in a grid; each shape belongs to the cell its middle is in."""
    image = keyed(sheet)
    cells = [[] for _ in names]
    for shape in blobs(image.getchannel('A')):
        if len(shape) > 40:
            x = sum(x for x, _ in shape) / len(shape)
            y = sum(y for _, y in shape) / len(shape)
            cells[int(y * rows / image.height) * columns + int(x * columns / image.width)].extend(shape)
    for name, cell in zip(names, cells):
        assert cell, f'{sheet}: nothing for {name}'
        figure = lifted(image, cell)
        figure.thumbnail((size, size), Image.LANCZOS)
        figure.save(target / f'{name}.webp', quality=90)


def green(sheet):
    """Like `keyed`, for art with purple of its own, which is drawn on green."""
    image = Image.open(source / sheet).convert('RGBA')
    pixels = image.load()
    for y in range(image.height):
        for x in range(image.width):
            r, g, b, _ = pixels[x, y]
            tinge = g - max(r, b)
            if tinge > 70:
                pixels[x, y] = (0, 0, 0, 0)
            elif tinge > 18:
                pixels[x, y] = (r, max(r, b), b, 110 if tinge > 40 else 200)
    return image


def garbed(kind, hero, columns):
    """The figures of a sheet of finer outfits, by outfit: the second in the upper row, the third in the lower."""
    # The green of the ranger is in its clothes.
    image = (keyed if hero == 'ranger' else green)(f'{kind}_garbs_{hero}.png')
    shapes = sorted(blobs(image.getchannel('A')), key=len, reverse=True)
    middle = lambda shape: (sum(x for x, _ in shape) / len(shape), sum(y for _, y in shape) / len(shape))
    bodies = sorted(((*middle(shape), shape) for shape in shapes[:columns * 2]), key=lambda body: body[1])
    for loose in shapes[columns * 2:]:
        if len(loose) > 40:
            x, y = middle(loose)
            min(bodies, key=lambda body: (body[0] - x) ** 2 + (body[1] - y) ** 2)[2].extend(loose)
    rows = {2: bodies[:columns], 3: bodies[columns:]}
    return image, {garb: [shape for _, _, shape in sorted(row, key=lambda body: body[0])] for garb, row in rows.items()}


def garbs(hero):
    """The two finer outfits of a class, standing, and how tall each is beside the first, which leads the sheet."""
    sheet = (keyed if hero == 'ranger' else green)(f'garbs_{hero}.png')
    first, *finer = [lifted(sheet, body) for body in separate(sheet, 3)]
    height = Image.open(target / f'{hero}.webp').height
    tall = {1: 1}
    for garb, figure in enumerate(finer, 2):
        tall[garb] = round(figure.height / first.height, 2)
        size = round(height * tall[garb])
        figure.resize((round(figure.width * size / figure.height), size), Image.LANCZOS).save(target / f'{hero}-{garb}.webp', quality=90)
    return tall


def frames(image, bodies):
    """Walking poses. Their boxes can overlap, so they are told apart by shape, not by column."""
    result = []
    for body in bodies:
        left, top = min(x for x, _ in body), min(y for _, y in body)
        frame = lifted(image, body)
        # The head holds still while legs and cloth move, so it is what lines the poses up.
        head = [x - left for x, y in body if y - top < frame.height * 0.35]
        result.append((frame, sum(head) / len(head)))
    return result


def walks(classes, tall, height=300):
    strips = {}
    for hero in classes:
        sheet = keyed(f'walk_{hero}.png')
        poses = frames(sheet, separate(sheet, 4))
        if hero == 'smith':
            poses[2] = poses[0]  # the third pose lost its hammer
        strips[hero, 1] = poses
        if (source / f'walk_garbs_{hero}.png').exists():
            sheet, rows = garbed('walk', hero, 4)
            for garb, bodies in rows.items():
                strips[hero, garb] = frames(sheet, bodies)
    for (hero, garb), poses in strips.items():
        scale = height * tall[hero][garb] / max(frame.height for frame, _ in poses)
        strips[hero, garb] = [(f.resize((round(f.width * scale), round(f.height * scale)), Image.LANCZOS), x * scale) for f, x in poses]
    # One cell shape for every class and outfit, so a single CSS rule fits them all.
    half = max(max(x, f.width - x) / tall[hero][garb] for (hero, garb), poses in strips.items() for f, x in poses)
    cell = round(half * 2) + 2
    for (hero, garb), poses in strips.items():
        width, high = round(cell * tall[hero][garb]), round(height * tall[hero][garb])
        strip = Image.new('RGBA', (width * 4, high))
        for i, (frame, head) in enumerate(poses):
            strip.paste(frame, (i * width + round(width / 2 - head), high - frame.height))
        strip.save(target / f'walk-{hero}{f"-{garb}" if garb > 1 else ""}.webp', quality=88)
    print(f'walk cell, for .legs in ui/style.css: {cell} / {height}')


classes = ['mage', 'smith', 'ranger', 'knight', 'healer', 'rogue']
# How much taller each outfit is than the first of its class.
tall = {hero: garbs(hero) if (source / f'garbs_{hero}.png').exists() else {1: 1, 2: 1, 3: 1} for hero in classes}
print('TALL in ui/dom.ts:', *(f'{hero}: {{ {", ".join(f"{garb}: {size}" for garb, size in sizes.items())} }}' for hero, sizes in tall.items()), sep='\n  ')
if all((source / f'walk_{hero}.png').exists() for hero in classes):
    walks(classes, tall)
if (source / 'monsters2.png').exists():
    cut('monsters2.png', ['monster-slime', 'monster-goblin', 'monster-golem', 'monster-dragon'])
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
for region in ('mine', 'tower', 'ruins', 'swamp'):
    if (source / f'monsters_{region}.png').exists():
        sheet = (keyed_close if region == 'tower' else keyed)(f'monsters_{region}.png')
        for name, body in zip(('slime', 'goblin', 'golem', 'dragon'), separate(sheet, 4)):
            monster = lifted(sheet, body)
            monster.thumbnail((240, 320), Image.LANCZOS)
            monster.save(target / f'monster-{region}-{name}.webp', quality=90)
if (source / 'relics.png').exists():
    grid('relics.png', [f'item-{name}' for name in 'archstaff anvil windbow oathblade psalter signet'.split()], 96)
if (source / 'gear_forged.png').exists():
    grid('gear_forged.png', [f'item-{name}' for name in 'steelsword steelhelm steelboots runesword runehelm runeboots'.split()], 96)
if (source / 'decor.png').exists():
    grid('decor.png', [f'decor-{name}' for name in 'rug plant trophy suit aquarium dog'.split()], 260)


def poses(hero, figures, garb=1, height=300):
    """Three poses in a row. They share one scale and one floor, so a hero does not grow by sitting down."""
    tallest = max(figure.height for figure in figures)
    height = round(height * tall[hero][garb])
    for name, figure in zip(('help', 'sleep', 'attack'), figures):
        cell = Image.new('RGBA', (figure.width, tallest))
        cell.paste(figure, (0, tallest - figure.height))
        cell.resize((round(cell.width * height / tallest), height), Image.LANCZOS).save(target / f'pose-{hero}-{name}{f"-{garb}" if garb > 1 else ""}.webp', quality=88)


for hero in classes:
    if (source / f'poses_{hero}.png').exists():
        sheet = keyed(f'poses_{hero}.png')
        poses(hero, [lifted(sheet, body) for body in separate(sheet, 3)])
    if (source / f'poses_garbs_{hero}.png').exists():
        sheet, rows = garbed('poses', hero, 3)
        for garb, bodies in rows.items():
            poses(hero, [lifted(sheet, body) for body in bodies], garb)
if (source / 'bosses.png').exists():
    grid('bosses.png', [f'boss-{region}' for region in ('forest', 'mine', 'tower', 'ruins', 'swamp')], 360)
if (source / 'pets.png').exists():
    grid('pets.png', [f'item-{name}' for name in 'owl cat fox drake rabbit wolf'.split()], 160)
if (source / 'icons.png').exists():
    names = 'coin mug helmet bag scroll cog book hammer swords telescope star moon'.split()
    grid('icons.png', [f'icon-{name}' for name in names], 64, columns=4, rows=3)
if (source / 'medals.png').exists():
    names = 'first veteran legend boss dragon adept master company collector rich'.split()
    grid('medals.png', [f'medal-{name}' for name in names], 128, columns=5, rows=2)
for name in ('tavern_night', 'tavern_hut', 'tavern_noble', 'tavern_hut_night', 'tavern_noble_night'):
    if (source / f'{name}.png').exists():
        Image.open(source / f'{name}.png').convert('RGB').save(target / f'{name.replace("_", "-")}.webp', quality=88)
for name in ('yard', 'legends'):
    if (source / f'{name}.png').exists():
        Image.open(source / f'{name}.png').convert('RGB').save(target / f'{name}.webp', quality=86)
if (source / 'works.png').exists():
    sheet = keyed('works.png')
    pixels = sheet.load()
    # The smoke took a tinge from the background, and so did the edges.
    for y in range(sheet.height):
        for x in range(sheet.width):
            r, g, b, a = pixels[x, y]
            if a and min(r, b) - g > 8:
                pixels[x, y] = (g, g, g, a if min(r, b) - g < 45 else a // 3)
    # One pixel off the rim, where the pink is left.
    sheet.putalpha(sheet.getchannel('A').filter(ImageFilter.MinFilter(3)))
    width, height = sheet.width // 3, sheet.height // 2
    for index, name in enumerate('forge library stable garden bell site'.split()):
        x, y = index % 3 * width, index // 3 * height
        cell = sheet.crop((x, y, x + width, y + height))
        icon(lifted(cell, separate(cell, 1)[0]), 380, f'work-{name}')


def unmixed(image, near=None):
    """Takes the magenta out of what is painted over it, so that thin poles and smoke stay whole. With
    `near` only so close to the background, for art with purple of its own."""
    image = image.convert('RGBA')
    pixels = image.load()
    width, height = image.size
    tinge = lambda r, g, b: min(r, b) - g
    bare = Image.new('L', image.size)
    bare.putdata([255 if tinge(*pixels[x, y][:3]) > 190 else 0 for y in range(height) for x in range(width)])
    reach = bare.filter(ImageFilter.MaxFilter(near)).load() if near else None
    for y in range(height):
        for x in range(width):
            r, g, b, _ = pixels[x, y]
            part = tinge(r, g, b)
            if part <= 8 or (reach and not reach[x, y]):
                continue
            left = 1 - part / 255
            if left < .12:
                pixels[x, y] = (0, 0, 0, 0)
            else:
                r, g, b = (max(0, min(255, round((value - (255 - 255 * left) * over) / left))) for value, over in ((r, 1), (g, 0), (b, 1)))
                # Grass and stone come out pink where the paint is thin.
                pixels[x, y] = (min(r, round(max(g, b) * 1.12)) if part > 20 else r, g, b, round(255 * left))
    return image


def mown(image):
    """Turns the pink rim of the ground back into grass. Only at the foot, where nothing is meant to be red."""
    left, top, right, bottom = image.getchannel('A').point(lambda v: 255 if v > 100 else 0).getbbox()
    pixels = image.load()
    clear = image.getchannel('A').point(lambda v: 255 if v < 40 else 0).filter(ImageFilter.MaxFilter(25)).load()
    for y in range(top + (bottom - top) * 3 // 4, bottom):
        for x in range(left, right):
            r, g, b, a = pixels[x, y]
            if a and clear[x, y] and b > g - 12 and r > g * 1.08:
                pixels[x, y] = (round(g * 1.06), g, round(g * .7), a)
    return image


# The first level keeps the first drawings; the others have a sheet each, whose rows part at this height.
for level, middle in ((2, 384), (3, 409)):
    if (source / f'works_{level}.png').exists():
        sheet = Image.open(source / f'works_{level}.png')
        width = sheet.width // 3
        for index, name in enumerate('forge library stable garden bell'.split()):
            x = index % 3 * width
            cell = sheet.crop((x, 0, x + width, middle) if index < 3 else (x, middle, x + width, sheet.height))
            alone = source / f'{name}_{level}.png'
            clean = unmixed(Image.open(alone) if alone.exists() else cell, 7 if (name, level) == ('garden', 3) else None)
            icon(mown(clean) if level == 2 else clean, 380, f'work-{name}-{level}')
