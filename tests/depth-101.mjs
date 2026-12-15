// Depth proof for 101-grand-prix: node tests/depth-101.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (ERS battery claim 60-99 = claim a car +90 surge, 100
// thermal runaway leader -120 floored at lap start, wins/sponsors safe;
// SOFT/HARD first-to-3 tyre vote with real pace/boost/fuel deltas; RAIN
// chant x3 vs INTERS x3 + expiry bite; TOW x3 trailing-human comeback
// re-armed per race; GOLDEN WHEEL every 5 gifts +shield; Pit Crew XP ranks
// persisted in localStorage), normal comment-claim/gift-queue/like-bank/
// share/follow/join flow unchanged (depth words intercepted before the
// any-comment-claims-a-car path and never claim themselves; only a
// successful ERS/WHEEL benefit claims a car), 0 pageerrors, screenshots
// tests/screenshots/depth/101-*.png. Exact accounting uses sync before/after
// snapshots so the moving race cannot interleave.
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
const URL1 = `http://127.0.0.1:${port}/games/101-grand-prix/?sim=1`;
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
const pumps = (n, pfx) => Array.from({ length: n }, (_, i) => ({ type: 'comment', name: pfx + i, text: 'ERS' }));
const humans = s => s.order.filter(c => !c.isBot).map(c => c.name);
const car = (s, n) => s.order.find(c => c.name === n);
// charge to exactly 99 without an ERS claim (it would claim at >=60):
// 9 pumps 54 + 3 large gifts 42 + chat 3
const to99 = pfx => [...pumps(9, pfx),
  { type: 'gift', name: pfx + 'Big1', coins: 999 }, { type: 'gift', name: pfx + 'Big2', coins: 999 },
  { type: 'gift', name: pfx + 'Big3', coins: 999 },
  { type: 'comment', name: pfx + 'Chat', text: 'almost there ' + pfx }];

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: grid, ERS 0, no votes/tyres/rain/comeback/wheel/shield/XP, periodic rain armed',
  s.phase === 'grid' && s.charge === 0 && s.ersClaims === 0 &&
  s.softVotes === 0 && s.hardVotes === 0 && s.mode === null && s.goldenPending === 0 &&
  s.comeback === null && s.shield === false && s.chantVotes === 0 && s.topFan === null &&
  s.hazards === 0 && s.hazardInMs > 0 && s.hazardInMs <= 50000 &&
  s.depthDelta.speedMult === 1 && s.depthDelta.boostMult === 1 && s.depthDelta.fuelMult === 1,
  `charge=${s.charge} mode=${s.mode} hazardInMs=${s.hazardInMs}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#gp-header'),
    scene: r('#gp-scene'), cta: document.getElementById('gp-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE 48px row, below header, above scene, scene 1531px (unchanged)',
  rects.strip.height === 48 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1530 && rects.scene.height <= 1532,
  JSON.stringify(rects));
check('CTA teaches ERS/INTERS/WHEEL', /ERS/.test(rects.cta) && /INTERS/.test(rects.cta) && /WHEEL/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '101-idle.png') });

// ---- 2) inactive depth words claim nobody; normal flow exact ----
await reset();
let r = await emitAround([
  { type: 'comment', name: 'Cleo', text: 'INTERS' },
  { type: 'comment', name: 'Dan', text: 'TOW' },
  { type: 'comment', name: 'Eve', text: 'WHEEL' },
]);
s = r.after;
check('INTERS/TOW/WHEEL with nothing active: no car claimed, no charge/XP/shield',
  humans(s).length === 0 && s.queue.length === 0 && s.charge === 0 &&
  s.intersWins === 0 && s.comebackWins === 0 && s.wheelClaims === 0 &&
  !s.fanXP.Cleo && !s.fanXP.Dan && !s.fanXP.Eve,
  `humans=${JSON.stringify(humans(s))} charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Hank', text: 'ers please' }]); // not exact-match
s = r.after;
check('"ers please" is not a command: plain chat ERS +3, 1 XP, claims a car as usual',
  s.charge === 3 && s.ersClaims === 0 && humans(s).includes('Hank') && s.fanXP.Hank.xp === 1,
  `charge=${s.charge} humans=${JSON.stringify(humans(s))}`);
await reset();
r = await emitAround([
  { type: 'comment', name: 'Ava', text: 'lets go' },   // claims, chat +3
  { type: 'comment', name: 'Liam', text: 'mine' },     // claims, chat +3
  { type: 'gift', name: 'Cleo', coins: 10 },           // DRS queued, ERS +6
  { type: 'share', name: 'Maya' },                     // claims + slipstream, ERS +5
  { type: 'follow', name: 'Fay' },                     // claims + pit crew, ERS +5
  { type: 'join', name: 'Gil' },                       // prompt only
  { type: 'comment', name: 'Hal', text: 'stay close everyone' }, // claims, chat +3
]);
s = r.after;
check('claim/gift/share/follow/join unchanged: ERS 25 exact, 5 humans, gift queued, Gil car-less',
  s.phase === 'grid' && JSON.stringify(humans(s).sort()) ===
    JSON.stringify(['Ava', 'Fay', 'Hal', 'Liam', 'Maya']) &&
  !humans(s).includes('Gil') && !humans(s).includes('Cleo') &&
  car(s, 'Fay').pitCrew === true && car(s, 'Maya').pendingBoosts === 1 &&
  s.charge === 25 && s.giftsSeen === 1 && s.totalGifts === 1 && s.giftQueueLength === 1 &&
  s.fanXP.Cleo.xp === 5 && s.fanXP.Maya.xp === 3 && s.fanXP.Fay.xp === 5 && s.fanXP.Hal.xp === 1,
  `charge=${s.charge} humans=${JSON.stringify(humans(s))} giftQ=${s.giftQueueLength}`);

// ---- 3) SOFT/HARD tyre vote: switchable, first to 3, deltas real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'SOFT' },
  { type: 'comment', name: 'Ben', text: 'hard' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'SOFT' }]);
s = await state();
check('SOFT leading 2-1 but under 3: no tyres, voters +2 XP, no claim/charge',
  s.mode === null && s.softVotes === 2 && s.hardVotes === 1 && s.fanXP.Ava.xp === 2 &&
  s.charge === 0 && humans(s).length === 0 && s.depthDelta.speedMult === 1,
  `mode=${s.mode} votes=${s.softVotes}-${s.hardVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'HARD' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'HARD' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no tyres, no double XP',
  s.mode === null && s.softVotes === 1 && s.hardVotes === 2 && s.fanXP.Cleo.xp === 2,
  `votes=${s.softVotes}-${s.hardVotes}`);
await emit([{ type: 'comment', name: 'Dave', text: 'HARD' },
  { type: 'comment', name: 'Eve', text: 'HARD' }]); // HARD reaches 3, Eve opens next ballot
s = await state();
check('first to 3: HARD tyres ~45s, ballot resets (Eve opens the next), pace x0.96/boost x1.25/fuel x0.70, no claims',
  s.mode === 'hard' && s.modeRemainingMs > 40000 && s.softVotes === 0 && s.hardVotes === 1 &&
  s.depthDelta.speedMult === 0.96 && s.depthDelta.boostMult === 1.25 &&
  s.depthDelta.fuelMult === 0.7 && humans(s).length === 0,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)} humans=${JSON.stringify(humans(s))} remain=${s.modeRemainingMs}`);
await emit([{ type: 'like', name: 'Ava', count: 50 }]); // +5 ERS, like boost banked
s = await state();
check('50 likes: ERS +5 (likes charge the battery), liker queued with banked boost, no car yet',
  s.totalLikes === 50 && s.charge === 5 && !humans(s).includes('Ava') && s.queue.includes('Ava'),
  `likes=${s.totalLikes} charge=${s.charge} queue=${JSON.stringify(s.queue)}`);
await emit([{ type: 'comment', name: 'Fay', text: 'SOFT' },
  { type: 'comment', name: 'Gil', text: 'SOFT' },
  { type: 'comment', name: 'Hal', text: 'SOFT' }]); // fresh vote replaces HARD
s = await state();
check('fresh vote first to 3: SOFT tyres replace HARD, pace x1.10/boost x0.90/fuel x1.30',
  s.mode === 'soft' && s.modeRemainingMs > 40000 &&
  s.depthDelta.speedMult === 1.1 && s.depthDelta.boostMult === 0.9 &&
  s.depthDelta.fuelMult === 1.3,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)}`);

// ---- 4) ERS boundaries 59 / 60 / 99 / 100 ----
await reset();
await emit([...pumps(9, 'P'), { type: 'comment', name: 'Chat1', text: 'keep charging' }]); // 54+3=57
await emit([{ type: 'like', name: 'Liam', count: 20 }]); // +2 ERS
s = await state();
check('boundary setup: ERS exactly 59 (9 pumps + chat + 20 likes), no claim yet',
  s.charge === 59 && s.ersClaims === 0, `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'New1', text: 'ERS' }]);
check('ERS at 59 does not claim: pumps +6 to 65, New1 claims no car',
  r.after.charge === 65 && r.after.ersClaims === 0 && !humans(r.after).includes('New1'),
  `charge=${r.after.charge}`);
await reset();
await emit(pumps(10, 'Q')); // exactly 60
s = await state();
check('ten pumps raise ERS to exactly 60, pumpers claim nobody, earn no XP',
  s.charge === 60 && humans(s).length === 0 && !s.fanXP.Q0, `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Vic', text: 'ERS' }]);
const vicExpected = Math.min(2999,
  Math.min(...r.before.order.filter(c => c.isBot).map(c => c.dist)) + 90);
check('ERS claim at exactly 60: Vic claims the backmarker car and surges +90, battery spent, 10 XP',
  r.after.ersClaims === 1 && r.after.charge === 0 && humans(r.after).includes('Vic') &&
  car(r.after, 'Vic').dist === vicExpected && r.after.fanXP.Vic.xp === 10,
  `vic=${JSON.stringify(car(r.after, 'Vic'))}`);
await reset();
r = await emitAround(to99('R')); // 54+42+3=99, sync so gift queue cannot interleave
s = r.after;
check('ERS at 99 (claim-window edge), no runaway yet, gifts still queued',
  s.charge === 99 && s.overflows === 0 && s.giftQueueLength === 3, `charge=${s.charge} giftQ=${s.giftQueueLength}`);
r = await emitAround([{ type: 'comment', name: 'Wyn', text: 'ERS' }]);
const wynExpected = Math.min(2999,
  Math.min(...r.before.order.filter(c => c.isBot).map(c => c.dist)) + 90);
check('ERS claim at 99: battery spent, no runaway, Wyn claims a car and surges +90, 10 XP',
  r.after.ersClaims === 1 && r.after.overflows === 0 && r.after.charge === 0 &&
  humans(r.after).includes('Wyn') && car(r.after, 'Wyn').dist === wynExpected && r.after.fanXP.Wyn.xp === 10,
  `wyn=${JSON.stringify(car(r.after, 'Wyn'))}`);
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'lets go' }]); // claims, ERS 3
s = await pollUntil(st => st.phase === 'race' && st.order[0].dist >= 450, 80, 200);
check('runaway-floor setup: racing, leader past 450, ERS 3, Ava on track',
  s.phase === 'race' && s.order[0].dist >= 450 && s.charge === 3 && humans(s).includes('Ava'),
  `leader=${s.leader} dist=${s.order[0].dist} charge=${s.charge}`);
r = await emitAround([...pumps(9, 'S'),
  { type: 'gift', name: 'SBig1', coins: 999 }, { type: 'gift', name: 'SBig2', coins: 999 },
  { type: 'gift', name: 'SBig3', coins: 999 },
  { type: 'comment', name: 'Xiu', text: 'one more push' }]); // 3+54+42=99, +3 crosses 100 (pumps stop under 60: past it ERS claims)
const leadBefore = r.before.order[0];
const leadAfter = car(r.after, leadBefore.name);
const lapFloor = Math.floor(Math.max(0, leadBefore.dist) / 1000) * 1000;
check('ERS hitting 100 unspent: THERMAL RUNAWAY, leader -120 floored at lap start, wins/sponsors safe',
  r.after.overflows === 1 && r.after.charge === 0 &&
  leadAfter.dist === Math.max(lapFloor, leadBefore.dist - 120) &&
  JSON.stringify(r.after.wins) === JSON.stringify(r.before.wins) &&
  humans(r.after).includes('Ava') && r.after.ersClaims === 0,
  `leader ${leadBefore.name} ${leadBefore.dist}->${leadAfter.dist} floor=${lapFloor}`);

// ---- 5) RAIN hazard: chant, inters, cooldown, expiry ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'lets go' },
  { type: 'comment', name: 'Ben', text: 'RAIN' },
  { type: 'comment', name: 'Cleo', text: 'RAIN' },
  { type: 'comment', name: 'Cleo', text: 'RAIN' }]); // duplicate ignored
s = await state();
check('RAIN x2 distinct (duplicate ignored): chant 2/3, no hazard, chanters claim nothing/no XP',
  s.chantVotes === 2 && s.hazards === 0 && s.hazardActive === false &&
  humans(s).length === 1 && !s.fanXP.Ben,
  `chant=${s.chantVotes} humans=${JSON.stringify(humans(s))}`);
await emit([{ type: 'comment', name: 'Dave', text: 'RAIN' }]); // 3rd starts it
s = await state();
check('3rd RAIN starts the hazard: rain on, INTERS open 0/3, chant reset',
  s.hazards === 1 && s.hazardActive === true && s.inters === 0 && s.chantVotes === 0,
  `hazards=${s.hazards} inters=${s.inters}`);
await emit([{ type: 'comment', name: 'Eve', text: 'RAIN' }]);
s = await state();
check('RAIN during the hazard is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'Ava', text: 'INTERS' },
  { type: 'comment', name: 'Ben', text: 'INTERS' },
  { type: 'comment', name: 'Ben', text: 'INTERS' }]); // duplicate ignored
s = await state();
check('INTERS x2 distinct (duplicate ignored): rain still on at 2/3, no claim from INTERS',
  s.hazardActive === true && s.inters === 2 && humans(s).length === 1 && s.fanXP.Ava.xp === 6,
  `inters=${s.inters} avaXP=${s.fanXP.Ava.xp}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'INTERS' }]); // 3rd clears
s = await state();
check('3rd INTERS fits the wet tyres: +10 ERS, hazard spent, inters crew +5 XP',
  s.intersWins === 1 && s.hazardActive === false && s.inters === null &&
  s.charge === 13 && s.fanXP.Cleo.xp === 5,
  `charge=${s.charge}`);
await emit([{ type: 'comment', name: 'Dave', text: 'RAIN' },
  { type: 'comment', name: 'Eve', text: 'RAIN' },
  { type: 'comment', name: 'Fay', text: 'RAIN' }]); // inside 20s cooldown
s = await state();
check('RAIN chant inside cooldown is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'lets go' },
  { type: 'comment', name: 'Liam', text: 'mine' },
  { type: 'comment', name: 'Maya', text: 'vroom' }]); // chat 9
await emit(pumps(3, 'U')); // ERS 27
await emit([{ type: 'comment', name: 'Xena', text: 'RAIN' },
  { type: 'comment', name: 'Yuri', text: 'RAIN' },
  { type: 'comment', name: 'Zoe', text: 'RAIN' }]); // fresh names: engine dedupes repeats
s = await state();
check('expiry setup: ERS 27, 3 humans, rain incoming',
  s.charge === 27 && humans(s).length === 3 && s.hazardActive === true && s.inters === 0,
  `charge=${s.charge} humans=${JSON.stringify(humans(s))}`);
const hazardChip = await page.evaluate(() => document.getElementById('d-context').textContent);
check('hazard strip chip shows INTERS 0/3 for the screenshot', /INTERS 0\/3/.test(hazardChip), hazardChip);
await page.screenshot({ path: path.join(OUT, '101-busy.png') });
s = await pollUntil(st => st.hazardWins === 1, 48, 250); // 8s counter window
check('rain expiry: bite costs ERS 27->12, hazard spent, humans still racing',
  s.hazardWins === 1 && s.intersWins === 0 && s.hazardActive === false &&
  s.charge === 12 && humans(s).length === 3,
  `charge=${s.charge} hazardWins=${s.hazardWins} phase=${s.phase}`);

// ---- 6) GOLDEN WHEEL every 5 gifts + shield vs runaway ----
await reset();
r = await emitAround([0, 1, 2, 3, 4].map(i => ({ type: 'gift', name: 'G' + i, coins: 10 })));
s = r.after;
check('5 small gifts: ERS 30, GOLDEN WHEEL pending, gifts queued not dropped',
  s.charge === 30 && s.goldenPending === 1 && s.giftsSeen === 5 && s.giftQueueLength === 5,
  `charge=${s.charge} pending=${s.goldenPending} giftQ=${s.giftQueueLength}`);
r = await emitAround([{ type: 'comment', name: 'Vic', text: 'WHEEL' }]);
s = r.after;
const wheelExpected = Math.min(2999,
  Math.min(...r.before.order.filter(c => c.isBot).map(c => c.dist)) + 40);
check('WHEEL claims golden wheel: shield up, Vic claims a car and surges +40, 15 XP',
  s.wheelClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  humans(s).includes('Vic') && car(s, 'Vic').dist === wheelExpected && s.fanXP.Vic.xp === 15,
  `shield=${s.shield} vic=${JSON.stringify(car(s, 'Vic'))}`);
await emit([{ type: 'comment', name: 'Wyn', text: 'WHEEL' }]); // nothing pending
s = await state();
check('WHEEL with none pending is a no-op', s.wheelClaims === 1 && !s.fanXP.Wyn && !humans(s).includes('Wyn'),
  `claims=${s.wheelClaims}`);
r = await emitAround([...pumps(4, 'V'),
  { type: 'gift', name: 'VBig1', coins: 999 }, { type: 'gift', name: 'VBig2', coins: 999 },
  { type: 'gift', name: 'VBig3', coins: 999 },
  { type: 'comment', name: 'VChat', text: 'shield the battery' }]); // 30+24+42+3=99
check('shield setup: ERS 99, shield up', r.after.charge === 99 && r.after.shield === true,
  `charge=${r.after.charge}`);
r = await emitAround([{ type: 'comment', name: 'Xiu', text: 'shield runaway!' }]); // chat +3 runs away into shield
check('runaway: golden shield absorbs it (shield spent, leader distance untouched)',
  r.after.overflows === 1 && r.after.shield === false && r.after.shieldedPenalties === 1 &&
  r.after.charge === 0 &&
  car(r.after, r.before.order[0].name).dist === r.before.order[0].dist,
  `leader ${r.before.order[0].name} ${r.before.order[0].dist}->${car(r.after, r.before.order[0].name).dist}`);

// ---- 7) TOW comeback: trailing human, target, re-arm per race ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'lets go' }]); // last grid slot
s = await pollUntil(st => st.comeback !== null, 40, 250);
check('trailing human past leader-500: TOW comeback opens for Ava',
  s.comeback === 0 && s.comebackTarget === 'Ava' && s.comebackUsed === false && s.phase === 'race',
  `comeback=${s.comeback} target=${s.comebackTarget} phase=${s.phase} leaderDist=${s.order[0].dist}`);
const raceBefore = s.raceNumber;
await emit([{ type: 'comment', name: 'Ava', text: 'TOW' },
  { type: 'comment', name: 'Ava', text: 'TOW' }, // duplicate ignored
  { type: 'comment', name: 'Ben', text: 'TOW' }]);
s = await state();
check('TOW x2 distinct (duplicate ignored): comeback still open at 2/3, voters +10 XP',
  s.comeback === 2 && s.comebackWins === 0 && s.fanXP.Ben.xp === 10 && s.fanXP.Ava.xp === 11,
  `comeback=${s.comeback} avaXP=${s.fanXP.Ava && s.fanXP.Ava.xp}`);
r = await emitAround([{ type: 'comment', name: 'Cleo', text: 'TOW' }]); // 3rd tows
s = r.after;
const avaBefore = car(r.before, 'Ava') ? car(r.before, 'Ava').dist : -9999;
const towExpected = Math.max(avaBefore,
  Math.min(2999, r.before.order[0].dist - 25, avaBefore + 180));
check('3rd TOW tows Ava +180 (capped leader-25), spent for this race, Cleo claims nothing',
  s.comebackWins === 1 && s.comeback === null && s.comebackUsed === true &&
  car(s, 'Ava').dist === towExpected && s.fanXP.Cleo.xp === 10 && !humans(s).includes('Cleo'),
  `ava ${avaBefore}->${car(s, 'Ava').dist} expected=${towExpected}`);
s = await pollUntil(st => st.raceNumber > raceBefore && st.comebackUsed === false &&
  (st.phase === 'grid' || st.phase === 'race'), 240, 250);
check('next race: TOW re-armed (comebackUsed false)',
  s.raceNumber > raceBefore && s.comebackUsed === false,
  `race=${s.raceNumber} phase=${s.phase} comebackUsed=${s.comebackUsed}`);
await emit([{ type: 'comment', name: 'Dana', text: 'back again' }]);
s = await pollUntil(st => st.comeback !== null && st.comebackTarget === 'Dana', 80, 250);
check('re-armed TOW reopens for the next trailing human',
  s.comeback === 0 && s.comebackTarget === 'Dana',
  `comeback=${s.comeback} target=${s.comebackTarget} phase=${s.phase}`);

// ---- 8) XP ranks persist across reload; reset clears ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'SOFT' },  // +2 XP
  { type: 'share', name: 'Ava' },                              // +3 XP
  { type: 'follow', name: 'Ava' }]);                           // +5 XP = 10 -> Tyre Gunner
s = await state();
check('Ava earns 10 XP and ranks up to Tyre Gunner', s.fanXP.Ava.xp === 10 && s.fanXP.Ava.rank === 1 &&
  s.topFan.name === 'Ava' && s.topFan.rank === 'Tyre Gunner',
  `xp=${s.fanXP.Ava.xp} rank=${s.topFan.rank}`);
await page.reload({ waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ava 10 XP Tyre Gunner on top), ERS fresh',
  s.fanXP.Ava && s.fanXP.Ava.xp === 10 && s.topFan.name === 'Ava' &&
  s.topFan.rank === 'Tyre Gunner' && s.charge === 0,
  `top=${JSON.stringify(s.topFan)} charge=${s.charge}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('101-grand-prix-crew'));
check('reset clears crew XP + localStorage', s.topFan === null && stored === null,
  `stored=${stored}`);

// ---- 9) flood ----
await reset();
const flood = [];
for (let i = 0; i < 40; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: 'charge the battery ' + i });
flood.push({ type: 'comment', name: 'Fan0', text: 'SOFT' },
  { type: 'comment', name: 'Fan1', text: 'HARD' },
  { type: 'comment', name: 'Fan2', text: 'RAIN' },
  { type: 'comment', name: 'Fan3', text: 'RAIN' },
  { type: 'gift', name: 'Fan0', coins: 10 },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'like', name: 'Fan0', count: 100 },
  { type: 'share', name: 'Fan0' },
  { type: 'follow', name: 'Fan2' });
await emit(flood);
s = await state();
// chat 40x+3 crosses 100 once (33 chats=99, 34th runaway, 6 left=18),
// then gifts +6/+10, likes +10, share/follow +5/+5 -> 54
check('flood survived, depth state sane (ERS 54 after 1 runaway, 8 humans, 32 queued, tyres 1-1, chant 2/3)',
  s.charge === 54 && s.overflows === 1 && humans(s).length === 8 &&
  s.queue.length === 32 && s.softVotes === 1 && s.hardVotes === 1 &&
  s.chantVotes === 2 && s.mode === null &&
  s.totalGifts === 2 && s.totalLikes === 100,
  `charge=${s.charge} overflows=${s.overflows} humans=${humans(s).length} queue=${s.queue.length} tyres=${s.softVotes}-${s.hardVotes} chant=${s.chantVotes} gifts=${s.totalGifts} likes=${s.totalLikes} mode=${s.mode}`);
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '101-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-101: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
