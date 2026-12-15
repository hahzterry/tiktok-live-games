// Depth proof for 063-doomsday-express: node tests/depth-063.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (BOILER STEAM STOKE 60-99 side spend / 100 BOILER BURST
// -8 condition, EXPRESS/ARMORED first-to-3 vote with real effects,
// BLIZZARD vs LANTERN x3 + expiry penalty -6 condition/freeze, HEAVE x3
// trailing-side comeback, GOLDEN SPIKE every 5 gifts +shield, Rail Crew XP
// ranks persisted in localStorage), normal side/gift flow unchanged,
// results guard, 0 pageerrors, screenshots tests/screenshots/depth/063-*.png.
// Most sections run inside the 3.5s boarding window where distance/condition
// are exact; journey sections assert ranges/maxima (train moves, crises tick).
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
const URL1 = `http://127.0.0.1:${port}/games/063-doomsday-express/?sim=1`;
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
async function pollUntil(fn, timeoutMs) {
  const t0 = Date.now();
  let s = await state();
  while (!fn(s) && Date.now() - t0 < timeoutMs) { await page.waitForTimeout(200); s = await state(); }
  return s;
}

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: steam 0, no votes/mode, no blizzard/comeback/spike/shield/crew, periodic blizzard armed, boarding',
  s.steam === 0 && s.stokes === 0 && s.expressVotes === 0 && s.armoredVotes === 0 && s.mode === null &&
  s.goldenPending === 0 && s.comeback === null && s.depthShield === false &&
  s.topRailCrew === null && s.phase === 'boarding' && s.protectors === 0 && s.saboteurs === 0 &&
  s.blizzards === 0 && s.blizzardInMs > 0 && s.blizzardInMs <= 50000,
  `steam=${s.steam} mode=${s.mode} blizzardInMs=${s.blizzardInMs}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#de-header'), scene: r('#de-scene'),
    cta: document.getElementById('de-cta').textContent, ctaBottom: r('#de-cta').bottom };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above scene, scene 886px (not shrunk from 886 baseline), CTA bottom <=1400',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height === 886 && rects.ctaBottom <= 1400,
  JSON.stringify(rects));
check('CTA teaches STOKE/LANTERN/SPIKE', /STOKE/.test(rects.cta) && /LANTERN/.test(rects.cta) && /SPIKE/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '063-idle.png') });

// ---- 2) normal side/gift unchanged; inactive depth words are no-ops ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'PROTECT' },
  { type: 'comment', name: 'Liam', text: 'SABOTAGE' }]); // steam 6
s = await gift('Ava', 10); // small gift: steam 12, repair capped, Ava 15 pts
check('normal join+gift: Ava protect/Liam sabotage, steam 12, Ava 6 XP/15 pts, condition 100, giftsSeen 1',
  s.protectors === 1 && s.saboteurs === 1 && s.viewers.Ava.side === 'protect' &&
  s.steam === 12 && s.crew.Ava.xp === 6 && s.viewers.Ava.points === 15 &&
  s.condition === 100 && s.giftsSeen === 1 && s.mode === null,
  `steam=${s.steam} ava=${JSON.stringify(s.viewers.Ava)}`);
await emit([ // LANTERN no blizzard, HEAVE not open, SPIKE none pending, BLIZZARD <3 real
  { type: 'comment', name: 'Cleo', text: 'LANTERN' }, { type: 'comment', name: 'Dan', text: 'HEAVE' },
  { type: 'comment', name: 'Eve', text: 'SPIKE' }, { type: 'comment', name: 'Finn', text: 'BLIZZARD' }]);
s = await state();
check('LANTERN/HEAVE/SPIKE/BLIZZARD with nothing active: no-op, no XP, steam/sides untouched',
  s.lanternWins === 0 && s.comebackWins === 0 && s.spikeClaims === 0 && s.blizzards === 0 &&
  s.steam === 12 && s.protectors === 1 && s.saboteurs === 1 &&
  !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve && !s.crew.Finn,
  `steam=${s.steam} sides=${s.protectors}/${s.saboteurs}`);
await comment('Hank', 'stoke please'); // exact-word only: normal chat charge
s = await state();
check('"stoke please" is not a command: Hank stays sideless, steam 15, Hank 1 XP, no stoke spent',
  !s.viewers.Hank && s.steam === 15 && s.stokes === 0 && s.crew.Hank.xp === 1,
  `steam=${s.steam} viewers=${Object.keys(s.viewers)}`);

// ---- 3) EXPRESS/ARMORED vote: switchable, first to 3, both effects real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'EXPRESS' },
  { type: 'comment', name: 'Ben', text: 'armored' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'EXPRESS' }]);
s = await state();
check('EXPRESS leading 2-1 but under 3: no mode yet, voters +2 XP, nobody joined a side, steam 0',
  s.mode === null && s.expressVotes === 2 && s.armoredVotes === 1 && s.crew.Ava.xp === 2 &&
  s.protectors === 0 && s.saboteurs === 0 && s.steam === 0,
  `mode=${s.mode} votes=${s.expressVotes}-${s.armoredVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'ARMORED' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'ARMORED' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no mode, no double XP',
  s.mode === null && s.expressVotes === 1 && s.armoredVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.expressVotes}-${s.armoredVotes}`);
await comment('Dave', 'ARMORED'); // third armored vote
s = await state();
check('first to 3: ARMORED mode for ~45s, votes reset',
  s.mode === 'armored' && s.expressVotes === 0 && s.armoredVotes === 0 && s.modeRemainingMs > 40000,
  `mode=${s.mode} remaining=${s.modeRemainingMs}`);
await comment('Liam', 'SABOTAGE'); // steam 3
s = await gift('Liam', 999); // explosion halved: ceil(25/2)=13, steam 17
check('ARMORED effect: explosion costs 13 condition (100->87), steam 17, Liam 21 XP, no comeback (no protectors)',
  s.condition === 87 && s.steam === 17 && s.crew.Liam.xp === 21 && s.comeback === null,
  `condition=${s.condition} steam=${s.steam}`);
await emit([{ type: 'comment', name: 'Ivy', text: 'EXPRESS' },
  { type: 'comment', name: 'Jack', text: 'EXPRESS' }, { type: 'comment', name: 'Kim', text: 'EXPRESS' }]);
s = await state();
check('fresh vote first to 3: EXPRESS mode replaces ARMORED', s.mode === 'express' && s.modeRemainingMs > 40000,
  `mode=${s.mode}`);
let maxSpeed = 0;
for (let i = 0; i < 40 && maxSpeed < 4.3; i++) {
  s = await state();
  if (s.phase === 'journey') maxSpeed = Math.max(maxSpeed, s.speedKmPerSec);
  await page.waitForTimeout(200);
}
check('EXPRESS effect: journey speed hits 4.32 km/s (3.6 base +20%, heat 0)',
  maxSpeed === 4.32, `maxSpeed=${maxSpeed} phase=${s.phase}`);

// ---- 4) STOKE charges then spends at 60; GOLDEN SPIKE at 5th gift ----
await reset();
await comment('Mia', 'STOKE'); // under 60: stokes +6, joins protect (smaller), no XP
s = await state();
check('STOKE under 60 adds steam: 6, no spend, Mia joined protectors, no XP',
  s.steam === 6 && s.stokes === 0 && s.viewers.Mia.side === 'protect' && !s.crew.Mia,
  `steam=${s.steam} mia=${JSON.stringify(s.viewers.Mia)}`);
await reset();
s = await gift('Ava', 10);   // steam 6
s = await gift('Ava', 199);  // steam 16, heat 2
s = await gift('Ava', 10);   // steam 22
s = await gift('Ava', 199);  // steam 32, heat 4
check('steam charged to 32 (gifts), Ava 125 pts, no spike/comeback yet',
  s.steam === 32 && s.giftsSeen === 4 && s.goldenPending === 0 &&
  s.viewers.Ava.points === 125 && s.comeback === null,
  `steam=${s.steam} ava=${s.viewers.Ava.points}`);
s = await gift('Ava', 10); // 5th gift: golden spike raised, steam 38
check('5th gift: GOLDEN SPIKE pending, steam 38',
  s.goldenPending === 1 && s.steam === 38, `golden=${s.goldenPending} steam=${s.steam}`);
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // +10 steam = 48
await emit([{ type: 'share', name: 'Ava' }, { type: 'follow', name: 'Liam' }]); // steam 58
await comment('Heidi', 'choo choo!'); // chat charge +3 = 61 (STOKE window)
s = await state();
check('likes/share/follow/chat charge steam to 61 (STOKE window), Ava 155 pts, Liam sabotage',
  s.steam === 61 && s.viewers.Ava.points === 155 && s.viewers.Liam.side === 'sabotage',
  `steam=${s.steam} ava=${s.viewers.Ava.points}`);
const stripDom = await page.evaluate(() => ({
  steam: document.getElementById('d-steam').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows STOKE ready/vote/heave-context/rank',
  /STOKE 61/.test(stripDom.steam) && /EXPRESS 0/.test(stripDom.vote) &&
  /HEAVE/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '063-feature.png') });
await comment('Ava', 'STOKE'); // spends steam: +15 pts, +6 condition (capped), +2 heat
s = await state();
check('STOKE at 61: steam spent, Ava 170 pts, Ava 44 XP Fireman, condition 100, heat 9-10 (likes capped it)',
  s.stokes === 1 && s.steam === 0 && s.viewers.Ava.points === 170 &&
  s.crew.Ava.xp === 44 && s.crew.Ava.rank === 2 && s.condition === 100 &&
  s.heat >= 9 && s.heat <= 10,
  `stokes=${s.stokes} ava=${s.viewers.Ava.points} heat=${s.heat}`);
await comment('Vic', 'SPIKE'); // claims golden spike: +20 pts, shield
await page.waitForTimeout(350);
s = await state();
check('SPIKE claims golden spike: Vic joins a side +20 pts, shield up, Vic 15 XP, HEAVE open for trailing saboteurs',
  s.spikeClaims === 1 && s.goldenPending === 0 && s.depthShield === true &&
  !!s.viewers.Vic && s.viewers.Vic.points === 25 && s.crew.Vic.xp === 15 &&
  s.comeback === 0 && s.comebackSide === 'sabotage',
  `claims=${s.spikeClaims} vic=${JSON.stringify(s.viewers.Vic)} comeback=${s.comeback}/${s.comebackSide}`);

// ---- 5) BLIZZARD vs LANTERN x3 ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'PROTECT' },
  { type: 'comment', name: 'Liam', text: 'SABOTAGE' },
  { type: 'comment', name: 'Maya', text: 'PROTECT' }]); // steam 9
await comment('Chaos1', 'BLIZZARD');
s = await state();
check('BLIZZARD spotted: hazard on, LANTERN open, spotter tally up, spotter sideless',
  s.blizzardActive === true && s.blizzards === 1 && s.lantern === 0 &&
  s.topBlizzardCaller.name === 'Chaos1' && !s.viewers.Chaos1,
  `blizzards=${s.blizzards} lantern=${s.lantern}`);
await page.screenshot({ path: path.join(OUT, '063-hazard.png') });
await comment('Chaos2', 'BLIZZARD'); // active / 20s cooldown
s = await state();
check('second BLIZZARD inside cooldown is a no-op', s.blizzards === 1, `blizzards=${s.blizzards}`);
await emit([{ type: 'comment', name: 'L1', text: 'LANTERN' },
  { type: 'comment', name: 'L2', text: 'LANTERN' },
  { type: 'comment', name: 'L2', text: 'LANTERN' }]); // duplicate
s = await state();
check('LANTERN x2 distinct (duplicate ignored): blizzard still blowing at 2/3',
  s.lantern === 2 && s.lanternWins === 0 && s.blizzardActive === true, `lantern=${s.lantern}`);
await comment('L3', 'LANTERN');
s = await state();
check('3rd LANTERN guides her through: +10 steam (19), lantern crew +5 XP each',
  s.lanternWins === 1 && s.lantern === null && s.blizzardActive === false &&
  s.steam === 19 && s.crew.L1.xp === 5,
  `wins=${s.lanternWins} steam=${s.steam}`);

// ---- 6) blizzard expiry penalty; HEAVE x3 trailing-side comeback ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'PROTECT' },
  { type: 'comment', name: 'Liam', text: 'SABOTAGE' },
  { type: 'comment', name: 'Maya', text: 'PROTECT' }]); // steam 9, protect 10 vs sabotage 5
s = await gift('Liam', 199); // brake: condition 92, Liam 55 pts, steam 19
await comment('Chaos1', 'BLIZZARD');
s = await state();
check('expiry setup: blizzard over condition 92, steam 19',
  s.blizzardActive === true && s.lantern === 0 && s.condition === 92 && s.steam === 19,
  `condition=${s.condition} steam=${s.steam}`);
s = await pollUntil(x => x.blizzardWins === 1, 11000); // 8s window expires uncountered
check('blizzard expiry: condition 92->86, train frozen, HEAVE open for trailing protectors',
  s.blizzardWins === 1 && s.blizzardActive === false && s.lantern === null &&
  s.condition === 86 && s.frozen === true &&
  s.comeback === 0 && s.comebackSide === 'protect',
  `wins=${s.blizzardWins} condition=${s.condition} frozen=${s.frozen} comeback=${s.comeback}/${s.comebackSide}`);
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'PROTECT' },
  { type: 'comment', name: 'Liam', text: 'SABOTAGE' }]); // steam 6, 5 vs 5
s = await gift('Ava', 199); // Ava 55 pts: saboteurs trail by 50
await page.waitForTimeout(350);
s = await state();
check('saboteurs trail by 50: HEAVE comeback opens for sabotage',
  s.comeback === 0 && s.comebackSide === 'sabotage' && s.viewers.Ava.points === 55,
  `comeback=${s.comeback}/${s.comebackSide} ava=${s.viewers.Ava.points}`);
await emit([{ type: 'comment', name: 'W1', text: 'HEAVE' },
  { type: 'comment', name: 'W2', text: 'HEAVE' }, { type: 'comment', name: 'W2', text: 'HEAVE' }]); // duplicate
s = await state();
check('HEAVE x2 distinct (duplicate ignored): still open at 2/3',
  s.comeback === 2 && s.comebackWins === 0, `comeback=${s.comeback}`);
await comment('W3', 'HEAVE');
s = await state();
check('3rd HEAVE lifts top saboteur Liam +25 pts (30), condition swings -5 (95), heave crew +10 XP, comeback spent',
  s.comebackWins === 1 && s.comeback === null && s.comebackUsed === true &&
  s.viewers.Liam.points === 30 && s.condition === 95 && s.crew.W1.xp === 10 && s.crew.W1.rank === 1,
  `wins=${s.comebackWins} liam=${s.viewers.Liam.points} condition=${s.condition}`);
await page.screenshot({ path: path.join(OUT, '063-heave.png') });

// ---- 7) steam hitting 100 unspent: BOILER BURST ----
await reset();
await emit(['C1', 'C2', 'C3', 'C4', 'C5'].map(n => ({ type: 'comment', name: n, text: 'choo!' }))); // steam 15
await emit(['P1', 'P2', 'P3', 'P4', 'P5'].map(n => ({ type: 'comment', name: n, text: 'STOKE' }))); // steam 45
s = await gift('Ava', 10);   // steam 51
s = await gift('Liam', 199); // steam 61, heat 2
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // steam 71
await emit([{ type: 'share', name: 'Heidi' }, { type: 'follow', name: 'Omar' }]); // steam 81, condition back to 100
await emit(['D1', 'D2', 'D3', 'D4', 'D5'].map(n => ({ type: 'comment', name: n, text: 'choo!' }))); // steam 96
s = await state();
check('steam at 96 (STOKE-window edge), no burst yet, condition 100',
  s.steam === 96 && s.bursts === 0 && s.condition === 100,
  `steam=${s.steam} condition=${s.condition}`);
await emit([{ type: 'like', name: 'Grace', count: 75 }]); // steam +3 = 99
s = await state();
check('steam at 99, banked for the penalty', s.steam === 99 && s.bursts === 0, `steam=${s.steam}`);
await comment('D6', 'choo!'); // chat charge +3 = 102 unspent -> burst
s = await state();
check('steam hitting 100 unspent: BOILER BURST, condition 100->92, heat dumped, steam spent',
  s.bursts === 1 && s.steam === 0 && s.condition === 92 && s.heat === 0,
  `bursts=${s.bursts} condition=${s.condition} heat=${s.heat}`);

// ---- 8) blizzard expiry penalty absorbed by golden-spike shield ----
await reset();
for (let i = 0; i < 5; i++) s = await gift('Ava', 10); // steam 30, spike pending
await comment('Vic', 'SPIKE'); // shield, Vic sabotage
await comment('Maya', 'PROTECT'); // 3rd real crew so BLIZZARD can be spotted, steam 33
s = await state();
check('shield setup: spike claimed, shield up, 3 real crew, condition 100',
  s.depthShield === true && s.spikeClaims === 1 && s.protectors === 2 && s.saboteurs === 1 &&
  s.condition === 100,
  `shield=${s.depthShield} sides=${s.protectors}/${s.saboteurs}`);
await comment('Chaos1', 'BLIZZARD');
s = await state();
check('blizzard incoming for shield test', s.blizzardActive === true && s.lantern === 0,
  `blizzards=${s.blizzards}`);
s = await pollUntil(x => x.blizzardWins === 1, 11000); // 8s window expires uncountered
check('blizzard expiry: spike shield absorbs the penalty (condition 100 holds, not frozen, shield spent)',
  s.blizzardWins === 1 && s.blizzardActive === false && s.lantern === null &&
  s.depthShield === false && s.shieldedPenalties === 1 &&
  s.condition === 100 && s.frozen === false,
  `wins=${s.blizzardWins} condition=${s.condition} shielded=${s.shieldedPenalties}`);

// ---- 9) Rail Crew XP persists in localStorage across reload; reset clears it ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ava 25 XP Fireman on top), steam fresh',
  s.topRailCrew && s.topRailCrew.name === 'Ava' && s.topRailCrew.xp === 25 &&
  s.topRailCrew.rank === 'Fireman' && s.steam === 0,
  `topRailCrew=${JSON.stringify(s.topRailCrew)} steam=${s.steam}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('063-doomsday-express-crew'));
check('reset clears crew + localStorage', s.topRailCrew === null && stored === null,
  `topRailCrew=${JSON.stringify(s.topRailCrew)} stored=${stored}`);

// ---- 10) results guard: depth words/gifts no-op, fresh run after ----
await emit([{ type: 'comment', name: 'Zoe', text: 'PROTECT' },
  { type: 'comment', name: 'Kai', text: 'SABOTAGE' }]); // steam 6, sides set, no bots
s = await pollUntil(x => x.phase === 'journey', 6000);
s = await gift('Zoe', 999);  // protect shield+overdrive +26km, steam 20
s = await gift('Kai', 999);  // sabotage explosion (shield-blocked), steam 34
s = await gift('Noah', 999); // joins protect, +26km, steam 48
s = await gift('Mia', 999);  // joins sabotage, explosion (shield-blocked), steam 62
s = await gift('Zoe', 999);  // protect +26km, steam 76, spike pending (5th)
s = await gift('Noah', 999); // protect +26km -> arrival, steam 90
s = await pollUntil(x => x.phase === 'results', 6000);
check('express arrives: results, protectors win, steam 90, giftsSeen 6, spike pending',
  s.phase === 'results' && s.winner === 'protect' && s.steam === 90 &&
  s.giftsSeen === 6 && s.goldenPending === 1,
  `phase=${s.phase} winner=${s.winner} steam=${s.steam} distance=${s.distanceKm}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'STOKE' }, { type: 'comment', name: 'Dan', text: 'EXPRESS' },
  { type: 'comment', name: 'Eve', text: 'LANTERN' }, { type: 'comment', name: 'Finn', text: 'SPIKE' }]);
s = await gift('Leo', 10); // gift during results: normal flow only, no depth effects
await page.screenshot({ path: path.join(OUT, '063-results.png') });
check('results guard: depth words + gift are no-ops (steam/votes/spike frozen, no Leo XP)',
  s.phase === 'results' && s.stokes === 0 && s.expressVotes === 0 && s.mode === null &&
  s.goldenPending === 1 && s.spikeClaims === 0 && s.steam === 90 && s.giftsSeen === 6 && !s.crew.Leo,
  `phase=${s.phase} steam=${s.steam} giftsSeen=${s.giftsSeen}`);
s = await pollUntil(x => x.phase === 'boarding', 16000); // results 12s -> next run
check('fresh run auto-boards: steam/mode/shield/spike reset, sides reset, crew XP persists (Zoe 41)',
  s.phase === 'boarding' && s.run === 2 && s.steam === 0 && s.mode === null &&
  s.depthShield === false && s.goldenPending === 0 &&
  Object.keys(s.viewers).length === 0 && s.crew.Zoe.xp === 41,
  `phase=${s.phase} run=${s.run} steam=${s.steam} viewers=${Object.keys(s.viewers)}`);

// ---- 11) flood ----
await reset();
const flood = [];
const texts = ['choo!', 'STOKE', 'EXPRESS', 'ARMORED', 'BLIZZARD', 'LANTERN', 'HEAVE', 'SPIKE', 'PROTECT', 'SABOTAGE'];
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
await page.waitForTimeout(1000);
await emit([{ type: 'follow', name: 'Fan2' }]);
await page.waitForTimeout(900);
s = await state();
check('flood survived, caps hold, depth state sane (steam 75, vote 2-2, blizzard lantern 1/3, heave open protect - locked when Fan2 gift made them trail, 9 crew sides 5/4)',
  s.totalGifts === 3 && s.steam === 75 && s.stokes === 0 && s.bursts === 0 &&
  s.goldenPending === 0 && Object.keys(s.crew).length === 12 &&
  s.mode === null && s.expressVotes === 2 && s.armoredVotes === 2 &&
  s.blizzards === 1 && s.blizzardActive === true && s.lantern === 1 &&
  s.comeback === 0 && s.comebackSide === 'protect' &&
  s.protectors === 5 && s.saboteurs === 4,
  `gifts=${s.totalGifts} steam=${s.steam} crew=${Object.keys(s.crew).length} sides=${s.protectors}/${s.saboteurs} votes=${s.expressVotes}-${s.armoredVotes} mode=${s.mode} blizzards=${s.blizzards} active=${s.blizzardActive} lantern=${s.lantern} comeback=${s.comeback}/${s.comebackSide} pending=${s.goldenPending} stokes=${s.stokes} bursts=${s.bursts}`);
await page.screenshot({ path: path.join(OUT, '063-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '063-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-063: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
