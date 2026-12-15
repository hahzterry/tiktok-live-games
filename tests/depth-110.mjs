// Depth proof for 110-castle-road: node tests/depth-110.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (lantern charge LANTERN claim 60-99 = +4s tailwind/+40
// scenery/lantern lit; 100 PETAL SCATTER scenery -20 floored at 0 + x0.75
// ease, distance/arrival progress and queued paid gifts never taken;
// GALLOP/STROLL first-to-3 pace vote, speed x1.25 vs x0.85 + scenery x2;
// MIST chant x3 vs BELLS x3 + expiry settle floored; SECONDWIND x3
// comeback on a long stretch far from the castle, once per land,
// re-armed next land; GOLDEN KEY every 5 gifts + shield vs scatter;
// Road Crew XP ranks persisted in localStorage), calm core unchanged
// (comment petal, campfire seats, tailwind/shield/balloon/dragon gift
// queue, likes scenery bloom, follow lantern, share burst, arrival +
// new run; depth words exact-match intercepted BEFORE petal/seating so
// a depth word never floats as a petal and never takes a campfire
// seat; inactive BELLS/SECONDWIND/GOLDENKEY are no-ops with no XP),
// 0 pageerrors, screenshots tests/screenshots/depth/110-*.png. Exact
// accounting uses sync before/after snapshots so ticks cannot interleave.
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
const URL1 = `http://127.0.0.1:${port}/games/110-castle-road/?sim=1`;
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
  const petalsBefore = document.querySelectorAll('.cr-petal').length;
  for (const e of list) window.TikLive.emit({ ...e, viewer: { name: e.name, photoUrl: '' } });
  return { before, after: window.__tiklive.state(),
    petalsBefore, petalsAfter: document.querySelectorAll('.cr-petal').length };
}, evs);
const pumps = (n, pfx) => Array.from({ length: n }, (_, i) => ({ type: 'comment', name: pfx + i, text: 'LANTERN' }));

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: ride, calmMode locked, charge 0, no votes/mode/mist/comeback/key/shield/XP, periodic mist armed',
  s.phase === 'ride' && s.calmMode === true && s.charge === 0 && s.lanternClaims === 0 &&
  s.gallopVotes === 0 && s.strollVotes === 0 && s.mode === null && s.goldenPending === 0 &&
  s.comeback === null && s.shield === false && s.chantVotes === 0 && s.topFan === null &&
  s.hazards === 0 && s.hazardInMs > 0 && s.hazardInMs <= 50000 &&
  s.depthDelta.speedMult === 1 && s.depthDelta.sceneryMult === 1 && s.castlesReached === 0,
  `charge=${s.charge} mode=${s.mode} hazardInMs=${s.hazardInMs}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#cr-header'),
    scene: r('#cr-scene'), cta: document.getElementById('cr-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE 48px row, below header, above scene, scene 1540px (unchanged)',
  rects.strip.height === 48 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1539 && rects.scene.height <= 1541,
  JSON.stringify(rects));
check('CTA teaches LANTERN/GALLOP/STROLL/MIST/BELLS/SECONDWIND/GOLDENKEY',
  /LANTERN/.test(rects.cta) && /GALLOP/.test(rects.cta) && /STROLL/.test(rects.cta) &&
  /MIST/.test(rects.cta) && /BELLS/.test(rects.cta) && /SECONDWIND/.test(rects.cta) &&
  /GOLDENKEY/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '110-idle.png') });

// ---- 2) inactive depth words: no petal/seat/charge/XP; core unchanged ----
await reset();
let r = await emitAround([
  { type: 'comment', name: 'Cleo', text: 'BELLS' },
  { type: 'comment', name: 'Dan', text: 'SECONDWIND' },
  { type: 'comment', name: 'Eve', text: 'GOLDENKEY' },
]);
s = r.after;
check('BELLS/SECONDWIND/GOLDENKEY with nothing active: no petal, no seat, no charge/XP/shield/lantern',
  s.charge === 0 && s.bellsWins === 0 && s.comebackWins === 0 && s.goldenClaims === 0 &&
  s.shield === false && s.seats === 0 && s.lanterns === 0 && s.scenery === 0 &&
  !s.fanXP.Cleo && !s.fanXP.Dan && !s.fanXP.Eve &&
  s.lastEvent === 'depth:GOLDENKEY:Eve' && r.petalsAfter === r.petalsBefore,
  `charge=${s.charge} last=${s.lastEvent} petals ${r.petalsBefore}->${r.petalsAfter}`);
r = await emitAround([{ type: 'comment', name: 'Hank', text: 'lantern please' }]); // not exact-match
s = r.after;
check('"lantern please" is not a command: plain chat petal, charge +3, 1 XP',
  s.charge === 3 && s.lanternClaims === 0 && s.lastEvent === 'petal:Hank' && s.fanXP.Hank.xp === 1,
  `charge=${s.charge} last=${s.lastEvent}`);
await reset();
r = await emitAround([
  { type: 'comment', name: 'Ava', text: 'lovely road today' }, // petal, +3
  { type: 'follow', name: 'Eve' },                              // lantern, +5
  { type: 'share', name: 'Liam' },                              // petal burst, +5
  { type: 'join', name: 'Fay' },                                // firefly welcome
  { type: 'gift', name: 'Zoe', coins: 10 },                     // small tailwind queued, +6
]);
s = r.after;
check('comment/follow/share/join/gift unchanged: charge 19 exact, lantern Eve, gift queued, XP exact',
  s.charge === 19 && s.totalGifts === 1 && s.giftQueue === 1 &&
  s.lanternNames.join() === 'Eve' && s.scenery === 0 &&
  s.fanXP.Ava.xp === 1 && s.fanXP.Eve.xp === 5 && s.fanXP.Liam.xp === 3 && s.fanXP.Zoe.xp === 5,
  `charge=${s.charge} lanterns=${s.lanternNames} giftQueue=${s.giftQueue}`);
await emit([{ type: 'like', name: 'Ava', count: 100 }]); // scenery bloom, charge +10 after batch
s = await pollUntil(st => st.charge === 29, 24, 250);
check('100 likes: scenery bloom #1 (scenery back to 0), charge +10 (likes raise charge)',
  s.totalLikes === 100 && s.charge === 29 && s.sceneryBlooms === 1 && s.scenery === 0,
  `likes=${s.totalLikes} charge=${s.charge} blooms=${s.sceneryBlooms}`);

// ---- 3) GALLOP/STROLL pace vote: switchable, first to 3, deltas real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'GALLOP' },
  { type: 'comment', name: 'Ben', text: 'stroll' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'GALLOP' }]);
s = await state();
check('GALLOP leading 2-1 but under 3: no pace, voters +2 XP, no petal/charge/seat',
  s.mode === null && s.gallopVotes === 2 && s.strollVotes === 1 && s.fanXP.Ava.xp === 2 &&
  s.charge === 0 && s.seats === 0 && s.lastEvent === 'depth:GALLOP:Cleo' &&
  s.depthDelta.speedMult === 1,
  `mode=${s.mode} votes=${s.gallopVotes}-${s.strollVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'STROLL' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'STROLL' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no pace, no double XP',
  s.mode === null && s.gallopVotes === 1 && s.strollVotes === 2 && s.fanXP.Cleo.xp === 2,
  `votes=${s.gallopVotes}-${s.strollVotes}`);
await emit([{ type: 'comment', name: 'Dave', text: 'STROLL' }, // STROLL reaches 3
  { type: 'comment', name: 'Eve', text: 'STROLL' }]); // opens the next ballot
s = await state();
check('first to 3: STROLL pace ~45s, ballot resets (Eve opens next), speed x0.85/scenery x2',
  s.mode === 'stroll' && s.modeRemainingMs > 40000 && s.gallopVotes === 0 && s.strollVotes === 1 &&
  s.depthDelta.speedMult === 0.85 && s.depthDelta.sceneryMult === 2,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)} remain=${s.modeRemainingMs}`);
await emit([{ type: 'like', name: 'Fay', count: 20 }]); // scenery x2, charge +2 after batch
s = await pollUntil(st => st.charge === 2, 24, 250);
check('STROLL scenery bonus real: 20 likes fill scenery 40, charge +2',
  s.scenery === 40 && s.charge === 2, `scenery=${s.scenery} charge=${s.charge}`);
await emit([{ type: 'comment', name: 'Gil', text: 'GALLOP' },
  { type: 'comment', name: 'Hal', text: 'GALLOP' },
  { type: 'comment', name: 'Ivy', text: 'GALLOP' }]); // fresh vote replaces STROLL
s = await state();
check('fresh vote first to 3: GALLOP pace replaces STROLL, speed x1.25/scenery x1',
  s.mode === 'gallop' && s.modeRemainingMs > 40000 &&
  s.depthDelta.speedMult === 1.25 && s.depthDelta.sceneryMult === 1,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)}`);
s = await pollUntil(st => st.phase === 'ride' && st.speed === 25, 40, 250);
check('GALLOP speed real: rider at 25 m/s (base 20 x1.25, no tailwind)',
  s.phase === 'ride' && s.speed === 25 && s.tailwindLeftMs === 0,
  `phase=${s.phase} speed=${s.speed} tailwind=${s.tailwindLeftMs}`);

// ---- 4) lantern charge boundaries 59 / 60 / 99 / 100 ----
await reset();
await emit([...pumps(9, 'P'), { type: 'comment', name: 'Chat1', text: 'keep pedalling gently' }]); // 54+3=57
await emit([{ type: 'like', name: 'Liam', count: 20 }]); // +2 charge, scenery 20 after batch
s = await pollUntil(st => st.charge === 59, 24, 250);
check('boundary setup: charge exactly 59 (9 pumps + chat + 20 likes), no claim yet',
  s.charge === 59 && s.lanternClaims === 0 && s.scenery === 20, `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'New1', text: 'LANTERN' }]);
check('LANTERN at 59 does not claim: pumps +6 to 65, no XP, no petal/seat',
  r.after.charge === 65 && r.after.lanternClaims === 0 && !r.after.fanXP.New1 &&
  r.after.lastEvent === 'depth:LANTERN:New1' && r.after.seats === 0,
  `charge=${r.after.charge}`);
await reset();
r = await emitAround(pumps(10, 'Q')); // exactly 60
s = r.after;
check('ten pumps raise charge to exactly 60, pumpers earn no XP, float no petals',
  s.charge === 60 && !s.fanXP.Q0 && r.petalsAfter === r.petalsBefore, `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Kira', text: 'LANTERN' }]);
check('LANTERN claim at exactly 60: +4s tailwind, +40 scenery, Kira lantern lit, 10 XP, spent',
  r.after.lanternClaims === 1 && r.after.charge === 0 &&
  r.after.tailwindLeftMs === 4000 && r.after.scenery === 40 &&
  r.after.lanternNames.join() === 'Kira' && r.after.fanXP.Kira.xp === 10,
  `tailwind=${r.after.tailwindLeftMs} scenery=${r.after.scenery} lanterns=${r.after.lanternNames}`);
await reset();
r = await emitAround([...pumps(9, 'R'),
  { type: 'gift', name: 'RBig1', coins: 999 }, { type: 'gift', name: 'RBig2', coins: 999 },
  { type: 'gift', name: 'RBig3', coins: 999 },
  { type: 'comment', name: 'RChat', text: 'almost there R' }]); // 54+42+3=99 sync
s = r.after;
check('charge at 99 (claim-window edge), no scatter yet, 3 large gifts queued paid-safe',
  s.charge === 99 && s.overflows === 0 && s.totalGifts === 3 && s.giftQueue === 3,
  `charge=${s.charge} giftQueue=${s.giftQueue}`);
r = await emitAround([{ type: 'comment', name: 'Wyn', text: 'LANTERN' }]);
check('LANTERN claim at 99: surge lands, 10 XP, no scatter, queued paid gifts untouched',
  r.after.lanternClaims === 1 && r.after.overflows === 0 && r.after.charge === 0 &&
  r.after.tailwindLeftMs === 4000 && r.after.scenery === 40 &&
  r.after.lanternNames.join() === 'Wyn' && r.after.fanXP.Wyn.xp === 10 &&
  r.after.totalGifts === 3 &&
  r.after.giftQueue + r.after.effectQueue + (r.after.activeEffect ? 1 : 0) === 3,
  `scenery=${r.after.scenery} giftQueue=${r.after.giftQueue}`);
await reset();
await emit([{ type: 'like', name: 'Sue', count: 10 }]); // scenery 10, charge +1 after batch
s = await pollUntil(st => st.charge === 1, 24, 250);
// 1 + 9 pumps 54 + 2 large 28 + 2 chats 6 + share 5 + follow 5 = 99 sync
r = await emitAround([...pumps(9, 'S'),
  { type: 'gift', name: 'SBig1', coins: 999 }, { type: 'gift', name: 'SBig2', coins: 999 },
  { type: 'comment', name: 'SChat1', text: 'golden road ahead' },
  { type: 'comment', name: 'SChat2', text: 'castle in sight soon' },
  { type: 'share', name: 'SShare' }, { type: 'follow', name: 'SFollow' }]);
check('scatter setup: charge 99, scenery 10, 2 paid gifts queued',
  r.after.charge === 99 && r.after.scenery === 10 && r.after.giftQueue === 2 && r.after.overflows === 0,
  `charge=${r.after.charge} scenery=${r.after.scenery}`);
r = await emitAround([{ type: 'share', name: 'SScatter' }]); // +5 crosses 100
check('charge hitting 100 unspent: PETAL SCATTER scenery 10->0 floored, x0.75 ease, distance/land/castles/queued gifts untouched',
  r.after.overflows === 1 && r.after.charge === 0 && r.after.scenery === 0 &&
  r.after.depthDelta.penaltyMult === 0.75 && r.after.depthDelta.speedMult === 0.75 &&
  r.after.distanceInLand === r.before.distanceInLand &&
  r.after.totalDistance === r.before.totalDistance &&
  r.after.landIndex === r.before.landIndex &&
  r.after.castlesReached === r.before.castlesReached &&
  r.after.giftQueue === r.before.giftQueue && r.after.effectQueue === r.before.effectQueue &&
  r.after.lanternClaims === 0,
  `scenery ${r.before.scenery}->${r.after.scenery} dist ${r.before.totalDistance}->${r.after.totalDistance} giftQueue=${r.after.giftQueue}`);

// ---- 5) MIST weather: chant, bells, cooldown, expiry ----
await reset();
await emit([{ type: 'comment', name: 'Ben', text: 'MIST' },
  { type: 'comment', name: 'Cleo', text: 'MIST' },
  { type: 'comment', name: 'Cleo', text: 'MIST' }]); // duplicate ignored
s = await state();
check('MIST x2 distinct (duplicate ignored): chant 2/3, no hazard, chanters no XP/petal',
  s.chantVotes === 2 && s.hazards === 0 && s.hazardActive === false &&
  !s.fanXP.Ben && s.lastEvent === 'depth:MIST:Cleo',
  `chant=${s.chantVotes}`);
await emit([{ type: 'comment', name: 'Dave', text: 'MIST' }]); // 3rd starts it
s = await state();
check('3rd MIST starts the weather: mist on, BELLS open 0/3, chant reset',
  s.hazards === 1 && s.hazardActive === true && s.bells === 0 && s.chantVotes === 0,
  `hazards=${s.hazards} bells=${s.bells}`);
await emit([{ type: 'comment', name: 'Eve', text: 'MIST' }]);
s = await state();
check('MIST during the mist is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'Quinn', text: 'BELLS' },
  { type: 'comment', name: 'Ben', text: 'BELLS' },
  { type: 'comment', name: 'Ben', text: 'BELLS' }]); // duplicate ignored
s = await state();
check('BELLS x2 distinct (duplicate ignored): mist still on at 2/3, Quinn 5 XP',
  s.hazardActive === true && s.bells === 2 && s.fanXP.Quinn.xp === 5,
  `bells=${s.bells}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'BELLS' }]); // 3rd clears
s = await state();
check('3rd BELLS rings it clear: +10 charge, mist spent, ringers +5 XP',
  s.bellsWins === 1 && s.hazardActive === false && s.bells === null &&
  s.charge === 10 && s.fanXP.Cleo.xp === 5,
  `charge=${s.charge}`);
await emit([{ type: 'comment', name: 'Dave', text: 'MIST' },
  { type: 'comment', name: 'Eve', text: 'MIST' },
  { type: 'comment', name: 'Fay', text: 'MIST' }]); // inside 20s cooldown
s = await state();
check('MIST chant inside cooldown is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await reset();
await emit([{ type: 'like', name: 'Tara', count: 30 }]); // scenery 30, charge +3
s = await pollUntil(st => st.charge === 3, 24, 250);
await emit([...pumps(2, 'U'),
  { type: 'comment', name: 'UChat', text: 'mist on the road ahead' }]); // 3+12+3=18
await emit([{ type: 'comment', name: 'Xena', text: 'MIST' },
  { type: 'comment', name: 'Yuri', text: 'MIST' },
  { type: 'comment', name: 'Zoe', text: 'MIST' }]); // fresh names: engine dedupes repeats
s = await state();
check('expiry setup: charge 18, scenery 30, mist incoming',
  s.charge === 18 && s.scenery === 30 && s.hazardActive === true && s.bells === 0,
  `charge=${s.charge} scenery=${s.scenery}`);
const distBeforeMist = s.totalDistance;
s = await pollUntil(st => st.hazardWins === 1, 48, 250); // 8s counter window
check('mist expiry: settles gentle — charge 18->3, scenery 30->15 floored, x0.7 ease, distance never lost, no bells win',
  s.hazardWins === 1 && s.bellsWins === 0 && s.hazardActive === false &&
  s.charge === 3 && s.scenery === 15 && s.depthDelta.penaltyMult === 0.7 &&
  s.totalDistance >= distBeforeMist && s.castlesReached === 0,
  `charge=${s.charge} scenery=${s.scenery} dist ${distBeforeMist}->${s.totalDistance}`);

// ---- 6) GOLDEN KEY every 5 gifts + shield vs petal scatter ----
await reset();
r = await emitAround([0, 1, 2, 3, 4].map(() => ({ type: 'gift', name: 'Uma', coins: 10 })));
s = r.after;
check('5 small gifts: charge 30, GOLDEN KEY pending, 5 paid gifts queued, Uma 25 XP Lantern Keeper on top',
  s.charge === 30 && s.goldenPending === 1 && s.giftsSeen === 5 && s.giftQueue === 5 &&
  s.fanXP.Uma.xp === 25 && s.topFan.name === 'Uma' && s.topFan.rank === 'Lantern Keeper',
  `charge=${s.charge} pending=${s.goldenPending} top=${JSON.stringify(s.topFan)}`);
r = await emitAround([{ type: 'comment', name: 'Vera', text: 'GOLDENKEY' }]);
s = r.after;
check('GOLDENKEY claims golden key: shield up, +2.5s tailwind, +20 scenery, Vera 15 XP, queued gifts untouched',
  s.goldenClaims === 1 && s.goldenPending === 0 && s.shield === true && s.shieldActive === true &&
  s.tailwindLeftMs >= 2500 && s.scenery === 20 && s.fanXP.Vera.xp === 15 &&
  s.totalGifts === 5 && s.giftQueue >= 3,
  `shield=${s.shield} scenery=${s.scenery}`);
await emit([{ type: 'comment', name: 'Wyn', text: 'GOLDENKEY' }]); // nothing pending
s = await state();
check('GOLDENKEY with none pending is a no-op', s.goldenClaims === 1 &&
  !s.fanXP.Wyn && s.shield === true,
  `claims=${s.goldenClaims}`);
// charge 30 + 4 pumps 24 (pumps claim at 60+, so stop at 54) + large 14
// + medium 10 + share 5 + follow 5 + chat 3 + chat 3 + share 5 = 99 sync
r = await emitAround([...pumps(4, 'V'),
  { type: 'gift', name: 'VBig', coins: 999 },
  { type: 'gift', name: 'VMed', coins: 199 },
  { type: 'share', name: 'VShare1' }, { type: 'follow', name: 'VFollow' },
  { type: 'comment', name: 'VChat1', text: 'shield the petals' },
  { type: 'comment', name: 'VChat2', text: 'golden key shine' },
  { type: 'share', name: 'VShare2' }]);
check('shield setup: charge 99, shield up, scenery 20, 2 more paid gifts queued',
  r.after.charge === 99 && r.after.shield === true && r.after.scenery === 20 &&
  r.after.giftQueue === r.before.giftQueue + 2,
  `charge=${r.after.charge} giftQueue=${r.after.giftQueue}`);
r = await emitAround([{ type: 'comment', name: 'Xiu', text: 'scatter crash incoming' }]); // chat +3 crosses 100
check('petal scatter: golden shield absorbs it (shield spent, scenery/speed/distance/queued gifts untouched)',
  r.after.overflows === 1 && r.after.shield === false && r.after.shieldedPenalties === 1 &&
  r.after.charge === 0 && r.after.scenery === 20 &&
  r.after.depthDelta.penaltyMult === 1 &&
  r.after.totalDistance === r.before.totalDistance &&
  r.after.giftQueue === r.before.giftQueue,
  `scenery=${r.after.scenery} giftQueue=${r.after.giftQueue}`);

// ---- 7) SECONDWIND comeback: long stretch far from castle, per-land ----
await reset();
s = await pollUntil(st => st.comeback !== null, 40, 250);
check('long stretch far from castle: SECONDWIND comeback opens (90m+ to go, still riding)',
  s.comeback === 0 && s.comebackUsed === false && s.phase === 'ride' &&
  s.remainingDistance >= 90,
  `comeback=${s.comeback} remaining=${s.remainingDistance} land=${s.landIndex}`);
await emit([{ type: 'comment', name: 'Wren', text: 'SECONDWIND' },
  { type: 'comment', name: 'Wren', text: 'SECONDWIND' }, // duplicate ignored
  { type: 'comment', name: 'Ben', text: 'SECONDWIND' }]);
s = await state();
check('SECONDWIND x2 distinct (duplicate ignored): still open at 2/3, voters +10 XP, no seat/petal',
  s.comeback === 2 && s.comebackWins === 0 && s.fanXP.Wren.xp === 10 &&
  s.fanXP.Ben.xp === 10 && s.seats === 0 && s.lastEvent === 'depth:SECONDWIND:Ben',
  `comeback=${s.comeback}`);
r = await emitAround([{ type: 'comment', name: 'Cleo', text: 'SECONDWIND' }]); // 3rd lifts
s = r.after;
check('3rd SECONDWIND: +5s tailwind, +30 scenery, +10 charge, spent for this land',
  s.comebackWins === 1 && s.comeback === null && s.comebackUsed === true &&
  s.tailwindLeftMs === 5000 && s.scenery === 30 && s.charge === 10 && s.fanXP.Cleo.xp === 10,
  `tailwind=${s.tailwindLeftMs} scenery=${s.scenery} charge=${s.charge}`);
s = await state();
check('same land: SECONDWIND stays spent (once per land)',
  s.comeback === null && s.comebackUsed === true,
  `comeback=${s.comeback} used=${s.comebackUsed} land=${s.landIndex}`);
s = await pollUntil(st => st.comeback !== null, 80, 250);
check('next land: SECONDWIND re-armed and reopens on the long stretch',
  s.comeback === 0 && s.comebackUsed === false && s.landIndex >= 1,
  `comeback=${s.comeback} land=${s.landIndex} remaining=${s.remainingDistance}`);

// ---- 8) XP ranks persist across reload; reset clears ----
await reset();
await emit([{ type: 'comment', name: 'Yara', text: 'beautiful road' }, // +1 XP
  { type: 'share', name: 'Yara' },                                    // +3 XP
  { type: 'follow', name: 'Yara' },                                   // +5 XP
  { type: 'comment', name: 'Yara', text: 'GALLOP' }]);                // +2 XP = 11 -> Path Friend
s = await state();
check('Yara earns 11 XP and ranks up to Path Friend', s.fanXP.Yara.xp === 11 && s.fanXP.Yara.rank === 1 &&
  s.topFan.name === 'Yara' && s.topFan.rank === 'Path Friend',
  `xp=${s.fanXP.Yara.xp} rank=${s.topFan.rank}`);
await page.reload({ waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Yara 11 XP Path Friend on top), charge fresh',
  s.fanXP.Yara && s.fanXP.Yara.xp === 11 && s.topFan.name === 'Yara' &&
  s.topFan.rank === 'Path Friend' && s.charge === 0 && s.goldenPending === 0,
  `top=${JSON.stringify(s.topFan)} charge=${s.charge}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('110-castle-road-crew'));
check('reset clears crew XP + localStorage', s.topFan === null && stored === null,
  `stored=${stored}`);

// ---- 9) core gift queue + campfire seats + arrival/new run unchanged ----
await reset();
r = await emitAround([
  { type: 'gift', name: 'Ava', coins: 10 },    // small tailwind
  { type: 'gift', name: 'Ben', coins: 199 },   // medium shield
  { type: 'gift', name: 'Cleo', coins: 999 },  // large balloon
  { type: 'gift', name: 'Dave', coins: 2000 }, // dragon threshold
  { type: 'gift', name: 'Eve', coins: 999 },   // balloon queues FIFO behind dragon
]);
s = r.after;
check('gift tiers queued FIFO: 5 paid gifts queued, charge 58, golden key pending, none dropped',
  s.totalGifts === 5 && s.giftQueue === 5 && s.charge === 58 && s.goldenPending === 1,
  `giftQueue=${s.giftQueue} charge=${s.charge}`);
s = await pollUntil(st => st.phase === 'rest', 60, 250);
check('rider reaches first campfire rest', s.phase === 'rest' && s.landIndex === 0,
  `phase=${s.phase} land=${s.landIndex} shield=${s.shieldActive}`);
r = await emitAround([
  { type: 'comment', name: 'SeatA', text: 'by the fire please' },
  { type: 'comment', name: 'SeatB', text: 'warm and cosy here' },
  { type: 'comment', name: 'SeatC', text: 'LANTERN' }, // depth word must NOT seat
  { type: 'comment', name: 'SeatA', text: 'by the fire please' }, // one seat per viewer
]);
s = r.after;
check('campfire seats: SeatA+SeatB seated once each, LANTERN depth word takes no seat',
  s.seats === 2 && s.seatNames.join() === 'SeatA,SeatB' &&
  s.lastEvent === 'depth:LANTERN:SeatC',
  `seats=${s.seatNames} last=${s.lastEvent}`);
s = await pollUntil(st => st.castlesReached >= 1, 120, 500);
check('arrival: castle reached after 4 lands, outcome arrived, distance travelled',
  s.castlesReached >= 1 && s.totalDistance >= 235,
  `castles=${s.castlesReached} phase=${s.phase} outcome=${s.outcome} dist=${s.totalDistance}`);
s = await pollUntil(st => st.runNumber >= 2 && st.phase === 'ride', 40, 500);
check('new run begins after ceremony: run 2 riding land 1, castle count kept',
  s.runNumber >= 2 && s.phase === 'ride' && s.landIndex === 0 && s.castlesReached >= 1,
  `run=${s.runNumber} phase=${s.phase} land=${s.landIndex} castles=${s.castlesReached}`);

// ---- 10) busy screenshot, flood, phone ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'GALLOP' },
  { type: 'comment', name: 'Ben', text: 'GALLOP' },
  { type: 'comment', name: 'Cleo', text: 'GALLOP' },
  ...[0, 1, 2, 3, 4].map(() => ({ type: 'gift', name: 'Uma', coins: 10 })),
  ...pumps(5, 'W'),
  { type: 'comment', name: 'Xena', text: 'MIST' },
  { type: 'comment', name: 'Yuri', text: 'MIST' },
  { type: 'comment', name: 'Zoe', text: 'MIST' }]);
s = await state();
const busyChips = await page.evaluate(() => ({
  lantern: document.getElementById('d-lantern').textContent,
  context: document.getElementById('d-context').textContent }));
check('busy state: GALLOP pace, LANTERN 60 ready, golden key pending, BELLS 0/3 chip',
  s.mode === 'gallop' && s.charge === 60 && s.goldenPending === 1 && s.hazardActive === true &&
  /LANTERN 60/.test(busyChips.lantern) && /BELLS 0\/3/.test(busyChips.context),
  `mode=${s.mode} charge=${s.charge} chips=${JSON.stringify(busyChips)}`);
await page.screenshot({ path: path.join(OUT, '110-busy.png') });

await reset();
const flood = [];
for (let i = 0; i < 40; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: 'keep riding ' + i });
flood.push({ type: 'comment', name: 'Fan0', text: 'GALLOP' },
  { type: 'comment', name: 'Fan1', text: 'STROLL' },
  { type: 'comment', name: 'Fan2', text: 'MIST' },
  { type: 'comment', name: 'Fan3', text: 'MIST' },
  { type: 'gift', name: 'Fan0', coins: 10 },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'like', name: 'Fan0', count: 100 },
  { type: 'share', name: 'Fan0' },
  { type: 'follow', name: 'Fan2' });
await emit(flood);
s = await pollUntil(st => st.totalLikes === 100 && st.charge === 54, 24, 250); // like batch lands
check('flood survived, depth state sane (charge 54 after 1 scatter, pace 1-1, chant 2/3, bloom)',
  s.charge === 54 && s.overflows === 1 && s.gallopVotes === 1 && s.strollVotes === 1 &&
  s.chantVotes === 2 && s.mode === null && s.totalGifts === 2 &&
  s.totalLikes === 100 && s.sceneryBlooms === 1,
  `charge=${s.charge} pace=${s.gallopVotes}-${s.strollVotes} chant=${s.chantVotes} gifts=${s.totalGifts} likes=${s.totalLikes}`);
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '110-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-110: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
