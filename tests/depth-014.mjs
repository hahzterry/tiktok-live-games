// Depth proof for 014-airport-rush: node tests/depth-014.mjs
// Drives sim events (?sim=1&fuel=100 + TikLive.emit) at 1080x1920, asserts the
// depth systems trigger (SECURITY flag at 50% fuel + CLEAR x3, miles for
// fly/winning-vote/clear/brace/bumped, BUMPED comeback priority, TURBULENCE
// BRACE smooth +fuel vs unbraced ROUGH -fuel, passport STAMPS, UPGRADE spend),
// command comments create no traveller, 0 pageerrors,
// screenshots tests/screenshots/depth/014-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/014-airport-rush/?sim=1&fuel=100`;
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
check('idle defaults: no security/turbulence/miles/stamps, fuel 0/100, boarding',
  s.security === null && s.turbulence === null && s.topMiles === null &&
  s.stampCities.length === 0 && s.bumpedTotal === 0 && s.upgrades === 0 &&
  s.fuel === 0 && s.fuelNeeded === 100 && s.phase === 'boarding',
  `fuel=${s.fuel}/${s.fuelNeeded} phase=${s.phase}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), top: r('#ap-top'), scene: r('#ap-scene') };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip inside HUD header, canvas scene below it',
  rects.strip.bottom <= rects.top.bottom + 2 && rects.strip.top > rects.top.top &&
  rects.scene.top >= rects.top.bottom - 2,
  JSON.stringify(rects));
await page.screenshot({ path: path.join(OUT, '014-idle.png') });

// ---- 2) queue + votes; commands with nothing active create no traveller ----
await comment('Ava', 'Tokyo!');
await comment('Ben', 'Paris please');
await comment('Cleo', 'Tokyo');
await comment('Dan', 'Bali!');
await comment('Finn', 'Paris');
await comment('Gina', 'Bali');
await page.waitForTimeout(200);
s = await state();
check('6 travellers queued, Tokyo leading 2 votes',
  s.queue + s.boarded === 6 && s.leader === 'Tokyo' && s.leaderVotes === 2,
  `queue=${s.queueNames} boarded=${s.boardedNames} leader=${s.leader}x${s.leaderVotes}`);
await comment('Eve', 'CLEAR');
await comment('Eve', 'BRACE');
await comment('Eve', 'UPGRADE');
await page.waitForTimeout(200);
s = await state();
check('CLEAR/BRACE/UPGRADE with nothing active: no traveller, no miles, no upgrade',
  s.queue + s.boarded === 6 && !s.queueNames.includes('Eve') && s.upgrades === 0 &&
  s.securityCleared === 0 && s.braceWins === 0,
  `queue=${s.queueNames} upgrades=${s.upgrades}`);

// ---- 3) SECURITY FLAG at 50% fuel + CLEAR x3 ----
await emit([{ type: 'like', name: 'Ava', count: 25 }]); // 25 likes x2 = 50 fuel = 50%
s = await until(x => x.security !== null, 'security flag');
const flagged = s.security.name;
check('security flags queue front at 50% fuel, need 3 clears',
  s.fuel >= 50 && s.security.need === 3 && s.security.clears === 0 &&
  s.queueNames[0] === flagged,
  `flagged=${flagged} queue=${s.queueNames} fuel=${s.fuel} secs=${s.security.secsLeft}`);
const stripDom = await page.evaluate(() => ({
  miles: document.getElementById('d-miles').textContent,
  security: document.getElementById('d-security').textContent,
  turb: document.getElementById('d-turb').textContent,
  bumped: document.getElementById('d-bumped').textContent,
  stamps: document.getElementById('d-stamps').textContent,
  cmds: document.querySelector('.d-cmds').textContent,
  cta: document.getElementById('ap-cta').textContent,
}));
check('depth strip DOM shows flag/CLEAR CTA/commands',
  /FLAGGED/.test(stripDom.security) && /CLEAR/.test(stripDom.cta) &&
  /CLEAR/.test(stripDom.cmds) && /BRACE/.test(stripDom.cmds) && /UPGRADE/.test(stripDom.cmds) &&
  /Miles/.test(stripDom.miles) && /Stamps/.test(stripDom.stamps),
  JSON.stringify(stripDom));
await page.waitForTimeout(400);
await page.screenshot({ path: path.join(OUT, '014-security.png') });
await comment(flagged, 'CLEAR'); // flagged can't clear themselves
const clearers = ['Ava', 'Ben', 'Cleo', 'Dan', 'Eve'].filter(n => n !== flagged).slice(0, 3);
await comment(clearers[0], 'CLEAR');
await comment(clearers[0], 'CLEAR'); // duplicate doesn't count
await page.waitForTimeout(250);
s = await state();
check('self-clear + duplicate ignored: exactly 1 clear counted',
  s.security && s.security.clears === 1, `clears=${s.security && s.security.clears}`);
await comment(clearers[1], 'CLEAR');
await comment(clearers[2], 'CLEAR');
await page.waitForTimeout(300);
s = await state();
check('3 distinct CLEARs free the flagged traveller, clearers +40mi each',
  s.security === null && s.securityCleared === 1 &&
  clearers.every(n => s.miles[n] === 40),
  `cleared=${s.securityCleared} miles=${JSON.stringify(s.miles)}`);

// ---- 4) fill tank -> takeoff: miles, bumped comeback ----
await comment('Hank', 'Tokyo'); // late joiners: still in queue at take-off = bumped
await comment('Ivy', 'Paris');
await emit([{ type: 'like', name: 'Ben', count: 25 }]); // fuel -> 100
s = await until(x => x.phase === 'flying', 'takeoff');
const pax = s.boardedNames.slice(), bumped = s.lastBumped.slice();
check('takeoff for Tokyo; boarded bank +100mi, winning voters +50mi',
  s.lastDestination === 'Tokyo' && pax.length >= 1 &&
  pax.every(n => (s.milesEarned[n] || 0) >= 100) &&
  (s.milesEarned.Ava || 0) >= 50 && (s.milesEarned.Cleo || 0) >= 90,
  `pax=${pax} bumped=${bumped} earned=${JSON.stringify(s.milesEarned)}`);
check('bumped comeback: left-behind queue +75mi, counted, waiting with priority',
  bumped.length >= 1 && s.bumpedTotal === bumped.length && s.bumpedWaiting === bumped.length &&
  bumped.every(n => (s.milesEarned[n] || 0) >= 75),
  `bumpedTotal=${s.bumpedTotal} waiting=${s.bumpedWaiting} bumped=${bumped}`);

// ---- 5) TURBULENCE + BRACE ----
s = await until(x => x.turbulence !== null, 'turbulence', 8000);
const need = s.turbulence.need;
check('turbulence hits mid-flight, BRACE goal scales with cabin',
  need === Math.min(8, Math.max(2, Math.ceil(pax.length / 2))) && s.turbulence.braces === 0,
  `need=${need} pax=${pax.length} secsLeft=${s.turbulence.secsLeft}`);
const nextFuelBefore = s.nextFuel;
await page.screenshot({ path: path.join(OUT, '014-turbulence.png') });
// one batched emit: headless round-trips are slow vs the 7.5s brace window;
// Bracer1 twice in the batch proves duplicates are ignored
const braceBatch = [{ type: 'comment', name: 'Bracer1', text: 'BRACE' },
  { type: 'comment', name: 'Bracer1', text: 'BRACE' }];
for (let i = 2; i <= need; i++) braceBatch.push({ type: 'comment', name: 'Bracer' + i, text: 'BRACE' });
await emit(braceBatch);
await page.waitForTimeout(250);
s = await state();
check('BRACE goal met: smooth win, +15 next-flight fuel, bracers +25mi',
  s.turbulence === null && s.braceWins === 1 && s.nextFuel >= nextFuelBefore + 15 &&
  s.miles.Bracer1 === 25,
  `wins=${s.braceWins} nextFuel ${nextFuelBefore}->${s.nextFuel} bracer1=${s.miles.Bracer1}`);

// ---- 6) landing: passport stamps + postcard ----
s = await until(x => x.phase === 'landed', 'landing', 15000);
check('landing stamps Tokyo for every passenger, stamp book = 1 city',
  s.stampCities.length === 1 && s.stampCities[0] === 'Tokyo' &&
  pax.every(n => s.stamps[n] === 1) && s.topStamps && s.topStamps.count === 1,
  `cities=${s.stampCities} stamps=${JSON.stringify(s.stamps)}`);
await page.waitForTimeout(600);
await page.screenshot({ path: path.join(OUT, '014-postcard.png') });

// ---- 7) next flight: UPGRADE spends miles on first class ----
s = await until(x => x.phase === 'boarding' && x.flight === 2, 'flight 2 boarding', 45000);
await comment('Cleo', 'Tokyo again!'); // landed passengers rejoin by commenting
await page.waitForTimeout(250);
s = await state();
const candidate = s.queueNames.concat(s.boardedNames)
  .find(n => (s.miles[n] || 0) >= 150);
check('flight 2 boarding, someone can afford UPGRADE (>=150mi), banked fuel carried',
  !!candidate && s.fuel >= 15,
  `candidate=${candidate} miles=${JSON.stringify(s.miles)} fuel=${s.fuel} queue=${s.queueNames}`);
const milesBefore = s.miles[candidate], fcBefore = s.firstClass;
await comment(candidate, 'UPGRADE');
await page.waitForTimeout(300);
s = await state();
check('UPGRADE: -150mi, first-class seat, counted',
  s.upgrades === 1 && s.miles[candidate] === milesBefore - 150 && s.firstClass === fcBefore + 1,
  `upgrades=${s.upgrades} ${candidate} ${milesBefore}->${s.miles[candidate]} fc=${s.firstClass}`);

// ---- 8) ROUGH landing: turbulence unbraced costs next-flight fuel ----
await page.evaluate(() => window.__tiklive.reset());
await page.waitForTimeout(300);
await comment('Solo', 'Tokyo');
await emit([{ type: 'like', name: 'Solo', count: 50 }]); // fuel 100
s = await until(x => x.phase === 'flying', 'rough-flight takeoff', 15000);
await emit([{ type: 'like', name: 'Solo', count: 10 }]); // +20 next-flight fuel mid-flight
s = await until(x => x.turbulence !== null, 'rough turbulence', 8000);
check('rough setup: turbulence active, 20 fuel banked for next flight',
  s.nextFuel === 20, `nextFuel=${s.nextFuel} need=${s.turbulence.need}`);
s = await until(x => x.phase === 'landed', 'rough landing', 15000);
check('unbraced turbulence = rough landing, -10 next-flight fuel',
  s.roughLandings === 1 && s.braceWins === 0 && s.nextFuel === 10 && s.turbulence === null,
  `rough=${s.roughLandings} nextFuel=${s.nextFuel}`);

// ---- 9) flood ----
await page.evaluate(() => window.__tiklive.reset());
await page.waitForTimeout(300);
const flood = [];
const texts = ['Tokyo!', 'Paris', 'CLEAR', 'BRACE', 'Bali', 'UPGRADE', 'hello!', 'Dubai', 'Seoul', 'nice flight'];
for (let i = 0; i < 20; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: texts[i % texts.length] });
await emit(flood);
await emit([
  { type: 'gift', name: 'Fan0', coins: 10 },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'gift', name: 'Fan5', coins: 999 },
  { type: 'like', name: 'Fan0', count: 20 },
  { type: 'share', name: 'Fan0' },
  { type: 'follow', name: 'Fan2' },
]);
await page.waitForTimeout(3000);
s = await state();
check('flood survived, caps hold, phase sane, commands made no duplicate travellers',
  ['boarding', 'flying', 'landed'].includes(s.phase) && s.queue <= 40 &&
  s.totalGifts === 3 && s.queue + s.boarded <= 20,
  `phase=${s.phase} queue=${s.queue} boarded=${s.boarded} gifts=${s.totalGifts} fuel=${s.fuel} leader=${s.leader}`);
await page.screenshot({ path: path.join(OUT, '014-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '014-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-014: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
