// node render.mjs -> out/Kafneo-Christmas-Staff-Recipes.pdf and out/page-N.png previews
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { execSync } from 'node:child_process'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)); const root = path.resolve(here, '../..');
let chromium; try { ({ chromium } = await import('playwright')); } catch { ({ chromium } = createRequire(path.join(execSync('npm root -g').toString().trim(), 'noop.js'))('playwright')); }
const MIME = { '.html': 'text/html', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => { const p = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  if (!p.startsWith(root) || !fs.existsSync(p)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res); }).listen(0);
const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 816, height: 1056 }, deviceScaleFactor: 1 });
page.on('pageerror', e => console.error('page error:', e.message));
page.on('response', r => { if (r.status() >= 400) console.error('missing:', r.url()); });
await page.goto(`http://127.0.0.1:${server.address().port}/projects/kafneo-xmas-recipes/recipes.html`); await page.evaluate(() => window.ready);
await page.pdf({ path: path.join(here, 'out', 'Kafneo-Christmas-Staff-Recipes.pdf'), width: '8.5in', height: '11in', printBackground: true, preferCSSPageSize: true });
const pgs = await page.locator('.pg').all();
for (let i = 0; i < pgs.length; i++) await pgs[i].screenshot({ path: path.join(here, 'out', `page-${i + 1}.png`) });
console.log(pgs.length, 'pages'); await browser.close(); server.close();
