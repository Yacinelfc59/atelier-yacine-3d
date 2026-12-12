// Rendu image par image : node render.mjs stills 1,3,5,7,9   |   node render.mjs video
import { createRequire } from 'node:module';
const { chromium } = createRequire('/opt/node22/lib/node_modules/')('playwright');
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';

const ROOT = path.dirname(new URL(import.meta.url).pathname);
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.woff2': 'font/woff2', '.css': 'text/css' };
const server = http.createServer((req, res) => {
  let p = decodeURIComponent(req.url.split('?')[0]);
  if (p === '/') p = '/scene/index.html';
  const f = path.join(ROOT, p);
  if (!f.startsWith(ROOT) || !fs.existsSync(f)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'Content-Type': MIME[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
}).listen(0);
const port = server.address().port;

const mode = process.argv[2] || 'stills';
const browser = await chromium.launch({
  args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-webgl', '--disable-gpu-sandbox'],
});
const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 2 });
page.on('console', m => { if (m.type() === 'error' || m.type() === 'warning') console.log('[page]', m.text().slice(0, 300)); });
page.on('pageerror', e => console.log('[pageerror]', e.message));
await page.goto(`http://localhost:${port}/scene/index.html`);
await page.waitForFunction(() => window.sceneReady === true, null, { timeout: 600000 });
const stage = page.locator('#stage');

async function frame(t) {
  await page.evaluate((t) => window.setTime(t), t);
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
}

if (mode === 'stills') {
  const times = (process.argv[3] || '1,3,5,7,9').split(',').map(Number);
  const out = process.argv[4] || path.join(ROOT, 'stills');
  fs.mkdirSync(out, { recursive: true });
  for (const t of times) {
    const t0 = Date.now();
    await frame(t);
    await stage.screenshot({ path: path.join(out, `still_${t.toFixed(2)}s.png`) });
    console.log(`t=${t}s rendu en ${((Date.now() - t0) / 1000).toFixed(1)} s`);
  }
} else {
  const FPS = 30, N = Math.round(10 * FPS);
  const start = +(process.argv[3] || 0), end = +(process.argv[4] || N);
  const outFile = process.argv[5] || path.join(ROOT, 'atelier-yacine-construit.mp4');
  const ff = spawn('ffmpeg', ['-y', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
    '-vf', 'scale=1080:1920:flags=lanczos', '-c:v', 'libx264',
    ...(process.env.LOSSLESS ? ['-preset', 'medium', '-qp', '0', '-pix_fmt', 'yuv444p'] : ['-preset', 'slow', '-crf', '16', '-pix_fmt', 'yuv420p']), '-r', String(FPS), '-movflags', '+faststart', '-an', outFile], { stdio: ['pipe', 'inherit', 'inherit'] });
  const T0 = Date.now();
  for (let i = start; i < end; i++) {
    await frame(i / FPS);
    const buf = await stage.screenshot({ type: 'jpeg', quality: 95 });
    if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
    const el = (Date.now() - T0) / 1000, done = i - start + 1;
    console.log(`image ${i + 1}/${N}  (${(el / done).toFixed(1)} s/image, reste ~${((end - i - 1) * el / done / 60).toFixed(0)} min)`);
  }
  ff.stdin.end();
  await new Promise(r => ff.on('close', r));
}
await browser.close();
server.close();
