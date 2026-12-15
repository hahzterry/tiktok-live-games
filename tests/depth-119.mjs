// Depth proof for 119-myas-ice-cream-cart: node tests/depth-119.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (CHURN soft-serve charge claim 60-99 = +8 scoops, freeze
// refilled, prominent queue spot; 100 BRAIN FREEZE drains freeze floored at
// 20, scoops/board/queue/combo safe; SUNNY/SHADE first-to-3 pitch vote —
// SUNNY share +1, SHADE flavour +1 + freeze x2; SEAGULL raid chant x3 vs
// SHOO x3 + expiry bite; REFILL x3 weakest-scooper comeback once per stage,
// re-armed on level-up; golden SUNDAE every 5 gifts + shield; Scoop Crew XP
// ranks persisted in localStorage), flavour/!command/share/follow/like/gift
// core unchanged (depth words exact-match intercepted BEFORE !commands and
// flavour substring matching and none contains a flavour name, so a depth
// word never sells a scoop, fires a command or joins the queue by itself),
// 0 pageerrors, screenshots tests/screenshots/depth/119-*.png.
// Exact accounting uses sync before/after snapshots so ticks cannot interleave.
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
const URL1 = `http://127.0.0.1:${port}/games/119-myas-ice-cream-cart/?sim=1`;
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
const reset = async () => { await page.evaluate(() => window.__tiklive.reset()); await page.waitForTimeout(250); };
async function pollUntil(fn, maxTicks = 80, tickMs = 250) {
  let s = await state();
  for (let i = 0; i < maxTicks && !fn(s); i++) { await page.waitForTimeout(tickMs); s = await state(); }
  return s;
}
const emitAround = evs => page.evaluate((list) => {
  const before = window.__tiklive.state();
  for (const e of list) window.TikLive.emit({ ...e, viewer: { name: e.name, photoUrl: '' } });
  return { before, after: window.__tiklive.state() };
}, evs);
const pumps = (n, pfx) => Array.from({ length: n }, (_, i) => ({ type: 'comment', name: pfx + i, text: 'CHURN' }));
// charge to exactly 99 without a CHURN claim (it would claim at >=60):
// 9 pumps 54 + 9 follows 45, no scoops sold
const to99 = pfx => [...pumps(9, pfx),
  ...Array.from({ length: 9 }, (_, i) => ({ type: 'follow', name: pfx + 'Fan' + i }))];
const FLAVOURS = ['strawberry', 'mango', 'chocolate', 'vanilla', 'mint',
  'pistachio', 'blueberry', 'lemon', 'coconut', 'caramel'];
const nonFeatured = s => FLAVOURS.find(f => f !== s.featuredFlavour);

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: charge 0, no votes/mode/hazard/comeback/sundae/shield/XP, periodic raid armed, scoops 0',
  s.charge === 0 && s.churnClaims === 0 && s.sunnyVotes === 0 && s.shadeVotes === 0 &&
  s.mode === null && s.sundaePending === 0 && s.comeback === null && s.shield === false &&
  s.chantVotes === 0 && s.topFan === null && s.hazards === 0 &&
  s.hazardInMs > 0 && s.hazardInMs <= 50000 &&
  s.depthDelta.shareBonus === 0 && s.depthDelta.flavourBonus === 0 && s.depthDelta.freezeMult === 1 &&
  s.scoops === 0 && s.level === 1,
  `charge=${s.charge} mode=${s.mode} hazardInMs=${s.hazardInMs}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#ic-header'), scene: r('#ic-scene'),
    churn: document.getElementById('d-churn').textContent,
    vote: document.getElementById('d-vote').textContent,
    context: document.getElementById('d-context').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE 48px row, below header, above scene, scene 1168px (unchanged)',
  rects.strip.height === 48 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1167 && rects.scene.height <= 1169,
  JSON.stringify(rects));
check('strip teaches CHURN/SUNNY/SHADE/SUNDAE',
  /CHURN|churn/.test(rects.churn) && /SUNNY/.test(rects.vote) && /SHADE/.test(rects.vote) &&
  /sundae/.test(rects.context), JSON.stringify(rects));
await page.screenshot({ path: path.join(OUT, '119-idle.png') });

// ---- 2) inactive depth words sell/queue nothing; core unchanged ----
await reset();
let r = await emitAround([
  { type: 'comment', name: 'Cleo', text: 'SHOO' },
  { type: 'comment', name: 'Dan', text: 'REFILL' },
  { type: 'comment', name: 'Eve', text: 'SUNDAE' },
]);
s = r.after;
check('SHOO/REFILL/SUNDAE with nothing active: no sale, no queue, no charge/XP/shield',
  s.scoops === 0 && s.queue.length === 0 && s.charge === 0 && s.shooWins === 0 &&
  s.comebackWins === 0 && s.sundaeClaims === 0 &&
  !s.fanXP.Cleo && !s.fanXP.Dan && !s.fanXP.Eve,
  `scoops=${s.scoops} queue=${s.queue} charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Hank', text: 'churn please' }]); // not exact-match
s = r.after;
check('"churn please" is not a command: plain chat charge +3, 1 XP, joins queue, no sale',
  s.charge === 3 && s.churnClaims === 0 && s.scoops === 0 && s.queue.includes('Hank') && s.fanXP.Hank.xp === 1,
  `charge=${s.charge} queue=${s.queue}`);
s = await state();
const strawCount = s.featuredFlavour === 'strawberry' ? 2 : 1;
r = await emitAround([{ type: 'comment', name: 'Ivy', text: 'sunny strawberry' }]); // flavour substring = core sale
s = r.after;
check('"sunny strawberry" is a flavour sale, not a vote: scoops +' + strawCount + ', charge +3, +2 XP, no vote',
  s.scoops === strawCount && s.board.Ivy === strawCount && s.charge === 6 &&
  s.sunnyVotes === 0 && s.mode === null && s.fanXP.Ivy.xp === 2,
  `scoops=${s.scoops} charge=${s.charge}`);
await reset();
s = await state();
const nf = nonFeatured(s);
r = await emitAround([{ type: 'comment', name: 'Ava', text: nf }]);
s = r.after;
check('flavour comment unchanged: 1 scoop, board credited, charge +3, +2 XP',
  s.scoops === 1 && s.board.Ava === 1 && s.charge === 3 && s.fanXP.Ava.xp === 2 && s.queue.includes('Ava'),
  `scoops=${s.scoops} charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Ava', text: nf }]); // flavour cooldown
check('flavour repeat on cooldown: no sale, no charge/XP (spam guard)',
  r.after.scoops === 1 && r.after.charge === 3 && r.after.fanXP.Ava.xp === 2,
  `scoops=${r.after.scoops} charge=${r.after.charge}`);
r = await emitAround([{ type: 'comment', name: 'Ben', text: '!menu' }]);
check('!menu unchanged: no sale, no charge/XP, joins queue',
  r.after.scoops === 1 && r.after.charge === 3 && !r.after.fanXP.Ben && r.after.queue.includes('Ben'),
  `scoops=${r.after.scoops} charge=${r.after.charge}`);
r = await emitAround([{ type: 'share', name: 'Cleo' }]);
s = r.after;
check('share unchanged: 1-2 scoops (featured x2), train x1, charge +5, +3 XP',
  s.scoops - r.before.scoops >= 1 && s.scoops - r.before.scoops <= 2 &&
  s.combo === 1 && s.charge === 8 && s.fanXP.Cleo.xp === 3 && s.totalShares === 1,
  `scoops ${r.before.scoops}->${s.scoops} charge=${s.charge}`);
r = await emitAround([{ type: 'follow', name: 'Dan' }, { type: 'join', name: 'Eve' }]);
s = r.after;
check('follow/join unchanged: follow charge +5/+5 XP, join no charge/XP, both queued',
  s.charge === 13 && s.fanXP.Dan.xp === 5 && !s.fanXP.Eve &&
  s.queue.includes('Dan') && s.queue.includes('Eve') && s.totalFollows === 1 && s.totalJoins === 1,
  `charge=${s.charge} queue=${s.queue}`);
await emit([{ type: 'like', name: 'Ava', count: 100 }]); // +10 charge after batch
s = await pollUntil(st => st.charge === 23, 24, 250);
check('100 likes: charge +10 (likes raise churn charge), likes banked',
  s.likes === 100 && s.charge === 23, `likes=${s.likes} charge=${s.charge}`);

// ---- 3) SUNNY/SHADE pitch vote: switchable, first to 3, deltas real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'SUNNY' },
  { type: 'comment', name: 'Ben', text: 'shade' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'SUNNY' }]);
s = await state();
check('SUNNY leading 2-1 but under 3: no pitch, voters +2 XP, no sale/queue/charge',
  s.mode === null && s.sunnyVotes === 2 && s.shadeVotes === 1 && s.fanXP.Ava.xp === 2 &&
  s.scoops === 0 && s.queue.length === 0 && s.charge === 0 && s.depthDelta.shareBonus === 0,
  `mode=${s.mode} votes=${s.sunnyVotes}-${s.shadeVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'SHADE' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'SHADE' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no pitch, no double XP',
  s.mode === null && s.sunnyVotes === 1 && s.shadeVotes === 2 && s.fanXP.Cleo.xp === 2,
  `votes=${s.sunnyVotes}-${s.shadeVotes}`);
await emit([{ type: 'comment', name: 'Dave', text: 'SHADE' }, // SHADE reaches 3
  { type: 'comment', name: 'Eve', text: 'SHADE' }]); // opens the next ballot
s = await state();
check('first to 3: SHADE pitch ~45s, ballot resets (Eve opens next), flavour +1/freeze x2',
  s.mode === 'shade' && s.modeRemainingMs > 40000 && s.sunnyVotes === 0 && s.shadeVotes === 1 &&
  s.depthDelta.flavourBonus === 1 && s.depthDelta.freezeMult === 2 && s.depthDelta.shareBonus === 0,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)} remain=${s.modeRemainingMs}`);
const nf2 = nonFeatured(s);
r = await emitAround([{ type: 'comment', name: 'Fay', text: nf2 }]);
check('SHADE real: non-featured flavour sale pays 2 scoops (1+1)',
  r.after.scoops - r.before.scoops === 2 && r.after.board.Fay === 2,
  `scoops ${r.before.scoops}->${r.after.scoops}`);
await emit([{ type: 'comment', name: 'Gil', text: 'SUNNY' },
  { type: 'comment', name: 'Hal', text: 'SUNNY' },
  { type: 'comment', name: 'Ivy', text: 'SUNNY' }]); // fresh vote replaces SHADE
s = await state();
check('fresh vote first to 3: SUNNY pitch replaces SHADE, share +1/flavour +0/freeze x1',
  s.mode === 'sunny' && s.modeRemainingMs > 40000 &&
  s.depthDelta.shareBonus === 1 && s.depthDelta.flavourBonus === 0 && s.depthDelta.freezeMult === 1,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)}`);
r = await emitAround([{ type: 'share', name: 'Jay' }]);
check('SUNNY real: share pays base 1-2 plus 1 bonus scoop',
  r.after.scoops - r.before.scoops >= 2 && r.after.scoops - r.before.scoops <= 3 &&
  r.after.board.Jay === r.after.scoops - r.before.scoops,
  `scoops ${r.before.scoops}->${r.after.scoops}`);

// ---- 4) churn-charge boundaries 59 / 60 / 99 / 100 + freeze floor ----
await reset();
await emit([...pumps(9, 'P'), { type: 'comment', name: 'Chat1', text: 'keep the cart rolling' }]); // 54+3=57
await emit([{ type: 'like', name: 'Liam', count: 20 }]); // +2 charge after batch
s = await pollUntil(st => st.charge === 59, 24, 250);
check('boundary setup: charge exactly 59 (9 pumps + chat + 20 likes), no claim yet',
  s.charge === 59 && s.churnClaims === 0 && s.scoops === 0, `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'New1', text: 'CHURN' }]);
check('CHURN at 59 does not claim: pumps +6 to 65, no sale/queue',
  r.after.charge === 65 && r.after.churnClaims === 0 && r.after.scoops === 0 &&
  !r.after.queue.includes('New1'),
  `charge=${r.after.charge}`);
await reset();
r = await emitAround([...pumps(10, 'Q'), { type: 'comment', name: 'Kira', text: 'CHURN' }]);
s = r.after;
check('CHURN claim at exactly 60: +8 scoops, freeze full 200, prominent queue, pumpers no XP/queue, Kira 10 XP Scooper',
  s.churnClaims === 1 && s.charge === 0 && s.scoops === 8 && s.board.Kira === 8 &&
  s.freeze === 200 && s.queue.includes('Kira') && s.rosesInQueue === 1 &&
  !s.queue.includes('Q0') && !s.fanXP.Q0 && s.fanXP.Kira.xp === 10 && s.fanXP.Kira.rank === 1,
  `scoops=${s.scoops} freeze=${s.freeze} queue=${s.queue}`);
await reset();
r = await emitAround([...to99('S'), { type: 'comment', name: 'Wyn', text: 'CHURN' }]); // 99 then claim, one sync
s = r.after;
check('charge at 99 (claim-window edge) claimed before brain freeze: +8 scoops, no overflow',
  s.overflows === 0 && s.churnClaims === 1 && s.charge === 0 && s.scoops === 8 && s.board.Wyn === 8,
  `charge=${s.charge} scoops=${s.scoops}`);
await reset();
r = await emitAround([...to99('T'), { type: 'comment', name: 'TBurst', text: 'burst the churn' }]); // 99, plain chat +3 crosses 100, one sync
s = r.after;
check('charge hitting 100 unspent: BRAIN FREEZE freeze -80, scoops/board/combo/golden untouched',
  s.overflows === 1 && s.charge === 0 && s.freeze === Math.max(20, r.before.freeze - 80) &&
  s.scoops === 0 && Object.keys(s.board).length === 0 && s.combo === 0 &&
  s.goldenArmed === false && s.churnClaims === 0 && s.queue.length <= 7,
  `freeze ${r.before.freeze}->${s.freeze} scoops=${s.scoops}`);
await reset();
const drain3 = Array.from({ length: 3 }, (_, i) => i)
  .flatMap(i => [...to99('U' + i + '_'), { type: 'comment', name: 'UBurst' + i, text: 'burst it ' + i }]);
r = await emitAround(drain3); // 3 brain freezes sync: freeze 200 -> 120 -> 40 -> floored 20
s = r.after;
check('brain-freeze floor: 3 overflows freeze floored at 20 (not below), scoops still 0',
  s.overflows === 3 && s.freeze === 20 && s.scoops === 0 && s.charge === 0,
  `freeze=${s.freeze} overflows=${s.overflows}`);

// ---- 5) SEAGULL hazard: chant, shoo, cooldown, expiry ----
await reset();
await emit(pumps(4, 'W')); // charge 24
await emit([{ type: 'comment', name: 'Ben', text: 'SEAGULL' },
  { type: 'comment', name: 'Cleo', text: 'SEAGULL' },
  { type: 'comment', name: 'Cleo', text: 'SEAGULL' }]); // duplicate ignored
s = await state();
check('SEAGULL x2 distinct (duplicate ignored): chant 2/3, no raid, chanters no queue/XP',
  s.chantVotes === 2 && s.hazards === 0 && s.hazardActive === false &&
  s.queue.length === 0 && !s.fanXP.Ben && s.charge === 24,
  `chant=${s.chantVotes} charge=${s.charge}`);
await emit([{ type: 'comment', name: 'Dave', text: 'SEAGULL' }]); // 3rd starts it
s = await state();
check('3rd SEAGULL starts the raid: hazard on, SHOO open 0/3, chant reset',
  s.hazards === 1 && s.hazardActive === true && s.shoo === 0 && s.chantVotes === 0,
  `hazards=${s.hazards} shoo=${s.shoo}`);
await emit([{ type: 'comment', name: 'Eve', text: 'SEAGULL' }]);
s = await state();
check('SEAGULL during the raid is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'Quinn', text: 'SHOO' },
  { type: 'comment', name: 'Ben', text: 'SHOO' },
  { type: 'comment', name: 'Ben', text: 'SHOO' }]); // duplicate ignored
s = await state();
check('SHOO x2 distinct (duplicate ignored): raid still on at 2/3, no queue from SHOO, Quinn 5 XP',
  s.hazardActive === true && s.shoo === 2 && s.queue.length === 0 && s.fanXP.Quinn.xp === 5,
  `shoo=${s.shoo}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'SHOO' }]); // 3rd clears
s = await state();
check('3rd SHOO breaks the raid: +10 charge (24->34), hazard spent, shooers +5 XP, scoops 0',
  s.shooWins === 1 && s.hazardActive === false && s.shoo === null &&
  s.charge === 34 && s.fanXP.Cleo.xp === 5 && s.scoops === 0,
  `charge=${s.charge}`);
await emit([{ type: 'comment', name: 'Dave', text: 'SEAGULL' },
  { type: 'comment', name: 'Eve', text: 'SEAGULL' },
  { type: 'comment', name: 'Fay', text: 'SEAGULL' }]); // inside 15s cooldown
s = await state();
check('SEAGULL chant inside cooldown is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await reset();
s = await state();
await emit([{ type: 'share', name: 'Ava' },
  { type: 'comment', name: 'Ben', text: nonFeatured(s) },
  { type: 'gift', name: 'Ruby', coins: 1 },
  ...pumps(2, 'X')]); // charge 5+3+6+12=26, customers in scene
await emit([{ type: 'comment', name: 'Xena', text: 'SEAGULL' },
  { type: 'comment', name: 'Yuri', text: 'SEAGULL' },
  { type: 'comment', name: 'Zoe', text: 'SEAGULL' }]);
s = await state();
check('expiry setup: charge 26, seagull raid incoming, scoops sold',
  s.charge === 26 && s.hazardActive === true && s.shoo === 0 && s.scoops >= 3,
  `charge=${s.charge} scoops=${s.scoops}`);
const hazardChip = await page.evaluate(() => document.getElementById('d-context').textContent);
check('hazard strip chip shows SHOO 0/3 for the screenshot', /SHOO 0\/3/.test(hazardChip), hazardChip);
const scoopsBeforeBite = s.scoops;
await page.screenshot({ path: path.join(OUT, '119-busy.png') });
s = await pollUntil(st => st.hazardWins === 1, 48, 250); // 8s counter window
check('raid expiry: bite costs charge 26->11, freeze drained floored >=20, scoops untouched',
  s.hazardWins === 1 && s.shooWins === 0 && s.hazardActive === false &&
  s.charge === 11 && s.freeze >= 20 && s.freeze < 160 && s.scoops === scoopsBeforeBite,
  `charge=${s.charge} freeze=${s.freeze} scoops=${s.scoops}`);

// ---- 6) golden SUNDAE every 5 gifts + shield vs brain freeze ----
await reset();
r = await emitAround([...[0, 1, 2, 3, 4].map(i => ({ type: 'gift', name: 'Uma', coins: 1 })),
  { type: 'comment', name: 'Vera', text: 'SUNDAE' }]); // one sync
s = r.after;
check('5 rose gifts: 5 scoops, charge 30, SUNDAE dropped and claimed in the same sync',
  s.charge === 30 && s.giftsSeen === 5 && s.sundaePending === 0 && s.sundaeClaims === 1,
  `charge=${s.charge} gifts=${s.giftsSeen}`);
check('SUNDAE by Vera: +6 scoops (11 total), shield up, prominent queue, Vera 15 XP, Uma 25 XP',
  s.shield === true && s.scoops === 11 && s.board.Vera === 6 && s.board.Uma === 5 &&
  s.queue.includes('Vera') && s.rosesInQueue === 2 && s.fanXP.Vera.xp === 15 && s.fanXP.Uma.xp === 25,
  `shield=${s.shield} scoops=${s.scoops} queue=${s.queue}`);
await emit([{ type: 'comment', name: 'Wyn', text: 'SUNDAE' }]); // nothing pending
s = await state();
check('SUNDAE with none pending is a no-op', s.sundaeClaims === 1 && s.scoops === 11 &&
  !s.queue.includes('Wyn') && !s.fanXP.Wyn,
  `claims=${s.sundaeClaims} scoops=${s.scoops}`);
r = await emitAround([...Array.from({ length: 13 }, (_, i) => ({ type: 'follow', name: 'YFan' + i })),
  { type: 'comment', name: 'YChat', text: 'shield the churn' },
  { type: 'comment', name: 'YChat2', text: 'almost bursting' }]); // 30+65+3+3 crosses 100 sync, no CHURN claim window
check('brain freeze: sundae shield absorbs it (shield spent, freeze/scoops/board untouched)',
  r.after.overflows === 1 && r.after.shield === false && r.after.shieldedPenalties === 1 &&
  r.after.charge === 0 && r.after.freeze === r.before.freeze &&
  r.after.scoops === r.before.scoops &&
  JSON.stringify(r.after.board) === JSON.stringify(r.before.board),
  `freeze ${r.before.freeze}->${r.after.freeze} scoops=${r.after.scoops}`);

// ---- 7) REFILL comeback: weakest scooper, once per stage, re-arm ----
await reset();
await emit([{ type: 'share', name: 'Weak' }, { type: 'gift', name: 'Leader', coins: 999 }]);
s = await state();
check('leader gift opens the gap: REFILL comeback opens targeting weakest Weak, x0',
  s.comeback === 0 && s.comebackTarget === 'Weak' && s.comebackUsed === false &&
  s.comebackWins === 0 && s.board.Leader === 50 && s.board.Weak >= 1 && s.board.Weak <= 2,
  `board=${JSON.stringify(s.board)} comeback=${s.comeback} target=${s.comebackTarget}`);
r = await emitAround([
  { type: 'comment', name: 'Ben', text: 'REFILL' },
  { type: 'comment', name: 'Ben', text: 'REFILL' }, // duplicate ignored
  { type: 'comment', name: 'Cleo', text: 'REFILL' }]);
s = r.after;
check('REFILL x2 distinct (duplicate ignored): comeback 2/3, voters +10 XP, voters not queued',
  s.comeback === 2 && s.fanXP.Ben.xp === 10 && s.fanXP.Cleo.xp === 10 &&
  !s.queue.includes('Ben') && !s.queue.includes('Cleo'),
  `comeback=${s.comeback} queue=${s.queue}`);
r = await emitAround([{ type: 'comment', name: 'Dave', text: 'REFILL' }]); // 3rd rallies, sync
s = r.after;
check('3rd REFILL lifts Weak: +6 scoops, prominent queue, spent this stage, Dave not queued',
  s.comebackWins === 1 && s.comeback === null && s.comebackUsed === true &&
  s.board.Weak === r.before.board.Weak + 6 && s.scoops === r.before.scoops + 6 &&
  s.queue.includes('Weak') && s.rosesInQueue === 1 &&
  s.fanXP.Dave.xp === 10 && !s.queue.includes('Dave'),
  `weak ${r.before.board.Weak}->${s.board.Weak} scoops=${s.scoops}`);
await emit([{ type: 'gift', name: 'Leader', coins: 999 }]); // trailing again, same stage
s = await state();
check('trailing again same stage: REFILL stays spent (once per stage)',
  s.comeback === null && s.comebackUsed === true && s.level === 1,
  `comeback=${s.comeback} used=${s.comebackUsed} scoops=${s.scoops}`);
await emit([0, 1, 2].map(() => ({ type: 'gift', name: 'Leader', coins: 999 }))); // cross 250 -> Level 2
s = await state();
check('level-up re-arms REFILL: Level 2, comeback reopens for Weak, not used',
  s.level === 2 && s.comeback === 0 && s.comebackTarget === 'Weak' && s.comebackUsed === false,
  `level=${s.level} scoops=${s.scoops} comeback=${s.comeback} target=${s.comebackTarget}`);

// ---- 8) XP ranks persist across reload; reset clears ----
await reset();
s = await state();
await emit([{ type: 'follow', name: 'Yara' },   // +5 XP, charge +5
  { type: 'share', name: 'Yara' },              // +3 XP, charge +5
  { type: 'comment', name: 'Yara', text: nonFeatured(s) }]); // +2 XP, charge +3 = 10 XP
s = await state();
check('Yara earns 10 XP and ranks up to Scooper', s.fanXP.Yara.xp === 10 && s.fanXP.Yara.rank === 1 &&
  s.topFan.name === 'Yara' && s.topFan.rank === 'Scooper' && s.charge === 13,
  `xp=${s.fanXP.Yara.xp} rank=${s.topFan.rank} charge=${s.charge}`);
const scoopsBeforeReload = s.scoops;
await page.reload({ waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Yara 10 XP Scooper), scoops persist, charge fresh',
  s.fanXP.Yara && s.fanXP.Yara.xp === 10 && s.topFan.name === 'Yara' &&
  s.topFan.rank === 'Scooper' && s.scoops === scoopsBeforeReload && s.charge === 0,
  `top=${JSON.stringify(s.topFan)} scoops=${s.scoops} charge=${s.charge}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('119-myas-ice-cream-cart-crew'));
check('reset clears crew XP + localStorage (fresh cart)', s.topFan === null && stored === null &&
  s.charge === 0 && s.scoops === 0,
  `stored=${stored}`);

// ---- 9) flood ----
await reset();
s = await state();
const floodFlavour = nonFeatured(s);
const flood = [];
for (let i = 0; i < 40; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: 'keep scooping ' + i });
for (let i = 0; i < 5; i++) flood.push({ type: 'comment', name: 'Taster' + i, text: floodFlavour });
flood.push({ type: 'comment', name: 'Fan0', text: 'SUNNY' },
  { type: 'comment', name: 'Fan1', text: 'SHADE' },
  { type: 'comment', name: 'Fan2', text: 'SEAGULL' },
  { type: 'comment', name: 'Fan3', text: 'SEAGULL' },
  { type: 'gift', name: 'Taster0', coins: 1 },
  { type: 'gift', name: 'Taster1', coins: 199 },
  { type: 'like', name: 'Fan0', count: 100 },
  { type: 'share', name: 'Taster2' },
  { type: 'follow', name: 'Fan2' });
await emit(flood);
s = await pollUntil(st => st.likes === 100 && st.charge === 69, 40, 250);
check('flood survived, depth state sane (charge 69 after one brain freeze, vote 1-1, chant 2/3, sales landed)',
  s.charge === 69 && s.overflows === 1 && s.sunnyVotes === 1 && s.shadeVotes === 1 &&
  s.chantVotes === 2 && s.mode === null && s.totalGifts === 2 && s.likes === 100 &&
  s.scoops >= 17 && s.scoops <= 18 && s.freeze >= 20,
  `charge=${s.charge} scoops=${s.scoops} vote=${s.sunnyVotes}-${s.shadeVotes} chant=${s.chantVotes} gifts=${s.totalGifts} likes=${s.likes}`);
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '119-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-119: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
