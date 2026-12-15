// Depth proof for 079-throne-thief: node tests/depth-079.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (LOOT charge SNATCH claim 60-99 shadow-dash / 100 alarm,
// VEIL/DASH first-to-3 heist-plan vote with real charge+claim effects,
// PATROL x3 spotters vs HIDE x3 + expiry grabbing the leader, LADDER x3
// comeback for the trailing thief, GOLDEN SCEPTER every 5 gifts
// step+gold-hood+shield, Heist Crew XP ranks persisted in localStorage),
// normal country-join/step/gift/like/share/follow flow unchanged, crown
// round re-arming LADDER while loot/crew persist, 0 pageerrors,
// screenshots tests/screenshots/depth/079-*.png.
// King sneak window is 3.2-3.6s then a 1.8s look, so step-moving batches
// are emitted in one evaluate inside a safe window (waitSafe).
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
const URL1 = `http://127.0.0.1:${port}/games/079-throne-thief/?sim=1`;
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
const thief = (s, n) => s.thieves.find(t => t.name === n);
const reset = async () => { await page.evaluate(() => window.__tiklive.reset()); await page.waitForTimeout(250); };
async function pollUntil(fn, maxTicks = 56, tickMs = 250) {
  let s = await state();
  for (let i = 0; i < maxTicks && !fn(s); i++) { await page.waitForTimeout(tickMs); s = await state(); }
  return s;
}
// Safe to move: king sneaking with time to spare (or no thief yet / smoke / stun).
async function waitSafe() {
  return pollUntil(x => x.smokeActive || x.stunned ||
    (x.phase === 'sneak' && (x.phaseRemainingMs === 0 || x.phaseRemainingMs > 1800)), 40);
}

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: loot 0, no votes/mode, no patrol/ladder/scepter/shield/crew, periodic patrol armed, round 1',
  s.loot === 0 && s.lootClaims === 0 && s.veilVotes === 0 && s.dashVotes === 0 && s.mode === null &&
  s.goldenPending === 0 && s.ladder === null && s.shield === false &&
  s.topCrew === null && s.round === 1 && s.hazards === 0 && s.patrolCallers === 0 &&
  s.hazardInMs > 0 && s.hazardInMs <= 50000,
  `loot=${s.loot} mode=${s.mode} hazardInMs=${s.hazardInMs} round=${s.round}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#tt-header'),
    scene: r('#tt-scene'), cta: document.getElementById('tt-cta').textContent, ctaBottom: r('#tt-cta').bottom };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above scene, scene 1006px (not shrunk), CTA bottom <=1400',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1005 && rects.ctaBottom <= 1400,
  JSON.stringify(rects));
check('CTA teaches SNATCH/HIDE/SCEPTER', /SNATCH/.test(rects.cta) && /HIDE/.test(rects.cta) && /SCEPTER/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '079-idle.png') });

// ---- 2) normal join/step/gift/like/share/follow unchanged ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'Canada' },
  { type: 'comment', name: 'Liam', text: 'USA' },
  { type: 'comment', name: 'Ava', text: 'Canada' }]); // repeat join = no-op
s = await state();
check('country joins + repeat no-op: Ava/Liam step 1, loot 6, 1 XP each',
  thief(s, 'Ava').steps === 1 && thief(s, 'Liam').steps === 1 && s.thieves.length === 2 &&
  s.loot === 6 && s.crew.Ava.xp === 1 && s.crew.Liam.xp === 1, `loot=${s.loot}`);
await page.waitForTimeout(550); // step cooldown
await emit([{ type: 'comment', name: 'Ava', text: 'creep creep' }, // step 2, loot charge gated
  { type: 'gift', name: 'Liam', coins: 10 }, // small dash: Liam 3, loot 12
  { type: 'like', name: 'Ava', count: 10 }]); // 10 likes: Ava 3, loot +0
s = await state();
check('comment step + small-gift dash + likes step: Ava 3, Liam 3, loot 12, Liam 6 XP',
  thief(s, 'Ava').steps === 3 && thief(s, 'Liam').steps === 3 && s.loot === 12 &&
  s.crew.Liam.xp === 6 && s.catches === 0, `loot=${s.loot} catches=${s.catches}`);
await emit([{ type: 'share', name: 'Noah' }, // free step, loot 17
  { type: 'follow', name: 'Ethan' }, // front spawn at 3, gold, loot 22
  { type: 'gift', name: 'Maya', coins: 199 }, // bonk stun, loot 32
  { type: 'gift', name: 'Ava', coins: 999 }]); // burst +4 smoke, Ava 7, loot 46
s = await state();
check('share/follow/bonk/large unchanged: Noah 1, Ethan front 3 gold, stunned, smoke, Ava 7, loot 46, Ava 21 XP',
  thief(s, 'Noah').steps === 1 && thief(s, 'Ethan').steps === 3 && thief(s, 'Ethan').gold === true &&
  s.stunned === true && s.smokeActive === true && thief(s, 'Ava').steps === 7 &&
  s.loot === 46 && s.crew.Ava.xp === 21 && s.giftsSeen === 3,
  `loot=${s.loot} ava=${thief(s, 'Ava').steps}`);
check('gap opened LADDER for trailing Maya (0 vs leader 7)',
  s.ladder === 0 && s.ladderTarget === 'Maya', `ladder=${s.ladder} target=${s.ladderTarget}`);

// ---- 3) inactive depth words are no-ops; exact-word only ----
await reset();
await emit([{ type: 'comment', name: 'Cleo', text: 'HIDE' },
  { type: 'comment', name: 'Dan', text: 'LADDER' },
  { type: 'comment', name: 'Eve', text: 'SCEPTER' },
  { type: 'comment', name: 'Finn', text: 'PATROL' }]); // 1 spotter only
s = await state();
check('HIDE/LADDER/SCEPTER inactive + 1 PATROL spotter: no hazard/XP/thieves, loot untouched',
  s.hideWins === 0 && s.ladderWins === 0 && s.scepterClaims === 0 && s.hazards === 0 &&
  s.patrolCallers === 1 && s.loot === 0 && s.thieves.length === 0 &&
  !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve && !s.crew.Finn, `loot=${s.loot}`);
await comment('Hank', 'snatch please'); // exact-word only: plain chat charge
s = await state();
check('"snatch please" is not a command: loot 3, Hank 1 XP, no claim, no thief',
  s.loot === 3 && s.lootClaims === 0 && s.crew.Hank.xp === 1 && s.thieves.length === 0, `loot=${s.loot}`);
await comment('Ivy', 'veil!');
s = await state();
check('"veil!" is not a command: loot 6, no votes', s.loot === 6 && s.veilVotes === 0, `loot=${s.loot}`);

// ---- 4) VEIL/DASH heist-plan vote: switchable, first to 3, both effects real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'VEIL' },
  { type: 'comment', name: 'Ben', text: 'dash' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'VEIL' }]);
s = await state();
check('VEIL leading 2-1 but under 3: no plan yet, voters +2 XP',
  s.mode === null && s.veilVotes === 2 && s.dashVotes === 1 && s.crew.Ava.xp === 2,
  `mode=${s.mode} votes=${s.veilVotes}-${s.dashVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'DASH' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'DASH' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no plan, no double XP',
  s.mode === null && s.veilVotes === 1 && s.dashVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.veilVotes}-${s.dashVotes}`);
await emit([{ type: 'comment', name: 'Dave', text: 'VEIL' },
  { type: 'comment', name: 'Eve', text: 'VEIL' }]); // third veil vote
s = await state();
check('first to 3: VEIL plan for ~45s, votes reset',
  s.mode === 'veil' && s.veilVotes === 0 && s.dashVotes === 0 && s.modeRemainingMs > 40000,
  `mode=${s.mode} remaining=${s.modeRemainingMs}`);
await emit([{ type: 'share', name: 'Grace' }]); // veil: share loot double +10
s = await state();
check('VEIL effect: share charges loot double (+10), Grace step 1, 3 XP',
  s.loot === 10 && thief(s, 'Grace').steps === 1 && s.crew.Grace.xp === 3, `loot=${s.loot}`);
await emit(Array.from({ length: 17 }, (_, i) => ({ type: 'comment', name: 'P' + i, text: 'hello' }))); // loot 61
await comment('Vic', 'SNATCH'); // veil claim: +3 shadow steps
s = await state();
check('VEIL claim reward: SNATCH at 61 dashes Vic +3 steps, loot spent',
  s.lootClaims === 1 && s.loot === 0 && thief(s, 'Vic').steps === 3 && s.crew.Vic.xp === 10,
  `claims=${s.lootClaims} vic=${thief(s, 'Vic').steps}`);
await emit([{ type: 'comment', name: 'Ivy', text: 'DASH' },
  { type: 'comment', name: 'Jack', text: 'DASH' }, { type: 'comment', name: 'Kim', text: 'DASH' }]);
s = await state();
check('fresh vote first to 3: DASH plan replaces VEIL', s.mode === 'dash' && s.modeRemainingMs > 40000,
  `mode=${s.mode}`);
await emit([{ type: 'like', name: 'Heidi', count: 200 }]); // dash: like loot double +20
s = await state();
check('DASH effect: 200 likes charge loot double (+20)', s.loot === 20, `loot=${s.loot}`);
await emit(Array.from({ length: 14 }, (_, i) => ({ type: 'comment', name: 'Q' + i, text: 'hello' }))); // loot 62
await comment('Dan', 'SNATCH'); // dash claim: +2 steps + smoke
s = await state();
check('DASH claim reward: SNATCH at 62 dashes Dan +2 steps and pops smoke',
  s.lootClaims === 2 && s.loot === 0 && thief(s, 'Dan').steps === 2 && s.smokeActive === true,
  `claims=${s.lootClaims} dan=${thief(s, 'Dan').steps} smoke=${s.smokeActive}`);

// ---- 5) SNATCH taps then claims at 60+; GOLDEN SCEPTER at 5th gift ----
await reset();
await comment('Mia', 'SNATCH'); // under 60: rattles the sack +6, no XP/thief
s = await state();
check('SNATCH under 60 adds loot: 6, no claim, no XP, no thief',
  s.loot === 6 && s.lootClaims === 0 && !s.crew.Mia && s.thieves.length === 0, `loot=${s.loot}`);
await waitSafe();
await emit(Array.from({ length: 5 }, () => ({ type: 'gift', name: 'Ava', coins: 10 }))); // loot 36, Ava 10 steps
s = await state();
check('5th gift: GOLDEN SCEPTER pending, loot 36, Ava dashed to 10, Ava 25 XP',
  s.goldenPending === 1 && s.giftsSeen === 5 && s.loot === 36 &&
  thief(s, 'Ava').steps === 10 && s.crew.Ava.xp === 25,
  `golden=${s.goldenPending} loot=${s.loot}`);
await emit([{ type: 'like', name: 'Grace', count: 200 }, // loot 46
  { type: 'share', name: 'Eve' }, // loot 51, Eve step 1
  { type: 'follow', name: 'Liam' }, // loot 56, front spawn 10 gold
  { type: 'comment', name: 'Heidi', text: 'hello' }, // loot 59
  { type: 'comment', name: 'Nina', text: 'SNATCH' }]); // tap +6 = 65
s = await state();
check('likes/share/follow/chat/tap charge loot to 65 (SNATCH window)',
  s.loot === 65 && thief(s, 'Eve').steps === 1 && thief(s, 'Liam').steps === 10,
  `loot=${s.loot}`);
const stripDom = await page.evaluate(() => ({
  loot: document.getElementById('d-loot').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows SNATCH ready/vote/ladder/rank (ladder outranks scepter in context)',
  /SNATCH 65/.test(stripDom.loot) && /VEIL 0/.test(stripDom.vote) &&
  /LADDER/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '079-feature.png') });
await comment('Vic', 'SNATCH'); // claim: loot spent, Vic +2 shadow steps, 10 XP
s = await state();
check('SNATCH at 65: loot claimed, Vic shadow-dashes +2 (no catch), Vic 10 XP Pickpocket',
  s.lootClaims === 1 && s.loot === 0 && thief(s, 'Vic').steps === 2 &&
  s.catches === 0 && s.crew.Vic.xp === 10 && s.crew.Vic.rank === 1,
  `claims=${s.lootClaims} vic=${thief(s, 'Vic').steps}`);
await comment('Vic', 'SCEPTER'); // golden scepter: +1 step, gold hood, shield
s = await state();
check('SCEPTER claims golden scepter: shield up, Vic 3 steps gold, Vic 25 XP Shadow Walker',
  s.scepterClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  thief(s, 'Vic').steps === 3 && thief(s, 'Vic').gold === true &&
  s.crew.Vic.xp === 25 && s.crew.Vic.rank === 2 && s.topCrew.xp === 25, // tied with Ava at 25
  `claims=${s.scepterClaims} topCrew=${JSON.stringify(s.topCrew)}`);

// ---- 6) PATROL x3 spotters vs HIDE x3 ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'hello' },
  { type: 'comment', name: 'Liam', text: 'hello' },
  { type: 'comment', name: 'Maya', text: 'hello' },
  { type: 'comment', name: 'Ava', text: 'Canada' }]); // loot 9, Ava step 1
await emit([{ type: 'comment', name: 'Chaos1', text: 'PATROL' },
  { type: 'comment', name: 'Chaos2', text: 'PATROL' },
  { type: 'comment', name: 'Chaos2', text: 'PATROL' }]); // duplicate spotter
s = await state();
check('PATROL x2 distinct spotters (duplicate ignored): guards not marching yet',
  s.patrolCallers === 2 && s.hazards === 0 && s.hazardActive === false,
  `patrol=${s.patrolCallers} hazards=${s.hazards}`);
await comment('Chaos3', 'PATROL');
s = await state();
check('3rd PATROL spotter: guard patrol marching, HIDE open, spotter tally up',
  s.hazardActive === true && s.hazards === 1 && s.hide === 0 &&
  s.topPatrolCaller.name === 'Chaos1' && s.patrolCallers === 0,
  `hazards=${s.hazards} hide=${s.hide}`);
await comment('Chaos4', 'PATROL'); // active / 20s cooldown
s = await state();
check('PATROL during the patrol is a no-op', s.hazards === 1 && s.patrolCallers === 0,
  `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'L1', text: 'HIDE' },
  { type: 'comment', name: 'L2', text: 'HIDE' },
  { type: 'comment', name: 'L2', text: 'HIDE' }]); // duplicate
s = await state();
check('HIDE x2 distinct (duplicate ignored): patrol still stomping at 2/3',
  s.hide === 2 && s.hideWins === 0 && s.hazardActive === true, `hide=${s.hide}`);
await comment('L3', 'HIDE');
s = await state();
check('3rd HIDE dodges the patrol: +10 loot, hiders +5 XP each',
  s.hideWins === 1 && s.hide === null && s.hazardActive === false &&
  s.loot === 19 && s.crew.L1.xp === 5, `wins=${s.hideWins} loot=${s.loot}`);
// hazard screenshot in its own setup (a slow screenshot must not eat the 8s window above)
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'Canada' },
  { type: 'comment', name: 'Chaos1', text: 'PATROL' },
  { type: 'comment', name: 'Chaos2', text: 'PATROL' },
  { type: 'comment', name: 'Chaos3', text: 'PATROL' }]);
await page.screenshot({ path: path.join(OUT, '079-hazard.png') });

// ---- 7) patrol expiry penalty: leader grabbed, -3 steps ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'hello' },
  { type: 'comment', name: 'Liam', text: 'hello' },
  { type: 'comment', name: 'Maya', text: 'hello' },
  { type: 'comment', name: 'Ava', text: 'Canada' },
  { type: 'gift', name: 'Ava', coins: 999 }]); // loot 23, Ava 5 steps
await emit(['Chaos1', 'Chaos2', 'Chaos3'].map(name => ({ type: 'comment', name, text: 'PATROL' })));
s = await state();
check('expiry setup: patrol marching, leader Ava at 5',
  s.hazardActive === true && s.hide === 0 && thief(s, 'Ava').steps === 5,
  `ava=${thief(s, 'Ava').steps}`);
s = await pollUntil(x => x.hazardWins === 1, 56); // 8s window expires uncountered
check('patrol expiry: leader grabbed back 3 steps (5->2), patrol spent',
  s.hazardWins === 1 && s.hide === null && thief(s, 'Ava').steps === 2 && s.stepsLost === 3,
  `wins=${s.hazardWins} ava=${thief(s, 'Ava').steps} lost=${s.stepsLost}`);

// ---- 8) LADDER x3 trailing-thief comeback ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'Canada' },
  { type: 'gift', name: 'Ava', coins: 999 }, // Ava 5
  { type: 'comment', name: 'Liam', text: 'USA' }]); // Liam 1, gap 4
s = await state();
check('gap of 4: no LADDER yet', s.ladder === null && thief(s, 'Ava').steps === 5 &&
  thief(s, 'Liam').steps === 1, `ladder=${s.ladder}`);
await emit([{ type: 'gift', name: 'Ava', coins: 10 }]); // Ava 7, gap 6
s = await state();
check('trailing thief: LADDER opens for Liam',
  s.ladder === 0 && s.ladderTarget === 'Liam', `ladder=${s.ladder} target=${s.ladderTarget}`);
await emit([{ type: 'comment', name: 'W1', text: 'LADDER' },
  { type: 'comment', name: 'W2', text: 'LADDER' },
  { type: 'comment', name: 'W2', text: 'LADDER' }]); // duplicate
s = await state();
check('LADDER x2 distinct (duplicate ignored): still open at 2/3',
  s.ladder === 2 && s.ladderWins === 0, `ladder=${s.ladder}`);
await comment('W3', 'LADDER');
s = await state();
check('3rd LADDER boosts Liam +4 (1->5), comeback spent, ladder crew +10 XP',
  s.ladderWins === 1 && s.ladder === null && s.ladderUsed === true &&
  thief(s, 'Liam').steps === 5 && s.crew.W1.xp === 10 && s.crew.W1.rank === 1,
  `wins=${s.ladderWins} liam=${thief(s, 'Liam').steps}`);
await page.screenshot({ path: path.join(OUT, '079-comeback.png') });

// ---- 9) loot hitting 100 unspent: ALARM ----
await reset();
await comment('Ava', 'Canada'); // loot 3, Ava step 1
await emit(Array.from({ length: 32 }, (_, i) => ({ type: 'comment', name: 'C' + i, text: 'hello' }))); // loot 99
s = await state();
check('loot at 99 (SNATCH-window edge), no alarm yet',
  s.loot === 99 && s.overflows === 0 && thief(s, 'Ava').steps === 1, `loot=${s.loot}`);
await comment('C99', 'hello'); // plain chat charge +3 = 102 unspent -> alarm
s = await state();
check('loot hitting 100 unspent: ALARM, loot spent, every thief -1 step (Ava 1->0)',
  s.overflows === 1 && s.loot === 0 && thief(s, 'Ava').steps === 0 && s.stepsLost === 1,
  `overflows=${s.overflows} ava=${thief(s, 'Ava').steps}`);

// ---- 10) patrol expiry penalty absorbed by golden-scepter shield ----
await reset();
await waitSafe();
await emit(Array.from({ length: 5 }, () => ({ type: 'gift', name: 'Ruby', coins: 10 }))); // loot 30, Ruby 10, scepter pending
await comment('Vic', 'SCEPTER'); // shield up, Vic step 1
await comment('Nina', 'hello'); // loot 33
s = await state();
check('shield setup: scepter claimed, shield up, loot 33, Ruby 10 steps 25 XP',
  s.shield === true && s.scepterClaims === 1 && s.loot === 33 &&
  thief(s, 'Ruby').steps === 10 && s.crew.Ruby.xp === 25,
  `loot=${s.loot} shield=${s.shield}`);
await emit(['Chaos1', 'Chaos2', 'Chaos3'].map(name => ({ type: 'comment', name, text: 'PATROL' })));
s = await state();
check('patrol incoming for shield test', s.hazardActive === true && s.hide === 0, `hazards=${s.hazards}`);
s = await pollUntil(x => x.hazardWins === 1, 56); // 8s window expires uncountered
check('patrol expiry: scepter shield absorbs it (leader holds, shield spent)',
  s.hazardWins === 1 && s.hide === null && s.shield === false &&
  s.shieldedPenalties === 1 && thief(s, 'Ruby').steps === 10 && s.stepsLost === 0,
  `wins=${s.hazardWins} shielded=${s.shieldedPenalties} ruby=${thief(s, 'Ruby').steps}`);

// ---- 11) Heist Crew XP persists in localStorage across reload; reset clears it ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ruby 25 XP Shadow Walker on top), loot fresh',
  s.topCrew && s.topCrew.name === 'Ruby' && s.topCrew.xp === 25 &&
  s.topCrew.rank === 'Shadow Walker' && s.loot === 0,
  `topCrew=${JSON.stringify(s.topCrew)} loot=${s.loot}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('079-throne-thief-crew'));
check('reset clears crew + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 12) crown round re-arms LADDER; loot/crew persist ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'Canada' },
  { type: 'gift', name: 'Ava', coins: 999 },
  { type: 'gift', name: 'Ava', coins: 999 },
  { type: 'gift', name: 'Ava', coins: 999 }]); // 1+4+4+4 caps at 12: crown stolen, loot 45
s = await state();
check('crown stolen: celebration, roundsCompleted 1, loot 45, Ava 61 XP',
  s.phase === 'celebration' && s.roundsCompleted === 1 && s.loot === 45 && s.crew.Ava.xp === 61,
  `phase=${s.phase} loot=${s.loot}`);
s = await pollUntil(x => x.round >= 2, 64); // 7s celebration, then round 2
check('new round: Ava reset to step 0, LADDER re-armed, loot/crew persist',
  s.round === 2 && thief(s, 'Ava').steps === 0 && s.ladderUsed === false &&
  s.ladder === null && s.loot === 45 && s.crew.Ava.xp === 61,
  `round=${s.round} loot=${s.loot}`);
await emit([{ type: 'gift', name: 'Ava', coins: 999 }, // Ava 4, loot 59, smoke
  { type: 'comment', name: 'Liam', text: 'USA' }, // Liam 1, loot 62
  { type: 'gift', name: 'Ava', coins: 10 }]); // Ava 6, loot 68, gap 5
s = await state();
check('new round: LADDER opens again, this time for Liam',
  s.ladder === 0 && s.ladderTarget === 'Liam' && s.loot === 68,
  `ladder=${s.ladder} target=${s.ladderTarget} loot=${s.loot}`);

// ---- 13) flood ----
await reset();
await waitSafe();
const flood = [];
const texts = ['Canada', 'hello', 'VEIL', 'DASH', 'SNATCH', 'PATROL', 'HIDE', 'LADDER', 'SCEPTER', 'me'];
for (let i = 0; i < 20; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: texts[i % texts.length] });
await emit(flood);
await emit([
  { type: 'gift', name: 'Fan0', coins: 10 },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'gift', name: 'Fan5', coins: 199 },
]);
await emit([
  { type: 'like', name: 'Fan0', count: 20 },
  { type: 'share', name: 'Fan0' },
]);
await emit([{ type: 'follow', name: 'Fan2' }]);
await page.waitForTimeout(400);
s = await state();
check('flood survived, caps hold, depth state sane (loot 67, votes 2-2, patrol 2/3, 6 thieves, 11 crew)',
  s.totalGifts === 3 && s.loot === 67 && s.lootClaims === 0 && s.overflows === 0 &&
  s.goldenPending === 0 && Object.keys(s.crew).length === 11 &&
  s.mode === null && s.veilVotes === 2 && s.dashVotes === 2 &&
  s.hazards === 0 && s.patrolCallers === 2 && s.thieves.length === 6 &&
  thief(s, 'Fan0').steps === 6 && s.catches === 0,
  `gifts=${s.totalGifts} loot=${s.loot} crew=${Object.keys(s.crew).length} thieves=${s.thieves.length} votes=${s.veilVotes}-${s.dashVotes} patrol=${s.patrolCallers}`);
await page.screenshot({ path: path.join(OUT, '079-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '079-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-079: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
