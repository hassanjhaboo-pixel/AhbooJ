"""4:5 background for the bundle post: right side of the pairing photo, wall colour extended up for the type."""
import numpy as np
from PIL import Image
im = Image.open('src/ai/pairing-scene.jpg').convert('RGB'); w, h = im.size
crop = im.crop((int(w*.345), 0, int(w*.975), h)); crop = crop.resize((1080, round(crop.height*1080/crop.width)), Image.LANCZOS)
H = 1350; top = H - crop.height
c = np.asarray(crop).astype(np.float32); row = c[:12].mean((0, 1))
bg = np.empty((H, 1080, 3), np.float32); bg[:] = row
m = np.clip(np.arange(crop.height) / 60, 0, 1); m = (m*m*(3-2*m))[:, None, None]
bg[top:] = c * m + row * (1 - m)
Image.fromarray(bg.clip(0, 255).astype(np.uint8)).save('cut/bundle-post-bg.jpg', quality=95)
