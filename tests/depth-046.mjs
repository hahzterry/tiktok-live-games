// Depth proof for 046-midnight-manor: node tests/depth-046.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (MOONLIGHT charge FLARE 60-99 +10% lamp/blinded Warden /
// 100 BLACKOUT -8% lamp, SNEAK/BLAZE first-to-3 pace vote, BAT SWARM vs
// HUSH x3 + expiry dim, REVIVE x3 comeback after a blackout slump, GOLDEN
// KEY claim every 5 gifts, Lamp Crew XP ranks persisted in localStorage),
// normal join/gift flow unchanged, 0 pageerrors, screenshots
// tests/screenshots/depth/046-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/046-midnight-manor/classic.html?sim=1`;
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
  await page.waitForTimeout(300); // queue gap 200ms + run
  return state();
}
const reset = async () => { await page.evaluate(() => window.__tiklive.reset()); await page.waitForTimeout(250); };
const lamp = (s, i) => s.lamps[i].progress;

// ---- 1) idle defaults + one compact strip, scene not shrunk (was 1435px) ----
let s = await state();
check('idle defaults: moon 0, no votes/mode, no hazard/revive/key/crew, periodic swarm armed',
  s.moon === 0 && s.flares === 0 && s.sneakVotes === 0 && s.blazeVotes === 0 && s.mode === null &&
  s.keysPending === 0 && s.revive === null && s.topCrew === null && s.phase === 'lobby' &&
  s.hazards === 0 && s.hazardInMs > 0 && s.hazardInMs <= 50000 && s.catchIntervalMs === 9000,
  `moon=${s.moon} mode=${s.mode} hazardInMs=${s.hazardInMs}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#mm-header'), scene: r('#mm-scene'),
    cta: document.getElementById('mm-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above scene, scene >=1435px (not shrunk)',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1435,
  JSON.stringify(rects));
check('CTA teaches FLARE/HUSH/KEY/REVIVE',
  /FLARE/.test(rects.cta) && /HUSH/.test(rects.cta) && /KEY/.test(rects.cta) && /REVIVE/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '046-idle.png') });

// ---- 2) normal join + gift unchanged; depth words with nothing active are no-ops ----
await reset();
await comment('Ava', 'hello manor!');
await page.waitForTimeout(200);
s = await state();
check('normal comment: joins survivor, +1 XP, +3 moonlight',
  s.survivors.includes('Ava') && s.crew.Ava.xp === 1 && s.moon === 3 && s.mode === null,
  `survivors=${s.survivors} moon=${s.moon}`);
await comment('Ben', 'FLARE');   // moon under 60
await comment('Cleo', 'HUSH');   // no swarm
await comment('Dan', 'REVIVE');  // no comeback open
await comment('Eve', 'KEY');     // no golden key pending
await comment('Finn', 'BATS');   // lobby: swarm cannot start
await page.waitForTimeout(300);
s = await state();
check('FLARE/HUSH/REVIVE/KEY/BATS with nothing active: no-op, no XP/join, moon untouched',
  s.flares === 0 && s.hushWins === 0 && s.reviveSaves === 0 && s.keysClaimed === 0 && s.hazards === 0 &&
  s.moon === 3 && s.survivors.length === 1 &&
  !s.crew.Ben && !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve && !s.crew.Finn,
  `moon=${s.moon} survivors=${s.survivors}`);
await comment('Gina', 'flare please'); // exact-word only: normal comment, joins
await page.waitForTimeout(200);
s = await state();
check('"flare please" is not a command: Gina joins, moon 6',
  s.survivors.includes('Gina') && s.moon === 6 && s.crew.Gina.xp === 1,
  `survivors=${s.survivors} moon=${s.moon}`);
s = await gift('Zoe', 10); // small gift
check('small gift unchanged: +5% lamp, +8 moon (14), Zoe +5 XP',
  lamp(s, 0) === 5 && s.moon === 14 && s.crew.Zoe.xp === 5 && s.keysPending === 0,
  `lamp=${lamp(s, 0)} moon=${s.moon}`);

// ---- 3) SNEAK/BLAZE vote: switchable, first to 3 sets pace; mode effects ----
await reset();
await comment('Ava', 'joining the hall'); // survivor stops ambient lamp drift
await comment('Ben', 'SNEAK');
await comment('Cleo', 'blaze'); // case-insensitive
await comment('Dave', 'SNEAK');
await page.waitForTimeout(200);
s = await state();
check('SNEAK leading 2-1 but under 3: no pace yet, voters +2 XP',
  s.mode === null && s.sneakVotes === 2 && s.blazeVotes === 1 && s.crew.Ben.xp === 2,
  `mode=${s.mode} votes=${s.sneakVotes}-${s.blazeVotes}`);
await comment('Dave', 'BLAZE'); // switch sides
await page.waitForTimeout(200);
s = await state();
check('switching flips it 1-2: still no pace, no double XP',
  s.mode === null && s.sneakVotes === 1 && s.blazeVotes === 2 && s.crew.Dave.xp === 2,
  `votes=${s.sneakVotes}-${s.blazeVotes}`);
await comment('Dave', 'BLAZE'); // duplicate vote
await page.waitForTimeout(200);
s = await state();
check('duplicate vote is a no-op', s.blazeVotes === 2 && s.crew.Dave.xp === 2,
  `votes=${s.sneakVotes}-${s.blazeVotes}`);
await comment('Eve', 'BLAZE'); // third blaze vote
await page.waitForTimeout(200);
s = await state();
check('first to 3: BLAZE pace on for ~45s, votes reset, catch interval 5850 (0.65x)',
  s.mode === 'blaze' && s.sneakVotes === 0 && s.blazeVotes === 0 && s.modeRemainingMs > 40000 &&
  s.catchIntervalMs === 5850,
  `mode=${s.mode} remaining=${s.modeRemainingMs} catch=${s.catchIntervalMs}`);
const lampBeforeBlaze = lamp(s, 0); // ambient may have added ~1% pre-join
s = await gift('Zoe', 10); // small gift under BLAZE
check('BLAZE: small gift +8% lamp (x1.5, not +5), moon 11',
  lamp(s, 0) === lampBeforeBlaze + 8 && s.moon === 11, `lamp=${lamp(s, 0)} moon=${s.moon}`);
await comment('Frank', 'SNEAK');
await comment('Gina', 'SNEAK');
await comment('Hana', 'SNEAK');
await page.waitForTimeout(200);
s = await state();
check('fresh vote first to 3: SNEAK replaces BLAZE, catch interval 13500 (1.5x)',
  s.mode === 'sneak' && s.modeRemainingMs > 40000 && s.catchIntervalMs === 13500,
  `mode=${s.mode} catch=${s.catchIntervalMs}`);
const lampBeforeSneak = lamp(s, 0);
s = await gift('Liam', 10); // small gift under SNEAK
check('SNEAK: small gift +2% lamp (halved), moon 19',
  lamp(s, 0) === lampBeforeSneak + 2 && s.moon === 19, `lamp=${lamp(s, 0)} moon=${s.moon}`);

// ---- 4) moonlight: charge to 61, FLARE +10%/blinded; GOLDEN KEY at 5th gift ----
await reset();
await comment('Ava', 'in the hall'); // moon 3
s = await gift('Zoe', 999);    // large: lamp 1 lit, moon 21
check('large gift: lamp 1 lit, +18 moon, Zoe promoted Lamp Tender (20 XP), no key yet',
  s.lamps[0].lit && s.moon === 21 && s.crew.Zoe.xp === 20 && s.crew.Zoe.rank === 1 && s.keysPending === 0,
  `moon=${s.moon} lamps=${JSON.stringify(s.lamps)}`);
s = await gift('Ethan', 199);  // medium: lamp2 15, moon 33
s = await gift('Ruby', 199);   // medium: lamp2 30, moon 45
s = await gift('Kai', 10);     // small: lamp2 35, moon 53
s = await gift('Leo', 10);     // small: lamp2 40, moon 61, 5th gift -> KEY
check('moonlight charged to 61, lamp2 40%, 5th gift drops GOLDEN KEY',
  s.moon === 61 && lamp(s, 1) === 40 && s.keysPending === 1 && s.totalGifts === 5,
  `moon=${s.moon} lamp2=${lamp(s, 1)} keys=${s.keysPending}`);
const stripDom = await page.evaluate(() => ({
  moon: document.getElementById('d-moon').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows FLARE ready/vote/KEY pending/rank',
  /FLARE 61!/.test(stripDom.moon) && /SNEAK 0/.test(stripDom.vote) &&
  /KEY ×1/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '046-feature.png') });
await comment('Uma', 'FLARE');
await page.waitForTimeout(200);
s = await state();
check('FLARE at 61: +10% lamp2 (50), moon spent, Warden blinded, Uma Lamp Tender (10 XP)',
  s.flares === 1 && s.moon === 0 && lamp(s, 1) === 50 && s.blindedActive === true &&
  s.crew.Uma.xp === 10 && s.crew.Uma.rank === 1,
  `flares=${s.flares} lamp2=${lamp(s, 1)} blinded=${s.blindedActive}`);
await comment('Vic', 'KEY');
await page.waitForTimeout(200);
s = await state();
check('KEY claims golden key: +8% lamp2 (58), Vic Lamp Tender (15 XP)',
  s.keysClaimed === 1 && s.keysPending === 0 && lamp(s, 1) === 58 &&
  s.crew.Vic.xp === 15 && s.crew.Vic.rank === 1,
  `claimed=${s.keysClaimed} lamp2=${lamp(s, 1)}`);
await comment('Vic', 'KEY'); // nothing left
await page.waitForTimeout(200);
s = await state();
check('second KEY is a no-op', s.keysClaimed === 1 && s.crew.Vic.xp === 15, `claimed=${s.keysClaimed}`);

// ---- 5) moonlight hitting 100: BLACKOUT -8%, REVIVE x3 comeback ----
await reset();
await comment('Ava', 'in the hall'); // moon 3
s = await gift('Ethan', 199);  // lamp 15, moon 15
s = await gift('Ruby', 199);   // lamp 30 = peak, moon 27
const chargers = [];
for (let i = 0; i < 24; i++) chargers.push({ type: 'comment', name: 'Charger' + i, text: 'charge it' });
await emit(chargers); // moon 27 + 72 = 99
await page.waitForTimeout(200);
s = await state();
const peakLamp = s.peak; // 30 + any pre-join ambient drift
check('moonlight at 99 (sweet-window edge), lamp = peak (~30), no blackout yet',
  s.moon === 99 && lamp(s, 0) === peakLamp && peakLamp >= 30 && s.blackouts === 0,
  `moon=${s.moon} lamp=${lamp(s, 0)} peak=${s.peak}`);
await comment('Burst1', 'one more'); // moon 102 unspent -> blackout
await page.waitForTimeout(200);
s = await state();
check('moonlight hitting 100 unspent: BLACKOUT, moon 0, -8% lamp, REVIVE comeback opens',
  s.blackouts === 1 && s.moon === 0 && s.blackoutActive === true && lamp(s, 0) === peakLamp - 8 && s.revive === 0,
  `blackouts=${s.blackouts} lamp=${lamp(s, 0)} revive=${s.revive}`);
const caughtBeforeRevive = s.caught.length; // a catch may land first: REVIVE then returns them (+5) instead of relight (+10)
await page.screenshot({ path: path.join(OUT, '046-comeback.png') });
await comment('W1', 'REVIVE');
await comment('W2', 'REVIVE');
await comment('W2', 'REVIVE'); // duplicate viewer
await page.waitForTimeout(200);
s = await state();
check('REVIVE x2 distinct (duplicate ignored): still open at 2/3',
  s.revive === 2 && s.reviveSaves === 0, `revive=${s.revive}`);
await comment('W3', 'REVIVE');
await page.waitForTimeout(200);
s = await state();
check('3rd REVIVE saves: returns caught survivor (+5%) or relights (+10%), crew +10 XP, comeback spent',
  s.reviveSaves === 1 && s.revive === null && s.reviveUsed === true &&
  (lamp(s, 0) === peakLamp + 2 || lamp(s, 0) === peakLamp - 3) && // relight +10, or caught-return +5 if a catch landed mid-REVIVE
  s.crew.W1.xp === 10 && s.crew.W1.rank === 1,
  `saves=${s.reviveSaves} lamp=${lamp(s, 0)}`);

// ---- 6) BAT SWARM vs HUSH x3, cooldown, expiry dim ----
await reset();
await comment('Ava', 'in the hall');
await comment('Liam', 'me too');
await comment('Maya', 'and me');
await comment('Noah', 'fourth survivor');
for (let i = 0; i < 4; i++) await comment('Hall' + i, 'more survivors'); // catch buffer for the long hazard waits
s = await gift('Giver1', 199); // lamp 15, speed boost covers first catch, Giver1 8 XP
for (let i = 0; i < 24 && s.phase !== 'playing'; i++) { await page.waitForTimeout(250); s = await state(); }
const lampAtRound = lamp(s, 0); // 15 + any pre-join ambient drift
check('round started (playing) with 8 survivors, lamp ~15',
  s.phase === 'playing' && s.survivors.length === 8 && lampAtRound >= 15,
  `phase=${s.phase} survivors=${s.survivors.length} lamp=${lamp(s, 0)}`);
await comment('Chaos1', 'BATS');
await page.waitForTimeout(200);
s = await state();
check('BATS summons a swarm in-round: hazard on, HUSH open, caller tally up',
  s.hazardActive === true && s.hazards === 1 && s.hush === 0 &&
  s.topHazardCaller.name === 'Chaos1',
  `hazards=${s.hazards} hush=${s.hush}`);
await page.screenshot({ path: path.join(OUT, '046-hazard.png') });
await comment('Chaos2', 'BATS'); // active / 16s cooldown
await page.waitForTimeout(200);
s = await state();
check('second BATS inside cooldown is a no-op', s.hazards === 1, `hazards=${s.hazards}`);
await comment('L1', 'HUSH');
await comment('L2', 'HUSH');
await comment('L2', 'HUSH'); // duplicate viewer
await page.waitForTimeout(200);
s = await state();
check('HUSH x2 distinct (duplicate ignored): swarm still raging at 2/3',
  s.hush === 2 && s.hushWins === 0 && s.hazardActive === true,
  `hush=${s.hush} active=${s.hazardActive}`);
const hazardAt = Date.now();
await comment('L3', 'HUSH');
await page.waitForTimeout(200);
s = await state();
check('3rd HUSH scatters the bats: +5% lamp, hush crew +5 XP',
  s.hushWins === 1 && s.hush === 0 && s.hazardActive === false && lamp(s, 0) === lampAtRound + 5 && s.crew.L1.xp === 5,
  `wins=${s.hushWins} lamp=${lamp(s, 0)}`);
// expiry: wait out the 16s summon cooldown, summon again, let it expire (12s)
const waitCd = 16500 - (Date.now() - hazardAt);
if (waitCd > 0) await page.waitForTimeout(waitCd);
await comment('Chaos1', 'BATS');
await page.waitForTimeout(200);
s = await state();
check('BATS after cooldown summons swarm #2', s.hazards === 2 && s.hazardActive === true,
  `hazards=${s.hazards} phase=${s.phase} survivors=${s.survivors.length}`);
await page.waitForTimeout(12800); // swarm expires un-hushed
s = await state();
check('swarm expiry: lamp dims -10%, hazard win tallied, round still live',
  s.hazardWins === 1 && s.hazardActive === false && lamp(s, 0) === lampAtRound - 5 && s.phase === 'playing',
  `hazardWins=${s.hazardWins} lamp=${lamp(s, 0)} phase=${s.phase} survivors=${s.survivors.length} caught=${s.caught.length}`);

// ---- 7) Lamp Crew XP persists in localStorage across reload; reset clears it ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Giver1 8 XP on top), moon fresh',
  s.topCrew && s.topCrew.name === 'Giver1' && s.topCrew.xp === 8 && s.moon === 0,
  `topCrew=${JSON.stringify(s.topCrew)} moon=${s.moon}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('046-midnight-manor-lamp-crew'));
check('reset clears crew + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 8) flood ----
const flood = [];
const texts = ['hello manor', 'SNEAK', 'BLAZE', 'FLARE', 'flare please', 'BATS', 'HUSH', 'REVIVE', 'KEY', 'join me'];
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
check('flood survived, caps hold, depth state sane (moon 94, no blackout, vote 2-2, lamp 1 lit)',
  s.totalGifts === 3 && s.moon === 94 && s.blackouts === 0 && s.keysPending === 0 &&
  s.sneakVotes === 2 && s.blazeVotes === 2 && s.mode === null && s.hazards === 0 &&
  s.lampsLit === 1 && s.survivors.length >= 6 && (s.phase === 'lobby' || s.phase === 'playing'),
  `gifts=${s.totalGifts} moon=${s.moon} survivors=${s.survivors.length} phase=${s.phase} lamps=${JSON.stringify(s.lamps)}`);
await page.screenshot({ path: path.join(OUT, '046-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '046-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-046: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
