// Depth proof for 029-sky-rope: node tests/depth-029.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (BREATHE calm meter 60+ recentres / 100 panic gasp,
// DASH/CREEP vote, FLOCK chaos vs SHOO x3, CATCH x3 comeback when wobbling,
// LANTERN per 5 gifts, Rope Crew XP ranks), normal comments unchanged,
// 0 pageerrors, screenshots tests/screenshots/depth/029-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/029-sky-rope/?sim=1`;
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
  await page.waitForTimeout(480); // queue gap 200ms + run
  return state();
}
const reset = async () => { await page.evaluate(() => window.__tiklive.reset()); await page.waitForTimeout(250); };

// ---- 1) idle defaults + one compact strip, scene not shrunk (was 1013px) ----
let s = await state();
check('idle defaults: calm 0, no votes/mode, no flock/catch/lantern/crew, attempts 3',
  s.calm === 0 && s.breaths === 0 && s.dashVotes === 0 && s.creepVotes === 0 && s.mode === null &&
  s.lanternPending === 0 && s.catch === null && s.topCrew === null && s.attemptsLeft === 3 && s.flocks === 0,
  `calm=${s.calm} mode=${s.mode} attempts=${s.attemptsLeft}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), hero: r('.p2-hero'), scene: r('#sr-canvas-wrap'), header: r('#sr-header') };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below hero, above scene, scene >=1013px (not shrunk)',
  rects.strip.height <= 54 && rects.strip.top >= rects.hero.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1013,
  JSON.stringify(rects));
await page.screenshot({ path: path.join(OUT, '029-idle.png') });

// ---- 2) normal comment unchanged; commands with nothing active are no-ops ----
await comment('Ava', 'you can do it!');
await page.waitForTimeout(400);
s = await state();
check('normal comment: +1 XP, +3 calm, no mode change',
  s.crew.Ava.xp === 1 && s.calm === 3 && s.mode === null,
  `xp=${s.crew.Ava && s.crew.Ava.xp} calm=${s.calm}`);
await comment('Ben', 'BREATHE'); // calm under 60
await comment('Cleo', 'SHOO');   // no flock
await comment('Dan', 'CATCH');   // no catch window
await comment('Eve', 'LANTERN'); // no lantern pending
await page.waitForTimeout(400);
s = await state();
check('BREATHE/SHOO/CATCH/LANTERN with nothing active: no-op, no XP, calm untouched',
  s.breaths === 0 && s.shooWins === 0 && s.catchSaves === 0 && s.lanternClaimed === 0 &&
  s.calm === 3 && !s.crew.Ben && !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve,
  `breaths=${s.breaths} calm=${s.calm}`);
await comment('Finn', 'breathe please'); // exact-word only: normal comment
await page.waitForTimeout(400);
s = await state();
check('"breathe please" is not a command: normal comment, calm 6',
  s.calm === 6 && s.crew.Finn.xp === 1, `calm=${s.calm}`);

// ---- 3) DASH/CREEP vote (switchable, tie = neutral) ----
await reset();
await comment('Ava', 'DASH');
await comment('Ben', 'creep'); // case-insensitive
await page.waitForTimeout(300);
s = await state();
check('DASH/CREEP tied 1-1: mode neutral, voters +2 XP',
  s.mode === null && s.dashVotes === 1 && s.creepVotes === 1 && s.crew.Ava.xp === 2 &&
  s.speedMul === 1 && s.driftMul === 1,
  `mode=${s.mode} votes=${s.dashVotes}-${s.creepVotes}`);
await comment('Cleo', 'DASH');
await page.waitForTimeout(300);
s = await state();
check('DASH leading 2-1: mode=dash, speed x1.5, drift x1.25',
  s.mode === 'dash' && s.dashVotes === 2 && s.speedMul === 1.5 && s.driftMul === 1.25,
  `mode=${s.mode} speed=${s.speedMul} drift=${s.driftMul}`);
await comment('Cleo', 'CREEP'); // switch sides
await page.waitForTimeout(300);
s = await state();
check('switching flips it 1-2: mode=creep, speed x0.65, drift x0.6, no double XP',
  s.mode === 'creep' && s.dashVotes === 1 && s.creepVotes === 2 &&
  s.speedMul === 0.65 && s.driftMul === 0.6 && s.crew.Cleo.xp === 2,
  `mode=${s.mode} votes=${s.dashVotes}-${s.creepVotes}`);
await comment('Cleo', 'CREEP'); // duplicate vote
await page.waitForTimeout(300);
s = await state();
check('duplicate vote is a no-op', s.creepVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.dashVotes}-${s.creepVotes}`);

// ---- 4) calm meter vs balance: charge to 61, FLOCK shove, SHOO x3, BREATHE ----
await reset();
await emit([{ type: 'like', name: 'Maya', count: 500 }]); await page.waitForTimeout(1300); // +25 calm
await emit([{ type: 'like', name: 'Maya', count: 500 }]); await page.waitForTimeout(1300); // +25 calm
await emit([{ type: 'follow', name: 'Omar' }]); await page.waitForTimeout(400);            // +8 calm
await comment('P1', 'steady now'); await page.waitForTimeout(300);                         // +3 calm
s = await state();
check('calm charged to 61 (likes 50 + follow 8 + comment 3), Omar +5 XP',
  s.calm === 61 && s.crew.Omar.xp === 5, `calm=${s.calm} omar=${JSON.stringify(s.crew.Omar)}`);
await comment('Chaos1', 'FLOCK');
await page.waitForTimeout(300);
s = await state();
check('FLOCK swarms: balance shoved >=20, chaos tally up',
  s.flockActive === true && s.flocks === 1 && Math.abs(s.balance) >= 20 &&
  s.topChaos && s.topChaos.name === 'Chaos1',
  `flock=${s.flockActive} balance=${s.balance} chaos=${JSON.stringify(s.topChaos)}`);
const stripDom = await page.evaluate(() => ({
  calm: document.getElementById('d-calm').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
  cta: document.getElementById('sr-cta').textContent,
}));
check('strip DOM shows BREATHE READY/vote/SHOO progress/rank, CTA teaches commands',
  /BREATHE 61!/.test(stripDom.calm) && /DASH 0/.test(stripDom.vote) &&
  /SHOO 0\/3/.test(stripDom.context) && /XP/.test(stripDom.rank) &&
  /BREATHE/.test(stripDom.cta) && /CATCH/.test(stripDom.cta), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '029-feature.png') });
await comment('Chaos2', 'FLOCK'); // active / 20s cooldown
await page.waitForTimeout(200);
s = await state();
check('second FLOCK inside cooldown is a no-op', s.flocks === 1, `flocks=${s.flocks}`);
await comment('L1', 'SHOO');
await comment('L2', 'SHOO');
await comment('L2', 'SHOO'); // duplicate viewer
await page.waitForTimeout(300);
s = await state();
check('SHOO x2 distinct (duplicate ignored): flock still swarming at 2/3',
  s.shoo === 2 && s.shooWins === 0 && s.flockActive === true,
  `shoo=${s.shoo} flock=${s.flockActive}`);
const balBeforeShoo = Math.abs(s.balance);
await comment('L3', 'SHOO');
await page.waitForTimeout(300);
s = await state();
check('3rd SHOO scatters the flock and steadies balance, shooers +5 XP',
  s.shooWins === 1 && s.shoo === 0 && s.flockActive === false &&
  Math.abs(s.balance) < balBeforeShoo && s.crew.L1.xp === 5,
  `wins=${s.shooWins} balance=${s.balance} before=${balBeforeShoo}`);
await comment('Uma', 'BREATHE');
await page.waitForTimeout(300);
s = await state();
check('BREATHE at 61: balance recentred, calm spent, Uma promoted Spotter (10 XP)',
  s.breaths === 1 && s.calm === 0 && Math.abs(s.balance) < 14 &&
  s.crew.Uma.xp === 10 && s.crew.Uma.rank === 1,
  `breaths=${s.breaths} balance=${s.balance} uma=${JSON.stringify(s.crew.Uma)}`);

// ---- 5) overfill: calm hitting 100 unspent = PANIC GASP ----
await emit([{ type: 'like', name: 'Maya', count: 500 }]); await page.waitForTimeout(1300); // 25
await emit([{ type: 'like', name: 'Maya', count: 500 }]); await page.waitForTimeout(1300); // 50
await emit([{ type: 'like', name: 'Maya', count: 500 }]); await page.waitForTimeout(1300); // 75
await emit([{ type: 'follow', name: 'Omar' }]); await page.waitForTimeout(400);            // 83
await emit([{ type: 'share', name: 'Omar' }]); await page.waitForTimeout(300);             // 88
await comment('Q1', 'fill it'); await comment('Q2', 'fill it');
await comment('Q3', 'fill it'); await comment('Q4', 'fill it');                            // 100
await page.waitForTimeout(400);
s = await state();
check('calm hitting 100 unspent: PANIC GASP, calm 0, balance shoved >=20',
  s.panics === 1 && s.calm === 0 && Math.abs(s.balance) >= 20,
  `panics=${s.panics} calm=${s.calm} balance=${s.balance}`);

// ---- 6) LANTERN milestone per 5 gifts ----
await reset();
for (let i = 1; i <= 5; i++) s = await gift('Gifter' + i, 10); // small: +4 calm each
check('5th gift drops a LANTERN, calm 20 from crowd gasps, chaos leader set',
  s.totalGifts === 5 && s.lanternPending === 1 && s.calm === 20 &&
  s.topChaos && s.topChaos.name === 'Gifter1',
  `gifts=${s.totalGifts} lantern=${s.lanternPending} calm=${s.calm}`);
await comment('Uma', 'LANTERN');
await page.waitForTimeout(300);
s = await state();
check('LANTERN claims light: calm +30, Uma Spotter (15 XP)',
  s.lanternClaimed === 1 && s.lanternPending === 0 && s.calm === 50 &&
  s.crew.Uma.xp === 15 && s.crew.Uma.rank === 1,
  `claimed=${s.lanternClaimed} calm=${s.calm} uma=${JSON.stringify(s.crew.Uma)}`);
await comment('Vic', 'LANTERN'); // nothing left
await page.waitForTimeout(300);
s = await state();
check('second LANTERN is a no-op', s.lanternClaimed === 1 && !s.crew.Vic, `claimed=${s.lanternClaimed}`);

// ---- 7) CATCH x3 comeback when the walker wobbles ----
await reset();
s = await gift('Zoe', 199); // medium: wind gust +-25 for 4s
await comment('Chaos1', 'FLOCK'); // flock rides the gust: shove + drift same sign
let catchOpen = false;
for (let i = 0; i < 60; i++) {
  await page.waitForTimeout(150);
  s = await state();
  if (s.catch !== null) { catchOpen = true; break; }
  if (s.attemptsLeft < 3) break; // fell first — fail below
}
check('wobble |balance|>=50 opens CATCH window at 0/3',
  catchOpen && s.catch === 0 && s.catchSaves === 0,
  `catch=${s.catch} balance=${s.balance} attempts=${s.attemptsLeft}`);
await page.screenshot({ path: path.join(OUT, '029-catch.png') });
await comment('W1', 'CATCH');
await comment('W2', 'CATCH');
await comment('W2', 'CATCH'); // duplicate
await page.waitForTimeout(300);
s = await state();
check('CATCH x2 distinct: still open at 2/3, no save yet',
  s.catch === 2 && s.catchSaves === 0, `catch=${s.catch}`);
await comment('W3', 'CATCH');
await page.waitForTimeout(400);
s = await state();
check('3rd CATCH saves it: balance recentred, gust cleared, catch crew +10 XP, no reopen',
  s.catchSaves === 1 && s.catch === null && Math.abs(s.balance) < 35 &&
  s.gustActive === false && s.crew.W1.xp === 10,
  `saves=${s.catchSaves} balance=${s.balance} gust=${s.gustActive}`);

// ---- 8) flood ----
await reset();
const flood = [];
const texts = ['steady!', 'DASH', 'CREEP', 'BREATHE', 'breathe please', 'FLOCK', 'SHOO', 'LANTERN', 'CATCH', 'dash'];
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
check('flood survived, caps hold, depth state sane',
  s.totalGifts === 3 && s.calm <= 100 && s.lanternPending <= 3 &&
  Object.keys(s.crew).length >= 8 && s.shoo <= 3 && (s.catch === null || s.catch <= 3),
  `gifts=${s.totalGifts} calm=${s.calm} crew=${Object.keys(s.crew).length} mode=${s.mode} panics=${s.panics}`);
await page.screenshot({ path: path.join(OUT, '029-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '029-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-029: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
