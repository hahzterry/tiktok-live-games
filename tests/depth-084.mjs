// Depth proof for 084-tower-battle: node tests/depth-084.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (crane-power HOIST claim 60-99 perfect-place/banked
// refund / 100 cable snap, WIDE/FAST first-to-3 build-style vote with real
// spawn-width and auto-drop effects, WIND x3 distinct vs BRACE x3 + expiry
// gust penalty, SCAFFOLD x3 trailing-tower comeback, GOLDEN BRICK every
// 5 gifts +shield, Site Crew XP ranks persisted in localStorage), normal
// 1/2 join/nudge/like/gift/share/follow flow unchanged, round rollover
// re-arming SCAFFOLD while charge/crew persist, 0 pageerrors, screenshots
// tests/screenshots/depth/084-*.png. Lobby is 1.4s / goal 8 blocks (test
// scale), so exact sections batch emits inside the lobby and battle claims
// read before/after in one evaluate; charge/crew survive rounds by design.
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
const URL1 = `http://127.0.0.1:${port}/games/084-tower-battle/?sim=1`;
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
async function gift(name, coins) {
  await emit([{ type: 'gift', name, coins }]);
  await page.waitForTimeout(150);
  return state();
}
const reset = async () => { await page.evaluate(() => window.__tiklive.reset()); await page.waitForTimeout(250); };
async function pollUntil(fn, maxTicks = 56, tickMs = 250) {
  let s = await state();
  for (let i = 0; i < maxTicks && !fn(s); i++) { await page.waitForTimeout(tickMs); s = await state(); }
  return s;
}
// emit + read before/after in one JS turn so auto-drop cannot interleave
const trailingOf = st => st.towers.red.height !== st.towers.blue.height
  ? (st.towers.red.height < st.towers.blue.height ? 'red' : 'blue')
  : (st.towers.red.supporters <= st.towers.blue.supporters ? 'red' : 'blue');
const emitAround = evs => page.evaluate((list) => {
  const before = window.__tiklive.state();
  for (const e of list) window.TikLive.emit({ ...e, viewer: { name: e.name, photoUrl: '' } });
  return { before, after: window.__tiklive.state() };
}, evs);

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: charge 0, no votes/mode, no wind/scaffold/brick/shield/crew, periodic gust armed, round 1 lobby',
  s.charge === 0 && s.hoistClaims === 0 && s.wideVotes === 0 && s.fastVotes === 0 && s.mode === null &&
  s.goldenPending === 0 && s.scaffold === null && s.shield === false && s.windVotes === 0 &&
  s.topCrew === null && s.round === 1 && s.phase === 'lobby' && s.hazards === 0 &&
  s.hazardInMs > 0 && s.hazardInMs <= 50000,
  `charge=${s.charge} mode=${s.mode} hazardInMs=${s.hazardInMs} round=${s.round}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#tb-header'),
    scene: r('#tb-scene'), cta: document.getElementById('tb-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above scene, scene 1275px (unchanged)',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1274 && rects.scene.height <= 1276,
  JSON.stringify(rects));
check('CTA teaches HOIST/BRACE/BRICK', /HOIST/.test(rects.cta) && /BRACE/.test(rects.cta) && /BRICK/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '084-idle.png') });

// ---- 2) inactive depth words no-op; normal join/nudge/like/gift/share/follow unchanged ----
await reset();
await emit([{ type: 'comment', name: 'Cleo', text: 'BRACE' }, { type: 'comment', name: 'Dan', text: 'SCAFFOLD' },
  { type: 'comment', name: 'Eve', text: 'BRICK' }]); // nothing active: join nobody, no XP
s = await state();
check('BRACE/SCAFFOLD/BRICK with nothing active: no-op, no join, no XP, charge untouched',
  s.braceWins === 0 && s.scaffoldWins === 0 && s.brickClaims === 0 && s.charge === 0 &&
  s.supporters.length === 0 && !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve,
  `charge=${s.charge} supporters=${s.supporters.length}`);
await comment('Hank', 'hoist please'); // exact-word only: plain chat charge, no join
s = await state();
check('"hoist please" is not a command: charge 3, Hank 1 XP, no claim, no join',
  s.charge === 3 && s.hoistClaims === 0 && s.crew.Hank.xp === 1 && s.supporters.length === 0,
  `charge=${s.charge}`);
await reset();
await emit([{ type: 'comment', name: 'Ava', text: '1' }, { type: 'comment', name: 'Liam', text: '2' },
  { type: 'comment', name: 'Maya', text: '1' }, { type: 'comment', name: 'Sara', text: '1' },
  { type: 'comment', name: 'Noah', text: '2' }, { type: 'comment', name: 'Ethan', text: 'blue' }]);
s = await state();
check('joins by 1/2/name: RED 3 vs BLUE 3 supporters, charge 18 (chat), Ava 1 XP',
  s.towers.red.supporters === 3 && s.towers.blue.supporters === 3 && s.phase === 'lobby' &&
  s.charge === 18 && s.crew.Ava.xp === 1,
  `red=${s.towers.red.supporters} blue=${s.towers.blue.supporters} charge=${s.charge}`);
s = await pollUntil(x => x.phase === 'battle', 24, 100); // 1.4s lobby
check('lobby timer starts the battle', s.phase === 'battle', `phase=${s.phase}`);
await comment('Ava', 'centre it!'); // nudge (inside 5s charge cooldown)
await emit([{ type: 'like', name: 'Liam', count: 20 }]); // steady batch, charge +1
s = await gift('Maya', 10);   // small: wide, charge +6
s = await gift('Ava', 199);   // medium: lock+refund, charge +10
s = await gift('Liam', 999);  // large: quake RED, charge +14
await emit([{ type: 'share', name: 'Noah' }]); // steady, charge +5
await emit([{ type: 'follow', name: 'Zoe' }]); // wide + join trailing, charge +5
s = await state();
check('nudge/likes/gifts/share/follow unchanged: charge 59, 7 supporters, totals 3/1/1, crew XP Ava 9 Liam 21',
  s.charge === 59 && s.supporters.length === 7 && s.totalGifts === 3 &&
  s.totalShares === 1 && s.totalFollows === 1 && s.crew.Ava.xp === 9 && s.crew.Liam.xp === 21 &&
  (s.phase === 'battle' || s.phase === 'celebration'),
  `charge=${s.charge} supporters=${s.supporters.length} phase=${s.phase}`);

// ---- 3) WIDE/FAST build-style vote: switchable, first to 3, both effects real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'WIDE' },
  { type: 'comment', name: 'Ben', text: 'fast' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'WIDE' }]);
s = await state();
check('WIDE leading 2-1 but under 3: no style yet, voters +2 XP, charge untouched, voters joined trailing',
  s.mode === null && s.wideVotes === 2 && s.fastVotes === 1 && s.crew.Ava.xp === 2 && s.charge === 0 &&
  s.towers.red.supporters === 2 && s.towers.blue.supporters === 1,
  `mode=${s.mode} votes=${s.wideVotes}-${s.fastVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'FAST' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'FAST' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no style, no double XP',
  s.mode === null && s.wideVotes === 1 && s.fastVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.wideVotes}-${s.fastVotes}`);
await emit([{ type: 'comment', name: 'Dave', text: 'WIDE' },
  { type: 'comment', name: 'Eve', text: 'WIDE' }]); // third wide vote
s = await state();
check('first to 3: WIDE style for ~45s, votes reset, RED 3 vs BLUE 2 supporters',
  s.mode === 'wide' && s.wideVotes === 0 && s.fastVotes === 0 && s.modeRemainingMs > 40000 &&
  s.towers.red.supporters === 3 && s.towers.blue.supporters === 2,
  `mode=${s.mode} remaining=${s.modeRemainingMs}`);
s = await pollUntil(x => x.phase === 'battle', 24, 100);
check('WIDE effect: both first sliders spawn +40px wide (>=320 vs 300 base)',
  s.phase === 'battle' && s.towers.red.sliderWidth >= 320 && s.towers.blue.sliderWidth >= 320,
  `redW=${s.towers.red.sliderWidth} blueW=${s.towers.blue.sliderWidth}`);
await emit([{ type: 'comment', name: 'Ivy', text: 'FAST' },
  { type: 'comment', name: 'Jack', text: 'FAST' }, { type: 'comment', name: 'Kim', text: 'FAST' }]);
s = await state();
check('fresh vote first to 3: FAST style replaces WIDE, auto-drop 120ms sooner (both 380->260 floor)',
  s.mode === 'fast' && s.modeRemainingMs > 40000 &&
  s.towers.red.autoDropMs === 260 && s.towers.blue.autoDropMs === 260,
  `mode=${s.mode} redMs=${s.towers.red.autoDropMs} blueMs=${s.towers.blue.autoDropMs}`);

// ---- 4) HOIST pump, GOLDEN BRICK at 5th gift, charge to 65, claim ----
await reset();
await comment('Mia', 'HOIST'); // under 60: pumps crane +6, no XP, joins trailing (RED)
s = await state();
check('HOIST under 60 pumps crane: charge 6, no claim, no XP, Mia joined RED',
  s.charge === 6 && s.hoistClaims === 0 && !s.crew.Mia &&
  s.supporters.length === 1 && s.supporters[0].side === 'red', `charge=${s.charge}`);
await emit(['Ava', 'Liam', 'Noah', 'Ethan'].map(name => ({ type: 'gift', name, coins: 10 })));
s = await state();
check('charge 30 (pump+4 small gifts), no golden brick yet',
  s.charge === 30 && s.giftsSeen === 4 && s.goldenPending === 0, `charge=${s.charge}`);
await emit([{ type: 'gift', name: 'Ruby', coins: 10 }]); // 5th gift
s = await state();
check('5th gift: GOLDEN BRICK pending, charge 36, RED 3 vs BLUE 3 supporters',
  s.goldenPending === 1 && s.charge === 36 &&
  s.towers.red.supporters === 3 && s.towers.blue.supporters === 3,
  `golden=${s.goldenPending} charge=${s.charge}`);
const brick = await emitAround([{ type: 'comment', name: 'Vic', text: 'BRICK' }]);
s = brick.after;
const brickSide = trailingOf(brick.before);
check('BRICK claims golden brick: shield up, claimer tower refund +1 and wider block, Vic 15 XP on top',
  s.brickClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  s.towers[brickSide].refundTokens === brick.before.towers[brickSide].refundTokens + 1 &&
  (s.towers[brickSide].nextWidePx === brick.before.towers[brickSide].nextWidePx + 70 ||
   s.towers[brickSide].sliderSteady === true) &&
  s.crew.Vic.xp === 15 && s.crew.Vic.rank === 1 && s.topCrew.name === 'Vic',
  `claims=${s.brickClaims} side=${brickSide} topCrew=${JSON.stringify(s.topCrew)}`);
await emit([{ type: 'like', name: 'Grace', count: 200 }, // charge +10 = 46
  { type: 'share', name: 'Ava' }, { type: 'follow', name: 'Liam' }, // charge 56
  { type: 'comment', name: 'Heidi', text: 'hello towers' }, // plain chat +3 = 59
  { type: 'comment', name: 'Nina', text: 'HOIST' }]); // crane pump +6 = 65 (HOIST window)
s = await state();
check('likes/share/follow/chat/pump charge crane to 65 (HOIST window)',
  s.charge === 65, `charge=${s.charge} phase=${s.phase}`);
const stripDom = await page.evaluate(() => ({
  hoist: document.getElementById('d-hoist').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows HOIST ready/vote/shield/rank',
  /HOIST 65/.test(stripDom.hoist) && /WIDE 0/.test(stripDom.vote) &&
  /shield/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '084-feature.png') });
const claim = await emitAround([{ type: 'comment', name: 'Vic', text: 'HOIST' }]);
s = claim.after;
const vicSide = (claim.before.supporters.find(x => x.name === 'Vic') || {}).side || trailingOf(claim.before);
check('HOIST at 65: claim lands for Vic tower (battle perfect-place +1 block, or lobby banked refund), charge spent, Vic 25 XP',
  s.hoistClaims === 1 && s.charge === 0 && s.crew.Vic.xp === 25 &&
  ((claim.before.phase === 'battle' &&
    s.towers[vicSide].height === claim.before.towers[vicSide].height + 1 &&
    s.towers[vicSide].perfects === claim.before.towers[vicSide].perfects + 1) ||
   (claim.before.phase !== 'battle' &&
    s.towers[vicSide].refundTokens === claim.before.towers[vicSide].refundTokens + 1)),
  `claims=${s.hoistClaims} phase=${claim.before.phase} side=${vicSide} ${claim.before.towers[vicSide].height}->${s.towers[vicSide].height}`);
// exact lobby claim: charge by likes alone (no supporter = no lobby timer)
let lobbyClaim = null;
for (let attempt = 0; attempt < 3; attempt++) { // claim emit can land in a busy frame under load; retry fresh
  await reset();
  lobbyClaim = await emitAround([...Array.from({ length: 6 }, () => ({ type: 'like', name: 'Grace', count: 200 })), // charge 60
    { type: 'comment', name: 'Vince', text: 'HOIST' }]);
  if (lobbyClaim.after.hoistClaims === 1) break;
}
s = lobbyClaim.after;
const lcSide = trailingOf(lobbyClaim.before);
check('HOIST claim at exactly 60: claimer tower banks refund +1 / queued width +70 (or perfect-places in battle), charge spent, claimer 10 XP',
  s.hoistClaims === 1 && s.charge === 0 && s.crew.Vince.xp === 10 &&
  ((lobbyClaim.before.phase === 'battle' &&
    s.towers[lcSide].height === lobbyClaim.before.towers[lcSide].height + 1) ||
   (lobbyClaim.before.phase !== 'battle' &&
    s.towers[lcSide].refundTokens === lobbyClaim.before.towers[lcSide].refundTokens + 1 &&
    s.towers[lcSide].nextWidePx === lobbyClaim.before.towers[lcSide].nextWidePx + 70)),
  `phase=${lobbyClaim.before.phase} side=${lcSide} claims=${s.hoistClaims} charge=${s.charge}`);

// ---- 5) WIND x3 distinct vs BRACE x3 ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: '1' },
  { type: 'comment', name: 'Liam', text: '2' }]); // charge 6
await emit([{ type: 'comment', name: 'Chaos1', text: 'WIND' },
  { type: 'comment', name: 'Chaos2', text: 'WIND' },
  { type: 'comment', name: 'Chaos1', text: 'WIND' }]); // duplicate chanter
s = await state();
check('WIND x2 distinct (duplicate ignored): chant at 2/3, no gust yet',
  s.windVotes === 2 && s.hazards === 0 && s.hazardActive === false, `wind=${s.windVotes}`);
await comment('Chaos3', 'WIND'); // 3rd distinct chanter summons it
s = await state();
check('3rd WIND sends the gust: hazard on, BRACE open, chant reset',
  s.hazardActive === true && s.hazards === 1 && s.brace === 0 && s.windVotes === 0,
  `hazards=${s.hazards} brace=${s.brace}`);
await comment('Chaos4', 'WIND'); // active / 20s cooldown
s = await state();
check('WIND inside cooldown is a no-op', s.hazards === 1 && s.windVotes === 0, `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'L1', text: 'BRACE' },
  { type: 'comment', name: 'L2', text: 'BRACE' },
  { type: 'comment', name: 'L2', text: 'BRACE' }]); // duplicate
s = await state();
check('BRACE x2 distinct (duplicate ignored): gust still coming at 2/3',
  s.brace === 2 && s.braceWins === 0 && s.hazardActive === true, `brace=${s.brace}`);
await comment('L3', 'BRACE');
s = await state();
check('3rd BRACE holds both towers: +10 crane power (6->16), gust spent, bracers +5 XP each',
  s.braceWins === 1 && s.brace === null && s.hazardActive === false &&
  s.charge === 16 && s.crew.L1.xp === 5,
  `wins=${s.braceWins} charge=${s.charge}`);
// hazard screenshot in its own setup (a slow screenshot must not eat the 8s window above)
await reset();
await emit([{ type: 'comment', name: 'Ava', text: '1' },
  { type: 'comment', name: 'Liam', text: '2' }]);
await emit(['Gale1', 'Gale2', 'Gale3'].map(name => ({ type: 'comment', name, text: 'WIND' })));
s = await pollUntil(x => x.hazardActive && x.brace === 0, 20, 100);
await page.waitForTimeout(300);
const hazardChip = await page.evaluate(() => document.getElementById('d-context').textContent);
check('hazard strip chip shows BRACE 0/3 for the screenshot', /BRACE 0\/3/.test(hazardChip), hazardChip);
await page.screenshot({ path: path.join(OUT, '084-hazard.png') });

// ---- 6) gust expiry penalty: crane power -15 ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: '1' },
  { type: 'comment', name: 'Liam', text: '2' }]); // charge 6
await emit([{ type: 'gift', name: 'Ava', coins: 199 },
  { type: 'gift', name: 'Liam', coins: 10 }]); // charge 22
await emit(['Chaos1', 'Chaos2', 'Chaos3'].map(name => ({ type: 'comment', name, text: 'WIND' })));
s = await state();
check('expiry setup: gust incoming, charge 22', s.hazardActive === true && s.brace === 0 && s.charge === 22,
  `charge=${s.charge}`);
s = await pollUntil(x => x.hazardWins === 1, 56); // 8s window expires uncountered
check('gust expiry: hits both towers, crane power 22->7, gust spent',
  s.hazardWins === 1 && s.brace === null && s.charge === 7,
  `wins=${s.hazardWins} charge=${s.charge}`);

// ---- 7) SCAFFOLD x3 trailing-tower comeback ----
let scaf = null, scafOpen = null;
for (let attempt = 0; attempt < 3 && !(scaf && scaf.after.scaffoldWins === 1); attempt++) {
  await reset();
  await emit([{ type: 'comment', name: 'Ava', text: '1' }, { type: 'comment', name: 'Maya', text: '1' },
    { type: 'comment', name: 'Sara', text: '1' }, { type: 'comment', name: 'Liam', text: '2' }]); // RED 3 vs BLUE 1, charge 12
  scafOpen = await pollUntil(x => x.scaffold !== null, 80, 50); // RED auto-drops faster, BLUE trails by 2
  scaf = await emitAround([{ type: 'comment', name: 'W1' + attempt, text: 'SCAFFOLD' },
    { type: 'comment', name: 'W2' + attempt, text: 'SCAFFOLD' }, { type: 'comment', name: 'W2' + attempt, text: 'SCAFFOLD' }, // duplicate ignored
    { type: 'comment', name: 'W3' + attempt, text: 'SCAFFOLD' }]);
}
s = scafOpen;
check('trailing tower: SCAFFOLD opens for BLUE',
  s.scaffold === 0 && s.scaffoldTarget === 'blue' && s.charge === 12,
  `scaffold=${s.scaffold} target=${s.scaffoldTarget} heights=${s.towers.red.height}-${s.towers.blue.height}`);
s = scaf.after;
check('3rd SCAFFOLD stacks BLUE a free locked block: height +1, comeback spent, scaffolders +10 XP',
  s.scaffoldWins === 1 && s.scaffold === null && s.scaffoldUsed === true &&
  s.towers.blue.height === scaf.before.towers.blue.height + 1 &&
  s.towers.blue.lockedTop === true && Object.values(s.crew).some(c => c.xp === 10 && c.rank === 1),
  `wins=${s.scaffoldWins} blue ${scaf.before.towers.blue.height}->${s.towers.blue.height}`);
await page.screenshot({ path: path.join(OUT, '084-comeback.png') });

// ---- 8) crane power hitting 100 unspent: CABLE SNAP ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: '1' },
  { type: 'gift', name: 'Ava', coins: 199 },   // refund 1, charge 13
  { type: 'gift', name: 'Ava', coins: 10 }]);  // queued width 70, charge 19
await emit(Array.from({ length: 8 }, () => ({ type: 'like', name: 'Grace', count: 200 }))); // charge +80 = 99
s = await state();
check('charge at 99 (HOIST-window edge), no snap yet, RED refund/width banked',
  s.charge === 99 && s.overflows === 0 && s.towers.red.refundTokens === 1 && s.towers.red.nextWidePx === 70,
  `charge=${s.charge}`);
await emit([{ type: 'like', name: 'Heidi', count: 20 }]); // charge +1 = 100 unspent -> snap
s = await state();
check('charge hitting 100 unspent: CABLE SNAP, charge spent, RED refund/queued width dropped to 0',
  s.overflows === 1 && s.charge === 0 && s.towers.red.refundTokens === 0 && s.towers.red.nextWidePx === 0,
  `overflows=${s.overflows} refund=${s.towers.red.refundTokens} nextWide=${s.towers.red.nextWidePx}`);

// ---- 9) gust expiry penalty absorbed by golden-brick shield ----
await reset();
await comment('Ruby', 'hello towers'); // charge 3, Ruby 1 XP, no join
await emit(Array.from({ length: 5 }, () => ({ type: 'gift', name: 'Ruby', coins: 10 }))); // charge 33, brick pending
await comment('Vic', 'BRICK'); // shield up
s = await state();
check('shield setup: brick claimed, shield up, charge 33, Ruby 26 XP',
  s.shield === true && s.brickClaims === 1 && s.charge === 33 && s.crew.Ruby.xp === 26,
  `charge=${s.charge} shield=${s.shield}`);
await emit(['Chaos1', 'Chaos2', 'Chaos3'].map(name => ({ type: 'comment', name, text: 'WIND' })));
s = await state();
check('gust incoming for shield test', s.hazardActive === true && s.brace === 0, `hazards=${s.hazards}`);
s = await pollUntil(x => x.hazardWins === 1, 56); // 8s window expires uncountered
check('gust expiry: golden shield absorbs it (shield spent, charge untouched)',
  s.hazardWins === 1 && s.brace === null && s.shield === false &&
  s.shieldedPenalties === 1 && s.charge === 33,
  `wins=${s.hazardWins} shielded=${s.shieldedPenalties} charge=${s.charge}`);

// ---- 10) Site Crew XP persists in localStorage across reload; reset clears it ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ruby 26 XP Bricklayer on top), charge fresh',
  s.topCrew && s.topCrew.name === 'Ruby' && s.topCrew.xp === 26 && s.topCrew.rank === 'Bricklayer' && s.charge === 0,
  `topCrew=${JSON.stringify(s.topCrew)} charge=${s.charge}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('084-tower-battle-crew'));
check('reset clears crew + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 11) round rollover re-arms SCAFFOLD; charge/crew persist ----
for (let attempt = 0; attempt < 3; attempt++) { // round can end between poll and emit under load; retry fresh
  await reset();
  await emit([{ type: 'comment', name: 'Ava', text: '1' }, { type: 'comment', name: 'Maya', text: '1' },
    { type: 'comment', name: 'Sara', text: '1' }, { type: 'comment', name: 'Liam', text: '2' }]); // charge 12
  s = await pollUntil(x => x.scaffold !== null, 80, 50);
  s = (await emitAround(['X1', 'X2', 'X3'].map(name => ({ type: 'comment', name: name + attempt, text: 'SCAFFOLD' })))).after; // spent
  if (s.scaffoldUsed) break;
}
check('round-1 setup: SCAFFOLD spent for BLUE, charge 12',
  s.scaffoldUsed === true && s.scaffoldWins === 1 && s.charge === 12 && s.round === 1,
  `used=${s.scaffoldUsed} charge=${s.charge}`);
s = await pollUntil(x => x.round >= 2 && x.phase === 'lobby', 64); // battle+celebration+lobby
check('round rollover: round 2 lobby, SCAFFOLD re-armed, charge/crew persist (Ava 1 XP)',
  s.round === 2 && s.phase === 'lobby' && s.scaffoldUsed === false && s.scaffold === null &&
  s.charge === 12 && s.crew.Ava.xp === 1,
  `round=${s.round} phase=${s.phase} charge=${s.charge} match=${JSON.stringify(s.matchScore)}`);

// ---- 12) flood ----
await reset();
const flood = [];
const texts = ['1', '2', 'hello', 'WIDE', 'FAST', 'HOIST', 'WIND', 'BRACE', 'SCAFFOLD', 'BRICK'];
for (let i = 0; i < 20; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: texts[i % texts.length] });
await emit(flood);
s = await gift('Fan0', 10);
s = await gift('Fan2', 199);
s = await gift('Fan5', 999);
await emit([
  { type: 'like', name: 'Fan0', count: 100 },
  { type: 'share', name: 'Fan0' },
]);
await emit([{ type: 'follow', name: 'Fan2' }]);
await page.waitForTimeout(400);
s = await state();
check('flood survived, caps hold, depth state sane (charge 75, votes 2-2, WIND chant 2/3, 13 supporters, 11 crew)',
  s.totalGifts === 3 && s.charge === 75 && s.hoistClaims === 0 && s.overflows === 0 &&
  s.goldenPending === 0 && s.supporters.length === 13 && Object.keys(s.crew).length === 11 &&
  s.mode === null && s.wideVotes === 2 && s.fastVotes === 2 &&
  s.hazards === 0 && s.windVotes === 2,
  `gifts=${s.totalGifts} charge=${s.charge} supporters=${s.supporters.length} crew=${Object.keys(s.crew).length} mode=${s.mode} votes=${s.wideVotes}-${s.fastVotes} wind=${s.windVotes}`);
await page.screenshot({ path: path.join(OUT, '084-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '084-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-084: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
