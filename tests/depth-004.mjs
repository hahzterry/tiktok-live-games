// Depth proof for 004-ball-vacuum: node tests/depth-004.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (hose AIM lanes, SHAKE, survivor+SAVE shield, last-ball
// colour BET + win resolution, milestone PRIZE grab/pop), 0 pageerrors,
// screenshots to tests/screenshots/depth/004-*.png (idle/feature/prize/flood/phone/win).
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
const URL1 = `http://127.0.0.1:${port}/games/004-ball-vacuum/?sim=1`;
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
async function until(page, fn, label, ms = 30000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const s = await state(page);
    if (fn(s)) return s;
    await page.waitForTimeout(200);
  }
  throw new Error('timeout waiting: ' + label + ' last=' + JSON.stringify(await state(page)));
}
// small gifts (burst 5) until predicate; queue gap is 250ms so pace them
async function giftUntil(page, fn, label, max = 14) {
  for (let i = 0; i < max; i++) {
    const s = await state(page);
    if (fn(s)) return s;
    await emit(page, [{ type: 'gift', name: 'Burst' + i, coins: 10 }]);
    await page.waitForTimeout(480);
  }
  return until(page, fn, label, 6000);
}

// ---- 1) idle defaults, AIM lanes, BET tally, SHAKE, PRIZE grab, SAVE/survivor ----
let page = await newPage();
let s = await state(page);
check('idle defaults MID/no bets/no prize/shake ready',
  s.aimLane === 'MID' && s.hoseX === 540 && s.bets === 0 && s.prizeActive === false &&
  s.nextPrizeAt === 25 && s.shakes === 0 && s.saves === 0 && s.ballsLeft >= 95,
  `lane=${s.aimLane} hoseX=${s.hoseX} balls=${s.ballsLeft}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), hud: r('#hud-top') };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip inside HUD header (bottom chat zone clear)',
  rects.strip.bottom <= rects.hud.bottom + 2 && rects.strip.top > rects.hud.top && rects.hud.bottom < 760,
  JSON.stringify(rects));
await page.screenshot({ path: path.join(OUT, '004-idle.png') });

// AIM RIGHT: lane + target move, hose slides; instant LEFT blocked by cooldown
await emit(page, [{ type: 'comment', name: 'Ava', text: 'RIGHT' }]);
await page.waitForTimeout(200);
s = await state(page);
check('AIM RIGHT sets lane/target, credited', s.aimLane === 'RIGHT' && s.hoseTargetX === 810 &&
  s.lastAimer === 'Ava' && s.aims === 1, `lane=${s.aimLane} target=${s.hoseTargetX}`);
await emit(page, [{ type: 'comment', name: 'Bo', text: 'LEFT' }]);
await page.waitForTimeout(200);
s = await state(page);
check('AIM cooldown blocks instant re-aim', s.aimLane === 'RIGHT' && s.aims === 1, 'lane=' + s.aimLane);
s = await until(page, x => x.hoseX > 700, 'hose slides right', 6000);
check('hose mouth slid right', s.hoseX > 700, 'hoseX=' + s.hoseX);
await page.waitForTimeout(1900); // cooldown over
await emit(page, [{ type: 'comment', name: 'Bo', text: 'MID' }]);
await page.waitForTimeout(250);
s = await state(page);
check('AIM MID after cooldown', s.aimLane === 'MID' && s.hoseTargetX === 540 && s.lastAimer === 'Bo',
  `lane=${s.aimLane} aims=${s.aims}`);

// BET: 4 bettors, Ava moves BLUE->GREEN, leader BLUE x2; bets drop no balls
const ballsBeforeBets = s.ballsLeft;
await emit(page, [
  { type: 'comment', name: 'Ava', text: 'BLUE' },
  { type: 'comment', name: 'Bo', text: 'BET BLUE' },
  { type: 'comment', name: 'Cy', text: 'RED' },
  { type: 'comment', name: 'Di', text: 'blue' },
  { type: 'comment', name: 'Ava', text: 'GREEN' },
]);
await page.waitForTimeout(300);
s = await state(page);
check('last-ball bets tallied, changeable, leader BLUE',
  s.bets === 4 && s.betLeader === 'BLUE' && s.betsByColor.BLUE === 2 &&
  s.betsByColor.GREEN === 1 && s.betsByColor.RED === 1,
  JSON.stringify(s.betsByColor));
check('bet commands dropped no named balls', s.namedBalls === 0 && s.ballsLeft <= ballsBeforeBets,
  `named=${s.namedBalls} balls ${ballsBeforeBets}->${s.ballsLeft}`);

// SHAKE: fires once, cooldown blocks spam
await emit(page, [{ type: 'comment', name: 'Zoe', text: 'SHAKE' }]);
await page.waitForTimeout(250);
s = await state(page);
check('SHAKE rattles pit, credited', s.shakes === 1 && s.lastShaker === 'Zoe' && s.shakeReadyInMs > 10000,
  `shakes=${s.shakes} readyIn=${s.shakeReadyInMs}`);
await emit(page, [{ type: 'comment', name: 'Yan', text: 'SHAKE' }]);
await page.waitForTimeout(250);
s = await state(page);
check('SHAKE cooldown blocks spam', s.shakes === 1, 'shakes=' + s.shakes);
const stripDom = await page.evaluate(() => ({
  aim: document.getElementById('d-aim').textContent,
  bet: document.getElementById('d-bet').textContent,
  shake: document.getElementById('d-shake').textContent,
  cmds: document.querySelector('.d-cmds').textContent,
}));
check('depth strip DOM shows aim/bet/shake/commands',
  /HOSE MID/.test(stripDom.aim) && /BET BLUE/.test(stripDom.bet) &&
  /SHAKE/.test(stripDom.shake) && /SAVE/.test(stripDom.cmds), JSON.stringify(stripDom));

// PRIZE: burst-vacuum to 25 this round -> prize drops; next burst grabs it (+bonus)
s = await giftUntil(page, x => x.prizeActive || x.prizeSpawned >= 1, 'prize spawn');
check('PRIZE ball drops at 25 vacuumed', s.prizeSpawned >= 1 && s.vacuumedThisRound >= 25,
  `spawned=${s.prizeSpawned} vacuumedRound=${s.vacuumedThisRound} active=${s.prizeActive} inSec=${s.prizeInSec}`);
await page.waitForTimeout(2900); // prize banner clears, ball + countdown readable
await page.screenshot({ path: path.join(OUT, '004-prize.png') });
const vacBeforeGrab = s.vacuumedThisRound;
s = await giftUntil(page, x => x.prizeCollected >= 1, 'prize grab', 8);
check('PRIZE grabbed by burst (+bonus vacuumed)', s.prizeCollected >= 1 &&
  s.vacuumedThisRound >= vacBeforeGrab + 5,
  `collected=${s.prizeCollected} vacuumedRound ${vacBeforeGrab}->${s.vacuumedThisRound} balls=${s.ballsLeft}`);

// named ball + SAVE shield (once per ball; no-ball SAVE rejected)
await emit(page, [{ type: 'comment', name: 'Liam', text: 'my ball!' }]);
await page.waitForTimeout(300);
s = await state(page);
check('normal comment still drops named ball', s.namedBalls >= 1 &&
  s.topSurvivor && s.topSurvivor.name === 'Liam', JSON.stringify(s.topSurvivor));
await emit(page, [
  { type: 'comment', name: 'NoBall', text: 'SAVE' },
  { type: 'comment', name: 'Liam', text: 'SAVE' },
]);
await page.waitForTimeout(300);
s = await state(page);
check('SAVE bubbles own ball only', s.saves === 1 && s.shieldedBalls >= 1,
  `saves=${s.saves} shielded=${s.shieldedBalls}`);
await emit(page, [{ type: 'comment', name: 'Liam', text: 'SAVE' }]);
await page.waitForTimeout(250);
s = await state(page);
check('SAVE once per ball', s.saves === 1, 'saves=' + s.saves);
await page.screenshot({ path: path.join(OUT, '004-feature.png') });
// survivor tier: Liam's ball still in pit at 10s pays +5
s = await until(page, x => x.survivorPoints >= 5, 'survivor tier', 20000);
check('SURVIVOR tier pays owner', s.survivorPoints >= 5 && s.topSurvivor && s.topSurvivor.sec >= 10,
  `points=${s.survivorPoints} top=${JSON.stringify(s.topSurvivor)}`);

// flood: commands + colours + gifts (incl. sabotage) + likes/share/follow
const flood = [];
for (let i = 0; i < 16; i++) {
  flood.push({ type: 'comment', name: 'Fan' + i,
    text: ['LEFT', 'SHAKE', 'SAVE', 'PURPLE', 'hello ball', 'RIGHT'][i % 6] });
}
await emit(page, flood);
await emit(page, [
  { type: 'gift', name: 'Flood0', coins: 10 },
  { type: 'gift', name: 'Flood1', coins: 199 },
  { type: 'gift', name: 'Flood2', coins: 999, text: 'clog' },
  { type: 'like', name: 'FloodLike', count: 120 },
  { type: 'share', name: 'FloodShare' },
  { type: 'follow', name: 'FloodFollow' },
]);
await page.waitForTimeout(1800);
s = await state(page);
check('flood survived, cap holds, phase sane',
  ['run', 'win'].includes(s.phase) && s.ballsLeft <= 300 && s.bets >= 4,
  `phase=${s.phase} balls=${s.ballsLeft} bets=${s.bets} shakes=${s.shakes}`);
await page.screenshot({ path: path.join(OUT, '004-flood.png') });
await page.setViewportSize({ width: 390, height: 693 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '004-phone.png') });
await page.close();

// ---- 2) PRIZE ignored -> pops into +3 balls ----
page = await newPage();
s = await giftUntil(page, x => x.prizeActive, 'prize spawn (pop page)');
check('prize active for pop test', s.prizeActive && s.prizeInSec > 0, 'inSec=' + s.prizeInSec);
s = await until(page, x => x.prizePopped >= 1, 'prize pop', 30000);
check('ignored PRIZE pops into extra balls (next milestone may already respawn)',
  s.prizePopped >= 1 && s.prizeCollected === 0,
  `popped=${s.prizePopped} spawned=${s.prizeSpawned} active=${s.prizeActive} balls=${s.ballsLeft}`);
await page.close();

// ---- 3) clear the room: last-ball bet resolves at win ----
page = await newPage();
await emit(page, [
  { type: 'comment', name: 'Ava', text: 'BLUE' },
  { type: 'comment', name: 'Bo', text: 'BLUE' },
  { type: 'comment', name: 'Cy', text: 'RED' },
  { type: 'comment', name: 'Di', text: 'GOLD' },
]);
await page.waitForTimeout(300);
s = await giftUntil(page, x => x.phase === 'win' || x.ballsLeft === 0, 'room clear', 40);
s = await until(page, x => x.phase === 'win', 'win phase', 15000);
const winnersOk = Array.isArray(s.betWinners) &&
  (s.betWinners.length === 0 || s.betsByColor[s.lastBallColor] === s.betWinners.length);
check('win resolves last-ball bet', !!s.lastBallColor && winnersOk && s.bets === 4,
  `last=${s.lastBallColor} winners=${JSON.stringify(s.betWinners)} tally=${JSON.stringify(s.betsByColor)}`);
const winDom = await page.evaluate(() => ({
  visible: !document.getElementById('win-screen').classList.contains('hidden'),
  detail: document.getElementById('win-detail').textContent,
}));
check('win screen shows last-ball result', winDom.visible && /Last ball:/.test(winDom.detail), winDom.detail);
await page.screenshot({ path: path.join(OUT, '004-win.png') });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-004: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
