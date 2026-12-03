"""Scrollable lookbook of every Christmas post, clip frame, carousel, menu screen and the print menu, each with its caption.
python3 lookbook.py  ->  out/lookbook/Kafneo-Christmas-Post-Lookbook.pdf (kept under 3 MB so it uploads to Drive in one go)"""
import os, re, subprocess
from PIL import Image, ImageDraw, ImageFont
HERE = os.path.dirname(os.path.abspath(__file__)); os.chdir(HERE)
LB = 'out/lookbook/'; os.makedirs(LB, exist_ok=True)
def F(s, w=700):
    f = ImageFont.truetype('ttf/figtree.ttf', s)
    try: f.set_variation_by_axes([w])
    except Exception: pass
    return f
FR = lambda s: ImageFont.truetype('ttf/fraunces900.ttf', s)
# a frame from the middle of each clip
for f in sorted(os.listdir('out/social')):
    if f.endswith('.mp4'):
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-ss', '2.6', '-i', 'out/social/' + f, '-frames:v', '1', '-q:v', '3', LB + '_' + f[:-4] + '.jpg'])
cap = {}
for line in open('rollout_plan.md'):
    m = re.match(r'\| \d+ Dec \| \w+ \| [^|]+ \| ([^|]+) \| (.+) \|', line)
    if m:
        for f in re.split(r' to |, ', m.group(1).strip()): cap[f.strip().split(' ')[0].replace('.jpg', '').replace('.mp4', '')] = m.group(2).strip()
O, SO = 'out/', 'out/social/'
sections = [
 ('Drink posts', [(O + f'kafneo-xmas-post-{k}.jpg', k.title()) for k in ['coquito', 'bayleaf', 'dulce', 'peppermint', 'sorrel', 'lineup']]),
 ('Hook posts', [(O + f'kafneo-xmas-hook-{k}.jpg', k.replace('-', ' ').capitalize()) for k in ['which-one', 'this-or-that', 'bay-leaf-hook', 'hot-or-iced', 'tag']]),
 ('Half cup and quote', [(SO + f'still-quote-{k}.jpg', k.title()) for k in ['coquito', 'bayleaf', 'dulce', 'peppermint', 'sorrel']]),
 ('Sweater, receipt, group chat', [(SO + 'still-sweater-peppermint.jpg', 'Sweater, peppermint'), (SO + 'still-sweater-coquito.jpg', 'Sweater, coquito'),
   (SO + 'still-receipt-coquito.jpg', 'Receipt, coquito'), (SO + 'still-receipt-sorrel.jpg', 'Receipt, sorrel'), (SO + 'still-chat.jpg', 'Group chat')]),
 ('Mirror and sky', [(SO + f'mirror-{k}.jpg', k.replace('pair-', '').replace('-', ' and ').title()) for k in
   ['coquito', 'bayleaf', 'dulce', 'peppermint', 'sorrel', 'pair-dulce-peppermint', 'pair-coquito-sorrel', 'pair-bayleaf-dulce']]),
]
W = 1000; CREAM = (250, 246, 238); INK = (42, 21, 8); MUTE = (130, 105, 85); IW = W - 100
def caption(key):
    if key in cap: return cap[key]
    if key.startswith('mirror-pair'): return 'Christmas, sky high.'
    if key.startswith('mirror'): return "We're not saying it's heaven in a cup..."
    return ''
def cover():
    p = Image.new('RGB', (W, 1000), (30, 74, 55)); d = ImageDraw.Draw(p)
    lg = Image.open('../../brand/assets/kafneo/logo/logo-cream.png').convert('RGBA'); lg.thumbnail((180, 230)); p.paste(lg, ((W - lg.width) // 2, 170), lg)
    d.text((W // 2, 520), 'Christmas at Kafneo', font=FR(78), fill=CREAM, anchor='mm'); d.text((W // 2, 595), 'Post lookbook', font=F(36, 600), fill=(233, 201, 143), anchor='mm')
    d.text((W // 2, 690), 'Every feed post, clip, carousel and menu screen, with its caption.', font=F(23, 500), fill=CREAM, anchor='mm')
    d.text((W // 2, 730), 'The files to post are in the folders next to this PDF.', font=F(23, 500), fill=CREAM, anchor='mm'); return p
def head(title):
    p = Image.new('RGB', (W, 280), CREAM); d = ImageDraw.Draw(p); d.text((50, 140), title, font=FR(64), fill=INK, anchor='lm'); d.rectangle((50, 196, 170, 202), fill=(181, 31, 59)); return p
def card(path, label, key):
    im = Image.open(path).convert('RGB'); im = im.resize((IW, int(im.height * IW / im.width)), Image.LANCZOS)
    c = caption(key); p = Image.new('RGB', (W, im.height + 170), CREAM); p.paste(im, (50, 50)); d = ImageDraw.Draw(p)
    d.text((50, im.height + 80), label, font=F(28, 800), fill=INK); d.text((50, im.height + 120), ('Caption: ' + c) if c else '', font=F(22, 500), fill=MUTE); return p
pages = [cover()]
for title, items in sections:
    pages.append(head(title))
    for path, label in items: pages.append(card(path, label, os.path.basename(path)[:-4].replace('kafneo-xmas-', '')))
pages.append(head('Carousel'))
st = Image.open(O + 'kafneo-xmas-carousel.png').convert('RGB'); st = st.resize((IW, int(st.height * IW / st.width)), Image.LANCZOS)
p = Image.new('RGB', (W, st.height + 170), CREAM); p.paste(st, (50, 50)); d = ImageDraw.Draw(p)
d.text((50, st.height + 80), 'The whole swipe: seven slides at 1080 x 1350', font=F(28, 800), fill=INK); d.text((50, st.height + 120), 'Caption: ' + cap.get('carousel-1', ''), font=F(22, 500), fill=MUTE); pages.append(p)
for i in range(1, 8): pages.append(card(O + f'kafneo-xmas-carousel-{i}.jpg', f'Slide {i}', 'x'))
pages.append(head('This or that carousel'))
for i in range(1, 8): pages.append(card(f'out/thisorthat/slide-{i}.jpg', f'Slide {i}', 'x'))
pages.append(head('Short clips (silent, one frame shown)'))
clips = sorted(f for f in os.listdir(LB) if f.startswith('_clip'))
for i in range(0, len(clips), 2):
    p = Image.new('RGB', (W, 580), CREAM); d = ImageDraw.Draw(p)
    for j, f in enumerate(clips[i:i + 2]):
        im = Image.open(LB + f).convert('RGB').resize((440, 440)); x = 50 + j * 460; p.paste(im, (x, 30)); n = f[1:-4]
        d.text((x, 492), n.replace('clip-', '').replace('-', ' ').capitalize(), font=F(23, 800), fill=INK)
        c = cap.get(n, '')
        if c: d.text((x, 526), c[:46] + ('...' if len(c) > 46 else ''), font=F(18, 500), fill=MUTE)
    pages.append(p)
pages.append(head('Main menu screen (1280 x 720)'))
pages.append(card(O + 'kafneo-xmas-board.jpg', 'Full menu board', 'x'))
for k in ['coquito', 'bayleaf', 'dulce', 'peppermint', 'sorrel', 'lineup']: pages.append(card(O + f'kafneo-xmas-feature-{k}.jpg', f'Feature: {k.title()}', 'x'))
pages.append(head('Print table menu'))
pages.append(card('../kafneo-xmas-menu/out/kafneo-xmas-table-menu_FINAL_no-prices_preview.jpg', 'Table menu, US Letter (prices go in once confirmed)', 'x'))
out = LB + 'Kafneo-Christmas-Post-Lookbook.pdf'
# PIL writes each page as a JPEG inside the PDF; drop quality until it fits one Drive upload
pages = [p.resize((int(p.width * .8), int(p.height * .8)), Image.LANCZOS) for p in pages]  # 800 px wide still reads fine on a phone
for q in (70, 60, 50, 42, 36, 30):
    pages[0].save(out, save_all=True, append_images=pages[1:], resolution=120, quality=q)
    if os.path.getsize(out) < 3.0e6: break
print(len(pages), 'pages', round(os.path.getsize(out) / 1e6, 2), 'MB at quality', q)
