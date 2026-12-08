"""Sorrel cheesecake set from Hassan's photos.
python3 posts.py  -> out/cheesecake-*.jpg (+ counter card PDF)
  instagram-post   1080 x 1350  feed post, overhead hero
  menu-board       3840 x 2160  in-store screen, slice lift
  story            1080 x 1920  Instagram / WhatsApp story, side layers
  counter-card     5 x 7 in @ 300 dpi, print for the counter"""
import os
import cv2
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, 'src'); OUT = os.path.join(HERE, 'out'); os.makedirs(OUT, exist_ok=True)
ROLL = os.path.join(HERE, '../kafneo-xmas-rollout/ttf'); LOGO = os.path.join(HERE, '../../brand/assets/kafneo/logo')
RUBY, DEEP, CREAM, BROWN, GOLD = (126, 24, 48), (92, 16, 34), (250, 246, 238), (92, 46, 15), (226, 170, 82)

NAME = ('Sorrel', 'Cheesecake')
LINE = 'Christmas, by the slice.'
BODY = ('Creamy baked cheesecake swirled with sorrel,', 'under a glossy sorrel glaze and a ring of', 'fresh cream, finished with a sorrel flower.')


def FR(s): return ImageFont.truetype(os.path.join(ROLL, 'fraunces900.ttf'), s)
def FG(s, w=500):
    f = ImageFont.truetype(os.path.join(ROLL, 'figtree.ttf'), s)
    try: f.set_variation_by_axes([w])
    except Exception: pass
    return f


def grade(im):
    """Kafneo sorrel grade: glaze a touch deeper and richer, cream kept warm white, sunlit wood pulled down."""
    a = np.asarray(im.convert('RGB')).astype(np.float32) / 255
    hsv = cv2.cvtColor(a, cv2.COLOR_RGB2HSV)           # H 0..360, S, V 0..1
    h, s, v = hsv[..., 0], hsv[..., 1], hsv[..., 2]
    red = (((h < 18) | (h > 330)) & (s > .45)).astype(np.float32)
    red = cv2.GaussianBlur(red, (0, 0), 3)
    s = np.clip(s * (1 + .10 * red), 0, 1); v = v * (1 - .05 * red)
    wood = (((h >= 18) & (h < 45)) & (s > .35) & (v > .7)).astype(np.float32)
    wood = cv2.GaussianBlur(wood, (0, 0), 6)
    v = v * (1 - .08 * wood); s = s * (1 - .06 * wood)
    a = cv2.cvtColor(np.dstack([h, s, v]).astype(np.float32), cv2.COLOR_HSV2RGB)
    L = a.mean(-1, keepdims=True)
    cream = np.clip((L - .78) / .15, 0, 1) * (1 - np.clip(hsv[..., 1:2] / .25, 0, 1))
    a = a * (1 - cream * np.array([0, .012, .045]))     # whites lean cream, not blue
    a = a + .06 * (a - .5) * (1 - np.abs(a - .5) * 2)   # gentle S-curve
    a = np.clip(a, 0, 1)
    out = Image.fromarray((a * 255 + .5).astype(np.uint8))
    return out.filter(ImageFilter.UnsharpMask(2, 50, 2))


def load(name): return grade(Image.open(os.path.join(SRC, name)))
def cover(im, w, h, fx=.5, fy=.5):
    s = max(w / im.width, h / im.height); im = im.resize((round(im.width * s), round(im.height * s)), Image.LANCZOS)
    x = round((im.width - w) * fx); y = round((im.height - h) * fy)
    return im.crop((x, y, x + w, y + h))
def logo(kind, box):
    lg = Image.open(os.path.join(LOGO, kind)).convert('RGBA'); lg.thumbnail(box, Image.LANCZOS); return lg
def shade(im, y0, y1, a1=.62):
    """darken toward the bottom so cream type reads on the wood"""
    w, h = im.size; g = np.zeros((h, 1), np.float32)
    t = np.clip((np.arange(h) - y0) / max(1, y1 - y0), 0, 1); g[:, 0] = (t * t * (3 - 2 * t)) * a1
    a = np.asarray(im).astype(np.float32) * (1 - g[..., None] * np.ones((1, w, 1)))
    a = a * 1  # keep warm: tint the shade toward deep brown rather than grey
    tint = np.array([28, 10, 6], np.float32)
    a = a + g[..., None] * tint
    return Image.fromarray(a.clip(0, 255).astype(np.uint8))
def text(d, xy, s, f, fill, anchor='la'): d.text(xy, s, font=f, fill=fill, anchor=anchor)


def instagram_post():
    W, H, BAND = 1080, 1350, 250
    c = Image.new('RGB', (W, H), CREAM)
    ph = cover(load('overhead.jpg'), W, H - BAND, .5, .03)
    c.paste(ph, (0, 0))
    d = ImageDraw.Draw(c)
    text(d, (64, H - BAND + 52), 'Sorrel Cheesecake', FR(84), RUBY)
    text(d, (66, H - BAND + 162), LINE, FG(36, 500), BROWN)
    lg = logo('logo-on-light.png', (128, 150)); c.paste(lg, (W - 64 - lg.width, H - BAND + (BAND - lg.height) // 2), lg)
    c.save(os.path.join(OUT, 'cheesecake-instagram-post-1080x1350.jpg'), quality=94)


def menu_board():
    W, H, PW = 3840, 2160, 1720
    c = Image.new('RGB', (W, H), RUBY)
    # a soft light behind the type so the panel is not flat
    yy, xx = np.mgrid[0:H, 0:PW].astype(np.float32)
    r = np.sqrt(((xx - PW * .35) / (PW * 1.1)) ** 2 + ((yy - H * .4) / (H * .9)) ** 2)
    k = np.clip(1 - r, 0, 1)[..., None]
    panel = np.array(DEEP, np.float32) * (1 - k) + np.array(RUBY, np.float32) * k * 1.12
    c.paste(Image.fromarray(panel.clip(0, 255).astype(np.uint8)), (0, 0))
    ph = cover(load('slice-lift.jpg'), W - PW, H, .5, .32)
    c.paste(ph, (PW, 0))
    d = ImageDraw.Draw(c)
    lg = logo('logo-cream.png', (250, 300)); c.paste(lg, (220, 190), lg)
    y = 640
    for w in NAME: text(d, (210, y), w, FR(212), CREAM); y += 240
    y += 50
    text(d, (216, y), LINE, FG(84, 600), CREAM); y += 170
    for ln in BODY: text(d, (216, y), ln, FG(60, 400), CREAM); y += 88
    text(d, (216, y + 90), 'BY THE SLICE', FG(50, 800), GOLD)
    c.save(os.path.join(OUT, 'cheesecake-menu-board-3840x2160.jpg'), quality=94)
    c.resize((1920, 1080), Image.LANCZOS).save(os.path.join(OUT, 'cheesecake-menu-board-1920x1080.jpg'), quality=94)


def story():
    W, H = 1080, 1920
    ph = cover(load('side-layers.jpg'), W, H, .42, .5)
    ph = shade(ph, int(H * .55), int(H * .92), .7)
    c = ph.copy(); d = ImageDraw.Draw(c)
    y = 1440
    lg = logo('logo-cream.png', (130, 160)); c.paste(lg, (W - 64 - lg.width, y + 300), lg)
    for w in NAME: text(d, (60, y), w, FR(124), CREAM); y += 132
    text(d, (64, y + 30), LINE, FG(42, 600), CREAM)
    text(d, (64, y + 100), 'Ask for a slice at the counter.', FG(36, 400), CREAM)
    c.save(os.path.join(OUT, 'cheesecake-story-1080x1920.jpg'), quality=94)


def counter_card():
    W, H, PH = 1500, 2100, 1300          # 5 x 7 in at 300 dpi
    c = Image.new('RGB', (W, H), CREAM)
    c.paste(cover(load('overhead-2.jpg'), W, PH, .5, 0), (0, 0))
    d = ImageDraw.Draw(c)
    y = PH + 80
    text(d, (106, y), 'Sorrel', FR(168), RUBY); text(d, (106, y + 180), 'Cheesecake', FR(168), RUBY)
    y += 420
    text(d, (112, y), LINE, FG(54, 600), BROWN); y += 96
    for ln in BODY: text(d, (112, y), ln, FG(42, 400), BROWN); y += 60
    lg = logo('logo-on-light.png', (190, 230)); c.paste(lg, (W - 100 - lg.width, PH + 90), lg)
    c.save(os.path.join(OUT, 'cheesecake-counter-card-5x7.jpg'), quality=95, dpi=(300, 300))
    c.save(os.path.join(OUT, 'cheesecake-counter-card-5x7.pdf'), resolution=300)


if __name__ == '__main__':
    instagram_post(); menu_board(); story(); counter_card()
    print('done')
