// Depth proof for 021-butter-slide: node tests/depth-021.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (HOT/COOL burner vote multipliers, sizzle charge -> FLIP
// sweet spot 70-89 / splatter 90+ / scorch at 100, SAVE x3 comeback in
// danger, NW/NE/SW/SE corner-call payout, chef XP ranks), normal comments
// and direction votes unchanged, 0 pageerrors,
// screenshots tests/screenshots/depth/021-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/021-butter-slide/?sim=1`;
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
const likes = (name, count, times) =>
  emit(Array.from({ length: times }, () => ({ type: 'like', name, count })));

// ---- 1) idle defaults + one compact strip ----
let s = await state();
check('idle defaults: no burner/charge/flips/saves/calls/chefs, multipliers 1',
  s.burnerMode === null && s.hotVotes === 0 && s.coolVotes === 0 &&
  s.meltMultiplier === 1 && s.coatMultiplier === 1 && s.sizzleCharge === 0 &&
  s.flips === 0 && s.splatters === 0 && s.scorches === 0 && s.danger === false &&
  s.saveCount === 0 && s.rescueUsed === false && s.rescues === 0 &&
  s.callsWon === 0 && s.lastCallWin === null && s.topChef === null &&
  s.cornersCoated === 0 && s.status === 'playing',
  `charge=${s.sizzleCharge} mode=${s.burnerMode} butter=${s.butter} temp=${s.temp}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), top: r('#bs-top'), hero: r('.p2-hero'), stove: r('#bs-stove') };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE compact row <=54px, below hero, above stove',
  rects.strip.height <= 54 && rects.strip.top >= rects.hero.bottom - 2 &&
  rects.stove.top >= rects.strip.bottom - 2,
  JSON.stringify(rects));
await page.screenshot({ path: path.join(OUT, '021-idle.png') });

// ---- 2) normal comment + direction vote unchanged; idle commands no-op ----
await comment('Ava', 'hello kitchen!');
await comment('Ben', 'tilt left!');
await page.waitForTimeout(300);
s = await state();
check('normal comment +2 charge/+1XP, direction vote +4 charge/+1XP, left vote counted',
  s.totalComments === 2 && s.sizzleCharge === 6 && s.dirVotes.left === 1 &&
  s.chefs.Ava.xp === 1 && s.chefs.Ben.xp === 1,
  `charge=${s.sizzleCharge} dir=${JSON.stringify(s.dirVotes)}`);
await comment('Cleo', 'FLIP');   // charge 6 < 70: no-op
await comment('Dan', 'SAVE');    // not in danger: no-op
await page.waitForTimeout(300);
s = await state();
check('FLIP below 70 and SAVE while safe: no flip/save, no XP, charge kept',
  s.flips === 0 && s.splatters === 0 && s.saveCount === 0 && s.rescues === 0 &&
  s.sizzleCharge === 6 && !s.chefs.Cleo && !s.chefs.Dan,
  `charge=${s.sizzleCharge} flips=${s.flips} saves=${s.saveCount}`);
await comment('Eve', 'flip please'); // exact-word only: normal comment
await page.waitForTimeout(300);
s = await state();
check('"flip please" is not a command: normal comment, +2 charge, +1 XP',
  s.sizzleCharge === 8 && s.chefs.Eve.xp === 1 && s.flips === 0,
  `charge=${s.sizzleCharge}`);

// ---- 3) HOT/COOL burner vote sets the multipliers ----
await page.evaluate(() => window.__tiklive.reset());
await page.waitForTimeout(250);
await comment('Ben', 'HOT');
await comment('Cleo', 'hot'); // case-insensitive
await comment('Dan', 'COOL');
await page.waitForTimeout(300);
s = await state();
check('HOT leading 2-1: melt x1.4, coat x1.6, temp x1.5, voters +2 XP',
  s.burnerMode === 'hot' && s.hotVotes === 2 && s.coolVotes === 1 &&
  s.meltMultiplier === 1.4 && s.coatMultiplier === 1.6 && s.tempMultiplier === 1.5 &&
  s.chefs.Ben.xp === 2,
  `mode=${s.burnerMode} votes=${s.hotVotes}-${s.coolVotes} melt=${s.meltMultiplier} coat=${s.coatMultiplier}`);
await comment('Eve', 'COOL');
await comment('Finn', 'COOL');
await page.waitForTimeout(300);
s = await state();
check('COOL flips it 3-2: melt x0.6, coat x0.75, temp x0.5',
  s.burnerMode === 'cool' && s.coolVotes === 3 &&
  s.meltMultiplier === 0.6 && s.coatMultiplier === 0.75 && s.tempMultiplier === 0.5,
  `mode=${s.burnerMode} votes=${s.hotVotes}-${s.coolVotes}`);

// ---- 4) corner call + sizzle charge + golden FLIP coats + payout ----
await page.evaluate(() => window.__tiklive.reset());
await page.waitForTimeout(250);
await comment('Ava', 'NW');  // nearest uncoated from centre = NW (tie -> first)
await comment('Ben', 'NE');
for (let i = 0; i < 9; i++) s = await gift('Gifter', 10); // small pat: +8 charge, +5 XP each
check('calls placed, 9 small gifts charge sizzle to 76 (70-89 sweet spot), gifter Sous Chef',
  s.calls.Ava === 'NW' && s.calls.Ben === 'NE' && s.callCounts.NW === 1 &&
  s.sizzleCharge === 76 && s.totalGifts === 9 &&
  s.chefs.Gifter.xp === 45 && s.chefs.Gifter.rank === 2 &&
  s.topChef && s.topChef.name === 'Gifter' && s.topChef.rank === 'Sous Chef',
  `charge=${s.sizzleCharge} calls=${JSON.stringify(s.calls)} top=${JSON.stringify(s.topChef)}`);
await page.waitForTimeout(400);
const stripDom = await page.evaluate(() => ({
  burner: document.getElementById('d-burner').textContent,
  sizzle: document.getElementById('d-sizzle').textContent,
  save: document.getElementById('d-save').textContent,
  call: document.getElementById('d-call').textContent,
  chef: document.getElementById('d-chef').textContent,
  cta: document.getElementById('bs-cta').textContent,
}));
check('strip DOM shows burner/sizzle-FLIP/save/call/chef, CTA teaches commands',
  /HOT/.test(stripDom.burner) && /76 FLIP!/.test(stripDom.sizzle) &&
  /SAVE/.test(stripDom.save) && /NW ×1 pays/.test(stripDom.call) &&
  /Sous/.test(stripDom.chef) && /FLIP/.test(stripDom.cta) && /SAVE/.test(stripDom.cta),
  JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '021-feature.png') });
await comment('Uma', 'FLIP');
// butter sits in NW, +0.6 progress finishes coating (slow headless: wait on state)
await page.waitForFunction(() => window.__tiklive.state().cornersCoated >= 1, null, { timeout: 10000 }).catch(() => {});
s = await state();
check('golden FLIP at 76: lands NW, corner coats, charge spent, caller paid +12 XP',
  s.flips === 1 && s.splatters === 0 && s.sizzleCharge === 0 &&
  s.cornersCoated >= 1 && s.cornerProgress[0] >= 1 &&
  s.callsWon === 1 && s.lastCallWin && s.lastCallWin.corner === 'NW' &&
  s.lastCallWin.winners.includes('Ava') && Object.keys(s.calls).length === 0 &&
  s.chefs.Ava.xp === 14 && s.chefs.Ava.rank === 1 && s.chefs.Ben.xp === 2 &&
  s.chefs.Uma.xp === 10,
  `flips=${s.flips} coated=${s.cornersCoated} prog=${JSON.stringify(s.cornerProgress)} win=${JSON.stringify(s.lastCallWin)} ava=${JSON.stringify(s.chefs.Ava)}`);

// ---- 5) scorch at 100, splatter at 90+, SAVE x3 comeback ----
await page.evaluate(() => window.__tiklive.reset());
await page.waitForTimeout(250);
await likes('Liker', 200, 5); // +20 charge each (cap) = 100 -> scorch
await page.waitForTimeout(300);
s = await state();
check('sizzle hitting 100 unspent: SCORCHED, charge 0, temp +18, butter -10',
  s.scorches === 1 && s.sizzleCharge === 0 && s.temp >= 36 && s.butter <= 91,
  `scorches=${s.scorches} charge=${s.sizzleCharge} temp=${s.temp} butter=${s.butter}`);
await likes('Liker', 200, 4); // +80
await likes('Liker', 100, 1); // +10 = 90
await page.waitForTimeout(200);
s = await state();
check('charge rebuilt to exactly 90 (splatter zone)', s.sizzleCharge === 90,
  `charge=${s.sizzleCharge}`);
const butterBeforeSplatter = s.butter;
await comment('Uma', 'FLIP');
await page.waitForTimeout(200);
s = await state();
check('FLIP at 90 splatters: butter -12, charge spent, no corner teleport',
  s.splatters === 1 && s.flips === 0 && s.sizzleCharge === 0 &&
  s.butter <= butterBeforeSplatter - 11,
  `splatters=${s.splatters} butter ${butterBeforeSplatter}->${s.butter}`);
await likes('Liker', 200, 15); // 3 more scorches: temp 38+54=92 -> danger
await page.waitForTimeout(200);
s = await state();
check('repeated scorch pushes pan into danger (temp >=85)',
  s.scorches === 4 && s.danger === true && s.temp >= 85 && s.status === 'playing',
  `scorches=${s.scorches} temp=${s.temp} butter=${s.butter} danger=${s.danger}`);
const before = s;
await comment('S1', 'SAVE');
await comment('S2', 'SAVE');
await comment('S2', 'SAVE'); // duplicate viewer: does not count
await page.waitForTimeout(200);
s = await state();
check('SAVE x2 distinct (duplicate ignored): still in danger at 2/3',
  s.saveCount === 2 && s.rescues === 0 && s.danger === true,
  `saves=${s.saveCount} temp=${s.temp}`);
await comment('S3', 'SAVE');
await page.waitForTimeout(200);
s = await state();
check('3rd SAVE rescues: butter +20, temp -20, +10s, savers +6 XP, once per pan',
  s.rescues === 1 && s.rescueUsed === true && s.saveCount === 0 &&
  s.butter >= before.butter + 18 && s.temp <= before.temp - 18 &&
  s.timeLeft >= before.timeLeft + 8 && s.chefs.S1.xp === 6 && s.chefs.S3.xp === 6,
  `rescues=${s.rescues} butter ${before.butter}->${s.butter} temp ${before.temp}->${s.temp} time ${before.timeLeft}->${s.timeLeft}`);
await comment('S4', 'SAVE');
await comment('S5', 'SAVE');
await comment('S6', 'SAVE');
await page.waitForTimeout(200);
s = await state();
check('no second rescue this pan', s.rescues === 1 && s.saveCount === 0,
  `rescues=${s.rescues} saves=${s.saveCount}`);

// ---- 6) flood ----
await page.evaluate(() => window.__tiklive.reset());
await page.waitForTimeout(300);
const flood = [];
const texts = ['hello pan', 'HOT', 'COOL', 'NW', 'NE', 'FLIP', 'SAVE', 'tilt right!', 'SW', 'hot'];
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
await page.waitForFunction(() => window.__tiklive.state().totalGifts >= 3, null, { timeout: 10000 });
await page.waitForTimeout(600);
s = await state();
check('flood survived, caps hold, depth state sane',
  s.totalGifts === 3 && s.totalComments === 20 && s.sizzleCharge <= 100 &&
  s.cornersCoated <= 4 && Object.keys(s.chefs).length >= 10 && s.status === 'playing',
  `gifts=${s.totalGifts} comments=${s.totalComments} charge=${s.sizzleCharge} mode=${s.burnerMode} chefs=${Object.keys(s.chefs).length} coated=${s.cornersCoated}`);
await page.screenshot({ path: path.join(OUT, '021-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '021-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-021: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
