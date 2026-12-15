// Depth proof for 040-love-stage: node tests/depth-040.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (CUPID SPARK 60+ KISS +15 match banked between dates / 100
// AWKWARD SILENCE -12, CANDLE/KARAOKE first-to-3 vibe vote, periodic EX vs
// DOOR x3, CHANCE x3 comeback at meter <=20, GOLDEN ROSE every 5 gifts,
// Cupid Crew XP ranks persisted in localStorage), normal DATE/comment flow
// unchanged, 0 pageerrors, screenshots tests/screenshots/depth/040-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/040-love-stage/?sim=1`;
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

// ---- 1) idle defaults + one compact strip, scene not shrunk (was 1462px) ----
let s = await state();
check('idle defaults: spark 0, no votes/mode, no ex/chance/rose/crew, periodic ex armed',
  s.spark === 0 && s.kisses === 0 && s.candleVotes === 0 && s.karaokeVotes === 0 && s.mode === null &&
  s.rosesPending === 0 && s.chance === null && s.topCrew === null && s.phase === 'idle' && s.exs === 0 &&
  s.exInMs > 0 && s.exInMs <= 50000,
  `spark=${s.spark} mode=${s.mode} exInMs=${s.exInMs}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#ls-header'), scene: r('#ls-stage-wrap'),
    cta: document.getElementById('ls-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above scene, scene >=1462px (not shrunk)',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1462,
  JSON.stringify(rects));
check('rotating prompt teaches KISS/DOOR', /KISS/.test(rects.cta) && /DOOR/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '040-idle.png') });

// ---- 2) normal comment unchanged; depth words with nothing active are no-ops ----
await comment('Ava', 'hello studio!');
await page.waitForTimeout(300);
s = await state();
check('normal comment: audience seat, +1 XP, +3 spark, meter untouched',
  s.audience === 1 && s.crew.Ava.xp === 1 && s.spark === 3 && s.meter === 30 && s.mode === null,
  `aud=${s.audience} xp=${s.crew.Ava && s.crew.Ava.xp} spark=${s.spark}`);
await comment('Ben', 'KISS');    // spark under 60
await comment('Cleo', 'DOOR');   // no ex
await comment('Dan', 'CHANCE');  // no comeback open
await comment('Eve', 'ROSE');    // no rose pending
await comment('Finn', 'EX');     // no date on stage
await page.waitForTimeout(300);
s = await state();
check('KISS/DOOR/CHANCE/ROSE/EX with nothing active: no-op, no XP, spark untouched, still seated',
  s.kisses === 0 && s.doorWins === 0 && s.chanceSaves === 0 && s.rosesClaimed === 0 && s.exs === 0 &&
  s.spark === 3 && s.audience === 6 && !s.crew.Ben && !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve && !s.crew.Finn,
  `spark=${s.spark} aud=${s.audience}`);
await comment('Gina', 'kiss please'); // exact-word only: normal comment
await page.waitForTimeout(300);
s = await state();
check('"kiss please" is not a command: normal comment, spark 6',
  s.spark === 6 && s.crew.Gina.xp === 1, `spark=${s.spark}`);

// ---- 3) CANDLE/KARAOKE vote: switchable, first to 3 sets the vibe; KARAOKE likes x2 ----
await reset();
await comment('Ava', 'CANDLE');
await comment('Ben', 'karaoke'); // case-insensitive
await comment('Cleo', 'CANDLE');
await page.waitForTimeout(300);
s = await state();
check('CANDLE leading 2-1 but under 3: no vibe yet, voters +2 XP',
  s.mode === null && s.candleVotes === 2 && s.karaokeVotes === 1 && s.crew.Ava.xp === 2,
  `mode=${s.mode} votes=${s.candleVotes}-${s.karaokeVotes}`);
await comment('Cleo', 'KARAOKE'); // switch sides
await page.waitForTimeout(300);
s = await state();
check('switching flips it 1-2: still no vibe, no double XP',
  s.mode === null && s.candleVotes === 1 && s.karaokeVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.candleVotes}-${s.karaokeVotes}`);
await comment('Cleo', 'KARAOKE'); // duplicate vote
await page.waitForTimeout(300);
s = await state();
check('duplicate vote is a no-op', s.karaokeVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.candleVotes}-${s.karaokeVotes}`);
await comment('Dave', 'KARAOKE'); // third karaoke vote
await page.waitForTimeout(300);
s = await state();
check('first to 3: KARAOKE vibe on for ~45s, votes reset',
  s.mode === 'karaoke' && s.candleVotes === 0 && s.karaokeVotes === 0 && s.modeRemainingMs > 40000,
  `mode=${s.mode} remaining=${s.modeRemainingMs}`);
await comment('Eve', 'DATE');
await comment('Frank', 'DATE');
await page.waitForTimeout(300);
s = await state();
check('DATE volunteers still take the seats (intro, meter 30)',
  s.phase === 'intro' && s.daters[0] === 'Eve' && s.daters[1] === 'Frank' && s.meter === 30,
  `phase=${s.phase} daters=${JSON.stringify(s.daters)} meter=${s.meter}`);
await emit([{ type: 'like', name: 'Maya', count: 10 }]);
await page.waitForTimeout(800); // like batch 500ms
s = await state();
check('KARAOKE vibe: 10 likes = +20 match (x2), +1 spark',
  s.meter >= 49 && s.spark === 1, `meter=${s.meter} spark=${s.spark}`);

// ---- 4) spark: charge to 69, KISS banks +15; 100 awkward; GOLDEN ROSE at 5th gift ----
await reset();
s = await gift('Zoe', 199); // medium: +8 XP, +12 spark
check('medium gift: +12 spark, Zoe +8 XP, no rose yet',
  s.spark === 12 && s.crew.Zoe.xp === 8 && s.rosesPending === 0,
  `spark=${s.spark} zoe=${JSON.stringify(s.crew.Zoe)}`);
for (let i = 1; i <= 3; i++) s = await gift('Railer' + i, 10); // small, +8 spark each
await emit([{ type: 'follow', name: 'Omar' }]); // +8 spark
await page.waitForTimeout(300);
await emit([{ type: 'like', name: 'Maya', count: 500 }]); // +25 spark
s = await state();
check('spark charged to 69 (medium 12 + smalls 24 + follow 8 + likes 25), Omar +5 XP',
  s.spark === 69 && s.totalGifts === 4 && s.crew.Omar.xp === 5,
  `spark=${s.spark} gifts=${s.totalGifts}`);
const stripDom = await page.evaluate(() => ({
  spark: document.getElementById('d-spark').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows KISS READY/vote/rose progress/rank',
  /KISS 69!/.test(stripDom.spark) && /CANDLE 0/.test(stripDom.vote) &&
  /rose 4\/5/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '040-feature.png') });
await comment('Uma', 'KISS');
s = await state();
check('KISS at 69 between dates: +15 banked, spark spent, Uma promoted Matchmaker (10 XP)',
  s.kisses === 1 && s.spark === 0 && s.banked === 15 && s.crew.Uma.xp === 10 && s.crew.Uma.rank === 1,
  `kisses=${s.kisses} banked=${s.banked}`);
// overcharge in one synchronous batch: likes 25x3, large gift 18 (5th gift
// drops the golden rose), likes 25 = 118 -> awkward silence eats 12 banked
await emit([
  { type: 'like', name: 'Maya', count: 500 },
  { type: 'like', name: 'Maya', count: 500 },
  { type: 'like', name: 'Maya', count: 500 },
  { type: 'gift', name: 'Ethan', coins: 999 },
  { type: 'like', name: 'Maya', count: 500 },
]);
s = await state();
check('spark hitting 100 unspent: AWKWARD SILENCE, spark 0, banked 15-12=3, Ethan 20 XP, GOLDEN ROSE at 5th gift',
  s.awkward === 1 && s.spark === 0 && s.awkwardActive === true && s.banked === 3 &&
  s.crew.Ethan.xp === 20 && s.rosesPending === 1,
  `awkward=${s.awkward} banked=${s.banked} roses=${s.rosesPending} gifts=${s.totalGifts}`);
await comment('Vic', 'ROSE');
s = await state();
check('ROSE claims golden rose: +10 banked (13), Vic Matchmaker (15 XP)',
  s.rosesClaimed === 1 && s.rosesPending === 0 && s.banked === 13 &&
  s.crew.Vic.xp === 15 && s.crew.Vic.rank === 1,
  `claimed=${s.rosesClaimed} banked=${s.banked}`);
await comment('Vic', 'ROSE'); // nothing left
await page.waitForTimeout(300);
s = await state();
check('second ROSE is a no-op', s.rosesClaimed === 1 && s.crew.Vic.xp === 15, `claimed=${s.rosesClaimed}`);

// ---- 5) banked bonus lands on the date; EX vs DOOR x3; CHANCE x3 comeback ----
await comment('Ava', 'DATE');
await comment('Liam', 'DATE');
await page.waitForTimeout(300);
s = await state();
check('next date starts at 30+13 banked = 43, bank spent',
  s.phase === 'intro' && s.meter === 43 && s.banked === 0,
  `phase=${s.phase} meter=${s.meter} banked=${s.banked}`);
await comment('Chaos1', 'EX');
await page.waitForTimeout(300);
s = await state();
check('EX walks in: hazard on, DOOR open, ex-caller tally up',
  s.exActive === true && s.exs === 1 && s.door === 0 && s.topExCaller.name === 'Chaos1',
  `exs=${s.exs} door=${s.door}`);
await page.screenshot({ path: path.join(OUT, '040-ex.png') });
await comment('Chaos2', 'EX'); // active / 20s cooldown
await page.waitForTimeout(300);
s = await state();
check('second EX inside cooldown is a no-op', s.exs === 1, `exs=${s.exs}`);
await comment('L1', 'DOOR');
await comment('L2', 'DOOR');
await comment('L2', 'DOOR'); // duplicate viewer
await page.waitForTimeout(300);
s = await state();
check('DOOR x2 distinct (duplicate ignored): ex still on stage at 2/3',
  s.door === 2 && s.doorWins === 0 && s.exActive === true,
  `door=${s.door} active=${s.exActive}`);
const meterBeforeDoor = s.meterExact;
await comment('L3', 'DOOR');
await page.waitForTimeout(300);
s = await state();
check('3rd DOOR shows the ex out: +5 match, door crew +5 XP',
  s.doorWins === 1 && s.door === 0 && s.exActive === false && s.crew.L1.xp === 5 &&
  s.meterExact >= meterBeforeDoor + 4,
  `wins=${s.doorWins} meter=${s.meterExact} (was ${meterBeforeDoor})`);
// wait for dating, then three awkward silences (34 fresh comments each =
// spark 99 then overcharge) drag the meter to <=20 and open the comeback
for (let i = 0; i < 40 && s.phase !== 'dating'; i++) { await page.waitForTimeout(250); s = await state(); }
check('date reaches dating phase', s.phase === 'dating', `phase=${s.phase} meter=${s.meterExact}`);
for (let round = 0; round < 3; round++) {
  const batch = [];
  for (let i = 0; i < 34; i++) batch.push({ type: 'comment', name: 'Charger' + round + '_' + i, text: 'charge it' });
  await emit(batch);
}
s = await state();
check('three awkward silences fade the meter to <=20: CHANCE comeback opens',
  s.awkward === 4 && s.meterExact <= 20 && s.chance === 0,
  `awkward=${s.awkward} meter=${s.meterExact} chance=${s.chance}`);
await page.screenshot({ path: path.join(OUT, '040-chance.png') });
await comment('W1', 'CHANCE');
await comment('W2', 'CHANCE');
await comment('W2', 'CHANCE'); // duplicate viewer
await page.waitForTimeout(300);
s = await state();
check('CHANCE x2 distinct (duplicate ignored): still open at 2/3',
  s.chance === 2 && s.chanceSaves === 0, `chance=${s.chance}`);
const meterBeforeChance = s.meterExact;
await comment('W3', 'CHANCE');
s = await state();
check('3rd CHANCE saves the couple: +12 match, crew +10 XP, comeback spent',
  s.chanceSaves === 1 && s.chance === null && s.meterExact >= meterBeforeChance + 11 &&
  s.crew.W1.xp === 10 && s.crew.W1.rank === 1,
  `saves=${s.chanceSaves} meter=${s.meterExact} (was ${meterBeforeChance})`);

// ---- 6) Cupid Crew XP persists in localStorage across reload; reset clears it ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ethan 20 XP on top), spark/meter fresh',
  s.topCrew && s.topCrew.name === 'Ethan' && s.topCrew.xp === 20 && s.spark === 0 && s.meter === 30,
  `topCrew=${JSON.stringify(s.topCrew)} spark=${s.spark}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('040-love-stage-cupid-crew'));
check('reset clears crew + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 7) CANDLE vibe slows meter decay ----
await comment('Ava', 'CANDLE');
await comment('Ben', 'CANDLE');
await comment('Cleo', 'CANDLE');
await page.waitForTimeout(300);
s = await state();
check('first to 3: CANDLE vibe on', s.mode === 'candle', `mode=${s.mode}`);
await comment('Eve', 'DATE');
await comment('Frank', 'DATE');
for (let i = 0; i < 40 && s.phase !== 'dating'; i++) { await page.waitForTimeout(250); s = await state(); }
const m0 = s.meterExact;
await page.waitForTimeout(2000);
s = await state();
const drop = m0 - s.meterExact;
check('CANDLE vibe: decay ~0.15/s over 2s (drop 0.1-0.55, vs 0.8 unlit)',
  s.phase === 'dating' && drop > 0.1 && drop < 0.55, `drop=${drop.toFixed(2)} meter=${s.meterExact}`);

// ---- 8) flood ----
await reset();
const flood = [{ type: 'comment', name: 'DateA', text: 'DATE' }, { type: 'comment', name: 'DateB', text: 'DATE' }];
const texts = ['hello studio', 'CANDLE', 'KARAOKE', 'KISS', 'kiss please', 'EX', 'DOOR', 'CHANCE', 'ROSE', 'DATE'];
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
check('flood survived, caps hold, depth state sane (spark 88, no awkward, date running)',
  s.totalGifts === 3 && s.spark === 88 && s.awkward === 0 && s.rosesPending <= 3 &&
  Object.keys(s.crew).length >= 9 && s.door === 2 && s.audience >= 22 && s.exs === 1,
  `gifts=${s.totalGifts} spark=${s.spark} crew=${Object.keys(s.crew).length} aud=${s.audience} phase=${s.phase} mode=${s.mode}`);
await page.screenshot({ path: path.join(OUT, '040-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '040-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-040: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
