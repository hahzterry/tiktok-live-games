// Depth proof for 051-escort-caravan: node tests/depth-051.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (MOMENTUM GALLOP 60-99 +8% road / 100 STAMPEDE,
// SHORTCUT/HIGHROAD first-to-3 route vote with speed+damage effects,
// ROCKSLIDE vs CLEAR x3 + expiry penalty, RALLY x3 comeback after a cart
// is looted, GOLDEN HORSESHOE claim every 5 gifts + shield, Road Crew XP
// ranks persisted in localStorage), normal GUARD/BANDIT side pick + gift
// flow unchanged, waiting/results guards, 0 pageerrors, screenshots
// tests/screenshots/depth/051-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/051-escort-caravan/?sim=1`;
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
  await page.waitForTimeout(350); // queue gap 250ms + run
  return state();
}
const reset = async () => { await page.evaluate(() => window.__tiklive.reset()); await page.waitForTimeout(250); };
const cartHp = (s, i) => s.carts[i].hp;

// ---- 1) idle defaults + one compact strip, scene not shrunk (was 1006px) ----
let s = await state();
check('idle defaults: waiting, momentum 0, no votes/mode, no rockslide/rally/horseshoe/crew, periodic rockslide armed, 3 carts at 100',
  s.phase === 'waiting' && s.momentum === 0 && s.gallops === 0 && s.shortcutVotes === 0 &&
  s.highroadVotes === 0 && s.mode === null && s.horseshoesPending === 0 && s.rally === null &&
  s.topCrew === null && s.cartsAlive === 3 && cartHp(s, 0) === 100 && s.distancePct === 0 &&
  s.rockslides === 0 && s.rockslideInMs > 0 && s.rockslideInMs <= 50000,
  `momentum=${s.momentum} mode=${s.mode} rockslideInMs=${s.rockslideInMs}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#ec-header'), scene: r('#ec-scene'),
    cta: document.getElementById('ec-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above scene, scene >=1006px (not shrunk)',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1006,
  JSON.stringify(rects));
check('CTA teaches GALLOP/CLEAR', /GALLOP/.test(rects.cta) && /CLEAR/.test(rects.cta), rects.cta.slice(0, 80));
await page.screenshot({ path: path.join(OUT, '051-idle.png') });
await emit([
  { type: 'comment', name: 'Ava', text: 'GALLOP' }, { type: 'comment', name: 'Ben', text: 'SHORTCUT' },
  { type: 'comment', name: 'Cleo', text: 'HORSESHOE' }, { type: 'comment', name: 'Dan', text: 'CLEAR' },
  { type: 'comment', name: 'Eve', text: 'RALLY' }, { type: 'comment', name: 'Finn', text: 'ROCKSLIDE' }]);
s = await state();
check('depth words while waiting: no-op, no XP, caravan still waiting',
  s.phase === 'waiting' && s.momentum === 0 && s.shortcutVotes === 0 && s.rockslides === 0 &&
  s.gallops === 0 && !s.crew.Ava && !s.crew.Ben && !s.crew.Cleo,
  `phase=${s.phase} momentum=${s.momentum}`);

// ---- 2) normal side pick + gift unchanged; depth words inactive are no-ops ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'GUARD' }, { type: 'comment', name: 'Ben', text: 'BANDIT' }]);
s = await gift('Ava', 10); // small guard gift patches weakest cart (already full)
check('normal picks+gift: rolling, side scores 5+5 guard / 5 bandit, momentum 14 (2 comments + small gift), Ava 6 XP, carts full',
  s.phase === 'rolling' && s.sideScore.guard === 10 && s.sideScore.bandit === 5 &&
  s.momentum === 14 && s.guards === 1 && s.bandits === 1 && s.crew.Ava.xp === 6 &&
  cartHp(s, 0) === 100 && s.shield === false,
  `momentum=${s.momentum} scores=${s.sideScore.guard}/${s.sideScore.bandit}`);
await emit([ // GALLOP momentum<60, CLEAR no rockslide, RALLY none, HORSESHOE none pending
  { type: 'comment', name: 'Cleo', text: 'GALLOP' }, { type: 'comment', name: 'Dan', text: 'CLEAR' },
  { type: 'comment', name: 'Eve', text: 'RALLY' }, { type: 'comment', name: 'Finn', text: 'HORSESHOE' }]);
s = await state();
check('GALLOP/CLEAR/RALLY/HORSESHOE with nothing active: no-op, no XP, momentum untouched',
  s.gallops === 0 && s.clearWins === 0 && s.rallySaves === 0 && s.horseshoesClaimed === 0 &&
  s.rockslides === 0 && s.momentum === 14 &&
  !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve && !s.crew.Finn,
  `momentum=${s.momentum} distance=${s.distancePct}`);
await comment('Hank', 'gallop please'); // exact-word only: normal comment
s = await state();
check('"gallop please" is not a command: momentum 17, Hank 1 XP, no gallop',
  s.momentum === 17 && s.gallops === 0 && s.crew.Hank.xp === 1, `momentum=${s.momentum}`);

// ---- 3) SHORTCUT/HIGHROAD vote: switchable, first to 3, both effects real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'GUARD' }, { type: 'comment', name: 'Ben', text: 'BANDIT' }]);
await emit([{ type: 'comment', name: 'Ava', text: 'SHORTCUT' },
  { type: 'comment', name: 'Ben', text: 'highroad' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'SHORTCUT' }]);
s = await state();
check('SHORTCUT leading 2-1 but under 3: no route yet, voters +2 XP',
  s.mode === null && s.shortcutVotes === 2 && s.highroadVotes === 1 && s.crew.Ava.xp === 3,
  `mode=${s.mode} votes=${s.shortcutVotes}-${s.highroadVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'HIGHROAD' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'HIGHROAD' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no route, no double XP',
  s.mode === null && s.shortcutVotes === 1 && s.highroadVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.shortcutVotes}-${s.highroadVotes}`);
await comment('Dave', 'HIGHROAD'); // third highroad vote
s = await state();
check('first to 3: HIGHROAD route for ~45s, votes reset, speed x0.75',
  s.mode === 'highroad' && s.shortcutVotes === 0 && s.highroadVotes === 0 &&
  s.modeRemainingMs > 40000 && s.speedFactor === 0.75,
  `mode=${s.mode} remaining=${s.modeRemainingMs}`);
s = await gift('Ben', 10); // small bandit arrows 12, halved on the highroad
check('HIGHROAD effect: arrow volley halved 12->6, cart #1 at 94 HP, momentum 14',
  cartHp(s, 0) === 94 && s.momentum === 14 && s.phase === 'rolling',
  `cart1=${cartHp(s, 0)} momentum=${s.momentum}`);
await emit([{ type: 'comment', name: 'Frank', text: 'SHORTCUT' },
  { type: 'comment', name: 'Gina', text: 'SHORTCUT' }, { type: 'comment', name: 'Hank', text: 'SHORTCUT' }]);
s = await state();
check('fresh vote first to 3: SHORTCUT replaces HIGHROAD, speed x1.6',
  s.mode === 'shortcut' && s.modeRemainingMs > 40000 && s.speedFactor === 1.6,
  `mode=${s.mode}`);
s = await gift('Ben', 10); // small arrows 12 x1.5 on the shortcut
check('SHORTCUT effect: arrow volley boosted 12->18, cart #1 at 76 HP, momentum 22',
  cartHp(s, 0) === 76 && s.momentum === 22, `cart1=${cartHp(s, 0)} momentum=${s.momentum}`);
await page.screenshot({ path: path.join(OUT, '051-vote.png') });

// ---- 4) momentum to 56, GALLOP window + GOLDEN HORSESHOE at 5th gift ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'GUARD' }, { type: 'comment', name: 'Ben', text: 'BANDIT' }]);
s = await gift('Ava', 999); // large patrol: shield up, guard threshold, momentum 24
s = await gift('Ben', 199); // medium: roadblock + 22 into the shield, momentum 36
s = await gift('Ben', 199); // medium: 22 + ambush threshold 18, cart1 60, momentum 48
s = await gift('Ava', 10);  // small patch +12, cart1 72, momentum 56
check('momentum charged to 56 (2 comments + large/medium/medium/small gifts), cart #1 patched to 72, no horseshoe yet',
  s.momentum === 56 && s.giftsThisRun === 4 && s.horseshoesPending === 0 &&
  cartHp(s, 0) === 72 && s.phase === 'rolling',
  `momentum=${s.momentum} cart1=${cartHp(s, 0)}`);
const stripDom = await page.evaluate(() => ({
  charge: document.getElementById('d-charge').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows momentum/vote/horseshoe progress/rank',
  /momentum 56\/60/.test(stripDom.charge) && /SHORTCUT 0/.test(stripDom.vote) &&
  /horseshoe 4\/5/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
s = await gift('Ben', 10); // 5th gift: horseshoe drops, momentum 64, arrows cart1 60
check('5th gift: GOLDEN HORSESHOE pending, momentum 64 in GALLOP window, cart #1 at 60',
  s.horseshoesPending === 1 && s.momentum === 64 && s.giftsThisRun === 5 && cartHp(s, 0) === 60,
  `horseshoes=${s.horseshoesPending} momentum=${s.momentum} cart1=${cartHp(s, 0)}`);
await page.screenshot({ path: path.join(OUT, '051-feature.png') });
const distBeforeGallop = s.distancePct;
await comment('Uma', 'GALLOP');
s = await state();
check('GALLOP at 64: +8% road (plus rolling), weakest cart +10 to 70, momentum spent, Uma promoted Outrider (10 XP)',
  s.gallops === 1 && s.momentum === 0 && s.distancePct >= distBeforeGallop + 8 &&
  cartHp(s, 0) === 70 && s.crew.Uma.xp === 10 && s.crew.Uma.rank === 1,
  `gallops=${s.gallops} distance=${distBeforeGallop}->${s.distancePct} cart1=${cartHp(s, 0)}`);
const distBeforeShoe = s.distancePct;
await comment('Vic', 'HORSESHOE');
s = await state();
check('HORSESHOE claims golden horseshoe: all carts +15 (cart #1 at 85), shield up, +4% road, Vic 15 XP',
  s.horseshoesClaimed === 1 && s.horseshoesPending === 0 && s.shield === true &&
  cartHp(s, 0) === 85 && s.distancePct >= distBeforeShoe + 4 && s.crew.Vic.xp === 15,
  `claimed=${s.horseshoesClaimed} cart1=${cartHp(s, 0)} shield=${s.shield}`);
s = await gift('Ben', 10); // small arrows into the shield
check('shield eats the next volley: cart #1 holds 85, shield spent, momentum 8',
  s.shield === false && cartHp(s, 0) === 85 && s.momentum === 8,
  `shield=${s.shield} cart1=${cartHp(s, 0)} momentum=${s.momentum}`);

// ---- 5) Road Crew XP persists in localStorage across reload; reset clears ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ben 27 XP Road Warden on top), momentum fresh, waiting',
  s.topCrew && s.topCrew.name === 'Ben' && s.topCrew.xp === 27 && s.topCrew.rank === 'Road Warden' &&
  s.momentum === 0 && s.phase === 'waiting',
  `topCrew=${JSON.stringify(s.topCrew)} momentum=${s.momentum}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('051-escort-caravan-road-crew'));
check('reset clears crew + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 6) momentum hitting 100 unspent: STAMPEDE ----
await emit([{ type: 'comment', name: 'Ava', text: 'GUARD' }, { type: 'comment', name: 'Ben', text: 'BANDIT' }]);
const chargers = [];
for (let i = 0; i < 31; i++) chargers.push({ type: 'comment', name: 'Charger' + i, text: 'charge it' });
await emit(chargers); // momentum 6 + 93 = 99
s = await state();
check('momentum at 99 (GALLOP-window edge), no stampede yet',
  s.momentum === 99 && s.stampedes === 0, `momentum=${s.momentum}`);
await comment('Burst1', 'one more'); // momentum 102 unspent -> stampede
s = await state();
check('momentum hitting 100 unspent: STAMPEDE, momentum 0, front cart 90 HP, caravan slowed',
  s.stampedes === 1 && s.momentum === 0 && s.stampedeActive === true &&
  cartHp(s, 0) === 90 && s.slowed === true && s.phase === 'rolling',
  `stampedes=${s.stampedes} cart1=${cartHp(s, 0)} slowed=${s.slowed}`);
await page.screenshot({ path: path.join(OUT, '051-stampede.png') });

// ---- 7) looted cart opens RALLY; RALLY x3 comeback, once per run ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'GUARD' }, { type: 'comment', name: 'Ben', text: 'BANDIT' }]);
s = await gift('Ben', 999); // ambush 40 + threshold 18: cart1 42, momentum 24
s = await gift('Ben', 999); // 40 + 18: cart #1 looted, momentum 42
check('setup: cart #1 looted, 2 carts left, RALLY comeback open, momentum 42',
  s.cartsAlive === 2 && s.cartsLost === 1 && s.rally === 0 && s.momentum === 42,
  `alive=${s.cartsAlive} rally=${s.rally} momentum=${s.momentum}`);
s = await gift('Ben', 999); // cart2 100 -> 42, momentum 60
await emit([{ type: 'comment', name: 'W1', text: 'RALLY' },
  { type: 'comment', name: 'W2', text: 'RALLY' }, { type: 'comment', name: 'W2', text: 'RALLY' }]); // duplicate
s = await state();
check('RALLY x2 distinct (duplicate ignored): still open at 2/3, cart #2 at 42',
  s.rally === 2 && s.rallySaves === 0 && cartHp(s, 1) === 42,
  `rally=${s.rally} cart2=${cartHp(s, 1)}`);
await page.screenshot({ path: path.join(OUT, '051-rally.png') });
const distBeforeRally = s.distancePct;
await comment('W3', 'RALLY');
s = await state();
check('3rd RALLY regroups: alive carts +25 (cart #2 at 67), shield up, +5% road, crew +10 XP, comeback spent',
  s.rallySaves === 1 && s.rally === null && s.rallyUsed === true && cartHp(s, 1) === 67 &&
  s.shield === true && s.distancePct >= distBeforeRally + 5 && s.crew.W1.xp === 10 && s.crew.W1.rank === 1,
  `saves=${s.rallySaves} cart2=${cartHp(s, 1)} distance=${distBeforeRally}->${s.distancePct}`);
s = await gift('Ben', 999); // 40 into shield, ambush 18: cart2 49, momentum 78
s = await gift('Ben', 999); // 40 + 18: cart #2 looted, momentum 96
check('second looted cart same run: RALLY does not reopen (once per run), 1 cart left, momentum 96',
  s.cartsAlive === 1 && s.rally === null && s.rallySaves === 1 && s.momentum === 96 &&
  s.phase === 'rolling',
  `alive=${s.cartsAlive} rally=${s.rally} momentum=${s.momentum}`);

// ---- 8) ROCKSLIDE vs CLEAR x3 ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'GUARD' }, { type: 'comment', name: 'Ben', text: 'BANDIT' }]);
for (let i = 0; i < 20; i++) { s = await state(); if (s.distancePct >= 5) break; await page.waitForTimeout(200); }
await comment('Chaos1', 'ROCKSLIDE');
s = await state();
check('ROCKSLIDE summons a rockslide: hazard on, CLEAR open, caller tally up',
  s.rockslideActive === true && s.rockslides === 1 && s.clear === 0 &&
  s.topRockslideCaller.name === 'Chaos1',
  `rockslides=${s.rockslides} clear=${s.clear} distance=${s.distancePct}`);
await page.screenshot({ path: path.join(OUT, '051-hazard.png') });
await comment('Chaos2', 'ROCKSLIDE'); // active / 20s cooldown
s = await state();
check('second ROCKSLIDE inside cooldown is a no-op', s.rockslides === 1, `rockslides=${s.rockslides}`);
await emit([{ type: 'comment', name: 'L1', text: 'CLEAR' },
  { type: 'comment', name: 'L2', text: 'CLEAR' }, { type: 'comment', name: 'L2', text: 'CLEAR' }]); // duplicate
s = await state();
check('CLEAR x2 distinct (duplicate ignored): rockslide still blocking at 2/3',
  s.clear === 2 && s.clearWins === 0 && s.rockslideActive === true && s.crew.L1.xp === 5,
  `clear=${s.clear} active=${s.rockslideActive}`);
const distBeforeClear = s.distancePct;
await comment('L3', 'CLEAR');
s = await state();
check('3rd CLEAR shifts the boulders: +3% road (plus rolling), hazard over, clear crew +5 XP',
  s.clearWins === 1 && s.clear === 0 && s.rockslideActive === false &&
  s.distancePct >= distBeforeClear + 3 && s.crew.L3.xp === 5,
  `wins=${s.clearWins} distance=${distBeforeClear}->${s.distancePct}`);

// ---- 9) ROCKSLIDE expiry penalty (12s window, nobody clears) ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'GUARD' }, { type: 'comment', name: 'Ben', text: 'BANDIT' }]);
for (let i = 0; i < 20; i++) { s = await state(); if (s.distancePct >= 5) break; await page.waitForTimeout(200); }
await comment('Chaos1', 'ROCKSLIDE');
s = await state();
check('expiry setup: rockslide active early in the run',
  s.rockslideActive === true && s.rockslides === 1, `distance=${s.distancePct}`);
await page.waitForTimeout(12800); // 12s window + tick
s = await state();
check('rockslide expiry: front cart takes 20 (80 HP), caravan slowed, still rolling',
  s.rockslideHits === 1 && s.rockslideActive === false && cartHp(s, 0) === 80 &&
  s.slowed === true && s.phase === 'rolling',
  `hits=${s.rockslideHits} cart1=${cartHp(s, 0)} distance=${s.distancePct}`);
await page.screenshot({ path: path.join(OUT, '051-rockslide-hit.png') });

// ---- 10) intermission guard: bandits loot all carts, depth frozen, next run fresh ----
await reset();
await comment('Ben', 'BANDIT');
await emit([{ type: 'comment', name: 'F1', text: 'SHORTCUT' },
  { type: 'comment', name: 'F2', text: 'SHORTCUT' }, { type: 'comment', name: 'F3', text: 'SHORTCUT' }]);
for (let i = 0; i < 5; i++) s = await gift('Ben', 999); // shortcut damage 60+27/gift loots all 3 carts
check('defeat: all carts looted, results phase, momentum 93 banked, horseshoe pending, route cleared',
  s.phase === 'results' && s.winner === 'bandits' && s.cartsAlive === 0 &&
  s.momentum === 93 && s.horseshoesPending === 1 && s.mode === null,
  `phase=${s.phase} momentum=${s.momentum} horseshoes=${s.horseshoesPending}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'GALLOP' }, { type: 'comment', name: 'Dan', text: 'SHORTCUT' },
  { type: 'comment', name: 'Eve', text: 'HORSESHOE' }, { type: 'comment', name: 'Finn', text: 'CLEAR' },
  { type: 'comment', name: 'Gina', text: 'RALLY' }]);
s = await gift('Zoe', 999); // gift during intermission: no momentum/horseshoe/XP depth effects
await page.screenshot({ path: path.join(OUT, '051-results.png') });
check('intermission guard: depth words + gift are no-ops (momentum/vote/horseshoe frozen)',
  s.phase === 'results' && s.gallops === 0 && s.shortcutVotes === 0 && s.mode === null &&
  s.horseshoesPending === 1 && s.horseshoesClaimed === 0 && s.momentum === 93 && !s.crew.Zoe,
  `phase=${s.phase} momentum=${s.momentum}`);
for (let i = 0; i < 44 && s.phase !== 'rolling'; i++) { await page.waitForTimeout(250); s = await state(); }
check('next run auto-starts fresh: run 2 rolling, momentum/mode/horseshoe reset, crew XP persists (Ben 101 Gate Legend)',
  s.phase === 'rolling' && s.runNumber === 2 && s.momentum === 0 && s.mode === null &&
  s.horseshoesPending === 0 && s.crew.Ben.xp === 101 && s.crew.Ben.rank === 4,
  `phase=${s.phase} run=${s.runNumber} momentum=${s.momentum}`);

// ---- 11) flood ----
await reset();
const flood = [];
const texts = ['GUARD', 'BANDIT', 'SHORTCUT', 'HIGHROAD', 'GALLOP', 'rockslide please', 'ROCKSLIDE', 'CLEAR', 'RALLY', 'HORSESHOE'];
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
check('flood survived, caps hold, depth state sane (momentum 81, no gallop/stampede/rockslide, vote 2-2, 3 carts rolling)',
  s.totalGifts === 3 && s.momentum === 81 && s.gallops === 0 && s.stampedes === 0 &&
  s.horseshoesPending === 0 && Object.keys(s.crew).length === 10 &&
  s.shortcutVotes === 2 && s.highroadVotes === 2 && s.mode === null && s.rockslides === 0 &&
  s.phase === 'rolling' && s.cartsAlive === 3,
  `gifts=${s.totalGifts} momentum=${s.momentum} crew=${Object.keys(s.crew).length} carts=${s.cartsAlive} phase=${s.phase}`);
await page.screenshot({ path: path.join(OUT, '051-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '051-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-051: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
