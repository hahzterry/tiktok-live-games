// Depth proof for 099-penalty: node tests/depth-099.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (spot ROAR TOPBIN claim 60-99 = claimer side +20% goal
// chance 15s / 100 keeper-reads-the-room wipes momentum + -15% dip on the
// leader, goals/queue safe, POWER/GLOVES first-to-3 tactic vote with real
// goal-chance deltas, LASER chant x3 vs SHADE x3 + expiry bite, RALLY x3
// trailing-by-2 comeback re-armed per shootout, GOLDEN BALL every 5 gifts
// +shield+free golden kick, Fan XP ranks persisted in localStorage), normal
// RED/BLUE declare, gift-tier kicks, KICK/share/follow free kicks, like
// momentum, join flow unchanged (depth words intercepted before RED/BLUE/KICK
// and never declare/kick/chant themselves; only a successful TOPBIN/GOLD
// benefit auto-declares the smaller side), 0 pageerrors, screenshots
// tests/screenshots/depth/099-*.png. Exact accounting uses sync before/after
// snapshots so queued kicks cannot interleave.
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
const URL1 = `http://127.0.0.1:${port}/games/099-penalty/?sim=1`;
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
const pumps = (n, pfx) => Array.from({ length: n }, (_, i) => ({ type: 'comment', name: pfx + i, text: 'TOPBIN' }));
// charge to exactly 99 without TOPBIN claim (it would claim at >=60):
// 9 pumps 54 + 3 large gifts 42 + chat 3
const to99 = pfx => [...pumps(9, pfx),
  { type: 'gift', name: pfx + 'Big1', coins: 999 }, { type: 'gift', name: pfx + 'Big2', coins: 999 },
  { type: 'gift', name: pfx + 'Big3', coins: 999 },
  { type: 'comment', name: pfx + 'Chat', text: 'almost there ' + pfx }];

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: playing 0-0, roar 0, no votes/mode/laser/rally/gold/shield/XP, periodic laser armed',
  s.phase === 'playing' && s.goals.red === 0 && s.goals.blue === 0 && s.charge === 0 && s.topbinClaims === 0 &&
  s.powerVotes === 0 && s.glovesVotes === 0 && s.mode === null && s.goldenPending === 0 &&
  s.rally === null && s.shield === false && s.chantVotes === 0 && s.topFan === null &&
  s.hazards === 0 && s.hazardInMs > 0 && s.hazardInMs <= 50000 &&
  s.depthDelta.red === 0 && s.depthDelta.blue === 0 && s.queueLength === 0,
  `charge=${s.charge} mode=${s.mode} hazardInMs=${s.hazardInMs}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#pn-header'),
    scene: r('#pn-scene'), cta: document.getElementById('pn-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE 48px row, below header, above scene, scene 898px (unchanged)',
  rects.strip.height === 48 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 897 && rects.scene.height <= 899,
  JSON.stringify(rects));
check('CTA teaches TOPBIN/SHADE/GOLD', /TOPBIN/.test(rects.cta) && /SHADE/.test(rects.cta) && /GOLD/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '099-idle.png') });

// ---- 2) inactive depth words declare/kick nobody; normal flow exact ----
await reset();
let r = await emitAround([
  { type: 'comment', name: 'Cleo', text: 'SHADE' },
  { type: 'comment', name: 'Dan', text: 'RALLY' },
  { type: 'comment', name: 'Eve', text: 'GOLD' },
]);
s = r.after;
check('SHADE/RALLY/GOLD with nothing active: no declare, no kick, no charge/XP/shield',
  Object.keys(s.declared).length === 0 && s.queueLength === 0 && s.charge === 0 &&
  s.shadeWins === 0 && s.rallyWins === 0 && s.goldClaims === 0 &&
  !s.fanXP.Cleo && !s.fanXP.Dan && !s.fanXP.Eve,
  `declared=${JSON.stringify(s.declared)} charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Hank', text: 'topbin please' }]); // not exact-match
s = r.after;
check('"topbin please" is not a command: plain chat roar +3, 1 XP, no declare/kick/claim',
  s.charge === 3 && s.topbinClaims === 0 && !s.declared.Hank && s.queueLength === 0 && s.fanXP.Hank.xp === 1,
  `charge=${s.charge}`);
await reset();
r = await emitAround([
  { type: 'comment', name: 'Ava', text: 'RED' },     // declares red
  { type: 'comment', name: 'Ava', text: 'BLUE' },    // re-declares blue
  { type: 'comment', name: 'Ben', text: 'BLUE' },    // declares blue
  { type: 'gift', name: 'Cleo', coins: 10 },          // small kick, auto red, roar +6
  { type: 'gift', name: 'Dan', coins: 199 },          // medium kick, auto blue, roar +10
  { type: 'gift', name: 'Eve', coins: 999 },          // large kick, auto red, roar +14
  { type: 'comment', name: 'Liam', text: 'KICK' },    // free kick, auto blue
  { type: 'share', name: 'Ivy' },                     // free kick red, roar +5
  { type: 'follow', name: 'Kai' },                    // free kick blue, roar +5
  { type: 'join', name: 'Hal' },                      // prompt only
]);
s = r.after;
check('declare/re-declare/auto-side gift+KICK+share+follow kicks/join unchanged: roar 40 exact, 5 queued + 1 current',
  s.declared.Ava === 'blue' && s.declared.Ben === 'blue' && s.declared.Cleo === 'red' &&
  s.declared.Dan === 'blue' && s.declared.Eve === 'red' && s.declared.Liam === 'blue' &&
  s.declared.Ivy === 'red' && s.declared.Kai === 'blue' && !s.declared.Hal &&
  s.charge === 40 && s.giftsSeen === 3 && s.totalGifts === 3 && s.queueLength === 5 &&
  s.currentKicker === 'Cleo' &&
  s.fanXP.Cleo.xp === 5 && s.fanXP.Dan.xp === 8 && s.fanXP.Eve.xp === 20 &&
  s.fanXP.Ivy.xp === 3 && s.fanXP.Kai.xp === 5,
  `charge=${s.charge} queue=${s.queueLength} declared=${JSON.stringify(s.declared)}`);

// ---- 3) POWER/GLOVES tactic vote: switchable, first to 3, deltas real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'POWER' },
  { type: 'comment', name: 'Ben', text: 'gloves' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'POWER' }]);
s = await state();
check('POWER leading 2-1 but under 3: no tactic, voters +2 XP, no declare/kick/charge',
  s.mode === null && s.powerVotes === 2 && s.glovesVotes === 1 && s.fanXP.Ava.xp === 2 &&
  s.charge === 0 && Object.keys(s.declared).length === 0 && s.queueLength === 0 && s.depthDelta.red === 0,
  `mode=${s.mode} votes=${s.powerVotes}-${s.glovesVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'GLOVES' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'GLOVES' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no tactic, no double XP',
  s.mode === null && s.powerVotes === 1 && s.glovesVotes === 2 && s.fanXP.Cleo.xp === 2,
  `votes=${s.powerVotes}-${s.glovesVotes}`);
await emit([{ type: 'comment', name: 'Dave', text: 'POWER' },
  { type: 'comment', name: 'Eve', text: 'POWER' }]); // POWER reaches 3
s = await state();
check('first to 3: POWER tactic ~45s, votes reset, both sides +10% goal chance, no declares',
  s.mode === 'power' && s.modeRemainingMs > 40000 && s.powerVotes === 0 && s.glovesVotes === 0 &&
  s.depthDelta.red === 0.1 && s.depthDelta.blue === 0.1 && Object.keys(s.declared).length === 0,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)}`);
await emit([{ type: 'like', name: 'Ava', count: 100 }]); // momentum charged + roar +10
s = await pollUntil(st => st.charge === 10 && st.momentumReady === true, 24, 250); // 500ms like batch
check('100 likes: momentum ready (+10% next kick), roar +10 (likes raise the roar)',
  s.totalLikes === 100 && s.momentumReady === true && s.charge === 10,
  `likes=${s.totalLikes} ready=${s.momentumReady} charge=${s.charge}`);
await emit([{ type: 'comment', name: 'Fay', text: 'GLOVES' },
  { type: 'comment', name: 'Gil', text: 'GLOVES' },
  { type: 'comment', name: 'Hal', text: 'GLOVES' }]); // fresh vote replaces POWER
s = await state();
check('fresh vote first to 3: GLOVES tactic replaces POWER, both sides -10% goal chance',
  s.mode === 'gloves' && s.modeRemainingMs > 40000 &&
  s.depthDelta.red === -0.1 && s.depthDelta.blue === -0.1,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)}`);

// ---- 4) roar boundaries 59 / 60 / 99 / 100 ----
await reset();
await emit([...pumps(9, 'P'), { type: 'comment', name: 'Chat1', text: 'raise the roof!' }]); // 54+3=57
await emit([{ type: 'like', name: 'Liam', count: 20 }]); // +2 roar after batch
s = await pollUntil(st => st.charge === 59, 24, 250);
check('boundary setup: roar exactly 59 (9 pumps + chat + 20 likes), no claim yet',
  s.charge === 59 && s.topbinClaims === 0 && s.momentumLikes === 20, `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'New1', text: 'TOPBIN' }]);
check('TOPBIN at 59 does not claim: pumps +6 to 65, no declare/kick, no goal-chance boost',
  r.after.charge === 65 && r.after.topbinClaims === 0 && !r.after.declared.New1 &&
  r.after.queueLength === 0 && r.after.depthDelta.red === 0 && r.after.depthDelta.blue === 0,
  `charge=${r.after.charge}`);
await reset();
await emit(pumps(10, 'Q')); // exactly 60
s = await state();
check('ten pumps raise roar to exactly 60, pumpers declare no side, queue no kick, earn no XP',
  s.charge === 60 && Object.keys(s.declared).length === 0 && s.queueLength === 0 && !s.fanXP.Q0,
  `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Vic', text: 'TOPBIN' }]);
check('TOPBIN claim at exactly 60: RED +20% for 15s, roar spent, Vic auto-declares red, 10 XP, no kick queued',
  r.after.topbinClaims === 1 && r.after.charge === 0 && r.after.roarSide === 'red' &&
  r.after.roarRemainingMs > 14000 && r.after.depthDelta.red === 0.2 && r.after.depthDelta.blue === 0 &&
  r.after.declared.Vic === 'red' && r.after.fanXP.Vic.xp === 10 && r.after.queueLength === 0,
  `delta=${JSON.stringify(r.after.depthDelta)} roarSide=${r.after.roarSide}`);
await reset();
await emit(to99('R')); // 54+42+3=99
s = await state();
check('roar at 99 (claim-window edge), no keeper mind-game yet', s.charge === 99 && s.overflows === 0,
  `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Wyn', text: 'TOPBIN' }]);
check('TOPBIN claim at 99: BLUE (smaller side) +20%, roar spent, no overflow',
  r.after.topbinClaims === 1 && r.after.overflows === 0 && r.after.charge === 0 &&
  r.after.roarSide === 'blue' && r.after.depthDelta.blue === 0.2 && r.after.declared.Wyn === 'blue',
  `roarSide=${r.after.roarSide} delta=${JSON.stringify(r.after.depthDelta)}`);
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'RED' },
  { type: 'like', name: 'Ava', count: 50 }]); // momentum likes 50, roar +5
s = await pollUntil(st => st.charge === 5 && st.momentumLikes === 50, 24, 250);
r = await emitAround([...pumps(9, 'S'),
  { type: 'gift', name: 'SBig1', coins: 999 }, { type: 'gift', name: 'SBig2', coins: 999 },
  { type: 'comment', name: 'Zed', text: 'one more push!' },
  { type: 'gift', name: 'SMed', coins: 199 }]); // 5+54+14+14+3=90, +10 hits 100
check('roar hitting 100 unspent: KEEPER READS THE ROOM, momentum wiped, leader RED -15% dip, goals/queue safe',
  r.after.overflows === 1 && r.after.charge === 0 && r.after.dipSide === 'red' &&
  r.after.momentumLikes === 0 && r.after.momentumReady === false &&
  r.after.depthDelta.red === -0.15 &&
  r.after.goals.red === r.before.goals.red && r.after.goals.blue === r.before.goals.blue &&
  r.after.queueLength === 2 && r.after.topbinClaims === 0,
  `dip=${r.after.dipSide} momLikes=${r.after.momentumLikes} goals=${JSON.stringify(r.after.goals)} queue=${r.after.queueLength}`);

// ---- 5) LASER hazard: chant, shade, cooldown, expiry ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'LASER' },
  { type: 'comment', name: 'Ben', text: 'LASER' },
  { type: 'comment', name: 'Ben', text: 'LASER' }]); // duplicate ignored
s = await state();
check('LASER x2 distinct (duplicate ignored): chant 2/3, no laser, chanters no declare/kick/XP',
  s.chantVotes === 2 && s.hazards === 0 && s.hazardActive === false &&
  Object.keys(s.declared).length === 0 && s.queueLength === 0 && !s.fanXP.Ava,
  `chant=${s.chantVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'LASER' }]); // 3rd starts it
s = await state();
check('3rd LASER starts the hazard: laser on, SHADE open 0/3, chant reset',
  s.hazards === 1 && s.hazardActive === true && s.shade === 0 && s.chantVotes === 0,
  `hazards=${s.hazards} shade=${s.shade}`);
await emit([{ type: 'comment', name: 'Dave', text: 'LASER' }]);
s = await state();
check('LASER during the hazard is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'Ava', text: 'SHADE' },
  { type: 'comment', name: 'Ben', text: 'SHADE' },
  { type: 'comment', name: 'Ben', text: 'SHADE' }]); // duplicate ignored
s = await state();
check('SHADE x2 distinct (duplicate ignored): laser still on at 2/3, no declare/kick from SHADE',
  s.hazardActive === true && s.shade === 2 && Object.keys(s.declared).length === 0 &&
  s.queueLength === 0 && s.fanXP.Ava.xp === 5,
  `shade=${s.shade}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'SHADE' }]); // 3rd clears
s = await state();
check('3rd SHADE shades the laser out: +10 roar, hazard spent, shaders +5 XP',
  s.shadeWins === 1 && s.hazardActive === false && s.shade === null &&
  s.charge === 10 && s.fanXP.Cleo.xp === 5,
  `charge=${s.charge}`);
await emit([{ type: 'comment', name: 'Dave', text: 'LASER' },
  { type: 'comment', name: 'Eve', text: 'LASER' },
  { type: 'comment', name: 'Fay', text: 'LASER' }]); // inside 20s cooldown
s = await state();
check('LASER chant inside cooldown is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await reset();
await emit([{ type: 'like', name: 'Ava', count: 50 }]); // momentum likes 50, roar +5
s = await pollUntil(st => st.charge === 5 && st.momentumLikes === 50, 24, 250);
await emit(pumps(4, 'U')); // roar 5+24=29
await emit([{ type: 'comment', name: 'Xena', text: 'LASER' },
  { type: 'comment', name: 'Yuri', text: 'LASER' },
  { type: 'comment', name: 'Zoe', text: 'LASER' }]); // fresh names: engine dedupes repeats
s = await state();
check('expiry setup: roar 29, momentum likes 50, laser incoming',
  s.charge === 29 && s.momentumLikes === 50 && s.hazardActive === true && s.shade === 0,
  `charge=${s.charge} momLikes=${s.momentumLikes}`);
const hazardChip = await page.evaluate(() => document.getElementById('d-context').textContent);
check('hazard strip chip shows SHADE 0/3 for the screenshot', /SHADE 0\/3/.test(hazardChip), hazardChip);
await page.screenshot({ path: path.join(OUT, '099-busy.png') });
s = await pollUntil(st => st.hazardWins === 1, 48, 250); // 8s counter window
check('laser expiry: bite costs roar 29->14, momentum likes halved 50->25, hazard spent',
  s.hazardWins === 1 && s.shadeWins === 0 && s.hazardActive === false &&
  s.charge === 14 && s.momentumLikes === 25,
  `charge=${s.charge} momLikes=${s.momentumLikes} hazardWins=${s.hazardWins}`);

// ---- 6) GOLDEN BALL every 5 gifts + shield vs keeper mind-game ----
await reset();
r = await emitAround([0, 1, 2, 3, 4].map(i => ({ type: 'gift', name: 'G' + i, coins: 10 })));
s = r.after;
check('5 small gifts: roar 30, GOLDEN BALL pending, kicks queued not dropped',
  s.charge === 30 && s.goldenPending === 1 && s.giftsSeen === 5 && s.queueLength === 4,
  `charge=${s.charge} pending=${s.goldenPending} queue=${s.queueLength}`);
r = await emitAround([{ type: 'comment', name: 'Vic', text: 'GOLD' }]);
s = r.after;
check('GOLD claims golden ball: shield up, free golden kick queued for BLUE, Vic auto-declares blue, 15 XP',
  s.goldClaims === 1 && s.goldenPending === 0 && s.shield === true && s.freeKicks === 1 &&
  s.queueLength === r.before.queueLength + 1 &&
  s.queue.some(k => k.name === 'Vic' && k.kind === 'golden' && k.side === 'blue') &&
  s.declared.Vic === 'blue' && s.fanXP.Vic.xp === 15,
  `shield=${s.shield} freeKicks=${s.freeKicks} queue=${s.queueLength}`);
await emit([{ type: 'comment', name: 'Wyn', text: 'GOLD' }]); // nothing pending
s = await state();
check('GOLD with none pending is a no-op', s.goldClaims === 1 && !s.fanXP.Wyn && !s.declared.Wyn,
  `claims=${s.goldClaims}`);
await emit([{ type: 'gift', name: 'VBig1', coins: 999 }, { type: 'gift', name: 'VBig2', coins: 999 },
  { type: 'gift', name: 'VBig3', coins: 999 }, { type: 'gift', name: 'VMed', coins: 199 },
  { type: 'gift', name: 'VSml', coins: 10 }, { type: 'share', name: 'VShare' },
  { type: 'follow', name: 'VFollow' }]); // 30+42+10+6+5+5=98
await emit([{ type: 'like', name: 'VLike', count: 10 }]); // +1 roar = 99
s = await pollUntil(st => st.charge === 99, 24, 250);
check('shield setup: roar 99, shield up', s.charge === 99 && s.shield === true, `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Xiu', text: 'shield invasion!' }]); // chat +3 overflows into shield
check('overflow: golden shield absorbs it (shield spent, no dip, no momentum wipe)',
  r.after.overflows === 1 && r.after.shield === false && r.after.shieldedPenalties === 1 &&
  r.after.dipSide === null && r.after.charge === 0 &&
  r.after.momentumLikes === r.before.momentumLikes,
  `dip=${r.after.dipSide} momLikes=${r.after.momentumLikes}`);

// ---- 7) RALLY comeback: trailing by 2, target lock, re-arm per shootout ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'RED' },
  ...[0, 1, 2, 3, 4].map(() => ({ type: 'gift', name: 'Ava', coins: 999 }))]); // five 90% RED kicks
s = await pollUntil(st => st.goals.red >= 2 && st.rally !== null, 40, 250);
check('RED lead by 2+: RALLY comeback opens locked on BLUE',
  s.goals.red - s.goals.blue >= 2 && s.rally === 0 && s.rallySide === 'blue' && s.rallyUsed === false,
  `goals=${JSON.stringify(s.goals)} rally=${s.rally}->${s.rallySide}`);
const shootoutBefore = s.shootoutNumber;
await emit([{ type: 'comment', name: 'Ava', text: 'RALLY' },
  { type: 'comment', name: 'Ava', text: 'RALLY' }, // duplicate ignored
  { type: 'comment', name: 'Ben', text: 'RALLY' }]);
s = await state();
check('RALLY x2 distinct (duplicate ignored): comeback still open at 2/3, ralliers +10 XP',
  s.rally === 2 && s.rallyWins === 0 && s.fanXP.Ben.xp === 10,
  `rally=${s.rally} benXP=${s.fanXP.Ben && s.fanXP.Ben.xp}`);
r = await emitAround([{ type: 'comment', name: 'Cleo', text: 'RALLY' }]); // 3rd rallies
s = r.after;
check('3rd RALLY lifts BLUE: +20% goal chance, free rally kick queued for BLUE, spent for this shootout, Cleo undeclared',
  s.rallyWins === 1 && s.rally === null && s.rallyUsed === true &&
  s.rallyBoostSide === 'blue' && s.depthDelta.blue === 0.2 && s.freeKicks === 1 &&
  s.queueLength === r.before.queueLength + 1 &&
  s.queue.some(k => k.name === 'Cleo' && k.kind === 'rally' && k.side === 'blue') &&
  !s.declared.Cleo && s.fanXP.Cleo.xp === 10,
  `delta=${JSON.stringify(s.depthDelta)} freeKicks=${s.freeKicks}`);
await page.keyboard.press('n'); // streamer ends the shootout on the current score
s = await pollUntil(st => st.shootoutNumber > shootoutBefore && st.phase === 'playing', 60, 250);
check('next shootout: RALLY re-armed (rallyUsed false)',
  s.shootoutNumber > shootoutBefore && s.phase === 'playing' && s.rallyUsed === false,
  `shootout=${s.shootoutNumber} phase=${s.phase} rallyUsed=${s.rallyUsed}`);
await emit([0, 1, 2, 3].map(() => ({ type: 'gift', name: 'Ava', coins: 999 })));
s = await pollUntil(st => st.rally !== null, 60, 250);
check('re-armed RALLY reopens locked on the trailing side',
  s.rally === 0 && Math.abs(s.goals.red - s.goals.blue) >= 2 &&
  s.rallySide === (s.goals.red > s.goals.blue ? 'blue' : 'red'),
  `goals=${JSON.stringify(s.goals)} rally=${s.rally}->${s.rallySide}`);

// ---- 8) XP ranks persist across reload; reset clears ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'POWER' },  // +2 XP
  { type: 'share', name: 'Ava' },                              // +3 XP
  { type: 'follow', name: 'Ava' }]);                           // +5 XP = 10 -> Spot Regular
s = await state();
check('Ava earns 10 XP and ranks up to Spot Regular', s.fanXP.Ava.xp === 10 && s.fanXP.Ava.rank === 1 &&
  s.topFan.name === 'Ava' && s.topFan.rank === 'Spot Regular',
  `xp=${s.fanXP.Ava.xp} rank=${s.topFan.rank}`);
await page.reload({ waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: fan XP restored from localStorage (Ava 10 XP Spot Regular on top), roar fresh',
  s.fanXP.Ava && s.fanXP.Ava.xp === 10 && s.topFan.name === 'Ava' &&
  s.topFan.rank === 'Spot Regular' && s.charge === 0,
  `top=${JSON.stringify(s.topFan)} charge=${s.charge}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('099-penalty-fans'));
check('reset clears fan XP + localStorage', s.topFan === null && stored === null,
  `stored=${stored}`);

// ---- 9) flood ----
await reset();
const flood = [];
for (let i = 0; i < 40; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: 'go penalty go ' + i });
for (let i = 0; i < 10; i++) flood.push({ type: 'comment', name: 'CrewR' + i, text: 'RED' });
for (let i = 0; i < 10; i++) flood.push({ type: 'comment', name: 'CrewB' + i, text: 'BLUE' });
flood.push({ type: 'comment', name: 'Fan0', text: 'POWER' },
  { type: 'comment', name: 'Fan1', text: 'GLOVES' },
  { type: 'comment', name: 'Fan2', text: 'LASER' },
  { type: 'comment', name: 'Fan3', text: 'LASER' },
  { type: 'gift', name: 'Fan0', coins: 10 },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'like', name: 'Fan0', count: 100 },
  { type: 'share', name: 'Fan0' },
  { type: 'follow', name: 'Fan2' });
await emit(flood);
s = await pollUntil(st => st.charge === 54, 24, 250); // like batch lands: 18 chat-overflow +16 gifts +10 share/follow +10 likes
check('flood survived, depth state sane (roar 54 after one overflow, 22 declared, votes 1-1, chant 2/3)',
  s.charge === 54 && s.overflows === 1 && Object.keys(s.declared).length === 22 &&
  s.powerVotes === 1 && s.glovesVotes === 1 && s.chantVotes === 2 && s.mode === null &&
  s.totalGifts === 2 && s.totalLikes === 100,
  `charge=${s.charge} declared=${Object.keys(s.declared).length} votes=${s.powerVotes}-${s.glovesVotes} chant=${s.chantVotes} gifts=${s.totalGifts} likes=${s.totalLikes} mode=${s.mode}`);
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '099-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-099: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
