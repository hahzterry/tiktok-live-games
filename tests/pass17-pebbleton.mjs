// Pass-17 Pebbleton proof shots: node tests/pass17-pebbleton.mjs
// Flood (?sim=1 + 3x999 gifts/likes/comments) + state shots
// (form/read, ID card, coffee time) at 540x960.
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
const OUT = path.join(ROOT, 'tests', 'screenshots', 'pass17');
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
const base = `http://127.0.0.1:${port}/games/121-pebbleton/`;
const browser = await chromium.launch({ args: ['--use-gl=swiftshader'] });
const errors = [];
async function shot(name, setup, waitMs) {
  const page = await browser.newPage({ viewport: { width: 540, height: 960 } });
  page.on('pageerror', e => errors.push(name + ': ' + (e.stack || e.message)));
  page.on('console', m => { if (m.type() === 'error') errors.push(name + ': ' + m.text()); });
  await page.goto(base + setup.url, { waitUntil: 'load', timeout: 30000 });
  await page.waitForTimeout(900);
  if (setup.inject) await page.evaluate(setup.inject);
  await page.waitForTimeout(waitMs);
  const state = await page.evaluate(() => window.__tiklive.state());
  await page.screenshot({ path: path.join(OUT, name + '.png') });
  console.log(name, JSON.stringify(state));
  await page.close();
}
const v = n => ({ name: n, photoUrl: '' });
// 1. flood at ?sim=1 (auto rules + 3x999 + likes/comments)
await shot('121-pebbleton-flood', { url: '?sim=1', inject: () => {
  const vv = n => ({ name: n, photoUrl: '' });
  for (let i = 0; i < 3; i++)
    window.TikLive.emit({ type: 'gift', viewer: vv('Flood' + i), coins: 999, giftName: 'Lion' });
  window.TikLive.emit({ type: 'like', viewer: vv('FloodLike'), count: 200 });
  window.TikLive.emit({ type: 'comment', viewer: vv('FloodChat'), text: 'in this town, everyone has a soulmate except me' });
  window.TikLive.emit({ type: 'join', viewer: vv('FloodJoin') });
} }, 2600);
// 2. entry form + read phase (no sim)
await shot('121-pebbleton-form', { url: '', inject: () => {
  const vv = n => ({ name: n, photoUrl: '' });
  window.TikLive.emit({ type: 'comment', viewer: vv('Kennedi'), text: 'in this town, everyone goes to parties except me' });
  window.TikLive.emit({ type: 'comment', viewer: vv('Zahra'), text: 'in this town, everyone has a soulmate except me' });
  window.TikLive.emit({ type: 'comment', viewer: vv('Hamster'), text: 'in this town, everyone sneezes every second except me' });
} }, 2100);
// 3. gold ID card: gift guarantees approval; wait through walk+read+judge
await shot('121-pebbleton-idcard', { url: '', inject: () => {
  const vv = n => ({ name: n, photoUrl: '' });
  window.TikLive.emit({ type: 'comment', viewer: vv('Scarlett'), text: 'in this town, everyone is kind except me' });
  window.TikLive.emit({ type: 'gift', viewer: vv('Scarlett'), coins: 999, giftName: 'Lion' });
} }, 5600);
// 4. coffee time: likes fill the meter
await shot('121-pebbleton-coffee', { url: '', inject: () => {
  const vv = n => ({ name: n, photoUrl: '' });
  window.TikLive.emit({ type: 'comment', viewer: vv('zaz'), text: 'in this town, Roblox is banned' });
  window.TikLive.emit({ type: 'like', viewer: vv('Tapper'), count: 400 });
} }, 2400);
await browser.close(); server.close();
if (errors.length) { console.log('ERRORS'); errors.forEach(e => console.log(' -', e)); process.exit(1); }
console.log('pass17 shots ok ->', OUT);
