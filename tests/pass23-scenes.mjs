// Pass-23 scenes proof: node tests/pass23-scenes.mjs [before|after]
// 8 games, idle+flood, 1080x1920, tests/screenshots/pass23-scenes/
// Asserts: 0 pageerrors; prompt/legend (cta/moment/status/banner) rects not
// covered by NEW pass23 DOM ([data-p23]) — canvas draw is fine.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
let chromium;
try { ({ chromium } = await import('playwright')); }
catch {
  const cand = [process.env.PLAYWRIGHT_MODULE,
    new URL('../../../Desktop/ricksclips-style/tools/node_modules/playwright/index.mjs', import.meta.url).href].filter(Boolean);
  for (const c of cand) { try { ({ chromium } = await import(c)); break; } catch {} }
  if (!chromium) throw new Error('Playwright not found');
}
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(ROOT, 'tests', 'screenshots', 'pass23-scenes');
fs.mkdirSync(OUT, { recursive: true });
const PHASE = process.argv[2] || 'after';
const GAMES = ['062-flag-stampede','085-melon-burst','090-sky-tower','093-helix-duel',
  '078-zombie-lawn','100-silent-ward','069-dune-derby','102-crowd-race'];
const MIME = { '.html':'text/html', '.js':'text/javascript', '.css':'text/css', '.json':'application/json', '.png':'image/png', '.svg':'image/svg+xml' };
const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent(req.url.split('?')[0]);
  let fp = path.join(ROOT, urlPath === '/' ? 'index.html' : urlPath);
  if (!fp.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
  if (fs.existsSync(fp) && fs.statSync(fp).isDirectory()) fp = path.join(fp, 'index.html');
  fs.readFile(fp, (err, data) => {
    if (err) { res.writeHead(404); res.end('nf'); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' });
    res.end(data);
  });
});
await new Promise(r => server.listen(0, '127.0.0.1', r));
const port = server.address().port;
const browser = await chromium.launch({ args: ['--use-gl=swiftshader'] });
let ok = 0; const fails = []; const shots = [];
for (const slug of GAMES) {
  for (const mode of ['idle', 'flood']) {
    const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e).slice(0, 200)));
    try {
      await page.goto(`http://127.0.0.1:${port}/games/${slug}/?sim=1`, { waitUntil: 'load', timeout: 30000 });
      await page.waitForTimeout(1400);
      if (mode === 'flood') {
        await page.evaluate(() => {
          const v = n => ({ name: n, photoUrl: '' });
          const words = ['JOIN','ESCAPE','LEFT','Mexico','RUN','GO','1','RED'];
          words.forEach((w, i) => window.TikLive.emit({ type: 'comment', viewer: v('Fan' + i), text: w }));
          for (let i = 0; i < 3; i++)
            window.TikLive.emit({ type: 'gift', viewer: v('Flood' + i), coins: 999, giftName: 'Lion' });
          window.TikLive.emit({ type: 'like', viewer: v('FloodLike'), count: 200 });
          window.TikLive.emit({ type: 'join', viewer: v('FloodJoin') });
        });
        await page.waitForTimeout(1300);
      }
      const file = `${PHASE}-${slug}-${mode}.png`;
      await page.screenshot({ path: path.join(OUT, file) });
      shots.push(file);
      // overlap check: new DOM vs prompt/legend rects
      const overlaps = await page.evaluate(() => {
        const bad = [];
        const news = [...document.querySelectorAll('[data-p23]')];
        const guards = [...document.querySelectorAll(
          '[id$="-cta"],[id$="-moment"],[id$="-status"],[id$="-banner"],[id$="-next"],[id$="-last"]')]
          .filter(el => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden'; });
        for (const n of news) {
          const a = n.getBoundingClientRect();
          if (a.width === 0 || a.height === 0) continue;
          for (const g of guards) {
            const b = g.getBoundingClientRect();
            const ix = Math.min(a.right, b.right) - Math.max(a.left, b.left);
            const iy = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
            if (ix > 4 && iy > 4) bad.push(`${n.id || n.className} x ${g.id} ${Math.round(ix)}x${Math.round(iy)}`);
          }
        }
        return bad;
      });
      if (errors.length) fails.push(`${slug}/${mode} pageerrors: ${errors.join(' | ')}`);
      else if (overlaps.length) fails.push(`${slug}/${mode} DOM overlap: ${overlaps.join('; ')}`);
      else ok++;
      console.log(`${slug} ${mode}: errors=${errors.length} overlaps=${overlaps.length}`);
    } catch (e) { fails.push(`${slug}/${mode}: ${e.message.slice(0, 160)}`); }
    await page.close();
  }
}
await browser.close(); server.close();
console.log(`pass23-scenes ${PHASE}: ${ok}/${GAMES.length * 2} ok, ${shots.length} shots`);
shots.forEach(s => console.log(' shot', s));
fails.forEach(f => console.log('FAIL', f));
process.exit(fails.length ? 1 : 0);
