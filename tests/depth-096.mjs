// Depth proof for 096-football-cup: node tests/depth-096.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (crowd ROAR OLE claim 60-99 = claimer team +20% conversion
// 15s / 100 pitch invasion wipes leader momentum + -15% dip, goals safe,
// ATTACK/DEFEND first-to-3 tactic vote with real conversion deltas, STREAKER
// chant x3 vs STEWARD x3 + expiry bite, RALLY x3 trailing-by-2 comeback
// re-armed per match, GOLDEN BOOT every 5 gifts +shield+free star run, Fan
// XP ranks persisted in localStorage), normal BRAZIL/FRANCE join/lock,
// gift-tier runs, like momentum, follow/share/join flow unchanged (depth
// words intercepted before team joins and never join/chant themselves; only
// a successful OLE/BOOT benefit auto-backs the smaller team), 0 pageerrors,
// screenshots tests/screenshots/depth/096-*.png. Exact accounting uses sync
// before/after snapshots so queued runs cannot interleave.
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
const URL1 = `http://127.0.0.1:${port}/games/096-football-cup/?sim=1`;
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
const pumps = (n, pfx) => Array.from({ length: n }, (_, i) => ({ type: 'comment', name: pfx + i, text: 'OLE' }));
// charge to exactly 99 without OLE claim (it would claim at >=60):
// 9 pumps 54 + 3 large gifts 42 + chat 3
const to99 = pfx => [...pumps(9, pfx),
  { type: 'gift', name: pfx + 'Big1', coins: 999 }, { type: 'gift', name: pfx + 'Big2', coins: 999 },
  { type: 'gift', name: pfx + 'Big3', coins: 999 },
  { type: 'comment', name: pfx + 'Chat', text: 'almost there ' + pfx }];

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: play 0-0, roar 0, no votes/mode/streaker/rally/boot/shield/XP, periodic streaker armed',
  s.phase === 'play' && s.score.a === 0 && s.score.b === 0 && s.charge === 0 && s.oleClaims === 0 &&
  s.attackVotes === 0 && s.defendVotes === 0 && s.mode === null && s.goldenPending === 0 &&
  s.rally === null && s.shield === false && s.chantVotes === 0 && s.topFan === null &&
  s.hazards === 0 && s.hazardInMs > 0 && s.hazardInMs <= 50000 &&
  s.depthDelta.a === 0 && s.depthDelta.b === 0,
  `charge=${s.charge} mode=${s.mode} hazardInMs=${s.hazardInMs}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#fc-header'),
    scene: r('#fc-scene'), cta: document.getElementById('fc-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE 48px row, below header, above scene, scene 966px (unchanged)',
  rects.strip.height === 48 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 965 && rects.scene.height <= 967,
  JSON.stringify(rects));
check('CTA teaches OLE/STEWARD/BOOT', /OLE/.test(rects.cta) && /STEWARD/.test(rects.cta) && /BOOT/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '096-idle.png') });

// ---- 2) inactive depth words join/chant nobody; normal flow exact ----
await reset();
let r = await emitAround([
  { type: 'comment', name: 'Cleo', text: 'STEWARD' },
  { type: 'comment', name: 'Dan', text: 'RALLY' },
  { type: 'comment', name: 'Eve', text: 'BOOT' },
]);
s = r.after;
check('STEWARD/RALLY/BOOT with nothing active: no team join, no charge/XP/shield',
  Object.keys(s.sides).length === 0 && s.charge === 0 && s.stewardWins === 0 && s.rallyWins === 0 &&
  s.bootClaims === 0 && !s.fanXP.Cleo && !s.fanXP.Dan && !s.fanXP.Eve,
  `sides=${JSON.stringify(s.sides)} charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Hank', text: 'ole please' }]); // not exact-match
s = r.after;
check('"ole please" is not a command: plain chat roar +3, 1 XP, no join/claim',
  s.charge === 3 && s.oleClaims === 0 && !s.sides.Hank && s.fanXP.Hank.xp === 1,
  `charge=${s.charge}`);
await reset();
r = await emitAround([
  { type: 'comment', name: 'Ava', text: 'BRAZIL' },   // joins a
  { type: 'comment', name: 'Ava', text: 'FRANCE' },   // locked mid-match
  { type: 'comment', name: 'Ben', text: 'FRANCE' },   // joins b
  { type: 'gift', name: 'Cleo', coins: 10 },           // small run, auto a (tie), roar +6
  { type: 'gift', name: 'Dan', coins: 199 },           // medium star run, auto b, roar +10
  { type: 'gift', name: 'Eve', coins: 999 },           // large penalty run, auto a, roar +14
  { type: 'follow', name: 'Fay' },                     // auto b, roar +5
  { type: 'share', name: 'Gil' },                      // crowd wave, roar +5, no join
  { type: 'join', name: 'Hal' },                       // prompt only
]);
s = r.after;
check('join/lock/auto-back gift runs/follow/share/join unchanged: roar 40 exact, 2 runs queued',
  s.sides.Ava === 'a' && s.sides.Ben === 'b' && s.sides.Cleo === 'a' && s.sides.Dan === 'b' &&
  s.sides.Eve === 'a' && s.sides.Fay === 'b' && !s.sides.Gil && !s.sides.Hal &&
  s.charge === 40 && s.giftsSeen === 3 && s.totalGifts === 3 && s.pendingRuns === 2 &&
  s.fanXP.Cleo.xp === 5 && s.fanXP.Dan.xp === 8 && s.fanXP.Eve.xp === 20 &&
  s.fanXP.Fay.xp === 5 && s.fanXP.Gil.xp === 3,
  `charge=${s.charge} pending=${s.pendingRuns} sides=${JSON.stringify(s.sides)}`);

// ---- 3) ATTACK/DEFEND tactic vote: switchable, first to 3, deltas real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'ATTACK' },
  { type: 'comment', name: 'Ben', text: 'defend' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'ATTACK' }]);
s = await state();
check('ATTACK leading 2-1 but under 3: no tactic, voters +2 XP, no join/charge',
  s.mode === null && s.attackVotes === 2 && s.defendVotes === 1 && s.fanXP.Ava.xp === 2 &&
  s.charge === 0 && Object.keys(s.sides).length === 0 && s.depthDelta.a === 0,
  `mode=${s.mode} votes=${s.attackVotes}-${s.defendVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'DEFEND' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'DEFEND' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no tactic, no double XP',
  s.mode === null && s.attackVotes === 1 && s.defendVotes === 2 && s.fanXP.Cleo.xp === 2,
  `votes=${s.attackVotes}-${s.defendVotes}`);
await emit([{ type: 'comment', name: 'Dave', text: 'ATTACK' },
  { type: 'comment', name: 'Eve', text: 'ATTACK' }]); // ATTACK reaches 3
s = await state();
check('first to 3: ATTACK tactic ~45s, votes reset, both teams +10% conversion, no joins',
  s.mode === 'attack' && s.modeRemainingMs > 40000 && s.attackVotes === 0 && s.defendVotes === 0 &&
  s.depthDelta.a === 0.1 && s.depthDelta.b === 0.1 && Object.keys(s.sides).length === 0,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)}`);
await emit([{ type: 'like', name: 'Ava', count: 50 }]); // momentum 50 for a + roar +5
s = await pollUntil(st => st.charge === 5 && st.momentum.a === 50, 24, 250); // 500ms like batch (totalLikes counts instantly)
check('50 likes: momentum 50 (no surge yet), roar +5 (likes raise the roar), liker auto-joined a',
  s.totalLikes === 50 && s.momentum.a === 50 && s.charge === 5 && s.sides.Ava === 'a',
  `likes=${s.totalLikes} mom=${JSON.stringify(s.momentum)} charge=${s.charge}`);
await emit([{ type: 'comment', name: 'Fay', text: 'DEFEND' },
  { type: 'comment', name: 'Gil', text: 'DEFEND' },
  { type: 'comment', name: 'Hal', text: 'DEFEND' }]); // fresh vote replaces ATTACK
s = await state();
check('fresh vote first to 3: DEFEND tactic replaces ATTACK, both teams -10% conversion',
  s.mode === 'defend' && s.modeRemainingMs > 40000 &&
  s.depthDelta.a === -0.1 && s.depthDelta.b === -0.1,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)}`);

// ---- 4) roar boundaries 59 / 60 / 99 / 100 ----
await reset();
await emit([...pumps(9, 'P'), { type: 'comment', name: 'Chat1', text: 'raise the roof!' }]); // 54+3=57
await emit([{ type: 'like', name: 'Liam', count: 20 }]); // +2 roar after batch
s = await pollUntil(st => st.charge === 59, 24, 250);
check('boundary setup: roar exactly 59 (9 pumps + chat + 20 likes), no claim yet',
  s.charge === 59 && s.oleClaims === 0, `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'New1', text: 'OLE' }]);
check('OLE at 59 does not claim: pumps +6 to 65, no join, no conversion boost',
  r.after.charge === 65 && r.after.oleClaims === 0 && !r.after.sides.New1 &&
  r.after.depthDelta.a === 0 && r.after.depthDelta.b === 0,
  `charge=${r.after.charge}`);
await reset();
await emit(pumps(10, 'Q')); // exactly 60
s = await state();
check('ten pumps raise roar to exactly 60, pumpers join no team, earn no XP',
  s.charge === 60 && Object.keys(s.sides).length === 0 && !s.fanXP.Q0, `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Vic', text: 'OLE' }]);
check('OLE claim at exactly 60: BRAZIL +20% for 15s, roar spent, Vic auto-backs a, 10 XP',
  r.after.oleClaims === 1 && r.after.charge === 0 && r.after.roarTeam === 'a' &&
  r.after.roarRemainingMs > 14000 && r.after.depthDelta.a === 0.2 && r.after.depthDelta.b === 0 &&
  r.after.sides.Vic === 'a' && r.after.fanXP.Vic.xp === 10,
  `delta=${JSON.stringify(r.after.depthDelta)} roarTeam=${r.after.roarTeam}`);
await reset();
await emit(to99('R')); // 54+42+3=99
s = await state();
check('roar at 99 (claim-window edge), no invasion yet', s.charge === 99 && s.overflows === 0,
  `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Wyn', text: 'OLE' }]);
check('OLE claim at 99: FRANCE (smaller team) +20%, roar spent, no invasion',
  r.after.oleClaims === 1 && r.after.overflows === 0 && r.after.charge === 0 &&
  r.after.roarTeam === 'b' && r.after.depthDelta.b === 0.2 && r.after.sides.Wyn === 'b',
  `roarTeam=${r.after.roarTeam} delta=${JSON.stringify(r.after.depthDelta)}`);
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'BRAZIL' },
  { type: 'like', name: 'Ava', count: 50 }]); // momentum a 50, roar +5
s = await pollUntil(st => st.charge === 5 && st.momentum.a === 50, 24, 250);
r = await emitAround([...pumps(9, 'S'),
  { type: 'gift', name: 'SBig1', coins: 999 }, { type: 'gift', name: 'SMed1', coins: 199 },
  { type: 'gift', name: 'SSml', coins: 10 },
  { type: 'comment', name: 'Zed', text: 'one more push!' },
  { type: 'gift', name: 'SMed2', coins: 199 }]); // 5+54+14+10+6+3=92, +10 crosses 100
check('roar hitting 100 unspent: PITCH INVASION, leader momentum wiped, -15% dip, goals safe',
  r.after.overflows === 1 && r.after.charge === 0 && r.after.dipTeam === 'a' &&
  r.after.momentum.a === 0 && r.after.depthDelta.a === -0.15 &&
  r.after.score.a === r.before.score.a && r.after.score.b === r.before.score.b &&
  r.after.oleClaims === 0,
  `dip=${r.after.dipTeam} mom=${JSON.stringify(r.after.momentum)} score=${JSON.stringify(r.after.score)}`);

// ---- 5) STREAKER hazard: chant, steward, cooldown, expiry ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'STREAKER' },
  { type: 'comment', name: 'Ben', text: 'STREAKER' },
  { type: 'comment', name: 'Ben', text: 'STREAKER' }]); // duplicate ignored
s = await state();
check('STREAKER x2 distinct (duplicate ignored): chant 2/3, no streaker, chanters no join/XP',
  s.chantVotes === 2 && s.hazards === 0 && s.hazardActive === false &&
  Object.keys(s.sides).length === 0 && !s.fanXP.Ava,
  `chant=${s.chantVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'STREAKER' }]); // 3rd starts it
s = await state();
check('3rd STREAKER starts the hazard: streaker on, STEWARD open 0/3, chant reset',
  s.hazards === 1 && s.hazardActive === true && s.steward === 0 && s.chantVotes === 0,
  `hazards=${s.hazards} steward=${s.steward}`);
await emit([{ type: 'comment', name: 'Dave', text: 'STREAKER' }]);
s = await state();
check('STREAKER during the hazard is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'Ava', text: 'STEWARD' },
  { type: 'comment', name: 'Ben', text: 'STEWARD' },
  { type: 'comment', name: 'Ben', text: 'STEWARD' }]); // duplicate ignored
s = await state();
check('STEWARD x2 distinct (duplicate ignored): streaker still on at 2/3, no join from STEWARD',
  s.hazardActive === true && s.steward === 2 && Object.keys(s.sides).length === 0 && s.fanXP.Ava.xp === 5,
  `steward=${s.steward}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'STEWARD' }]); // 3rd clears
s = await state();
check('3rd STEWARD clears the pitch: +10 roar, hazard spent, stewards +5 XP',
  s.stewardWins === 1 && s.hazardActive === false && s.steward === null &&
  s.charge === 10 && s.fanXP.Cleo.xp === 5,
  `charge=${s.charge}`);
await emit([{ type: 'comment', name: 'Dave', text: 'STREAKER' },
  { type: 'comment', name: 'Eve', text: 'STREAKER' },
  { type: 'comment', name: 'Fay', text: 'STREAKER' }]); // inside 20s cooldown
s = await state();
check('STREAKER chant inside cooldown is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'BRAZIL' },
  { type: 'like', name: 'Ava', count: 50 }]); // momentum a 50, roar +5
s = await pollUntil(st => st.charge === 5 && st.momentum.a === 50, 24, 250);
await emit(pumps(4, 'U')); // roar 5+24=29
await emit([{ type: 'comment', name: 'Xena', text: 'STREAKER' },
  { type: 'comment', name: 'Yuri', text: 'STREAKER' },
  { type: 'comment', name: 'Zoe', text: 'STREAKER' }]); // fresh names: engine dedupes repeats
s = await state();
check('expiry setup: roar 29, momentum a 50, streaker incoming',
  s.charge === 29 && s.momentum.a === 50 && s.hazardActive === true && s.steward === 0,
  `charge=${s.charge} mom=${JSON.stringify(s.momentum)}`);
const hazardChip = await page.evaluate(() => document.getElementById('d-context').textContent);
check('hazard strip chip shows STEWARD 0/3 for the screenshot', /STEWARD 0\/3/.test(hazardChip), hazardChip);
await page.screenshot({ path: path.join(OUT, '096-busy.png') });
s = await pollUntil(st => st.hazardWins === 1, 48, 250); // 8s counter window
check('streaker expiry: bite costs roar 29->14, momentum a halved 50->25, hazard spent',
  s.hazardWins === 1 && s.stewardWins === 0 && s.hazardActive === false &&
  s.charge === 14 && s.momentum.a === 25,
  `charge=${s.charge} mom=${JSON.stringify(s.momentum)} hazardWins=${s.hazardWins}`);

// ---- 6) GOLDEN BOOT every 5 gifts + shield vs invasion ----
await reset();
r = await emitAround([0, 1, 2, 3, 4].map(i => ({ type: 'gift', name: 'G' + i, coins: 10 })));
s = r.after;
check('5 small gifts: roar 30, GOLDEN BOOT pending, runs queued not dropped',
  s.charge === 30 && s.goldenPending === 1 && s.giftsSeen === 5 && s.pendingRuns >= 4,
  `charge=${s.charge} pending=${s.goldenPending} runs=${s.pendingRuns}`);
r = await emitAround([{ type: 'comment', name: 'Vic', text: 'BOOT' }]);
s = r.after;
check('BOOT claims golden boot: shield up, free star run queued, Vic auto-backs b, 15 XP',
  s.bootClaims === 1 && s.goldenPending === 0 && s.shield === true && s.freeRuns === 1 &&
  s.pendingRuns === r.before.pendingRuns + 1 && s.sides.Vic === 'b' && s.fanXP.Vic.xp === 15,
  `shield=${s.shield} freeRuns=${s.freeRuns} runs=${s.pendingRuns}`);
await emit([{ type: 'comment', name: 'Wyn', text: 'BOOT' }]); // nothing pending
s = await state();
check('BOOT with none pending is a no-op', s.bootClaims === 1 && !s.fanXP.Wyn && !s.sides.Wyn,
  `claims=${s.bootClaims}`);
await emit([{ type: 'gift', name: 'VBig1', coins: 999 }, { type: 'gift', name: 'VBig2', coins: 999 },
  { type: 'gift', name: 'VBig3', coins: 999 }, { type: 'gift', name: 'VMed', coins: 199 },
  { type: 'gift', name: 'VSml', coins: 10 }, { type: 'share', name: 'VShare' },
  { type: 'follow', name: 'VFollow' }]); // 30+42+10+6+5+5=98
await emit([{ type: 'like', name: 'VLike', count: 10 }]); // +1 roar = 99
s = await pollUntil(st => st.charge === 99, 24, 250);
check('shield setup: roar 99, shield up', s.charge === 99 && s.shield === true, `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Xiu', text: 'shield invasion!' }]); // chat +3 invades into shield
check('invasion: golden shield absorbs it (shield spent, no dip, no momentum wipe)',
  r.after.overflows === 1 && r.after.shield === false && r.after.shieldedPenalties === 1 &&
  r.after.dipTeam === null && r.after.charge === 0 &&
  r.after.momentum.a === r.before.momentum.a && r.after.momentum.b === r.before.momentum.b,
  `dip=${r.after.dipTeam} mom=${JSON.stringify(r.after.momentum)}`);

// ---- 7) RALLY comeback: trailing by 2, target lock, re-arm per match ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'BRAZIL' },
  { type: 'comment', name: 'Ben', text: 'FRANCE' },
  { type: 'gift', name: 'Ava', coins: 999 },
  { type: 'gift', name: 'Ava', coins: 999 }]); // two guaranteed Brazil goals
s = await pollUntil(st => st.score.a >= 2 && st.rally !== null, 40, 250);
check('BRAZIL lead by 2: RALLY comeback opens locked on FRANCE',
  s.score.a - s.score.b >= 2 && s.rally === 0 && s.rallyTeam === 'b' && s.rallyUsed === false,
  `score=${JSON.stringify(s.score)} rally=${s.rally}->${s.rallyTeam}`);
const matchBefore = s.matchNumber;
await emit([{ type: 'comment', name: 'Ava', text: 'RALLY' },
  { type: 'comment', name: 'Ava', text: 'RALLY' }, // duplicate ignored
  { type: 'comment', name: 'Ben', text: 'RALLY' }]);
s = await state();
check('RALLY x2 distinct (duplicate ignored): comeback still open at 2/3, voters +10 XP',
  s.rally === 2 && s.rallyWins === 0 && s.fanXP.Ava.xp >= 10,
  `rally=${s.rally} avaXP=${s.fanXP.Ava && s.fanXP.Ava.xp}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'RALLY' }]); // 3rd rallies
s = await state();
check('3rd RALLY lifts FRANCE: +20% conversion, free star run, spent for this match',
  s.rallyWins === 1 && s.rally === null && s.rallyUsed === true &&
  s.rallyBoostTeam === 'b' && s.depthDelta.b === 0.2 && s.freeRuns === 1 &&
  s.fanXP.Cleo.xp === 10 && !s.sides.Cleo,
  `delta=${JSON.stringify(s.depthDelta)} freeRuns=${s.freeRuns}`);
s = await pollUntil(st => st.matchNumber > matchBefore && st.phase === 'play', 100, 250);
check('next match kickoff: RALLY re-armed (rallyUsed false)',
  s.matchNumber > matchBefore && s.phase === 'play' && s.rallyUsed === false,
  `match=${s.matchNumber} phase=${s.phase} rallyUsed=${s.rallyUsed}`);
await emit([{ type: 'comment', name: 'Ava', text: 'BRAZIL' },
  { type: 'gift', name: 'Ava', coins: 999 },
  { type: 'gift', name: 'Ava', coins: 999 }]);
s = await pollUntil(st => st.score.a >= 2 && st.rally !== null, 40, 250);
check('re-armed RALLY reopens when BRAZIL lead by 2 again',
  s.score.a >= 2 && s.rally === 0 && s.rallyTeam === 'b',
  `score=${JSON.stringify(s.score)} rally=${s.rally}->${s.rallyTeam}`);

// ---- 8) XP ranks persist across reload; reset clears ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'ATTACK' },  // +2 XP
  { type: 'share', name: 'Ava' },                              // +3 XP
  { type: 'follow', name: 'Ava' }]);                           // +5 XP = 10 -> Fan Crew
s = await state();
check('Ava earns 10 XP and ranks up to Fan Crew', s.fanXP.Ava.xp === 10 && s.fanXP.Ava.rank === 1 &&
  s.topFan.name === 'Ava' && s.topFan.rank === 'Fan Crew',
  `xp=${s.fanXP.Ava.xp} rank=${s.topFan.rank}`);
await page.reload({ waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: fan XP restored from localStorage (Ava 10 XP Fan Crew on top), roar fresh',
  s.fanXP.Ava && s.fanXP.Ava.xp === 10 && s.topFan.name === 'Ava' &&
  s.topFan.rank === 'Fan Crew' && s.charge === 0,
  `top=${JSON.stringify(s.topFan)} charge=${s.charge}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('096-football-cup-fans'));
check('reset clears fan XP + localStorage', s.topFan === null && stored === null,
  `stored=${stored}`);

// ---- 9) flood ----
await reset();
const flood = [];
for (let i = 0; i < 40; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: 'go cup go ' + i });
for (let i = 0; i < 10; i++) flood.push({ type: 'comment', name: 'CrewA' + i, text: 'BRAZIL' });
for (let i = 0; i < 10; i++) flood.push({ type: 'comment', name: 'CrewB' + i, text: 'FRANCE' });
flood.push({ type: 'comment', name: 'Fan0', text: 'ATTACK' },
  { type: 'comment', name: 'Fan1', text: 'DEFEND' },
  { type: 'comment', name: 'Fan2', text: 'STREAKER' },
  { type: 'comment', name: 'Fan3', text: 'STREAKER' },
  { type: 'gift', name: 'Fan0', coins: 10 },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'like', name: 'Fan0', count: 100 },
  { type: 'share', name: 'Fan0' },
  { type: 'follow', name: 'Fan2' });
await emit(flood);
s = await pollUntil(st => st.totalLikes === 100, 24, 250); // like batch lands
check('flood survived, depth state sane (roar <100, 22 sided fans, votes 1-1, chant 2/3)',
  s.charge >= 0 && s.charge < 100 && Object.keys(s.sides).length === 22 &&
  s.attackVotes === 1 && s.defendVotes === 1 && s.chantVotes === 2 && s.mode === null &&
  s.totalGifts === 2 && s.totalLikes === 100,
  `charge=${s.charge} sides=${Object.keys(s.sides).length} votes=${s.attackVotes}-${s.defendVotes} chant=${s.chantVotes} gifts=${s.totalGifts} likes=${s.totalLikes} mode=${s.mode}`);
await page.screenshot({ path: path.join(OUT, '096-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '096-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-096: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
