// Depth proof for 056-last-farewell: node tests/depth-056.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (VIGIL glow TOLL 60-99 bell +4 tribute/step toward bier /
// 100 GUTTER -4 tribute, HYMN/SILENCE first-to-3 vote with real effects,
// cold DRAFT vs SHELTER x3 + expiry penalty -3 tribute/3 candles guttered,
// RELIGHT x3 back-rows comeback, GOLDEN LANTERN every 5 gifts LANTERN
// front+candle+shield, Vigil Keeper XP ranks persisted in localStorage),
// normal join/gift/share flow unchanged, closing guard, 0 pageerrors,
// screenshots tests/screenshots/depth/056-*.png. No ambient tribute tick in
// this game, so tribute assertions are exact.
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
const URL1 = `http://127.0.0.1:${port}/games/056-last-farewell/?sim=1`;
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
  await page.waitForTimeout(950); // moment FIFO gap 800ms + run
  return state();
}
const reset = async () => { await page.evaluate(() => window.__tiklive.reset()); await page.waitForTimeout(250); };

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: glow 0, no votes/mode, no draft/relight/lantern/shield/keeper, periodic draft armed, 3 house mourners, ceremony 1',
  s.glow === 0 && s.tolls === 0 && s.hymnVotes === 0 && s.silenceVotes === 0 && s.mode === null &&
  s.goldenPending === 0 && s.relight === null && s.shield === false &&
  s.topKeeper === null && s.closing === false && s.ceremonyNumber === 1 && s.realMourners === 0 && s.mourners === 3 &&
  s.drafts === 0 && s.draftInMs > 0 && s.draftInMs <= 50000,
  `glow=${s.glow} mode=${s.mode} draftInMs=${s.draftInMs} mourners=${s.mourners}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#lf-header'), scene: r('#lf-scene'),
    cta: document.getElementById('lf-cta').textContent, ctaBottom: r('#lf-cta').bottom };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above scene, scene >=1014px (not shrunk), CTA on stage',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1014 && rects.ctaBottom <= 1920,
  JSON.stringify(rects));
check('CTA teaches TOLL/SHELTER/LANTERN', /TOLL/.test(rects.cta) && /SHELTER/.test(rects.cta) && /LANTERN/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '056-idle.png') });

// ---- 2) normal join/gift unchanged; inactive depth words are no-ops ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'here to pay my respects' },
  { type: 'comment', name: 'Liam', text: 'rest in peace' }]);
s = await gift('Ava', 10); // small gift candle +2 tribute
check('normal join+gift: Ava+Liam real mourners, glow 12, Ava 6 XP, tribute 2, 1 candle',
  s.realMourners === 2 && s.mournerNames.slice(3).join() === 'Ava,Liam' &&
  s.glow === 12 && s.keepers.Ava.xp === 6 && s.mode === null &&
  s.tributePoints === 2 && s.candlesPlaced === 1,
  `mourners=${s.mournerNames} glow=${s.glow} tribute=${s.tributePoints}`);
await emit([ // SHELTER no draft, RELIGHT not open, LANTERN none pending, DRAFT <3 real
  { type: 'comment', name: 'Cleo', text: 'SHELTER' }, { type: 'comment', name: 'Dan', text: 'RELIGHT' },
  { type: 'comment', name: 'Eve', text: 'LANTERN' }, { type: 'comment', name: 'Finn', text: 'DRAFT' }]);
s = await state();
check('SHELTER/RELIGHT/LANTERN/DRAFT with nothing active: no-op, no XP, glow/mourners untouched',
  s.shelterWins === 0 && s.relightWins === 0 && s.lanternClaims === 0 && s.drafts === 0 &&
  s.glow === 12 && s.realMourners === 2 &&
  !s.keepers.Cleo && !s.keepers.Dan && !s.keepers.Eve && !s.keepers.Finn,
  `glow=${s.glow} real=${s.realMourners}`);
await comment('Hank', 'toll please'); // exact-word only: normal comment, joins mourners
s = await state();
check('"toll please" is not a command: Hank joined, glow 15, Hank 1 XP, no bell toll',
  s.mournerNames.includes('Hank') && s.glow === 15 && s.tolls === 0 && s.keepers.Hank.xp === 1,
  `mourners=${s.mournerNames} glow=${s.glow}`);

// ---- 3) HYMN/SILENCE vote: switchable, first to 3, both effects real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'HYMN' },
  { type: 'comment', name: 'Ben', text: 'silence' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'HYMN' }]);
s = await state();
check('HYMN leading 2-1 but under 3: no tone yet, voters +2 XP, nobody joined',
  s.mode === null && s.hymnVotes === 2 && s.silenceVotes === 1 && s.keepers.Ava.xp === 2 && s.realMourners === 0,
  `mode=${s.mode} votes=${s.hymnVotes}-${s.silenceVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'SILENCE' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'SILENCE' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no tone, no double XP',
  s.mode === null && s.hymnVotes === 1 && s.silenceVotes === 2 && s.keepers.Cleo.xp === 2,
  `votes=${s.hymnVotes}-${s.silenceVotes}`);
await comment('Dave', 'SILENCE'); // third silence vote
s = await state();
check('first to 3: SILENCE tone for ~45s, votes reset',
  s.mode === 'silence' && s.hymnVotes === 0 && s.silenceVotes === 0 && s.modeRemainingMs > 40000,
  `mode=${s.mode} remaining=${s.modeRemainingMs}`);
await emit([{ type: 'share', name: 'Heidi' }, { type: 'follow', name: 'Omar' }]);
s = await state();
check('SILENCE effect: share+follow earn +11 tribute (5+2 / 2+2), glow 10, Omar holds candle',
  s.tributePoints === 11 && s.glow === 10 && s.candleHolders.includes('Omar'),
  `tribute=${s.tributePoints} glow=${s.glow}`);
await emit([{ type: 'comment', name: 'Ivy', text: 'HYMN' },
  { type: 'comment', name: 'Jack', text: 'HYMN' }, { type: 'comment', name: 'Kim', text: 'HYMN' }]);
s = await state();
check('fresh vote first to 3: HYMN tone replaces SILENCE', s.mode === 'hymn' && s.modeRemainingMs > 40000,
  `mode=${s.mode}`);
s = await gift('Leo', 10); // small gift +2 +2 hymn bonus
check('HYMN effect: small gift earns +4 tribute (2+2 bonus), glow 16, candle placed',
  s.tributePoints === 15 && s.glow === 16 && s.candlesPlaced === 1,
  `tribute=${s.tributePoints} glow=${s.glow}`);

// ---- 4) TOLL charges then rings at 60; GOLDEN LANTERN at 5th gift ----
await reset();
await comment('Mia', 'TOLL'); // under 60: reaches for rope +6, joins mourners
s = await state();
check('TOLL under 60 adds glow: 6, no toll, Mia joined, no XP',
  s.glow === 6 && s.tolls === 0 && s.mournerNames.includes('Mia') && !s.keepers.Mia,
  `glow=${s.glow} mourners=${s.mournerNames}`);
await reset();
s = await gift('Ava', 10);   // glow 6, tribute 2
s = await gift('Liam', 199); // glow 16, tribute 7 (wailing women)
s = await gift('Ava', 199);  // glow 26, tribute 12 (band)
s = await gift('Liam', 10);  // glow 32, tribute 14
check('glow charged to 32 (gifts), 2 real mourners, tribute 14, no lantern yet',
  s.glow === 32 && s.realMourners === 2 && s.giftsSeen === 4 && s.goldenPending === 0 && s.tributePoints === 14,
  `glow=${s.glow} real=${s.realMourners} tribute=${s.tributePoints}`);
s = await gift('Ava', 10); // 5th gift: golden lantern raised, glow 38, tribute 16
check('5th gift: GOLDEN LANTERN pending, glow 38, tribute 16',
  s.goldenPending === 1 && s.glow === 38 && s.tributePoints === 16,
  `golden=${s.goldenPending} glow=${s.glow}`);
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // +10 glow = 48, +8 tribute = 24
await page.waitForTimeout(1000); // like meter tribute lands
s = await state();
check('200 likes charge glow to 48, tribute 24 (Procession)', s.glow === 48 && s.tributePoints === 24 && s.phaseIndex === 2,
  `glow=${s.glow} tribute=${s.tributePoints} phase=${s.phase}`);
await emit([{ type: 'share', name: 'Heidi' }, { type: 'follow', name: 'Omar' }]); // glow 58, tribute 31
await comment('Heidi', 'standing with you all'); // comment charge +3 = 61 (TOLL window)
s = await state();
check('share/follow/comment charge glow to 61 (TOLL window), tribute 31, 4 real mourners',
  s.glow === 61 && s.tributePoints === 31 && s.realMourners === 4,
  `glow=${s.glow} mourners=${s.mournerNames}`);
const stripDom = await page.evaluate(() => ({
  glow: document.getElementById('d-glow').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows TOLL ready/vote/lantern/rank',
  /TOLL 61/.test(stripDom.glow) && /HYMN 0/.test(stripDom.vote) &&
  /LANTERN/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '056-feature.png') });
const avaIdxBeforeToll = s.mournerNames.indexOf('Ava');
await comment('Ava', 'TOLL'); // bell tolls: +4 tribute, Ava steps 2 toward bier, candle lit
s = await state();
check('TOLL at 61: bell tolls, glow spent, Ava steps 2 places forward with candle, tribute 35, Ava Lantern Keeper (28 XP)',
  s.tolls === 1 && s.glow === 0 && s.mournerNames.indexOf('Ava') === avaIdxBeforeToll - 2 &&
  s.candleHolders.includes('Ava') && s.tributePoints === 35 &&
  s.keepers.Ava.xp === 28 && s.keepers.Ava.rank === 2,
  `tolls=${s.tolls} mourners=${s.mournerNames} tribute=${s.tributePoints}`);
await comment('Vic', 'LANTERN'); // claims golden lantern: front, candle, shield
s = await state();
check('LANTERN claims golden lantern: Vic at procession front with candle, shield up, Vic 15 XP',
  s.lanternClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  s.mournerNames[0] === 'Vic' && s.candleHolders.includes('Vic') && s.keepers.Vic.xp === 15,
  `claims=${s.lanternClaims} mourners=${s.mournerNames}`);

// ---- 5) cold DRAFT vs SHELTER x3 ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'with love' },
  { type: 'comment', name: 'Liam', text: 'with love' },
  { type: 'comment', name: 'Maya', text: 'with love' }]); // 3 real mourners, glow 9
await comment('Chaos1', 'DRAFT');
s = await state();
check('DRAFT slips through: hazard on, SHELTER open, spotter tally up',
  s.draftActive === true && s.drafts === 1 && s.shelter === 0 && s.topDraftCaller.name === 'Chaos1' && s.realMourners === 3,
  `drafts=${s.drafts} shelter=${s.shelter}`);
await page.screenshot({ path: path.join(OUT, '056-hazard.png') });
await comment('Chaos2', 'DRAFT'); // active / 20s cooldown
s = await state();
check('second DRAFT inside cooldown is a no-op', s.drafts === 1, `drafts=${s.drafts}`);
await emit([{ type: 'comment', name: 'L1', text: 'SHELTER' },
  { type: 'comment', name: 'L2', text: 'SHELTER' },
  { type: 'comment', name: 'L2', text: 'SHELTER' }]); // duplicate
s = await state();
check('SHELTER x2 distinct (duplicate ignored): draft still blowing at 2/3',
  s.shelter === 2 && s.shelterWins === 0 && s.draftActive === true, `shelter=${s.shelter}`);
await comment('L3', 'SHELTER');
s = await state();
check('3rd SHELTER cups the flames: +10 glow, shelter crew +5 XP each, mourners intact',
  s.shelterWins === 1 && s.shelter === null && s.draftActive === false &&
  s.glow === 19 && s.keepers.L1.xp === 5 && s.realMourners === 3,
  `wins=${s.shelterWins} glow=${s.glow}`);

// ---- 6) draft expiry penalty; RELIGHT x3 back-rows comeback ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'with love' },
  { type: 'comment', name: 'Liam', text: 'with love' },
  { type: 'comment', name: 'Maya', text: 'with love' },
  { type: 'share', name: 'Heidi' }, { type: 'share', name: 'Omar' }]); // tribute 10, 5 real, glow 19
s = await gift('Ava', 10);  // glow 25, tribute 12, candle 1
s = await gift('Liam', 10); // glow 31, tribute 14, candle 2
s = await gift('Maya', 10); // glow 37, tribute 16, candle 3
await comment('Chaos1', 'DRAFT');
s = await state();
check('expiry setup: draft incoming over 5 real mourners, tribute 16, 3 placed candles',
  s.draftActive === true && s.shelter === 0 && s.tributePoints === 16 && s.candlesPlaced === 3,
  `drafts=${s.drafts} tribute=${s.tributePoints} candles=${s.candlesPlaced}`);
await page.waitForTimeout(8400); // 8s window expires uncountered
s = await state();
check('draft expiry: tribute -3 (13), 3 placed candles guttered out',
  s.draftWins === 1 && s.draftActive === false && s.shelter === null &&
  s.tributePoints === 13 && s.candlesPlaced === 0,
  `draftWins=${s.draftWins} tribute=${s.tributePoints} candles=${s.candlesPlaced}`);
await reset();
await emit(['Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6'].map(n => ({ type: 'comment', name: n, text: 'standing here' })));
await page.waitForTimeout(100); // relight opens on 6th real mourner
s = await state();
check('6 real mourners standing: RELIGHT comeback opens', s.relight === 0 && s.realMourners === 6,
  `relight=${s.relight} mourners=${s.mournerNames}`);
await emit([{ type: 'comment', name: 'W1', text: 'RELIGHT' },
  { type: 'comment', name: 'W2', text: 'RELIGHT' }, { type: 'comment', name: 'W2', text: 'RELIGHT' }]); // duplicate
s = await state();
check('RELIGHT x2 distinct (duplicate ignored): still open at 2/3',
  s.relight === 2 && s.relightWins === 0, `relight=${s.relight}`);
await comment('W3', 'RELIGHT');
s = await state();
check('3rd RELIGHT brings back 3 mourners (Q4,Q5,Q6) to the front with candles, +3 tribute, relight crew +10 XP, comeback spent',
  s.relightWins === 1 && s.relight === null && s.relightUsed === true &&
  s.mournerNames.slice(0, 3).join() === 'Q4,Q5,Q6' &&
  ['Q4', 'Q5', 'Q6'].every(n => s.candleHolders.includes(n)) &&
  s.tributePoints === 3 && s.keepers.W1.xp === 10 && s.keepers.W1.rank === 1,
  `wins=${s.relightWins} mourners=${s.mournerNames} tribute=${s.tributePoints}`);
await page.screenshot({ path: path.join(OUT, '056-relight.png') });

// ---- 7) glow hitting 100 unspent: candles GUTTER ----
await reset();
await emit(['C1', 'C2', 'C3', 'C4', 'C5'].map(n => ({ type: 'comment', name: n, text: 'standing here' }))); // glow 15
await emit(['P1', 'P2', 'P3', 'P4', 'P5'].map(n => ({ type: 'comment', name: n, text: 'TOLL' }))); // glow 45
s = await gift('Ava', 10);  // glow 51, tribute 2
s = await gift('Liam', 199); // glow 61, tribute 7
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // glow 71, tribute +8 = 15
await page.waitForTimeout(1000);
await emit([{ type: 'share', name: 'Heidi' }, { type: 'follow', name: 'Omar' }]); // glow 81, tribute 22
await emit(['D1', 'D2', 'D3', 'D4', 'D5'].map(n => ({ type: 'comment', name: n, text: 'standing here' }))); // glow 96
s = await state();
check('glow at 96 (TOLL-window edge), no gutter yet, tribute 22',
  s.glow === 96 && s.gutters === 0 && s.tributePoints === 22,
  `glow=${s.glow} tribute=${s.tributePoints}`);
await emit([{ type: 'like', name: 'Grace', count: 75 }]); // glow 99, tribute +3 = 25
await page.waitForTimeout(1000);
s = await state();
check('glow at 99, tribute 25 banked for the penalty', s.glow === 99 && s.tributePoints === 25,
  `glow=${s.glow} tribute=${s.tributePoints}`);
await comment('D6', 'standing here'); // comment charge +3 = 102 unspent -> gutter
s = await state();
check('glow hitting 100 unspent: GUTTER, tribute -4 (21), glow spent',
  s.gutters === 1 && s.glow === 0 && s.tributePoints === 21,
  `gutters=${s.gutters} tribute=${s.tributePoints}`);

// ---- 8) draft expiry penalty absorbed by golden-lantern shield ----
await reset();
for (let i = 0; i < 5; i++) s = await gift('Ava', 10); // 5 small gifts, lantern pending, glow 30, tribute 10, 5 candles
await comment('Vic', 'LANTERN'); // front + candle + shield
await comment('Maya', 'standing here'); // 3rd real mourner so DRAFT can be spotted, glow 33
s = await state();
check('shield setup: lantern claimed, shield up, Vic at front, 3 real mourners, tribute 10, 5 candles',
  s.shield === true && s.lanternClaims === 1 && s.mournerNames[0] === 'Vic' && s.realMourners === 3 &&
  s.tributePoints === 10 && s.candlesPlaced === 5,
  `mourners=${s.mournerNames} tribute=${s.tributePoints}`);
await comment('Chaos1', 'DRAFT');
s = await state();
check('draft incoming for shield test', s.draftActive === true && s.shelter === 0, `drafts=${s.drafts}`);
await page.waitForTimeout(8400); // 8s window expires uncountered
s = await state();
check('draft expiry: lantern shield absorbs the penalty (tribute/candles hold, Vic keeps front, shield spent)',
  s.draftWins === 1 && s.draftActive === false && s.shelter === null &&
  s.shield === false && s.shieldedPenalties === 1 &&
  s.tributePoints === 10 && s.candlesPlaced === 5 && s.mournerNames[0] === 'Vic',
  `draftWins=${s.draftWins} tribute=${s.tributePoints} shielded=${s.shieldedPenalties}`);

// ---- 9) Vigil Keeper XP persists in localStorage across reload; reset clears it ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: keeper XP restored from localStorage (Ava 25 XP Lantern Keeper on top), glow fresh',
  s.topKeeper && s.topKeeper.name === 'Ava' && s.topKeeper.xp === 25 && s.topKeeper.rank === 'Lantern Keeper' && s.glow === 0,
  `topKeeper=${JSON.stringify(s.topKeeper)} glow=${s.glow}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('056-last-farewell-keepers'));
check('reset clears keepers + localStorage', s.topKeeper === null && stored === null,
  `topKeeper=${JSON.stringify(s.topKeeper)} stored=${stored}`);

// ---- 10) closing guard: depth words/gifts no-op, fresh ceremony after ----
s = await gift('Zoe', 999);  // tribute 12, glow 14, doves
s = await gift('Kai', 999);  // tribute 24, glow 28
s = await gift('Noah', 999); // tribute 36, glow 42
s = await gift('Maya', 10);  // tribute 38, glow 48, giftsSeen 4
await emit([{ type: 'share', name: 'Ivy' }]); // tribute 43 capped 40 -> closing, glow 53
s = await state();
check('ceremony reaches the farewell closing: ceremony 1 complete, glow 53',
  s.closing === true && s.ceremoniesCompleted === 1 && s.glow === 53 && s.giftsSeen === 4,
  `closing=${s.closing} glow=${s.glow} tribute=${s.tributePoints}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'TOLL' }, { type: 'comment', name: 'Dan', text: 'HYMN' },
  { type: 'comment', name: 'Eve', text: 'SHELTER' }, { type: 'comment', name: 'Finn', text: 'LANTERN' }]);
s = await gift('Leo', 10); // gift during closing: candle only, no depth effects
await page.screenshot({ path: path.join(OUT, '056-results.png') });
check('closing guard: depth words + gift are no-ops (glow/votes/lantern frozen, no Leo XP)',
  s.closing === true && s.tolls === 0 && s.hymnVotes === 0 && s.mode === null &&
  s.goldenPending === 0 && s.lanternClaims === 0 && s.glow === 53 && s.giftsSeen === 4 && !s.keepers.Leo,
  `closing=${s.closing} glow=${s.glow} giftsSeen=${s.giftsSeen}`);
for (let i = 0; i < 40 && s.closing; i++) { await page.waitForTimeout(250); s = await state(); }
check('fresh ceremony auto-starts: ceremony 2, glow/mode/shield/lantern reset, RELIGHT reopens (6 mourners stay), keeper XP persists (Zoe 20)',
  s.closing === false && s.ceremonyNumber === 2 && s.tributePoints === 0 && s.glow === 0 &&
  s.mode === null && s.shield === false && s.goldenPending === 0 &&
  s.relight === 0 && s.relightUsed === false && s.keepers.Zoe.xp === 20 && s.realMourners === 6,
  `ceremony=${s.ceremonyNumber} glow=${s.glow} real=${s.realMourners}`);

// ---- 11) flood ----
await reset();
const flood = [];
const texts = ['standing here', 'HYMN', 'SILENCE', 'TOLL', 'DRAFT', 'SHELTER', 'RELIGHT', 'LANTERN', 'hymn', 'silence'];
for (let i = 0; i < 20; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: texts[i % texts.length] });
await emit(flood);
await emit([
  { type: 'gift', name: 'Fan0', coins: 10 },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'gift', name: 'Fan5', coins: 999 },
]);
await page.waitForTimeout(2800); // gift FIFO drains (800ms gaps)
await emit([
  { type: 'like', name: 'Fan0', count: 100 },
  { type: 'share', name: 'Fan0' },
]);
await page.waitForTimeout(1000);
await emit([{ type: 'follow', name: 'Fan2' }]);
await page.waitForTimeout(900);
s = await state();
check('flood survived, caps hold, depth state sane (glow 63, hymn mode, vote 1-2, draft shelter 1/3, tribute 36)',
  s.totalGifts === 3 && s.glow === 63 && s.tolls === 0 && s.gutters === 0 &&
  s.goldenPending === 0 && Object.keys(s.keepers).length === 12 &&
  s.mode === 'hymn' && s.hymnVotes === 1 && s.silenceVotes === 2 &&
  s.drafts === 1 && s.draftActive === true && s.shelter === 1 && s.relight === 0 &&
  s.closing === false && s.tributePoints === 36 && s.realMourners === 6 &&
  s.topContributors[0] && s.topContributors[0].name === 'Fan5',
  `gifts=${s.totalGifts} glow=${s.glow} keepers=${Object.keys(s.keepers).length} mourners=${s.mournerNames} tribute=${s.tributePoints}`);
await page.screenshot({ path: path.join(OUT, '056-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '056-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-056: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
