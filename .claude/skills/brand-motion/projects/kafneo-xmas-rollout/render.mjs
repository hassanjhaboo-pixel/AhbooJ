// node render.mjs [view ...]  ->  out/<view>.jpg ; the carousel is also sliced into seven 1080 x 1350 slides
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execSync } from 'node:child_process';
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
const NAMES = ['coquito', 'bayleaf', 'dulce', 'peppermint', 'sorrel', 'lineup', 'sorrelmatcha'];
const all = [...NAMES.map((_, i) => `post-${i}`), ...NAMES.map((_, i) => `feature-${i}`), 'board', 'carousel'];
const views = process.argv.slice(2).length ? process.argv.slice(2) : all;
fs.mkdirSync(path.join(here, 'out'), { recursive: true });
const browser = await chromium.launch();
for (const v of views) {
  const page = await browser.newPage({ viewport: { width: 1400, height: 1400 } });
  page.on('pageerror', e => console.error(v, 'page error:', e.message));
  await page.goto(`http://127.0.0.1:${server.address().port}/projects/kafneo-xmas-rollout/rollout.html?v=${v}`);
  await page.evaluate(() => window.ready);
  const [kind, i] = v.split('-');
  const FUN = ['which-one', 'this-or-that', 'bay-leaf-hook', 'hot-or-iced', 'tag'];
  const label = kind === 'carousel' || kind === 'board' ? kind : kind === 'fun' ? `hook-${FUN[+i]}` : `${kind}-${NAMES[+i]}`;
  const out = path.join(here, 'out', `kafneo-xmas-${label}.png`);
  await page.locator('#stage').screenshot({ path: out });
  console.log(out);
  await page.close();
}
await browser.close(); server.close();
