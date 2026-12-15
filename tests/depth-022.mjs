// Depth proof for 022-pop-clinic: node tests/depth-022.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (SQUEEZE + perfect window, NEXT triage, GENTLE/HARD vote,
// BREAKOUT at 8 + CREAM x3 soothing wave, MEGA cyst every 10th gift, staff
// ranks from XP), normal comments unchanged, one compact strip <=54px,
// 0 pageerrors, screenshots tests/screenshots/depth/022-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/022-pop-clinic/?sim=1`;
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
const waitState = (fn, timeout = 20000) =>
  page.waitForFunction(fn, null, { timeout }).then(() => state());
async function reset() {
  await page.evaluate(() => window.__tiklive.reset());
  await page.waitForTimeout(250);
}

// ---- 1) idle defaults + one compact strip, scene bottom unmoved ----
let s = await state();
check('idle defaults: gentle +10/perfect 60%, no breakout, mega in 10, no staff',
  s.spotsRemaining === 0 && s.treatment === 'gentle' && s.squeezePower === 10 &&
  s.perfectAt === 0.6 && s.gentleVotes === 0 && s.hardVotes === 0 &&
  s.squeezes === 0 && s.perfectPops === 0 && s.breakout === null &&
  s.giftSeq === 0 && s.nextMegaIn === 10 && s.megaPops === 0 && s.topStaff === null,
  `treatment=${s.treatment} power=${s.squeezePower} nextMega=${s.nextMegaIn}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), hero: r('.p2-hero'), skin: r('#pc-skin'),
    active: r('#pc-active'), prompt: r('.p2-prompt') };
});
console.log('RECTS', JSON.stringify(rects));
check('ONE compact strip <=54px between hero and skin; active/prompt at baseline tops',
  rects.strip.height <= 54 && rects.strip.top >= rects.hero.bottom &&
  rects.strip.bottom <= rects.skin.top + 2 &&
  rects.active.top === 901 && rects.prompt.top >= 1135 && rects.prompt.top <= 1145,
  JSON.stringify(rects));
await page.screenshot({ path: path.join(OUT, '022-idle.png') });

// ---- 2) normal comment unchanged; commands with no spots are no-ops ----
await comment('Ava', 'squeeze please'); // exact-word only: normal ticker comment
await page.waitForTimeout(300);
s = await state();
check('"squeeze please" is not a command: ticker comment, +1 XP, no squeeze',
  s.totalComments === 1 && s.squeezes === 0 && s.staff.Ava.xp === 1,
  `comments=${s.totalComments} squeezes=${s.squeezes}`);
await comment('Ben', 'SQUEEZE');
await comment('Cleo', 'NEXT');
await comment('Dan', 'CREAM');
await page.waitForTimeout(300);
s = await state();
check('SQUEEZE/NEXT/CREAM with no spots: no-ops, no XP, no comment count',
  s.squeezes === 0 && s.nexts === 0 && s.creamWaves === 0 && s.totalComments === 1 &&
  !s.staff.Ben && !s.staff.Cleo && !s.staff.Dan,
  `squeezes=${s.squeezes} nexts=${s.nexts} waves=${s.creamWaves}`);

// ---- 3) GENTLE/HARD vote sets squeeze power + perfect window ----
await comment('Ben', 'HARD');
await comment('Cleo', 'hard'); // case-insensitive
await comment('Dan', 'GENTLE');
await page.waitForTimeout(300);
s = await state();
check('HARD leading 2-1: squeeze +22, perfect at 85%, voters +2 XP',
  s.treatment === 'hard' && s.squeezePower === 22 && s.perfectAt === 0.85 &&
  s.hardVotes === 2 && s.gentleVotes === 1 && s.staff.Ben.xp === 2,
  `treatment=${s.treatment} power=${s.squeezePower} votes=${s.gentleVotes}-${s.hardVotes}`);
await comment('Eve', 'GENTLE');
await comment('Finn', 'GENTLE');
await page.waitForTimeout(300);
s = await state();
check('GENTLE flips it 3-2: squeeze +10, perfect at 60%',
  s.treatment === 'gentle' && s.squeezePower === 10 && s.perfectAt === 0.6 &&
  s.gentleVotes === 3,
  `treatment=${s.treatment} power=${s.squeezePower} votes=${s.gentleVotes}-${s.hardVotes}`);

// ---- 4) gift + SQUEEZE triage/cooldown + likes ripe + PERFECT POP ----
await reset();
await emit([{ type: 'gift', name: 'Noah', coins: 10 }]);
s = await waitState(() => window.__tiklive.state().spotsRemaining === 1);
check('small gift plants Noah pimple, +5 XP, mega countdown 9, none active yet',
  s.spots[0].name === 'Noah' && s.spots[0].type === 'pimple' && !s.spots[0].mega &&
  s.staff.Noah.xp === 5 && s.nextMegaIn === 9 && s.activeSpot === null,
  `spots=${JSON.stringify(s.spots)}`);
await comment('Ava', 'SQUEEZE');
await page.waitForTimeout(200);
s = await state();
check('SQUEEZE auto-triages oldest spot: active Noah at pressure 10, Ava +2 XP',
  s.squeezes === 1 && s.activeSpot && s.activeSpot.name === 'Noah' &&
  s.activeSpot.pressure === 10 && s.staff.Ava.xp === 2,
  `active=${JSON.stringify(s.activeSpot)}`);
await comment('Ava', 'SQUEEZE'); // inside 1.5s per-viewer cooldown
await page.waitForTimeout(200);
s = await state();
check('repeat SQUEEZE inside cooldown ignored',
  s.squeezes === 1 && s.activeSpot.pressure === 10,
  `squeezes=${s.squeezes} pressure=${s.activeSpot.pressure}`);
await emit([{ type: 'like', name: 'Maya', count: 100 }]); // +60 pressure, ripe
s = await waitState(() => window.__tiklive.state().activeSpot &&
  window.__tiklive.state().activeSpot.pressure === 70);
check('100 likes power squeeze to 70 (ripe, not popped: threshold 76-103)',
  s.poppedTonight === 0 && s.activeSpot.pressure / s.activeSpot.threshold >= 0.6,
  `pressure=${s.activeSpot.pressure}/${s.activeSpot.threshold}`);
let finisher = null;
for (const name of ['Ben', 'Cleo', 'Dan', 'Eve', 'Finn']) {
  await comment(name, 'SQUEEZE');
  await page.waitForTimeout(200);
  s = await state();
  if (s.poppedTonight === 1) { finisher = name; break; }
}
check('ripe SQUEEZE pops it: PERFECT POP, finisher 2+8+7=17 XP, owner Noah 5+5=10 Nurse',
  !!finisher && s.perfectPops === 1 && s.spotsRemaining === 0 &&
  s.staff[finisher].xp === 17 && s.staff.Noah.xp === 10 && s.staff.Noah.rank === 1 &&
  s.rankUps >= 1,
  `finisher=${finisher} perfect=${s.perfectPops} Noah=${JSON.stringify(s.staff.Noah)}`);

// ---- 5) NEXT triage cycles the active spot ----
await reset();
await emit([
  { type: 'gift', name: 'Noah', coins: 10 },
  { type: 'gift', name: 'Zoe', coins: 10 },
  { type: 'gift', name: 'Ivy', coins: 10 },
]);
s = await waitState(() => window.__tiklive.state().spotsRemaining === 3);
const order = s.spots.map(x => x.name);
await comment('Uma', 'NEXT');
await page.waitForTimeout(200);
s = await state();
check('NEXT selects first patient, +1 XP',
  s.nexts === 1 && s.activeSpot.name === order[0] && s.staff.Uma.xp === 1,
  `order=${order} active=${s.activeSpot.name}`);
await comment('Vic', 'NEXT');
await page.waitForTimeout(200);
s = await state();
check('NEXT again cycles to second patient',
  s.nexts === 2 && s.activeSpot.name === order[1],
  `order=${order} active=${s.activeSpot.name}`);

// ---- 6) BREAKOUT at 8 spots + CREAM x3 soothing wave ----
await reset();
const eight = [];
for (let i = 0; i < 8; i++) eight.push({ type: 'gift', name: 'Fan' + i, coins: 10 });
await emit(eight);
s = await waitState(() => window.__tiklive.state().spotsRemaining >= 8);
check('8 spots on screen: BREAKOUT armed, CREAM 0/3',
  s.spotsRemaining === 8 && s.breakouts === 1 && s.breakout && s.breakout.creams === 0,
  `spots=${s.spotsRemaining} breakout=${JSON.stringify(s.breakout)}`);
const stripDom = await page.evaluate(() => ({
  cream: document.getElementById('d-cream').textContent,
  squeeze: document.getElementById('d-squeeze').textContent,
  mega: document.getElementById('d-mega').textContent,
  rank: document.getElementById('d-rank').textContent,
  cta: document.getElementById('pc-cta').textContent,
}));
check('strip DOM shows breakout/squeeze/mega/rank, CTA pushes CREAM',
  /BREAKOUT/.test(stripDom.cream) && /SQUEEZE \+10/.test(stripDom.squeeze) &&
  /MEGA cyst in 2 gifts/.test(stripDom.mega) && /XP/.test(stripDom.rank) &&
  /CREAM/.test(stripDom.cta), JSON.stringify(stripDom));
await page.waitForTimeout(400);
await page.screenshot({ path: path.join(OUT, '022-feature.png') });
await comment('S1', 'CREAM');
await comment('S2', 'CREAM');
await comment('S2', 'CREAM'); // duplicate viewer: does not count
await page.waitForTimeout(300);
s = await state();
check('CREAM x2 distinct (duplicate ignored): breakout still up at 2/3',
  s.breakout && s.breakout.creams === 2 && s.creamWaves === 0,
  `breakout=${JSON.stringify(s.breakout)}`);
await comment('S3', 'CREAM');
await page.waitForTimeout(300);
s = await state();
check('3rd CREAM: soothing wave +35 on every spot, breakout cleared, creamers +5 XP',
  s.breakout === null && s.creamWaves === 1 && s.spotsRemaining === 8 &&
  s.spots.every(x => x.pressure === 35) && s.staff.S1.xp === 5 && s.staff.S3.xp === 5,
  `waves=${s.creamWaves} pressures=${s.spots.map(x => x.pressure)}`);
await comment('S4', 'CREAM');
await page.waitForTimeout(300);
s = await state();
check('CREAM after wave (grace period): no second wave, breakout stays clear',
  s.creamWaves === 1 && s.breakout === null && !s.staff.S4,
  `waves=${s.creamWaves} breakout=${JSON.stringify(s.breakout)}`);

// ---- 7) every 10th gift = MEGA cyst boss; likes pop it, owner promoted ----
await reset();
const ten = [];
for (let i = 0; i < 9; i++) ten.push({ type: 'gift', name: 'Fan' + i, coins: 10 });
ten.push({ type: 'gift', name: 'Ethan', coins: 999 }); // 10th gift, large
await emit(ten);
s = await waitState(() => window.__tiklive.state().spots.some(x => x.mega));
const mega = s.spots.find(x => x.mega);
check('10th gift plants MEGA cyst: Ethan, boss threshold >200, auto-selected, countdown reset',
  s.giftSeq === 10 && s.nextMegaIn === 10 && mega.name === 'Ethan' &&
  mega.threshold > 200 && s.activeSpot && s.activeSpot.mega &&
  s.activeSpot.name === 'Ethan' && s.staff.Ethan.xp === 20 && s.staff.Ethan.rank === 1,
  `mega=${JSON.stringify(mega)} active=${JSON.stringify(s.activeSpot)}`);
await page.waitForTimeout(400);
await page.screenshot({ path: path.join(OUT, '022-mega.png') });
await emit([{ type: 'like', name: 'Maya', count: 500 }]); // +300 pressure on active mega
s = await waitState(() => window.__tiklive.state().megaPops === 1);
check('likes pop the MEGA: owner Ethan 20+5+15=40 XP = Doctor, top staff',
  s.poppedTonight >= 1 && s.staff.Ethan.xp === 40 && s.staff.Ethan.rank === 2 &&
  s.topStaff && s.topStaff.name === 'Ethan' && s.topStaff.rank === 'Doctor',
  `Ethan=${JSON.stringify(s.staff.Ethan)} top=${JSON.stringify(s.topStaff)}`);

// ---- 8) flood ----
await reset();
const flood = [];
const texts = ['pop the big one!', 'SQUEEZE', 'HARD', 'GENTLE', 'NEXT', 'squeeze please', 'CREAM', 'so satisfying', 'hard', 'SQUEEZE'];
for (let i = 0; i < 20; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: texts[i % texts.length] });
await emit([
  { type: 'gift', name: 'Fan0', coins: 10 },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'gift', name: 'Fan5', coins: 999 },
  { type: 'share', name: 'Fan0' },
  { type: 'follow', name: 'Fan2' },
]);
s = await waitState(() => window.__tiklive.state().spotsRemaining >= 5);
await emit(flood);
await page.waitForTimeout(600);
s = await state();
check('flood survived, caps hold, depth state sane',
  s.totalGifts === 3 && s.spotsRemaining <= 12 && s.squeezes >= 1 &&
  (s.treatment === 'gentle' || s.treatment === 'hard') &&
  Object.keys(s.staff).length >= 10,
  `gifts=${s.totalGifts} spots=${s.spotsRemaining} squeezes=${s.squeezes} treatment=${s.treatment} staff=${Object.keys(s.staff).length}`);
await page.screenshot({ path: path.join(OUT, '022-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '022-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-022: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
