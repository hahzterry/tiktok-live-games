// Depth proof for 045-chest-cove: node tests/depth-045.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (TIDE meter DIG 60-99 +40 coins/hint / 100 FLOOD TIDE
// sweeps a non-token chest + wipes votes, HUNT/LOOT first-to-3 mode vote,
// periodic CRAB RAID vs SHOO x3, MAP x3 comeback after a flood, PEARL claim
// every 5 gifts, Cove Crew XP ranks persisted in localStorage), normal
// OPEN-vote flow unchanged, 0 pageerrors, screenshots
// tests/screenshots/depth/045-*.png. Baseline scene height was 1546px.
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
const URL1 = `http://127.0.0.1:${port}/games/045-chest-cove/?sim=1`;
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
  await page.waitForTimeout(300); // queue gap 200ms + run
  return state();
}
const reset = async () => { await page.evaluate(() => window.__tiklive.reset()); await page.waitForTimeout(250); };

// ---- 1) idle defaults + one compact strip, scene not shrunk (was 1546px) ----
let s = await state();
check('idle defaults: tide 0, no votes/mode, no raid/map/pearl/crew, periodic crab raid armed',
  s.tide === 0 && s.digs === 0 && s.huntVotes === 0 && s.lootVotes === 0 && s.mode === null &&
  s.pearlsPending === 0 && s.map === null && s.topCrew === null && s.phase === 'playing' &&
  s.crabRaids === 0 && s.crabInMs > 0 && s.crabInMs <= 50000 && s.coinsEarned === 0,
  `tide=${s.tide} mode=${s.mode} crabInMs=${s.crabInMs}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#cc-header'), scene: r('#cc-scene'),
    cta: document.getElementById('cc-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above scene, scene >=1546px (not shrunk)',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1546,
  JSON.stringify(rects));
check('CTA teaches DIG/SHOO', /DIG/.test(rects.cta) && /SHOO/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '045-idle.png') });

// ---- 2) normal flow unchanged; depth words with nothing active are no-ops ----
await reset();
await comment('Ava', 'hello cove!');
s = await state();
check('normal comment: +1 XP, +3 tide, no chest from chat',
  s.crew.Ava.xp === 1 && s.tide === 3 && s.chests === 0,
  `xp=${s.crew.Ava && s.crew.Ava.xp} tide=${s.tide} chests=${s.chests}`);
await emit([
  { type: 'comment', name: 'Ben', text: 'DIG' },    // tide under 60
  { type: 'comment', name: 'Cleo', text: 'SHOO' },  // no crab raid
  { type: 'comment', name: 'Dan', text: 'MAP' },    // no comeback open
  { type: 'comment', name: 'Eve', text: 'PEARL' },  // no pearl pending
  { type: 'comment', name: 'Finn', text: 'CRABS' }, // fewer than 4 chests
]);
s = await state();
check('DIG/SHOO/MAP/PEARL/CRABS with nothing active: no-op, no XP, tide untouched',
  s.digs === 0 && s.shooWins === 0 && s.mapSaves === 0 && s.pearlsClaimed === 0 && s.crabRaids === 0 &&
  s.tide === 3 && s.coinsEarned === 0 &&
  !s.crew.Ben && !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve && !s.crew.Finn,
  `tide=${s.tide} coins=${s.coinsEarned}`);
await comment('Gina', 'dig please'); // exact-word only: normal comment
s = await state();
check('"dig please" is not a command: tide 6, Gina +1 XP',
  s.tide === 6 && s.crew.Gina.xp === 1 && s.digs === 0, `tide=${s.tide}`);
s = await gift('Zoe', 10); // small: +1 chest, +8 tide, +5 XP
check('small gift unchanged: Zoe chest on beach (+ambient), tide 14, Zoe +5 XP',
  s.chests >= 1 && s.chestVotes.some(c => c.owner === 'Zoe') && s.tide === 14 && s.crew.Zoe.xp === 5,
  `chests=${s.chests} tide=${s.tide}`);
await comment('Liam', 'OPEN Zoe');
s = await state();
check('OPEN vote unchanged: Zoe chest 1 vote, tide 17 (comment charge)',
  s.chestVotes.some(c => c.owner === 'Zoe' && c.votes === 1) && s.tide === 17,
  `votes=${JSON.stringify(s.chestVotes)} tide=${s.tide}`);

// ---- 3) HUNT/LOOT vote: switchable, first to 3; LOOT + HUNT effects ----
await reset();
s = await gift('Zoe', 10); // anchor chest so the token never re-hides mid-vote; tide 8
await emit([
  { type: 'comment', name: 'Ava', text: 'HUNT' },
  { type: 'comment', name: 'Ben', text: 'loot' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'HUNT' },
]);
s = await state();
check('HUNT leading 2-1 but under 3: no mode yet, voters +2 XP',
  s.mode === null && s.huntVotes === 2 && s.lootVotes === 1 && s.crew.Ava.xp === 2,
  `mode=${s.mode} votes=${s.huntVotes}-${s.lootVotes}`);
await comment('Cleo', 'LOOT'); // switch sides
s = await state();
check('switching flips it 1-2: still no mode, no double XP',
  s.mode === null && s.huntVotes === 1 && s.lootVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.huntVotes}-${s.lootVotes}`);
await comment('Cleo', 'LOOT'); // duplicate vote
s = await state();
check('duplicate vote is a no-op', s.lootVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.huntVotes}-${s.lootVotes}`);
await comment('Dave', 'LOOT'); // third loot vote
s = await state();
check('first to 3: LOOT mode on for ~45s, votes reset',
  s.mode === 'loot' && s.huntVotes === 0 && s.lootVotes === 0 && s.modeRemainingMs > 40000,
  `mode=${s.mode} remaining=${s.modeRemainingMs}`);
await emit([{ type: 'like', name: 'Maya', count: 15 }]); // LOOT: like-chest at 15, not 25
s = await state();
check('LOOT: 15 likes raise tide +1 (9 with the anchor gift)', s.tide === 9, `tide=${s.tide}`);
for (let i = 0; i < 40 && !s.chestVotes.some(c => c.owner === 'Maya'); i++) { await page.waitForTimeout(150); s = await state(); }
check('LOOT: 15 likes spawned a like-chest (25 normally)', s.chestVotes.some(c => c.owner === 'Maya'),
  `chests=${JSON.stringify(s.chestVotes)}`);
for (let i = 0; i < 40 && s.coinsEarned < 10; i++) { await page.waitForTimeout(150); s = await state(); }
check('LOOT: empty open still pays +10 coins',
  s.openedThisRound >= 1 && s.coinsEarned >= 10 && s.emptyStreak >= 1,
  `opened=${s.openedThisRound} coins=${s.coinsEarned}`);
await emit([
  { type: 'comment', name: 'Eve', text: 'HUNT' },
  { type: 'comment', name: 'Frank', text: 'HUNT' },
  { type: 'comment', name: 'Gina', text: 'HUNT' },
]);
s = await state();
check('fresh vote first to 3: HUNT mode replaces LOOT',
  s.mode === 'hunt' && s.modeRemainingMs > 40000, `mode=${s.mode}`);
s = await gift('Zoe', 10);
await comment('Liam', 'OPEN Zoe');
s = await state();
check('HUNT: OPEN vote counts double (Zoe chest 2 votes)',
  s.chestVotes.some(c => c.owner === 'Zoe' && c.votes === 2),
  `votes=${JSON.stringify(s.chestVotes)}`);

// ---- 4) tide to 60, DIG +40/hint; PEARL at 5th gift ----
await reset();
const chargers = [];
for (let i = 0; i < 12; i++) chargers.push({ type: 'comment', name: 'Charger' + i, text: 'raise the tide' });
await emit([{ type: 'gift', name: 'Ana', coins: 10 }, ...chargers, { type: 'gift', name: 'Bea', coins: 10 }]);
await page.waitForTimeout(700); // gift queue drains; tide 8 + 36 + 8 = 52
s = await gift('Cyd', 10); // 3rd viewer chest hides the token, fresh on the beach; tide 60
s = await state();
check('tide charged to exactly 60 (3 small gifts + 12 comments), token chest on beach',
  s.tide === 60 && s.tokenSpawned === true && s.floods === 0,
  `tide=${s.tide} chests=${s.chests} votes=${JSON.stringify(s.chestVotes)} phase=${s.phase}`);
const stripDom = await page.evaluate(() => ({
  tide: document.getElementById('d-tide').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows DIG READY/vote/pearl progress/rank',
  /DIG 60!/.test(stripDom.tide) && /HUNT 0/.test(stripDom.vote) &&
  /pearl 3\/5/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await comment('Uma', 'DIG');
s = await state();
check('DIG at 60: +40 coins, tide spent, hint names Cyd (token owner), Uma Digger (10 XP)',
  s.digs === 1 && s.tide === 0 && s.coinsEarned === 40 && s.lastHint === 'Cyd' &&
  s.crew.Uma.xp === 10 && s.crew.Uma.rank === 1,
  `digs=${s.digs} coins=${s.coinsEarned} hint=${s.lastHint}`);
await page.screenshot({ path: path.join(OUT, '045-feature.png') });
s = await gift('Dee', 10);
s = await gift('Eli', 10); // 5th gift washes up the pearl
check('5th gift: PEARL pending', s.pearlsPending === 1 && s.totalGifts === 5,
  `pearls=${s.pearlsPending} gifts=${s.totalGifts} phase=${s.phase}`);
await comment('Vic', 'PEARL');
s = await state();
check('PEARL claims: +60 coins (100), golden chest spawned or banked past celebration, Vic Digger',
  s.pearlsClaimed === 1 && s.pearlsPending === 0 && s.coinsEarned === 100 &&
  (s.bankedGolden === 1 || s.chestVotes.some(c => c.gold)) &&
  s.crew.Vic.xp === 15 && s.crew.Vic.rank === 1,
  `claimed=${s.pearlsClaimed} coins=${s.coinsEarned} banked=${s.bankedGolden} phase=${s.phase}`);
await comment('Vic', 'PEARL'); // nothing left
await page.waitForTimeout(200);
s = await state();
check('second PEARL is a no-op', s.pearlsClaimed === 1 && s.crew.Vic.xp === 15, `claimed=${s.pearlsClaimed}`);

// ---- 5) tide hitting 100: FLOOD TIDE sweep + vote wipe, MAP x3 comeback ----
await page.waitForTimeout(800); // gift queue fully drains so no chest lands after reset
await reset();
// Ana/Bea/Cyd(token)/Dee/Eli chests; voted decoys Dee+Eli open before the token chest
await emit([
  { type: 'gift', name: 'Ana', coins: 10 },
  { type: 'gift', name: 'Bea', coins: 10 },
  { type: 'gift', name: 'Cyd', coins: 10 },
  { type: 'gift', name: 'Dee', coins: 10 },
  { type: 'gift', name: 'Eli', coins: 10 },
]);
await page.waitForTimeout(1100); // gift queue drains; tide 40
const chargers2 = [];
for (let i = 0; i < 16; i++) chargers2.push({ type: 'comment', name: 'Flooder' + i, text: 'more tide' });
await emit([...chargers2,
  { type: 'comment', name: 'Liam', text: 'OPEN Dee' }, // tide 91, Dee 1 vote
  { type: 'comment', name: 'Noah', text: 'OPEN Eli' }, // tide 94, Eli 1 vote
  { type: 'like', name: 'Edge4', count: 50 }, // +5 tide = 99
]);
s = await state();
check('tide at 99 (sweet-window edge), no flood yet',
  s.tide === 99 && s.floods === 0,
  `tide=${s.tide} votes=${JSON.stringify(s.chestVotes)}`);
const chestsBefore = s.chests;
await emit([{ type: 'gift', name: 'Fay', coins: 10 }]); // 107 unspent -> FLOOD TIDE
await page.waitForTimeout(400); // Fay chest spawns after the flood
s = await state();
check('tide hitting 100 unspent: FLOOD, tide 0, a non-token chest swept, votes wiped, MAP comeback opens',
  s.floods === 1 && s.tide === 0 && s.chests >= chestsBefore && (!s.chestVotes.some(c => c.owner === 'Ana') || !s.chestVotes.some(c => c.owner === 'Bea')) &&
  s.chestVotes.every(c => c.votes === 0) && s.map === 0,
  `floods=${s.floods} chests=${chestsBefore}->${s.chests} map=${s.map}`);
await emit([
  { type: 'comment', name: 'W1', text: 'MAP' },
  { type: 'comment', name: 'W2', text: 'MAP' },
  { type: 'comment', name: 'W2', text: 'MAP' }, // duplicate viewer
]);
await page.waitForTimeout(200);
s = await state();
check('MAP x2 distinct (duplicate ignored): still open at 2/3',
  s.map === 2 && s.mapSaves === 0, `map=${s.map}`);
await comment('W3', 'MAP');
s = await state();
check('3rd MAP reads the map: +30 coins, hint names Cyd (or token just found), crew +10 XP, comeback spent',
  s.mapSaves === 1 && s.map === null && s.mapUsed === true && s.coinsEarned === 30 &&
  (s.lastHint === 'Cyd' || s.lastHint === 'Ana' || s.tokenFound === true) && s.crew.W1.xp === 10 && s.crew.W1.rank === 1,
  `saves=${s.mapSaves} coins=${s.coinsEarned} hint=${s.lastHint}`);
await page.screenshot({ path: path.join(OUT, '045-comeback.png') });

// ---- 6) CRAB RAID vs SHOO x3 (retry spawn if a slow run lets the round end first) ----
for (let attempt = 0; attempt < 3; attempt++) {
  await reset();
  await emit([
    { type: 'gift', name: 'Zoe', coins: 199 }, // medium: 3 chests, token in the 3rd
    { type: 'gift', name: 'Ethan', coins: 10 },
    { type: 'gift', name: 'Fay', coins: 10 },
    { type: 'gift', name: 'Gus', coins: 10 },
  ]);
  await page.waitForTimeout(900); // gift queue drains; 6 chests
  await emit([
    { type: 'comment', name: 'Decoy1', text: 'OPEN Ethan' }, // voted decoys open before the token chest
    { type: 'comment', name: 'Decoy2', text: 'OPEN Fay' },
    { type: 'comment', name: 'Decoy3', text: 'OPEN Gus' },
    { type: 'comment', name: 'Chaos1', text: 'CRABS' },
  ]);
  s = await state();
  if (s.crabActive) break;
}
check('CRABS summons a raid at 4 chests: hazard on, SHOO open, caller tally up',
  s.crabActive === true && s.crabRaids === 1 && s.shoo === 0 && s.topCrabCaller.name === 'Chaos1',
  `raids=${s.crabRaids} shoo=${s.shoo} chests=${s.chests}`);
await page.screenshot({ path: path.join(OUT, '045-hazard.png') });
await comment('Chaos2', 'CRABS'); // active / 20s cooldown
s = await state();
check('second CRABS inside cooldown is a no-op', s.crabRaids === 1, `raids=${s.crabRaids}`);
await comment('L1', 'SHOO');
await comment('L2', 'SHOO');
await comment('L2', 'SHOO'); // duplicate viewer
s = await state();
check('SHOO x2 distinct (duplicate ignored): raid still on at 2/3',
  s.shoo === 2 && s.shooWins === 0 && s.crabActive === true,
  `shoo=${s.shoo} active=${s.crabActive}`);
await comment('L3', 'SHOO');
s = await state();
check('3rd SHOO waves crabs off: +25 coins, shoo crew +5 XP',
  s.shooWins === 1 && s.shoo === 0 && s.crabActive === false && s.coinsEarned === 25 && s.crew.L1.xp === 5,
  `wins=${s.shooWins} coins=${s.coinsEarned}`);

// ---- 7) Cove Crew XP persists in localStorage across reload; reset clears it ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Zoe 8 XP on top), tide fresh',
  s.topCrew && s.topCrew.name === 'Zoe' && s.topCrew.xp === 8 && s.tide === 0,
  `topCrew=${JSON.stringify(s.topCrew)} tide=${s.tide}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('045-chest-cove-cove-crew'));
check('reset clears crew + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 8) flood ----
const flood = [];
const texts = ['DIG', 'HUNT', 'LOOT', 'CRABS', 'SHOO', 'MAP', 'PEARL', 'dig please', 'hello cove', 'OPEN Zoe'];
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
s = await state();
check('flood survived, caps hold, depth state sane (tide 94, no flood, vote 2-2, no raid at low beach)',
  s.totalGifts === 3 && s.tide === 94 && s.floods === 0 && s.pearlsPending === 0 &&
  Object.keys(s.crew).length === 12 && s.huntVotes === 2 && s.lootVotes === 2 &&
  s.mode === null && s.crabRaids === 0 && (s.phase === 'playing' || s.phase === 'celebration'),
  `gifts=${s.totalGifts} tide=${s.tide} crew=${Object.keys(s.crew).length} chests=${s.chests} phase=${s.phase}`);
await page.screenshot({ path: path.join(OUT, '045-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '045-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-045: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
