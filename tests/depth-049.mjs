// Depth proof for 049-ramwong-fair: node tests/depth-049.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (DRUM charge 60-99 +15% energy / 100 tempo blowout -20%,
// LANTERN/GARLAND first-to-3 vote with real effects, MONSOON RAIN vs
// UMBRELLA x3 + expiry penalty, ENCORE x3 comeback after a 20+ crash from
// a 60+ peak, GOLDEN GARLAND claim every 5 gifts + shield, Fair Crew XP
// ranks persisted in localStorage), normal dance/song-request/gift flow
// unchanged, celebration guard, 0 pageerrors, screenshots
// tests/screenshots/depth/049-*.png. Energy decays 0.5%/s with real
// dancers, so energy asserts use ranges; charge/counters are exact.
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
const URL1 = `http://127.0.0.1:${port}/games/049-ramwong-fair/?sim=1`;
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
  await page.waitForTimeout(300); // queue gap 250ms + run
  return state();
}
const reset = async () => { await page.evaluate(() => window.__tiklive.reset()); await page.waitForTimeout(250); };
const chargers = (prefix, n) => {
  const list = [];
  for (let i = 0; i < n; i++) list.push({ type: 'comment', name: prefix + i, text: 'charge it' });
  return emit(list);
};

// ---- 1) idle defaults + one compact strip, scene not shrunk (fair was 1014px) ----
let s = await state();
check('idle defaults: drum 0, no votes/mode, no rain/encore/gold/shield/crew, periodic rain armed, energy 20, 4 house dancers',
  s.drum === 0 && s.drums === 0 && s.lanternVotes === 0 && s.garlandVotes === 0 && s.mode === null &&
  s.goldPending === 0 && s.encore === null && s.shield === false && s.topCrew === null &&
  s.energy === 20 && s.dancers === 4 && s.realDancers === 0 && s.rains === 0 &&
  s.rainInMs > 0 && s.rainInMs <= 50000,
  `drum=${s.drum} mode=${s.mode} rainInMs=${s.rainInMs} energy=${s.energy}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#rf-header'), fair: r('#rf-fair'),
    cta: document.getElementById('rf-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above fair, fair >=1014px (not shrunk)',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.fair.top >= rects.strip.bottom - 2 && rects.fair.height >= 1014,
  JSON.stringify(rects));
check('CTA teaches DRUM/UMBRELLA', /DRUM/.test(rects.cta) && /UMBRELLA/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '049-idle.png') });

// ---- 2) normal dance + song request + likes + gift unchanged; depth words inactive are no-ops ----
await emit([{ type: 'comment', name: 'Ava', text: "let's dance!" },
  { type: 'comment', name: 'Liam', text: 'song Lotus Bloom' },
  { type: 'like', name: 'Zoe', count: 50 }]);
await page.waitForTimeout(700); // like meter flush: 50 likes = +2% energy
s = await gift('Ava', 10); // small gift: spotlight + confetti
check('normal flow: 6 dancers, Lotus Bloom requested x1, drum 19 (2 comments + likes + small gift), Ava 6 XP, energy ~22',
  s.dancers === 6 && s.requests.length === 1 && s.requests[0].title === 'Lotus Bloom' &&
  s.requests[0].count === 1 && s.drum === 19 && s.crew.Ava.xp === 6 &&
  s.energy >= 20 && s.energy <= 24 && s.totalGifts === 1,
  `dancers=${s.dancers} drum=${s.drum} energy=${s.energy} requests=${JSON.stringify(s.requests)}`);
await emit([ // DRUM drum<60, UMBRELLA no rain, ENCORE no comeback, GOLD none pending, RAIN energy<30
  { type: 'comment', name: 'Cleo', text: 'DRUM' }, { type: 'comment', name: 'Dan', text: 'UMBRELLA' },
  { type: 'comment', name: 'Eve', text: 'ENCORE' }, { type: 'comment', name: 'Finn', text: 'GOLD' },
  { type: 'comment', name: 'Gina', text: 'RAIN' }]);
s = await state();
check('DRUM/UMBRELLA/ENCORE/GOLD/RAIN with nothing active: no-op, no XP, drum untouched, but all join the floor',
  s.drums === 0 && s.umbrellaWins === 0 && s.encoreSaves === 0 && s.goldClaimed === 0 &&
  s.rains === 0 && s.drum === 19 && s.dancers === 11 &&
  !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve && !s.crew.Finn && !s.crew.Gina,
  `drum=${s.drum} dancers=${s.dancers} rains=${s.rains}`);
await comment('Hank', 'drum please'); // exact-word only: normal comment
s = await state();
check('"drum please" is not a command: drum 22, Hank 1 XP, no drum fired',
  s.drum === 22 && s.drums === 0 && s.crew.Hank.xp === 1, `drum=${s.drum}`);

// ---- 3) LANTERN/GARLAND vote: switchable, first to 3, both effects real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'LANTERN' },
  { type: 'comment', name: 'Ben', text: 'garland' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'LANTERN' }]);
s = await state();
check('LANTERN leading 2-1 but under 3: no fair mode yet, voters +2 XP',
  s.mode === null && s.lanternVotes === 2 && s.garlandVotes === 1 && s.crew.Ava.xp === 2,
  `mode=${s.mode} votes=${s.lanternVotes}-${s.garlandVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'GARLAND' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'GARLAND' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no mode, no double XP',
  s.mode === null && s.lanternVotes === 1 && s.garlandVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.lanternVotes}-${s.garlandVotes}`);
await comment('Dave', 'GARLAND'); // third garland vote
s = await state();
check('first to 3: GARLAND fair for ~45s, votes reset',
  s.mode === 'garland' && s.lanternVotes === 0 && s.garlandVotes === 0 && s.modeRemainingMs > 40000,
  `mode=${s.mode} remaining=${s.modeRemainingMs}`);
await chargers('ChargerA', 34); // drum 102 unspent -> blowout, garland halves -20 to -10
s = await state();
check('GARLAND effect: tempo blowout loss halved to -10 (energy ~10), garlandSaves 1, drum spent',
  s.blowouts === 1 && s.garlandSaves === 1 && s.drum === 0 && s.energy >= 8 && s.energy <= 12,
  `energy=${s.energy} blowouts=${s.blowouts} garlandSaves=${s.garlandSaves}`);
await emit([{ type: 'comment', name: 'Frank', text: 'LANTERN' },
  { type: 'comment', name: 'Gina', text: 'LANTERN' }, { type: 'comment', name: 'Hank', text: 'LANTERN' }]);
s = await state();
check('fresh vote first to 3: LANTERN fair replaces GARLAND',
  s.mode === 'lantern' && s.modeRemainingMs > 40000, `mode=${s.mode}`);
await emit([{ type: 'share', name: 'Ivy' }]); // +5 x1.5 -> +8
s = await state();
check('LANTERN effect: share +8 instead of +5 (energy ~18), lanternBoosts counted, Ivy 3 XP',
  s.energy >= 16 && s.energy <= 20 && s.lanternBoosts >= 1 && s.crew.Ivy.xp === 3,
  `energy=${s.energy} boosts=${s.lanternBoosts}`);

// ---- 4) drum charge to 56, DRUM +15%; GOLDEN GARLAND at 5th gift + shield ----
await reset();
await comment('Ava', 'dance!');
await comment('Ben', 'dance!');
s = await gift('Ava', 999); // large +25% energy, drum 24
s = await gift('Ben', 199); // medium lights, drum 36
s = await gift('Ben', 199); // medium lights, drum 48
s = await gift('Ava', 10);  // small spotlight, drum 56
check('drum charged to 56 (2 comments + large/medium/medium/small gifts), energy ~44, no gold yet',
  s.drum === 56 && s.totalGifts === 4 && s.goldPending === 0 && s.energy >= 42 && s.energy <= 46,
  `drum=${s.drum} energy=${s.energy}`);
const stripDom = await page.evaluate(() => ({
  drum: document.getElementById('d-drum').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows drum/vote/gold progress/rank',
  /drum 56\/60/.test(stripDom.drum) && /LANTERN 0/.test(stripDom.vote) &&
  /gold 4\/5/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
s = await gift('Ben', 10); // 5th gift: golden garland drops, drum 64
check('5th gift: GOLDEN GARLAND pending, drum 64 in DRUM window',
  s.goldPending === 1 && s.drum === 64 && s.totalGifts === 5,
  `gold=${s.goldPending} drum=${s.drum} energy=${s.energy}`);
await page.screenshot({ path: path.join(OUT, '049-feature.png') });
await comment('Uma', 'DRUM');
s = await state();
check('DRUM at 64: +15% energy (~59), drum spent, Uma promoted Floor Dancer (10 XP)',
  s.drums === 1 && s.drum === 0 && s.energy >= 57 && s.energy <= 62 &&
  s.crew.Uma.xp === 10 && s.crew.Uma.rank === 1,
  `drums=${s.drums} energy=${s.energy}`);
await comment('Vic', 'GOLD');
s = await state();
check('GOLD claims golden garland: +15% energy (~74), shield up, Vic spotlighted, Vic 15 XP',
  s.goldClaimed === 1 && s.goldPending === 0 && s.shield === true &&
  s.energy >= 70 && s.energy <= 77 && s.spotlight === 'Vic' && s.crew.Vic.xp === 15,
  `claimed=${s.goldClaimed} energy=${s.energy} shield=${s.shield} spotlight=${s.spotlight}`);
await chargers('ChargerB', 34); // drum 102 unspent -> blowout into the shield
s = await state();
check('shield eats the blowout loss: energy holds ~72, shield spent, blowout counted',
  s.blowouts === 1 && s.shieldedLosses === 1 && s.shield === false && s.energy >= 69,
  `energy=${s.energy} shielded=${s.shieldedLosses}`);

// ---- 5) big crash opens ENCORE; drum hitting 100: BLOWOUT -20%; ENCORE x3 comeback ----
await reset();
await comment('Ava', 'dance!');
await comment('Ben', 'dance!');
s = await gift('Ava', 999); // energy ~45, drum 24
s = await gift('Ava', 999); // energy ~70 peak, drum 42
check('setup: peak ~70, drum 42, no encore yet',
  s.peakEnergy >= 68 && s.drum === 42 && s.encore === null,
  `energy=${s.energy} peak=${s.peakEnergy} drum=${s.drum}`);
await chargers('ChargerC', 20); // drum 42 + 60 = 102 unspent -> blowout -20
s = await state();
check('drum hitting 100 unspent: BLOWOUT drops energy ~50, drum 0, ENCORE comeback opens at 0/3',
  s.blowouts === 1 && s.drum === 0 && s.blowoutActive === true &&
  s.energy >= 47 && s.energy <= 52 && s.encore === 0,
  `energy=${s.energy} peak=${s.peakEnergy} encore=${s.encore}`);
await page.screenshot({ path: path.join(OUT, '049-encore.png') });
await emit([{ type: 'comment', name: 'W1', text: 'ENCORE' },
  { type: 'comment', name: 'W2', text: 'ENCORE' }, { type: 'comment', name: 'W2', text: 'ENCORE' }]); // duplicate
s = await state();
check('ENCORE x2 distinct (duplicate ignored): still open at 2/3',
  s.encore === 2 && s.encoreSaves === 0, `encore=${s.encore}`);
await comment('W3', 'ENCORE');
s = await state();
check('3rd ENCORE brings the band back: +25% energy (~75), crew +10 XP, comeback spent',
  s.encoreSaves === 1 && s.encore === null && s.encoreUsed === true &&
  s.energy >= 72 && s.energy <= 78 && s.crew.W1.xp === 10 && s.crew.W1.rank === 1,
  `saves=${s.encoreSaves} energy=${s.energy}`);
await chargers('ChargerD', 34); // second blowout same song: -20 again
s = await state();
check('second crash before recovery: ENCORE does not reopen (once per crash)',
  s.blowouts === 2 && s.encore === null && s.encoreSaves === 1 && s.energy >= 50 && s.energy <= 58,
  `energy=${s.energy} peak=${s.peakEnergy} encore=${s.encore}`);

// ---- 6) MONSOON RAIN vs UMBRELLA x3, then expiry penalty ----
await reset();
await comment('Ava', 'dance!');
await comment('Ben', 'dance!');
s = await gift('Ava', 999); // energy ~45
await comment('Chaos1', 'RAIN');
s = await state();
check('RAIN summons monsoon: hazard on, UMBRELLA open at 0/3, caller tally up',
  s.rainActive === true && s.rains === 1 && s.umbrella === 0 && s.topRainCaller.name === 'Chaos1',
  `rains=${s.rains} umbrella=${s.umbrella} energy=${s.energy}`);
await page.screenshot({ path: path.join(OUT, '049-hazard.png') });
await comment('Chaos2', 'RAIN'); // active / 20s cooldown
s = await state();
check('second RAIN inside cooldown is a no-op', s.rains === 1, `rains=${s.rains}`);
await emit([{ type: 'comment', name: 'L1', text: 'UMBRELLA' },
  { type: 'comment', name: 'L2', text: 'UMBRELLA' }, { type: 'comment', name: 'L2', text: 'UMBRELLA' }]); // duplicate
s = await state();
check('UMBRELLA x2 distinct (duplicate ignored): rain still falling at 2/3',
  s.umbrella === 2 && s.umbrellaWins === 0 && s.rainActive === true,
  `umbrella=${s.umbrella} active=${s.rainActive}`);
await comment('L3', 'UMBRELLA');
s = await state();
check('3rd UMBRELLA rides out the monsoon: +8% energy (~53), umbrella crew +5 XP',
  s.umbrellaWins === 1 && s.umbrella === null && s.rainActive === false &&
  s.energy >= 50 && s.energy <= 56 && s.crew.L1.xp === 5,
  `wins=${s.umbrellaWins} energy=${s.energy}`);
await reset();
await comment('Ava', 'dance!');
s = await gift('Ava', 999); // energy ~45
await comment('Chaos1', 'RAIN');
s = await state();
check('expiry setup: rain active at energy ~45', s.rainActive === true && s.energy >= 42,
  `energy=${s.energy}`);
await page.waitForTimeout(10600); // 10s umbrella window lapses
s = await state();
check('rain expiry: floor soaked -20% (energy <=28 after decay), rainWins 1, hazard cleared',
  s.rainWins === 1 && s.rainActive === false && s.umbrella === null && s.energy <= 28,
  `rainWins=${s.rainWins} energy=${s.energy}`);
await comment('Late1', 'UMBRELLA');
s = await state();
check('UMBRELLA after expiry is a no-op', s.umbrellaWins === 0 && !s.crew.Late1,
  `umbrellaWins=${s.umbrellaWins}`);

// ---- 7) Fair Crew XP persists in localStorage across reload; reset clears it ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ava 21 XP on top), drum fresh, energy 20',
  s.topCrew && s.topCrew.name === 'Ava' && s.topCrew.xp === 21 && s.drum === 0 && s.energy === 20,
  `topCrew=${JSON.stringify(s.topCrew)} drum=${s.drum} energy=${s.energy}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('049-ramwong-fair-fair-crew'));
check('reset clears crew + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 8) celebration guard: 100% energy, depth triggers no-op, then DRUM works ----
await comment('Ava', 'dance!'); // drum 3
s = await gift('Ava', 999); // energy ~45, drum 21
s = await gift('Ava', 999); // ~70, drum 39
s = await gift('Ava', 999); // ~95, drum 57
s = await gift('Ava', 999); // 100 -> celebration, drum 75
check('celebration at 100% energy: celebrating, drum 75 banked in DRUM window, no gold yet',
  s.celebrating === true && s.energy === 100 && s.drum === 75 && s.goldPending === 0,
  `celebrating=${s.celebrating} energy=${s.energy} drum=${s.drum}`);
await emit([{ type: 'comment', name: 'Uma', text: 'DRUM' },
  { type: 'comment', name: 'Eve', text: 'GOLD' }]);
s = await state();
await page.screenshot({ path: path.join(OUT, '049-celebration.png') });
check('celebration guard: DRUM/GOLD are no-ops (drum/energy frozen, no XP)',
  s.celebrating === true && s.drums === 0 && s.goldClaimed === 0 && s.drum === 75 &&
  s.energy === 100 && !s.crew.Uma,
  `celebrating=${s.celebrating} drum=${s.drum} energy=${s.energy}`);
for (let i = 0; i < 40 && s.celebrating; i++) { await page.waitForTimeout(250); s = await state(); }
check('celebration settles at 60% energy, peak re-based (no instant encore)',
  s.celebrating === false && s.energy >= 58 && s.energy <= 61 && s.encore === null,
  `energy=${s.energy} peak=${s.peakEnergy} encore=${s.encore}`);
await comment('Uma', 'DRUM'); // drum still 75 in window
s = await state();
check('DRUM fires after celebration: +15% energy (~75), drum spent, Uma 10 XP',
  s.drums === 1 && s.drum === 0 && s.energy >= 72 && s.crew.Uma.xp === 10,
  `drums=${s.drums} energy=${s.energy}`);

// ---- 9) flood ----
await reset();
const flood = [];
const texts = ['hello', 'LANTERN', 'GARLAND', 'DRUM', 'UMBRELLA', 'ENCORE', 'GOLD', 'RAIN', 'song Lotus Bloom', 'dance!'];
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
check('flood survived, caps hold, depth state sane (drum 81, no drum/blowout/rain, vote 2-2, 24 dancers, Lotus x2)',
  s.totalGifts === 3 && s.drum === 81 && s.drums === 0 && s.blowouts === 0 &&
  s.goldPending === 0 && Object.keys(s.crew).length === 11 &&
  s.lanternVotes === 2 && s.garlandVotes === 2 && s.mode === null && s.rains === 0 &&
  s.dancers === 24 && s.requests.length === 1 && s.requests[0].count === 2 &&
  s.energy >= 54 && s.energy <= 63 && s.crew.Fan5.xp === 20 && s.crew.Fan0.xp === 9,
  `gifts=${s.totalGifts} drum=${s.drum} crew=${Object.keys(s.crew).length} dancers=${s.dancers} energy=${s.energy}`);
await page.screenshot({ path: path.join(OUT, '049-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '049-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-049: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
