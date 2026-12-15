// Depth proof for 007-gold-magnet: node tests/depth-007.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (AIM lanes + RICH pile bonus, next-medium BET + resolution,
// FLIP-vote REPEL polarity, named-coin RESCUE, HEAT/COOL/OVERHEAT),
// 0 pageerrors, screenshots to tests/screenshots/depth/007-*.png
// (idle/feature/heat/flood/phone/win; win via ?coins=60).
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
const URL1 = `http://127.0.0.1:${port}/games/007-gold-magnet/?sim=1`;
const URLWIN = `http://127.0.0.1:${port}/games/007-gold-magnet/?coins=60&sim=1`;
const browser = await chromium.launch({ args: ['--use-gl=swiftshader'] });

let pass = 0, fail = 0;
const check = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS', name, extra); }
  else { fail++; console.log('FAIL', name, extra); }
};
const errors = [];
async function newPage(url = URL1) {
  const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
  page.on('pageerror', e => errors.push('pageerror: ' + e.message));
  page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
  await page.goto(url, { waitUntil: 'load', timeout: 30000 });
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

// ---- 1) idle defaults, AIM/RICH, BET, FLIP repel, RESCUE, HEAT ----
let page = await newPage();
let s = await state(page);
check('idle defaults MID/rich LEFT/no heat/no votes/no bets',
  s.aimLane === 'MID' && s.aimTargetX === 540 && s.richSide === 'LEFT' && s.richBonus === false &&
  s.heat === 0 && s.overheated === false && s.flipVotes === 0 && s.flipNeeded === 5 &&
  s.repel === false && s.bets === 0 && s.nextMed === 'LIGHTNING' && s.rescues === 0 &&
  s.phase === 'pulling' && s.coins > 9000,
  `aim=${s.aimLane} rich=${s.richSide} coins=${s.coins} pull=${s.pullRate}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), hud: r('#topbar'), scene: r('#scene') };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip inside HUD header, scene/chat zone clear',
  rects.strip.bottom <= rects.hud.bottom + 2 && rects.strip.top > rects.hud.top &&
  rects.strip.bottom <= rects.scene.top + 4 && rects.hud.bottom < 400,
  JSON.stringify(rects));
await page.screenshot({ path: path.join(OUT, '007-idle.png') });

// AIM LEFT onto the rich pile: bonus pull, credited; instant re-aim blocked
await emit(page, [{ type: 'comment', name: 'Ava', text: 'LEFT' }]);
await page.waitForTimeout(200);
s = await state(page);
check('AIM LEFT sets lane/target, rich bonus pull x1.6',
  s.aimLane === 'LEFT' && s.aimTargetX === 270 && s.lastAimer === 'Ava' && s.aims === 1 &&
  s.richBonus === true && s.pullRate >= 3.1,
  `lane=${s.aimLane} pull=${s.pullRate} rich=${s.richSide}`);
await emit(page, [{ type: 'comment', name: 'Bo', text: 'RIGHT' }]);
await page.waitForTimeout(200);
s = await state(page);
check('AIM cooldown blocks instant re-aim', s.aimLane === 'LEFT' && s.aims === 1, 'lane=' + s.aimLane);
s = await until(page, x => x.magnetX < 400, 'magnet slides left', 6000);
check('magnet swung left', s.magnetX < 400, 'magnetX=' + s.magnetX);
s = await until(page, x => x.aimReadyInMs === 0, 'aim cooldown over', 6000);
await emit(page, [{ type: 'comment', name: 'Bo', text: 'MID' }]);
await page.waitForTimeout(250);
s = await state(page);
check('AIM MID after cooldown, rich bonus off',
  s.aimLane === 'MID' && s.aimTargetX === 540 && s.lastAimer === 'Bo' && s.richBonus === false,
  `lane=${s.aimLane} aims=${s.aims} pull=${s.pullRate}`);

// BET next medium: tally, changeable, no named coins dropped
await emit(page, [
  { type: 'comment', name: 'Ava', text: 'LIGHTNING' },
  { type: 'comment', name: 'Bo', text: 'BET LIGHTNING' },
  { type: 'comment', name: 'Cy', text: 'JAIL' },
  { type: 'comment', name: 'Di', text: 'lightning' },
  { type: 'comment', name: 'Cy', text: 'LIGHTNING' },
  { type: 'comment', name: 'Cy', text: 'BET JAIL' },
]);
await page.waitForTimeout(300);
s = await state(page);
check('medium bets tallied + changeable (L3/J1), no coins dropped',
  s.bets === 4 && s.betsByKind.LIGHTNING === 3 && s.betsByKind.JAIL === 1 && s.namedCoins === 0,
  JSON.stringify(s.betsByKind));
const stripDom = await page.evaluate(() => ({
  aim: document.getElementById('d-aim').textContent,
  heat: document.getElementById('d-heat').textContent,
  flip: document.getElementById('d-flip').textContent,
  bet: document.getElementById('d-bet').textContent,
  cmds: document.querySelector('.d-cmds').textContent,
}));
check('depth strip DOM shows aim/heat/flip/bet/commands',
  /AIM MID/.test(stripDom.aim) && /HEAT/.test(stripDom.heat) && /FLIP 0\/5/.test(stripDom.flip) &&
  /NEXT/.test(stripDom.bet) && /FLIP/.test(stripDom.cmds) && /COOL/.test(stripDom.cmds),
  JSON.stringify(stripDom));

// medium gift #1 = LIGHTNING: bet resolves, winners pull bonus, next = JAIL
const coinsBeforeMed = s.coins;
await emit(page, [{ type: 'gift', name: 'Zoe', coins: 199 }]);
await page.waitForTimeout(350);
s = await state(page);
check('medium gift resolves bet (3 winners +bonus, bets cleared, next JAIL)',
  s.betsResolved === 1 && s.betWins === 3 && s.betWinners.length === 3 &&
  s.betWinners.includes('Ava') && !s.betWinners.includes('Cy') &&
  s.bets === 0 && s.nextMed === 'JAIL' && coinsBeforeMed - s.coins >= 57,
  `winners=${JSON.stringify(s.betWinners)} drop=${coinsBeforeMed - s.coins} next=${s.nextMed}`);

// named coin (normal comment) + FLIP vote to repel
await emit(page, [{ type: 'comment', name: 'Liam', text: 'my coin!' }]);
await page.waitForTimeout(250);
s = await state(page);
check('normal comment still drops named coin', s.namedCoins === 1, 'named=' + s.namedCoins);
await emit(page, ['Ed', 'Fi', 'Gi', 'Hal', 'Ed'].map(n => ({ type: 'comment', name: n, text: 'FLIP' })));
await page.waitForTimeout(250);
s = await state(page);
check('FLIP votes distinct-only, 4/5 no repel yet',
  s.flipVotes === 4 && s.repel === false && s.flips === 0 && s.namedCoins === 1,
  `votes=${s.flipVotes}`);
await emit(page, [{ type: 'comment', name: 'Ivy', text: 'FLIP' }]);
await page.waitForTimeout(250);
s = await state(page);
check('5th FLIP triggers REPEL, credited, votes reset',
  s.repel === true && s.flips === 1 && s.lastFlipper === 'Ivy' && s.flipVotes === 0 && s.repelInSec > 0,
  `repel=${s.repel} inSec=${s.repelInSec} pull=${s.pullRate}`);
// sabotage during repel: small gift +100 repelled to +25
const coinsBeforeSab = s.coins;
await emit(page, [{ type: 'gift', name: 'Noah', coins: 10 }]);
await page.waitForTimeout(250);
s = await state(page);
check('repel pushes sabotage gold out (+25 not +100)',
  s.coins - coinsBeforeSab >= 14 && s.coins - coinsBeforeSab <= 27,
  `delta=${s.coins - coinsBeforeSab}`);
await page.screenshot({ path: path.join(OUT, '007-feature.png') });
await emit(page, [
  { type: 'comment', name: 'Jo', text: 'FLIP' },
  { type: 'comment', name: 'Kim', text: 'FLIP' },
]);
await page.waitForTimeout(250);
s = await state(page);
check('FLIP blocked during repel/cooldown', s.flips === 1 && s.flipVotes === 0,
  `flips=${s.flips} votes=${s.flipVotes} readyIn=${s.flipReadyInMs}`);

// named-coin rescue: Liam's coin pulled after 10s in the vault
s = await until(page, x => x.rescues >= 1, 'coin rescue', 20000);
check('RESCUE pulls named coin, owner titled Coin Scout',
  s.lastRescue === 'Liam' && s.lastRescueTitle === 'Coin Scout' &&
  s.topRescuer && s.topRescuer.name === 'Liam' && s.topRescuer.count === 1 && s.namedCoins === 0,
  `rescues=${s.rescues} last=${s.lastRescue} title=${s.lastRescueTitle}`);

// HEAT: like bursts heat the magnet; COOL works once per viewer per cd
for (let i = 0; i < 2; i++) {
  await emit(page, [{ type: 'like', name: 'HeatFan', count: 300 }]);
  await page.waitForTimeout(1150);
}
s = await until(page, x => x.heat >= 40, 'heat built (buckets landed)', 6000);
check('like bursts build HEAT', s.heat >= 40 && s.overheated === false, 'heat=' + s.heat);
const heatBeforeCool = s.heat;
await emit(page, [{ type: 'comment', name: 'Ivy', text: 'COOL' }]);
await page.waitForTimeout(200);
s = await state(page);
check('COOL drops heat, credited', s.cools === 1 && s.lastCooler === 'Ivy' && s.heat < heatBeforeCool,
  `heat ${heatBeforeCool}->${s.heat} cools=${s.cools}`);
await emit(page, [{ type: 'comment', name: 'Ivy', text: 'COOL' }]);
await page.waitForTimeout(200);
s = await state(page);
check('COOL per-viewer cooldown blocks spam', s.cools === 1, 'cools=' + s.cools);
for (let i = 0; i < 7 && !(await state(page)).overheated; i++) {
  await emit(page, [{ type: 'like', name: 'HeatFan', count: 300 }]);
  await page.waitForTimeout(1150);
}
s = await state(page);
check('sustained likes OVERHEAT: pull forced to 0',
  s.overheated === true && s.overheats === 1 && s.pullRate === 0 && s.overheatInSec > 0,
  `heat=${s.heat} inSec=${s.overheatInSec} pull=${s.pullRate}`);
await page.screenshot({ path: path.join(OUT, '007-heat.png') });
await emit(page, Array.from({ length: 8 }, (_, i) => ({ type: 'comment', name: 'Cool' + i, text: 'COOL' })));
s = await until(page, x => !x.overheated, 'cool ends overheat', 5000);
check('chat COOL spam ends overheat early', s.overheated === false && s.cools >= 6,
  `cools=${s.cools} heat=${s.heat}`);

// flood: commands + coins + gifts (medium #2 = jail, large reset) + likes/share/follow
const flood = [];
for (let i = 0; i < 16; i++) {
  flood.push({ type: 'comment', name: 'Fan' + i,
    text: ['LEFT', 'FLIP', 'COOL', 'LIGHTNING', 'hello coin', 'RIGHT'][i % 6] });
}
await emit(page, flood);
await emit(page, [
  { type: 'gift', name: 'Flood0', coins: 10 },
  { type: 'gift', name: 'Flood1', coins: 199 },
  { type: 'gift', name: 'Flood2', coins: 999 },
  { type: 'like', name: 'FloodLike', count: 120 },
  { type: 'share', name: 'FloodShare' },
  { type: 'follow', name: 'FloodFollow' },
]);
await page.waitForTimeout(1800);
s = await state(page);
check('flood survived, caps hold, jail from medium #2, flip still cooling down',
  s.phase === 'pulling' && s.namedCoins <= 12 && s.heat <= 100 &&
  s.jailed === true && s.flips === 1 && s.flipVotes === 0 && s.coins > 0,
  `phase=${s.phase} named=${s.namedCoins} heat=${s.heat} jailed=${s.jailed} coins=${s.coins}`);
await page.screenshot({ path: path.join(OUT, '007-flood.png') });
await page.setViewportSize({ width: 390, height: 693 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '007-phone.png') });
await page.close();

// ---- 2) win path via ?coins=60: bet bonus + lightning + follow clears vault ----
page = await newPage(URLWIN);
s = await state(page);
check('win page starts at 60 coins', s.coins <= 60 && s.coins > 50 && s.vault === 1, 'coins=' + s.coins);
await emit(page, [
  { type: 'comment', name: 'Ava', text: 'LIGHTNING' },
  { type: 'comment', name: 'Bo', text: 'BET LIGHTNING' },
]);
await page.waitForTimeout(250);
await emit(page, [{ type: 'gift', name: 'Zoe', coins: 199 }]);
await page.waitForTimeout(350);
await emit(page, [{ type: 'follow', name: 'Leo' }]);
s = await until(page, x => x.phase === 'won', 'vault cleared', 8000);
check('vault cleared, bet winners credited on win',
  s.wins === 1 && s.betWinners.length === 2 && s.coins === 0,
  `wins=${s.wins} winners=${JSON.stringify(s.betWinners)}`);
const winDom = await page.evaluate(() => ({
  visible: !document.getElementById('win').classList.contains('hidden'),
  lists: document.getElementById('win-lists').textContent,
}));
check('win screen shows helpers/rescues/flips line',
  winDom.visible && /Top helpers/.test(winDom.lists) && /Coin rescues/.test(winDom.lists),
  winDom.lists.replace(/\s+/g, ' ').slice(0, 160));
await page.screenshot({ path: path.join(OUT, '007-win.png') });
s = await until(page, x => x.vault === 2 && x.phase === 'pulling', 'next vault opens', 18000);
check('bigger vault 2 opens (15,000)', s.vault === 2 && s.vaultTotal === 15000 && s.coins > 14000,
  `vault=${s.vault} total=${s.vaultTotal} coins=${s.coins}`);
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-007: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
