// Depth proof for 102-crowd-race: node tests/depth-102.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (crowd-roar SURGE claim 60-99 = lane +6m capped 95 + boost,
// 100 stampede leader -8m floored at 0, finishers/wins safe; SPIKES/
// SLIPSTREAM first-to-3 tactic vote with real speed deltas; PEEL chant x3 vs
// SWEEP x3 + expiry slip; DRAFT x3 trailing-human comeback re-armed per race;
// GOLDEN BATON every 5 gifts +shield; Track Crew XP ranks persisted in
// localStorage), normal comment-join, gift queue, like/share/follow/join flow
// unchanged (depth words intercepted before the any-comment join and never
// join/queue themselves; only a successful SURGE/BATON benefit takes a lane),
// 0 pageerrors, screenshots tests/screenshots/depth/102-*.png. Exact
// accounting uses sync before/after snapshots so the 200ms gift queue and
// the race clock cannot interleave.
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
const URL1 = `http://127.0.0.1:${port}/games/102-crowd-race/?sim=1`;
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
const pumps = (n, pfx) => Array.from({ length: n }, (_, i) => ({ type: 'comment', name: pfx + i, text: 'SURGE' }));
const runner = (s, name) => s.order.find(r => r.name === name && !r.isBot);
const humans = s => s.order.filter(r => !r.isBot).length;
// charge to exactly 99 without SURGE claim (it would claim at >=60):
// 9 pumps 54 + 3 large gifts 42 + chat 3
const to99 = pfx => [...pumps(9, pfx),
  { type: 'gift', name: pfx + 'Big1', coins: 999 }, { type: 'gift', name: pfx + 'Big2', coins: 999 },
  { type: 'gift', name: pfx + 'Big3', coins: 999 },
  { type: 'comment', name: pfx + 'Chat', text: 'almost there ' + pfx }];

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: join, roar 0, no votes/mode/peels/comeback/baton/shield/XP, periodic peel armed, 12 bots',
  s.phase === 'join' && s.charge === 0 && s.surgeClaims === 0 &&
  s.spikesVotes === 0 && s.slipVotes === 0 && s.mode === null && s.goldenPending === 0 &&
  s.comeback === null && s.shield === false && s.chantVotes === 0 && s.topFan === null &&
  s.hazards === 0 && s.hazardInMs > 0 && s.hazardInMs <= 50000 && humans(s) === 0 &&
  s.order.length === 12 &&
  s.depthDelta.spikesMult === 1 && s.depthDelta.leaderMult === 1 && s.depthDelta.chaserMult === 1,
  `charge=${s.charge} mode=${s.mode} hazardInMs=${s.hazardInMs}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#cr-header'),
    scene: r('#cr-scene'), cta: document.getElementById('cr-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE 48px row, below header, above scene, scene 1531px (unchanged)',
  rects.strip.height === 48 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1530 && rects.scene.height <= 1532,
  JSON.stringify(rects));
check('CTA teaches SURGE/SWEEP/BATON', /SURGE/.test(rects.cta) && /SWEEP/.test(rects.cta) && /BATON/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '102-idle.png') });

// ---- 2) inactive depth words join/queue nobody; normal flow exact ----
await reset();
let r = await emitAround([
  { type: 'comment', name: 'Cleo', text: 'SWEEP' },
  { type: 'comment', name: 'Dan', text: 'DRAFT' },
  { type: 'comment', name: 'Eve', text: 'BATON' },
]);
s = r.after;
check('SWEEP/DRAFT/BATON with nothing active: no lane, no queue, no roar/XP/shield',
  humans(s) === 0 && s.queue.length === 0 && s.charge === 0 && s.sweepWins === 0 &&
  s.comebackWins === 0 && s.batonClaims === 0 &&
  !s.fanXP.Cleo && !s.fanXP.Dan && !s.fanXP.Eve,
  `humans=${humans(s)} charge=${s.charge} queue=${JSON.stringify(s.queue)}`);
r = await emitAround([{ type: 'comment', name: 'Hank', text: 'surge please' }]); // not exact-match
s = r.after;
check('"surge please" is not a command: plain chat joins a lane, roar +3, 1 XP, no claim',
  s.charge === 3 && s.surgeClaims === 0 && !!runner(s, 'Hank') && s.fanXP.Hank.xp === 1,
  `charge=${s.charge} hank=${JSON.stringify(runner(s, 'Hank'))}`);
await reset();
r = await emitAround([
  { type: 'comment', name: 'Ava', text: 'run!' },     // joins, chat +3
  { type: 'comment', name: 'Liam', text: 'me too' },  // joins, chat +3
  { type: 'gift', name: 'Maya', coins: 10 },          // boost queued, roar +6
  { type: 'share', name: 'Zoe' },                     // joins + boost, roar +5
  { type: 'follow', name: 'Ethan' },                  // joins 5m ahead, roar +5
  { type: 'join', name: 'Gil' },                      // prompt only
  { type: 'like', name: 'Hal', count: 50 },           // roar +5, no lane
]);
s = r.after;
check('join/gift/share/follow/join/like unchanged: roar 27 exact, 4 humans, Ethan 5m, gift queued',
  s.phase === 'join' && humans(s) === 4 && !!runner(s, 'Ava') && !!runner(s, 'Zoe') &&
  !runner(s, 'Gil') && !runner(s, 'Hal') && !runner(s, 'Maya') &&
  runner(s, 'Ethan').dist === 5 && runner(s, 'Zoe').pendingBoosts === 1 &&
  s.charge === 27 && s.giftsSeen === 1 && s.totalGifts === 1 && s.giftQueueLength === 1 &&
  s.totalLikes === 50 &&
  s.fanXP.Maya.xp === 5 && s.fanXP.Zoe.xp === 3 && s.fanXP.Ethan.xp === 5 && s.fanXP.Ava.xp === 1,
  `charge=${s.charge} humans=${humans(s)} order=${JSON.stringify(s.order.filter(x => !x.isBot))}`);

// ---- 3) SPIKES/SLIPSTREAM tactic vote: switchable, first to 3, deltas real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'SPIKES' },
  { type: 'comment', name: 'Ben', text: 'slipstream' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'SPIKES' }]);
s = await state();
check('SPIKES leading 2-1 but under 3: no tactic, voters +2 XP, no lane/roar',
  s.mode === null && s.spikesVotes === 2 && s.slipVotes === 1 && s.fanXP.Ava.xp === 2 &&
  s.charge === 0 && humans(s) === 0 && s.queue.length === 0 && s.depthDelta.spikesMult === 1,
  `mode=${s.mode} votes=${s.spikesVotes}-${s.slipVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'SLIPSTREAM' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'SLIPSTREAM' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no tactic, no double XP',
  s.mode === null && s.spikesVotes === 1 && s.slipVotes === 2 && s.fanXP.Cleo.xp === 2,
  `votes=${s.spikesVotes}-${s.slipVotes}`);
await emit([{ type: 'comment', name: 'Dave', text: 'SLIPSTREAM' },
  { type: 'comment', name: 'Eve', text: 'SLIPSTREAM' }]); // SLIPSTREAM reaches 3
s = await state();
check('first to 3: SLIPSTREAM ~45s, ballot resets (Eve opens the next), leader x0.95/chaser x1.25/close x1.10, no lanes',
  s.mode === 'slipstream' && s.modeRemainingMs > 40000 && s.spikesVotes === 0 && s.slipVotes === 1 &&
  s.depthDelta.leaderMult === 0.95 && s.depthDelta.chaserMult === 1.25 &&
  s.depthDelta.closeMult === 1.1 && s.depthDelta.spikesMult === 1 && humans(s) === 0,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)} remain=${s.modeRemainingMs}`);
await emit([{ type: 'comment', name: 'Fay', text: 'SPIKES' },
  { type: 'comment', name: 'Gil', text: 'SPIKES' },
  { type: 'comment', name: 'Hal', text: 'SPIKES' }]); // fresh vote replaces SLIPSTREAM
s = await state();
check('fresh vote first to 3: SPIKES replaces SLIPSTREAM, every runner x1.15',
  s.mode === 'spikes' && s.modeRemainingMs > 40000 && s.depthDelta.spikesMult === 1.15 &&
  s.depthDelta.leaderMult === 1 && s.depthDelta.chaserMult === 1,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)}`);

// ---- 4) roar boundaries 59 / 60 / 99 / 100 ----
await reset();
r = await emitAround([...pumps(9, 'P'),
  { type: 'comment', name: 'Chat1', text: 'keep roaring' },
  { type: 'like', name: 'Liam', count: 20 }]); // 54+3+2=59
s = r.after;
check('boundary setup: roar exactly 59 (9 pumps + chat + 20 likes), no claim, pumpers no lane',
  s.charge === 59 && s.surgeClaims === 0 && humans(s) === 1 && !s.fanXP.P0,
  `charge=${s.charge} humans=${humans(s)}`);
r = await emitAround([{ type: 'comment', name: 'New1', text: 'SURGE' }]);
check('SURGE at 59 does not claim: pumps +6 to 65, no lane',
  r.after.charge === 65 && r.after.surgeClaims === 0 && !runner(r.after, 'New1'),
  `charge=${r.after.charge}`);
await reset();
await emit(pumps(10, 'Q')); // exactly 60
s = await state();
check('ten pumps raise roar to exactly 60, pumpers take no lane, earn no XP',
  s.charge === 60 && humans(s) === 0 && s.queue.length === 0 && !s.fanXP.Q0,
  `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Vic', text: 'SURGE' }]);
check('SURGE claim at exactly 60: Vic takes a lane at 6m, boost banked, roar spent, 10 XP',
  r.after.surgeClaims === 1 && r.after.charge === 0 &&
  !!runner(r.after, 'Vic') && runner(r.after, 'Vic').dist === 6 &&
  runner(r.after, 'Vic').pendingBoosts === 1 && r.after.fanXP.Vic.xp === 10,
  `vic=${JSON.stringify(runner(r.after, 'Vic'))}`);
await reset();
r = await emitAround(to99('R')); // 54+42+3=99, sync so gift queue cannot interleave
s = r.after;
check('roar at 99 (claim-window edge), no stampede yet, gifts still queued',
  s.charge === 99 && s.overflows === 0 && s.giftQueueLength === 3,
  `charge=${s.charge} giftQ=${s.giftQueueLength}`);
r = await emitAround([{ type: 'comment', name: 'Wyn', text: 'SURGE' }]);
check('SURGE claim at 99: roar spent, no stampede, Wyn lanes at 6m, 10 XP',
  r.after.surgeClaims === 1 && r.after.overflows === 0 && r.after.charge === 0 &&
  !!runner(r.after, 'Wyn') && runner(r.after, 'Wyn').dist === 6 && r.after.fanXP.Wyn.xp === 10,
  `wyn=${JSON.stringify(runner(r.after, 'Wyn'))}`);
await reset();
await emit([{ type: 'follow', name: 'Ava' }]); // lane at 5m, roar 5
r = await emitAround([...pumps(9, 'S'),           // 5+54=59
  { type: 'gift', name: 'SBig1', coins: 999 },    // +14=73
  { type: 'gift', name: 'SBig2', coins: 999 },    // +14=87
  { type: 'gift', name: 'SSmall', coins: 10 },    // +6=93
  { type: 'comment', name: 'SChat1', text: 'one more push' }, // +3=96 (joins)
  { type: 'comment', name: 'SChat2', text: 'nearly there' },  // +3=99 (joins)
  { type: 'share', name: 'SShare' }]);            // +5 crosses 100
check('roar hitting 100 unspent: STAMPEDE, leader Ava 5m->0 floored, finishers/wins safe',
  r.after.overflows === 1 && r.after.charge === 0 && r.before.leader === 'Ava' &&
  runner(r.after, 'Ava').dist === 0 &&
  r.after.finishers.length === 0 && Object.keys(r.after.wins).length === 0 &&
  r.after.surgeClaims === 0,
  `ava ${runner(r.before, 'Ava').dist}->${runner(r.after, 'Ava').dist} overflows=${r.after.overflows}`);

// ---- 5) BANANA PEEL hazard: chant, sweep, cooldown, expiry ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'run!' },
  { type: 'comment', name: 'Ben', text: 'PEEL' },
  { type: 'comment', name: 'Cleo', text: 'PEEL' },
  { type: 'comment', name: 'Cleo', text: 'PEEL' }]); // duplicate ignored
s = await state();
check('PEEL x2 distinct (duplicate ignored): chant 2/3, no hazard, chanters no lane/XP',
  s.chantVotes === 2 && s.hazards === 0 && s.hazardActive === false &&
  humans(s) === 1 && !runner(s, 'Ben') && !s.fanXP.Ben,
  `chant=${s.chantVotes} humans=${humans(s)}`);
await emit([{ type: 'comment', name: 'Dave', text: 'PEEL' }]); // 3rd starts it
s = await state();
check('3rd PEEL starts the hazard: peels down, SWEEP open 0/3, chant reset',
  s.hazards === 1 && s.hazardActive === true && s.sweep === 0 && s.chantVotes === 0,
  `hazards=${s.hazards} sweep=${s.sweep}`);
await emit([{ type: 'comment', name: 'Eve', text: 'PEEL' }]);
s = await state();
check('PEEL during the hazard is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'Ava', text: 'SWEEP' },
  { type: 'comment', name: 'Ben', text: 'SWEEP' },
  { type: 'comment', name: 'Ben', text: 'SWEEP' }]); // duplicate ignored
s = await state();
check('SWEEP x2 distinct (duplicate ignored): peels still down at 2/3, no lane from SWEEP',
  s.hazardActive === true && s.sweep === 2 && humans(s) === 1 && s.fanXP.Ava.xp === 6,
  `sweep=${s.sweep} avaXP=${s.fanXP.Ava.xp}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'SWEEP' }]); // 3rd clears
s = await state();
check('3rd SWEEP clears the track: +10 roar (3 chat +10), hazard spent, sweepers +5 XP',
  s.sweepWins === 1 && s.hazardActive === false && s.sweep === null &&
  s.charge === 13 && s.fanXP.Cleo.xp === 5,
  `charge=${s.charge}`);
await emit([{ type: 'comment', name: 'Dave', text: 'PEEL' },
  { type: 'comment', name: 'Eve', text: 'PEEL' },
  { type: 'comment', name: 'Fay', text: 'PEEL' }]); // inside 20s cooldown
s = await state();
check('PEEL chant inside cooldown is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await reset();
r = await emitAround([...pumps(4, 'U'),
  { type: 'comment', name: 'UChat', text: 'peels incoming' },
  { type: 'comment', name: 'Xena', text: 'PEEL' },
  { type: 'comment', name: 'Yuri', text: 'PEEL' },
  { type: 'comment', name: 'Zoe', text: 'PEEL' }]); // roar 24+3=27, fresh names
s = r.after;
check('expiry setup: roar 27, peels incoming',
  s.charge === 27 && s.hazardActive === true && s.sweep === 0,
  `charge=${s.charge}`);
const hazardChip = await page.evaluate(() => document.getElementById('d-context').textContent);
check('hazard strip chip shows SWEEP 0/3 for the screenshot', /SWEEP 0\/3/.test(hazardChip), hazardChip);
await page.screenshot({ path: path.join(OUT, '102-busy.png') });
s = await pollUntil(st => st.hazardWins === 1, 48, 250); // 8s counter window
check('peel expiry: slip costs roar 27->12, hazard spent, wins safe',
  s.hazardWins === 1 && s.sweepWins === 0 && s.hazardActive === false &&
  s.charge === 12 && Object.keys(s.wins).length === 0,
  `charge=${s.charge} hazardWins=${s.hazardWins} phase=${s.phase}`);

// ---- 6) GOLDEN BATON every 5 gifts + shield vs stampede ----
await reset();
r = await emitAround([0, 1, 2, 3, 4].map(i => ({ type: 'gift', name: 'G' + i, coins: 10 })));
s = r.after;
check('5 small gifts: roar 30, GOLDEN BATON pending, boosts queued not dropped',
  s.charge === 30 && s.goldenPending === 1 && s.giftsSeen === 5 && s.giftQueueLength === 5,
  `charge=${s.charge} pending=${s.goldenPending} giftQ=${s.giftQueueLength}`);
r = await emitAround([{ type: 'comment', name: 'Vic', text: 'BATON' }]);
s = r.after;
check('BATON claims golden baton: shield up, Vic lanes at 4m, boost banked, 15 XP',
  s.batonClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  !!runner(s, 'Vic') && runner(s, 'Vic').dist === 4 &&
  runner(s, 'Vic').pendingBoosts === 1 && s.fanXP.Vic.xp === 15,
  `shield=${s.shield} vic=${JSON.stringify(runner(s, 'Vic'))}`);
await emit([{ type: 'comment', name: 'Wyn', text: 'BATON' }]); // nothing pending
s = await state();
check('BATON with none pending is a no-op', s.batonClaims === 1 && !s.fanXP.Wyn && !runner(s, 'Wyn'),
  `claims=${s.batonClaims}`);
r = await emitAround([...pumps(4, 'V'),
  { type: 'gift', name: 'VBig1', coins: 999 }, { type: 'gift', name: 'VBig2', coins: 999 },
  { type: 'gift', name: 'VBig3', coins: 999 },
  { type: 'comment', name: 'VChat', text: 'shield the pack' }]); // 30+24+42+3=99
check('shield setup: roar 99, shield up', r.after.charge === 99 && r.after.shield === true,
  `charge=${r.after.charge}`);
r = await emitAround([{ type: 'comment', name: 'Xiu', text: 'shield stampede!' }]); // chat +3 stampedes into shield
check('stampede: golden shield absorbs it (shield spent, leader dist untouched)',
  r.after.overflows === 1 && r.after.shield === false && r.after.shieldedPenalties === 1 &&
  r.after.charge === 0 && runner(r.after, 'Vic').dist === runner(r.before, 'Vic').dist,
  `vic ${runner(r.before, 'Vic').dist}->${runner(r.after, 'Vic').dist}`);

// ---- 7) DRAFT comeback: trailing human, target, re-arm per race ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'run!' },
  { type: 'comment', name: 'Leo', text: 'lets go' }]);
s = await pollUntil(st => st.phase === 'race', 40, 250);
const raceBefore = s.raceNumber;
await emit([{ type: 'gift', name: 'Leo', coins: 999 }]); // rocket: Leo pulls away
s = await pollUntil(st => st.comeback !== null && st.comebackTarget === 'Ava', 60, 150);
check('Ava trailing 10m+ with leader 35m+ out: DRAFT comeback opens on Ava',
  s.comeback === 0 && s.comebackTarget === 'Ava' && s.comebackUsed === false,
  `comeback=${s.comeback} target=${s.comebackTarget} phase=${s.phase} order=${JSON.stringify(s.order.slice(0, 2))}`);
await emit([{ type: 'comment', name: 'Ava', text: 'DRAFT' },
  { type: 'comment', name: 'Ava', text: 'DRAFT' }, // duplicate ignored
  { type: 'comment', name: 'Ben', text: 'DRAFT' }]);
s = await state();
check('DRAFT x2 distinct (duplicate ignored): comeback still open at 2/3, voters +10 XP',
  s.comeback === 2 && s.comebackWins === 0 && s.fanXP.Ava.xp >= 10,
  `comeback=${s.comeback} avaXP=${s.fanXP.Ava && s.fanXP.Ava.xp}`);
r = await emitAround([{ type: 'comment', name: 'Cleo', text: 'DRAFT' }]); // 3rd drafts
s = r.after;
check('3rd DRAFT pulls Ava +12m (capped 95), spent for this race, Cleo takes no lane',
  s.comebackWins === 1 && s.comeback === null && s.comebackUsed === true &&
  Math.abs(runner(s, 'Ava').dist - Math.min(95, runner(r.before, 'Ava').dist + 12)) <= 0.11 &&
  s.fanXP.Cleo.xp === 10 && !runner(s, 'Cleo'),
  `ava ${runner(r.before, 'Ava').dist}->${runner(s, 'Ava').dist}`);
s = await pollUntil(st => st.raceNumber > raceBefore && st.comebackUsed === false &&
  st.phase === 'join', 160, 250);
check('next race: DRAFT re-armed (comebackUsed false in join window)',
  s.raceNumber > raceBefore && s.comebackUsed === false && s.phase === 'join',
  `race=${s.raceNumber} phase=${s.phase} comebackUsed=${s.comebackUsed}`);
await emit([{ type: 'comment', name: 'Ava', text: 'run again' },
  { type: 'comment', name: 'Leo', text: 'again!' }]);
s = await pollUntil(st => st.phase === 'race', 40, 250);
await emit([{ type: 'gift', name: 'Leo', coins: 999 }]);
s = await pollUntil(st => st.comeback !== null && st.comebackTarget === 'Ava', 60, 150);
check('re-armed DRAFT reopens on trailing Ava again',
  s.comeback === 0 && s.comebackTarget === 'Ava',
  `comeback=${s.comeback} target=${s.comebackTarget} phase=${s.phase}`);

// ---- 8) XP ranks persist across reload; reset clears ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'SPIKES' }, // +2 XP
  { type: 'share', name: 'Ava' },                              // +3 XP
  { type: 'follow', name: 'Ava' }]);                           // +5 XP = 10 -> Lane Caller
s = await state();
check('Ava earns 10 XP and ranks up to Lane Caller', s.fanXP.Ava.xp === 10 && s.fanXP.Ava.rank === 1 &&
  s.topFan.name === 'Ava' && s.topFan.rank === 'Lane Caller',
  `xp=${s.fanXP.Ava.xp} rank=${s.topFan.rank}`);
await page.reload({ waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ava 10 XP Lane Caller on top), roar fresh',
  s.fanXP.Ava && s.fanXP.Ava.xp === 10 && s.topFan.name === 'Ava' &&
  s.topFan.rank === 'Lane Caller' && s.charge === 0,
  `top=${JSON.stringify(s.topFan)} charge=${s.charge}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('102-crowd-race-crew'));
check('reset clears crew XP + localStorage', s.topFan === null && stored === null,
  `stored=${stored}`);

// ---- 9) flood ----
await reset();
const flood = [];
for (let i = 0; i < 40; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: 'go go go ' + i });
for (let i = 0; i < 10; i++) flood.push({ type: 'comment', name: 'CrewA' + i, text: 'lane please ' + i });
flood.push({ type: 'comment', name: 'Fan0', text: 'SPIKES' },
  { type: 'comment', name: 'Fan1', text: 'SLIPSTREAM' },
  { type: 'comment', name: 'Fan2', text: 'PEEL' },
  { type: 'comment', name: 'Fan3', text: 'PEEL' },
  { type: 'gift', name: 'Fan0', coins: 10 },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'like', name: 'Fan0', count: 100 },
  { type: 'share', name: 'Fan0' },
  { type: 'follow', name: 'Fan2' });
r = await emitAround(flood);
s = r.after;
check('flood survived, depth state sane (roar <100, grid 20 humans, queue held, vote 1-1, chant 2/3)',
  s.charge >= 0 && s.charge < 100 && humans(s) === 20 && s.queue.length >= 20 &&
  s.spikesVotes === 1 && s.slipVotes === 1 && s.chantVotes === 2 && s.mode === null &&
  s.totalGifts === 2 && s.totalLikes === 100,
  `charge=${s.charge} humans=${humans(s)} queue=${s.queue.length} vote=${s.spikesVotes}-${s.slipVotes} chant=${s.chantVotes} gifts=${s.totalGifts} likes=${s.totalLikes} mode=${s.mode}`);
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '102-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-102: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
