"""Mirror and sky posts: the sky reflected in a mirror on the ground fills the square, and the drinks stand on it with their reflection beneath.
python3 mirror.py            -> out/social/mirror-*.jpg stills and mirror-*.mp4 clips (1080 x 1080, silent)"""
import math, os, subprocess, sys
from PIL import Image, ImageDraw, ImageFilter, ImageFont, ImageEnhance, ImageChops
HERE = os.path.dirname(os.path.abspath(__file__)); K = os.path.join(HERE, '../../brand/assets/kafneo/')
OUT = os.path.join(HERE, 'out/social'); os.makedirs(OUT, exist_ok=True)
S = 1080
FR = lambda s: ImageFont.truetype(os.path.join(HERE, 'ttf/fraunces900.ttf'), s)
def FG(s, w=700):
    f = ImageFont.truetype(os.path.join(HERE, 'ttf/figtree.ttf'), s)
    try: f.set_variation_by_axes([w])
    except Exception: pass
    return f
CUP = {'coquito': 'coquito-latte', 'bayleaf': 'iced_bayleaf', 'dulce': 'iced_dulce', 'peppermint': 'iced_peppermint', 'sorrel': 'iced_sorrel',
       'coquitoH': 'hot_coquito', 'bayleafH': 'hot_bayleaf', 'dulceH': 'hot_dulce', 'peppermintH': 'hot_peppermint'}
NAME = {'coquito': 'Coquito Latte', 'bayleaf': 'Brown Sugar Bay Leaf Latte', 'dulce': 'Cinnamon Dulce Latte', 'peppermint': 'Peppermint Mocha', 'sorrel': 'Sorrel Spritzer'}
# half height of each cup's round base, as a share of the cup's height (measured from the cutouts)
BASE = {'coquito': .105, 'bayleaf': .105, 'dulce': .105, 'peppermint': .105, 'sorrel': .105}  # Kafneo mason jars
def cup(k): return Image.open(os.path.join(K, 'drinks', CUP[k] + '.png')).convert('RGBA')
def sky(name, focus=0.5, zoom=1.0, dx=0.0):
    im = Image.open(os.path.join(K, 'scenes/mirrors', f'sky_{name}.jpg')).convert('RGB')
    s = max(S / im.width, S / im.height) * zoom; w, h = int(im.width * s), int(im.height * s)
    im = im.resize((w, h), Image.LANCZOS).filter(ImageFilter.GaussianBlur(1.2))
    x = int((w - S) * focus + dx); x = max(0, min(w - S, x)); y = (h - S) // 2
    im = im.crop((x, y, x + S, y + S))
    return ImageEnhance.Color(im).enhance(1.08)
def avg(im): return im.resize((1, 1), Image.LANCZOS).getpixel((0, 0))
def stand(layer, c, x, floor, h, tint, bh=0):
    """paste cup c with its bottom centre at (x, floor), height h; its mirror image hangs below"""
    w = int(c.width * h / c.height); c = c.resize((w, h), Image.LANCZOS)
    ref = c.transpose(Image.FLIP_TOP_BOTTOM)
    r, g, b, a = ref.split(); rgb = Image.merge('RGB', (r, g, b))
    rgb = Image.blend(ImageEnhance.Brightness(rgb).enhance(.92), Image.new('RGB', rgb.size, tint), .10)
    fade = Image.linear_gradient('L').resize((w, h)).point(lambda v: int(255 - v * .12))
    ref = Image.merge('RGBA', (*rgb.split(), ImageChops.multiply(a, fade)))
    # a mirror flips the cup across the plane it stands on: in the photo that plane is the base ellipse,
    # so the flip line is the ellipse's middle, bh above the lowest point, not the bottom edge of the cutout
    b = bh * h
    layer.alpha_composite(ref, (int(x - w / 2), int(floor - 2 * b)))
    # a soft contact line along the base where it meets the glass
    cl = Image.new('RGBA', layer.size, (0, 0, 0, 0)); ImageDraw.Draw(cl).ellipse((x - w * .42, floor - b - 4, x + w * .42, floor - b + 4), fill=(20, 12, 8, 70))
    layer.alpha_composite(cl.filter(ImageFilter.GaussianBlur(4)))
    sh = c.copy(); sr, sg, sb, sa = sh.split(); warm = Image.blend(Image.merge('RGB', (sr, sg, sb)), Image.new('RGB', sh.size, tint), .05)
    layer.alpha_composite(Image.merge('RGBA', (*warm.split(), sa)), (int(x - w / 2), int(floor - h)))
def compose(skyim, cups, angle=-8, logo_light=False, name=None, line=None):
    base = skyim.convert('RGBA'); tint = avg(skyim)
    big = Image.new('RGBA', (S * 2, S * 2), (0, 0, 0, 0))
    for k, x, floor, h in cups: stand(big, cup(k), x + S, floor + S, h, tint, BASE.get(k, 0))
    big = big.rotate(angle, resample=Image.BICUBIC, center=(S, S))
    base.alpha_composite(big.crop((S // 2, S // 2, S // 2 + S, S // 2 + S)))
    d = ImageDraw.Draw(base)
    lg = Image.open(os.path.join(K, 'logo', 'logo-on-light.png' if logo_light else 'logo-cream.png')).convert('RGBA'); lg.thumbnail((92, 120))
    base.alpha_composite(lg, (S - lg.width - 52, 46))
    ink = (42, 21, 8) if logo_light else (250, 246, 238)
    if name:
        sh = Image.new('RGBA', base.size, (0, 0, 0, 0)); sd = ImageDraw.Draw(sh)
        sd.text((58, S - 112), name, font=FR(46), fill=(20, 10, 4, 120)); base.alpha_composite(sh.filter(ImageFilter.GaussianBlur(8)))
        d.text((56, S - 116), name, font=FR(46), fill=ink)
        if line: d.text((58, S - 58), line, font=FG(26, 600), fill=ink)
    return base.convert('RGB')
# compositions: (cup, x offset from centre, floor offset from centre, height)
LAY = {
 'pair':  lambda a, b: [(a, -140, -40, 400), (b, 150, 90, 400)],
 'solo':  lambda a, b: [(a, 70, -20, 480)],
 'hoticed': lambda a, b: [(a + 'H', -175, 70, 250), (a, 165, 10, 440)],
}
STILLS = [
 ('mirror-coquito', 'grass', .5, 'solo', 'coquito', None, False, -6),
 ('mirror-bayleaf', 'sand', .95, 'solo', 'bayleaf', None, False, -9),
 ('mirror-dulce', 'tiles', .5, 'solo', 'dulce', None, True, 7),
 ('mirror-peppermint', 'dusk', .5, 'solo', 'peppermint', None, False, -7),
 ('mirror-sorrel', 'grass', .3, 'solo', 'sorrel', None, False, 8),
 ('mirror-pair-dulce-peppermint', 'dusk', .5, 'pair', 'dulce', 'peppermint', False, -10),
 ('mirror-pair-coquito-sorrel', 'sand', .8, 'pair', 'coquito', 'sorrel', False, -8),
 ('mirror-pair-bayleaf-dulce', 'tiles', .5, 'pair', 'bayleaf', 'dulce', True, 9),
]
LINES = {'coquito': 'creamy, spiced, perfectly balanced.', 'bayleaf': 'cozy, familiar, a little unexpected.', 'dulce': 'rich and warm, for the sweet tooth.',
         'peppermint': 'chocolatey, cool, comforting.', 'sorrel': 'the taste of Christmas, with fizz.'}
def still(spec, t=0.0, zoom=1.0, dx=0.0, fade=1.0):
    fn, sk, foc, lay, a, b, light, ang = spec
    nm = None if b else NAME[a]; ln = None if b else LINES[a]
    return compose(sky(sk, foc, zoom, dx), LAY[lay](a, b), ang, light, nm, ln)
if __name__ == '__main__':
    only = sys.argv[1:]
    for spec in STILLS:
        if only and spec[0] not in only: continue
        still(spec).save(os.path.join(OUT, spec[0] + '.jpg'), quality=94); print(spec[0])
    # clips: the clouds drift slowly while the drinks stay put, a calm 6 second loop
    for spec in [STILLS[2], STILLS[3], STILLS[6]]:
        name = spec[0].replace('mirror-', 'clip-mirror-')
        if only and name not in only: continue
        p = subprocess.Popen(['ffmpeg', '-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{S}x{S}', '-r', '30', '-i', '-',
                              '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-movflags', '+faststart', os.path.join(OUT, name + '.mp4')], stdin=subprocess.PIPE)
        for i in range(180):
            u = i / 179; e = .5 - math.cos(math.pi * u) / 2
            p.stdin.write(still(spec, zoom=1.12 - .06 * e, dx=-60 + 120 * e).tobytes())
        p.stdin.close(); p.wait(); print(name)
