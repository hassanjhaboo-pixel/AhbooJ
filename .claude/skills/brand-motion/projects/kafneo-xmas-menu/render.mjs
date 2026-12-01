// node render.mjs  ->  out/kafneo-xmas-table-menu_bleed.pdf (8.75 x 11.25 in, 0.125 in bleed)
//                      out/menu_proof.png (with trim and safe guides), out/menu_preview.png (trimmed, no guides)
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
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => {
  const p = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  if (!p.startsWith(root) || !fs.existsSync(p)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res);
}).listen(0);
const url = q => `http://127.0.0.1:${server.address().port}/projects/kafneo-xmas-menu/menu.html${q}`;
const browser = await chromium.launch();
const out = f => path.join(here, 'out', f);

const page = await browser.newPage({ viewport: { width: 840, height: 1080 }, deviceScaleFactor: 2 });
page.on('pageerror', e => console.error('page error:', e.message));
for (const [q, f] of [['?prices=0', 'kafneo-xmas-table-menu_FINAL_no-prices_bleed'], ['', 'kafneo-xmas-table-menu_bleed']]) {
  await page.goto(url(q)); await page.evaluate(() => window.ready);
  await page.pdf({ path: out(f + '.pdf'), width: '8.75in', height: '11.25in', printBackground: true, preferCSSPageSize: true });
  await page.locator('#sheet').screenshot({ path: out(f + '.png') });
}
await page.locator('#sheet').screenshot({ path: out('menu_preview_bleed.png') });
await page.goto(url('?guides=1')); await page.evaluate(() => window.ready);
await page.locator('#sheet').screenshot({ path: out('menu_proof.png') });
await browser.close(); server.close();
console.log('menu done');
