// Depth proof for 097-needle-in-a-haystack: node tests/depth-097.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (glint MAGNET claim 60-99 = sweep 3 squares +10s / 100 hay
// avalanche re-covers up to 4 searched floored at half, RAKE/SIFT first-to-3
// tactic vote with real gust/hint/cooldown deltas, GOAT chant x3 vs FENCE x3
// + expiry trample, LANTERN x3 half-searched comeback re-armed per round,
// GOLDEN FORK every 5 gifts +shield+hint, Farmhand XP ranks persisted in
// localStorage), normal coordinate/HINT/like-gust/gift/share/follow/join flow
// unchanged (depth words intercepted before coordinate/HINT handling and never
// search/hint themselves; inactive FENCE/LANTERN/FORK are no-ops), 0
// pageerrors, screenshots tests/screenshots/depth/097-*.png. Exact accounting
// uses sync before/after snapshots so timers cannot interleave.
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
const URL1 = `http://127.0.0.1:${port}/games/097-needle-in-a-haystack/?sim=1`;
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
const pumps = (n, pfx) => Array.from({ length: n }, (_, i) => ({ type: 'comment', name: pfx + i, text: 'MAGNET' }));
const guesses = (coords, pfx) => coords.map((c, i) => ({ type: 'comment', name: pfx + i, text: c }));
// charge to exactly 99 without MAGNET claim (it would claim at >=60):
// 9 pumps 54 + 3 large gifts 42 + chat 3 (volcanoes re-cover nothing: 0 searched)
const to99 = pfx => [...pumps(9, pfx),
  { type: 'gift', name: pfx + 'Big1', coins: 999 }, { type: 'gift', name: pfx + 'Big2', coins: 999 },
  { type: 'gift', name: pfx + 'Big3', coins: 999 },
  { type: 'comment', name: pfx + 'Chat', text: 'almost there ' + pfx }];

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: search round1 needle C5, glint 0, no votes/mode/goat/lantern/fork/shield/XP, periodic herd armed',
  s.phase === 'search' && s.round === 1 && s.needleZone === 'C5' && s.searched === 0 &&
  s.charge === 0 && s.magnetClaims === 0 && s.rakeVotes === 0 && s.siftVotes === 0 &&
  s.mode === null && s.goldenPending === 0 && s.lantern === null && s.shield === false &&
  s.chantVotes === 0 && s.topFarmhand === null && s.hazards === 0 &&
  s.hazardInMs > 0 && s.hazardInMs <= 50000 &&
  s.depthDelta.gustPatches === 1 && s.depthDelta.hintCells === 9 &&
  s.depthDelta.guessCooldownMs === 1500,
  `charge=${s.charge} mode=${s.mode} hazardInMs=${s.hazardInMs}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#nh-header'),
    scene: r('#nh-scene'), cta: document.getElementById('nh-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE 48px row, below header, above scene, scene 966px (unchanged)',
  rects.strip.height === 48 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 965 && rects.scene.height <= 967,
  JSON.stringify(rects));
check('CTA teaches MAGNET/FENCE/LANTERN/FORK', /MAGNET/.test(rects.cta) && /FENCE/.test(rects.cta) &&
  /LANTERN/.test(rects.cta) && /FORK/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '097-idle.png') });

// ---- 2) inactive depth words search/hint nobody; normal flow exact ----
await reset();
let r = await emitAround([
  { type: 'comment', name: 'Cleo', text: 'FENCE' },
  { type: 'comment', name: 'Dan', text: 'LANTERN' },
  { type: 'comment', name: 'Eve', text: 'FORK' },
]);
s = r.after;
check('FENCE/LANTERN/FORK with nothing active: no search/hint, no charge/XP/shield',
  s.searched === 0 && s.totalGuesses === 0 && s.hintCellCount === 0 && s.charge === 0 &&
  s.fenceWins === 0 && s.lanternWins === 0 && s.forkClaims === 0 && s.shield === false &&
  !s.farmXP.Cleo && !s.farmXP.Dan && !s.farmXP.Eve,
  `searched=${s.searched} charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Hank', text: 'magnet please' }]); // not exact-match
s = r.after;
check('"magnet please" is not a command: plain chat glint +3, 1 XP, no claim/search',
  s.charge === 3 && s.magnetClaims === 0 && s.searched === 0 && s.farmXP.Hank.xp === 1,
  `charge=${s.charge}`);
await reset();
r = await emitAround([
  { type: 'comment', name: 'Ava', text: 'A1' },        // searches, glint +2
  { type: 'comment', name: 'Ava', text: 'A2' },        // guess cooldown, blocked
  { type: 'comment', name: 'Hal', text: 'A1' },        // duplicate square, ignored
  { type: 'comment', name: 'Ben', text: 'HINT' },      // quadrant hint 9 cells, glint +2
  { type: 'like', name: 'Cleo', count: 100 },          // wind gust +1 square, glint +10
  { type: 'gift', name: 'Dan', coins: 10 },            // small gift hint, glint +6
  { type: 'share', name: 'Eve' },                      // hay rain, glint +5
  { type: 'follow', name: 'Fay' },                     // free hint, glint +5
  { type: 'join', name: 'Gil' },                       // prompt only
]);
s = r.after;
check('guess/cooldown/duplicate/HINT/gust/gift/share/follow/join unchanged: glint 30 exact, searched 2',
  s.searched === 2 && s.totalGuesses === 1 && s.hintCellCount === 9 &&
  s.charge === 30 && s.giftsSeen === 1 && s.totalGifts === 1 && s.totalLikes === 100 &&
  s.pendingLikes === 0 && s.farmXP.Ava.xp === 2 && !s.farmXP.Hal &&
  s.farmXP.Ben.xp === 1 && s.farmXP.Dan.xp === 5 && s.farmXP.Eve.xp === 3 && s.farmXP.Fay.xp === 5,
  `charge=${s.charge} searched=${s.searched} guesses=${s.totalGuesses}`);

// ---- 3) RAKE/SIFT tactic vote: switchable, first to 3, deltas real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'RAKE' },
  { type: 'comment', name: 'Ben', text: 'sift' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'RAKE' }]);
s = await state();
check('RAKE leading 2-1 but under 3: no tactic, voters +2 XP, no search/charge',
  s.mode === null && s.rakeVotes === 2 && s.siftVotes === 1 && s.farmXP.Ava.xp === 2 &&
  s.charge === 0 && s.searched === 0 && s.depthDelta.gustPatches === 1,
  `mode=${s.mode} votes=${s.rakeVotes}-${s.siftVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'SIFT' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'SIFT' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no tactic, no double XP',
  s.mode === null && s.rakeVotes === 1 && s.siftVotes === 2 && s.farmXP.Cleo.xp === 2,
  `votes=${s.rakeVotes}-${s.siftVotes}`);
await emit([{ type: 'comment', name: 'Dave', text: 'RAKE' },
  { type: 'comment', name: 'Eve', text: 'RAKE' }]); // RAKE reaches 3
s = await state();
check('first to 3: RAKE tactic ~45s, votes reset, gust 2 patches, guess cooldown 750ms',
  s.mode === 'rake' && s.modeRemainingMs > 40000 && s.rakeVotes === 0 && s.siftVotes === 0 &&
  s.depthDelta.gustPatches === 2 && s.depthDelta.hintCells === 9 &&
  s.depthDelta.guessCooldownMs === 750,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)}`);
r = await emitAround([{ type: 'like', name: 'Fay', count: 100 }]); // rake gust clears 2
check('RAKE wind gust clears 2 patches (not 1), glint +10',
  r.after.searched === r.before.searched + 2 && r.after.phase === 'search' &&
  r.after.charge === r.before.charge + 10,
  `searched ${r.before.searched}->${r.after.searched} charge=${r.after.charge}`);
await emit([{ type: 'comment', name: 'Ava', text: 'A1' }]);
await page.waitForTimeout(850); // past halved 750ms cooldown, inside normal 1500ms
r = await emitAround([{ type: 'comment', name: 'Ava', text: 'A2' }]);
check('RAKE halved guess cooldown is real: second guess at ~850ms searches',
  r.after.searched === r.before.searched + 1 && r.after.totalGuesses === r.before.totalGuesses + 1,
  `searched ${r.before.searched}->${r.after.searched}`);
await emit([{ type: 'comment', name: 'Fay', text: 'SIFT' },
  { type: 'comment', name: 'Gil', text: 'SIFT' },
  { type: 'comment', name: 'Hal', text: 'SIFT' }]); // fresh vote replaces RAKE
s = await state();
check('fresh vote first to 3: SIFT tactic replaces RAKE, hint 4 cells, cooldown back to 1500ms',
  s.mode === 'sift' && s.modeRemainingMs > 40000 &&
  s.depthDelta.gustPatches === 1 && s.depthDelta.hintCells === 4 &&
  s.depthDelta.guessCooldownMs === 1500,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)}`);
r = await emitAround([{ type: 'comment', name: 'Ben', text: 'HINT' }]);
check('SIFT hint really glows a precise 2x2 patch (4 cells, not 9)',
  r.after.hintCellCount === 4, `hintCells=${r.after.hintCellCount}`);

// ---- 4) glint boundaries 59 / 60 / 99 / 100 ----
await reset();
await emit([...pumps(9, 'P'), { type: 'comment', name: 'Chat1', text: 'raise the glint!' }]); // 54+3=57
await emit([{ type: 'like', name: 'Liam', count: 20 }]); // +2 glint, no gust yet
s = await state();
check('boundary setup: glint exactly 59 (9 pumps + chat + 20 likes), no claim yet',
  s.charge === 59 && s.magnetClaims === 0 && s.searched === 0, `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'New1', text: 'MAGNET' }]);
check('MAGNET at 59 does not claim: pumps +6 to 65, no sweep',
  r.after.charge === 65 && r.after.magnetClaims === 0 && r.after.searched === 0,
  `charge=${r.after.charge}`);
await reset();
await emit(pumps(10, 'Q')); // exactly 60
s = await state();
check('ten pumps raise glint to exactly 60, pumpers search nothing, earn no XP',
  s.charge === 60 && s.searched === 0 && !s.farmXP.Q0, `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Vic', text: 'MAGNET' }]);
check('MAGNET claim at exactly 60: sweeps 3 squares, +10s timer, glint spent, 10 XP',
  r.after.magnetClaims === 1 && r.after.charge === 0 && r.after.phase === 'search' &&
  r.after.searched === r.before.searched + 3 &&
  r.after.roundRemainingMs >= r.before.roundRemainingMs + 9000 &&
  r.after.farmXP.Vic.xp === 10,
  `searched ${r.before.searched}->${r.after.searched} timer +${r.after.roundRemainingMs - r.before.roundRemainingMs}ms`);
await reset();
await emit(to99('R')); // 54+42+3=99
s = await state();
check('glint at 99 (claim-window edge), no avalanche yet', s.charge === 99 && s.overflows === 0,
  `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Wyn', text: 'MAGNET' }]);
check('MAGNET claim at 99: sweeps 3 squares, glint spent, no avalanche',
  r.after.magnetClaims === 1 && r.after.overflows === 0 && r.after.charge === 0 &&
  r.after.searched === r.before.searched + 3 && r.after.phase === 'search',
  `searched ${r.before.searched}->${r.after.searched}`);
await reset();
await emit(guesses(['A1', 'B1', 'D1', 'E1', 'F1', 'A2'], 'G')); // searched 6, glint 12
await emit([...pumps(7, 'S'), // 12+42=54
  ...[0, 1, 2, 3, 4].map(i => ({ type: 'gift', name: 'SSml' + i, coins: 10 })), // +30=84
  { type: 'share', name: 'SShare' }, { type: 'follow', name: 'SFollow' }, // +10=94
  { type: 'comment', name: 'SChat', text: 'one more push!' }, // +3=97
  { type: 'like', name: 'SLike', count: 20 }]); // +2=99
s = await state();
check('avalanche setup: glint 99, searched 6', s.charge === 99 && s.searched === 6,
  `charge=${s.charge} searched=${s.searched}`);
r = await emitAround([{ type: 'comment', name: 'Zed', text: 'avalanche incoming!' }]); // chat +3 crosses 100
check('glint hitting 100 unspent: HAY AVALANCHE re-covers 3, half the search survives (floor)',
  r.after.overflows === 1 && r.after.charge === 0 && r.after.magnetClaims === 0 &&
  r.after.lastAvalancheRecovered === 3 && r.after.searched === 3 && r.after.phase === 'search',
  `searched ${r.before.searched}->${r.after.searched} recovered=${r.after.lastAvalancheRecovered}`);

// ---- 5) GOAT hazard: chant, fence, cooldown, expiry ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'GOAT' },
  { type: 'comment', name: 'Ben', text: 'GOAT' },
  { type: 'comment', name: 'Ben', text: 'GOAT' }]); // duplicate ignored
s = await state();
check('GOAT x2 distinct (duplicate ignored): chant 2/3, no herd, chanters no search/XP',
  s.chantVotes === 2 && s.hazards === 0 && s.hazardActive === false &&
  s.searched === 0 && !s.farmXP.Ava,
  `chant=${s.chantVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'GOAT' }]); // 3rd starts it
s = await state();
check('3rd GOAT starts the hazard: herd in, FENCE open 0/3, chant reset',
  s.hazards === 1 && s.hazardActive === true && s.fence === 0 && s.chantVotes === 0,
  `hazards=${s.hazards} fence=${s.fence}`);
await emit([{ type: 'comment', name: 'Dave', text: 'GOAT' }]);
s = await state();
check('GOAT during the hazard is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'Ava', text: 'FENCE' },
  { type: 'comment', name: 'Ben', text: 'FENCE' },
  { type: 'comment', name: 'Ben', text: 'FENCE' }]); // duplicate ignored
s = await state();
check('FENCE x2 distinct (duplicate ignored): herd still in at 2/3, no search from FENCE',
  s.hazardActive === true && s.fence === 2 && s.searched === 0 && s.farmXP.Ava.xp === 5,
  `fence=${s.fence}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'FENCE' }]); // 3rd clears
s = await state();
check('3rd FENCE mends the fence: +10 glint, hazard spent, menders +5 XP',
  s.fenceWins === 1 && s.hazardActive === false && s.fence === null &&
  s.charge === 10 && s.farmXP.Cleo.xp === 5,
  `charge=${s.charge}`);
await emit([{ type: 'comment', name: 'Dave', text: 'GOAT' },
  { type: 'comment', name: 'Eve', text: 'GOAT' },
  { type: 'comment', name: 'Fay', text: 'GOAT' }]); // inside 20s cooldown
s = await state();
check('GOAT chant inside cooldown is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await reset();
await emit(guesses(['A1', 'B1', 'D1', 'E1', 'F1', 'A2'], 'U')); // searched 6, glint 12
await emit([{ type: 'comment', name: 'UChat', text: 'goats incoming?' }]); // glint 15
await emit([{ type: 'comment', name: 'Xena', text: 'GOAT' },
  { type: 'comment', name: 'Yuri', text: 'GOAT' },
  { type: 'comment', name: 'Zoe', text: 'GOAT' }]); // fresh names: engine dedupes repeats
s = await state();
check('expiry setup: glint 15, searched 6, goat herd in',
  s.charge === 15 && s.searched === 6 && s.hazardActive === true && s.fence === 0,
  `charge=${s.charge} searched=${s.searched}`);
const hazardChip = await page.evaluate(() => document.getElementById('d-context').textContent);
check('hazard strip chip shows FENCE 0/3 for the screenshot', /FENCE 0\/3/.test(hazardChip), hazardChip);
await page.screenshot({ path: path.join(OUT, '097-busy.png') });
s = await pollUntil(st => st.hazardWins === 1, 48, 250); // 8s counter window
check('goat expiry: trample costs glint 15->0, re-covers 3 (half survives), hazard spent',
  s.hazardWins === 1 && s.fenceWins === 0 && s.hazardActive === false &&
  s.charge === 0 && s.searched === 3,
  `charge=${s.charge} searched=${s.searched} hazardWins=${s.hazardWins}`);

// ---- 6) GOLDEN FORK every 5 gifts + shield vs avalanche ----
await reset();
await emit(guesses(['A1', 'B1', 'D1', 'E1'], 'V')); // searched 4, glint 8
r = await emitAround([0, 1, 2, 3, 4].map(i => ({ type: 'gift', name: 'VG' + i, coins: 10 })));
s = r.after;
check('5 small gifts: glint 38, GOLDEN FORK pending, searched untouched',
  s.charge === 38 && s.goldenPending === 1 && s.giftsSeen === 5 && s.searched === 4,
  `charge=${s.charge} pending=${s.goldenPending}`);
r = await emitAround([{ type: 'comment', name: 'Vic', text: 'FORK' }]);
s = r.after;
check('FORK claims golden fork: shield up, quadrant hint 9 cells, 15 XP',
  s.forkClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  s.hintCellCount === 9 && s.farmXP.Vic.xp === 15,
  `shield=${s.shield} hintCells=${s.hintCellCount}`);
await emit([{ type: 'comment', name: 'Wyn', text: 'FORK' }]); // nothing pending
s = await state();
check('FORK with none pending is a no-op', s.forkClaims === 1 && !s.farmXP.Wyn,
  `claims=${s.forkClaims}`);
await emit([...pumps(4, 'W'), // 38+24=62 (pump at 56 allowed, next would claim)
  ...[0, 1, 2, 3, 4].map(i => ({ type: 'gift', name: 'WG' + i, coins: 10 })), // +30=92
  { type: 'share', name: 'WShare' }, // +5=97
  { type: 'like', name: 'WLike', count: 20 }]); // +2=99
s = await state();
check('shield setup: glint 99, searched 4, shield up',
  s.charge === 99 && s.searched === 4 && s.shield === true,
  `charge=${s.charge} searched=${s.searched}`);
r = await emitAround([{ type: 'comment', name: 'Xiu', text: 'shield avalanche!' }]); // chat +3 avalanches into shield
check('avalanche: golden shield absorbs it (shield spent, no squares re-covered)',
  r.after.overflows === 1 && r.after.shield === false && r.after.shieldedPenalties === 1 &&
  r.after.searched === 4 && r.after.charge === 0 && r.after.lastAvalancheRecovered === 0,
  `searched=${r.after.searched} shielded=${r.after.shieldedPenalties}`);

// ---- 7) LANTERN comeback: half-searched, target, re-arm per round ----
await reset();
const rows123 = [];
for (const row of [1, 2, 3]) for (const col of 'ABCDEF') rows123.push(col + row);
await emit(guesses(rows123, 'L')); // searched 18/36, needle C5 untouched, glint 36
s = await pollUntil(st => st.lantern !== null, 24, 250);
check('half the grid searched, needle hidden: LANTERN comeback opens',
  s.searched === 18 && s.phase === 'search' && s.lantern === 0 && s.lanternUsed === false,
  `searched=${s.searched} lantern=${s.lantern}`);
await emit([{ type: 'comment', name: 'Ava', text: 'LANTERN' },
  { type: 'comment', name: 'Ava', text: 'LANTERN' }, // duplicate ignored
  { type: 'comment', name: 'Ben', text: 'LANTERN' }]);
s = await state();
check('LANTERN x2 distinct (duplicate ignored): comeback still open at 2/3, lighters +10 XP',
  s.lantern === 2 && s.lanternWins === 0 && s.farmXP.Ava.xp === 10,
  `lantern=${s.lantern}`);
r = await emitAround([{ type: 'comment', name: 'Cleo', text: 'LANTERN' }]); // 3rd lights it
check('3rd LANTERN lights the haystack: hint 9 cells, clears 2, +15s, spent this round',
  r.after.lanternWins === 1 && r.after.lantern === null && r.after.lanternUsed === true &&
  r.after.hintCellCount === 9 && r.after.searched === r.before.searched + 2 &&
  r.after.phase === 'search' &&
  r.after.roundRemainingMs >= r.before.roundRemainingMs + 14000 &&
  r.after.farmXP.Cleo.xp === 10,
  `searched ${r.before.searched}->${r.after.searched} timer +${r.after.roundRemainingMs - r.before.roundRemainingMs}ms`);
await emit([{ type: 'comment', name: 'Dave', text: 'C5' }]); // find the needle, end round 1
s = await pollUntil(st => st.round === 2 && st.phase === 'search', 40, 250);
check('next haystack: LANTERN re-armed (lanternUsed false), finder Dave crowned round 1',
  s.round === 2 && s.phase === 'search' && s.lanternUsed === false && s.lantern === null &&
  s.searched === 0 && s.farmXP.Dave.xp >= 25,
  `round=${s.round} lanternUsed=${s.lanternUsed} needle=${s.needleZone}`);
const allCoords = [];
for (const row of [1, 2, 3, 4, 5, 6]) for (const col of 'ABCDEF') allCoords.push(col + row);
await emit(guesses(allCoords.filter(c => c !== s.needleZone).slice(0, 18), 'M'));
s = await pollUntil(st => st.lantern !== null, 24, 250);
check('re-armed LANTERN reopens at half-searched in round 2',
  s.searched === 18 && s.lantern === 0 && s.phase === 'search',
  `searched=${s.searched} lantern=${s.lantern}`);

// ---- 8) XP ranks persist across reload; reset clears ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'RAKE' },  // +2 XP
  { type: 'share', name: 'Ava' },                            // +3 XP
  { type: 'follow', name: 'Ava' }]);                         // +5 XP = 10 -> Searcher
s = await state();
check('Ava earns 10 XP and ranks up to Searcher', s.farmXP.Ava.xp === 10 && s.farmXP.Ava.rank === 1 &&
  s.topFarmhand.name === 'Ava' && s.topFarmhand.rank === 'Searcher',
  `xp=${s.farmXP.Ava.xp} rank=${s.topFarmhand.rank}`);
await page.reload({ waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: farmhand XP restored from localStorage (Ava 10 XP Searcher on top), glint fresh',
  s.farmXP.Ava && s.farmXP.Ava.xp === 10 && s.topFarmhand.name === 'Ava' &&
  s.topFarmhand.rank === 'Searcher' && s.charge === 0,
  `top=${JSON.stringify(s.topFarmhand)} charge=${s.charge}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('097-needle-in-a-haystack-farmhands'));
check('reset clears farmhand XP + localStorage', s.topFarmhand === null && stored === null,
  `stored=${stored}`);

// ---- 9) flood ----
await reset();
const flood = [];
for (let i = 0; i < 40; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: 'find it find it ' + i });
flood.push(...guesses(['A1', 'B1', 'C1', 'D1', 'E1', 'F1', 'A2', 'B2', 'C2', 'D2'], 'FG'));
flood.push({ type: 'comment', name: 'Fan0', text: 'RAKE' },
  { type: 'comment', name: 'Fan1', text: 'SIFT' },
  { type: 'comment', name: 'Fan2', text: 'GOAT' },
  { type: 'comment', name: 'Fan3', text: 'GOAT' },
  { type: 'gift', name: 'Fan0', coins: 10 },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'like', name: 'Fan0', count: 100 },
  { type: 'share', name: 'Fan0' },
  { type: 'follow', name: 'Fan2' });
await emit(flood);
s = await state();
check('flood survived, depth state sane (glint <100, avalanche fired, votes 1-1, chant 2/3)',
  s.charge >= 0 && s.charge < 100 && s.overflows >= 1 && s.searched >= 10 &&
  s.rakeVotes === 1 && s.siftVotes === 1 && s.chantVotes === 2 && s.mode === null &&
  s.totalGifts === 2 && s.totalLikes === 100,
  `charge=${s.charge} searched=${s.searched} votes=${s.rakeVotes}-${s.siftVotes} chant=${s.chantVotes} gifts=${s.totalGifts} likes=${s.totalLikes} mode=${s.mode}`);
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '097-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-097: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
