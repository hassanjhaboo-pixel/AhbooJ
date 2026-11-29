"""Cut a warm-toned subject (cream ceramics, foam, whipped cream) off a white or near-white background.
Background and light shadows = pixels connected to the border that are light and only slightly warm.
They become a translucent dark-brown shadow (or nothing with --noshadow); the cream subject stays opaque.
usage: python3 -I cutout_warm.py in.jpg out.png [--warm 22] [--light 165] [--edge 3] [--max 1400] [--noshadow]
The fill stops at crisp edges (gradient above --edge), so soft shadows go but the cup outline holds."""
import sys
import numpy as np
from PIL import Image, ImageDraw, ImageFilter
a = sys.argv[1:]; src, out = a[0], a[1]
opt = lambda k, d: float(a[a.index(k) + 1]) if k in a else d
warm, light, mx = opt('--warm', 22), opt('--light', 165), int(opt('--max', 1400))
im = Image.open(src).convert('RGB'); x = np.asarray(im).astype(np.float32); h, w, _ = x.shape
L = x.mean(2); rb = x[..., 0] - x[..., 2]
gy, gx = np.gradient(np.asarray(Image.fromarray(L.astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.2))).astype(np.float32))
grad = np.hypot(gx, gy); edge = np.asarray(Image.fromarray(((grad > opt('--edge', 3.0)) * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(5))) > 0
cand = (((rb < warm) & (L > light)) | (L > 250)) & ~edge
m = Image.fromarray((cand * 255).astype(np.uint8)).copy()
for s in [(0, 0), (w - 1, 0), (0, h - 1), (w - 1, h - 1), (w // 2, 0), (w // 2, h - 1), (0, h // 2), (w - 1, h // 2)]:
    if m.getpixel(s) == 255: ImageDraw.floodfill(m, s, 128)
bg = np.array(m) == 128
sh = 0.0 if '--noshadow' in a else np.clip((252 - L) / 252 * 2.2, 0, .55)
alpha = np.where(bg, sh, 1.0)
rgb = np.where(bg[..., None], np.array([30, 15, 6], np.float32), x)
al = Image.fromarray((alpha * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.0))
o = Image.fromarray(rgb.astype(np.uint8)); o.putalpha(al)
bb = al.point(lambda v: 255 if v > 24 else 0).getbbox(); p = 10
o = o.crop((max(bb[0] - p, 0), max(bb[1] - p, 0), min(bb[2] + p, w), min(bb[3] + p, h))); o.thumbnail((mx, mx)); o.save(out); print(out, o.size)
# keep only the main subject (drops speckles and detached floor shadows); --keepshadow-blobs to skip
if '--keepall' not in a:
    o = Image.open(out).convert('RGBA'); A = np.array(o)
    mk = Image.fromarray(((A[..., 3] > 140) * 255).astype(np.uint8)).copy(); W2, H2 = mk.size
    ys, xs = np.nonzero(A[..., 3] > 240); i = len(ys) // 2; seed = (int(xs[np.argsort(ys)][i]), int(np.sort(ys)[i]))
    ImageDraw.floodfill(mk, seed, 128); main = np.asarray(mk.filter(ImageFilter.MaxFilter(15))) == 128
    near = np.asarray(Image.fromarray((main * 255).astype(np.uint8)).filter(ImageFilter.MaxFilter(41))) > 0
    A[..., 3] = np.where(near, A[..., 3], 0); o = Image.fromarray(A); o = o.crop(o.getbbox()); o.save(out); print(' cleaned', o.size)
