// United panel test (pass 20): catalogue drift, load, search/filter
// counts, switch 001/040/111/119/121, sim gift reaches game, global
// persist+apply, per-game override isolation, favorites/recent,
// keyboard next, OBS link, screenshots desktop + 390x844.
// Usage: node tests/panel.mjs
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

let chromium;
try { ({ chromium } = await import('playwright')); } catch {
  const candidates = [process.env.PLAYWRIGHT_MODULE,
    new URL('../../../Desktop/ricksclips-style/tools/node_modules/playwright/index.mjs', import.meta.url).href].filter(Boolean);
  for (const c of candidates) {
    try { ({ chromium } = await import(c)); break; } catch { /* next */ }
  }
  if (!chromium) throw new Error('Playwright not found');
}
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SHOTS = path.join(ROOT, 'tests/screenshots/panel');
fs.mkdirSync(SHOTS, { recursive: true });
execFileSync('node', [path.join(ROOT, 'tools/build-catalogue.mjs'), '--check'], { stdio: 'inherit' });

const MIME = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png' };
const server = http.createServer((req, res) => {
  const urlPath = decodeURIComponent(req.url.split('?')[0]);
  let fp = path.join(ROOT, urlPath === '/' ? 'index.html' : urlPath);
  if (!fp.startsWith(ROOT)) { res.writeHead(403); res.end(); return; }
  if (fs.existsSync(fp) && fs.statSync(fp).isDirectory()) fp = path.join(fp, 'index.html');
  fs.readFile(fp, (err, data) => {
    if (err) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(fp)] || 'application/octet-stream' });
    res.end(data);
  });
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;
const fails = [];
const ok = (name, cond, extra = '') => {
  console.log((cond ? 'PASS ' : 'FAIL ') + name + (extra ? ' — ' + extra : ''));
  if (!cond) fails.push(name);
};

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1600, height: 1000 } });
await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: base }).catch(() => {});
const page = await ctx.newPage();
const errors = [];
page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
page.on('pageerror', (e) => errors.push(String(e)));

await page.goto(base + '/panel.html#001-team-clash');
await page.waitForFunction(() => window.__tlPanel && window.__tlPanel.bridgeReady(), null, { timeout: 15000 });
const catLen = await page.evaluate(() => window.__tlPanel.catalogue.length);
ok('catalogue enumerated', catLen === 121, String(catLen));
const countText = await page.textContent('#count');
ok('browser count', countText.includes('121 of 121'), countText.trim());
const rows = await page.locator('#gameList .game').count();
ok('121 rows rendered', rows === 121, String(rows));

// search + family filter counts
await page.fill('#q', 'pebbleton');
await page.waitForFunction(() => document.querySelectorAll('#gameList .game').length === 1);
ok('search pebbleton = 1', true);
await page.fill('#q', '');
await page.selectOption('#familySel', 'battle');
const battleRows = await page.locator('#gameList .game').count();
const battleExpected = await page.evaluate(() =>
  window.__tlPanel.catalogue.filter((g) => g.family === 'battle').length);
ok('family filter battle', battleRows === battleExpected, battleRows + '/' + battleExpected);
await page.selectOption('#familySel', 'all');

// switch sample games through the UI list
for (const slug of ['040-love-stage', '111-aquarium', '119-myas-ice-cream-cart', '121-pebbleton', '001-team-clash']) {
  const exists = await page.evaluate((s) => window.__tlPanel.catalogue.some((g) => g.slug === s), slug);
  if (!exists) { ok('switch ' + slug, false, 'not in catalogue'); continue; }
  await page.evaluate((s) => {
    document.querySelector(`#gameList .game[data-slug="${s}"]`).scrollIntoView();
    document.querySelector(`#gameList .game[data-slug="${s}"]`).click();
  }, slug);
  await page.waitForFunction((s) => window.__tlPanel.current().slug === s && window.__tlPanel.bridgeReady(),
    slug, { timeout: 15000 });
  const title = await page.textContent('#nowTitle');
  ok('switch ' + slug, title.length > 3, title.trim());
}

// sim gift reaches game (event log + tally)
await page.click('[data-tab="manage"]').catch(() => {});
await page.evaluate(() => document.querySelector('[data-sim="gift-large"]').click());
await page.waitForFunction(() => document.querySelectorAll('#eventLog li').length >= 1, null, { timeout: 8000 });
const logText = await page.textContent('#eventLog');
ok('sim gift in event log', /gift/.test(logText), logText.trim().slice(0, 80));
await page.waitForFunction(() => /Gifts/.test(document.querySelector('#statusList').textContent) &&
  /[1-9]\d* ·/.test(document.querySelector('#statusList').textContent), null, { timeout: 8000 })
  .then(() => ok('tally shows gift', true)).catch(() => ok('tally shows gift', false));

// global setting: roundSeconds 77 applies + persists across reload
await page.evaluate(() => {
  document.querySelector('#scopeGlobal').click();
  const el = document.querySelector('#f-roundSeconds');
  el.value = '77'; el.dispatchEvent(new Event('change', { bubbles: true }));
});
await page.waitForFunction(async () => {
  const cfg = await window.__tlPanel.bridge('configGet', {});
  return cfg && cfg.roundSeconds === 77;
}, null, { timeout: 8000 }).then(() => ok('global roundSeconds applied to game', true))
  .catch(() => ok('global roundSeconds applied to game', false));
await page.reload();
await page.waitForFunction(() => window.__tlPanel && window.__tlPanel.bridgeReady(), null, { timeout: 15000 });
const persisted = await page.evaluate(() => ({
  round: document.querySelector('#f-roundSeconds').value,
  last: window.__tlPanel.current().slug,
  recent: window.__tlPanel.store().recent,
}));
ok('global persists after reload', persisted.round === '77', JSON.stringify(persisted));
ok('last game restored', persisted.last === '001-team-clash', persisted.last);
ok('recent tracked', persisted.recent.includes('121-pebbleton'), persisted.recent.join(','));

// per-game override: keyword only on 001, not on 119
await page.evaluate(() => {
  document.querySelector('#scopeGame').click();
  const el = document.querySelector('#f-keyword');
  el.value = 'PANELTEST'; el.dispatchEvent(new Event('change', { bubbles: true }));
});
await page.waitForFunction(async () => (await window.__tlPanel.bridge('configGet', {})).keyword === 'PANELTEST',
  null, { timeout: 8000 }).then(() => ok('per-game keyword applied', true))
  .catch(() => ok('per-game keyword applied', false));
await page.evaluate(() => window.__tlPanel.loadGame('119-myas-ice-cream-cart'));
await page.waitForFunction(() => window.__tlPanel.bridgeReady() &&
  window.__tlPanel.current().slug === '119-myas-ice-cream-cart', null, { timeout: 15000 });
const kw119 = await page.evaluate(async () => (await window.__tlPanel.bridge('configGet', {})).keyword);
ok('override does not leak to 119', kw119 !== 'PANELTEST', 'keyword=' + JSON.stringify(kw119));
await page.evaluate(() => window.__tlPanel.loadGame('001-team-clash'));
await page.waitForFunction(() => window.__tlPanel.bridgeReady() &&
  window.__tlPanel.current().slug === '001-team-clash', null, { timeout: 15000 });
const kw001 = await page.evaluate(async () => (await window.__tlPanel.bridge('configGet', {})).keyword);
ok('override returns on 001', kw001 === 'PANELTEST', kw001);

// favorite persists
await page.click('#btnFav');
const fav = await page.evaluate(() => window.__tlPanel.store().favorites);
ok('favorite saved', fav.includes('001-team-clash'), fav.join(','));

// keyboard next (focus body first)
await page.evaluate(() => document.body.focus());
await page.keyboard.press('ArrowRight');
await page.waitForFunction(() => window.__tlPanel.current().num === 2, null, { timeout: 8000 });
ok('keyboard ArrowRight switches', true);

// OBS link
await page.evaluate(() => window.__tlPanel.loadGame('121-pebbleton'));
await page.waitForFunction(() => window.__tlPanel.bridgeReady(), null, { timeout: 15000 });
await page.click('#btnObsCopy');
await page.waitForTimeout(400);
const clip = await page.evaluate(async () => {
  try { return await navigator.clipboard.readText(); } catch { return ''; }
});
const fallbackVal = await page.evaluate(() => document.querySelector('#copyFallback').value);
ok('OBS link correct', (clip || fallbackVal).endsWith('/games/121-pebbleton/'), clip || fallbackVal);

// screenshots desktop + phone
await page.screenshot({ path: path.join(SHOTS, 'panel-desktop.png') });
const phone = await browser.newContext({ viewport: { width: 390, height: 844 } });
const pp = await phone.newPage();
pp.on('pageerror', (e) => errors.push('phone: ' + e));
await pp.goto(base + '/panel.html#121-pebbleton');
await pp.waitForFunction(() => window.__tlPanel && window.__tlPanel.bridgeReady(), null, { timeout: 15000 });
await pp.waitForTimeout(1200);
const stageBox = await pp.evaluate(() => {
  const r = document.querySelector('#stageWrap').getBoundingClientRect();
  return { top: r.top, bottom: r.bottom, h: r.height };
});
ok('phone stage in first screen', stageBox.top < 844 && stageBox.h > 300, JSON.stringify(stageBox));
await pp.screenshot({ path: path.join(SHOTS, 'panel-phone.png') });

ok('zero console/page errors', errors.length === 0, errors.slice(0, 3).join(' | '));
await browser.close();
server.close();
console.log(fails.length ? `\nPANEL TEST FAIL (${fails.length}): ${fails.join(', ')}` : '\nPANEL TEST PASS');
process.exit(fails.length ? 1 : 0);
