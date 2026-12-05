// node social.mjs [name ...] -> out/social/<name>.jpg for stills, out/social/<name>.mp4 for clips (1080 x 1080, 30 fps, silent)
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
const DR = ['coquito', 'bayleaf', 'dulce', 'peppermint', 'sorrel'];
const ALL = [
  ...DR.map(d => [`quote&d=${d}`, `still-quote-${d}`]),
  ['knit&d=peppermint', 'still-sweater-peppermint'], ['knit&d=coquito', 'still-sweater-coquito'],
  ['receipt&d=coquito', 'still-receipt-coquito'], ['receipt&d=sorrel', 'still-receipt-sorrel'],
  ['chat', 'still-chat'],
  ['download&d=lineup', 'clip-download-lineup'], ['download&d=dulce', 'clip-download-dulce'], ['download&d=peppermint', 'clip-download-peppermint'],
  ...['coquito', 'dulce', 'peppermint', 'bayleaf'].map(d => [`slider&d=${d}`, `clip-hot-or-iced-${d}`]),
  ...['sorrel', 'dulce', 'bayleaf'].map(d => [`scratch&d=${d}`, `clip-scratch-${d}`]),
  ['chat', 'clip-chat'], ['receipt&d=coquito', 'clip-receipt-coquito'], ['fogwipe&d=peppermint', 'clip-window-peppermint'], ['fogwipe&d=coquito', 'clip-window-coquito'],
  ...['sorrel', 'peppermint'].map(d => [`spin&d=${d}`, `clip-cant-decide-${d}`]), ['five', 'clip-five-drinks'], ['tier', 'clip-tier-list'], ['tier', 'still-tier-list'], ['santa', 'clip-dear-santa'], ['horror', 'clip-horror-movies'], ['weird', 'clip-weird-coffee'], ['ornament', 'clip-ornament-jar'], ['layers', 'clip-sorrel-matcha']];
const LAND = process.argv.includes('--land'); const only = process.argv.slice(2).filter(a => !a.startsWith('--')); const LIST = only.length ? ALL.filter(c => only.includes(c[1])) : ALL;
const dir = path.join(here, 'out', 'social', LAND ? 'landscape' : ''); fs.mkdirSync(dir, { recursive: true });
const browser = await chromium.launch();
for (const [q, name] of LIST.filter(c => !LAND || !c[1].startsWith('still-'))) {
  const page = await browser.newPage({ viewport: { width: LAND ? 1920 : 1080, height: 1080 } });
  page.on('pageerror', e => console.error(name, e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/projects/kafneo-xmas-rollout/social.html?k=${q}${LAND ? '&land=1' : ''}`);
  await page.evaluate(() => window.ready);
  if (name.startsWith('still-')) {
    await page.evaluate(() => window.renderAt(99));
    await page.locator('#c').screenshot({ path: path.join(dir, name + '.jpg'), type: 'jpeg', quality: 94 });
  } else {
    const total = await page.evaluate(() => window.TOTAL), frames = Math.round(total * 30);
    const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', '30', '-i', '-', '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-crf', '17', '-movflags', '+faststart', path.join(dir, name + (LAND ? '-1920x1080' : '') + '.mp4')], { stdio: ['pipe', 'inherit', 'inherit'] });
    for (let i = 0; i < frames; i++) {
      await page.evaluate(t => window.renderAt(t), i / 30);
      const buf = await page.locator('#c').screenshot({ type: 'jpeg', quality: 93 });
      if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    }
    ff.stdin.end(); await new Promise(r => ff.on('close', r));
  }
  console.log(name);
  await page.close();
}
await browser.close(); server.close();
