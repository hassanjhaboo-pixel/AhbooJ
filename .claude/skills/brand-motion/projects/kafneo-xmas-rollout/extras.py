"""The rest of the December playbook as stills, 1080 x 1350.
cheatcode: Trini Christmas pairing guide (5)   coexist: these can coexist btw (4)
bills, bornto, chic: single posts            -> out/playbook/<name>-N.jpg
python3 extras.py"""
import os
from PIL import Image, ImageDraw
HERE = os.path.dirname(os.path.abspath(__file__)); os.chdir(HERE)
src = open('carousels.py').read().split('# ---------------- kitchen')[0]
G = {'__file__': os.path.abspath('carousels.py')}; exec(compile(src, 'carousels.py', 'exec'), G)
for k in ('mottled', 'cup', 'body', 'place', 'label', 'giant', 'FG', 'ANTON', 'FR', 'ing', 'drop', 'block', 'wrap', 'logo', 'counter', 'W', 'H', 'CREAM', 'GOLD', 'INK', 'FULL', 'K'): globals()[k] = G[k]
OUT = 'out/playbook/'; os.makedirs(OUT, exist_ok=True)
def save(name, sl):
    for i, s in enumerate(sl, 1): s.convert('RGB').save(f'{OUT}{name}-{i}.jpg', quality=93)
    print(name, len(sl))
def drink(c, k, cx, floor, size):
    im = cup(k, width=int(size * 1.15)) if k.endswith('H') else cup(k, height=size); place(c, im, cx + body(k, im), floor, FULL)

# ---- cheat code: what to drink with the Christmas food ----
cc = []
c = mottled(W, H, (30, 72, 54), 41).convert('RGBA'); d = ImageDraw.Draw(c)
d.text((80, 150), 'THE DESSERT CASE', font=FG(34, 800), fill=GOLD)
giant(c, 'CHEAT CODE', W / 2, 330, 190); d = ImageDraw.Draw(c)
block(d, 'What to order with every slice.', 80, 480, FR(70), CREAM, 900, 80)
drink(c, 'dulce', W * .30, H - 50, 520); drink(c, 'coquitoH', W * .72, H - 50, 380)
d = ImageDraw.Draw(c); d.text((W - 80, 690), 'SAVE THIS FOR LATER', font=FG(28, 800), fill=GOLD, anchor='ra')
cc.append(c)
for i, (food, why, k, name, bg) in enumerate([
        ('Biscoff cheesecake', 'Biscoff meets dulce de leche. You are welcome.', 'dulce', 'Iced Cinnamon Dulce Latte', (110, 22, 34)),
        ('Tiramisu', 'A coffee dessert deserves a coffee that keeps up.', 'bayleafH', 'Hot Brown Sugar Bay Leaf Latte', (36, 66, 46)),
        ('Chocolate mousse', 'Chocolate on chocolate, with a cool finish.', 'peppermint', 'Iced Peppermint Mocha', (128, 22, 38)),
        ('Caramel flan', 'Silky meets creamy. Christmas in two spoons.', 'coquitoH', 'Hot Coquito Latte', (150, 112, 72))], 2):
    c = mottled(W, H, bg, 41 + i).convert('RGBA'); d = ImageDraw.Draw(c)
    d.text((80, 110), f'CHEAT CODE {i - 1} OF 4', font=FG(28, 800), fill=GOLD)
    y = block(d, food, 80, 160, FR(104), CREAM, 920, 112)
    d.text((80, y + 10), '+', font=ANTON(120), fill=GOLD)
    y = block(d, name, 170, y + 40, FR(56), CREAM, 820, 64)
    block(d, why, 80, y + 40, FG(32, 600), CREAM, 520, 42)
    drink(c, k, W * (.58 if k.endswith('H') else .66), H - 40, 760 if not k.endswith('H') else 680)
    cc.append(c)
save('cheatcode', cc)

# ---- these can coexist btw: a hot-weather fact over a hot drink ----
co = []
def split(top, bottom, k, bg, seed):
    c = Image.new('RGBA', (W, H)); c.paste(mottled(W, 520, bg, seed), (0, 0)); c.paste(mottled(W, H - 520, (244, 232, 210), seed + 1, .08), (0, 520))
    d = ImageDraw.Draw(c); block(d, top, W / 2, 150, ANTON(150), CREAM, 960, 150, anchor='ma')
    d.text((80, 580), 'ALSO ME:', font=FG(28, 800), fill=(138, 90, 50))
    block(d, bottom, 80, 630, FR(58), INK, 460, 66)
    drink(c, k, W * .72, H - 50, 520 if k.endswith('H') else 700)
    d = ImageDraw.Draw(c); d.text((80, H - 90), 'these can coexist btw.', font=FG(30, 700), fill=INK)
    return c
c = mottled(W, H, (186, 92, 34), 51).convert('RGBA'); d = ImageDraw.Draw(c)
block(d, 'THESE CAN COEXIST', W / 2, 170, ANTON(150), CREAM, 960, 150, anchor='ma')
d.text((W / 2, 520), 'and we will not be taking questions', font=FG(34, 700), fill=CREAM, anchor='ma')
for j, kk in enumerate(['peppermintH', 'dulceH', 'coquitoH']):
    drink(c, kk, 190 + j * 350, H - 90 - (j % 2) * 140, 330)
co.append(c)
co.append(split('31° OUTSIDE', 'Hot Peppermint Mocha with extra whipped cream.', 'peppermintH', (196, 84, 30), 52))
co.append(split('DIET STARTS IN JANUARY', 'Cinnamon Dulce Latte, extra dulce de leche.', 'dulceH', (150, 40, 34), 54))
co.append(split('BOUGHT NOBODY A GIFT YET', 'Coquito Latte for me, first.', 'coquitoH', (40, 80, 58), 56))
save('coexist', co)

# ---- some bills are non-negotiable: a notes-app list ----
c = mottled(W, H, (232, 214, 186), 61, .08).convert('RGBA'); d = ImageDraw.Draw(c)
block(d, 'Some bills are non-negotiable.', 80, 90, FR(78), INK, 920, 88)
px, py, pw, ph = 70, 330, 540, 960
sh = Image.new('RGBA', c.size, (0, 0, 0, 0)); ImageDraw.Draw(sh).rounded_rectangle((px + 10, py + 24, px + pw + 10, py + ph + 24), 60, fill=(20, 8, 2, 120))
from PIL import ImageFilter
c.alpha_composite(sh.filter(ImageFilter.GaussianBlur(26))); d = ImageDraw.Draw(c)
d.rounded_rectangle((px, py, px + pw, py + ph), 60, fill=(26, 19, 16)); d.rounded_rectangle((px + 14, py + 14, px + pw - 14, py + ph - 14), 48, fill=(252, 250, 244))
d.text((px + 50, py + 70), '‹ Notes', font=FG(26, 700), fill=(205, 150, 40))
d.text((px + 50, py + 140), 'December', font=FR(50), fill=INK); d.text((px + 50, py + 200), 'non-negotiables', font=FR(50), fill=INK)
items = ['T&TEC', 'WASA', 'Phone bill', 'Parang lime contribution', 'Daily Iced Cinnamon Dulce', 'Second Iced Cinnamon Dulce']
for i, it in enumerate(items):
    y = py + 310 + i * 96; x = px + 50
    d.ellipse((x, y, x + 40, y + 40), fill=(205, 150, 40)); d.line([(x + 10, y + 21), (x + 18, y + 29), (x + 31, y + 12)], fill=(255, 255, 255), width=5)
    d.text((x + 58, y + 4), it, font=FG(27, 600), fill=INK)
drink(c, 'dulce', W * .82, H - 40, 640)
save('bills', [c])

# ---- born to, forced to ----
c = Image.new('RGBA', (W, H)); c.paste(mottled(W, H // 2, (128, 22, 38), 71), (0, 0)); c.paste(mottled(W, H - H // 2, (60, 52, 46), 72), (0, H // 2))
d = ImageDraw.Draw(c)
d.text((80, 80), 'BORN TO', font=ANTON(120), fill=CREAM); block(d, 'lime with a Sorrel Spritzer till 8pm', 80, 240, FR(54), CREAM, 520, 62)
drink(c, 'sorrel', W * .76, H // 2 - 10, 600)
d = ImageDraw.Draw(c)
d.text((80, H // 2 + 70), 'FORCED TO', font=ANTON(120), fill=CREAM); block(d, "reply 'per my last email' with a Bay Leaf Latte", 80, H // 2 + 230, FR(54), CREAM, 520, 62)
d.rectangle((80, H - 150, 380, H - 80), fill=GOLD); d.text((230, H - 115), '47 UNREAD', font=FG(32, 800), fill=INK, anchor='mm')
drink(c, 'bayleafH', W * .76, H - 40, 440)
save('bornto', [c])

# ---- kinda chic: tiny lowercase over a quiet studio shot ----
c = mottled(W, H, (44, 26, 16), 81, .12).convert('RGBA')
drink(c, 'bayleafH', W / 2, H * .66, 520)
d = ImageDraw.Draw(c)
for i, ln in enumerate(['kinda chic to slip out of the office at 3pm', 'for a brown sugar bay leaf latte', 'and tell nobody where you went.']):
    d.text((W / 2, H * .76 + i * 44), ln, font=FG(30, 500), fill=CREAM, anchor='ma')
logo(c, W / 2, H - 150, 70)
save('chic', [c])
