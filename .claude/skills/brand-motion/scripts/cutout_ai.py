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
# --despill: pull back green cast from a green-screen background (g capped at the mean of r and b, blended by how green the pixel leans)
if '--despill' in a:
    import numpy as np
    x = np.array(Image.open(out).convert('RGBA')).astype(np.float32); r, g, b = x[..., 0], x[..., 1], x[..., 2]
    lim = (r + b) / 2 + 6; x[..., 1] = np.where(g > lim, lim + (g - lim) * 0.15, g)
    Image.fromarray(x.clip(0, 255).astype(np.uint8)).save(out); print(' despilled')
# --despill-blue: the same for a blue-screen background (b capped at the mean of r and g)
if '--despill-blue' in a:
    import numpy as np
    x = np.array(Image.open(out).convert('RGBA')).astype(np.float32); r, g, b = x[..., 0], x[..., 1], x[..., 2]
    lim = (r + g) / 2 + 6; x[..., 2] = np.where(b > lim, lim + (b - lim) * 0.15, b)
    Image.fromarray(x.clip(0, 255).astype(np.uint8)).save(out); print(' blue despilled')
