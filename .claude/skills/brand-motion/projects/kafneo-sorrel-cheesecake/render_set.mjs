// node render_set.mjs  ->  out/set/sorrel-cheesecake-<format>.png (+ counter card PDF)
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../..');
const { chromium } = createRequire(path.join(execSync('npm root -g').toString().trim(), 'noop.js'))('playwright');
const MIME = { '.html': 'text/html', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const p = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  if (!p.startsWith(root) || !fs.existsSync(p)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res);
}).listen(0);
const outDir = path.join(here, 'out', 'set'); fs.mkdirSync(outDir, { recursive: true });
const JOBS = [['post', 1, 'instagram-post-1080x1350'], ['feature', 3, 'menu-board-3840x2160'], ['feature', 1.5, 'menu-board-1920x1080'],
  ['pair', 3, 'menu-board-pairing-3840x2160'], ['pair', 1.5, 'menu-board-pairing-1920x1080'], ['pairPhoto', 3, 'menu-board-pairing-photo-3840x2160'], ['pairPhoto', 1.5, 'menu-board-pairing-photo-1920x1080'], ['bundleBoard', 3, 'bundle-menu-board-3840x2160'], ['bundleBoard', 1.5, 'bundle-menu-board-1920x1080'], ['bundlePost', 1, 'bundle-instagram-post-1080x1350'], ['story', 1, 'story-1080x1920'], ['card', 2, 'counter-card-5x7']];
const browser = await chromium.launch();
for (const [v, scale, name] of JOBS) {
  const page = await browser.newPage({ viewport: { width: 1400, height: 2000 }, deviceScaleFactor: scale });
  page.on('pageerror', e => console.error(v, e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/projects/kafneo-sorrel-cheesecake/cheesecake.html?v=${v}`);
  await page.evaluate(() => window.ready);
  const out = path.join(outDir, `sorrel-cheesecake-${name}.png`);
  await page.locator('#stage').screenshot({ path: out });
  if (v === 'card') {
    await page.addStyleTag({ content: '@page{size:5in 7in;margin:0}html,body{background:none}#stage{zoom:.64}' });
    await page.pdf({ path: out.replace('.png', '.pdf'), width: '5in', height: '7in', printBackground: true });
  }
  console.log(out); await page.close();
}
await browser.close(); server.close();
