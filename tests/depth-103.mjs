// Depth proof for 103-circle-clash: node tests/depth-103.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (arena-air PUMP claim 60-99 = claimer drops in +12% growth,
// 100 POP biggest circle -10% floored at spawn radius 46, wins/rounds safe;
// BOUNCE/GULP first-to-3 arena vote with real speed/absorption deltas; PIN
// chant x3 vs PATCH x3 + expiry prick; REBOUND x3 comeback at half-leader
// size re-armed per round; GOLDEN ORB every 5 gifts +shield; Arena Crew XP
// ranks persisted in localStorage), normal comment-drop/country-flag/gift/
// like/share/follow/join flow unchanged (depth words intercepted before the
// any-comment drop and flag paths and never drop/flag themselves; only a
// successful PUMP/ORB benefit drops a circle), 0 pageerrors, screenshots
// tests/screenshots/depth/103-*.png. Exact accounting uses sync before/after
// snapshots so queued gift growth cannot interleave.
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
const URL1 = `http://127.0.0.1:${port}/games/103-circle-clash/?sim=1`;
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
const reset = async () => { await page.evaluate(() => window.__tiklive.reset()); await page.waitForTimeout(250); };
async function pollUntil(fn, maxTicks = 56, tickMs = 250) {
  let s = await state();
  for (let i = 0; i < maxTicks && !fn(s); i++) { await page.waitForTimeout(tickMs); s = await state(); }
  return s;
}
const emitAround = evs => page.evaluate((list) => {
  const before = window.__tiklive.state();
  for (const e of list) window.TikLive.emit({ ...e, viewer: { name: e.name, photoUrl: '' } });
  return { before, after: window.__tiklive.state() };
}, evs);
const humans = s => s.circles.filter(c => !c.isBot).map(c => c.name);
const circle = (s, n) => s.circles.find(c => c.name === n && !c.isBot);
const pumps = (n, pfx) => Array.from({ length: n }, (_, i) => ({ type: 'comment', name: pfx + i, text: 'PUMP' }));
// charge to exactly 99 without PUMP claim (it would claim at >=60):
// 9 pumps 54 + 3 large gifts 42 + chat 3
const to99 = pfx => [...pumps(9, pfx),
  { type: 'gift', name: pfx + 'Big1', coins: 999 }, { type: 'gift', name: pfx + 'Big2', coins: 999 },
  { type: 'gift', name: pfx + 'Big3', coins: 999 },
  { type: 'comment', name: pfx + 'Chat', text: 'almost there ' + pfx }];

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: round, air 0, no votes/mode/pin/comeback/orb/shield/XP, periodic pin armed, 9 AI circles',
  s.phase === 'round' && s.charge === 0 && s.pumpClaims === 0 &&
  s.bounceVotes === 0 && s.gulpVotes === 0 && s.mode === null && s.goldenPending === 0 &&
  s.comeback === null && s.shield === false && s.chantVotes === 0 && s.topFan === null &&
  s.hazards === 0 && s.hazardInMs > 0 && s.hazardInMs <= 50000 &&
  humans(s).length === 0 && s.circles.length === 9 &&
  s.depthDelta.speedTarget === 130 && s.depthDelta.absorbRatio === 2 && s.depthDelta.absorbPct === 10,
  `charge=${s.charge} mode=${s.mode} hazardInMs=${s.hazardInMs} circles=${s.circles.length}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#cc-header'),
    scene: r('#cc-scene'), cta: document.getElementById('cc-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE 48px row, below header, above scene, scene 1531px (unchanged)',
  rects.strip.height === 48 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1530 && rects.scene.height <= 1532,
  JSON.stringify(rects));
check('CTA teaches PUMP/PATCH/ORB', /PUMP/.test(rects.cta) && /PATCH/.test(rects.cta) && /ORB/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '103-idle.png') });

// ---- 2) inactive depth words drop/flag nobody; normal flow exact ----
await reset();
let r = await emitAround([
  { type: 'comment', name: 'Cleo', text: 'PATCH' },
  { type: 'comment', name: 'Dan', text: 'REBOUND' },
  { type: 'comment', name: 'Eve', text: 'ORB' },
]);
s = r.after;
check('PATCH/REBOUND/ORB with nothing active: no circle drop, no charge/XP/shield',
  humans(s).length === 0 && s.charge === 0 && s.patchWins === 0 && s.comebackWins === 0 &&
  s.orbClaims === 0 && !s.fanXP.Cleo && !s.fanXP.Dan && !s.fanXP.Eve,
  `humans=${humans(s).length} charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Hank', text: 'pump please' }]); // not exact-match
s = r.after;
check('"pump please" is not a command: plain comment drops Hank, air +3, 1 XP, no claim',
  s.charge === 3 && s.pumpClaims === 0 && humans(s).includes('Hank') && s.fanXP.Hank.xp === 1,
  `charge=${s.charge} humans=${JSON.stringify(humans(s))}`);
await reset();
r = await emitAround([
  { type: 'follow', name: 'Ava' },                          // spawns 10% bigger, air +5
  { type: 'comment', name: 'Liam', text: 'Canada' },        // flag circle, air +3
  { type: 'comment', name: 'Maya', text: 'hello!' },        // plain circle, air +3
  { type: 'gift', name: 'Dan', coins: 10 },                 // growth queued, air +6
  { type: 'share', name: 'Eve' },                           // spawn +10%, air +5
  { type: 'like', name: 'Liam', count: 40 },                // +2% growth, air +4
  { type: 'join', name: 'Gil' },                            // prompt only
  { type: 'comment', name: 'Hal', text: 'biggest circle wins' }, // chat +3
]);
s = r.after;
check('drop/flag/gift/share/like/join unchanged: air 29 exact, 5 humans, Liam flag, Dan queued gift',
  s.phase === 'round' && humans(s).length === 5 && humans(s).includes('Ava') &&
  !humans(s).includes('Dan') && !humans(s).includes('Gil') &&
  circle(s, 'Liam').flag === '🇨🇦' && circle(s, 'Ava').radius > 50 &&
  s.charge === 29 && s.giftsSeen === 1 && s.totalGifts === 1 && s.giftQueueLength === 1 &&
  s.totalLikes === 40 && circle(s, 'Liam').pendingGrowth === 2 &&
  s.fanXP.Dan.xp === 5 && s.fanXP.Eve.xp === 3 && s.fanXP.Ava.xp === 5 && s.fanXP.Hal.xp === 1,
  `charge=${s.charge} humans=${JSON.stringify(humans(s))} liam=${JSON.stringify(circle(s, 'Liam'))}`);

// ---- 3) BOUNCE/GULP arena vote: switchable, first to 3, deltas real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'BOUNCE' },
  { type: 'comment', name: 'Ben', text: 'gulp' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'BOUNCE' }]);
s = await state();
check('BOUNCE leading 2-1 but under 3: no arena mode, voters +2 XP, no drop/charge',
  s.mode === null && s.bounceVotes === 2 && s.gulpVotes === 1 && s.fanXP.Ava.xp === 2 &&
  s.charge === 0 && humans(s).length === 0 && s.depthDelta.speedTarget === 130,
  `mode=${s.mode} votes=${s.bounceVotes}-${s.gulpVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'GULP' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'GULP' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no mode, no double XP',
  s.mode === null && s.bounceVotes === 1 && s.gulpVotes === 2 && s.fanXP.Cleo.xp === 2,
  `votes=${s.bounceVotes}-${s.gulpVotes}`);
await emit([{ type: 'comment', name: 'Dave', text: 'GULP' },
  { type: 'comment', name: 'Eve', text: 'GULP' }]); // GULP reaches 3
s = await state();
check('first to 3: GULP arena ~45s, ballot resets (Eve opens the next), speed 105/absorb 1.6x/16%, no drops',
  s.mode === 'gulp' && s.modeRemainingMs > 40000 && s.bounceVotes === 0 && s.gulpVotes === 1 &&
  s.depthDelta.speedTarget === 105 && s.depthDelta.absorbRatio === 1.6 &&
  s.depthDelta.absorbPct === 16 && humans(s).length === 0,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)} humans=${JSON.stringify(humans(s))} remain=${s.modeRemainingMs}`);
await emit([{ type: 'comment', name: 'Fay', text: 'BOUNCE' },
  { type: 'comment', name: 'Gil', text: 'BOUNCE' },
  { type: 'comment', name: 'Hal', text: 'BOUNCE' }]); // fresh vote replaces GULP
s = await state();
check('fresh vote first to 3: BOUNCE arena replaces GULP, speed 190/absorb 2x/5%',
  s.mode === 'bounce' && s.modeRemainingMs > 40000 &&
  s.depthDelta.speedTarget === 190 && s.depthDelta.absorbRatio === 2 &&
  s.depthDelta.absorbPct === 5,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)}`);

// ---- 4) air boundaries 59 / 60 / 99 / 100 ----
await reset();
r = await emitAround([...pumps(9, 'P'),
  { type: 'comment', name: 'Chat1', text: 'keep bouncing everyone' },
  { type: 'like', name: 'Liam', count: 20 }]); // 54+3+2=59
s = r.after;
check('boundary setup: air exactly 59 (9 pumps + chat + 20 likes), pumpers dropped nobody',
  s.charge === 59 && s.pumpClaims === 0 && !humans(s).includes('P0'),
  `charge=${s.charge} humans=${JSON.stringify(humans(s))}`);
r = await emitAround([{ type: 'comment', name: 'New1', text: 'PUMP' }]);
check('PUMP at 59 does not claim: pumps +6 to 65, no drop',
  r.after.charge === 65 && r.after.pumpClaims === 0 && !humans(r.after).includes('New1'),
  `charge=${r.after.charge}`);
await reset();
await emit(pumps(10, 'Q')); // exactly 60
s = await state();
check('ten pumps raise air to exactly 60, pumpers drop nobody, earn no XP',
  s.charge === 60 && humans(s).length === 0 && !s.fanXP.Q0, `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Vic', text: 'PUMP' }]);
check('PUMP claim at exactly 60: Vic drops in +12% growth, air spent, 10 XP',
  r.after.pumpClaims === 1 && r.after.charge === 0 &&
  humans(r.after).includes('Vic') && circle(r.after, 'Vic').pendingGrowth === 12 &&
  r.after.fanXP.Vic.xp === 10,
  `vic=${JSON.stringify(circle(r.after, 'Vic'))}`);
await reset();
r = await emitAround(to99('R')); // 54+42+3=99, sync so gift growth cannot interleave
s = r.after;
check('air at 99 (claim-window edge), no pop yet, gifts still queued',
  s.charge === 99 && s.overflows === 0 && s.giftQueueLength === 3,
  `charge=${s.charge} queue=${s.giftQueueLength}`);
r = await emitAround([{ type: 'comment', name: 'Wyn', text: 'PUMP' }]);
check('PUMP claim at 99: air spent, no pop, Wyn drops in, 10 XP',
  r.after.pumpClaims === 1 && r.after.overflows === 0 && r.after.charge === 0 &&
  humans(r.after).includes('Wyn') && r.after.fanXP.Wyn.xp === 10,
  `charge=${r.after.charge} humans=${JSON.stringify(humans(r.after))}`);
await reset();
r = await emitAround([...to99('S'),
  { type: 'comment', name: 'SChat2', text: 'one more push' }]); // 99+3 crosses 100
check('air hitting 100 unspent: POP, biggest circle -10% floored at 46, wins/rounds safe',
  r.after.overflows === 1 && r.after.charge === 0 && r.after.pumpClaims === 0 &&
  Math.abs(r.after.circles.find(c => c.name === r.before.circles[0].name).radius -
    Math.max(46, r.before.circles[0].radius * 0.9)) <= 0.2 &&
  r.after.circles[0].radius <= r.before.circles[0].radius &&
  JSON.stringify(r.after.wins) === JSON.stringify(r.before.wins) &&
  r.after.roundsRun === r.before.roundsRun,
  `leader ${r.before.circles[0].name} ${r.before.circles[0].radius}->${r.after.circles[0].radius}`);

// ---- 5) PIN hazard: chant, patch, cooldown, expiry ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'hello arena' },
  { type: 'comment', name: 'Ben', text: 'PIN' },
  { type: 'comment', name: 'Cleo', text: 'PIN' },
  { type: 'comment', name: 'Cleo', text: 'PIN' }]); // duplicate ignored
s = await state();
check('PIN x2 distinct (duplicate ignored): chant 2/3, no hazard, chanters no drop/XP',
  s.chantVotes === 2 && s.hazards === 0 && s.hazardActive === false &&
  humans(s).length === 1 && !s.fanXP.Ben,
  `chant=${s.chantVotes} humans=${JSON.stringify(humans(s))}`);
await emit([{ type: 'comment', name: 'Dave', text: 'PIN' }]); // 3rd starts it
s = await state();
check('3rd PIN starts the hazard: pin dropping, PATCH open 0/3, chant reset',
  s.hazards === 1 && s.hazardActive === true && s.patch === 0 && s.chantVotes === 0,
  `hazards=${s.hazards} patch=${s.patch}`);
await emit([{ type: 'comment', name: 'Eve', text: 'PIN' }]);
s = await state();
check('PIN during the hazard is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'Ava', text: 'PATCH' },
  { type: 'comment', name: 'Ben', text: 'PATCH' },
  { type: 'comment', name: 'Ben', text: 'PATCH' }]); // duplicate ignored
s = await state();
check('PATCH x2 distinct (duplicate ignored): pin still dropping at 2/3, no drop from PATCH',
  s.hazardActive === true && s.patch === 2 && humans(s).length === 1 && s.fanXP.Ava.xp === 6,
  `patch=${s.patch} avaXP=${s.fanXP.Ava && s.fanXP.Ava.xp}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'PATCH' }]); // 3rd clears
s = await state();
check('3rd PATCH patches the arena: +10 air (3 chat + 10), hazard spent, patchers +5 XP',
  s.patchWins === 1 && s.hazardActive === false && s.patch === null &&
  s.charge === 13 && s.fanXP.Cleo.xp === 5,
  `charge=${s.charge}`);
await emit([{ type: 'comment', name: 'Dave', text: 'PIN' },
  { type: 'comment', name: 'Eve', text: 'PIN' },
  { type: 'comment', name: 'Fay', text: 'PIN' }]); // inside 20s cooldown
s = await state();
check('PIN chant inside cooldown is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'hello arena' },
  { type: 'comment', name: 'Ben', text: 'Canada' },
  { type: 'comment', name: 'Cleo', text: 'Brazil' }]); // air 9
await emit(pumps(3, 'U')); // air +18 = 27
await emit([{ type: 'comment', name: 'Xena', text: 'PIN' },
  { type: 'comment', name: 'Yuri', text: 'PIN' },
  { type: 'comment', name: 'Zoe', text: 'PIN' }]); // fresh names: engine dedupes repeats
s = await state();
check('expiry setup: air 27, 3 humans, pin incoming',
  s.charge === 27 && humans(s).length === 3 && s.hazardActive === true && s.patch === 0,
  `charge=${s.charge} humans=${JSON.stringify(humans(s))}`);
const hazardChip = await page.evaluate(() => document.getElementById('d-context').textContent);
check('hazard strip chip shows PATCH 0/3 for the screenshot', /PATCH 0\/3/.test(hazardChip), hazardChip);
await page.screenshot({ path: path.join(OUT, '103-busy.png') });
s = await pollUntil(st => st.hazardWins === 1, 48, 250); // 8s counter window
check('pin expiry: prick costs air 27->12, leader floored at 46+, hazard spent',
  s.hazardWins === 1 && s.patchWins === 0 && s.hazardActive === false &&
  s.charge === 12 && s.circles[0].radius >= 46,
  `charge=${s.charge} leader=${s.circles[0].name} r=${s.circles[0].radius} hazardWins=${s.hazardWins}`);

// ---- 6) GOLDEN ORB every 5 gifts + shield vs pop ----
await reset();
r = await emitAround([0, 1, 2, 3, 4].map(i => ({ type: 'gift', name: 'G' + i, coins: 10 })));
s = r.after;
check('5 small gifts: air 30, GOLDEN ORB pending, gift growth queued not dropped',
  s.charge === 30 && s.goldenPending === 1 && s.giftsSeen === 5 && s.giftQueueLength === 5,
  `charge=${s.charge} pending=${s.goldenPending} queue=${s.giftQueueLength}`);
r = await emitAround([{ type: 'comment', name: 'Vic', text: 'ORB' }]);
s = r.after;
check('ORB claims golden orb: shield up, Vic drops in +10% growth, 15 XP',
  s.orbClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  humans(s).includes('Vic') && circle(s, 'Vic').pendingGrowth === 10 &&
  s.fanXP.Vic.xp === 15,
  `shield=${s.shield} vic=${JSON.stringify(circle(s, 'Vic'))}`);
await emit([{ type: 'comment', name: 'Wyn', text: 'ORB' }]); // nothing pending
s = await state();
check('ORB with none pending is a no-op', s.orbClaims === 1 && !s.fanXP.Wyn && !humans(s).includes('Wyn'),
  `claims=${s.orbClaims}`);
r = await emitAround([...pumps(4, 'V'),
  { type: 'gift', name: 'VBig1', coins: 999 }, { type: 'gift', name: 'VBig2', coins: 999 },
  { type: 'gift', name: 'VBig3', coins: 999 },
  { type: 'comment', name: 'VChat', text: 'shield the arena' }]); // 30+24+42+3=99
check('shield setup: air 99, shield up', r.after.charge === 99 && r.after.shield === true,
  `charge=${r.after.charge}`);
r = await emitAround([{ type: 'comment', name: 'Xiu', text: 'shield pop!' }]); // chat +3 pops into shield
check('pop: golden shield absorbs it (shield spent, leader radius untouched)',
  r.after.overflows === 1 && r.after.shield === false && r.after.shieldedPenalties === 1 &&
  r.after.charge === 0 && r.after.circles[0].name === r.before.circles[0].name &&
  r.after.circles[0].radius === r.before.circles[0].radius,
  `leader ${r.before.circles[0].name} ${r.before.circles[0].radius}->${r.after.circles[0].radius}`);

// ---- 7) REBOUND comeback: half-leader human, target, re-arm per round ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'hello arena' },
  { type: 'comment', name: 'Ben', text: 'Canada' },
  { type: 'gift', name: 'Ava', coins: 999 },
  { type: 'gift', name: 'Ava', coins: 999 },
  { type: 'gift', name: 'Ava', coins: 999 }]); // Ava swells past 2x Ben
s = await pollUntil(st => st.comeback !== null, 40, 250);
check('smallest human at half the leader: REBOUND comeback opens on Ben',
  s.comeback === 0 && s.comebackTarget === 'Ben' && s.comebackUsed === false &&
  s.leader === 'Ava',
  `comeback=${s.comeback} target=${s.comebackTarget} leader=${s.leader} phase=${s.phase}`);
const roundBefore = s.roundNumber;
await emit([{ type: 'comment', name: 'Ava', text: 'REBOUND' },
  { type: 'comment', name: 'Ava', text: 'REBOUND' }, // duplicate ignored
  { type: 'comment', name: 'Ben', text: 'REBOUND' }]);
s = await state();
check('REBOUND x2 distinct (duplicate ignored): comeback still open at 2/3, voters +10 XP',
  s.comeback === 2 && s.comebackWins === 0 && s.fanXP.Ben.xp >= 10,
  `comeback=${s.comeback} benXP=${s.fanXP.Ben && s.fanXP.Ben.xp}`);
r = await emitAround([{ type: 'comment', name: 'Cleo', text: 'REBOUND' }]); // 3rd re-inflates
s = r.after;
check('3rd REBOUND re-inflates Ben +35%, spent for this round, Cleo drops nobody',
  s.comebackWins === 1 && s.comeback === null && s.comebackUsed === true &&
  Math.abs(circle(s, 'Ben').radius -
    Math.min(300, circle(r.before, 'Ben').radius * 1.35)) <= 0.2 &&
  s.fanXP.Cleo.xp === 10 && !humans(s).includes('Cleo'),
  `ben ${circle(r.before, 'Ben').radius}->${circle(s, 'Ben').radius}`);
await page.evaluate(() => document.getElementById('cc-btn-next').click());
await page.waitForTimeout(300);
s = await state();
check('next round: REBOUND re-armed (comebackUsed false)',
  s.roundNumber === roundBefore + 1 && s.comebackUsed === false && s.comeback === null,
  `round=${s.roundNumber} phase=${s.phase} comebackUsed=${s.comebackUsed}`);
await emit([{ type: 'comment', name: 'Ava', text: 'hello arena' },
  { type: 'comment', name: 'Ben', text: 'Canada' },
  { type: 'gift', name: 'Ava', coins: 999 },
  { type: 'gift', name: 'Ava', coins: 999 },
  { type: 'gift', name: 'Ava', coins: 999 }]);
s = await pollUntil(st => st.comeback !== null, 40, 250);
check('re-armed REBOUND reopens at half-leader again',
  s.comeback === 0 && s.comebackTarget === 'Ben',
  `comeback=${s.comeback} target=${s.comebackTarget} phase=${s.phase} charge=${s.charge}`);

// ---- 8) XP ranks persist across reload; reset clears ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'BOUNCE' },  // +2 XP
  { type: 'share', name: 'Ava' },                              // +3 XP
  { type: 'follow', name: 'Ava' }]);                           // +5 XP = 10 -> Bouncer
s = await state();
check('Ava earns 10 XP and ranks up to Bouncer', s.fanXP.Ava.xp === 10 && s.fanXP.Ava.rank === 1 &&
  s.topFan.name === 'Ava' && s.topFan.rank === 'Bouncer',
  `xp=${s.fanXP.Ava.xp} rank=${s.topFan.rank}`);
await page.reload({ waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ava 10 XP Bouncer on top), air fresh',
  s.fanXP.Ava && s.fanXP.Ava.xp === 10 && s.topFan.name === 'Ava' &&
  s.topFan.rank === 'Bouncer' && s.charge === 0,
  `top=${JSON.stringify(s.topFan)} charge=${s.charge}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('103-circle-clash-crew'));
check('reset clears crew XP + localStorage', s.topFan === null && stored === null,
  `stored=${stored}`);

// ---- 9) flood ----
await reset();
const flood = [];
for (let i = 0; i < 40; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: 'bounce arena ' + i });
for (let i = 0; i < 10; i++) flood.push({ type: 'comment', name: 'CrewA' + i, text: 'Canada' });
flood.push({ type: 'comment', name: 'Fan0', text: 'BOUNCE' },
  { type: 'comment', name: 'Fan1', text: 'GULP' },
  { type: 'comment', name: 'Fan2', text: 'PIN' },
  { type: 'comment', name: 'Fan3', text: 'PIN' },
  { type: 'gift', name: 'Fan0', coins: 10 },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'like', name: 'Fan0', count: 100 },
  { type: 'share', name: 'Fan0' },
  { type: 'follow', name: 'Fan2' });
r = await emitAround(flood);
s = r.after;
check('flood survived, depth state sane (air 84 after one pop, arena capped 28 humans, vote 1-1, chant 2/3)',
  s.charge === 84 && s.overflows === 1 && humans(s).length === 28 &&
  s.bounceVotes === 1 && s.gulpVotes === 1 && s.chantVotes === 2 && s.mode === null &&
  s.totalGifts === 2 && s.totalLikes === 100,
  `charge=${s.charge} humans=${humans(s).length} vote=${s.bounceVotes}-${s.gulpVotes} chant=${s.chantVotes} gifts=${s.totalGifts} likes=${s.totalLikes} mode=${s.mode}`);
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '103-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-103: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
