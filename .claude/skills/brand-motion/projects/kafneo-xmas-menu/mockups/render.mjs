// node mockups/render.mjs [m1-refined m2-shelf m3-frame] -> mockups/out/<name>.png (and .pdf with --pdf)
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { execSync } from 'node:child_process'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)); const root = path.resolve(here, '../../..');
let chromium; try { ({ chromium } = await import('playwright')); } catch { ({ chromium } = createRequire(path.join(execSync('npm root -g').toString().trim(), 'noop.js'))('playwright')); }
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png', '.jpg': 'image/jpeg', '.woff2': 'font/woff2' };
const server = http.createServer((req, res) => { const p = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  if (!p.startsWith(root) || !fs.existsSync(p)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' }); fs.createReadStream(p).pipe(res); }).listen(0);
const args = process.argv.slice(2), pdf = args.includes('--pdf'); const names = args.filter(a => !a.startsWith('--'));
const list = names.length ? names : ['m1-refined', 'm2-shelf', 'm3-frame'];
fs.mkdirSync(path.join(here, 'out'), { recursive: true });
const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 840, height: 1080 }, deviceScaleFactor: 2 });
page.on('pageerror', e => console.error('page error:', e.message));
page.on('requestfailed', r => console.error('missing:', r.url()));
page.on('response', r => { if (r.status() >= 400) console.error('missing:', r.url()); });
for (const n of list) {
  await page.goto(`http://127.0.0.1:${server.address().port}/projects/kafneo-xmas-menu/mockups/${n}.html`); await page.evaluate(() => window.ready);
  await page.locator('#sheet').screenshot({ path: path.join(here, 'out', n + '.png') });
  if (pdf) await page.pdf({ path: path.join(here, 'out', n + '.pdf'), width: '8.75in', height: '11.25in', printBackground: true, preferCSSPageSize: true });
  console.log(n);
}
await browser.close(); server.close();
