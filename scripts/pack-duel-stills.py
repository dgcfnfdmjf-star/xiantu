"""Pack the 720 × 420 idle layers captured by bake-duel-stills.cjs (Pillow)."""
import base64
import io
import json
from pathlib import Path
import sys
from PIL import Image, ImageDraw, ImageOps

source = Path(sys.argv[1])
site = Path(__file__).resolve().parents[1] / 'xiantu-v2831-scroll'
dest = site / 'duel-stills'
dest.mkdir(exist_ok=True)
keys = json.loads((source / 'keys.json').read_text())
base = Image.open(source / 'background.png').convert('RGBA')
# The player's plate ends before x=380; omit the hidden opponent's shadow.
hero = Image.open(source / 'player.png').convert('RGBA').crop((0, 0, 380, 420))
base.alpha_composite(hero)
base = base.convert('RGB')
fit = Image.Resampling.LANCZOS
base.resize((480, 280), fit).save(dest / 'stage.webp', quality=78, method=4)
cells = Image.new('RGBA', (240, 160))
for i, key in enumerate(keys):
    # Common 384 × 256 crop includes every species' feet and shadow. CSS uses its exact proportions.
    pose = Image.open(source / (key + '.png')).convert('RGBA').crop((312, 80, 696, 336))
    pose.resize((288, 192), fit).save(dest / (key + '.webp'), quality=78, method=3)
    small = pose.resize((48, 32), fit)
    alpha = small.getchannel('A').point(lambda a: round(a / 32) * 32 if a < 240 else 255)
    levels = small.convert('L').point(lambda v: round(v / 42) * 42)
    mini = ImageOps.colorize(levels, black='#1c312e', white='#d9d4bd').convert('RGBA')
    mini.putalpha(alpha)
    cells.paste(mini, ((i % 5) * 48, (i // 5) * 32))

def data_url(image, **options):
    encoded = io.BytesIO()
    image.save(encoded, 'WEBP', **options)
    return 'url(data:image/webp;base64,' + base64.b64encode(encoded.getvalue()).decode('ascii') + ')'

def wolf_frames(site):
    # Same source split and foot anchors as the live south wolf. Both frames
    # ship in the stylesheet so a failed battle-art request cannot hide a tell.
    atlas = Image.open(site / 'duel-ink-poses-v28689.webp').convert('RGBA')
    sheet = Image.new('RGBA', (144, 224))
    scale = .37 * .72
    for index, (left, right, anchor, foot) in enumerate([(502, 970, 744, 961), (970, 1521, 1254, 905)]):
        tile = Image.new('RGBA', (144, 112))
        ImageDraw.Draw(tile).ellipse((41, 98, 105, 106), fill=(35, 46, 32, 100))
        actor = atlas.crop((left, 560, right, 1024))
        actor = actor.resize((round(actor.width * scale), round(actor.height * scale)), Image.Resampling.LANCZOS)
        tile.alpha_composite(actor, (round(72+(left-anchor)*scale), round(102+(560-foot)*scale)))
        sheet.paste(tile, (0, 112*index))
    return sheet.resize((88, 136), Image.Resampling.LANCZOS)

# Replace only generated URLs within their own CSS rules.
css = site / 'xiantu-v2762.css'
text = css.read_text()
for selector, image, options in [
    ('.duel25-poster{', base.resize((150, 87), fit), {'quality': 64}),
    ('.duel25-still-foe{', cells, {'lossless': True, 'method': 5}),
    ('.duel25-wolf-actor{', wolf_frames(site), {'quality': 52, 'method': 5, 'alpha_quality': 60}),
]:
    start = text.index('url(data:image/webp;base64,', text.index(selector))
    end = text.index(')', start) + 1
    text = text[:start] + data_url(image, **options) + text[end:]
css.write_text(text)
print(f'Packed the stage, {len(keys)} species and both embedded first-frame thumbnails.')
