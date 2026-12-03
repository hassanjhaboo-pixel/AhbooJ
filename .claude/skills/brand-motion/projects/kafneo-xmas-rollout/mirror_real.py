# Finishes the in-camera mirror photos from Gemini: square crop, logo, name and line, plus a slow 6 s push-in clip.
# python3 mirror_real.py [key ...]   (photos live in brand/assets/kafneo/scenes/mirrors/real/mirror_<key>.jpg)
import os, sys, math, subprocess
from PIL import Image, ImageDraw, ImageFilter
import mirror as M
REAL = os.path.join(M.K, 'scenes', 'mirrors', 'real')
# key: (left edge of the square crop as a share of the spare width, logo on light?)
CROP = {'sorrel': (.52, False)}
def frame(key, zoom=1.0):
    im = Image.open(os.path.join(REAL, f'mirror_{key}.jpg')).convert('RGB'); w, h = im.size; s = min(w, h)
    fx, light = CROP[key]; x0 = (w - s) * fx
    cs = s / zoom; cx, cy = x0 + s / 2, s / 2
    im = im.crop((int(cx - cs / 2), int(cy - cs / 2), int(cx + cs / 2), int(cy + cs / 2))).resize((M.S, M.S), Image.LANCZOS).convert('RGBA')
    lg = Image.open(os.path.join(M.K, 'logo', 'logo-on-light.png' if light else 'logo-cream.png')).convert('RGBA'); lg.thumbnail((92, 120))
    im.alpha_composite(lg, (M.S - lg.width - 52, 46))
    ink = (42, 21, 8) if light else (250, 246, 238)
    sh = Image.new('RGBA', im.size, (0, 0, 0, 0)); sd = ImageDraw.Draw(sh)
    sd.text((58, M.S - 112), M.NAME[key], font=M.FR(46), fill=(20, 10, 4, 130)); sd.text((60, M.S - 54), M.LINES[key], font=M.FG(26, 600), fill=(20, 10, 4, 130))
    im.alpha_composite(sh.filter(ImageFilter.GaussianBlur(8)))
    d = ImageDraw.Draw(im); d.text((56, M.S - 116), M.NAME[key], font=M.FR(46), fill=ink); d.text((58, M.S - 58), M.LINES[key], font=M.FG(26, 600), fill=ink)
    return im.convert('RGB')
for key in (sys.argv[1:] or CROP):
    frame(key).save(os.path.join(M.OUT, f'mirror-real-{key}.jpg'), quality=94); print('still', key)
    out = os.path.join(M.OUT, f'clip-mirror-real-{key}.mp4')
    p = subprocess.Popen(['ffmpeg', '-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{M.S}x{M.S}', '-r', '30', '-i', '-',
                          '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '17', '-movflags', '+faststart', out], stdin=subprocess.PIPE)
    for i in range(180):
        e = .5 - math.cos(math.pi * i / 179) / 2
        p.stdin.write(frame(key, 1.0 + .06 * e).tobytes())
    p.stdin.close(); p.wait(); print('clip', key)
