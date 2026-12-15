// Depth proof for 042-balloon-battle: node tests/depth-042.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (BURNER HEAT 60+ BURN +12/banked lift / 100 OVERHEAT leader
// -10, THERMAL/BARRAGE first-to-3 sky vote, periodic/chat STORM GUST vs
// ANCHOR x3, TAILWIND x3 comeback at 30+ trail, GOLDEN BALLOON every 5 gifts,
// Balloon Crew XP ranks persisted in localStorage), normal country/comment
// flow unchanged, 0 pageerrors, screenshots tests/screenshots/depth/042-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/042-balloon-battle/?sim=1`;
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
const alt = (s, code) => { const c = s.countries.find(c => c.code === code); return c ? c.altitude : null; };
async function gift(name, coins) {
  await emit([{ type: 'gift', name, coins }]);
  await page.waitForTimeout(260); // queue gap 200ms + run
  return state();
}
const reset = async () => { await page.evaluate(() => window.__tiklive.reset()); await page.waitForTimeout(250); };

// ---- 1) idle defaults + one compact strip, scene not shrunk (was 1535px) ----
let s = await state();
check('idle defaults: heat 0, no votes/sky, no storm/tailwind/gold/crew, periodic storm armed',
  s.heat === 0 && s.burns === 0 && s.thermalVotes === 0 && s.barrageVotes === 0 && s.skyMode === null &&
  s.goldPending === 0 && s.tailwind === null && s.topCrew === null && s.phase === 'lobby' && s.storms === 0 &&
  s.stormInMs > 0 && s.stormInMs <= 50000,
  `heat=${s.heat} sky=${s.skyMode} stormInMs=${s.stormInMs}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#bb-header'), scene: r('#bb-sky'),
    cta: document.getElementById('bb-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above scene, scene >=1535px (not shrunk)',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1535,
  JSON.stringify(rects));
check('CTA teaches BURN/ANCHOR', /BURN/.test(rects.cta) && /ANCHOR/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '042-idle.png') });

// ---- 2) normal country comment unchanged; depth words with nothing active are no-ops ----
await comment('Ava', 'Brazil');
await page.waitForTimeout(300);
s = await state();
check('country comment: joins Brazil, +1 XP, +3 heat',
  alt(s, 'BR') === 0 && s.crew.Ava.xp === 1 && s.heat === 3,
  `countries=${JSON.stringify(s.countries)} heat=${s.heat}`);
await comment('Ben', 'BURN');      // heat under 60
await comment('Cleo', 'ANCHOR');   // no storm
await comment('Dan', 'TAILWIND');  // no comeback open
await comment('Eve', 'GOLD');      // no golden pending
await comment('Finn', 'STORM');    // no race yet
await page.waitForTimeout(300);
s = await state();
check('BURN/ANCHOR/TAILWIND/GOLD/STORM with nothing active: no-op, no XP, heat untouched',
  s.burns === 0 && s.anchorWins === 0 && s.tailwindSaves === 0 && s.goldClaimed === 0 && s.storms === 0 &&
  s.heat === 3 && !s.crew.Ben && !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve && !s.crew.Finn,
  `heat=${s.heat}`);
await comment('Gina', 'burn please'); // exact-word only: normal comment
await page.waitForTimeout(300);
s = await state();
check('"burn please" is not a command: normal comment, heat 6',
  s.heat === 6 && s.crew.Gina.xp === 1 && s.burns === 0, `heat=${s.heat}`);

// ---- 3) THERMAL/BARRAGE vote: switchable, first to 3 sets the sky; THERMAL likes x2 ----
await reset();
await comment('Ava', 'THERMAL');
await comment('Ben', 'barrage'); // case-insensitive
await comment('Cleo', 'THERMAL');
await page.waitForTimeout(300);
s = await state();
check('THERMAL leading 2-1 but under 3: no sky yet, voters +2 XP',
  s.skyMode === null && s.thermalVotes === 2 && s.barrageVotes === 1 && s.crew.Ava.xp === 2,
  `sky=${s.skyMode} votes=${s.thermalVotes}-${s.barrageVotes}`);
await comment('Cleo', 'BARRAGE'); // switch sides
await page.waitForTimeout(300);
s = await state();
check('switching flips it 1-2: still no sky, no double XP',
  s.skyMode === null && s.thermalVotes === 1 && s.barrageVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.thermalVotes}-${s.barrageVotes}`);
await comment('Cleo', 'BARRAGE'); // duplicate vote
await page.waitForTimeout(300);
s = await state();
check('duplicate vote is a no-op', s.barrageVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.thermalVotes}-${s.barrageVotes}`);
await comment('Dave', 'THERMAL');
await comment('Eve', 'THERMAL'); // third thermal vote
await page.waitForTimeout(300);
s = await state();
check('first to 3: THERMAL sky on for ~45s, votes reset',
  s.skyMode === 'thermal' && s.thermalVotes === 0 && s.barrageVotes === 0 && s.skyModeRemainingMs > 40000,
  `sky=${s.skyMode} remaining=${s.skyModeRemainingMs}`);
await comment('Ava', 'Brazil');
await comment('Maya', 'USA');
await emit([{ type: 'like', name: 'Ava', count: 10 }]);
await page.waitForTimeout(800); // like batch 500ms
s = await state();
check('THERMAL sky: 10 likes = +4 altitude (x2), heat 7 (2 country comments + 1)',
  alt(s, 'BR') === 4 && s.heat === 7, `BR=${alt(s, 'BR')} heat=${s.heat}`);

// ---- 4) heat: charge to 72, BURN banks +12 lift; 100 overheat scorches leader; GOLD at 5th gift ----
await reset();
await comment('Bea', 'Brazil'); // heat 3 (fresh name: engine dedupes repeat comments)
s = await gift('Zoe', 199); // medium, no country: +8 XP, +12 heat
check('medium gift: heat 15, Zoe +8 XP, no golden yet',
  s.heat === 15 && s.crew.Zoe.xp === 8 && s.goldPending === 0,
  `heat=${s.heat} zoe=${JSON.stringify(s.crew.Zoe)}`);
for (let i = 1; i <= 3; i++) s = await gift('Railer' + i, 10); // small, +8 heat each
await emit([{ type: 'follow', name: 'Omar' }]); // +8 heat
await page.waitForTimeout(300);
await emit([{ type: 'like', name: 'Maya', count: 500 }]); // +25 heat (no country: no altitude)
s = await state();
check('heat charged to 72 (comment 3 + medium 12 + smalls 24 + follow 8 + likes 25), Omar +5 XP',
  s.heat === 72 && s.totalGifts === 4 && s.crew.Omar.xp === 5,
  `heat=${s.heat} gifts=${s.totalGifts}`);
const stripDom = await page.evaluate(() => ({
  heat: document.getElementById('d-heat').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows BURN READY/vote/gold progress/rank',
  /BURN 72!/.test(stripDom.heat) && /THERMAL 0/.test(stripDom.vote) &&
  /gold 4\/5/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '042-feature.png') });
await comment('Uma', 'BURN'); // no country: lift banked
s = await state();
check('BURN at 72 with no country: +12 lift banked, heat spent, Uma promoted Rigger (10 XP)',
  s.burns === 1 && s.heat === 0 && s.bankedBy.Uma === 12 && s.crew.Uma.xp === 10 && s.crew.Uma.rank === 1,
  `burns=${s.burns} banked=${JSON.stringify(s.bankedBy)}`);
await comment('Uma', 'Canada'); // banked lift lands; heat +3; countdown starts (2 countries)
s = await state();
check('joining Canada spends banked lift: CA altitude 12, bank empty, heat 3',
  alt(s, 'CA') === 12 && !s.bankedBy.Uma && s.heat === 3,
  `CA=${alt(s, 'CA')} heat=${s.heat}`);
// overcharge in one synchronous batch: likes 25x3, large gift 18 (5th gift
// launches the golden balloon), likes 25 = 3+118 -> overheat scorches leader CA 12-10=2
await emit([
  { type: 'like', name: 'Maya', count: 500 },
  { type: 'like', name: 'Maya', count: 500 },
  { type: 'like', name: 'Maya', count: 500 },
  { type: 'gift', name: 'Ethan', coins: 999 },
  { type: 'like', name: 'Maya', count: 500 },
]);
s = await state();
check('heat hitting 100 unspent: OVERHEAT, heat 0, leader CA 12-10=2, Ethan 20 XP, GOLDEN at 5th gift',
  s.overheats === 1 && s.heat === 0 && s.overheatActive === true && alt(s, 'CA') === 2 &&
  s.crew.Ethan.xp === 20 && s.goldPending === 1,
  `overheats=${s.overheats} CA=${alt(s, 'CA')} gold=${s.goldPending} gifts=${s.totalGifts}`);
await comment('Vic', 'GOLD'); // no country: banked
s = await state();
check('GOLD claims golden balloon: +10 banked, Vic Rigger (15 XP)',
  s.goldClaimed === 1 && s.goldPending === 0 && s.bankedBy.Vic === 10 &&
  s.crew.Vic.xp === 15 && s.crew.Vic.rank === 1,
  `claimed=${s.goldClaimed} banked=${JSON.stringify(s.bankedBy)}`);
await comment('Vic', 'France');
s = await state();
check('joining France spends golden lift: FR altitude 10',
  alt(s, 'FR') === 10 && !s.bankedBy.Vic, `FR=${alt(s, 'FR')}`);
await comment('Vic', 'GOLD'); // nothing left
await page.waitForTimeout(300);
s = await state();
// Vic XP 16 = 15 GOLD + 1 France comment
check('second GOLD is a no-op', s.goldClaimed === 1 && s.crew.Vic.xp === 16, `claimed=${s.goldClaimed}`);

// ---- 5) TAILWIND comeback at 30+ trail; STORM vs ANCHOR x3; BARRAGE cannons x2 ----
await reset();
await comment('Ava', 'Brazil');
await comment('Maya', 'USA');
for (let i = 0; i < 40 && s.phase !== 'race'; i++) { await page.waitForTimeout(250); s = await state(); }
check('race starts after countdown', s.phase === 'race', `phase=${s.phase}`);
for (let i = 0; i < 4; i++) s = await gift('Ava', 199); // medium +8 x4 = BR 32, US 0
for (let i = 0; i < 12 && s.tailwind !== 0; i++) { await page.waitForTimeout(250); s = await state(); } // comeback watch tick
check('trailing by 32: TAILWIND comeback opens for US',
  alt(s, 'BR') === 32 && alt(s, 'US') === 0 && s.tailwind === 0 && s.tailwindTarget === 'US',
  `BR=${alt(s, 'BR')} US=${alt(s, 'US')} tailwind=${s.tailwind} target=${s.tailwindTarget}`);
await page.screenshot({ path: path.join(OUT, '042-tailwind.png') });
await comment('W1', 'TAILWIND');
await comment('W2', 'TAILWIND');
await comment('W2', 'TAILWIND'); // duplicate viewer
await page.waitForTimeout(300);
s = await state();
check('TAILWIND x2 distinct (duplicate ignored): still open at 2/3',
  s.tailwind === 2 && s.tailwindSaves === 0, `tailwind=${s.tailwind}`);
await comment('W3', 'TAILWIND');
s = await state();
check('3rd TAILWIND: US +15 back in the race, crew +10 XP, comeback spent',
  s.tailwindSaves === 1 && s.tailwind === null && alt(s, 'US') === 15 && s.crew.W1.xp === 10,
  `saves=${s.tailwindSaves} US=${alt(s, 'US')}`);
await comment('Chaos1', 'STORM');
await page.waitForTimeout(300);
s = await state();
check('STORM walks in: hazard on, ANCHOR open, storm-caller tally up',
  s.stormActive === true && s.storms === 1 && s.anchor === 0 && s.topStormCaller.name === 'Chaos1',
  `storms=${s.storms} anchor=${s.anchor}`);
await page.screenshot({ path: path.join(OUT, '042-storm.png') });
await comment('Chaos2', 'STORM'); // active / 20s cooldown
await page.waitForTimeout(300);
s = await state();
check('second STORM inside cooldown is a no-op', s.storms === 1, `storms=${s.storms}`);
await comment('L1', 'Brazil'); // holder with a country: +3 on anchor win
await comment('L1', 'ANCHOR');
await comment('L2', 'ANCHOR');
await comment('L2', 'ANCHOR'); // duplicate viewer
await page.waitForTimeout(300);
s = await state();
check('ANCHOR x2 distinct (duplicate ignored): storm still on at 2/3',
  s.anchor === 2 && s.anchorWins === 0 && s.stormActive === true,
  `anchor=${s.anchor} active=${s.stormActive}`);
const brBeforeAnchor = alt(s, 'BR');
await comment('L3', 'ANCHOR');
s = await state();
check('3rd ANCHOR holds the fleet: storm off, holder country +3, anchor crew +5 XP',
  s.anchorWins === 1 && s.anchor === 0 && s.stormActive === false && s.crew.L2.xp === 5 &&
  alt(s, 'BR') >= brBeforeAnchor + 2.5,
  `wins=${s.anchorWins} BR=${alt(s, 'BR')} (was ${brBeforeAnchor})`);
// BARRAGE sky: next cannon volley hits for 6, not 3
await comment('B1', 'BARRAGE');
await comment('B2', 'BARRAGE');
await comment('B3', 'BARRAGE');
await page.waitForTimeout(300);
s = await state();
check('first to 3: BARRAGE sky on', s.skyMode === 'barrage', `sky=${s.skyMode}`);
const br0 = alt(s, 'BR'), us0 = alt(s, 'US');
let cannonDrop = 0;
for (let i = 0; i < 44; i++) {
  await page.waitForTimeout(250); s = await state();
  cannonDrop = Math.min(br0 - alt(s, 'BR'), us0 - alt(s, 'US'));
  if (cannonDrop >= 5.5) break;
}
check('BARRAGE cannons: volley knocks 6 off both balloons (damage x2)',
  cannonDrop >= 5.5, `BR ${br0}->${alt(s, 'BR')} US ${us0}->${alt(s, 'US')}`);

// ---- 6) Balloon Crew XP persists in localStorage across reload; reset clears it ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ava 33 XP on top), heat fresh',
  s.topCrew && s.topCrew.name === 'Ava' && s.topCrew.xp === 33 && s.heat === 0,
  `topCrew=${JSON.stringify(s.topCrew)} heat=${s.heat}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('042-balloon-battle-balloon-crew'));
check('reset clears crew + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 7) flood ----
const flood = [{ type: 'comment', name: 'Ava', text: 'Brazil' }, { type: 'comment', name: 'Maya', text: 'USA' }];
const texts = ['hello sky', 'THERMAL', 'BARRAGE', 'BURN', 'burn please', 'STORM', 'ANCHOR', 'TAILWIND', 'GOLD', 'Canada'];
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
check('flood survived, caps hold, depth state sane (overheat fired, 3 countries, no golden yet)',
  s.totalGifts === 3 && s.overheats === 1 && s.heat === 0 && s.goldPending === 0 &&
  Object.keys(s.crew).length >= 9 && s.countries.length === 3 && s.storms === 0,
  `gifts=${s.totalGifts} overheats=${s.overheats} crew=${Object.keys(s.crew).length} countries=${s.countries.length} phase=${s.phase} sky=${s.skyMode}`);
// lift the fleet for the flood shot (post-assert cosmetics only)
await gift('Ava', 999); await gift('Maya', 999); await gift('Fan9', 999);
await page.waitForTimeout(600);
await page.screenshot({ path: path.join(OUT, '042-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '042-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-042: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
