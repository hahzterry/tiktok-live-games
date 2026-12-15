// Depth proof for 052-frontline: node tests/depth-052.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (ARTILLERY charge SALVO 60-99 +8 / 100 MISFIRE -6,
// ASSAULT/FORTIFY first-to-3 vote with real effects, MORTAR BARRAGE vs
// SANDBAG x3 + expiry penalty, RALLY x3 comeback trailing by 15+, GOLDEN
// MEDAL every 5 gifts +8 + shield, Frontline XP ranks persisted in
// localStorage), normal A/B enlist + gift flow unchanged, victory guard,
// 0 pageerrors, screenshots tests/screenshots/depth/052-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/052-frontline/?sim=1`;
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
  await page.waitForTimeout(400); // queue gap 300ms + run
  return state();
}
const reset = async () => { await page.evaluate(() => window.__tiklive.reset()); await page.waitForTimeout(250); };

// ---- 1) idle defaults + one compact strip, scene not shrunk (town 986px) ----
let s = await state();
check('idle defaults: artillery 0, no votes/mode, no mortar/rally/medal/shield/crew, periodic mortar armed, 0-0 pick',
  s.artillery === 0 && s.salvos === 0 && s.assaultVotes === 0 && s.fortifyVotes === 0 && s.mode === null &&
  s.medalsPending === 0 && s.rally === null && s.shields.red === false && s.shields.blue === false &&
  s.topCrew === null && s.phase === 'pick' && s.score.red === 0 && s.score.blue === 0 &&
  s.mortars === 0 && s.mortarInMs > 0 && s.mortarInMs <= 50000,
  `artillery=${s.artillery} mode=${s.mode} mortarInMs=${s.mortarInMs}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#fl-header'), scene: r('#fl-town'),
    cta: document.getElementById('fl-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above scene, scene >=986px (not shrunk)',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 986,
  JSON.stringify(rects));
check('CTA teaches SALVO/SANDBAG', /SALVO/.test(rects.cta) && /SANDBAG/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '052-idle.png') });

// ---- 2) normal enlist + gift unchanged; inactive depth words are no-ops ----
await emit([{ type: 'comment', name: 'Ava', text: 'A' }, { type: 'comment', name: 'Liam', text: 'B' }]);
s = await gift('Ava', 10); // small paratrooper +5 red
check('normal enlist+gift: red 6 blue 1, artillery 14 (2 comments + small gift), Ava 6 XP',
  s.score.red === 6 && s.score.blue === 1 && s.artillery === 14 &&
  s.soldiers.red === 1 && s.soldiers.blue === 1 && s.crew.Ava.xp === 6 && s.mode === null,
  `score=${s.score.red}-${s.score.blue} artillery=${s.artillery}`);
await emit([ // SANDBAG no barrage, RALLY no comeback, MEDAL none pending, MORTAR score too low
  { type: 'comment', name: 'Cleo', text: 'SANDBAG' }, { type: 'comment', name: 'Dan', text: 'RALLY' },
  { type: 'comment', name: 'Eve', text: 'MEDAL' }, { type: 'comment', name: 'Finn', text: 'MORTAR' }]);
s = await state();
check('SANDBAG/RALLY/MEDAL/MORTAR with nothing active: no-op, no XP, artillery/score untouched',
  s.sandbagWins === 0 && s.rallyWins === 0 && s.medalsClaimed === 0 && s.mortars === 0 &&
  s.artillery === 14 && s.score.red === 6 && s.score.blue === 1 &&
  !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve && !s.crew.Finn,
  `artillery=${s.artillery} score=${s.score.red}-${s.score.blue}`);
await comment('Hank', 'salvo please'); // exact-word only: normal comment, auto-joins red (tie)
s = await state();
check('"salvo please" is not a command: red +1, artillery 17, Hank 1 XP, no salvo',
  s.score.red === 7 && s.artillery === 17 && s.salvos === 0 && s.crew.Hank.xp === 1,
  `score=${s.score.red}-${s.score.blue} artillery=${s.artillery}`);

// ---- 3) ASSAULT/FORTIFY vote: switchable, first to 3, both effects real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'A' }, { type: 'comment', name: 'Liam', text: 'B' }]);
await emit([{ type: 'comment', name: 'Ava', text: 'ASSAULT' },
  { type: 'comment', name: 'Ben', text: 'fortify' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'ASSAULT' }]);
s = await state();
check('ASSAULT leading 2-1 but under 3: no orders yet, voters +2 XP',
  s.mode === null && s.assaultVotes === 2 && s.fortifyVotes === 1 && s.crew.Ava.xp === 3,
  `mode=${s.mode} votes=${s.assaultVotes}-${s.fortifyVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'FORTIFY' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'FORTIFY' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no orders, no double XP',
  s.mode === null && s.assaultVotes === 1 && s.fortifyVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.assaultVotes}-${s.fortifyVotes}`);
await comment('Dave', 'FORTIFY'); // third fortify vote
s = await state();
check('first to 3: FORTIFY orders for ~45s, votes reset',
  s.mode === 'fortify' && s.assaultVotes === 0 && s.fortifyVotes === 0 && s.modeRemainingMs > 40000,
  `mode=${s.mode} remaining=${s.modeRemainingMs}`);
await emit([{ type: 'follow', name: 'Eve' },   // auto red (tie), fortify +8
  { type: 'share', name: 'Frank' },            // auto blue (smaller), fortify +8
  { type: 'like', name: 'Grace', count: 20 }]); // auto red (tie), fortify 10/pt = +2
s = await state();
check('FORTIFY effect: follow +8 red, share +8 blue, 20 likes +2 red (11-9), artillery 8',
  s.score.red === 11 && s.score.blue === 9 && s.artillery === 8,
  `score=${s.score.red}-${s.score.blue} artillery=${s.artillery}`);
await emit([{ type: 'comment', name: 'Heidi', text: 'ASSAULT' },
  { type: 'comment', name: 'Ivy', text: 'ASSAULT' }, { type: 'comment', name: 'Jack', text: 'ASSAULT' }]);
s = await state();
check('fresh vote first to 3: ASSAULT orders replace FORTIFY',
  s.mode === 'assault' && s.modeRemainingMs > 40000, `mode=${s.mode}`);
await comment('Kate', 'go go go'); // auto blue (smaller), assault comment fire +2
s = await state();
check('ASSAULT effect: comment fires +2 (11-11), artillery 11, Kate 1 XP',
  s.score.red === 11 && s.score.blue === 11 && s.artillery === 11 && s.crew.Kate.xp === 1,
  `score=${s.score.red}-${s.score.blue} artillery=${s.artillery}`);

// ---- 4) SALVO charges then fires at 60; GOLDEN MEDAL at 5th gift + shield ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'A' }, { type: 'comment', name: 'Liam', text: 'B' }]);
await comment('Mia', 'SALVO'); // under 60: calls coordinates +6, enlists red (tie)
s = await state();
check('SALVO under 60 adds charge: artillery 12, no salvo fired, Mia enlisted red',
  s.artillery === 12 && s.salvos === 0 && s.soldiers.red === 2 && !s.crew.Mia,
  `artillery=${s.artillery} soldiers=${s.soldiers.red}-${s.soldiers.blue}`);
s = await gift('Ava', 10);   // small +5 red, artillery 20
s = await gift('Liam', 199); // medium +15 blue, artillery 32
s = await gift('Ava', 199);  // medium +15 red, artillery 44
s = await gift('Liam', 10);  // small +5 blue, artillery 52
check('artillery charged to 52 (comments+SALVO+gifts), score 21-21, no medal yet',
  s.artillery === 52 && s.score.red === 21 && s.score.blue === 21 &&
  s.giftsSeen === 4 && s.medalsPending === 0,
  `artillery=${s.artillery} score=${s.score.red}-${s.score.blue}`);
s = await gift('Ava', 10); // 5th gift: medal drops, artillery 60, red 26
check('5th gift: GOLDEN MEDAL pending, artillery 60 in SALVO window, red 26-21',
  s.medalsPending === 1 && s.artillery === 60 && s.score.red === 26 && s.score.blue === 21,
  `medals=${s.medalsPending} artillery=${s.artillery} score=${s.score.red}-${s.score.blue}`);
const stripDom = await page.evaluate(() => ({
  artillery: document.getElementById('d-artillery').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows SALVO ready/vote/medal/rank',
  /SALVO 60/.test(stripDom.artillery) && /ASSAULT 0/.test(stripDom.vote) &&
  /MEDAL/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '052-feature.png') });
await comment('Uma', 'SALVO'); // enlists blue (smaller), fires +8 blue
s = await state();
check('SALVO at 60: +8 blue (26-29), artillery spent, Uma promoted Private (10 XP)',
  s.salvos === 1 && s.artillery === 0 && s.score.red === 26 && s.score.blue === 29 &&
  s.crew.Uma.xp === 10 && s.crew.Uma.rank === 1,
  `salvos=${s.salvos} score=${s.score.red}-${s.score.blue}`);
await comment('Vic', 'MEDAL'); // enlists red (tie), +8 red + shield
s = await state();
check('MEDAL claims golden medal: +8 red (34-29), red shield up, Vic 15 XP',
  s.medalsClaimed === 1 && s.medalsPending === 0 && s.shields.red === true &&
  s.score.red === 34 && s.score.blue === 29 && s.crew.Vic.xp === 15,
  `claimed=${s.medalsClaimed} score=${s.score.red}-${s.score.blue} shield=${s.shields.red}`);

// ---- 5) big deficit opens RALLY; artillery hitting 100: MISFIRE ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'A' }, { type: 'comment', name: 'Liam', text: 'B' }]);
s = await gift('Liam', 999); // large +30 blue, artillery 24
check('setup: blue 31-1, deficit 30 opens RALLY for red, artillery 24',
  s.score.blue === 31 && s.score.red === 1 && s.rally === 0 && s.rallyTeam === 'red' && s.artillery === 24,
  `score=${s.score.red}-${s.score.blue} rally=${s.rally}/${s.rallyTeam} artillery=${s.artillery}`);
await emit([{ type: 'comment', name: 'W1', text: 'RALLY' },
  { type: 'comment', name: 'W2', text: 'RALLY' }, { type: 'comment', name: 'W2', text: 'RALLY' }, // duplicate
  { type: 'comment', name: 'Liam', text: 'RALLY' }]); // wrong team: ignored
s = await state();
check('RALLY x2 distinct red (duplicate + blue caller ignored): still open at 2/3',
  s.rally === 2 && s.rallyWins === 0, `rally=${s.rally}`);
await page.screenshot({ path: path.join(OUT, '052-rally.png') });
await comment('W3', 'RALLY');
s = await state();
check('3rd RALLY surges red back: +10 (11-31), rally crew +10 XP, comeback spent',
  s.rallyWins === 1 && s.rally === null && s.rallyUsed === true &&
  s.score.red === 11 && s.score.blue === 31 && s.crew.W1.xp === 10,
  `wins=${s.rallyWins} score=${s.score.red}-${s.score.blue}`);
const chargers = [];
for (let i = 0; i < 25; i++) chargers.push({ type: 'comment', name: 'Charger' + i, text: 'charge it' });
await emit(chargers); // artillery 24 + 75 = 99, +25 comment points split by auto-balance
s = await state();
const totalBeforeMisfire = s.score.red + s.score.blue;
check('artillery at 99 (SALVO-window edge), no misfire yet, rally does not reopen',
  s.artillery === 99 && s.misfires === 0 && s.rally === null && totalBeforeMisfire === 67,
  `artillery=${s.artillery} score=${s.score.red}-${s.score.blue}`);
await comment('Burst1', 'one more'); // +1 comment point, artillery 102 unspent -> misfire -6
s = await state();
check('artillery hitting 100 unspent: MISFIRE -6 friendly fire, artillery 0',
  s.misfires === 1 && s.artillery === 0 && s.misfireActive === true &&
  s.score.red + s.score.blue === totalBeforeMisfire + 1 - 6,
  `misfires=${s.misfires} score=${s.score.red}-${s.score.blue}`);

// ---- 6) MORTAR BARRAGE vs SANDBAG x3 ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'A' }, { type: 'comment', name: 'Liam', text: 'B' }]);
s = await gift('Ava', 199);  // medium +15 red (16-1), artillery 18
s = await gift('Liam', 10);  // small +5 blue (16-6), artillery 26
await comment('Chaos1', 'MORTAR');
s = await state();
check('MORTAR summons a barrage: hazard on, SANDBAG open, caller tally up',
  s.mortarActive === true && s.mortars === 1 && s.sandbag === 0 && s.topMortarCaller.name === 'Chaos1',
  `mortars=${s.mortars} sandbag=${s.sandbag} score=${s.score.red}-${s.score.blue}`);
await page.screenshot({ path: path.join(OUT, '052-hazard.png') });
await comment('Chaos2', 'MORTAR'); // active / 20s cooldown
s = await state();
check('second MORTAR inside cooldown is a no-op', s.mortars === 1, `mortars=${s.mortars}`);
await emit([{ type: 'comment', name: 'L1', text: 'SANDBAG' },   // enlists red (tie)
  { type: 'comment', name: 'L2', text: 'SANDBAG' },             // enlists blue (smaller)
  { type: 'comment', name: 'L2', text: 'SANDBAG' }]);           // duplicate
s = await state();
check('SANDBAG x2 distinct (duplicate ignored): barrage still incoming at 2/3',
  s.sandbag === 2 && s.sandbagWins === 0 && s.mortarActive === true,
  `sandbag=${s.sandbag} active=${s.mortarActive}`);
await comment('L3', 'SANDBAG'); // enlists red (tie): majority red
s = await state();
check('3rd SANDBAG breaks the barrage: +4 majority red (20-6), sandbag crew +5 XP',
  s.sandbagWins === 1 && s.sandbag === null && s.mortarActive === false &&
  s.score.red === 20 && s.score.blue === 6 && s.crew.L1.xp === 5,
  `wins=${s.sandbagWins} score=${s.score.red}-${s.score.blue}`);

// ---- 7) mortar expiry penalty, absorbed by golden medal shield ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'A' }, { type: 'comment', name: 'Liam', text: 'B' }]);
for (let i = 0; i < 5; i++) s = await gift('Ava', 10); // 5 small: red 26, medal pending, artillery 46
await comment('Vic', 'MEDAL'); // enlists red (tie): +8 red 34, shield up
s = await state();
check('expiry setup: red 34-1 with shield, medal claimed',
  s.score.red === 34 && s.score.blue === 1 && s.shields.red === true && s.medalsClaimed === 1,
  `score=${s.score.red}-${s.score.blue} artillery=${s.artillery}`);
await comment('Chaos1', 'MORTAR');
s = await state();
check('barrage incoming for expiry test', s.mortarActive === true && s.sandbag === 0, `mortars=${s.mortars}`);
await page.waitForTimeout(12600); // 12s window expires uncountered
s = await state();
check('mortar expiry: barrage lands on leader red but medal shield absorbs -6 (34-1, shield spent)',
  s.mortarWins === 1 && s.mortarActive === false && s.sandbag === null &&
  s.score.red === 34 && s.score.blue === 1 && s.shields.red === false && s.shieldedPenalties === 1,
  `mortarWins=${s.mortarWins} score=${s.score.red}-${s.score.blue} shielded=${s.shieldedPenalties}`);

// ---- 8) Frontline XP persists in localStorage across reload; reset clears it ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ava 26 XP Corporal on top), artillery fresh',
  s.topCrew && s.topCrew.name === 'Ava' && s.topCrew.xp === 26 && s.topCrew.rank === 'Corporal' && s.artillery === 0,
  `topCrew=${JSON.stringify(s.topCrew)} artillery=${s.artillery}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('052-frontline-crew'));
check('reset clears crew + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 9) victory guard: depth words/gifts no-op, next round fresh ----
await comment('Ava', 'A');
s = await gift('Ava', 999); // large +30: red 31, artillery 21
s = await gift('Ava', 999); // large +30: red 61 >= 55 victory, artillery 39
check('victory at target: phase victory, red wins round 1, artillery 39 banked',
  s.phase === 'victory' && s.winner === 'red' && s.score.red === 61 && s.artillery === 39,
  `phase=${s.phase} score=${s.score.red}-${s.score.blue} artillery=${s.artillery}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'SALVO' }, { type: 'comment', name: 'Dan', text: 'ASSAULT' },
  { type: 'comment', name: 'Eve', text: 'MEDAL' }, { type: 'comment', name: 'Finn', text: 'SANDBAG' }]);
s = await gift('Zoe', 999); // gift during victory: no artillery/medal/XP depth effects
await page.screenshot({ path: path.join(OUT, '052-results.png') });
check('victory guard: depth words + gift are no-ops (artillery/votes/medal/score frozen)',
  s.phase === 'victory' && s.salvos === 0 && s.assaultVotes === 0 && s.mode === null &&
  s.medalsPending === 0 && s.medalsClaimed === 0 && s.artillery === 39 &&
  s.score.red === 61 && !s.crew.Zoe,
  `phase=${s.phase} artillery=${s.artillery} score=${s.score.red}-${s.score.blue}`);
for (let i = 0; i < 40 && s.phase === 'victory'; i++) { await page.waitForTimeout(250); s = await state(); }
check('next round auto-starts fresh: round 2, artillery/mode/shield reset, crew XP persists (Ava 41)',
  s.phase !== 'victory' && s.roundNumber === 2 && s.artillery === 0 && s.mode === null &&
  s.shields.red === false && s.crew.Ava.xp === 41,
  `phase=${s.phase} round=${s.roundNumber} artillery=${s.artillery} score=${s.score.red}-${s.score.blue}`);

// ---- 10) flood ----
await reset();
const flood = [];
const texts = ['A', 'B', 'ASSAULT', 'FORTIFY', 'SALVO', 'salvo please', 'MORTAR', 'SANDBAG', 'RALLY', 'MEDAL'];
for (let i = 0; i < 20; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: texts[i % texts.length] });
await emit(flood);
await emit([
  { type: 'gift', name: 'Fan0', coins: 10 },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'gift', name: 'Fan5', coins: 999 },
]);
await page.waitForTimeout(1600); // gift queue drains
await emit([
  { type: 'like', name: 'Fan0', count: 250 },
  { type: 'share', name: 'Fan0' },
  { type: 'follow', name: 'Fan2' },
]);
await page.waitForTimeout(400);
s = await state();
check('flood survived, caps hold, depth state sane (artillery 93, no salvo/misfire/mortar, vote 2-2, score 44-34)',
  s.totalGifts === 3 && s.artillery === 93 && s.salvos === 0 && s.misfires === 0 &&
  s.medalsPending === 0 && Object.keys(s.crew).length === 10 &&
  s.assaultVotes === 2 && s.fortifyVotes === 2 && s.mode === null && s.mortars === 0 &&
  s.phase !== 'victory' && s.score.red === 44 && s.score.blue === 34,
  `gifts=${s.totalGifts} artillery=${s.artillery} crew=${Object.keys(s.crew).length} score=${s.score.red}-${s.score.blue} phase=${s.phase}`);
await page.screenshot({ path: path.join(OUT, '052-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '052-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-052: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
