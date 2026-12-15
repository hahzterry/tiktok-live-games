// Depth proof for 105-dog-chef: node tests/depth-105.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (sizzle SIZZLE claim 60-99 = instant serve +2 bonus stars
// + happy full + treat order, 100 burnt pan stars halved/happy emptied/
// cooking delayed, orders never lost; SPICY/SWEET first-to-3 menu vote with
// real cook-time and star-bonus deltas; CAT chant x3 vs SHOO x3 + expiry
// bite; RUSH x3 comeback at 5+ orders or unpaid near walkout, once per
// service, re-armed next service; GOLDEN BONE every 5 gifts +shield;
// Kitchen Crew XP ranks persisted in localStorage), normal ORDER/gift/
// share/follow/join flow unchanged (depth words exact-match intercepted
// before ORDER, so a depth word never places a free order), 0 pageerrors,
// screenshots tests/screenshots/depth/105-*.png. Exact accounting uses sync
// before/after snapshots so ticks cannot interleave.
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
const MIME = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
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
const URL1 = `http://127.0.0.1:${port}/games/105-dog-chef/?sim=1`;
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
async function pollUntil(fn, maxTicks = 56, tickMs = 250) {
  let s = await state();
  for (let i = 0; i < maxTicks && !fn(s); i++) { await page.waitForTimeout(tickMs); s = await state(); }
  return s;
}
const emitAround = evs => page.evaluate((list) => {
  const before = window.__tiklive.state();
  for (const e of list) window.TikLive.emit({ ...e, viewer: { name: e.name, photoUrl: '' } });
  return { before, after: window.__tiklive.state() };
}, evs);
const pumps = (n, pfx) => Array.from({ length: n }, (_, i) => ({ type: 'comment', name: pfx + i, text: 'SIZZLE' }));
// charge to exactly 99 without SIZZLE claim (it would claim at >=60):
// 9 pumps 54 + 3 large gifts 42 + chat 3
const to99 = pfx => [...pumps(9, pfx),
  { type: 'gift', name: pfx + 'Big1', coins: 999 }, { type: 'gift', name: pfx + 'Big2', coins: 999 },
  { type: 'gift', name: pfx + 'Big3', coins: 999 },
  { type: 'comment', name: pfx + 'Chat', text: 'almost there ' + pfx }];

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: intro, sizzle 0, no votes/mode/cat/comeback/bone/shield/XP, periodic cat armed',
  s.phase === 'intro' && s.charge === 0 && s.sizzleClaims === 0 &&
  s.spicyVotes === 0 && s.sweetVotes === 0 && s.mode === null && s.goldenPending === 0 &&
  s.comeback === null && s.shield === false && s.chantVotes === 0 && s.topFan === null &&
  s.hazards === 0 && s.hazardInMs > 0 && s.hazardInMs <= 50000 &&
  s.depthDelta.cookMult === 1 && s.depthDelta.starBonus === 0 && s.kitchen === 0,
  `charge=${s.charge} mode=${s.mode} hazardInMs=${s.hazardInMs}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#dc-header'),
    scene: r('#dc-scene'), cta: document.getElementById('dc-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE 48px row, below header, above scene, scene 991px (unchanged)',
  rects.strip.height === 48 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 990 && rects.scene.height <= 992,
  JSON.stringify(rects));
check('CTA teaches SIZZLE/SHOO/BONE', /SIZZLE/.test(rects.cta) && /SHOO/.test(rects.cta) && /BONE/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '105-idle.png') });

// ---- 2) inactive depth words order nothing; normal flow exact ----
await reset();
let r = await emitAround([
  { type: 'comment', name: 'Cleo', text: 'SHOO' },
  { type: 'comment', name: 'Dan', text: 'RUSH' },
  { type: 'comment', name: 'Eve', text: 'BONE' },
]);
s = r.after;
check('SHOO/RUSH/BONE with nothing active: no order, no charge/XP/shield',
  s.kitchen === 0 && s.charge === 0 && s.shooWins === 0 && s.comebackWins === 0 &&
  s.boneClaims === 0 && !s.fanXP.Cleo && !s.fanXP.Dan && !s.fanXP.Eve,
  `kitchen=${s.kitchen} charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Hank', text: 'sizzle please' }]); // not exact-match
s = r.after;
check('"sizzle please" is not a command: plain chat sizzle +3, 1 XP, no order/claim',
  s.charge === 3 && s.sizzleClaims === 0 && s.kitchen === 0 && s.fanXP.Hank.xp === 1,
  `charge=${s.charge}`);
await reset();
r = await emitAround([
  { type: 'comment', name: 'Ava', text: 'ORDER' },    // free pancakes, cooking
  { type: 'gift', name: 'Ben', coins: 10 },            // burger queued, sizzle +6
  { type: 'share', name: 'Cleo' },                     // treat queued, sizzle +5
  { type: 'follow', name: 'Dan' },                     // treat queued, sizzle +5
  { type: 'join', name: 'Eve' },                       // prompt only
  { type: 'comment', name: 'Gil', text: 'smells great in here' }, // chat +3
]);
s = r.after;
check('ORDER/gift/share/follow/join unchanged: sizzle 19 exact, kitchen 4 (1 cooking+3 queued), XP exact',
  s.phase === 'service' && s.kitchen === 4 && s.queued === 3 && s.cooking === true &&
  s.charge === 19 && s.giftsSeen === 1 && s.totalGifts === 1 && s.tippers.Ben === 10 &&
  s.fanXP.Ava.xp === 2 && s.fanXP.Ben.xp === 5 && s.fanXP.Cleo.xp === 3 &&
  s.fanXP.Dan.xp === 5 && s.fanXP.Gil.xp === 1 && !s.fanXP.Eve,
  `charge=${s.charge} kitchen=${s.kitchen} queued=${s.queued}`);
r = await emitAround([{ type: 'comment', name: 'Ava', text: 'ORDER' }]); // free already used
check('second ORDER same service: still one free dish, no extra order/XP',
  r.after.kitchen === 4 && r.after.fanXP.Ava.xp === 2,
  `kitchen=${r.after.kitchen}`);

// ---- 3) SPICY/SWEET menu vote: switchable, first to 3, deltas real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'SPICY' },
  { type: 'comment', name: 'Ben', text: 'sweet' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'SPICY' }]);
s = await state();
check('SPICY leading 2-1 but under 3: no menu, voters +2 XP, no order/charge',
  s.mode === null && s.spicyVotes === 2 && s.sweetVotes === 1 && s.fanXP.Ava.xp === 2 &&
  s.charge === 0 && s.kitchen === 0 && s.depthDelta.cookMult === 1,
  `mode=${s.mode} votes=${s.spicyVotes}-${s.sweetVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'SWEET' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'SWEET' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no menu, no double XP',
  s.mode === null && s.spicyVotes === 1 && s.sweetVotes === 2 && s.fanXP.Cleo.xp === 2,
  `votes=${s.spicyVotes}-${s.sweetVotes}`);
await emit([{ type: 'comment', name: 'Dave', text: 'SWEET' }, // SWEET reaches 3
  { type: 'comment', name: 'Eve', text: 'SWEET' }]); // opens the next ballot
s = await state();
check('first to 3: SWEET menu ~45s, ballot resets (Eve opens next), cook x0.85, +1 star/serve',
  s.mode === 'sweet' && s.modeRemainingMs > 40000 && s.spicyVotes === 0 && s.sweetVotes === 1 &&
  s.depthDelta.cookMult === 0.85 && s.depthDelta.starBonus === 1 && s.kitchen === 0,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)} remain=${s.modeRemainingMs}`);
r = await emitAround([{ type: 'gift', name: 'Fay', coins: 10 }]); // burger under SWEET
check('SWEET slows the cook: burger total ~1765ms (1500/0.85)',
  r.after.cookingTotalMs >= 1700 && r.after.cookingTotalMs <= 1830 && r.after.kitchen === 1,
  `cookingTotalMs=${r.after.cookingTotalMs}`);
s = await pollUntil(st => st.served >= 1, 24, 250);
check('SWEET serve earns 3+1=4 stars', s.served === 1 && s.stars === 4 && s.starCustomers.Fay === 4,
  `served=${s.served} stars=${s.stars}`);
await emit([{ type: 'comment', name: 'Gil', text: 'SPICY' },
  { type: 'comment', name: 'Hal', text: 'SPICY' },
  { type: 'comment', name: 'Ivy', text: 'SPICY' }]); // fresh vote replaces SWEET
s = await state();
check('fresh vote first to 3: SPICY menu replaces SWEET, cook x1.3, no star bonus',
  s.mode === 'spicy' && s.modeRemainingMs > 40000 &&
  s.depthDelta.cookMult === 1.3 && s.depthDelta.starBonus === 0,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)}`);
r = await emitAround([{ type: 'gift', name: 'Jay', coins: 10 }]); // burger under SPICY
check('SPICY speeds the cook: burger total ~1154ms (1500/1.3)',
  r.after.cookingTotalMs >= 1080 && r.after.cookingTotalMs <= 1230,
  `cookingTotalMs=${r.after.cookingTotalMs} happy=${r.after.happy}`);
await reset();
await emit([{ type: 'like', name: 'Ava', count: 50 }]); // +5 sizzle, +34 happy after batch
s = await pollUntil(st => st.charge === 5, 24, 250);
check('50 likes: sizzle +5, one wag, happy meter up, no order from liking',
  s.totalLikes === 50 && s.charge === 5 && s.wags === 1 && s.happy >= 28 && s.kitchen === 0,
  `likes=${s.totalLikes} charge=${s.charge} happy=${s.happy}`);

// ---- 4) sizzle boundaries 59 / 60 / 99 / 100 ----
await reset();
await emit([...pumps(9, 'P'), { type: 'comment', name: 'Chat1', text: 'keep the pan hot' }]); // 54+3=57
await emit([{ type: 'like', name: 'Liam', count: 20 }]); // +2 sizzle after batch
s = await pollUntil(st => st.charge === 59, 24, 250);
check('boundary setup: sizzle exactly 59 (9 pumps + chat + 20 likes), no claim yet',
  s.charge === 59 && s.sizzleClaims === 0, `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'New1', text: 'SIZZLE' }]);
check('SIZZLE at 59 does not claim: pumps +6 to 65, no order',
  r.after.charge === 65 && r.after.sizzleClaims === 0 && r.after.kitchen === 0,
  `charge=${r.after.charge}`);
await reset();
await emit(pumps(10, 'Q')); // exactly 60
s = await state();
check('ten pumps raise sizzle to exactly 60, pumpers order nothing, earn no XP',
  s.charge === 60 && s.kitchen === 0 && !s.fanXP.Q0, `charge=${s.charge}`);
await emit([{ type: 'gift', name: 'Vic', coins: 10 }]); // burger cooking, sizzle 66
r = await emitAround([{ type: 'comment', name: 'Wyn', text: 'SIZZLE' }]);
check('SIZZLE claim at 66: burger instant-served (3 stars), +2 bonus stars, happy full, treat cooking, 10 XP',
  r.after.sizzleClaims === 1 && r.after.charge === 0 && r.after.served === 1 &&
  r.after.stars === 5 && r.after.starCustomers.Vic === 3 && r.after.starCustomers.Wyn === 2 &&
  r.after.happy === 100 && r.after.kitchen === 1 && r.after.queued === 0 &&
  r.after.fanXP.Wyn.xp === 10,
  `served=${r.after.served} stars=${r.after.stars} kitchen=${r.after.kitchen}`);
await reset();
r = await emitAround(to99('R')); // 54+42+3=99, sync so ticks cannot interleave
s = r.after;
check('sizzle at 99 (claim-window edge), no burnt pan yet, 3 feasts in kitchen',
  s.charge === 99 && s.overflows === 0 && s.kitchen === 3 && s.stars === 0,
  `charge=${s.charge} kitchen=${s.kitchen}`);
r = await emitAround([{ type: 'comment', name: 'Uma', text: 'SIZZLE' }]); // fresh name: engine dedupes repeats
check('SIZZLE claim at 99: feast instant-served, +2 bonus, sizzle spent, no burnt pan, 10 XP',
  r.after.sizzleClaims === 1 && r.after.overflows === 0 && r.after.charge === 0 &&
  r.after.served === 1 && r.after.stars === 5 && r.after.kitchen === 3 &&
  r.after.fanXP.Uma.xp === 10,
  `served=${r.after.served} stars=${r.after.stars} kitchen=${r.after.kitchen}`);
await reset();
r = await emitAround(to99('S')); // 99 sync, 3 feasts in kitchen
check('burnt-pan setup: sizzle 99 sync, kitchen 3', r.after.charge === 99 && r.after.kitchen === 3,
  `charge=${r.after.charge} kitchen=${r.after.kitchen}`);
r = await emitAround([{ type: 'share', name: 'SShare' }]); // +5 crosses 100, treat queues first
check('sizzle hitting 100 unspent: BURNT PAN, happy emptied, feast re-grills (+1.5s), no order lost',
  r.after.overflows === 1 && r.after.charge === 0 && r.after.happy === 0 &&
  r.after.kitchen === 4 && r.after.served === 0 &&
  r.after.cookingTotalMs >= 4400 && r.after.cookingTotalMs <= 4600,
  `kitchen ${r.before.kitchen}->${r.after.kitchen} cookingTotalMs=${r.after.cookingTotalMs}`);
await reset();
await emit([{ type: 'gift', name: 'Ava', coins: 10 }]); // burger, sizzle 6
s = await pollUntil(st => st.served >= 1, 24, 250);
check('stars-halve setup: burger served for 3 stars', s.served === 1 && s.stars === 3,
  `stars=${s.stars}`);
r = await emitAround([...pumps(5, 'T'), // +30 -> 36
  { type: 'gift', name: 'TBig1', coins: 999 }, { type: 'gift', name: 'TBig2', coins: 999 },
  { type: 'gift', name: 'TBig3', coins: 999 }, // +42 -> 78
  { type: 'comment', name: 'TChat1', text: 'hot pan hot pan' }, // +3 -> 81
  { type: 'share', name: 'TShare' }, { type: 'follow', name: 'TFollow' }, // +10 -> 91
  { type: 'comment', name: 'TChat2', text: 'nearly there now' }, // +3 -> 94
  { type: 'share', name: 'TShare2' }]); // +5 -> 99
check('stars-halve setup: sizzle exactly 99, stars still 3',
  r.after.charge === 99 && r.after.stars === 3 && r.after.overflows === 0,
  `charge=${r.after.charge} stars=${r.after.stars} kitchen=${r.after.kitchen}`);
r = await emitAround([{ type: 'comment', name: 'TChat3', text: 'one spark too many' }]); // +3 crosses
check('burnt pan halves stars 3->1, every order kept, served count kept',
  r.after.overflows === 1 && r.after.charge === 0 && r.after.stars === 1 &&
  r.after.kitchen === r.before.kitchen && r.after.served === r.before.served,
  `stars ${r.before.stars}->${r.after.stars} kitchen=${r.after.kitchen}`);

// ---- 5) CAT BURGLAR hazard: chant, shoo, cooldown, expiry ----
await reset();
await emit([{ type: 'gift', name: 'Ava', coins: 10 },
  { type: 'comment', name: 'Ben', text: 'CAT' },
  { type: 'comment', name: 'Cleo', text: 'CAT' },
  { type: 'comment', name: 'Cleo', text: 'CAT' }]); // duplicate ignored
s = await state();
check('CAT x2 distinct (duplicate ignored): chant 2/3, no hazard, chanters no order/XP',
  s.chantVotes === 2 && s.hazards === 0 && s.hazardActive === false &&
  s.kitchen === 1 && !s.fanXP.Ben,
  `chant=${s.chantVotes} kitchen=${s.kitchen}`);
await emit([{ type: 'comment', name: 'Dave', text: 'CAT' }]); // 3rd starts it
s = await state();
check('3rd CAT starts the hazard: cat on counter, SHOO open 0/3, chant reset',
  s.hazards === 1 && s.hazardActive === true && s.shoo === 0 && s.chantVotes === 0,
  `hazards=${s.hazards} shoo=${s.shoo}`);
await emit([{ type: 'comment', name: 'Eve', text: 'CAT' }]);
s = await state();
check('CAT during the hazard is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'Ava', text: 'SHOO' },
  { type: 'comment', name: 'Ben', text: 'SHOO' },
  { type: 'comment', name: 'Ben', text: 'SHOO' }]); // duplicate ignored
s = await state();
check('SHOO x2 distinct (duplicate ignored): cat still on at 2/3, Ava 10 XP (gift+shoo)',
  s.hazardActive === true && s.shoo === 2 && s.fanXP.Ava.xp === 10,
  `shoo=${s.shoo} avaXP=${s.fanXP.Ava.xp}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'SHOO' }]); // 3rd clears
s = await state();
check('3rd SHOO chases the cat off: +10 sizzle (6 gift + 10), hazard spent, shooers +5 XP',
  s.shooWins === 1 && s.hazardActive === false && s.shoo === null &&
  s.charge === 16 && s.fanXP.Cleo.xp === 5,
  `charge=${s.charge}`);
await emit([{ type: 'comment', name: 'Dave', text: 'CAT' },
  { type: 'comment', name: 'Eve', text: 'CAT' },
  { type: 'comment', name: 'Fay', text: 'CAT' }]); // inside 20s cooldown
s = await state();
check('CAT chant inside cooldown is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await reset();
await emit([{ type: 'gift', name: 'Ava', coins: 10 }]); // sizzle 6
await emit(pumps(3, 'U')); // +18 = 24
await emit([{ type: 'comment', name: 'UChat', text: 'paw prints by the stove' }]); // +3 = 27
await emit([{ type: 'comment', name: 'Xena', text: 'CAT' },
  { type: 'comment', name: 'Yuri', text: 'CAT' },
  { type: 'comment', name: 'Zoe', text: 'CAT' }]); // fresh names: engine dedupes repeats
s = await state();
check('expiry setup: sizzle 27, cat incoming',
  s.charge === 27 && s.hazardActive === true && s.shoo === 0,
  `charge=${s.charge}`);
const hazardChip = await page.evaluate(() => document.getElementById('d-context').textContent);
check('hazard strip chip shows SHOO 0/3 for the screenshot', /SHOO 0\/3/.test(hazardChip), hazardChip);
await page.screenshot({ path: path.join(OUT, '105-busy.png') });
s = await pollUntil(st => st.hazardWins === 1, 48, 250); // 8s counter window
check('cat expiry: raid costs sizzle 27->12, hazard spent, no shoo win',
  s.hazardWins === 1 && s.shooWins === 0 && s.hazardActive === false && s.charge === 12,
  `charge=${s.charge} hazardWins=${s.hazardWins} phase=${s.phase}`);

// ---- 6) GOLDEN BONE every 5 gifts + shield vs burnt pan ----
await reset();
r = await emitAround([0, 1, 2, 3, 4].map(i => ({ type: 'gift', name: 'G' + i, coins: 10 })));
s = r.after;
check('5 small gifts: sizzle 30, GOLDEN BONE pending, kitchen 5 (RUSH also opens)',
  s.charge === 30 && s.goldenPending === 1 && s.giftsSeen === 5 && s.kitchen === 5 &&
  s.comeback === 0,
  `charge=${s.charge} pending=${s.goldenPending} kitchen=${s.kitchen}`);
r = await emitAround([{ type: 'comment', name: 'Vic', text: 'BONE' }]);
s = r.after;
check('BONE claims golden bone: shield up, happy +34, treat queued (kitchen 6), 15 XP',
  s.boneClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  s.happy === 34 && s.kitchen === 6 && s.fanXP.Vic.xp === 15,
  `shield=${s.shield} happy=${s.happy} kitchen=${s.kitchen}`);
await emit([{ type: 'comment', name: 'Wyn', text: 'BONE' }]); // nothing pending
s = await state();
check('BONE with none pending is a no-op', s.boneClaims === 1 && !s.fanXP.Wyn && s.kitchen === 6,
  `claims=${s.boneClaims}`);
r = await emitAround([...pumps(4, 'V'), // +24 -> 54
  { type: 'gift', name: 'VBig1', coins: 999 }, { type: 'gift', name: 'VBig2', coins: 999 },
  { type: 'gift', name: 'VBig3', coins: 999 }, // +42 -> 96
  { type: 'comment', name: 'VChat', text: 'shield the stove' }]); // +3 -> 99
check('shield setup: sizzle 99, shield up', r.after.charge === 99 && r.after.shield === true,
  `charge=${r.after.charge}`);
r = await emitAround([{ type: 'comment', name: 'Xiu', text: 'one spark too many' }]); // chat +3 into shield
check('burnt pan: golden shield absorbs it (shield spent, stars/happy/kitchen untouched)',
  r.after.overflows === 1 && r.after.shield === false && r.after.shieldedPenalties === 1 &&
  r.after.charge === 0 && r.after.stars === r.before.stars &&
  r.after.happy >= r.before.happy - 1 && r.after.kitchen === r.before.kitchen,
  `stars=${r.after.stars} happy ${r.before.happy}->${r.after.happy} kitchen=${r.after.kitchen}`);

// ---- 7) RUSH comeback: buried rail, spent, re-arm, near-walkout ----
await reset();
r = await emitAround([0, 1, 2, 3, 4].map(i => ({ type: 'gift', name: 'H' + i, coins: 10 })));
s = r.after;
const svcBefore = s.serviceNumber;
check('5 orders in kitchen: RUSH comeback opens (buried rail), sizzle 30',
  s.kitchen === 5 && s.comeback === 0 && s.comebackUsed === false && s.charge === 30,
  `kitchen=${s.kitchen} comeback=${s.comeback} charge=${s.charge}`);
await emit([{ type: 'comment', name: 'Ava', text: 'RUSH' },
  { type: 'comment', name: 'Ava', text: 'RUSH' }, // duplicate ignored
  { type: 'comment', name: 'Ben', text: 'RUSH' }]);
s = await state();
check('RUSH x2 distinct (duplicate ignored): comeback still open at 2/3, voters +10 XP',
  s.comeback === 2 && s.comebackWins === 0 && s.fanXP.Ava.xp === 10,
  `comeback=${s.comeback} avaXP=${s.fanXP.Ava && s.fanXP.Ava.xp}`);
r = await emitAround([{ type: 'comment', name: 'Cleo', text: 'RUSH' }]); // 3rd rushes
s = r.after;
check('3rd RUSH instant-serves stove (3 stars), happy full, tickets refreshed, spent this service',
  s.comebackWins === 1 && s.comeback === null && s.comebackUsed === true &&
  s.served === 1 && s.stars === 3 && s.happy === 100 && s.kitchen === 4 &&
  s.oldestOrderAgeMs < 1000 && s.fanXP.Cleo.xp === 10,
  `served=${s.served} stars=${s.stars} kitchen=${s.kitchen} oldestAge=${s.oldestOrderAgeMs}`);
r = await emitAround([{ type: 'gift', name: 'H5', coins: 10 },
  { type: 'gift', name: 'H6', coins: 10 }]); // back to 6 in kitchen, same service
check('buried again same service: RUSH stays spent (once per service)',
  r.after.kitchen === 6 && r.after.comeback === null && r.after.comebackUsed === true,
  `kitchen=${r.after.kitchen} comeback=${r.after.comeback}`);
await page.evaluate(() => document.getElementById('dc-btn-end').click()); // streamer ends service
s = await pollUntil(st => st.serviceNumber > svcBefore && st.phase === 'service' &&
  st.comebackUsed === false, 40, 250);
check('next service: RUSH re-armed (comebackUsed false, buried rail reopens it)',
  s.serviceNumber > svcBefore && s.comebackUsed === false && s.comeback === 0,
  `service=${s.serviceNumber} phase=${s.phase} comeback=${s.comeback} kitchen=${s.kitchen}`);
await reset();
await emit([{ type: 'gift', name: 'Ava', coins: 999 },
  { type: 'gift', name: 'Ben', coins: 999 },
  { type: 'gift', name: 'Cleo', coins: 999 },
  { type: 'comment', name: 'Dave', text: 'ORDER' }]); // unpaid pancakes queued behind feasts
s = await state();
check('near-walkout setup: kitchen 4 (<5), no comeback yet',
  s.kitchen === 4 && s.comeback === null, `kitchen=${s.kitchen} comeback=${s.comeback}`);
s = await pollUntil(st => st.comeback !== null, 40, 250); // unpaid age crosses cancelMs-2s
check('unpaid order near walkout timeout opens RUSH (kitchen still <5)',
  s.comeback === 0 && s.kitchen < 5 && s.cancelled === 0,
  `comeback=${s.comeback} kitchen=${s.kitchen} cancelled=${s.cancelled} phase=${s.phase}`);

// ---- 8) XP ranks persist across reload; reset clears ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'SPICY' },  // +2 XP
  { type: 'share', name: 'Ava' },                              // +3 XP
  { type: 'follow', name: 'Ava' }]);                           // +5 XP = 10 -> Sous-Pup
s = await state();
check('Ava earns 10 XP and ranks up to Sous-Pup', s.fanXP.Ava.xp === 10 && s.fanXP.Ava.rank === 1 &&
  s.topFan.name === 'Ava' && s.topFan.rank === 'Sous-Pup',
  `xp=${s.fanXP.Ava.xp} rank=${s.topFan.rank}`);
await page.reload({ waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ava 10 XP Sous-Pup on top), sizzle fresh',
  s.fanXP.Ava && s.fanXP.Ava.xp === 10 && s.topFan.name === 'Ava' &&
  s.topFan.rank === 'Sous-Pup' && s.charge === 0,
  `top=${JSON.stringify(s.topFan)} charge=${s.charge}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('105-dog-chef-crew'));
check('reset clears crew XP + localStorage', s.topFan === null && stored === null,
  `stored=${stored}`);

// ---- 9) flood ----
await reset();
const flood = [];
for (let i = 0; i < 40; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: 'keep grilling ' + i });
for (let i = 0; i < 10; i++) flood.push({ type: 'comment', name: 'CrewA' + i, text: 'ORDER' });
flood.push({ type: 'comment', name: 'Fan0', text: 'SPICY' },
  { type: 'comment', name: 'Fan1', text: 'SWEET' },
  { type: 'comment', name: 'Fan2', text: 'CAT' },
  { type: 'comment', name: 'Fan3', text: 'CAT' },
  { type: 'gift', name: 'Fan0', coins: 10 },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'like', name: 'Fan0', count: 100 },
  { type: 'share', name: 'Fan0' },
  { type: 'follow', name: 'Fan2' });
await emit(flood);
s = await pollUntil(st => st.totalLikes === 100 && st.charge === 54, 24, 250); // like batch lands
check('flood survived, depth state sane (sizzle 54 after 1 burnt pan, menu 1-1, chant 2/3)',
  s.charge === 54 && s.overflows === 1 && s.kitchen >= 12 &&
  s.spicyVotes === 1 && s.sweetVotes === 1 && s.chantVotes === 2 && s.mode === null &&
  s.totalGifts === 2 && s.totalLikes === 100,
  `charge=${s.charge} kitchen=${s.kitchen} menu=${s.spicyVotes}-${s.sweetVotes} chant=${s.chantVotes} gifts=${s.totalGifts} likes=${s.totalLikes}`);
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '105-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-105: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
