// Depth proof for 032-sunbreak-bay: node tests/depth-032.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (GOLDEN sun meter 60+ pays every free citizen / 100
// heatwaves, LAW/LOOT vote, SIREN sweep vs HIDEOUT x3, BREAKOUT x3 comeback
// freeing the jailed, VAULT KEY every 5 gifts, Bay Crew XP ranks), normal
// comments unchanged, 0 pageerrors, screenshots tests/screenshots/depth/032-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/032-sunbreak-bay/?sim=1`;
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
const reset = async () => { await page.evaluate(() => window.__tiklive.reset()); await page.waitForTimeout(250); };

// ---- 1) idle defaults + one compact strip, scene not shrunk (was 1352px) ----
let s = await state();
check('idle defaults: sun 0, no votes/mode, no siren/breakout/key/crew, 0 citizens',
  s.sun === 0 && s.goldenHours === 0 && s.lawVotes === 0 && s.lootVotes === 0 && s.mode === null &&
  s.keysPending === 0 && s.breakout === null && s.topCrew === null && s.citizens === 0 && s.sirens === 0,
  `sun=${s.sun} mode=${s.mode} citizens=${s.citizens}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#sb-header'), hero: r('.p2-hero'), scene: r('#sb-canvas-wrap'),
    cta: document.getElementById('sb-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above hero/scene, scene >=1352px (not shrunk)',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.hero.top >= rects.strip.bottom - 2 && rects.scene.top >= rects.hero.bottom - 2 &&
  rects.scene.height >= 1352,
  JSON.stringify(rects));
check('rotating prompt teaches GOLDEN/LAW/LOOT/HIDEOUT', /GOLDEN/.test(rects.cta) && /HIDEOUT/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '032-idle.png') });

// ---- 2) normal comment unchanged; depth words with nothing active are no-ops ----
await comment('Ava', 'hello bay!');
await page.waitForTimeout(400);
s = await state();
check('normal comment: citizen moved in, +1 XP, +3 sun, no cash/mode change',
  s.citizens === 1 && s.crew.Ava.xp === 1 && s.sun === 3 && s.cashByName.Ava === 0 && s.mode === null,
  `citizens=${s.citizens} xp=${s.crew.Ava && s.crew.Ava.xp} sun=${s.sun}`);
await comment('Ben', 'GOLDEN');   // sun under 60
await comment('Cleo', 'HIDEOUT'); // no siren
await comment('Dan', 'BREAKOUT'); // nobody jailed
await comment('Eve', 'KEY');      // no key pending
await page.waitForTimeout(400);
s = await state();
check('GOLDEN/HIDEOUT/BREAKOUT/KEY with nothing active: no-op, no XP, sun untouched',
  s.goldenHours === 0 && s.hideoutWins === 0 && s.breakoutSaves === 0 && s.keysClaimed === 0 &&
  s.sun === 3 && !s.crew.Ben && !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve,
  `golden=${s.goldenHours} sun=${s.sun}`);
await comment('Finn', 'golden please'); // exact-word only: normal comment
await page.waitForTimeout(400);
s = await state();
check('"golden please" is not a command: normal comment, sun 6',
  s.sun === 6 && s.crew.Finn.xp === 1, `sun=${s.sun}`);

// ---- 3) LAW/LOOT vote (switchable, tie = neutral) + LAW honest-pay bonus ----
await reset();
await comment('Ava', 'LAW');
await comment('Ben', 'loot'); // case-insensitive
await page.waitForTimeout(300);
s = await state();
check('LAW/LOOT tied 1-1: mode neutral, voters +2 XP',
  s.mode === null && s.lawVotes === 1 && s.lootVotes === 1 && s.crew.Ava.xp === 2,
  `mode=${s.mode} votes=${s.lawVotes}-${s.lootVotes}`);
await comment('Cleo', 'LAW');
await page.waitForTimeout(300);
s = await state();
check('LAW leading 2-1: mode=law', s.mode === 'law' && s.lawVotes === 2, `mode=${s.mode}`);
await comment('Cleo', 'LOOT'); // switch sides
await page.waitForTimeout(300);
s = await state();
check('switching flips it 1-2: mode=loot, no double XP',
  s.mode === 'loot' && s.lawVotes === 1 && s.lootVotes === 2 && s.crew.Cleo.xp === 2,
  `mode=${s.mode} votes=${s.lawVotes}-${s.lootVotes}`);
await comment('Cleo', 'LOOT'); // duplicate vote
await page.waitForTimeout(300);
s = await state();
check('duplicate vote is a no-op', s.lootVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.lawVotes}-${s.lootVotes}`);
await comment('Cleo', 'LAW'); // back to law for the pay test
await page.waitForTimeout(600); // engine per-viewer comment gate
await comment('Dave', 'work');
for (let i = 0; i < 60; i++) { // walk to store + 5s shift channel
  await page.waitForTimeout(500);
  s = await state();
  if (s.cashByName.Dave > 0) break;
}
check('LAW mode: work shift pays $30 ($20 + $10 honest bonus)',
  s.mode === 'law' && s.cashByName.Dave === 30, `mode=${s.mode} dave=$${s.cashByName.Dave}`);

// ---- 4) sun meter: charge to 69, GOLDEN pays everyone; 100 heatwaves; KEY at 5th gift ----
await reset();
s = await gift('Zoe', 199); // medium: crew, +8 XP, +12 sun
check('medium gift: +12 sun, Zoe +8 XP, no chaos yet',
  s.sun === 12 && s.crew.Zoe.xp === 8 && s.topChaos === null,
  `sun=${s.sun} zoe=${JSON.stringify(s.crew.Zoe)}`);
for (let i = 1; i <= 3; i++) s = await gift('Railer' + i, 10); // getaway car, +8 sun each
await emit([{ type: 'follow', name: 'Omar' }]); // badge +$25, +8 sun
await page.waitForTimeout(600);
await emit([{ type: 'like', name: 'Maya', count: 500 }]); // hype cap 50 -> $50 cash, +25 sun
await page.waitForTimeout(2400);
s = await state();
check('sun charged to 69 (crew 12 + cars 24 + follow 8 + likes 25), Maya $50 hype, Omar $25 badge',
  s.sun === 69 && s.totalGifts === 4 && s.cashByName.Maya === 50 && s.cashByName.Omar === 25 && s.crew.Omar.xp === 5,
  `sun=${s.sun} maya=$${s.cashByName.Maya} omar=$${s.cashByName.Omar} gifts=${s.totalGifts}`);
const stripDom = await page.evaluate(() => ({
  sun: document.getElementById('d-sun').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows GOLDEN READY/vote/key progress/rank',
  /GOLDEN 69!/.test(stripDom.sun) && /LAW 0/.test(stripDom.vote) &&
  /key 4\/5/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '032-feature.png') });
await comment('Uma', 'GOLDEN');
await page.waitForTimeout(400);
s = await state();
check('GOLDEN at 69: every free citizen +$15, sun spent, Uma promoted Boardwalk Regular (10 XP)',
  s.goldenHours === 1 && s.sun === 0 && s.cashByName.Uma === 15 && s.cashByName.Maya === 65 &&
  s.cashByName.Omar === 40 && s.cashByName.Zoe === 15 && s.crew.Uma.xp === 10 && s.crew.Uma.rank === 1,
  `golden=${s.goldenHours} maya=$${s.cashByName.Maya} uma=${JSON.stringify(s.crew.Uma)}`);
// overcharge: likes 25+25, large gift 18 (5th gift drops the key), likes 25, comments 3x3
await emit([{ type: 'like', name: 'Maya', count: 500 }]); await page.waitForTimeout(2400);
await emit([{ type: 'like', name: 'Maya', count: 500 }]); await page.waitForTimeout(2400);
s = await gift('Ethan', 999); // heist, +18 sun = 68, Ethan +20 XP, KEY at 5th gift
check('large gift: sun 68, Ethan 20 XP, heist on, VAULT KEY dropped at 5th gift',
  s.sun === 68 && s.crew.Ethan.xp === 20 && s.heistActive === true && s.keysPending === 1,
  `sun=${s.sun} keys=${s.keysPending} gifts=${s.totalGifts}`);
await emit([{ type: 'like', name: 'Maya', count: 500 }]); await page.waitForTimeout(2400); // sun 93
await comment('P1', 'pump it'); await comment('P2', 'pump it'); await comment('P3', 'pump it'); // +9 -> 102
await page.waitForTimeout(500);
s = await state();
check('sun hitting 100 unspent: HEATWAVE, sun 0, Maya -$10 sunburn +40 heat, key still waiting',
  s.heatwaves === 1 && s.sun === 0 && s.cashByName.Maya === 55 && s.heatByName.Maya >= 35 && s.keysPending === 1,
  `heatwaves=${s.heatwaves} maya=$${s.cashByName.Maya} heat=${s.heatByName.Maya}`);
await comment('Uma', 'KEY');
await page.waitForTimeout(400);
s = await state();
check('KEY claims vault key: Uma +$60, heat wiped, Bay Hustler (25 XP)',
  s.keysClaimed === 1 && s.keysPending === 0 && s.cashByName.Uma === 65 &&
  s.heatByName.Uma === 0 && s.crew.Uma.xp === 25 && s.crew.Uma.rank === 2,
  `claimed=${s.keysClaimed} uma=$${s.cashByName.Uma} heat=${s.heatByName.Uma}`);
await comment('Vic', 'KEY'); // nothing left
await page.waitForTimeout(300);
s = await state();
check('second KEY is a no-op', s.keysClaimed === 1 && !s.crew.Vic, `claimed=${s.keysClaimed}`);

// ---- 5) SIREN sweep jails the hot citizens; HIDEOUT x3; BREAKOUT x3 comeback ----
await comment('Chaos1', 'SIREN');
await page.waitForTimeout(400);
s = await state();
check('SIREN sweep: heat>=50 citizens jailed (Maya/Zoe), Uma (heat 15) free, BREAKOUT open, chaos tally up',
  s.sirenActive === true && s.sirens === 1 && s.jailed.includes('Maya') && s.jailed.includes('Zoe') &&
  !s.jailed.includes('Uma') && s.breakout === 0 && s.topChaos.name === 'Chaos1',
  `jailed=${JSON.stringify(s.jailed)} breakout=${s.breakout}`);
await page.screenshot({ path: path.join(OUT, '032-breakout.png') });
await comment('Chaos2', 'SIREN'); // active / 20s cooldown
await page.waitForTimeout(300);
s = await state();
check('second SIREN inside cooldown is a no-op', s.sirens === 1, `sirens=${s.sirens}`);
await comment('L1', 'HIDEOUT');
await comment('L2', 'HIDEOUT');
await comment('L2', 'HIDEOUT'); // duplicate viewer
await page.waitForTimeout(300);
s = await state();
check('HIDEOUT x2 distinct (duplicate ignored): sweep still on at 2/3',
  s.hideout === 2 && s.hideoutWins === 0 && s.sirenActive === true,
  `hideout=${s.hideout} active=${s.sirenActive}`);
await comment('L3', 'HIDEOUT');
await page.waitForTimeout(400);
s = await state();
check('3rd HIDEOUT shakes the sweep, heat -25 (Uma back to 0), hideout crew +5 XP',
  s.hideoutWins === 1 && s.hideout === 0 && s.sirenActive === false &&
  s.heatByName.Uma === 0 && s.crew.L1.xp === 5,
  `wins=${s.hideoutWins} umaHeat=${s.heatByName.Uma}`);
await comment('W1', 'BREAKOUT');
await comment('W2', 'BREAKOUT');
await comment('W2', 'BREAKOUT'); // duplicate
await page.waitForTimeout(300);
s = await state();
check('BREAKOUT x2 distinct: still open at 2/3, jailed still inside',
  s.breakout === 2 && s.breakoutSaves === 0 && s.jailed.length > 0, `breakout=${s.breakout}`);
await comment('W3', 'BREAKOUT');
await page.waitForTimeout(500);
s = await state();
check('3rd BREAKOUT springs everyone: jail empty, Maya +$20 restart ($75), breakout crew +10 XP',
  s.breakoutSaves === 1 && s.breakout === null && s.jailed.length === 0 &&
  s.cashByName.Maya === 75 && s.crew.W1.xp === 10 && s.crew.W1.rank === 1,
  `saves=${s.breakoutSaves} jailed=${s.jailed.length} maya=$${s.cashByName.Maya}`);

// ---- 6) flood ----
await reset();
const flood = [];
const texts = ['hello bay', 'LAW', 'LOOT', 'GOLDEN', 'golden please', 'SIREN', 'HIDEOUT', 'KEY', 'BREAKOUT', 'rob bank'];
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
check('flood survived, caps hold, depth state sane',
  s.totalGifts === 3 && s.sun < 100 && s.keysPending <= 3 &&
  Object.keys(s.crew).length >= 10 && s.hideout <= 3 && s.citizens >= 15,
  `gifts=${s.totalGifts} sun=${s.sun} crew=${Object.keys(s.crew).length} citizens=${s.citizens} mode=${s.mode} heatwaves=${s.heatwaves}`);
await page.screenshot({ path: path.join(OUT, '032-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '032-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-032: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
