// Depth proof for 003-phone-flip-parkour: node tests/depth-003.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (FLIP tricks/style + gap flip, ECO/SPORT drive modes,
// GUARD reset-block, CO-PILOT double vote, clean-jump streak), 0 pageerrors,
// screenshots to tests/screenshots/depth/003-*.png (idle/feature/flood/phone).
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
const URL1 = `http://127.0.0.1:${port}/games/003-phone-flip-parkour/?sim=1`;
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
async function until(page, fn, label, ms = 25000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const s = await state(page);
    if (fn(s)) return s;
    await page.waitForTimeout(200);
  }
  throw new Error('timeout waiting: ' + label + ' last=' + JSON.stringify(await state(page)));
}

// ---- 1) idle defaults, FLIP, drive modes, clean jump, gap flip ----
let page = await newPage();
let s = await state(page);
check('idle defaults normal/no style/no guard', s.driveMode === 'normal' && s.style === 0 &&
  s.guard === 0 && s.coPilot === null && s.flips === 0 && s.drainRate === 2,
  `mode=${s.driveMode} battery=${s.battery} course=${s.course}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), vote: r('#vote-panel'), hud: r('#hud-top') };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip inside HUD header, clear of vote prompt',
  rects.strip.bottom <= rects.hud.bottom + 2 && rects.strip.top > rects.hud.top &&
  rects.hud.bottom < rects.vote.top - 300,
  JSON.stringify(rects));
await page.screenshot({ path: path.join(OUT, '003-idle.png') });

// charge up, then FLIP on a platform: -6% battery, +10 style, credited
await emit(page, [{ type: 'like', name: 'Maya', count: 60 }]);
await page.waitForTimeout(1300); // like meter batch
s = await state(page);
const battBeforeFlip = s.battery;
await emit(page, [{ type: 'comment', name: 'Trickster', text: 'FLIP' }]);
await page.waitForTimeout(250);
s = await state(page);
check('FLIP trick + style, credited', s.flips === 1 && s.style >= 10 && s.lastFlipper === 'Trickster',
  `flips=${s.flips} style=${s.style} battery ${battBeforeFlip}->${s.battery}`);
// immediate second FLIP is on cooldown
await emit(page, [{ type: 'comment', name: 'Trickster', text: 'FLIP' }]);
await page.waitForTimeout(250);
s = await state(page);
check('FLIP cooldown blocks spam', s.flips === 1 && s.flipReadyInMs > 0, 'readyIn=' + s.flipReadyInMs);

// drive modes: 2 ECO votes not enough, 3rd flips mode; then SPORT x3
await emit(page, [
  { type: 'comment', name: 'Eco1', text: 'ECO' },
  { type: 'comment', name: 'Eco2', text: 'ECO' },
]);
await page.waitForTimeout(250);
s = await state(page);
check('ECO needs 3 votes', s.driveMode === 'normal' && s.modeVotes.eco === 2, JSON.stringify(s.modeVotes));
await emit(page, [{ type: 'comment', name: 'Eco3', text: 'ECO' }]);
await page.waitForTimeout(400);
s = await state(page);
check('ECO mode on (135px/s, drain 1.1)', s.driveMode === 'eco' && s.drainRate === 1.1 && s.speed <= 140,
  `mode=${s.driveMode} speed=${s.speed} drain=${s.drainRate}`);
await emit(page, [
  { type: 'comment', name: 'Sp1', text: 'SPORT' },
  { type: 'comment', name: 'Sp2', text: 'SPORT' },
  { type: 'comment', name: 'Sp3', text: 'SPORT' },
]);
await page.waitForTimeout(500);
s = await state(page);
check('SPORT mode on (215px/s, drain 3.6)', s.driveMode === 'sport' && s.drainRate === 3.6 && s.speed >= 200,
  `mode=${s.driveMode} speed=${s.speed} drain=${s.drainRate}`);
const stripDom = await page.evaluate(() => ({
  mode: document.getElementById('d-mode').textContent,
  style: document.getElementById('d-style').textContent,
  cmds: document.querySelector('.d-cmds').textContent,
}));
check('depth strip DOM shows SPORT + commands', /SPORT/.test(stripDom.mode) && /FLIP/.test(stripDom.cmds) &&
  /GUARD/.test(stripDom.cmds), JSON.stringify(stripDom));
await page.waitForTimeout(2900); // let SPORT banner clear the face
await page.screenshot({ path: path.join(OUT, '003-feature.png') });

// back to NORMAL for a readable gap window, top battery, arm in-page gap flipper
await emit(page, [
  { type: 'comment', name: 'Nm1', text: 'NORMAL' },
  { type: 'comment', name: 'Nm2', text: 'NORMAL' },
  { type: 'comment', name: 'Nm3', text: 'NORMAL' },
  { type: 'like', name: 'Maya', count: 80 },
]);
await page.waitForTimeout(1400);
s = await state(page);
check('NORMAL mode restored', s.driveMode === 'normal' && s.drainRate === 2, 'mode=' + s.driveMode);
// clean-jump streak: rolling across gaps lands clean
s = await until(page, x => x.cleanJumps >= 1, 'clean jump >= 1');
check('clean-jump streak pays out', s.cleanJumps >= 1 && s.jumpStreak >= 1,
  `jumps=${s.cleanJumps} streak=${s.jumpStreak} style=${s.style} course=${s.course}`);
// gap flip: in-page watcher emits FLIP the moment the phone is over a gap
await page.evaluate(() => {
  window.__gapFlipTimer = setInterval(() => {
    const st = window.__tiklive.state();
    if (st.inGap && st.phase === 'run' && st.flipReadyInMs === 0 && st.battery > 20) {
      window.TikLive.emit({ type: 'comment', text: 'FLIP', viewer: { name: 'GapPro', photoUrl: '' } });
      clearInterval(window.__gapFlipTimer);
    }
    if (st.battery < 50) window.TikLive.emit({ type: 'like', count: 40, viewer: { name: 'Maya', photoUrl: '' } });
  }, 30);
});
s = await until(page, x => x.gapFlips >= 1, 'gap flip >= 1', 40000);
check('GAP FLIP bonus (+12% battery, +40 style)', s.gapFlips >= 1 && s.lastFlipper === 'GapPro',
  `gapFlips=${s.gapFlips} style=${s.style} battery=${s.battery} course=${s.course}`);

// ---- flood: steering + commands + gifts + likes, no crash, strip readable ----
const flood = [];
for (let i = 0; i < 14; i++) {
  flood.push({ type: 'comment', name: 'Fan' + i,
    text: ['left', 'right', 'GUARD', 'FLIP', 'ECO', 'hello'][i % 6] });
}
await emit(page, flood);
await emit(page, [
  { type: 'gift', name: 'Flood0', coins: 10 },
  { type: 'gift', name: 'Flood1', coins: 199 },
  { type: 'like', name: 'FloodLike', count: 120 },
  { type: 'share', name: 'FloodShare' },
  { type: 'follow', name: 'FloodFollow' },
]);
await page.waitForTimeout(1600);
s = await state(page);
check('flood guard votes counted', s.guard >= 2, 'guard=' + s.guard + '/' + s.guardNeed);
check('flood survived, phase sane', ['run', 'falling', 'celebrate'].includes(s.phase),
  `phase=${s.phase} course=${s.course} style=${s.style}`);
await page.screenshot({ path: path.join(OUT, '003-flood.png') });
await page.setViewportSize({ width: 390, height: 693 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '003-phone.png') });
await page.close();

// ---- 2) co-pilot double vote + GUARD blocks the big-gift reset ----
page = await newPage();
await emit(page, [{ type: 'like', name: 'Maya', count: 80 }]);
await page.waitForTimeout(1300);
// Ava votes LEFT every window until she has 3 winning steers
const t0 = Date.now();
while (Date.now() - t0 < 30000) {
  s = await state(page);
  if (s.coPilot === 'Ava') break;
  await emit(page, [{ type: 'comment', name: 'Ava', text: 'left' }]);
  await page.waitForTimeout(450);
}
s = await state(page);
check('CO-PILOT earned at 3 winning steers', s.coPilot === 'Ava' && s.coPilotWins >= 3,
  `coPilot=${s.coPilot} wins=${s.coPilotWins} winSteers=${JSON.stringify(s.winSteers)}`);
// weighted vote: Ava LEFT (x2) vs Bob RIGHT (x1) in one window
let weighted = null;
for (let i = 0; i < 8 && !weighted; i++) {
  await emit(page, [
    { type: 'comment', name: 'Ava', text: 'left' },
    { type: 'comment', name: 'Bob', text: 'right' },
  ]);
  await page.waitForTimeout(150);
  s = await state(page);
  if (s.votesLeft === 2 && s.votesRight === 1) weighted = s;
  else await page.waitForTimeout(2100); // window resolved mid-batch; retry fresh
}
check('co-pilot vote counts double (2 vs 1)', !!weighted,
  weighted ? `L=${weighted.votesLeft} R=${weighted.votesRight}` : 'never saw 2v1, last=' + JSON.stringify(s));

// GUARD x5 arms the block; duplicates do not count
await emit(page, [
  { type: 'comment', name: 'G1', text: 'GUARD' },
  { type: 'comment', name: 'G2', text: 'GUARD' },
  { type: 'comment', name: 'G3', text: 'GUARD' },
  { type: 'comment', name: 'G4', text: 'GUARD' },
  { type: 'comment', name: 'G4', text: 'GUARD' },
]);
await page.waitForTimeout(300);
s = await state(page);
check('guard 4/5, duplicate ignored, not ready', s.guard === 4 && s.guardReady === false, 'guard=' + s.guard);
await emit(page, [{ type: 'comment', name: 'G5', text: 'GUARD' }]);
await page.waitForTimeout(300);
s = await state(page);
check('guard ready at 5/5', s.guard === 5 && s.guardReady === true, 'guard=' + s.guard);
const guardDom = await page.evaluate(() => document.getElementById('d-guard').textContent);
check('guard-ready chip DOM', /GUARD READY/.test(guardDom), guardDom);
await page.waitForTimeout(3200); // let GUARD banner clear
await page.screenshot({ path: path.join(OUT, '003-guard.png') });
// big gift: reset BLOCKED, guard consumed, resets unchanged
const resetsBefore = s.resets;
await emit(page, [{ type: 'gift', name: 'Whale', coins: 999 }]);
await page.waitForTimeout(900);
s = await state(page);
check('GUARD blocked the RESET', s.resetsBlocked === 1 && s.resets === resetsBefore &&
  s.guard === 0 && s.guardReady === false,
  `blocked=${s.resetsBlocked} resets=${s.resets} course=${s.course}`);
// block did not consume the 30s cooldown: next big gift really resets
await emit(page, [{ type: 'gift', name: 'Whale', coins: 999 }]);
await page.waitForTimeout(900);
s = await state(page);
check('next big gift resets (cooldown untouched by block)', s.resets === resetsBefore + 1 && s.course === 1,
  `resets=${s.resets} course=${s.course}`);
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-003: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
