// Depth proof for 054-paint-wall: node tests/depth-054.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (PRESSURE charge SHAKE 60-99 bubble burst + splatters /
// 100 can BURST drips latest piece a tier, GLOW/CREW first-to-3 vote with
// real effects, RAIN vs TARP x3 + expiry wash, BOOST x3 queue comeback,
// GOLDEN CAN every 5 gifts CROWN gold piece + shield, Street Crew XP ranks
// persisted in localStorage), normal queue/gift/share flow unchanged,
// showcase guard, 0 pageerrors, screenshots tests/screenshots/depth/054-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/054-paint-wall/?sim=1`;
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
  await page.waitForTimeout(800); // FIFO gap 700ms + run
  return state();
}
const reset = async () => { await page.evaluate(() => window.__tiklive.reset()); await page.waitForTimeout(250); };
// Queue auto-paints every 2.5s on a load-anchored interval: sync to a tick
// (probe paints) so queue-sensitive sections get a deterministic window.
async function syncTick(withReset) {
  await comment('Probe' + Math.floor(Math.random() * 1e6), 'probe');
  for (let i = 0; i < 40; i++) {
    await page.waitForTimeout(100);
    const s = await state();
    if (s.queue.length === 0 && s.painted > 0) break;
  }
  if (withReset) await reset();
}

// ---- 1) idle defaults + one compact strip, scene not shrunk (1014px) ----
let s = await state();
check('idle defaults: pressure 0, no votes/mode, no rain/boost/golden/shield/crew, periodic rain armed, wall 1 blank',
  s.pressure === 0 && s.shakes === 0 && s.glowVotes === 0 && s.crewVotes === 0 && s.mode === null &&
  s.goldenPending === 0 && s.boost === null && s.shield === false &&
  s.topCrew === null && s.showcasing === false && s.wallNumber === 1 && s.painted === 0 &&
  s.rains === 0 && s.rainInMs > 0 && s.rainInMs <= 50000,
  `pressure=${s.pressure} mode=${s.mode} rainInMs=${s.rainInMs}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#pw-header'), scene: r('#pw-scene'),
    cta: document.getElementById('pw-cta').textContent, ctaBottom: r('#pw-cta').bottom };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above scene, scene >=1014px (not shrunk), CTA on stage',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1014 && rects.ctaBottom <= 1920,
  JSON.stringify(rects));
check('CTA teaches SHAKE/TARP/CROWN', /SHAKE/.test(rects.cta) && /TARP/.test(rects.cta) && /CROWN/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '054-idle.png') });

// ---- 2) normal queue/gift unchanged; inactive depth words are no-ops ----
await syncTick(true);
await emit([{ type: 'comment', name: 'Ava', text: 'paint me!' }, { type: 'comment', name: 'Liam', text: 'me next!' }]);
s = await gift('Ava', 10); // small tag, jumps queue
check('normal queue+gift: Ava tag piece, Liam still queued, pressure 14, Ava 6 XP',
  s.painted === 1 && s.pieces[0].name === 'Ava' && s.pieces[0].style === 'tag' &&
  s.queue.join() === 'Liam' && s.pressure === 14 && s.crew.Ava.xp === 6 && s.mode === null,
  `pieces=${JSON.stringify(s.pieces)} queue=${s.queue} pressure=${s.pressure}`);
await emit([ // TARP no rain, BOOST queue short, CROWN none pending, RAIN <3 pieces
  { type: 'comment', name: 'Cleo', text: 'TARP' }, { type: 'comment', name: 'Dan', text: 'BOOST' },
  { type: 'comment', name: 'Eve', text: 'CROWN' }, { type: 'comment', name: 'Finn', text: 'RAIN' }]);
s = await state();
check('TARP/BOOST/CROWN/RAIN with nothing active: no-op, no XP, pressure/pieces untouched',
  s.tarpWins === 0 && s.boostWins === 0 && s.crownsClaimed === 0 && s.rains === 0 &&
  s.pressure === 14 && s.painted === 1 &&
  !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve && !s.crew.Finn,
  `pressure=${s.pressure} painted=${s.painted}`);
await comment('Hank', 'shake it'); // exact-word only: normal comment, joins queue
s = await state();
check('"shake it" is not a command: Hank queued, pressure 17, Hank 1 XP, no shake burst',
  s.queue.includes('Hank') && s.pressure === 17 && s.shakes === 0 && s.crew.Hank.xp === 1,
  `queue=${s.queue} pressure=${s.pressure}`);

// ---- 3) GLOW/CREW vote: switchable, first to 3, both effects real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'GLOW' },
  { type: 'comment', name: 'Ben', text: 'crew' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'GLOW' }]);
s = await state();
check('GLOW leading 2-1 but under 3: no vibe yet, voters +2 XP, nobody queued',
  s.mode === null && s.glowVotes === 2 && s.crewVotes === 1 && s.crew.Ava.xp === 2 && s.queue.length === 0,
  `mode=${s.mode} votes=${s.glowVotes}-${s.crewVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'CREW' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'CREW' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no vibe, no double XP',
  s.mode === null && s.glowVotes === 1 && s.crewVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.glowVotes}-${s.crewVotes}`);
await comment('Dave', 'CREW'); // third crew vote
s = await state();
check('first to 3: CREW vibe for ~45s, votes reset',
  s.mode === 'crew' && s.glowVotes === 0 && s.crewVotes === 0 && s.modeRemainingMs > 40000,
  `mode=${s.mode} remaining=${s.modeRemainingMs}`);
await syncTick(false); // probe piece paints; mode persists
await comment('Front', 'front please');
await emit([{ type: 'share', name: 'Heidi' }]);
await page.waitForTimeout(800);
s = await state();
check('CREW effect: Heidi highlight + front queued Front rides up in bubble, queue empty',
  s.pieces.some(p => p.name === 'Heidi' && p.style === 'highlight') &&
  s.pieces.some(p => p.name === 'Front' && p.style === 'bubble') && s.queue.length === 0,
  `pieces=${JSON.stringify(s.pieces)} queue=${s.queue}`);
await emit([{ type: 'comment', name: 'Ivy', text: 'GLOW' },
  { type: 'comment', name: 'Jack', text: 'GLOW' }, { type: 'comment', name: 'Kim', text: 'GLOW' }]);
s = await state();
check('fresh vote first to 3: GLOW vibe replaces CREW', s.mode === 'glow' && s.modeRemainingMs > 40000,
  `mode=${s.mode}`);
s = await gift('Leo', 10); // small gift upgraded tag -> bubble
check('GLOW effect: small gift paints BUBBLE instead of tag',
  s.pieces[s.pieces.length - 1].name === 'Leo' && s.pieces[s.pieces.length - 1].style === 'bubble',
  `pieces=${JSON.stringify(s.pieces)}`);

// ---- 4) SHAKE charges then bursts at 60; GOLDEN CAN at 5th gift ----
await reset();
await comment('Mia', 'SHAKE'); // under 60: shakes can +6, joins queue
s = await state();
check('SHAKE under 60 adds pressure: 6, no burst, Mia queued, no XP',
  s.pressure === 6 && s.shakes === 0 && s.queue.join() === 'Mia' && !s.crew.Mia,
  `pressure=${s.pressure} queue=${s.queue}`);
await reset();
s = await gift('Ava', 10);   // tag, pressure 8
s = await gift('Liam', 199); // bubble, pressure 20
s = await gift('Ava', 199);  // bubble, pressure 32
s = await gift('Liam', 10);  // tag, pressure 40
check('pressure charged to 40 (gifts), 4 pieces, no golden yet',
  s.pressure === 40 && s.painted === 4 && s.giftsSeen === 4 && s.goldenPending === 0,
  `pressure=${s.pressure} painted=${s.painted}`);
s = await gift('Ava', 10); // 5th gift: golden can drops, pressure 48
check('5th gift: GOLDEN CAN pending, pressure 48, 5 pieces',
  s.goldenPending === 1 && s.pressure === 48 && s.painted === 5,
  `golden=${s.goldenPending} pressure=${s.pressure}`);
await emit([{ type: 'like', name: 'Grace', count: 120 }]); // +12 pressure = 60, splatter batched
s = await state();
check('120 likes charge pressure to 60 (SHAKE window)', s.pressure === 60, `pressure=${s.pressure}`);
const stripDom = await page.evaluate(() => ({
  pressure: document.getElementById('d-pressure').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows SHAKE ready/vote/crown/rank',
  /SHAKE 60/.test(stripDom.pressure) && /GLOW 0/.test(stripDom.vote) &&
  /CROWN/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '054-feature.png') });
await comment('Uma', 'SHAKE'); // queue empty: Uma's own bubble piece + 2 splatters
await page.waitForTimeout(900); // like splatter batch lands too
s = await state();
check('SHAKE at 60: Uma bubble piece, pressure spent, 3 splatters (1 likes + 2 shake), Uma Tagger (10 XP)',
  s.shakes === 1 && s.pressure === 0 && s.painted === 6 &&
  s.pieces[5].name === 'Uma' && s.pieces[5].style === 'bubble' && s.splatters === 3 &&
  s.crew.Uma.xp === 10 && s.crew.Uma.rank === 1,
  `shakes=${s.shakes} painted=${s.painted} splatters=${s.splatters}`);
await comment('Vic', 'CROWN'); // claims golden can: gold piece + shield
s = await state();
check('CROWN claims golden can: Vic gold piece, shield up, Vic 15 XP',
  s.crownsClaimed === 1 && s.goldenPending === 0 && s.shield === true && s.painted === 7 &&
  s.pieces[6].name === 'Vic' && s.pieces[6].style === 'gold' && s.crew.Vic.xp === 15,
  `claimed=${s.crownsClaimed} painted=${s.painted}`);

// ---- 5) RAIN vs TARP x3 ----
await reset();
s = await gift('Ava', 10); s = await gift('Liam', 199); s = await gift('Zoe', 999); // 3 pieces
await comment('Chaos1', 'RAIN');
s = await state();
check('RAIN showers the wall: hazard on, TARP open, caller tally up',
  s.rainActive === true && s.rains === 1 && s.tarp === 0 && s.topRainCaller.name === 'Chaos1' && s.painted === 3,
  `rains=${s.rains} tarp=${s.tarp}`);
await page.screenshot({ path: path.join(OUT, '054-hazard.png') });
await comment('Chaos2', 'RAIN'); // active / 20s cooldown
s = await state();
check('second RAIN inside cooldown is a no-op', s.rains === 1, `rains=${s.rains}`);
await emit([{ type: 'comment', name: 'L1', text: 'TARP' },
  { type: 'comment', name: 'L2', text: 'TARP' },
  { type: 'comment', name: 'L2', text: 'TARP' }]); // duplicate
s = await state();
check('TARP x2 distinct (duplicate ignored): rain still falling at 2/3',
  s.tarp === 2 && s.tarpWins === 0 && s.rainActive === true, `tarp=${s.tarp}`);
const pressureBeforeTarp = s.pressure;
await comment('L3', 'TARP');
s = await state();
check('3rd TARP saves the wall: +10 pressure, tarp crew +5 XP each, pieces intact',
  s.tarpWins === 1 && s.tarp === null && s.rainActive === false &&
  s.pressure === pressureBeforeTarp + 10 && s.crew.L1.xp === 5 && s.painted === 3,
  `wins=${s.tarpWins} pressure=${s.pressure}`);

// ---- 6) rain expiry washes latest piece; BOOST x3 queue comeback ----
await reset();
s = await gift('Ava', 10); s = await gift('Liam', 199); s = await gift('Zoe', 999); // 3 pieces
await emit([{ type: 'like', name: 'Grace', count: 120 }]);
await page.waitForTimeout(900); // splatter lands
await comment('Chaos1', 'RAIN');
s = await state();
check('expiry setup: rain incoming over 3 pieces + 1 splatter',
  s.rainActive === true && s.tarp === 0 && s.painted === 3 && s.splatters === 1,
  `rains=${s.rains} painted=${s.painted} splatters=${s.splatters}`);
await page.waitForTimeout(8400); // 8s window expires uncountered
s = await state();
check('rain expiry: latest piece (Zoe gold) washed off, splatters cleared',
  s.rainWins === 1 && s.rainActive === false && s.tarp === null &&
  s.painted === 2 && s.pieces.every(p => p.name !== 'Zoe') && s.splatters === 0,
  `rainWins=${s.rainWins} painted=${s.painted} splatters=${s.splatters}`);
await syncTick(true);
await emit([{ type: 'comment', name: 'Q1', text: 'q1' }, { type: 'comment', name: 'Q2', text: 'q2' },
  { type: 'comment', name: 'Q3', text: 'q3' }, { type: 'comment', name: 'Q4', text: 'q4' }]);
await page.waitForTimeout(100); // boost opens on 4th enqueue
s = await state();
check('queue backed up to 4: BOOST comeback opens', s.boost === 0 && s.queue.length === 4,
  `boost=${s.boost} queue=${s.queue}`);
await emit([{ type: 'comment', name: 'W1', text: 'BOOST' },
  { type: 'comment', name: 'W2', text: 'BOOST' }, { type: 'comment', name: 'W2', text: 'BOOST' }]); // duplicate
s = await state();
check('BOOST x2 distinct (duplicate ignored): still open at 2/3',
  s.boost === 2 && s.boostWins === 0, `boost=${s.boost}`);
await comment('W3', 'BOOST');
s = await state();
check('3rd BOOST paints front 3 queued in bubble, Q4 still waiting, boost crew +10 XP, comeback spent',
  s.boostWins === 1 && s.boost === null && s.boostUsed === true && s.painted === 3 &&
  s.pieces.every(p => p.style === 'bubble') && s.queue.join() === 'Q4' && s.crew.W1.xp === 10,
  `wins=${s.boostWins} pieces=${JSON.stringify(s.pieces)} queue=${s.queue}`);
await page.screenshot({ path: path.join(OUT, '054-boost.png') });

// ---- 7) pressure hitting 100 unspent: CAN BURST drips latest piece ----
await reset();
s = await gift('Zoe', 999);  // gold, pressure 18
s = await gift('Kai', 2500); // neon, pressure 36
s = await gift('Noah', 199); // bubble, pressure 48
s = await gift('Maya', 199); // bubble, pressure 60
s = await gift('Ava', 10);   // tag, pressure 68, golden pending
await emit([{ type: 'like', name: 'Grace', count: 310 }]); // +25 capped = 93
await comment('Ava', 'so sick'); // on wall already, +3 = 96
s = await state();
check('pressure at 96 (SHAKE-window edge), no burst yet, Ava tag latest',
  s.pressure === 96 && s.bursts === 0 && s.pieces[4].style === 'tag',
  `pressure=${s.pressure} pieces=${JSON.stringify(s.pieces)}`);
await emit([{ type: 'share', name: 'Ethan' }]); // +6 = 102 unspent -> burst, then highlight paints
await page.waitForTimeout(800);
s = await state();
check('pressure hitting 100 unspent: CAN BURST, Ava tag drips to queue tier, Ethan highlight still paints',
  s.bursts === 1 && s.pressure === 0 && s.burstActive === true &&
  s.pieces[4].name === 'Ava' && s.pieces[4].style === 'queue' &&
  s.pieces[5].name === 'Ethan' && s.pieces[5].style === 'highlight',
  `bursts=${s.bursts} pieces=${JSON.stringify(s.pieces)}`);

// ---- 8) rain expiry wash absorbed by golden shield ----
await reset();
for (let i = 0; i < 5; i++) s = await gift('Ava', 10); // 5 tags, golden pending, pressure 40
await comment('Vic', 'CROWN'); // gold piece (6th) + shield
s = await state();
check('shield setup: golden claimed, shield up, 6 pieces',
  s.shield === true && s.crownsClaimed === 1 && s.painted === 6,
  `painted=${s.painted} pressure=${s.pressure}`);
await comment('Chaos1', 'RAIN');
s = await state();
check('rain incoming for shield test', s.rainActive === true && s.tarp === 0, `rains=${s.rains}`);
await page.waitForTimeout(8400); // 8s window expires uncountered
s = await state();
check('rain expiry: golden shield absorbs the wash (6 pieces hold, shield spent)',
  s.rainWins === 1 && s.rainActive === false && s.tarp === null &&
  s.shield === false && s.shieldedPenalties === 1 && s.painted === 6,
  `rainWins=${s.rainWins} painted=${s.painted} shielded=${s.shieldedPenalties}`);

// ---- 9) Street Crew XP persists in localStorage across reload; reset clears it ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ava 25 XP Writer on top), pressure fresh',
  s.topCrew && s.topCrew.name === 'Ava' && s.topCrew.xp === 25 && s.topCrew.rank === 'Writer' && s.pressure === 0,
  `topCrew=${JSON.stringify(s.topCrew)} pressure=${s.pressure}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('054-paint-wall-crew'));
check('reset clears crew + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 10) showcase guard: depth words/gifts no-op, fresh wall after ----
for (let i = 0; i < 10; i++) s = await gift('Ava', 10); // fill wall, pressure 80, golden x2
check('wall fills into showcase: Ava crowned top gifter',
  s.showcasing === true && s.painted === 10 && s.wallsCompleted === 1 &&
  s.topGifter && s.topGifter.name === 'Ava' && s.pressure === 80 && s.goldenPending === 2,
  `showcasing=${s.showcasing} painted=${s.painted} pressure=${s.pressure}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'SHAKE' }, { type: 'comment', name: 'Dan', text: 'GLOW' },
  { type: 'comment', name: 'Eve', text: 'TARP' }, { type: 'comment', name: 'Finn', text: 'CROWN' }]);
s = await gift('Zoe', 10); // gift during showcase: held piece, no depth effects
await page.screenshot({ path: path.join(OUT, '054-results.png') });
check('showcase guard: depth words + gift are no-ops (pressure/votes/golden frozen, Zoe held in queue)',
  s.showcasing === true && s.shakes === 0 && s.glowVotes === 0 && s.mode === null &&
  s.goldenPending === 2 && s.crownsClaimed === 0 && s.pressure === 80 &&
  !s.crew.Zoe && s.queue.includes('Zoe'),
  `showcasing=${s.showcasing} pressure=${s.pressure} queue=${s.queue}`);
for (let i = 0; i < 40 && s.showcasing; i++) { await page.waitForTimeout(250); s = await state(); }
check('fresh wall auto-starts: wall 2, pressure/mode/shield/golden reset, crew XP persists (Ava 50)',
  s.showcasing === false && s.wallNumber === 2 && s.pressure === 0 &&
  s.mode === null && s.shield === false && s.goldenPending === 0 && s.crew.Ava.xp === 50,
  `wall=${s.wallNumber} pressure=${s.pressure}`);
for (let i = 0; i < 20 && s.painted === 0; i++) { await page.waitForTimeout(250); s = await state(); }
check('held showcase gift paints first on fresh wall: Zoe tag',
  s.painted >= 1 && s.pieces[0].name === 'Zoe' && s.pieces[0].style === 'tag',
  `pieces=${JSON.stringify(s.pieces)}`);

// ---- 11) flood ----
await reset();
const flood = [];
const texts = ['paint me', 'GLOW', 'CREW', 'SHAKE', 'RAIN', 'TARP', 'BOOST', 'CROWN', 'glow', 'crew'];
for (let i = 0; i < 20; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: texts[i % texts.length] });
await emit(flood);
await emit([
  { type: 'gift', name: 'Fan0', coins: 10 },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'gift', name: 'Fan5', coins: 999 },
]);
await page.waitForTimeout(2000); // gift FIFO drains (700ms gaps)
await emit([
  { type: 'like', name: 'Fan0', count: 250 },
  { type: 'share', name: 'Fan0' },
]);
await page.waitForTimeout(900);
await emit([{ type: 'follow', name: 'Fan2' }]);
await page.waitForTimeout(900);
s = await state();
check('flood survived, caps hold, depth state sane (pressure 93, glow mode, vote 1-2, boost 1/3, no rain/burst)',
  s.totalGifts === 3 && s.pressure === 93 && s.shakes === 0 && s.bursts === 0 &&
  s.goldenPending === 0 && Object.keys(s.crew).length === 12 &&
  s.mode === 'glow' && s.glowVotes === 1 && s.crewVotes === 2 && s.rains === 0 &&
  s.boost === 1 && s.showcasing === false &&
  s.topGifters[0] && s.topGifters[0].name === 'Fan5',
  `gifts=${s.totalGifts} pressure=${s.pressure} crew=${Object.keys(s.crew).length} painted=${s.painted} queue=${s.queue}`);
await page.screenshot({ path: path.join(OUT, '054-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '054-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-054: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
