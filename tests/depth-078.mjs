// Depth proof for 078-zombie-lawn: node tests/depth-078.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (BLOOM firefly charge claim 60-99 moonbloom / 100 scatter,
// SUNNY/FOGGY first-to-3 weather vote with real charge+claim effects,
// MOLES x3-distinct hazard vs STOMP x3 + expiry root-chew, RALLY x3
// comeback for the trailing contributor, GOLDEN SEED every 5 gifts
// gold unit+shield, Lawn Crew XP ranks persisted in localStorage),
// normal plant/zombie/gift/like/share/follow flow unchanged, round
// turnover re-arming RALLY while bloom/crew persist, 0 pageerrors,
// screenshots tests/screenshots/depth/078-*.png.
// Round is planting 2.5s + battle 9.5s + ceremony 14s (test scale), so
// each section resets first; bloom/crew survive round turnover by design.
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
const URL1 = `http://127.0.0.1:${port}/games/078-zombie-lawn/?sim=1`;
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
check('idle defaults: bloom 0, no votes/mode, no moles/rally/seed/shield/crew, periodic moles armed, round 1, 3 AI plants, sun 3',
  s.bloom === 0 && s.bloomClaims === 0 && s.sunnyVotes === 0 && s.foggyVotes === 0 && s.mode === null &&
  s.goldenPending === 0 && s.rally === null && s.shield === false &&
  s.topCrew === null && s.round === 1 && s.hazards === 0 && s.plants.length === 3 && s.sun === 3 &&
  s.hazardInMs > 0 && s.hazardInMs <= 50000,
  `bloom=${s.bloom} mode=${s.mode} hazardInMs=${s.hazardInMs} round=${s.round}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#zl-header'),
    scene: r('#zl-scene'), cta: document.getElementById('zl-cta').textContent, ctaBottom: r('#zl-cta').bottom };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above scene, scene 1006px (not shrunk), CTA bottom <=1400',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1005 && rects.ctaBottom <= 1400,
  JSON.stringify(rects));
check('CTA teaches BLOOM/STOMP/SEED', /BLOOM/.test(rects.cta) && /STOMP/.test(rects.cta) && /SEED/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '078-idle.png') });

// ---- 2) normal enlist/gift/like/share/follow unchanged; inactive depth words are no-ops ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'plant' },
  { type: 'comment', name: 'Liam', text: 'zombie' },
  { type: 'comment', name: 'Maya', text: 'hero' },
  { type: 'comment', name: 'Ava', text: 'zombie' }]); // mid-round switch blocked
s = await gift('Ava', 10); // hero shooter, bloom 6
s = await gift('Liam', 10); // villain zombie, bloom 12
await emit([{ type: 'like', name: 'Ava', count: 30 }, // bloom +1, sun +3
  { type: 'like', name: 'Liam', count: 30 }]); // bloom +1, horde +3
await emit([{ type: 'share', name: 'Maya' }]); // hero shooter, bloom +5
await emit([{ type: 'follow', name: 'Ethan' }]); // balance -> villain gold zombie, bloom +5
s = await state();
check('enlist+switch-block+gifts+likes+share+follow: sides held, plants 5, zombies >=2 (Ethan gold; AI wave may join), sun 6 minus bursts, horde 3, bloom 24, crew XP',
  s.sides.Ava === 'hero' && s.sides.Liam === 'villain' && s.plants.length === 5 &&
  s.zombies.length >= 2 && s.zombies.some(z => z.owner === 'Ethan' && z.gold) &&
  s.sun === 6 - 5 * s.sunBursts && s.horde === 3 && s.bloom === 24 &&
  s.crew.Ava.xp === 5 && s.crew.Liam.xp === 5 && s.crew.Maya.xp === 3 && s.crew.Ethan.xp === 5,
  `plants=${s.plants.length} zombies=${s.zombies.length} sun=${s.sun} horde=${s.horde} bloom=${s.bloom}`);
await emit([ // STOMP no moles, RALLY not open, SEED none pending, MOLES one voice only
  { type: 'comment', name: 'Cleo', text: 'STOMP' }, { type: 'comment', name: 'Dan', text: 'RALLY' },
  { type: 'comment', name: 'Eve', text: 'SEED' }, { type: 'comment', name: 'Finn', text: 'MOLES' }]);
s = await state();
check('STOMP/RALLY/SEED with nothing active: no-op, no XP, bloom untouched; one MOLES voice is only 1/3',
  s.stompWins === 0 && s.rallyWins === 0 && s.seedClaims === 0 && s.hazards === 0 && s.moleVotes === 1 &&
  s.bloom === 24 && !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve && !s.crew.Finn,
  `bloom=${s.bloom} moleVotes=${s.moleVotes}`);
await comment('Hank', 'bloom please'); // exact-word only: plain chat charge
s = await state();
check('"bloom please" is not a command: bloom 27, Hank 1 XP, no claim',
  s.bloom === 27 && s.bloomClaims === 0 && s.crew.Hank.xp === 1, `bloom=${s.bloom}`);
await page.screenshot({ path: path.join(OUT, '078-busy.png') });

// ---- 3) SUNNY/FOGGY weather vote: switchable, first to 3, both effects real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'SUNNY' },
  { type: 'comment', name: 'Ben', text: 'foggy' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'SUNNY' }]);
s = await state();
check('SUNNY leading 2-1 but under 3: no weather yet, voters +2 XP',
  s.mode === null && s.sunnyVotes === 2 && s.foggyVotes === 1 && s.crew.Ava.xp === 2,
  `mode=${s.mode} votes=${s.sunnyVotes}-${s.foggyVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'FOGGY' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'FOGGY' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no weather, no double XP',
  s.mode === null && s.sunnyVotes === 1 && s.foggyVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.sunnyVotes}-${s.foggyVotes}`);
await comment('Dave', 'FOGGY'); // third foggy vote
s = await state();
check('first to 3: FOGGY weather for ~45s, votes reset',
  s.mode === 'foggy' && s.sunnyVotes === 0 && s.foggyVotes === 0 && s.modeRemainingMs > 40000,
  `mode=${s.mode} remaining=${s.modeRemainingMs}`);
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // foggy: like bloom double +20
s = await state();
check('FOGGY effect: 200 likes charge bloom double (+20)', s.bloom === 20, `bloom=${s.bloom}`);
await emit([{ type: 'comment', name: 'Ivy', text: 'SUNNY' },
  { type: 'comment', name: 'Jack', text: 'SUNNY' }, { type: 'comment', name: 'Kim', text: 'SUNNY' }]);
s = await state();
check('fresh vote first to 3: SUNNY weather replaces FOGGY', s.mode === 'sunny' && s.modeRemainingMs > 40000,
  `mode=${s.mode}`);
await emit([{ type: 'share', name: 'Eve' }]); // sunny: share bloom double +10, Eve auto-villain zombie
s = await state();
check('SUNNY effect: share charges bloom double (20->30), Eve 3 XP, zombie fielded',
  s.bloom === 30 && s.crew.Eve.xp === 3 && s.zombies.some(z => z.owner === 'Eve'),
  `bloom=${s.bloom}`);

// ---- 4) BLOOM tends then moonblooms at 60+ (SUNNY claim +5); GOLDEN SEED at 5th gift ----
await reset();
await comment('Mia', 'BLOOM'); // under 60: tends flowerbeds +6, no XP
s = await state();
check('BLOOM under 60 adds bloom: 6, no claim, no XP',
  s.bloom === 6 && s.bloomClaims === 0 && !s.crew.Mia, `bloom=${s.bloom}`);
await emit([{ type: 'comment', name: 'Ava', text: 'plant' },
  { type: 'comment', name: 'Liam', text: 'zombie' }]);
s = await gift('Ava', 10);   // bloom 12, gifts 1
s = await gift('Liam', 10);  // bloom 18, gifts 2
s = await gift('Ava', 10);   // bloom 24, gifts 3
s = await gift('Liam', 10);  // bloom 30, gifts 4
check('bloom charged to 30 (tend+gifts), no golden seed yet, plants 5 zombies 2',
  s.bloom === 30 && s.giftsSeen === 4 && s.goldenPending === 0 &&
  s.plants.length === 5 && s.zombies.length === 2, `bloom=${s.bloom}`);
s = await gift('Ava', 10); // 5th gift: golden seed drops, bloom 36
check('5th gift: GOLDEN SEED pending, bloom 36',
  s.goldenPending === 1 && s.bloom === 36, `golden=${s.goldenPending} bloom=${s.bloom}`);
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // bloom +10 = 46, sun +20 = 23
await emit([{ type: 'share', name: 'Ava' }, { type: 'follow', name: 'Liam' }]); // bloom 56
await comment('Heidi', 'hello lawn'); // plain chat charge +3 = 59
await comment('Nina', 'BLOOM'); // flowerbed tending +6 = 65 (BLOOM window)
await emit([{ type: 'comment', name: 'Ivy', text: 'SUNNY' },
  { type: 'comment', name: 'Jack', text: 'SUNNY' }, { type: 'comment', name: 'Kim', text: 'SUNNY' }]);
s = await state();
check('likes/share/follow/chat/tend charge bloom to 65 (BLOOM window), SUNNY weather set, sun banked (minus any bursts)',
  s.bloom === 65 && s.mode === 'sunny' && s.sun === 23 - 5 * s.sunBursts, `bloom=${s.bloom} sun=${s.sun} bursts=${s.sunBursts}`);
const sunBeforeClaim = s.sun, burstsBeforeClaim = s.sunBursts;
const stripDom = await page.evaluate(() => ({
  bloom: document.getElementById('d-bloom').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows BLOOM ready/vote/seed/rank',
  /BLOOM 65/.test(stripDom.bloom) && /SUNNY 0/.test(stripDom.vote) &&
  /SEED/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await comment('Vic', 'plant');
await comment('Vic', 'BLOOM'); // moonbloom: bloom spent, gold shooter, SUNNY +5 sun, Vic 10 XP
s = await state();
check('BLOOM at 65 under SUNNY: moonbloom lands, bloom spent, sun +5 claim (minus any burst), gold shooter for Vic, Vic 26 pts/10 XP',
  s.bloomClaims === 1 && s.bloom === 0 && s.sun === sunBeforeClaim + 5 - 5 * (s.sunBursts - burstsBeforeClaim) &&
  s.plants.some(p => p.owner === 'Vic' && p.gold && p.kind === 'shooter') &&
  s.topHeroes.some(h => h.name === 'Vic' && h.points === 26) && s.crew.Vic.xp === 10,
  `claims=${s.bloomClaims} sun=${s.sun} plants=${s.plants.length}`);
await comment('Vic', 'SEED'); // claims golden seed: gold corn cannon, shield
s = await state();
check('SEED claims golden seed: shield up, gold corn cannon for Vic, Vic 25 XP Pea Captain on top',
  s.seedClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  s.plants.some(p => p.owner === 'Vic' && p.gold && p.kind === 'multi') &&
  s.crew.Vic.xp === 25 && s.crew.Vic.rank === 2 && s.topCrew.name === 'Vic',
  `claims=${s.seedClaims} topCrew=${JSON.stringify(s.topCrew)}`);
await page.screenshot({ path: path.join(OUT, '078-feature.png') });

// ---- 5) MOLES x3 distinct vs STOMP x3 ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'hello' },
  { type: 'comment', name: 'Liam', text: 'hello' },
  { type: 'comment', name: 'Maya', text: 'hello' }]); // bloom 9, crew 3
await emit([{ type: 'comment', name: 'Chaos1', text: 'MOLES' },
  { type: 'comment', name: 'Chaos2', text: 'MOLES' },
  { type: 'comment', name: 'Chaos1', text: 'MOLES' }]); // duplicate voice
s = await state();
check('MOLES x2 distinct (duplicate ignored): moles not loose yet at 2/3',
  s.moleVotes === 2 && s.hazards === 0 && s.hazardActive === false, `moleVotes=${s.moleVotes}`);
await comment('Chaos3', 'MOLES');
s = await state();
check('3rd MOLES voice looses the moles: hazard on, STOMP open, caller tally up',
  s.hazardActive === true && s.hazards === 1 && s.stomp === 0 && s.moleVotes === 0 &&
  s.topMoleCaller.name === 'Chaos3',
  `hazards=${s.hazards} stomp=${s.stomp}`);
await comment('Chaos4', 'MOLES'); // active / 20s cooldown
s = await state();
check('MOLES during active hazard is a no-op', s.hazards === 1 && s.moleVotes === 0, `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'L1', text: 'STOMP' },
  { type: 'comment', name: 'L2', text: 'STOMP' },
  { type: 'comment', name: 'L2', text: 'STOMP' }]); // duplicate
s = await state();
check('STOMP x2 distinct (duplicate ignored): moles still chewing at 2/3',
  s.stomp === 2 && s.stompWins === 0 && s.hazardActive === true, `stomp=${s.stomp}`);
await comment('L3', 'STOMP');
s = await state();
check('3rd STOMP stamps molehills flat: +10 bloom, roots hold, stomp crew +5 XP each',
  s.stompWins === 1 && s.stomp === null && s.hazardActive === false &&
  s.bloom === 19 && s.crew.L1.xp === 5,
  `wins=${s.stompWins} bloom=${s.bloom}`);
// hazard screenshot in its own setup (a slow screenshot must not eat the 8s window above)
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'plant' },
  { type: 'comment', name: 'Liam', text: 'zombie' }]);
await emit(['Chaos1', 'Chaos2', 'Chaos3'].map(name => ({ type: 'comment', name, text: 'MOLES' })));
await page.screenshot({ path: path.join(OUT, '078-hazard.png') });

// ---- 6) mole expiry penalty: every plant -15 HP, sun/horde -2 ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'plant' },
  { type: 'comment', name: 'Liam', text: 'zombie' },
  { type: 'comment', name: 'Maya', text: 'hello' }]); // bloom 3; both sides staffed, no AI trickle
await emit(['Chaos1', 'Chaos2', 'Chaos3'].map(name => ({ type: 'comment', name, text: 'MOLES' })));
s = await state();
check('expiry setup: moles chewing, 3 AI plants at 40 HP, sun 3',
  s.hazardActive === true && s.stomp === 0 && s.plants.length === 3 &&
  s.plants.every(p => p.hp === 40) && s.sun === 3,
  `plants=${JSON.stringify(s.plants)} sun=${s.sun}`);
s = await pollUntil(x => x.hazardWins === 1, 56); // 8s window expires uncountered
check('mole expiry: 3 plants chewed to 25 HP, sun 3->1, moles spent',
  s.hazardWins === 1 && s.stomp === null && s.chewed === 3 &&
  s.plants.length === 3 && s.plants.every(p => p.hp === 25) && s.sun === 1,
  `wins=${s.hazardWins} chewed=${s.chewed} sun=${s.sun} plants=${JSON.stringify(s.plants)}`);

// ---- 7) RALLY x3 trailing-contributor comeback ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'plant' },
  { type: 'comment', name: 'Liam', text: 'zombie' }]);
await gift('Ava', 999); // large: champion, bloom 14, Ava 81 pts leads
s = await gift('Liam', 10); // bloom 20, Liam 11 pts trails by 70
check('trailing contributor: RALLY opens for Liam',
  s.rally === 0 && s.rallyTarget === 'Liam' && s.bloom === 20,
  `rally=${s.rally} target=${s.rallyTarget}`);
await emit([{ type: 'comment', name: 'W1', text: 'RALLY' },
  { type: 'comment', name: 'W2', text: 'RALLY' }, { type: 'comment', name: 'W2', text: 'RALLY' }]); // duplicate
s = await state();
check('RALLY x2 distinct (duplicate ignored): still open at 2/3',
  s.rally === 2 && s.rallyWins === 0, `rally=${s.rally}`);
await comment('W3', 'RALLY');
s = await state();
check('3rd RALLY lifts Liam: gold zombie, 41 pts, horde +2, comeback spent, ralliers +10 XP',
  s.rallyWins === 1 && s.rally === null && s.rallyUsed === true && s.horde === 2 &&
  s.zombies.some(z => z.owner === 'Liam' && z.gold) &&
  s.topVillains.some(v => v.name === 'Liam' && v.points === 41) &&
  s.crew.W1.xp === 10 && s.crew.W1.rank === 1,
  `wins=${s.rallyWins} horde=${s.horde} villains=${JSON.stringify(s.topVillains)}`);
await page.screenshot({ path: path.join(OUT, '078-comeback.png') });

// ---- 8) bloom hitting 100 unspent: SCATTER ----
await reset();
await emit(Array.from({ length: 33 }, (_, i) => ({ type: 'comment', name: 'C' + i, text: 'hello' }))); // bloom 99
s = await state();
check('bloom at 99 (BLOOM-window edge), no scatter yet, sun 3',
  s.bloom === 99 && s.overflows === 0 && s.sun === 3, `bloom=${s.bloom} sun=${s.sun}`);
await comment('C99', 'hello'); // plain chat charge +3 = 102 unspent -> scatter
s = await state();
check('bloom hitting 100 unspent: SCATTER, bloom spent, sun 3->0',
  s.overflows === 1 && s.bloom === 0 && s.sun === 0 && s.horde === 0,
  `overflows=${s.overflows} sun=${s.sun}`);

// ---- 9) mole expiry penalty absorbed by golden-seed shield ----
await reset();
await emit([{ type: 'comment', name: 'Ruby', text: 'plant' },
  { type: 'comment', name: 'Liam', text: 'zombie' }]);
await gift('Liam', 10); // bloom 6, Liam 11 pts (keeps rally shut)
for (let i = 0; i < 5; i++) s = await gift('Ruby', 10); // bloom 36, seed pending, Ruby 51 pts
await comment('Vic', 'SEED'); // balance -> villain gold armoured + shield
s = await state();
check('shield setup: seed claimed, shield up, bloom 36, Ruby 25 XP',
  s.shield === true && s.seedClaims === 1 && s.bloom === 36 && s.crew.Ruby.xp === 25 &&
  s.zombies.some(z => z.owner === 'Vic' && z.gold && z.kind === 'armoured'),
  `bloom=${s.bloom} shield=${s.shield}`);
await emit(['Chaos1', 'Chaos2', 'Chaos3'].map(name => ({ type: 'comment', name, text: 'MOLES' })));
s = await state();
check('moles incoming for shield test', s.hazardActive === true && s.stomp === 0, `hazards=${s.hazards}`);
s = await pollUntil(x => x.hazardWins === 1, 56); // 8s window expires uncountered
check('mole expiry: golden shield absorbs it (plant HP/sun hold, shield spent)',
  s.hazardWins === 1 && s.stomp === null && s.shield === false &&
  s.shieldedPenalties === 1 && s.chewed === 0 && s.sun === 3 &&
  s.plants.every(p => p.hp === 40),
  `wins=${s.hazardWins} shielded=${s.shieldedPenalties} chewed=${s.chewed} sun=${s.sun}`);

// ---- 10) Lawn Crew XP persists in localStorage across reload; reset clears it ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ruby 25 XP Pea Captain on top), bloom fresh',
  s.topCrew && s.topCrew.name === 'Ruby' && s.topCrew.xp === 25 && s.topCrew.rank === 'Pea Captain' && s.bloom === 0,
  `topCrew=${JSON.stringify(s.topCrew)} bloom=${s.bloom}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('078-zombie-lawn-crew'));
check('reset clears crew + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 11) round turnover re-arms RALLY; bloom/crew persist ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'plant' },
  { type: 'comment', name: 'Liam', text: 'zombie' }]);
await gift('Ava', 999);
await gift('Liam', 10); // RALLY opens for Liam, bloom 20
await emit(['W1', 'W2', 'W3'].map(name => ({ type: 'comment', name, text: 'RALLY' }))); // spent
s = await state();
check('round-1 setup: RALLY spent for Liam, bloom 20',
  s.rallyUsed === true && s.rallyWins === 1 && s.bloom === 20 && s.round === 1,
  `used=${s.rallyUsed} bloom=${s.bloom}`);
s = await pollUntil(x => x.round >= 2, 128); // planting+battle+ceremony = 26s
check('round turnover: round 2, RALLY re-armed, bloom/crew persist (Ava 20 XP), fresh lawn sun 3',
  s.round === 2 && s.rallyUsed === false && s.rally === null &&
  s.bloom === 20 && s.crew.Ava.xp === 20 && s.sun === 3 && s.plants.length === 3,
  `round=${s.round} bloom=${s.bloom} sun=${s.sun} plants=${s.plants.length}`);
await gift('Ben', 999); // auto-hero champion, Ben 80 pts, bloom 34
await gift('Ben', 10); // Ben 90, Liam trails by 49 — still shut
s = await gift('Ben', 10); // Ben 100, Liam trails by 59 — opens
check('new round: RALLY opens again, this time still for Liam',
  s.rally === 0 && s.rallyTarget === 'Liam' && s.bloom === 46,
  `rally=${s.rally} target=${s.rallyTarget} bloom=${s.bloom}`);

// ---- 12) flood ----
await reset();
const flood = [];
const texts = ['plant', 'zombie', 'SUNNY', 'FOGGY', 'BLOOM', 'MOLES', 'STOMP', 'RALLY', 'SEED', 'hello'];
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
check('flood survived, caps hold, depth state sane (bloom 59, votes 2-2, moles 2/3, 8 crew, lawn populated)',
  s.totalGifts === 3 && s.bloom === 59 && s.bloomClaims === 0 && s.overflows === 0 &&
  s.goldenPending === 0 && Object.keys(s.crew).length === 8 &&
  s.mode === null && s.sunnyVotes === 2 && s.foggyVotes === 2 &&
  s.hazards === 0 && s.moleVotes === 2 && s.plants.length + s.zombies.length >= 8 && s.sun === 13 - 5 * s.sunBursts,
  `gifts=${s.totalGifts} bloom=${s.bloom} crew=${Object.keys(s.crew).length} plants=${s.plants.length} sun=${s.sun} votes=${s.sunnyVotes}-${s.foggyVotes} moleVotes=${s.moleVotes}`);
await page.screenshot({ path: path.join(OUT, '078-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '078-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-078: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
