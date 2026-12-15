// Depth proof for 060-pagoda-builders: node tests/depth-060.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (MERIT GLOW CHIME 60-99 bell +4 build/+15 team/merit /
// 100 SCAFFOLD SWAY -4 build, GILD/MORTAR first-to-3 vote with real effects,
// MONSOON vs TARP x3 + expiry penalty -3 build/leading builder -10 team,
// HOIST x3 trailing-team comeback, GOLDEN TROWEL every 5 gifts front+shield,
// Site Crew XP ranks persisted in localStorage), normal team/สาธุ/gift flow
// unchanged, celebrating guard, 0 pageerrors, screenshots
// tests/screenshots/depth/060-*.png. AI house builders add +1 build/6s once
// started, so build assertions use immediate deltas or ranges; team points,
// glow and XP are exact (AI earns none of those).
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
const URL1 = `http://127.0.0.1:${port}/games/060-pagoda-builders/?sim=1`;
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

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: glow 0, no votes/mode, no monsoon/hoist/trowel/shield/crew, periodic monsoon armed, 3 AI builders, 0 real',
  s.glow === 0 && s.chimes === 0 && s.gildVotes === 0 && s.mortarVotes === 0 && s.mode === null &&
  s.goldenPending === 0 && s.hoist === null && s.shield === false &&
  s.topCrew === null && s.celebrating === false && s.chedisCompleted === 0 && s.builders === 0 &&
  s.builderNames.length === 3 && s.monsoons === 0 && s.monsoonInMs > 0 && s.monsoonInMs <= 50000,
  `glow=${s.glow} mode=${s.mode} monsoonInMs=${s.monsoonInMs} builders=${s.builderNames}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#pb-header'), scene: r('#pb-scene'),
    cta: document.getElementById('pb-cta').textContent, ctaBottom: r('#pb-cta').bottom };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above scene, scene >=906px (not shrunk), CTA bottom <=1400',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 906 && rects.ctaBottom <= 1400,
  JSON.stringify(rects));
check('CTA teaches CHIME/TARP/TROWEL', /CHIME/.test(rects.cta) && /TARP/.test(rects.cta) && /TROWEL/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '060-idle.png') });

// ---- 2) normal team/สาธุ/gift unchanged; inactive depth words are no-ops ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'GOLD' },
  { type: 'comment', name: 'Liam', text: 'RED' }]);
s = await gift('Ava', 10); // small gift: glow 12, gold +10 team
check('normal join+gift: Ava gold/Liam red, glow 12, Ava 6 XP, gold 10 pts, giftsSeen 1',
  s.builders === 2 && s.builderInfo.Ava.team === 'gold' && s.builderInfo.Liam.team === 'red' &&
  s.glow === 12 && s.crew.Ava.xp === 6 && s.teams.gold.points === 10 && s.giftsSeen === 1 && s.mode === null,
  `builders=${s.builderNames} glow=${s.glow} gold=${s.teams.gold.points}`);
await emit([ // TARP no monsoon, HOIST not open, TROWEL none pending, MONSOON <3 real
  { type: 'comment', name: 'Cleo', text: 'TARP' }, { type: 'comment', name: 'Dan', text: 'HOIST' },
  { type: 'comment', name: 'Eve', text: 'TROWEL' }, { type: 'comment', name: 'Finn', text: 'MONSOON' }]);
s = await state();
check('TARP/HOIST/TROWEL/MONSOON with nothing active: no-op, no XP, glow/builders untouched',
  s.tarpWins === 0 && s.hoistWins === 0 && s.trowelClaims === 0 && s.monsoons === 0 &&
  s.glow === 12 && s.builders === 2 &&
  !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve && !s.crew.Finn,
  `glow=${s.glow} builders=${s.builders}`);
await comment('Hank', 'chime please'); // exact-word only: normal teamless brick
s = await state();
check('"chime please" is not a command: Hank stays teamless, glow 15, Hank 1 XP, no bell rung',
  !s.builderInfo.Hank && s.glow === 15 && s.chimes === 0 && s.crew.Hank.xp === 1,
  `builders=${s.builderNames} glow=${s.glow}`);
await comment('Maya', 'สาธุ');
s = await state();
check('สาธุ unchanged: Maya joins smallest (green), merit 1, green 5 pts, glow 18, sadhuCount 1',
  s.builderInfo.Maya.team === 'green' && s.builderInfo.Maya.merit === 1 &&
  s.teams.green.points === 5 && s.glow === 18 && s.sadhuCount === 1,
  `maya=${JSON.stringify(s.builderInfo.Maya)} glow=${s.glow}`);

// ---- 3) GILD/MORTAR vote: switchable, first to 3, both effects real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'GILD' },
  { type: 'comment', name: 'Ben', text: 'mortar' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'GILD' }]);
s = await state();
check('GILD leading 2-1 but under 3: no finish yet, voters +2 XP, nobody joined a team',
  s.mode === null && s.gildVotes === 2 && s.mortarVotes === 1 && s.crew.Ava.xp === 2 && s.builders === 0,
  `mode=${s.mode} votes=${s.gildVotes}-${s.mortarVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'MORTAR' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'MORTAR' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no finish, no double XP',
  s.mode === null && s.gildVotes === 1 && s.mortarVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.gildVotes}-${s.mortarVotes}`);
await comment('Dave', 'MORTAR'); // third mortar vote
s = await state();
check('first to 3: MORTAR finish for ~45s, votes reset',
  s.mode === 'mortar' && s.gildVotes === 0 && s.mortarVotes === 0 && s.modeRemainingMs > 40000,
  `mode=${s.mode} remaining=${s.modeRemainingMs}`);
await comment('Eve', 'สาธุ'); // joins gold (all smallest), 5+5 mortar bonus
s = await state();
check('MORTAR effect: สาธุ earns +10 team pts (5+5 bonus), merit 1, glow 3',
  s.builderInfo.Eve.team === 'gold' && s.teams.gold.points === 10 &&
  s.builderInfo.Eve.merit === 1 && s.glow === 3,
  `gold=${s.teams.gold.points} glow=${s.glow}`);
await emit([{ type: 'comment', name: 'Ivy', text: 'GILD' },
  { type: 'comment', name: 'Jack', text: 'GILD' }, { type: 'comment', name: 'Kim', text: 'GILD' }]);
s = await state();
check('fresh vote first to 3: GILD finish replaces MORTAR', s.mode === 'gild' && s.modeRemainingMs > 40000,
  `mode=${s.mode}`);
s = await gift('Leo', 10); // joins red, small gift 10+5 gild bonus
check('GILD effect: small gift earns +15 team pts (10+5 bonus), glow 9, Leo 5 XP',
  s.builderInfo.Leo.team === 'red' && s.teams.red.points === 15 && s.glow === 9 && s.crew.Leo.xp === 5,
  `red=${s.teams.red.points} glow=${s.glow}`);

// ---- 4) CHIME charges then rings at 60; GOLDEN TROWEL at 5th gift ----
await reset();
await comment('Mia', 'CHIME'); // under 60: taps bell +6, joins gold, no XP
s = await state();
check('CHIME under 60 adds glow: 6, no ring, Mia joined gold, no XP',
  s.glow === 6 && s.chimes === 0 && s.builderInfo.Mia.team === 'gold' && !s.crew.Mia,
  `glow=${s.glow} builders=${s.builderNames}`);
await reset();
s = await gift('Ava', 10);   // glow 6, gold 10
s = await gift('Liam', 199); // glow 16, red 50
s = await gift('Ava', 199);  // glow 26, gold 60
s = await gift('Liam', 10);  // glow 32, red 60
check('glow charged to 32 (gifts), gold/red 60 each, no trowel/hoist yet (green has no builder)',
  s.glow === 32 && s.builders === 2 && s.giftsSeen === 4 && s.goldenPending === 0 &&
  s.teams.gold.points === 60 && s.teams.red.points === 60 && s.hoist === null,
  `glow=${s.glow} gold=${s.teams.gold.points} red=${s.teams.red.points}`);
s = await gift('Ava', 10); // 5th gift: golden trowel raised, glow 38, gold 70
check('5th gift: GOLDEN TROWEL pending, glow 38, gold 70',
  s.goldenPending === 1 && s.glow === 38 && s.teams.gold.points === 70,
  `golden=${s.goldenPending} glow=${s.glow}`);
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // +10 glow = 48
await emit([{ type: 'share', name: 'Ava' }, { type: 'follow', name: 'Liam' }]); // glow 58, gold 90, red 70
await comment('Heidi', 'laying bricks!'); // brick charge +3 = 61 (CHIME window)
s = await state();
check('likes/share/follow/brick charge glow to 61 (CHIME window), gold 90 red 70, no hoist (green empty)',
  s.glow === 61 && s.teams.gold.points === 90 && s.teams.red.points === 70 && s.hoist === null,
  `glow=${s.glow} gold=${s.teams.gold.points}`);
const stripDom = await page.evaluate(() => ({
  glow: document.getElementById('d-glow').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows CHIME ready/vote/trowel/rank',
  /CHIME 61/.test(stripDom.glow) && /GILD 0/.test(stripDom.vote) &&
  /TROWEL/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '060-feature.png') });
const buildBeforeChime = s.buildPoints;
await comment('Ava', 'CHIME'); // bell rings: +4 build, +15 gold, merit, glow spent
s = await state();
check('CHIME at 61: bell rings, glow spent, build +4, gold 105, Ava merit 1, Ava Gilder (31 XP)',
  s.chimes === 1 && s.glow === 0 && s.buildPoints >= buildBeforeChime + 4 && s.buildPoints <= buildBeforeChime + 5 &&
  s.teams.gold.points === 105 && s.builderInfo.Ava.merit === 1 &&
  s.crew.Ava.xp === 31 && s.crew.Ava.rank === 2,
  `chimes=${s.chimes} build=${buildBeforeChime}->${s.buildPoints} gold=${s.teams.gold.points}`);
await comment('Vic', 'TROWEL'); // claims golden trowel: front, green +20, merit, shield
s = await state();
check('TROWEL claims golden trowel: Vic front of base on green +20, merit 1, shield up, Vic 15 XP, HOIST opens for trailing green',
  s.trowelClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  s.builderNames[0] === 'Vic' && s.builderInfo.Vic.team === 'green' &&
  s.teams.green.points === 20 && s.builderInfo.Vic.merit === 1 && s.crew.Vic.xp === 15 &&
  s.hoist === 0 && s.hoistTeam === 'green',
  `claims=${s.trowelClaims} builders=${s.builderNames} hoist=${s.hoist}/${s.hoistTeam}`);

// ---- 5) MONSOON vs TARP x3 ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'GOLD' },
  { type: 'comment', name: 'Liam', text: 'RED' },
  { type: 'comment', name: 'Maya', text: 'GREEN' }]); // glow 9
await comment('Chaos1', 'MONSOON');
s = await state();
check('MONSOON spotted: hazard on, TARP open, spotter tally up',
  s.monsoonActive === true && s.monsoons === 1 && s.tarp === 0 &&
  s.topMonsoonCaller.name === 'Chaos1' && s.builders === 3,
  `monsoons=${s.monsoons} tarp=${s.tarp}`);
await page.screenshot({ path: path.join(OUT, '060-hazard.png') });
await comment('Chaos2', 'MONSOON'); // active / 20s cooldown
s = await state();
check('second MONSOON inside cooldown is a no-op', s.monsoons === 1, `monsoons=${s.monsoons}`);
await emit([{ type: 'comment', name: 'L1', text: 'TARP' },
  { type: 'comment', name: 'L2', text: 'TARP' },
  { type: 'comment', name: 'L2', text: 'TARP' }]); // duplicate
s = await state();
check('TARP x2 distinct (duplicate ignored): monsoon still blowing at 2/3',
  s.tarp === 2 && s.tarpWins === 0 && s.monsoonActive === true, `tarp=${s.tarp}`);
await comment('L3', 'TARP');
s = await state();
check('3rd TARP covers the mortar: +10 glow, tarp crew +5 XP each, builders intact',
  s.tarpWins === 1 && s.tarp === null && s.monsoonActive === false &&
  s.glow === 19 && s.crew.L1.xp === 5 && s.builders === 3,
  `wins=${s.tarpWins} glow=${s.glow}`);

// ---- 6) monsoon expiry penalty; HOIST x3 trailing-team comeback ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'GOLD' },
  { type: 'comment', name: 'Liam', text: 'RED' },
  { type: 'comment', name: 'Maya', text: 'GREEN' },
  { type: 'share', name: 'Heidi' }, { type: 'share', name: 'Omar' }]); // gold 20, red 20, glow 19
s = await gift('Ava', 10);  // glow 25, gold 30
s = await gift('Liam', 10); // glow 31, red 30
s = await gift('Maya', 10); // glow 37, green 10
await comment('Chaos1', 'MONSOON');
s = await state();
check('expiry setup: monsoon over gold 30/red 30/green 10, glow 37',
  s.monsoonActive === true && s.tarp === 0 && s.teams.gold.points === 30 &&
  s.teams.red.points === 30 && s.teams.green.points === 10 && s.glow === 37,
  `teams=${JSON.stringify(s.teams)} glow=${s.glow}`);
const buildBeforeExpiry = s.buildPoints;
await page.waitForTimeout(8400); // 8s window expires uncountered (AI +1-2 build meanwhile)
s = await state();
check('monsoon expiry: build -3 (net of AI bricks), leading gold soaked -10 (top builder Heidi 20->10, gold 20), red/green hold',
  s.monsoonWins === 1 && s.monsoonActive === false && s.tarp === null &&
  s.buildPoints <= buildBeforeExpiry - 1 && s.buildPoints >= buildBeforeExpiry - 3 &&
  s.teams.gold.points === 20 && s.builderInfo.Heidi.teamPoints === 10 && s.builderInfo.Ava.teamPoints === 10 &&
  s.teams.red.points === 30 && s.teams.green.points === 10,
  `wins=${s.monsoonWins} build=${buildBeforeExpiry}->${s.buildPoints} gold=${s.teams.gold.points}`);
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'GOLD' },
  { type: 'comment', name: 'Liam', text: 'RED' },
  { type: 'comment', name: 'Maya', text: 'GREEN' },
  { type: 'comment', name: 'Liam', text: 'สาธุ' }]); // red 5, glow 12
s = await gift('Ava', 199); // gold 50: green trails by 50
check('green trails gold by 50: HOIST comeback opens for green',
  s.hoist === 0 && s.hoistTeam === 'green' && s.teams.gold.points === 50 && s.teams.green.points === 0,
  `hoist=${s.hoist}/${s.hoistTeam} gold=${s.teams.gold.points}`);
await emit([{ type: 'comment', name: 'W1', text: 'HOIST' },
  { type: 'comment', name: 'W2', text: 'HOIST' }, { type: 'comment', name: 'W2', text: 'HOIST' }]); // duplicate
s = await state();
check('HOIST x2 distinct (duplicate ignored): still open at 2/3',
  s.hoist === 2 && s.hoistWins === 0, `hoist=${s.hoist}`);
const buildBeforeHoist = s.buildPoints;
await comment('W3', 'HOIST');
s = await state();
check('3rd HOIST lifts green top builder Maya +25 team pts, chedi +3 build, hoist crew +10 XP, comeback spent',
  s.hoistWins === 1 && s.hoist === null && s.hoistUsed === true &&
  s.teams.green.points === 25 && s.builderInfo.Maya.teamPoints === 25 &&
  s.buildPoints >= buildBeforeHoist + 3 && s.buildPoints <= buildBeforeHoist + 4 && s.crew.W1.xp === 10 && s.crew.W1.rank === 1,
  `wins=${s.hoistWins} green=${s.teams.green.points} build=${buildBeforeHoist}->${s.buildPoints}`);
await page.screenshot({ path: path.join(OUT, '060-hoist.png') });

// ---- 7) glow hitting 100 unspent: scaffold SWAY ----
await reset();
await emit(['C1', 'C2', 'C3', 'C4', 'C5'].map(n => ({ type: 'comment', name: n, text: 'building!' }))); // glow 15
await emit(['P1', 'P2', 'P3', 'P4', 'P5'].map(n => ({ type: 'comment', name: n, text: 'CHIME' }))); // glow 45
s = await gift('Ava', 10);   // glow 51
s = await gift('Liam', 199); // glow 61
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // glow 71
await emit([{ type: 'share', name: 'Heidi' }, { type: 'follow', name: 'Omar' }]); // glow 81
await emit(['D1', 'D2', 'D3', 'D4', 'D5'].map(n => ({ type: 'comment', name: n, text: 'building!' }))); // glow 96
s = await state();
check('glow at 96 (CHIME-window edge), no sway yet', s.glow === 96 && s.sways === 0,
  `glow=${s.glow} build=${s.buildPoints}`);
await emit([{ type: 'like', name: 'Grace', count: 75 }]); // glow +3 = 99
s = await state();
check('glow at 99, banked for the penalty', s.glow === 99 && s.sways === 0, `glow=${s.glow}`);
const buildBeforeSway = s.buildPoints;
await comment('D6', 'building!'); // brick +1 build, charge +3 = 102 unspent -> sway -4
s = await state();
check('glow hitting 100 unspent: SCAFFOLD SWAY, build net -3 (+1 brick -4 sway), glow spent',
  s.sways === 1 && s.glow === 0 && s.buildPoints === buildBeforeSway - 3,
  `sways=${s.sways} build=${buildBeforeSway}->${s.buildPoints}`);

// ---- 8) monsoon expiry penalty absorbed by golden-trowel shield ----
await reset();
for (let i = 0; i < 5; i++) s = await gift('Ava', 10); // glow 30, gold 50, trowel pending
await comment('Vic', 'TROWEL'); // front + red 20 + shield
await comment('Maya', 'GREEN'); // 3rd real builder so MONSOON can be spotted, glow 33
s = await state();
check('shield setup: trowel claimed, shield up, Vic at front, 3 real builders, gold 50',
  s.shield === true && s.trowelClaims === 1 && s.builderNames[0] === 'Vic' && s.builders === 3 &&
  s.teams.gold.points === 50 && s.builderInfo.Ava.teamPoints === 50,
  `builders=${s.builderNames} gold=${s.teams.gold.points}`);
await comment('Chaos1', 'MONSOON');
s = await state();
check('monsoon incoming for shield test', s.monsoonActive === true && s.tarp === 0, `monsoons=${s.monsoons}`);
const buildBeforeShield = s.buildPoints;
await page.waitForTimeout(8400); // 8s window expires uncountered (AI bricks only add)
s = await state();
check('monsoon expiry: trowel shield absorbs the penalty (gold/Ava hold, build only grows, Vic keeps front, shield spent)',
  s.monsoonWins === 1 && s.monsoonActive === false && s.tarp === null &&
  s.shield === false && s.shieldedPenalties === 1 &&
  s.teams.gold.points === 50 && s.builderInfo.Ava.teamPoints === 50 &&
  s.buildPoints >= buildBeforeShield && s.builderNames[0] === 'Vic',
  `wins=${s.monsoonWins} build=${buildBeforeShield}->${s.buildPoints} shielded=${s.shieldedPenalties}`);

// ---- 9) Site Crew XP persists in localStorage across reload; reset clears it ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ava 25 XP Gilder on top), glow fresh',
  s.topCrew && s.topCrew.name === 'Ava' && s.topCrew.xp === 25 && s.topCrew.rank === 'Gilder' && s.glow === 0,
  `topCrew=${JSON.stringify(s.topCrew)} glow=${s.glow}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('060-pagoda-builders-crew'));
check('reset clears crew + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 10) celebrating guard: depth words/gifts no-op, fresh chedi after ----
s = await gift('Zoe', 999);  // glow 14, gold 150, build 28
s = await gift('Kai', 999);  // glow 28, red 150, build 56
s = await gift('Noah', 999); // glow 42, green 150, build capped 80 -> celebration
check('chedi reaches 100%: celebration, chedisCompleted 1, glow 42, giftsSeen 3',
  s.celebrating === true && s.chedisCompleted === 1 && s.glow === 42 && s.giftsSeen === 3 && s.percent === 100,
  `celebrating=${s.celebrating} glow=${s.glow} build=${s.buildPoints}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'CHIME' }, { type: 'comment', name: 'Dan', text: 'GILD' },
  { type: 'comment', name: 'Eve', text: 'TARP' }, { type: 'comment', name: 'Finn', text: 'TROWEL' }]);
s = await gift('Leo', 10); // gift during celebration: team pts only, no depth effects
await page.screenshot({ path: path.join(OUT, '060-results.png') });
check('celebrating guard: depth words + gift are no-ops (glow/votes/trowel frozen, no Leo XP)',
  s.celebrating === true && s.chimes === 0 && s.gildVotes === 0 && s.mode === null &&
  s.goldenPending === 0 && s.trowelClaims === 0 && s.glow === 42 && s.giftsSeen === 3 && !s.crew.Leo,
  `celebrating=${s.celebrating} glow=${s.glow} giftsSeen=${s.giftsSeen}`);
for (let i = 0; i < 60 && s.celebrating; i++) { await page.waitForTimeout(250); s = await state(); }
check('fresh chedi auto-starts: build/glow/mode/shield/trowel reset, builders reset, crew XP persists (Zoe 20)',
  s.celebrating === false && s.chedisCompleted === 1 && s.buildPoints === 0 && s.glow === 0 &&
  s.mode === null && s.shield === false && s.goldenPending === 0 &&
  s.builders === 0 && s.crew.Zoe.xp === 20,
  `chedis=${s.chedisCompleted} glow=${s.glow} builders=${s.builders}`);

// ---- 11) flood ----
await reset();
const flood = [];
const texts = ['building!', 'GILD', 'MORTAR', 'CHIME', 'MONSOON', 'TARP', 'HOIST', 'TROWEL', 'GOLD', 'สาธุ'];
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
check('flood survived, caps hold, depth state sane (glow 75, vote 2-2, monsoon tarp 1/3, hoist open gold, 9 builders)',
  s.totalGifts === 3 && s.glow === 75 && s.chimes === 0 && s.sways === 0 &&
  s.goldenPending === 0 && Object.keys(s.crew).length === 12 &&
  s.mode === null && s.gildVotes === 2 && s.mortarVotes === 2 &&
  s.monsoons === 1 && s.monsoonActive === true && s.tarp === 1 &&
  s.hoist === 0 && s.hoistTeam === 'gold' &&
  s.celebrating === false && s.builders === 9 &&
  s.topBuilders[0] && s.topBuilders[0].name === 'Fan5',
  `gifts=${s.totalGifts} glow=${s.glow} crew=${Object.keys(s.crew).length} builders=${s.builderNames} teams=${JSON.stringify(s.teams)}`);
await page.screenshot({ path: path.join(OUT, '060-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '060-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-060: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
