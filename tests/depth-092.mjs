// Depth proof for 092-roof-skater: node tests/depth-092.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (wax-charge TRICK claim 60-99 +6 surge / 100 melt slip
// floored at checkpoint, SPEED/GRIP first-to-3 board vote with real boost
// and grip effects, PIGEON SWARM chant x3 vs BRACE x3 + expiry bite, TOW x3
// weakest-crew comeback re-armed per level, GOLDEN WHEEL every 5 gifts
// +shield, Skater XP ranks persisted in localStorage), normal SKATE/SAVE/
// gift-tier/like-boost/follow/share/join flow unchanged (depth words
// intercepted before SKATE/SAVE and never join/rescue themselves; only a
// successful TRICK/WHEEL benefit joins the crew), 0 pageerrors, screenshots
// tests/screenshots/depth/092-*.png. Exact accounting uses sync before/after
// snapshots so the auto-running skater cannot interleave.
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
const URL1 = `http://127.0.0.1:${port}/games/092-roof-skater/?sim=1`;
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
const pumps = (n, pfx) => Array.from({ length: n }, (_, i) => ({ type: 'comment', name: pfx + i, text: 'TRICK' }));
// charge to exactly 99 without TRICK (it would claim at >=60): 9 pumps 54 + 3 large gifts 42 + chat 3
const to99 = pfx => [...pumps(9, pfx),
  { type: 'gift', name: pfx + 'Big1', coins: 999 }, { type: 'gift', name: pfx + 'Big2', coins: 999 },
  { type: 'gift', name: pfx + 'Big3', coins: 999 },
  { type: 'comment', name: pfx + 'Chat', text: 'almost there ' + pfx }];

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: level 49, 3 lives, wax 0, no votes/mode/swarm/tow/wheel/shield/XP, periodic swarm armed',
  s.level === 49 && s.lives === 3 && s.charge === 0 && s.trickClaims === 0 &&
  s.speedVotes === 0 && s.gripVotes === 0 && s.mode === null && s.goldenPending === 0 &&
  s.tow === null && s.shield === false && s.chantVotes === 0 && s.topCrew === null &&
  s.hazards === 0 && s.hazardInMs > 0 && s.hazardInMs <= 50000 && s.boostFraction === 0.1,
  `charge=${s.charge} mode=${s.mode} hazardInMs=${s.hazardInMs}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#r-header'),
    scene: r('#r-scene'), cta: document.getElementById('r-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE 48px row, below header, above scene, scene 1537px (unchanged)',
  rects.strip.height === 48 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1536 && rects.scene.height <= 1538,
  JSON.stringify(rects));
check('CTA teaches TRICK/BRACE/WHEEL', /TRICK/.test(rects.cta) && /BRACE/.test(rects.cta) && /WHEEL/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '092-idle.png') });

// ---- 2) inactive depth words join/rescue nobody; normal flow exact ----
await reset();
let r = await emitAround([
  { type: 'comment', name: 'Cleo', text: 'BRACE' },
  { type: 'comment', name: 'Dan', text: 'TOW' },
  { type: 'comment', name: 'Eve', text: 'WHEEL' },
]);
s = r.after;
check('BRACE/TOW/WHEEL with nothing active: no crew join, no charge/XP/shield',
  s.crew.length === 0 && s.charge === 0 && s.braceWins === 0 && s.towWins === 0 &&
  s.wheelClaims === 0 && !s.crewXP.Cleo && !s.crewXP.Dan && !s.crewXP.Eve && s.rescues === 0,
  `crew=${s.crew} charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Hank', text: 'trick please' }]); // not exact-match
s = r.after;
check('"trick please" is not a command: plain chat wax +3, 1 XP, no crew/claim',
  s.charge === 3 && s.trickClaims === 0 && s.crew.length === 0 && s.crewXP.Hank.xp === 1,
  `charge=${s.charge}`);
await reset();
r = await emitAround([
  { type: 'comment', name: 'Ava', text: 'SKATE' },        // joins crew
  { type: 'comment', name: 'Ava', text: 'SKATE' },        // already in
  { type: 'comment', name: 'Ben', text: 'SAVE' },         // not falling: noted only
  { type: 'gift', name: 'Cleo', coins: 10 },              // small push, wax +6
  { type: 'gift', name: 'Dan', coins: 199 },              // medium knockdown, wax +10
  { type: 'gift', name: 'Dan', coins: 199 },              // cooldown: converts to push, wax +10
  { type: 'gift', name: 'Eve', coins: 999 },              // large save: net rigged, wax +14
  { type: 'follow', name: 'Fay' },                        // crowd +1, wax +5
  { type: 'share', name: 'Gil' },                         // confetti, wax +5
  { type: 'join', name: 'Hal' },                          // prompt only
]);
s = r.after;
check('SKATE/SAVE-note/push/knockdown/cooldown-push/save-net/follow/share/join unchanged: wax 50 exact',
  s.crew.join() === 'Ava' && s.rescues === 0 && s.pushes === 2 && s.knockdowns === 1 &&
  s.safetyNet === true && s.crowd === 1 && s.charge === 50 && s.giftsSeen === 4 &&
  s.saboteurs.Cleo === 1 && s.saboteurs.Dan === 2 && s.savers.Eve === 1 &&
  s.crewXP.Dan.xp === 16 && s.crewXP.Eve.xp === 20 && s.crewXP.Fay.xp === 5 && s.crewXP.Gil.xp === 3,
  `charge=${s.charge} pushes=${s.pushes} kd=${s.knockdowns} net=${s.safetyNet}`);

// ---- 3) SPEED/GRIP board vote: switchable, first to 3, both effects real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'SPEED' },
  { type: 'comment', name: 'Ben', text: 'grip' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'SPEED' }]);
s = await state();
check('SPEED leading 2-1 but under 3: no board mode, voters +2 XP, no crew/charge',
  s.mode === null && s.speedVotes === 2 && s.gripVotes === 1 && s.crewXP.Ava.xp === 2 &&
  s.charge === 0 && s.crew.length === 0 && s.boostFraction === 0.1,
  `mode=${s.mode} votes=${s.speedVotes}-${s.gripVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'GRIP' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'GRIP' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no mode, no double XP',
  s.mode === null && s.speedVotes === 1 && s.gripVotes === 2 && s.crewXP.Cleo.xp === 2,
  `votes=${s.speedVotes}-${s.gripVotes}`);
await emit([{ type: 'comment', name: 'Dave', text: 'SPEED' },
  { type: 'comment', name: 'Eve', text: 'SPEED' }]); // SPEED reaches 3
s = await state();
check('first to 3: SPEED board ~45s, votes reset, boost fraction 0.25, voters claimed no crew',
  s.mode === 'speed' && s.modeRemainingMs > 40000 && s.speedVotes === 0 && s.gripVotes === 0 &&
  s.boostFraction === 0.25 && s.crew.length === 0,
  `mode=${s.mode} boost=${s.boostFraction}`);
await emit([{ type: 'like', name: 'Ava', count: 50 }]); // base like boost + wax +5
s = await pollUntil(st => st.totalLikes === 50, 24, 250); // 600ms like batch
check('50 likes: base boost fires, wax +5 (likes charge the meter), totalLikes 50',
  s.totalLikes === 50 && s.charge === 5 && s.boostFraction === 0.25,
  `likes=${s.totalLikes} charge=${s.charge}`);
await emit([{ type: 'comment', name: 'Fay', text: 'GRIP' },
  { type: 'comment', name: 'Gil', text: 'GRIP' },
  { type: 'comment', name: 'Hal', text: 'GRIP' }]); // fresh vote replaces SPEED
s = await state();
check('fresh vote first to 3: GRIP board replaces SPEED, boost fraction back to 0.1',
  s.mode === 'grip' && s.modeRemainingMs > 40000 && s.boostFraction === 0.1,
  `mode=${s.mode}`);
s = await pollUntil(st => st.phase === 'run' && st.x >= 12 && st.x <= 20, 40, 150);
r = await emitAround([{ type: 'gift', name: 'Ivy', coins: 10 }]); // small push, grip halves it
check('GRIP effect: small-gift push-back is 3 units (halved from 6), wax +6',
  Math.abs((r.before.x - r.after.x) - 3) < 0.15 && r.after.charge === 11 && r.after.pushes === 1,
  `dx=${(r.before.x - r.after.x).toFixed(1)} charge=${r.after.charge}`);
r = await emitAround([{ type: 'gift', name: 'Jay', coins: 199 }]); // medium knockdown
check('GRIP effect: knockdown stumble halved (~750ms, not 1500ms), wax +10',
  r.after.knockdowns === 1 && r.after.stumbleRemainingMs > 400 && r.after.stumbleRemainingMs <= 760 &&
  r.after.charge === 21,
  `stumble=${r.after.stumbleRemainingMs} charge=${r.after.charge}`);

// ---- 4) wax boundaries 59 / 60 / 99 / 100 ----
await reset();
await emit([...pumps(9, 'P'), { type: 'comment', name: 'Chat1', text: 'wax it up!' }]); // 54+3=57
await emit([{ type: 'like', name: 'Liam', count: 20 }]); // +2 wax after batch
s = await pollUntil(st => st.charge === 59, 24, 250);
check('boundary setup: wax exactly 59 (9 pumps + chat + 20 likes), no claim yet',
  s.charge === 59 && s.trickClaims === 0, `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'New1', text: 'TRICK' }]);
check('TRICK at 59 does not claim: pumps +6 to 65, skater unmoved, no crew join',
  r.after.charge === 65 && r.after.trickClaims === 0 && r.after.x === r.before.x &&
  !r.after.crew.includes('New1'),
  `charge=${r.after.charge} x=${r.before.x}->${r.after.x}`);
await reset();
await emit(pumps(10, 'Q')); // exactly 60
s = await state();
check('ten pumps charge wax to exactly 60, pumpers join no crew, earn no XP',
  s.charge === 60 && s.crew.length === 0 && !s.crewXP.Q0, `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Vic', text: 'TRICK' }]);
check('TRICK claim at exactly 60: surge +6 units, wax spent, Vic joins crew, 10 XP',
  r.after.trickClaims === 1 && r.after.charge === 0 &&
  Math.abs((r.after.x - r.before.x) - 6) < 0.15 &&
  r.after.crew.includes('Vic') && r.after.crewXP.Vic.xp === 10,
  `dx=${(r.after.x - r.before.x).toFixed(1)} charge=${r.after.charge}`);
await reset();
await emit(to99('R')); // 54+42+3=99
s = await state();
check('wax at 99 (claim-window edge), no melt yet', s.charge === 99 && s.overflows === 0,
  `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Wyn', text: 'TRICK' }]);
check('TRICK claim at 99: surge +6, wax spent, no melt',
  r.after.trickClaims === 1 && r.after.overflows === 0 && r.after.charge === 0 &&
  Math.abs((r.after.x - r.before.x) - 6) < 0.15,
  `dx=${(r.after.x - r.before.x).toFixed(1)}`);
await reset();
await emit(to99('S')); // 99, card phase x=0
r = await emitAround([{ type: 'comment', name: 'Zed', text: 'one more push!' }]); // chat +3 hits 102
check('wax hitting 100 unspent: MELT, slip floored at checkpoint (x stays 0), lives/level safe',
  r.after.overflows === 1 && r.after.charge === 0 && r.after.x === 0 &&
  r.after.lives === 3 && r.after.level === 49 && r.after.trickClaims === 0,
  `x=${r.after.x} lives=${r.after.lives}`);
await reset();
await emit(to99('T')); // 99
s = await pollUntil(st => st.phase === 'run' && st.x >= 12 && st.x <= 20, 40, 150);
r = await emitAround([{ type: 'comment', name: 'Yan', text: 'melt it!' }]); // chat +3 melts mid-run
check('melt mid-run: skater slips back exactly 4 (floored at checkpoint), lives safe',
  r.after.overflows === 1 && r.after.charge === 0 &&
  Math.abs(r.after.x - Math.max(r.before.checkpoint, r.before.x - 4)) < 0.15 &&
  r.after.lives === 3,
  `x=${r.before.x}->${r.after.x} cp=${r.before.checkpoint}`);

// ---- 5) PIGEON SWARM hazard: chant, brace, cooldown, expiry ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'PIGEONS' },
  { type: 'comment', name: 'Ben', text: 'PIGEONS' },
  { type: 'comment', name: 'Ben', text: 'PIGEONS' }]); // duplicate ignored
s = await state();
check('PIGEONS x2 distinct (duplicate ignored): chant 2/3, no swarm, chanters no crew/XP',
  s.chantVotes === 2 && s.hazards === 0 && s.hazardActive === false &&
  s.crew.length === 0 && !s.crewXP.Ava,
  `chant=${s.chantVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'PIGEONS' }]); // 3rd starts it
s = await state();
check('3rd PIGEONS starts the swarm: hazard on, BRACE open 0/3, chant reset',
  s.hazards === 1 && s.hazardActive === true && s.brace === 0 && s.chantVotes === 0,
  `hazards=${s.hazards} brace=${s.brace}`);
await emit([{ type: 'comment', name: 'Dave', text: 'PIGEONS' }]);
s = await state();
check('PIGEONS during the swarm is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'Ava', text: 'BRACE' },
  { type: 'comment', name: 'Ben', text: 'BRACE' },
  { type: 'comment', name: 'Ben', text: 'BRACE' }]); // duplicate ignored
s = await state();
check('BRACE x2 distinct (duplicate ignored): swarm still on at 2/3, no crew from BRACE',
  s.hazardActive === true && s.brace === 2 && s.crew.length === 0 && s.crewXP.Ava.xp === 5,
  `brace=${s.brace}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'BRACE' }]); // 3rd braces
s = await state();
check('3rd BRACE braces the skater: +10 wax, swarm spent, bracers +5 XP',
  s.braceWins === 1 && s.hazardActive === false && s.brace === null &&
  s.charge === 10 && s.crewXP.Cleo.xp === 5,
  `charge=${s.charge}`);
await emit([{ type: 'comment', name: 'Dave', text: 'PIGEONS' },
  { type: 'comment', name: 'Eve', text: 'PIGEONS' },
  { type: 'comment', name: 'Fay', text: 'PIGEONS' }]); // inside 20s cooldown
s = await state();
check('PIGEONS chant inside cooldown is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await reset();
await emit(pumps(4, 'U')); // wax 24
await emit([{ type: 'comment', name: 'Xena', text: 'PIGEONS' },
  { type: 'comment', name: 'Yuri', text: 'PIGEONS' },
  { type: 'comment', name: 'Zoe', text: 'PIGEONS' }]); // fresh names: engine dedupes repeats
s = await state();
check('expiry setup: wax 24, swarm incoming', s.charge === 24 && s.hazardActive === true && s.brace === 0,
  `charge=${s.charge}`);
const hazardChip = await page.evaluate(() => document.getElementById('d-context').textContent);
check('hazard strip chip shows BRACE 0/3 for the screenshot', /BRACE 0\/3/.test(hazardChip), hazardChip);
await page.screenshot({ path: path.join(OUT, '092-busy.png') });
s = await pollUntil(st => st.hazardWins === 1, 48, 250); // 8s counter window
check('swarm expiry: bite costs wax 24->9, hazard spent, no brace win',
  s.hazardWins === 1 && s.braceWins === 0 && s.hazardActive === false && s.charge === 9,
  `charge=${s.charge} hazardWins=${s.hazardWins}`);

// ---- 6) GOLDEN WHEEL every 5 gifts + shield vs melt ----
await reset();
r = await emitAround([0, 1, 2, 3, 4].map(i => ({ type: 'gift', name: 'G' + i, coins: 10 })));
s = r.after;
check('5 small gifts: 5 pushes, wax 30, GOLDEN WHEEL pending',
  s.pushes === 5 && s.charge === 30 && s.goldenPending === 1 && s.giftsSeen === 5,
  `charge=${s.charge} pending=${s.goldenPending}`);
r = await emitAround([{ type: 'comment', name: 'Vic', text: 'WHEEL' }]);
s = r.after;
check('WHEEL claims golden wheel: shield up, safety net rigged, Vic joins crew, 15 XP',
  s.wheelClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  s.safetyNet === true && s.crew.includes('Vic') && s.crewXP.Vic.xp === 15,
  `shield=${s.shield} net=${s.safetyNet}`);
await emit([{ type: 'comment', name: 'Wyn', text: 'WHEEL' }]); // nothing pending
s = await state();
check('WHEEL with none pending is a no-op', s.wheelClaims === 1 && !s.crewXP.Wyn,
  `claims=${s.wheelClaims}`);
await emit([{ type: 'gift', name: 'VBig1', coins: 999 }, { type: 'gift', name: 'VBig2', coins: 999 },
  { type: 'gift', name: 'VBig3', coins: 999 }, { type: 'gift', name: 'VMed', coins: 199 },
  { type: 'gift', name: 'VSml', coins: 10 }, { type: 'share', name: 'VShare' },
  { type: 'follow', name: 'VFollow' }]); // 30+42+10+6+5+5=98
await emit([{ type: 'like', name: 'VLike', count: 10 }]); // +1 wax = 99
await pollUntil(st => st.charge === 99, 24, 250);
s = await state();
check('shield setup: wax 99, shield up', s.charge === 99 && s.shield === true, `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Xiu', text: 'shield melt!' }]); // chat +3 melts into shield
check('melt: golden shield absorbs it (shield spent, skater unmoved, lives safe)',
  r.after.overflows === 1 && r.after.shield === false && r.after.shieldedPenalties === 1 &&
  r.after.x === r.before.x && r.after.lives === 3 && r.after.charge === 0,
  `x=${r.before.x}->${r.after.x}`);

// ---- 7) TOW comeback: weakest crew, target lock, re-arm per level ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'SKATE' },
  { type: 'comment', name: 'Ben', text: 'SKATE' },
  { type: 'comment', name: 'Cleo', text: 'SKATE' }]);
await emit([0, 1, 2, 3, 4].map(() => ({ type: 'gift', name: 'Ava', coins: 999 }))); // Ava savers 5
s = await state();
check('weakest crew 5 behind top: TOW comeback opens locked on Ben',
  s.savers.Ava === 5 && s.tow === 0 && s.towTarget === 'Ben' && s.towUsed === false,
  `tow=${s.tow}->${s.towTarget}`);
await emit([{ type: 'gift', name: 'Ben', coins: 999 }]); // Ben savers 1, Cleo now weakest
s = await state();
check('target stays locked on Ben even though Cleo is now weakest',
  s.savers.Ben === 1 && s.towTarget === 'Ben', `tow->${s.towTarget}`);
await emit([{ type: 'comment', name: 'Ava', text: 'TOW' },
  { type: 'comment', name: 'Ava', text: 'TOW' }, // duplicate ignored
  { type: 'comment', name: 'Cleo', text: 'TOW' }]);
s = await state();
check('TOW x2 distinct (duplicate ignored): comeback still open at 2/3',
  s.tow === 2 && s.towWins === 0 && s.crewXP.Ava.xp === 110,
  `tow=${s.tow} avaXP=${s.crewXP.Ava.xp}`);
await emit([{ type: 'comment', name: 'Dave', text: 'TOW' }]); // 3rd tows
s = await state();
check('3rd TOW tows Ben +3 saver points (1->4), comeback spent for this level',
  s.towWins === 1 && s.tow === null && s.towUsed === true && s.savers.Ben === 4 &&
  s.crewXP.Dave.xp === 10,
  `ben=${s.savers.Ben} towUsed=${s.towUsed}`);
s = await pollUntil(st => st.level === 50, 100, 200); // level 49 clear -> 50 card re-arms
check('level 50 starts: TOW re-armed (towUsed false)', s.level === 50 && s.towUsed === false,
  `level=${s.level} phase=${s.phase} towUsed=${s.towUsed}`);
await emit([0, 1, 2].map(() => ({ type: 'gift', name: 'Ava', coins: 999 }))); // Ava savers 8, Cleo 0
s = await state();
check('re-armed TOW reopens on the new weakest (Cleo, 8 behind Ava)',
  s.savers.Ava === 8 && s.tow === 0 && s.towTarget === 'Cleo',
  `tow=${s.tow}->${s.towTarget}`);

// ---- 8) XP ranks persist across reload; reset clears ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'SPEED' },   // +2 XP
  { type: 'share', name: 'Ava' },                              // +3 XP
  { type: 'follow', name: 'Ava' }]);                           // +5 XP = 10 -> Roller
s = await state();
check('Ava earns 10 XP and ranks up to Roller', s.crewXP.Ava.xp === 10 && s.crewXP.Ava.rank === 1 &&
  s.topCrew.name === 'Ava' && s.topCrew.rank === 'Roller',
  `xp=${s.crewXP.Ava.xp} rank=${s.topCrew.rank}`);
await page.reload({ waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ava 10 XP Roller on top), wax fresh',
  s.crewXP.Ava && s.crewXP.Ava.xp === 10 && s.topCrew.name === 'Ava' &&
  s.topCrew.rank === 'Roller' && s.charge === 0,
  `top=${JSON.stringify(s.topCrew)} charge=${s.charge}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('092-roof-skater-crew'));
check('reset clears crew XP + localStorage', s.topCrew === null && stored === null,
  `stored=${stored}`);

// ---- 9) flood ----
await reset();
const flood = [];
for (let i = 0; i < 40; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: 'go skater go ' + i });
for (let i = 0; i < 20; i++) flood.push({ type: 'comment', name: 'Crew' + i, text: 'SKATE' });
flood.push({ type: 'comment', name: 'Fan0', text: 'SPEED' },
  { type: 'comment', name: 'Fan1', text: 'GRIP' },
  { type: 'comment', name: 'Fan2', text: 'PIGEONS' },
  { type: 'comment', name: 'Fan3', text: 'PIGEONS' },
  { type: 'gift', name: 'Fan0', coins: 10 },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'like', name: 'Fan0', count: 100 },
  { type: 'share', name: 'Fan0' },
  { type: 'follow', name: 'Fan2' });
await emit(flood);
s = await pollUntil(st => st.totalLikes === 100, 24, 250); // like batch lands
check('flood survived, depth state sane (wax <100, 20 crew, votes 1-1, chant 2/3)',
  s.charge >= 0 && s.charge < 100 && s.crew.length === 20 &&
  s.speedVotes === 1 && s.gripVotes === 1 && s.chantVotes === 2 && s.mode === null &&
  s.totalGifts === 2 && s.totalLikes === 100,
  `charge=${s.charge} crew=${s.crew.length} votes=${s.speedVotes}-${s.gripVotes} chant=${s.chantVotes} gifts=${s.totalGifts} likes=${s.totalLikes} mode=${s.mode}`);
await page.screenshot({ path: path.join(OUT, '092-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '092-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-092: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
