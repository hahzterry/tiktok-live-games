// Depth proof for 087-sand-breaker: node tests/depth-087.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (dune-charge DUNE claim 60-99 +8 gold queued / 100 tide
// wash, WET/DRY first-to-3 sand vote with real wet-crack and dry +2/comment
// effects, GULL x3 distinct vs SCARE x3 + expiry bite, DUMP x3 near-clear
// comeback re-armed by the next round, GOLDEN SHELL every 5 gifts +shield,
// Beach Crew XP ranks persisted in localStorage), normal any-comment/like/
// gift/share/follow flow unchanged (depth words intercepted before the
// any-comment block and drop no block themselves), streamer click/SPACE/
// charged dig + auto-dig fallback unchanged, depth charge/XP + queued
// blocks carrying across a round rollover, 0 pageerrors, screenshots
// tests/screenshots/depth/087-*.png. Exact queue/contributor accounting
// uses sync before/after snapshots (queue lands 5/s, auto-dig 1.1s,
// round timer 15s); hazard expiry waits are the 8s counter window.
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
const URL1 = `http://127.0.0.1:${port}/games/087-sand-breaker/?sim=1`;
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
// emit + read before/after in one JS turn so landing/auto-dig cannot interleave
const emitAround = evs => page.evaluate((list) => {
  const before = window.__tiklive.state();
  for (const e of list) window.TikLive.emit({ ...e, viewer: { name: e.name, photoUrl: '' } });
  return { before, after: window.__tiklive.state() };
}, evs);
// streamer SPACE dig (tap) with sync before/after
const spaceDig = () => page.evaluate(() => {
  const before = window.__tiklive.state();
  document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' }));
  document.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
  return { before, after: window.__tiklive.state() };
});
// streamer Shift+click charged dig on canvas block index, sync before/after
const shiftClickBlock = idx => page.evaluate((i) => {
  const before = window.__tiklive.state();
  const cv = document.getElementById('sdb-canvas');
  const r = cv.getBoundingClientRect();
  const col = i % 8, row = Math.floor(i / 8);
  const x = r.left + (40 + col * 120 + 56) / 1032 * r.width;
  const y = r.top + (292 + row * 100 + 46) / 1000 * r.height;
  cv.dispatchEvent(new MouseEvent('click', { clientX: x, clientY: y, shiftKey: true, bubbles: true }));
  return { before, after: window.__tiklive.state() };
}, idx);
const contrib = (st, name) => (st.contributors.find(c => c.name === name) || {}).blocks || 0;

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: dune 0, no votes/sand, no gull/dump/shell/shield/crew, periodic raid armed, digging round 1',
  s.charge === 0 && s.duneClaims === 0 && s.wetVotes === 0 && s.dryVotes === 0 && s.sandMode === null &&
  s.goldenPending === 0 && s.dump === null && s.shield === false && s.gullVotes === 0 &&
  s.topCrew === null && s.phase === 'digging' && s.round === 1 && s.queueLength === 0 &&
  s.hazards === 0 && s.hazardInMs > 0 && s.hazardInMs <= 50000 && s.blocksOnField >= 11,
  `charge=${s.charge} sand=${s.sandMode} hazardInMs=${s.hazardInMs} blocks=${s.blocksOnField}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#sdb-header'),
    scene: r('#sdb-scene'), cta: document.getElementById('sdb-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above scene, scene 1006px (unchanged)',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1005 && rects.scene.height <= 1007,
  JSON.stringify(rects));
check('CTA teaches DUNE/SCARE/SHELL', /DUNE/.test(rects.cta) && /SCARE/.test(rects.cta) && /SHELL/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '087-idle.png') });

// ---- 2) inactive depth words drop no block; normal flow exact ----
await reset();
let r = await emitAround([
  { type: 'comment', name: 'Cleo', text: 'SCARE' },
  { type: 'comment', name: 'Dan', text: 'DUMP' },
  { type: 'comment', name: 'Eve', text: 'SHELL' },
]); // nothing active: no block, no charge, no XP
s = r.after;
check('SCARE/DUMP/SHELL with nothing active: no block queued, no charge/XP/contribution',
  s.queueLength === r.before.queueLength && s.charge === 0 &&
  s.scareWins === 0 && s.dumpWins === 0 && s.shellClaims === 0 &&
  !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve && contrib(s, 'Cleo') === 0,
  `queue=${s.queueLength} charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Hank', text: 'dune please' }]); // not exact-match
s = r.after;
check('"dune please" is not a command: +1 photo block queued, dune 3, 1 XP, no claim',
  s.queueLength === r.before.queueLength + 1 && contrib(s, 'Hank') === 1 &&
  s.charge === 3 && s.duneClaims === 0 && s.crew.Hank.xp === 1,
  `queue=${s.queueLength} charge=${s.charge}`);
await reset();
r = await emitAround([
  { type: 'comment', name: 'Ava', text: 'bury him!' },   // +1 block, dune 3
  { type: 'comment', name: 'Liam', text: 'sand!' },       // +1, dune 6
  { type: 'like', name: 'Ava', count: 10 },               // +1 block, dune 7
  { type: 'gift', name: 'Liam', coins: 10 },              // small +5, dune 13
  { type: 'gift', name: 'Maya', coins: 199 },             // medium +15, dune 23
  { type: 'share', name: 'Liam' },                        // +3, dune 28
  { type: 'follow', name: 'Ethan' },                      // +5 gold, dune 33
]);
s = r.after;
check('comment/like/small/medium/share/follow unchanged: queue +31 (5 gold), dune 33, contributions exact',
  s.queueLength === r.before.queueLength + 31 && s.queuedGold === 5 && s.charge === 33 &&
  contrib(s, 'Ava') === 2 && contrib(s, 'Liam') === 9 && contrib(s, 'Maya') === 15 &&
  contrib(s, 'Ethan') === 5 && s.crew.Liam.xp === 9 && s.crew.Maya.xp === 8 && s.crew.Ethan.xp === 5,
  `queue=${s.queueLength} gold=${s.queuedGold} charge=${s.charge}`);
r = await emitAround([{ type: 'gift', name: 'Noah', coins: 999 }]); // large sandstorm
s = r.after;
check('large gift sandstorm unchanged: queue +40, dune 47, Noah 40 blocks/20 XP',
  s.queueLength === r.before.queueLength + 40 && s.charge === 47 &&
  contrib(s, 'Noah') === 40 && s.crew.Noah.xp === 20,
  `queue=${s.queueLength} charge=${s.charge}`);

// ---- 3) streamer dig controls + auto-dig unchanged ----
await reset();
r = await spaceDig();
check('SPACE digs top block: blocks -1, dug +1, combo chains +1, auto-dig paused',
  r.after.blocksOnField === r.before.blocksOnField - 1 &&
  r.after.dugThisRound === r.before.dugThisRound + 1 &&
  r.after.combo === r.before.combo + 1 && r.after.autoDigPaused === true,
  `blocks=${r.before.blocksOnField}->${r.after.blocksOnField} combo=${r.after.combo}`);
const comboBefore = r.after.combo;
r = await spaceDig(); r = await spaceDig();
check('digs inside combo window chain: combo +2', r.after.combo === comboBefore + 2, `combo=${r.after.combo}`);
r = await shiftClickBlock(0);
check('Shift+click charged dig clears 5: blocks -5, dug +5, chargedDigBlocks 5',
  r.after.blocksOnField === r.before.blocksOnField - 5 &&
  r.after.dugThisRound === r.before.dugThisRound + 5 && r.after.chargedDigBlocks === 5,
  `blocks=${r.before.blocksOnField}->${r.after.blocksOnField}`);
await reset();
await spaceDig(); // pause auto-dig for the hold
await page.evaluate(() => document.dispatchEvent(new KeyboardEvent('keydown', { code: 'Space' })));
await page.waitForTimeout(700); // hold >= chargedHoldMs 600
r = await page.evaluate(() => {
  const before = window.__tiklive.state();
  document.dispatchEvent(new KeyboardEvent('keyup', { code: 'Space' }));
  return { before, after: window.__tiklive.state() };
});
// charged radius around the top block truncates at the pile end (top-2..top)
const holdExpected = r.before.blocksOnField - Math.max(0, r.before.blocksOnField - 3);
check('hold SPACE charged dig clears its radius on release',
  r.after.blocksOnField === r.before.blocksOnField - holdExpected &&
  r.after.dugThisRound === r.before.dugThisRound + holdExpected && holdExpected >= 3,
  `blocks=${r.before.blocksOnField}->${r.after.blocksOnField}`);
await reset();
s = await pollUntil(x => x.dugThisRound >= 1, 20, 200);
check('auto-dig fallback digs unattended (1.1s cadence, enabled)',
  s.dugThisRound >= 1 && s.autoDigEnabled === true && s.autoDigMs === 1100,
  `dug=${s.dugThisRound} autoDigMs=${s.autoDigMs}`);

// ---- 4) WET/DRY sand vote: switchable, first to 3, both effects real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'WET' },
  { type: 'comment', name: 'Ben', text: 'dry' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'WET' }]);
s = await state();
check('WET leading 2-1 but under 3: no sand mode, voters +2 XP, no blocks/charge',
  s.sandMode === null && s.wetVotes === 2 && s.dryVotes === 1 && s.crew.Ava.xp === 2 &&
  s.charge === 0 && s.queueLength === 0 && contrib(s, 'Ava') === 0,
  `sand=${s.sandMode} votes=${s.wetVotes}-${s.dryVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'DRY' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'DRY' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no mode, no double XP',
  s.sandMode === null && s.wetVotes === 1 && s.dryVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.wetVotes}-${s.dryVotes}`);
await emit([{ type: 'comment', name: 'Dave', text: 'DRY' }]); // third dry vote
s = await state();
check('first to 3: DRY sand for ~45s, votes reset',
  s.sandMode === 'dry' && s.wetVotes === 0 && s.dryVotes === 0 && s.sandRemainingMs > 40000,
  `sand=${s.sandMode} remaining=${s.sandRemainingMs}`);
r = await emitAround([{ type: 'comment', name: 'Frank', text: 'more sand' },
  { type: 'like', name: 'Frank', count: 10 }]);
s = r.after;
check('DRY effect: comment queues +2 (like still +1), Frank 3 blocks, dune 4',
  s.queueLength === r.before.queueLength + 3 && contrib(s, 'Frank') === 3 && s.charge === 4,
  `queue=${r.before.queueLength}->${s.queueLength} charge=${s.charge}`);
await emit([{ type: 'comment', name: 'Ivy', text: 'WET' },
  { type: 'comment', name: 'Jack', text: 'WET' }, { type: 'comment', name: 'Kim', text: 'WET' }]);
s = await state();
check('fresh vote first to 3: WET sand replaces DRY', s.sandMode === 'wet' && s.sandRemainingMs > 40000,
  `sand=${s.sandMode}`);
await spaceDig(); // pause auto-dig while the wet block lands
r = await emitAround([{ type: 'comment', name: 'Wetty', text: 'splash' }]);
s = r.after;
check('WET effect: comment queues 1 wet block', s.queuedWet === 1 && contrib(s, 'Wetty') === 1,
  `queuedWet=${s.queuedWet}`);
s = await pollUntil(x => x.blocks.length && x.blocks[x.blocks.length - 1].name === 'Wetty' &&
  x.blocks[x.blocks.length - 1].wet === true, 30, 100);
check('wet block lands wet on top of the pile', s.blocks[s.blocks.length - 1].wet === true,
  `top=${JSON.stringify(s.blocks[s.blocks.length - 1])} blocks=${s.blocksOnField}`);
r = await spaceDig();
check('first dig on wet block only cracks it dry: blocks/dug/combo unchanged, top now dry',
  r.after.blocksOnField === r.before.blocksOnField &&
  r.after.dugThisRound === r.before.dugThisRound && r.after.combo === r.before.combo &&
  r.after.blocks[r.after.blocks.length - 1].wet === false,
  `blocks=${r.after.blocksOnField} dug=${r.after.dugThisRound} combo=${r.after.combo}`);
r = await spaceDig();
check('second dig removes the cracked block: blocks -1, dug +1',
  r.after.blocksOnField === r.before.blocksOnField - 1 &&
  r.after.dugThisRound === r.before.dugThisRound + 1,
  `blocks=${r.before.blocksOnField}->${r.after.blocksOnField}`);

// ---- 5) DUNE pump, GOLDEN SHELL at 5th gift, dune to 61, claim ----
await reset();
await comment('Mia', 'DUNE'); // under 60: pumps dune +6, no block/XP
s = await state();
check('DUNE under 60 pumps dune: charge 6, no claim, no block/XP',
  s.charge === 6 && s.duneClaims === 0 && s.queueLength === 0 && !s.crew.Mia && contrib(s, 'Mia') === 0,
  `charge=${s.charge}`);
r = await emitAround(['Ava', 'Liam', 'Noah', 'Ethan', 'Ruby'].map(name => ({ type: 'gift', name, coins: 10 })));
s = r.after;
check('5 small gifts: queue +25, dune 36, GOLDEN SHELL pending',
  s.queueLength === r.before.queueLength + 25 && s.charge === 36 &&
  s.giftsSeen === 5 && s.goldenPending === 1,
  `queue=${s.queueLength} charge=${s.charge} golden=${s.goldenPending}`);
r = await emitAround([{ type: 'comment', name: 'Vic', text: 'SHELL' }]);
s = r.after;
check('SHELL claims golden shell: +5 gold queued, shield up, Vic 5 blocks/15 XP Beach Regular on top',
  s.shellClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  s.queueLength === r.before.queueLength + 5 && s.queuedGold === r.before.queuedGold + 5 &&
  contrib(s, 'Vic') === 5 && s.crew.Vic.xp === 15 && s.crew.Vic.rank === 1 && s.topCrew.name === 'Vic',
  `queue=${s.queueLength} gold=${s.queuedGold} topCrew=${JSON.stringify(s.topCrew)}`);
r = await emitAround([
  { type: 'share', name: 'Ava' },        // +3 blocks, dune 41
  { type: 'follow', name: 'Liam' },      // +5 gold, dune 46
  { type: 'comment', name: 'Heidi', text: 'hello beach' }, // +1, dune 49
  { type: 'comment', name: 'Nina', text: 'DUNE' },         // pump 55
  { type: 'comment', name: 'Omar', text: 'DUNE' },         // pump 61 (DUNE window)
]);
s = r.after;
check('share/follow/chat/pumps charge dune to 61, queue +9',
  s.charge === 61 && s.queueLength === r.before.queueLength + 9,
  `charge=${s.charge} queue=${s.queueLength}`);
const stripDom = await page.evaluate(() => ({
  dune: document.getElementById('d-dune').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows DUNE ready/vote/context/rank',
  /DUNE 61/.test(stripDom.dune) && /WET 0/.test(stripDom.vote) &&
  /shield/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '087-feature.png') });
r = await emitAround([{ type: 'comment', name: 'Vic', text: 'DUNE' }]); // claim at 61
s = r.after;
check('DUNE at 61: surge queues +8 gold for Vic, dune spent, Vic 13 blocks/25 XP',
  s.duneClaims === 1 && s.charge === 0 &&
  s.queueLength === r.before.queueLength + 8 && s.queuedGold === r.before.queuedGold + 8 &&
  contrib(s, 'Vic') === 13 && s.crew.Vic.xp === 25,
  `queue=${s.queueLength} gold=${s.queuedGold} charge=${s.charge}`);
// exact claim at 60: ten distinct pumps, no blocks at all
await reset();
await emit(Array.from({ length: 10 }, (_, i) => ({ type: 'comment', name: 'Pump' + i, text: 'DUNE' })));
s = await state();
check('ten pumps charge dune to exactly 60, no blocks/XP',
  s.charge === 60 && s.queueLength === 0 && Object.keys(s.crew).length === 0,
  `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Vince', text: 'DUNE' }]);
s = r.after;
check('DUNE claim at exactly 60: +8 gold queued, dune spent, claimer 10 XP',
  s.duneClaims === 1 && s.charge === 0 && s.queueLength === 8 && s.queuedGold === 8 &&
  contrib(s, 'Vince') === 8 && s.crew.Vince.xp === 10,
  `queue=${s.queueLength} charge=${s.charge}`);

// ---- 6) GULL x3 distinct vs SCARE x3 ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'bury him!' },
  { type: 'comment', name: 'Liam', text: 'sand!' },
  { type: 'comment', name: 'Maya', text: 'more!' }]); // dune 9, queue 3
await emit([{ type: 'comment', name: 'Chaos1', text: 'GULL' },
  { type: 'comment', name: 'Chaos2', text: 'GULL' },
  { type: 'comment', name: 'Chaos1', text: 'GULL' }]); // duplicate chanter
s = await state();
check('GULL x2 distinct (duplicate ignored): chant at 2/3, no raid, chanters no XP/block',
  s.gullVotes === 2 && s.hazards === 0 && s.hazardActive === false && !s.crew.Chaos1 &&
  contrib(s, 'Chaos1') === 0,
  `gull=${s.gullVotes}`);
await comment('Chaos3', 'GULL'); // 3rd distinct chanter summons it
s = await state();
check('3rd GULL starts the seagull raid: hazard on, SCARE open, chant reset',
  s.hazardActive === true && s.hazards === 1 && s.gullScare === 0 && s.gullVotes === 0,
  `hazards=${s.hazards} scare=${s.gullScare}`);
await comment('Chaos4', 'GULL'); // active / 20s cooldown
s = await state();
check('GULL inside cooldown is a no-op', s.hazards === 1 && s.gullVotes === 0, `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'L1', text: 'SCARE' },
  { type: 'comment', name: 'L2', text: 'SCARE' },
  { type: 'comment', name: 'L2', text: 'SCARE' }]); // duplicate
s = await state();
check('SCARE x2 distinct (duplicate ignored): raid still on at 2/3, no blocks from SCARE',
  s.gullScare === 2 && s.scareWins === 0 && s.hazardActive === true && contrib(s, 'L1') === 0,
  `scare=${s.gullScare}`);
await comment('L3', 'SCARE');
s = await state();
check('3rd SCARE scares gulls off: +10 dune (9->19), raid spent, scarers +5 XP',
  s.scareWins === 1 && s.gullScare === null && s.hazardActive === false &&
  s.charge === 19 && s.crew.L1.xp === 5,
  `wins=${s.scareWins} charge=${s.charge}`);
// hazard screenshot in its own setup (a slow screenshot must not eat the 8s window above)
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'bury him!' },
  { type: 'comment', name: 'Liam', text: 'sand!' },
  { type: 'comment', name: 'Maya', text: 'more!' }]);
await emit(['Gale1', 'Gale2', 'Gale3'].map(name => ({ type: 'comment', name, text: 'GULL' })));
s = await pollUntil(x => x.hazardActive && x.gullScare === 0, 20, 100);
await page.waitForTimeout(300);
const hazardChip = await page.evaluate(() => document.getElementById('d-context').textContent);
check('hazard strip chip shows SCARE 0/3 for the screenshot', /SCARE 0\/3/.test(hazardChip), hazardChip);
await page.screenshot({ path: path.join(OUT, '087-hazard.png') });

// ---- 7) gull expiry penalty: scatter + charge -15 ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'bury him!' },
  { type: 'comment', name: 'Liam', text: 'sand!' },
  { type: 'comment', name: 'Maya', text: 'more!' }]); // dune 9
await emit([{ type: 'gift', name: 'Ava', coins: 199 },   // dune 19
  { type: 'gift', name: 'Liam', coins: 10 }]);           // dune 25
s = await state();
check('expiry setup: dune 25', s.charge === 25, `charge=${s.charge}`);
await emit(['Chaos1', 'Chaos2', 'Chaos3'].map(name => ({ type: 'comment', name, text: 'GULL' })));
s = await state();
check('raid incoming for expiry test', s.hazardActive === true && s.gullScare === 0, `hazards=${s.hazards}`);
s = await pollUntil(x => x.hazardWins === 1, 56); // 8s window expires uncountered
check('gull expiry: bite hits, dune 25->10, combo reset, pile floor-safe',
  s.hazardWins === 1 && s.gullScare === null && s.charge === 10 && s.combo === 0 &&
  s.blocksOnField >= 1 && s.phase === 'digging',
  `wins=${s.hazardWins} charge=${s.charge} blocks=${s.blocksOnField}`);

// ---- 8) DUMP x3 near-clear comeback; rollover re-arms, charge/XP/queue carry ----
await reset();
await shiftClickBlock(5); // charged: 12 -> 7 blocks, dug 5
r = await shiftClickBlock(2); // charged: 7 -> 2 blocks, dug 10: nearly clear
s = r.after;
check('nearly cleared (<=4 blocks, 8+ dug): DUMP comeback opens',
  s.blocksOnField <= 4 && s.dugThisRound >= 8 && s.dump === 0 && s.dumpUsed === false,
  `blocks=${s.blocksOnField} dug=${s.dugThisRound} dump=${s.dump}`);
r = await emitAround([
  { type: 'comment', name: 'W1', text: 'DUMP' },
  { type: 'comment', name: 'W2', text: 'DUMP' },
  { type: 'comment', name: 'W2', text: 'DUMP' }, // duplicate ignored
  { type: 'comment', name: 'W3', text: 'DUMP' },
]);
s = r.after;
check('3rd DUMP dumps 12 back: queue +12, each voter +4 blocks/10 XP, comeback spent',
  s.dumpWins === 1 && s.dump === null && s.dumpUsed === true &&
  s.queueLength === r.before.queueLength + 12 &&
  contrib(s, 'W1') === 4 && contrib(s, 'W2') === 4 && contrib(s, 'W3') === 4 &&
  s.crew.W1.xp === 10,
  `wins=${s.dumpWins} queue=${s.queueLength}`);
await page.screenshot({ path: path.join(OUT, '087-comeback.png') });
r = await emitAround([{ type: 'comment', name: 'W4', text: 'DUMP' }]);
check('DUMP after the comeback is spent is a no-op',
  r.after.dumpWins === 1 && r.after.dump === null &&
  r.after.queueLength === r.before.queueLength, `wins=${r.after.dumpWins}`);
// bury the streamer: queue carries into round 2, DUMP re-arms, charge/XP persist
r = await emitAround([{ type: 'gift', name: 'Noah', coins: 999 }]); // +40 queued, dune 14
check('sandstorm queued for the bury', r.after.charge === 14 && contrib(r.after, 'Noah') === 40,
  `charge=${r.after.charge} queue=${r.after.queueLength}`);
s = await pollUntil(x => x.round === 2 && x.phase === 'digging', 64, 250);
check('round rollover: chat buried round 1, queue carries into round 2, DUMP re-armed, dune/XP persist',
  s.round === 2 && s.chatWins === 1 && s.queueLength > 0 && s.dumpUsed === false &&
  s.charge === 14 && s.crew.W1.xp === 10 && s.streamerWins === 0,
  `round=${s.round} chatWins=${s.chatWins} queue=${s.queueLength} charge=${s.charge}`);

// ---- 9) dune hitting 100 unspent: TIDE WASH ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'bury him!' },
  { type: 'comment', name: 'Liam', text: 'sand!' },
  { type: 'comment', name: 'Maya', text: 'more!' }]); // dune 9, queue 3
await emit(Array.from({ length: 7 }, (_, i) => ({ type: 'comment', name: 'Pump' + i, text: 'DUNE' }))); // dune 51
r = await emitAround(Array.from({ length: 16 }, (_, i) =>
  ({ type: 'comment', name: 'Chat' + i, text: 'hello beach' }))); // dune 99, queue +16
s = r.after;
check('dune at 99 (DUNE-window edge), no wash yet',
  s.charge === 99 && s.overflows === 0, `charge=${s.charge} queue=${s.queueLength} blocks=${s.blocksOnField}`);
r = await emitAround([{ type: 'like', name: 'Grace', count: 20 }]); // dune +2 = 101 unspent -> wash
s = r.after;
check('dune hitting 100 unspent: TIDE WASH removes 8 landed (floor-safe), queue untouched (+2 like blocks), dune spent',
  s.overflows === 1 && s.charge === 0 &&
  s.blocksOnField === Math.max(1, r.before.blocksOnField - 8) &&
  s.queueLength === r.before.queueLength + 2 && s.combo === 0,
  `overflows=${s.overflows} blocks=${r.before.blocksOnField}->${s.blocksOnField} queue=${r.before.queueLength}->${s.queueLength}`);

// ---- 10) gull expiry absorbed by golden-shell shield; XP persists ----
await reset();
await emit([{ type: 'comment', name: 'Maya', text: 'bury him!' }, // dune 3
  { type: 'comment', name: 'Ruby', text: 'sand!' }]);              // dune 6, Ruby 1 XP
await emit(Array.from({ length: 5 }, () => ({ type: 'gift', name: 'Ruby', coins: 10 }))); // dune 36, shell pending
await comment('Vic', 'SHELL'); // shield up, +5 gold queued
s = await state();
check('shield setup: shell claimed, shield up, dune 36, Ruby 26 XP',
  s.shield === true && s.shellClaims === 1 && s.charge === 36 && s.crew.Ruby.xp === 26,
  `charge=${s.charge} shield=${s.shield}`);
await emit(['Chaos1', 'Chaos2', 'Chaos3'].map(name => ({ type: 'comment', name, text: 'GULL' })));
s = await state();
check('raid incoming for shield test', s.hazardActive === true && s.gullScare === 0, `hazards=${s.hazards}`);
s = await pollUntil(x => x.hazardWins === 1, 56); // 8s window expires uncountered
check('gull expiry: golden shield absorbs it (shield spent, dune untouched)',
  s.hazardWins === 1 && s.gullScare === null && s.shield === false &&
  s.shieldedPenalties === 1 && s.charge === 36,
  `wins=${s.hazardWins} shielded=${s.shieldedPenalties} charge=${s.charge}`);
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ruby 26 XP Dune Builder on top), dune fresh',
  s.topCrew && s.topCrew.name === 'Ruby' && s.topCrew.xp === 26 && s.topCrew.rank === 'Dune Builder' && s.charge === 0,
  `topCrew=${JSON.stringify(s.topCrew)} charge=${s.charge}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('087-sand-breaker-crew'));
check('reset clears crew + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 11) flood ----
await reset();
const flood = [];
const texts = ['hello', 'DUNE', 'WET', 'DRY', 'GULL', 'SCARE', 'DUMP', 'SHELL', 'sand', 'bury'];
for (let i = 0; i < 20; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: texts[i % texts.length] });
await emit(flood); // 6 plain (+18 dune) + 2 pumps (+12) = 30; votes 2-2; gull chant 2
await emit([{ type: 'gift', name: 'Fan0', coins: 10 }]);   // dune 36
await emit([{ type: 'gift', name: 'Fan2', coins: 199 }]);  // dune 46
await emit([{ type: 'gift', name: 'Fan5', coins: 999 }]);  // dune 60
await emit([{ type: 'like', name: 'Fan0', count: 100 }]);  // dune 70
await emit([{ type: 'share', name: 'Fan0' }]);             // dune 75
await emit([{ type: 'follow', name: 'Fan2' }]);            // dune 80
await page.waitForTimeout(400);
s = await state();
check('flood survived, depth state sane (dune 80, votes 2-2, GULL chant 2/3, no shell yet)',
  s.totalGifts === 3 && s.charge === 80 && s.duneClaims === 0 && s.overflows === 0 &&
  s.goldenPending === 0 && Object.keys(s.crew).length === 11 &&
  s.sandMode === null && s.wetVotes === 2 && s.dryVotes === 2 &&
  s.hazards === 0 && s.gullVotes === 2 && contrib(s, 'Fan5') === 40 &&
  contrib(s, 'Fan2') === 20 && contrib(s, 'Fan0') === 19,
  `gifts=${s.totalGifts} charge=${s.charge} crew=${Object.keys(s.crew).length} votes=${s.wetVotes}-${s.dryVotes} gull=${s.gullVotes} queue=${s.queueLength}`);
await page.screenshot({ path: path.join(OUT, '087-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '087-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-087: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
