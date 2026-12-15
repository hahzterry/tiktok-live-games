// Depth proof for 036-loy-krathong: node tests/depth-036.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (MOONLIGHT meter 60+ WISH pays every collector / 100 river
// MIST, LOTUS/MARIGOLD vote, periodic GUST vs SHELTER x3, RELAUNCH x3
// comeback for trailers, GOLDEN BLOOM every 5 gifts, River Crew XP ranks
// persisted in localStorage), normal comments unchanged, 0 pageerrors,
// screenshots tests/screenshots/depth/036-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/036-loy-krathong/?sim=1`;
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

// ---- 1) idle defaults + one compact strip, scene not shrunk (was 1397px) ----
let s = await state();
check('idle defaults: moon 0, no votes/mode, no gust/relaunch/bloom/crew, 2 NPC collectors, periodic gust armed',
  s.moon === 0 && s.wishes === 0 && s.lotusVotes === 0 && s.marigoldVotes === 0 && s.mode === null &&
  s.bloomsPending === 0 && s.relaunch === null && s.topCrew === null && s.collectors === 2 && s.gusts === 0 &&
  s.gustInMs > 0 && s.gustInMs <= 50000,
  `moon=${s.moon} mode=${s.mode} collectors=${s.collectors} gustInMs=${s.gustInMs}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#lk-header'), hero: r('.p2-hero'), scene: r('#lk-canvas-wrap'),
    cta: document.getElementById('lk-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above hero/scene, scene >=1397px (not shrunk)',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.hero.top >= rects.strip.bottom - 2 && rects.scene.top >= rects.hero.bottom - 2 &&
  rects.scene.height >= 1397,
  JSON.stringify(rects));
check('rotating prompt teaches WISH/SHELTER', /WISH/.test(rects.cta) && /SHELTER/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '036-idle.png') });

// ---- 2) normal comment unchanged; depth words with nothing active are no-ops ----
await comment('Ava', 'hello river!');
await page.waitForTimeout(400);
s = await state();
check('normal comment: swimmer launched, +1 XP, +3 moon, no coins/mode change',
  s.coinsByName.Ava === 0 && s.coins[0].type === 'swim' && s.crew.Ava.xp === 1 && s.moon === 3 && s.mode === null,
  `ava=${JSON.stringify(s.coins[0])} xp=${s.crew.Ava && s.crew.Ava.xp} moon=${s.moon}`);
await comment('Ben', 'WISH');      // moon under 60
await comment('Cleo', 'SHELTER');  // no gust
await comment('Dan', 'RELAUNCH');  // nobody trailing
await comment('Eve', 'BLOOM');     // no bloom pending
await page.waitForTimeout(400);
s = await state();
check('WISH/SHELTER/RELAUNCH/BLOOM with nothing active: no-op, no XP, moon untouched',
  s.wishes === 0 && s.shelterWins === 0 && s.relaunchSaves === 0 && s.bloomsClaimed === 0 &&
  s.moon === 3 && !s.crew.Ben && !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve,
  `wishes=${s.wishes} moon=${s.moon}`);
await comment('Finn', 'wish please'); // exact-word only: normal comment
await page.waitForTimeout(400);
s = await state();
check('"wish please" is not a command: normal comment, moon 6',
  s.moon === 6 && s.crew.Finn.xp === 1, `moon=${s.moon}`);

// ---- 3) LOTUS/MARIGOLD vote (switchable, tie = neutral) + MARIGOLD speed + LOTUS catch bonus ----
await reset();
await comment('Ava', 'LOTUS');
await comment('Ben', 'marigold'); // case-insensitive
await page.waitForTimeout(300);
s = await state();
check('LOTUS/MARIGOLD tied 1-1: mode neutral, voters +2 XP',
  s.mode === null && s.lotusVotes === 1 && s.marigoldVotes === 1 && s.crew.Ava.xp === 2,
  `mode=${s.mode} votes=${s.lotusVotes}-${s.marigoldVotes}`);
await comment('Cleo', 'LOTUS');
await page.waitForTimeout(300);
s = await state();
check('LOTUS leading 2-1: mode=lotus', s.mode === 'lotus' && s.lotusVotes === 2, `mode=${s.mode}`);
await comment('Cleo', 'MARIGOLD'); // switch sides
await page.waitForTimeout(300);
s = await state();
check('switching flips it 1-2: mode=marigold, no double XP',
  s.mode === 'marigold' && s.lotusVotes === 1 && s.marigoldVotes === 2 && s.crew.Cleo.xp === 2,
  `mode=${s.mode} votes=${s.lotusVotes}-${s.marigoldVotes}`);
await comment('Cleo', 'MARIGOLD'); // duplicate vote
await page.waitForTimeout(300);
s = await state();
check('duplicate vote is a no-op', s.marigoldVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.lotusVotes}-${s.marigoldVotes}`);
await comment('Dave', 'BOAT');
await page.waitForTimeout(300);
s = await state();
const dave = s.coins.find(c => c.name === 'Dave');
check('MARIGOLD mode: boat speed 135 -> 169 (+25%)',
  s.mode === 'marigold' && dave && dave.type === 'boat' && dave.speed === 169,
  `mode=${s.mode} dave=${JSON.stringify(dave)}`);
await reset();
await comment('Ava', 'BOAT');
await comment('Ava', 'LOTUS'); // mode=lotus: every catch +5 coins
for (let i = 1; i <= 4; i++) s = await gift('Gifter' + i, 10); // 10-coin krathongs only
let ava = null;
for (let i = 0; i < 50; i++) {
  await page.waitForTimeout(500);
  s = await state();
  ava = s.coins.find(c => c.name === 'Ava');
  if (ava && ava.catches >= 1) break;
}
check('LOTUS mode: catch pays 10+5=15 coins per krathong',
  s.mode === 'lotus' && ava && ava.catches >= 1 && ava.coins === 15 * ava.catches,
  `mode=${s.mode} ava=${JSON.stringify(ava)}`);

// ---- 4) moon meter: charge to 69, WISH pays everyone; 100 mists; BLOOM at 5th gift; RELAUNCH comeback ----
await reset();
s = await gift('Zoe', 199); // medium: +8 XP, +12 moon
check('medium gift: +12 moon, Zoe +8 XP, no bloom yet',
  s.moon === 12 && s.crew.Zoe.xp === 8 && s.bloomsPending === 0,
  `moon=${s.moon} zoe=${JSON.stringify(s.crew.Zoe)}`);
for (let i = 1; i <= 3; i++) s = await gift('Railer' + i, 10); // small krathong, +8 moon each
await emit([{ type: 'follow', name: 'Omar' }]); // lantern, +8 moon
await page.waitForTimeout(300);
await emit([{ type: 'like', name: 'Maya', count: 500 }]); // +25 moon
s = await state();
check('moon charged to 69 (medium 12 + smalls 24 + follow 8 + likes 25), Omar +5 XP',
  s.moon === 69 && s.totalGifts === 4 && s.crew.Omar.xp === 5,
  `moon=${s.moon} gifts=${s.totalGifts}`);
const stripDom = await page.evaluate(() => ({
  moon: document.getElementById('d-moon').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows WISH READY/vote/bloom progress/rank',
  /WISH 69!/.test(stripDom.moon) && /LOTUS 0/.test(stripDom.vote) &&
  /bloom 4\/5/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '036-feature.png') });
await comment('Uma', 'WISH');
s = await state();
check('WISH at 69: every collector +20 coins, moon spent, Uma promoted Krathong Maker (10 XP)',
  s.wishes === 1 && s.moon === 0 && s.coinsByName.Uma === 20 && s.coinsByName.Omar >= 20 &&
  s.crew.Uma.xp === 10 && s.crew.Uma.rank === 1,
  `wishes=${s.wishes} uma=${s.coinsByName.Uma} omar=${s.coinsByName.Omar}`);
// overcharge in one synchronous batch (no catches can interleave):
// likes 25+25, large gift 18 (5th gift blooms), likes 25, comments 3x3 = 102
const umaBefore = s.coinsByName.Uma;
await emit([
  { type: 'like', name: 'Maya', count: 500 },
  { type: 'like', name: 'Maya', count: 500 },
  { type: 'gift', name: 'Ethan', coins: 999 },
  { type: 'like', name: 'Maya', count: 500 },
  { type: 'comment', name: 'P1', text: 'charge it' },
  { type: 'comment', name: 'P2', text: 'charge it' },
  { type: 'comment', name: 'P3', text: 'charge it' },
]);
s = await state();
check('moon hitting 100 unspent: RIVER MIST, moon 0, Uma -10 coins, Ethan 20 XP, GOLDEN BLOOM at 5th gift',
  s.mists === 1 && s.moon === 0 && s.mistActive === true &&
  s.coinsByName.Uma === Math.max(0, umaBefore - 10) &&
  s.crew.Ethan.xp === 20 && s.bloomsPending === 1,
  `mists=${s.mists} uma=${s.coinsByName.Uma} (was ${umaBefore}) blooms=${s.bloomsPending} gifts=${s.totalGifts}`);
await comment('Vic', 'BLOOM');
s = await state();
check('BLOOM claims golden lotus: Vic +60 coins, Lantern Keeper (15 XP), RELAUNCH opens for 0-coin trailers',
  s.bloomsClaimed === 1 && s.bloomsPending === 0 && s.coinsByName.Vic === 60 &&
  s.crew.Vic.xp === 15 && s.crew.Vic.rank === 1 &&
  s.relaunch === 0 && s.relaunchNames.includes('P1'),
  `claimed=${s.bloomsClaimed} vic=${s.coinsByName.Vic} relaunch=${s.relaunch} names=${JSON.stringify(s.relaunchNames)}`);
await page.screenshot({ path: path.join(OUT, '036-relaunch.png') });
await comment('W1', 'RELAUNCH');
await comment('W2', 'RELAUNCH');
await comment('W2', 'RELAUNCH'); // duplicate viewer
await page.waitForTimeout(300);
s = await state();
check('RELAUNCH x2 distinct (duplicate ignored): still open at 2/3',
  s.relaunch === 2 && s.relaunchSaves === 0, `relaunch=${s.relaunch}`);
await comment('W3', 'RELAUNCH');
s = await state();
check('3rd RELAUNCH floats trailers again: P1 +30 coins, crew +10 XP, comeback spent',
  s.relaunchSaves === 1 && s.relaunch === null && s.coinsByName.P1 >= 30 &&
  s.crew.W1.xp === 10 && s.crew.W1.rank === 1,
  `saves=${s.relaunchSaves} p1=${s.coinsByName.P1}`);
await comment('Vic', 'BLOOM'); // nothing left
await page.waitForTimeout(300);
s = await state();
check('second BLOOM is a no-op', s.bloomsClaimed === 1 && s.crew.Vic.xp === 15, `claimed=${s.bloomsClaimed}`);

// ---- 5) GUST hazard vs SHELTER x3 ----
await comment('Chaos1', 'GUST');
await page.waitForTimeout(300);
s = await state();
check('GUST sweeps the river: hazard on, SHELTER open, gust-caller tally up',
  s.gustActive === true && s.gusts === 1 && s.shelter === 0 && s.topGustCaller.name === 'Chaos1',
  `gusts=${s.gusts} shelter=${s.shelter}`);
await page.screenshot({ path: path.join(OUT, '036-gust.png') });
await comment('Chaos2', 'GUST'); // active / 20s cooldown
await page.waitForTimeout(300);
s = await state();
check('second GUST inside cooldown is a no-op', s.gusts === 1, `gusts=${s.gusts}`);
await comment('L1', 'SHELTER');
await comment('L2', 'SHELTER');
await comment('L2', 'SHELTER'); // duplicate viewer
await page.waitForTimeout(300);
s = await state();
check('SHELTER x2 distinct (duplicate ignored): gust still on at 2/3',
  s.shelter === 2 && s.shelterWins === 0 && s.gustActive === true,
  `shelter=${s.shelter} active=${s.gustActive}`);
await comment('L3', 'SHELTER');
await page.waitForTimeout(300);
s = await state();
check('3rd SHELTER calms the gust, shelter crew +5 XP',
  s.shelterWins === 1 && s.shelter === 0 && s.gustActive === false && s.crew.L1.xp === 5,
  `wins=${s.shelterWins}`);

// ---- 6) River Crew XP persists in localStorage across reload; reset clears it ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ethan 20 XP on top), moon/coins fresh',
  s.topCrew && s.topCrew.name === 'Ethan' && s.topCrew.xp === 20 && s.moon === 0 && s.coins.length === 0,
  `topCrew=${JSON.stringify(s.topCrew)} moon=${s.moon}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('036-loy-krathong-river-crew'));
check('reset clears crew + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 7) flood ----
const flood = [];
const texts = ['hello river', 'LOTUS', 'MARIGOLD', 'WISH', 'wish please', 'GUST', 'SHELTER', 'BLOOM', 'RELAUNCH', 'BOAT'];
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
check('flood survived, caps hold, depth state sane (moon 94, no mist)',
  s.totalGifts === 3 && s.moon === 94 && s.mists === 0 && s.bloomsPending <= 3 &&
  Object.keys(s.crew).length >= 10 && s.shelter <= 3 && s.collectors >= 20,
  `gifts=${s.totalGifts} moon=${s.moon} crew=${Object.keys(s.crew).length} collectors=${s.collectors} mode=${s.mode}`);
await page.screenshot({ path: path.join(OUT, '036-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '036-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-036: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
