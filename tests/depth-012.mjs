// Depth proof for 012-ocean-pump: node tests/depth-012.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (TIDE cycle multiplier, TREASURE reveal at 75% + DIG claim,
// pump PRESSURE build + VENT sweet-spot burst + OVERHEAT at 100, CREW ranks
// from XP, Kraken WEAK SPOT wrong-guess splash + 3 hits drive it off),
// normal buoy comments unchanged, 0 pageerrors,
// screenshots tests/screenshots/depth/012-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/012-ocean-pump/?sim=1`;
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
check('idle defaults: LOW TIDE x1.5, no treasure/pressure/crew/weak spot, 10M litres',
  s.tide === 'low' && s.tideMult === 1.5 && s.treasure === null && s.pressure === 0 &&
  s.vents === 0 && s.overheats === 0 && s.topCrew === null && s.weakSpot === null &&
  s.litres > 9900000 && s.phase === 'pumping',
  `tide=${s.tide}x${s.tideMult} litres=${s.litres} pumpRate=${s.pumpRate}`);
check('LOW TIDE pump rate = base 1500 x1.5', s.pumpRate === 2250, `pumpRate=${s.pumpRate}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), top: r('#op-top'), wrap: r('#op-wrap') };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip inside HUD header, canvas below it',
  rects.strip.bottom <= rects.top.bottom + 2 && rects.strip.top > rects.top.top &&
  rects.wrap.top >= rects.top.bottom - 2,
  JSON.stringify(rects));
await page.screenshot({ path: path.join(OUT, '012-idle.png') });

// ---- 2) normal buoy unchanged; DIG/VENT with nothing to claim ----
await comment('Ava', 'hello cove!');
await page.waitForTimeout(250);
s = await state();
check('normal comment drops buoy + 1 crew XP', s.buoys === 1 && s.crew.Ava.xp === 1,
  `buoys=${s.buoys} xp=${s.crew.Ava && s.crew.Ava.xp}`);
await comment('Ava', 'DIG');
await comment('Ben', 'VENT');
await page.waitForTimeout(250);
s = await state();
check('DIG with no chest / VENT at 0 pressure: no claim, no burst, no extra buoy',
  s.treasuresFound === 0 && s.vents === 0 && s.buoys === 1 && s.pressure === 0,
  `found=${s.treasuresFound} vents=${s.vents} buoys=${s.buoys}`);

// ---- 3) PRESSURE build -> VENT sweet spot; CREW ranks ----
for (let i = 1; i <= 5; i++) s = await gift('Gifter' + i, 999); // +18 pressure, +20 XP each
s = await until(x => x.pressure >= 75, 'pressure in vent sweet spot');
check('5 large gifts build pressure into VENT sweet spot (>=75, <100)',
  s.pressure >= 75 && s.pressure < 100 && s.overheats === 0, `pressure=${s.pressure}`);
check('large gifters promoted to Sailor (20 XP >= 10), rank-ups counted',
  s.crew.Gifter1.xp === 20 && s.crew.Gifter1.rank === 1 && s.rankUps >= 5 &&
  s.topCrew && s.topCrew.rank === 'Sailor',
  `Gifter1=${JSON.stringify(s.crew.Gifter1)} rankUps=${s.rankUps} top=${JSON.stringify(s.topCrew)}`);
const litresBeforeVent = s.litres;
await comment('Ava', 'VENT');
await page.waitForTimeout(300);
s = await state();
check('VENT in sweet spot bursts (pressure x2000 x1.5), pressure resets',
  s.vents === 1 && s.ventedLitres >= 225000 && s.pressure < 5 && s.litres < litresBeforeVent - 200000,
  `vents=${s.vents} vented=${s.ventedLitres} pressure=${s.pressure} litres ${litresBeforeVent}->${s.litres}`);

// ---- 4) OVERHEAT at 100 unvented ----
for (let i = 6; i <= 11 && s.overheats === 0; i++) s = await gift('Gifter' + i, 999);
s = await until(x => x.overheats === 1, 'overheat');
check('pressure hitting 100 unvented OVERHEATS, pressure resets, half-power window',
  s.overheats === 1 && s.overheated === true && s.pressure < 20,
  `overheats=${s.overheats} overheated=${s.overheated} pressure=${s.pressure}`);

// ---- 5) TREASURE reveal at 75% + DIG claim ----
let guard = 0;
while (!s.treasure && guard++ < 14) s = await gift('Diver' + guard, 999);
check('crossing 75% litres reveals treasure chest with DIG window',
  !!s.treasure && s.treasure.threshold === 0.75 && s.treasure.secsLeft > 30,
  `treasure=${JSON.stringify(s.treasure)} litres=${s.litres}`);
const stripDom = await page.evaluate(() => ({
  tide: document.getElementById('d-tide').textContent,
  treasure: document.getElementById('d-treasure').textContent,
  pressure: document.getElementById('d-pressure').textContent,
  crew: document.getElementById('d-crew').textContent,
  weak: document.getElementById('d-weak').textContent,
  cmds: document.querySelector('.d-cmds').textContent,
  cta: document.getElementById('op-cta').textContent,
}));
check('depth strip DOM shows tide/DIG/pressure/crew/weak/commands, CTA pushes DIG',
  /LOW|TURNING|HIGH/.test(stripDom.tide) && /DIG!/.test(stripDom.treasure) &&
  /💨|OVERHEATED/.test(stripDom.pressure) && /XP/.test(stripDom.crew) &&
  /weak spot|EYE|TENTACLE|BELLY/.test(stripDom.weak) && /DIG/.test(stripDom.cmds) && /VENT/.test(stripDom.cmds) &&
  /DIG/.test(stripDom.cta), JSON.stringify(stripDom));
await page.waitForTimeout(500);
await page.screenshot({ path: path.join(OUT, '012-feature.png') });
const litresBeforeDig = s.litres;
await comment('Digger', 'DIG');
await page.waitForTimeout(300);
s = await state();
check('first DIG claims chest: -150,000 L bonus, +15 XP, found counted',
  s.treasuresFound === 1 && s.litres < litresBeforeDig - 100000 && s.crew.Digger.xp >= 15,
  `found=${s.treasuresFound} litres ${litresBeforeDig}->${s.litres} diggerXp=${s.crew.Digger && s.crew.Digger.xp}`);
await comment('Late', 'DIG');
await page.waitForTimeout(250);
s = await state();
check('second DIG after claim finds nothing (unless next chest queued)',
  s.treasuresFound === 1, `found=${s.treasuresFound} treasure=${JSON.stringify(s.treasure)}`);

// ---- 6) Kraken WEAK SPOT: wrong guess splashes, 3 hits drive it off ----
await page.evaluate(() => window.__tiklive.reset());
await page.waitForTimeout(300);
await comment('Luna', 'kraken!');
await page.waitForTimeout(300);
s = await state();
check('summoned Kraken exposes a weak spot',
  !!s.kraken && ['EYE', 'TENTACLE', 'BELLY'].includes(s.weakSpot) && s.weakHits === 0,
  `kraken=${JSON.stringify(s.kraken)} weak=${s.weakSpot}`);
const wrong = ['EYE', 'TENTACLE', 'BELLY'].find(w => w !== s.weakSpot);
await comment('Missy', wrong);
await page.waitForTimeout(300);
s = await state();
check('wrong weak-spot guess splashes +25,000 L (miss counted, Kraken stays)',
  s.weakMisses === 1 && !!s.kraken && s.weakHits === 0,
  `misses=${s.weakMisses} litres=${s.litres}`);
for (let i = 1; i <= 3; i++) {
  s = await state();
  await comment('Hunter' + i, s.weakSpot);
  await page.waitForTimeout(300);
}
s = await state();
check('3 correct weak-spot hits drive Kraken off without a large gift',
  s.weakHits === 3 && s.weakWins === 1 && s.kraken === null && s.weakSpot === null,
  `hits=${s.weakHits} wins=${s.weakWins} kraken=${JSON.stringify(s.kraken)} litres=${s.litres}`);

// ---- 7) flood ----
await page.evaluate(() => window.__tiklive.reset());
await page.waitForTimeout(300);
const flood = [];
const texts = ['hello!', 'DIG', 'VENT', 'EYE', 'nice cove', 'pump pump', '🛟', 'BELLY', 'go go', 'TENTACLE'];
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
  s.phase === 'pumping' && s.buoys <= 12 && s.pressure <= 100 && s.totalGifts === 4 &&
  s.litres < s.startLitres && Object.keys(s.crew).length >= 10,
  `phase=${s.phase} buoys=${s.buoys} pressure=${s.pressure} gifts=${s.totalGifts} litres=${s.litres} crew=${Object.keys(s.crew).length} tide=${s.tide}`);
await page.screenshot({ path: path.join(OUT, '012-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '012-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });

// ---- 8) TIDE cycle turns LOW -> TURNING (x1.5 -> x1.0) ----
s = await until(x => x.tide === 'turning', 'tide turning', 40000);
check('tide cycle advances LOW -> TURNING, multiplier drops to x1.0',
  s.tide === 'turning' && s.tideMult === 1.0, `tide=${s.tide}x${s.tideMult} secsLeft=${s.tideSecsLeft}`);
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-012: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
