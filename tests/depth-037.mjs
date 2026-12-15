// Depth proof for 037-error-storm: node tests/depth-037.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (GLITCH meter 60-99 wave / 100 reboot wipe, CHAOS/SHIELD
// vote 3-to-switch, periodic VIRUS hazard vs ANTIVIRUS x3 + expiry boss,
// RESTORE x3 comeback after reboot and after game over, GOLDEN error every
// 5 gifts, Storm Crew XP ranks persisted in localStorage), normal/MORE
// comments unchanged in windows, 0 pageerrors,
// screenshots tests/screenshots/depth/037-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/037-error-storm/?sim=1`;
const browser = await chromium.launch({ args: ['--use-gl=swiftshader'] });

let pass = 0, fail = 0;
const check = (name, cond, extra = '') => {
  if (cond) { pass++; console.log('PASS', name, extra); }
  else { fail++; console.log('FAIL', name, extra); }
};
const errors = [];
const page = await browser.newPage({ viewport: { width: 1080, height: 1920 } });
page.on('pageerror', e => errors.push('pageerror: ' + e.message));
page.on('console', m => { if (m.type() === 'error') errors.push('console: ' + m.text()); });
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
await page.evaluate(() => window.__tiklive.reset());
await page.waitForTimeout(250);
const emit = evs => page.evaluate((list) => {
  for (const e of list) window.TikLive.emit({ ...e, viewer: { name: e.name, photoUrl: '' } });
}, evs);
const state = () => page.evaluate(() => window.__tiklive.state());
const comment = (name, text) => emit([{ type: 'comment', name, text }]);
async function gift(name, coins) {
  await emit([{ type: 'gift', name, coins }]);
  await page.waitForTimeout(260); // queue gap 200ms + run
  return state();
}
const reset = async () => { await page.evaluate(() => window.__tiklive.reset()); await page.waitForTimeout(250); };

// ---- 1) idle defaults + one compact strip, scene not shrunk (was 1066px) ----
let s = await state();
check('idle defaults: glitch 0, no mode/votes, no hazard/restore/golden/crew, periodic VIRUS armed',
  s.glitch === 0 && s.glitches === 0 && s.mode === null && s.chaosVotes === 0 && s.shieldVotes === 0 &&
  s.hazardActive === false && s.restore === null && s.goldensSpawned === 0 && s.topCrew === null &&
  s.windowsOpen === 0 && s.hazardInMs > 0 && s.hazardInMs <= 35000,
  `glitch=${s.glitch} mode=${s.mode} hazardInMs=${s.hazardInMs}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#es-header'), scene: r('#es-desktop'),
    cta: document.getElementById('es-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above scene, scene >=1066px (not shrunk)',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1066,
  JSON.stringify(rects));
check('rotating prompt teaches GLITCH/ANTIVIRUS', /GLITCH/.test(rects.cta) && /ANTIVIRUS/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '037-idle.png') });

// ---- 2) normal + MORE comments spawn nothing; depth words with nothing active are no-ops ----
await comment('Ava', 'hello desktop!');
await comment('Ava2', 'MORE'); // existing rule off by default: still no window
await page.waitForTimeout(400);
s = await state();
check('normal/MORE comment: no windows, +1 XP each, +3 glitch each',
  s.windowsOpen === 0 && s.crew.Ava.xp === 1 && s.glitch === 6,
  `windows=${s.windowsOpen} glitch=${s.glitch}`);
await comment('Ben', 'GLITCH');     // meter under 60
await comment('Cleo', 'ANTIVIRUS'); // no hazard
await comment('Dan', 'RESTORE');    // nothing to restore
await page.waitForTimeout(400);
s = await state();
check('GLITCH/ANTIVIRUS/RESTORE with nothing active: no-op, no XP, meter untouched',
  s.glitches === 0 && s.antivirusWins === 0 && s.restores === 0 && s.glitch === 6 &&
  !s.crew.Ben && !s.crew.Cleo && !s.crew.Dan,
  `glitch=${s.glitch}`);
await comment('Eve', 'glitch please'); // exact-word only: normal comment
await page.waitForTimeout(400);
s = await state();
check('"glitch please" is not a command: normal comment, meter 9',
  s.glitch === 9 && s.crew.Eve.xp === 1, `glitch=${s.glitch}`);

// ---- 3) CHAOS/SHIELD vote: 3 votes switch, switchable, no double XP ----
await reset();
await comment('Ava', 'CHAOS');
await comment('Ben', 'shield'); // case-insensitive
await page.waitForTimeout(300);
s = await state();
check('CHAOS/SHIELD 1-1: mode neutral, voters +2 XP',
  s.mode === null && s.chaosVotes === 1 && s.shieldVotes === 1 && s.crew.Ava.xp === 2,
  `mode=${s.mode} votes=${s.chaosVotes}-${s.shieldVotes}`);
await comment('Cleo', 'CHAOS');
await page.waitForTimeout(300);
s = await state();
check('CHAOS leading 2-1: still neutral (needs 3)', s.mode === null && s.chaosVotes === 2,
  `mode=${s.mode} votes=${s.chaosVotes}-${s.shieldVotes}`);
await comment('Cleo', 'SHIELD'); // switch sides
await page.waitForTimeout(300);
s = await state();
check('switching flips it 1-2: no double XP',
  s.mode === null && s.chaosVotes === 1 && s.shieldVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.chaosVotes}-${s.shieldVotes}`);
await comment('Dave', 'CHAOS');
await comment('Eve', 'CHAOS'); // 3rd CHAOS vote switches the mode
await page.waitForTimeout(300);
s = await state();
check('3rd CHAOS vote: mode=chaos, votes reset for the next switch',
  s.mode === 'chaos' && s.modeSwitches === 1 && s.chaosVotes === 0 && s.shieldVotes === 0,
  `mode=${s.mode} switches=${s.modeSwitches}`);
s = await gift('Finn', 10); // small: 1 + 1 chaos extra
check('CHAOS mode: small gift spawns 2 windows, meter +8, Finn +5 XP',
  s.windowsOpen === 2 && s.glitch === 8 && s.crew.Finn.xp === 5,
  `windows=${s.windowsOpen} glitch=${s.glitch}`);
await comment('Gina', 'SHIELD');
await comment('Hank', 'SHIELD');
await comment('Ivy', 'SHIELD');
await page.waitForTimeout(300);
s = await state();
check('3 SHIELD votes switch back: mode=shield, ambient drip doubled',
  s.mode === 'shield' && s.modeSwitches === 2 && s.ambientMs === 20000,
  `mode=${s.mode} ambientMs=${s.ambientMs}`);
s = await gift('Jay', 10); // small: no chaos extra now
check('SHIELD mode: small gift spawns 1 window (3 total), meter 16',
  s.windowsOpen === 3 && s.glitch === 16,
  `windows=${s.windowsOpen} glitch=${s.glitch}`);

// ---- 4) glitch meter: charge to 69, GLITCH wave; golden at 5th gift; 100 reboots; RESTORE comeback ----
await reset();
s = await gift('Zoe', 199); // medium: 3 windows, +12 meter, +8 XP
check('medium gift: 3 windows, +12 meter, Zoe +8 XP, no golden yet',
  s.windowsOpen === 3 && s.glitch === 12 && s.crew.Zoe.xp === 8 && s.goldensSpawned === 0,
  `windows=${s.windowsOpen} glitch=${s.glitch}`);
for (let i = 1; i <= 3; i++) s = await gift('Railer' + i, 10); // small, +8 meter each
await emit([{ type: 'follow', name: 'Omar' }]); // +1 window, +8 meter
await page.waitForTimeout(300);
await emit([{ type: 'like', name: 'Maya', count: 500 }]); // +25 meter, +1 like window
await page.waitForTimeout(300);
s = await state();
check('meter charged to 69 (medium 12 + smalls 24 + follow 8 + likes 25), 8 windows, Omar +5 XP',
  s.glitch === 69 && s.windowsOpen === 8 && s.totalGifts === 4 && s.crew.Omar.xp === 5,
  `glitch=${s.glitch} windows=${s.windowsOpen} gifts=${s.totalGifts}`);
const stripDom = await page.evaluate(() => ({
  glitch: document.getElementById('d-glitch').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows GLITCH READY/vote/golden progress/rank',
  /GLITCH 69 READY/.test(stripDom.glitch) && /CHAOS 0\/3/.test(stripDom.vote) &&
  /golden 4\/5/.test(stripDom.context) && /Zoe/.test(stripDom.rank), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '037-feature.png') });
const beforeWave = s.windowsOpen;
await comment('Uma', 'GLITCH');
await page.waitForTimeout(300);
s = await state();
check('GLITCH at 69: +4 window wave, meter spent, Uma promoted Popup Pusher (10 XP)',
  s.glitches === 1 && s.glitch === 0 && s.windowsOpen >= beforeWave + 4 && s.windowsOpen <= beforeWave + 5 &&
  s.crew.Uma.xp === 10 && s.crew.Uma.rank === 1,
  `windows=${s.windowsOpen} (was ${beforeWave}) uma=${JSON.stringify(s.crew.Uma)}`);
const beforeGolden = s.windowsOpen;
s = await gift('Ethan', 999); // large: 5 + boss, 5th gift drops GOLDEN, +18 meter
check('5th gift (large): 5+boss+GOLDEN windows, Ethan +20 XP, meter 18',
  s.windowsOpen >= beforeGolden + 7 && s.windowsOpen <= beforeGolden + 8 && s.goldensSpawned === 1 && s.goldenOpen === 1 &&
  s.bossOpen === 1 && s.crew.Ethan.xp === 20 && s.glitch === 18,
  `windows=${s.windowsOpen} (was ${beforeGolden}) golden=${s.goldenOpen} boss=${s.bossOpen}`);
const remainingBefore = s.remainingMs;
for (let i = 0; i < 5 && s.goldensClosed === 0; i++) { // close topmost until the golden (ambient may sit on top)
  await page.evaluate(() => window.__errorStormCloseOne());
  await page.waitForTimeout(200);
  s = await state();
}
check('closing GOLDEN: +4 bonus score, +5s on the clock, score counts it',
  s.goldensClosed === 1 && s.goldenOpen === 0 && s.bonusScore === 4 &&
  s.remainingMs > remainingBefore + 2500 && s.score === s.totalClosed + s.roundsSurvived + 4,
  `bonus=${s.bonusScore} remaining=${s.remainingMs} (was ${remainingBefore}) score=${s.score}`);
// overcharge in one synchronous batch: likes 25x3, comments 3x3 = 18+84 = 102
const beforeReboot = s.windowsOpen;
await emit([
  { type: 'like', name: 'Maya', count: 500 },
  { type: 'like', name: 'Maya', count: 500 },
  { type: 'like', name: 'Maya', count: 500 },
  { type: 'comment', name: 'P1', text: 'charge it' },
  { type: 'comment', name: 'P2', text: 'charge it' },
  { type: 'comment', name: 'P3', text: 'charge it' },
]);
await page.waitForTimeout(300);
s = await state();
check('meter hitting 100 unspent: REBOOT wipes 6 oldest (boss survives), meter 0, RESTORE opens',
  s.reboots === 1 && s.glitch === 0 && s.windowsOpen <= beforeReboot - 5 && s.windowsOpen >= beforeReboot - 7 &&
  s.bossOpen === 1 && s.restore === 0 && s.restoreKind === 'reboot',
  `windows=${s.windowsOpen} (was ${beforeReboot}) restore=${s.restore}`);
await page.screenshot({ path: path.join(OUT, '037-reboot.png') });
await comment('W1', 'RESTORE');
await comment('W2', 'RESTORE');
await comment('W2', 'RESTORE'); // duplicate viewer
await page.waitForTimeout(300);
s = await state();
check('RESTORE x2 distinct (duplicate ignored): still open at 2/3',
  s.restore === 2 && s.restores === 0, `restore=${s.restore}`);
const beforeRestore = s.windowsOpen;
await comment('W3', 'RESTORE');
await page.waitForTimeout(300);
s = await state();
check('3rd RESTORE respawns 3 wiped windows, crew +10 XP, comeback spent',
  s.restores === 1 && s.restore === null && s.windowsOpen >= beforeRestore + 3 && s.windowsOpen <= beforeRestore + 4 &&
  s.crew.W1.xp === 10 && s.crew.W1.rank === 1,
  `windows=${s.windowsOpen} (was ${beforeRestore}) restores=${s.restores}`);
await comment('W1', 'RESTORE'); // nothing left
await page.waitForTimeout(300);
s = await state();
check('second RESTORE is a no-op', s.restores === 1 && s.crew.W1.xp === 10, `restores=${s.restores}`);

// ---- 5) VIRUS hazard vs ANTIVIRUS x3, expiry drops a boss ----
const beforeVirus = s.windowsOpen;
await comment('Chaos1', 'VIRUS');
await page.waitForTimeout(300);
s = await state();
check('VIRUS unleashes the hazard: virus window spawns, ANTIVIRUS open, caller tally + XP',
  s.hazardActive === true && s.hazards === 1 && s.antivirus === 0 &&
  s.windowsOpen >= beforeVirus + 1 && s.windowsOpen <= beforeVirus + 2 && s.topVirusCaller.name === 'Chaos1' && s.crew.Chaos1.xp === 5,
  `hazards=${s.hazards} antivirus=${s.antivirus} windows=${s.windowsOpen}`);
await page.screenshot({ path: path.join(OUT, '037-virus.png') });
await comment('Chaos2', 'VIRUS'); // already active
await page.waitForTimeout(300);
s = await state();
check('second VIRUS while active is a no-op', s.hazards === 1, `hazards=${s.hazards}`);
await comment('L1', 'ANTIVIRUS');
await comment('L2', 'ANTIVIRUS');
await comment('L2', 'ANTIVIRUS'); // duplicate viewer
await page.waitForTimeout(300);
s = await state();
check('ANTIVIRUS x2 distinct (duplicate ignored): hazard still on at 2/3',
  s.antivirus === 2 && s.antivirusWins === 0 && s.hazardActive === true,
  `antivirus=${s.antivirus} active=${s.hazardActive}`);
await comment('L3', 'ANTIVIRUS');
await page.waitForTimeout(300);
s = await state();
check('3rd ANTIVIRUS purges the virus, antivirus crew +5 XP',
  s.antivirusWins === 1 && s.antivirus === null && s.hazardActive === false && s.crew.L1.xp === 5,
  `wins=${s.antivirusWins}`);
await page.evaluate(() => window.__errorStormDepth.forceHazard());
await page.waitForTimeout(300);
s = await state();
const beforeExpiry = s.windowsOpen, bossBefore = s.bossOpen;
check('periodic hazard hook forces a second hazard', s.hazardActive === true && s.hazards === 2,
  `hazards=${s.hazards}`);
await page.evaluate(() => window.__errorStormDepth.expireHazard());
await page.waitForTimeout(500);
s = await state();
check('hazard expiry drops a BOSS window and ends the hazard',
  s.hazardExpiries === 1 && s.hazardActive === false &&
  s.windowsOpen >= beforeExpiry + 1 && s.windowsOpen <= beforeExpiry + 2 && s.bossOpen === bossBefore + 1,
  `expiries=${s.hazardExpiries} windows=${s.windowsOpen} boss=${s.bossOpen}`);

// ---- 6) game-over RESTORE revive ----
await page.evaluate(() => window.__errorStormDepth.expireRound());
for (let i = 0; i < 25; i++) { await page.waitForTimeout(300); s = await state(); if (s.phase === 'over') break; }
check('timer out with windows open: game over, RESTORE opens for the revive',
  s.phase === 'over' && s.restore === 0 && s.restoreKind === 'over',
  `phase=${s.phase} restore=${s.restore}`);
await comment('R1', 'RESTORE');
await comment('R2', 'RESTORE');
await page.waitForTimeout(300);
s = await state();
check('RESTORE x2: still game over at 2/3', s.phase === 'over' && s.restore === 2,
  `phase=${s.phase} restore=${s.restore}`);
await comment('R3', 'RESTORE');
await page.waitForTimeout(300);
s = await state();
check('3rd RESTORE revives the round with 10s, crew +10 XP',
  s.phase === 'playing' && s.remainingMs > 8000 && s.remainingMs <= 10000 &&
  s.restores === 2 && s.crew.R1.xp === 10,
  `phase=${s.phase} remaining=${s.remainingMs} restores=${s.restores}`);

// ---- 7) Storm Crew XP persists in localStorage across reload; reset clears it ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ethan 20 XP on top), meter/windows fresh',
  s.topCrew && s.topCrew.name === 'Ethan' && s.topCrew.xp === 20 && s.glitch === 0 && s.windowsOpen === 0,
  `topCrew=${JSON.stringify(s.topCrew)} glitch=${s.glitch}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('037-error-storm-storm-crew'));
check('reset clears crew + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 8) flood ----
const flood = [];
const texts = ['hello desktop', 'CHAOS', 'SHIELD', 'GLITCH', 'glitch please', 'VIRUS', 'ANTIVIRUS', 'RESTORE', 'MORE', 'close them all'];
for (let i = 0; i < 20; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: texts[i % texts.length] });
await emit(flood);
await emit([
  { type: 'gift', name: 'Fan0', coins: 10 },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'gift', name: 'Fan5', coins: 999 },
  { type: 'like', name: 'Fan0', count: 250 },
  { type: 'share', name: 'Fan0' },
  { type: 'follow', name: 'Fan2' },
]);
await page.waitForTimeout(2400);
s = await state();
check('flood survived, caps hold, depth state sane (meter 90, no reboot, virus held at 2/3)',
  s.totalGifts === 3 && s.glitch === 90 && s.reboots === 0 && s.glitches === 0 &&
  s.hazardActive === true && s.antivirus === 2 && s.windowsOpen >= 15 && s.windowsOpen <= 40 &&
  Object.keys(s.crew).length >= 10,
  `gifts=${s.totalGifts} glitch=${s.glitch} windows=${s.windowsOpen} crew=${Object.keys(s.crew).length} mode=${s.mode}`);
await page.screenshot({ path: path.join(OUT, '037-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '037-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-037: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
