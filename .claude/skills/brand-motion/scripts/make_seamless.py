"""Make an almost-seamless pattern tile truly seamless without ghosting.

How it works: F = the tile rolled by half its size, so F's outer edges wrap perfectly (its seam sits in the
middle). We keep the original O in the middle and F around the border, and switch between them along
minimum-difference paths that run through background where O and F agree, so no motif is cut or doubled.

usage: python3 -I make_seamless.py in.jpg out.png
"""
import sys
import numpy as np
from PIL import Image

O = np.asarray(Image.open(sys.argv[1]).convert('RGB')).astype(np.float32)
h, w, _ = O.shape
F = np.roll(np.roll(O, h // 2, 0), w // 2, 1)
cost = np.abs(O - F).sum(2) + 1.0

def vpath(c):
    """min-cost top-to-bottom path through c (rows x cols); returns column index per row"""
    r, k = c.shape
    acc = c.copy(); back = np.zeros((r, k), np.int8)
    for y in range(1, r):
        p = acc[y - 1]
        left = np.r_[np.inf, p[:-1]]; right = np.r_[p[1:], np.inf]
        stack = np.vstack([left, p, right]); i = stack.argmin(0)
        acc[y] += stack[i, np.arange(k)]; back[y] = i - 1
    x = np.empty(r, int); x[-1] = acc[-1].argmin()
    for y in range(r - 1, 0, -1): x[y - 1] = np.clip(x[y] + back[y, x[y]], 0, k - 1)
    return x

a, b = int(w * 0.12), int(w * 0.36)
L = vpath(cost[:, a:b]) + a
R = vpath(cost[:, w - b:w - a]) + (w - b)
a2, b2 = int(h * 0.12), int(h * 0.36)
T = vpath(cost[a2:b2, :].T) + a2
B = vpath(cost[h - b2:h - a2, :].T) + (h - b2)

yy, xx = np.mgrid[0:h, 0:w]
inside = (xx > L[yy]) & (xx < R[yy]) & (yy > T[xx]) & (yy < B[xx])
out = np.where(inside[..., None], O, F).clip(0, 255).astype(np.uint8)
Image.fromarray(out).save(sys.argv[2])
e = out.astype(float)
print(sys.argv[2], 'edge mismatch L/R %.1f T/B %.1f' % (np.abs(e[:, 0] - e[:, -1]).mean(), np.abs(e[0] - e[-1]).mean()),
      'path cost %.1f' % (cost[inside ^ np.roll(inside, 1, 1)].mean()))
