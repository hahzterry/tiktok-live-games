// Depth proof for 118-chicken-cross: node tests/depth-118.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (CLUCK charge claim 60-99 = queued +2-lane helper flight,
// eagle clock reset; 100 FEATHER FRENZY knockback 2 checkpoint-floored,
// queued paid flights/cars/gifts safe, never ends the run; DASH/CREEP
// first-to-3 pace vote affecting autopilot cadence/traffic/eagle; RUSH HOUR
// chant x3 vs HONK x3 + expiry bite; BOOST x3 comeback when sabotage gifts
// outnumber help gifts this run, once per run, re-armed next run; golden
// CORN every 5 gifts + shield; Crossing Crew XP ranks persisted in
// localStorage), go-cheer/gift/likes/follow/share/join unchanged (depth
// words exact-match intercepted BEFORE go-cheer parsing and none is 'go'
// or starts with 'go ', so a depth word never cheers), 0 pageerrors,
// screenshots tests/screenshots/depth/118-*.png.
// Exact accounting uses sync before/after snapshots so ticks cannot interleave.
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
const URL1 = `http://127.0.0.1:${port}/games/118-chicken-cross/?sim=1`;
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
async function pollUntil(fn, maxTicks = 80, tickMs = 250) {
  let s = await state();
  for (let i = 0; i < maxTicks && !fn(s); i++) { await page.waitForTimeout(tickMs); s = await state(); }
  return s;
}
async function pollHuman(fn, maxTicks = 160) {
  let s = await state(), n = 0;
  for (let i = 0; i < maxTicks && !fn(s); i++) {
    await page.waitForTimeout(1500);
    await emit([{ type: 'join', name: 'Ping' + (n++) }]);
    s = await state();
  }
  return s;
}
const emitAround = evs => page.evaluate((list) => {
  const before = window.__tiklive.state();
  for (const e of list) window.TikLive.emit({ ...e, viewer: { name: e.name, photoUrl: '' } });
  return { before, after: window.__tiklive.state() };
}, evs);
const pumps = (n, pfx) => Array.from({ length: n }, (_, i) => ({ type: 'comment', name: pfx + i, text: 'CLUCK' }));
// charge to exactly 99 without a CLUCK claim (it would claim at >=60):
// 9 pumps 54 + 3 large gifts 42 + plain chat 3
const to99 = pfx => [...pumps(9, pfx),
  { type: 'gift', name: pfx + 'Big1', coins: 999 }, { type: 'gift', name: pfx + 'Big2', coins: 999 },
  { type: 'gift', name: pfx + 'Big3', coins: 999 },
  { type: 'comment', name: pfx + 'Chat', text: 'almost there ' + pfx }];

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: run, charge 0, no votes/mode/rush/comeback/corn/shield/XP, periodic rush armed',
  s.phase === 'run' && s.charge === 0 && s.cluckClaims === 0 &&
  s.dashVotes === 0 && s.creepVotes === 0 && s.mode === null && s.goldenPending === 0 &&
  s.comeback === null && s.shield === false && s.chantVotes === 0 && s.topFan === null &&
  s.hazards === 0 && s.hazardInMs > 0 && s.hazardInMs <= 50000 &&
  s.depthDelta.autoHopMult === 1 && s.depthDelta.trafficMult === 1 && s.depthDelta.eagleMult === 1,
  `charge=${s.charge} mode=${s.mode} hazardInMs=${s.hazardInMs}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#cc-header'),
    scene: r('#cc-scene'), cta: document.getElementById('cc-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE 48px row, below header, above scene, scene 1453px (unchanged)',
  rects.strip.height === 48 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1452 && rects.scene.height <= 1454,
  JSON.stringify(rects));
check('CTA teaches CLUCK/DASH/CREEP', /CLUCK/.test(rects.cta) && /DASH/.test(rects.cta) && /CREEP/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '118-idle.png') });

// ---- 2) inactive depth words cheer nobody; core go/gift/likes unchanged ----
await reset();
let r = await emitAround([
  { type: 'comment', name: 'Cleo', text: 'HONK' },
  { type: 'comment', name: 'Dan', text: 'BOOST' },
  { type: 'comment', name: 'Eve', text: 'CORN' },
]);
s = r.after;
check('HONK/BOOST/CORN with nothing active: no cheer, no charge/XP/shield/flight',
  s.cheers === 0 && s.charge === 0 && s.honkWins === 0 && s.comebackWins === 0 &&
  s.cornClaims === 0 && s.flightQueue === 0 &&
  !s.fanXP.Cleo && !s.fanXP.Dan && !s.fanXP.Eve,
  `cheers=${s.cheers} charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Hank', text: 'cluck please' }]); // not exact-match
s = r.after;
check('"cluck please" is not a command: plain chat charge +3, 1 XP, no claim/cheer',
  s.charge === 3 && s.cluckClaims === 0 && s.cheers === 0 && s.fanXP.Hank.xp === 1,
  `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Ivy', text: 'go cluck' },
  { type: 'comment', name: 'Jay', text: 'go' }]);
s = r.after;
check('"go cluck" and "go" are core cheers: cheers 2, charge +6, no claim, 1 XP each',
  s.cheers === 2 && s.charge === 9 && s.cluckClaims === 0 &&
  s.fanXP.Ivy.xp === 1 && s.fanXP.Jay.xp === 1,
  `cheers=${s.cheers} charge=${s.charge}`);
await reset();
r = await emitAround([
  { type: 'gift', name: 'Ethan', coins: 10 },   // small = sabotage car, charge +6
  { type: 'gift', name: 'Luna', coins: 199 },   // medium = fly +2, charge +10
]);
s = r.after;
check('gifts unchanged sync: both queued paid, sab 1 / help 1 this run, charge 16, XP 5/8, no comeback',
  s.giftQueue === 2 && s.totalGifts === 2 && s.charge === 16 &&
  s.sabThisRun === 1 && s.helpThisRun === 1 && s.comeback === null &&
  s.fanXP.Ethan.xp === 5 && s.fanXP.Luna.xp === 8,
  `charge=${s.charge} sab=${s.sabThisRun} help=${s.helpThisRun}`);
s = await pollUntil(st => st.helpedCount >= 1 && st.sabotagedCount >= 1, 40, 250);
check('gifts applied: Luna helped, Ethan sabotaged, both on contributor strip',
  s.helpedCount >= 1 && s.sabotagedCount >= 1 &&
  s.contributors.includes('Luna') && s.contributors.includes('Ethan'),
  `helped=${s.helpedCount} sabotaged=${s.sabotagedCount} strip=${s.contributors}`);
await reset();
r = await emitAround([
  { type: 'follow', name: 'Eve' },                        // heart, +5 charge/XP
  { type: 'share', name: 'Fay' },                         // free hop queued, +5 charge, +3 XP
  { type: 'join', name: 'Gil' },                          // welcome only
  { type: 'comment', name: 'Hal', text: 'watch the cars everyone' }, // plain chat +3
]);
s = r.after;
check('follow/share/join unchanged: heart, hop queued, Gil no XP, charge 13',
  s.totalFollows === 1 && s.totalShares === 1 && s.totalJoins === 1 &&
  s.pendingHops === 1 && s.charge === 13 &&
  s.fanXP.Eve.xp === 5 && s.fanXP.Fay.xp === 3 && !s.fanXP.Gil && s.fanXP.Hal.xp === 1,
  `hops=${s.pendingHops} charge=${s.charge}`);
await emit([{ type: 'like', name: 'Ava', count: 100 }]); // like hop + charge +10 after batch
s = await pollUntil(st => st.charge === 23, 24, 250);
check('100 likes: like hop earned, charge +10 (likes raise charge)',
  s.totalLikes === 100 && s.charge === 23,
  `likes=${s.totalLikes} charge=${s.charge}`);

// ---- 3) DASH/CREEP pace vote: switchable, first to 3, deltas real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'DASH' },
  { type: 'comment', name: 'Ben', text: 'creep' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'DASH' }]);
s = await state();
check('DASH leading 2-1 but under 3: no pace, voters +2 XP, no cheer/charge',
  s.mode === null && s.dashVotes === 2 && s.creepVotes === 1 && s.fanXP.Ava.xp === 2 &&
  s.charge === 0 && s.cheers === 0 && s.depthDelta.autoHopMult === 1,
  `mode=${s.mode} votes=${s.dashVotes}-${s.creepVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'CREEP' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'CREEP' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no pace, no double XP',
  s.mode === null && s.dashVotes === 1 && s.creepVotes === 2 && s.fanXP.Cleo.xp === 2,
  `votes=${s.dashVotes}-${s.creepVotes}`);
await emit([{ type: 'comment', name: 'Dave', text: 'CREEP' }, // CREEP reaches 3
  { type: 'comment', name: 'Eve', text: 'CREEP' }]); // opens the next ballot
s = await state();
check('first to 3: CREEP pace ~45s, ballot resets (Eve opens next), hop x1.5/traffic x0.75/eagle x1.5',
  s.mode === 'creep' && s.modeRemainingMs > 40000 && s.dashVotes === 0 && s.creepVotes === 1 &&
  s.depthDelta.autoHopMult === 1.5 && s.depthDelta.trafficMult === 0.75 && s.depthDelta.eagleMult === 1.5,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)} remain=${s.modeRemainingMs}`);
await emit([{ type: 'comment', name: 'Gil', text: 'DASH' },
  { type: 'comment', name: 'Hal', text: 'DASH' },
  { type: 'comment', name: 'Ivy', text: 'DASH' }]); // fresh vote replaces CREEP
s = await state();
check('fresh vote first to 3: DASH pace replaces CREEP, hop x0.6/traffic x1.25/eagle x0.8',
  s.mode === 'dash' && s.modeRemainingMs > 40000 &&
  s.depthDelta.autoHopMult === 0.6 && s.depthDelta.trafficMult === 1.25 && s.depthDelta.eagleMult === 0.8,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)}`);

// ---- 4) cluck-charge boundaries 59 / 60 / 99 / 100 + checkpoint floor ----
await reset();
await emit([...pumps(9, 'P'), { type: 'comment', name: 'Chat1', text: 'keep hopping' }]); // 54+3=57
await emit([{ type: 'like', name: 'Liam', count: 20 }]); // +2 charge after batch
s = await pollUntil(st => st.charge === 59, 24, 250);
check('boundary setup: charge exactly 59 (9 pumps + chat + 20 likes), no claim yet',
  s.charge === 59 && s.cluckClaims === 0, `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'New1', text: 'CLUCK' }]);
check('CLUCK at 59 does not claim: pumps +6 to 65, no flight queued',
  r.after.charge === 65 && r.after.cluckClaims === 0 &&
  r.after.flightQueueLanes === r.before.flightQueueLanes,
  `charge=${r.after.charge}`);
await reset();
r = await emitAround([...pumps(10, 'Q'), { type: 'comment', name: 'Kira', text: 'CLUCK' }]);
s = r.after;
check('CLUCK claim at exactly 60 by Kira: spent, +2-lane flight queued, helped +1, pumpers no XP, Kira 10 XP',
  s.cluckClaims === 1 && s.charge === 0 &&
  s.flightQueueLanes === r.before.flightQueueLanes + 2 &&
  s.helpedCount === r.before.helpedCount + 1 &&
  s.contributors.includes('Kira') && !s.fanXP.Q0 && s.fanXP.Kira.xp === 10,
  `flightLanes=${s.flightQueueLanes} helped=${s.helpedCount}`);
await reset();
r = await emitAround([...to99('S'), { type: 'comment', name: 'Wyn', text: 'CLUCK' }]); // 99 then claim, one sync
s = r.after;
check('charge at 99 (claim-window edge) claimed before frenzy, 3 large gifts still queued (paid, safe)',
  s.overflows === 0 && s.totalGifts === 3 && s.giftQueue === 3,
  `charge=${s.charge} giftQueue=${s.giftQueue}`);
check('CLUCK claim at 99 by Wyn: +2-lane flight queued, help 3 / sab 0, Wyn 10 XP, gifts safe',
  s.cluckClaims === 1 && s.charge === 0 &&
  s.flightQueueLanes === r.before.flightQueueLanes + 2 &&
  s.helpThisRun === 3 && s.sabThisRun === 0 && s.comeback === null &&
  s.giftQueue === 3 && s.fanXP.Wyn.xp === 10,
  `flightLanes=${s.flightQueueLanes}`);
await reset();
r = await emitAround([...to99('T'), { type: 'comment', name: 'TBurst', text: 'burst the coop' }]); // 99, plain chat +3 crosses 100, one sync
s = r.after;
check('charge hitting 100 unspent: FEATHER FRENZY, distance checkpoint-floored, run not ended, queued gifts safe',
  s.overflows === 1 && s.charge === 0 && s.phase === r.before.phase &&
  s.distance === Math.max(Math.floor(r.before.distance / 5) * 5, r.before.distance - 2) &&
  s.giftQueue === 3 && s.cluckClaims === 0,
  `distance ${r.before.distance}->${s.distance} phase=${s.phase}`);
await reset();
s = await pollUntil(st => st.phase === 'run' && !st.flying && st.distance >= 7, 240, 250);
check('floor setup: chicken reached lane 7+ on autopilot', s.distance >= 7 && s.phase === 'run',
  `distance=${s.distance} phase=${s.phase} run=${s.runNumber}`);
const drain7 = Array.from({ length: 7 }, (_, i) => i)
  .flatMap(i => [...to99('U' + i + '_'), { type: 'comment', name: 'UBurst' + i, text: 'burst it ' + i }]);
r = await emitAround(drain7); // 7 frenzies sync: knockback floored at checkpoint
s = r.after;
check('feather-frenzy floor: 7 frenzies knock back only to the 5-lane checkpoint, never below, 21 gifts queued safe',
  s.overflows === 7 && s.distance === Math.floor(r.before.distance / 5) * 5 &&
  s.phase === 'run' && s.giftQueue === 21 && s.knockbackLanes === r.before.distance - s.distance,
  `distance ${r.before.distance}->${s.distance} overflows=${s.overflows} giftQueue=${s.giftQueue}`);

// ---- 5) RUSH HOUR hazard: chant, honk, cooldown, expiry ----
await reset();
await emit([{ type: 'comment', name: 'Ben', text: 'RUSH' },
  { type: 'comment', name: 'Cleo', text: 'RUSH' },
  { type: 'comment', name: 'Cleo', text: 'RUSH' }]); // duplicate ignored
s = await state();
check('RUSH x2 distinct (duplicate ignored): chant 2/3, no hazard, chanters no cheer/XP',
  s.chantVotes === 2 && s.hazards === 0 && s.hazardActive === false &&
  s.cheers === 0 && !s.fanXP.Ben,
  `chant=${s.chantVotes}`);
await emit([{ type: 'comment', name: 'Dave', text: 'RUSH' }]); // 3rd starts it
s = await state();
check('3rd RUSH starts rush hour: traffic x1.5, HONK open 0/3, chant reset',
  s.hazards === 1 && s.hazardActive === true && s.honk === 0 && s.chantVotes === 0 &&
  s.depthDelta.trafficMult === 1.5,
  `hazards=${s.hazards} honk=${s.honk} traffic=${s.depthDelta.trafficMult}`);
await emit([{ type: 'comment', name: 'Eve', text: 'RUSH' }]);
s = await state();
check('RUSH during rush hour is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'Quinn', text: 'HONK' },
  { type: 'comment', name: 'Ben', text: 'HONK' },
  { type: 'comment', name: 'Ben', text: 'HONK' }]); // duplicate ignored
s = await state();
check('HONK x2 distinct (duplicate ignored): rush hour still on at 2/3, Quinn 5 XP, no cheer',
  s.hazardActive === true && s.honk === 2 && s.cheers === 0 && s.fanXP.Quinn.xp === 5,
  `honk=${s.honk}`);
r = await emitAround([{ type: 'comment', name: 'Cleo', text: 'HONK' }]); // 3rd clears, sync
s = r.after;
check('3rd HONK breaks rush hour: +10 charge, free hop queued, hazard spent, drivers +5 XP',
  s.honkWins === 1 && s.hazardActive === false && s.honk === null &&
  s.charge === 10 && s.pendingHops === r.before.pendingHops + 1 && s.fanXP.Cleo.xp === 5,
  `charge=${s.charge} hops=${s.pendingHops}`);
await emit([{ type: 'comment', name: 'Dave', text: 'RUSH' },
  { type: 'comment', name: 'Eve', text: 'RUSH' },
  { type: 'comment', name: 'Fay', text: 'RUSH' }]); // inside 15s cooldown
s = await state();
check('RUSH chant inside cooldown is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await reset();
await emit(pumps(4, 'W')); // charge 24
await emit([{ type: 'comment', name: 'Xena', text: 'RUSH' },
  { type: 'comment', name: 'Yuri', text: 'RUSH' },
  { type: 'comment', name: 'Zoe', text: 'RUSH' }]);
s = await state();
check('expiry setup: charge 24, rush hour incoming',
  s.charge === 24 && s.hazardActive === true && s.honk === 0,
  `charge=${s.charge} phase=${s.phase}`);
const hazardChip = await page.evaluate(() => document.getElementById('d-context').textContent);
check('hazard strip chip shows HONK 0/3 for the screenshot', /HONK 0\/3/.test(hazardChip), hazardChip);
await page.screenshot({ path: path.join(OUT, '118-busy.png') });
s = await pollHuman(st => st.hazardWins === 1, 12); // 8s counter window, join pings keep bots out
check('rush-hour expiry: bite costs charge 24->9, hazard spent, no honk win, knockback at most 1',
  s.hazardWins === 1 && s.honkWins === 0 && s.hazardActive === false &&
  s.charge === 9 && s.knockbackLanes <= 1,
  `charge=${s.charge} knockback=${s.knockbackLanes} hazardWins=${s.hazardWins}`);

// ---- 6) golden CORN every 5 gifts + shield vs feather frenzy ----
await reset();
r = await emitAround([...[0, 1, 2, 3, 4].map(i => ({ type: 'gift', name: 'Uma', coins: 10 })),
  { type: 'comment', name: 'Vera', text: 'CORN' }]); // one sync: gifts still queued
s = r.after;
check('5 small gifts: charge 30, CORN dropped and claimed, gifts queued safe, comeback open (sab 5)',
  s.charge === 30 && s.giftsSeen === 5 && s.giftQueue === 5 && s.comeback === 0,
  `charge=${s.charge} giftQueue=${s.giftQueue} comeback=${s.comeback}`);
check('CORN by Vera: +1-lane flight queued, corn shield up, helped +1, Vera 15 XP',
  s.cornClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  s.flightQueueLanes === r.before.flightQueueLanes + 1 &&
  s.helpedCount === r.before.helpedCount + 1 && s.fanXP.Vera.xp === 15,
  `shield=${s.shield} flightLanes=${s.flightQueueLanes}`);
await emit([{ type: 'comment', name: 'Wyn', text: 'CORN' }]); // nothing pending
s = await state();
check('CORN with none pending is a no-op', s.cornClaims === 1 && !s.fanXP.Wyn,
  `claims=${s.cornClaims}`);
r = await emitAround([0, 1, 2, 3, 4].map(i => ({ type: 'gift', name: 'XBig' + i, coins: 999 })));
// charge 30 + 5x14 crosses 100 sync, no CLUCK claim window
check('feather frenzy: corn shield absorbs it (shield spent, distance untouched, queued gifts safe)',
  r.after.overflows === 1 && r.after.shield === false && r.after.shieldedPenalties === 1 &&
  r.after.charge === 0 && r.after.distance === r.before.distance &&
  r.after.giftQueue === r.before.giftQueue + 5,
  `distance=${r.after.distance} giftQueue=${r.after.giftQueue}`);
await reset();
r = await emitAround([...[0, 1, 2, 3, 4].map(i => ({ type: 'gift', name: 'Uma', coins: 199 })),
  { type: 'comment', name: 'Ben', text: 'CORN' }]);
s = r.after;
check('CORN after 5 medium help gifts: shield up, +1 flight, no comeback, Ben 15 XP',
  s.cornClaims === 1 && s.shield === true && s.comeback === null &&
  s.helpThisRun === 5 && s.flightQueueLanes === 1 && s.fanXP.Ben.xp === 15,
  `shield=${s.shield} help=${s.helpThisRun}`);

// ---- 7) BOOST comeback: saboteurs leading, once per run, re-arm ----
await reset();
r = await emitAround([{ type: 'gift', name: 'Sab1', coins: 10 },
  { type: 'gift', name: 'Sab2', coins: 10 }]); // sab 2 / help 0 opens it, sync
s = r.after;
const round1 = s.runNumber;
check('2 sabotage gifts, no help: BOOST comeback opens x0, charge 12, cars queued paid',
  s.sabThisRun === 2 && s.helpThisRun === 0 && s.comeback === 0 &&
  s.comebackUsed === false && s.comebackWins === 0 && s.charge === 12 && s.giftQueue === 2,
  `comeback=${s.comeback} charge=${s.charge}`);
r = await emitAround([
  { type: 'comment', name: 'Ben', text: 'BOOST' },
  { type: 'comment', name: 'Ben', text: 'BOOST' }, // duplicate ignored
  { type: 'comment', name: 'Cleo', text: 'BOOST' }]);
s = r.after;
check('BOOST x2 distinct (duplicate ignored): comeback 2/3, voters +10 XP, no flight yet',
  s.comeback === 2 && s.fanXP.Ben.xp === 10 && s.fanXP.Cleo.xp === 10 &&
  s.flightQueueLanes === r.before.flightQueueLanes,
  `comeback=${s.comeback}`);
r = await emitAround([{ type: 'comment', name: 'Dave', text: 'BOOST' }]); // 3rd rescues, sync
s = r.after;
check('3rd BOOST rescues the chicken: +3-lane flight queued, helped +1, spent this run',
  s.comebackWins === 1 && s.comeback === null && s.comebackUsed === true &&
  s.flightQueueLanes === r.before.flightQueueLanes + 3 &&
  s.helpedCount === r.before.helpedCount + 1 && s.fanXP.Dave.xp === 10,
  `flightLanes=${s.flightQueueLanes}`);
r = await emitAround([{ type: 'gift', name: 'Sab3', coins: 10 },
  { type: 'gift', name: 'Sab4', coins: 10 }]); // trailing again, same run
check('trailing again same run: BOOST stays spent (once per run)',
  r.after.comeback === null && r.after.comebackUsed === true && r.after.sabThisRun === 4,
  `comeback=${r.after.comeback} used=${r.after.comebackUsed}`);
s = await pollUntil(st => st.runNumber > round1 && st.phase === 'run' && st.comebackUsed === false, 240, 250);
check('next run: BOOST re-armed (comebackUsed false)',
  s.runNumber > round1 && s.phase === 'run' && s.comebackUsed === false,
  `run=${s.runNumber} phase=${s.phase} comebackUsed=${s.comebackUsed}`);
r = await emitAround([{ type: 'gift', name: 'Sab5', coins: 10 },
  { type: 'gift', name: 'Sab6', coins: 10 }]);
s = r.after;
check('re-armed BOOST reopens when saboteurs lead again this run',
  s.comeback === 0 && s.sabThisRun === 2 && s.helpThisRun === 0,
  `comeback=${s.comeback} sab=${s.sabThisRun} help=${s.helpThisRun}`);

// ---- 8) XP ranks persist across reload; reset clears ----
await reset();
await emit([{ type: 'share', name: 'Yara' },                              // +3 XP
  { type: 'follow', name: 'Yara' },                                       // +5 XP
  { type: 'comment', name: 'Yara', text: 'cross little chicken' },        // +1 XP
  { type: 'comment', name: 'Yara', text: 'DASH' }]);                      // +2 XP = 11 -> Pecker
s = await state();
check('Yara earns 11 XP and ranks up to Pecker', s.fanXP.Yara.xp === 11 && s.fanXP.Yara.rank === 1 &&
  s.topFan.name === 'Yara' && s.topFan.rank === 'Pecker' && s.charge === 13,
  `xp=${s.fanXP.Yara.xp} rank=${s.topFan.rank} charge=${s.charge}`);
await page.reload({ waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Yara 11 XP Pecker on top), charge fresh',
  s.fanXP.Yara && s.fanXP.Yara.xp === 11 && s.topFan.name === 'Yara' &&
  s.topFan.rank === 'Pecker' && s.charge === 0,
  `top=${JSON.stringify(s.topFan)} charge=${s.charge}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('118-chicken-cross-crew'));
check('reset clears crew XP + localStorage (fresh crossing)', s.topFan === null && stored === null &&
  s.charge === 0,
  `stored=${stored}`);

// ---- 9) flood ----
await reset();
const flood = [];
for (let i = 0; i < 40; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: 'keep hopping ' + i });
for (let i = 0; i < 5; i++) flood.push({ type: 'comment', name: 'Cheer' + i, text: 'go' });
flood.push({ type: 'comment', name: 'Fan0', text: 'DASH' },
  { type: 'comment', name: 'Fan1', text: 'CREEP' },
  { type: 'comment', name: 'Fan2', text: 'RUSH' },
  { type: 'comment', name: 'Fan3', text: 'RUSH' },
  { type: 'gift', name: 'Fan4', coins: 10 },
  { type: 'gift', name: 'Fan5', coins: 199 },
  { type: 'like', name: 'Fan0', count: 100 },
  { type: 'share', name: 'Fan6' },
  { type: 'follow', name: 'Fan7' });
await emit(flood);
s = await pollUntil(st => st.totalLikes === 100 && st.charge === 69 && st.giftQueue === 0, 40, 250);
check('flood survived, depth state sane (charge 69 after one frenzy, vote 1-1, chant 2/3, cheers 5)',
  s.charge === 69 && s.overflows === 1 && s.cheers === 5 &&
  s.dashVotes === 1 && s.creepVotes === 1 && s.chantVotes === 2 && s.mode === null &&
  s.totalGifts === 2 && s.totalLikes === 100 && s.sabThisRun === 1 && s.helpThisRun === 1,
  `charge=${s.charge} vote=${s.dashVotes}-${s.creepVotes} chant=${s.chantVotes} gifts=${s.totalGifts} likes=${s.totalLikes}`);
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '118-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-118: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
