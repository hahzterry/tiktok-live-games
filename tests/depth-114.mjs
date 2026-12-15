// Depth proof for 114-blade-arena: node tests/depth-114.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (SPARK pit-charge claim 60-99 = claimer sharp/spin/repair
// + rival chip floored, sideless claimer auto-spawns like a gifter, banked
// when the arena is full; 100 OVERHEAT checks the leader floored, queued
// paid gift powers safe; RUSH/GUARD first-to-3 tactic vote affecting steer/
// speed/clash damage; MAGNET chant x3 vs ANCHOR x3 + expiry bite; REFORGE
// x3 weakest-blade comeback once per round, re-armed next round; golden COG
// every 5 gifts +shield; Blade Crew XP ranks persisted in localStorage),
// join/blade spawn, gift powers, likes/follow/share/join unchanged (depth
// words exact-match intercepted BEFORE join/blade substring matching and
// none contains JOIN or BLADE, so a depth word never spawns a blade; only a
// successful SPARK/COG claim auto-spawns a sideless claimer, like a gift),
// 0 pageerrors, screenshots tests/screenshots/depth/114-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/114-blade-arena/?sim=1`;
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
const emitAround = evs => page.evaluate((list) => {
  const before = window.__tiklive.state();
  for (const e of list) window.TikLive.emit({ ...e, viewer: { name: e.name, photoUrl: '' } });
  return { before, after: window.__tiklive.state() };
}, evs);
const blade = (s, n) => s.blades.find(b => b.name === n);
const pumps = (n, pfx) => Array.from({ length: n }, (_, i) => ({ type: 'comment', name: pfx + i, text: 'SPARK' }));
// charge to exactly 99 without a SPARK claim (it would claim at >=60):
// 9 pumps 54 + 3 large gifts 42 + plain chat 3
const to99 = pfx => [...pumps(9, pfx),
  { type: 'gift', name: pfx + 'Big1', coins: 999 }, { type: 'gift', name: pfx + 'Big2', coins: 999 },
  { type: 'gift', name: pfx + 'Big3', coins: 999 },
  { type: 'comment', name: pfx + 'Chat', text: 'almost there ' + pfx }];
// one full SPARK cycle in sync: 10 pumps to 60, claimer claims
const claimCycle = (pfx, claimer) => [...pumps(10, pfx), { type: 'comment', name: claimer, text: 'SPARK' }];
const join = name => ({ type: 'comment', name, text: 'join' });

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: lobby, charge 0, no votes/mode/magnet/comeback/cog/shield/XP, periodic magnet armed',
  s.phase === 'lobby' && s.charge === 0 && s.sparkClaims === 0 &&
  s.rushVotes === 0 && s.guardVotes === 0 && s.mode === null && s.goldenPending === 0 &&
  s.comeback === null && s.shield === false && s.chantVotes === 0 && s.topFan === null &&
  s.hazards === 0 && s.hazardInMs > 0 && s.hazardInMs <= 50000 &&
  s.depthDelta.steerMult === 1 && s.depthDelta.dmgMult === 1 && s.bladesTotal === 0,
  `charge=${s.charge} mode=${s.mode} hazardInMs=${s.hazardInMs}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#ba-header'),
    scene: r('#ba-scene'), cta: document.getElementById('ba-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE 48px row, below header, above scene, scene 1436px (unchanged)',
  rects.strip.height === 48 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1435 && rects.scene.height <= 1437,
  JSON.stringify(rects));
check('CTA teaches SPARK/RUSH/COG', /SPARK/.test(rects.cta) && /RUSH/.test(rects.cta) && /COG/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '114-idle.png') });

// ---- 2) inactive depth words spawn nothing; core unchanged ----
await reset();
let r = await emitAround([
  { type: 'comment', name: 'Cleo', text: 'ANCHOR' },
  { type: 'comment', name: 'Dan', text: 'REFORGE' },
  { type: 'comment', name: 'Eve', text: 'COG' },
]);
s = r.after;
check('ANCHOR/REFORGE/COG with nothing active: no spawn, no charge/XP/shield',
  s.bladesTotal === 0 && s.charge === 0 && s.anchorWins === 0 && s.comebackWins === 0 &&
  s.cogClaims === 0 && s.bankedDepth === 0 &&
  !s.fanXP.Cleo && !s.fanXP.Dan && !s.fanXP.Eve,
  `blades=${s.bladesTotal} charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Hank', text: 'spark please' }]); // not exact-match
s = r.after;
check('"spark please" is not a command: plain chat charge +3, 1 XP, no spawn',
  s.charge === 3 && s.sparkClaims === 0 && s.bladesTotal === 0 && s.fanXP.Hank.xp === 1,
  `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Ivy', text: 'spark join' }]); // substring = core join
s = r.after;
check('"spark join" is core join (substring): blade spawns, +2 XP, no pump/claim',
  !!blade(s, 'Ivy') && s.charge === 3 && s.sparkClaims === 0 && s.fanXP.Ivy.xp === 2,
  `blades=${s.bladesTotal} charge=${s.charge}`);
await reset();
r = await emitAround([join('Ava'),
  { type: 'comment', name: 'Ben', text: 'blade' },
  { type: 'comment', name: 'Ava', text: 'blade' }]); // already in
s = r.after;
check('join/blade unchanged: two blades spawn at 70, re-join is a no-op, +2 XP each, no charge',
  s.bladesTotal === 2 && blade(s, 'Ava').durability === 70 && blade(s, 'Ben').durability === 70 &&
  s.fanXP.Ava.xp === 2 && s.fanXP.Ben.xp === 2 && s.charge === 0,
  `blades=${s.bladesTotal}`);
r = await emitAround([
  { type: 'gift', name: 'Ben', coins: 199 },   // medium: sharp edge, charge +10
  { type: 'gift', name: 'Zoe', coins: 10 },     // sideless small: auto-spawn + spin, charge +6
  { type: 'gift', name: 'Uma', coins: 2500 },   // golden blade, charge +14
]);
s = r.after;
check('gifts unchanged: Ben sharp, Zoe auto-spawns, Uma golden 90dur+shield, charge 30, gift XP 8/5/20',
  blade(s, 'Ben').sharp === true && !!blade(s, 'Zoe') &&
  blade(s, 'Uma').golden === true && blade(s, 'Uma').durability === 90 && blade(s, 'Uma').shield >= 1 &&
  s.charge === 30 && s.fanXP.Ben.xp === 10 && s.fanXP.Zoe.xp === 5 && s.fanXP.Uma.xp === 20,
  `charge=${s.charge} uma=${JSON.stringify(blade(s, 'Uma'))}`);
await reset();
r = await emitAround([
  { type: 'follow', name: 'Eve' },                       // sparkle spawn, charge +5
  { type: 'share', name: 'Fay' },                        // spawn + shield ring, +5
  { type: 'join', name: 'Gil' },                         // welcome only
  { type: 'comment', name: 'Hal', text: 'keep spinning everyone' }, // plain chat +3
  { type: 'like', name: 'Ava', count: 100 },             // tap-spawn, charge +10
]);
s = r.after;
check('follow/share/join/like unchanged: Eve/Fay/Ava spawn, Fay shielded, Gil/Hal no blade, charge 23',
  !!blade(s, 'Eve') && blade(s, 'Fay').shield === 1 && !!blade(s, 'Ava') &&
  !blade(s, 'Gil') && !blade(s, 'Hal') && s.charge === 23 && s.totalLikes === 100 &&
  s.fanXP.Eve.xp === 5 && s.fanXP.Fay.xp === 3 && s.fanXP.Hal.xp === 1,
  `charge=${s.charge} blades=${s.bladesTotal}`);

// ---- 3) RUSH/GUARD tactic vote: switchable, first to 3, deltas real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'RUSH' },
  { type: 'comment', name: 'Ben', text: 'guard' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'RUSH' }]);
s = await state();
check('RUSH leading 2-1 but under 3: no tactic, voters +2 XP, no spawn/charge',
  s.mode === null && s.rushVotes === 2 && s.guardVotes === 1 && s.fanXP.Ava.xp === 2 &&
  s.charge === 0 && s.bladesTotal === 0 && s.depthDelta.steerMult === 1,
  `mode=${s.mode} votes=${s.rushVotes}-${s.guardVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'GUARD' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'GUARD' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no tactic, no double XP, no spawn',
  s.mode === null && s.rushVotes === 1 && s.guardVotes === 2 && s.fanXP.Cleo.xp === 2 && s.bladesTotal === 0,
  `votes=${s.rushVotes}-${s.guardVotes}`);
await emit([{ type: 'comment', name: 'Dave', text: 'GUARD' }, // GUARD reaches 3
  { type: 'comment', name: 'Eve', text: 'GUARD' }]); // opens the next ballot
s = await state();
check('first to 3: GUARD tactic ~45s, ballot resets, steer x0.7/speed x0.85/dealt x0.85/taken x0.7, no spawns',
  s.mode === 'guard' && s.modeRemainingMs > 40000 && s.rushVotes === 0 && s.guardVotes === 1 &&
  s.depthDelta.steerMult === 0.7 && s.depthDelta.speedMult === 0.85 &&
  s.depthDelta.dmgMult === 0.85 && s.depthDelta.takenMult === 0.7 && s.bladesTotal === 0,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)} remain=${s.modeRemainingMs}`);
await emit([{ type: 'comment', name: 'Gil', text: 'RUSH' },
  { type: 'comment', name: 'Hal', text: 'RUSH' },
  { type: 'comment', name: 'Ivy', text: 'RUSH' }]); // fresh vote replaces GUARD
s = await state();
check('fresh vote first to 3: RUSH tactic replaces GUARD, steer x1.5/speed x1.2/dealt+taken x1.15',
  s.mode === 'rush' && s.modeRemainingMs > 40000 &&
  s.depthDelta.steerMult === 1.5 && s.depthDelta.speedMult === 1.2 &&
  s.depthDelta.dmgMult === 1.15 && s.depthDelta.takenMult === 1.15,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)}`);

// ---- 4) pit-charge boundaries 59 / 60 / 99 / 100, claim + floors ----
await reset();
await emit([join('Ava'), join('Ben'), ...pumps(9, 'P'),
  { type: 'comment', name: 'Chat1', text: 'keep the teeth turning' }]); // 54+3=57
r = await emitAround([{ type: 'like', name: 'Liam', count: 20 }]); // tap-spawn, +2 charge
check('boundary setup: charge exactly 59 (9 pumps + chat + 20 likes), no claim yet',
  r.after.charge === 59 && r.after.sparkClaims === 0 && !!blade(r.after, 'Liam'),
  `charge=${r.after.charge}`);
r = await emitAround([{ type: 'comment', name: 'New1', text: 'SPARK' }]);
check('SPARK at 59 does not claim: pumps +6 to 65, no spawn',
  r.after.charge === 65 && r.after.sparkClaims === 0 && !blade(r.after, 'New1'),
  `charge=${r.after.charge}`);
await reset();
await emit([join('Mia'), join('Noah')]);
r = await emitAround(claimCycle('Q', 'Mia'));
s = r.after;
check('SPARK claim at exactly 60: spent, Mia sharp+spin6+repair(capped 70), Noah chipped 70->64, pumpers no blade/XP, Mia 12 XP',
  s.sparkClaims === 1 && s.charge === 0 && blade(s, 'Mia').sharp === true &&
  blade(s, 'Mia').spinBoost >= 6 && blade(s, 'Mia').durability === 70 &&
  blade(s, 'Noah').durability === 64 && !blade(s, 'Q0') && !s.fanXP.Q0 && s.fanXP.Mia.xp === 12,
  `mia=${JSON.stringify(blade(s, 'Mia'))} noah=${blade(s, 'Noah').durability}`);
await reset();
await emit([join('Pia')]);
r = await emitAround([...to99('S'), { type: 'comment', name: 'Wyn', text: 'SPARK' }]); // 99 then claim, one sync
s = r.after;
check('SPARK claim at 99 by sideless Wyn: auto-spawns like a gift, 4 rivals chipped to 64, no overheat, Wyn 10 XP',
  s.sparkClaims === 1 && s.overflows === 0 && s.charge === 0 &&
  !!blade(s, 'Wyn') && blade(s, 'Wyn').sharp === true && blade(s, 'Wyn').durability === 70 &&
  blade(s, 'Pia').durability === 64 && blade(s, 'SBig1').durability === 64 &&
  s.totalGifts === 3 && s.fanXP.Wyn.xp === 10,
  `wyn=${JSON.stringify(blade(s, 'Wyn'))} pia=${blade(s, 'Pia').durability}`);
await reset();
await emit([join('Rosa'), join('Seth')]);
r = await emitAround([...to99('T'), { type: 'comment', name: 'TBurst', text: 'burst the pit' }]); // 99, plain chat +3 crosses 100
s = r.after;
check('charge hitting 100 unspent: OVERHEAT checks leader Rosa 70->58, others untouched, wins/queue safe, round alive',
  s.overflows === 1 && s.charge === 0 && blade(s, 'Rosa').durability === 58 &&
  blade(s, 'Seth').durability === 70 && blade(s, 'TBig1').durability === 70 &&
  blade(s, 'TBig1').shield === 1 && s.pendingPowers === 0 &&
  Object.keys(s.wins).length === 0 && s.phase === 'lobby' && s.sparkClaims === 0,
  `rosa=${blade(s, 'Rosa').durability} seth=${blade(s, 'Seth').durability}`);
await reset();
await emit([join('Tara'), join('Umar')]);
// 10 claims by distinct claimers (engine dedupes same viewer+text 1200ms):
// Umar is chipped every time and must floor at 12, never KO
const chip10 = Array.from({ length: 10 }, (_, i) => claimCycle('U' + i + '_', 'Claim' + i)).flat();
r = await emitAround(chip10);
s = r.after;
check('rival chip floor: 10 SPARK discharges leave Umar at exactly 12, still alive, no eliminations',
  s.sparkClaims === 10 && blade(s, 'Umar').durability === 12 && blade(s, 'Umar').alive === true &&
  s.eliminations.length === 0 && s.phase === 'lobby',
  `umar=${blade(s, 'Umar').durability} claims=${s.sparkClaims}`);

// ---- 5) MAGNET hazard: chant, anchor, cooldown, expiry ----
await reset();
await emit([join('Ava'), join('Ben'),
  { type: 'comment', name: 'Cleo', text: 'MAGNET' },
  { type: 'comment', name: 'Dave', text: 'MAGNET' },
  { type: 'comment', name: 'Dave', text: 'MAGNET' }]); // duplicate ignored
s = await state();
check('MAGNET x2 distinct (duplicate ignored): chant 2/3, no hazard, chanters no spawn/XP',
  s.chantVotes === 2 && s.hazards === 0 && s.hazardActive === false &&
  !blade(s, 'Cleo') && !s.fanXP.Cleo,
  `chant=${s.chantVotes}`);
await emit([{ type: 'comment', name: 'Eve', text: 'MAGNET' }]); // 3rd starts it
s = await state();
check('3rd MAGNET starts the hazard: surge on, ANCHOR open 0/3, chant reset',
  s.hazards === 1 && s.hazardActive === true && s.anchor === 0 && s.chantVotes === 0,
  `hazards=${s.hazards} anchor=${s.anchor}`);
await emit([{ type: 'comment', name: 'Fay', text: 'MAGNET' }]);
s = await state();
check('MAGNET during the hazard is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'Quinn', text: 'ANCHOR' },
  { type: 'comment', name: 'Ruth', text: 'ANCHOR' },
  { type: 'comment', name: 'Ruth', text: 'ANCHOR' }]); // duplicate ignored
s = await state();
check('ANCHOR x2 distinct (duplicate ignored): surge still on at 2/3, no spawn from ANCHOR, Quinn 5 XP',
  s.hazardActive === true && s.anchor === 2 && !blade(s, 'Quinn') && s.fanXP.Quinn.xp === 5,
  `anchor=${s.anchor}`);
r = await emitAround([{ type: 'comment', name: 'Sam', text: 'ANCHOR' }]); // 3rd clears
s = r.after;
check('3rd ANCHOR holds the pit: +10 charge, every blade spin +2, hazard spent, anchors +5 XP',
  s.anchorWins === 1 && s.hazardActive === false && s.anchor === null &&
  s.charge === 10 && blade(s, 'Ava').spinBoost >= 2 && s.fanXP.Sam.xp === 5,
  `charge=${s.charge} avaSpin=${blade(s, 'Ava').spinBoost}`);
await emit([{ type: 'comment', name: 'Gil', text: 'MAGNET' },
  { type: 'comment', name: 'Hal', text: 'MAGNET' },
  { type: 'comment', name: 'Ivy', text: 'MAGNET' }]); // inside 15s cooldown
s = await state();
check('MAGNET chant inside cooldown is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await reset();
await emit([join('Wren'), join('Zed'), ...pumps(4, 'W'),
  { type: 'comment', name: 'Xena', text: 'MAGNET' },
  { type: 'comment', name: 'Yuri', text: 'MAGNET' },
  { type: 'comment', name: 'Zoe', text: 'MAGNET' }]);
s = await state();
check('expiry setup: charge 24, magnet surge incoming',
  s.charge === 24 && s.hazardActive === true && s.anchor === 0,
  `charge=${s.charge}`);
const hazardChip = await page.evaluate(() => document.getElementById('d-context').textContent);
check('hazard strip chip shows ANCHOR 0/3', /ANCHOR 0\/3/.test(hazardChip), hazardChip);
s = await pollUntil(st => st.hazardWins === 1, 48, 250); // 8s counter window
check('magnet expiry: bite costs charge 24->9, every blade 70->64 floored, hazard spent, no anchor win',
  s.hazardWins === 1 && s.anchorWins === 0 && s.hazardActive === false &&
  s.charge === 9 && blade(s, 'Wren').durability === 64 && blade(s, 'Zed').durability === 64 &&
  blade(s, 'Wren').alive === true,
  `charge=${s.charge} wren=${blade(s, 'Wren').durability} zed=${blade(s, 'Zed').durability}`);

// ---- 6) golden COG every 5 gifts + shield vs overheat; banked claim ----
await reset();
r = await emitAround([...[0, 1, 2, 3, 4].map(i => ({ type: 'gift', name: 'Uma', coins: 10 })),
  { type: 'comment', name: 'Vera', text: 'COG' }]); // one sync: gift powers still queued
s = r.after;
check('5 small gifts: charge 30, COG dropped, paid powers queued safe (4 pending)',
  s.charge === 30 && s.giftsSeen === 5 && s.pendingPowers === 4 && s.comeback === null,
  `charge=${s.charge} pending=${s.pendingPowers}`);
check('COG by sideless Vera: auto-spawns, shield ring + pit shield up, Vera 15 XP, queue safe',
  s.cogClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  !!blade(s, 'Vera') && blade(s, 'Vera').shield === 1 && blade(s, 'Vera').durability === 70 &&
  s.pendingPowers === 4 && s.fanXP.Vera.xp === 15,
  `shield=${s.shield} vera=${JSON.stringify(blade(s, 'Vera'))}`);
await emit([{ type: 'comment', name: 'Wyn', text: 'COG' }]); // nothing pending
s = await state();
check('COG with none pending is a no-op', s.cogClaims === 1 && !blade(s, 'Wyn') && !s.fanXP.Wyn,
  `claims=${s.cogClaims}`);
r = await emitAround([0, 1, 2, 3, 4].map(i => ({ type: 'gift', name: 'XBig' + i, coins: 999 })));
// 30 + 14*5 crosses 100 on the 5th large gift, sync
check('overheat: cog shield absorbs it (shield spent, leader Uma untouched at 70, queued powers safe)',
  r.after.overflows === 1 && r.after.shield === false && r.after.shieldedPenalties === 1 &&
  r.after.charge === 0 && blade(r.after, 'Uma').durability === 70 &&
  r.after.pendingPowers >= r.before.pendingPowers,
  `uma=${blade(r.after, 'Uma').durability} pending=${r.after.pendingPowers}`);
await reset();
r = await emitAround([
  ...Array.from({ length: 24 }, (_, i) => join('Full' + i)), // arena cap
  ...claimCycle('Y', 'NewGuy')]); // claimer cannot spawn: benefit banks
s = r.after;
check('SPARK claim with a full arena: claimer queued, benefit banked, rivals chipped, nobody dropped',
  s.sparkClaims === 1 && s.bladesTotal === 24 && s.nextRoundQueue === 1 &&
  s.bankedDepth === 1 && blade(s, 'Full0').durability === 64,
  `blades=${s.bladesTotal} queue=${s.nextRoundQueue} banked=${s.bankedDepth}`);

// ---- 7) REFORGE comeback: weakest blade, once per round, re-arm ----
// weaken Ben with 3 distinct claimers (dedupe-safe) under GUARD tactic
// (gentler clashes, so Ben survives until REFORGE lands), then battle
const weakenBen = (pfx, claimers) => claimers.flatMap((c, i) => claimCycle(pfx + i + '_', c));
const guardVote = names => names.map(n => ({ type: 'comment', name: n, text: 'GUARD' }));
await reset();
await emit([...guardVote(['Gwen', 'Hugo', 'Ines']), join('Ben'),
  ...weakenBen('Z', ['Ava', 'Cleo', 'Dave'])]); // Ben 70->52, Dave leads at 70
s = await state();
check('comeback setup: GUARD tactic on, Ben chipped to 52 and alive',
  s.mode === 'guard' && blade(s, 'Ben').durability <= 52 && blade(s, 'Ben').alive === true,
  `ben=${blade(s, 'Ben').durability} phase=${s.phase} mode=${s.mode}`);
await page.keyboard.press('Space'); // streamer starts the battle
await page.waitForTimeout(450); // depth interval opens the comeback (polling state is slower than the battle)
await emit([{ type: 'gift', name: 'Dave', coins: 10 }]); // gift also runs the comeback check sync
s = await state();
check('battle starts: REFORGE comeback opens targeting trailing Ben',
  s.phase === 'battle' && s.comeback === 0 && s.comebackTarget === 'Ben' && s.comebackUsed === false,
  `phase=${s.phase} comeback=${s.comeback} target=${s.comebackTarget}`);
await page.screenshot({ path: path.join(OUT, '114-busy.png') });
await emit([{ type: 'comment', name: 'Quinn', text: 'REFORGE' },
  { type: 'comment', name: 'Quinn', text: 'REFORGE' }, // duplicate ignored
  { type: 'comment', name: 'Ruth', text: 'REFORGE' }]);
s = await state();
check('REFORGE x2 distinct (duplicate ignored): comeback at 2/3, voters +10 XP, no spawn',
  s.comeback === 2 && s.comebackWins === 0 && s.fanXP.Ruth.xp === 10 && !blade(s, 'Ruth'),
  `comeback=${s.comeback}`);
r = await emitAround([{ type: 'comment', name: 'Sam', text: 'REFORGE' }]); // 3rd rebuilds, sync
s = r.after;
check('3rd REFORGE rebuilds Ben: repair ~22, shield ring +1, spent this round, Sam joins nobody',
  s.comebackWins === 1 && s.comeback === null && s.comebackUsed === true &&
  blade(s, 'Ben').durability >= blade(r.before, 'Ben').durability + 18 &&
  blade(s, 'Ben').shield === blade(r.before, 'Ben').shield + 1 &&
  s.fanXP.Sam.xp === 10 && !blade(s, 'Sam'),
  `ben ${blade(r.before, 'Ben')?.durability}->${blade(s, 'Ben')?.durability} shield=${blade(s, 'Ben')?.shield}`);
r = await emitAround(claimCycle('AA', 'Ivy')); // chip everyone again, same round
check('trailing again same round: REFORGE stays spent (once per round)',
  r.after.comeback === null && r.after.comebackUsed === true,
  `comeback=${r.after.comeback} used=${r.after.comebackUsed}`);
s = await pollUntil(st => st.phase === 'ceremony' || st.round >= 2, 40, 250);
await page.keyboard.press('Space'); // ceremony -> next round lobby
s = await pollUntil(st => st.round >= 2 && st.phase === 'lobby' && st.comebackUsed === false, 40, 250);
check('next round: REFORGE re-armed (comebackUsed false)',
  s.round >= 2 && s.phase === 'lobby' && s.comebackUsed === false,
  `round=${s.round} phase=${s.phase} comebackUsed=${s.comebackUsed}`);
await emit([...guardVote(['Quinn', 'Ruth', 'Sam']), join('Ben'),
  ...weakenBen('AB', ['Fay', 'Gil', 'Hal'])]);
await page.keyboard.press('Space');
await page.waitForTimeout(450);
await emit([{ type: 'gift', name: 'Hal', coins: 10 }]);
s = await state();
check('re-armed REFORGE reopens when Ben trails again in round 2',
  s.round >= 2 && s.comeback === 0 && s.comebackTarget === 'Ben',
  `round=${s.round} comeback=${s.comeback} target=${s.comebackTarget}`);

// ---- 8) XP ranks persist across reload; reset clears ----
await reset();
await emit([join('Yara'),          // +2 XP
  { type: 'share', name: 'Yara' }, // +3 XP
  { type: 'follow', name: 'Yara' }]); // +5 XP = 10 -> Spark Tender
s = await state();
check('Yara earns 10 XP and ranks up to Spark Tender', s.fanXP.Yara.xp === 10 && s.fanXP.Yara.rank === 1 &&
  s.topFan.name === 'Yara' && s.topFan.rank === 'Spark Tender',
  `xp=${s.fanXP.Yara.xp} rank=${s.topFan.rank}`);
await page.reload({ waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Yara 10 XP Spark Tender on top), charge fresh',
  s.fanXP.Yara && s.fanXP.Yara.xp === 10 && s.topFan.name === 'Yara' &&
  s.topFan.rank === 'Spark Tender' && s.charge === 0,
  `top=${JSON.stringify(s.topFan)} charge=${s.charge}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('114-blade-arena-crew'));
check('reset clears crew XP + localStorage (fresh pit)', s.topFan === null && stored === null &&
  s.charge === 0 && s.bladesTotal === 0 && s.round === 1,
  `stored=${stored}`);

// ---- 9) flood ----
await reset();
const flood = [];
for (let i = 0; i < 40; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: 'keep spinning ' + i });
for (let i = 0; i < 5; i++) flood.push(join('Joiner' + i));
flood.push({ type: 'comment', name: 'Fan0', text: 'RUSH' },
  { type: 'comment', name: 'Fan1', text: 'GUARD' },
  { type: 'comment', name: 'Fan2', text: 'MAGNET' },
  { type: 'comment', name: 'Fan3', text: 'MAGNET' },
  { type: 'gift', name: 'Joiner0', coins: 10 },
  { type: 'gift', name: 'Joiner1', coins: 199 },
  { type: 'like', name: 'Fan0', count: 100 },
  { type: 'share', name: 'Joiner2' },
  { type: 'follow', name: 'Fan2' });
await emit(flood);
s = await state();
check('flood survived, depth state sane (charge in range, blades spawned, tactic 1-1, chant 2/3)',
  s.charge >= 0 && s.charge <= 99 && s.bladesAlive >= 7 &&
  s.rushVotes === 1 && s.guardVotes === 1 && s.chantVotes === 2 && s.mode === null &&
  s.totalGifts === 2 && s.totalLikes === 100,
  `charge=${s.charge} alive=${s.bladesAlive} tactic=${s.rushVotes}-${s.guardVotes} chant=${s.chantVotes} gifts=${s.totalGifts} likes=${s.totalLikes}`);
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '114-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-114: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
