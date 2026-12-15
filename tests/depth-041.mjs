// Depth proof for 041-hill-clash: node tests/depth-041.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (REV builds nitro, LAUNCH 60-99 shoves flag 12 / 100
// ENGINE BLOWN -8 + stall, MUD/GRIP first-to-3 terrain vote, periodic
// ROCKSLIDE vs CLEAR x3, RALLY x3 comeback at flag 45+ against a team,
// GOLDEN GEAR every 5 gifts, Hill Crew XP ranks persisted in
// localStorage), normal LEFT/RIGHT/comment flow unchanged, 0 pageerrors,
// screenshots tests/screenshots/depth/041-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/041-hill-clash/?sim=1`;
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
  await page.waitForTimeout(260); // queue gap 200ms + run
  return state();
}
const reset = async () => { await page.evaluate(() => window.__tiklive.reset()); await page.waitForTimeout(250); };
// atomic emit+state: no game tick can drift the flag between the two reads
const commentState = (name, text) => page.evaluate(([n, t]) => {
  const before = window.__tiklive.state().positionExact;
  window.TikLive.emit({ type: 'comment', viewer: { name: n, photoUrl: '' }, text: t });
  const after = window.__tiklive.state();
  after._posBefore = before;
  return after;
}, [name, text]);

// ---- 1) idle defaults + one compact strip, scene not shrunk (was 1334px) ----
let s = await state();
check('idle defaults: nitro 0, no votes/mode, no slide/rally/gear/crew, periodic rockslide armed',
  s.charge === 0 && s.launches === 0 && s.mudVotes === 0 && s.gripVotes === 0 && s.mode === null &&
  s.gearsPending === 0 && s.rally === null && s.topCrew === null && s.phase === 'clash' && s.slides === 0 &&
  s.slideInMs > 0 && s.slideInMs <= 50000,
  `charge=${s.charge} mode=${s.mode} slideInMs=${s.slideInMs}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), push: r('#hc-pushbars'), scene: r('#hc-hill'),
    cta: document.getElementById('hc-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below pushbars, above scene, scene >=1334px (not shrunk)',
  rects.strip.height <= 54 && rects.strip.top >= rects.push.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1334,
  JSON.stringify(rects));
check('CTA teaches LAUNCH/CLEAR', /LAUNCH/.test(rects.cta) && /CLEAR/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '041-idle.png') });

// ---- 2) normal comment unchanged; depth words with nothing active are no-ops ----
await comment('Ava', 'hello hill!');
await page.waitForTimeout(300);
s = await state();
check('normal comment: auto-balanced LEFT, vehicle, +1 XP, +3 nitro',
  s.membersA === 1 && s.crew.Ava.xp === 1 && s.charge === 3 && s.mode === null,
  `A=${s.membersA} xp=${s.crew.Ava && s.crew.Ava.xp} charge=${s.charge}`);
await comment('Ben', 'LAUNCH'); // nitro under 60
await comment('Cleo', 'CLEAR'); // no rockslide
await comment('Dan', 'RALLY');  // no comeback open
await comment('Eve', 'GEAR');   // no gear pending
await page.waitForTimeout(300);
s = await state();
check('LAUNCH/CLEAR/RALLY/GEAR with nothing active: no-op, no XP, nitro untouched, still joined',
  s.launches === 0 && s.clearWins === 0 && s.rallySaves === 0 && s.gearsClaimed === 0 &&
  s.charge === 3 && s.membersA + s.membersB === 5 &&
  !s.crew.Ben && !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve,
  `charge=${s.charge} members=${s.membersA}+${s.membersB}`);
await comment('Gina', 'rev please'); // exact-word only: normal comment
await page.waitForTimeout(300);
s = await state();
check('"rev please" is not a command: normal comment, nitro 6',
  s.charge === 6 && s.crew.Gina.xp === 1, `charge=${s.charge}`);

// ---- 3) MUD/GRIP vote: switchable, first to 3 sets terrain; MUD instant x1.5, GRIP vehicle x1.4 ----
await reset();
await comment('Ava', 'LEFT');
await comment('Liam', 'RIGHT');
await comment('Ava', 'MUD');
await comment('Liam', 'grip'); // case-insensitive
await comment('Maya', 'MUD');
await page.waitForTimeout(300);
s = await state();
check('MUD leading 2-1 but under 3: no terrain yet, voters +2 XP, team words gave no nitro',
  s.mode === null && s.mudVotes === 2 && s.gripVotes === 1 && s.crew.Ava.xp === 2 && s.charge === 0,
  `mode=${s.mode} votes=${s.mudVotes}-${s.gripVotes} charge=${s.charge}`);
await comment('Maya', 'GRIP'); // switch sides
await page.waitForTimeout(300);
s = await state();
check('switching flips it 1-2: still no terrain, no double XP',
  s.mode === null && s.mudVotes === 1 && s.gripVotes === 2 && s.crew.Maya.xp === 2,
  `votes=${s.mudVotes}-${s.gripVotes}`);
await comment('Maya', 'GRIP'); // duplicate vote
await page.waitForTimeout(300);
s = await state();
check('duplicate vote is a no-op', s.gripVotes === 2 && s.crew.Maya.xp === 2,
  `votes=${s.mudVotes}-${s.gripVotes}`);
await comment('Noah', 'MUD'); // back to 2-2
await comment('Omar', 'MUD'); // third mud vote
await page.waitForTimeout(300);
s = await state();
check('first to 3: MUD terrain on for ~45s, votes reset',
  s.mode === 'mud' && s.mudVotes === 0 && s.gripVotes === 0 && s.modeRemainingMs > 40000,
  `mode=${s.mode} remaining=${s.modeRemainingMs}`);
const posBeforeShare = s.positionExact;
await emit([{ type: 'share', name: 'Ava' }]);
s = await state();
check('MUD terrain: share shoves flag 3pts (5 x 0.4 x 1.5), +5 nitro, Ava +3 XP',
  Math.abs((s.positionExact - posBeforeShare) - 3) < 0.6 && s.charge === 5 && s.crew.Ava.xp === 5,
  `delta=${(s.positionExact - posBeforeShare).toFixed(2)} charge=${s.charge}`);
await reset();
await emit([
  ...[1, 2, 3, 4, 5, 6].map(i => ({ type: 'comment', name: 'L' + i, text: 'LEFT' })),
  { type: 'comment', name: 'R1', text: 'RIGHT' },
  { type: 'comment', name: 'L1', text: 'GRIP' },
  { type: 'comment', name: 'L2', text: 'GRIP' },
  { type: 'comment', name: 'L3', text: 'GRIP' },
]);
s = await state();
check('first to 3: GRIP terrain on', s.mode === 'grip' && s.membersA === 6 && s.membersB === 1,
  `mode=${s.mode} members=${s.membersA}+${s.membersB}`);
check('GRIP terrain: factored push 8.4 vs 1.4 (6v1 vehicles x1.4, bars agree)',
  s.pushA === 8.4 && s.pushB === 1.4, `push=${s.pushA} vs ${s.pushB}`);
const gripP0 = s.positionExact;
await page.waitForTimeout(1000);
s = await state();
check('GRIP terrain: flag actually shoves toward LEFT',
  s.positionExact - gripP0 > 2.5, `delta=${(s.positionExact - gripP0).toFixed(2)}`);

// ---- 4) nitro: REV x8 = 64, LAUNCH shoves 12; 100 blown; GOLDEN GEAR at 5th gift ----
await reset();
await emit([1, 2, 3, 4, 5, 6, 7, 8].map(i => ({ type: 'comment', name: 'R' + i, text: 'REV' })));
s = await state();
check('REV x8 distinct viewers: nitro 64, teams auto-balanced 4v4, +2 XP each',
  s.charge === 64 && s.membersA === 4 && s.membersB === 4 && s.crew.R1.xp === 2,
  `charge=${s.charge} members=${s.membersA}+${s.membersB}`);
const stripDom = await page.evaluate(() => ({
  charge: document.getElementById('d-charge').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows LAUNCH READY/vote/gear progress/rank',
  /LAUNCH 64!/.test(stripDom.charge) && /MUD 0/.test(stripDom.vote) &&
  /gear 0\/5/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '041-feature.png') });
await comment('R1', 'LAUNCH'); // R1 auto-balanced LEFT (first in)
s = await state();
check('LAUNCH at 64: flag shoves ~12 for LEFT, nitro spent, R1 promoted Pusher (12 XP)',
  s.launches === 1 && s.charge === 0 && s.positionExact > 10.5 && s.positionExact < 13.5 &&
  s.crew.R1.xp === 12 && s.crew.R1.rank === 1,
  `launches=${s.launches} pos=${s.positionExact.toFixed(2)}`);
await reset();
await emit(Array.from({ length: 13 }, (_, i) => ({ type: 'comment', name: 'B' + (i + 1), text: 'REV' })));
s = await state();
check('nitro hitting 100 unspent: ENGINE BLOWN, nitro 0, LEFT stalls, flag knocked back ~8',
  s.blown === 1 && s.charge === 0 && s.blownActive === true && s.stallTeam === 'A' &&
  s.positionExact < -7,
  `blown=${s.blown} stall=${s.stallTeam} pos=${s.positionExact.toFixed(2)}`);
await comment('B13', 'REV'); // inside 1.5s per-viewer cooldown
s = await state();
check('REV inside per-viewer cooldown: no nitro, no XP',
  s.charge === 0 && s.crew.B13.xp === 2, `charge=${s.charge} xp=${s.crew.B13.xp}`);
await reset();
await comment('Ava', 'LEFT');
await comment('Liam', 'RIGHT');
for (let i = 0; i < 4; i++) s = await gift('Ava', 10); // small: +8 nitro, +5 XP each
check('4 small gifts: nitro 32, Ava 20 XP, no gear yet',
  s.charge === 32 && s.crew.Ava.xp === 20 && s.gearsPending === 0 && s.totalGifts === 4,
  `charge=${s.charge} ava=${JSON.stringify(s.crew.Ava)}`);
s = await gift('Ava', 10); // 5th gift drops the golden gear
check('5th gift: GOLDEN GEAR pending, nitro 40, Ava Climber (25 XP)',
  s.gearsPending === 1 && s.charge === 40 && s.crew.Ava.xp === 25 && s.crew.Ava.rank === 2,
  `gears=${s.gearsPending} charge=${s.charge}`);
s = await commentState('Liam', 'GEAR');
const posBeforeGear = s._posBefore;
check('GEAR claims golden gear: flag shoves ~10 for RIGHT, Liam Pusher (15 XP)',
  s.gearsClaimed === 1 && s.gearsPending === 0 && (s.positionExact - posBeforeGear) < -8.5 &&
  s.crew.Liam.xp === 15 && s.crew.Liam.rank === 1,
  `claimed=${s.gearsClaimed} delta=${(s.positionExact - posBeforeGear).toFixed(2)}`);
await comment('Liam', 'GEAR'); // nothing left
await page.waitForTimeout(300);
s = await state();
check('second GEAR is a no-op', s.gearsClaimed === 1 && s.crew.Liam.xp === 15, `claimed=${s.gearsClaimed}`);

// ---- 5) ROCKSLIDE vs CLEAR x3; RALLY x3 comeback ----
await reset();
await emit([
  { type: 'comment', name: 'Ava', text: 'LEFT' },
  { type: 'comment', name: 'Liam', text: 'RIGHT' },
  { type: 'comment', name: 'Maya', text: 'LEFT' },
  { type: 'comment', name: 'Noah', text: 'RIGHT' },
]);
await comment('Chaos1', 'BOULDER');
await page.waitForTimeout(300);
s = await state();
check('BOULDER summons rockslide: hazard on, CLEAR open, caller tally up',
  s.slideActive === true && s.slides === 1 && s.clear === 0 && s.topSlideCaller.name === 'Chaos1',
  `slides=${s.slides} clear=${s.clear}`);
await page.screenshot({ path: path.join(OUT, '041-slide.png') });
await comment('Chaos2', 'BOULDER'); // active / 20s cooldown
await page.waitForTimeout(300);
s = await state();
check('second BOULDER inside cooldown is a no-op', s.slides === 1, `slides=${s.slides}`);
await comment('L1', 'CLEAR');
await comment('L2', 'CLEAR');
await comment('L2', 'CLEAR'); // duplicate viewer
await page.waitForTimeout(300);
s = await state();
check('CLEAR x2 distinct (duplicate ignored): rocks still choking at 2/3',
  s.clear === 2 && s.clearWins === 0 && s.slideActive === true,
  `clear=${s.clear} active=${s.slideActive}`);
s = await commentState('L3', 'CLEAR'); // clearers A,B,A (BOULDER no-op also joined) -> majority LEFT shoves 6
const posBeforeClear = s._posBefore;
check('3rd CLEAR shifts the rocks: hazard off, majority team shoves ~6, clearers +5 XP',
  s.clearWins === 1 && s.clear === 0 && s.slideActive === false && s.crew.L1.xp === 5 &&
  (s.positionExact - posBeforeClear) > 4.5 && (s.positionExact - posBeforeClear) < 7.5,
  `wins=${s.clearWins} delta=${(s.positionExact - posBeforeClear).toFixed(2)}`);
await reset();
await emit([
  { type: 'comment', name: 'Ava', text: 'LEFT' },
  { type: 'comment', name: 'R1', text: 'RIGHT' },
  { type: 'comment', name: 'R2', text: 'RIGHT' },
  { type: 'comment', name: 'R3', text: 'RIGHT' },
]);
for (let i = 0; i < 5; i++) s = await gift('Ava', 999); // large: earthquake +10 each
check('5 earthquakes bury RIGHT at 45+: RALLY comeback opens for RIGHT, gear pending, nitro 90',
  s.positionExact >= 45 && s.rally && s.rally.team === 'B' && s.rally.count === 0 &&
  s.gearsPending === 1 && s.charge === 90,
  `pos=${s.positionExact.toFixed(2)} rally=${JSON.stringify(s.rally)} charge=${s.charge}`);
await comment('Ava', 'RALLY'); // wrong team
await page.waitForTimeout(300);
s = await state();
check('RALLY from the leading team is a no-op', s.rally.count === 0 && s.rallySaves === 0,
  `rally=${JSON.stringify(s.rally)}`);
await comment('R1', 'RALLY');
await comment('R2', 'RALLY');
await comment('R2', 'RALLY'); // duplicate viewer
await page.waitForTimeout(300);
s = await state();
check('RALLY x2 distinct (duplicate ignored): still open at 2/3',
  s.rally.count === 2 && s.rallySaves === 0, `rally=${JSON.stringify(s.rally)}`);
await page.screenshot({ path: path.join(OUT, '041-rally.png') });
s = await commentState('R3', 'RALLY');
const posBeforeRally = s._posBefore;
check('3rd RALLY storms back: flag shoves ~18 for RIGHT, crew +10 XP, comeback spent',
  s.rallySaves === 1 && s.rally === null && (s.positionExact - posBeforeRally) < -16 &&
  (s.positionExact - posBeforeRally) > -19.5 &&
  s.crew.R1.xp === 10 && s.crew.R1.rank === 1,
  `saves=${s.rallySaves} delta=${(s.positionExact - posBeforeRally).toFixed(2)}`);

// ---- 6) Hill Crew XP persists in localStorage across reload; reset clears it ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ava 100 XP King on top), nitro/flag fresh',
  s.topCrew && s.topCrew.name === 'Ava' && s.topCrew.xp === 100 && s.charge === 0 &&
  Math.abs(s.positionExact) < 2,
  `topCrew=${JSON.stringify(s.topCrew)} charge=${s.charge}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('041-hill-clash-hill-crew'));
check('reset clears crew + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 7) flood ----
const flood = [];
const texts = ['REV', 'LAUNCH', 'MUD', 'GRIP', 'BOULDER', 'CLEAR', 'RALLY', 'GEAR', 'hello hill', 'LEFT'];
for (let i = 0; i < 20; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: texts[i % texts.length] });
await emit(flood);
await emit([
  { type: 'gift', name: 'Fan0', coins: 10 },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'gift', name: 'Fan5', coins: 999 },
  { type: 'like', name: 'Fan0', count: 250 },
  { type: 'share', name: 'Fan0' },
  { type: 'follow', name: 'Fan2' },
]);
await page.waitForTimeout(2400);
s = await state();
check('flood survived: nitro 98 un-blown, terrain tied 2-2, one rockslide at CLEAR 2/3, 20 members',
  s.totalGifts === 3 && s.charge === 98 && s.blown === 0 && s.launches === 0 &&
  s.mudVotes === 2 && s.gripVotes === 2 && s.mode === null &&
  s.slides === 1 && s.clear === 2 && s.membersA + s.membersB === 20 &&
  Object.keys(s.crew).length >= 9 && s.phase === 'clash',
  `gifts=${s.totalGifts} charge=${s.charge} votes=${s.mudVotes}-${s.gripVotes} slides=${s.slides} clear=${s.clear} members=${s.membersA}+${s.membersB} crew=${Object.keys(s.crew).length}`);
await page.screenshot({ path: path.join(OUT, '041-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '041-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-041: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
