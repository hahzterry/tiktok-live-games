// Depth proof for 059-sira-gecesi: node tests/depth-059.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (MUHABBET meter ALKIS 60-99 rhythm break +4% warmth/tea/
// front cushion / 100 çay overboil -4%, UZUN/OYUN first-to-3 vote with real
// effects, mangal smoke DUMAN vs PENCERE x3 + expiry penalty -3%/2 cold
// teas, MINDER x3 back-rows comeback, GOLDEN DEMLIK every 5 gifts DEMLIK
// front+tea+shield, Sıra Regular XP ranks persisted in localStorage),
// normal seat/gift/share flow unchanged, closing guard, 0 pageerrors,
// screenshots tests/screenshots/depth/059-*.png. No ambient warmth tick in
// this game, so warmth/muhabbet assertions are exact.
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
const URL1 = `http://127.0.0.1:${port}/games/059-sira-gecesi/?sim=1`;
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
  await page.waitForTimeout(750); // moment FIFO gap 350ms + run
  return state();
}
const reset = async () => { await page.evaluate(() => window.__tiklive.reset()); await page.waitForTimeout(250); };

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: muhabbet 0, no votes/tune, no smoke/minder/demlik/shield/regular, periodic smoke armed, 3 AI house guests, evening 1',
  s.muhabbet === 0 && s.alkisBreaks === 0 && s.uzunVotes === 0 && s.oyunVotes === 0 && s.tune === null &&
  s.goldenPending === 0 && s.minder === null && s.shield === false &&
  s.topRegular === null && s.closing === false && s.evening === 1 && s.realGuests === 0 && s.seated === 3 &&
  s.smokes === 0 && s.smokeInMs > 0 && s.smokeInMs <= 50000,
  `muhabbet=${s.muhabbet} tune=${s.tune} smokeInMs=${s.smokeInMs} seated=${s.seated}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#sg-header'), scene: r('#sg-room'),
    cta: document.getElementById('sg-cta').textContent, ctaBottom: r('#sg-cta').bottom };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above scene, scene 954px (unchanged), CTA bottom <=1400',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height === 954 && rects.ctaBottom <= 1400,
  JSON.stringify(rects));
check('CTA teaches ALKIS/PENCERE/DEMLIK', /ALKIS/.test(rects.cta) && /PENCERE/.test(rects.cta) && /DEMLIK/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '059-idle.png') });

// ---- 2) normal seat/gift unchanged; inactive depth words are no-ops ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'good evening!' },
  { type: 'comment', name: 'Liam', text: 'beautiful music' }]);
s = await gift('Ava', 10); // small gift tea +4% warmth
check('normal seat+gift: Ava+Liam real guests, muhabbet 12, Ava 6 XP, warmth 6, 1 tea',
  s.realGuests === 2 && s.realGuestNames.join() === 'Ava,Liam' &&
  s.muhabbet === 12 && s.regulars.Ava.xp === 6 && s.tune === null &&
  s.warmth === 6 && s.teaServed === 1,
  `guests=${s.realGuestNames} muhabbet=${s.muhabbet} warmth=${s.warmth}`);
await emit([ // PENCERE no smoke, MINDER not open, DEMLIK none pending, DUMAN <3 real
  { type: 'comment', name: 'Cleo', text: 'PENCERE' }, { type: 'comment', name: 'Dan', text: 'MINDER' },
  { type: 'comment', name: 'Eve', text: 'DEMLIK' }, { type: 'comment', name: 'Finn', text: 'DUMAN' }]);
s = await state();
check('PENCERE/MINDER/DEMLIK/DUMAN with nothing active: no-op, no XP, muhabbet/guests untouched',
  s.pencereWins === 0 && s.minderWins === 0 && s.demlikClaims === 0 && s.smokes === 0 &&
  s.muhabbet === 12 && s.realGuests === 2 &&
  !s.regulars.Cleo && !s.regulars.Dan && !s.regulars.Eve && !s.regulars.Finn,
  `muhabbet=${s.muhabbet} real=${s.realGuests}`);
await comment('Hank', 'alkis please'); // exact-word only: normal comment, takes a seat
s = await state();
check('"alkis please" is not a command: Hank seated, muhabbet 15, Hank 1 XP, no rhythm break',
  s.realGuestNames.includes('Hank') && s.muhabbet === 15 && s.alkisBreaks === 0 && s.regulars.Hank.xp === 1,
  `guests=${s.realGuestNames} muhabbet=${s.muhabbet}`);

// ---- 3) UZUN/OYUN vote: switchable, first to 3, both effects real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'UZUN' },
  { type: 'comment', name: 'Ben', text: 'oyun' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'UZUN' }]);
s = await state();
check('UZUN leading 2-1 but under 3: no tune yet, voters +2 XP, nobody seated',
  s.tune === null && s.uzunVotes === 2 && s.oyunVotes === 1 && s.regulars.Ava.xp === 2 && s.realGuests === 0,
  `tune=${s.tune} votes=${s.uzunVotes}-${s.oyunVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'OYUN' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'OYUN' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no tune, no double XP',
  s.tune === null && s.uzunVotes === 1 && s.oyunVotes === 2 && s.regulars.Cleo.xp === 2,
  `votes=${s.uzunVotes}-${s.oyunVotes}`);
await comment('Dave', 'OYUN'); // third oyun vote
s = await state();
check('first to 3: OYUN HAVASI for ~45s, votes reset',
  s.tune === 'oyun' && s.uzunVotes === 0 && s.oyunVotes === 0 && s.tuneRemainingMs > 40000,
  `tune=${s.tune} remaining=${s.tuneRemainingMs}`);
s = await gift('Leo', 10); // small gift tea +4% +2% oyun bonus
check('OYUN effect: small gift earns +6% warmth (4+2 bonus), muhabbet 6, tea served',
  s.warmth === 6 && s.muhabbet === 6 && s.teaServed === 1,
  `warmth=${s.warmth} muhabbet=${s.muhabbet}`);
await emit([{ type: 'comment', name: 'Ivy', text: 'UZUN' },
  { type: 'comment', name: 'Jack', text: 'UZUN' }, { type: 'comment', name: 'Kim', text: 'UZUN' }]);
s = await state();
check('fresh vote first to 3: UZUN HAVA replaces OYUN', s.tune === 'uzun' && s.tuneRemainingMs > 40000,
  `tune=${s.tune}`);
await emit([{ type: 'share', name: 'Heidi' }, { type: 'follow', name: 'Omar' }]);
s = await state();
check('UZUN effect: share+follow earn +12% warmth (5+2 / 3+2), muhabbet 16, Omar front row',
  s.warmth === 18 && s.muhabbet === 16 && s.seats.Omar < 6,
  `warmth=${s.warmth} muhabbet=${s.muhabbet} omarSeat=${s.seats.Omar}`);

// ---- 4) ALKIS charges then breaks at 60; GOLDEN DEMLIK at 5th gift ----
await reset();
await comment('Mia', 'ALKIS'); // under 60: claps along +6, takes a seat
s = await state();
check('ALKIS under 60 adds muhabbet: 6, no break, Mia seated, warmth 1, no XP',
  s.muhabbet === 6 && s.alkisBreaks === 0 && s.realGuestNames.includes('Mia') &&
  s.warmth === 1 && !s.regulars.Mia,
  `muhabbet=${s.muhabbet} guests=${s.realGuestNames}`);
await reset();
s = await gift('Ava', 10);   // muhabbet 6, warmth 4, tea
s = await gift('Liam', 199); // muhabbet 16, warmth 14, food
s = await gift('Ava', 199);  // muhabbet 26, warmth 24, musician joins
s = await gift('Liam', 10);  // muhabbet 32, warmth 28, tea
check('muhabbet charged to 32 (gifts), 2 real guests, warmth 28, no demlik yet',
  s.muhabbet === 32 && s.realGuests === 2 && s.giftsSeen === 4 && s.goldenPending === 0 && s.warmth === 28,
  `muhabbet=${s.muhabbet} real=${s.realGuests} warmth=${s.warmth}`);
s = await gift('Ava', 10); // 5th gift: golden demlik raised, muhabbet 38, warmth 32
check('5th gift: GOLDEN DEMLIK pending, muhabbet 38, warmth 32',
  s.goldenPending === 1 && s.muhabbet === 38 && s.warmth === 32,
  `golden=${s.goldenPending} muhabbet=${s.muhabbet}`);
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // +8% warmth, +10 muhabbet
s = await state();
check('200 likes charge muhabbet to 48, warmth 40', s.muhabbet === 48 && s.warmth === 40,
  `muhabbet=${s.muhabbet} warmth=${s.warmth}`);
await emit([{ type: 'share', name: 'Heidi' }, { type: 'follow', name: 'Omar' }]); // muhabbet 58, warmth 48
await comment('Heidi', 'what a night'); // comment charge +3 = 61 (ALKIS window), chat +1% warmth
s = await state();
check('share/follow/comment charge muhabbet to 61 (ALKIS window), warmth 49, 4 real guests',
  s.muhabbet === 61 && s.warmth === 49 && s.realGuests === 4,
  `muhabbet=${s.muhabbet} guests=${s.realGuestNames}`);
const stripDom = await page.evaluate(() => ({
  muhabbet: document.getElementById('d-muhabbet').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows ALKIS ready/vote/demlik/rank',
  /ALKIS 61/.test(stripDom.muhabbet) && /UZUN 0/.test(stripDom.vote) &&
  /DEMLIK/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '059-feature.png') });
await comment('Ava', 'ALKIS'); // rhythm break: +4% warmth, tea round, Ava front cushion
s = await state();
check('ALKIS at 61: rhythm break, muhabbet spent, Ava front-row cushion, tea round, warmth 53, Ava Sıra Yoldaşı (28 XP)',
  s.alkisBreaks === 1 && s.muhabbet === 0 && s.seats.Ava < 6 &&
  s.teaServed === 4 && s.warmth === 53 &&
  s.regulars.Ava.xp === 28 && s.regulars.Ava.rank === 2,
  `breaks=${s.alkisBreaks} avaSeat=${s.seats.Ava} warmth=${s.warmth}`);
await comment('Vic', 'DEMLIK'); // claims golden demlik: front cushion, tea, shield
s = await state();
check('DEMLIK claims golden demlik: Vic front-row cushion, tea round, shield up, Vic 15 XP, warmth 54',
  s.demlikClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  s.seats.Vic < 6 && s.teaServed === 5 && s.regulars.Vic.xp === 15 && s.warmth === 54,
  `claims=${s.demlikClaims} vicSeat=${s.seats.Vic}`);

// ---- 5) mangal smoke DUMAN vs PENCERE x3 ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'good evening' },
  { type: 'comment', name: 'Liam', text: 'good evening' },
  { type: 'comment', name: 'Maya', text: 'good evening' }]); // 3 real guests, muhabbet 9
await comment('Chaos1', 'DUMAN');
s = await state();
check('DUMAN drifts in: hazard on, PENCERE open, spotter tally up',
  s.smokeActive === true && s.smokes === 1 && s.pencere === 0 &&
  s.topSmokeCaller.name === 'Chaos1' && s.realGuests === 3,
  `smokes=${s.smokes} pencere=${s.pencere}`);
await comment('Chaos2', 'DUMAN'); // active / 20s cooldown
s = await state();
check('second DUMAN inside cooldown is a no-op', s.smokes === 1, `smokes=${s.smokes}`);
await emit([{ type: 'comment', name: 'L1', text: 'PENCERE' },
  { type: 'comment', name: 'L2', text: 'PENCERE' },
  { type: 'comment', name: 'L2', text: 'PENCERE' }]); // duplicate
s = await state();
check('PENCERE x2 distinct (duplicate ignored): smoke still drifting at 2/3',
  s.pencere === 2 && s.pencereWins === 0 && s.smokeActive === true, `pencere=${s.pencere}`);
await comment('L3', 'PENCERE');
s = await state();
check('3rd PENCERE clears the smoke: +10 muhabbet, window crew +5 XP each, guests intact',
  s.pencereWins === 1 && s.pencere === null && s.smokeActive === false &&
  s.muhabbet === 19 && s.regulars.L1.xp === 5 && s.realGuests === 3,
  `wins=${s.pencereWins} muhabbet=${s.muhabbet}`);

// ---- 6) smoke expiry penalty; MINDER x3 back-rows comeback ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'good evening' },
  { type: 'comment', name: 'Liam', text: 'good evening' },
  { type: 'comment', name: 'Maya', text: 'good evening' },
  { type: 'share', name: 'Heidi' }, { type: 'share', name: 'Omar' }]); // warmth 13, 5 real, muhabbet 19
s = await gift('Ava', 10);  // muhabbet 25, warmth 17, tea 1
s = await gift('Liam', 10); // muhabbet 31, warmth 21, tea 2
s = await gift('Maya', 10); // muhabbet 37, warmth 25, tea 3
await comment('Chaos1', 'DUMAN');
s = await state();
check('expiry setup: smoke incoming over 5 real guests, warmth 25, 3 teas served',
  s.smokeActive === true && s.pencere === 0 && s.warmth === 25 && s.teaServed === 3,
  `smokes=${s.smokes} warmth=${s.warmth} tea=${s.teaServed}`);
await page.screenshot({ path: path.join(OUT, '059-hazard.png') }); // inside the 8s window; expiry wait below still covers it
await page.waitForTimeout(8400); // 8s window expires uncountered
s = await state();
check('smoke expiry: warmth -3% (22), 2 teas go cold (1 left)',
  s.smokeWins === 1 && s.smokeActive === false && s.pencere === null &&
  s.warmth === 22 && s.teaServed === 1,
  `smokeWins=${s.smokeWins} warmth=${s.warmth} tea=${s.teaServed}`);
await reset();
await emit(['Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6'].map(n => ({ type: 'comment', name: n, text: 'good evening' })));
await page.waitForTimeout(100); // minder opens on 6th real guest
s = await state();
check('6 real guests seated: MINDER comeback opens', s.minder === 0 && s.realGuests === 6,
  `minder=${s.minder} guests=${s.realGuestNames}`);
await emit([{ type: 'comment', name: 'W1', text: 'MINDER' },
  { type: 'comment', name: 'W2', text: 'MINDER' }, { type: 'comment', name: 'W2', text: 'MINDER' }]); // duplicate
s = await state();
check('MINDER x2 distinct (duplicate ignored): still open at 2/3',
  s.minder === 2 && s.minderWins === 0, `minder=${s.minder}`);
await comment('W3', 'MINDER');
s = await state();
check('3rd MINDER brings back 3 guests (Q4,Q5,Q6) to front-row cushions, +3% warmth, minder crew +10 XP, comeback spent',
  s.minderWins === 1 && s.minder === null && s.minderUsed === true &&
  ['Q4', 'Q5', 'Q6'].every(n => s.seats[n] < 6) &&
  s.warmth === 9 && s.regulars.W1.xp === 10 && s.regulars.W1.rank === 1,
  `wins=${s.minderWins} seats=${JSON.stringify(s.seats)} warmth=${s.warmth}`);
await page.screenshot({ path: path.join(OUT, '059-minder.png') });

// ---- 7) muhabbet hitting 100 unspent: çay overboils ----
await reset();
await emit(['C1', 'C2', 'C3', 'C4', 'C5'].map(n => ({ type: 'comment', name: n, text: 'good evening' }))); // muhabbet 15
await emit(['P1', 'P2', 'P3', 'P4', 'P5'].map(n => ({ type: 'comment', name: n, text: 'ALKIS' }))); // muhabbet 45
s = await gift('Ava', 10);  // muhabbet 51, warmth 14
s = await gift('Liam', 199); // muhabbet 61, warmth 24
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // muhabbet 71, warmth 32
await emit([{ type: 'share', name: 'Heidi' }, { type: 'follow', name: 'Omar' }]); // muhabbet 81, warmth 40
await emit(['D1', 'D2', 'D3', 'D4', 'D5'].map(n => ({ type: 'comment', name: n, text: 'good evening' }))); // muhabbet 96
s = await state();
check('muhabbet at 96 (ALKIS-window edge), no overboil yet, warmth 45',
  s.muhabbet === 96 && s.overboils === 0 && s.warmth === 45,
  `muhabbet=${s.muhabbet} warmth=${s.warmth}`);
await emit([{ type: 'like', name: 'Grace', count: 75 }]); // muhabbet 99, warmth +3 = 48
s = await state();
check('muhabbet at 99, warmth 48 banked for the penalty', s.muhabbet === 99 && s.warmth === 48,
  `muhabbet=${s.muhabbet} warmth=${s.warmth}`);
await comment('D6', 'good evening'); // seat +1% warmth, comment charge +3 = 102 unspent -> overboil
s = await state();
check('muhabbet hitting 100 unspent: çay overboils, warmth -4% (45), muhabbet spent',
  s.overboils === 1 && s.muhabbet === 0 && s.warmth === 45,
  `overboils=${s.overboils} warmth=${s.warmth}`);

// ---- 8) smoke expiry penalty absorbed by golden-demlik shield ----
await reset();
for (let i = 0; i < 5; i++) s = await gift('Ava', 10); // 5 small gifts, demlik pending, muhabbet 30, warmth 20, 5 teas
await comment('Vic', 'DEMLIK'); // front cushion + tea + shield, warmth 21
await comment('Maya', 'good evening'); // 3rd real guest so DUMAN can be spotted, warmth 22
await comment('Chaos1', 'DUMAN');
s = await state();
check('shield setup: demlik claimed, shield up, Vic front row, 3 real guests, warmth 22, 6 teas, smoke incoming',
  s.shield === true && s.demlikClaims === 1 && s.seats.Vic < 6 && s.realGuests === 3 &&
  s.warmth === 22 && s.teaServed === 6 && s.smokeActive === true && s.pencere === 0,
  `guests=${s.realGuestNames} warmth=${s.warmth}`);
await page.waitForTimeout(8400); // 8s window expires uncountered
s = await state();
check('smoke expiry: golden-demlik shield absorbs the penalty (warmth/tea hold, Vic keeps front cushion, shield spent)',
  s.smokeWins === 1 && s.smokeActive === false && s.pencere === null &&
  s.shield === false && s.shieldedPenalties === 1 &&
  s.warmth === 22 && s.teaServed === 6 && s.seats.Vic < 6,
  `smokeWins=${s.smokeWins} warmth=${s.warmth} shielded=${s.shieldedPenalties}`);

// ---- 9) Sıra Regular XP persists in localStorage across reload; reset clears it ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: regular XP restored from localStorage (Ava 25 XP Sıra Yoldaşı on top), muhabbet fresh',
  s.topRegular && s.topRegular.name === 'Ava' && s.topRegular.xp === 25 &&
  s.topRegular.rank === 'Sıra Yoldaşı' && s.muhabbet === 0,
  `topRegular=${JSON.stringify(s.topRegular)} muhabbet=${s.muhabbet}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('059-sira-gecesi-regulars'));
check('reset clears regulars + localStorage', s.topRegular === null && stored === null,
  `topRegular=${JSON.stringify(s.topRegular)} stored=${stored}`);

// ---- 10) closing guard: depth words/gifts no-op, fresh evening after ----
s = await gift('Zoe', 1000);  // halay +25% warmth, muhabbet 14
s = await gift('Kai', 1000);  // warmth 50, muhabbet 28
s = await gift('Noah', 1000); // warmth 75, muhabbet 42
s = await gift('Maya', 1000); // warmth 100 in dance phase -> closing, muhabbet 56
check('evening reaches the closing at 100% warmth: evening 1 complete, muhabbet 56',
  s.closing === true && s.evening === 1 && s.warmth === 100 && s.muhabbet === 56 && s.giftsSeen === 4,
  `closing=${s.closing} muhabbet=${s.muhabbet} warmth=${s.warmth}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'ALKIS' }, { type: 'comment', name: 'Dan', text: 'UZUN' },
  { type: 'comment', name: 'Eve', text: 'PENCERE' }, { type: 'comment', name: 'Finn', text: 'DEMLIK' }]);
s = await gift('Leo', 10); // gift during closing: tea only, no depth effects
await page.screenshot({ path: path.join(OUT, '059-results.png') });
check('closing guard: depth words + gift are no-ops (muhabbet/votes/demlik frozen, no Leo XP)',
  s.closing === true && s.alkisBreaks === 0 && s.uzunVotes === 0 && s.tune === null &&
  s.goldenPending === 0 && s.demlikClaims === 0 && s.muhabbet === 56 && s.giftsSeen === 4 && !s.regulars.Leo,
  `closing=${s.closing} muhabbet=${s.muhabbet} giftsSeen=${s.giftsSeen}`);
for (let i = 0; i < 40 && s.closing; i++) { await page.waitForTimeout(250); s = await state(); }
check('fresh evening auto-starts: evening 2, warmth/muhabbet/tune/shield/demlik reset, guests reseat, regular XP persists (Zoe 20)',
  s.closing === false && s.evening === 2 && s.warmth === 0 && s.muhabbet === 0 &&
  s.tune === null && s.shield === false && s.goldenPending === 0 &&
  s.minder === null && s.minderUsed === false && s.regulars.Zoe.xp === 20 && s.realGuests === 0,
  `evening=${s.evening} muhabbet=${s.muhabbet} real=${s.realGuests}`);

// ---- 11) flood ----
await reset();
const flood = [];
const texts = ['good evening', 'UZUN', 'OYUN', 'ALKIS', 'DUMAN', 'PENCERE', 'MINDER', 'DEMLIK', 'uzun', 'oyun'];
for (let i = 0; i < 20; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: texts[i % texts.length] });
await emit(flood);
await emit([
  { type: 'gift', name: 'Fan0', coins: 10 },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'gift', name: 'Fan5', coins: 999 },
]);
await page.waitForTimeout(1800); // gift FIFO drains (350ms gaps)
await emit([
  { type: 'like', name: 'Fan0', count: 100 },
  { type: 'share', name: 'Fan0' },
]);
await page.waitForTimeout(400);
await emit([{ type: 'follow', name: 'Fan2' }]);
await page.waitForTimeout(600);
s = await state();
check('flood survived, caps hold, depth state sane (muhabbet 63, uzun tune, vote 1-2, smoke pencere 1/3, minder open, warmth 44)',
  s.totalGifts === 3 && s.muhabbet === 63 && s.alkisBreaks === 0 && s.overboils === 0 &&
  s.goldenPending === 0 && Object.keys(s.regulars).length === 12 &&
  s.tune === 'uzun' && s.uzunVotes === 1 && s.oyunVotes === 2 &&
  s.smokes === 1 && s.smokeActive === true && s.pencere === 1 && s.minder === 0 &&
  s.closing === false && s.warmth === 44 && s.realGuests === 6 && // Fan2 already seated by gift: follow adds no warmth
  s.topContributors[0] && s.topContributors[0].name === 'Fan5',
  `gifts=${s.totalGifts} muhabbet=${s.muhabbet} regulars=${Object.keys(s.regulars).length} guests=${s.realGuestNames} warmth=${s.warmth}`);
await page.screenshot({ path: path.join(OUT, '059-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '059-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-059: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
