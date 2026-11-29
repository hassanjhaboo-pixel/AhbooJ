// Render the mockup: node render.mjs --stills 1,4,7  |  node render.mjs --video out.mp4 [--fps 30] [--dur 30]
import { spawn, execSync } from 'node:child_process';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
let chromium;
try { ({ chromium } = await import('playwright')); }
catch { ({ chromium } = createRequire(path.join(execSync('npm root -g').toString().trim(), 'noop.js'))('playwright')); }
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i < 0 ? d : process.argv[i + 1]; };
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
page.on('pageerror', e => console.error('page error:', e.message));
await page.goto('file://' + path.join(here, 'index.html'));
await page.evaluate(() => window.ready);
const stage = page.locator('#stage');

if (arg('stills')) {
  const outDir = arg('out', path.join(here, 'out'));
  for (const t of arg('stills').split(',').map(Number)) {
    await page.evaluate(t => window.renderAt(t), t);
    await stage.screenshot({ path: path.join(outDir, `still_${t.toFixed(2)}.jpg`), type: 'jpeg', quality: 85 });
  }
  console.log('stills done');
} else {
  const fps = +arg('fps', 30), dur = +arg('dur', 30), out = arg('video', path.join(here, 'out', 'the-ask-mockup.mp4'));
  const ff = spawn('ffmpeg', ['-y', '-v', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-i', '-',
    '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-preset', 'medium', '-crf', '19', '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
  const n = Math.round(fps * dur);
  for (let i = 0; i < n; i++) {
    await page.evaluate(t => window.renderAt(t), i / fps);
    const buf = await stage.screenshot({ type: 'jpeg', quality: 92 });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    if (i % 90 === 0) console.log(`frame ${i}/${n}`);
  }
  ff.stdin.end(); await new Promise(r => ff.on('close', r));
  console.log('video', out);
}
await browser.close();
