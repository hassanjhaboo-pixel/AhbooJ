"""AI renders on green -> clean cutouts: rembg alpha (cut/ai-*.png), green spill removed, sorrel grade, trimmed.
The glaze drops are split into one file per drop so each can float on its own."""
import cv2, numpy as np
from PIL import Image
from posts import grade
def despill(rgb):
    a = rgb.astype(np.int16); r, g, b = a[..., 0], a[..., 1], a[..., 2]
    a[..., 1] = np.minimum(g, np.maximum(r, b)); return a.clip(0, 255).astype(np.uint8)
for f in ['hero-slice-out', 'hero-whole', 'glaze-drops', 'single-slice']:
    al = np.asarray(Image.open(f'cut/ai-{f}.png').getchannel('A'))
    al = np.where(al < 14, 0, al).astype(np.uint8)
    al = cv2.erode(al, np.ones((3, 3), np.uint8))                       # drop the green fringe
    rgb = despill(np.asarray(grade(Image.open(f'src/ai/{f}.jpg'))))
    im = Image.fromarray(np.dstack([rgb, al]))
    if f != 'glaze-drops':
        im.crop(im.getbbox()).save(f'cut/g-ai-{f}.png'); print(f, im.getbbox()); continue
    n, lab, st, _ = cv2.connectedComponentsWithStats((al > 40).astype(np.uint8))
    k = 0
    for i in np.argsort(-st[1:, 4]) + 1:
        if st[i, 4] < 2000: continue
        x, y, w, h = st[i, :4]; m = (lab == i)
        one = np.dstack([rgb, np.where(m, al, 0)]).astype(np.uint8)[max(0, y - 4):y + h + 4, max(0, x - 4):x + w + 4]
        k += 1; Image.fromarray(one).save(f'cut/g-drop-{k}.png'); print('drop', k, w, h)
