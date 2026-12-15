// Depth proof for 088-viewer-town: node tests/depth-088.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (crane-charge BUILD claim 60-99 +15 growth/decoration/city
// fill / 100 power outage floored at earned tiers, GARDEN/MARKET first-to-3
// town vote with real comment+2 and gift city+5 effects, STORM x3 distinct
// vs SHELTER x3 + expiry decoration strip, LIFT x3 smallest-house comeback
// re-armed per city goal in the endless loop, GOLDEN KEY every 5 gifts
// +shield, Citizen XP ranks persisted in localStorage), normal claim/
// comment-cooldown/like-remainder/gift-tier/share/follow/join flow and the
// city-goal rotation + tier-banner queue unchanged (depth words intercepted
// before claim/growth and never claim a plot themselves; only a successful
// BUILD/KEY benefit claims via addGrowth), 0 pageerrors, screenshots
// tests/screenshots/depth/088-*.png. Exact accounting uses sync before/after
// snapshots (AI trickle needs 8s idle; hazard expiry waits are the 8s
// counter window).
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
const URL1 = `http://127.0.0.1:${port}/games/088-viewer-town/?sim=1`;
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
const reset = async () => { await page.evaluate(() => window.__tiklive.reset()); await page.waitForTimeout(250); };
async function pollUntil(fn, maxTicks = 56, tickMs = 250) {
  let s = await state();
  for (let i = 0; i < maxTicks && !fn(s); i++) { await page.waitForTimeout(tickMs); s = await state(); }
  return s;
}
// emit + read before/after in one JS turn so landing/auto-dig cannot interleave
const emitAround = evs => page.evaluate((list) => {
  const before = window.__tiklive.state();
  for (const e of list) window.TikLive.emit({ ...e, viewer: { name: e.name, photoUrl: '' } });
  return { before, after: window.__tiklive.state() };
}, evs);
const house = (st, name) => st.houses.find(h => h.name === name) || null;


// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: 4 AI houses, crane 0, no votes/mode/storm/lift/key/shield/crew, periodic storm armed, city 0/100',
  s.houseCount === 4 && s.charge === 0 && s.buildClaims === 0 && s.gardenVotes === 0 &&
  s.marketVotes === 0 && s.townMode === null && s.goldenPending === 0 && s.lift === null &&
  s.shield === false && s.stormVotes === 0 && s.topCrew === null && s.cityGrowth === 0 &&
  s.nextGoal === 100 && s.eventsFired === 0 && s.bannerQueue === 0 &&
  s.hazards === 0 && s.hazardInMs > 0 && s.hazardInMs <= 50000 &&
  house(s, '🤖 Mayor Mia').growth === 65 && house(s, '🤖 Mayor Mia').tier === 3,
  `charge=${s.charge} mode=${s.townMode} hazardInMs=${s.hazardInMs} houses=${s.houseCount}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#vt-header'),
    scene: r('#vt-scene'), cta: document.getElementById('vt-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above scene, scene 1006px (unchanged)',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1005 && rects.scene.height <= 1007,
  JSON.stringify(rects));
check('CTA teaches BUILD/SHELTER/KEY', /BUILD/.test(rects.cta) && /SHELTER/.test(rects.cta) && /KEY/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '088-idle.png') });

// ---- 2) inactive depth words claim no plot; normal flow exact ----
await reset();
let r = await emitAround([
  { type: 'comment', name: 'Cleo', text: 'SHELTER' },
  { type: 'comment', name: 'Dan', text: 'LIFT' },
  { type: 'comment', name: 'Eve', text: 'KEY' },
]); // nothing active: no plot, no charge, no XP, no city growth
s = r.after;
check('SHELTER/LIFT/KEY with nothing active: no plot claimed, no charge/XP/city',
  s.houseCount === 4 && !house(s, 'Cleo') && !house(s, 'Dan') && !house(s, 'Eve') &&
  s.charge === 0 && s.cityGrowth === 0 && s.shelterWins === 0 && s.liftWins === 0 &&
  s.keyClaims === 0 && !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve,
  `houses=${s.houseCount} charge=${s.charge} city=${s.cityGrowth}`);
r = await emitAround([{ type: 'comment', name: 'Hank', text: 'build please' }]); // not exact-match
s = r.after;
check('"build please" is not a command: claims plot +1 growth, crane 3, 1 XP, no claim',
  house(s, 'Hank').growth === 1 && house(s, 'Hank').tier === 0 && s.cityGrowth === 1 &&
  s.charge === 3 && s.buildClaims === 0 && s.crew.Hank.xp === 1,
  `growth=${house(s, 'Hank').growth} charge=${s.charge}`);
await reset();
r = await emitAround([
  { type: 'join', name: 'Ava' },                          // claims gecekondu, welcome banner
  { type: 'join', name: 'Ava' },                          // already in: no second banner
  { type: 'comment', name: 'Ava', text: 'my house!' },    // +1, crane 3
  { type: 'comment', name: 'Ava', text: 'again!' },       // 2s rate-limited: nothing
  { type: 'like', name: 'Liam', count: 5 },               // claims, remainder 5, +0
  { type: 'like', name: 'Liam', count: 5 },               // batch of 10: +1
]);
s = r.after;
check('join claims once + welcome banner queued, comment 2s limit, like remainder carries: Ava 1, Liam 1, city 2, crane 4 (chat 3 + like batch 1)',
  s.houseCount === 6 && house(s, 'Ava').growth === 1 && house(s, 'Liam').growth === 1 &&
  s.cityGrowth === 2 && s.charge === 4 && s.bannerQueue === 1 && s.crew.Ava.xp === 1 && !s.crew.Liam,
  `houses=${s.houseCount} city=${s.cityGrowth} charge=${s.charge} banners=${s.bannerQueue}`);
await reset();
r = await emitAround([
  { type: 'comment', name: 'Ava', text: 'my house!!' },   // +1, crane 3 (unique text: engine dedupes repeats <1.2s)
  { type: 'comment', name: 'Liam', text: 'me too!' },      // +1, crane 6
  { type: 'like', name: 'Ava', count: 10 },               // +1, crane 7
  { type: 'gift', name: 'Liam', coins: 10 },              // small +10 cottage, crane 13
  { type: 'gift', name: 'Maya', coins: 199 },             // medium +30 house +deco, crane 23
  { type: 'share', name: 'Liam' },                        // +5, crane 28
  { type: 'follow', name: 'Ethan' },                      // cottage 10 gold, crane 33
]);
s = r.after;
check('comment/like/small/medium+deco/share/follow-cottage unchanged: growth/city 58/crane 33 exact, 3 banners queued in order',
  house(s, 'Ava').growth === 2 && house(s, 'Liam').growth === 16 && house(s, 'Liam').tier === 1 &&
  house(s, 'Maya').growth === 30 && house(s, 'Maya').tier === 2 && house(s, 'Maya').decorations === 1 &&
  house(s, 'Ethan').growth === 10 && house(s, 'Ethan').tier === 1 && house(s, 'Ethan').gold === true &&
  s.houseCount === 8 && s.cityGrowth === 58 && s.charge === 33 && s.bannerQueue === 3 &&
  s.crew.Liam.xp === 9 && s.crew.Maya.xp === 8 && s.crew.Ethan.xp === 5,
  `city=${s.cityGrowth} charge=${s.charge} banners=${s.bannerQueue}`);
r = await emitAround([{ type: 'gift', name: 'Noah', coins: 999 }]); // large: +100 then tier jump
s = r.after;
check('large gift unchanged: Noah 110 Tower, city 168 fires goal 100 sky parade, next 300, crane 47, LIFT opens on smallest (Ava)',
  house(s, 'Noah').growth === 110 && house(s, 'Noah').tier === 4 &&
  s.cityGrowth === 168 && s.eventsFired === 1 && s.goalIndex === 1 && s.nextGoal === 300 &&
  s.activeEvent === 'parade' && s.lastEvent.type === 'parade' && s.lastEvent.goal === 100 &&
  s.charge === 47 && s.crew.Noah.xp === 20 && s.bannerQueue === r.before.bannerQueue + 1 &&
  s.lift === 0 && s.liftTarget === 'Ava',
  `city=${s.cityGrowth} charge=${s.charge} lift=${s.lift}->${s.liftTarget}`);
await reset();
r = await emitAround([
  { type: 'gift', name: 'Ava', coins: 10 },    // 10 cottage
  { type: 'gift', name: 'Ava', coins: 199 },   // 40 house +deco
  { type: 'gift', name: 'Ava', coins: 199 },   // 70 apartment +deco
  { type: 'gift', name: 'Ava', coins: 199 },   // 100 apartment +deco
  { type: 'gift', name: 'Ava', coins: 10 },    // 110 tower
  { type: 'gift', name: 'Ava', coins: 999 },   // 210 landmark (no jump past top)
]);
s = r.after;
check('tier ladder exact 10/30/60/110/180: Ava 210 Landmark, 3 decorations, city 210, crane 56, 5 tier banners queued',
  house(s, 'Ava').growth === 210 && house(s, 'Ava').tier === 5 &&
  house(s, 'Ava').tierName === 'Landmark' && house(s, 'Ava').decorations === 3 &&
  s.cityGrowth === 210 && s.eventsFired === 1 && s.charge === 56 &&
  s.bannerQueue === 5 && s.crew.Ava.xp === 54 && s.crew.Ava.rank === 3,
  `growth=${house(s, 'Ava').growth} city=${s.cityGrowth} charge=${s.charge} banners=${s.bannerQueue}`);

// ---- 3) GARDEN/MARKET town vote: switchable, first to 3, both effects real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'GARDEN' },
  { type: 'comment', name: 'Ben', text: 'market' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'GARDEN' }]);
s = await state();
check('GARDEN leading 2-1 but under 3: no town mode, voters +2 XP, no plot/charge/city',
  s.townMode === null && s.gardenVotes === 2 && s.marketVotes === 1 && s.crew.Ava.xp === 2 &&
  s.charge === 0 && s.cityGrowth === 0 && s.houseCount === 4 && !house(s, 'Ava'),
  `mode=${s.townMode} votes=${s.gardenVotes}-${s.marketVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'MARKET' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'MARKET' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no mode, no double XP',
  s.townMode === null && s.gardenVotes === 1 && s.marketVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.gardenVotes}-${s.marketVotes}`);
await emit([{ type: 'comment', name: 'Dave', text: 'MARKET' }]); // third market vote
s = await state();
check('first to 3: MARKET town for ~45s, votes reset, Dave claimed no plot',
  s.townMode === 'market' && s.gardenVotes === 0 && s.marketVotes === 0 &&
  s.modeRemainingMs > 40000 && !house(s, 'Dave'),
  `mode=${s.townMode} remaining=${s.modeRemainingMs}`);
r = await emitAround([{ type: 'gift', name: 'Frank', coins: 10 },
  { type: 'comment', name: 'Frank', text: 'open for business' }]);
s = r.after;
check('MARKET effect: small gift +10 house and city 15 (+5 extra), comment still +1 (city 16), crane 9',
  house(s, 'Frank').growth === 11 && s.cityGrowth === 16 && s.charge === 9 &&
  s.giftsSeen === 1 && s.crew.Frank.xp === 6,
  `growth=${house(s, 'Frank').growth} city=${s.cityGrowth} charge=${s.charge}`);
await emit([{ type: 'comment', name: 'Ivy', text: 'GARDEN' },
  { type: 'comment', name: 'Jack', text: 'GARDEN' }, { type: 'comment', name: 'Kim', text: 'GARDEN' }]);
s = await state();
check('fresh vote first to 3: GARDEN town replaces MARKET', s.townMode === 'garden' && s.modeRemainingMs > 40000,
  `mode=${s.townMode}`);
r = await emitAround([{ type: 'comment', name: 'Grace', text: 'planting!' },
  { type: 'like', name: 'Grace', count: 10 }]);
s = r.after;
check('GARDEN effect: comment grows +2 (like still +1), Grace 3, city 19, crane 13',
  house(s, 'Grace').growth === 3 && s.cityGrowth === 19 && s.charge === 13,
  `growth=${house(s, 'Grace').growth} city=${s.cityGrowth} charge=${s.charge}`);

// ---- 4) BUILD pump, GOLDEN KEY at 5th gift, crane to 61, claim ----
await reset();
await comment('Mia', 'BUILD'); // under 60: pumps crane +6, no plot/XP
s = await state();
check('BUILD under 60 pumps crane: charge 6, no claim, no plot/XP/city',
  s.charge === 6 && s.buildClaims === 0 && s.houseCount === 4 && !house(s, 'Mia') &&
  !s.crew.Mia && s.cityGrowth === 0,
  `charge=${s.charge}`);
r = await emitAround(['Ava', 'Liam', 'Noah', 'Ethan', 'Ruby'].map(name => ({ type: 'gift', name, coins: 10 })));
s = r.after;
check('5 small gifts: each cottage 10, city 50, crane 36, GOLDEN KEY pending',
  s.cityGrowth === 50 && s.charge === 36 && s.giftsSeen === 5 && s.goldenPending === 1 &&
  s.houseCount === 9 && house(s, 'Ruby').growth === 10,
  `city=${s.cityGrowth} charge=${s.charge} golden=${s.goldenPending}`);
r = await emitAround([{ type: 'comment', name: 'Vic', text: 'KEY' }]);
s = r.after;
check('KEY claims golden key: Vic +10 cottage gold sign, shield up, city 60, 15 XP Neighbor on top',
  s.keyClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  house(s, 'Vic').growth === 10 && house(s, 'Vic').gold === true && s.cityGrowth === 60 &&
  s.crew.Vic.xp === 15 && s.crew.Vic.rank === 1 && s.topCrew.name === 'Vic',
  `city=${s.cityGrowth} topCrew=${JSON.stringify(s.topCrew)}`);
r = await emitAround([
  { type: 'share', name: 'Ava' },        // +5 growth, crane 41
  { type: 'follow', name: 'Liam' },      // gold sign (already cottage), crane 46
  { type: 'comment', name: 'Heidi', text: 'hello town' }, // +1, crane 49
  { type: 'comment', name: 'Nina', text: 'BUILD' },       // pump 55, no plot
  { type: 'comment', name: 'Omar', text: 'BUILD' },       // pump 61 (BUILD window), no plot
]);
s = r.after;
check('share/follow/chat/pumps charge crane to 61, city 66, pumpers claim no plot',
  s.charge === 61 && s.cityGrowth === 66 && house(s, 'Ava').growth === 15 &&
  house(s, 'Liam').gold === true && !house(s, 'Nina') && !house(s, 'Omar'),
  `charge=${s.charge} city=${s.cityGrowth} houses=${s.houseCount}`);
const stripDom = await page.evaluate(() => ({
  build: document.getElementById('d-build').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows BUILD ready/vote/context/rank',
  /BUILD 61/.test(stripDom.build) && /GARDEN 0/.test(stripDom.vote) &&
  /shield/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '088-feature.png') });
r = await emitAround([{ type: 'comment', name: 'Vic', text: 'BUILD' }]); // claim at 61
s = r.after;
check('BUILD at 61: surge Vic 10->25 +decoration, city 66->81, crane spent, Vic 25 XP',
  s.buildClaims === 1 && s.charge === 0 && house(s, 'Vic').growth === 25 &&
  house(s, 'Vic').decorations === 1 && s.cityGrowth === 81 && s.crew.Vic.xp === 25,
  `growth=${house(s, 'Vic').growth} city=${s.cityGrowth} charge=${s.charge}`);
// exact claim at 60 by a brand-new viewer: benefit claims the plot
await reset();
await emit(Array.from({ length: 10 }, (_, i) => ({ type: 'comment', name: 'Pump' + i, text: 'BUILD' })));
s = await state();
check('ten pumps charge crane to exactly 60, no plots/XP/city',
  s.charge === 60 && s.houseCount === 4 && s.cityGrowth === 0 && Object.keys(s.crew).length === 0,
  `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Vince', text: 'BUILD' }]);
s = r.after;
check('BUILD claim at exactly 60 by new viewer: plot claimed at 15 cottage +decoration, city 15, crane spent, 10 XP',
  s.buildClaims === 1 && s.charge === 0 && house(s, 'Vince').growth === 15 &&
  house(s, 'Vince').tier === 1 && house(s, 'Vince').decorations === 1 &&
  s.cityGrowth === 15 && s.crew.Vince.xp === 10,
  `growth=${house(s, 'Vince').growth} city=${s.cityGrowth}`);

// ---- 5) STORM x3 distinct vs SHELTER x3 ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'my house!' },
  { type: 'comment', name: 'Liam', text: 'me too' },
  { type: 'comment', name: 'Maya', text: 'grow!' }]); // crane 9, city 3
await emit([{ type: 'comment', name: 'Chaos1', text: 'STORM' },
  { type: 'comment', name: 'Chaos2', text: 'STORM' },
  { type: 'comment', name: 'Chaos1', text: 'STORM' }]); // duplicate chanter
s = await state();
check('STORM x2 distinct (duplicate ignored): chant at 2/3, no storm, chanters no plot/XP',
  s.stormVotes === 2 && s.hazards === 0 && s.hazardActive === false && !s.crew.Chaos1 &&
  !house(s, 'Chaos1'),
  `storm=${s.stormVotes}`);
await comment('Chaos3', 'STORM'); // 3rd distinct chanter summons it
s = await state();
check('3rd STORM starts the storm: hazard on, SHELTER open, chant reset',
  s.hazardActive === true && s.hazards === 1 && s.shelter === 0 && s.stormVotes === 0,
  `hazards=${s.hazards} shelter=${s.shelter}`);
await comment('Chaos4', 'STORM'); // active / 20s cooldown
s = await state();
check('STORM inside cooldown is a no-op', s.hazards === 1 && s.stormVotes === 0, `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'L1', text: 'SHELTER' },
  { type: 'comment', name: 'L2', text: 'SHELTER' },
  { type: 'comment', name: 'L2', text: 'SHELTER' }]); // duplicate
s = await state();
check('SHELTER x2 distinct (duplicate ignored): storm still on at 2/3, no plots from SHELTER',
  s.shelter === 2 && s.shelterWins === 0 && s.hazardActive === true && !house(s, 'L1'),
  `shelter=${s.shelter}`);
await comment('L3', 'SHELTER');
s = await state();
check('3rd SHELTER shelters the town: +10 crane (9->19), storm spent, shelterers +5 XP, growth untouched',
  s.shelterWins === 1 && s.shelter === null && s.hazardActive === false &&
  s.charge === 19 && s.crew.L1.xp === 5 && s.cityGrowth === 3,
  `wins=${s.shelterWins} charge=${s.charge}`);
// hazard screenshot in its own setup (a slow screenshot must not eat the 8s window above)
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'storm coming?' },
  { type: 'comment', name: 'Liam', text: 'windy!' },
  { type: 'comment', name: 'Maya', text: 'hold on!' }]); // unique texts: engine dedupes repeats <1.2s
await emit(['Gale1', 'Gale2', 'Gale3'].map(name => ({ type: 'comment', name, text: 'STORM' })));
s = await pollUntil(x => x.hazardActive && x.shelter === 0, 20, 100);
await page.waitForTimeout(300);
const hazardChip = await page.evaluate(() => document.getElementById('d-context').textContent);
check('hazard strip chip shows SHELTER 0/3 for the screenshot', /SHELTER 0\/3/.test(hazardChip), hazardChip);
await page.screenshot({ path: path.join(OUT, '088-hazard.png') });

// ---- 6) storm expiry penalty: decoration strip + charge -15 ----
await reset();
await emit([{ type: 'gift', name: 'Maya', coins: 199 },   // 30 +deco, city 30, crane 10
  { type: 'gift', name: 'Ruby', coins: 199 },             // 30 +deco, city 60, crane 20
  { type: 'gift', name: 'Ava', coins: 10 }]);             // 10, city 70, crane 26
s = await state();
check('expiry setup: crane 26, city 70, Maya/Ruby decorated',
  s.charge === 26 && s.cityGrowth === 70 && house(s, 'Maya').decorations === 1,
  `charge=${s.charge} city=${s.cityGrowth}`);
await emit(['Chaos1', 'Chaos2', 'Chaos3'].map(name => ({ type: 'comment', name, text: 'STORM' })));
s = await state();
check('storm incoming for expiry test', s.hazardActive === true && s.shelter === 0, `hazards=${s.hazards}`);
s = await pollUntil(x => x.hazardWins === 1, 56); // 8s window expires uncountered
check('storm expiry: bite strips 1 decoration per decorated house (AI too), crane 26->11, growth/tiers safe (city 70 + possible AI trickle +2 at the 8s idle mark)',
  s.hazardWins === 1 && s.shelter === null && s.charge === 11 && s.cityGrowth >= 70 && s.cityGrowth <= 72 &&
  house(s, 'Maya').decorations === 0 && house(s, 'Ruby').decorations === 0 &&
  house(s, '🤖 Gardener Gia').decorations === 2 && house(s, '🤖 Mayor Mia').decorations === 1 &&
  house(s, 'Maya').growth === 30 && house(s, 'Maya').tier === 2,
  `wins=${s.hazardWins} charge=${s.charge} city=${s.cityGrowth}`);

// ---- 7) LIFT x3 smallest-house comeback; re-arms per city goal (endless) ----
await reset();
await emit([{ type: 'gift', name: 'Noah', coins: 999 },   // 110 tower, city 110 parade, crane 14
  { type: 'comment', name: 'Ava', text: 'tiny house' },   // 1, city 111, crane 17
  { type: 'comment', name: 'Liam', text: 'me too' }]);    // 1, city 112, crane 20; gap 109
s = await state();
check('smallest human 109 behind biggest: LIFT comeback opens locked on Ava',
  s.lift === 0 && s.liftTarget === 'Ava' && s.liftUsed === false && s.cityGrowth === 112,
  `lift=${s.lift}->${s.liftTarget} city=${s.cityGrowth}`);
r = await emitAround([
  { type: 'comment', name: 'W1', text: 'LIFT' },
  { type: 'comment', name: 'W2', text: 'LIFT' },
  { type: 'comment', name: 'W2', text: 'LIFT' }, // duplicate ignored
  { type: 'comment', name: 'W3', text: 'LIFT' },
]);
s = r.after;
check('3rd LIFT lifts Ava 1->21 cottage +decoration, city 132, voters 10 XP/no plot, comeback spent, 1 tier banner queued',
  s.liftWins === 1 && s.lift === null && s.liftUsed === true &&
  house(s, 'Ava').growth === 21 && house(s, 'Ava').tier === 1 && house(s, 'Ava').decorations === 1 &&
  s.cityGrowth === 132 && s.crew.W1.xp === 10 && !house(s, 'W1') &&
  s.bannerQueue === r.before.bannerQueue + 1,
  `wins=${s.liftWins} growth=${house(s, 'Ava').growth} city=${s.cityGrowth} banners=${r.before.bannerQueue}->${s.bannerQueue}`);
await page.screenshot({ path: path.join(OUT, '088-comeback.png') });
await page.waitForTimeout(400); // interval watch must not re-open it before the next goal
r = await emitAround([{ type: 'comment', name: 'W4', text: 'LIFT' }]);
check('LIFT spent until the next city goal: still closed, no-op (gap still 109 via Liam)',
  r.after.liftWins === 1 && r.after.lift === null && r.after.liftUsed === true &&
  house(r.after, 'Liam').growth === 1, `wins=${r.after.liftWins} lift=${r.after.lift}`);
r = await emitAround([
  { type: 'gift', name: 'Maya', coins: 999 },   // 110, city 242, crane 34
  { type: 'gift', name: 'Ethan', coins: 999 },  // 110, city 352: goal 300 decorations fires, crane 48
]);
s = r.after;
check('city goal 300 (decorations) re-arms LIFT: reopened locked on Liam, endless loop, no reset',
  s.cityGrowth === 352 && s.eventsFired === 2 && s.lastEvent.type === 'decorations' &&
  s.lastEvent.goal === 300 && s.nextGoal === 600 && s.charge === 48 &&
  s.lift === 0 && s.liftTarget === 'Liam' && s.liftUsed === false && s.houseCount === 9,
  `city=${s.cityGrowth} events=${s.eventsFired} lift=${s.lift}->${s.liftTarget}`);
r = await emitAround([
  { type: 'gift', name: 'Ruby', coins: 999 },                    // 110, city 462, crane 62
  { type: 'comment', name: 'Ruby', text: 'BUILD' },              // surge +15: 125 +deco, city 477, crane 0
  { type: 'gift', name: 'Sara', coins: 999 },                    // 110, city 587, crane 14
  { type: 'gift', name: 'Tom', coins: 999 },                     // 110, city 697: goal 600 rush hour, crane 28
]);
s = r.after;
check('goal rotation completes parade->decorations->rush (600), goals keep doubling (next 1200), town never resets',
  s.cityGrowth === 697 && s.eventsFired === 3 && s.lastEvent.type === 'rush' &&
  s.lastEvent.goal === 600 && s.activeEvent === 'rush' && s.nextGoal === 1200 &&
  s.charge === 28 && house(s, 'Ruby').growth === 125 && s.houseCount === 12,
  `city=${s.cityGrowth} events=${s.eventsFired} next=${s.nextGoal} charge=${s.charge}`);

// ---- 8) crane hitting 100 unspent: POWER OUTAGE floored at earned tiers ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'my house!' },
  { type: 'comment', name: 'Liam', text: 'me too' },
  { type: 'comment', name: 'Maya', text: 'grow!' }]); // crane 9, city 3
await emit(Array.from({ length: 7 }, (_, i) => ({ type: 'comment', name: 'Pump' + i, text: 'BUILD' }))); // crane 51
r = await emitAround(Array.from({ length: 16 }, (_, i) =>
  ({ type: 'comment', name: 'Chat' + i, text: 'hello town' }))); // crane 99, city 19, 23 houses
s = r.after;
check('crane at 99 (BUILD-window edge), no outage yet, 23 houses',
  s.charge === 99 && s.overflows === 0 && s.cityGrowth === 19 && s.houseCount === 23,
  `charge=${s.charge} city=${s.cityGrowth} houses=${s.houseCount}`);
r = await emitAround([{ type: 'like', name: 'Grace', count: 20 }]); // Grace +2, crane +2 = 101 unspent -> outage
s = r.after;
check('crane hitting 100 unspent: OUTAGE trims 5/house floored at tier (Mayor 65->60 t3, Ben 35->30 t2, Gia 12->10 t1, shanties ->0), city floored 0, no house deleted, no tier banner',
  s.overflows === 1 && s.charge === 0 && s.houseCount === 24 && s.cityGrowth === 0 &&
  house(s, '🤖 Mayor Mia').growth === 60 && house(s, '🤖 Mayor Mia').tier === 3 &&
  house(s, '🤖 Builder Ben').growth === 30 && house(s, '🤖 Builder Ben').tier === 2 &&
  house(s, '🤖 Gardener Gia').growth === 10 && house(s, '🤖 Gardener Gia').tier === 1 &&
  house(s, '🤖 Tiny Tim').growth === 0 && house(s, 'Ava').growth === 0 &&
  house(s, 'Grace').growth === 0 && s.bannerQueue === 0,
  `overflows=${s.overflows} city=${s.cityGrowth} houses=${s.houseCount} banners=${s.bannerQueue}`);

// ---- 9) outage absorbed by golden-key shield; XP persists ----
await reset();
await emit(Array.from({ length: 5 }, () => ({ type: 'gift', name: 'Ruby', coins: 10 }))); // Ruby 50, city 50, crane 30, key pending
await comment('Vic', 'KEY'); // shield up, Vic 10 gold, city 60
s = await state();
check('shield setup: key claimed, shield up, crane 30, Ruby 25 XP',
  s.shield === true && s.keyClaims === 1 && s.charge === 30 && s.crew.Ruby.xp === 25 &&
  house(s, 'Ruby').growth === 50 && s.cityGrowth === 60,
  `charge=${s.charge} shield=${s.shield} city=${s.cityGrowth}`);
await emit(Array.from({ length: 5 }, (_, i) => ({ type: 'comment', name: 'ShieldPump' + i, text: 'BUILD' }))); // crane 60 (stop: next BUILD would claim)
await emit(Array.from({ length: 12 }, (_, i) => ({ type: 'comment', name: 'ShieldChat' + i, text: 'hello town ' + i }))); // crane 96, city 72
await emit([{ type: 'comment', name: 'Heidi', text: 'hello town!' }]); // crane 99, city 73
r = await emitAround([{ type: 'like', name: 'Ivan', count: 20 }]); // Ivan +2, crane 101 -> outage, shielded
s = r.after;
check('outage: golden shield absorbs it (shield spent, growth/city/decorations untouched)',
  s.overflows === 1 && s.charge === 0 && s.shield === false && s.shieldedPenalties === 1 &&
  house(s, 'Ruby').growth === 50 && house(s, 'Vic').growth === 10 &&
  house(s, 'Heidi').growth === 1 && house(s, 'Ivan').growth === 2 &&
  s.cityGrowth === 75 && house(s, '🤖 Gardener Gia').decorations === 3,
  `overflows=${s.overflows} shielded=${s.shieldedPenalties} city=${s.cityGrowth}`);
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ruby 25 XP Builder on top), crane fresh',
  s.topCrew && s.topCrew.name === 'Ruby' && s.topCrew.xp === 25 && s.topCrew.rank === 'Builder' && s.charge === 0,
  `topCrew=${JSON.stringify(s.topCrew)} charge=${s.charge}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('088-viewer-town-crew'));
check('reset clears crew + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 10) flood ----
await reset();
const flood = [];
const texts = ['hello', 'BUILD', 'GARDEN', 'MARKET', 'STORM', 'SHELTER', 'LIFT', 'KEY', 'town', 'grow'];
for (let i = 0; i < 20; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: texts[i % texts.length] });
await emit(flood); // 6 plain (+18 crane, city 6) + 2 pumps (+12) = 30; votes 2-2; storm chant 2
await emit([{ type: 'gift', name: 'Fan0', coins: 10 }]);   // Fan0 11, city 16, crane 36
await emit([{ type: 'gift', name: 'Fan2', coins: 199 }]);  // Fan2 30 +deco, city 46, crane 46
await emit([{ type: 'gift', name: 'Fan5', coins: 999 }]);  // Fan5 110, city 156 parade, crane 60, LIFT opens
await emit([{ type: 'like', name: 'Fan0', count: 100 }]);  // Fan0 21, city 166, crane 70
await emit([{ type: 'share', name: 'Fan0' }]);             // Fan0 26, city 171, crane 75
await emit([{ type: 'follow', name: 'Fan2' }]);            // gold sign, crane 80
await page.waitForTimeout(400);
s = await state();
check('flood survived, depth state sane (crane 80, votes 2-2, STORM chant 2/3, LIFT open on Fan8, no key yet)',
  s.totalGifts === 3 && s.charge === 80 && s.buildClaims === 0 && s.overflows === 0 &&
  s.goldenPending === 0 && Object.keys(s.crew).length === 11 && s.houseCount === 12 &&
  s.townMode === null && s.gardenVotes === 2 && s.marketVotes === 2 &&
  s.hazards === 0 && s.stormVotes === 2 && s.lift === 0 && s.liftTarget === 'Fan8' &&
  s.cityGrowth === 171 && s.eventsFired === 1 &&
  house(s, 'Fan5').growth === 110 && house(s, 'Fan2').growth === 30 && house(s, 'Fan0').growth === 26,
  `gifts=${s.totalGifts} charge=${s.charge} crew=${Object.keys(s.crew).length} votes=${s.gardenVotes}-${s.marketVotes} storm=${s.stormVotes} city=${s.cityGrowth} houses=${s.houseCount}`);
await page.screenshot({ path: path.join(OUT, '088-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '088-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-088: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
