"""Two 4:5 carousels from the December playbook, 1080 x 1350.
kitchen: "When December in Trinidad gives you..." ingredients into the cup  -> out/kitchen/slide-1..5.jpg
personality: your Christmas order says who you are at the lime            -> out/personality/slide-1..6.jpg
python3 carousels.py"""
import os
from PIL import Image, ImageDraw, ImageFilter
HERE = os.path.dirname(os.path.abspath(__file__)); os.chdir(HERE)
# reuse the this-or-that helpers without running that script's slides
src = open('thisorthat.py').read().split('slides = []')[0]
T = {'__file__': os.path.abspath('thisorthat.py')}; exec(compile(src, 'thisorthat.py', 'exec'), T)
mottled, cup, body, place, label, giant, FG, ANTON = (T[k] for k in ('mottled', 'cup', 'body', 'place', 'label', 'giant', 'FG', 'ANTON'))
from PIL import ImageFont
FR = lambda s: ImageFont.truetype('ttf/fraunces900.ttf', s)
K = T['K']; W, H = T['W'], T['H']; CREAM, GOLD, INK = T['CREAM'], T['GOLD'], T['INK']
FULL = (0, 0, W, H)
def ing(name, w): im = Image.open(K + 'ingredients/' + name + '.png').convert('RGBA'); return im.resize((w, int(im.height * w / im.width)), Image.LANCZOS)
def drop(c, im, cx, cy, blur=18, off=14, a=120):
    """paste a cutout centred at cx, cy with a soft drop shadow"""
    sh = Image.new('RGBA', c.size, (0, 0, 0, 0)); x, y = int(cx - im.width / 2), int(cy - im.height / 2)
    s = Image.new('RGBA', im.size, (12, 5, 2, a)); s.putalpha(im.getchannel('A').point(lambda v: v * a // 255))
    sh.alpha_composite(s, (x + off // 2, y + off)); c.alpha_composite(sh.filter(ImageFilter.GaussianBlur(blur))); c.alpha_composite(im, (x, y))
def wrap(d, text, font, maxw):
    lines, cur = [], ''
    for w in text.split():
        t = (cur + ' ' + w).strip()
        if d.textlength(t, font=font) <= maxw: cur = t
        else: lines.append(cur); cur = w
    return lines + [cur]
def block(d, text, x, y, font, fill, maxw, lh, anchor='la'):
    for i, ln in enumerate(wrap(d, text, font, maxw)): d.text((x, y + i * lh), ln, font=font, fill=fill, anchor=anchor)
    return y + len(wrap(d, text, font, maxw)) * lh
def logo(c, x, y, w, light=True):
    lg = Image.open(K + 'logo/' + ('logo-cream.png' if light else 'logo.png')).convert('RGBA'); lg = lg.resize((w, int(lg.height * w / lg.width)), Image.LANCZOS); c.alpha_composite(lg, (int(x - w / 2), int(y)))
def counter(dx=120, dark=70):
    cov = Image.open(K + 'scenes/counter_golden_xmas.jpg').convert('RGB'); s = H / cov.height; cov = cov.resize((int(cov.width * s), H), Image.LANCZOS)
    x = (cov.width - W) // 2 + dx; c = cov.crop((x, 0, x + W, H)).convert('RGBA'); c.alpha_composite(Image.new('RGBA', (W, H), (20, 8, 2, dark))); return c
def save(slides, out):
    os.makedirs(out, exist_ok=True)
    for i, sl in enumerate(slides, 1): sl.convert('RGB').save(f'{out}slide-{i}.jpg', quality=93)
    print(out, len(slides), 'slides')

# ---------------- kitchen: ingredients into the cup ----------------
k = []
c = mottled(W, H, (30, 72, 54), 11).convert('RGBA')
for n, w, x, y, r in (('ing_sorrel', 420, 250, 1080, -8), ('ing_coquito', 400, 830, 1110, 6), ('ing_bayleaf', 440, 560, 1220, 0), ('float_clove', 120, 140, 840, 20), ('f_bay_sprig', 220, 940, 800, -25), ('float_orangepeel', 170, 650, 930, 15)):
    drop(c, ing(n, w).rotate(r, expand=True, resample=Image.BICUBIC), x, y)
d = ImageDraw.Draw(c)
d.text((80, 150), 'WHEN', font=ANTON(170), fill=CREAM)
y = block(d, 'December in Trinidad gives you...', 80, 360, FR(96), CREAM, 900, 108)
d.text((80, y + 40), 'SWIPE FOR WHAT WE DO WITH IT', font=FG(30, 800), fill=GOLD)
k.append(c)
def recipe(drink, bg, seed, items, name, line):
    """three ingredients across the top with plus signs, the drink big underneath"""
    c = mottled(W, H, bg, seed).convert('RGBA'); d = ImageDraw.Draw(c)
    d.text((80, 96), 'DECEMBER GIVES YOU', font=FG(30, 800), fill=GOLD)
    xs = (190, 540, 890)
    for i, ((n, w, cap), x) in enumerate(zip(items, xs)):
        drop(c, ing(n, w), x, 300, blur=14, off=10)
        d = ImageDraw.Draw(c); d.text((x, 470), cap.upper(), font=FG(28, 800), fill=CREAM, anchor='mm')
        if i < 2: d.text(((x + xs[i + 1]) / 2, 300), '+', font=ANTON(90), fill=GOLD, anchor='mm')
    d.rectangle((80, 540, W - 80, 544), fill=GOLD)
    d.text((80, 590), 'WE GIVE YOU', font=FG(30, 800), fill=GOLD)
    im = cup(drink, height=620); place(c, im, W * .71 + body(drink, im), H - 40, FULL)
    d = ImageDraw.Draw(c); y = block(d, name, 80, 650, FR(64), CREAM, 360, 72)
    block(d, line, 80, y + 40, FG(30, 600), CREAM, 330, 40)
    return c
k.append(recipe('sorrel', (110, 18, 32), 21, [('float_sorrel', 230, 'sorrel'), ('float_clove', 210, 'cloves'), ('float_orangepeel', 200, 'orange peel')],
                'Sorrel Spritzer', 'Steeped, spiced and topped with bubbles. Iced only.'))
k.append(recipe('coquito', (150, 112, 72), 22, [('f_coconut_curls', 260, 'toasted coconut'), ('f_nutmeg', 230, 'nutmeg'), ('f_cinnamon_bundle', 170, 'cinnamon')],
                'Coquito Latte', 'Coconut and spice over espresso. Hot or iced.'))
k.append(recipe('bayleaf', (36, 66, 46), 23, [('f_sugar_spoon', 270, 'dark brown sugar'), ('f_bay_sprig', 190, 'bay leaf'), ('float_bean', 160, 'espresso')],
                'Brown Sugar Bay Leaf Latte', 'The leaf from your mother\'s pot, in a latte. Hot or iced.'))
c = mottled(W, H, (128, 22, 38), 24).convert('RGBA'); d = ImageDraw.Draw(c)
block(d, 'We turn the whole Christmas kitchen into a cup.', W / 2, 250, FR(88), CREAM, 900, 100, anchor='ma')
for i, kk in enumerate(['coquito', 'bayleaf', 'dulce', 'peppermint', 'sorrel']):
    im = cup(kk, height=430); place(c, im, 125 + i * 207 + body(kk, im), H * .93, FULL)
d = ImageDraw.Draw(c); d.text((W / 2, 640), 'WHICH ONE ARE YOU ORDERING FIRST?', font=FG(30, 800), fill=GOLD, anchor='mm')
logo(c, W / 2, 70, 90)
k.append(c)
save(k, 'out/kitchen/')

# ---------------- personality: who you are at the lime ----------------
p = []
c = counter(dx=-60, dark=110); d = ImageDraw.Draw(c)
d.text((80, 170), 'YOUR CHRISTMAS ORDER', font=FG(34, 800), fill=GOLD)
block(d, 'says who you are at the lime', 80, 230, FR(118), CREAM, 880, 128)
label(d, 'TAG YOUR WHOLE LIME', 80, H - 200, size=36)
p.append(c)
P = [('sorrel', (128, 22, 38), 'Sorrel Spritzer', 'Arrives with the Bluetooth speaker and starts the parang.', 'dec_parang'),
     ('coquitoH', (30, 72, 54), 'Coquito Latte', 'Only came for the ponche de creme and the family gossip.', 'dec_star'),
     ('bayleaf', (150, 112, 72), 'Brown Sugar Bay Leaf Latte', 'Brings homemade pastelles in a container you MUST return.', 'dec_poinsettia'),
     ('dulce', (110, 22, 34), 'Cinnamon Dulce Latte', 'Finished the gift shopping in November.', 'dec_gift'),
     ('peppermintH', (36, 66, 46), 'Peppermint Mocha', 'Keeps the AC on 16 degrees all December.', 'dec_baubles')]
for i, (drink, bg, name, line, dec) in enumerate(P, 2):
    c = mottled(W, H, bg, 30 + i).convert('RGBA')
    hot = drink.endswith('H'); im = cup(drink, width=720) if hot else cup(drink, height=620)
    place(c, im, W * .64 + body(drink, im), H - 30, FULL)
    d = ImageDraw.Draw(c)
    d.text((80, 110), 'IF YOU ORDER THE', font=FG(30, 800), fill=GOLD)
    y = block(d, name, 80, 160, FR(56), CREAM, 920, 64)
    d.rectangle((80, y + 24, 200, y + 30), fill=GOLD)
    y = block(d, line, 80, y + 70, FR(76), CREAM, 900, 86)
    d.text((80, H - 90), f'{i - 1} OF 5', font=FG(26, 800), fill=CREAM)
    p.append(c)
save(p, 'out/personality/')
