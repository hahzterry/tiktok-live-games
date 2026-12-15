// Depth proof for 030-pixel-war-europe: node tests/depth-030.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (AURORA charge 60+ discharges / 100 grid-surges,
// LANTERN/BEACON vote, ECLIPSE chaos vs TORCH x3, RELIGHT x3 comeback,
// COMET per 5 gifts, Night Watch XP ranks), normal comments unchanged,
// 0 pageerrors,
// screenshots tests/screenshots/depth/030-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/030-pixel-war-europe/?sim=1`;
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
const sumLights = s => Object.values(s.lights).reduce((a, b) => a + b, 0);

// ---- 1) idle defaults + one compact strip, scene not shrunk (was 1100px) ----
let s = await state();
check('idle defaults: aurora 0, no votes/mode, no eclipse/relight/comet/crew, 22 lit',
  s.aurora === 0 && s.auroraFires === 0 && s.lanternVotes === 0 && s.beaconVotes === 0 && s.mode === null &&
  s.cometPending === 0 && s.relight === null && s.topCrew === null && s.outCount === 0 && s.eclipses === 0,
  `aurora=${s.aurora} mode=${s.mode} out=${s.outCount}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), hero: r('.p2-hero'), scene: r('#pw-canvas-wrap'), header: r('#pw-header') };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below hero, above scene, scene >=1100px (not shrunk)',
  rects.strip.height <= 54 && rects.strip.top >= rects.hero.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1100,
  JSON.stringify(rects));
await page.screenshot({ path: path.join(OUT, '030-idle.png') });
await reset(); // screenshot is slow; start section 2 on a fresh night

// ---- 2) normal country comment unchanged; inactive commands are no-ops ----
await page.waitForTimeout(1000); // lights drain below cap so +8 shows
await comment('Ava', 'France');
await page.waitForTimeout(500);
s = await state();
check('country comment: joined France, +light vs Spain, +1 XP, +3 aurora',
  s.teams === 1 && s.lights.france > s.lights.spain + 3 && s.crew.Ava.xp === 1 && s.aurora === 3,
  `fr=${s.lights.france} es=${s.lights.spain} xp=${s.crew.Ava && s.crew.Ava.xp} aurora=${s.aurora}`);
await emit([ // batched: evaluate overhead is seconds under CPU throttle
  { type: 'comment', name: 'Ben', text: 'AURORA' },   // charge under 60
  { type: 'comment', name: 'Cleo', text: 'TORCH' },   // no eclipse
  { type: 'comment', name: 'Dan', text: 'RELIGHT' },  // no relight open
  { type: 'comment', name: 'Eve', text: 'COMET' },    // no comet pending
]);
await page.waitForTimeout(300);
s = await state();
check('AURORA/TORCH/RELIGHT/COMET with nothing active: no-op, no XP, aurora untouched',
  s.auroraFires === 0 && s.torchWins === 0 && s.relightSaves === 0 && s.cometClaimed === 0 &&
  s.aurora === 3 && !s.crew.Ben && !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve,
  `fires=${s.auroraFires} aurora=${s.aurora}`);
await comment('Finn', 'aurora please'); // exact-word only: no country, hint only
await page.waitForTimeout(300);
s = await state();
check('"aurora please" is not a command: no team/XP/charge',
  s.aurora === 3 && !s.crew.Finn && s.teams === 1, `aurora=${s.aurora} teams=${s.teams}`);

// ---- 3) LANTERN/BEACON vote (switchable, tie = neutral) ----
await reset();
await comment('Ava', 'LANTERN');
await comment('Ben', 'beacon'); // case-insensitive
await page.waitForTimeout(300);
s = await state();
check('LANTERN/BEACON tied 1-1: mode neutral, voters +2 XP',
  s.mode === null && s.lanternVotes === 1 && s.beaconVotes === 1 && s.crew.Ava.xp === 2,
  `mode=${s.mode} votes=${s.lanternVotes}-${s.beaconVotes}`);
await comment('Cleo', 'LANTERN');
await page.waitForTimeout(250);
const spainBefore = (await state()).lights.spain;
await page.waitForTimeout(1000);
s = await state();
check('LANTERN leading 2-1: mode=lantern, drain slowed (~5/s not 8.3)',
  s.mode === 'lantern' && s.lanternVotes === 2 &&
  spainBefore - s.lights.spain >= 2 && spainBefore - s.lights.spain <= 7,
  `mode=${s.mode} drain=${spainBefore - s.lights.spain}`);
await comment('Cleo', 'BEACON'); // switch sides
await page.waitForTimeout(300);
s = await state();
check('switching flips it 1-2: mode=beacon, no double XP',
  s.mode === 'beacon' && s.lanternVotes === 1 && s.beaconVotes === 2 && s.crew.Cleo.xp === 2,
  `mode=${s.mode} votes=${s.lanternVotes}-${s.beaconVotes}`);
await comment('Cleo', 'BEACON'); // duplicate vote
await page.waitForTimeout(900); // drain below cap for the beacon feed test
await comment('Dave', 'France'); // +8 x1.5 beacon = +12
await page.waitForTimeout(500);
s = await state();
check('duplicate vote no-op; BEACON feed burns +50% (France well ahead of Spain)',
  s.beaconVotes === 2 && s.lights.france > s.lights.spain + 7 && s.aurora === 3,
  `fr=${s.lights.france} es=${s.lights.spain} aurora=${s.aurora}`);

// ---- 4) aurora charge -> discharge; overfill surges; comet at 5th gift ----
await reset();
await comment('Ava', 'France'); // +3 aurora, +1 XP, team for gifts
await page.waitForTimeout(400);
s = await gift('Ava', 10);   // small: +6 aurora, +5 XP
s = await gift('Ava', 199);  // medium: +10 aurora, +10 XP
s = await gift('Ava', 999);  // large: +18 aurora, +20 XP, neighbours lit
check('gifts charge aurora 3+6+10+18=37, Ava XP 36, 3 gifts',
  s.aurora === 37 && s.crew.Ava.xp === 36 && s.totalGifts === 3,
  `aurora=${s.aurora} xp=${s.crew.Ava.xp} gifts=${s.totalGifts}`);
await emit([{ type: 'follow', name: 'Ava' }]); // +8 aurora, +5 XP
await emit([{ type: 'share', name: 'Luna' }]); // +5 aurora, +3 XP
await emit([{ type: 'like', name: 'Maya', count: 500 }]); // +25 aurora (capped)
await page.waitForTimeout(700);
s = await state();
check('follow+share+likes charge aurora to 75 (sweet spot)',
  s.aurora === 75 && s.crew.Ava.xp === 41 && s.crew.Luna.xp === 3,
  `aurora=${s.aurora} ava=${s.crew.Ava.xp}`);
const stripDom = await page.evaluate(() => ({
  aurora: document.getElementById('d-aurora').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
  cta: document.getElementById('pw-cta').textContent,
}));
check('strip DOM shows AURORA READY/vote/comet progress/rank, CTA teaches commands',
  /AURORA 75!/.test(stripDom.aurora) && /LANTERN 0/.test(stripDom.vote) &&
  /comet 3\/5/.test(stripDom.context) && /XP/.test(stripDom.rank) &&
  /AURORA/.test(stripDom.cta) && /RELIGHT/.test(stripDom.cta), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '030-feature.png') });
await reset(); // screenshot ate most of the 15s night; recharge fast on a fresh one
await emit([
  { type: 'comment', name: 'Ava', text: 'France' },
  { type: 'gift', name: 'Ava', coins: 999 },
  { type: 'gift', name: 'Ava', coins: 999 },
  { type: 'gift', name: 'Ava', coins: 999 },
  { type: 'like', name: 'Maya', count: 500 },
]); // aurora 3+18+18+18+25 = 82, gifts 3 (comet math below unchanged)
await page.waitForTimeout(400);
s = await state();
const tlgBeforeFire = s.totalLightGiven;
await comment('Uma', 'AURORA');
await page.waitForTimeout(250);
s = await state();
check('AURORA discharge (82 after recharge): +12 over every lit country, charge spent, Uma Lantern Bearer (10 XP)',
  s.auroraFires === 1 && s.aurora === 0 && s.totalLightGiven >= tlgBeforeFire + 200 &&
  s.crew.Uma.xp === 10 && s.crew.Uma.rank === 1,
  `fires=${s.auroraFires} lightGiven ${tlgBeforeFire}->${s.totalLightGiven} uma=${JSON.stringify(s.crew.Uma)}`);
// overcharge: likes 25+25, large gift 18 (4th), large gift 18 (5th drops comet), likes 25 -> surge
await emit([{ type: 'like', name: 'Maya', count: 500 }]); await page.waitForTimeout(300);
await emit([{ type: 'like', name: 'Maya', count: 500 }]); await page.waitForTimeout(300);
s = await gift('Ava', 999);
s = await gift('Ava', 999); // 5th gift: COMET drops, aurora 86
check('5th gift drops a COMET, aurora 86',
  s.cometPending === 1 && s.aurora === 86 && s.totalGifts === 5,
  `comet=${s.cometPending} aurora=${s.aurora} gifts=${s.totalGifts}`);
await emit([{ type: 'like', name: 'Maya', count: 500 }]); // +25 -> 111: GRID SURGE
await page.waitForTimeout(300);
s = await state();
check('aurora hitting 100 unspent: GRID SURGE, charge 0, comet still waiting',
  s.surges === 1 && s.aurora === 0 && s.cometPending === 1,
  `surges=${s.surges} aurora=${s.aurora}`);
await comment('Uma', 'COMET'); // no team: dimmest +18, aurora +20
await page.waitForTimeout(300);
s = await state();
check('COMET claims: aurora +20, Uma Lighthouse Keeper (25 XP)',
  s.cometClaimed === 1 && s.cometPending === 0 && s.aurora === 20 &&
  s.crew.Uma.xp === 25 && s.crew.Uma.rank === 2,
  `claimed=${s.cometClaimed} aurora=${s.aurora} uma=${JSON.stringify(s.crew.Uma)}`);
await comment('Vic', 'COMET'); // nothing left
await page.waitForTimeout(250);
s = await state();
check('second COMET is a no-op', s.cometClaimed === 1 && !s.crew.Vic, `claimed=${s.cometClaimed}`);

// ---- 5) ECLIPSE chaos vs TORCH x3 ----
await reset();
await page.waitForTimeout(600);
const minBeforeEclipse = (await state()).minLight;
await comment('Chaos1', 'ECLIPSE');
await page.waitForTimeout(300);
s = await state();
check('ECLIPSE: -12 light everywhere, drain x2, chaos tally up',
  s.eclipseActive === true && s.eclipses === 1 && s.minLight <= minBeforeEclipse - 9 &&
  s.topChaos && s.topChaos.name === 'Chaos1',
  `eclipse=${s.eclipseActive} min ${minBeforeEclipse}->${s.minLight}`);
await comment('Chaos2', 'ECLIPSE'); // active / 20s cooldown
await page.waitForTimeout(200);
s = await state();
check('second ECLIPSE inside cooldown is a no-op', s.eclipses === 1, `eclipses=${s.eclipses}`);
await emit([
  { type: 'comment', name: 'L1', text: 'TORCH' },
  { type: 'comment', name: 'L2', text: 'TORCH' },
  { type: 'comment', name: 'L2', text: 'TORCH' }, // duplicate viewer
]);
await page.waitForTimeout(250);
s = await state();
check('TORCH x2 distinct (duplicate ignored): eclipse still raging at 2/3',
  s.torch === 2 && s.torchWins === 0 && s.eclipseActive === true,
  `torch=${s.torch} eclipse=${s.eclipseActive}`);
const tlgBeforeTorch = s.totalLightGiven;
await comment('L3', 'TORCH');
await page.waitForTimeout(300);
s = await state();
check('3rd TORCH clears the eclipse, +6 everywhere, torch crew +5 XP',
  s.torchWins === 1 && s.torch === 0 && s.eclipseActive === false &&
  s.totalLightGiven >= tlgBeforeTorch + 60 && s.crew.L1.xp === 5,
  `wins=${s.torchWins} lightGiven ${tlgBeforeTorch}->${s.totalLightGiven}`);

// ---- 6) RELIGHT x3 comeback when a country dims/darkens ----
await reset();
await comment('Chaos1', 'ECLIPSE'); // -12 + drain x2 pushes dimmest to <=30 fast
let opened = false;
for (let i = 0; i < 35 && !opened; i++) {
  await page.waitForTimeout(200);
  s = await state();
  opened = s.relight !== null;
}
check('dimmest country <=30 (or dark): RELIGHT window open at 0/3',
  opened && s.relight === 0 && s.relightSaves === 0,
  `relight=${s.relight} min=${s.minLight} out=${s.outCount}`);
await page.screenshot({ path: path.join(OUT, '030-relight.png') });
await emit([
  { type: 'comment', name: 'W1', text: 'RELIGHT' },
  { type: 'comment', name: 'W2', text: 'RELIGHT' },
  { type: 'comment', name: 'W2', text: 'RELIGHT' }, // duplicate
]);
await page.waitForTimeout(250);
s = await state();
check('RELIGHT x2 distinct: still open at 2/3, no save yet',
  s.relight === 2 && s.relightSaves === 0, `relight=${s.relight}`);
await comment('W3', 'RELIGHT');
await page.waitForTimeout(350);
s = await state();
check('3rd RELIGHT saves it: revive/boost landed, window closed, crew +10 XP',
  s.relightSaves === 1 && s.relight === null && s.crew.W1.xp === 10,
  `saves=${s.relightSaves} out=${s.outCount} min=${s.minLight}`);

// ---- 7) flood ----
await reset();
const flood = [];
const texts = ['France', 'LANTERN', 'BEACON', 'AURORA', 'aurora please', 'ECLIPSE', 'TORCH', 'COMET', 'RELIGHT', 'España'];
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
  s.totalGifts === 3 && s.aurora <= 100 && s.cometPending <= 3 &&
  Object.keys(s.crew).length >= 10 && s.torch <= 3 && s.outCount <= 22,
  `gifts=${s.totalGifts} aurora=${s.aurora} out=${s.outCount} crew=${Object.keys(s.crew).length} mode=${s.mode} surges=${s.surges}`);
await page.screenshot({ path: path.join(OUT, '030-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '030-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-030: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
