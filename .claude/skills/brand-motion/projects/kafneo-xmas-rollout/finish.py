"""After render.mjs: write post-ready JPGs next to each PNG and slice the carousel strip into seven 1080 x 1350 slides.
python3 finish.py"""
import os
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); O = os.path.join(HERE, 'out')
for f in sorted(os.listdir(O)):
    if f.endswith('.png') and f.startswith('kafneo-xmas-'):
        im = Image.open(os.path.join(O, f)).convert('RGB')
        if 'carousel' in f:
            n = round(im.width / im.height * 1350 / 1080); s = im.width / n
            for i in range(n):
                im.crop((round(i * s), 0, round((i + 1) * s), im.height)).resize((1080, 1350), Image.LANCZOS).save(os.path.join(O, f'kafneo-xmas-carousel-{i + 1}.jpg'), quality=92)
            print('carousel', n, 'slides')
        else:
            im.save(os.path.join(O, f[:-4] + '.jpg'), quality=92)
