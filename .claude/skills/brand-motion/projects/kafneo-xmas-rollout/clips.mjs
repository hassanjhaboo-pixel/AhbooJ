// node clips.mjs  ->  out/kafneo-xmas-clip-*.mp4 (1080 x 1080, 3 s, 30 fps, a slice of the song from the drop)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
let chromium;
try { ({ chromium } = await import('playwright')); }
catch { ({ chromium } = createRequire(path.join(execSync('npm root -g').toString().trim(), 'noop.js'))('playwright')); }
const MIME = { '.html': 'text/html', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const p = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  if (!p.startsWith(root) || !fs.existsSync(p)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res);
}).listen(0);
const CLIPS = [['download&src=lineup', 'download-lineup'], ['download&src=dulce', 'download-dulce'], ['five', 'five-in-three'], ['hoticed', 'hot-or-iced']];
const song = path.join(root, 'projects/kafneo-xmas-the-ask/audio/song_cut.m4a');
const DROP = 4 * 60 / 139.25; // bar 1 of the cut: the drop
const browser = await chromium.launch();
for (const [q, name] of CLIPS) {
  const page = await browser.newPage({ viewport: { width: 1080, height: 1080 } });
  page.on('pageerror', e => console.error(name, e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/projects/kafneo-xmas-rollout/clips.html?clip=${q}`);
  await page.evaluate(() => window.ready);
  const silent = path.join(here, 'out', `_${name}.mp4`), out = path.join(here, 'out', `kafneo-xmas-clip-${name}.mp4`);
  const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', '30', '-i', '-', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '17', silent], { stdio: ['pipe', 'inherit', 'inherit'] });
  for (let i = 0; i < 90; i++) {
    await page.evaluate(t => window.renderAt(t), i / 30);
    const buf = await page.locator('#c').screenshot({ type: 'jpeg', quality: 93 });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
  }
  ff.stdin.end(); await new Promise(r => ff.on('close', r));
  execSync(`ffmpeg -y -v error -i "${silent}" -ss ${DROP} -t 3 -i "${song}" -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k -af "afade=t=out:st=2.6:d=0.4" -shortest "${out}"`);
  fs.unlinkSync(silent); console.log(out);
  await page.close();
}
await browser.close(); server.close();
