// Depth proof for 076-temple-blessing: node tests/depth-076.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (GLOW charge claim 60-99 radiant blessing / 100 flare,
// DAWN/DUSK first-to-3 rite vote with real charge effects, GUST vs
// SHELTER x3 + expiry snuffing step lamps, KINDLE x3 comeback for the
// trailing patron contender, GOLDEN LOTUS every 5 gifts front-row+shield,
// Temple Keeper XP ranks persisted in localStorage), normal prayer/gift/
// like/follow/share flow unchanged, blessing-round crowning re-arming
// KINDLE while glow/crew persist, 0 pageerrors, screenshots
// tests/screenshots/depth/076-*.png.
// Blessing round is 11s (test scale), so each section resets first;
// devotion/glow/crew survive round crowning by design.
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
const URL1 = `http://127.0.0.1:${port}/games/076-temple-blessing/?sim=1`;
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
  await page.waitForTimeout(150);
  return state();
}
const reset = async () => { await page.evaluate(() => window.__tiklive.reset()); await page.waitForTimeout(250); };
async function pollUntil(fn, maxTicks = 56, tickMs = 250) {
  let s = await state();
  for (let i = 0; i < maxTicks && !fn(s); i++) { await page.waitForTimeout(tickMs); s = await state(); }
  return s;
}

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: glow 0, no votes/mode, no gust/kindle/lotus/shield/crew, periodic gust armed, round 1',
  s.glow === 0 && s.glowClaims === 0 && s.dawnVotes === 0 && s.duskVotes === 0 && s.mode === null &&
  s.goldenPending === 0 && s.kindle === null && s.shield === false &&
  s.topCrew === null && s.round === 1 && s.hazards === 0 &&
  s.hazardInMs > 0 && s.hazardInMs <= 50000,
  `glow=${s.glow} mode=${s.mode} hazardInMs=${s.hazardInMs} round=${s.round}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#tb-header'),
    scene: r('#tb-scene'), cta: document.getElementById('tb-cta').textContent, ctaBottom: r('#tb-cta').bottom };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above scene, scene 956px (not shrunk), CTA bottom <=1400',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 955 && rects.ctaBottom <= 1400,
  JSON.stringify(rects));
check('CTA teaches GLOW/SHELTER/LOTUS', /GLOW/.test(rects.cta) && /SHELTER/.test(rects.cta) && /LOTUS/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '076-idle.png') });

// ---- 2) normal prayer/chat/gift/like unchanged; inactive depth words are no-ops ----
await reset();
await comment('Ava', 'bless this stream'); // prayer: petal, devotion 1, glow 3
await comment('Liam', 'hello hall'); // plain chat: glow 6
s = await gift('Ava', 10); // small: incense, devotion 3, glow 12, Ava 6 XP
check('prayer+chat+gift: devotion 3, glow 12, incense 1, Ava 6 XP, figures seated',
  s.devotion === 3 && s.glow === 12 && s.incense === 1 && s.offerings === 1 &&
  s.crew.Ava.xp === 6 && s.figureNames.includes('Ava') && s.figureNames.includes('Liam'),
  `dev=${s.devotion} glow=${s.glow}`);
await emit([{ type: 'like', name: 'Maya', count: 50 }]); // smoke batches: devotion +5, glow +2
s = await state();
check('50 likes batched: devotion 8, glow 14', s.devotion === 8 && s.glow === 14,
  `dev=${s.devotion} glow=${s.glow}`);
await emit([ // SHELTER no gust, KINDLE not open, LOTUS none pending, GUST <3 keepers
  { type: 'comment', name: 'Cleo', text: 'SHELTER' }, { type: 'comment', name: 'Dan', text: 'KINDLE' },
  { type: 'comment', name: 'Eve', text: 'LOTUS' }, { type: 'comment', name: 'Finn', text: 'GUST' }]);
s = await state();
check('SHELTER/KINDLE/LOTUS/GUST with nothing active: no-op, no XP, glow untouched',
  s.shelterWins === 0 && s.kindleWins === 0 && s.lotusClaims === 0 && s.hazards === 0 &&
  s.glow === 14 && !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve && !s.crew.Finn,
  `glow=${s.glow}`);
await comment('Hank', 'glow please'); // exact-word only: plain chat charge
s = await state();
check('"glow please" is not a command: glow 17, Hank 1 XP, no claim',
  s.glow === 17 && s.glowClaims === 0 && s.crew.Hank.xp === 1, `glow=${s.glow}`);
await emit([{ type: 'follow', name: 'Ethan' }]); // front row, devotion 9, glow 22
s = await state();
check('follow unchanged: Ethan front row, devotion 9, glow 22, Ethan 5 XP',
  s.devotion === 9 && s.glow === 22 && s.crew.Ethan.xp === 5 && s.frontNames.includes('Ethan'),
  `dev=${s.devotion} glow=${s.glow}`);
await emit([{ type: 'share', name: 'Noah' }]); // lantern, devotion 10, glow 27
s = await state();
check('share unchanged: lantern 1, devotion 10, glow 27, Noah 3 XP',
  s.lanterns === 1 && s.devotion === 10 && s.glow === 27 && s.crew.Noah.xp === 3,
  `dev=${s.devotion} glow=${s.glow}`);

// ---- 3) DAWN/DUSK rite vote: switchable, first to 3, both effects real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'DAWN' },
  { type: 'comment', name: 'Ben', text: 'dusk' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'DAWN' }]);
s = await state();
check('DAWN leading 2-1 but under 3: no rite yet, voters +2 XP',
  s.mode === null && s.dawnVotes === 2 && s.duskVotes === 1 && s.crew.Ava.xp === 2,
  `mode=${s.mode} votes=${s.dawnVotes}-${s.duskVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'DUSK' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'DUSK' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no rite, no double XP',
  s.mode === null && s.dawnVotes === 1 && s.duskVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.dawnVotes}-${s.duskVotes}`);
await comment('Dave', 'DUSK'); // third dusk vote
s = await state();
check('first to 3: DUSK rite for ~45s, votes reset',
  s.mode === 'dusk' && s.dawnVotes === 0 && s.duskVotes === 0 && s.modeRemainingMs > 40000,
  `mode=${s.mode} remaining=${s.modeRemainingMs}`);
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // dusk: like glow double +20
s = await state();
check('DUSK effect: 200 likes charge glow double (+20)', s.glow === 20, `glow=${s.glow}`);
await emit([{ type: 'comment', name: 'Ivy', text: 'DAWN' },
  { type: 'comment', name: 'Jack', text: 'DAWN' }, { type: 'comment', name: 'Kim', text: 'DAWN' }]);
s = await state();
check('fresh vote first to 3: DAWN rite replaces DUSK', s.mode === 'dawn' && s.modeRemainingMs > 40000,
  `mode=${s.mode}`);
await emit([{ type: 'share', name: 'Eve' }]); // dawn: share glow double +10
s = await state();
check('DAWN effect: share charges glow double (20->30), Eve 3 XP', s.glow === 30 && s.crew.Eve.xp === 3,
  `glow=${s.glow}`);

// ---- 4) GLOW taps then radiant-blesses at 60+; GOLDEN LOTUS at 5th gift ----
await reset();
await comment('Mia', 'GLOW'); // under 60: tends the lamps +6, no XP
s = await state();
check('GLOW under 60 adds glow: 6, no claim, no XP',
  s.glow === 6 && s.glowClaims === 0 && !s.crew.Mia, `glow=${s.glow}`);
s = await gift('Ava', 10);   // glow 12, gifts 1, devotion 2
s = await gift('Liam', 10);  // glow 18, gifts 2, devotion 4
s = await gift('Ava', 10);   // glow 24, gifts 3, devotion 6
s = await gift('Liam', 10);  // glow 30, gifts 4, devotion 8
check('glow charged to 30 (tap+gifts), no golden lotus yet',
  s.glow === 30 && s.giftsSeen === 4 && s.goldenPending === 0 && s.devotion === 8, `glow=${s.glow}`);
s = await gift('Ava', 10); // 5th gift: golden lotus blooms, glow 36, devotion 10
check('5th gift: GOLDEN LOTUS pending, glow 36',
  s.goldenPending === 1 && s.glow === 36 && s.devotion === 10, `golden=${s.goldenPending} glow=${s.glow}`);
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // glow +10 = 46, devotion +20 = 30
await emit([{ type: 'share', name: 'Ava' }, { type: 'follow', name: 'Liam' }]); // glow 56, devotion 32
await comment('Heidi', 'hello hall'); // plain chat charge +3 = 59
await comment('Nina', 'GLOW'); // lamp tending +6 = 65 (GLOW window)
s = await state();
check('likes/share/follow/chat/tap charge glow to 65 (GLOW window), devotion 32',
  s.glow === 65 && s.devotion === 32, `glow=${s.glow} dev=${s.devotion}`);
const stripDom = await page.evaluate(() => ({
  glow: document.getElementById('d-glow').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows GLOW ready/vote/lotus/rank',
  /GLOW 65/.test(stripDom.glow) && /DAWN 0/.test(stripDom.vote) &&
  /LOTUS/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '076-feature.png') });
await comment('Vic', 'GLOW'); // radiant blessing: glow spent, +4 devotion, lamp lit, Vic 10 XP
s = await state();
const vicFigure = s.topPatrons.find(f => f.name === 'Vic');
check('GLOW at 65: radiant blessing lands, glow spent, devotion 36, lamp lit, Vic figure +4, Vic 10 XP',
  s.glowClaims === 1 && s.glow === 0 && s.devotion === 36 && s.lamps === 1 &&
  vicFigure && vicFigure.devotion === 4 && s.crew.Vic.xp === 10,
  `claims=${s.glowClaims} dev=${s.devotion} lamps=${s.lamps} vic=${JSON.stringify(vicFigure)}`);
await comment('Vic', 'LOTUS'); // claims golden lotus: front row, bloom, shield
s = await state();
check('LOTUS claims golden lotus: shield up, Vic front row, pond lotus 1, Vic 25 XP Bell Ringer',
  s.lotusClaims === 1 && s.goldenPending === 0 && s.shield === true && s.lotus === 1 &&
  s.frontNames.includes('Vic') && s.crew.Vic.xp === 25 && s.crew.Vic.rank === 2 &&
  s.topCrew.name === 'Vic',
  `claims=${s.lotusClaims} front=${JSON.stringify(s.frontNames)} topCrew=${JSON.stringify(s.topCrew)}`);

// ---- 5) GUST vs SHELTER x3 ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'hello' },
  { type: 'comment', name: 'Liam', text: 'hello' },
  { type: 'comment', name: 'Maya', text: 'hello' }]); // glow 9, crew 3
s = await gift('Maya', 199); // medium: lotus+lamp, devotion 5, glow 19
await comment('Chaos1', 'GUST');
s = await state();
check('GUST spotted: hazard on, SHELTER open, spotter tally up, lamp lit to defend',
  s.hazardActive === true && s.hazards === 1 && s.shelter === 0 && s.lamps === 1 &&
  s.topGustCaller.name === 'Chaos1',
  `hazards=${s.hazards} shelter=${s.shelter}`);
await comment('Chaos2', 'GUST'); // active / 20s cooldown
s = await state();
check('second GUST inside cooldown is a no-op', s.hazards === 1, `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'L1', text: 'SHELTER' },
  { type: 'comment', name: 'L2', text: 'SHELTER' },
  { type: 'comment', name: 'L2', text: 'SHELTER' }]); // duplicate
s = await state();
check('SHELTER x2 distinct (duplicate ignored): gust still blowing at 2/3',
  s.shelter === 2 && s.shelterWins === 0 && s.hazardActive === true, `shelter=${s.shelter}`);
await comment('L3', 'SHELTER');
s = await state();
check('3rd SHELTER cups the flames: +10 glow, lamp holds, shelter crew +5 XP each',
  s.shelterWins === 1 && s.shelter === null && s.hazardActive === false &&
  s.glow === 29 && s.lamps === 1 && s.crew.L1.xp === 5,
  `wins=${s.shelterWins} glow=${s.glow}`);
// hazard screenshot in its own setup (a slow screenshot must not eat the 8s window above)
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'hello' },
  { type: 'comment', name: 'Liam', text: 'hello' },
  { type: 'comment', name: 'Maya', text: 'hello' }]);
await gift('Maya', 199);
await comment('Chaos1', 'GUST');
await page.screenshot({ path: path.join(OUT, '076-hazard.png') });

// ---- 6) gust expiry penalty: step lamps snuffed, devotion -2 ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'hello' },
  { type: 'comment', name: 'Liam', text: 'hello' },
  { type: 'comment', name: 'Maya', text: 'hello' }]); // glow 9, crew 3
await gift('Maya', 199); // lamps 1, devotion 5, glow 19
s = await gift('Noah', 199); // lamps 2, devotion 10, glow 29
await comment('Chaos1', 'GUST');
s = await state();
check('expiry setup: gust blowing, 2 lamps lit, devotion 10',
  s.hazardActive === true && s.shelter === 0 && s.lamps === 2 && s.devotion === 10,
  `lamps=${s.lamps} dev=${s.devotion}`);
s = await pollUntil(x => x.hazardWins === 1, 56); // 8s window expires uncountered
check('gust expiry: 2 lamps snuffed, devotion 10->8, gust spent',
  s.hazardWins === 1 && s.shelter === null && s.lamps === 0 && s.snuffed === 2 && s.devotion === 8,
  `wins=${s.hazardWins} lamps=${s.lamps} dev=${s.devotion}`);

// ---- 7) KINDLE x3 trailing-patron comeback ----
await reset();
await gift('Ava', 999); // large: devotion 12, glow 14, Ava leads the round
s = await gift('Liam', 10); // devotion 14, glow 20, Liam trails by 989
check('trailing contender: KINDLE opens for Liam',
  s.kindle === 0 && s.kindleTarget === 'Liam' && s.devotion === 14 && s.glow === 20,
  `kindle=${s.kindle} target=${s.kindleTarget}`);
await emit([{ type: 'comment', name: 'W1', text: 'KINDLE' },
  { type: 'comment', name: 'W2', text: 'KINDLE' }, { type: 'comment', name: 'W2', text: 'KINDLE' }]); // duplicate
s = await state();
check('KINDLE x2 distinct (duplicate ignored): still open at 2/3',
  s.kindle === 2 && s.kindleWins === 0, `kindle=${s.kindle}`);
await comment('W3', 'KINDLE');
s = await state();
const liamFigure = s.topPatrons.find(f => f.name === 'Liam');
check('3rd KINDLE lifts Liam: front row, devotion 17, Liam figure devotion 5, comeback spent, kindlers +10 XP',
  s.kindleWins === 1 && s.kindle === null && s.kindleUsed === true && s.devotion === 17 &&
  s.frontNames.includes('Liam') && liamFigure && liamFigure.devotion === 5 &&
  s.crew.W1.xp === 10 && s.crew.W1.rank === 1,
  `wins=${s.kindleWins} dev=${s.devotion} liam=${JSON.stringify(liamFigure)}`);
await page.screenshot({ path: path.join(OUT, '076-comeback.png') });

// ---- 8) glow hitting 100 unspent: FLARE ----
await reset();
await comment('Ava', 'hello'); // glow 3
s = await gift('Ava', 199); // medium: lamps 1, devotion 5, glow 13
await emit(Array.from({ length: 28 }, (_, i) => ({ type: 'comment', name: 'C' + i, text: 'hello' }))); // glow 13+84=97
await emit([{ type: 'like', name: 'Grace', count: 40 }]); // glow +2 = 99, devotion +4 = 9
s = await state();
check('glow at 99 (GLOW-window edge), no flare yet', s.glow === 99 && s.overflows === 0 && s.devotion === 9,
  `glow=${s.glow} dev=${s.devotion}`);
await comment('C99', 'hello'); // plain chat charge +3 = 102 unspent -> flare
s = await state();
check('glow hitting 100 unspent: FLARE, glow spent, devotion 9->6, lamp snuffed',
  s.overflows === 1 && s.glow === 0 && s.devotion === 6 && s.lamps === 0 && s.snuffed === 1,
  `overflows=${s.overflows} dev=${s.devotion} lamps=${s.lamps}`);

// ---- 9) gust expiry penalty absorbed by golden-lotus shield ----
await reset();
await comment('Ruby', 'hello'); // glow 3, Ruby 1 XP
await emit(Array.from({ length: 5 }, () => ({ type: 'gift', name: 'Ruby', coins: 10 }))); // glow 33, devotion 10, lotus pending, Ruby 26 XP
await comment('Vic', 'LOTUS'); // front row + shield
await comment('Nina', 'hello'); // 3rd keeper so GUST can be spotted, glow 36
s = await gift('Maya', 199); // lamps 1, devotion 15, glow 46
check('shield setup: lotus claimed, shield up, glow 46, devotion 15, Ruby 26 XP',
  s.shield === true && s.lotusClaims === 1 && s.glow === 46 && s.devotion === 15 && s.crew.Ruby.xp === 26,
  `glow=${s.glow} shield=${s.shield}`);
await comment('Chaos1', 'GUST');
s = await state();
check('gust incoming for shield test', s.hazardActive === true && s.shelter === 0, `hazards=${s.hazards}`);
s = await pollUntil(x => x.hazardWins === 1, 56); // 8s window expires uncountered
check('gust expiry: golden shield absorbs it (lamps/devotion hold, shield spent)',
  s.hazardWins === 1 && s.shelter === null && s.shield === false &&
  s.shieldedPenalties === 1 && s.lamps === 1 && s.devotion === 15 && s.snuffed === 0,
  `wins=${s.hazardWins} shielded=${s.shieldedPenalties} lamps=${s.lamps} dev=${s.devotion}`);

// ---- 10) Temple Keeper XP persists in localStorage across reload; reset clears it ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: keeper XP restored from localStorage (Ruby 26 XP Bell Ringer on top), glow fresh',
  s.topCrew && s.topCrew.name === 'Ruby' && s.topCrew.xp === 26 && s.topCrew.rank === 'Bell Ringer' && s.glow === 0,
  `topCrew=${JSON.stringify(s.topCrew)} glow=${s.glow}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('076-temple-blessing-crew'));
check('reset clears keepers + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 11) blessing-round crowning re-arms KINDLE; glow/crew persist ----
await reset();
await gift('Ava', 999);
await gift('Liam', 10); // KINDLE opens for Liam, glow 20, devotion 14
await emit(['W1', 'W2', 'W3'].map(name => ({ type: 'comment', name, text: 'KINDLE' }))); // spent, devotion 17
s = await state();
check('round-1 setup: KINDLE spent for Liam, glow 20, devotion 17',
  s.kindleUsed === true && s.kindleWins === 1 && s.glow === 20 && s.devotion === 17 && s.round === 1,
  `used=${s.kindleUsed} glow=${s.glow} dev=${s.devotion}`);
s = await pollUntil(x => x.round >= 2, 64); // 11s blessing round crowns Ava
check('round crowning: Ava Temple Patron, KINDLE re-armed, glow/crew persist (Ava 20 XP)',
  s.round === 2 && s.patrons.includes('Ava') && s.kindleUsed === false && s.kindle === null &&
  Object.keys(s.roundGifts).length === 0 && s.glow === 20 && s.crew.Ava.xp === 20,
  `round=${s.round} patrons=${JSON.stringify(s.patrons)} glow=${s.glow}`);
await pollUntil(x => x.roundRemainingMs > 6000, 64); // gift into a fresh round, not across a crowning
await gift('Ben', 999);
s = await gift('Cleo', 10); // Cleo trails Ben by 989 in the new round
check('new round: KINDLE opens again, this time for Cleo',
  s.kindle === 0 && s.kindleTarget === 'Cleo' && s.devotion === 31,
  `kindle=${s.kindle} target=${s.kindleTarget} dev=${s.devotion}`);

// ---- 12) flood ----
await reset();
const flood = [];
const texts = ['bless', 'hello', 'DAWN', 'DUSK', 'GLOW', 'GUST', 'SHELTER', 'KINDLE', 'LOTUS', 'peace'];
for (let i = 0; i < 20; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: texts[i % texts.length] });
await emit(flood);
await emit([
  { type: 'gift', name: 'Fan0', coins: 10 },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'gift', name: 'Fan5', coins: 199 },
]);
await emit([
  { type: 'like', name: 'Fan0', count: 100 },
  { type: 'share', name: 'Fan0' },
]);
await emit([{ type: 'follow', name: 'Fan2' }]);
await page.waitForTimeout(400);
s = await state();
check('flood survived, caps hold, depth state sane (glow 71, votes 2-2, gust spotted + SHELTER 2/3, 13 keepers)',
  s.totalGifts === 3 && s.glow === 71 && s.glowClaims === 0 && s.overflows === 0 &&
  s.goldenPending === 0 && Object.keys(s.crew).length === 13 &&
  s.mode === null && s.dawnVotes === 2 && s.duskVotes === 2 &&
  s.hazards === 1 && s.shelter === 2 && s.devotion === 28,
  `gifts=${s.totalGifts} glow=${s.glow} crew=${Object.keys(s.crew).length} dev=${s.devotion} mode=${s.mode} votes=${s.dawnVotes}-${s.duskVotes} hazards=${s.hazards} shelter=${s.shelter}`);
await page.screenshot({ path: path.join(OUT, '076-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '076-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-076: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
