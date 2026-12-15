// Depth proof for 120-myas-driving-school: node tests/depth-120.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (INK charge STAMP claim 60-99 = queue priority 80 + golden
// card, banked if unconfessed; 100 INK BURST delays next verdict + halves
// location progress floored at 0, counts/queue/paid boosts safe; GENTLE/
// STRICT first-to-3 mood vote affecting verdict score + judging interval;
// SKID chant x3 / periodic vs STEADY x3 + expiry bite, judging paused;
// RETEST x3 back-of-queue comeback once per location, re-armed on rotation;
// golden GOLDWHEEL every 5 gifts + shield; Driving Crew XP ranks persisted
// in localStorage), confession/follow/share/gift/like core unchanged
// (depth words exact-match intercepted BEFORE confession enqueue and none
// is a safe/chaos scoring keyword, so a depth word never queues, is never
// read aloud and never gets a verdict), 0 pageerrors, screenshots
// tests/screenshots/depth/120-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/120-myas-driving-school/?sim=1`;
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
// poll while pinging join events (human, no charge/XP) so quiet-room bots stay out
async function pollHuman(fn, maxTicks = 160) {
  let s = await state(), n = 0;
  for (let i = 0; i < maxTicks && !fn(s); i++) {
    await page.waitForTimeout(1500);
    await emit([{ type: 'join', name: 'Ping' + (n++) }]);
    s = await state();
  }
  return s;
}
const emitAround = evs => page.evaluate((list) => {
  const before = window.__tiklive.state();
  for (const e of list) window.TikLive.emit({ ...e, viewer: { name: e.name, photoUrl: '' } });
  return { before, after: window.__tiklive.state() };
}, evs);
const pumps = (n, pfx) => Array.from({ length: n }, (_, i) => ({ type: 'comment', name: pfx + i, text: 'STAMP' }));
const skid = pfx => [0, 1, 2].map(i => ({ type: 'comment', name: pfx + i, text: 'SKID' }));
const steady = pfx => [0, 1, 2].map(i => ({ type: 'comment', name: pfx + i, text: 'STEADY' }));
// charge to exactly 99 without a STAMP claim (it would claim at >=60):
// 9 pumps 54 + 3 large gifts 42 + confession 3
const to99 = pfx => [...pumps(9, pfx),
  { type: 'gift', name: pfx + 'Big1', coins: 999 }, { type: 'gift', name: pfx + 'Big2', coins: 999 },
  { type: 'gift', name: pfx + 'Big3', coins: 999 },
  { type: 'comment', name: pfx + 'Chat', text: 'almost there ' + pfx }];

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: charge 0, no votes/mode/hazard/comeback/wheel/shield/XP, periodic skid armed',
  s.phase === 'idle' && s.charge === 0 && s.stampClaims === 0 &&
  s.gentleVotes === 0 && s.strictVotes === 0 && s.mode === null && s.goldenPending === 0 &&
  s.comeback === null && s.shield === false && s.chantVotes === 0 && s.topFan === null &&
  s.hazards === 0 && s.hazardInMs > 0 && s.hazardInMs <= 50000 &&
  s.depthDelta.scoreBonus === 0 && s.depthDelta.intervalMult === 1 &&
  s.queueLength === 0 && s.verdicts === 0,
  `charge=${s.charge} mode=${s.mode} hazardInMs=${s.hazardInMs}`);
const rects = await page.evaluate(() => {
  // banner text flips idle (1-line vs 2-line flavour) and scene height
  // oscillates with it pre-existing; pin the 1-line text for the measure
  document.getElementById('ds-banner').textContent = '🚗 NEXT DRIVER, PLEASE…';
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#ds-header'),
    scene: r('#ds-scene'), stripText: document.getElementById('depth-strip').textContent,
    prompt: document.getElementById('ds-prompt').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE 48px row, below header, above scene, scene 1357px (unchanged; 1311 with 2-line banner, both before/after)',
  rects.strip.height === 48 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1356 && rects.scene.height <= 1358,
  JSON.stringify(rects));
check('strip teaches STAMP/GENTLE/STRICT/SKID/STEADY, prompt teaches confession',
  /STAMP/.test(rects.stripText) && /GENTLE/.test(rects.stripText) && /STRICT/.test(rects.stripText) &&
  /SKID/.test(rects.stripText) && /STEADY/.test(rects.stripText) && /confession/.test(rects.prompt),
  rects.stripText);
await page.screenshot({ path: path.join(OUT, '120-idle.png') });

// ---- 2) inactive depth words queue nobody; core confession/gift/etc unchanged ----
await reset();
let r = await emitAround([
  { type: 'comment', name: 'Cleo', text: 'STEADY' },
  { type: 'comment', name: 'Dan', text: 'RETEST' },
  { type: 'comment', name: 'Eve', text: 'GOLDWHEEL' },
]);
s = r.after;
check('STEADY/RETEST/GOLDWHEEL with nothing active: no queue, no charge/XP/shield/verdict',
  s.queueLength === 0 && s.currentDriver === null && s.charge === 0 &&
  s.steadyWins === 0 && s.comebackWins === 0 && s.goldwheelClaims === 0 &&
  s.verdicts === 0 && !s.fanXP.Cleo && !s.fanXP.Dan && !s.fanXP.Eve,
  `queue=${s.queueLength} charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Hank', text: 'stamp please' }]); // not exact-match
s = r.after;
check('"stamp please" is not a command: confession judged, charge +3, 2 XP, no claim',
  s.charge === 3 && s.stampClaims === 0 && s.currentDriver === 'Hank' && s.fanXP.Hank.xp === 2,
  `charge=${s.charge} current=${s.currentDriver}`);
await reset();
r = await emitAround([
  { type: 'follow', name: 'Eve' },                        // flag priority 20, +5 charge, +5 XP
  { type: 'share', name: 'Fay' },                         // flag priority 40, +5 charge, +3 XP
  { type: 'join', name: 'Gil' },                          // touch only
  { type: 'gift', name: 'Ruby', coins: 1 },               // small: flag 60, +6 charge, +5 XP
  { type: 'gift', name: 'Ruby', coins: 199 },             // medium: flag 60 golden, +10 charge, +8 XP
]);
s = r.after;
check('follow/share/join/gifts unchanged: flags banked, Ruby top donator 200, charge 26',
  s.flags.Eve.priority === 20 && s.flags.Fay.priority === 40 &&
  s.flags.Ruby.priority === 60 && s.flags.Ruby.golden === true && !s.flags.Gil &&
  s.topDonator.name === 'Ruby' && s.topDonator.coins === 200 && s.charge === 26 &&
  s.fanXP.Eve.xp === 5 && s.fanXP.Fay.xp === 3 && s.fanXP.Ruby.xp === 13 && s.giftsSeen === 2,
  `flags=${JSON.stringify(s.flags)} charge=${s.charge}`);
await emit([{ type: 'like', name: 'Ava', count: 100 }]); // +10 charge after batch
s = await pollUntil(st => st.charge === 36, 24, 250);
check('100 likes: likes counted, charge +10 (likes raise charge), no milestone yet',
  s.likes === 100 && s.likeMilestones === 0 && s.charge === 36,
  `likes=${s.likes} charge=${s.charge}`);
await reset();
r = await emitAround([{ type: 'gift', name: 'Zoe', coins: 999 }]); // large: instant verdict
s = r.after;
check('large gift unchanged: instant verdict for Zoe, charge +14, 20 XP, top donator',
  s.phase === 'reading' && s.currentDriver === 'Zoe' && s.charge === 14 &&
  s.fanXP.Zoe.xp === 20 && s.topDonator.name === 'Zoe',
  `phase=${s.phase} current=${s.currentDriver} charge=${s.charge}`);
await reset();
await emit([...skid('SK'), // pause judging so the queue can build
  { type: 'comment', name: 'Ann', text: 'I signal every turn' },
  { type: 'comment', name: 'Bob', text: 'I check my mirrors' },
  { type: 'comment', name: 'Cat', text: 'I wear a seatbelt' },
  { type: 'share', name: 'Cat' }]); // fast pass priority 40
s = await state();
check('queue priority unchanged: share fast-pass jumps Cat to front, charge 14 (3 confessions + share)',
  JSON.stringify(s.queue) === '["Cat","Ann","Bob"]' && s.charge === 14 && s.hazardActive === true,
  `queue=${s.queue} charge=${s.charge}`);

// ---- 3) GENTLE/STRICT mood vote: switchable, first to 3, score deltas real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'GENTLE' },
  { type: 'comment', name: 'Ben', text: 'strict' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'GENTLE' }]);
s = await state();
check('GENTLE leading 2-1 but under 3: no mood, voters +2 XP, no queue/charge',
  s.mode === null && s.gentleVotes === 2 && s.strictVotes === 1 && s.fanXP.Ava.xp === 2 &&
  s.charge === 0 && s.queueLength === 0 && s.depthDelta.scoreBonus === 0,
  `mode=${s.mode} votes=${s.gentleVotes}-${s.strictVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'STRICT' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'STRICT' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no mood, no double XP, no queue',
  s.mode === null && s.gentleVotes === 1 && s.strictVotes === 2 && s.fanXP.Cleo.xp === 2 && s.queueLength === 0,
  `votes=${s.gentleVotes}-${s.strictVotes}`);
await emit([{ type: 'comment', name: 'Dave', text: 'STRICT' }, // STRICT reaches 3
  { type: 'comment', name: 'Eve', text: 'STRICT' }]); // opens the next ballot
s = await state();
check('first to 3: STRICT mood ~45s, ballot resets (Eve opens next), score -1 / interval x0.7',
  s.mode === 'strict' && s.modeRemainingMs > 40000 && s.gentleVotes === 0 && s.strictVotes === 1 &&
  s.depthDelta.scoreBonus === -1 && s.depthDelta.intervalMult === 0.7 && s.queueLength === 0,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)} remain=${s.modeRemainingMs}`);
await emit([{ type: 'comment', name: 'Gil', text: 'GENTLE' },
  { type: 'comment', name: 'Hal', text: 'GENTLE' },
  { type: 'comment', name: 'Ivy', text: 'GENTLE' }]); // fresh vote replaces STRICT
s = await state();
check('fresh vote first to 3: GENTLE mood replaces STRICT, score +1 / interval x1.15',
  s.mode === 'gentle' && s.modeRemainingMs > 40000 &&
  s.depthDelta.scoreBonus === 1 && s.depthDelta.intervalMult === 1.15,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)}`);
await emit([{ type: 'comment', name: 'Jay', text: 'I signal every turn' }]); // raw score 2
s = await pollUntil(st => st.verdicts >= 1, 40, 250);
check('GENTLE lifts a raw-2 confession to APPROVED (score 3 = 2+1)',
  s.lastVerdict && s.lastVerdict.name === 'Jay' && s.lastVerdict.tier === 'approved' &&
  s.lastVerdict.score === 3,
  `last=${JSON.stringify(s.lastVerdict)}`);
await reset();
await emit(['Ava', 'Ben', 'Cleo'].map(name => ({ type: 'comment', name, text: 'STRICT' })));
await emit([{ type: 'comment', name: 'Jay', text: 'I always wear my seatbelt' }]); // raw score 3
s = await pollUntil(st => st.verdicts >= 1, 40, 250);
check('STRICT drops a raw-3 confession to LEARNER (score 2 = 3-1)',
  s.lastVerdict && s.lastVerdict.name === 'Jay' && s.lastVerdict.tier === 'learner' &&
  s.lastVerdict.score === 2,
  `last=${JSON.stringify(s.lastVerdict)}`);

// ---- 4) ink-charge boundaries 59 / 60 / 99 / 100, claim queue-aware ----
await reset();
await emit([...pumps(9, 'P'), { type: 'comment', name: 'Chat1', text: 'keep the wheels turning' }]); // 54+3=57
await emit([{ type: 'like', name: 'Liam', count: 20 }]); // +2 charge after batch
s = await pollUntil(st => st.charge === 59, 24, 250);
check('boundary setup: charge exactly 59 (9 pumps + confession + 20 likes), no claim yet',
  s.charge === 59 && s.stampClaims === 0, `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'New1', text: 'STAMP' }]);
check('STAMP at 59 does not claim: pumps +6 to 65, no flag/queue',
  r.after.charge === 65 && r.after.stampClaims === 0 && !r.after.flags.New1,
  `charge=${r.after.charge}`);
await reset();
await emit([...skid('SK2'), // pause judging
  { type: 'comment', name: 'Kira', text: 'I signal and yield' }]); // queued, charge 3
r = await emitAround([...pumps(10, 'Q'), { type: 'comment', name: 'Kira', text: 'STAMP' }]); // 3+60=63, claim
s = r.after;
check('STAMP claim at 63 by queued Kira: spent, priority 80 + golden card, pumpers no XP/queue, Kira 12 XP',
  s.stampClaims === 1 && s.charge === 0 &&
  s.queueDetail.length === 1 && s.queueDetail[0].name === 'Kira' &&
  s.queueDetail[0].priority === 80 && s.queueDetail[0].golden === true &&
  !s.fanXP.Q0 && s.fanXP.Kira.xp === 12,
  `queue=${JSON.stringify(s.queueDetail)} charge=${s.charge}`);
await reset();
r = await emitAround([...to99('S'), { type: 'comment', name: 'Wyn', text: 'STAMP' }]); // 99 then claim, one sync
s = r.after;
check('charge at 99 (claim-window edge) claimed before burst, queued paid gift confessions safe',
  s.overflows === 0 && s.giftsSeen === 3 && s.queueLength === 3,
  `charge=${s.charge} queue=${s.queueLength}`);
check('STAMP claim at 99 by unconfessed Wyn: priority 80 + golden banked, 10 XP, queue safe',
  s.stampClaims === 1 && s.charge === 0 &&
  s.flags.Wyn && s.flags.Wyn.priority === 80 && s.flags.Wyn.golden === true &&
  s.queueLength === 3 && s.fanXP.Wyn.xp === 10,
  `flags=${JSON.stringify(s.flags.Wyn)} queue=${s.queueLength}`);
await reset();
await emit(to99('T')); // 99, first large gift starts a verdict
s = await pollUntil(st => st.verdicts >= 1, 40, 250); // stamp lands, location progress 1
const beforeBurst = s;
r = await emitAround([{ type: 'comment', name: 'TBurst', text: 'burst the ink pad' }]); // +3 crosses 100
s = r.after;
check('charge hitting 100 unspent: INK BURST halves location progress 1->0, counts/queue/golden safe',
  s.overflows === 1 && s.charge === 0 && s.verdictsSinceTheme === 0 &&
  s.verdicts === beforeBurst.verdicts &&
  JSON.stringify(s.counts) === JSON.stringify(beforeBurst.counts) &&
  s.queueLength === r.before.queueLength + 1 &&
  s.queueDetail.filter(e => e.golden).length >= 2 && s.stampClaims === 0,
  `sinceTheme=${s.verdictsSinceTheme} queue=${s.queueLength} counts=${JSON.stringify(s.counts)}`);
await reset();
const drain3 = Array.from({ length: 3 }, (_, i) => i)
  .flatMap(i => [...to99('U' + i + '_'), { type: 'comment', name: 'UBurst' + i, text: 'burst it ' + i }]);
r = await emitAround(drain3); // 3 bursts sync, location progress floored at 0
s = r.after;
check('ink-burst floor: 3 bursts, location progress floored at 0, verdicts/queue never destroyed',
  s.overflows === 3 && s.verdictsSinceTheme === 0 && s.verdicts === 0 &&
  s.queueLength === 14 && s.giftsSeen === 9,
  `overflows=${s.overflows} queue=${s.queueLength} sinceTheme=${s.verdictsSinceTheme}`);

// ---- 5) SKID hazard: chant, steady, cooldown, expiry ----
await reset();
await emit([{ type: 'comment', name: 'Ben', text: 'SKID' },
  { type: 'comment', name: 'Cleo', text: 'SKID' },
  { type: 'comment', name: 'Cleo', text: 'SKID' }]); // duplicate ignored
s = await state();
check('SKID x2 distinct (duplicate ignored): chant 2/3, no hazard, chanters no queue/XP',
  s.chantVotes === 2 && s.hazards === 0 && s.hazardActive === false &&
  s.queueLength === 0 && !s.fanXP.Ben,
  `chant=${s.chantVotes}`);
await emit([{ type: 'comment', name: 'Dave', text: 'SKID' }]); // 3rd starts it
s = await state();
check('3rd SKID starts the hazard: skid on, STEADY open 0/3, chant reset',
  s.hazards === 1 && s.hazardActive === true && s.steady === 0 && s.chantVotes === 0,
  `hazards=${s.hazards} steady=${s.steady}`);
await emit([{ type: 'comment', name: 'Eve', text: 'SKID' }]);
s = await state();
check('SKID during the hazard is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'Front', text: 'I check my mirrors' }, // queued, charge 3
  { type: 'comment', name: 'Quinn', text: 'STEADY' },
  { type: 'comment', name: 'Ben', text: 'STEADY' },
  { type: 'comment', name: 'Ben', text: 'STEADY' }]); // duplicate ignored
s = await state();
check('STEADY x2 distinct (duplicate ignored): skid still on at 2/3, judging paused (Front queued), Quinn 5 XP',
  s.hazardActive === true && s.steady === 2 && s.phase === 'idle' &&
  s.queueLength === 1 && s.fanXP.Quinn.xp === 5,
  `steady=${s.steady} queue=${s.queueLength}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'STEADY' }]); // 3rd clears
s = await state();
check('3rd STEADY saves the skid: +10 charge (3+10=13), front driver golden, hazard spent, drivers +5 XP',
  s.steadyWins === 1 && s.hazardActive === false && s.steady === null &&
  s.charge === 13 && s.queueDetail[0].name === 'Front' && s.queueDetail[0].golden === true &&
  s.fanXP.Cleo.xp === 5,
  `charge=${s.charge} queue=${JSON.stringify(s.queueDetail)}`);
await emit(skid('CD')); // inside 15s cooldown
s = await state();
check('SKID chant inside cooldown is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await reset();
await emit(pumps(4, 'W')); // charge 24
await emit([...skid('HX'),
  { type: 'comment', name: 'Waiter', text: 'I yield at crosswalks' }]); // queued +3 = 27
s = await state();
check('expiry setup: charge 27, skid incoming, Waiter queued with judging paused',
  s.charge === 27 && s.hazardActive === true && s.steady === 0 &&
  s.phase === 'idle' && s.queueLength === 1,
  `charge=${s.charge} phase=${s.phase}`);
const hazardChip = await page.evaluate(() => document.getElementById('d-context').textContent);
check('hazard strip chip shows STEADY 0/3 for the screenshot', /STEADY 0\/3/.test(hazardChip), hazardChip);
await page.screenshot({ path: path.join(OUT, '120-busy.png') });
s = await pollHuman(st => st.hazardWins === 1, 12); // 8s counter window, join pings keep bots out
check('skid expiry: bite costs charge 27->12, queue safe, hazard spent, no steady win',
  s.hazardWins === 1 && s.steadyWins === 0 && s.hazardActive === false &&
  s.charge === 12 && s.queueLength === 1 && s.queue[0] === 'Waiter',
  `charge=${s.charge} queue=${s.queue} hazardWins=${s.hazardWins}`);

// ---- 6) golden GOLDWHEEL every 5 gifts + shield vs ink burst ----
await reset();
r = await emitAround([...[0, 1, 2, 3, 4].map(i => ({ type: 'gift', name: 'Uma', coins: 10 })),
  { type: 'comment', name: 'Vera', text: 'GOLDWHEEL' }]); // one sync
s = r.after;
check('5 small gifts: charge 30, GOLDWHEEL dropped and claimed, no comeback yet',
  s.charge === 30 && s.giftsSeen === 5 && s.comeback === null,
  `charge=${s.charge} gifts=${s.giftsSeen}`);
check('GOLDWHEEL by unconfessed Vera: priority 90 + golden banked, shield up, Vera 15 XP',
  s.goldwheelClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  s.flags.Vera && s.flags.Vera.priority === 90 && s.flags.Vera.golden === true &&
  s.fanXP.Vera.xp === 15,
  `shield=${s.shield} flags=${JSON.stringify(s.flags.Vera)}`);
await emit([{ type: 'comment', name: 'Wyn', text: 'GOLDWHEEL' }]); // nothing pending
s = await state();
check('GOLDWHEEL with none pending is a no-op', s.goldwheelClaims === 1 &&
  !s.flags.Wyn && !s.fanXP.Wyn,
  `claims=${s.goldwheelClaims}`);
r = await emitAround([{ type: 'gift', name: 'XBig1', coins: 999 }, { type: 'gift', name: 'XBig2', coins: 999 },
  { type: 'gift', name: 'XBig3', coins: 999 },               // 30+42=72, no STAMP claim window used
  { type: 'comment', name: 'XChat', text: 'shield the ink' }, // +3 = 75
  { type: 'share', name: 'XShare' },                          // +5 = 80
  { type: 'follow', name: 'XFollow' },                        // +5 = 85
  { type: 'gift', name: 'XMed', coins: 199 },                 // +10 = 95
  { type: 'comment', name: 'XChat2', text: 'almost bursting' }, // +3 = 98
  { type: 'share', name: 'XShare2' }]);                       // +5 crosses 100 sync
check('ink burst: golden-wheel shield absorbs it (shield spent, location progress untouched, flags safe)',
  r.after.overflows === 1 && r.after.shield === false && r.after.shieldedPenalties === 1 &&
  r.after.charge === 0 && r.after.verdictsSinceTheme === 0 &&
  r.after.flags.Vera && r.after.flags.Vera.priority === 90,
  `shield=${r.after.shield} flags=${JSON.stringify(r.after.flags.Vera)}`);
await reset();
await emit([...skid('SK3'), { type: 'comment', name: 'Ben', text: 'I signal every turn' }]); // queued, charge 3
r = await emitAround([...[0, 1, 2, 3, 4].map(i => ({ type: 'gift', name: 'Uma', coins: 10 })),
  { type: 'comment', name: 'Ben', text: 'GOLDWHEEL' }]);
s = r.after;
check('GOLDWHEEL by queued Ben: shield up, priority 90 + golden on his entry, Ben 17 XP',
  s.goldwheelClaims === 1 && s.shield === true &&
  s.queueDetail[0].name === 'Ben' && s.queueDetail[0].priority === 90 &&
  s.queueDetail[0].golden === true && s.fanXP.Ben.xp === 17,
  `shield=${s.shield} queue=${JSON.stringify(s.queueDetail)}`);

// ---- 7) RETEST comeback: back of queue, once per location, re-arm ----
await reset();
await emit([...skid('SK4'), // pause judging so 4+ can queue
  { type: 'comment', name: 'First', text: 'I signal every turn' },
  { type: 'comment', name: 'Second', text: 'I check my mirrors' },
  { type: 'comment', name: 'Third', text: 'I wear a seatbelt' },
  { type: 'comment', name: 'Last', text: 'I yield at crosswalks' }]);
s = await state();
check('4 drivers waiting: RETEST comeback opens targeting back-of-queue Last, x0',
  s.queueLength === 4 && s.comeback === 0 && s.comebackTarget === 'Last' &&
  s.comebackUsed === false && s.comebackWins === 0,
  `queue=${s.queue} comeback=${s.comeback} target=${s.comebackTarget}`);
r = await emitAround([
  { type: 'comment', name: 'Ben', text: 'RETEST' },
  { type: 'comment', name: 'Ben', text: 'RETEST' }, // duplicate ignored
  { type: 'comment', name: 'Cleo', text: 'RETEST' }]);
s = r.after;
check('RETEST x2 distinct (duplicate ignored): comeback 2/3, voters +10 XP, queue nobody',
  s.comeback === 2 && s.fanXP.Ben.xp === 10 && s.fanXP.Cleo.xp === 10 && s.queueLength === 4,
  `comeback=${s.comeback}`);
r = await emitAround([{ type: 'comment', name: 'Dave', text: 'RETEST' }]); // 3rd rallies, sync
s = r.after;
check('3rd RETEST lifts Last to front: priority 90 + golden, spent this location, Dave 10 XP',
  s.comebackWins === 1 && s.comeback === null && s.comebackUsed === true &&
  s.queue[0] === 'Last' && s.queueDetail[0].priority === 90 &&
  s.queueDetail[0].golden === true && s.fanXP.Dave.xp === 10,
  `queue=${s.queue} detail=${JSON.stringify(s.queueDetail[0])}`);
await emit([{ type: 'comment', name: 'Fifth', text: 'I drive safely' }]); // back again, same location
s = await state();
check('back-of-queue again same location: RETEST stays spent (once per location)',
  s.comeback === null && s.comebackUsed === true && s.queueLength === 5,
  `comeback=${s.comeback} used=${s.comebackUsed}`);
await page.evaluate(() => document.getElementById('ds-btn-theme').click()); // rotate location
await page.waitForTimeout(600); // depth tick re-opens comeback
s = await state();
check('next location: RETEST re-armed and reopens for the new back-of-queue driver',
  s.themeIndex === 1 && s.comebackUsed === false && s.comeback === 0 &&
  s.comebackTarget === s.queue[s.queue.length - 1] && s.comebackTarget !== 'Last',
  `theme=${s.themeIndex} comeback=${s.comeback} target=${s.comebackTarget} queue=${s.queue}`);

// ---- 8) XP ranks persist across reload; reset clears ----
await reset();
await emit([{ type: 'comment', name: 'Yara', text: 'I signal every turn' }, // +2 XP
  { type: 'share', name: 'Yara' },                                          // +3 XP
  { type: 'follow', name: 'Yara' }]);                                       // +5 XP = 10 -> Provisional
s = await state();
check('Yara earns 10 XP and ranks up to Provisional', s.fanXP.Yara.xp === 10 && s.fanXP.Yara.rank === 1 &&
  s.topFan.name === 'Yara' && s.topFan.rank === 'Provisional' && s.charge === 13,
  `xp=${s.fanXP.Yara.xp} rank=${s.topFan.rank} charge=${s.charge}`);
await page.reload({ waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Yara 10 XP Provisional on top), charge fresh',
  s.fanXP.Yara && s.fanXP.Yara.xp === 10 && s.topFan.name === 'Yara' &&
  s.topFan.rank === 'Provisional' && s.charge === 0,
  `top=${JSON.stringify(s.topFan)} charge=${s.charge}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('120-myas-driving-school-crew'));
check('reset clears crew XP + localStorage (fresh licence book)', s.topFan === null && stored === null &&
  s.charge === 0 && s.queueLength === 0 && s.verdicts === 0,
  `stored=${stored}`);

// ---- 9) flood ----
await reset();
const flood = [];
for (let i = 0; i < 20; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: 'I drive safely number ' + i });
flood.push({ type: 'comment', name: 'Fan0', text: 'GENTLE' },
  { type: 'comment', name: 'Fan1', text: 'STRICT' },
  { type: 'comment', name: 'Fan2', text: 'SKID' },
  { type: 'comment', name: 'Fan3', text: 'SKID' },
  { type: 'gift', name: 'Guard0', coins: 10 },
  { type: 'gift', name: 'Pilot0', coins: 199 },
  { type: 'like', name: 'Fan0', count: 100 },
  { type: 'share', name: 'Guard1' },
  { type: 'follow', name: 'Fan2' });
await emit(flood);
s = await pollUntil(st => st.charge === 96 && st.likes === 100, 40, 250);
check('flood survived, depth state sane (charge 96, vote 1-1, chant 2/3, queue 19, comeback open)',
  s.charge === 96 && s.overflows === 0 && s.queueLength === 19 &&
  s.gentleVotes === 1 && s.strictVotes === 1 && s.chantVotes === 2 && s.mode === null &&
  s.giftsSeen === 2 && s.likes === 100 && s.comeback === 0,
  `charge=${s.charge} queue=${s.queueLength} vote=${s.gentleVotes}-${s.strictVotes} chant=${s.chantVotes} gifts=${s.giftsSeen} likes=${s.likes} comeback=${s.comeback}`);
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '120-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-120: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
