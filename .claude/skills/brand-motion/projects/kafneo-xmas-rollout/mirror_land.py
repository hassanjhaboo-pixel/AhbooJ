# Landscape (1920x1080) versions of the real mirror posts and their 6 s push-in clips.
# The square Gemini photo sits in the middle; the sky is carried out to the sides by reflecting the photo's own edges,
# softened more the further it gets from the seam, so the join has no visible line.
# python3 mirror_land.py [key ...]
import os, sys, math, subprocess
import numpy as np, cv2
from PIL import Image, ImageDraw, ImageFilter
import mirror as M, mirror_real as R
W, H = 1920, 1080
LEAF = {'bayleaf': (.78, .8), 'sorrel': (.78, .4), 'sorrelmatcha': (.86, .14), 'pair_sorrel_dulce': (.88, .12), 'peppermint': (.9, .12)}   # (x from, y to) as shares of the crop: the palm frond / lawn corner, painted out, clear of the jars
BAND = {}   # share of the photo width used as the sky strip on each side, per photo if a jar or frond sits close to an edge
def base(key):
    """3840x2160 background: the photo plus reflected, softened sky on both sides."""
    im = Image.open(os.path.join(R.REAL, f'mirror_{key}.jpg')).convert('RGB'); w, h = im.size
    fx, fy, zoom, light, drink = R.CROP[key]
    ch = h / zoom; cw = min(w, ch * 16 / 9)
    cx = min(max(fx * w, cw / 2), w - cw / 2); cy = min(max(fy * h, ch / 2), h - ch / 2)
    im = im.crop((int(cx - cw / 2), int(cy - ch / 2), int(cx + cw / 2), int(cy + ch / 2)))
    im = im.resize((round(im.width * 2160 / im.height), 2160), Image.LANCZOS)
    if key in LEAF:
        u = np.asarray(im).copy(); r, g, b_ = [u[..., i].astype(int) for i in range(3)]
        m = (((g > b_) & (g * 1.05 >= r)) | ((b_ < r + 12) & (r + g + b_ < 560)) if key == 'sorrel' else ((g > b_) & (g * 1.05 >= r))).astype(np.uint8) * 255; x0, y1 = LEAF[key]; m[:, :int(u.shape[1] * x0)] = 0; m[int(u.shape[0] * y1):] = 0
        m = cv2.dilate(m, np.ones((21, 21), np.uint8)); u = cv2.inpaint(u, m, 30, cv2.INPAINT_TELEA)
        sm = cv2.GaussianBlur(u, (0, 0), 30); k3 = (cv2.GaussianBlur(m, (0, 0), 12).astype(np.float32) / 255)[..., None]
        im = Image.fromarray((u * (1 - k3) + sm * k3).astype(np.uint8))
    a = np.asarray(im).astype(np.float32); pw = a.shape[1]; L = (2 * W - pw) // 2; Rr = 2 * W - pw - L
    band = max(60, int(pw * BAND.get(key, .06)))
    def side(strip, n):          # stretch a thin sky strip at the photo's edge out to n px, mirrored so the seam matches
        u = np.ascontiguousarray(strip.astype(np.uint8)); r, g, b_ = [u[..., i].astype(int) for i in range(3)]
        leaf = ((g > b_) & (g * 1.05 >= r)).astype(np.uint8) * 255     # palm frond or grass: not sky, so paint it out of the strip
        if leaf.any(): u = cv2.inpaint(u, cv2.dilate(leaf, np.ones((15, 15), np.uint8)), 25, cv2.INPAINT_TELEA)
        st = Image.fromarray(u[:, ::-1]).resize((n, a.shape[0]), Image.BICUBIC)
        return np.asarray(st.filter(ImageFilter.GaussianBlur(70))).astype(np.float32)
    lf = side(a[:, :band], L)[:, ::-1]; rt = side(a[:, -band:][:, ::-1], Rr)
    full = np.concatenate([lf, a, rt], 1)
    near = np.concatenate([np.pad(a, ((0, 0), (L, Rr), (0, 0)), mode='symmetric')[:, :L], a, np.pad(a, ((0, 0), (L, Rr), (0, 0)), mode='symmetric')[:, L + pw:]], 1)
    x = np.arange(2 * W); d = np.maximum(L - x, x - (L + pw))
    k = np.clip(d / 90, 0, 1)[None, :, None]          # first 90 px outside the photo blend from its own mirrored edge to the soft sky
    out = near * (1 - k) + full * k
    seam = np.clip((d + 50) / 100, 0, 1)[None, :, None]
    soft = np.asarray(Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(10))).astype(np.float32)
    out = out * (1 - seam) + soft * seam
    return Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)), light, drink
def dress(im, light, drink):
    im = im.convert('RGBA')
    lg = Image.open(os.path.join(M.K, 'logo', 'logo-on-light.png' if light else 'logo-cream.png')).convert('RGBA'); lg.thumbnail((104, 136))
    lx, ly = W - lg.width - 64, 52
    if not light:
        sh = Image.new('RGBA', im.size, (0, 0, 0, 0)); sh.paste(Image.new('RGBA', lg.size, (20, 10, 4, 150)), (lx, ly), lg)
        im.alpha_composite(sh.filter(ImageFilter.GaussianBlur(7)))
    im.alpha_composite(lg, (lx, ly))
    if drink:
        name = R.NAME[drink].replace('\n', ' ') if drink != 'bayleaf' else R.NAME[drink]
        ink = (42, 21, 8) if light else (250, 246, 238)
        ny = H - 136 - 60 * name.count('\n')
        sh = Image.new('RGBA', im.size, (0, 0, 0, 0)); sd = ImageDraw.Draw(sh)
        sd.multiline_text((74, ny + 4), name, font=M.FR(54), spacing=8, fill=(20, 10, 4, 130)); sd.text((76, H - 66), R.LINES[drink], font=M.FG(30, 600), fill=(20, 10, 4, 130))
        im.alpha_composite(sh.filter(ImageFilter.GaussianBlur(9)))
        d = ImageDraw.Draw(im); d.multiline_text((72, ny), name, font=M.FR(54), spacing=8, fill=ink); d.text((74, H - 70), R.LINES[drink], font=M.FG(30, 600), fill=ink)
    return im.convert('RGB')
def at(b, push):
    cw, ch = 2 * W / push, 2 * H / push
    return b.crop((int(W - cw / 2), int(H - ch / 2), int(W + cw / 2), int(H + ch / 2))).resize((W, H), Image.LANCZOS)
if __name__ == '__main__':
    os.makedirs(os.path.join(M.OUT, 'landscape'), exist_ok=True)
    for key in ([k for k in sys.argv[1:] if not k.startswith('--')] or R.CROP):
        b, light, drink = base(key)
        dress(at(b, 1.0), light, drink).save(os.path.join(M.OUT, 'landscape', f'mirror-real-{key}-1920x1080.jpg'), quality=94)
        if '--still' in sys.argv: continue
        out = os.path.join(M.OUT, 'landscape', f'clip-mirror-real-{key}-1920x1080.mp4')
        p = subprocess.Popen(['ffmpeg', '-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', '30', '-i', '-',
                              '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '17', '-movflags', '+faststart', out], stdin=subprocess.PIPE)
        for i in range(180):
            e = .5 - math.cos(math.pi * i / 179) / 2
            p.stdin.write(dress(at(b, 1.0 + .06 * e), light, drink).tobytes())
        p.stdin.close(); p.wait(); print('clip', key, flush=True)
