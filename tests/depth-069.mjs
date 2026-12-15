// Depth proof for 069-dune-derby: node tests/depth-069.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (DUST charge claim GALLOP 60-99 surge / 100 DUST DEVIL
// leader blown back, OASIS/MIRAGE first-to-3 vote with real charge effects,
// SANDSTORM vs SHADE x3 + expiry burying the leader, CARAVAN x3 trailing
// comeback +14m, GOLDEN SADDLE every 5 gifts free boost+shield, Derby Crew
// XP ranks persisted in localStorage), normal ME/HORSE/CAMEL/gift/follow
// flow unchanged, podium celebration guard + next-race restart resetting
// depth, 0 pageerrors, screenshots tests/screenshots/depth/069-*.png.
// Lobby is 5s, podium 20s, so hazard/caravan sections poll into racing and
// the podium section polls through to race 2.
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
const URL1 = `http://127.0.0.1:${port}/games/069-dune-derby/?sim=1`;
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
// Fresh lobby with 3 racers + 3 crew (chat), polled into racing (5s lobby).
const resetRace = async () => {
  await reset();
  await emit([{ type: 'comment', name: 'Ava', text: 'ME' },
    { type: 'comment', name: 'Liam', text: 'ME' },
    { type: 'comment', name: 'Maya', text: 'ME' },
    { type: 'comment', name: 'Ava', text: 'go!' },
    { type: 'comment', name: 'Liam', text: 'go!' },
    { type: 'comment', name: 'Maya', text: 'go!' }]); // dust 9, crew 3
  return pollUntil(x => x.phase === 'racing', 40);
};

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: dust 0, no votes/style, no storm/caravan/saddle/shield/crew, periodic storm armed, lobby phase',
  s.dust === 0 && s.dustClaims === 0 && s.oasisVotes === 0 && s.mirageVotes === 0 && s.style === null &&
  s.goldenPending === 0 && s.caravan === null && s.shield === false &&
  s.topCrew === null && s.phase === 'lobby' && s.hazards === 0 &&
  s.hazardInMs > 0 && s.hazardInMs <= 50000,
  `dust=${s.dust} style=${s.style} hazardInMs=${s.hazardInMs} phase=${s.phase}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#dd-header'),
    scene: r('#dd-scene'), cta: document.getElementById('dd-cta').textContent, ctaBottom: r('#dd-cta').bottom };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above scene, scene 1006px (not shrunk), CTA bottom <=1400',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1006 && rects.ctaBottom <= 1400,
  JSON.stringify(rects));
check('CTA teaches GALLOP/SHADE/SADDLE', /GALLOP/.test(rects.cta) && /SHADE/.test(rects.cta) && /SADDLE/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '069-idle.png') });

// ---- 2) normal ME/chat/gift/HORSE/CAMEL unchanged; inactive depth words no-op ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'ME' },
  { type: 'comment', name: 'Liam', text: 'ME' },
  { type: 'comment', name: 'Ava', text: 'go!' },
  { type: 'comment', name: 'Liam', text: 'go!' }]); // ME no charge; chat +3 each
s = await gift('Ava', 10); // small gift: surge pending, dust +6, Ava +5 XP
check('normal ME+chat+gift: 2 racers, dust 12, Ava 6 XP, giftsSeen 1, camel mode',
  s.racers === 2 && s.dust === 12 && s.crew.Ava.xp === 6 &&
  s.giftsSeen === 1 && s.mode === 'camel' && s.style === null,
  `dust=${s.dust} racers=${s.racers}`);
await emit([ // SHADE no storm, CARAVAN not open, SADDLE none pending, STORM lobby
  { type: 'comment', name: 'Cleo', text: 'SHADE' }, { type: 'comment', name: 'Dan', text: 'CARAVAN' },
  { type: 'comment', name: 'Eve', text: 'SADDLE' }, { type: 'comment', name: 'Finn', text: 'STORM' }]);
s = await state();
check('SHADE/CARAVAN/SADDLE/STORM with nothing active: no-op, no XP, dust untouched',
  s.shadeWins === 0 && s.caravanWins === 0 && s.saddleClaims === 0 && s.hazards === 0 &&
  s.dust === 12 && !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve && !s.crew.Finn,
  `dust=${s.dust}`);
await comment('Host', 'HORSE'); // mode switch between races, no dust charge
s = await state();
check('HORSE switches mode, dust untouched', s.mode === 'horse' && s.dust === 12, `mode=${s.mode}`);
await comment('Host', 'CAMEL');
s = await state();
check('CAMEL switches back, dust untouched', s.mode === 'camel' && s.dust === 12, `mode=${s.mode}`);
await comment('Hank', 'gallop please'); // exact-word only: normal chat charge
s = await state();
check('"gallop please" is not a command: dust 15, Hank 1 XP, no claim',
  s.dust === 15 && s.dustClaims === 0 && s.crew.Hank.xp === 1, `dust=${s.dust}`);
await emit([{ type: 'follow', name: 'Maya' }]); // free boost auto-join, dust +5
s = await state();
check('follow unchanged: Maya auto-racer, dust 20, Maya 5 XP',
  s.dust === 20 && s.crew.Maya.xp === 5 && s.racers === 3, `dust=${s.dust} racers=${s.racers}`);

// ---- 3) OASIS/MIRAGE vote: switchable, first to 3, both effects real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'OASIS' },
  { type: 'comment', name: 'Ben', text: 'mirage' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'OASIS' }]);
s = await state();
check('OASIS leading 2-1 but under 3: no mood yet, voters +2 XP',
  s.style === null && s.oasisVotes === 2 && s.mirageVotes === 1 && s.crew.Ava.xp === 2,
  `style=${s.style} votes=${s.oasisVotes}-${s.mirageVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'MIRAGE' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'MIRAGE' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no mood, no double XP',
  s.style === null && s.oasisVotes === 1 && s.mirageVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.oasisVotes}-${s.mirageVotes}`);
await comment('Dave', 'MIRAGE'); // third mirage vote
s = await state();
check('first to 3: MIRAGE mood for ~45s, votes reset',
  s.style === 'mirage' && s.oasisVotes === 0 && s.mirageVotes === 0 && s.styleRemainingMs > 40000,
  `style=${s.style} remaining=${s.styleRemainingMs}`);
await emit([{ type: 'share', name: 'Eve' }]); // mirage: share dust double +10
s = await state();
check('MIRAGE effect: share charges dust double (+10), Eve 3 XP', s.dust === 10 && s.crew.Eve.xp === 3,
  `dust=${s.dust}`);
await emit([{ type: 'comment', name: 'Ivy', text: 'OASIS' },
  { type: 'comment', name: 'Jack', text: 'OASIS' }, { type: 'comment', name: 'Kim', text: 'OASIS' }]);
s = await state();
check('fresh vote first to 3: OASIS mood replaces MIRAGE', s.style === 'oasis' && s.styleRemainingMs > 40000,
  `style=${s.style}`);
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // oasis: likes dust double +20
s = await state();
check('OASIS effect: 200 likes charge dust double (10->30)', s.dust === 30, `dust=${s.dust}`);

// ---- 4) GALLOP taps then surges at 60+; GOLDEN SADDLE at 5th gift ----
await reset();
await comment('Mia', 'GALLOP'); // under 60: kicks up dust +6, no XP
s = await state();
check('GALLOP under 60 adds dust: 6, no claim, no XP',
  s.dust === 6 && s.dustClaims === 0 && !s.crew.Mia, `dust=${s.dust}`);
s = await gift('Ava', 10);   // dust 12, gifts 1
s = await gift('Liam', 10);  // dust 18, gifts 2
s = await gift('Ava', 10);   // dust 24, gifts 3
s = await gift('Liam', 10);  // dust 30, gifts 4
check('dust charged to 30 (tap+gifts), no saddle yet',
  s.dust === 30 && s.giftsSeen === 4 && s.goldenPending === 0, `dust=${s.dust}`);
s = await gift('Ava', 10); // 5th gift: golden saddle dropped, dust 36
check('5th gift: GOLDEN SADDLE pending, dust 36',
  s.goldenPending === 1 && s.dust === 36, `golden=${s.goldenPending} dust=${s.dust}`);
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // +10 dust = 46
await emit([{ type: 'share', name: 'Ava' }, { type: 'follow', name: 'Liam' }]); // dust 56
await comment('Heidi', 'go racers!'); // chat charge +3 = 59
await comment('Nina', 'GALLOP'); // dust kick +6 = 65 (GALLOP window)
s = await state();
check('likes/share/follow/chat/tap charge dust to 65 (GALLOP window)',
  s.dust === 65, `dust=${s.dust}`);
const stripDom = await page.evaluate(() => ({
  dust: document.getElementById('d-dust').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows GALLOP ready/vote/saddle/rank',
  /GALLOP 65/.test(stripDom.dust) && /OASIS 0/.test(stripDom.vote) &&
  /SADDLE/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '069-feature.png') });
await comment('Vic', 'GALLOP'); // dust surge: dust spent, Vic racer+boost, 10 XP
s = await state();
const vic = s.topRacers.find(r => r.name === 'Vic');
check('GALLOP at 65: surge lands, dust spent, Vic 10 XP with a boost queued',
  s.dustClaims === 1 && s.dust === 0 && s.crew.Vic.xp === 10 && vic && vic.boosts >= 1,
  `claims=${s.dustClaims} vic=${JSON.stringify(vic)}`);
await comment('Vic', 'SADDLE'); // claims golden saddle: free boost + shield
s = await state();
check('SADDLE claims golden saddle: shield up, Vic 25 XP Derby Pro, top crew',
  s.saddleClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  s.crew.Vic.xp === 25 && s.crew.Vic.rank === 2 &&
  s.topCrew && s.topCrew.name === 'Vic',
  `claims=${s.saddleClaims} topCrew=${JSON.stringify(s.topCrew)}`);

// ---- 5) SANDSTORM vs SHADE x3 ----
s = await resetRace(); // dust 9, crew 3, racing
check('race setup: racing, dust 9, field filled', s.phase === 'racing' && s.dust === 9 && s.racers >= 5,
  `phase=${s.phase} dust=${s.dust} racers=${s.racers}`);
await comment('Chaos1', 'STORM');
s = await state();
check('STORM spotted: hazard on, SHADE open, spotter tally up',
  s.hazardActive === true && s.hazards === 1 && s.shade === 0 &&
  s.topStormCaller.name === 'Chaos1',
  `hazards=${s.hazards} shade=${s.shade}`);
await page.screenshot({ path: path.join(OUT, '069-hazard.png') });
await comment('Chaos2', 'STORM'); // active / 20s cooldown
s = await state();
check('second STORM inside cooldown is a no-op', s.hazards === 1, `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'L1', text: 'SHADE' },
  { type: 'comment', name: 'L2', text: 'SHADE' },
  { type: 'comment', name: 'L2', text: 'SHADE' }]); // duplicate
s = await state();
check('SHADE x2 distinct (duplicate ignored): storm still rolling at 2/3',
  s.shade === 2 && s.shadeWins === 0 && s.hazardActive === true, `shade=${s.shade}`);
await comment('L3', 'SHADE');
s = await state();
check('3rd SHADE weathers the storm: +10 dust, shade crew +5 XP each',
  s.shadeWins === 1 && s.shade === null && s.hazardActive === false &&
  s.dust === 19 && s.crew.L1.xp === 5,
  `wins=${s.shadeWins} dust=${s.dust}`);

// ---- 6) sandstorm expiry penalty: leader buried back ----
s = await resetRace();
await comment('Chaos1', 'STORM');
s = await state();
check('expiry setup: sandstorm rolling, dust 9',
  s.hazardActive === true && s.shade === 0 && s.dust === 9, `dust=${s.dust}`);
s = await pollUntil(x => x.hazardWins === 1, 48); // 8s window expires uncountered
check('storm expiry: leader buried back (penalty landed), storm spent',
  s.hazardWins === 1 && s.shade === null && s.leaderPenalties === 1 && s.phase === 'racing',
  `wins=${s.hazardWins} penalties=${s.leaderPenalties}`);

// ---- 7) CARAVAN x3 trailing comeback ----
s = await resetRace();
await gift('Ava', 10); // small surge pulls Ava away from the pack
s = await pollUntil(x => x.caravan !== null, 32); // gap opens past 18m
check('last racer 18m+ back: CARAVAN comeback opens on the trailer',
  s.caravan === 0 && !!s.caravanTarget && s.phase === 'racing',
  `caravan=${s.caravan} target=${s.caravanTarget} leader=${s.leader} ${s.leaderDistanceM}m`);
await emit([{ type: 'comment', name: 'W1', text: 'CARAVAN' },
  { type: 'comment', name: 'W2', text: 'CARAVAN' }, { type: 'comment', name: 'W2', text: 'CARAVAN' }]); // duplicate
s = await state();
check('CARAVAN x2 distinct (duplicate ignored): still open at 2/3',
  s.caravan === 2 && s.caravanWins === 0, `caravan=${s.caravan}`);
const targetBefore = (s.topRacers.find(r => r.name === s.caravanTarget) || {}).distanceM;
await comment('W3', 'CARAVAN');
s = await state();
const targetAfter = (s.topRacers.find(r => r.name === s.caravanTarget) || {}).distanceM;
check('3rd CARAVAN hauls the trailer +14m: comeback spent, caravan crew +10 XP',
  s.caravanWins === 1 && s.caravan === null && s.caravanUsed === true &&
  targetAfter >= targetBefore + 12 && s.crew.W1.xp === 10 && s.crew.W1.rank === 1,
  `wins=${s.caravanWins} target ${targetBefore}->${targetAfter}m`);
await page.screenshot({ path: path.join(OUT, '069-comeback.png') });

// ---- 8) dust hitting 100 unspent: DUST DEVIL ----
await reset();
await comment('Ava', 'go!'); // dust 3
s = await gift('Ava', 199); // medium: dust 13
await emit(Array.from({ length: 28 }, (_, i) => ({ type: 'comment', name: 'C' + i, text: 'go!' }))); // dust 13+84=97
await emit([{ type: 'like', name: 'Grace', count: 40 }]); // dust +2 = 99
s = await state();
check('dust at 99 (GALLOP-window edge), no devil yet', s.dust === 99 && s.overflows === 0,
  `dust=${s.dust}`);
s = await page.evaluate(() => { // emit + read synchronously
  window.TikLive.emit({ type: 'comment', viewer: { name: 'C99', photoUrl: '' }, text: 'go!' });
  return window.__tiklive.state();
}); // chat charge +3 = 102 unspent -> dust devil
check('dust hitting 100 unspent: DUST DEVIL, dust spent, leader penalty landed',
  s.overflows === 1 && s.dust === 0 && s.leaderPenalties === 1,
  `overflows=${s.overflows} penalties=${s.leaderPenalties}`);

// ---- 9) sandstorm expiry absorbed by golden-saddle shield ----
await reset();
await comment('Ruby', 'go!'); // dust 3, Ruby 1 XP
await emit(Array.from({ length: 5 }, () => ({ type: 'gift', name: 'Ruby', coins: 10 }))); // dust 33, saddle pending, Ruby 26 XP
await comment('Vic', 'SADDLE'); // free boost + shield
await comment('Nina', 'go!'); // 3rd crew so STORM can be spotted, dust 36
s = await state();
check('shield setup: saddle claimed, shield up, dust 36, Ruby 26 XP',
  s.shield === true && s.saddleClaims === 1 && s.dust === 36 && s.crew.Ruby.xp === 26,
  `dust=${s.dust} shield=${s.shield}`);
s = await pollUntil(x => x.phase === 'racing', 40); // lobby from Ruby's first gift
await comment('Chaos1', 'STORM');
s = await state();
check('sandstorm incoming for shield test', s.hazardActive === true && s.shade === 0, `hazards=${s.hazards}`);
s = await pollUntil(x => x.hazardWins === 1, 48); // 8s window expires uncountered
check('storm expiry: golden shield absorbs the burial (no leader penalty, shield spent)',
  s.hazardWins === 1 && s.shade === null &&
  s.shield === false && s.shieldedPenalties === 1 && s.leaderPenalties === 0,
  `wins=${s.hazardWins} shielded=${s.shieldedPenalties} penalties=${s.leaderPenalties}`);

// ---- 10) Derby Crew XP persists in localStorage across reload; reset clears it ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ruby 26 XP Derby Pro on top), dust fresh',
  s.topCrew && s.topCrew.name === 'Ruby' && s.topCrew.xp === 26 && s.topCrew.rank === 'Derby Pro' && s.dust === 0,
  `topCrew=${JSON.stringify(s.topCrew)} dust=${s.dust}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('069-dune-derby-crew'));
check('reset clears crew + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 11) podium celebration guard + next-race restart resets depth ----
await reset();
await comment('Zoe', 'go!'); // dust 3
await emit([{ type: 'comment', name: 'Ava', text: 'OASIS' },
  { type: 'comment', name: 'Ben', text: 'OASIS' },
  { type: 'comment', name: 'Cleo', text: 'OASIS' }]); // oasis mood
await emit(['G1', 'G2', 'G3', 'G4', 'G5', 'G6'].map(name => ({ type: 'gift', name, coins: 999 }))); // dust 87, saddle pending
s = await state();
check('guard setup: oasis mood, dust 87, golden saddle pending, race 1 lobby',
  s.style === 'oasis' && s.dust === 87 && s.goldenPending === 1 && s.raceNumber === 1,
  `style=${s.style} dust=${s.dust} golden=${s.goldenPending}`);
s = await pollUntil(x => x.phase === 'podium', 80); // lobby 5s + storm surges cross 160m
await emit([{ type: 'comment', name: 'Cleo', text: 'GALLOP' },
  { type: 'comment', name: 'Dan', text: 'MIRAGE' },
  { type: 'comment', name: 'Eve', text: 'SHADE' },
  { type: 'comment', name: 'Finn', text: 'SADDLE' },
  { type: 'gift', name: 'Quinn', coins: 10 }]); // gift during podium: no depth charge
s = await state();
check('podium guard: depth words + gift are no-ops (dust/votes/saddle frozen, no Quinn XP)',
  s.phase === 'podium' && s.dust === 87 && s.dustClaims === 0 && s.mirageVotes === 0 &&
  s.style === 'oasis' && s.goldenPending === 1 && s.saddleClaims === 0 && s.giftsSeen === 6 &&
  !s.crew.Quinn,
  `phase=${s.phase} dust=${s.dust} giftsSeen=${s.giftsSeen}`);
await page.screenshot({ path: path.join(OUT, '069-podium.png') });
s = await pollUntil(x => x.raceNumber === 2 && x.phase === 'lobby', 100); // podium 20s
check('next race auto-starts: race 2 lobby, dust/style/shield/saddle/caravan reset, crew XP persists (G1 20)',
  s.raceNumber === 2 && s.dust === 0 && s.style === null &&
  s.shield === false && s.goldenPending === 0 && s.caravanUsed === false &&
  s.giftsSeen === 0 && s.crew.G1.xp === 20,
  `race=${s.raceNumber} dust=${s.dust} crewG1=${s.crew.G1 && s.crew.G1.xp}`);

// ---- 12) flood ----
await reset();
const flood = [];
const texts = ['go!', 'OASIS', 'MIRAGE', 'GALLOP', 'STORM', 'SHADE', 'CARAVAN', 'SADDLE', 'go!', 'OASIS'];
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
check('flood survived, caps hold, depth state sane (dust 70, oasis mood, vote 1-1, no storm, 11 crew)',
  s.totalGifts === 3 && s.dust === 70 && s.dustClaims === 0 && s.overflows === 0 &&
  s.goldenPending === 0 && Object.keys(s.crew).length === 11 &&
  s.style === 'oasis' && s.oasisVotes === 1 && s.mirageVotes === 1 &&
  s.hazards === 0 && s.phase === 'lobby',
  `gifts=${s.totalGifts} dust=${s.dust} crew=${Object.keys(s.crew).length} phase=${s.phase} style=${s.style} votes=${s.oasisVotes}-${s.mirageVotes} hazards=${s.hazards}`);
await page.screenshot({ path: path.join(OUT, '069-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '069-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-069: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
