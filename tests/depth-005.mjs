// Depth proof for 005-hill-rush: node tests/depth-005.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (PUSH rescue at low fuel, checkpoint flag bonus, BRAKE/SEND
// vote modes, distance-bracket BET + resolution, persistent crew ranks),
// 0 pageerrors, screenshots to tests/screenshots/depth/005-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/005-hill-rush/?sim=1`;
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
async function until(page, fn, label, ms = 40000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const s = await state(page);
    if (fn(s)) return s;
    await page.waitForTimeout(250);
  }
  throw new Error('timeout waiting: ' + label + ' last=' + JSON.stringify(await state(page)));
}

// ---- 1) defaults, BET tally, BRAKE/SEND vote, checkpoint flag, PUSH rescue ----
let page = await newPage();
let s = await state(page);
check('idle defaults cruise/no bets/no pushes/no crew',
  s.driveMode === 'cruise' && s.bets === 0 && s.pushes === 0 && s.flagBonuses === 0 &&
  s.crewTop === null && s.finalBracket === null && s.betLocked === false && s.fuel > 90,
  `mode=${s.driveMode} fuel=${s.fuel} dist=${s.distance}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), hud: r('#hud-top') };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip inside HUD header (bottom chat zone clear)',
  rects.strip.bottom <= rects.hud.bottom + 2 && rects.strip.top > rects.hud.top && rects.hud.bottom < 760,
  JSON.stringify(rects));
await page.screenshot({ path: path.join(OUT, '005-idle.png') });

// PUSH too early (full tank) is rejected, plants no flag
await emit(page, [{ type: 'comment', name: 'Early', text: 'PUSH' }]);
await page.waitForTimeout(200);
s = await state(page);
check('PUSH rejected above 30% fuel, no flag planted',
  s.pushes === 0 && s.commandsRejected >= 1 && s.flags === 0,
  `pushes=${s.pushes} rejected=${s.commandsRejected} flags=${s.flags}`);

// BET: 4 bettors, Ava moves SHORT->MID, leader MID x3; bets plant no flags
await emit(page, [
  { type: 'comment', name: 'Ava', text: 'BET SHORT' },
  { type: 'comment', name: 'Bo', text: 'BET MID' },
  { type: 'comment', name: 'Cy', text: 'LONG' },
  { type: 'comment', name: 'Di', text: 'bet mid' },
  { type: 'comment', name: 'Ava', text: 'BET MID' },
]);
await page.waitForTimeout(250);
s = await state(page);
check('distance bets tallied, changeable, leader MID',
  s.bets === 4 && s.betLeader === 'MID' && s.betsByBracket.MID === 3 &&
  s.betsByBracket.LONG === 1 && s.betsByBracket.SHORT === 0 && s.flags === 0,
  JSON.stringify(s.betsByBracket));

// BRAKE wins 2-1 -> brake mode + mults; SEND surge flips it
await emit(page, [
  { type: 'comment', name: 'Ava', text: 'BRAKE' },
  { type: 'comment', name: 'Bo', text: 'BRAKE' },
  { type: 'comment', name: 'Cy', text: 'SEND IT' },
]);
await page.waitForTimeout(250);
s = await state(page);
check('BRAKE majority sets brake mode (slow + fuel-saving)',
  s.driveMode === 'brake' && s.brakeVotes === 2 && s.sendVotes === 1 &&
  s.speedMult === 0.55 && s.drainMult === 0.45 && s.flags === 0,
  `mode=${s.driveMode} ${s.brakeVotes}-${s.sendVotes}`);
await emit(page, [
  { type: 'comment', name: 'Di', text: 'SEND IT' },
  { type: 'comment', name: 'Eve', text: 'SEND' },
  { type: 'comment', name: 'Fay', text: 'SEND IT!' },
]);
await page.waitForTimeout(250);
s = await state(page);
check('SEND surge flips to send mode (fast + thirsty)',
  s.driveMode === 'send' && s.brakeVotes === 2 && s.sendVotes === 4 &&
  s.speedMult === 1.45 && s.drainMult === 1.7,
  `mode=${s.driveMode} ${s.brakeVotes}-${s.sendVotes}`);

// normal comment plants checkpoint flag ~80m ahead; passing it pays +4%
await emit(page, [{ type: 'comment', name: 'Liam', text: 'go go go!' }]);
await page.waitForTimeout(200);
s = await state(page);
check('comment plants checkpoint flag ahead',
  s.flags === 1 && s.nextFlagAt > s.distance + 55 && s.nextFlagAt < s.distance + 85,
  `flags=${s.flags} nextFlagAt=${s.nextFlagAt} dist=${s.distance}`);
{ // refresh SEND votes while waiting (headless rAF can run game-time slow)
  const tf = Date.now();
  while (Date.now() - tf < 60000) {
    s = await state(page);
    if (s.flagBonuses >= 1) break;
    await emit(page, [
      { type: 'comment', name: 'Di', text: 'SEND IT' },
      { type: 'comment', name: 'Eve', text: 'SEND IT' },
      { type: 'comment', name: 'Fay', text: 'SEND IT' },
    ]);
    await page.waitForTimeout(3000);
  }
  if (!(s.flagBonuses >= 1)) throw new Error('timeout flag bonus ' + JSON.stringify(s));
}
check('passing flag pays bonus fuel, credits planter',
  s.flagBonuses >= 1 && s.flagBonusFuel >= 4 && s.lastFlagBonus === 'Liam',
  `bonuses=${s.flagBonuses} fuelPaid=${s.flagBonusFuel} dist=${s.distance} fuel=${s.fuel}`);

// burn fuel in SEND mode (refresh votes) until PUSH unlocks; late BET rejected
let lateBetChecked = false;
const t0 = Date.now();
while (Date.now() - t0 < 120000) {
  s = await state(page);
  if (s.fuel <= 28 && s.phase === 'driving') break;
  if (!lateBetChecked && s.distance >= 150) {
    const betsBefore = s.bets, rejBefore = s.commandsRejected;
    await emit(page, [{ type: 'comment', name: 'Latecomer', text: 'BET LONG' }]);
    await page.waitForTimeout(200);
    s = await state(page);
    check('late BET rejected after 150m lock',
      s.betLocked === true && s.bets === betsBefore && s.commandsRejected > rejBefore,
      `bets=${s.bets} locked=${s.betLocked}`);
    lateBetChecked = true;
  }
  await emit(page, [
    { type: 'comment', name: 'Di', text: 'SEND IT' },
    { type: 'comment', name: 'Eve', text: 'SEND IT' },
    { type: 'comment', name: 'Fay', text: 'SEND IT' },
  ]);
  await page.waitForTimeout(3000);
}
s = await state(page);
check('fuel burned to PUSH threshold', s.fuel <= 30 && s.phase === 'driving',
  `fuel=${s.fuel} dist=${s.distance} mode=${s.driveMode}`);

// PUSH rescue: 3 unique pushers shove, instant repeat blocked by cooldown
await emit(page, [
  { type: 'comment', name: 'Ava', text: 'PUSH' },
  { type: 'comment', name: 'Bo', text: 'PUSH!' },
  { type: 'comment', name: 'Cy', text: 'push' },
]);
await page.waitForTimeout(250);
s = await state(page);
check('PUSH rescue shoves car, credited',
  s.pushes === 3 && s.pushActive === true && s.lastPusher === 'Cy',
  `pushes=${s.pushes} active=${s.pushActive} speed=${s.speedMps}`);
await emit(page, [{ type: 'comment', name: 'Ava', text: 'PUSH' }]);
await page.waitForTimeout(200);
s = await state(page);
check('PUSH per-viewer cooldown blocks spam', s.pushes === 3, 'pushes=' + s.pushes);
const stripDom = await page.evaluate(() => ({
  push: document.getElementById('d-push').textContent,
  mode: document.getElementById('d-mode').textContent,
  bet: document.getElementById('d-bet').textContent,
  cmds: document.querySelector('.d-cmds').textContent,
}));
check('depth strip DOM shows push/mode/bet/commands',
  /PUSH NOW/.test(stripDom.push) && /SEND IT|BRAKE|CRUISE/.test(stripDom.mode) &&
  /BET MID/.test(stripDom.bet) && /PUSH/.test(stripDom.cmds), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '005-feature.png') });
await page.waitForTimeout(2600);
await emit(page, [{ type: 'comment', name: 'Ava', text: 'PUSH' }]);
await page.waitForTimeout(250);
s = await state(page);
check('PUSH again after cooldown (or run ended pushing)',
  s.pushes === 4 || s.phase === 'results', `pushes=${s.pushes} phase=${s.phase} fuel=${s.fuel}`);

// flood: commands + bets + flags + gifts + likes/share/follow
const flood = [];
for (let i = 0; i < 16; i++) {
  flood.push({ type: 'comment', name: 'Fan' + i,
    text: ['PUSH', 'BRAKE', 'SEND IT', 'BET LONG', 'hello hill', 'PUSH'][i % 6] });
}
await emit(page, flood);
await emit(page, [
  { type: 'gift', name: 'Flood0', coins: 10 },
  { type: 'gift', name: 'Flood1', coins: 199 },
  { type: 'gift', name: 'Flood2', coins: 999 },
  { type: 'like', name: 'FloodLike', count: 300 },
  { type: 'share', name: 'FloodShare' },
  { type: 'follow', name: 'FloodFollow' },
]);
await page.waitForTimeout(2000);
s = await state(page);
check('flood survived, caps hold, phase sane',
  ['driving', 'results'].includes(s.phase) && s.pushes <= 30 && s.flags <= 12 && s.bets === 4,
  `phase=${s.phase} pushes=${s.pushes} flags=${s.flags} bets=${s.bets} fuel=${s.fuel}`);
await page.screenshot({ path: path.join(OUT, '005-flood.png') });
await page.setViewportSize({ width: 390, height: 693 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '005-phone.png') });
await page.close();

// ---- 2) crew ranks + BET resolution at run end ----
page = await newPage();
await emit(page, [
  { type: 'comment', name: 'Ava', text: 'BET SHORT' },
  { type: 'comment', name: 'Bo', text: 'BET MID' },
  { type: 'comment', name: 'Cy', text: 'BET LONG' },
  { type: 'comment', name: 'Di', text: 'BET MID' },
]);
await page.waitForTimeout(250);
// small gift = +20 crew points -> Pit Crew rank-up
await emit(page, [{ type: 'gift', name: 'Ava', coins: 10 }]);
await page.waitForTimeout(700);
s = await state(page);
check('crew rank-up: small gift makes Pit Crew, top crew named',
  s.crewTop && s.crewTop.name === 'Ava' && s.crewTop.title === 'Pit Crew' &&
  s.rankUps >= 1 && /Ava/.test(s.lastRankUp || ''),
  JSON.stringify(s.crewTop) + ' rankUps=' + s.rankUps);
// two more small gifts from Bo (queue-paced) -> 40 pts, still Pit Crew but top
await emit(page, [{ type: 'gift', name: 'Bo', coins: 10 }]);
await page.waitForTimeout(500);
await emit(page, [{ type: 'gift', name: 'Bo', coins: 10 }]);
await page.waitForTimeout(700);
s = await state(page);
check('crew points accumulate, Bo takes top crew',
  s.crewTop && s.crewTop.name === 'Bo' && s.crewTop.points >= 40 && s.crewSize >= 2,
  JSON.stringify(s.crewTop) + ' size=' + s.crewSize);
const crewDom = await page.evaluate(() => document.getElementById('d-crew').textContent);
check('crew chip shows top crew + title', /Bo/.test(crewDom) && /Pit Crew/.test(crewDom), crewDom);

// SEND IT burn to run end; bet resolves against final distance bracket
const t1 = Date.now();
while (Date.now() - t1 < 150000) {
  s = await state(page);
  if (s.phase === 'results') break;
  await emit(page, [
    { type: 'comment', name: 'Di', text: 'SEND IT' },
    { type: 'comment', name: 'Eve', text: 'SEND IT' },
    { type: 'comment', name: 'Fay', text: 'SEND IT' },
  ]);
  await page.waitForTimeout(3000);
}
s = await state(page);
const bracket = s.distance < 300 ? 'SHORT' : s.distance < 600 ? 'MID' : 'LONG';
const expectedWinners = { SHORT: ['Ava'], MID: ['Bo', 'Di'], LONG: ['Cy'] }[bracket];
check('run end resolves distance bet',
  s.phase === 'results' && s.finalBracket === bracket && s.betsResolved === 4 &&
  JSON.stringify([...s.betWinners].sort()) === JSON.stringify([...expectedWinners].sort()),
  `dist=${s.distance} bracket=${s.finalBracket} winners=${JSON.stringify(s.betWinners)}`);
const resultsDom = await page.evaluate(() => ({
  visible: !document.getElementById('results').classList.contains('hidden'),
  bets: document.getElementById('results-bets').textContent,
}));
check('results screen shows bet outcome',
  resultsDom.visible && /Distance bet:/.test(resultsDom.bets), resultsDom.bets);
await page.screenshot({ path: path.join(OUT, '005-results.png') });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-005: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
