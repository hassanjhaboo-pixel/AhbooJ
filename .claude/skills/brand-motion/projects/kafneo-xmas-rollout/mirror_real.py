# Finishes the in-camera mirror photos from Gemini: square crop, logo, name and line, plus a slow 6 s push-in clip.
# python3 mirror_real.py [key ...]   (photos live in brand/assets/kafneo/scenes/mirrors/real/mirror_<key>.jpg)
import os, sys, math, subprocess
from PIL import Image, ImageDraw, ImageFilter
import mirror as M
REAL = os.path.join(M.K, 'scenes', 'mirrors', 'real')
# key: (crop centre x, crop centre y as shares of the photo, zoom, logo on light?, drink for the name and line or None for pairs)
CROP = {'sorrel': (.505, .5, 1.0, False, 'sorrel'),
        'sorrelmatcha': (.5, .5, 1.0, False, 'sorrelmatcha'),
        'peppermint': (.47, .5, 1.05, False, 'peppermint'),
        'pair_sorrelmatcha_sorrel': (.5, .5, 1.0, False, None),
        'pair_sorrel_dulce': (.47, .52, 1.07, False, None),
        'coquito': (.47, .52, 1.04, False, 'coquito'),
        'bayleaf': (.5, .5, 1.0, False, 'bayleaf'),
        'pair_coquito_bayleaf': (.51, .52, 1.04, False, None)}
NAME = dict(M.NAME, sorrelmatcha='Sorrel Matcha', peppermint='Peppermint\nMocha', bayleaf='Brown Sugar\nBay Leaf Latte')  # two lines where the reflection sits close
LINES = dict(M.LINES, sorrelmatcha='ruby sorrel under matcha green.')
def frame(key, push=1.0):
    im = Image.open(os.path.join(REAL, f'mirror_{key}.jpg')).convert('RGB'); w, h = im.size
    fx, fy, zoom, light, drink = CROP[key]
    cs = min(w, h) / (zoom * push); cx = min(max(fx * w, cs / 2), w - cs / 2); cy = min(max(fy * h, cs / 2), h - cs / 2)
    im = im.crop((int(cx - cs / 2), int(cy - cs / 2), int(cx + cs / 2), int(cy + cs / 2))).resize((M.S, M.S), Image.LANCZOS).convert('RGBA')
    lg = Image.open(os.path.join(M.K, 'logo', 'logo-on-light.png' if light else 'logo-cream.png')).convert('RGBA'); lg.thumbnail((92, 120))
    lx, ly = M.S - lg.width - 52, 46
    if not light:   # a soft shadow so the cream logo holds on white cloud
        sh = Image.new('RGBA', im.size, (0, 0, 0, 0)); sh.paste(Image.new('RGBA', lg.size, (20, 10, 4, 150)), (lx, ly), lg)
        im.alpha_composite(sh.filter(ImageFilter.GaussianBlur(7)))
    im.alpha_composite(lg, (lx, ly))
    if drink:
        ink = (42, 21, 8) if light else (250, 246, 238)
        sh = Image.new('RGBA', im.size, (0, 0, 0, 0)); sd = ImageDraw.Draw(sh)
        ny = M.S - 116 - 52 * NAME[drink].count('\n')
        sd.multiline_text((58, ny + 4), NAME[drink], font=M.FR(46), spacing=6, fill=(20, 10, 4, 130)); sd.text((60, M.S - 54), LINES[drink], font=M.FG(26, 600), fill=(20, 10, 4, 130))
        im.alpha_composite(sh.filter(ImageFilter.GaussianBlur(8)))
        d = ImageDraw.Draw(im); d.multiline_text((56, ny), NAME[drink], font=M.FR(46), spacing=6, fill=ink); d.text((58, M.S - 58), LINES[drink], font=M.FG(26, 600), fill=ink)
    return im.convert('RGB')
if __name__ == '__main__':
  for key in (sys.argv[1:] or CROP):
      frame(key).save(os.path.join(M.OUT, f'mirror-real-{key}.jpg'), quality=94); print('still', key)
      out = os.path.join(M.OUT, f'clip-mirror-real-{key}.mp4')
      p = subprocess.Popen(['ffmpeg', '-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{M.S}x{M.S}', '-r', '30', '-i', '-',
                            '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '17', '-movflags', '+faststart', out], stdin=subprocess.PIPE)
      for i in range(180):
          e = .5 - math.cos(math.pi * i / 179) / 2
          p.stdin.write(frame(key, 1.0 + .06 * e).tobytes())
      p.stdin.close(); p.wait(); print('clip', key)
