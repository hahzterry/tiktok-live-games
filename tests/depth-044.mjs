// Depth proof for 044-brick-box: node tests/depth-044.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (MIXER pressure POUR 60-99 +8% fill / 100 MIXER BURST -8%,
// TOWER/GOLD first-to-3 build-plan vote, periodic TREMOR vs BRACE x3,
// REBUILD x3 comeback after a topple 8%+ below peak, GOLDEN BRICK claim
// every 5 gifts, Build Crew XP ranks persisted in localStorage), normal
// comment/BIG block flow unchanged, 0 pageerrors, screenshots
// tests/screenshots/depth/044-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/044-brick-box/?sim=1`;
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
  await page.waitForTimeout(300); // queue gap 200ms + run
  return state();
}
const reset = async () => { await page.evaluate(() => window.__tiklive.reset()); await page.waitForTimeout(250); };
async function settle() {
  let s = await state();
  for (let i = 0; i < 48 && (s.falling > 0 || s.queued > 0); i++) {
    await page.waitForTimeout(250); s = await state();
  }
  return s;
}

// ---- 1) idle defaults + one compact strip, scene not shrunk (was 1535px) ----
let s = await state();
check('idle defaults: mixer 0, no votes/mode, no quake/rebuild/brick/crew, periodic tremor armed',
  s.mixer === 0 && s.pours === 0 && s.towerVotes === 0 && s.goldVotes === 0 && s.mode === null &&
  s.bricksPending === 0 && s.rebuild === null && s.topCrew === null && s.phase === 'building' &&
  s.quakes === 0 && s.quakeInMs > 0 && s.quakeInMs <= 50000 && s.fillExact === 0,
  `mixer=${s.mixer} mode=${s.mode} quakeInMs=${s.quakeInMs}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#bb-header'), scene: r('#bb-scene'),
    cta: document.getElementById('bb-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above scene, scene >=1535px (not shrunk)',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1535,
  JSON.stringify(rects));
check('CTA teaches POUR/BRACE', /POUR/.test(rects.cta) && /BRACE/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '044-idle.png') });

// ---- 2) normal comment unchanged; depth words with nothing active are no-ops ----
await comment('Ava', 'hello site!');
s = await settle();
check('normal comment: block settles +1% fill, +1 XP, +3 mixer',
  s.fillExact === 1 && s.blocks === 1 && s.crew.Ava.xp === 1 && s.mixer === 3 && s.mode === null,
  `fill=${s.fillExact} xp=${s.crew.Ava && s.crew.Ava.xp} mixer=${s.mixer}`);
await comment('Ben', 'POUR');     // mixer under 60
await comment('Cleo', 'BRACE');   // no tremor
await comment('Dan', 'REBUILD');  // no comeback open
await comment('Eve', 'BRICK');    // no golden brick pending
await comment('Finn', 'QUAKE');   // pile too low to tremble
await page.waitForTimeout(300);
s = await state();
check('POUR/BRACE/REBUILD/BRICK/QUAKE with nothing active: no-op, no XP, mixer/fill untouched',
  s.pours === 0 && s.braceWins === 0 && s.rebuildSaves === 0 && s.bricksClaimed === 0 && s.quakes === 0 &&
  s.mixer === 3 && s.fillExact === 1 && s.blocks === 1 &&
  !s.crew.Ben && !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve && !s.crew.Finn,
  `mixer=${s.mixer} fill=${s.fillExact}`);
await comment('Gina', 'pour please'); // exact-word only: normal comment
s = await settle();
check('"pour please" is not a command: block drops, mixer 6, fill 2',
  s.mixer === 6 && s.fillExact === 2 && s.crew.Gina.xp === 1, `mixer=${s.mixer} fill=${s.fillExact}`);

// ---- 3) TOWER/GOLD vote: switchable, first to 3 sets the plan; GOLD/TOWER effects ----
await reset();
await comment('Ava', 'TOWER');
await comment('Ben', 'gold'); // case-insensitive
await comment('Cleo', 'TOWER');
await page.waitForTimeout(300);
s = await state();
check('TOWER leading 2-1 but under 3: no plan yet, voters +2 XP',
  s.mode === null && s.towerVotes === 2 && s.goldVotes === 1 && s.crew.Ava.xp === 2,
  `mode=${s.mode} votes=${s.towerVotes}-${s.goldVotes}`);
await comment('Cleo', 'GOLD'); // switch sides
await page.waitForTimeout(300);
s = await state();
check('switching flips it 1-2: still no plan, no double XP',
  s.mode === null && s.towerVotes === 1 && s.goldVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.towerVotes}-${s.goldVotes}`);
await comment('Cleo', 'GOLD'); // duplicate vote
await page.waitForTimeout(300);
s = await state();
check('duplicate vote is a no-op', s.goldVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.towerVotes}-${s.goldVotes}`);
await comment('Dave', 'GOLD'); // third gold vote
await page.waitForTimeout(300);
s = await state();
check('first to 3: GOLD plan on for ~45s, votes reset',
  s.mode === 'gold' && s.towerVotes === 0 && s.goldVotes === 0 && s.modeRemainingMs > 40000,
  `mode=${s.mode} remaining=${s.modeRemainingMs}`);
await emit([{ type: 'like', name: 'Maya', count: 20 }]);
await page.waitForTimeout(900); // like batch 500ms, then golden block falls
s = await settle();
check('GOLD plan: 20 likes = golden block +3% fill (not +2), mixer +2',
  s.fillExact === 3 && s.mixer === 2, `fill=${s.fillExact} mixer=${s.mixer}`);
await comment('Eve', 'TOWER');
await comment('Frank', 'TOWER');
await comment('Gina', 'TOWER');
await page.waitForTimeout(300);
s = await state();
check('fresh vote first to 3: TOWER plan replaces GOLD',
  s.mode === 'tower' && s.modeRemainingMs > 40000, `mode=${s.mode}`);
await comment('Liam', 'BIG');
s = await settle();
check('TOWER plan: BIG block +3% fill (not +2), fill 6, mixer 5',
  s.fillExact === 6 && s.mixer === 5, `fill=${s.fillExact} mixer=${s.mixer}`);

// ---- 4) mixer: charge to 62, POUR +8%; GOLDEN BRICK at 5th gift ----
await reset();
s = await gift('Zoe', 999); // large: +20 XP, +18 mixer, +10% boost
check('large gift: +18 mixer, +10% fill, Zoe +20 XP, no brick yet',
  s.mixer === 18 && s.fillExact === 10 && s.crew.Zoe.xp === 20 && s.bricksPending === 0,
  `mixer=${s.mixer} fill=${s.fillExact} zoe=${JSON.stringify(s.crew.Zoe)}`);
s = await gift('Ethan', 999);
s = await gift('Ruby', 999);
s = await gift('Railer1', 10); // small: +8 mixer, 3 blocks
s = await settle();
check('mixer charged to 62 (large x3 = 54 + small 8), fill 33 after blocks settle',
  s.mixer === 62 && s.fillExact === 33 && s.totalGifts === 4,
  `mixer=${s.mixer} fill=${s.fillExact} gifts=${s.totalGifts}`);
const stripDom = await page.evaluate(() => ({
  mixer: document.getElementById('d-mixer').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows POUR READY/vote/brick progress/rank',
  /POUR 62!/.test(stripDom.mixer) && /TOWER 0/.test(stripDom.vote) &&
  /brick 4\/5/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '044-feature.png') });
await comment('Uma', 'POUR');
s = await state();
check('POUR at 62: +8% fill (41), mixer spent, Uma promoted Bricklayer (10 XP)',
  s.pours === 1 && s.mixer === 0 && s.fillExact === 41 && s.crew.Uma.xp === 10 && s.crew.Uma.rank === 1,
  `pours=${s.pours} fill=${s.fillExact}`);
s = await gift('Giver5', 999); // 5th gift drops the golden brick
check('5th gift: GOLDEN BRICK pending, fill 51, mixer 18',
  s.bricksPending === 1 && s.fillExact === 51 && s.mixer === 18,
  `bricks=${s.bricksPending} fill=${s.fillExact} mixer=${s.mixer}`);
await comment('Vic', 'BRICK');
s = await state();
check('BRICK claims golden brick: +6% fill (57), Vic Bricklayer (15 XP)',
  s.bricksClaimed === 1 && s.bricksPending === 0 && s.fillExact === 57 &&
  s.crew.Vic.xp === 15 && s.crew.Vic.rank === 1,
  `claimed=${s.bricksClaimed} fill=${s.fillExact}`);
await comment('Vic', 'BRICK'); // nothing left
await page.waitForTimeout(300);
s = await state();
check('second BRICK is a no-op', s.bricksClaimed === 1 && s.crew.Vic.xp === 15, `claimed=${s.bricksClaimed}`);

// ---- 5) mixer hitting 100: BURST -8%, REBUILD x3 comeback ----
await reset();
s = await gift('Zoe', 999);
s = await gift('Ethan', 999);
s = await gift('Ruby', 999); // fill 30, peak 30, mixer 54
const chargers = [];
for (let i = 0; i < 15; i++) chargers.push({ type: 'comment', name: 'Charger' + i, text: 'charge it' });
await emit(chargers); // mixer 54 + 45 = 99, 15 blocks falling/queued
s = await settle();
check('mixer at 99 (sweet-window edge), blocks settled fill 45 = peak',
  s.mixer === 99 && s.fillExact === 45 && s.peak === 45 && s.bursts === 0,
  `mixer=${s.mixer} fill=${s.fillExact} peak=${s.peak}`);
await comment('Burst1', 'one more'); // mixer 102 unspent -> burst, block still falling
s = await state();
check('mixer hitting 100 unspent: MIXER BURST, mixer 0, -8% fill (37), REBUILD comeback opens',
  s.bursts === 1 && s.mixer === 0 && s.burstActive === true && s.fillExact === 37 && s.rebuild === 0,
  `bursts=${s.bursts} fill=${s.fillExact} rebuild=${s.rebuild}`);
await page.screenshot({ path: path.join(OUT, '044-rebuild.png') });
s = await settle(); // burst block settles +1
check('burst block settles: fill 38, comeback still open', s.fillExact === 38 && s.rebuild === 0,
  `fill=${s.fillExact} rebuild=${s.rebuild}`);
await comment('W1', 'REBUILD');
await comment('W2', 'REBUILD');
await comment('W2', 'REBUILD'); // duplicate viewer
await page.waitForTimeout(300);
s = await state();
check('REBUILD x2 distinct (duplicate ignored): still open at 2/3',
  s.rebuild === 2 && s.rebuildSaves === 0, `rebuild=${s.rebuild}`);
await comment('W3', 'REBUILD');
s = await state();
check('3rd REBUILD shores the pile up: +10% fill (48), crew +10 XP, comeback spent',
  s.rebuildSaves === 1 && s.rebuild === null && s.fillExact === 48 &&
  s.crew.W1.xp === 10 && s.crew.W1.rank === 1,
  `saves=${s.rebuildSaves} fill=${s.fillExact}`);

// ---- 6) TREMOR vs BRACE x3 ----
await reset();
s = await gift('Giver1', 999);
s = await gift('Giver2', 999); // fill 20, mixer 36
await comment('Chaos1', 'QUAKE');
await page.waitForTimeout(300);
s = await state();
check('QUAKE summons a tremor at fill 20: hazard on, BRACE open, caller tally up',
  s.quakeActive === true && s.quakes === 1 && s.brace === 0 && s.topQuakeCaller.name === 'Chaos1',
  `quakes=${s.quakes} brace=${s.brace}`);
await page.screenshot({ path: path.join(OUT, '044-quake.png') });
await comment('Chaos2', 'QUAKE'); // active / 20s cooldown
await page.waitForTimeout(300);
s = await state();
check('second QUAKE inside cooldown is a no-op', s.quakes === 1, `quakes=${s.quakes}`);
await comment('L1', 'BRACE');
await comment('L2', 'BRACE');
await comment('L2', 'BRACE'); // duplicate viewer
await page.waitForTimeout(300);
s = await state();
check('BRACE x2 distinct (duplicate ignored): tremor still shaking at 2/3',
  s.brace === 2 && s.braceWins === 0 && s.quakeActive === true,
  `brace=${s.brace} active=${s.quakeActive}`);
await comment('L3', 'BRACE');
await page.waitForTimeout(300);
s = await state();
check('3rd BRACE holds the pile: +3% fill (23), brace crew +5 XP',
  s.braceWins === 1 && s.brace === 0 && s.quakeActive === false && s.fillExact === 23 && s.crew.L1.xp === 5,
  `wins=${s.braceWins} fill=${s.fillExact}`);

// ---- 7) Build Crew XP persists in localStorage across reload; reset clears it ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Giver1 20 XP on top), mixer fresh',
  s.topCrew && s.topCrew.name === 'Giver1' && s.topCrew.xp === 20 && s.mixer === 0,
  `topCrew=${JSON.stringify(s.topCrew)} mixer=${s.mixer}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('044-brick-box-build-crew'));
check('reset clears crew + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 8) flood ----
const flood = [];
const texts = ['hello site', 'TOWER', 'GOLD', 'POUR', 'pour please', 'QUAKE', 'BRACE', 'REBUILD', 'BRICK', 'BIG'];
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
check('flood survived, caps hold, depth state sane (mixer 94, no burst, vote 2-2, no quake at low pile)',
  s.totalGifts === 3 && s.mixer === 94 && s.bursts === 0 && s.bricksPending === 0 &&
  Object.keys(s.crew).length === 11 && s.towerVotes === 2 && s.goldVotes === 2 &&
  s.mode === null && s.quakes === 0 && s.phase === 'building' && s.fillExact > 0,
  `gifts=${s.totalGifts} mixer=${s.mixer} crew=${Object.keys(s.crew).length} fill=${s.fillExact} phase=${s.phase}`);
await page.screenshot({ path: path.join(OUT, '044-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '044-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-044: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
