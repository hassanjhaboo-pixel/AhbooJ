"""AI cutout with rembg (BiRefNet). Best default for photos and Gemini renders.
usage: python3 cutout_ai.py in.jpg out.png [--model birefnet-general] [--max 1400]
Run with NO_PROXY= no_proxy= the first time so the model download goes through the proxy."""
import sys
from PIL import Image
from rembg import new_session, remove
a = sys.argv[1:]; src, out = a[0], a[1]
model = a[a.index('--model') + 1] if '--model' in a else 'birefnet-general'
mx = int(a[a.index('--max') + 1]) if '--max' in a else 1400
im = remove(Image.open(src).convert('RGB'), session=new_session(model), post_process_mask=True)
im = im.crop(im.getchannel('A').point(lambda v: 255 if v > 12 else 0).getbbox()); im.thumbnail((mx, mx)); im.save(out); print(out, im.size)
