// Depth proof for 002-vault-vacuum: node tests/depth-002.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (focus vote, pressure/TURBO, crew ranks, gem milestones,
// helper swarm), 0 pageerrors, screenshots to
// tests/screenshots/depth/002-*.png (idle/feature/flood/gem/phone).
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
const OUT = path.join(ROOT, 'tests', 'screenshots', 'depth');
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
const URL1 = `http://127.0.0.1:${port}/games/002-vault-vacuum/?sim=1`;
const browser = await chromium.launch({ args: ['--use-gl=swiftshader'] });

let pass = 0, fail = 0;
const check = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS', name, extra); }
  else { fail++; console.log('FAIL', name, extra); }
};
const errors = [];
async function newPage() {
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
  await page.waitForTimeout(1100);
  await page.evaluate(() => window.__tiklive.reset());
  await page.waitForTimeout(250);
  return page;
}
const emit = (page, evs) => page.evaluate((list) => {
  for (const e of list) window.TikLive.emit({ ...e, viewer: { name: e.name, photoUrl: '' } });
}, evs);
const state = page => page.evaluate(() => window.__tiklive.state());
async function until(page, fn, label, ms = 9000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const s = await state(page);
    if (fn(s)) return s;
    await page.waitForTimeout(200);
  }
  throw new Error('timeout waiting: ' + label + ' last=' + JSON.stringify(await state(page)));
}

// ---- 1) idle defaults + focus vote + crew rank + pressure/TURBO ----
let page = await newPage();
let s = await state(page);
check('idle defaults x1/x1, no focus', s.focus === 'none' && s.focusSuctionMult === 1 && s.focusCashMult === 1,
  `focus=${s.focus} suction=${s.suction} cash=${s.cash}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { vault: r('#vault'), depth: r('#depthBar'), bottom: r('.vv-bottom'), join: r('#joinText'),
    stageKids: [...document.getElementById('stage').children].map(e => e.className || e.id) };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip in header above vault, prompt on stage',
  rects.depth.bottom <= rects.vault.top + 2 && rects.join.bottom <= 1920 && rects.join.top >= rects.depth.bottom,
  JSON.stringify(rects));
await page.screenshot({ path: path.join(OUT, '002-idle.png') });

// TURBO below 40: reports gauge, no overdrive
await emit(page, [{ type: 'comment', name: 'Early', text: 'TURBO' }]);
await page.waitForTimeout(300);
s = await state(page);
check('TURBO refused under 40 pressure', s.overdrive === false && s.overdriveCount === 0, 'pressure=' + s.pressure);

// focus vote: GOLD 2 vs BILLS 1 -> GOLD (suction x0.85, cash x1.6)
await emit(page, [
  { type: 'comment', name: 'Ava', text: 'GOLD' },
  { type: 'comment', name: 'Maya', text: 'GOLD' },
  { type: 'comment', name: 'Liam', text: 'BILLS' },
]);
await page.waitForTimeout(400);
s = await state(page);
check('focus GOLD wins vote 2-1', s.focus === 'gold' && s.focusVotes.gold === 2 && s.focusVotes.bills === 1,
  JSON.stringify(s.focusVotes));
check('focus multipliers applied', s.focusSuctionMult === 0.85 && s.focusCashMult === 1.6,
  `x${s.focusSuctionMult}/x${s.focusCashMult} suction=${s.suction}`);
// vote change flips it: Maya switches to BILLS -> BILLS 2, GOLD 1
await emit(page, [{ type: 'comment', name: 'Maya', text: 'BILLS' }]);
await page.waitForTimeout(300);
s = await state(page);
check('changed vote flips focus to BILLS', s.focus === 'bills' && s.focusSuctionMult === 1.25, JSON.stringify(s.focusVotes));
// back to GOLD for the feature shot (two fresh voters)
await emit(page, [
  { type: 'comment', name: 'Noah', text: 'GOLD' },
  { type: 'comment', name: 'Ivy', text: 'GOLD' },
]);
await page.waitForTimeout(300);
s = await state(page);
check('focus back to GOLD 3-2', s.focus === 'gold' && s.focusVotes.gold === 3, JSON.stringify(s.focusVotes));

// crew: Zoe follows (+4 -> Bundle Runner) then comments -> $15 bundle
await emit(page, [{ type: 'follow', name: 'Zoe' }]);
await page.waitForTimeout(300);
await emit(page, [{ type: 'comment', name: 'Zoe', text: 'lets gooo' }]);
await page.waitForTimeout(300);
s = await state(page);
const zoe = s.crew.find(c => c.name === 'Zoe');
check('crew rank-up Bundle Runner', !!zoe && zoe.rank >= 1 && zoe.title === 'Bundle Runner' && s.rankUps >= 1,
  JSON.stringify(zoe));
check('ranked bundle worth $15', s.lastBundleValue === 15, 'lastBundleValue=' + s.lastBundleValue);
const crewDom = await page.evaluate(() => ({
  focus: document.getElementById('depthFocus').textContent,
  crew: document.getElementById('depthCrew').textContent,
  pressure: document.getElementById('depthPressure').textContent,
  join: document.getElementById('joinText').textContent,
}));
check('depth strip DOM', /GOLD/.test(crewDom.focus) && /Zoe/.test(crewDom.crew), JSON.stringify(crewDom));

// pressure: likes + a gift push it past 40, then TURBO releases overdrive
await emit(page, [
  { type: 'like', name: 'Maya', count: 300 },
  { type: 'gift', name: 'Ava', coins: 10 },
]);
s = await until(page, x => x.pressure >= 40, 'pressure >= 40');
check('pressure built past 40', s.pressure >= 40, 'pressure=' + s.pressure);
await emit(page, [{ type: 'comment', name: 'Liam', text: 'TURBO' }]);
await page.waitForTimeout(400);
s = await state(page);
check('TURBO overdrive on, pressure spent', s.overdrive === true && s.overdriveCount === 1 && s.pressure === 0,
  `mult=${s.overdriveMult} suction=${s.suction}`);
check('overdrive multiplier >= x1.4', s.overdriveMult >= 1.4, 'mult=' + s.overdriveMult);
await page.screenshot({ path: path.join(OUT, '002-feature.png') });

// ---- 2) flood: votes + bundles + gifts + likes, no crash, strip readable ----
const flood = [];
for (let i = 0; i < 12; i++) {
  flood.push({ type: 'comment', name: 'Fan' + i, text: ['GOLD', 'BILLS', 'GEMS', 'ME'][i % 4] });
}
await emit(page, flood);
await emit(page, [
  { type: 'gift', name: 'Flood0', coins: 999 },
  { type: 'gift', name: 'Flood1', coins: 199 },
  { type: 'gift', name: 'Flood2', coins: 10 },
  { type: 'like', name: 'FloodLike', count: 200 },
  { type: 'share', name: 'FloodShare' },
  { type: 'follow', name: 'FloodFollow' },
]);
await page.waitForTimeout(1400);
s = await state(page);
const totalVotes = s.focusVotes.gold + s.focusVotes.bills + s.focusVotes.gems;
// 5 earlier voters + 9 voting flood fans (3 said ME)
check('flood votes counted', totalVotes >= 14, 'votes=' + totalVotes + ' ' + JSON.stringify(s.focusVotes));
check('flood bundles dropped', s.bundlesSpawned >= 12, 'bundles=' + s.bundlesSpawned);
await page.screenshot({ path: path.join(OUT, '002-flood.png') });

// phone-size readability: same OBS canvas scaled to 390 wide
await page.setViewportSize({ width: 390, height: 693 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '002-phone.png') });
await page.close();

// ---- 3) gem milestones: drain pile 1, gems at 75/50/25% credited to Ava ----
page = await newPage();
await emit(page, [{ type: 'comment', name: 'Ava', text: 'ME' }]);
await page.waitForTimeout(300);
await emit(page, [{ type: 'like', name: 'Maya', count: 20000 }]);
s = await until(page, x => x.gemsFound >= 3, '3 gems found');
check('3 buried gems paid out', s.gemsFound >= 3, `gems=${s.gemsFound} pile=#${s.pileNumber} cash=${s.cash}`);
check('gem credited to last contributor', s.lastGemBy === 'Ava', 'lastGemBy=' + s.lastGemBy);
await page.waitForTimeout(600);
await page.screenshot({ path: path.join(OUT, '002-gem.png') });
await page.close();

// ---- 4) helper swarm: 3 large gifts -> +5 swarm suction ----
page = await newPage();
await emit(page, [
  { type: 'gift', name: 'Bot1', coins: 999 },
  { type: 'gift', name: 'Bot2', coins: 999 },
  { type: 'gift', name: 'Bot3', coins: 999 },
]);
s = await until(page, x => x.helpersActive >= 3, '3 helpers active');
check('helper swarm bonus +5 at 3 bots', s.swarmBonus === 5, `helpers=${s.helpersActive} swarm=${s.swarmBonus} suction=${s.suction}`);
const swarmDom = await page.evaluate(() => document.getElementById('depthPressureH').textContent);
check('swarm shown on pressure chip', /SWARM \+5/.test(swarmDom), swarmDom);
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-002: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
