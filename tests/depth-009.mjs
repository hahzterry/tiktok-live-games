// Depth proof for 009-wild-grass-trimmer: node tests/depth-009.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (AIM zone steering +25% hand cutting, RAIN/SUN weather tug
// with net regrowth + heatwave regrow halving, golden patch DIG x5 burst,
// crew ranks scaling the follow burst, share-seed Bloom shield blocking
// regrow), normal flag comments unchanged, 0 pageerrors, screenshots
// tests/screenshots/depth/009-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/009-wild-grass-trimmer/?sim=1`;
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

// ---- 1) idle defaults + strip placement ----
let s = await state();
check('idle defaults: no aim/weather/patch/seeds/crew, 1M meadow',
  s.aimZone === null && s.weather === 'clear' && s.patchActive === false &&
  s.seeds === 0 && s.blooms === 0 && s.crewTop.length === 0 &&
  s.startTotal === 1000000 && s.phase === 'cutting',
  `grass=${s.grassLeft} rate=${s.cutRate}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), cta: r('#gt-cta'),
    cmds: document.querySelector('.d-cmds').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip above CTA, CTA clear of chat zone, commands discoverable',
  rects.strip.bottom <= rects.cta.top + 2 && rects.strip.height <= 175 && rects.cta.bottom <= 1420 &&
  /AIM LEFT/.test(rects.cmds) && /RAIN/.test(rects.cmds) &&
  /SUN/.test(rects.cmds) && /DIG/.test(rects.cmds), JSON.stringify(rects));
await page.screenshot({ path: path.join(OUT, '009-idle.png') });

// ---- 2) AIM zones steer + boost, normal comments unchanged ----
await comment('Ava', 'AIM LEFT');
await page.waitForTimeout(250);
s = await state();
check('AIM LEFT sets zone, flag still plants, hand rate 250->313 (+25%)',
  s.aimZone === 'left' && s.aimVotes.left === 1 && s.flags === 1 &&
  s.cutRate >= 305 && s.cutRate <= 320, `zone=${s.aimZone} rate=${s.cutRate} flags=${s.flags}`);
await comment('Bob', 'AIM RIGHT');
await comment('Cid', 'AIM RIGHT');
await page.waitForTimeout(250);
s = await state();
check('AIM majority swings zone RIGHT (1 left vs 2 right)',
  s.aimZone === 'right' && s.aimVotes.right === 2 && s.aims === 3,
  `zone=${s.aimZone} votes=${JSON.stringify(s.aimVotes)}`);
await comment('Dee', 'hello meadow, lovely grass');
await page.waitForTimeout(250);
s = await state();
check('normal comment plants flag, aim untouched',
  s.flags === 4 && s.aimZone === 'right' && s.aims === 3, `flags=${s.flags}`);

// ---- 3) weather tug: RAIN net-regrows, SUN clears, SUN again = heatwave ----
await emit([{ type: 'follow', name: 'Omar' }]); // headroom under the cap
await page.waitForTimeout(250);
s = await state();
check('follow burst base 2000 at Sprout rank', s.lastFollowBurst === 2000,
  `burst=${s.lastFollowBurst} grass=${s.grassLeft}`);
for (const n of ['Rin', 'Rue']) await comment(n, 'RAIN');
await page.waitForTimeout(200);
s = await state();
check('2 RAIN votes do not flip weather yet', s.weather === 'clear' && s.rainVotes === 2,
  `weather=${s.weather} rainVotes=${s.rainVotes}`);
await comment('Rin', 'RAIN'); // repeat voter
await page.waitForTimeout(200);
s = await state();
check('repeat RAIN voter does not double-count', s.rainVotes === 2 && s.weather === 'clear',
  `rainVotes=${s.rainVotes}`);
await comment('Rex', 'RAIN');
await page.waitForTimeout(300);
s = await state();
check('3rd distinct RAIN flips to rain', s.weather === 'rain' && s.weatherFlips === 1,
  `weather=${s.weather}`);
const grassRain0 = s.grassLeft;
await page.waitForTimeout(1600);
s = await state();
check('rain regrows faster than trimmer cuts (counter rises)',
  s.grassLeft > grassRain0 + 40, `grass ${grassRain0} -> ${s.grassLeft}`);
for (const n of ['Sue', 'Sam', 'Sid']) await comment(n, 'SUN');
await page.waitForTimeout(300);
s = await state();
check('3 SUN votes clear the rain', s.weather === 'clear' && s.weatherFlips === 2,
  `weather=${s.weather}`);
for (const n of ['Sky', 'Sol', 'Sana']) await comment(n, 'SUN');
await page.waitForTimeout(300);
s = await state();
check('3 SUN in clear weather = HEATWAVE, cut rate boosted',
  s.weather === 'heat' && s.cutRate >= 400, `weather=${s.weather} rate=${s.cutRate}`);
await emit([{ type: 'gift', name: 'Noah', coins: 10, text: 'regrow please' }]);
s = await until(x => x.lastRegrow > 0, 'heatwave regrow');
check('heatwave halves regrow gift (1000 -> 500)', s.lastRegrow === 500,
  `lastRegrow=${s.lastRegrow}`);

// ---- 4) golden patch DIG ----
await emit([{ type: 'gift', name: 'Ethan', coins: 999, text: 'tractor!' }]);
s = await until(x => x.patchActive, 'golden patch spawn');
check('golden patch spawns on cut milestone', s.patchActive === true && s.patchDigs === 0,
  `totalCut=${s.totalCut}`);
await page.waitForTimeout(1100);
await page.screenshot({ path: path.join(OUT, '009-feature.png') });
for (const n of ['Gia', 'Gil', 'Gus', 'Gwen']) await comment(n, 'DIG');
await page.waitForTimeout(250);
s = await state();
check('4 distinct DIGs, patch still buried', s.patchDigs === 4 && s.patchesFound === 0,
  `digs=${s.patchDigs}`);
await comment('Gia', 'DIG');
await page.waitForTimeout(200);
s = await state();
check('repeat digger does not double-count', s.patchDigs === 4, `digs=${s.patchDigs}`);
await comment('Gail', 'DIG');
await page.waitForTimeout(300);
s = await state();
check('5th DIG unearths patch, 5000 burst', s.patchesFound === 1 && s.lastDigBurst === 5000,
  `found=${s.patchesFound} burst=${s.lastDigBurst}`);

// ---- 5) crew ranks scale follow burst ----
await emit([{ type: 'gift', name: 'Zoe', coins: 199, text: 'mower!' }]);
s = await until(x => x.crewTop.some(c => c.name === 'Zoe' && c.points >= 20), 'Zoe crew points');
const zoe = s.crewTop.find(c => c.name === 'Zoe');
check('mower gift earns crew rank Trimmer (tier 1)', zoe.rankTier === 1 && zoe.rank === 'Trimmer',
  JSON.stringify(zoe));
await emit([{ type: 'follow', name: 'Zoe' }]);
await page.waitForTimeout(250);
s = await state();
check('ranked follow burst 2000+500=2500', s.lastFollowBurst === 2500,
  `burst=${s.lastFollowBurst}`);
const stripDom = await page.evaluate(() => ({
  aim: document.getElementById('d-aim').textContent,
  weather: document.getElementById('d-weather').textContent,
  gold: document.getElementById('d-gold').textContent,
  bloom: document.getElementById('d-bloom').textContent,
  crew: document.getElementById('d-crew').textContent,
}));
check('depth strip DOM shows aim/weather/gold/bloom/crew',
  /AIM|GOLD|Seeds|BLOOM/.test(stripDom.aim + stripDom.gold + stripDom.bloom) &&
  /HEATWAVE|RAIN|SUN/.test(stripDom.weather) && /pts/.test(stripDom.crew),
  JSON.stringify(stripDom));

// ---- 6) share seeds -> Bloom shield blocks regrow ----
for (let i = 1; i <= 7; i++) await emit([{ type: 'share', name: 'Sharer' + i }]);
await page.waitForTimeout(250);
s = await state();
check('7 shares bank 7 seeds, no bloom yet', s.seeds === 7 && s.blooms === 0,
  `seeds=${s.seeds}`);
await emit([{ type: 'share', name: 'Sharer8' }]);
await page.waitForTimeout(300);
s = await state();
check('8th share blooms: shield up, seeds reset',
  s.blooms === 1 && s.seeds === 0 && s.bloomImmune === true, `blooms=${s.blooms}`);
const regrowBefore = s.lastRegrow;
await emit([{ type: 'gift', name: 'Wanda', coins: 10, text: 'regrow!' }]);
await page.waitForTimeout(700);
s = await state();
check('Bloom shield fizzles regrow gift', s.regrowBlocked >= 1 && s.lastRegrow === regrowBefore,
  `blocked=${s.regrowBlocked} lastRegrow=${s.lastRegrow}`);

// ---- 7) flood ----
await page.evaluate(() => window.__tiklive.reset());
await page.waitForTimeout(300);
const flood = [];
const texts = ['AIM LEFT', 'RAIN', 'my patch!', 'AIM RIGHT', 'SUN', 'DIG', 'AIM CENTER', 'hello', 'rain', 'dig!'];
for (let i = 0; i < 20; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: texts[i % texts.length] });
await emit(flood);
await emit([
  { type: 'gift', name: 'Fan0', coins: 10, text: 'regrow' },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'gift', name: 'Fan5', coins: 999 },
  { type: 'gift', name: 'Fan8', coins: 350 },
  { type: 'like', name: 'Fan0', count: 250 },
  { type: 'share', name: 'Fan0' },
  { type: 'share', name: 'Fan1' },
  { type: 'follow', name: 'Fan2' },
]);
await page.waitForTimeout(2500);
s = await state();
check('flood survived, caps hold, phase sane',
  s.phase === 'cutting' && s.flags <= 40 && s.machines.length <= 3 &&
  s.grassLeft <= s.startTotal && s.seeds < 8 && s.patchDigs <= 5 &&
  ['clear', 'rain', 'heat'].includes(s.weather),
  `phase=${s.phase} flags=${s.flags} machines=${s.machines} weather=${s.weather} aim=${s.aimZone} grass=${s.grassLeft}`);
await page.screenshot({ path: path.join(OUT, '009-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '009-phone.png') });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-009: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
