// Depth proof for 094-sky-pilot: node tests/depth-094.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (cabin-energy CLIMB claim 60-99 +8 hull/thrust/shield /
// 100 turbulence -10 hull floored at 25%, CRUISE/COMFORT first-to-3 cabin
// vote with real progress/regen/V-S effects, STORM CELL chant x3 vs EVADE
// x3 + expiry bite, MAYDAY x3 hull-critical comeback re-armed per flight,
// GOLDEN WINGS every 5 gifts +shield, Flight Crew XP ranks persisted in
// localStorage), normal BOARD/FLY/gift-tier/like-thrust/follow/share/join
// flow unchanged (depth words intercepted before BOARD/FLY and never take
// a seat themselves; only a successful CLIMB/WINGS benefit boards the
// claimer), 0 pageerrors, screenshots tests/screenshots/depth/094-*.png.
// Exact accounting uses sync before/after snapshots so the auto-flying
// plane cannot interleave.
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
const URL1 = `http://127.0.0.1:${port}/games/094-sky-pilot/?sim=1`;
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
const pumps = (n, pfx) => Array.from({ length: n }, (_, i) => ({ type: 'comment', name: pfx + i, text: 'CLIMB' }));
const chats = (n, pfx) => Array.from({ length: n }, (_, i) =>
  ({ type: 'comment', name: pfx + i, text: 'charge the cabin ' + pfx + i }));
const overflowChats = pfx => chats(34, pfx); // 34 plain chats x +3 = 102 -> one overflow
// charge to exactly 99 without CLIMB claiming: 9 pumps 54 + 15 chats 45
const to99 = pfx => [...pumps(9, pfx), ...chats(15, pfx + 'C')];

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: boarding, hull 100, energy 0, no votes/mode/storm/mayday/wings/shield/XP, periodic storm armed',
  s.phase === 'boarding' && s.hull === 100 && s.charge === 0 && s.climbClaims === 0 &&
  s.cruiseVotes === 0 && s.comfortVotes === 0 && s.mode === null && s.goldenPending === 0 &&
  s.mayday === null && s.shield === false && s.chantVotes === 0 && s.topCrew === null &&
  s.hazards === 0 && s.hazardInMs > 0 && s.hazardInMs <= 50000 && s.cruiseFactor === 1,
  `charge=${s.charge} mode=${s.mode} hazardInMs=${s.hazardInMs}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#sp-header'),
    scene: r('#sp-scene'), cta: document.getElementById('sp-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE 48px row, below header, above scene, scene 966px (unchanged)',
  rects.strip.height === 48 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 965 && rects.scene.height <= 967,
  JSON.stringify(rects));
check('CTA teaches CLIMB/EVADE/MAYDAY/WINGS',
  /CLIMB/.test(rects.cta) && /EVADE/.test(rects.cta) && /MAYDAY/.test(rects.cta) && /WINGS/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '094-idle.png') });

// ---- 2) inactive depth words seat nobody; normal flow exact ----
await reset();
let r = await emitAround([
  { type: 'comment', name: 'Cleo', text: 'EVADE' },
  { type: 'comment', name: 'Dan', text: 'MAYDAY' },
  { type: 'comment', name: 'Eve', text: 'WINGS' },
]);
s = r.after;
check('EVADE/MAYDAY/WINGS with nothing active: no seat, no charge/XP/shield',
  s.passengers.length === 0 && s.charge === 0 && s.evadeWins === 0 && s.maydayWins === 0 &&
  s.wingsClaims === 0 && !s.crewXP.Cleo && !s.crewXP.Dan && !s.crewXP.Eve && s.shield === false,
  `pax=${s.passengers} charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Hank', text: 'climb please' }]); // not exact-match
s = r.after;
check('"climb please" is not a command: plain chat energy +3, 1 XP, no seat/claim',
  s.charge === 3 && s.climbClaims === 0 && s.passengers.length === 0 && s.crewXP.Hank.xp === 1,
  `charge=${s.charge}`);
await reset();
r = await emitAround([
  { type: 'comment', name: 'Ava', text: 'BOARD' },        // seat 1
  { type: 'comment', name: 'Liam', text: 'FLY' },         // seat 2
  { type: 'follow', name: 'Ethan' },                      // auto-board, energy +5
  { type: 'share', name: 'Ava' },                         // applause, energy +5
  { type: 'like', name: 'Ava', count: 100 },              // thrust after batch, energy +10
  { type: 'gift', name: 'Maya', coins: 10 },              // small -5 hull now, energy +6
  { type: 'gift', name: 'Ava', coins: 199 },              // medium +15 queued, energy +10
  { type: 'gift', name: 'Noah', coins: 999 },             // large +40 queued, energy +14
  { type: 'join', name: 'Hal' },                          // gate prompt only
]);
s = r.after;
check('BOARD/FLY/follow/share/small-now/medium+large-queued/join unchanged: hull 95, energy 40 exact',
  s.passengers.join() === 'Ava,Liam,Ethan,Maya' && s.hull === 95 && s.pendingGifts === 2 &&
  s.charge === 40 && s.giftsSeen === 3 && s.totalJoins === 1 &&
  s.crewXP.Ava.xp === 11 && s.crewXP.Ethan.xp === 5 && s.crewXP.Maya.xp === 5 && s.crewXP.Noah.xp === 20,
  `pax=${s.passengers} hull=${s.hull} charge=${s.charge} pending=${s.pendingGifts}`);
s = await pollUntil(st => st.pendingGifts === 0 && st.totalLikes === 100, 24, 250);
check('queued repairs land + like batch: hull 100, Noah auto-boarded, energy 50, thrust boosted',
  s.hull === 100 && s.passengers.length === 5 && s.passengers.includes('Noah') &&
  s.charge === 50 && s.totalLikes === 100 && s.thrustBoostRemainingMs > 0,
  `hull=${s.hull} charge=${s.charge} thrustMs=${s.thrustBoostRemainingMs}`);

// ---- 3) CRUISE/COMFORT cabin vote: switchable, first to 3, effects real ----
await reset();
await emit([{ type: 'comment', name: 'AvaV', text: 'CRUISE' },
  { type: 'comment', name: 'BenV', text: 'comfort' }, // case-insensitive
  { type: 'comment', name: 'CleoV', text: 'CRUISE' }]);
s = await state();
check('CRUISE leading 2-1 but under 3: no cabin mode, voters +2 XP, no seat/charge',
  s.mode === null && s.cruiseVotes === 2 && s.comfortVotes === 1 && s.crewXP.AvaV.xp === 2 &&
  s.charge === 0 && s.passengers.length === 0 && s.cruiseFactor === 1,
  `mode=${s.mode} votes=${s.cruiseVotes}-${s.comfortVotes}`);
await emit([{ type: 'comment', name: 'CleoV', text: 'COMFORT' }, // switch sides
  { type: 'comment', name: 'CleoV', text: 'COMFORT' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no mode, no double XP',
  s.mode === null && s.cruiseVotes === 1 && s.comfortVotes === 2 && s.crewXP.CleoV.xp === 2,
  `votes=${s.cruiseVotes}-${s.comfortVotes}`);
await emit([{ type: 'comment', name: 'DaveV', text: 'CRUISE' },
  { type: 'comment', name: 'EveV', text: 'CRUISE' }]); // CRUISE reaches 3
s = await state();
check('first to 3: CRUISE cabin ~45s, votes reset, progress factor 1.3, voters took no seat',
  s.mode === 'cruise' && s.modeRemainingMs > 40000 && s.cruiseVotes === 0 && s.comfortVotes === 0 &&
  s.cruiseFactor === 1.3 && !s.passengers.includes('AvaV') && !s.passengers.includes('DaveV'),
  `mode=${s.mode} factor=${s.cruiseFactor}`);
s = await pollUntil(st => st.phase === 'flying', 24, 250);
const p1 = (await state()).progressExact;
await page.waitForTimeout(1000);
const p2 = (await state()).progressExact;
check('CRUISE effect: route progress ~0.163 in 1s (x1.3 of 1/8s flight, not 0.125)',
  p2 - p1 > 0.138 && p2 - p1 < 0.19, `dp=${(p2 - p1).toFixed(3)}`);
r = await emitAround([{ type: 'comment', name: 'FayV', text: 'COMFORT' },
  { type: 'comment', name: 'GilV', text: 'COMFORT' },
  { type: 'comment', name: 'HalV', text: 'COMFORT' }]); // fresh vote replaces CRUISE
check('fresh vote first to 3: COMFORT replaces CRUISE, touchdown V/S -120 fpm exact',
  r.after.mode === 'comfort' && r.after.modeRemainingMs > 40000 && r.after.cruiseFactor === 1 &&
  r.before.vspeedFpm - r.after.vspeedFpm === 120,
  `mode=${r.after.mode} vspeed=${r.before.vspeedFpm}->${r.after.vspeedFpm}`);
r = await emitAround(overflowChats('Rg')); // turbulence: hull 100 -> 90
check('comfort regen setup: overflow drops hull to exactly 90', r.after.hullExact === 90 && r.after.overflows === 1,
  `hull=${r.after.hullExact}`);
s = await pollUntil(st => st.hullExact >= 90.9, 24, 250); // +1/s airborne
check('COMFORT effect: hull regens airborne 90 -> >=90.9 within ~1s',
  s.hullExact >= 90.9 && s.mode === 'comfort' && s.phase === 'flying',
  `hull=${s.hullExact} phase=${s.phase}`);

// ---- 4) cabin-energy boundaries 59 / 60 / 99 / 100 ----
await reset();
await emit([...pumps(9, 'P'), { type: 'comment', name: 'Chat1', text: 'charge it up!' }]); // 54+3=57
await emit([{ type: 'like', name: 'LiamL', count: 20 }]); // +2 energy after batch
s = await pollUntil(st => st.charge === 59, 24, 250);
check('boundary setup: energy exactly 59 (9 pumps + chat + 20 likes), no claim yet',
  s.charge === 59 && s.climbClaims === 0, `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'New1', text: 'CLIMB' }]);
check('CLIMB at 59 does not claim: pumps +6 to 65, hull untouched, no seat',
  r.after.charge === 65 && r.after.climbClaims === 0 && r.after.hull === 100 &&
  !r.after.passengers.includes('New1'),
  `charge=${r.after.charge} hull=${r.after.hull}`);
await reset();
await emit(overflowChats('Ov')); // hull 90, energy 0
await emit(pumps(10, 'Q')); // exactly 60
s = await state();
check('ten pumps charge energy to exactly 60, pumpers take no seat, earn no XP',
  s.charge === 60 && s.hull === 90 && s.passengers.length === 0 && !s.crewXP.Q0,
  `charge=${s.charge} hull=${s.hull}`);
r = await emitAround([{ type: 'comment', name: 'Vic', text: 'CLIMB' }]);
check('CLIMB claim at exactly 60: +8 hull (90->98), shield up, thrust boost, Vic boards, 10 XP',
  r.after.climbClaims === 1 && r.after.charge === 0 && r.after.hull === 98 &&
  r.after.shield === true && r.after.thrustBoostRemainingMs > 0 &&
  r.after.passengers.includes('Vic') && r.after.crewXP.Vic.xp === 10,
  `hull=${r.after.hull} shield=${r.after.shield}`);
await reset();
await emit(to99('R')); // 54+45=99
s = await state();
check('energy at 99 (claim-window edge), no turbulence yet', s.charge === 99 && s.overflows === 0,
  `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Wyn', text: 'CLIMB' }]);
check('CLIMB claim at 99: surge spent, shield up, Wyn boards, no turbulence',
  r.after.climbClaims === 1 && r.after.overflows === 0 && r.after.charge === 0 &&
  r.after.shield === true && r.after.passengers.includes('Wyn'),
  `claims=${r.after.climbClaims}`);
await reset();
await emit(to99('S')); // 99
r = await emitAround([{ type: 'comment', name: 'Zed', text: 'one more push!' }]); // chat +3 hits 102
check('energy hitting 100 unspent: TURBULENCE hull 100->90, V/S +230 (70 hull + 160 turbulence), flight safe',
  r.after.overflows === 1 && r.after.charge === 0 && r.after.hull === 90 &&
  r.after.vspeedFpm - r.before.vspeedFpm === 230 && r.after.climbClaims === 0 && !r.after.result,
  `hull=${r.after.hull} vspeed=${r.before.vspeedFpm}->${r.after.vspeedFpm}`);

// ---- 5) STORM CELL hazard: chant, evade, cooldown, expiry ----
await reset();
await emit([{ type: 'comment', name: 'AvaS', text: 'STORM' },
  { type: 'comment', name: 'BenS', text: 'STORM' },
  { type: 'comment', name: 'BenS', text: 'STORM' }]); // duplicate ignored
s = await state();
check('STORM x2 distinct (duplicate ignored): chant 2/3, no cell, chanters no seat/XP',
  s.chantVotes === 2 && s.hazards === 0 && s.hazardActive === false &&
  s.passengers.length === 0 && !s.crewXP.AvaS,
  `chant=${s.chantVotes}`);
await emit([{ type: 'comment', name: 'CleoS', text: 'STORM' }]); // 3rd starts it
s = await state();
check('3rd STORM starts the cell: hazard on, EVADE open 0/3, chant reset',
  s.hazards === 1 && s.hazardActive === true && s.evade === 0 && s.chantVotes === 0,
  `hazards=${s.hazards} evade=${s.evade}`);
await emit([{ type: 'comment', name: 'DaveS', text: 'STORM' }]);
s = await state();
check('STORM during the cell is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'AvaS', text: 'EVADE' },
  { type: 'comment', name: 'BenS', text: 'EVADE' },
  { type: 'comment', name: 'BenS', text: 'EVADE' }]); // duplicate ignored
s = await state();
check('EVADE x2 distinct (duplicate ignored): cell still on at 2/3, no seat from EVADE',
  s.hazardActive === true && s.evade === 2 && s.passengers.length === 0 && s.crewXP.AvaS.xp === 5,
  `evade=${s.evade}`);
await emit([{ type: 'comment', name: 'CleoS', text: 'EVADE' }]); // 3rd evades
s = await state();
check('3rd EVADE steers around the cell: +10 energy, cell spent, evaders +5 XP',
  s.evadeWins === 1 && s.hazardActive === false && s.evade === null &&
  s.charge === 10 && s.crewXP.CleoS.xp === 5,
  `charge=${s.charge}`);
await emit([{ type: 'comment', name: 'GinaS', text: 'STORM' },
  { type: 'comment', name: 'HankS', text: 'STORM' },
  { type: 'comment', name: 'IvyS', text: 'STORM' }]); // inside 20s cooldown
s = await state();
check('STORM chant inside cooldown is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await reset();
await emit([{ type: 'comment', name: 'AvaB', text: 'BOARD' },
  { type: 'comment', name: 'BenB', text: 'BOARD' },
  { type: 'comment', name: 'CleoB', text: 'BOARD' },
  ...pumps(4, 'U'), // energy 24
  { type: 'comment', name: 'AvaB', text: 'CRUISE' },
  { type: 'comment', name: 'BenB', text: 'CRUISE' },
  { type: 'comment', name: 'CleoB', text: 'COMFORT' },
  { type: 'comment', name: 'Xena', text: 'STORM' },
  { type: 'comment', name: 'Yuri', text: 'STORM' },
  { type: 'comment', name: 'Zoe', text: 'STORM' }]); // fresh names: engine dedupes repeats
s = await state();
check('expiry setup: 3 seated, energy 24, vote 2-1, storm cell incoming',
  s.charge === 24 && s.hazardActive === true && s.evade === 0 &&
  s.passengers.length === 3 && s.cruiseVotes === 2 && s.comfortVotes === 1,
  `charge=${s.charge} pax=${s.passengers}`);
const hazardChip = await page.evaluate(() => document.getElementById('d-context').textContent);
check('hazard strip chip shows EVADE 0/3 for the screenshot', /EVADE 0\/3/.test(hazardChip), hazardChip);
await page.screenshot({ path: path.join(OUT, '094-busy.png') });
s = await pollUntil(st => st.hazardWins === 1, 48, 250); // 8s counter window
check('storm expiry: bite costs hull 100->92 and energy 24->9, cell spent, no evade win',
  s.hazardWins === 1 && s.evadeWins === 0 && s.hazardActive === false &&
  s.charge === 9 && s.hull === 92,
  `charge=${s.charge} hull=${s.hull} hazardWins=${s.hazardWins}`);

// ---- 6) GOLDEN WINGS every 5 gifts + shield vs turbulence ----
await reset();
r = await emitAround([0, 1, 2, 3, 4].map(i => ({ type: 'gift', name: 'G' + i, coins: 10 })));
s = r.after;
check('5 small gifts: first -5 hull now, 4 queued, energy 30, GOLDEN WINGS pending',
  s.hull === 95 && s.pendingGifts === 4 && s.charge === 30 &&
  s.goldenPending === 1 && s.giftsSeen === 5 && s.passengers.join() === 'G0',
  `charge=${s.charge} pending=${s.goldenPending} hull=${s.hull}`);
r = await emitAround([{ type: 'comment', name: 'VicW', text: 'WINGS' }]);
s = r.after;
check('WINGS claims golden wings: shield up, +5 hull (95->100), VicW boards, 15 XP',
  s.wingsClaims === 1 && s.goldenPending === 0 && s.shield === true && s.hull === 100 &&
  s.passengers.includes('VicW') && s.crewXP.VicW.xp === 15 && s.thrustBoostRemainingMs > 0,
  `shield=${s.shield} hull=${s.hull}`);
await emit([{ type: 'comment', name: 'WynW', text: 'WINGS' }]); // nothing pending
s = await state();
check('WINGS with none pending is a no-op', s.wingsClaims === 1 && !s.crewXP.WynW,
  `claims=${s.wingsClaims}`);
s = await pollUntil(st => st.pendingGifts === 0, 32, 250); // queued damage drains
check('queued small gifts drain: hull 100->80, all 5 gifters seated + VicW',
  s.hull === 80 && s.passengers.length === 6 && s.charge === 30,
  `hull=${s.hull} pax=${s.passengers.length}`);
await emit(chats(23, 'Gw')); // +69 energy = 99
s = await state();
check('shield setup: energy 99, shield up, hull 80', s.charge === 99 && s.shield === true && s.hull === 80,
  `charge=${s.charge} hull=${s.hull}`);
r = await emitAround([{ type: 'comment', name: 'Xiu', text: 'shield melt!' }]); // chat +3 overflows into shield
check('turbulence: golden shield absorbs it (shield spent, hull untouched, flight safe)',
  r.after.overflows === 1 && r.after.shield === false && r.after.shieldedPenalties === 1 &&
  r.after.hull === 80 && r.after.charge === 0,
  `hull=${r.before.hull}->${r.after.hull}`);

// ---- 7) MAYDAY comeback: hull-critical, floored penalty, re-arm per flight ----
await reset();
s = await pollUntil(st => st.phase === 'flying', 24, 250);
await emit(chats(34 * 7, 'Md')); // 7 turbulences: hull 100 -> 30
s = await pollUntil(st => st.mayday === 0, 24, 250);
check('hull 30 airborne (<35): MAYDAY comeback opens, 7 turbulences, energy spent',
  s.hull === 30 && s.overflows === 7 && s.charge === 0 && s.mayday === 0 && s.maydayUsed === false,
  `hull=${s.hull} mayday=${s.mayday} phase=${s.phase}`);
await emit(overflowChats('Mf')); // hull 30 -> floored 25
s = await state();
check('turbulence at hull 30 floors at 25 (never kills outright), MAYDAY still open',
  s.hull === 25 && s.overflows === 8 && s.mayday === 0, `hull=${s.hull}`);
await emit(overflowChats('Mg')); // hull 25 -> stays 25
s = await state();
check('turbulence at hull 25 costs nothing more: floor holds, plane still in one piece',
  s.hull === 25 && s.overflows === 9 && s.mayday === 0, `hull=${s.hull} phase=${s.phase}`);
await emit([{ type: 'comment', name: 'AvaM', text: 'MAYDAY' },
  { type: 'comment', name: 'AvaM', text: 'MAYDAY' }, // duplicate ignored
  { type: 'comment', name: 'BenM', text: 'MAYDAY' }]);
s = await state();
check('MAYDAY x2 distinct (duplicate ignored): comeback still open at 2/3',
  s.mayday === 2 && s.maydayWins === 0 && s.crewXP.AvaM.xp === 10,
  `mayday=${s.mayday}`);
r = await emitAround([{ type: 'comment', name: 'CleoM', text: 'MAYDAY' }]); // 3rd answers
check('3rd MAYDAY emergency-repairs +25 hull (25->50), comeback spent for this flight',
  r.after.maydayWins === 1 && r.after.mayday === null && r.after.maydayUsed === true &&
  r.after.hull === 50 && r.after.crewXP.CleoM.xp === 10,
  `hull=${r.after.hull} maydayUsed=${r.after.maydayUsed}`);
s = await pollUntil(st => st.phase === 'boarding' && st.maydayUsed === false, 80, 250);
check('next flight boards: MAYDAY re-armed (maydayUsed false), hull restored',
  s.phase === 'boarding' && s.maydayUsed === false && s.hull === 100,
  `phase=${s.phase} hull=${s.hull} route=${s.route}`);
s = await pollUntil(st => st.phase === 'flying', 24, 250);
await emit(chats(34 * 7, 'Mr')); // hull -> 30 again on the new flight
s = await pollUntil(st => st.mayday === 0, 24, 250);
check('re-armed MAYDAY reopens on the new flight at hull 30',
  s.hull === 30 && s.mayday === 0 && s.maydayWins === 1,
  `hull=${s.hull} mayday=${s.mayday}`);
await emit([{ type: 'comment', name: 'DaveM', text: 'MAYDAY' },
  { type: 'comment', name: 'EveM', text: 'MAYDAY' },
  { type: 'comment', name: 'FayM', text: 'MAYDAY' }]);
s = await state();
check('second MAYDAY answers again: hull 30->55, wins 2, spent again',
  s.maydayWins === 2 && s.hull === 55 && s.maydayUsed === true,
  `hull=${s.hull} wins=${s.maydayWins}`);

// ---- 8) XP ranks persist across reload; reset clears ----
await reset();
await emit([{ type: 'comment', name: 'AvaX', text: 'CRUISE' }, // +2 XP
  { type: 'share', name: 'AvaX' },                             // +3 XP
  { type: 'follow', name: 'AvaX' }]);                          // +5 XP = 10 -> Cabin Crew
s = await state();
check('AvaX earns 10 XP and ranks up to Cabin Crew', s.crewXP.AvaX.xp === 10 && s.crewXP.AvaX.rank === 1 &&
  s.topCrew.name === 'AvaX' && s.topCrew.rank === 'Cabin Crew',
  `xp=${s.crewXP.AvaX.xp} rank=${s.topCrew.rank}`);
await page.reload({ waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (AvaX 10 XP Cabin Crew on top), energy fresh',
  s.crewXP.AvaX && s.crewXP.AvaX.xp === 10 && s.topCrew.name === 'AvaX' &&
  s.topCrew.rank === 'Cabin Crew' && s.charge === 0,
  `top=${JSON.stringify(s.topCrew)} charge=${s.charge}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('094-sky-pilot-crew'));
check('reset clears crew XP + localStorage', s.topCrew === null && stored === null,
  `stored=${stored}`);

// ---- 9) flood ----
await reset();
const flood = [];
for (let i = 0; i < 40; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: 'go pilot go ' + i });
for (let i = 0; i < 20; i++) flood.push({ type: 'comment', name: 'Crew' + i, text: 'BOARD' });
flood.push({ type: 'comment', name: 'Fan0', text: 'CRUISE' },
  { type: 'comment', name: 'Fan1', text: 'COMFORT' },
  { type: 'comment', name: 'Fan2', text: 'STORM' },
  { type: 'comment', name: 'Fan3', text: 'STORM' },
  { type: 'gift', name: 'Fan0', coins: 10 },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'like', name: 'Fan0', count: 100 },
  { type: 'share', name: 'Fan0' },
  { type: 'follow', name: 'Fan2' });
await emit(flood);
s = await pollUntil(st => st.totalLikes === 100 && st.pendingGifts === 0 && st.charge === 54, 24, 250);
check('flood survived, depth state sane (energy 54, 22 seated, votes 1-1, chant 2/3, hull repaired 100)',
  s.charge === 54 && s.passengers.length === 22 &&
  s.cruiseVotes === 1 && s.comfortVotes === 1 && s.chantVotes === 2 && s.mode === null &&
  s.totalGifts === 2 && s.totalLikes === 100 && s.hull === 100 && s.overflows === 1,
  `charge=${s.charge} pax=${s.passengers.length} votes=${s.cruiseVotes}-${s.comfortVotes} chant=${s.chantVotes} hull=${s.hull} mode=${s.mode}`);
await page.screenshot({ path: path.join(OUT, '094-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '094-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-094: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
