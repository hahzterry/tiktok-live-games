// Depth proof for 047-great-sieges: node tests/depth-047.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (WAR DRUMS CHARGE 60-99 -8% wall / 100 MUTINY +8% repair,
// RAM/ARROWS first-to-3 war-plan vote, defenders' SORTIE vs SHIELD x3,
// RALLY x3 comeback after a mutiny repair slump, GOLDEN BANNER claim every
// 5 gifts, Siege Crew XP ranks persisted in localStorage), normal
// JOIN/comment/like/gift flow unchanged, 0 pageerrors, screenshots
// tests/screenshots/depth/047-*.png. Wall assertions are ranges: ambient
// damage ticks -0.15%/s underneath everything.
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
const URL1 = `http://127.0.0.1:${port}/games/047-great-sieges/?sim=1`;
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

// ---- 1) idle defaults + one compact strip, scene not shrunk (baseline 1456px) ----
let s = await state();
check('idle defaults: drums 0, no votes/mode, no sortie/rally/banner/crew, periodic sortie armed, timer paused',
  s.drums === 0 && s.charges === 0 && s.ramVotes === 0 && s.arrowsVotes === 0 && s.mode === null &&
  s.bannersPending === 0 && s.rally === null && s.topCrew === null && s.phase === 'siege' &&
  s.sorties === 0 && s.sortieInMs > 0 && s.sortieInMs <= 50000 && s.timerStarted === false && s.soldiers === 0,
  `drums=${s.drums} mode=${s.mode} sortieInMs=${s.sortieInMs}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#gs-header'), scene: r('#gs-scene'),
    cta: document.getElementById('gs-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above scene, scene >=1456px (not shrunk)',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1456,
  JSON.stringify(rects));
check('CTA teaches CHARGE/SHIELD', /CHARGE/.test(rects.cta) && /SHIELD/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '047-idle.png') });

// ---- 2) normal JOIN/comment/likes/gift unchanged (+ drums/XP on top) ----
await comment('Ava', 'JOIN');
await page.waitForTimeout(200);
s = await state();
check('JOIN: soldier in, timer started, +3 drums, +1 XP',
  s.soldiers === 1 && s.timerStarted === true && s.drums === 3 && s.crew.Ava.xp === 1,
  `soldiers=${s.soldiers} drums=${s.drums}`);
let before = s.wallExact;
await comment('Ben', 'push the ram!');
await page.waitForTimeout(200);
s = await state();
check('normal comment: -0.5% wall ram push, drums 6',
  before - s.wallExact > 0.4 && before - s.wallExact < 0.7 && s.drums === 6,
  `drop=${(before - s.wallExact).toFixed(2)} drums=${s.drums}`);
before = s.wallExact;
await emit([{ type: 'like', name: 'Noah', count: 20 }]);
await page.waitForTimeout(900); // like batch 500ms
s = await state();
check('20 likes: -1% wall, drums +2 = 8',
  before - s.wallExact > 0.9 && before - s.wallExact < 1.3 && s.drums === 8,
  `drop=${(before - s.wallExact).toFixed(2)} drums=${s.drums}`);
before = s.wallExact;
s = await gift('Zoe', 10); // small: arrow volley -4%
check('small gift: -4% wall, drums +8 = 16, Zoe +5 XP, no banner yet',
  before - s.wallExact > 3.9 && before - s.wallExact < 4.3 && s.drums === 16 &&
  s.crew.Zoe.xp === 5 && s.bannersPending === 0,
  `drop=${(before - s.wallExact).toFixed(2)} drums=${s.drums}`);

// ---- 3) depth words with nothing active are no-ops; exact-word only ----
await reset();
await comment('Ben', 'CHARGE');   // drums under 60
await comment('Cleo', 'SHIELD');  // no sortie
await comment('Dan', 'RALLY');    // no comeback open
await comment('Eve', 'BANNER');   // no banner pending
await comment('Finn', 'SORTIE');  // timer paused, wall full
await page.waitForTimeout(300);
s = await state();
check('CHARGE/SHIELD/RALLY/BANNER/SORTIE with nothing active: no-op, no XP, drums/wall untouched',
  s.charges === 0 && s.shieldWins === 0 && s.rallySaves === 0 && s.bannersClaimed === 0 && s.sorties === 0 &&
  s.drums === 0 && s.wallExact > 99 && Object.keys(s.crew).length === 0,
  `drums=${s.drums} wall=${s.wallExact.toFixed(2)} crew=${Object.keys(s.crew).length}`);
before = s.wallExact;
await comment('Gina', 'charge please'); // exact-word only: normal ram push
await page.waitForTimeout(200);
s = await state();
check('"charge please" is not a command: -0.5% wall, drums 3, +1 XP',
  before - s.wallExact > 0.4 && before - s.wallExact < 0.7 && s.drums === 3 && s.crew.Gina.xp === 1,
  `drop=${(before - s.wallExact).toFixed(2)} drums=${s.drums}`);

// ---- 4) RAM/ARROWS vote: switchable, first to 3 sets the plan; both effects ----
await reset();
await comment('Ava', 'RAM');
await comment('Ben', 'arrows'); // case-insensitive
await comment('Cleo', 'RAM');
await page.waitForTimeout(300);
s = await state();
check('RAM leading 2-1 but under 3: no plan yet, voters +2 XP',
  s.mode === null && s.ramVotes === 2 && s.arrowsVotes === 1 && s.crew.Ava.xp === 2,
  `mode=${s.mode} votes=${s.ramVotes}-${s.arrowsVotes}`);
await comment('Cleo', 'ARROWS'); // switch sides
await page.waitForTimeout(300);
s = await state();
check('switching ties it 1-2: still no plan, no double XP',
  s.mode === null && s.ramVotes === 1 && s.arrowsVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.ramVotes}-${s.arrowsVotes}`);
await comment('Cleo', 'ARROWS'); // duplicate vote
await page.waitForTimeout(300);
s = await state();
check('duplicate vote is a no-op', s.arrowsVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.ramVotes}-${s.arrowsVotes}`);
await comment('Dave', 'RAM');
await comment('Eve', 'RAM'); // third RAM vote
await page.waitForTimeout(300);
s = await state();
check('first to 3: RAM plan on for ~45s, votes reset',
  s.mode === 'ram' && s.ramVotes === 0 && s.arrowsVotes === 0 && s.modeRemainingMs > 40000,
  `mode=${s.mode} remaining=${s.modeRemainingMs}`);
before = s.wallExact;
await comment('Liam', 'heave!');
await page.waitForTimeout(200);
s = await state();
check('RAM plan: comment ram push -1% wall (x2, not -0.5), drums 3',
  before - s.wallExact > 0.9 && before - s.wallExact < 1.2 && s.drums === 3,
  `drop=${(before - s.wallExact).toFixed(2)} drums=${s.drums}`);
await comment('Frank', 'ARROWS');
await comment('Gina', 'ARROWS');
await comment('Hank', 'ARROWS');
await page.waitForTimeout(300);
s = await state();
check('fresh vote first to 3: ARROWS plan replaces RAM',
  s.mode === 'arrows' && s.modeRemainingMs > 40000, `mode=${s.mode}`);
before = s.wallExact;
s = await gift('Ivy', 10); // small gift under ARROWS: -6%
check('ARROWS plan: small gift -6% wall (x1.5, not -4), drums 11',
  before - s.wallExact > 5.9 && before - s.wallExact < 6.3 && s.drums === 11,
  `drop=${(before - s.wallExact).toFixed(2)} drums=${s.drums}`);

// ---- 5) war drums: charge to 62, CHARGE -8%; GOLDEN BANNER at 5th gift ----
await reset();
s = await gift('Zoe', 999); // large: +20 XP, +18 drums, -20% wall
check('large gift: +18 drums, wall ~80, Zoe +20 XP, no banner yet',
  s.drums === 18 && s.wallExact > 79 && s.wallExact < 80.2 && s.crew.Zoe.xp === 20 && s.bannersPending === 0,
  `drums=${s.drums} wall=${s.wallExact.toFixed(2)}`);
s = await gift('Ethan', 999);
s = await gift('Ruby', 999);
s = await gift('Railer1', 10); // small: +8 drums, -4% wall
check('drums charged to 62 (large x3 = 54 + small 8), wall ~36',
  s.drums === 62 && s.wallExact > 34.5 && s.wallExact < 36.5 && s.totalGifts === 4,
  `drums=${s.drums} wall=${s.wallExact.toFixed(2)} gifts=${s.totalGifts}`);
const stripDom = await page.evaluate(() => ({
  drums: document.getElementById('d-drums').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows CHARGE READY/vote/banner progress/rank',
  /CHARGE 62!/.test(stripDom.drums) && /RAM 0/.test(stripDom.vote) &&
  /banner 4\/5/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '047-feature.png') });
s = await state(); before = s.wallExact; // re-capture: screenshot time = ambient damage
await comment('Uma', 'CHARGE');
await page.waitForTimeout(200);
s = await state();
check('CHARGE at 62: -8% wall, drums spent, Uma promoted Spearman (10 XP)',
  s.charges === 1 && s.drums === 0 && before - s.wallExact > 7.9 && before - s.wallExact < 8.3 &&
  s.crew.Uma.xp === 10 && s.crew.Uma.rank === 1,
  `charges=${s.charges} drop=${(before - s.wallExact).toFixed(2)}`);
s = await gift('Giver5', 999); // 5th gift raises the golden banner
check('5th gift: GOLDEN BANNER pending, drums 18',
  s.bannersPending === 1 && s.drums === 18 && s.wallExact > 5.5 && s.wallExact < 9,
  `banners=${s.bannersPending} wall=${s.wallExact.toFixed(2)} drums=${s.drums}`);
before = s.wallExact;
await comment('Vic', 'BANNER');
await page.waitForTimeout(200);
s = await state();
check('BANNER claims it: -6% wall, +3 reinforcements, Vic Spearman (15 XP)',
  s.bannersClaimed === 1 && s.bannersPending === 0 && before - s.wallExact > 5.9 && before - s.wallExact < 6.3 &&
  s.reinforcements === 3 && s.crew.Vic.xp === 15 && s.crew.Vic.rank === 1,
  `claimed=${s.bannersClaimed} drop=${(before - s.wallExact).toFixed(2)} reinf=${s.reinforcements}`);
await comment('Vic', 'BANNER'); // nothing left
await page.waitForTimeout(300);
s = await state();
check('second BANNER is a no-op', s.bannersClaimed === 1 && s.crew.Vic.xp === 15, `claimed=${s.bannersClaimed}`);

// ---- 6) drums hitting 100: MUTINY +8% repair, RALLY x3 comeback ----
await reset();
s = await gift('Zoe', 999);
s = await gift('Ethan', 999);
s = await gift('Ruby', 999); // wall ~40, drums 54
const chargers = [];
for (let i = 0; i < 15; i++) chargers.push({ type: 'comment', name: 'Charger' + i, text: 'beat the drums' });
await emit(chargers); // drums 54 + 45 = 99, wall -7.5 from ram pushes
await page.waitForTimeout(300);
s = await state();
check('drums at 99 (sweet-window edge), wall ~32, no mutiny yet',
  s.drums === 99 && s.wallExact > 30.5 && s.wallExact < 33.5 && s.mutinies === 0,
  `drums=${s.drums} wall=${s.wallExact.toFixed(2)}`);
before = s.wallExact;
await comment('Burst1', 'one more'); // drums 102 unspent -> mutiny
await page.waitForTimeout(200);
s = await state();
check('drums hitting 100 unspent: MUTINY, drums 0, wall repaired ~+7.5 net, RALLY comeback opens',
  s.mutinies === 1 && s.drums === 0 && s.mutinyActive === true &&
  s.wallExact - before > 7 && s.wallExact - before < 8.2 && s.rally === 0,
  `mutinies=${s.mutinies} wall=${s.wallExact.toFixed(2)} rally=${s.rally}`);
await page.screenshot({ path: path.join(OUT, '047-mutiny.png') });
await comment('W1', 'RALLY');
await comment('W2', 'RALLY');
await comment('W2', 'RALLY'); // duplicate viewer
await page.waitForTimeout(300);
s = await state();
check('RALLY x2 distinct (duplicate ignored): still open at 2/3',
  s.rally === 2 && s.rallySaves === 0, `rally=${s.rally}`);
before = s.wallExact;
await comment('W3', 'RALLY');
await page.waitForTimeout(200);
s = await state();
check('3rd RALLY: -10% wall last push, crew +10 XP, comeback spent',
  s.rallySaves === 1 && s.rally === null && before - s.wallExact > 9.9 && before - s.wallExact < 10.3 &&
  s.crew.W1.xp === 10 && s.crew.W1.rank === 1,
  `saves=${s.rallySaves} drop=${(before - s.wallExact).toFixed(2)}`);

// ---- 7) defenders' SORTIE vs SHIELD x3 ----
await reset();
await comment('Ava', 'JOIN'); // start the siege timer
s = await gift('Giver1', 999); // wall ~80, drums 21
await comment('Chaos1', 'SORTIE');
await page.waitForTimeout(300);
s = await state();
check('SORTIE summons a sortie at wall ~80: hazard on, SHIELD open, caller tally up',
  s.sortieActive === true && s.sorties === 1 && s.shield === 0 && s.topSortieCaller.name === 'Chaos1',
  `sorties=${s.sorties} shield=${s.shield}`);
await page.screenshot({ path: path.join(OUT, '047-hazard.png') });
await comment('Chaos2', 'SORTIE'); // active / 20s cooldown
await page.waitForTimeout(300);
s = await state();
check('second SORTIE inside cooldown is a no-op', s.sorties === 1, `sorties=${s.sorties}`);
await comment('L1', 'SHIELD');
await comment('L2', 'SHIELD');
await comment('L2', 'SHIELD'); // duplicate viewer
await page.waitForTimeout(300);
s = await state();
check('SHIELD x2 distinct (duplicate ignored): sortie still raging at 2/3',
  s.shield === 2 && s.shieldWins === 0 && s.sortieActive === true,
  `shield=${s.shield} active=${s.sortieActive}`);
before = s.wallExact;
await comment('L3', 'SHIELD');
await page.waitForTimeout(300);
s = await state();
check('3rd SHIELD holds the line: -3% wall ram surge, shield crew +5 XP',
  s.shieldWins === 1 && s.shield === 0 && s.sortieActive === false &&
  before - s.wallExact > 2.9 && before - s.wallExact < 3.3 && s.crew.L1.xp === 5,
  `wins=${s.shieldWins} drop=${(before - s.wallExact).toFixed(2)}`);

// ---- 8) Siege Crew XP persists in localStorage across reload; reset clears it ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Giver1 20 XP on top), drums fresh',
  s.topCrew && s.topCrew.name === 'Giver1' && s.topCrew.xp === 20 && s.drums === 0,
  `topCrew=${JSON.stringify(s.topCrew)} drums=${s.drums}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('047-great-sieges-siege-crew'));
check('reset clears crew + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 9) flood ----
const flood = [];
const texts = ['hello camp', 'RAM', 'ARROWS', 'CHARGE', 'charge please', 'SORTIE', 'SHIELD', 'RALLY', 'BANNER', 'JOIN'];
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
check('flood survived, caps hold, depth state sane (drums 94, no mutiny, vote 2-2, no sortie at high wall)',
  s.totalGifts === 3 && s.drums === 94 && s.mutinies === 0 && s.bannersPending === 0 &&
  Object.keys(s.crew).length === 11 && s.ramVotes === 2 && s.arrowsVotes === 2 &&
  s.mode === null && s.sorties === 0 && s.phase === 'siege' && s.soldiers === 6 &&
  s.wallExact > 45 && s.wallExact < 56,
  `gifts=${s.totalGifts} drums=${s.drums} crew=${Object.keys(s.crew).length} wall=${s.wallExact.toFixed(2)} soldiers=${s.soldiers} phase=${s.phase}`);
await page.screenshot({ path: path.join(OUT, '047-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '047-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-047: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
