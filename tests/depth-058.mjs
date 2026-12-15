// Depth proof for 058-popup-cafe: node tests/depth-058.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (STEAM froth 60-99 +10 cozy/priority latte / boil-over
// 100 -12 cozy -0.2 rating, SUNNY/NAP first-to-3 vote with real effects,
// stray DOG vs SHOO x3 + expiry penalty, REFILL x3 crowded-rail comeback,
// GOLDEN saucer every 5 gifts front+cat-lap+shield, Café Regular XP ranks
// persisted in localStorage), normal order/help/pet flow unchanged,
// 0 pageerrors, screenshots tests/screenshots/depth/058-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/058-popup-cafe/?sim=1`;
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
  await page.waitForTimeout(600); // gift FIFO gap 250ms + run
  return state();
}
const reset = async () => { await page.evaluate(() => window.__tiklive.reset()); await page.waitForTimeout(250); };

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: steam 0, no votes/mode, no dog/refill/golden/shield/regular, periodic dog armed, 3 AI regulars, Kiosk',
  s.steam === 0 && s.froths === 0 && s.sunnyVotes === 0 && s.napVotes === 0 && s.mode === null &&
  s.goldenPending === 0 && s.refill === null && s.shield === false &&
  s.topRegular === null && s.cafeStage === 'Kiosk' && s.realCustomers === 0 && s.customers === 3 &&
  s.dogs === 0 && s.dogInMs > 0 && s.dogInMs <= 50000 && s.cookMs === 3200 && s.patienceMs === 60000,
  `steam=${s.steam} mode=${s.mode} dogInMs=${s.dogInMs} customers=${s.customers}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#pc-header'), scene: r('#pc-cafe'),
    cta: document.getElementById('pc-cta').textContent, ctaBottom: r('#pc-cta').bottom };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above scene, scene 906px (not shrunk), CTA on stage',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 906 && rects.ctaBottom <= 1920,
  JSON.stringify(rects));
check('CTA teaches STEAM/SHOO/GOLDEN', /STEAM/.test(rects.cta) && /SHOO/.test(rects.cta) && /GOLDEN/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '058-idle.png') });

// ---- 2) normal order/help/pet unchanged; inactive depth words are no-ops ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'latte' },
  { type: 'comment', name: 'Liam', text: 'help' }]);
s = await state();
check('normal order+help: Ava latte on rail, Liam helper (cook 2400ms), steam 6, 1 XP each',
  s.ordersInQueue === 1 && s.queue[0].name === 'Ava' && s.queue[0].item === 'latte' &&
  s.helpers.join() === 'Liam' && s.cookMs === 2400 && s.steam === 6 &&
  s.regulars.Ava.xp === 1 && s.realCustomers === 2,
  `queue=${JSON.stringify(s.queue)} steam=${s.steam} cookMs=${s.cookMs}`);
await emit([ // SHOO no dog, REFILL rail not crowded, GOLDEN none pending, DOG <3 real
  { type: 'comment', name: 'Cleo', text: 'SHOO' }, { type: 'comment', name: 'Dan', text: 'REFILL' },
  { type: 'comment', name: 'Eve', text: 'GOLDEN' }, { type: 'comment', name: 'Finn', text: 'DOG' }]);
s = await state();
check('SHOO/REFILL/GOLDEN/DOG with nothing active: no-op, no XP, steam/customers untouched',
  s.shooWins === 0 && s.refillWins === 0 && s.goldenClaims === 0 && s.dogs === 0 &&
  s.steam === 6 && s.realCustomers === 2 &&
  !s.regulars.Cleo && !s.regulars.Dan && !s.regulars.Eve && !s.regulars.Finn,
  `steam=${s.steam} real=${s.realCustomers}`);
await comment('Hank', 'steam please'); // exact-word only: normal comment, seats Hank
s = await state();
check('"steam please" is not a command: Hank seated, steam 9, Hank 1 XP, no froth',
  s.customerNames.includes('Hank') && s.steam === 9 && s.froths === 0 && s.regulars.Hank.xp === 1,
  `customers=${s.customerNames} steam=${s.steam}`);
await comment('Mia', 'pet Miso');
s = await state();
check('pet still works: Mia pets Miso, purr counted, steam 12',
  s.pets === 1 && s.purrs >= 1 && s.steam === 12, `pets=${s.pets} purrs=${s.purrs} steam=${s.steam}`);

// ---- 3) SUNNY/NAP vote: switchable, first to 3, both effects real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'SUNNY' },
  { type: 'comment', name: 'Ben', text: 'nap' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'SUNNY' }]);
s = await state();
check('SUNNY leading 2-1 but under 3: no mood yet, voters +2 XP, nobody seated',
  s.mode === null && s.sunnyVotes === 2 && s.napVotes === 1 && s.regulars.Ava.xp === 2 && s.realCustomers === 0,
  `mode=${s.mode} votes=${s.sunnyVotes}-${s.napVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'NAP' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'NAP' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no mood, no double XP',
  s.mode === null && s.sunnyVotes === 1 && s.napVotes === 2 && s.regulars.Cleo.xp === 2,
  `votes=${s.sunnyVotes}-${s.napVotes}`);
await comment('Dave', 'NAP'); // third nap vote
s = await state();
check('first to 3: NAP mood ~45s, votes reset, patience 90000ms',
  s.mode === 'nap' && s.sunnyVotes === 0 && s.napVotes === 0 && s.modeRemainingMs > 40000 && s.patienceMs === 90000,
  `mode=${s.mode} remaining=${s.modeRemainingMs} patience=${s.patienceMs}`);
const cozyBeforeNap = s.cozyExact;
await page.waitForTimeout(1100);
s = await state();
check('NAP effect: cozy decay paused', Math.abs(s.cozyExact - cozyBeforeNap) < 0.02,
  `cozy ${cozyBeforeNap} -> ${s.cozyExact}`);
await emit([{ type: 'comment', name: 'Ivy', text: 'SUNNY' },
  { type: 'comment', name: 'Jack', text: 'SUNNY' }, { type: 'comment', name: 'Kim', text: 'SUNNY' }]);
s = await state();
check('fresh vote first to 3: SUNNY replaces NAP, cook 2400ms, patience back to 60000',
  s.mode === 'sunny' && s.modeRemainingMs > 40000 && s.cookMs === 2400 && s.patienceMs === 60000,
  `mode=${s.mode} cookMs=${s.cookMs}`);
await comment('Leo', 'latte');
await page.waitForTimeout(3000); // sunny cook 2400ms + tick
s = await state();
check('SUNNY effect: Leo latte served with $2 sunny tip (earnings $7)',
  s.served === 1 && s.earnings === 7, `served=${s.served} earnings=${s.earnings}`);

// ---- 4) STEAM charges then froths at 60; GOLDEN saucer at 5th gift ----
await reset();
await comment('Mia', 'STEAM'); // under 60: works the wand +6, seats Mia
s = await state();
check('STEAM under 60 adds steam: 6, no froth, Mia seated, no XP',
  s.steam === 6 && s.froths === 0 && s.customerNames.includes('Mia') && !s.regulars.Mia,
  `steam=${s.steam} customers=${s.customerNames}`);
await reset();
s = await gift('Ava', 10);   // steam 6, priority latte
s = await gift('Liam', 199); // steam 16, bubble tea unlock
s = await gift('Ava', 199);  // steam 26, cocoa unlock
s = await gift('Liam', 10);  // steam 32, priority latte
check('steam charged to 32 (gifts), 2 real customers, menu unlocking, no saucer yet',
  s.steam === 32 && s.realCustomers === 2 && s.giftsSeen === 4 && s.goldenPending === 0 &&
  s.unlockedMenu.includes('bubble tea') && s.unlockedMenu.includes('cocoa'),
  `steam=${s.steam} unlocked=${s.unlockedMenu}`);
s = await gift('Ava', 10); // 5th gift: golden saucer out, steam 38
check('5th gift: GOLDEN saucer pending, steam 38',
  s.goldenPending === 1 && s.steam === 38, `golden=${s.goldenPending} steam=${s.steam}`);
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // +10 steam = 48
await page.waitForTimeout(1000); // like meter purrs land
s = await state();
check('200 likes charge steam to 48', s.steam === 48, `steam=${s.steam} purrs=${s.purrs}`);
await emit([{ type: 'share', name: 'Heidi' }, { type: 'follow', name: 'Omar' }]); // steam 58
await comment('Heidi', 'lovely cafe'); // comment charge +3 = 61 (STEAM window)
s = await state();
check('share/follow/comment charge steam to 61 (froth window), 4 real customers',
  s.steam === 61 && s.realCustomers === 4, `steam=${s.steam} customers=${s.customerNames}`);
const stripDom = await page.evaluate(() => ({
  steam: document.getElementById('d-steam').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows STEAM ready/vote/golden/rank',
  /STEAM 61/.test(stripDom.steam) && /SUNNY 0/.test(stripDom.vote) &&
  /GOLDEN/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '058-feature.png') });
await comment('Ava', 'STEAM'); // froth: steam spent, Ava priority latte, +10 XP
s = await state();
check('STEAM at 61: milk froths, steam spent, Ava priority latte on rail, Ava Cat Friend (28 XP), rating 5.0',
  s.froths === 1 && s.steam === 0 &&
  s.queue.some(o => o.name === 'Ava' && o.item === 'latte' && o.priority) &&
  s.regulars.Ava.xp === 28 && s.regulars.Ava.rank === 2 && s.rating === 5,
  `froths=${s.froths} queue=${JSON.stringify(s.queue)} rating=${s.rating}`);
await comment('Vic', 'GOLDEN'); // claims saucer: front table, cat lap, shield
s = await state();
check('GOLDEN claims saucer: Vic at front table, shield up, Vic 15 XP',
  s.goldenClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  s.customerNames[0] === 'Vic' && s.regulars.Vic.xp === 15,
  `claims=${s.goldenClaims} customers=${s.customerNames}`);

// ---- 5) stray DOG vs SHOO x3 ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'hi cafe' },
  { type: 'comment', name: 'Liam', text: 'hi cafe' },
  { type: 'comment', name: 'Maya', text: 'hi cafe' }]); // 3 real, steam 9
await comment('Chaos1', 'DOG');
s = await state();
check('DOG at the door: hazard on, SHOO open, spotter tally up',
  s.dogActive === true && s.dogs === 1 && s.shoo === 0 && s.topDogCaller.name === 'Chaos1' && s.realCustomers === 3,
  `dogs=${s.dogs} shoo=${s.shoo}`);
await comment('Chaos2', 'DOG'); // active / 20s cooldown
s = await state();
check('second DOG inside cooldown is a no-op', s.dogs === 1, `dogs=${s.dogs}`);
await emit([{ type: 'comment', name: 'L1', text: 'SHOO' },
  { type: 'comment', name: 'L2', text: 'SHOO' },
  { type: 'comment', name: 'L2', text: 'SHOO' }]); // duplicate
s = await state();
check('SHOO x2 distinct (duplicate ignored): dog still at door at 2/3',
  s.shoo === 2 && s.shooWins === 0 && s.dogActive === true, `shoo=${s.shoo}`);
await comment('L3', 'SHOO');
s = await state();
check('3rd SHOO sends the dog off: +10 steam (19), shoo crew +5 XP each, customers intact',
  s.shooWins === 1 && s.shoo === null && s.dogActive === false &&
  s.steam === 19 && s.regulars.L1.xp === 5 && s.realCustomers === 3,
  `wins=${s.shooWins} steam=${s.steam}`);

// ---- 6) dog expiry penalty; REFILL x3 crowded-rail comeback ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'hi cafe' },
  { type: 'comment', name: 'Liam', text: 'hi cafe' },
  { type: 'comment', name: 'Maya', text: 'hi cafe' }]);
await comment('Chaos1', 'DOG');
s = await state();
check('expiry setup: dog at door over 3 real customers, rating 5.0',
  s.dogActive === true && s.shoo === 0 && s.rating === 5, `dogs=${s.dogs} rating=${s.rating}`);
await page.screenshot({ path: path.join(OUT, '058-hazard.png') });
await page.waitForTimeout(8400); // 8s window expires uncountered
s = await state();
check('dog expiry: cats scatter, rating -0.2 (4.8), cozy dropped ~10',
  s.dogWins === 1 && s.dogActive === false && s.shoo === null &&
  s.rating === 4.8 && s.cozyExact >= 17 && s.cozyExact <= 20,
  `dogWins=${s.dogWins} rating=${s.rating} cozy=${s.cozyExact}`);
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'latte' },
  { type: 'comment', name: 'Liam', text: 'cake' },
  { type: 'comment', name: 'Mia', text: 'matcha' },
  { type: 'comment', name: 'Noah', text: 'croissant' }]); // 4 on rail, steam 12
await page.waitForTimeout(100); // refill opens on 4th order
s = await state();
check('4 orders crowd the rail: REFILL comeback opens', s.refill === 0 && s.ordersInQueue === 4,
  `refill=${s.refill} queue=${s.ordersInQueue}`);
await emit([{ type: 'comment', name: 'W1', text: 'REFILL' },
  { type: 'comment', name: 'W2', text: 'REFILL' }, { type: 'comment', name: 'W2', text: 'REFILL' }]); // duplicate
s = await state();
check('REFILL x2 distinct (duplicate ignored): still open at 2/3',
  s.refill === 2 && s.refillWins === 0, `refill=${s.refill}`);
await comment('W3', 'REFILL');
s = await state();
check('3rd REFILL refreshes every waiting order, cozy +8, refill crew +10 XP, comeback spent',
  s.refillWins === 1 && s.refill === null && s.refillUsed === true &&
  s.queue.length === 4 && s.queue.every(o => o.waitingMs < 2000) &&
  s.cozyExact > 37 && s.regulars.W1.xp === 10 && s.regulars.W1.rank === 1,
  `wins=${s.refillWins} queue=${JSON.stringify(s.queue)} cozy=${s.cozyExact}`);
await page.screenshot({ path: path.join(OUT, '058-refill.png') });

// ---- 7) steam hitting 100 unspent: BOIL-OVER ----
await reset();
await emit(['C1', 'C2', 'C3', 'C4', 'C5'].map(n => ({ type: 'comment', name: n, text: 'hi cafe' }))); // steam 15
await emit(['P1', 'P2', 'P3', 'P4', 'P5'].map(n => ({ type: 'comment', name: n, text: 'STEAM' }))); // steam 45
s = await gift('Ava', 10);   // steam 51
s = await gift('Liam', 199); // steam 61
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // steam 71
await page.waitForTimeout(1000);
await emit([{ type: 'share', name: 'Heidi' }, { type: 'follow', name: 'Omar' }]); // steam 81
await emit(['D1', 'D2', 'D3', 'D4', 'D5'].map(n => ({ type: 'comment', name: n, text: 'hi cafe' }))); // steam 96
s = await state();
check('steam at 96 (froth-window edge), no boil-over yet',
  s.steam === 96 && s.boilovers === 0, `steam=${s.steam}`);
await emit([{ type: 'like', name: 'Grace', count: 75 }]); // steam 99
await page.waitForTimeout(1000);
s = await state();
check('steam at 99, rating 5.0 banked for the penalty', s.steam === 99 && s.rating === 5,
  `steam=${s.steam} rating=${s.rating}`);
await comment('D6', 'hi cafe'); // comment charge +3 = 102 unspent -> boil-over
s = await state();
check('steam hitting 100 unspent: BOIL-OVER, steam spent, rating dips',
  s.boilovers === 1 && s.steam === 0 && s.rating < 5 && s.rating >= 4.75,
  `boilovers=${s.boilovers} rating=${s.rating}`);

// ---- 8) dog expiry penalty absorbed by golden-saucer shield ----
await reset();
for (let i = 0; i < 5; i++) s = await gift('Ava', 10); // 5 small gifts, saucer pending, steam 30
await comment('Vic', 'GOLDEN'); // front + cat lap + shield
await comment('Maya', 'hi cafe'); // 3rd real customer so DOG can be spotted, steam 33
s = await state();
check('shield setup: saucer claimed, shield up, Vic at front, 3 real customers, rating 5.0',
  s.shield === true && s.goldenClaims === 1 && s.customerNames[0] === 'Vic' && s.realCustomers === 3 && s.rating === 5,
  `customers=${s.customerNames} rating=${s.rating}`);
await comment('Chaos1', 'DOG');
s = await state();
check('dog at door for shield test', s.dogActive === true && s.shoo === 0, `dogs=${s.dogs}`);
await page.waitForTimeout(8400); // 8s window expires uncountered
s = await state();
check('dog expiry: saucer shield absorbs the penalty (rating holds, Vic keeps front, shield spent)',
  s.dogWins === 1 && s.dogActive === false && s.shoo === null &&
  s.shield === false && s.shieldedPenalties === 1 &&
  s.rating === 5 && s.customerNames[0] === 'Vic',
  `dogWins=${s.dogWins} rating=${s.rating} shielded=${s.shieldedPenalties}`);

// ---- 9) Café Regular XP persists in localStorage across reload; reset clears it ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: regular XP restored from localStorage (Ava 25 XP Cat Friend on top), steam fresh',
  s.topRegular && s.topRegular.name === 'Ava' && s.topRegular.xp === 25 && s.topRegular.rank === 'Cat Friend' && s.steam === 0,
  `topRegular=${JSON.stringify(s.topRegular)} steam=${s.steam}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('058-popup-cafe-regulars'));
check('reset clears regulars + localStorage', s.topRegular === null && stored === null,
  `topRegular=${JSON.stringify(s.topRegular)} stored=${stored}`);

// ---- 10) flood ----
await reset();
const flood = [];
const texts = ['latte', 'SUNNY', 'NAP', 'STEAM', 'DOG', 'SHOO', 'REFILL', 'GOLDEN', 'cake', 'pet Miso'];
for (let i = 0; i < 20; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: texts[i % texts.length] });
await emit(flood);
await emit([
  { type: 'gift', name: 'Fan0', coins: 10 },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'gift', name: 'Fan5', coins: 999 },
]);
await page.waitForTimeout(1800); // gift FIFO drains (250ms gaps)
await emit([
  { type: 'like', name: 'Fan0', count: 100 },
  { type: 'share', name: 'Fan0' },
]);
await page.waitForTimeout(1000);
await emit([{ type: 'follow', name: 'Fan2' }]);
await page.waitForTimeout(900);
s = await state();
check('flood survived, caps hold, depth state sane (steam 75, vote 2-2, dog shoo 1/3, refill open 0/3)',
  s.totalGifts === 3 && s.steam === 75 && s.froths === 0 && s.boilovers === 0 &&
  s.goldenPending === 0 && Object.keys(s.regulars).length === 12 &&
  s.mode === null && s.sunnyVotes === 2 && s.napVotes === 2 &&
  s.dogs === 1 && s.dogActive === true && s.shoo === 1 && s.refill === 0 &&
  s.customers <= 24 && s.served >= 1,
  `gifts=${s.totalGifts} steam=${s.steam} regulars=${Object.keys(s.regulars).length} queue=${s.ordersInQueue} served=${s.served}`);
await page.screenshot({ path: path.join(OUT, '058-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '058-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-058: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
