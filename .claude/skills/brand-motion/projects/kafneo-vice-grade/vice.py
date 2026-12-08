# Vice City grade for a drink photo: sunset magenta-to-orange wash in the background, teal shadows,
# neon bokeh, light bloom, and a protected subject so the drink still looks like the drink.
# python3 vice.py source.jpg out.jpg
import sys, numpy as np, cv2
src, dst = sys.argv[1], sys.argv[2]
im = cv2.cvtColor(cv2.imread(src), cv2.COLOR_BGR2RGB).astype(np.float32) / 255; H, W = im.shape[:2]
L = (im @ np.array([.2126, .7152, .0722], np.float32))[..., None]
# subject: the jar and its cream, a soft rounded box (shares of the frame), feathered
sub = np.zeros((H, W), np.float32); cv2.rectangle(sub, (int(W*.17), int(H*.2)), (int(W*.71), int(H*.82)), 1, -1)
sub = cv2.GaussianBlur(sub, (0, 0), W*.035)[..., None]; bg = 1 - sub
def curve(x, k): return 1 / (1 + np.exp(-k * (x - .5)))
def scurve(x, k=5.5): lo, hi = curve(0, k), curve(1, k); return (curve(x, k) - lo) / (hi - lo)
# 1. split tone: teal shadows, warm peach highlights
teal, peach = np.array([0, .16, .2], np.float32), np.array([.16, .05, -.02], np.float32)
out = im + (1 - L) ** 2 * teal * .9 + L ** 2 * peach * (.8 * bg + .25)
# 2. contrast and saturation (more on the background)
out = scurve(np.clip(out, 0, 1), 5.0)
g = (out @ np.array([.2126, .7152, .0722], np.float32))[..., None]
out = g + (out - g) * (1.12 + .45 * bg)
# 3. sunset wash on the background: magenta at the top, hot orange through the middle, violet low
y = np.linspace(0, 1, H)[:, None, None]
stops = [(0, (1.0, .22, .42)), (.3, (1.0, .48, .18)), (.58, (.55, .14, .68)), (1, (.04, .42, .68))]
grad = np.zeros((H, 1, 3), np.float32)
for (a, ca), (b, cb) in zip(stops, stops[1:]):
    t = np.clip((y - a) / (b - a), 0, 1); m = (y >= a) & (y <= b); grad = np.where(m, np.array(ca) * (1 - t) + np.array(cb) * t, grad)
soft = lambda a, b: np.where(b < .5, 2*a*b + a*a*(1 - 2*b), 2*a*(1 - b) + np.sqrt(np.clip(a, 0, 1))*(2*b - 1))   # soft light
out = out * (1 - .9 * bg) + soft(np.clip(out, 0, 1), grad) * (.9 * bg)
out = out * (1 - .22 * bg) + (1 - (1 - out) * (1 - grad * .5)) * (.1 * bg)                                    # a little screen for glow
out = out * (1 - .5 * bg) + scurve(np.clip(out, 0, 1), 4.0) * (.5 * bg)
# 4. neon bokeh: the small bright fairy lights turn hot pink on the left, cyan on the right
small = im.mean(2) - cv2.GaussianBlur(im.mean(2), (0, 0), 18); spot = np.clip((small - .08) / .15, 0, 1) * (im.mean(2) > .55)
spot = cv2.GaussianBlur(spot.astype(np.float32), (0, 0), 3)[..., None] * bg
xx = np.linspace(0, 1, W)[None, :, None]; neon = np.array([1, .2, .7], np.float32) * (1 - xx) + np.array([.15, .95, 1], np.float32) * xx
out = out * (1 - spot) + np.clip(neon * 1.3, 0, 1) * spot
# 5. bloom from the highlights, tinted warm pink
hi = np.clip((out.max(2, keepdims=True) - .8) / .2, 0, 1) * out
bloom = cv2.GaussianBlur(hi, (0, 0), W * .025) * .45 + cv2.GaussianBlur(hi, (0, 0), W * .008) * .3
out = 1 - (1 - out) * (1 - np.clip(bloom * np.array([1, .75, .85], np.float32), 0, 1))
# 6. haze in the far background and a violet vignette
r = np.sqrt(((xx - .5) * 1.1) ** 2 + ((y - .48) * 1.0) ** 2)
vig = np.clip((r - .35) / .5, 0, 1) ** 1.6
out = out * (1 - .55 * vig) + np.array([.18, .02, .22], np.float32) * (.55 * vig)
# 7. a touch of chromatic aberration towards the edges
sh = 4; R = np.roll(out[..., 0], sh, 1); B = np.roll(out[..., 2], -sh, 1); e = np.clip(r[..., 0] * 1.6 - .4, 0, 1)
out[..., 0] = out[..., 0] * (1 - e) + R * e; out[..., 2] = out[..., 2] * (1 - e) + B * e
cv2.imwrite(dst, cv2.cvtColor((np.clip(out, 0, 1) * 255).astype(np.uint8), cv2.COLOR_RGB2BGR), [cv2.IMWRITE_JPEG_QUALITY, 95])
print('ok', W, H)
