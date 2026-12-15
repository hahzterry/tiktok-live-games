// Depth proof for 043-word-galaxy: node tests/depth-043.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (NOVA CHARGE 60-99 reveals 2 +5s / 100 BLACK HOLE hides a
// letter -4s, ORBIT/WARP first-to-3 course vote, periodic/summoned ECLIPSE
// blocking like/follow reveals vs SHINE x3, BEACON x3 comeback at <=6s and
// under half revealed, GOLDEN STAR every 5 gifts, Galaxy Crew XP ranks
// persisted in localStorage), normal guess flow unchanged, 0 pageerrors,
// screenshots tests/screenshots/depth/043-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/043-word-galaxy/?sim=1`;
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
  await page.waitForTimeout(260); // queue gap 200ms + run
  return state();
}
const reset = async () => { await page.evaluate(() => window.__tiklive.reset()); await page.waitForTimeout(250); };

// ---- 1) idle defaults + one compact strip, scene not shrunk (was 1541px) ----
let s = await state();
check('idle defaults: charge 0, no votes/mode, no eclipse/beacon/star/crew, periodic eclipse armed, CAT masked',
  s.charge === 0 && s.novas === 0 && s.orbitVotes === 0 && s.warpVotes === 0 && s.mode === null &&
  s.starsPending === 0 && s.beacon === null && s.topCrew === null && s.phase === 'playing' &&
  s.eclipses === 0 && s.masked === '___' && s.eclipseInMs > 0 && s.eclipseInMs <= 50000,
  `charge=${s.charge} mode=${s.mode} eclipseInMs=${s.eclipseInMs} masked=${s.masked}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#wg-header'), scene: r('#wg-scene'),
    cta: document.getElementById('wg-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above scene, scene >=1541px (not shrunk)',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1541,
  JSON.stringify(rects));
check('CTA teaches NOVA/SHINE', /NOVA/.test(rects.cta) && /SHINE/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '043-idle.png') });

// ---- 2) normal comment unchanged; depth words with nothing active are no-ops ----
await reset(); // fresh 12s word: idle screenshot ate into the beacon window
await comment('Ava', 'hello galaxy');
await page.waitForTimeout(300);
s = await state();
check('normal comment: +1 XP, +3 charge, word untouched',
  s.crew.Ava.xp === 1 && s.charge === 3 && s.revealedCount === 0 && s.mode === null,
  `xp=${s.crew.Ava && s.crew.Ava.xp} charge=${s.charge}`);
await comment('Ben', 'NOVA');    // charge under 60
await comment('Cleo', 'SHINE');  // no eclipse
await comment('Dan', 'BEACON');  // no comeback open
await comment('Eve', 'STAR');    // no star pending
await page.waitForTimeout(300);
s = await state();
check('NOVA/SHINE/BEACON/STAR with nothing active: no-op, no XP, charge untouched',
  s.novas === 0 && s.shineWins === 0 && s.beaconSaves === 0 && s.starsClaimed === 0 &&
  s.charge === 3 && !s.crew.Ben && !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve,
  `charge=${s.charge}`);
await comment('Finn', 'nova please'); // exact-word only: normal comment
await page.waitForTimeout(300);
s = await state();
check('"nova please" is not a command: normal comment, charge 6',
  s.charge === 6 && s.crew.Finn.xp === 1, `charge=${s.charge}`);

// ---- 3) ORBIT/WARP vote: switchable, first to 3 sets course; WARP doubles points ----
await reset();
await comment('Ava', 'ORBIT');
await comment('Ben', 'warp'); // case-insensitive
await comment('Cleo', 'ORBIT');
await page.waitForTimeout(300);
s = await state();
check('ORBIT leading 2-1 but under 3: no course yet, voters +2 XP',
  s.mode === null && s.orbitVotes === 2 && s.warpVotes === 1 && s.crew.Ava.xp === 2,
  `mode=${s.mode} votes=${s.orbitVotes}-${s.warpVotes}`);
await comment('Cleo', 'WARP'); // switch sides
await page.waitForTimeout(300);
s = await state();
check('switching flips it 1-2: still no course, no double XP',
  s.mode === null && s.orbitVotes === 1 && s.warpVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.orbitVotes}-${s.warpVotes}`);
await comment('Cleo', 'WARP'); // duplicate vote
await page.waitForTimeout(300);
s = await state();
check('duplicate vote is a no-op', s.warpVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.orbitVotes}-${s.warpVotes}`);
await comment('Dave', 'WARP'); // third warp vote
await page.waitForTimeout(300);
s = await state();
check('first to 3: WARP course on for ~45s, votes reset',
  s.mode === 'warp' && s.orbitVotes === 0 && s.warpVotes === 0 && s.modeRemainingMs > 40000,
  `mode=${s.mode} remaining=${s.modeRemainingMs}`);
await comment('Ivy', 'a'); // correct letter in CAT
await page.waitForTimeout(300);
s = await state();
check('WARP: correct letter reveals and scores double (+1 pt)',
  s.revealedCount === 1 && s.points.Ivy === 1,
  `revealed=${s.revealedCount} pts=${s.points.Ivy} masked=${s.masked}`);

// ---- 4) ORBIT course: likes reveal every 5 instead of 10 ----
await reset();
await comment('Ava', 'ORBIT');
await comment('Ben', 'ORBIT');
await comment('Cleo', 'ORBIT');
await page.waitForTimeout(300);
s = await state();
check('first to 3: ORBIT course on', s.mode === 'orbit', `mode=${s.mode}`);
await emit([{ type: 'like', name: 'Maya', count: 10 }]);
await page.waitForTimeout(800); // like batch 500ms
s = await state();
check('ORBIT: 10 likes reveal 2 letters (every 5), +1 charge',
  s.revealedCount === 2 && s.charge === 1 && s.phase === 'playing',
  `revealed=${s.revealedCount} charge=${s.charge} masked=${s.masked}`);

// ---- 5) charge to 69 by chat, NOVA sweet window; 100 black hole; golden star ----
await reset();
const chargers = [];
for (let i = 0; i < 23; i++) chargers.push({ type: 'comment', name: 'Charger' + i, text: 'charge it' });
await emit(chargers); // 23 x +3 charge, wrong guesses, no reveals
await page.waitForTimeout(300);
s = await state();
check('chat charged nova to 69, word still fully hidden',
  s.charge === 69 && s.revealedCount === 0, `charge=${s.charge} masked=${s.masked}`);
const stripDom = await page.evaluate(() => ({
  charge: document.getElementById('d-charge').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows NOVA READY/vote/star progress/rank',
  /NOVA 69!/.test(stripDom.charge) && /ORBIT 0/.test(stripDom.vote) &&
  /star 0\/5/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '043-feature.png') });
s = await state();
const remainBeforeNova = s.roundRemainingMs;
await comment('Uma', 'NOVA');
s = await state();
check('NOVA at 69: reveals 2 (last letter stays hidden), +5s, +0.5 pts, Uma Explorer (10 XP), charge spent',
  s.novas === 1 && s.charge === 0 && s.revealedCount === 2 && s.phase === 'playing' &&
  s.points.Uma === 0.5 && s.crew.Uma.xp === 10 && s.crew.Uma.rank === 1 &&
  s.roundRemainingMs > remainBeforeNova + 4000,
  `novas=${s.novas} revealed=${s.revealedCount} remain=${s.roundRemainingMs} (was ${remainBeforeNova})`);
// overcharge: 34 fresh comments = 99 then over the top
const over = [];
for (let i = 0; i < 34; i++) over.push({ type: 'comment', name: 'Over' + i, text: 'charge it' });
await emit(over);
await page.waitForTimeout(300);
s = await state();
check('charge hitting 100 unspent: BLACK HOLE re-covers a letter (2->1), charge 0',
  s.overloads === 1 && s.charge === 0 && s.overloadActive === true && s.revealedCount === 1,
  `overloads=${s.overloads} revealed=${s.revealedCount} masked=${s.masked}`);
// 5 small gifts: reveal the rest (round ends fully revealed), 5th drops golden star
for (let i = 1; i <= 5; i++) s = await gift('Gifter' + i, 10);
check('GOLDEN STAR pending at 5th gift, gifters +5 XP, charge 40 from gifts',
  s.starsPending === 1 && s.totalGifts === 5 && s.crew.Gifter1.xp === 5 && s.charge === 40,
  `stars=${s.starsPending} gifts=${s.totalGifts} charge=${s.charge} phase=${s.phase}`);
await comment('Vic', 'STAR');
s = await state();
check('STAR claims golden star: banked letter (or landed if intermission already ended), Vic Explorer (15 XP), +0.5 pts',
  s.starsClaimed === 1 && s.starsPending === 0 &&
  (s.bankedLetters === 1 || (s.phase === 'playing' && s.wordNumber === 2 && s.revealedCount >= 1)) &&
  s.crew.Vic.xp === 15 && s.crew.Vic.rank === 1 && s.points.Vic === 0.5,
  `claimed=${s.starsClaimed} banked=${s.bankedLetters} phase=${s.phase}`);
await comment('Vic', 'STAR'); // nothing left
await page.waitForTimeout(300);
s = await state();
check('second STAR is a no-op', s.starsClaimed === 1 && s.crew.Vic.xp === 15, `claimed=${s.starsClaimed}`);
for (let i = 0; i < 24 && !(s.phase === 'playing' && s.wordNumber === 2); i++) {
  await page.waitForTimeout(250); s = await state();
}
check('banked starlight lands on next word: 1 letter revealed, bank spent',
  s.phase === 'playing' && s.wordNumber === 2 && s.revealedCount >= 1 && s.bankedLetters === 0,
  `word=${s.wordNumber} revealed=${s.revealedCount} masked=${s.masked}`);

// ---- 6) ECLIPSE vs SHINE x3: blocks like/follow reveals, gifts would pierce ----
await reset();
await comment('Chaos1', 'ECLIPSE');
await page.waitForTimeout(300);
s = await state();
check('ECLIPSE summoned: hazard on, SHINE open, caller tally up',
  s.eclipseActive === true && s.eclipses === 1 && s.shine === 0 &&
  s.topEclipseCaller.name === 'Chaos1',
  `eclipses=${s.eclipses} shine=${s.shine}`);
await page.screenshot({ path: path.join(OUT, '043-eclipse.png') });
await comment('Chaos2', 'ECLIPSE'); // active / 20s cooldown
await page.waitForTimeout(300);
s = await state();
check('second ECLIPSE inside cooldown is a no-op', s.eclipses === 1, `eclipses=${s.eclipses}`);
await emit([{ type: 'like', name: 'Maya', count: 10 }]);
await page.waitForTimeout(800);
s = await state();
check('ECLIPSE blocks the like reveal (charge still +1)',
  s.revealedCount === 0 && s.charge === 1, `revealed=${s.revealedCount} charge=${s.charge}`);
await emit([{ type: 'follow', name: 'Omar' }]);
await page.waitForTimeout(300);
s = await state();
check('ECLIPSE blocks the follow reveal (Omar +5 XP, charge 9)',
  s.revealedCount === 0 && s.crew.Omar.xp === 5 && s.charge === 9,
  `revealed=${s.revealedCount} charge=${s.charge}`);
await comment('L1', 'SHINE');
await comment('L2', 'SHINE');
await comment('L2', 'SHINE'); // duplicate viewer
await page.waitForTimeout(300);
s = await state();
check('SHINE x2 distinct (duplicate ignored): eclipse still on at 2/3',
  s.shine === 2 && s.shineWins === 0 && s.eclipseActive === true,
  `shine=${s.shine} active=${s.eclipseActive}`);
const remainBeforeShine = s.roundRemainingMs;
await comment('L3', 'SHINE');
s = await state();
check('3rd SHINE burns eclipse off: +3s, shine crew +5 XP',
  s.shineWins === 1 && s.shine === 0 && s.eclipseActive === false && s.crew.L1.xp === 5 &&
  s.roundRemainingMs > remainBeforeShine + 2000,
  `wins=${s.shineWins} remain=${s.roundRemainingMs} (was ${remainBeforeShine})`);
await emit([{ type: 'follow', name: 'Luna' }]);
await page.waitForTimeout(300);
s = await state();
check('follow reveals again once eclipse is gone',
  s.revealedCount === 1, `revealed=${s.revealedCount} masked=${s.masked}`);

// ---- 7) BEACON x3 comeback: word fading at <=4s, under half revealed ----
await reset();
s = await state();
for (let i = 0; i < 44 && s.beacon === null && s.phase === 'playing'; i++) {
  await page.waitForTimeout(250); s = await state();
}
check('fading word opens BEACON comeback (<=6s left, nothing revealed)',
  s.beacon === 0 && s.roundRemainingMs <= 6000 && s.revealedCount === 0,
  `beacon=${s.beacon} remain=${s.roundRemainingMs}`);
await page.screenshot({ path: path.join(OUT, '043-beacon.png') });
await emit([
  { type: 'comment', name: 'W1', text: 'BEACON' },
  { type: 'comment', name: 'W2', text: 'BEACON' },
  { type: 'comment', name: 'W2', text: 'BEACON' }, // duplicate viewer
]);
s = await state();
check('BEACON x2 distinct (duplicate ignored): still open at 2/3',
  s.beacon === 2 && s.beaconSaves === 0, `beacon=${s.beacon}`);
await comment('W3', 'BEACON');
s = await state();
check('3rd BEACON saves the word: +8s, 1 letter revealed, crew +10 XP, comeback spent',
  s.beaconSaves === 1 && s.beacon === null && s.roundRemainingMs > 6000 &&
  s.revealedCount === 1 && s.crew.W1.xp === 10 && s.crew.W1.rank === 1,
  `saves=${s.beaconSaves} remain=${s.roundRemainingMs} revealed=${s.revealedCount}`);

// ---- 8) Galaxy Crew XP persists in localStorage across reload; reset clears it ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (10 XP on top), charge fresh',
  s.topCrew && s.topCrew.xp === 10 && s.charge === 0,
  `topCrew=${JSON.stringify(s.topCrew)} charge=${s.charge}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('043-word-galaxy-crew'));
check('reset clears crew + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 9) flood ----
const flood = [];
const texts = ['hello galaxy', 'ORBIT', 'WARP', 'NOVA', 'nova please', 'ECLIPSE', 'SHINE', 'BEACON', 'STAR', 'z'];
for (let i = 0; i < 20; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: texts[i % texts.length] });
await emit(flood);
s = await state();
check('flood comments: eclipse summoned, SHINE 2/3, votes tied 2-2',
  s.eclipses === 1 && s.shine === 2 && s.orbitVotes === 2 && s.warpVotes === 2,
  `eclipses=${s.eclipses} shine=${s.shine} votes=${s.orbitVotes}-${s.warpVotes}`);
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
check('flood survived, caps hold, depth state sane (charge 94, no overload)',
  s.totalGifts === 3 && s.charge === 94 && s.overloads === 0 && s.starsPending <= 3 &&
  Object.keys(s.crew).length >= 9 && s.eclipses === 1,
  `gifts=${s.totalGifts} charge=${s.charge} crew=${Object.keys(s.crew).length} phase=${s.phase} mode=${s.mode}`);
await page.screenshot({ path: path.join(OUT, '043-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '043-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-043: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
