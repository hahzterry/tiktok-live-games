// Depth proof for 062-flag-stampede: node tests/depth-062.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (STAMPEDE CHARGE GALLOP 60-99 claim +8m/+15pts / 100 DUST
// DEVIL leader -5m, TAILWIND/TURF first-to-3 vote with real effects,
// DUSTSTORM vs SHELTER x3 + expiry leader -6m, RALLY x3 trailing comeback
// +12m, GOLDEN HORSESHOE every 5 gifts +10m/shield, Stampede Crew XP ranks
// persisted in localStorage), normal country/cheer/like/gift flow unchanged,
// podium guard, 0 pageerrors, screenshots tests/screenshots/depth/062-*.png.
// Lobby is 3.5s and race cap 14s, so sections poll for phase/distance and
// assert targets/charge/XP exactly (distances only once settled).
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
const URL1 = `http://127.0.0.1:${port}/games/062-flag-stampede/?sim=1`;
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
  await page.waitForTimeout(650); // gift queue FIFO gap 350ms + run
  return state();
}
const reset = async () => { await page.evaluate(() => window.__tiklive.reset()); await page.waitForTimeout(250); };
async function waitFor(fn, timeoutMs = 15000) {
  const t0 = Date.now(); let s = await state();
  while (!fn(s) && Date.now() - t0 < timeoutMs) { await page.waitForTimeout(200); s = await state(); }
  return s;
}
const waitPhase = p => waitFor(s => s.phase === p);

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: charge 0, no votes/mode, no storm/rally/horseshoe/shield/crew, periodic storm armed, lobby, 0 viewers',
  s.charge === 0 && s.gallops === 0 && s.tailwindVotes === 0 && s.turfVotes === 0 && s.mode === null &&
  s.goldenPending === 0 && s.rally === null && s.shield === false &&
  s.topCrew === null && s.phase === 'lobby' && s.viewers === 0 &&
  s.storms === 0 && s.stormInMs > 0 && s.stormInMs <= 50000,
  `charge=${s.charge} mode=${s.mode} stormInMs=${s.stormInMs} phase=${s.phase}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#fs-header'), scene: r('#fs-scene'),
    cta: document.getElementById('fs-cta').textContent, ctaBottom: r('#fs-cta').bottom };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above scene, scene >=906px (not shrunk), CTA bottom <=1400',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 906 && rects.ctaBottom <= 1400,
  JSON.stringify(rects));
check('CTA teaches GALLOP/SHELTER/HORSESHOE', /GALLOP/.test(rects.cta) && /SHELTER/.test(rects.cta) && /HORSESHOE/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '062-idle.png') });

// ---- 2) normal country/cheer/like/gift unchanged; inactive depth words no-op ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'Brazil' },
  { type: 'comment', name: 'Liam', text: 'Mexico' }]); // charge 6
s = await gift('Ava', 10); // small gift: charge 12, BR sprint banked in lobby
check('normal join+gift: Ava BR/Liam MX, charge 12, Ava 6 XP, BR sprint dash banked/running, giftsSeen 1',
  s.viewers === 2 && s.viewerInfo.Ava.country === 'BR' && s.viewerInfo.Liam.country === 'MX' &&
  s.charge === 12 && s.crew.Ava.xp === 6 && s.dashes === 1 &&
  (s.countries.BR.queuedDashes === 1 || s.countries.BR.target === 6) && s.giftsSeen === 1 && s.mode === null,
  `viewers=${s.viewers} charge=${s.charge} BR=${JSON.stringify(s.countries.BR)}`);
await emit([ // SHELTER no storm, RALLY not open, HORSESHOE none pending, DUSTSTORM in lobby
  { type: 'comment', name: 'Cleo', text: 'SHELTER' }, { type: 'comment', name: 'Dan', text: 'RALLY' },
  { type: 'comment', name: 'Eve', text: 'HORSESHOE' }, { type: 'comment', name: 'Finn', text: 'DUSTSTORM' }]);
s = await state();
check('SHELTER/RALLY/HORSESHOE/DUSTSTORM with nothing active: no-op, no XP, charge/viewers untouched',
  s.shelterWins === 0 && s.rallyWins === 0 && s.horseshoeClaims === 0 && s.storms === 0 &&
  s.charge === 12 && s.viewers === 2 &&
  !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve && !s.crew.Finn,
  `charge=${s.charge} viewers=${s.viewers}`);
await comment('Hank', 'gallop please'); // exact-word only: normal cheer
s = await state();
check('"gallop please" is not a command: Hank stays teamless, charge 15, hype 1, Hank 1 XP, no gallop',
  !s.viewerInfo.Hank && s.charge === 15 && s.hype === 1 && s.gallops === 0 && s.crew.Hank.xp === 1,
  `viewers=${s.viewers} charge=${s.charge} hype=${s.hype}`);
await comment('Maya', 'JP'); // ISO join unchanged, charge 18
await emit([{ type: 'like', name: 'Ava', count: 100 }]); // charge +5, 10 like-steps banked
s = await state();
check('ISO join + likes unchanged: Maya JP, charge 23, BR sprint+10m step dashes (16m banked/running), Ava 35 pts',
  s.viewerInfo.Maya.country === 'JP' && s.charge === 23 && s.dashes === 2 &&
  s.countries.BR.target + s.countries.BR.queuedDashes * 10 >= 16 && s.viewerInfo.Ava.points === 35,
  `charge=${s.charge} BR=${JSON.stringify(s.countries.BR)} ava=${JSON.stringify(s.viewerInfo.Ava)}`);

// ---- 3) TAILWIND/TURF vote: switchable, first to 3, both effects real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'TAILWIND' },
  { type: 'comment', name: 'Ben', text: 'turf' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'TAILWIND' }]);
s = await state();
check('TAILWIND leading 2-1 but under 3: no mode yet, voters +2 XP, nobody joined, charge 0',
  s.mode === null && s.tailwindVotes === 2 && s.turfVotes === 1 && s.crew.Ava.xp === 2 &&
  s.viewers === 0 && s.charge === 0,
  `mode=${s.mode} votes=${s.tailwindVotes}-${s.turfVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'TURF' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'TURF' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no mode, no double XP',
  s.mode === null && s.tailwindVotes === 1 && s.turfVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.tailwindVotes}-${s.turfVotes}`);
await comment('Dave', 'TURF'); // third turf vote
s = await state();
check('first to 3: TURF mode for ~45s, votes reset',
  s.mode === 'turf' && s.tailwindVotes === 0 && s.turfVotes === 0 && s.modeRemainingMs > 40000,
  `mode=${s.mode} remaining=${s.modeRemainingMs}`);
await comment('Eve', 'Brazil'); // charge 3
await emit([{ type: 'share', name: 'Eve' }]); // charge 8, free dash 6+4 turf
s = await waitPhase('race');
s = await waitFor(x => x.countries.BR && x.countries.BR.target >= 10);
check('TURF effect: share free dash carries 10m (6+4), charge 8',
  s.countries.BR.target === 10 && s.charge === 8,
  `BR=${JSON.stringify(s.countries.BR)} charge=${s.charge}`);
await emit([{ type: 'comment', name: 'Ivy', text: 'TAILWIND' },
  { type: 'comment', name: 'Jack', text: 'TAILWIND' }, { type: 'comment', name: 'Kim', text: 'TAILWIND' }]);
s = await state();
check('fresh vote first to 3: TAILWIND replaces TURF', s.mode === 'tailwind' && s.modeRemainingMs > 40000,
  `mode=${s.mode}`);
s = await gift('Leo', 10); // joins BR (only country), sprint 6+3 tailwind
check('TAILWIND effect: small gift dash carries +9m (BR target 19), charge 14, Leo 5 XP',
  s.viewerInfo.Leo.country === 'BR' && s.countries.BR.target === 19 && s.charge === 14 && s.crew.Leo.xp === 5,
  `BR=${JSON.stringify(s.countries.BR)} charge=${s.charge}`);

// ---- 4) GALLOP taps, charge builds, GALLOP claims at 64; golden horseshoe ----
await reset();
await comment('Mia', 'GALLOP'); // under 60, no countries yet: tap +6, stays teamless
s = await state();
check('GALLOP under 60 adds charge: 6, no claim, Mia teamless, no XP',
  s.charge === 6 && s.gallops === 0 && !s.viewerInfo.Mia && !s.crew.Mia,
  `charge=${s.charge} viewers=${s.viewers}`);
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'Brazil' },
  { type: 'comment', name: 'Liam', text: 'Mexico' }]); // charge 6
// batch the 4 gifts (FIFO drains in ~1.4s) so the claims below land
// well inside the 14s race even under CPU load
await emit([{ type: 'gift', name: 'Ava', coins: 10 }, { type: 'gift', name: 'Liam', coins: 199 },
  { type: 'gift', name: 'Ava', coins: 199 }, { type: 'gift', name: 'Liam', coins: 10 }]);
await page.waitForTimeout(2200);
s = await state(); // charge 38
check('charge charged to 38 (gifts), no horseshoe/rally yet',
  s.charge === 38 && s.viewers === 2 && s.giftsSeen === 4 && s.goldenPending === 0 && s.rally === null,
  `charge=${s.charge} giftsSeen=${s.giftsSeen}`);
s = await gift('Ava', 10); // 5th gift: golden horseshoe raised, charge 44
check('5th gift: GOLDEN HORSESHOE pending, charge 44',
  s.goldenPending === 1 && s.charge === 44,
  `golden=${s.goldenPending} charge=${s.charge}`);
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // +10 charge = 54
await emit([{ type: 'share', name: 'Ava' }, { type: 'follow', name: 'Liam' }]); // charge 64 (GALLOP window)
s = await state();
check('likes/share/follow charge to 64 (GALLOP window), no rally (gap under 25m)',
  s.charge === 64 && s.rally === null,
  `charge=${s.charge} BR=${JSON.stringify(s.countries.BR)} MX=${JSON.stringify(s.countries.MX)}`);
const stripDom = await page.evaluate(() => ({
  charge: document.getElementById('d-charge').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows GALLOP ready/vote/horseshoe/rank',
  /GALLOP 64/.test(stripDom.charge) && /TAILWIND 0/.test(stripDom.vote) &&
  /HORSESHOE/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '062-feature.png') });
await comment('Ava', 'GALLOP'); // claim: BR +8m, +15 pts, charge spent
s = await state();
check('GALLOP at 64: claim lands, charge spent, Ava 110 pts, Ava Galloper (32 XP rank 2)',
  s.gallops === 1 && s.charge === 0 && s.viewerInfo.Ava.points === 110 &&
  s.crew.Ava.xp === 32 && s.crew.Ava.rank === 2,
  `gallops=${s.gallops} charge=${s.charge} ava=${JSON.stringify(s.viewerInfo.Ava)} crew=${JSON.stringify(s.crew.Ava)}`);
await comment('Vic', 'HORSESHOE'); // claims golden: joins BR (smallest, tie), +10m, shield
s = await state();
check('HORSESHOE claims golden: Vic on BR +20 pts, shield up, Vic 15 XP',
  s.horseshoeClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  s.viewerInfo.Vic.country === 'BR' && s.viewerInfo.Vic.points === 25 && s.crew.Vic.xp === 15,
  `claims=${s.horseshoeClaims} vic=${JSON.stringify(s.viewerInfo.Vic)} shield=${s.shield}`);

// ---- 5) DUSTSTORM vs SHELTER x3 ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'Brazil' },
  { type: 'comment', name: 'Liam', text: 'Mexico' },
  { type: 'comment', name: 'Maya', text: 'JP' }]); // charge 9, 3 real viewers
s = await waitPhase('race');
await comment('Chaos1', 'DUSTSTORM');
s = await state();
check('DUSTSTORM spotted in race: hazard on, SHELTER open, spotter tally up',
  s.stormActive === true && s.storms === 1 && s.shelter === 0 &&
  s.topStormCaller.name === 'Chaos1' && s.viewers === 3,
  `storms=${s.storms} shelter=${s.shelter}`);
await page.screenshot({ path: path.join(OUT, '062-hazard.png') });
await comment('Chaos2', 'DUSTSTORM'); // active / 20s cooldown
s = await state();
check('second DUSTSTORM inside cooldown is a no-op', s.storms === 1, `storms=${s.storms}`);
await emit([{ type: 'comment', name: 'L1', text: 'SHELTER' },
  { type: 'comment', name: 'L2', text: 'SHELTER' },
  { type: 'comment', name: 'L2', text: 'SHELTER' }]); // duplicate
s = await state();
check('SHELTER x2 distinct (duplicate ignored): storm still blowing at 2/3',
  s.shelter === 2 && s.shelterWins === 0 && s.stormActive === true, `shelter=${s.shelter}`);
await comment('L3', 'SHELTER');
s = await state();
check('3rd SHELTER shields the track: +10 charge (19), shelter crew +5 XP each, viewers intact',
  s.shelterWins === 1 && s.shelter === null && s.stormActive === false &&
  s.charge === 19 && s.crew.L1.xp === 5 && s.viewers === 3,
  `wins=${s.shelterWins} charge=${s.charge}`);

// ---- 6) storm expiry penalty; RALLY x3 trailing comeback ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'Brazil' },
  { type: 'comment', name: 'Liam', text: 'Mexico' },
  { type: 'comment', name: 'Maya', text: 'JP' }]); // charge 9
s = await gift('Ava', 199); // charge 19, BR dash 14 banked
s = await waitPhase('race');
s = await waitFor(x => x.countries.BR.distance >= 13.5);
await comment('Chaos1', 'DUSTSTORM');
s = await state();
check('expiry setup: storm over leader BR at 14m, charge 19',
  s.stormActive === true && s.shelter === 0 && s.countries.BR.distance >= 13.5 && s.charge === 19,
  `BR=${JSON.stringify(s.countries.BR)} charge=${s.charge}`);
await page.waitForTimeout(8400); // 8s window expires uncountered
s = await state();
check('storm expiry: leader BR blinded -6m (14->8), MX/JP hold at 0',
  s.stormWins === 1 && s.stormActive === false && s.shelter === null &&
  Math.abs(s.countries.BR.distance - 8) < 0.6 && s.countries.BR.target === 8 &&
  s.countries.MX.distance === 0 && s.countries.JP.distance === 0,
  `wins=${s.stormWins} BR=${JSON.stringify(s.countries.BR)}`);
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'Brazil' },
  { type: 'comment', name: 'Liam', text: 'Mexico' }]); // charge 6
s = await gift('Ava', 999); // charge 20, BR surge 30 banked
s = await waitPhase('race');
s = await waitFor(x => x.rally !== null);
check('MX trails BR by 30m: RALLY comeback opens for MX',
  s.rally === 0 && s.rallyTeam === 'MX' && s.countries.BR.distance >= 25 && s.countries.MX.distance === 0,
  `rally=${s.rally}/${s.rallyTeam} BR=${JSON.stringify(s.countries.BR)}`);
await emit([{ type: 'comment', name: 'W1', text: 'RALLY' },
  { type: 'comment', name: 'W2', text: 'RALLY' }, { type: 'comment', name: 'W2', text: 'RALLY' }]); // duplicate
s = await state();
check('RALLY x2 distinct (duplicate ignored): still open at 2/3',
  s.rally === 2 && s.rallyWins === 0, `rally=${s.rally}`);
await comment('W3', 'RALLY');
s = await state();
check('3rd RALLY surges MX +12m (target 12), Liam +15 pts, rally crew +10 XP, comeback spent',
  s.rallyWins === 1 && s.rally === null && s.rallyUsed === true &&
  s.countries.MX.target === 12 && s.viewerInfo.Liam.points === 20 &&
  s.crew.W1.xp === 10 && s.crew.W1.rank === 1,
  `wins=${s.rallyWins} MX=${JSON.stringify(s.countries.MX)} liam=${JSON.stringify(s.viewerInfo.Liam)}`);
await page.screenshot({ path: path.join(OUT, '062-rally.png') });

// ---- 7) charge hitting 100 unspent: DUST DEVIL trips the leader ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'Brazil' },
  { type: 'comment', name: 'Liam', text: 'Mexico' }]); // charge 6
s = await gift('Ava', 199); // charge 16, BR dash 14
await emit(['C1', 'C2', 'C3', 'C4', 'C5'].map(n => ({ type: 'comment', name: n, text: 'go go!' }))); // charge 31
await emit(['P1', 'P2', 'P3', 'P4', 'P5'].map(n => ({ type: 'comment', name: n, text: 'GALLOP' }))); // taps, charge 61
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // charge 71
await emit([{ type: 'share', name: 'Heidi' }, { type: 'follow', name: 'Omar' }]); // charge 81, BR +6 / MX +6
await emit(['D1', 'D2', 'D3', 'D4', 'D5'].map(n => ({ type: 'comment', name: n, text: 'go go!' }))); // charge 96
s = await waitPhase('race');
// 10 cheers hit the hype milestone: every animal +2m, so BR settles at 22m
s = await waitFor(x => x.countries.BR.distance >= 21.5 && x.countries.MX.distance >= 7.5);
check('charge at 96, leader BR settled at 22m (incl. hype pulse), no devil yet',
  s.charge === 96 && s.devils === 0 && Math.abs(s.countries.BR.distance - 22) < 0.6,
  `charge=${s.charge} BR=${JSON.stringify(s.countries.BR)} MX=${JSON.stringify(s.countries.MX)}`);
await emit([{ type: 'like', name: 'Grace', count: 75 }]); // charge +3 = 99
s = await state();
check('charge at 99, banked for the penalty', s.charge === 99 && s.devils === 0, `charge=${s.charge}`);
await comment('D6', 'go go!'); // cheer charge +3 = 102 unspent -> dust devil
s = await state();
check('charge hitting 100 unspent: DUST DEVIL, leader BR tripped 22->17m, charge spent',
  s.devils === 1 && s.charge === 0 &&
  Math.abs(s.countries.BR.distance - 17) < 0.6 && s.countries.BR.target === 17,
  `devils=${s.devils} BR=${JSON.stringify(s.countries.BR)}`);

// ---- 8) storm expiry penalty absorbed by golden-horseshoe shield ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'Brazil' },
  { type: 'comment', name: 'Liam', text: 'Mexico' }]); // charge 6
for (let i = 0; i < 5; i++) s = await gift('Ava', 10); // charge 36, horseshoe pending, BR 30m banked
await comment('Vic', 'HORSESHOE'); // joins BR (tie), +10m, shield up
await comment('Maya', 'JP'); // charge 39, 4 real viewers
s = await state();
check('shield setup: horseshoe claimed, shield up, 4 real viewers',
  s.shield === true && s.horseshoeClaims === 1 && s.viewers === 4 && s.viewerInfo.Vic.country === 'BR',
  `viewers=${s.viewers} vic=${JSON.stringify(s.viewerInfo.Vic)}`);
s = await waitPhase('race');
await comment('Chaos1', 'DUSTSTORM'); // spot early so the 8s window ends inside the 14s race
s = await state();
check('storm incoming for shield test',
  s.stormActive === true && s.shelter === 0,
  `storms=${s.storms} BR=${JSON.stringify(s.countries.BR)}`);
s = await waitFor(x => x.countries.BR.distance >= 39.5);
await page.screenshot({ path: path.join(OUT, '062-busy.png') });
s = await waitFor(x => x.stormWins === 1, 12000); // 8s window expires uncountered
check('leader BR settled at 40m before expiry', Math.abs(s.countries.BR.distance - 40) < 0.6,
  `BR=${JSON.stringify(s.countries.BR)}`);
check('storm expiry: horseshoe shield absorbs the penalty (BR holds 40m, shield spent)',
  s.stormWins === 1 && s.stormActive === false && s.shelter === null &&
  s.shield === false && s.shieldedPenalties === 1 &&
  Math.abs(s.countries.BR.distance - 40) < 0.6,
  `wins=${s.stormWins} BR=${JSON.stringify(s.countries.BR)} shielded=${s.shieldedPenalties}`);

// ---- 9) Stampede Crew XP persists in localStorage across reload; reset clears ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ava 26 XP Galloper on top), charge fresh',
  s.topCrew && s.topCrew.name === 'Ava' && s.topCrew.xp === 26 && s.topCrew.rank === 'Galloper' && s.charge === 0,
  `topCrew=${JSON.stringify(s.topCrew)} charge=${s.charge}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('062-flag-stampede-crew'));
check('reset clears crew + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 10) podium guard: depth words/gifts no-op, fresh race after ----
await emit([{ type: 'comment', name: 'Ava', text: 'Brazil' },
  { type: 'comment', name: 'Liam', text: 'Mexico' }]); // charge 6
for (let i = 0; i < 4; i++) s = await gift('Ava', 999); // charge 62, BR 120m banked -> finish
s = await waitPhase('podium');
check('BR crosses 100m: podium, winner BR, charge 62, giftsSeen 4',
  s.phase === 'podium' && s.winner === 'BR' && s.charge === 62 && s.giftsSeen === 4,
  `phase=${s.phase} winner=${s.winner} charge=${s.charge} BR=${JSON.stringify(s.countries.BR)}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'GALLOP' }, { type: 'comment', name: 'Dan', text: 'TAILWIND' },
  { type: 'comment', name: 'Eve', text: 'SHELTER' }, { type: 'comment', name: 'Finn', text: 'HORSESHOE' }]);
s = await gift('Leo', 10); // gift on podium: dash/points only, no depth effects
await page.screenshot({ path: path.join(OUT, '062-results.png') });
check('podium guard: depth words + gift are no-ops (charge/votes/horseshoe frozen, no Leo XP)',
  s.phase === 'podium' && s.gallops === 0 && s.tailwindVotes === 0 && s.mode === null &&
  s.goldenPending === 0 && s.horseshoeClaims === 0 && s.charge === 62 && s.giftsSeen === 4 && !s.crew.Leo,
  `phase=${s.phase} charge=${s.charge} giftsSeen=${s.giftsSeen}`);
s = await waitFor(x => x.phase === 'lobby' && x.race === 2, 20000);
check('fresh race auto-starts: race 2, charge/mode/shield/horseshoe reset, viewers reset, crew XP persists (Ava 81)',
  s.phase === 'lobby' && s.race === 2 && s.charge === 0 && s.mode === null &&
  s.shield === false && s.goldenPending === 0 && s.viewers === 0 && s.crew.Ava.xp === 81,
  `race=${s.race} charge=${s.charge} viewers=${s.viewers} avaCrew=${JSON.stringify(s.crew.Ava)}`);

// ---- 11) flood ----
await reset();
const flood = [];
const texts = ['go go!', 'GALLOP', 'TAILWIND', 'TURF', 'DUSTSTORM', 'SHELTER', 'RALLY', 'HORSESHOE', 'Brazil', 'go go!'];
for (let i = 0; i < 20; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: texts[i % texts.length] });
await emit(flood); // charge 30, votes 2-2, 3 viewers on BR
await emit([
  { type: 'gift', name: 'Fan0', coins: 10 },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'gift', name: 'Fan5', coins: 999 },
]); // charge 60, giftsSeen 3
await page.waitForTimeout(1800); // gift FIFO drains (350ms gaps)
await emit([
  { type: 'like', name: 'Fan0', count: 100 },
  { type: 'share', name: 'Fan0' },
]); // charge 70
await page.waitForTimeout(900);
await emit([{ type: 'follow', name: 'Fan2' }]); // charge 75
await page.waitForTimeout(900);
s = await state();
check('flood survived, caps hold, depth state sane (charge 75, vote 2-2, no storm/horseshoe, 6 viewers, Fan5 top)',
  s.totalGifts === 3 && s.charge === 75 && s.gallops === 0 && s.devils === 0 &&
  s.goldenPending === 0 && Object.keys(s.crew).length === 11 &&
  s.mode === null && s.tailwindVotes === 2 && s.turfVotes === 2 &&
  s.storms === 0 && s.rally === null &&
  s.phase === 'race' && s.viewers === 6 &&
  s.topSupporters[0] && s.topSupporters[0].name === 'Fan5',
  `gifts=${s.totalGifts} charge=${s.charge} crew=${Object.keys(s.crew).length} viewers=${s.viewers} phase=${s.phase} BR=${JSON.stringify(s.countries.BR)}`);
await page.screenshot({ path: path.join(OUT, '062-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '062-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-062: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
