// Depth proof for 020-message-in-a-bottle: node tests/depth-020.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (TIDE/CALM vote pace, POP tide charge 70+ + FOAM-OVER at
// 100, DIG buried treasure per 15 bottles, SHELTER x3 vs storm at 8 waiting,
// Beachcomber ranks from XP), normal comments unchanged, 0 pageerrors,
// screenshots tests/screenshots/depth/020-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/020-message-in-a-bottle/?sim=1`;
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
  await page.waitForTimeout(480); // queue gap 200ms + run
  return state();
}

// ---- 1) idle defaults + strip placement ----
let s = await state();
check('idle defaults: no votes/charge/treasure/storm/beachcomber, pace 20s/12s, treasure at 15',
  s.queueLength === 0 && s.readCount === 0 && s.tideVotes === 0 && s.calmVotes === 0 &&
  s.tideMode === null && s.autoOpenIntervalMs === 20000 && s.displayDurationMs === 12000 &&
  s.tideCharge === 0 && s.treasurePending === 0 && s.nextTreasureAt === 15 &&
  s.storm === null && s.topBeachcomber === null,
  `charge=${s.tideCharge} mode=${s.tideMode} nextTreasure=${s.nextTreasureAt}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), sky: r('#mb-sky'), sea: r('#mb-sea') };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip inside HUD header, sea below it',
  rects.strip.bottom <= rects.sky.bottom + 2 && rects.strip.top > rects.sky.top &&
  rects.sea.top >= rects.sky.bottom - 2,
  JSON.stringify(rects));
await page.screenshot({ path: path.join(OUT, '020-idle.png') });

// ---- 2) normal comment unchanged; commands with nothing active are no-ops ----
await comment('Ava', 'hello from the beach!');
await page.waitForTimeout(600);
s = await state();
check('normal comment = bottle (auto-opened at once in sim), +4 charge, +1 XP',
  s.queueLength === 0 && s.readCount === 1 && s.currentBottle.viewer === 'Ava' &&
  s.totalBottles === 1 && s.tideCharge === 4 && s.beachcombers.Ava.xp === 1,
  `queue=${s.queueLength} charge=${s.tideCharge} xp=${s.beachcombers.Ava && s.beachcombers.Ava.xp}`);
await comment('Ben', 'POP');
await comment('Cleo', 'DIG');
await comment('Dan', 'SHELTER');
await page.waitForTimeout(300);
s = await state();
check('POP/DIG/SHELTER with nothing active: no pop/claim/win, no bottle, no XP',
  s.pops === 0 && s.treasuresClaimed === 0 && s.stormWins === 0 && s.queueLength === 0 &&
  s.tideCharge === 4 && !s.beachcombers.Ben,
  `pops=${s.pops} claimed=${s.treasuresClaimed} queue=${s.queueLength} charge=${s.tideCharge}`);
await comment('Eve', 'pop please'); // exact-word only: this is a normal bottle
await page.waitForTimeout(600);
s = await state();
check('"pop please" is not a command: normal bottle, charge 8',
  s.queueLength === 1 && s.tideCharge === 8 && s.beachcombers.Eve.xp === 1,
  `queue=${s.queueLength} charge=${s.tideCharge}`);

// ---- 3) TIDE/CALM vote sets the pace ----
await page.evaluate(() => window.__tiklive.reset());
await page.waitForTimeout(250);
await comment('Ben', 'TIDE');
await comment('Cleo', 'TIDE');
await comment('Dan', 'calm'); // case-insensitive
await page.waitForTimeout(300);
s = await state();
check('TIDE leading 2-1: auto-open 10s, display 8s, voters +2 XP, no bottles',
  s.tideMode === 'tide' && s.tideVotes === 2 && s.calmVotes === 1 &&
  s.autoOpenIntervalMs === 10000 && s.displayDurationMs === 8000 &&
  s.beachcombers.Ben.xp === 2 && s.queueLength === 0,
  `mode=${s.tideMode} votes=${s.tideVotes}-${s.calmVotes} auto=${s.autoOpenIntervalMs}`);
await comment('Eve', 'CALM');
await comment('Finn', 'CALM');
await page.waitForTimeout(300);
s = await state();
check('CALM flips it 3-2: auto-open 30s, display 18s',
  s.tideMode === 'calm' && s.calmVotes === 3 &&
  s.autoOpenIntervalMs === 30000 && s.displayDurationMs === 18000,
  `mode=${s.tideMode} votes=${s.tideVotes}-${s.calmVotes} auto=${s.autoOpenIntervalMs}`);

// ---- 4) gifts charge POP + promote beachcombers; POP opens next; FOAM-OVER ----
await page.evaluate(() => window.__tiklive.reset());
await page.waitForTimeout(250);
for (let i = 1; i <= 4; i++) s = await gift('Gifter' + i, 999); // +18 charge each
check('4 large gifts: charge 72 in POP sweet spot, 1 golden auto-opened + 3 queued, no storm/treasure yet',
  s.tideCharge === 72 && s.queueLength === 3 && s.readCount === 1 && s.totalBottles === 4 &&
  s.storm === null && s.treasurePending === 0 && s.foamOvers === 0,
  `charge=${s.tideCharge} queue=${s.queueLength}`);
check('large gifters promoted to Shell Seeker (20 XP >= 10), rank-ups counted',
  s.beachcombers.Gifter1.xp === 20 && s.beachcombers.Gifter1.rank === 1 && s.rankUps >= 4 &&
  s.topBeachcomber && s.topBeachcomber.rank === 'Shell Seeker',
  `Gifter1=${JSON.stringify(s.beachcombers.Gifter1)} rankUps=${s.rankUps} top=${JSON.stringify(s.topBeachcomber)}`);
await page.waitForTimeout(400);
const stripDom = await page.evaluate(() => ({
  treasure: document.getElementById('d-treasure').textContent,
  pop: document.getElementById('d-pop').textContent,
  storm: document.getElementById('d-storm').textContent,
  tide: document.getElementById('d-tide').textContent,
  rank: document.getElementById('d-rank').textContent,
  cmds: document.querySelector('.d-cmds').textContent,
  cta: document.getElementById('mb-cta').textContent,
}));
check('depth strip DOM shows treasure/pop/storm/tide/rank/commands, CTA pushes POP',
  /treasure at 4\/15/.test(stripDom.treasure) && /POP!/.test(stripDom.pop) &&
  /storm at 8/.test(stripDom.storm) && /vote!/.test(stripDom.tide) &&
  /XP/.test(stripDom.rank) && /DIG/.test(stripDom.cmds) && /SHELTER/.test(stripDom.cmds) &&
  /POP/.test(stripDom.cta), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '020-feature.png') });
await comment('Uma', 'POP');
await page.waitForTimeout(300);
s = await state();
check('POP at 72 charge: next (golden) bottle opened, charge spent, +10 sparkle, +10 XP promotion',
  s.pops === 1 && s.readCount === 2 && s.queueLength === 2 && s.tideCharge === 0 &&
  s.sparkle >= 9 && s.currentBottle && s.currentBottle.kind === 'golden' &&
  s.beachcombers.Uma.xp === 10 && s.beachcombers.Uma.rank === 1,
  `pops=${s.pops} read=${s.readCount} queue=${s.queueLength} sparkle=${s.sparkle} current=${JSON.stringify(s.currentBottle)}`);
await emit([{ type: 'like', name: 'Liker', count: 500 }]); // 50 sparkles -> +100 charge
await page.waitForTimeout(300);
s = await state();
check('charge hitting 100 unspent: FOAM-OVER, charge 0, sparkle halved',
  s.foamOvers === 1 && s.tideCharge === 0 && s.sparkle >= 28 && s.sparkle <= 31,
  `foam=${s.foamOvers} charge=${s.tideCharge} sparkle=${s.sparkle}`);

// ---- 5) 15 bottles bury treasure + 8 waiting raises storm; DIG + SHELTER x3 ----
await page.evaluate(() => window.__tiklive.reset());
await page.waitForTimeout(250);
const fans = [];
for (let i = 0; i < 15; i++) fans.push({ type: 'comment', name: 'Fan' + i, text: 'message number ' + i });
await emit(fans);
await page.waitForFunction(() => window.__tiklive.state().totalBottles >= 15, null, { timeout: 20000 }); // queueFx 200ms gap x15
s = await state();
check('15 bottles: treasure buried (next at 30), storm raiding, charge 60',
  s.totalBottles === 15 && s.queueLength === 14 && s.readCount === 1 && s.treasurePending === 1 &&
  s.nextTreasureAt === 30 && !!s.storm && s.storm.shelters === 0 && s.storms === 1 &&
  s.tideCharge === 60,
  `total=${s.totalBottles} queue=${s.queueLength} pending=${s.treasurePending} storm=${JSON.stringify(s.storm)} charge=${s.tideCharge}`);
await comment('Uma', 'DIG');
await page.waitForTimeout(300);
s = await state();
check('DIG claims treasure: +20 sparkle, +15 XP, queue untouched',
  s.treasuresClaimed === 1 && s.treasurePending === 0 && s.sparkle >= 19 &&
  s.beachcombers.Uma.xp === 15 && s.queueLength === 14,
  `claimed=${s.treasuresClaimed} sparkle=${s.sparkle} queue=${s.queueLength}`);
await comment('S1', 'SHELTER');
await comment('S2', 'SHELTER');
await comment('S2', 'SHELTER'); // duplicate viewer: does not count
await page.waitForTimeout(300);
s = await state();
check('SHELTER x2 distinct (duplicate ignored): storm still up at 2/3',
  !!s.storm && s.storm.shelters === 2 && s.stormWins === 0,
  `storm=${JSON.stringify(s.storm)}`);
await comment('S3', 'SHELTER');
await page.waitForTimeout(300);
s = await state();
check('3rd SHELTER drives storm off: +15 sparkle, shelterers +5 XP',
  s.storm === null && s.stormWins === 1 && s.sparkle >= 33 && s.beachcombers.S1.xp === 5,
  `wins=${s.stormWins} sparkle=${s.sparkle}`);

// ---- 6) flood ----
await page.evaluate(() => window.__tiklive.reset());
await page.waitForTimeout(300);
const flood = [];
const texts = ['hello beach', 'TIDE', 'CALM', 'POP', 'dig please', 'DIG', 'SHELTER', '🍾', 'go beach', 'tide'];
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
await page.waitForFunction(() => window.__tiklive.state().totalBottles >= 13, null, { timeout: 20000 });
s = await state();
check('flood survived, caps hold, depth state sane',
  s.totalGifts === 3 && s.totalBottles === 13 && s.queueLength >= 10 &&
  s.tideCharge <= 100 && s.tideMode === 'tide' &&
  Object.keys(s.beachcombers).length >= 10,
  `gifts=${s.totalGifts} bottles=${s.totalBottles} queue=${s.queueLength} charge=${s.tideCharge} mode=${s.tideMode} beachcombers=${Object.keys(s.beachcombers).length} foam=${s.foamOvers}`);
await page.screenshot({ path: path.join(OUT, '020-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '020-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-020: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
