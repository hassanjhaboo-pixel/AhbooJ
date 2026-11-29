// Render v2: node render2.mjs --fmt h|v --stills 1,2,3   |   node render2.mjs --fmt h --video out/v2_h.mp4 [--fps 30] [--from 0 --to 51.7]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn, execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..'); // brand-motion skill folder
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
let chromium;
try { ({ chromium } = await import('playwright')); }
catch { ({ chromium } = createRequire(path.join(execSync('npm root -g').toString().trim(), 'noop.js'))('playwright')); }

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.m4a': 'audio/mp4' };
const server = http.createServer((req, res) => {
  const p = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  if (!p.startsWith(root) || !fs.existsSync(p)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res);
}).listen(0);
const port = server.address().port;

const fmt = arg('fmt', 'h'); const [W, H] = fmt === 'v' ? [1080, 1920] : [1920, 1080];
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--ignore-gpu-blocklist'] });
const page = await browser.newPage({ viewport: { width: W, height: H } });
page.on('pageerror', e => console.error('page error:', e.message));
page.on('console', m => { if (m.type() === 'error') console.error('console:', m.text()); });
const PAGE = arg('page', 'v2');
await page.goto(`http://127.0.0.1:${port}/projects/kafneo-xmas-the-ask/${PAGE}.html?fmt=${fmt}${arg('q','')?'&'+arg('q',''):''}`);
await page.evaluate(() => window.ready);
const stage = page.locator('#stage');

if (arg('stills')) {
  for (const t of arg('stills').split(',').map(Number)) {
    await page.evaluate(t => window.renderAt(t), t);
    await stage.screenshot({ path: path.join(here, 'out', `${PAGE}${fmt}${arg('tag','')}_${t.toFixed(2)}.jpg`), type: 'jpeg', quality: 85 });
  }
  console.log('stills done');
} else {
  const fps = +arg('fps', 30); const total = await page.evaluate(() => window.TOTAL);
  const from = +arg('from', 0), to = +arg('to', total);
  const out = arg('video', path.join(here, 'out', `v2_${fmt}.mp4`)); const silent = out.replace(/\.mp4$/, '_silent.mp4');
  const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-i', '-',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'medium', '-crf', '18', '-movflags', '+faststart', silent], { stdio: ['pipe', 'inherit', 'inherit'] });
  const n = Math.round((to - from) * fps);
  for (let i = 0; i < n; i++) {
    await page.evaluate(t => window.renderAt(t), from + i / fps);
    const buf = await stage.screenshot({ type: 'jpeg', quality: 92 });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if (i % 150 === 0) console.log(`${fmt} frame ${i}/${n}`);
  }
  ff.stdin.end(); await new Promise(r => ff.on('close', r));
  const audio = path.join(here, 'audio', 'song_cut.m4a');
  if (fs.existsSync(audio)) {
    execSync(`ffmpeg -y -v error -i "${silent}" -ss ${from} -i "${audio}" -map 0:v -map 1:a -c:v copy -c:a aac -b:a 256k -shortest "${out}"`);
    fs.unlinkSync(silent);
  } else fs.renameSync(silent, out);
  console.log('video', out);
}
await browser.close(); server.close();
