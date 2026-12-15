// Depth proof for 019-rooftop-evac: node tests/depth-019.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (HOSE charge sweet spot 60+ / backdraft at 100,
// CLIMB vs GUARD tug buffs, trapped SURVIVOR every 6 gifts + RESCUE,
// elite DOUSE x3, Crew XP/ranks), normal comments/votes unchanged,
// 0 pageerrors, screenshots tests/screenshots/depth/019-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/019-rooftop-evac/?sim=1`;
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
const emit = evs => page.evaluate((list) => {
  for (const e of list) window.TikLive.emit({ ...e, viewer: { name: e.name, photoUrl: '' } });
}, evs);
const state = () => page.evaluate(() => window.__tiklive.state());
const comment = (name, text) => emit([{ type: 'comment', name, text }]);
async function gift(name, coins) {
  await emit([{ type: 'gift', name, coins }]);
  await page.waitForTimeout(480); // spawn-queue gap 500ms + run
  return state();
}
const reset = async () => { await page.evaluate(() => window.__tiklive.reset()); await page.waitForTimeout(250); };

// ---- 0) opening upgrade vote still works, vote = +2 Crew XP ----
let s = await state();
check('opening vote round active at boot', s.voteActive === true, `vote=${s.voteActive}`);
await comment('Voter', '2');
await page.waitForTimeout(250);
s = await state();
check('vote 2 counted, voter +2 XP', s.voteCounts[1] === 1 && s.crew.Voter.xp === 2,
  `counts=${JSON.stringify(s.voteCounts)} xp=${s.crew.Voter && s.crew.Voter.xp}`);

// ---- 1) idle defaults + strip placement ----
await reset();
s = await state();
check('idle defaults: hose 0, tug 0-0 no buff, no survivor/elite/crew, next survivor @6 gifts',
  s.hoseCharge === 0 && s.stanceVotes.climb === 0 && s.stanceVotes.guard === 0 &&
  s.stanceBuff === null && s.climbMult === 1 && s.survivor === null && s.nextSurvivorAt === 6 &&
  s.elite === null && s.topCrew === null && s.health >= 98 && s.floor === 1,
  `charge=${s.hoseCharge} buff=${s.stanceBuff} health=${s.health}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), top: r('#re-top'), scene: r('#re-scene') };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip inside HUD header, scene below it',
  rects.strip.bottom <= rects.top.bottom + 2 && rects.strip.top > rects.top.top &&
  rects.scene.top >= rects.top.bottom - 2,
  JSON.stringify(rects));
await page.screenshot({ path: path.join(OUT, '019-idle.png') });

// ---- 2) normal comment unchanged; commands with nothing active are no-ops ----
await comment('Ava', 'go go go!');
await page.waitForTimeout(250);
s = await state();
check('normal comment shout-out + 1 Crew XP', s.totalComments === 1 && s.crew.Ava.xp === 1,
  `comments=${s.totalComments} xp=${s.crew.Ava && s.crew.Ava.xp}`);
await comment('Ava', 'HOSE');
await comment('Ben', 'RESCUE');
await comment('Cleo', 'DOUSE');
await page.waitForTimeout(250);
s = await state();
check('HOSE/RESCUE/DOUSE with nothing active: no blast, no rescue, no douse, charge kept 0',
  s.hoseBlasts === 0 && s.survivorsRescued === 0 && s.eliteDoused === 0 && s.hoseCharge === 0,
  `blasts=${s.hoseBlasts} rescued=${s.survivorsRescued} doused=${s.eliteDoused}`);

// ---- 3) CLIMB vs GUARD tug ----
await reset();
await comment('Ben', 'CLIMB');
await comment('Cleo', 'climb'); // case-insensitive exact word
await comment('Dan', 'GUARD');
await page.waitForTimeout(250);
s = await state();
check('CLIMB leading 2-1: climb x1.5, first stance +2 XP',
  s.stanceBuff === 'climb' && s.stanceVotes.climb === 2 && s.stanceVotes.guard === 1 &&
  s.climbMult === 1.5 && s.crew.Ben.xp === 2,
  `buff=${s.stanceBuff} votes=${JSON.stringify(s.stanceVotes)} mult=${s.climbMult}`);
await comment('Eve', 'GUARD');
await comment('Finn', 'GUARD');
await page.waitForTimeout(250);
s = await state();
check('GUARD flips it 2-3: armour +2, climb x0.8',
  s.stanceBuff === 'guard' && s.guardArmour === 2 && s.climbMult === 0.8,
  `buff=${s.stanceBuff} votes=${JSON.stringify(s.stanceVotes)} mult=${s.climbMult}`);
await comment('Ben', 'GUARD'); // switch sides
await page.waitForTimeout(250);
s = await state();
check('switching sides moves the vote 1-4, switch +1 XP (Ben 3)',
  s.stanceVotes.climb === 1 && s.stanceVotes.guard === 4 && s.crew.Ben.xp === 3,
  `votes=${JSON.stringify(s.stanceVotes)} benXp=${s.crew.Ben.xp}`);

// ---- 4) HOSE sweet spot: 3 small gifts = charge 60, blast the zombie ----
await reset();
s = await gift('Ava', 10);   // health pack, charge 20
s = await gift('Ben', 10);   // zombie type 1-5 queued, charge 40
s = await gift('Cleo', 10);  // health pack, charge 60
await page.waitForTimeout(800); // zombie spawns
s = await state();
check('3 small gifts: hose charge 60 (sweet spot), 1 zombie up, gifters +5 XP',
  s.hoseCharge === 60 && s.zombies === 1 && s.crew.Ava.xp === 5 && s.totalGifts === 3,
  `charge=${s.hoseCharge} zombies=${s.zombies} detail=${JSON.stringify(s.zombiesDetail)}`);
const xBefore = s.zombiesDetail[0].x, hpBefore = s.zombiesDetail[0].health;
await comment('Dan', 'hose'); // case-insensitive
await page.waitForTimeout(300);
s = await state();
check('HOSE at 60: blast x1, zombie -15 HP pushed back to the wall (250px, capped 980), charge spent, Dan +10 XP = Runner',
  s.hoseBlasts === 1 && s.hoseHits === 1 && s.hoseDamage === 15 && s.hoseCharge === 0 &&
  s.zombiesDetail[0].health === hpBefore - 15 && s.zombiesDetail[0].x >= 950 && s.zombiesDetail[0].x > xBefore &&
  s.crew.Dan.xp === 10 && s.crew.Dan.rank === 1 && s.rankUps >= 1,
  `hp ${hpBefore}->${s.zombiesDetail[0] && s.zombiesDetail[0].health} x ${xBefore}->${s.zombiesDetail[0] && s.zombiesDetail[0].x} dan=${JSON.stringify(s.crew.Dan)}`);

// ---- 5) elite DOUSE x3 ----
await reset();
s = await gift('Zoe', 999); // large: elite zombie types 11-15, charge 20, +20 XP
await page.waitForTimeout(800);
s = await state();
check('large gift: Tank elite up (120 HP), Zoe +20 XP Runner',
  !!s.elite && s.elite.name === 'Tank' && s.elite.health === 120 && s.elite.douse === 0 &&
  s.hoseCharge === 20 && s.crew.Zoe.xp === 20 && s.crew.Zoe.rank === 1,
  `elite=${JSON.stringify(s.elite)} charge=${s.hoseCharge}`);
await comment('Ava', 'DOUSE'); await page.waitForTimeout(300);
await comment('Ben', 'DOUSE'); await page.waitForTimeout(1400); // outlast engine 1.2s comment dedupe
await comment('Ava', 'DOUSE'); // repeat in same soaking: does not count
await page.waitForTimeout(250);
s = await state();
check('DOUSE x2 distinct (repeat ignored): elite still 120 HP, douse 2/3',
  s.elite.douse === 2 && s.elite.health === 120 && s.eliteDoused === 0 && s.crew.Ava.xp === 6,
  `elite=${JSON.stringify(s.elite)} avaXp=${s.crew.Ava.xp}`);
await comment('Cleo', 'DOUSE');
await page.waitForTimeout(250);
s = await state();
check('3rd DOUSE soaks elite: -30 HP (120->90), counter resets, dousers +5 XP',
  s.eliteDoused === 1 && s.elite.health === 90 && s.elite.douse === 0 && s.crew.Cleo.xp === 5,
  `elite=${JSON.stringify(s.elite)} doused=${s.eliteDoused}`);

// ---- 6) survivor at 6 gifts + backdraft at charge 100, then RESCUE ----
await reset();
for (let i = 1; i <= 6; i++) s = await gift('Gifter' + i, 10);
await page.waitForTimeout(600);
s = await state();
check('6 gifts: charge hit 100 = backdraft (charge back to 20), survivor trapped, next @12',
  s.backdrafts === 1 && s.hoseCharge === 20 && !!s.survivor && s.survivor.secsLeft > 30 &&
  s.nextSurvivorAt === 12 && s.survivorPending === 0,
  `backdrafts=${s.backdrafts} charge=${s.hoseCharge} survivor=${JSON.stringify(s.survivor)} health=${s.health}`);
const stripDom = await page.evaluate(() => ({
  hose: document.getElementById('d-hose').textContent,
  stance: document.getElementById('d-stance').textContent,
  survivor: document.getElementById('d-survivor').textContent,
  elite: document.getElementById('d-elite').textContent,
  crew: document.getElementById('d-crew').textContent,
  cmds: document.querySelector('.d-cmds').textContent,
  cta: document.getElementById('re-cta').textContent,
}));
check('depth strip DOM shows hose/stance/survivor/elite/crew/commands, CTA pushes RESCUE',
  /hose 20\/100/.test(stripDom.hose) && /tug tied/.test(stripDom.stance) &&
  /RESCUE!/.test(stripDom.survivor) && /no elite/.test(stripDom.elite) &&
  /XP/.test(stripDom.crew) && /HOSE/.test(stripDom.cmds) && /RESCUE/.test(stripDom.cmds) &&
  /RESCUE/.test(stripDom.cta), JSON.stringify(stripDom));
await page.waitForTimeout(3000); // let engine gift cards clear
await page.screenshot({ path: path.join(OUT, '019-feature.png') });
await comment('Uma', 'RESCUE');
await page.waitForTimeout(300);
s = await state();
check('first RESCUE frees survivor: +2 barricade, Uma +15 XP Runner, survivor cleared',
  s.survivorsRescued === 1 && s.survivor === null && s.barricades === 2 &&
  s.crew.Uma.xp === 15 && s.crew.Uma.rank === 1 && s.health >= 95,
  `rescued=${s.survivorsRescued} barricades=${s.barricades} health=${s.health} uma=${JSON.stringify(s.crew.Uma)}`);

// ---- 7) flood ----
await reset();
await page.waitForTimeout(50);
const flood = [];
const texts = ['climb climb!', 'CLIMB', 'GUARD', 'HOSE', 'RESCUE', 'DOUSE', '🧟', 'go rescuer', 'CLIMB', 'GUARD'];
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
await page.waitForTimeout(2500);
s = await state();
check('flood survived, caps hold, depth state sane',
  s.totalGifts === 3 && s.hoseCharge === 60 && s.hoseCharge < 100 &&
  s.stanceVotes.climb + s.stanceVotes.guard <= 20 &&
  s.zombies + s.zombiesQueued <= 3 && Object.keys(s.crew).length >= 10 && s.health > 0,
  `gifts=${s.totalGifts} charge=${s.hoseCharge} stance=${JSON.stringify(s.stanceVotes)} zombies=${s.zombies}+${s.zombiesQueued} crew=${Object.keys(s.crew).length} buff=${s.stanceBuff}`);
await page.screenshot({ path: path.join(OUT, '019-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '019-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-019: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
