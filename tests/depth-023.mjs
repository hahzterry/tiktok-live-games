// Depth proof for 023-paint-me: node tests/depth-023.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (SUNSET/NEON/PASTEL style vote for the next portrait,
// SPLASH palette charge 70+ = +15% progress + SPILL at 100, rare pigment
// MIX every 10 joins, rain cloud at 6 queued vs UMBRELLA x3, HERE patience
// comeback, Muse XP ranks), normal comments unchanged, 0 pageerrors,
// screenshots tests/screenshots/depth/023-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/023-paint-me/?sim=1`;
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
  await page.waitForTimeout(420); // queue gap 120ms + run
  return state();
}

// ---- 1) idle defaults + strip placement ----
let s = await state();
check('idle defaults: no votes/charge/pigment/rain/muse, pigment at 10 joins',
  s.queueLength === 0 && s.paintedCount === 0 && s.nextStyle === null &&
  s.styleVotes.sunset === 0 && s.splashCharge === 0 && s.joins === 0 &&
  s.pigmentPending === 0 && s.nextPigmentAt === 10 && s.rain === null &&
  s.hereBoosts === 0 && s.topMuse === null,
  `charge=${s.splashCharge} nextStyle=${s.nextStyle} nextPigment=${s.nextPigmentAt}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#pm-header'), hero: r('.p2-hero') };
});
console.log('RECTS', JSON.stringify(rects));
check('one compact strip (<=54px) inside fixed 240px header, hero below it',
  rects.strip.height <= 54 && rects.strip.bottom <= rects.header.bottom &&
  rects.header.height === 240 && rects.hero.top >= rects.header.bottom,
  JSON.stringify(rects));
await page.screenshot({ path: path.join(OUT, '023-idle.png') });

// ---- 2) normal comment unchanged; commands with nothing active are no-ops ----
await comment('Ava', 'paint me please!');
await page.waitForTimeout(800);
s = await state();
check('normal comment = joins + becomes sitter, +4 charge, +1 XP, 1 join',
  s.currentSitter === 'Ava' && s.queueLength === 0 && s.joins === 1 &&
  s.splashCharge === 4 && s.muses.Ava.xp === 1,
  `sitter=${s.currentSitter} charge=${s.splashCharge} joins=${s.joins}`);
await comment('Ben', 'SPLASH');
await comment('Cleo', 'MIX');
await comment('Dan', 'UMBRELLA');
await comment('Eve', 'HERE');
await page.waitForTimeout(300);
s = await state();
check('SPLASH/MIX/UMBRELLA/HERE with nothing active: no-op, no join, no XP',
  s.splashes === 0 && s.pigmentsClaimed === 0 && s.rainWins === 0 && s.hereBoosts === 0 &&
  s.queueLength === 0 && s.splashCharge === 4 && !s.muses.Ben && !s.muses.Eve,
  `splashes=${s.splashes} queue=${s.queueLength} charge=${s.splashCharge}`);
await comment('Finn', 'splash please'); // exact-word only: normal join
await page.waitForTimeout(600);
s = await state();
check('"splash please" is not a command: joins line, charge 8',
  s.queueLength === 1 && s.queueNames[0] === 'Finn' && s.splashCharge === 8 && s.muses.Finn.xp === 1,
  `queue=${s.queueNames} charge=${s.splashCharge}`);

// ---- 3) SUNSET/NEON/PASTEL vote paints the next portrait ----
await page.evaluate(() => window.__tiklive.reset());
await page.waitForTimeout(250);
await comment('Ben', 'SUNSET');
await comment('Cleo', 'sunset'); // case-insensitive
await comment('Dan', 'NEON');
await comment('Eve', 'PASTEL');
await page.waitForTimeout(300);
s = await state();
check('style vote 2-1-1: SUNSET leads, voters +2 XP, nobody joined the line',
  s.nextStyle === 'sunset' && s.styleVotes.sunset === 2 && s.styleVotes.neon === 1 &&
  s.muses.Ben.xp === 2 && s.queueLength === 0 && s.joins === 0,
  `next=${s.nextStyle} votes=${JSON.stringify(s.styleVotes)}`);
await comment('Ava', 'my turn!');
await page.waitForTimeout(900);
s = await state();
check('next portrait starts in SUNSET, votes reset for the following sitter',
  s.currentSitter === 'Ava' && s.currentStyle === 'sunset' &&
  s.styleVotes.sunset === 0 && s.nextStyle === null && s.splashCharge === 4,
  `sitter=${s.currentSitter} style=${s.currentStyle} charge=${s.splashCharge}`);
await comment('Ben', 'NEON');
await comment('Cleo', 'NEON');
await comment('Dan', 'PASTEL');
await page.waitForTimeout(300);
s = await state();
check('fresh vote during painting: NEON leads for the next portrait',
  s.nextStyle === 'neon' && s.styleVotes.neon === 2 && s.currentStyle === 'sunset',
  `next=${s.nextStyle} current=${s.currentStyle}`);

// ---- 4) gifts charge SPLASH + promote muses; SPLASH jumps progress; SPILL ----
await page.evaluate(() => window.__tiklive.reset());
await page.waitForTimeout(250);
await comment('Ava', 'paint me');
await page.waitForTimeout(700);
for (let i = 1; i <= 4; i++) s = await gift('Gifter' + i, 999); // +18 charge each
check('4 large gifts: charge 76 in SPLASH sweet spot, gifters queued front-first, 5 joins',
  s.splashCharge === 76 && s.queueLength === 4 && s.queueNames[0] === 'Gifter4' &&
  s.joins === 5 && s.currentSitter === 'Ava' && s.spills === 0,
  `charge=${s.splashCharge} queue=${s.queueNames} joins=${s.joins}`);
check('large gifters promoted to Colour Mixer (20 XP >= 10), rank-ups counted',
  s.muses.Gifter1.xp === 20 && s.muses.Gifter1.rank === 1 && s.rankUps >= 4 &&
  s.topMuse && s.topMuse.rank === 'Colour Mixer',
  `Gifter1=${JSON.stringify(s.muses.Gifter1)} rankUps=${s.rankUps} top=${JSON.stringify(s.topMuse)}`);
const progBefore = s.paintingProgress;
await comment('Uma', 'SPLASH');
await page.waitForTimeout(300);
s = await state();
check('SPLASH at 76 charge: +15% progress at once, charge spent, +10 XP promotion',
  s.splashes === 1 && s.splashCharge === 0 &&
  s.paintingProgress >= progBefore + 0.12 && s.applause >= 18 &&
  s.muses.Uma.xp === 10 && s.muses.Uma.rank === 1,
  `prog ${progBefore}->${s.paintingProgress} applause=${s.applause}`);
await emit([{ type: 'like', name: 'Liker', count: 1000 }]); // +100 charge in one batch
await page.waitForTimeout(1600);
s = await state();
check('charge hitting 100 unspent: SPILL, charge 0, applause halved',
  s.spills === 1 && s.splashCharge === 0 && s.applause >= 38 && s.applause <= 56,
  `spills=${s.spills} charge=${s.splashCharge} applause=${s.applause}`);

// ---- 5) 10 joins unlock pigment + 6 queued raises rain; HERE, MIX, UMBRELLA x3 ----
await page.evaluate(() => window.__tiklive.reset());
await page.waitForTimeout(250);
const fans = [];
for (let i = 0; i < 10; i++) fans.push({ type: 'comment', name: 'Fan' + i, text: 'paint me ' + i });
await emit(fans);
await page.waitForFunction(() => window.__tiklive.state().joins >= 10, null, { timeout: 15000 });
await page.waitForTimeout(400);
s = await state();
check('10 joins: rare pigment pending (next at 20), rain over 9 queued, charge 40',
  s.joins === 10 && s.pigmentPending === 1 && s.nextPigmentAt === 20 &&
  s.queueLength === 9 && !!s.rain && s.rain.umbrellas === 0 && s.rains === 1 &&
  s.splashCharge === 40 && s.currentSitter === 'Fan0',
  `joins=${s.joins} pending=${s.pigmentPending} queue=${s.queueLength} rain=${JSON.stringify(s.rain)} charge=${s.splashCharge}`);
await comment('Fan9', 'HERE');
await page.waitForTimeout(300);
s = await state();
check('HERE comeback: buried Fan9 waves 2 spots up (idx 8->6), +3 XP',
  s.hereBoosts === 1 && s.queueNames[6] === 'Fan9' && s.queueNames[8] === 'Fan8' &&
  s.muses.Fan9.xp === 4,
  `queue=${s.queueNames} boosts=${s.hereBoosts}`);
await comment('Fan9', 'HERE'); // once per sitting
await page.waitForTimeout(250);
s = await state();
check('second HERE same sitting: no double boost',
  s.hereBoosts === 1 && s.queueNames[6] === 'Fan9', `queue=${s.queueNames}`);
await comment('Uma', 'MIX');
await page.waitForTimeout(300);
s = await state();
check('MIX claims pigment: armed for next portrait, +15 XP, queue untouched',
  s.pigmentsClaimed === 1 && s.pigmentPending === 0 && s.pigmentArmed === true &&
  s.muses.Uma.xp === 15 && s.queueLength === 9,
  `claimed=${s.pigmentsClaimed} armed=${s.pigmentArmed} queue=${s.queueLength}`);
const stripDom = await page.evaluate(() => ({
  style: document.getElementById('d-style').textContent,
  splash: document.getElementById('d-splash').textContent,
  pigment: document.getElementById('d-pigment').textContent,
  rain: document.getElementById('d-rain').textContent,
  rank: document.getElementById('d-rank').textContent,
  cta: document.getElementById('pm-cta').textContent,
}));
check('depth strip DOM shows style/splash/pigment/rain/rank, CTA pushes UMBRELLA',
  /SUNSET/.test(stripDom.style) && /splash 40\/70/.test(stripDom.splash) &&
  /pigment next/.test(stripDom.pigment) && /UMBRELLA 0\/3/.test(stripDom.rain) &&
  /XP/.test(stripDom.rank) && /UMBRELLA/.test(stripDom.cta), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '023-feature.png') });
await comment('S1', 'UMBRELLA');
await comment('S2', 'UMBRELLA');
await comment('S2', 'UMBRELLA'); // duplicate viewer: does not count
await page.waitForTimeout(300);
s = await state();
check('UMBRELLA x2 distinct (duplicate ignored): rain still up at 2/3',
  !!s.rain && s.rain.umbrellas === 2 && s.rainWins === 0,
  `rain=${JSON.stringify(s.rain)}`);
await comment('S3', 'UMBRELLA');
await page.waitForTimeout(300);
s = await state();
check('3rd UMBRELLA saves the portrait: rain gone, umbrella holders +5 XP',
  s.rain === null && s.rainWins === 1 && s.muses.S1.xp === 5,
  `wins=${s.rainWins} applause=${s.applause}`);
// timelapse (9 queued) + applause finishes Fan0; Fan1 starts with the pigment
await page.waitForFunction(() => window.__tiklive.state().currentSitter === 'Fan1',
  null, { timeout: 30000 });
s = await state();
check('next portrait wears the rare pigment, Fan0 pinned in gallery + painted XP',
  s.currentPigment === true && s.pigmentArmed === false &&
  s.paintedCount === 1 && s.galleryCount === 1 && s.muses.Fan0.xp === 6,
  `pigment=${s.currentPigment} painted=${s.paintedCount} gallery=${s.galleryCount} Fan0xp=${s.muses.Fan0 && s.muses.Fan0.xp}`);

// ---- 6) flood ----
await page.evaluate(() => window.__tiklive.reset());
await page.waitForTimeout(300);
const flood = [];
const texts = ['hello street', 'SUNSET', 'NEON', 'SPLASH', 'splash please', 'MIX', 'UMBRELLA', 'HERE', 'PASTEL', 'paint me'];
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
await page.waitForFunction(() => window.__tiklive.state().joins >= 9, null, { timeout: 15000 });
await page.waitForTimeout(1600); // like batch lands (+25 charge -> SPILL territory)
s = await state();
check('flood survived, caps hold, depth state sane',
  s.totalGifts === 3 && s.joins === 9 && s.queueLength >= 5 &&
  s.splashCharge <= 100 && s.rains >= 1 &&
  Object.keys(s.muses).length >= 10,
  `gifts=${s.totalGifts} joins=${s.joins} queue=${s.queueLength} charge=${s.splashCharge} rains=${s.rains} muses=${Object.keys(s.muses).length} spills=${s.spills}`);
await page.screenshot({ path: path.join(OUT, '023-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '023-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-023: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
