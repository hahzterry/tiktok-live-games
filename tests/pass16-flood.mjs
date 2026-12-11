// Pass-16 flood screenshots: node tests/pass16-flood.mjs <start> <end>
// 3x999 gifts + likes/comments at ?sim=1, 540x960, tests/screenshots/pass16/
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
const OUT = path.join(ROOT, 'tests', 'screenshots', 'pass16');
fs.mkdirSync(OUT, { recursive: true });
const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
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
const [start, end] = [Number(process.argv[2] || 1), Number(process.argv[3] || 120)];
const games = fs.readdirSync(path.join(ROOT, 'games')).sort()
  .filter(g => { const n = Number(g.slice(0, 3)); return n >= start && n <= end; });
const browser = await chromium.launch({ args: ['--use-gl=swiftshader'] });
let ok = 0; const fails = [];
for (const slug of games) {
  const page = await browser.newPage({ viewport: { width: 540, height: 960 } });
  try {
    await page.goto(`http://127.0.0.1:${port}/games/${slug}/?sim=1`, { waitUntil: 'load', timeout: 30000 });
    await page.waitForTimeout(900);
    await page.evaluate(() => {
      const v = n => ({ name: n, photoUrl: '' });
      for (let i = 0; i < 3; i++)
        window.TikLive.emit({ type: 'gift', viewer: v('Flood' + i), coins: 999, giftName: 'Lion' });
      window.TikLive.emit({ type: 'like', viewer: v('FloodLike'), count: 200 });
      window.TikLive.emit({ type: 'comment', viewer: v('FloodChat'), text: 'JOIN' });
      window.TikLive.emit({ type: 'join', viewer: v('FloodJoin') });
    });
    await page.waitForTimeout(1100);
    await page.screenshot({ path: path.join(OUT, slug + '-mid.png') });
    ok++;
  } catch (e) { fails.push(slug + ': ' + e.message.slice(0, 120)); }
  await page.close();
}
await browser.close(); server.close();
console.log(`flood ${start}-${end}: ${ok}/${games.length} ok`);
fails.forEach(f => console.log('FAIL', f));
process.exit(fails.length ? 1 : 0);
