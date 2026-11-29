"""Cut a subject off a plain light background and keep its shadow as translucent dark brown.

usage: python3 -I cutout_shadow.py in.jpg out.png [--tol 0.16] [--max 1200] [--center]
  --tol     how close (in normalised colour) a pixel must be to the background to count as background/shadow
  --noshadow drop the shadow entirely (floating pieces that will move)
  --pockets also clear enclosed gaps that are pure background colour
  --center  also clear an enclosed background region at the image centre (wreaths, rings)
"""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter

args = sys.argv[1:]
src, out = args[0], args[1]
tol = float(args[args.index('--tol') + 1]) if '--tol' in args else 0.16
mx = int(args[args.index('--max') + 1]) if '--max' in args else 1200
SHADOW = np.array([30, 15, 6], np.float32)  # Kafneo darkest brown family

a = np.asarray(Image.open(src).convert('RGB')).astype(np.float32)
h, w, _ = a.shape
c = np.concatenate([a[:20, :20], a[:20, -20:], a[-20:, :20], a[-20:, -20:]]).reshape(-1, 3)
bg = np.median(c, 0); Lbg = bg.mean()
L = a.mean(2)
cand = (np.abs(a / np.maximum(L[..., None], 1) - bg / Lbg).max(2) < tol) & (L > 70)
m = Image.fromarray((cand * 255).astype(np.uint8)).copy()
seeds = [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1), (w // 2, 0), (w // 2, h - 1), (0, h // 2), (w - 1, h // 2)]
if '--center' in args: seeds.append((w // 2, h // 2))
for s in seeds:
    if m.getpixel(s) == 255: ImageDraw.floodfill(m, s, 128)
bgm = np.array(m) == 128
if '--pockets' in args:  # enclosed gaps of pure background (between spirals, between scattered pieces)
    spread = a.max(2) - a.min(2)
    bgm |= (np.array(m) == 255) & (L > Lbg - 10) & (spread < 12)
alpha = np.where(bgm, 0.0 if '--noshadow' in args else np.clip((Lbg - L) / Lbg * 1.8, 0, 0.5), 1.0)
rgb = np.where(bgm[..., None], SHADOW, a)
al = Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.7))
im = Image.fromarray(rgb.clip(0, 255).astype(np.uint8)); im.putalpha(al)
sub = Image.fromarray(((~bgm) * 255).astype(np.uint8)).getbbox()
sh = al.point(lambda v: 255 if v > 15 else 0).getbbox() or sub
p = 30
bb = (max(min(sub[0], sh[0]) - p, 0), max(min(sub[1], sh[1]) - p, 0), min(max(sub[2], sh[2]) + p, w), min(max(sub[3], sh[3]) + p, h))
im = im.crop(bb); im.thumbnail((mx, mx)); im.save(out)
print(out, im.size, 'bg', bg.round().tolist())
