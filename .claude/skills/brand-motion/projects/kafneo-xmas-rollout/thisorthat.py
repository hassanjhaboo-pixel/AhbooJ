"""This or that carousel, 1080 x 1350: two mottled studio halves, a drink cropped big in each, a giant condensed OR on the seam,
and a sharp gold label for each side. python3 thisorthat.py -> out/thisorthat/slide-1..7.jpg"""
import os
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
HERE = os.path.dirname(os.path.abspath(__file__)); os.chdir(HERE)
K = '../../brand/assets/kafneo/'; OUT = 'out/thisorthat/'; os.makedirs(OUT, exist_ok=True)
W, H = 1080, 1350
ANTON = lambda s: ImageFont.truetype('ttf/anton.ttf', s)
def FG(s, w=800):
    f = ImageFont.truetype('ttf/figtree.ttf', s)
    try: f.set_variation_by_axes([w])
    except Exception: pass
    return f
CREAM, GOLD, INK = (246, 239, 226), (226, 170, 82), (42, 21, 8)
DRINK = {'coquitoH': 'hot_coquito', 'coquito': 'coquito-latte', 'bayleafH': 'hot_bayleaf', 'bayleaf': 'iced_bayleaf', 'dulceH': 'hot_dulce',
         'dulce': 'iced_dulce', 'peppermintH': 'hot_peppermint', 'peppermint': 'iced_peppermint', 'sorrel': 'iced_sorrel'}
def mottled(w, h, base, seed, depth=.16):
    """a hand-painted studio backdrop: low-frequency blotches over the base colour, darker at the edges"""
    r = np.random.default_rng(seed)
    lo = Image.fromarray((r.random((7, 6)) * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC).filter(ImageFilter.GaussianBlur(40))
    mid = Image.fromarray((r.random((26, 22)) * 255).astype(np.uint8)).resize((w, h), Image.BICUBIC).filter(ImageFilter.GaussianBlur(14))
    n = (np.asarray(lo, np.float32) * .7 + np.asarray(mid, np.float32) * .3) / 255 - .5
    yy, xx = np.mgrid[0:h, 0:w]; v = 1 - .35 * (((xx - w / 2) / (w * .75)) ** 2 + ((yy - h * .45) / (h * .75)) ** 2)
    img = np.array(base, np.float32)[None, None, :] * (1 + n[..., None] * 2 * depth) * v[..., None]
    grain = r.normal(0, 3.5, (h, w, 1))
    return Image.fromarray(np.clip(img + grain, 0, 255).astype(np.uint8))
def cup(k, height=None, width=None):
    im = Image.open(K + 'drinks/' + DRINK[k] + '.png').convert('RGBA')
    if width: height = int(im.height * width / im.width)
    return im.resize((int(im.width * height / im.height), height), Image.LANCZOS)
def body(k, im):
    """shift so the cup body, not the image box, sits on the centre line: the handle pulls the hot cup left and the jar right"""
    return int(im.width * (.057 if k.endswith('H') else -.11))
def place(canvas, im, cx, bottom, clip):
    """paste with a soft contact shadow, clipped to one half"""
    layer = Image.new('RGBA', canvas.size, (0, 0, 0, 0))
    sh = Image.new('L', canvas.size, 0); ImageDraw.Draw(sh).ellipse((cx - im.width * .42, bottom - 26, cx + im.width * .42, bottom + 18), fill=150)
    layer.paste((15, 6, 2, 255), (0, 0), sh.filter(ImageFilter.GaussianBlur(24)))
    layer.alpha_composite(im, (int(cx - im.width / 2), int(bottom - im.height)))
    m = Image.new('L', canvas.size, 0); ImageDraw.Draw(m).rectangle(clip, fill=255)
    canvas.paste(layer, (0, 0), Image.composite(layer.getchannel('A'), Image.new('L', canvas.size, 0), m))
def label(d, text, x, y, anchor_right=False, size=40):
    f = FG(size, 800); sp = size * .18
    tw = sum(f.getlength(c) for c in text) + sp * (len(text) - 1); pad_x, pad_y = size * .55, size * .42
    bw, bh = tw + pad_x * 2, size + pad_y * 2
    x0 = x - bw if anchor_right else x
    d.rectangle((x0, y, x0 + bw, y + bh), fill=GOLD)
    cx = x0 + pad_x
    for c in text: d.text((cx, y + pad_y - size * .12), c, font=f, fill=INK); cx += f.getlength(c) + sp
def giant(canvas, text, cx, cy, size, fill=CREAM):
    """the condensed word with a faint shadow so it lifts off both halves"""
    f = ANTON(size); sh = Image.new('RGBA', canvas.size, (0, 0, 0, 0))
    ImageDraw.Draw(sh).text((cx + 6, cy + 10), text, font=f, fill=(10, 4, 2, 110), anchor='mm'); canvas.alpha_composite(sh.filter(ImageFilter.GaussianBlur(14)))
    ImageDraw.Draw(canvas).text((cx, cy), text, font=f, fill=fill, anchor='mm')
def split(left, right, seam=.5):
    (lk, lbg, lt, lw, ly), (rk, rbg, rt, rw, ry) = left, right
    sx = int(W * seam); c = Image.new('RGBA', (W, H))
    c.paste(mottled(sx, H, lbg, hash(lt) % 999), (0, 0)); c.paste(mottled(W - sx, H, rbg, hash(rt) % 999), (sx, 0))
    for k, w, y, x0, x1 in ((lk, lw, ly, 0, sx), (rk, rw, ry, sx, W)):
        im = cup(k, width=w) if k.endswith('H') else cup(k, height=w)
        place(c, im, (x0 + x1) / 2 + body(k, im), y, (x0, 0, x1, H))
    giant(c, 'OR', sx, H * .5, 470)
    d = ImageDraw.Draw(c); label(d, rt, W - 70, 210, anchor_right=True); label(d, lt, 70, H - 290)
    return c
slides = []
# 1: the cover, the counter at night with KAFNEO set huge and the two labels across it
cov = Image.open(K + 'scenes/counter_golden_xmas.jpg').convert('RGB'); s = H / cov.height; cov = cov.resize((int(cov.width * s), H), Image.LANCZOS)
x = (cov.width - W) // 2 + 120; c = cov.crop((x, 0, x + W, H)).convert('RGBA')
c.alpha_composite(Image.new('RGBA', (W, H), (20, 8, 2, 70)))
giant(c, 'KAFNEO', W / 2, H * .52, 330); d = ImageDraw.Draw(c); label(d, 'THIS', W - 150, H * .38, anchor_right=True, size=46); label(d, 'OR THAT', 150, H * .6, size=46)
slides.append(c)
slides.append(split(('coquitoH', (28, 74, 55), 'HOT', 540, H * .78), ('coquito', (214, 196, 168), 'ICED', 940, H * .93)))
slides.append(split(('dulce', (110, 22, 34), 'SWEET TOOTH', 940, H * .93), ('bayleafH', (30, 60, 48), 'CURIOUS', 540, H * .78)))
slides.append(split(('peppermint', (222, 200, 190), 'COFFEE', 940, H * .93), ('sorrel', (24, 66, 50), 'NO COFFEE', 900, H * .92)))
slides.append(split(('dulceH', (120, 70, 40), 'CREAMY', 540, H * .78), ('sorrel', (140, 24, 44), 'FIZZY', 900, H * .92)))
slides.append(split(('peppermintH', (150, 26, 42), 'CLASSIC', 540, H * .78), ('bayleaf', (196, 140, 62), 'SOMETHING NEW', 940, H * .93)))
# 7: the close, every drink on a mottled red with the ask
c = mottled(W, H, (128, 22, 38), 7).convert('RGBA')
for i, k in enumerate(['coquito', 'bayleaf', 'dulce', 'peppermint', 'sorrel']):
    im = cup(k, height=430); place(c, im, 125 + i * 207 + body(k, im), H * .93, (0, 0, W, H))
giant(c, 'PICK YOUR SIDES', W / 2, H * .25, 150); d = ImageDraw.Draw(c)
d.text((W / 2, H * .25 + 120), 'comment your answers. Christmas at Kafneo.', font=FG(32, 600), fill=CREAM, anchor='mm')
slides.append(c)
for i, sl in enumerate(slides, 1): sl.convert('RGB').save(f'{OUT}slide-{i}.jpg', quality=93)
print(len(slides), 'slides')
