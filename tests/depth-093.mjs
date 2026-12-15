// Depth proof for 093-helix-duel: node tests/depth-093.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (spin-charge SPIRAL claim 60-99 drop-2+shield / 100 slip
// floored at halfway checkpoint, GREASE/SPIKES first-to-3 vote with real
// drop/steal effects, TOWER WOBBLE chant x3 vs STEADY x3 + expiry bite,
// LADDER x3 trailing-side comeback re-armed per round, GOLDEN ORB every 5
// gifts +shield, Helix Crew XP ranks persisted in localStorage), normal
// LEFT/RIGHT/A/B/gift-tier/like/follow/share/join flow unchanged (depth
// words intercepted before LEFT/RIGHT and never join a side), 0 pageerrors,
// screenshots tests/screenshots/depth/093-*.png. Exact accounting uses sync
// before/after snapshots so stall auto-drops cannot interleave.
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
const URL1 = `http://127.0.0.1:${port}/games/093-helix-duel/?sim=1`;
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
const reset = async () => {
  await page.evaluate(() => window.__tiklive.reset());
  return pollUntil(st => st.phase === 'duel', 24, 200);
};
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
const pumps = (n, pfx) => Array.from({ length: n }, (_, i) => ({ type: 'comment', name: pfx + i, text: 'SPIRAL' }));
const shares = (n, pfx) => Array.from({ length: n }, (_, i) => ({ type: 'share', name: pfx + i }));
// charge to exactly 99 without SPIRAL (it would claim at >=60):
// 9 pumps 54 + 4 medium gifts 40 + share 5 (steals hit a ball at floor 0)
const to99 = pfx => [...pumps(9, pfx),
  { type: 'gift', name: pfx + 'Med1', coins: 199 }, { type: 'gift', name: pfx + 'Med2', coins: 199 },
  { type: 'gift', name: pfx + 'Med3', coins: 199 }, { type: 'gift', name: pfx + 'Med4', coins: 199 },
  { type: 'share', name: pfx + 'Share' }];

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await reset();
check('idle defaults: duel round 1, floors 0-0, spin 0, no votes/mode/wobble/ladder/orb/shield/XP, periodic wobble armed',
  s.phase === 'duel' && s.round === 1 && s.progress.left === 0 && s.progress.right === 0 &&
  s.charge === 0 && s.spiralClaims === 0 && s.greaseVotes === 0 && s.spikesVotes === 0 &&
  s.mode === null && s.goldenPending === 0 && s.ladder === null &&
  s.shield.left === false && s.shield.right === false && s.chantVotes === 0 &&
  s.topCrew === null && s.hazards === 0 && s.hazardInMs > 0 && s.hazardInMs <= 50000,
  `charge=${s.charge} mode=${s.mode} hazardInMs=${s.hazardInMs}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#h-header'),
    scene: r('#h-scene'), cta: document.getElementById('h-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE 48px row, below header, above scene, scene 1106px (unchanged)',
  rects.strip.height === 48 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1105 && rects.scene.height <= 1107,
  JSON.stringify(rects));
check('CTA teaches SPIRAL/STEADY/ORB', /SPIRAL/.test(rects.cta) && /STEADY/.test(rects.cta) && /ORB/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '093-idle.png') });

// ---- 2) inactive depth words join nobody; normal flow exact ----
await reset();
let r = await emitAround([
  { type: 'comment', name: 'Cleo', text: 'STEADY' },
  { type: 'comment', name: 'Dan', text: 'LADDER' },
  { type: 'comment', name: 'Eve', text: 'ORB' },
]);
s = r.after;
check('STEADY/LADDER/ORB with nothing active: no side join, no charge/XP/shield',
  Object.keys(s.sides).length === 0 && s.charge === 0 && s.braceWins === 0 &&
  s.ladderWins === 0 && s.orbClaims === 0 && !s.crewXP.Cleo && !s.crewXP.Dan && !s.crewXP.Eve,
  `sides=${JSON.stringify(s.sides)} charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Hank', text: 'spiral please' }]); // not exact-match
s = r.after;
check('"spiral please" is not a command: plain chat spin +3, 1 XP, no side/claim',
  s.charge === 3 && s.spiralClaims === 0 && Object.keys(s.sides).length === 0 && s.crewXP.Hank.xp === 1,
  `charge=${s.charge}`);
await reset();
r = await emitAround([
  { type: 'comment', name: 'Ava', text: 'LEFT' },         // joins blue
  { type: 'comment', name: 'Ben', text: 'RIGHT' },        // joins red
  { type: 'comment', name: 'Cleo', text: 'A' },           // joins blue
  { type: 'comment', name: 'Dave', text: 'B' },           // joins red
  { type: 'gift', name: 'Ava', coins: 10 },               // small drop: left 2, spin +6
  { type: 'gift', name: 'Ben', coins: 199 },              // medium steal: left 1, spin +10
  { type: 'follow', name: 'Cleo' },                       // follow drop: left 2, spin +5
  { type: 'share', name: 'Dave' },                        // burst, spin +5
  { type: 'join', name: 'Eve' },                          // prompt only
]);
s = r.after;
check('LEFT/RIGHT/A/B + small drop + steal + follow drop + share + join unchanged: spin 26 exact',
  s.sides.Ava === 'left' && s.sides.Ben === 'right' && s.sides.Cleo === 'left' && s.sides.Dave === 'right' &&
  s.progress.left === 2 && s.progress.right === 0 && s.stolen.right === 1 &&
  s.charge === 26 && s.giftsSeen === 2 && s.totalGifts === 2 &&
  s.crewXP.Ava.xp === 5 && s.crewXP.Ben.xp === 8 && s.crewXP.Cleo.xp === 5 && s.crewXP.Dave.xp === 3,
  `charge=${s.charge} progress=${s.progress.left}-${s.progress.right}`);

// ---- 3) GREASE/SPIKES vote: switchable, first to 3, both effects real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'GREASE' },
  { type: 'comment', name: 'Ben', text: 'spikes' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'GREASE' }]);
s = await state();
check('GREASE leading 2-1 but under 3: no tower mode, voters +2 XP, no side/charge',
  s.mode === null && s.greaseVotes === 2 && s.spikesVotes === 1 && s.crewXP.Ava.xp === 2 &&
  s.charge === 0 && Object.keys(s.sides).length === 0,
  `mode=${s.mode} votes=${s.greaseVotes}-${s.spikesVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'SPIKES' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'SPIKES' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no mode, no double XP',
  s.mode === null && s.greaseVotes === 1 && s.spikesVotes === 2 && s.crewXP.Cleo.xp === 2,
  `votes=${s.greaseVotes}-${s.spikesVotes}`);
await emit([{ type: 'comment', name: 'Dave', text: 'GREASE' },
  { type: 'comment', name: 'Eve', text: 'GREASE' }]); // GREASE reaches 3
s = await state();
check('first to 3: GREASE towers ~45s, votes reset, voters claimed no side',
  s.mode === 'grease' && s.modeRemainingMs > 40000 && s.greaseVotes === 0 && s.spikesVotes === 0 &&
  Object.keys(s.sides).length === 0,
  `mode=${s.mode}`);
r = await emitAround([{ type: 'gift', name: 'Ava', coins: 10 }]); // unjoined: auto-backs left (tie)
check('GREASE effect: small gift drops 3 floors (2+1), spin +6',
  r.after.progress.left === 3 && r.after.progress.right === 0 && r.after.charge === 6 &&
  r.after.sides.Ava === 'left',
  `progress=${r.after.progress.left}-${r.after.progress.right} charge=${r.after.charge}`);
await emit([{ type: 'like', name: 'Ava', count: 50 }]); // like bank 50/100, spin +5
s = await pollUntil(st => st.totalLikes === 50, 24, 250); // 600ms like batch
check('50 likes: no like-drop yet, spin +5 (likes charge the meter), totalLikes 50',
  s.totalLikes === 50 && s.charge === 11 && s.progress.left === 3,
  `likes=${s.totalLikes} charge=${s.charge}`);
await emit([{ type: 'comment', name: 'Fay', text: 'SPIKES' },
  { type: 'comment', name: 'Gil', text: 'SPIKES' },
  { type: 'comment', name: 'Hal', text: 'SPIKES' }]); // fresh vote replaces GREASE
s = await state();
check('fresh vote first to 3: SPIKES towers replace GREASE',
  s.mode === 'spikes' && s.modeRemainingMs > 40000, `mode=${s.mode}`);
await emit([{ type: 'comment', name: 'Ben', text: 'RIGHT' },
  { type: 'gift', name: 'Ben', coins: 10 }]); // small drop, no grease: right 2, spin +6
s = await state();
check('SPIKES setup: right drops the plain 2 floors, spin 17',
  s.progress.right === 2 && s.charge === 17, `progress=${s.progress.left}-${s.progress.right} charge=${s.charge}`);
r = await emitAround([{ type: 'gift', name: 'Ava', coins: 199 }]); // medium steal, spikes: right 2->0
check('SPIKES effect: medium steal pushes rival up 2 floors (not 1), spin +10',
  r.after.progress.right === 0 && r.after.progress.left === 3 && r.after.stolen.left === 1 &&
  r.after.charge === 27,
  `progress=${r.after.progress.left}-${r.after.progress.right} charge=${r.after.charge}`);

// ---- 4) spin boundaries 59 / 60 / 99 / 100 ----
await reset();
await emit([...pumps(9, 'P'), { type: 'comment', name: 'Chat1', text: 'spin it up!' }]); // 54+3=57
await emit([{ type: 'like', name: 'Liam', count: 20 }]); // +2 spin after batch
s = await pollUntil(st => st.charge === 59, 24, 250);
check('boundary setup: spin exactly 59 (9 pumps + chat + 20 likes), no claim yet',
  s.charge === 59 && s.spiralClaims === 0, `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'New1', text: 'SPIRAL' }]);
check('SPIRAL at 59 does not claim: pumps +6 to 65, balls unmoved, no side join',
  r.after.charge === 65 && r.after.spiralClaims === 0 &&
  r.after.progress.left === 0 && r.after.progress.right === 0 && !r.after.sides.New1,
  `charge=${r.after.charge}`);
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'LEFT' }, ...pumps(10, 'Q')]); // exactly 60
s = await state();
check('ten pumps charge spin to exactly 60, pumpers join no side, earn no XP',
  s.charge === 60 && Object.keys(s.sides).length === 1 && !s.crewXP.Q0, `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Vic', text: 'SPIRAL' }]); // unjoined: backs trailing (tie -> left)
check('SPIRAL claim at exactly 60: left drops 2 + shield, spin spent, Vic joins no side, 10 XP',
  r.after.spiralClaims === 1 && r.after.charge === 0 &&
  r.after.progress.left === 2 && r.after.progress.right === 0 &&
  r.after.shield.left === true && !r.after.sides.Vic && r.after.crewXP.Vic.xp === 10,
  `progress=${r.after.progress.left}-${r.after.progress.right} shield=${JSON.stringify(r.after.shield)}`);
await reset();
await emit(to99('R')); // 54+40+5=99
s = await state();
check('spin at 99 (claim-window edge), no slip yet', s.charge === 99 && s.overflows === 0,
  `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Wyn', text: 'SPIRAL' }]);
check('SPIRAL claim at 99: left drops 2 + shield, spin spent, no slip',
  r.after.spiralClaims === 1 && r.after.overflows === 0 && r.after.charge === 0 &&
  r.after.progress.left === 2 && r.after.shield.left === true,
  `progress=${r.after.progress.left}-${r.after.progress.right}`);
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'LEFT' },
  { type: 'gift', name: 'Ava', coins: 10 }, { type: 'gift', name: 'Ava', coins: 10 },
  { type: 'gift', name: 'Ava', coins: 10 }]); // left 6, spin 18
await emit([...pumps(7, 'S'), ...shares(7, 'SShare'),
  { type: 'comment', name: 'SChat', text: 'nearly there' }]); // 18+42+35+3=98
await emit([{ type: 'like', name: 'SLike', count: 10 }]); // +1 spin = 99
s = await pollUntil(st => st.charge === 99, 24, 250);
check('slip setup: leader left at floor 6, spin 99', s.progress.left === 6 && s.charge === 99,
  `progress=${s.progress.left}-${s.progress.right} charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Zed', text: 'one more push!' }]); // chat +3 hits 102
check('spin hitting 100 unspent: SLIP, leader 6->4 floored at halfway checkpoint, round safe',
  r.after.overflows === 1 && r.after.charge === 0 && r.after.progress.left === 4 &&
  r.after.phase === 'duel' && r.after.spiralClaims === 0,
  `progress=${r.after.progress.left}-${r.after.progress.right}`);

// ---- 5) TOWER WOBBLE hazard: chant, steady, cooldown, expiry ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'WOBBLE' },
  { type: 'comment', name: 'Ben', text: 'WOBBLE' },
  { type: 'comment', name: 'Ben', text: 'WOBBLE' }]); // duplicate ignored
s = await state();
check('WOBBLE x2 distinct (duplicate ignored): chant 2/3, no hazard, chanters no side/XP',
  s.chantVotes === 2 && s.hazards === 0 && s.hazardActive === false &&
  Object.keys(s.sides).length === 0 && !s.crewXP.Ava,
  `chant=${s.chantVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'WOBBLE' }]); // 3rd starts it
s = await state();
check('3rd WOBBLE starts the hazard: wobble on, STEADY open 0/3, chant reset',
  s.hazards === 1 && s.hazardActive === true && s.brace === 0 && s.chantVotes === 0,
  `hazards=${s.hazards} brace=${s.brace}`);
await emit([{ type: 'comment', name: 'Dave', text: 'WOBBLE' }]);
s = await state();
check('WOBBLE during the hazard is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'Ava', text: 'STEADY' },
  { type: 'comment', name: 'Ben', text: 'STEADY' },
  { type: 'comment', name: 'Ben', text: 'STEADY' }]); // duplicate ignored
s = await state();
check('STEADY x2 distinct (duplicate ignored): wobble still on at 2/3, no side from STEADY',
  s.hazardActive === true && s.brace === 2 && Object.keys(s.sides).length === 0 && s.crewXP.Ava.xp === 5,
  `brace=${s.brace}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'STEADY' }]); // 3rd steadies
s = await state();
check('3rd STEADY steadies the towers: +10 spin, hazard spent, steadiers +5 XP',
  s.braceWins === 1 && s.hazardActive === false && s.brace === null &&
  s.charge === 10 && s.crewXP.Cleo.xp === 5,
  `charge=${s.charge}`);
await emit([{ type: 'comment', name: 'Dave', text: 'WOBBLE' },
  { type: 'comment', name: 'Eve', text: 'WOBBLE' },
  { type: 'comment', name: 'Fay', text: 'WOBBLE' }]); // inside 20s cooldown
s = await state();
check('WOBBLE chant inside cooldown is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await reset();
await emit([...pumps(4, 'U'),
  { type: 'comment', name: 'Ava', text: 'LEFT' },
  { type: 'gift', name: 'Ava', coins: 10 }]); // spin 24+6=30, left 2
await emit([{ type: 'comment', name: 'Xena', text: 'WOBBLE' },
  { type: 'comment', name: 'Yuri', text: 'WOBBLE' },
  { type: 'comment', name: 'Zoe', text: 'WOBBLE' }]); // fresh names: engine dedupes repeats
s = await state();
check('expiry setup: spin 30, wobble incoming', s.charge === 30 && s.hazardActive === true && s.brace === 0,
  `charge=${s.charge}`);
const hazardChip = await page.evaluate(() => document.getElementById('d-context').textContent);
check('hazard strip chip shows STEADY 0/3 for the screenshot', /STEADY 0\/3/.test(hazardChip), hazardChip);
await page.screenshot({ path: path.join(OUT, '093-busy.png') });
s = await pollUntil(st => st.hazardWins === 1, 48, 250); // 8s counter window (stall drops may interleave)
check('wobble expiry: bite costs spin 30->15, hazard spent, no steady win',
  s.hazardWins === 1 && s.braceWins === 0 && s.hazardActive === false && s.charge === 15,
  `charge=${s.charge} hazardWins=${s.hazardWins} progress=${s.progress.left}-${s.progress.right}`);

// ---- 6) GOLDEN ORB every 5 gifts + shield vs slip ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'LEFT' }]);
r = await emitAround([0, 1, 2, 3, 4].map(i => ({ type: 'gift', name: 'G' + i, coins: 10 })));
s = r.after;
check('5 small gifts (auto-back trailing): left 6 right 4, spin 30, GOLDEN ORB pending',
  s.progress.left === 6 && s.progress.right === 4 && s.charge === 30 &&
  s.goldenPending === 1 && s.giftsSeen === 5,
  `progress=${s.progress.left}-${s.progress.right} charge=${s.charge} pending=${s.goldenPending}`);
r = await emitAround([{ type: 'comment', name: 'Vic', text: 'ORB' }]); // unjoined: backs trailing right
s = r.after;
check('ORB claims golden orb: right drops 1 (4->5) + shield, Vic joins no side, 15 XP',
  s.orbClaims === 1 && s.goldenPending === 0 && s.progress.right === 5 &&
  s.shield.right === true && !s.sides.Vic && s.crewXP.Vic.xp === 15,
  `progress=${s.progress.left}-${s.progress.right} shield=${JSON.stringify(s.shield)}`);
await emit([{ type: 'comment', name: 'Wyn', text: 'ORB' }]); // nothing pending
s = await state();
check('ORB with none pending is a no-op', s.orbClaims === 1 && !s.crewXP.Wyn,
  `claims=${s.orbClaims}`);
await emit([{ type: 'comment', name: 'Ben', text: 'RIGHT' },
  { type: 'gift', name: 'Ben', coins: 10 }]); // right 7 (leader, shielded), spin 36
await emit([...pumps(4, 'V'), ...shares(7, 'VShare'),
  { type: 'comment', name: 'VChat', text: 'shield up' }]); // 36+24+35+3=98
await emit([{ type: 'like', name: 'VLike', count: 10 }]); // +1 spin = 99
s = await pollUntil(st => st.charge === 99, 24, 250);
check('shield setup: spin 99, leader right at 7 with shield up',
  s.charge === 99 && s.progress.right === 7 && s.shield.right === true,
  `progress=${s.progress.left}-${s.progress.right} charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Xiu', text: 'shield slip!' }]); // chat +3 slips into shield
check('slip: right shield absorbs it (shield spent, leader unmoved at 7)',
  r.after.overflows === 1 && r.after.shield.right === false && r.after.shieldedPenalties === 1 &&
  r.after.progress.right === 7 && r.after.progress.left === 6 && r.after.charge === 0,
  `progress=${r.after.progress.left}-${r.after.progress.right}`);

// ---- 7) LADDER comeback: trailing side, target lock, re-arm per round ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'LEFT' },
  { type: 'gift', name: 'Ava', coins: 10 }, { type: 'gift', name: 'Ava', coins: 10 }]); // left 4
s = await pollUntil(st => st.ladder === 0, 24, 200);
check('right trailing by 4 floors: LADDER comeback opens locked on right',
  s.progress.left === 4 && s.progress.right === 0 && s.ladder === 0 &&
  s.ladderSide === 'right' && s.ladderUsed === false,
  `ladder=${s.ladder}->${s.ladderSide}`);
await emit([{ type: 'comment', name: 'Ben', text: 'RIGHT' },
  { type: 'gift', name: 'Ben', coins: 10 }]); // right 2, gap now 2
s = await state();
check('target stays locked on right even though the gap closed to 2',
  s.progress.right === 2 && s.ladderSide === 'right', `ladder->${s.ladderSide}`);
await emit([{ type: 'comment', name: 'Ava', text: 'LADDER' },
  { type: 'comment', name: 'Ava', text: 'LADDER' }, // duplicate ignored
  { type: 'comment', name: 'Cleo', text: 'LADDER' }]);
s = await state();
check('LADDER x2 distinct (duplicate ignored): comeback still open at 2/3',
  s.ladder === 2 && s.ladderWins === 0 && s.crewXP.Ava.xp === 20,
  `ladder=${s.ladder} avaXP=${s.crewXP.Ava.xp}`);
await emit([{ type: 'comment', name: 'Dave', text: 'LADDER' }]); // 3rd ladders
s = await state();
check('3rd LADDER drops right 2 floors (2->4), comeback spent for this round',
  s.ladderWins === 1 && s.ladder === null && s.ladderUsed === true &&
  s.progress.right === 4 && s.crewXP.Dave.xp === 10,
  `progress=${s.progress.left}-${s.progress.right} ladderUsed=${s.ladderUsed}`);
await emit([{ type: 'gift', name: 'Ava', coins: 10 }, { type: 'gift', name: 'Ava', coins: 10 }]); // left 8 wins round 1
s = await pollUntil(st => st.round === 2 && st.phase === 'duel', 40, 250);
check('round 2 starts: LADDER re-armed (ladderUsed false), floors reset',
  s.round === 2 && s.phase === 'duel' && s.ladderUsed === false &&
  s.progress.left === 0 && s.progress.right === 0 && s.scores.left === 1,
  `round=${s.round} phase=${s.phase} ladderUsed=${s.ladderUsed}`);
await emit([{ type: 'gift', name: 'Ava', coins: 10 }, { type: 'gift', name: 'Ava', coins: 10 }]); // left 4 again
s = await pollUntil(st => st.ladder === 0, 24, 200);
check('re-armed LADDER reopens on the trailing side (right, 4 behind)',
  s.ladder === 0 && s.ladderSide === 'right' && s.progress.left === 4,
  `ladder=${s.ladder}->${s.ladderSide}`);

// ---- 8) XP ranks persist across reload; reset clears ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'GREASE' },  // +2 XP
  { type: 'share', name: 'Ava' },                              // +3 XP
  { type: 'follow', name: 'Ava' }]);                           // +5 XP = 10 -> Spinner
s = await state();
check('Ava earns 10 XP and ranks up to Spinner', s.crewXP.Ava.xp === 10 && s.crewXP.Ava.rank === 1 &&
  s.topCrew.name === 'Ava' && s.topCrew.rank === 'Spinner',
  `xp=${s.crewXP.Ava.xp} rank=${s.topCrew.rank}`);
await page.reload({ waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ava 10 XP Spinner on top), spin fresh',
  s.crewXP.Ava && s.crewXP.Ava.xp === 10 && s.topCrew.name === 'Ava' &&
  s.topCrew.rank === 'Spinner' && s.charge === 0,
  `top=${JSON.stringify(s.topCrew)} charge=${s.charge}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('093-helix-duel-crew'));
check('reset clears crew XP + localStorage', s.topCrew === null && stored === null,
  `stored=${stored}`);

// ---- 9) flood ----
await reset();
const flood = [];
for (let i = 0; i < 40; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: 'go helix go ' + i });
for (let i = 0; i < 20; i++) flood.push({ type: 'comment', name: 'Crew' + i, text: 'LEFT' });
flood.push({ type: 'comment', name: 'Fan0', text: 'GREASE' },
  { type: 'comment', name: 'Fan1', text: 'SPIKES' },
  { type: 'comment', name: 'Fan2', text: 'WOBBLE' },
  { type: 'comment', name: 'Fan3', text: 'WOBBLE' },
  { type: 'gift', name: 'Fan0', coins: 10 },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'like', name: 'Fan0', count: 100 },
  { type: 'share', name: 'Fan0' },
  { type: 'follow', name: 'Fan2' });
await emit(flood);
s = await pollUntil(st => st.totalLikes === 100, 24, 250); // like batch lands
check('flood survived, depth state sane (spin 54 after one slip cycle, 22 sided, votes 1-1, chant 2/3)',
  s.charge === 54 && s.overflows === 1 && Object.keys(s.sides).length === 22 &&
  s.greaseVotes === 1 && s.spikesVotes === 1 && s.chantVotes === 2 && s.mode === null &&
  s.totalGifts === 2 && s.totalLikes === 100 && s.progress.left === 2 && s.progress.right === 1,
  `charge=${s.charge} sides=${Object.keys(s.sides).length} votes=${s.greaseVotes}-${s.spikesVotes} chant=${s.chantVotes} gifts=${s.totalGifts} likes=${s.totalLikes} progress=${s.progress.left}-${s.progress.right}`);
await page.screenshot({ path: path.join(OUT, '093-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '093-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-093: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
