# Storyboard sheets for the TV loop: every shot on offer, lettered, and the recommended running order.
# python3 storyboard.py  ->  out/screens/storyboard-options.jpg and out/screens/storyboard-recommended.jpg
import os, subprocess, io
from PIL import Image, ImageDraw
import mirror as M
HERE = os.path.dirname(os.path.abspath(__file__)); SC = os.path.join(HERE, 'out/screens/1080p'); CL = os.path.join(HERE, 'out/social/landscape')
CREAM, INK, RED, PINE, MUTE = (250, 246, 238), (42, 21, 8), (181, 31, 59), (30, 90, 67), (110, 86, 64)
S_ = lambda f, n: ('still', os.path.join(SC, f), n, 7)
C_ = lambda f, n: ('clip', os.path.join(CL, f'clip-{f}-1920x1080.mp4'), n, None)
OPT = [S_('01-kafneo-xmas-lineup-1920x1080.png', 'Line-up'), S_('02-kafneo-xmas-board-1920x1080.png', 'Line-up with names'),
  S_('03-kafneo-xmas-coquito-1920x1080.png', 'Coquito Latte'), S_('04-kafneo-xmas-bayleaf-1920x1080.png', 'Bay Leaf Latte'),
  S_('05-kafneo-xmas-dulce-1920x1080.png', 'Cinnamon Dulce Latte'), S_('06-kafneo-xmas-peppermint-1920x1080.png', 'Peppermint Mocha'),
  S_('07-kafneo-xmas-sorrel-1920x1080.png', 'Sorrel Spritzer'), S_('08-kafneo-xmas-sorrelmatcha-1920x1080.png', 'Sorrel Matcha'),
  C_('cant-decide-sorrel', "Can't decide, lands on Sorrel"), C_('cant-decide-peppermint', "Can't decide, lands on Peppermint"),
  C_('hot-or-iced-coquito', 'Hot or iced, Coquito'), C_('hot-or-iced-bayleaf', 'Hot or iced, Bay Leaf'),
  C_('hot-or-iced-dulce', 'Hot or iced, Dulce'), C_('hot-or-iced-peppermint', 'Hot or iced, Peppermint'),
  C_('scratch-bayleaf', 'Scratch card, Bay Leaf'), C_('scratch-dulce', 'Scratch card, Dulce'), C_('scratch-sorrel', 'Scratch card, Sorrel'),
  C_('window-coquito', 'Foggy window, Coquito'), C_('window-peppermint', 'Foggy window, Peppermint'),
  C_('five-drinks', 'Five drinks, one by one'), C_('sorrel-matcha', 'Sorrel Matcha, layer by layer'),
  C_('weird-coffee', 'Weird coffee, Peppermint'), C_('horror-movies', 'Christmas horror movies, Coquito'), C_('ornament-jar', 'Ornament jar, Sorrel'),
  C_('tier-list', 'Tier list (asks for comments)'), C_('dear-santa', 'Dear Santa (asks to forward)'), C_('chat', 'Group chat'),
  C_('receipt-coquito', 'Receipt, Coquito'), C_('download-lineup', 'Download, line-up'), C_('download-dulce', 'Download, Dulce'),
  C_('download-peppermint', 'Download, Peppermint')]
LET = [chr(65 + i) if i < 26 else 'A' + chr(65 + i - 26) for i in range(len(OPT))]
# ---- EDIT HERE: the recommended order, by letter (stills hold 7 s unless a number follows) ----
REC = ['A6', 'B9', 'C', 'I', 'D', 'O', 'E', 'M', 'F', 'S', 'G', 'T', 'H', 'U', 'B8', 'V', 'W']
def dur(path): return float(subprocess.check_output(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', path]))
def grab(path, t, w):
    b = subprocess.check_output(['ffmpeg', '-v', 'error', '-ss', f'{t:.2f}', '-i', path, '-frames:v', '1', '-f', 'image2pipe', '-vcodec', 'png', '-'])
    im = Image.open(io.BytesIO(b)).convert('RGB'); return im.resize((w, w * 9 // 16), Image.LANCZOS)
def thumb(o, w, at=.6):
    k, p = o[0], o[1]
    if k == 'still': return Image.open(p).convert('RGB').resize((w, w * 9 // 16), Image.LANCZOS)
    return grab(p, dur(p) * at, w)
def card_sheet():
    cw, fw, cols = 1060, 320, 3; ch = 70 + fw * 9 // 16 + 30
    rows = -(-len(OPT) // cols); sh = Image.new('RGB', (40 + cols * (cw + 30), 190 + rows * (ch + 26)), CREAM); d = ImageDraw.Draw(sh)
    d.text((40, 40), 'TV loop: every shot on offer', font=M.FR(64), fill=INK)
    d.text((42, 120), 'Stills hold about 7 s with a slow push-in. Clips show three moments: start, middle, end. Mirror clips left out, as asked.', font=M.FG(28, 600), fill=MUTE)
    for i, o in enumerate(OPT):
        x, y = 40 + (i % cols) * (cw + 30), 190 + (i // cols) * (ch + 26)
        d.rounded_rectangle((x, y, x + cw, y + ch), 18, fill=(255, 255, 255), outline=(225, 212, 190), width=2)
        d.text((x + 22, y + 14), LET[i], font=M.FR(44), fill=RED)
        info = 'still, 7 s' if o[0] == 'still' else f'clip, {dur(o[1]):.1f} s'
        d.text((x + 100, y + 18), o[2], font=M.FG(30, 800), fill=INK); d.text((x + cw - 22, y + 22), info, font=M.FG(24, 600), fill=MUTE, anchor='ra')
        fy = y + 70
        if o[0] == 'still': sh.paste(thumb(o, fw * 2 + 10), (x + 20, fy - 0)) if False else sh.paste(thumb(o, fw), (x + 20, fy))
        else:
            for j, a in enumerate((.12, .5, .93)): sh.paste(grab(o[1], dur(o[1]) * a, fw), (x + 20 + j * (fw + 20), fy))
    return sh
def rec_sheet():
    pw, cols = 560, 5; ph = pw * 9 // 16; cell = ph + 96
    rows = -(-len(REC) // cols); sh = Image.new('RGB', (40 + cols * (pw + 30), 230 + rows * (cell + 20)), CREAM); d = ImageDraw.Draw(sh)
    total = 0; items = []
    for r in REC:
        L = r.rstrip('0123456789'); n = r[len(L):]; o = OPT[LET.index(L)]
        s = float(n) if n else (7 if o[0] == 'still' else dur(o[1])); total += s; items.append((L, o, s))
    total -= .6 * (len(REC) - 1)
    d.text((40, 40), 'TV loop: recommended order', font=M.FR(64), fill=INK)
    d.text((42, 120), f'{len(REC)} shots, about {int(total // 60)} min {int(total % 60)} s, then it loops back to shot 1. Ribbon wipe between every shot.', font=M.FG(28, 600), fill=MUTE)
    d.text((42, 160), 'Each drink: its menu still, then one short video. Sorrel shows once in a clip (the spin), the scratch card is Bay Leaf.', font=M.FG(28, 600), fill=MUTE)
    for i, (L, o, s) in enumerate(items):
        x, y = 40 + (i % cols) * (pw + 30), 230 + (i // cols) * (cell + 20)
        sh.paste(thumb(o, pw, .75), (x, y)); d.rectangle((x, y, x + pw - 1, y + ph - 1), outline=(225, 212, 190), width=2)
        d.ellipse((x + 12, y + 12, x + 64, y + 64), fill=PINE); d.text((x + 38, y + 39), str(i + 1), font=M.FG(28, 800), fill=CREAM, anchor='mm')
        d.text((x, y + ph + 14), L, font=M.FR(40), fill=RED); d.text((x + 70, y + ph + 18), o[2], font=M.FG(26, 800), fill=INK)
        d.text((x + 70, y + ph + 54), f"{'still' if o[0] == 'still' else 'clip'}, {s:.1f} s", font=M.FG(22, 600), fill=MUTE)
    return sh
os.makedirs(os.path.join(HERE, 'out/screens'), exist_ok=True)
rec_sheet().save(os.path.join(HERE, 'out/screens/storyboard-recommended.jpg'), quality=90)
card_sheet().save(os.path.join(HERE, 'out/screens/storyboard-options.jpg'), quality=90)
print('ok')
