"""grade the rembg cutouts with the same sorrel grade and trim them to their edges: cut/g-*.png"""
import numpy as np
from PIL import Image
from posts import grade
for f in ['overhead', 'overhead-2', 'slice-lift', 'slice-lift-2', 'side-layers']:
    c = Image.open(f'cut/{f}.png').convert('RGBA')
    g = grade(Image.open(f'src/{f}.jpg')).convert('RGBA'); g.putalpha(c.getchannel('A'))
    a = np.asarray(c.getchannel('A')); a = np.where(a < 12, 0, a).astype(np.uint8); g.putalpha(Image.fromarray(a))
    g.crop(g.getbbox()).save(f'cut/g-{f}.png'); print(f, g.getbbox())
