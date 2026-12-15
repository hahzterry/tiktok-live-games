// Depth proof for 034-ludo-war: node tests/depth-034.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (WARHORN meter 60+ pays +3 bonus steps / 100 fumbles and
// bumps the current team's furthest pin, SWORDS/SHIELDS vote tug, DRAGON
// raid vs BANNER x3, RALLY x3 comeback for the bumped team, ROYAL SEAL
// every 5 gifts, Knight XP ranks persisted in localStorage), normal
// comments unchanged, 0 pageerrors, screenshots tests/screenshots/depth/034-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/034-ludo-war/?sim=1`;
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
  await page.waitForTimeout(480); // queue gap 200ms + run
  return state();
}
const reset = async () => { await page.evaluate(() => window.__tiklive.reset()); await page.waitForTimeout(250); };

// ---- 1) idle defaults + one compact strip, scene not shrunk (was 1132px) ----
let s = await state();
check('idle defaults: horn 0, no votes/mode, no dragon/rally/seal/knight, 0 teams',
  s.horn === 0 && s.warhorns === 0 && s.swordsVotes === 0 && s.shieldsVotes === 0 && s.mode === null &&
  s.sealsPending === 0 && s.rally === null && s.topKnight === null && s.teams === 0 && s.dragonRaids === 0,
  `horn=${s.horn} mode=${s.mode} teams=${s.teams}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#lw-header'), hero: r('.p2-hero'), scene: r('#lw-canvas-wrap'),
    cta: document.getElementById('lw-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above hero/scene, scene >=1132px (not shrunk)',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.hero.top >= rects.strip.bottom - 2 && rects.scene.top >= rects.hero.bottom - 2 &&
  rects.scene.height >= 1132,
  JSON.stringify(rects));
check('rotating prompt teaches depth words', /WARHORN|BANNER|SWORDS|SHIELDS|RALLY|SEAL/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '034-idle.png') });

// ---- 2) normal comment unchanged; depth words with nothing active are no-ops ----
await comment('Ava', 'hello knights!');
await page.waitForTimeout(400);
s = await state();
check('normal comment: auto-joined a team, +1 XP, +3 horn, no mode change',
  s.teams === 1 && s.knights.Ava.xp === 1 && s.horn === 3 && s.mode === null,
  `teams=${s.teams} xp=${s.knights.Ava && s.knights.Ava.xp} horn=${s.horn}`);
await comment('Ben', 'WARHORN');  // horn under 60
await comment('Cleo', 'BANNER');  // no dragon
await comment('Dan', 'RALLY');    // nobody bumped
await comment('Eve', 'SEAL');     // no seal pending
await page.waitForTimeout(400);
s = await state();
check('WARHORN/BANNER/RALLY/SEAL with nothing active: no-op, no XP, horn untouched',
  s.warhorns === 0 && s.bannerWins === 0 && s.rallySaves === 0 && s.sealsClaimed === 0 &&
  s.horn === 3 && !s.knights.Ben && !s.knights.Cleo && !s.knights.Dan && !s.knights.Eve,
  `warhorns=${s.warhorns} horn=${s.horn}`);
await comment('Finn', 'warhorn please'); // exact-word only: normal comment
await page.waitForTimeout(400);
s = await state();
check('"warhorn please" is not a command: normal comment, horn 6',
  s.horn === 6 && s.knights.Finn.xp === 1, `horn=${s.horn}`);

// ---- 3) SWORDS/SHIELDS vote (switchable, tie = neutral) + both mode effects ----
await reset();
await comment('Ava', 'SWORDS');
await comment('Ben', 'shields'); // case-insensitive
await page.waitForTimeout(300);
s = await state();
check('SWORDS/SHIELDS tied 1-1: mode neutral, voters +2 XP',
  s.mode === null && s.swordsVotes === 1 && s.shieldsVotes === 1 && s.knights.Ava.xp === 2,
  `mode=${s.mode} votes=${s.swordsVotes}-${s.shieldsVotes}`);
await comment('Cleo', 'SWORDS');
await page.waitForTimeout(300);
s = await state();
check('SWORDS leading 2-1: mode=swords', s.mode === 'swords' && s.swordsVotes === 2, `mode=${s.mode}`);
await comment('Cleo', 'SHIELDS'); // switch sides
await page.waitForTimeout(300);
s = await state();
check('switching flips it 1-2: mode=shields, no double XP',
  s.mode === 'shields' && s.swordsVotes === 1 && s.shieldsVotes === 2 && s.knights.Cleo.xp === 2,
  `mode=${s.mode} votes=${s.swordsVotes}-${s.shieldsVotes}`);
await comment('Cleo', 'SHIELDS'); // duplicate vote
await page.waitForTimeout(300);
s = await state();
check('duplicate vote is a no-op', s.shieldsVotes === 2 && s.knights.Cleo.xp === 2,
  `votes=${s.swordsVotes}-${s.shieldsVotes}`);
s = await gift('Dave', 999); // large: SHIELDS shields a base pin for 2 rounds
check('SHIELDS mode: large gift shields base pin 8 turns, Dave 20 XP Knight, horn 18',
  s.mode === 'shields' && s.shieldTurnsLeft === 8 && s.knights.Dave.xp === 20 &&
  s.knights.Dave.rank === 1 && s.horn === 18,
  `shieldTurns=${s.shieldTurnsLeft} dave=${JSON.stringify(s.knights.Dave)} horn=${s.horn}`);
await comment('Cleo', 'SWORDS'); // back to swords for the gift test
await page.waitForTimeout(300);
s = await gift('Dave', 10); // small: SWORDS pays +2 bonus steps
check('SWORDS mode: small gift +2 bonus steps for RED, Dave promoted Banneret (25 XP)',
  s.mode === 'swords' && s.bonusSteps.RED === 2 && s.knights.Dave.xp === 25 && s.knights.Dave.rank === 2,
  `mode=${s.mode} bonusRED=${s.bonusSteps.RED} dave=${JSON.stringify(s.knights.Dave)}`);

// ---- 4) horn meter: charge to 62, WARHORN pays +3; 100 fumbles; RALLY x3; SEAL at 5th gift ----
await reset();
await comment('Zoe', 'BLUE');
await page.waitForTimeout(400); // join queue run
s = await gift('Zoe', 199); // medium: +12 horn, Zoe 1+8 XP, BLUE pending extra roll
check('BLUE join + medium gift: horn 15, Zoe 9 XP',
  s.horn === 15 && s.knights.Zoe.xp === 9, `horn=${s.horn} zoe=${JSON.stringify(s.knights.Zoe)}`);
await emit([1, 2, 3].map(i => ({ type: 'gift', name: 'Railer' + i, coins: 10 }))); // +8 horn each
await page.waitForTimeout(700);
await emit([{ type: 'share', name: 'Omar' },
  ...[1, 2, 3, 4, 5, 6].map(i => ({ type: 'comment', name: 'P' + i, text: 'charge' }))]); // share +5, comments +3 each
await page.waitForTimeout(400);
s = await state();
check('horn charged to 62 (join 3 + medium 12 + smalls 24 + share 5 + comments 18), 4 gifts',
  s.horn === 62 && s.totalGifts === 4 && s.diceCharge === 5,
  `horn=${s.horn} gifts=${s.totalGifts} dice=${s.diceCharge}`);
const stripDom = await page.evaluate(() => ({
  horn: document.getElementById('d-horn').textContent,
  vote: document.getElementById('d-vote-hud').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows WARHORN READY/vote/seal progress/rank',
  /WARHORN 62!/.test(stripDom.horn) && /SWORDS 0/.test(stripDom.vote) &&
  /seal 4\/5/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '034-feature.png') });
await comment('Uma', 'WARHORN');
await page.waitForTimeout(400);
s = await state();
check('WARHORN at 62: caller team GREEN 1 -> 4 bonus steps, horn spent, Uma Knight (10 XP)',
  s.warhorns === 1 && s.horn === 0 && s.bonusSteps.GREEN === 4 &&
  s.knights.Uma.xp === 10 && s.knights.Uma.rank === 1,
  `warhorns=${s.warhorns} bonus=${JSON.stringify(s.bonusSteps)} uma=${JSON.stringify(s.knights.Uma)}`);
// overcharge: large x3 + small = 62 horn (5th gift drops a seal), large x2 = 98 (10th gift, 2nd seal)
await emit([{ type: 'gift', name: 'Ethan', coins: 999 },
  { type: 'gift', name: 'EthanB', coins: 999 },
  { type: 'gift', name: 'EthanC', coins: 999 },
  { type: 'gift', name: 'EthanD', coins: 10 }]);
await page.waitForTimeout(900);
s = await state();
check('large gifts: horn 62 again, ROYAL SEAL dropped at 5th gift, Ethan 20 XP',
  s.horn === 62 && s.sealsPending === 1 && s.knights.Ethan.xp === 20 && s.totalGifts === 8,
  `horn=${s.horn} seals=${s.sealsPending} gifts=${s.totalGifts}`);
await emit([{ type: 'gift', name: 'EthanE', coins: 999 },
  { type: 'gift', name: 'EthanF', coins: 999 }]);
await page.waitForTimeout(700);
s = await state();
check('horn 98, second seal at 10th gift, bonus steps banked before the fumble',
  s.horn === 98 && s.sealsPending === 2 && Object.values(s.bonusSteps).reduce((a, b) => a + b, 0) >= 5,
  `horn=${s.horn} seals=${s.sealsPending} bonus=${JSON.stringify(s.bonusSteps)}`);
await comment('Q1', 'charge'); // +3 -> 101: fumble
await page.waitForTimeout(400);
s = await state();
check('horn hitting 100 unblown: FUMBLE, horn 0, bonus+dice wiped, RALLY open for current team, seals waiting',
  s.fumbles === 1 && s.horn === 0 && s.diceCharge === 0 &&
  Object.values(s.bonusSteps).every(v => v === 0) &&
  s.rally === 0 && s.rallyTeam !== null && s.sealsPending === 2,
  `fumbles=${s.fumbles} rally=${s.rally}/${s.rallyTeam} bonus=${JSON.stringify(s.bonusSteps)}`);
await comment('W1', 'RALLY');
await comment('W2', 'RALLY');
await comment('W2', 'RALLY'); // duplicate viewer
await page.waitForTimeout(300);
s = await state();
check('RALLY x2 distinct (duplicate ignored): still open at 2/3',
  s.rally === 2 && s.rallySaves === 0, `rally=${s.rally}`);
await comment('W3', 'RALLY');
await page.waitForTimeout(400);
s = await state();
check('3rd RALLY saves bumped team: +1 bonus step (only banked step), shield up, crew +10 XP Knight',
  s.rallySaves === 1 && s.rally === null &&
  Object.values(s.bonusSteps).reduce((a, b) => a + b, 0) === 1 &&
  s.shieldTurnsLeft >= 4 && s.knights.W1.xp === 10 && s.knights.W1.rank === 1,
  `saves=${s.rallySaves} bonus=${JSON.stringify(s.bonusSteps)} shield=${s.shieldTurnsLeft}`);
await comment('Uma', 'SEAL');
await page.waitForTimeout(400);
s = await state();
check('SEAL claims royal seal: caller team +2 bonus steps (total 1 rally + 2 seal), Uma Banneret (25 XP)',
  s.sealsClaimed === 1 && s.sealsPending === 1 &&
  Object.values(s.bonusSteps).reduce((a, b) => a + b, 0) === 3 &&
  s.knights.Uma.xp === 25 && s.knights.Uma.rank === 2,
  `claimed=${s.sealsClaimed} bonus=${JSON.stringify(s.bonusSteps)} uma=${JSON.stringify(s.knights.Uma)}`);
await comment('Vic', 'SEAL');
await page.waitForTimeout(300);
await comment('Wes', 'SEAL'); // nothing left
await page.waitForTimeout(300);
s = await state();
check('second SEAL claims last seal, third is a no-op',
  s.sealsClaimed === 2 && s.sealsPending === 0 && !s.knights.Wes,
  `claimed=${s.sealsClaimed} pending=${s.sealsPending}`);

// ---- 5) DRAGON raid vs BANNER x3 ----
await reset();
await comment('Chaos1', 'DRAGON');
await page.waitForTimeout(400);
s = await state();
check('DRAGON raid: active, BANNER open at 0/3, chaos tally up, caller earns no XP',
  s.dragonActive === true && s.dragonRaids === 1 && s.banner === 0 &&
  s.topDragonCaller.name === 'Chaos1' && !s.knights.Chaos1,
  `raids=${s.dragonRaids} banner=${s.banner}`);
await page.screenshot({ path: path.join(OUT, '034-dragon.png') });
await comment('Chaos2', 'DRAGON'); // active / 20s cooldown
await page.waitForTimeout(300);
s = await state();
check('second DRAGON inside cooldown is a no-op', s.dragonRaids === 1, `raids=${s.dragonRaids}`);
await comment('L1', 'BANNER');
await comment('L2', 'BANNER');
await comment('L2', 'BANNER'); // duplicate viewer
await page.waitForTimeout(300);
s = await state();
check('BANNER x2 distinct (duplicate ignored): raid still on at 2/3',
  s.banner === 2 && s.bannerWins === 0 && s.dragonActive === true,
  `banner=${s.banner} active=${s.dragonActive}`);
await comment('L3', 'BANNER');
await page.waitForTimeout(400);
s = await state();
check('3rd BANNER scares the dragon off, banner crew +5 XP',
  s.bannerWins === 1 && s.banner === 0 && s.dragonActive === false && s.knights.L1.xp === 5,
  `wins=${s.bannerWins} active=${s.dragonActive}`);
await comment('L4', 'BANNER'); // raid over
await page.waitForTimeout(300);
s = await state();
check('BANNER after the raid is a no-op', s.bannerWins === 1 && !s.knights.L4, `wins=${s.bannerWins}`);

// ---- 6) Knight XP persists in localStorage across reload ----
await reset();
await comment('PersistPete', 'hello');
await page.waitForTimeout(300);
s = await gift('PersistPete', 10); // +1 comment, +5 gift = 6 XP
check('PersistPete banked 6 XP before reload', s.knights.PersistPete.xp === 6,
  `pete=${JSON.stringify(s.knights.PersistPete)}`);
await page.reload({ waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('tiklive:034-ludo-war:knights') || '');
check('Knight XP restored from localStorage after reload (6 XP, raw key present)',
  s.knights.PersistPete && s.knights.PersistPete.xp === 6 && /PersistPete/.test(stored),
  `pete=${JSON.stringify(s.knights.PersistPete)} stored=${stored.slice(0, 60)}`);

// ---- 7) flood ----
await reset();
const flood = [];
const texts = ['hello knights', 'SWORDS', 'SHIELDS', 'WARHORN', 'warhorn please', 'DRAGON', 'BANNER', 'SEAL', 'RALLY', 'RED'];
for (let i = 0; i < 20; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: texts[i % texts.length] });
await emit(flood);
await emit([
  { type: 'gift', name: 'Fan0', coins: 10 },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'gift', name: 'Fan5', coins: 999 },
  { type: 'like', name: 'Fan0', count: 30 },
  { type: 'share', name: 'Fan0' },
  { type: 'follow', name: 'Fan2' },
]);
await page.waitForTimeout(2400);
s = await state();
check('flood survived, caps hold, depth state sane',
  s.totalGifts === 3 && s.horn < 100 && s.sealsPending <= 3 &&
  Object.keys(s.knights).length >= 10 && s.banner <= 3 && s.teams >= 8 && s.dragonRaids === 1,
  `gifts=${s.totalGifts} horn=${s.horn} knights=${Object.keys(s.knights).length} teams=${s.teams} mode=${s.mode} fumbles=${s.fumbles}`);
await page.screenshot({ path: path.join(OUT, '034-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '034-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-034: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
