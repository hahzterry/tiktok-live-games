// Depth proof for 048-sky-hop-saga: node tests/depth-048.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (WIND pressure GUST 60-99 +2 islands / 100 DOWNDRAFT -2,
// BALLOON/ANCHOR first-to-3 vote with real effects, STORM CELL vs SHELTER
// x3, WINGS x3 comeback after a fall 3+ below peak, GOLDEN FEATHER claim
// every 5 gifts + shield, Sky Crew XP ranks persisted in localStorage),
// normal SABOTAGE/RESCUE side pick + gift flow unchanged, intermission
// guard, 0 pageerrors, screenshots tests/screenshots/depth/048-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/048-sky-hop-saga/?sim=1`;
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

// ---- 1) idle defaults + one compact strip, scene not shrunk (was 1473px) ----
let s = await state();
check('idle defaults: wind 0, no votes/mode, no storm/wings/feather/shield/crew, periodic storm armed, island 1',
  s.wind === 0 && s.gusts === 0 && s.balloonVotes === 0 && s.anchorVotes === 0 && s.mode === null &&
  s.feathersPending === 0 && s.wings === null && s.shield === false && s.topCrew === null &&
  s.phase === 'run' && s.island === 1 && s.storms === 0 && s.stormInMs > 0 && s.stormInMs <= 50000,
  `wind=${s.wind} mode=${s.mode} stormInMs=${s.stormInMs} island=${s.island}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#sh-header'), scene: r('#sh-scene'),
    cta: document.getElementById('sh-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above scene, scene >=1473px (not shrunk)',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1473,
  JSON.stringify(rects));
check('CTA teaches GUST/SHELTER', /GUST/.test(rects.cta) && /SHELTER/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '048-idle.png') });

// ---- 2) normal side pick + gift unchanged; depth words inactive are no-ops ----
await emit([{ type: 'comment', name: 'Ava', text: 'RESCUE' }, { type: 'comment', name: 'Ben', text: 'SABOTAGE' }]);
s = await gift('Ava', 10); // small rescue gift +1 island (auto-hop may add more)
check('normal picks+gift: meters 1/1, island 2+, wind 14 (2 comments + small gift), Ava 6 XP',
  s.rescueMeter === 1 && s.sabotageMeter === 1 && s.island >= 2 && s.wind === 14 &&
  s.rescuers === 1 && s.saboteurs === 1 && s.crew.Ava.xp === 6 && s.mode === null,
  `island=${s.island} wind=${s.wind} meters=${s.sabotageMeter}/${s.rescueMeter}`);
const islandBeforeNoop = s.island;
await emit([ // GUST wind<60, SHELTER no storm, WINGS no comeback, FEATHER none pending, STORM island too low*
  { type: 'comment', name: 'Cleo', text: 'GUST' }, { type: 'comment', name: 'Dan', text: 'SHELTER' },
  { type: 'comment', name: 'Eve', text: 'WINGS' }, { type: 'comment', name: 'Finn', text: 'FEATHER' },
  { type: 'comment', name: 'Gina', text: 'STORM' }]);
s = await state();
check('GUST/SHELTER/WINGS/FEATHER (+STORM) with nothing active: no-op, no XP, wind untouched, island not dropped',
  s.gusts === 0 && s.shelterWins === 0 && s.wingsSaves === 0 && s.feathersClaimed === 0 &&
  s.wind === 14 && s.island >= islandBeforeNoop &&
  !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve && !s.crew.Finn && !s.crew.Gina,
  `wind=${s.wind} island=${s.island}`);
await comment('Hank', 'gust please'); // exact-word only: normal comment
s = await state();
check('"gust please" is not a command: wind 17, Hank 1 XP, no gust',
  s.wind === 17 && s.gusts === 0 && s.crew.Hank.xp === 1, `wind=${s.wind}`);

// ---- 3) BALLOON/ANCHOR vote: switchable, first to 3, both effects real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'BALLOON' },
  { type: 'comment', name: 'Ben', text: 'anchor' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'BALLOON' }]);
s = await state();
check('BALLOON leading 2-1 but under 3: no sky mode yet, voters +2 XP',
  s.mode === null && s.balloonVotes === 2 && s.anchorVotes === 1 && s.crew.Ava.xp === 2,
  `mode=${s.mode} votes=${s.balloonVotes}-${s.anchorVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'ANCHOR' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'ANCHOR' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no mode, no double XP',
  s.mode === null && s.balloonVotes === 1 && s.anchorVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.balloonVotes}-${s.anchorVotes}`);
await comment('Dave', 'ANCHOR'); // third anchor vote
s = await state();
check('first to 3: ANCHOR sky for ~45s, votes reset',
  s.mode === 'anchor' && s.balloonVotes === 0 && s.anchorVotes === 0 && s.modeRemainingMs > 40000,
  `mode=${s.mode} remaining=${s.modeRemainingMs}`);
await comment('Eve', 'SABOTAGE');
s = await gift('Eve', 10); // small kick -1, softened to 0 by ANCHOR
check('ANCHOR effect: small sabotage kick softened to 0, hero holds island, anchoredKicks 1',
  s.anchoredKicks === 1 && s.island >= 1 && s.phase === 'run' && s.totalGifts === 1,
  `island=${s.island} anchored=${s.anchoredKicks}`);
await emit([{ type: 'comment', name: 'Frank', text: 'BALLOON' },
  { type: 'comment', name: 'Gina', text: 'BALLOON' }, { type: 'comment', name: 'Hank', text: 'BALLOON' }]);
s = await state();
check('fresh vote first to 3: BALLOON sky replaces ANCHOR',
  s.mode === 'balloon' && s.modeRemainingMs > 40000, `mode=${s.mode}`);
await emit([{ type: 'comment', name: 'Ivy', text: 'RESCUE' }, // +1 x1.5 -> 2
  { type: 'share', name: 'Ivy' }]); // +20 x1.5 -> 30
s = await state();
check('BALLOON effect: rescue pick +2 and share +30 (x1.5), rescue meter 32, wind 14',
  s.rescueMeter === 32 && s.wind === 14, `rescueMeter=${s.rescueMeter} wind=${s.wind}`);

// ---- 4) wind charge to 62, GUST +2; GOLDEN FEATHER at 5th gift + shield ----
await reset();
await comment('Ava', 'RESCUE');
await comment('Ben', 'SABOTAGE');
s = await gift('Ava', 999); // large +5, wind 24
s = await gift('Ben', 199); // medium -3, wind 36
s = await gift('Ben', 199); // medium -3, wind 48
s = await gift('Ava', 10);  // small +1, wind 56
check('wind charged to 56 (2 comments + large/medium/medium/small gifts), no feather yet',
  s.wind === 56 && s.totalGifts === 4 && s.feathersPending === 0 && s.phase === 'run',
  `wind=${s.wind} island=${s.island}`);
const stripDom = await page.evaluate(() => ({
  wind: document.getElementById('d-wind').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows wind/vote/feather progress/rank',
  /wind 56\/60/.test(stripDom.wind) && /BALLOON 0/.test(stripDom.vote) &&
  /feather 4\/5/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
s = await gift('Ben', 10); // 5th gift: feather drops, wind 64
check('5th gift: GOLDEN FEATHER pending, wind 64 in GUST window',
  s.feathersPending === 1 && s.wind === 64 && s.totalGifts === 5,
  `feathers=${s.feathersPending} wind=${s.wind} island=${s.island}`);
await page.screenshot({ path: path.join(OUT, '048-feature.png') });
s = await state();
const islandBeforeGust = s.island;
await comment('Uma', 'GUST');
s = await state();
check('GUST at 64: +2 islands (plus any auto-hop), wind spent, Uma promoted Gust Rider (10 XP)',
  s.gusts === 1 && s.wind === 0 && s.island >= islandBeforeGust + 2 &&
  s.crew.Uma.xp === 10 && s.crew.Uma.rank === 1,
  `gusts=${s.gusts} island=${islandBeforeGust}->${s.island}`);
const islandBeforeFeather = s.island;
await comment('Vic', 'FEATHER');
s = await state();
check('FEATHER claims golden feather: +2 islands (plus any auto-hop), shield up, Vic 15 XP',
  s.feathersClaimed === 1 && s.feathersPending === 0 && s.shield === true &&
  s.island >= islandBeforeFeather + 2 && s.crew.Vic.xp === 15,
  `claimed=${s.feathersClaimed} island=${islandBeforeFeather}->${s.island} shield=${s.shield}`);
const islandBeforeShieldKick = s.island;
s = await gift('Ben', 10); // small kick into the shield
check('shield eats the next kick: island not dropped, shield spent',
  s.shieldedKicks === 1 && s.shield === false && s.island >= islandBeforeShieldKick,
  `shielded=${s.shieldedKicks} island=${islandBeforeShieldKick}->${s.island}`);

// ---- 5) big fall opens WINGS; wind hitting 100: DOWNDRAFT -2; WINGS x3 comeback ----
await reset();
await comment('Ava', 'RESCUE');
await comment('Ben', 'SABOTAGE');
s = await gift('Ava', 999); // large +5, wind 24
s = await gift('Ava', 199); // medium +3, wind 36, peak 9-10
s = await gift('Ben', 199); // medium -3, wind 48, now peak-3
check('setup: peak 9+, big fall 3 below peak opens WINGS, wind 48',
  s.highest >= 9 && s.wings === 0 && s.wind === 48,
  `island=${s.island} highest=${s.highest} wind=${s.wind}`);
const chargers = [];
for (let i = 0; i < 17; i++) chargers.push({ type: 'comment', name: 'Charger' + i, text: 'charge it' });
await emit(chargers); // wind 48 + 51 = 99
s = await state();
check('wind at 99 (GUST-window edge), no downdraft yet',
  s.wind === 99 && s.downdrafts === 0, `wind=${s.wind} island=${s.island} highest=${s.highest}`);
const islandBeforeDraft = s.island;
await comment('Burst1', 'one more'); // wind 102 unspent -> downdraft
s = await state();
check('wind hitting 100 unspent: DOWNDRAFT drops hero, wind 0, WINGS comeback still open',
  s.downdrafts === 1 && s.wind === 0 && s.downdraftActive === true &&
  s.island < islandBeforeDraft && s.wings === 0,
  `downdrafts=${s.downdrafts} island=${islandBeforeDraft}->${s.island} wings=${s.wings}`);
await page.screenshot({ path: path.join(OUT, '048-wings.png') });
await emit([{ type: 'comment', name: 'W1', text: 'WINGS' },
  { type: 'comment', name: 'W2', text: 'WINGS' }, { type: 'comment', name: 'W2', text: 'WINGS' }]); // duplicate
s = await state();
check('WINGS x2 distinct (duplicate ignored): still open at 2/3',
  s.wings === 2 && s.wingsSaves === 0, `wings=${s.wings}`);
const islandBeforeWings = s.island;
await comment('W3', 'WINGS');
s = await state();
check('3rd WINGS swoops hero up: +3 islands (plus any auto-hop), crew +10 XP, comeback spent',
  s.wingsSaves === 1 && s.wings === null && s.wingsUsed === true &&
  s.island >= islandBeforeWings + 3 && s.crew.W1.xp === 10 && s.crew.W1.rank === 1,
  `saves=${s.wingsSaves} island=${islandBeforeWings}->${s.island}`);
s = await gift('Ben', 999); // large kick -5: big fall again, but once per run
check('second big fall same run: WINGS does not reopen (once per run)',
  s.wings === null && s.wingsSaves === 1 && s.phase === 'run',
  `island=${s.island} highest=${s.highest} wings=${s.wings}`);

// ---- 6) STORM CELL vs SHELTER x3 ----
await reset();
await comment('Ava', 'RESCUE');
await comment('Ben', 'SABOTAGE');
s = await gift('Ava', 999); // island 6+, wind 24
await comment('Chaos1', 'STORM');
s = await state();
check('STORM summons a storm cell: hazard on, SHELTER open, caller tally up',
  s.stormActive === true && s.storms === 1 && s.shelter === 0 && s.topStormCaller.name === 'Chaos1',
  `storms=${s.storms} shelter=${s.shelter} island=${s.island}`);
await page.screenshot({ path: path.join(OUT, '048-hazard.png') });
await comment('Chaos2', 'STORM'); // active / 20s cooldown
s = await state();
check('second STORM inside cooldown is a no-op', s.storms === 1, `storms=${s.storms}`);
await emit([{ type: 'comment', name: 'L1', text: 'SHELTER' },
  { type: 'comment', name: 'L2', text: 'SHELTER' }, { type: 'comment', name: 'L2', text: 'SHELTER' }]); // duplicate
s = await state();
check('SHELTER x2 distinct (duplicate ignored): storm still raging at 2/3',
  s.shelter === 2 && s.shelterWins === 0 && s.stormActive === true,
  `shelter=${s.shelter} active=${s.stormActive}`);
const islandBeforeShelter = s.island;
await comment('L3', 'SHELTER');
s = await state();
check('3rd SHELTER rides out the storm: +1 island (plus any auto-hop), shelter crew +5 XP',
  s.shelterWins === 1 && s.shelter === 0 && s.stormActive === false &&
  s.island >= islandBeforeShelter + 1 && s.crew.L1.xp === 5,
  `wins=${s.shelterWins} island=${islandBeforeShelter}->${s.island}`);

// ---- 7) Sky Crew XP persists in localStorage across reload; reset clears it ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ava 21 XP on top), wind fresh',
  s.topCrew && s.topCrew.name === 'Ava' && s.topCrew.xp === 21 && s.wind === 0,
  `topCrew=${JSON.stringify(s.topCrew)} wind=${s.wind}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('048-sky-hop-saga-sky-crew'));
check('reset clears crew + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 8) intermission guard: defeat, depth words/gifts no-op, next run fresh ----
await comment('Ben', 'SABOTAGE');
s = await gift('Ben', 10); // small kick: island 1 -> 0, defeat
check('defeat at island 0: results phase, wind 11 banked',
  s.phase === 'results' && s.result === 'defeat' && s.island === 0 && s.wind === 11,
  `phase=${s.phase} island=${s.island} wind=${s.wind}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'GUST' }, { type: 'comment', name: 'Dan', text: 'BALLOON' },
  { type: 'comment', name: 'Eve', text: 'FEATHER' }, { type: 'comment', name: 'Finn', text: 'SHELTER' }]);
s = await gift('Zoe', 999); // gift during intermission: no wind/feather/XP depth effects
await page.screenshot({ path: path.join(OUT, '048-results.png') });
check('intermission guard: depth words + gift are no-ops (wind/mode/feather/island frozen)',
  s.phase === 'results' && s.gusts === 0 && s.balloonVotes === 0 && s.mode === null &&
  s.feathersPending === 0 && s.feathersClaimed === 0 && s.wind === 11 && s.island === 0 && !s.crew.Zoe,
  `phase=${s.phase} wind=${s.wind} island=${s.island}`);
for (let i = 0; i < 28 && s.phase !== 'run'; i++) { await page.waitForTimeout(250); s = await state(); }
check('next run auto-starts fresh: run 2, wind/mode/shield reset, crew XP persists (Ben 6)',
  s.phase === 'run' && s.runNumber === 2 && s.wind === 0 && s.mode === null &&
  s.shield === false && s.crew.Ben.xp === 6,
  `phase=${s.phase} run=${s.runNumber} wind=${s.wind} island=${s.island}`);

// ---- 9) flood ----
await reset();
const flood = [];
const texts = ['RESCUE', 'SABOTAGE', 'BALLOON', 'ANCHOR', 'GUST', 'gust please', 'STORM', 'SHELTER', 'WINGS', 'FEATHER'];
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
check('flood survived, caps hold, depth state sane (wind 81, no gust/downdraft/storm, vote 2-2, rescue meter 72)',
  s.totalGifts === 3 && s.wind === 81 && s.gusts === 0 && s.downdrafts === 0 &&
  s.feathersPending === 0 && Object.keys(s.crew).length === 10 &&
  s.balloonVotes === 2 && s.anchorVotes === 2 && s.mode === null && s.storms === 0 &&
  s.phase === 'run' && s.rescueMeter === 72 && s.island >= 2 && s.island <= 6,
  `gifts=${s.totalGifts} wind=${s.wind} crew=${Object.keys(s.crew).length} island=${s.island} rescueMeter=${s.rescueMeter} phase=${s.phase}`);
await page.screenshot({ path: path.join(OUT, '048-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '048-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-048: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
