// node render.mjs -> out/Sorrel-Cheesecake-Shot-List.pdf and out/shot-list.png
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path';
import { execSync } from 'node:child_process'; import { createRequire } from 'node:module'; import { fileURLToPath } from 'node:url';
const here = path.dirname(fileURLToPath(import.meta.url)); const root = path.resolve(here, '../..');
const { chromium } = createRequire(path.join(execSync('npm root -g').toString().trim(), 'noop.js'))('playwright');
const server = http.createServer((req, res) => { const p = path.join(root, decodeURIComponent(req.url.split('?')[0]));
  if (!p.startsWith(root) || !fs.existsSync(p)) { res.writeHead(404); return res.end(); } fs.createReadStream(p).pipe(res); }).listen(0);
const browser = await chromium.launch(); const page = await browser.newPage({ viewport: { width: 816, height: 1056 }, deviceScaleFactor: 2 });
await page.goto(`http://127.0.0.1:${server.address().port}/projects/kafneo-sorrel-cheesecake/shotlist.html`); await page.evaluate(() => document.fonts.ready);
await page.pdf({ path: path.join(here, 'out', 'Sorrel-Cheesecake-Shot-List.pdf'), width: '8.5in', height: '11in', printBackground: true });
await page.locator('.pg').screenshot({ path: path.join(here, 'out', 'shot-list.png') }); console.log('ok'); await browser.close(); server.close();
