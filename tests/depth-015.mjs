// Depth proof for 015-diamond-cave: node tests/depth-015.mjs
// Drives sim events (?sim=1&diamonds=40000 + TikLive.emit) at 1080x1920,
// asserts the depth systems trigger (VEIN cycle multiplier, GEODE reveal at
// 75% + CRACK claim, filter CLOG build + FLUSH burst + CLOGGED at 100,
// MINER ranks from XP, LIGHT lantern comeback ending a power cut early,
// LEFT/RIGHT fork vote after sabotage), normal named-diamond comments
// unchanged, 0 pageerrors, screenshots tests/screenshots/depth/015-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/015-diamond-cave/?sim=1&diamonds=40000`;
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
async function until(fn, label, ms = 20000) {
  const t0 = Date.now();
  while (Date.now() - t0 < ms) {
    const s = await state();
    if (fn(s)) return s;
    await page.waitForTimeout(180);
  }
  throw new Error('timeout waiting: ' + label + ' last=' + JSON.stringify(await state()));
}
const comment = (name, text) => emit([{ type: 'comment', name, text }]);
async function gift(name, coins) {
  await emit([{ type: 'gift', name, coins }]);
  await page.waitForTimeout(480); // queue gap 200ms + run
  return state();
}

// ---- 1) idle defaults + strip placement ----
let s = await state();
check('idle defaults: RICH VEIN x2, no geode/clog/miner/fork, 40k mountain',
  s.vein === 'rich' && s.veinMult === 2 && s.geode === null && s.clog === 0 &&
  s.flushes === 0 && s.topMiner === null && s.fork === null && s.lights === 0 &&
  s.remaining > 39900 && s.phase === 'mining',
  `vein=${s.vein}x${s.veinMult} remaining=${s.remaining} rate=${s.vacuumRate}`);
check('RICH VEIN vacuum rate = base 2 x2', s.vacuumRate === 4, `rate=${s.vacuumRate}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), top: r('#dc-top'), wrap: r('#dc-stage-wrap') };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip inside HUD header, canvas below it',
  rects.strip.bottom <= rects.top.bottom + 2 && rects.strip.top > rects.top.top &&
  rects.wrap.top >= rects.top.bottom - 2,
  JSON.stringify(rects));
await page.screenshot({ path: path.join(OUT, '015-idle.png') });

// ---- 2) normal named diamond unchanged; commands with nothing to do ----
await comment('Ava', 'my diamond!');
await page.waitForTimeout(250);
s = await state();
check('normal comment drops named diamond + 1 miner XP',
  s.namedDiamonds === 1 && s.miners.Ava.xp === 1,
  `named=${s.namedDiamonds} xp=${s.miners.Ava && s.miners.Ava.xp}`);
for (const [n, t] of [['Ava', 'CRACK'], ['Ben', 'FLUSH'], ['Cid', 'LIGHT'], ['Dee', 'LEFT']]) await comment(n, t);
await page.waitForTimeout(250);
s = await state();
check('CRACK/FLUSH/LIGHT/LEFT with nothing open: no claim/burst/restore/vote, no extra diamond',
  s.geodesFound === 0 && s.flushes === 0 && s.lightsRestored === 0 && s.fork === null &&
  s.namedDiamonds === 1 && s.clog === 0,
  `found=${s.geodesFound} flushes=${s.flushes} restored=${s.lightsRestored} named=${s.namedDiamonds}`);

// ---- 3) LIGHT lantern comeback ends the power cut early; miner ranks ----
s = await gift('BucketFan', 199); // bucket -5,000, +12 clog, +10 XP
check('medium gifter promoted to Gem Hunter (10 XP), bucket scooped, filter strains',
  s.miners.BucketFan.xp === 10 && s.miners.BucketFan.rank === 1 && s.rankUps >= 1 &&
  s.topMiner && s.topMiner.rank === 'Gem Hunter' && s.clog === 12 && s.remaining < 35500,
  `BucketFan=${JSON.stringify(s.miners.BucketFan)} clog=${s.clog} remaining=${s.remaining}`);
s = await gift('Saboteur', 199); // power cut
check('second medium gift = power cut, lantern crew empty',
  s.powerCut === true && s.lights === 0, `powerCut=${s.powerCut} lights=${s.lights}`);
for (const n of ['Lamp1', 'Lamp2', 'Lamp3', 'Lamp4']) await comment(n, 'LIGHT');
await comment('Lamp1', 'LIGHT'); // duplicate does not count
await page.waitForTimeout(250);
s = await state();
check('4 unique LIGHTs (duplicate ignored): still cut, 4/5 lanterns',
  s.powerCut === true && s.lights === 4 && s.miners.Lamp1.xp === 2,
  `powerCut=${s.powerCut} lights=${s.lights} lamp1xp=${s.miners.Lamp1 && s.miners.Lamp1.xp}`);
await comment('Lamp5', 'LIGHT');
await page.waitForTimeout(300);
s = await state();
check('5th LIGHT restores power early, rescue counted',
  s.powerCut === false && s.lightsRestored === 1 && s.lights === 5,
  `powerCut=${s.powerCut} restored=${s.lightsRestored} lights=${s.lights}`);

// ---- 4) GEODE reveal at 75% + CRACK claim ----
s = await gift('BucketFan', 199); // bucket again: 35k -> 30k = 75% left
s = await until(x => !!x.geode, 'geode open');
check('crossing 75% remaining cracks a geode open with CRACK window',
  s.geode.threshold === 0.75 && s.geode.secsLeft > 30,
  `geode=${JSON.stringify(s.geode)} remaining=${s.remaining}`);
const stripDom = await page.evaluate(() => ({
  vein: document.getElementById('d-vein').textContent,
  geode: document.getElementById('d-geode').textContent,
  clog: document.getElementById('d-clog').textContent,
  miner: document.getElementById('d-miner').textContent,
  fork: document.getElementById('d-fork').textContent,
  light: document.getElementById('d-light').textContent,
  cmds: document.querySelector('.d-cmds').textContent,
  cta: document.getElementById('dc-cta').textContent,
}));
check('depth strip DOM shows vein/CRACK/clog/miner/fork/lanterns/commands, CTA pushes CRACK',
  /RICH VEIN/.test(stripDom.vein) && /CRACK!/.test(stripDom.geode) &&
  /filter/.test(stripDom.clog) && /XP/.test(stripDom.miner) &&
  /fork/.test(stripDom.fork) && /lanterns/.test(stripDom.light) &&
  /CRACK/.test(stripDom.cmds) && /FLUSH/.test(stripDom.cmds) && /LIGHT/.test(stripDom.cmds) &&
  /CRACK/.test(stripDom.cta), JSON.stringify(stripDom));
await page.waitForTimeout(500);
await page.screenshot({ path: path.join(OUT, '015-feature.png') });
const beforeCrack = s.remaining;
await comment('Digger', 'CRACK');
await page.waitForTimeout(300);
s = await state();
check('first CRACK claims geode: -1,200 bonus (3% of 40k), +15 XP, found counted',
  s.geodesFound === 1 && s.geode === null && s.remaining < beforeCrack - 1000 &&
  s.miners.Digger.xp === 15,
  `found=${s.geodesFound} remaining ${beforeCrack}->${s.remaining} diggerXp=${s.miners.Digger && s.miners.Digger.xp}`);
await comment('Late', 'CRACK');
await page.waitForTimeout(250);
s = await state();
check('second CRACK after claim finds nothing', s.geodesFound === 1, `found=${s.geodesFound}`);

// ---- 5) FORK vote after sabotage: LEFT safe tunnel wins 3-2 ----
await page.evaluate(() => window.__tiklive.reset());
await page.waitForTimeout(300);
s = await gift('DroneFan', 10); // drone
s = await gift('ShowerFan', 10); // crystal shower -> fork opens
check('crystal shower splits the cave: fork vote opens',
  !!s.fork && s.fork.left === 0 && s.fork.right === 0 && s.fork.secsLeft > 10,
  `fork=${JSON.stringify(s.fork)} remaining=${s.remaining}`);
await comment('VoterA', 'LEFT');
await comment('VoterA', 'LEFT'); // duplicate vote ignored
await comment('VoterB', 'LEFT');
await comment('VoterC', 'RIGHT');
await comment('VoterD', 'RIGHT');
await page.waitForTimeout(300);
s = await state();
check('votes tally 2-2, duplicate ignored, fork still open',
  !!s.fork && s.fork.left === 2 && s.fork.right === 2,
  `fork=${JSON.stringify(s.fork)}`);
await page.screenshot({ path: path.join(OUT, '015-fork.png') });
const beforeFork = s.remaining;
await comment('VoterE', 'LEFT'); // 5th vote resolves early
await page.waitForTimeout(300);
s = await state();
check('5th vote resolves: LEFT safe tunnel -400, voters +3 XP',
  s.fork === null && s.forksResolved === 1 && s.forkResult.side === 'left' &&
  s.forkResult.delta === -400 && s.remaining < beforeFork - 300 &&
  s.miners.VoterA.xp === 3 && s.miners.VoterE.xp === 3,
  `result=${JSON.stringify(s.forkResult)} remaining ${beforeFork}->${s.remaining}`);

// ---- 6) CLOG build -> FLUSH sweet spot; CLOGGED at 100 ----
await page.evaluate(() => window.__tiklive.reset());
await page.waitForTimeout(300);
for (let i = 1; i <= 4; i++) s = await gift('Gifter' + i, 999); // +18 clog, +20 XP each
s = await until(x => x.clog >= 70, 'clog in flush sweet spot');
check('4 large gifts strain filter into FLUSH sweet spot (>=70, <100)',
  s.clog >= 70 && s.clog < 100 && s.cloggedCount === 0, `clog=${s.clog}`);
check('large gifters promoted to Gem Hunter (20 XP), rank-ups counted',
  s.miners.Gifter1.xp === 20 && s.miners.Gifter1.rank === 1 && s.rankUps >= 4,
  `Gifter1=${JSON.stringify(s.miners.Gifter1)} rankUps=${s.rankUps}`);
await comment('Flusher', 'FLUSH');
await page.waitForTimeout(300);
s = await state();
check('FLUSH in sweet spot bursts (clog x 40k x 0.0004 x vein x2), filter resets',
  s.flushes === 1 && s.flushedTotal >= 2000 && s.clog < 5 && s.miners.Flusher.xp === 10,
  `flushes=${s.flushes} flushed=${s.flushedTotal} clog=${s.clog} remaining=${s.remaining}`);
for (let i = 5; i <= 12 && s.cloggedCount === 0; i++) s = await gift('Gifter' + i, 999);
s = await until(x => x.cloggedCount === 1, 'clogged');
check('filter hitting 100 unflushed CLOGS, clog resets, half-suction window',
  s.cloggedCount === 1 && s.clogged === true && s.clog < 20,
  `clogged=${s.cloggedCount} active=${s.clogged} clog=${s.clog}`);

// ---- 7) flood ----
await page.evaluate(() => window.__tiklive.reset());
await page.waitForTimeout(300);
const flood = [];
const texts = ['my diamond!', 'CRACK', 'FLUSH', 'LIGHT', 'LEFT', 'RIGHT', 'shiny!', 'vacuum go', '💎', 'dig dig'];
for (let i = 0; i < 20; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: texts[i % texts.length] });
await emit(flood);
await emit([
  { type: 'gift', name: 'Fan0', coins: 10 },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'gift', name: 'Fan5', coins: 999 },
  { type: 'gift', name: 'Fan8', coins: 350 },
  { type: 'like', name: 'Fan0', count: 250 },
  { type: 'share', name: 'Fan0' },
  { type: 'follow', name: 'Fan2' },
]);
await page.waitForTimeout(2500);
s = await state();
check('flood survived, caps hold, phase sane',
  s.phase === 'mining' && s.namedDiamonds <= 12 && s.clog <= 100 &&
  s.smallGifts + s.medGifts + s.largeGifts === 4 &&
  s.remaining < 40000 && Object.keys(s.miners).length >= 10,
  `phase=${s.phase} named=${s.namedDiamonds} clog=${s.clog} gifts=${s.smallGifts + s.medGifts + s.largeGifts} remaining=${s.remaining} miners=${Object.keys(s.miners).length} vein=${s.vein}`);
await page.screenshot({ path: path.join(OUT, '015-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '015-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });

// ---- 8) VEIN cycle turns RICH -> HARD ROCK (x2 -> x0.5) ----
s = await until(x => x.vein === 'hard', 'vein hard rock', 40000);
check('vein cycle advances RICH -> HARD ROCK, multiplier drops to x0.5',
  s.vein === 'hard' && s.veinMult === 0.5, `vein=${s.vein}x${s.veinMult} secsLeft=${s.veinSecsLeft}`);
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-015: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
