// Depth proof for 073-toxic-water: node tests/depth-073.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (FIZZ charge POP claim 60-99 antidote / 100 acid eruption,
// BOOTS/BALLOON first-to-3 vote with real charge effects, ACID FOG vs
// VENT x3 + expiry splash, ROPE x3 wobble comeback, GOLDEN RAFT every
// 5 gifts steady+shield, Toxic Crew XP ranks persisted in localStorage),
// normal comment/push/steady flow unchanged, results celebration guard +
// next-run restart resetting depth, 0 pageerrors, screenshots
// tests/screenshots/depth/073-*.png.
// Run is 20s with a 1.05s autopilot (clears ~10.5s), so each section
// resets into a fresh run; fog-expiry sections cage-stall the runner
// first so the 8s fog window fits before the exit.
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
const URL1 = `http://127.0.0.1:${port}/games/073-toxic-water/?sim=1`;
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
  await page.waitForTimeout(150);
  return state();
}
const reset = async () => { await page.evaluate(() => window.__tiklive.reset()); await page.waitForTimeout(250); };
async function pollUntil(fn, maxTicks = 56, tickMs = 250) {
  let s = await state();
  for (let i = 0; i < maxTicks && !fn(s); i++) { await page.waitForTimeout(tickMs); s = await state(); }
  return s;
}
const resetRun = async () => { await reset(); return pollUntil(x => x.phase === 'run', 24); };

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: fizz 0, no votes/mode, no fog/rope/raft/shield/crew, periodic fog armed, setup phase',
  s.fizz === 0 && s.popClaims === 0 && s.bootsVotes === 0 && s.balloonVotes === 0 && s.mode === null &&
  s.goldenPending === 0 && s.rope === null && s.shield === false &&
  s.topCrew === null && s.phase === 'setup' && s.hazards === 0 &&
  s.hazardInMs > 0 && s.hazardInMs <= 50000,
  `fizz=${s.fizz} mode=${s.mode} hazardInMs=${s.hazardInMs} phase=${s.phase}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#tw-header'),
    scene: r('#tw-scene'), cta: document.getElementById('tw-cta').textContent, ctaBottom: r('#tw-cta').bottom };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above scene, scene 1106px (not shrunk), CTA bottom <=1400',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1105 && rects.ctaBottom <= 1400,
  JSON.stringify(rects));
check('CTA teaches POP/VENT/RAFT', /POP/.test(rects.cta) && /VENT/.test(rects.cta) && /RAFT/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '073-idle.png') });

// ---- 2) normal comment/push/steady unchanged; inactive depth words are no-ops ----
await resetRun();
await comment('Ava', 'go go!'); // plain chat charge +3
s = await gift('Ava', 10); // small gift: push, fizz +6, Ava +5 XP
check('normal chat+push: fizz 9, Ava 6 XP, giftsSeen 1, offset pushed, saboteur Ava',
  s.fizz === 9 && s.crew.Ava.xp === 6 && s.giftsSeen === 1 && s.offset >= 15 &&
  s.topSaboteur.name === 'Ava' && s.mode === null,
  `fizz=${s.fizz} offset=${s.offset}`);
await emit([ // VENT no fog, ROPE not open, RAFT none pending, FOG <3 crew
  { type: 'comment', name: 'Cleo', text: 'VENT' }, { type: 'comment', name: 'Dan', text: 'ROPE' },
  { type: 'comment', name: 'Eve', text: 'RAFT' }, { type: 'comment', name: 'Finn', text: 'FOG' }]);
s = await state();
check('VENT/ROPE/RAFT/FOG with nothing active: no-op, no XP, fizz untouched',
  s.ventWins === 0 && s.ropeWins === 0 && s.raftClaims === 0 && s.hazards === 0 &&
  s.fizz === 9 && !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve && !s.crew.Finn,
  `fizz=${s.fizz}`);
await comment('Hank', 'pop please'); // exact-word only: plain chat charge
s = await state();
check('"pop please" is not a command: fizz 12, Hank 1 XP, no claim',
  s.fizz === 12 && s.popClaims === 0 && s.crew.Hank.xp === 1, `fizz=${s.fizz}`);
await emit([{ type: 'follow', name: 'Maya' }]); // steady buff, fizz +5
s = await state();
check('follow unchanged: steady on, fizz 17, Maya 5 XP',
  s.fizz === 17 && s.crew.Maya.xp === 5 && s.steady === true, `fizz=${s.fizz}`);

// ---- 3) BOOTS/BALLOON vote: switchable, first to 3, both effects real ----
await resetRun();
await emit([{ type: 'comment', name: 'Ava', text: 'BOOTS' },
  { type: 'comment', name: 'Ben', text: 'balloon' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'BOOTS' }]);
s = await state();
check('BOOTS leading 2-1 but under 3: no style yet, voters +2 XP',
  s.mode === null && s.bootsVotes === 2 && s.balloonVotes === 1 && s.crew.Ava.xp === 2,
  `mode=${s.mode} votes=${s.bootsVotes}-${s.balloonVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'BALLOON' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'BALLOON' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no style, no double XP',
  s.mode === null && s.bootsVotes === 1 && s.balloonVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.bootsVotes}-${s.balloonVotes}`);
await comment('Dave', 'BALLOON'); // third balloon vote
s = await state();
check('first to 3: BALLOON style for ~45s, votes reset',
  s.mode === 'balloon' && s.bootsVotes === 0 && s.balloonVotes === 0 && s.modeRemainingMs > 40000,
  `mode=${s.mode} remaining=${s.modeRemainingMs}`);
await emit([{ type: 'share', name: 'Eve' }]); // balloon: share fizz double +10
s = await state();
check('BALLOON effect: share charges fizz double (+10), Eve 3 XP', s.fizz === 10 && s.crew.Eve.xp === 3,
  `fizz=${s.fizz}`);
await emit([{ type: 'comment', name: 'Ivy', text: 'BOOTS' },
  { type: 'comment', name: 'Jack', text: 'BOOTS' }, { type: 'comment', name: 'Kim', text: 'BOOTS' }]);
s = await state();
check('fresh vote first to 3: BOOTS style replaces BALLOON', s.mode === 'boots' && s.modeRemainingMs > 40000,
  `mode=${s.mode}`);
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // boots: like fizz double +20
s = await state();
check('BOOTS effect: 200 likes charge fizz double (10->30)', s.fizz === 30, `fizz=${s.fizz}`);

// ---- 4) POP taps then antidote-pops at 60+; GOLDEN RAFT at 5th gift ----
await resetRun();
await comment('Mia', 'POP'); // under 60: taps the bubbles +6, no XP
s = await state();
check('POP under 60 adds fizz: 6, no claim, no XP',
  s.fizz === 6 && s.popClaims === 0 && !s.crew.Mia, `fizz=${s.fizz}`);
s = await gift('Ava', 10);   // fizz 12, gifts 1, one push
s = await gift('Ava', 10);   // fizz 18, gifts 2 (hazard cooldown)
s = await gift('Ava', 10);   // fizz 24, gifts 3
s = await gift('Ava', 10);   // fizz 30, gifts 4
check('fizz charged to 30 (tap+gifts), no raft yet',
  s.fizz === 30 && s.giftsSeen === 4 && s.goldenPending === 0, `fizz=${s.fizz}`);
s = await gift('Ava', 10); // 5th gift: golden raft dropped, fizz 36
check('5th gift: GOLDEN RAFT pending, fizz 36',
  s.goldenPending === 1 && s.fizz === 36, `golden=${s.goldenPending} fizz=${s.fizz}`);
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // +10 fizz = 46
await emit([{ type: 'share', name: 'Liam' }, { type: 'follow', name: 'Noah' }]); // fizz 56
await comment('Heidi', 'go go!'); // plain chat charge +3 = 59
await comment('Nina', 'POP'); // bubble tap +6 = 65 (POP window)
s = await state();
check('likes/share/follow/chat/tap charge fizz to 65 (POP window)',
  s.fizz === 65, `fizz=${s.fizz}`);
const stripDom = await page.evaluate(() => ({
  fizz: document.getElementById('d-fizz').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows FIZZ ready/vote/raft/rank',
  /FIZZ 65/.test(stripDom.fizz) && /BOOTS 0/.test(stripDom.vote) &&
  /RAFT/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '073-feature.png') });
s = await gift('Pusher', 10); // fresh push so the antidote has balance to restore, fizz 71
const claim = await page.evaluate(() => { // emit + read synchronously (autopilot jump lands later)
  const before = window.__tiklive.state();
  window.TikLive.emit({ type: 'comment', viewer: { name: 'Vic', photoUrl: '' }, text: 'POP' });
  return { before, after: window.__tiklive.state() };
}); // antidote pop: fizz spent, offset cleared, steady, +3s, Vic 10 XP
s = claim.after;
check('POP at 71: antidote lands, fizz spent, offset cleared, steady, +3s, Vic 10 XP',
  s.popClaims === 1 && s.fizz === 0 && claim.before.offset >= 5 && s.offset === 0 &&
  s.steady === true && s.timeLeftSec >= claim.before.timeLeftSec + 2 && s.crew.Vic.xp === 10,
  `claims=${s.popClaims} offset ${claim.before.offset}->${s.offset} tleft ${claim.before.timeLeftSec}->${s.timeLeftSec}`);
await comment('Vic', 'RAFT'); // claims golden raft: shield + steady
s = await state();
check('RAFT claims golden raft: shield up, Vic 25 XP Block Runner (tied top with Ava)',
  s.raftClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  s.crew.Vic.xp === 25 && s.crew.Vic.rank === 2 && s.topCrew.xp === 25,
  `claims=${s.raftClaims} topCrew=${JSON.stringify(s.topCrew)}`);

// ---- 5) ACID FOG vs VENT x3 ----
await resetRun();
await emit([{ type: 'comment', name: 'Ava', text: 'go!' },
  { type: 'comment', name: 'Liam', text: 'go!' },
  { type: 'comment', name: 'Maya', text: 'go!' }]); // fizz 9, crew 3
await comment('Chaos1', 'FOG');
s = await state();
check('FOG spotted: hazard on, VENT open, spotter tally up',
  s.hazardActive === true && s.hazards === 1 && s.vent === 0 &&
  s.topFogCaller.name === 'Chaos1',
  `hazards=${s.hazards} vent=${s.vent}`);
await comment('Chaos2', 'FOG'); // hazard screenshot taken in flood (a shot here eats the 8s fog window) // active / 20s cooldown
s = await state();
check('second FOG inside cooldown is a no-op', s.hazards === 1, `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'L1', text: 'VENT' },
  { type: 'comment', name: 'L2', text: 'VENT' },
  { type: 'comment', name: 'L2', text: 'VENT' }]); // duplicate
s = await state();
check('VENT x2 distinct (duplicate ignored): fog still rolling at 2/3',
  s.vent === 2 && s.ventWins === 0 && s.hazardActive === true, `vent=${s.vent}`);
await comment('L3', 'VENT');
s = await state();
check('3rd VENT clears the fog: +10 fizz, vent crew +5 XP each',
  s.ventWins === 1 && s.vent === null && s.hazardActive === false &&
  s.fizz === 19 && s.crew.L1.xp === 5,
  `wins=${s.ventWins} fizz=${s.fizz}`);

// ---- 6) fog expiry penalty: acid splash knocks balance ----
await resetRun();
await emit([{ type: 'comment', name: 'Ava', text: 'go!' },
  { type: 'comment', name: 'Liam', text: 'go!' },
  { type: 'comment', name: 'Maya', text: 'go!' }]);
await comment('Chaos1', 'FOG');
s = await gift('Cager', 199); // cage stalls the autopilot so the 8s fog fits the run
check('expiry setup: acid fog rolling, cage incoming, fizz 19',
  s.hazardActive === true && s.vent === 0 && s.fizz === 19,
  `fizz=${s.fizz} phase=${s.phase}`);
s = await pollUntil(x => x.hazardWins === 1, 56); // 8s window expires uncountered
check('fog expiry: acid splash (splashCount 1, offset knocked up, fog spent, run alive)',
  s.hazardWins === 1 && s.vent === null && s.splashCount === 1 &&
  s.offset >= 20 && s.phase === 'run',
  `splash=${s.splashCount} offset=${s.offset} phase=${s.phase} block=${s.blockIndex}`);

// ---- 7) ROPE x3 wobble comeback ----
await resetRun();
s = await gift('P1', 10); // push, offset ~34
s = await gift('P2', 10); // push, offset ~66: wobbling
s = await pollUntil(x => x.rope !== null, 12); // offset 50+ opens ROPE
check('balance half gone: ROPE comeback opens',
  s.rope === 0 && s.offset >= 50 && s.phase === 'run',
  `rope=${s.rope} offset=${s.offset}`);
await emit([{ type: 'comment', name: 'W1', text: 'ROPE' },
  { type: 'comment', name: 'W2', text: 'ROPE' }, { type: 'comment', name: 'W2', text: 'ROPE' }]); // duplicate
s = await state();
check('ROPE x2 distinct (duplicate ignored): still open at 2/3',
  s.rope === 2 && s.ropeWins === 0, `rope=${s.rope}`);
const tBefore = s.timeLeftSec;
await comment('W3', 'ROPE');
s = await state();
check('3rd ROPE hauls him steady: offset cleared, +4s, comeback spent, rope crew +10 XP',
  s.ropeWins === 1 && s.rope === null && s.ropeUsed === true && s.offset === 0 &&
  s.timeLeftSec >= tBefore + 3 && s.crew.W1.xp === 10 && s.crew.W1.rank === 1,
  `wins=${s.ropeWins} tleft ${tBefore}->${s.timeLeftSec}`);
await page.screenshot({ path: path.join(OUT, '073-comeback.png') });

// ---- 8) fizz hitting 100 unspent: ACID ERUPTION ----
await resetRun();
await comment('Ava', 'go!'); // fizz 3
s = await gift('Ava', 199); // medium: cage incoming, fizz 13
await emit(Array.from({ length: 28 }, (_, i) => ({ type: 'comment', name: 'C' + i, text: 'go!' }))); // fizz 13+84=97
await emit([{ type: 'like', name: 'Grace', count: 40 }]); // fizz +2 = 99
s = await state();
check('fizz at 99 (POP-window edge), no eruption yet', s.fizz === 99 && s.overflows === 0,
  `fizz=${s.fizz}`);
const spill = await page.evaluate(() => { // emit + read synchronously
  const before = window.__tiklive.state();
  window.TikLive.emit({ type: 'comment', viewer: { name: 'C99', photoUrl: '' }, text: 'go!' });
  return { before, after: window.__tiklive.state() };
}); // plain chat charge +3 = 102 unspent -> eruption
check('fizz hitting 100 unspent: ACID ERUPTION, fizz spent, offset +34, -2s',
  spill.after.overflows === 1 && spill.after.fizz === 0 &&
  spill.after.offset >= spill.before.offset + 30 &&
  spill.after.timeLeftSec <= spill.before.timeLeftSec - 1,
  `overflows=${spill.after.overflows} offset ${spill.before.offset}->${spill.after.offset} tleft ${spill.before.timeLeftSec}->${spill.after.timeLeftSec}`);

// ---- 9) fog expiry penalty absorbed by golden-raft shield ----
await resetRun();
await comment('Ruby', 'go!'); // fizz 3, Ruby 1 XP
await emit(Array.from({ length: 5 }, () => ({ type: 'gift', name: 'Ruby', coins: 10 }))); // fizz 33, raft pending, Ruby 26 XP, one push
await comment('Vic', 'RAFT'); // shield + steady, offset eased
await comment('Nina', 'go!'); // 3rd crew so FOG can be spotted, fizz 36
s = await state();
check('shield setup: raft claimed, shield up, fizz 36, Ruby 26 XP',
  s.shield === true && s.raftClaims === 1 && s.fizz === 36 && s.crew.Ruby.xp === 26,
  `fizz=${s.fizz} shield=${s.shield}`);
await comment('Chaos1', 'FOG');
s = await gift('Cager', 199); // cage stalls the autopilot so the 8s fog fits the run
check('acid fog incoming for shield test', s.hazardActive === true && s.vent === 0, `hazards=${s.hazards}`);
s = await pollUntil(x => x.hazardWins === 1, 56); // 8s window expires uncountered
check('fog expiry: golden shield absorbs it (no splash, shield spent)',
  s.hazardWins === 1 && s.vent === null && s.shield === false &&
  s.shieldedPenalties === 1 && s.splashCount === 0,
  `wins=${s.hazardWins} shielded=${s.shieldedPenalties} splash=${s.splashCount}`);

// ---- 10) Toxic Crew XP persists in localStorage across reload; reset clears it ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ruby 26 XP Block Runner on top), fizz fresh',
  s.topCrew && s.topCrew.name === 'Ruby' && s.topCrew.xp === 26 && s.topCrew.rank === 'Block Runner' && s.fizz === 0,
  `topCrew=${JSON.stringify(s.topCrew)} fizz=${s.fizz}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('073-toxic-water-crew'));
check('reset clears crew + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 11) results celebration guard + next-run restart resets depth ----
await resetRun();
await comment('Zoe', 'go!'); // fizz 3
await emit([{ type: 'comment', name: 'Ava', text: 'BOOTS' },
  { type: 'comment', name: 'Ben', text: 'BOOTS' },
  { type: 'comment', name: 'Cleo', text: 'BOOTS' }]); // boots mode
await emit(Array.from({ length: 5 }, () => ({ type: 'gift', name: 'G1', coins: 10 }))); // fizz 33, raft pending, one push
await emit(['P0', 'P1', 'P2', 'P3'].map(name => ({ type: 'gift', name, coins: 10 })));
// 3 sync pushes = offset +102 from any decayed start: into the water
// (which push lands the fall varies with decay, so fizz/giftsSeen vary)
s = await pollUntil(x => x.phase === 'results', 20);
check('guard setup: pushed in, boots mode, fizz 45-57, golden raft pending, results phase',
  s.phase === 'results' && s.mode === 'boots' && s.fizz >= 45 && s.fizz <= 57 &&
  s.goldenPending === 1 && s.falls >= 1,
  `phase=${s.phase} mode=${s.mode} fizz=${s.fizz} golden=${s.goldenPending}`);
const frozen = { fizz: s.fizz, giftsSeen: s.giftsSeen };
await emit([{ type: 'comment', name: 'Cleo', text: 'POP' },
  { type: 'comment', name: 'Dan', text: 'BALLOON' },
  { type: 'comment', name: 'Eve', text: 'VENT' },
  { type: 'comment', name: 'Finn', text: 'RAFT' },
  { type: 'gift', name: 'Quinn', coins: 10 }]); // gift during results: hazard queues only
s = await state();
check('results guard: depth words + gift are no-ops (fizz/votes/raft frozen, no Quinn XP)',
  s.phase === 'results' && s.fizz === frozen.fizz && s.popClaims === 0 && s.balloonVotes === 0 &&
  s.mode === 'boots' && s.goldenPending === 1 && s.raftClaims === 0 && s.giftsSeen === frozen.giftsSeen &&
  !s.crew.Quinn,
  `phase=${s.phase} fizz=${s.fizz} giftsSeen=${s.giftsSeen}`);
await page.screenshot({ path: path.join(OUT, '073-results.png') });
s = await pollUntil(x => x.phase === 'run', 64); // results 9s + setup 1.8s
check('next run auto-starts: fizz/mode/shield/raft/rope reset, crew XP persists (G1 25)',
  s.phase === 'run' && s.fizz === 0 && s.mode === null &&
  s.shield === false && s.goldenPending === 0 && s.ropeUsed === false &&
  s.giftsSeen === 0 && s.crew.G1.xp === 25,
  `phase=${s.phase} fizz=${s.fizz} crewG1=${s.crew.G1 && s.crew.G1.xp}`);

// ---- 12) flood ----
await resetRun();
const flood = [];
const texts = ['go!', 'BOOTS', 'BALLOON', 'POP', 'FOG', 'VENT', 'ROPE', 'RAFT', 'go!', 'POP'];
for (let i = 0; i < 20; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: texts[i % texts.length] });
await emit(flood);
await emit([
  { type: 'gift', name: 'Fan0', coins: 10 },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'gift', name: 'Fan5', coins: 199 },
]);
await emit([
  { type: 'like', name: 'Fan0', count: 100 },
  { type: 'share', name: 'Fan0' },
]);
await emit([{ type: 'follow', name: 'Fan2' }]);
await page.waitForTimeout(400);
s = await state();
check('flood survived, caps hold, depth state sane (fizz 77, votes 2-2, fog spotted + VENT 2/3, 10 crew)',
  s.totalGifts === 3 && s.fizz === 77 && s.popClaims === 0 && s.overflows === 0 &&
  s.goldenPending === 0 && Object.keys(s.crew).length === 10 &&
  s.mode === null && s.bootsVotes === 2 && s.balloonVotes === 2 &&
  s.hazards === 1 && s.vent === 2 && s.phase === 'run',
  `gifts=${s.totalGifts} fizz=${s.fizz} crew=${Object.keys(s.crew).length} phase=${s.phase} mode=${s.mode} votes=${s.bootsVotes}-${s.balloonVotes} hazards=${s.hazards} vent=${s.vent}`);
await page.screenshot({ path: path.join(OUT, '073-hazard.png') }); // VENT 2/3 chip live
await page.screenshot({ path: path.join(OUT, '073-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '073-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-073: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
