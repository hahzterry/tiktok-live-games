// Depth proof for 039-city-tram: node tests/depth-039.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (BELL meter 60+ DING pays riders / 100 POWER SURGE,
// SCENIC/RAPID vote needing 3 votes, periodic TRAFFIC JAM vs CLEAR x3,
// PUSH x3 comeback for left-behind waiting riders, GOLDEN TICKET every 5
// gifts, Tram Crew XP ranks persisted in localStorage), normal RIDE
// boarding unchanged, 0 pageerrors, screenshots tests/screenshots/depth/039-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/039-city-tram/?sim=1`;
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

// ---- 1) idle defaults + one compact strip, scene not shrunk (was 1417px) ----
let s = await state();
check('idle defaults: bell 0, no votes/mode, no jam/push/ticket/crew, periodic jam armed',
  s.bell === 0 && s.dings === 0 && s.scenicVotes === 0 && s.rapidVotes === 0 && s.mode === null &&
  s.ticketsPending === 0 && s.push === null && s.topCrew === null && s.jams === 0 &&
  s.jamInMs > 0 && s.jamInMs <= 50000 && s.passengers === 0,
  `bell=${s.bell} mode=${s.mode} jamInMs=${s.jamInMs}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#ct-header'), scene: r('#ct-canvas-wrap'),
    cta: document.getElementById('ct-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above scene, scene >=1417px (not shrunk)',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1417,
  JSON.stringify(rects));
check('rotating prompt teaches DING/CLEAR', /DING/.test(rects.cta) && /CLEAR/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '039-idle.png') });

// ---- 2) normal RIDE unchanged; depth words with nothing active are no-ops ----
await comment('Ava', 'RIDE');
await page.waitForTimeout(400);
s = await state();
check('RIDE boards as before: 1 passenger, Ava +3 XP, +3 bell',
  s.passengers === 1 && s.stampsByName.Ava === 0 && s.crew.Ava.xp === 3 && s.bell === 3,
  `passengers=${s.passengers} xp=${s.crew.Ava && s.crew.Ava.xp} bell=${s.bell}`);
await comment('Ben', 'DING');    // bell under 60
await comment('Cleo', 'CLEAR');  // no jam
await comment('Dan', 'PUSH');    // nobody left behind
await comment('Eve', 'TICKET');  // no ticket pending
await page.waitForTimeout(400);
s = await state();
check('DING/CLEAR/PUSH/TICKET with nothing active: no-op, no XP, no waiting, bell untouched',
  s.dings === 0 && s.clearWins === 0 && s.pushSaves === 0 && s.ticketsClaimed === 0 &&
  s.bell === 3 && s.waiting === 0 && !s.crew.Ben && !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve,
  `dings=${s.dings} bell=${s.bell} waiting=${s.waiting}`);
await comment('Finn', 'ding please'); // exact-word only: normal comment
await page.waitForTimeout(400);
s = await state();
check('"ding please" is not a command: Finn waiting, +1 XP, bell 6, no push yet',
  s.waiting === 1 && s.bell === 6 && s.crew.Finn.xp === 1 && s.push === null,
  `waiting=${s.waiting} bell=${s.bell}`);

// ---- 3) SCENIC/RAPID vote (3 votes sets mode, switchable) + SCENIC double stamps ----
await reset();
await comment('Ava', 'SCENIC');
await comment('Ben', 'rapid'); // case-insensitive
await page.waitForTimeout(300);
s = await state();
check('SCENIC/RAPID tied 1-1: mode neutral, voters +2 XP',
  s.mode === null && s.scenicVotes === 1 && s.rapidVotes === 1 && s.crew.Ava.xp === 2,
  `mode=${s.mode} votes=${s.scenicVotes}-${s.rapidVotes}`);
await comment('Cleo', 'SCENIC');
await page.waitForTimeout(300);
s = await state();
check('SCENIC leading 2-1 but under 3 votes: mode still neutral',
  s.mode === null && s.scenicVotes === 2, `mode=${s.mode} votes=${s.scenicVotes}-${s.rapidVotes}`);
await comment('Dan', 'SCENIC');
await page.waitForTimeout(300);
s = await state();
check('3rd SCENIC vote sets mode=scenic', s.mode === 'scenic' && s.scenicVotes === 3, `mode=${s.mode}`);
await comment('Dan', 'RAPID'); // switch sides
await page.waitForTimeout(300);
s = await state();
check('switching drops it to 2-2: mode neutral again, no double XP',
  s.mode === null && s.scenicVotes === 2 && s.rapidVotes === 2 && s.crew.Dan.xp === 2,
  `mode=${s.mode} votes=${s.scenicVotes}-${s.rapidVotes}`);
await comment('Dan', 'RAPID'); // duplicate vote
await page.waitForTimeout(300);
s = await state();
check('duplicate vote is a no-op', s.rapidVotes === 2 && s.crew.Dan.xp === 2,
  `votes=${s.scenicVotes}-${s.rapidVotes}`);
await comment('Eve', 'RAPID');
await page.waitForTimeout(300);
s = await state();
check('RAPID reaching 3 sets mode=rapid', s.mode === 'rapid' && s.rapidVotes === 3, `mode=${s.mode}`);
await reset();
await comment('Ava', 'SCENIC');
await comment('Ben', 'SCENIC');
await comment('Cleo', 'SCENIC');
await comment('Dave', 'RIDE');
await page.waitForTimeout(400);
for (let i = 0; i < 30; i++) {
  s = await state();
  if (s.station >= 2) break;
  await page.waitForTimeout(500);
}
check('SCENIC mode: arrival stamps double (Dave +2 stamps, bell only from RIDE)',
  s.mode === 'scenic' && s.station >= 2 && s.stampsByName.Dave === 2 && s.totalStamps === 2 && s.bell === 3,
  `mode=${s.mode} station=${s.station} dave=${s.stampsByName.Dave} total=${s.totalStamps} bell=${s.bell}`);

// ---- 4) bell meter: charge to 69, DING pays riders; 100 surges; TICKET at 5th gift; PUSH comeback ----
await reset();
s = await gift('Zoe', 199); // medium: +8 XP, +12 bell
check('medium gift: +12 bell, Zoe +8 XP, no ticket yet',
  s.bell === 12 && s.crew.Zoe.xp === 8 && s.ticketsPending === 0,
  `bell=${s.bell} zoe=${JSON.stringify(s.crew.Zoe)}`);
for (let i = 1; i <= 3; i++) s = await gift('Railer' + i, 10); // small fuel can, +8 bell each
await emit([{ type: 'follow', name: 'Omar' }]); // boards, +8 bell
await page.waitForTimeout(400);
await emit([{ type: 'like', name: 'Maya', count: 500 }]); // +25 bell
s = await state();
check('bell charged to 69 (medium 12 + smalls 24 + follow 8 + likes 25), Omar aboard +5 XP',
  s.bell === 69 && s.totalGifts === 4 && s.crew.Omar.xp === 5 && s.stampsByName.Omar !== undefined,
  `bell=${s.bell} gifts=${s.totalGifts} passengers=${s.passengers}`);
const stripDom = await page.evaluate(() => ({
  bell: document.getElementById('d-bell').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows DING READY/vote/ticket progress/rank',
  /DING 69!/.test(stripDom.bell) && /SCENIC 0/.test(stripDom.vote) &&
  /ticket 4\/5/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '039-feature.png') });
const stampsBeforeDing = s.totalStamps;
await comment('Uma', 'DING');
s = await state();
check('DING at 69: bell spent, every rider +1 stamp, express pass on, Uma promoted Regular (10 XP)',
  s.dings === 1 && s.bell === 0 && s.totalStamps === stampsBeforeDing + s.passengers &&
  s.expressPass === true && s.crew.Uma.xp === 10 && s.crew.Uma.rank === 1,
  `dings=${s.dings} stamps=${s.totalStamps} (was ${stampsBeforeDing}, riders ${s.passengers})`);
// overcharge in one synchronous batch (no arrivals can interleave):
// likes 25+25, large gift 18 (5th gift drops ticket), likes 25, comments 3x3 = 102
await emit([
  { type: 'like', name: 'Maya', count: 500 },
  { type: 'like', name: 'Maya', count: 500 },
  { type: 'gift', name: 'Ethan', coins: 999 },
  { type: 'like', name: 'Maya', count: 500 },
  { type: 'comment', name: 'P1', text: 'charge it' },
  { type: 'comment', name: 'P2', text: 'charge it' },
  { type: 'comment', name: 'P3', text: 'charge it' },
]);
s = await state();
check('bell hitting 100 unspent: POWER SURGE, bell 0, gas docked, Ethan 20 XP, GOLDEN TICKET at 5th gift, PUSH opens for P1/P2',
  s.surges === 1 && s.bell === 0 && s.surgeActive === true && s.gas <= 82 &&
  s.crew.Ethan.xp === 20 && s.ticketsPending === 1 &&
  s.push === 0 && s.pushNames.includes('P1') && s.pushNames.includes('P2'),
  `surges=${s.surges} gas=${s.gas} tickets=${s.ticketsPending} gifts=${s.totalGifts} push=${s.push} names=${JSON.stringify(s.pushNames)}`);
const stampsBeforeTicket = s.totalStamps;
await comment('Vic', 'TICKET');
s = await state();
check('TICKET claims golden ticket: Vic aboard with 2 stamps, Conductor-track XP 15 (Regular)',
  s.ticketsClaimed === 1 && s.ticketsPending === 0 && s.stampsByName.Vic === 2 &&
  s.totalStamps === stampsBeforeTicket + 2 && s.crew.Vic.xp === 15 && s.crew.Vic.rank === 1,
  `claimed=${s.ticketsClaimed} vic=${s.stampsByName.Vic}`);
await comment('W1', 'PUSH');
await comment('W2', 'PUSH');
await comment('W2', 'PUSH'); // duplicate viewer
await page.waitForTimeout(300);
s = await state();
check('PUSH x2 distinct (duplicate ignored): still open at 2/3',
  s.push === 2 && s.pushSaves === 0, `push=${s.push}`);
const passengersBeforePush = s.passengers;
await comment('W3', 'PUSH');
s = await state();
check('3rd PUSH boards left-behind P1+P2, push crew +10 XP, comeback spent',
  s.pushSaves === 1 && s.push === null && s.passengers === passengersBeforePush + 2 &&
  s.stampsByName.P1 !== undefined && s.stampsByName.P2 !== undefined &&
  s.crew.W1.xp === 10 && s.crew.W1.rank === 1,
  `saves=${s.pushSaves} passengers=${s.passengers} (was ${passengersBeforePush}) waiting=${s.waiting}`);
await comment('Vic', 'TICKET'); // nothing left
await page.waitForTimeout(300);
s = await state();
check('second TICKET is a no-op', s.ticketsClaimed === 1 && s.crew.Vic.xp === 15, `claimed=${s.ticketsClaimed}`);
await comment('Quinn', 'hello platform'); // P3 + Quinn waiting, but PUSH already used this route
await page.waitForTimeout(300);
s = await state();
check('PUSH is once per route: new left-behind pair does not reopen it',
  s.push === null && s.waiting >= 2, `push=${s.push} waiting=${s.waiting}`);

// ---- 5) TRAFFIC JAM hazard vs CLEAR x3 ----
await comment('Chaos1', 'JAM');
await page.waitForTimeout(300);
s = await state();
check('JAM blocks the road: hazard on, CLEAR open, jam-caller tally up',
  s.jamActive === true && s.jams === 1 && s.clear === 0 && s.topJamCaller.name === 'Chaos1',
  `jams=${s.jams} clear=${s.clear}`);
await comment('Chaos2', 'JAM'); // active / 20s cooldown
await page.waitForTimeout(300);
s = await state();
check('second JAM inside cooldown is a no-op', s.jams === 1, `jams=${s.jams}`);
await comment('L1', 'CLEAR');
await comment('L2', 'CLEAR');
await comment('L2', 'CLEAR'); // duplicate viewer
await page.waitForTimeout(300);
s = await state();
check('CLEAR x2 distinct (duplicate ignored): jam still on at 2/3',
  s.clear === 2 && s.clearWins === 0 && s.jamActive === true,
  `clear=${s.clear} active=${s.jamActive}`);
await comment('L3', 'CLEAR');
await page.waitForTimeout(300);
s = await state();
check('3rd CLEAR waves the tram through, marshal crew +5 XP',
  s.clearWins === 1 && s.clear === 0 && s.jamActive === false && s.crew.L1.xp === 5,
  `wins=${s.clearWins}`);

// ---- 6) Tram Crew XP persists in localStorage across reload; reset clears it ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ethan 20 XP on top), bell/passengers fresh',
  s.topCrew && s.topCrew.name === 'Ethan' && s.topCrew.xp === 20 && s.bell === 0 && s.passengers === 0,
  `topCrew=${JSON.stringify(s.topCrew)} bell=${s.bell}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('039-city-tram-crew'));
check('reset clears crew + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 7) flood ----
const flood = [];
const texts = ['hello tram', 'SCENIC', 'RAPID', 'DING', 'ding please', 'JAM', 'CLEAR', 'TICKET', 'PUSH', 'RIDE'];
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
for (let i = 0; i < 10; i++) { // boarding queue drains at 200ms/item; poll, don't flake
  s = await state();
  if (s.passengers >= 3) break;
  await page.waitForTimeout(500);
}
check('flood survived, caps hold, depth state sane (bell 94, no surge, jam+push open)',
  s.totalGifts === 3 && s.bell === 94 && s.surges === 0 && s.ticketsPending <= 3 &&
  Object.keys(s.crew).length >= 10 && s.clear <= 3 && s.passengers >= 3 && s.waiting >= 4,
  `gifts=${s.totalGifts} bell=${s.bell} crew=${Object.keys(s.crew).length} passengers=${s.passengers} waiting=${s.waiting} mode=${s.mode} jam=${s.jamActive} push=${s.push}`);
await page.screenshot({ path: path.join(OUT, '039-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '039-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-039: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
