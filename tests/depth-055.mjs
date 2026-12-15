// Depth proof for 055-wedding-convoy: node tests/depth-055.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (champagne FIZZ POP 60-99 cork burst +4 party/surge 2 /
// 100 FIZZ-OUT -5 party, SERENADE/PARADE first-to-3 vote with real effects,
// TRAFFIC JAM vs DETOUR x3 + expiry penalty, ESCORT x3 back-of-convoy
// comeback, GOLDEN BOUQUET every 5 gifts CATCH front+decorated+shield,
// Convoy Crew XP ranks persisted in localStorage), normal join/gift/share
// flow unchanged, finale guard, 0 pageerrors, screenshots
// tests/screenshots/depth/055-*.png. Party assertions use ranges where the
// 6s ambient party tick can land inside the window.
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
const URL1 = `http://127.0.0.1:${port}/games/055-wedding-convoy/?sim=1`;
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
  await page.waitForTimeout(800); // celebration FIFO gap 650ms + run
  return state();
}
const reset = async () => { await page.evaluate(() => window.__tiklive.reset()); await page.waitForTimeout(250); };

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: fizz 0, no votes/mode, no jam/escort/bouquet/shield/crew, periodic jam armed, 3 house cars, route 1',
  s.fizz === 0 && s.pops === 0 && s.serenadeVotes === 0 && s.paradeVotes === 0 && s.mode === null &&
  s.goldenPending === 0 && s.escort === null && s.shield === false &&
  s.topCrew === null && s.finale === false && s.routeNumber === 1 && s.realCars === 0 && s.cars === 3 &&
  s.jams === 0 && s.jamInMs > 0 && s.jamInMs <= 50000,
  `fizz=${s.fizz} mode=${s.mode} jamInMs=${s.jamInMs} cars=${s.cars}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#wc-header'), scene: r('#wc-scene'),
    cta: document.getElementById('wc-cta').textContent, ctaBottom: r('#wc-cta').bottom };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above scene, scene >=1014px (not shrunk), CTA on stage',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1014 && rects.ctaBottom <= 1920,
  JSON.stringify(rects));
check('CTA teaches POP/DETOUR/CATCH', /POP/.test(rects.cta) && /DETOUR/.test(rects.cta) && /CATCH/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '055-idle.png') });

// ---- 2) normal join/gift unchanged; inactive depth words are no-ops ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'joining!' }, { type: 'comment', name: 'Liam', text: 'honk!' }]);
s = await gift('Ava', 10); // small gift confetti +2 party
check('normal join+gift: Ava+Liam real cars, fizz 12, Ava 6 XP, party ~2',
  s.realCars === 2 && s.convoy.slice(3).join() === 'Ava,Liam' &&
  s.fizz === 12 && s.crew.Ava.xp === 6 && s.mode === null && s.partyPoints >= 2 && s.partyPoints <= 3,
  `convoy=${s.convoy} fizz=${s.fizz} party=${s.partyPoints}`);
await emit([ // DETOUR no jam, ESCORT not open, CATCH none pending, JAM <3 real cars
  { type: 'comment', name: 'Cleo', text: 'DETOUR' }, { type: 'comment', name: 'Dan', text: 'ESCORT' },
  { type: 'comment', name: 'Eve', text: 'CATCH' }, { type: 'comment', name: 'Finn', text: 'JAM' }]);
s = await state();
check('DETOUR/ESCORT/CATCH/JAM with nothing active: no-op, no XP, fizz/cars untouched',
  s.detourWins === 0 && s.escortWins === 0 && s.catches === 0 && s.jams === 0 &&
  s.fizz === 12 && s.realCars === 2 &&
  !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve && !s.crew.Finn,
  `fizz=${s.fizz} realCars=${s.realCars}`);
await comment('Hank', 'pop it'); // exact-word only: normal comment, joins convoy
s = await state();
check('"pop it" is not a command: Hank joined, fizz 15, Hank 1 XP, no cork burst',
  s.convoy.includes('Hank') && s.fizz === 15 && s.pops === 0 && s.crew.Hank.xp === 1,
  `convoy=${s.convoy} fizz=${s.fizz}`);

// ---- 3) SERENADE/PARADE vote: switchable, first to 3, both effects real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'SERENADE' },
  { type: 'comment', name: 'Ben', text: 'parade' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'SERENADE' }]);
s = await state();
check('SERENADE leading 2-1 but under 3: no vibe yet, voters +2 XP, nobody joined',
  s.mode === null && s.serenadeVotes === 2 && s.paradeVotes === 1 && s.crew.Ava.xp === 2 && s.realCars === 0,
  `mode=${s.mode} votes=${s.serenadeVotes}-${s.paradeVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'PARADE' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'PARADE' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no vibe, no double XP',
  s.mode === null && s.serenadeVotes === 1 && s.paradeVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.serenadeVotes}-${s.paradeVotes}`);
await comment('Dave', 'PARADE'); // third parade vote
s = await state();
check('first to 3: PARADE vibe for ~45s, votes reset',
  s.mode === 'parade' && s.serenadeVotes === 0 && s.paradeVotes === 0 && s.modeRemainingMs > 40000,
  `mode=${s.mode} remaining=${s.modeRemainingMs}`);
const partyBeforeParade = s.partyPoints;
await emit([{ type: 'share', name: 'Heidi' }, { type: 'follow', name: 'Omar' }]);
s = await state();
const omarIdxBefore = s.convoy.indexOf('Omar');
check('PARADE effect: share+follow earn +11 party (5+2 / 2+2, +ambient), fizz 10',
  s.partyPoints - partyBeforeParade >= 11 && s.partyPoints - partyBeforeParade <= 12 &&
  s.fizz === 10 && s.decorated.includes('Omar'),
  `partyDelta=${s.partyPoints - partyBeforeParade} fizz=${s.fizz}`);
await comment('Omar', 'parade lap!'); // re-comment moves 2 spots under PARADE
s = await state();
check('PARADE effect: Omar re-comment moves 2 spots, fizz 13, Omar 6 XP',
  s.convoy.indexOf('Omar') === omarIdxBefore - 2 && s.fizz === 13 && s.crew.Omar.xp === 6,
  `convoy=${s.convoy} fizz=${s.fizz}`);
await emit([{ type: 'comment', name: 'Ivy', text: 'SERENADE' },
  { type: 'comment', name: 'Jack', text: 'SERENADE' }, { type: 'comment', name: 'Kim', text: 'SERENADE' }]);
s = await state();
check('fresh vote first to 3: SERENADE vibe replaces PARADE', s.mode === 'serenade' && s.modeRemainingMs > 40000,
  `mode=${s.mode}`);
const partyBeforeSerenade = s.partyPoints, stageBeforeSerenade = s.stageIndex;
s = await gift('Leo', 10); // small gift +2 +2 serenade bonus
check('SERENADE effect: small gift earns +4 party (2+2 bonus, +ambient), fizz 19',
  s.stageIndex === stageBeforeSerenade &&
  s.partyPoints - partyBeforeSerenade >= 4 && s.partyPoints - partyBeforeSerenade <= 5 && s.fizz === 19,
  `partyDelta=${s.partyPoints - partyBeforeSerenade} fizz=${s.fizz}`);

// ---- 4) POP charges then bursts at 60; GOLDEN BOUQUET at 5th gift ----
await reset();
await comment('Mia', 'POP'); // under 60: shakes bottle +6, joins convoy
s = await state();
check('POP under 60 adds fizz: 6, no burst, Mia joined, no XP',
  s.fizz === 6 && s.pops === 0 && s.convoy.includes('Mia') && !s.crew.Mia,
  `fizz=${s.fizz} convoy=${s.convoy}`);
await reset();
s = await gift('Ava', 10);   // fizz 6
s = await gift('Liam', 199); // fizz 16
s = await gift('Ava', 199);  // fizz 26
s = await gift('Liam', 10);  // fizz 32
check('fizz charged to 32 (gifts), 2 real cars, no bouquet yet',
  s.fizz === 32 && s.realCars === 2 && s.giftsSeen === 4 && s.goldenPending === 0,
  `fizz=${s.fizz} realCars=${s.realCars}`);
s = await gift('Ava', 10); // 5th gift: golden bouquet tossed, fizz 38
check('5th gift: GOLDEN BOUQUET pending, fizz 38',
  s.goldenPending === 1 && s.fizz === 38,
  `golden=${s.goldenPending} fizz=${s.fizz}`);
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // +10 fizz capped = 48
await page.waitForTimeout(900); // like meter party lands
s = await state();
check('200 likes charge fizz to 48', s.fizz === 48, `fizz=${s.fizz} party=${s.partyPoints} stage=${s.stageIndex}`);
await emit([{ type: 'share', name: 'Heidi' }, { type: 'follow', name: 'Omar' }]); // fizz 58
await comment('Heidi', 'nearly there!'); // comment charge +3 = 61 (POP window)
s = await state();
check('share/follow/comment charge fizz to 61 (POP window), 4 real cars',
  s.fizz === 61 && s.realCars === 4, `fizz=${s.fizz} convoy=${s.convoy}`);
const stripDom = await page.evaluate(() => ({
  fizz: document.getElementById('d-fizz').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows POP ready/vote/catch/rank',
  /POP 61/.test(stripDom.fizz) && /SERENADE 0/.test(stripDom.vote) &&
  /CATCH/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '055-feature.png') });
const honksBeforePop = s.honks, partyBeforePop = s.partyPoints, stageBeforePop = s.stageIndex, avaIdxBeforePop = s.convoy.indexOf('Ava');
await comment('Ava', 'POP'); // cork burst: +4 party, honk wave, Ava surges 2
s = await state();
check('POP at 61: cork burst, fizz spent, Ava surges 2 spots, honk wave, +4 party, Ava Attendant (28 XP)',
  s.pops === 1 && s.fizz === 0 && s.convoy.indexOf('Ava') === avaIdxBeforePop - 2 &&
  s.honks >= honksBeforePop + 1 && // +milestone honk if POP crosses 25/50/75% s.stageIndex === stageBeforePop &&
  s.partyPoints - partyBeforePop >= 4 && s.partyPoints - partyBeforePop <= 5 &&
  s.crew.Ava.xp === 28 && s.crew.Ava.rank === 2,
  `pops=${s.pops} convoy=${s.convoy} honks=${s.honks}`);
await comment('Vic', 'CATCH'); // claims golden bouquet: decorated, front, shield
s = await state();
check('CATCH claims golden bouquet: Vic decorated at convoy front, shield up, Vic 15 XP',
  s.catches === 1 && s.goldenPending === 0 && s.shield === true &&
  s.convoy[0] === 'Vic' && s.decorated.includes('Vic') && s.crew.Vic.xp === 15,
  `catches=${s.catches} convoy=${s.convoy}`);

// ---- 5) TRAFFIC JAM vs DETOUR x3 ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'rolling' },
  { type: 'comment', name: 'Liam', text: 'rolling' },
  { type: 'comment', name: 'Maya', text: 'rolling' }]); // 3 real cars, fizz 9
await comment('Chaos1', 'JAM');
s = await state();
check('JAM blocks the road: hazard on, DETOUR open, caller tally up',
  s.jamActive === true && s.jams === 1 && s.detour === 0 && s.topJamCaller.name === 'Chaos1' && s.realCars === 3,
  `jams=${s.jams} detour=${s.detour}`);
await page.screenshot({ path: path.join(OUT, '055-hazard.png') });
await comment('Chaos2', 'JAM'); // active / 20s cooldown
s = await state();
check('second JAM inside cooldown is a no-op', s.jams === 1, `jams=${s.jams}`);
await emit([{ type: 'comment', name: 'L1', text: 'DETOUR' },
  { type: 'comment', name: 'L2', text: 'DETOUR' },
  { type: 'comment', name: 'L2', text: 'DETOUR' }]); // duplicate
s = await state();
check('DETOUR x2 distinct (duplicate ignored): jam still blocking at 2/3',
  s.detour === 2 && s.detourWins === 0 && s.jamActive === true, `detour=${s.detour}`);
const fizzBeforeDetour = s.fizz;
await comment('L3', 'DETOUR');
s = await state();
check('3rd DETOUR dodges the jam: +10 fizz, detour crew +5 XP each, cars intact',
  s.detourWins === 1 && s.detour === null && s.jamActive === false &&
  s.fizz === fizzBeforeDetour + 10 && s.crew.L1.xp === 5 && s.realCars === 3,
  `wins=${s.detourWins} fizz=${s.fizz}`);

// ---- 6) jam expiry penalty; ESCORT x3 back-of-convoy comeback ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'rolling' },
  { type: 'comment', name: 'Liam', text: 'rolling' },
  { type: 'comment', name: 'Maya', text: 'rolling' },
  { type: 'share', name: 'Heidi' }, { type: 'share', name: 'Omar' }]); // party ~10, 5 real
s = await state();
const partyBeforeJam = s.partyPoints;
await comment('Chaos1', 'JAM');
s = await state();
check('expiry setup: jam incoming over 5 real cars, Ava front real car',
  s.jamActive === true && s.detour === 0 && s.convoy.indexOf('Ava') === 3,
  `jams=${s.jams} convoy=${s.convoy} party=${partyBeforeJam}`);
await page.waitForTimeout(8400); // 8s window expires uncountered
s = await state();
check('jam expiry: party -5 (+ambient), Ava shuffled back 3 spots',
  s.jamWins === 1 && s.jamActive === false && s.detour === null &&
  s.partyPoints <= partyBeforeJam - 3 && s.partyPoints >= partyBeforeJam - 5 &&
  s.convoy.indexOf('Ava') === 6,
  `jamWins=${s.jamWins} party=${s.partyPoints} convoy=${s.convoy}`);
await reset();
await emit(['Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6'].map(n => ({ type: 'comment', name: n, text: 'in the convoy' })));
await page.waitForTimeout(100); // escort opens on 6th real car
s = await state();
check('6 real cars rolling: ESCORT comeback opens', s.escort === 0 && s.realCars === 6,
  `escort=${s.escort} convoy=${s.convoy}`);
await emit([{ type: 'comment', name: 'W1', text: 'ESCORT' },
  { type: 'comment', name: 'W2', text: 'ESCORT' }, { type: 'comment', name: 'W2', text: 'ESCORT' }]); // duplicate
s = await state();
check('ESCORT x2 distinct (duplicate ignored): still open at 2/3',
  s.escort === 2 && s.escortWins === 0, `escort=${s.escort}`);
await comment('W3', 'ESCORT');
s = await state();
check('3rd ESCORT brings back 3 cars (Q4,Q5,Q6) to the front, +3 party, escort crew +10 XP, comeback spent',
  s.escortWins === 1 && s.escort === null && s.escortUsed === true &&
  s.convoy.slice(0, 3).join() === 'Q4,Q5,Q6' &&
  s.partyPoints >= 3 && s.partyPoints <= 4 && s.crew.W1.xp === 10 && s.crew.W1.rank === 1,
  `wins=${s.escortWins} convoy=${s.convoy} party=${s.partyPoints}`);
await page.screenshot({ path: path.join(OUT, '055-escort.png') });

// ---- 7) fizz hitting 100 unspent: FIZZ-OUT ----
await reset();
await emit(['C1', 'C2', 'C3', 'C4', 'C5'].map(n => ({ type: 'comment', name: n, text: 'rolling' }))); // fizz 15
await emit(['P1', 'P2', 'P3', 'P4', 'P5'].map(n => ({ type: 'comment', name: n, text: 'POP' }))); // fizz 45
s = await gift('Ava', 10);  // fizz 51, party 2
s = await gift('Liam', 199); // fizz 61, party 7
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // fizz 71, party +8
await page.waitForTimeout(900);
await emit([{ type: 'share', name: 'Heidi' }, { type: 'follow', name: 'Omar' }]); // fizz 81, party 22 -> stage 2
await emit(['D1', 'D2', 'D3', 'D4', 'D5'].map(n => ({ type: 'comment', name: n, text: 'rolling' }))); // fizz 96
s = await state();
check('fizz at 96 (POP-window edge), no fizz-out yet, stage 2',
  s.fizz === 96 && s.fizzOuts === 0 && s.stageIndex === 1,
  `fizz=${s.fizz} party=${s.partyPoints} stage=${s.stageIndex}`);
await emit([{ type: 'like', name: 'Grace', count: 75 }]); // fizz 99, party +3
await page.waitForTimeout(900);
s = await state();
const partyBeforeFizzOut = s.partyPoints;
check('fizz at 99, party banked for the penalty', s.fizz === 99 && partyBeforeFizzOut >= 4,
  `fizz=${s.fizz} party=${partyBeforeFizzOut}`);
await comment('D6', 'rolling'); // comment charge +3 = 102 unspent -> fizz-out
s = await state();
check('fizz hitting 100 unspent: FIZZ-OUT, party -5 (+ambient), fizz spent',
  s.fizzOuts === 1 && s.fizz === 0 &&
  s.partyPoints <= partyBeforeFizzOut - 4 && s.partyPoints >= partyBeforeFizzOut - 5,
  `fizzOuts=${s.fizzOuts} party=${s.partyPoints}`);

// ---- 8) jam expiry penalty absorbed by golden-bouquet shield ----
await reset();
for (let i = 0; i < 5; i++) s = await gift('Ava', 10); // 5 small gifts, bouquet pending, fizz 30
await comment('Vic', 'CATCH'); // decorated front + shield
await comment('Maya', 'rolling'); // 3rd real car so JAM can summon
s = await state();
check('shield setup: bouquet claimed, shield up, Vic at front, 3 real cars',
  s.shield === true && s.catches === 1 && s.convoy[0] === 'Vic' && s.realCars === 3,
  `convoy=${s.convoy} party=${s.partyPoints}`);
const partyBeforeShieldJam = s.partyPoints;
await comment('Chaos1', 'JAM');
s = await state();
check('jam incoming for shield test', s.jamActive === true && s.detour === 0, `jams=${s.jams}`);
await page.waitForTimeout(8400); // 8s window expires uncountered
s = await state();
check('jam expiry: bouquet shield absorbs the penalty (party holds, Vic keeps front, shield spent)',
  s.jamWins === 1 && s.jamActive === false && s.detour === null &&
  s.shield === false && s.shieldedPenalties === 1 &&
  s.partyPoints >= partyBeforeShieldJam && s.convoy[0] === 'Vic',
  `jamWins=${s.jamWins} party=${s.partyPoints} shielded=${s.shieldedPenalties}`);

// ---- 9) Convoy Crew XP persists in localStorage across reload; reset clears it ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ava 25 XP Attendant on top), fizz fresh',
  s.topCrew && s.topCrew.name === 'Ava' && s.topCrew.xp === 25 && s.topCrew.rank === 'Attendant' && s.fizz === 0,
  `topCrew=${JSON.stringify(s.topCrew)} fizz=${s.fizz}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('055-wedding-convoy-crew'));
check('reset clears crew + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 10) finale guard: depth words/gifts no-op, fresh route after ----
s = await gift('Zoe', 999);  // party 25 -> stage 2, fizz 14
s = await gift('Kai', 999);  // party 30 -> stage 3, fizz 28
s = await gift('Noah', 999); // party 35 -> reception finale, fizz 42
check('convoy reaches reception finale: route 1 complete',
  s.finale === true && s.routesCompleted === 1 && s.fizz === 42 && s.giftsSeen === 3,
  `finale=${s.finale} fizz=${s.fizz} party=${s.partyPoints}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'POP' }, { type: 'comment', name: 'Dan', text: 'SERENADE' },
  { type: 'comment', name: 'Eve', text: 'DETOUR' }, { type: 'comment', name: 'Finn', text: 'CATCH' }]);
s = await gift('Maya', 10); // gift during finale: celebration only, no depth effects
await page.screenshot({ path: path.join(OUT, '055-results.png') });
check('finale guard: depth words + gift are no-ops (fizz/votes/bouquet frozen, no Maya XP)',
  s.finale === true && s.pops === 0 && s.serenadeVotes === 0 && s.mode === null &&
  s.goldenPending === 0 && s.catches === 0 && s.fizz === 42 && s.giftsSeen === 3 && !s.crew.Maya,
  `finale=${s.finale} fizz=${s.fizz} giftsSeen=${s.giftsSeen}`);
for (let i = 0; i < 40 && s.finale; i++) { await page.waitForTimeout(250); s = await state(); }
check('fresh route auto-starts: route 2, fizz/mode/shield/bouquet/escort reset, crew XP persists (Zoe 20)',
  s.finale === false && s.routeNumber === 2 && s.stageIndex === 0 && s.fizz === 0 &&
  s.mode === null && s.shield === false && s.goldenPending === 0 &&
  s.escort === null && s.escortUsed === false && s.crew.Zoe.xp === 20,
  `route=${s.routeNumber} fizz=${s.fizz} stage=${s.stageIndex}`);

// ---- 11) flood ----
await reset();
const flood = [];
const texts = ['join me', 'SERENADE', 'PARADE', 'POP', 'JAM', 'DETOUR', 'ESCORT', 'CATCH', 'serenade', 'parade'];
for (let i = 0; i < 20; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: texts[i % texts.length] });
await emit(flood);
await emit([
  { type: 'gift', name: 'Fan0', coins: 10 },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'gift', name: 'Fan5', coins: 999 },
]);
await page.waitForTimeout(2000); // gift FIFO drains (650ms gaps)
await emit([
  { type: 'like', name: 'Fan0', count: 250 },
  { type: 'share', name: 'Fan0' },
]);
await page.waitForTimeout(900);
await emit([{ type: 'follow', name: 'Fan2' }]);
await page.waitForTimeout(900);
s = await state();
check('flood survived, caps hold, depth state sane (fizz 68, serenade mode, vote 1-2, jam detour 1/3, escort open)',
  s.totalGifts === 3 && s.fizz === 68 && s.pops === 0 && s.fizzOuts === 0 &&
  s.goldenPending === 0 && Object.keys(s.crew).length === 12 &&
  s.mode === 'serenade' && s.serenadeVotes === 1 && s.paradeVotes === 2 &&
  s.jams === 1 && s.jamActive === true && s.detour === 1 && s.escort === 0 &&
  s.finale === false && s.stageIndex === 2 &&
  s.topGifters[0] && s.topGifters[0].name === 'Fan5',
  `gifts=${s.totalGifts} fizz=${s.fizz} crew=${Object.keys(s.crew).length} convoy=${s.convoy} party=${s.partyPoints}`);
await page.screenshot({ path: path.join(OUT, '055-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '055-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-055: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
