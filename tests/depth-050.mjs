// Depth proof for 050-crown-kingdom: node tests/depth-050.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (ROYAL FERVOR FANFARE 60-99 parade / 100 RIOT penalty,
// FEAST/FORTIFY first-to-3 vote with real effects, DRAGON RAID vs GUARD x3
// + expiry looting, REBUILD x3 comeback after a riot/dragon, GOLDEN CROWN
// claim every 5 gifts, Court Favor XP titles persisted in localStorage),
// normal move-in/gift/share/follow/like flow unchanged, 0 pageerrors,
// screenshots tests/screenshots/depth/050-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/050-crown-kingdom/?sim=1`;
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
  await page.waitForTimeout(350); // queue gap 250ms + run
  return state();
}
const reset = async () => { await page.evaluate(() => window.__tiklive.reset()); await page.waitForTimeout(250); };

// ---- 1) idle defaults + one compact strip, scene not shrunk (was 1014px) ----
let s = await state();
check('idle defaults: fervor 0, no votes/mode, no dragon/rebuild/golden/favor, periodic dragon armed, 3 AI only',
  s.fervor === 0 && s.fanfares === 0 && s.feastVotes === 0 && s.fortifyVotes === 0 && s.mode === null &&
  s.goldenPending === 0 && s.rebuild === null && s.topFavor === null &&
  s.realVillagers === 0 && s.villagers === 3 && s.dragons === 0 && s.dragonInMs > 0 && s.dragonInMs <= 50000,
  `fervor=${s.fervor} mode=${s.mode} dragonInMs=${s.dragonInMs}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#ck-header'), scene: r('#ck-village'),
    cta: document.getElementById('ck-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above scene, scene >=1014px (not shrunk)',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1014,
  JSON.stringify(rects));
check('CTA teaches FANFARE/GUARD', /FANFARE/.test(rects.cta) && /GUARD/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '050-idle.png') });

// ---- 2) normal move-in + gift unchanged; depth words inactive are no-ops ----
await emit([{ type: 'comment', name: 'Ava', text: 'hello' }, { type: 'comment', name: 'Ben', text: 'hi' }]);
s = await gift('Ava', 10); // +10 pts, +1 building
check('normal comments+gift: Ava 11 Ben 1, buildings 1, growth 12, fervor 14, Ava 6 favor XP',
  s.points.Ava === 11 && s.points.Ben === 1 && s.buildingPieces === 1 &&
  s.totalContribution === 12 && s.fervor === 14 && s.favor.Ava.xp === 6 && s.mode === null,
  `fervor=${s.fervor} growth=${s.totalContribution}`);
await emit([ // FANFARE fervor<60, GUARD no dragon, REBUILD not reeling, GOLDEN none pending
  { type: 'comment', name: 'Cleo', text: 'FANFARE' }, { type: 'comment', name: 'Dan', text: 'GUARD' },
  { type: 'comment', name: 'Eve', text: 'REBUILD' }, { type: 'comment', name: 'Finn', text: 'GOLDEN' }]);
s = await state();
check('FANFARE/GUARD/REBUILD/GOLDEN with nothing active: no-op, no favor XP, fervor untouched, but they moved in',
  s.fanfares === 0 && s.guardWins === 0 && s.rebuilds === 0 && s.goldenClaimed === 0 &&
  s.fervor === 14 && s.realVillagers === 6 &&
  !s.favor.Cleo && !s.favor.Dan && !s.favor.Eve && !s.favor.Finn,
  `fervor=${s.fervor} real=${s.realVillagers}`);
await comment('Hank', 'fanfare please'); // exact-word only: normal comment
s = await state();
check('"fanfare please" is not a command: fervor 17, Hank 1 pt + 1 XP, no fanfare',
  s.fervor === 17 && s.fanfares === 0 && s.points.Hank === 1 && s.favor.Hank.xp === 1, `fervor=${s.fervor}`);

// ---- 3) FEAST/FORTIFY vote: switchable, first to 3, both effects real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'FEAST' },
  { type: 'comment', name: 'Ben', text: 'fortify' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'FEAST' }]);
s = await state();
check('FEAST leading 2-1 but under 3: no decree yet, voters +2 XP',
  s.mode === null && s.feastVotes === 2 && s.fortifyVotes === 1 && s.favor.Ava.xp === 2,
  `mode=${s.mode} votes=${s.feastVotes}-${s.fortifyVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'FORTIFY' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'FORTIFY' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no decree, no double XP',
  s.mode === null && s.feastVotes === 1 && s.fortifyVotes === 2 && s.favor.Cleo.xp === 2,
  `votes=${s.feastVotes}-${s.fortifyVotes}`);
await comment('Dave', 'FORTIFY'); // third fortify vote
s = await state();
check('first to 3: FORTIFY decree for ~45s, votes reset',
  s.mode === 'fortify' && s.feastVotes === 0 && s.fortifyVotes === 0 && s.modeRemainingMs > 40000,
  `mode=${s.mode} remaining=${s.modeRemainingMs}`);
await comment('Eve', 'hello');
s = await gift('Eve', 10);
check('FORTIFY effect: gift builds 2 pieces, Eve 11 pts, fervor 11',
  s.buildingPieces === 2 && s.points.Eve === 11 && s.fervor === 11,
  `buildings=${s.buildingPieces} fervor=${s.fervor}`);
await emit([{ type: 'comment', name: 'Frank', text: 'FEAST' },
  { type: 'comment', name: 'Gina', text: 'FEAST' }, { type: 'comment', name: 'Hank', text: 'FEAST' }]);
s = await state();
check('fresh vote first to 3: FEAST decree replaces FORTIFY', s.mode === 'feast' && s.modeRemainingMs > 40000, `mode=${s.mode}`);
await emit([{ type: 'comment', name: 'Ivy', text: 'hello' }, // +1 x2 feast
  { type: 'share', name: 'Ivy' }]); // +10 x2 feast, house upgrade
s = await state();
check('FEAST effect: comment +2 and share +20, Ivy 22 pts house 1, growth 33, fervor 19',
  s.points.Ivy === 22 && s.houses.Ivy === 1 && s.totalContribution === 33 && s.fervor === 19,
  `ivy=${s.points.Ivy} growth=${s.totalContribution} fervor=${s.fervor}`);

// ---- 4) fervor charged to 56, 5th gift drops golden crown, FANFARE parade ----
await reset();
await comment('Ava', 'hello');
await comment('Ben', 'hello');
s = await gift('Ava', 999); // large +999, fervor 24
s = await gift('Ben', 199); // medium +199, fervor 36
s = await gift('Ben', 199); // medium, fervor 48
s = await gift('Ava', 10);  // small, fervor 56
check('fervor charged to 56 (2 comments + large/medium/medium/small gifts), no golden yet, growth 1409',
  s.fervor === 56 && s.totalGifts === 4 && s.goldenPending === 0 && s.totalContribution === 1409,
  `fervor=${s.fervor} growth=${s.totalContribution}`);
const stripDom = await page.evaluate(() => ({
  fervor: document.getElementById('d-fervor').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows fervor/vote/golden progress/rank',
  /fervor 56\/60/.test(stripDom.fervor) && /FEAST 0/.test(stripDom.vote) &&
  /golden 4\/5/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
s = await gift('Ben', 10); // 5th gift: golden crown drops, fervor 64
check('5th gift: GOLDEN CROWN pending, fervor 64 in FANFARE window, buildings 5',
  s.goldenPending === 1 && s.fervor === 64 && s.totalGifts === 5 && s.buildingPieces === 5,
  `golden=${s.goldenPending} fervor=${s.fervor}`);
await page.screenshot({ path: path.join(OUT, '050-feature.png') });
await comment('Uma', 'FANFARE');
s = await state();
check('FANFARE at 64: parade all +5 (Ava 1015, Ben 414, Uma 5), +1 building, fervor spent, Uma Herald (10 XP)',
  s.fanfares === 1 && s.fervor === 0 && s.points.Ava === 1015 && s.points.Ben === 414 &&
  s.points.Uma === 5 && s.buildingPieces === 6 && s.totalContribution === 1434 &&
  s.favor.Uma.xp === 10 && s.favor.Uma.rank === 1,
  `ava=${s.points.Ava} growth=${s.totalContribution} buildings=${s.buildingPieces}`);
await comment('Vic', 'GOLDEN');
s = await state();
check('GOLDEN claims the crown: Vic +50 pts, house 1, +1 building, 15 XP',
  s.goldenClaimed === 1 && s.goldenPending === 0 && s.points.Vic === 50 &&
  s.houses.Vic === 1 && s.buildingPieces === 7 && s.favor.Vic.xp === 15,
  `vic=${s.points.Vic} buildings=${s.buildingPieces}`);

// ---- 5) fervor hitting 100: RIOT penalty opens REBUILD comeback x3 ----
await reset();
await comment('Ava', 'hello');
await comment('Ben', 'hello');
s = await gift('Ava', 999); // fervor 24, buildings 1, growth 1001
s = await gift('Ava', 199); // fervor 36, buildings 2, growth 1200
const chargers = [];
for (let i = 0; i < 21; i++) chargers.push({ type: 'comment', name: 'Charger' + i, text: 'charge it' });
await emit(chargers); // fervor 36 + 63 = 99
s = await state();
check('fervor at 99 (FANFARE-window edge), no riot yet, growth 1221',
  s.fervor === 99 && s.riots === 0 && s.totalContribution === 1221,
  `fervor=${s.fervor} growth=${s.totalContribution}`);
await comment('Burst1', 'one more'); // +1 pt, fervor 102 unspent -> riot
s = await state();
check('fervor hitting 100 unspent: RIOT -75 growth -2 buildings, fervor 0, village reeling (REBUILD open)',
  s.riots === 1 && s.fervor === 0 && s.riotActive === true &&
  s.totalContribution === 1147 && s.buildingPieces === 0 && s.rebuild === 0,
  `riots=${s.riots} growth=${s.totalContribution} buildings=${s.buildingPieces} rebuild=${s.rebuild}`);
await page.screenshot({ path: path.join(OUT, '050-rebuild.png') });
await emit([{ type: 'comment', name: 'W1', text: 'REBUILD' },
  { type: 'comment', name: 'W2', text: 'REBUILD' }, { type: 'comment', name: 'W2', text: 'REBUILD' }]); // duplicate
s = await state();
check('REBUILD x2 distinct (duplicate ignored): still reeling at 2/3, W1 10 XP',
  s.rebuild === 2 && s.rebuilds === 0 && s.favor.W1.xp === 10, `rebuild=${s.rebuild}`);
await comment('W3', 'REBUILD');
s = await state();
check('3rd REBUILD raises village: +60 growth +2 buildings all 27 villagers +5 (growth 1342, Ava 1204)',
  s.rebuilds === 1 && s.rebuild === null && s.totalContribution === 1342 &&
  s.buildingPieces === 2 && s.points.Ava === 1204 && s.points.W1 === 5,
  `growth=${s.totalContribution} buildings=${s.buildingPieces} ava=${s.points.Ava}`);

// ---- 6) DRAGON RAID vs GUARD x3 ----
await reset();
await comment('Ava', 'hello');
await comment('Ben', 'hello');
await comment('Chaos1', 'DRAGON');
s = await state();
check('DRAGON summons a raid: hazard on, GUARD open, caller tally up',
  s.dragonActive === true && s.dragons === 1 && s.guard === 0 && s.topDragonCaller.name === 'Chaos1',
  `dragons=${s.dragons} guard=${s.guard}`);
await page.screenshot({ path: path.join(OUT, '050-hazard.png') });
await comment('Chaos2', 'DRAGON'); // active / 20s cooldown
s = await state();
check('second DRAGON inside cooldown is a no-op', s.dragons === 1, `dragons=${s.dragons}`);
await emit([{ type: 'comment', name: 'L1', text: 'GUARD' },
  { type: 'comment', name: 'L2', text: 'GUARD' }, { type: 'comment', name: 'L2', text: 'GUARD' }]); // duplicate
s = await state();
check('GUARD x2 distinct (duplicate ignored): dragon still circling at 2/3',
  s.guard === 2 && s.guardWins === 0 && s.dragonActive === true,
  `guard=${s.guard} active=${s.dragonActive}`);
await comment('L3', 'GUARD');
s = await state();
check('3rd GUARD drives off dragon: +1 building, all 7 villagers +3 (growth 23, Ava 4), guard crew +5 XP',
  s.guardWins === 1 && s.guard === null && s.dragonActive === false &&
  s.buildingPieces === 1 && s.totalContribution === 23 && s.points.Ava === 4 && s.favor.L1.xp === 5,
  `wins=${s.guardWins} growth=${s.totalContribution} buildings=${s.buildingPieces}`);

// ---- 6b) dragon expiry loots the village; REBUILD comeback after it ----
await reset();
await comment('Ava', 'hello');
await comment('Ben', 'hello');
s = await gift('Ava', 199); // growth 201, buildings 1
s = await gift('Ben', 199); // growth 400, buildings 2
s = await gift('Ava', 10);  // growth 410, buildings 3
await comment('Chaos', 'DRAGON');
s = await state();
check('expiry setup: dragon active over growth 410 / 3 buildings',
  s.dragonActive === true && s.totalContribution === 410 && s.buildingPieces === 3,
  `growth=${s.totalContribution} buildings=${s.buildingPieces}`);
for (let i = 0; i < 68 && s.dragonWins === 0; i++) { await page.waitForTimeout(250); s = await state(); }
check('unguarded dragon expires (15s): loots -100 growth -3 buildings, village reeling',
  s.dragonWins === 1 && s.dragonActive === false && s.guard === null &&
  s.totalContribution === 310 && s.buildingPieces === 0 && s.rebuild === 0,
  `growth=${s.totalContribution} buildings=${s.buildingPieces} rebuild=${s.rebuild}`);
await emit([{ type: 'comment', name: 'R1', text: 'REBUILD' },
  { type: 'comment', name: 'R2', text: 'REBUILD' }, { type: 'comment', name: 'R3', text: 'REBUILD' }]);
s = await state();
check('REBUILD x3 after dragon: +60 growth +2 buildings all 6 villagers +5 (growth 400)',
  s.rebuilds === 1 && s.rebuild === null && s.totalContribution === 400 && s.buildingPieces === 2,
  `growth=${s.totalContribution} buildings=${s.buildingPieces}`);

// ---- 7) Court Favor XP persists in localStorage across reload; reset clears it ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: favor XP restored from localStorage (Ava 14 XP Herald on top), fervor fresh',
  s.topFavor && s.topFavor.name === 'Ava' && s.topFavor.xp === 14 &&
  s.topFavor.title === 'Herald' && s.fervor === 0,
  `topFavor=${JSON.stringify(s.topFavor)} fervor=${s.fervor}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('050-crown-kingdom-court-favor'));
check('reset clears favor + localStorage', s.topFavor === null && stored === null,
  `topFavor=${JSON.stringify(s.topFavor)} stored=${stored}`);

// ---- 8) core flow unchanged: follow/share/gift/likes ----
await emit([{ type: 'follow', name: 'Ruby' },   // new villager +20
  { type: 'share', name: 'Ethan' },            // +10, house upgrade
  { type: 'like', name: 'Liam', count: 30 }]); // not a villager: no points, fervor only
s = await gift('Maya', 10);
await emit([{ type: 'comment', name: 'Ava', text: 'hello' },
  { type: 'like', name: 'Ava', count: 30 }]);  // +3 pts
s = await state();
check('core unchanged: Ruby 20, Ethan 10 house 1, Maya 10, Liam no points, Ava 4, buildings 1, fervor 27',
  s.points.Ruby === 20 && s.points.Ethan === 10 && s.houses.Ethan === 1 &&
  s.points.Maya === 10 && !('Liam' in s.points) && s.points.Ava === 4 &&
  s.buildingPieces === 1 && s.fervor === 27,
  `fervor=${s.fervor} points=${JSON.stringify(s.points)}`);

// ---- 9) flood ----
await reset();
const flood = [];
const texts = ['hello', 'FEAST', 'FORTIFY', 'FANFARE', 'GUARD', 'REBUILD', 'GOLDEN', 'DRAGON', 'fanfare please', 'hi'];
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
check('flood survived, caps hold, depth state sane (fervor 91, vote 2-2, 1 dragon guard 1/3, Fan0 46 pts)',
  s.totalGifts === 3 && s.fervor === 91 && s.fanfares === 0 && s.riots === 0 &&
  s.goldenPending === 0 && Object.keys(s.favor).length === 12 &&
  s.feastVotes === 2 && s.fortifyVotes === 2 && s.mode === null &&
  s.dragons === 1 && s.guard === 1 && s.points.Fan0 === 46 && s.buildingPieces === 3,
  `gifts=${s.totalGifts} fervor=${s.fervor} favor=${Object.keys(s.favor).length} guard=${s.guard} fan0=${s.points.Fan0}`);
await page.screenshot({ path: path.join(OUT, '050-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '050-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-050: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
