// Depth proof for 090-sky-tower: node tests/depth-090.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (wind-charge SOAR claim 60-99 +40 steps / 100 wind shear
// slip floored at the earned milestone, WINGS/GALE first-to-3 sky vote with
// real comment-x2 and like-batch-x3 effects, CROSSWIND GUST x3 distinct vs
// ANCHOR x3 + expiry slip, RALLY x3 trailing-side comeback locked + re-armed
// per round, GOLDEN FEATHER every 5 gifts +shield vs shear and crosswind,
// Climber XP ranks persisted in localStorage), normal UP/DOWN comment/like/
// gift/share/follow flow and hold/round loop unchanged (depth words
// intercepted before the UP/DOWN path and never pick a side themselves; only
// a successful SOAR/FEATHER benefit joins the claimer), 0 pageerrors,
// screenshots tests/screenshots/depth/090-*.png. Exact accounting uses
// reset+emit in one JS turn so the empty-room AI breeze cannot interleave;
// hazard expiry waits are the 8s counter window.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
let chromium;
try { ({ chromium } = await import('playwright')); }
catch {
  const cand = [process.env.PLAYWRIGHT_MODULE,
    new URL('../../../Desktop/ricksclips-style/tools/node_modules/playwright/index.mjs', import.meta.url).href,
    '/home/hatch/workspace/tools/pagedb/node_modules/playwright/index.mjs'].filter(Boolean);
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
const URL1 = `http://127.0.0.1:${port}/games/090-sky-tower/?sim=1`;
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
const reset = async () => { await page.evaluate(() => window.__tiklive.reset()); await page.waitForTimeout(250); };
// reset + emit + snapshot in one JS turn: breeze/timers cannot interleave
const resetWith = async evs => { await page.waitForTimeout(1700); // outlast engine 1200ms comment dedupe
  return page.evaluate((list) => {
  window.__tiklive.reset();
  for (const e of list) window.TikLive.emit({ ...e, viewer: { name: e.name, photoUrl: '' } });
  return window.__tiklive.state();
}, evs); };
const emitAround = evs => page.evaluate((list) => {
  const before = window.__tiklive.state();
  for (const e of list) window.TikLive.emit({ ...e, viewer: { name: e.name, photoUrl: '' } });
  return { before, after: window.__tiklive.state() };
}, evs);
async function pollUntil(fn, maxTicks = 56, tickMs = 250) {
  let s = await state();
  for (let i = 0; i < maxTicks && !fn(s); i++) { await page.waitForTimeout(tickMs); s = await state(); }
  return s;
}
const side = (st, name) => (st.sides.find(x => x.name === name) || {}).side || null;
const pumps = n => Array.from({ length: n }, (_, i) => ({ type: 'comment', name: 'Pump' + i, text: 'SOAR' }));
const cheers = (n, tag) => Array.from({ length: n }, (_, i) => ({ type: 'comment', name: tag + i, text: 'go go' }));

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
await reset();
let s = await state();
check('idle defaults: step ~200/1000 climb, wind 0, no votes/mode/hazard/rally/feather/shield/crew, periodic crosswind armed',
  s.phase === 'climb' && s.step >= 200 && s.step <= 206 && s.stepTarget === 1000 &&
  s.charge === 0 && s.soarClaims === 0 && s.wingsVotes === 0 && s.galeVotes === 0 &&
  s.skyMode === null && s.goldenPending === 0 && s.rally === null && s.shield === false &&
  s.gustVotes === 0 && s.topCrew === null && s.hazards === 0 &&
  s.hazardInMs > 0 && s.hazardInMs <= 50000,
  `step=${s.step} charge=${s.charge} hazardInMs=${s.hazardInMs}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#st-header'),
    scene: r('#st-scene'), cta: document.getElementById('st-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE 48px row, below header, above scene, scene 966px (unchanged, top ~334 vs 339 before)',
  rects.strip.height === 48 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height === 966 &&
  rects.scene.top >= 325 && rects.scene.top <= 345,
  JSON.stringify(rects));
check('CTA teaches SOAR/ANCHOR/FEATHER', /SOAR/.test(rects.cta) && /ANCHOR/.test(rects.cta) && /FEATHER/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '090-idle.png') });

// ---- 2) inactive depth words pick no side; non-exact text is base game ----
s = await resetWith([
  { type: 'comment', name: 'Cleo', text: 'ANCHOR' },
  { type: 'comment', name: 'Dan', text: 'RALLY' },
  { type: 'comment', name: 'Eve', text: 'FEATHER' },
]); // nothing active: no side, no step, no charge, no XP
check('ANCHOR/RALLY/FEATHER with nothing active: no side/step/charge/XP',
  s.step === 200 && s.sides.length === 0 && s.charge === 0 &&
  s.anchorWins === 0 && s.rallyWins === 0 && s.featherClaims === 0 &&
  !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve,
  `step=${s.step} sides=${s.sides.length} charge=${s.charge}`);
let r = await emitAround([{ type: 'comment', name: 'Hank', text: 'soar please' }]); // not exact-match
s = r.after;
check('"soar please" is not a command: no side/step, chat charges wind 3, 1 XP, no claim',
  s.step === r.before.step && !side(s, 'Hank') && s.charge === r.before.charge + 3 && s.soarClaims === 0 &&
  s.crew.Hank && s.crew.Hank.xp === 1, `step=${s.step} charge=${s.charge}`);
r = await emitAround([
  { type: 'comment', name: 'Ivy', text: 'up soar' }, // base UP word wins, not a depth word
  { type: 'comment', name: 'Ivy', text: 'UP' },      // step cooldown + charge gate block repeats
]);
s = r.after;
check('"up soar" is base UP (+1, joins UP); instant repeat rate-limited, wind 6 total',
  s.step === r.before.step + 1 && side(s, 'Ivy') === 'up' && s.charge === r.before.charge + 3 && s.soarClaims === 0,
  `step=${s.step} charge=${s.charge}`);

// ---- 3) normal flow exact ----
s = await resetWith([
  { type: 'comment', name: 'Ava', text: 'UP' },
  { type: 'comment', name: 'Maya', text: 'DOWN' },
  { type: 'like', name: 'Ava', count: 20 },
  { type: 'gift', name: 'Ava', coins: 10 },
  { type: 'gift', name: 'Maya', coins: 199 },
  { type: 'follow', name: 'Ethan' },
  { type: 'share', name: 'Ava' },
]);
check('comment/like-batch/eagle/shower/follow/share unchanged: step 86, power 87-201, wind 34, XP Ava 9 Maya 9 Ethan 5',
  s.step === 86 && s.power.up === 87 && s.power.down === 201 && s.charge === 34 &&
  s.upSupporters === 2 && s.downSupporters === 1 && s.giftsSeen === 2 &&
  s.lifters[0].name === 'Ava' && s.lifters[0].steps === 61 &&
  s.draggers[0].name === 'Maya' && s.draggers[0].steps === 201 &&
  s.crew.Ava.xp === 9 && s.crew.Maya.xp === 9 && s.crew.Ethan.xp === 5 && s.rally === null,
  `step=${s.step} power=${s.power.up}-${s.power.down} charge=${s.charge}`);

// ---- 4) WINGS/GALE vote: switchable, first to 3, real effects ----
s = await resetWith([{ type: 'comment', name: 'Ava', text: 'UP' }]); // step 201, wind 3
r = await emitAround([
  { type: 'comment', name: 'Ben', text: 'WINGS' },
  { type: 'comment', name: 'Cleo', text: 'WINGS' },
  { type: 'comment', name: 'Dan', text: 'GALE' },
]);
s = r.after;
check('WINGS leading 2-1 but under 3: no sky mode, voters +2 XP, no side/charge/step',
  s.wingsVotes === 2 && s.galeVotes === 1 && s.skyMode === null && s.step === 201 &&
  s.charge === 3 && !side(s, 'Ben') && s.crew.Ben.xp === 2 && s.crew.Dan.xp === 2,
  `votes=${s.wingsVotes}-${s.galeVotes} charge=${s.charge}`);
r = await emitAround([
  { type: 'comment', name: 'Ben', text: 'GALE' }, // switch flips it 1-2
  { type: 'comment', name: 'Dan', text: 'GALE' }, // duplicate no-op
]);
s = r.after;
check('switching flips it 1-2, duplicate is a no-op: still no mode, no double XP',
  s.wingsVotes === 1 && s.galeVotes === 2 && s.skyMode === null && s.crew.Ben.xp === 2,
  `votes=${s.wingsVotes}-${s.galeVotes}`);
r = await emitAround([{ type: 'comment', name: 'Eve', text: 'GALE' }]);
s = r.after;
check('first to 3: GALE sky for ~45s, votes reset, Eve picked no side',
  s.skyMode === 'gale' && s.modeRemainingMs > 40000 && s.wingsVotes === 0 &&
  s.galeVotes === 0 && !side(s, 'Eve'), `mode=${s.skyMode} ms=${s.modeRemainingMs}`);
r = await emitAround([{ type: 'like', name: 'Ava', count: 20 }]);
s = r.after;
check('GALE effect: 20-like batch moves +3 (201->204), wind 5',
  s.step === 204 && s.charge === 5, `step=${s.step} charge=${s.charge}`);
await page.waitForTimeout(1300); // same voters re-voting: outlast dedupe
r = await emitAround([
  { type: 'comment', name: 'Ben', text: 'WINGS' },
  { type: 'comment', name: 'Cleo', text: 'WINGS' },
  { type: 'comment', name: 'Dan', text: 'WINGS' },
  { type: 'comment', name: 'Maya', text: 'DOWN' },
  { type: 'comment', name: 'Finn', text: 'UP' },
]);
s = r.after;
check('fresh vote first to 3: WINGS replaces GALE, comment steps double (DOWN -2, UP +2, step 204), wind 11',
  s.skyMode === 'wings' && s.modeRemainingMs > 40000 && s.step === 204 &&
  s.charge === 11 && side(s, 'Maya') === 'down' && side(s, 'Finn') === 'up',
  `mode=${s.skyMode} step=${s.step} charge=${s.charge}`);

// ---- 5) SOAR pump, claim at exactly 60, boundary 59 ----
s = await resetWith([{ type: 'comment', name: 'Ava', text: 'UP' }, ...pumps(9),
  { type: 'like', name: 'Ava', count: 30 }]); // wind 3+54+3=60, step 202
check('9 SOAR pumps + likes charge wind to exactly 60, pumpers pick no side/XP',
  s.charge === 60 && s.step === 202 && s.sides.length === 1 && !s.crew.Pump0 &&
  s.soarClaims === 0, `charge=${s.charge} step=${s.step}`);
const stripText = await page.evaluate(() =>
  [...document.querySelectorAll('#depth-strip .d-chip')].map(e => e.textContent).join(' | '));
check('strip DOM shows SOAR ready/vote/context/rank', /SOAR 60/.test(stripText) &&
  /WINGS/.test(stripText) && /feather/.test(stripText) && /XP/.test(stripText), stripText);
await page.screenshot({ path: path.join(OUT, '090-feature.png') });
r = await emitAround([{ type: 'comment', name: 'Vic', text: 'SOAR' }]);
s = r.after;
check('SOAR claim at exactly 60 by new viewer: +40 steps (202->242), joins UP, wind spent, 10 XP',
  s.step === 242 && s.charge === 0 && s.soarClaims === 1 && side(s, 'Vic') === 'up' &&
  s.crew.Vic.xp === 10 && s.lifters.find(x => x.name === 'Vic').steps === 40,
  `step=${s.step} charge=${s.charge}`);
s = await resetWith([{ type: 'comment', name: 'Ava', text: 'UP' }, ...pumps(8),
  { type: 'like', name: 'Ava', count: 80 }]); // wind 3+48+8=59, step 205
check('wind at 59 (claim-window edge below): no claim yet', s.charge === 59 &&
  s.step === 205 && s.soarClaims === 0, `charge=${s.charge} step=${s.step}`);
r = await emitAround([{ type: 'comment', name: 'Vic', text: 'SOAR' }]); // 59<60: pumps +6 -> 65
s = r.after;
check('SOAR at 59 only pumps (+6 -> 65): no surge, no side, step unchanged',
  s.charge === 65 && s.step === 205 && s.soarClaims === 0 && !side(s, 'Vic'),
  `charge=${s.charge} step=${s.step}`);
await page.waitForTimeout(1300); // Vic again: outlast dedupe
r = await emitAround([{ type: 'comment', name: 'Vic', text: 'SOAR' }]); // now 65: claims
s = r.after;
check('SOAR at 65 claims: +40 (205->245), wind spent', s.step === 245 &&
  s.charge === 0 && s.soarClaims === 1, `step=${s.step} charge=${s.charge}`);

// ---- 6) boundary 99/100: wind shear floored at milestone ----
s = await resetWith([
  { type: 'comment', name: 'Ava', text: 'UP' },
  { type: 'comment', name: 'Maya', text: 'DOWN' },
  { type: 'gift', name: 'Ava', coins: 199 },       // step 400, wind 16, milestone 4
  { type: 'like', name: 'Ava', count: 100 },        // +5 steps, wind 26
  ...cheers(10, 'CheerA'),                          // wind 56 (SOAR would claim at 60+)
  { type: 'share', name: 'Ava' },                   // +10, wind 61
  { type: 'follow', name: 'Finn' },                 // +25, wind 66
  { type: 'gift', name: 'Ava', coins: 10 },         // +50, wind 72
  { type: 'like', name: 'Ava', count: 100 },        // +5, wind 82
  ...cheers(5, 'CheerB'),                           // wind 97
  { type: 'like', name: 'Ava', count: 20 },         // +1, wind 99
]);
check('wind at 99 (claim-window edge), step 496, no shear yet',
  s.charge === 99 && s.step === 496 && s.overflows === 0 && s.highestMilestone === 4,
  `charge=${s.charge} step=${s.step}`);
r = await emitAround([{ type: 'like', name: 'Ava', count: 10 }]); // +1 step, wind 100 -> shear
s = r.after;
check('wind hitting 100 unspent: SHEAR slips 30 (496->466), floored above milestone 400, climb continues',
  s.overflows === 1 && s.charge === 0 && s.step === 466 && s.phase === 'climb' &&
  s.highestMilestone === 4 && s.soarClaims === 0,
  `step=${s.step} overflows=${s.overflows}`);

// ---- 7) golden feather every 5 gifts + shield vs shear ----
s = await resetWith([{ type: 'comment', name: 'Ava', text: 'UP' },
  ...Array.from({ length: 5 }, () => ({ type: 'gift', name: 'Ava', coins: 10 }))]);
check('5 small gifts: step 451, wind 33, GOLDEN FEATHER pending, Ava 26 XP Sherpa',
  s.step === 451 && s.charge === 33 && s.goldenPending === 1 && s.giftsSeen === 5 &&
  s.crew.Ava.xp === 26 && s.crew.Ava.rank === 2 && s.topCrew.name === 'Ava' &&
  s.topCrew.rank === 'Sherpa', `step=${s.step} charge=${s.charge} xp=${s.crew.Ava.xp}`);
r = await emitAround([{ type: 'comment', name: 'Vic', text: 'FEATHER' }]);
s = r.after;
check('FEATHER claims golden feather: Vic +25 (451->476), joins UP, shield up, 15 XP',
  s.step === 476 && s.shield === true && s.goldenPending === 0 &&
  s.featherClaims === 1 && side(s, 'Vic') === 'up' && s.crew.Vic.xp === 15,
  `step=${s.step} shield=${s.shield}`);
r = await emitAround([...cheers(10, 'CheerC'), { type: 'like', name: 'Ava', count: 100 },
  ...cheers(8, 'CheerD'), { type: 'like', name: 'Ava', count: 30 }]);
s = r.after; // wind 33+30+10+24+3=100 -> shear, shield absorbs; likes +6 steps
check('shear at 100: golden shield absorbs it (shield spent, step 482 untouched by slip)',
  s.overflows === 1 && s.charge === 0 && s.shield === false &&
  s.shieldedPenalties === 1 && s.step === 482,
  `step=${s.step} shielded=${s.shieldedPenalties}`);

// ---- 8) CROSSWIND: GUST x3 distinct vs ANCHOR x3 ----
s = await resetWith([
  { type: 'comment', name: 'Ava', text: 'UP' },
  { type: 'comment', name: 'Maya', text: 'DOWN' },
  { type: 'comment', name: 'Ben', text: 'GUST' },
  { type: 'comment', name: 'Cleo', text: 'GUST' },
  { type: 'comment', name: 'Ben', text: 'GUST' }, // duplicate ignored
]);
check('GUST x2 distinct (duplicate ignored): chant at 2/3, no crosswind, chanters no side/XP',
  s.gustVotes === 2 && s.hazards === 0 && !s.hazardActive && !side(s, 'Ben') &&
  !s.crew.Ben && s.step === 200, `gust=${s.gustVotes} hazards=${s.hazards}`);
r = await emitAround([{ type: 'comment', name: 'Dan', text: 'GUST' }]);
s = r.after;
check('3rd GUST starts the crosswind: hazard on, ANCHOR open, chant reset',
  s.hazards === 1 && s.hazardActive === true && s.anchor === 0 && s.gustVotes === 0,
  `hazards=${s.hazards} anchor=${s.anchor}`);
r = await emitAround([{ type: 'comment', name: 'Eve', text: 'GUST' }]);
s = r.after;
check('GUST during crosswind is a no-op', s.hazards === 1 && s.gustVotes === 0,
  `hazards=${s.hazards}`);
r = await emitAround([
  { type: 'comment', name: 'Ben', text: 'ANCHOR' },
  { type: 'comment', name: 'Cleo', text: 'ANCHOR' },
  { type: 'comment', name: 'Ben', text: 'ANCHOR' }, // duplicate ignored
]);
s = r.after;
check('ANCHOR x2 distinct (duplicate ignored): crosswind still on at 2/3, no sides from ANCHOR',
  s.hazardActive === true && s.anchor === 2 && !side(s, 'Ben'),
  `anchor=${s.anchor}`);
r = await emitAround([{ type: 'comment', name: 'Dan', text: 'ANCHOR' }]);
s = r.after;
check('3rd ANCHOR anchors the climber: +10 wind (6->16), crosswind spent, anchorers +5 XP, step untouched',
  s.anchorWins === 1 && s.hazardActive === false && s.charge === 16 &&
  s.step === 200 && s.crew.Ben.xp === 5 && s.crew.Dan.xp === 5,
  `charge=${s.charge} step=${s.step}`);
// hazard screenshot in its own setup (a slow screenshot must not eat the 8s window above)
s = await resetWith([{ type: 'comment', name: 'Ava', text: 'UP' },
  { type: 'comment', name: 'Ben', text: 'GUST' },
  { type: 'comment', name: 'Cleo', text: 'GUST' },
  { type: 'comment', name: 'Dan', text: 'GUST' }]);
s = await pollUntil(x => x.hazardActive && x.anchor === 0, 20, 100);
const hazardChip = await page.evaluate(() => document.getElementById('d-context').textContent);
check('hazard strip chip shows ANCHOR 0/3 for the screenshot', /ANCHOR 0\/3/.test(hazardChip), hazardChip);
await page.screenshot({ path: path.join(OUT, '090-hazard.png') });

// ---- 9) crosswind expiry bite + shield blocks it ----
s = await resetWith([{ type: 'comment', name: 'Ava', text: 'UP' },
  { type: 'gift', name: 'Ava', coins: 199 }, // step 401, wind 13, milestone 4
  { type: 'comment', name: 'Ben', text: 'GUST' },
  { type: 'comment', name: 'Cleo', text: 'GUST' },
  { type: 'comment', name: 'Dan', text: 'GUST' }]);
check('expiry setup: crosswind incoming, step 401, wind 13',
  s.hazardActive === true && s.step === 401 && s.charge === 13,
  `step=${s.step} charge=${s.charge}`);
s = await pollUntil(x => x.hazardWins === 1, 56); // 8s window expires uncountered
check('crosswind expiry: bite slips only to milestone floor (401->400, milestone progress kept), wind 13->0, climb continues',
  s.hazardWins === 1 && s.step === 400 && s.charge === 0 && s.phase === 'climb' &&
  s.highestMilestone === 4, `step=${s.step} charge=${s.charge}`);
s = await resetWith([{ type: 'comment', name: 'Ava', text: 'UP' },
  ...Array.from({ length: 5 }, () => ({ type: 'gift', name: 'Ava', coins: 10 })),
  { type: 'comment', name: 'Vic', text: 'FEATHER' }, // step 476, shield up, wind 33
  { type: 'comment', name: 'Ben', text: 'GUST' },
  { type: 'comment', name: 'Cleo', text: 'GUST' },
  { type: 'comment', name: 'Dan', text: 'GUST' }]);
check('shield-vs-crosswind setup: shield up, crosswind incoming, step 476',
  s.shield === true && s.hazardActive === true && s.step === 476,
  `step=${s.step} shield=${s.shield}`);
s = await pollUntil(x => x.hazardWins === 1, 56);
check('crosswind expiry: golden shield absorbs the bite (step 476, wind 33 untouched)',
  s.hazardWins === 1 && s.shield === false && s.shieldedPenalties === 1 &&
  s.step === 476 && s.charge === 33, `step=${s.step} charge=${s.charge}`);

// ---- 10) RALLY comeback: lock, spend, re-arm next round ----
s = await resetWith([
  { type: 'comment', name: 'Ava', text: 'UP' },
  { type: 'comment', name: 'Maya', text: 'DOWN' },
  { type: 'gift', name: 'Ava', coins: 199 }, // step 400, power 201-1
]);
s = await pollUntil(x => x.rally !== null, 20, 100);
check('DOWN 200 power behind: RALLY comeback opens locked on DOWN',
  s.rally === 0 && s.rallyTarget === 'down' && s.rallyUsed === false,
  `rally=${s.rally} target=${s.rallyTarget}`);
r = await emitAround([
  { type: 'comment', name: 'Ben', text: 'RALLY' },
  { type: 'comment', name: 'Cleo', text: 'RALLY' },
  { type: 'comment', name: 'Ben', text: 'RALLY' }, // duplicate ignored
  { type: 'gift', name: 'Maya', coins: 199 },     // gap closes 201-201, target stays locked
]);
s = r.after;
check('RALLY x2 distinct (duplicate ignored), gap closed but target locked DOWN, step 200',
  s.rally === 2 && s.rallyTarget === 'down' && s.step === 200 &&
  s.power.up === 201 && s.power.down === 201, `rally=${s.rally} step=${s.step}`);
r = await emitAround([{ type: 'comment', name: 'Dan', text: 'RALLY' }]);
s = r.after;
check('3rd RALLY pushes locked DOWN -60 (200->140), voters 10 XP/no side, comeback spent',
  s.step === 140 && s.rallyWins === 1 && s.rallyUsed === true && s.rally === null &&
  s.power.down === 261 && s.crew.Ben.xp === 10 && !side(s, 'Ben'),
  `step=${s.step} powerDown=${s.power.down}`);
r = await emitAround([{ type: 'gift', name: 'Ava', coins: 999 }]); // step 640, gap 440
await page.waitForTimeout(600);
s = await state();
check('RALLY spent this round: still closed despite 440 gap (re-arms next round)',
  s.rally === null && s.rallyUsed === true && s.step === 640,
  `rally=${s.rally} step=${s.step}`);
await emit([{ type: 'gift', name: 'Ava', coins: 999 }]); // summit -> hold -> UP round win
s = await pollUntil(x => x.phase === 'roundend', 40, 250);
check('summit hold expires: UP wins round 1 (loop unchanged)',
  s.phase === 'roundend' && s.scores.up === 1 && s.round === 1,
  `phase=${s.phase} scores=${s.scores.up}-${s.scores.down}`);
s = await pollUntil(x => x.round === 2 && x.phase === 'climb', 40, 250);
check('round 2 starts at step 200, RALLY re-armed', s.round === 2 && s.step === 200 &&
  s.rallyUsed === false && s.rally === null, `round=${s.round} step=${s.step}`);
await emit([
  { type: 'gift', name: 'Ava', coins: 199 },
  { type: 'comment', name: 'Maya', text: 'DOWN' },
]);
s = await pollUntil(x => x.rally !== null, 20, 100);
check('RALLY re-opened in round 2 locked on DOWN again',
  s.rally === 0 && s.rallyTarget === 'down' && s.step === 399,
  `rally=${s.rally} target=${s.rallyTarget} step=${s.step}`);

// ---- 11) XP persistence across reload + reset clears ----
s = await resetWith([
  { type: 'comment', name: 'Ava', text: 'UP' },
  { type: 'gift', name: 'Ava', coins: 999 },
  { type: 'follow', name: 'Ava' },
]); // Ava XP 1+20+5=26 Sherpa, step 726
check('XP setup: Ava 26 XP Sherpa on top', s.topCrew && s.topCrew.name === 'Ava' &&
  s.topCrew.xp === 26 && s.topCrew.rank === 'Sherpa' && s.step === 726,
  `topCrew=${JSON.stringify(s.topCrew)} step=${s.step}`);
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ava 26 XP Sherpa), wind fresh',
  s.topCrew && s.topCrew.name === 'Ava' && s.topCrew.xp === 26 &&
  s.topCrew.rank === 'Sherpa' && s.charge === 0,
  `topCrew=${JSON.stringify(s.topCrew)} charge=${s.charge}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('090-sky-tower-crew'));
check('reset clears crew + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 12) flood / busy ----
const flood = [];
for (let i = 0; i < 10; i++) flood.push({ type: 'comment', name: 'Up' + i, text: 'UP' });
for (let i = 0; i < 5; i++) flood.push({ type: 'comment', name: 'Dn' + i, text: 'DOWN' });
flood.push(
  { type: 'comment', name: 'Ben', text: 'WINGS' },
  { type: 'comment', name: 'Cleo', text: 'WINGS' },
  { type: 'comment', name: 'Dan', text: 'GALE' },
  { type: 'comment', name: 'Eve', text: 'GALE' },
  { type: 'comment', name: 'Finn', text: 'GUST' },
  { type: 'comment', name: 'Gia', text: 'GUST' },
  { type: 'gift', name: 'Up0', coins: 199 },
  { type: 'gift', name: 'Dn0', coins: 10 },
  { type: 'like', name: 'Up0', count: 100 },
);
s = await resetWith(flood);
await page.waitForTimeout(400);
s = await state();
check('flood survived, depth state sane (wind 71, votes 2-2, GUST chant 2/3, RALLY open on DOWN, step 360)',
  s.totalGifts === 2 && s.charge === 71 && s.soarClaims === 0 && s.overflows === 0 &&
  s.goldenPending === 0 && s.skyMode === null && s.wingsVotes === 2 && s.galeVotes === 2 &&
  s.hazards === 0 && s.gustVotes === 2 && s.rally === 0 && s.rallyTarget === 'down' &&
  s.step === 360 && s.upSupporters === 10 && s.downSupporters === 5,
  `step=${s.step} charge=${s.charge} votes=${s.wingsVotes}-${s.galeVotes} gust=${s.gustVotes} rally=${s.rally}/${s.rallyTarget}`);
await page.screenshot({ path: path.join(OUT, '090-busy.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '090-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-090: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
