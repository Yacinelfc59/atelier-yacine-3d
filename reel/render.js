// Rendu du Reel image par image : Playwright -> JPEG (qualité 92) -> pipe -> ffmpeg (H.264).
// Aucune image n'est écrite sur le disque.
//
//   node reel/render.js stills 1,4,7,11,16,19 <dossier>      captures fixes de contrôle
//   node reel/render.js video <sortie.mp4> [debut] [fin]      vidéo (indices d'images, 30 i/s)
//
// Un petit serveur local sert le dépôt (le site et le reel doivent être sur la même origine).
const { chromium } = require('playwright');
const { spawn } = require('child_process');
const http = require('http'), fs = require('fs'), path = require('path');

const ROOT = path.resolve(__dirname, '..');
const FPS = 30, DUR = 24.4, TOTAL = Math.round(DUR * FPS);
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.woff2': 'font/woff2', '.jpg': 'image/jpeg', '.png': 'image/png', '.json': 'application/json' };

function serve() {
  return new Promise(res => {
    const srv = http.createServer((req, rep) => {
      const p = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
      if (!p.startsWith(ROOT) || !fs.existsSync(p) || fs.statSync(p).isDirectory()) { rep.writeHead(404); return rep.end(); }
      rep.writeHead(200, { 'Content-Type': MIME[path.extname(p)] || 'application/octet-stream' });
      fs.createReadStream(p).pipe(rep);
    }).listen(0, '127.0.0.1', () => res(srv));
  });
}

async function open() {
  const srv = await serve();
  const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 }, deviceScaleFactor: 1 });
  page.on('pageerror', e => console.error('pageerror:', e.message));
  page.on('console', m => { if (m.type() === 'error') console.error('console:', m.text().slice(0, 200)); });
  await page.goto(`http://127.0.0.1:${srv.address().port}/reel/reel.html?capture`, { waitUntil: 'load' });
  await page.evaluate(() => window.__ready);
  const frame = async t => {
    await page.evaluate(t => window.setTime(t), t);
    await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
    return page.screenshot({ type: 'jpeg', quality: 92 });
  };
  return { srv, browser, frame };
}

(async () => {
  const [mode, a, b, c] = process.argv.slice(2);
  const { srv, browser, frame } = await open();
  if (mode === 'stills') {
    fs.mkdirSync(b, { recursive: true });
    for (const t of a.split(',').map(Number)) { fs.writeFileSync(path.join(b, `reel_${t}.jpg`), await frame(t)); console.log('image', t, 's'); }
  } else {
    const out = a, from = +(b || 0), to = +(c || TOTAL);
    const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(FPS), '-c:v', 'mjpeg', '-i', '-',
      '-c:v', 'libx264', '-preset', 'medium', '-crf', '18', '-pix_fmt', 'yuv420p', '-r', String(FPS), '-movflags', '+faststart', out], { stdio: ['pipe', 'inherit', 'inherit'] });
    const t0 = Date.now();
    for (let i = from; i < to; i++) {
      const buf = await frame(i / FPS);
      if (!ff.stdin.write(buf)) await new Promise(r => ff.stdin.once('drain', r));
      if ((i - from) % 30 === 0) console.log(`image ${i}/${to}  ${((Date.now() - t0) / (i - from + 1) / 1000).toFixed(2)} s/image`);
    }
    ff.stdin.end();
    await new Promise(r => ff.on('close', r));
    console.log('fini :', out);
  }
  await browser.close(); srv.close();
})();
