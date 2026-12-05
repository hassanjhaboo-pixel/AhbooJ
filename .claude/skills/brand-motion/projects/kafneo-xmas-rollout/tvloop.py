# One long 1920x1080 loop for the in-store screens: menu stills and the landscape clips, stitched with a ribbon wipe.
# python3 tvloop.py  ->  out/screens/kafneo-xmas-tv-loop-1920x1080.mp4 (silent, 30 fps, ends on the wipe back into the first shot)
import os, math, subprocess
import numpy as np
from PIL import Image
HERE = os.path.dirname(os.path.abspath(__file__)); W, H, FPS = 1920, 1080, 30
SC = os.path.join(HERE, 'out/screens/4K'); CL = os.path.join(HERE, 'out/social/landscape')
st = lambda n, d=7: ('still', os.path.join(SC, f'{n}-3840x2160.png'), d)
cl = lambda n: ('clip', os.path.join(CL, f'clip-{n}-1920x1080.mp4'), None)
# ---- EDIT HERE: the running order ----
ORDER = [st('01-kafneo-xmas-lineup', 6), st('02-kafneo-xmas-board', 9),
         st('03-kafneo-xmas-coquito'), cl('cant-decide-sorrel'),
         st('04-kafneo-xmas-bayleaf'), cl('mirror-real-bayleaf'),
         st('05-kafneo-xmas-dulce'), cl('hot-or-iced-dulce'),
         st('06-kafneo-xmas-peppermint'), cl('window-peppermint'),
         st('07-kafneo-xmas-sorrel'), cl('scratch-sorrel'),
         st('08-kafneo-xmas-sorrelmatcha'), cl('sorrel-matcha'), cl('mirror-real-pair_sorrelmatcha_sorrel'),
         st('02-kafneo-xmas-board', 8), cl('hot-or-iced-coquito'), cl('mirror-real-pair_coquito_bayleaf'),
         cl('weird-coffee'), cl('cant-decide-peppermint'), cl('mirror-real-peppermint'),
         cl('ornament-jar'), cl('mirror-real-pair_sorrel_dulce'), cl('horror-movies'), cl('five-drinks')]
T = 18                       # wipe length in frames (0.6 s)
BANDS = [(30, 90, 67), (181, 31, 59)]    # pine and red, alternating; a thin gold edge leads
GOLD = np.array([226, 170, 82], np.float32)
def nframes(kind, path, d):
    if kind == 'still': return round(d * FPS)
    return int(subprocess.check_output(['ffprobe', '-v', 'error', '-count_frames', '-select_streams', 'v:0', '-show_entries', 'stream=nb_read_frames', '-of', 'csv=p=0', path]).strip())
def gen(kind, path, d, n):
    if kind == 'still':
        im = Image.open(path).convert('RGB')
        for i in range(n + T):                       # a slow push-in, 4% over the shot
            z = 1 + .04 * min(i, n) / n; cw, ch = im.width / z, im.height / z
            yield np.asarray(im.resize((W, H), Image.BILINEAR, box=((im.width - cw) / 2, (im.height - ch) / 2, (im.width + cw) / 2, (im.height + ch) / 2)), np.float32)
    else:
        p = subprocess.Popen(['ffmpeg', '-v', 'error', '-i', path, '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-'], stdout=subprocess.PIPE)
        last = None
        while True:
            b = p.stdout.read(W * H * 3)
            if len(b) < W * H * 3: break
            last = np.frombuffer(b, np.uint8).reshape(H, W, 3).astype(np.float32); yield last
        while True: yield last                       # hold the last frame if a wipe needs more
xs = np.arange(W)[None, :] + (np.arange(H)[:, None] - H / 2) * math.tan(math.radians(14))   # slanted wipe line
BW, SL = 300, H * math.tan(math.radians(14)) / 2
def wipe(a, b, k, band):
    p = .5 - math.cos(math.pi * k / (T - 1)) / 2
    c = -SL + p * (W + 2 * SL + BW)                  # leading edge; B is behind the trailing edge
    out = a.copy(); m = (xs < c - BW)[..., None]; out = np.where(m, b, out)
    bm = ((xs >= c - BW) & (xs < c - 10))[..., None]; out = np.where(bm, np.array(band, np.float32), out)
    gm = ((xs >= c - 10) & (xs < c))[..., None]; return np.where(gm, GOLD, out)
segs = [(k, p, d, nframes(k, p, d)) for k, p, d in ORDER]
out = os.path.join(HERE, 'out/screens/kafneo-xmas-tv-loop-1920x1080.mp4')
ff = subprocess.Popen(['ffmpeg', '-y', '-v', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
                       '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '18', '-preset', 'medium', '-movflags', '+faststart', out], stdin=subprocess.PIPE)
cur = gen(*segs[0][:3], segs[0][3]); total = 0
for i, (k, p, d, n) in enumerate(segs):
    nxt_seg = segs[(i + 1) % len(segs)]; nxt = gen(*nxt_seg[:3], nxt_seg[3])
    body = n - T if i == 0 else n - 2 * T            # frames before the outgoing wipe; the incoming wipe already showed T
    for _ in range(body): ff.stdin.write(next(cur).astype(np.uint8).tobytes()); total += 1
    for j in range(T): ff.stdin.write(wipe(next(cur), next(nxt), j, BANDS[i % 2]).astype(np.uint8).tobytes()); total += 1
    print(os.path.basename(p), n, flush=True); cur = nxt
    if i == len(segs) - 1: break
ff.stdin.close(); ff.wait(); print('frames', total, 'seconds', total / FPS)
