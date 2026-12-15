// Depth proof for 108-run-for-country: node tests/depth-108.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (crowd charge ANTHEM claim 60-99 = claimer country
// +1 runner/+15% boost, unjoined claimer auto-backs weakest; 100 FALSE
// START leader -2 arrived floored at 1, queued paid runners safe;
// SPRINT/ENDURANCE first-to-3 tactic vote, speed x1.25 vs x0.85 + gift
// bonus runner; RAIN chant x3 vs UMBRELLA x3 + expiry bite; RALLY x3
// weakest-country comeback once per race, re-armed next race; GOLDEN
// BATON every 5 gifts +shield; Track Crew XP ranks persisted in
// localStorage), country join by name/flag/code/alias (Niger vs Nigeria),
// unjoined-gifter auto-weakest, likes speed boost, share bonus runner
// unchanged (depth words exact-match intercepted BEFORE country matching
// and none is a country name/alias/code in the 33-country table, so a
// depth word never parses as a country join; only a successful
// ANTHEM/BATON benefit auto-backs the weakest, like a gift), 0
// pageerrors, screenshots tests/screenshots/depth/108-*.png. Exact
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
const URL1 = `http://127.0.0.1:${port}/games/108-run-for-country/?sim=1`;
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
const team = (s, code) => s.teams.find(t => t.code === code);
const pumps = (n, pfx) => Array.from({ length: n }, (_, i) => ({ type: 'comment', name: pfx + i, text: 'ANTHEM' }));
// charge to exactly 99 without ANTHEM claim (it would claim at >=60):
// 9 pumps 54 + 3 large gifts 42 + chat 3
const to99 = pfx => [...pumps(9, pfx),
  { type: 'gift', name: pfx + 'Big1', coins: 999 }, { type: 'gift', name: pfx + 'Big2', coins: 999 },
  { type: 'gift', name: pfx + 'Big3', coins: 999 },
  { type: 'comment', name: pfx + 'Chat', text: 'almost there ' + pfx }];
const join2 = (a, b) => emit([{ type: 'comment', name: a, text: 'Brazil' }, // fresh names: engine dedupes repeats
  { type: 'comment', name: b, text: 'India' }]);
const waitRace = () => pollUntil(st => st.phase === 'race', 40, 250);

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: lobby, charge 0, no votes/mode/rain/comeback/baton/shield/XP, periodic rain armed',
  s.phase === 'lobby' && s.charge === 0 && s.anthemClaims === 0 &&
  s.sprintVotes === 0 && s.enduranceVotes === 0 && s.mode === null && s.goldenPending === 0 &&
  s.comeback === null && s.shield === false && s.chantVotes === 0 && s.topFan === null &&
  s.hazards === 0 && s.hazardInMs > 0 && s.hazardInMs <= 50000 &&
  s.depthDelta.speedMult === 1 && s.depthDelta.giftBonus === 0 && s.teams.length === 0,
  `charge=${s.charge} mode=${s.mode} hazardInMs=${s.hazardInMs}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#rc-header'),
    scene: r('#rc-scene'), cta: document.getElementById('rc-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE 48px row, below header, above scene, scene 1595px (unchanged)',
  rects.strip.height === 48 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1594 && rects.scene.height <= 1596,
  JSON.stringify(rects));
check('CTA teaches ANTHEM/UMBRELLA/BATON', /ANTHEM/.test(rects.cta) && /UMBRELLA/.test(rects.cta) && /BATON/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '108-idle.png') });

// ---- 2) inactive depth words join no country; country joins unchanged ----
await reset();
let r = await emitAround([
  { type: 'comment', name: 'Cleo', text: 'UMBRELLA' },
  { type: 'comment', name: 'Dan', text: 'RALLY' },
  { type: 'comment', name: 'Eve', text: 'BATON' },
]);
s = r.after;
check('UMBRELLA/RALLY/BATON with nothing active: no country join, no charge/XP/shield',
  s.teams.length === 0 && s.viewerCountries.Cleo === null && s.viewerCountries.Dan === null &&
  s.viewerCountries.Eve === null && s.charge === 0 && s.umbrellaWins === 0 &&
  s.comebackWins === 0 && s.batonClaims === 0 && !s.fanXP.Cleo && !s.fanXP.Dan && !s.fanXP.Eve,
  `teams=${s.teams.length} charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Hank', text: 'anthem please' }]); // not exact-match
s = r.after;
check('"anthem please" is not a command: plain chat charge +3, 1 XP, no country join',
  s.charge === 3 && s.anthemClaims === 0 && s.viewerCountries.Hank === null && s.fanXP.Hank.xp === 1,
  `charge=${s.charge}`);
await reset();
r = await emitAround([
  { type: 'comment', name: 'Ava', text: 'Brazil' },       // name
  { type: 'comment', name: 'Liam', text: 'India' },       // name
  { type: 'comment', name: 'Zoe', text: '🇺🇸' },          // flag emoji
  { type: 'comment', name: 'Omar', text: 'go Brazil!' },  // name in sentence
  { type: 'comment', name: 'Ivy', text: 'BR' },           // two-letter code
  { type: 'comment', name: 'Nia', text: 'Niger' },        // Niger, not Nigeria
  { type: 'comment', name: 'Ngo', text: 'Nigeria' },      // Nigeria, not Niger
  { type: 'comment', name: 'Sam', text: 'SPRINT Brazil' }, // depth word in sentence = country join, no vote
]);
s = r.after;
check('country joins unchanged: name/flag/code/sentence, Niger!=Nigeria, "SPRINT Brazil" joins not votes',
  s.viewerCountries.Ava === 'BR' && s.viewerCountries.Liam === 'IN' && s.viewerCountries.Zoe === 'US' &&
  s.viewerCountries.Omar === 'BR' && s.viewerCountries.Ivy === 'BR' &&
  s.viewerCountries.Nia === 'NE' && s.viewerCountries.Ngo === 'NG' &&
  s.viewerCountries.Sam === 'BR' && s.sprintVotes === 0 && s.teams.length === 5 &&
  s.fanXP.Ava.xp === 2 && s.charge === 0,
  `countries=${JSON.stringify(s.viewerCountries)} teams=${s.teams.map(t => t.code)}`);
await reset();
r = await emitAround([
  { type: 'comment', name: 'Ava', text: 'Brazil' },
  { type: 'comment', name: 'Liam', text: 'India' },
  { type: 'gift', name: 'Ava', coins: 10 },        // 1 runner queued in lobby, charge +6
  { type: 'gift', name: 'Zoe', coins: 10 },        // unjoined: auto-backs weakest (BR tie), +6
  { type: 'share', name: 'Liam' },                 // bonus runner IN, charge +5
  { type: 'follow', name: 'Eve' },                 // welcome, charge +5
  { type: 'join', name: 'Fay' },                   // prompt only
  { type: 'comment', name: 'Gil', text: 'keep running everyone' }, // chat +3
]);
s = r.after;
check('gift/share/follow/join unchanged: charge 25 exact, BR queued 2, IN queued 1, Zoe auto-backed BR',
  s.phase === 'lobby' && s.charge === 25 && s.totalRunners === 3 && s.totalGifts === 2 &&
  team(s, 'BR').queued === 2 && team(s, 'IN').queued === 1 &&
  s.viewerCountries.Zoe === 'BR' && s.viewerCountries.Eve === null && s.viewerCountries.Fay === null &&
  s.fanXP.Ava.xp === 7 && s.fanXP.Zoe.xp === 5 && s.fanXP.Liam.xp === 5 &&
  s.fanXP.Eve.xp === 5 && s.fanXP.Gil.xp === 1,
  `charge=${s.charge} BRq=${team(s, 'BR').queued} INq=${team(s, 'IN').queued} zoe=${s.viewerCountries.Zoe}`);
await emit([{ type: 'like', name: 'Ava', count: 100 }]); // +10% speed, charge +10 after batch
s = await pollUntil(st => st.charge === 35, 24, 250);
check('100 likes: BR speed boost +10%, charge +10 (likes raise charge)',
  s.totalLikes === 100 && s.charge === 35 && team(s, 'BR').boostPct === 10,
  `likes=${s.totalLikes} charge=${s.charge} boost=${team(s, 'BR') && team(s, 'BR').boostPct}`);

// ---- 3) SPRINT/ENDURANCE tactic vote: switchable, first to 3, deltas real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'SPRINT' },
  { type: 'comment', name: 'Ben', text: 'endurance' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'SPRINT' }]);
s = await state();
check('SPRINT leading 2-1 but under 3: no tactic, voters +2 XP, no country join/charge',
  s.mode === null && s.sprintVotes === 2 && s.enduranceVotes === 1 && s.fanXP.Ava.xp === 2 &&
  s.charge === 0 && s.teams.length === 0 && s.viewerCountries.Ava === null &&
  s.depthDelta.speedMult === 1,
  `mode=${s.mode} votes=${s.sprintVotes}-${s.enduranceVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'ENDURANCE' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'ENDURANCE' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no tactic, no double XP',
  s.mode === null && s.sprintVotes === 1 && s.enduranceVotes === 2 && s.fanXP.Cleo.xp === 2,
  `votes=${s.sprintVotes}-${s.enduranceVotes}`);
await emit([{ type: 'comment', name: 'Dave', text: 'ENDURANCE' }, // ENDURANCE reaches 3
  { type: 'comment', name: 'Eve', text: 'ENDURANCE' }]); // opens the next ballot
s = await state();
check('first to 3: ENDURANCE tactic ~45s, ballot resets (Eve opens next), speed x0.85/gift +1, no joins',
  s.mode === 'endurance' && s.modeRemainingMs > 40000 && s.sprintVotes === 0 && s.enduranceVotes === 1 &&
  s.depthDelta.speedMult === 0.85 && s.depthDelta.giftBonus === 1 && s.teams.length === 0,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)} remain=${s.modeRemainingMs}`);
r = await emitAround([{ type: 'comment', name: 'Fay', text: 'Brazil' },
  { type: 'gift', name: 'Fay', coins: 10 }]); // small gift = 1 + 1 endurance bonus
s = r.after;
check('ENDURANCE gift bonus real: small gift queues 2 runners for BR, charge +6',
  team(s, 'BR').queued === 2 && s.totalRunners === 2 && s.charge === 6,
  `BRq=${team(s, 'BR').queued} charge=${s.charge}`);
await emit([{ type: 'comment', name: 'Gil', text: 'SPRINT' },
  { type: 'comment', name: 'Hal', text: 'SPRINT' },
  { type: 'comment', name: 'Ivy', text: 'SPRINT' }]); // fresh vote replaces ENDURANCE
s = await state();
check('fresh vote first to 3: SPRINT tactic replaces ENDURANCE, speed x1.25/gift +0',
  s.mode === 'sprint' && s.modeRemainingMs > 40000 &&
  s.depthDelta.speedMult === 1.25 && s.depthDelta.giftBonus === 0,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)}`);
r = await emitAround([{ type: 'comment', name: 'Liam', text: 'India' },
  { type: 'gift', name: 'Liam', coins: 10 }]);
check('SPRINT gift has no bonus runner: small gift queues exactly 1 for IN',
  team(r.after, 'IN').queued === 1 && r.after.charge === 12,
  `INq=${team(r.after, 'IN').queued} charge=${r.after.charge}`);

// ---- 4) crowd charge boundaries 59 / 60 / 99 / 100 ----
await reset();
await emit([...pumps(9, 'P'), { type: 'comment', name: 'Chat1', text: 'keep the legs moving' }]); // 54+3=57
await emit([{ type: 'like', name: 'Liam', count: 20 }]); // +2 charge after batch
s = await pollUntil(st => st.charge === 59, 24, 250);
check('boundary setup: charge exactly 59 (9 pumps + chat + 20 likes), no claim yet',
  s.charge === 59 && s.anthemClaims === 0, `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'New1', text: 'ANTHEM' }]);
check('ANTHEM at 59 does not claim: pumps +6 to 65, no country join',
  r.after.charge === 65 && r.after.anthemClaims === 0 && r.after.viewerCountries.New1 === null &&
  r.after.teams.length === 0,
  `charge=${r.after.charge}`);
await reset();
await join2('Kira', 'Lars');
await emit(pumps(10, 'Q')); // exactly 60
s = await state();
check('ten pumps raise charge to exactly 60, pumpers join no country, earn no XP',
  s.charge === 60 && s.viewerCountries.Q0 === null && !s.fanXP.Q0, `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Kira', text: 'ANTHEM' }]);
check('ANTHEM claim at exactly 60: BR +1 runner queued, +15% boost, spent, Kira 12 XP',
  r.after.anthemClaims === 1 && r.after.charge === 0 &&
  team(r.after, 'BR').queued === 1 && team(r.after, 'BR').boostPct === 15 &&
  r.after.totalRunners === 1 && r.after.fanXP.Kira.xp === 12,
  `BRq=${team(r.after, 'BR').queued} boost=${team(r.after, 'BR').boostPct}`);
await reset();
await join2('Mia', 'Noa');
r = await emitAround(to99('R')); // 54+42+3=99, sync so ticks cannot interleave
s = r.after;
check('charge at 99 (claim-window edge), no false start yet, 3 large gifts queued 9 for BR (auto-weakest tie)',
  s.charge === 99 && s.overflows === 0 && s.totalGifts === 3 && team(s, 'BR').queued === 9,
  `charge=${s.charge} BRq=${team(s, 'BR').queued}`);
r = await emitAround([{ type: 'comment', name: 'Wyn', text: 'ANTHEM' }]);
check('ANTHEM claim at 99 by unjoined Wyn: auto-backs weakest BR, +1 runner, boost, 10 XP, no false start',
  r.after.anthemClaims === 1 && r.after.overflows === 0 && r.after.charge === 0 &&
  r.after.viewerCountries.Wyn === 'BR' && team(r.after, 'BR').queued === 10 &&
  team(r.after, 'BR').boostPct === 15 && r.after.fanXP.Wyn.xp === 10,
  `wyn=${r.after.viewerCountries.Wyn} BRq=${team(r.after, 'BR').queued}`);
await reset();
await join2('Ola', 'Pia');
s = await waitRace();
await emit([{ type: 'gift', name: 'Ola', coins: 199 }]); // medium = 2 runners
s = await pollUntil(st => team(st, 'BR') && team(st, 'BR').arrived === 2, 40, 250);
check('false-start setup: racing, BR leader arrived exactly 2 (floor binds at 1)',
  s.phase === 'race' && team(s, 'BR').arrived === 2 && team(s, 'IN').arrived === 0,
  `phase=${s.phase} BR=${team(s, 'BR').arrived}`);
// charge already 10 from the medium gift: 8 pumps 48 + 2 large 28 + medium 10 + chat 3 = 99
r = await emitAround([...pumps(8, 'S'),
  { type: 'gift', name: 'SBig1', coins: 999 }, { type: 'gift', name: 'SBig2', coins: 999 },
  { type: 'gift', name: 'SMed', coins: 199 },
  { type: 'comment', name: 'SChat', text: 'almost there S' }]); // 99 sync, arrivals frozen
check('false-start setup: charge 99 sync', r.after.charge === 99 && r.after.overflows === 0,
  `charge=${r.after.charge} BR=${team(r.after, 'BR').arrived}`);
r = await emitAround([{ type: 'share', name: 'SShare' }]); // +5 crosses 100
check('charge hitting 100 unspent: FALSE START, leader 2->1 floored, share runner never dropped',
  r.after.overflows === 1 && r.after.charge === 0 && team(r.after, 'BR').arrived === 1 &&
  r.after.totalRunners === r.before.totalRunners + 1 &&
  r.after.viewerCountries.SShare !== null && r.after.anthemClaims === 0,
  `BR ${team(r.before, 'BR').arrived}->${team(r.after, 'BR').arrived} runners ${r.before.totalRunners}->${r.after.totalRunners}`);

// ---- 5) RAIN hazard: chant, umbrella, cooldown, expiry ----
await reset();
await join2('Quinn', 'Ruth');
await emit([{ type: 'comment', name: 'Ben', text: 'RAIN' },
  { type: 'comment', name: 'Cleo', text: 'RAIN' },
  { type: 'comment', name: 'Cleo', text: 'RAIN' }]); // duplicate ignored
s = await state();
check('RAIN x2 distinct (duplicate ignored): chant 2/3, no hazard, chanters no join/XP',
  s.chantVotes === 2 && s.hazards === 0 && s.hazardActive === false &&
  s.viewerCountries.Ben === null && !s.fanXP.Ben,
  `chant=${s.chantVotes}`);
await emit([{ type: 'comment', name: 'Dave', text: 'RAIN' }]); // 3rd starts it
s = await state();
check('3rd RAIN starts the hazard: downpour on, UMBRELLA open 0/3, chant reset',
  s.hazards === 1 && s.hazardActive === true && s.umbrella === 0 && s.chantVotes === 0,
  `hazards=${s.hazards} umbrella=${s.umbrella}`);
await emit([{ type: 'comment', name: 'Eve', text: 'RAIN' }]);
s = await state();
check('RAIN during the hazard is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'Quinn', text: 'UMBRELLA' },
  { type: 'comment', name: 'Ben', text: 'UMBRELLA' },
  { type: 'comment', name: 'Ben', text: 'UMBRELLA' }]); // duplicate ignored
s = await state();
check('UMBRELLA x2 distinct (duplicate ignored): rain still on at 2/3, no join from UMBRELLA, Quinn 7 XP',
  s.hazardActive === true && s.umbrella === 2 && s.viewerCountries.Ben === null && s.fanXP.Quinn.xp === 7,
  `umbrella=${s.umbrella} avaXP=${s.fanXP.Quinn.xp}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'UMBRELLA' }]); // 3rd clears
s = await state();
check('3rd UMBRELLA covers the track: +10 charge, hazard spent, umbrellas +5 XP',
  s.umbrellaWins === 1 && s.hazardActive === false && s.umbrella === null &&
  s.charge === 10 && s.fanXP.Cleo.xp === 5,
  `charge=${s.charge}`);
await emit([{ type: 'comment', name: 'Dave', text: 'RAIN' },
  { type: 'comment', name: 'Eve', text: 'RAIN' },
  { type: 'comment', name: 'Fay', text: 'RAIN' }]); // inside 20s cooldown
s = await state();
check('RAIN chant inside cooldown is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await reset();
await join2('Sara', 'Tara');
s = await waitRace();
await emit([{ type: 'gift', name: 'Sara', coins: 199 }]); // BR 2 runners, charge +10
s = await pollUntil(st => team(st, 'BR') && team(st, 'BR').arrived === 2, 40, 250);
await emit([...pumps(2, 'U'),
  { type: 'comment', name: 'UChat', text: 'rain on the track ahead' }]); // 10+12+3=25
await emit([{ type: 'comment', name: 'Xena', text: 'RAIN' },
  { type: 'comment', name: 'Yuri', text: 'RAIN' },
  { type: 'comment', name: 'Zoe', text: 'RAIN' }]); // fresh names: engine dedupes repeats
s = await state();
check('expiry setup: charge 25, BR leader 2, downpour incoming',
  s.charge === 25 && team(s, 'BR').arrived === 2 && s.hazardActive === true && s.umbrella === 0,
  `charge=${s.charge} BR=${team(s, 'BR').arrived}`);
const hazardChip = await page.evaluate(() => document.getElementById('d-context').textContent);
check('hazard strip chip shows UMBRELLA 0/3 for the screenshot', /UMBRELLA 0\/3/.test(hazardChip), hazardChip);
await page.screenshot({ path: path.join(OUT, '108-busy.png') });
s = await pollUntil(st => st.hazardWins === 1, 48, 250); // 8s counter window
check('rain expiry: bite costs charge 25->10, leader 2->1, hazard spent, no umbrella win',
  s.hazardWins === 1 && s.umbrellaWins === 0 && s.hazardActive === false &&
  s.charge === 10 && team(s, 'BR').arrived === 1,
  `charge=${s.charge} BR=${team(s, 'BR').arrived} hazardWins=${s.hazardWins}`);

// ---- 6) GOLDEN BATON every 5 gifts + shield vs false start ----
await reset();
await join2('Uma', 'Vera');
r = await emitAround([0, 1, 2, 3, 4].map(i => ({ type: 'gift', name: 'Uma', coins: 10 })));
s = r.after;
check('5 small gifts: charge 30, GOLDEN BATON pending, BR queued 5, no comeback yet',
  s.charge === 30 && s.goldenPending === 1 && s.giftsSeen === 5 &&
  team(s, 'BR').queued === 5 && s.comeback === null,
  `charge=${s.charge} pending=${s.goldenPending} BRq=${team(s, 'BR').queued}`);
r = await emitAround([{ type: 'comment', name: 'Vera', text: 'BATON' }]);
s = r.after;
check('BATON claims golden baton: shield up, IN +1 runner queued, +15% boost, Vera 17 XP',
  s.batonClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  team(s, 'IN').queued === 1 && team(s, 'IN').boostPct === 15 && s.fanXP.Vera.xp === 17,
  `shield=${s.shield} INq=${team(s, 'IN').queued}`);
await emit([{ type: 'comment', name: 'Wyn', text: 'BATON' }]); // nothing pending
s = await state();
check('BATON with none pending is a no-op', s.batonClaims === 1 &&
  s.viewerCountries.Wyn === null && !s.fanXP.Wyn,
  `claims=${s.batonClaims}`);
s = await waitRace();
s = await pollUntil(st => team(st, 'BR').arrived === 5 && team(st, 'IN').arrived === 1, 48, 250);
check('shield setup: race arrivals land BR 5, IN 1, shield still up, charge 30',
  s.phase === 'race' && team(s, 'BR').arrived === 5 && team(s, 'IN').arrived === 1 &&
  s.shield === true && s.charge === 30,
  `BR=${team(s, 'BR').arrived} IN=${team(s, 'IN').arrived} charge=${s.charge}`);
r = await emitAround([...pumps(4, 'V'),
  { type: 'gift', name: 'Uma', coins: 999 }, { type: 'gift', name: 'Uma', coins: 999 },
  { type: 'gift', name: 'Uma', coins: 999 },
  { type: 'comment', name: 'VChat', text: 'shield the legs' }]); // 30+24+42+3=99
check('shield setup: charge 99, shield up, BR still 5', r.after.charge === 99 &&
  r.after.shield === true && team(r.after, 'BR').arrived === 5,
  `charge=${r.after.charge}`);
r = await emitAround([{ type: 'comment', name: 'Xiu', text: 'shield crash!' }]); // chat +3 crosses 100
check('false start: golden shield absorbs it (shield spent, leader arrived untouched)',
  r.after.overflows === 1 && r.after.shield === false && r.after.shieldedPenalties === 1 &&
  r.after.charge === 0 && team(r.after, 'BR').arrived === 5,
  `BR ${team(r.before, 'BR').arrived}->${team(r.after, 'BR').arrived}`);

// ---- 7) RALLY comeback: weakest trails 3+, target, re-arm per race ----
await reset();
await join2('Wren', 'Xan');
s = await waitRace();
await emit([{ type: 'gift', name: 'Wren', coins: 999 }]); // large = 3 runners
s = await pollUntil(st => st.comeback !== null, 48, 250);
check('BR leads IN 3-0: RALLY comeback opens targeting weakest IN',
  team(s, 'BR').arrived === 3 && team(s, 'IN').arrived === 0 &&
  s.comeback === 0 && s.comebackTarget === 'IN' && s.comebackUsed === false,
  `BR=${team(s, 'BR').arrived} IN=${team(s, 'IN').arrived} comeback=${s.comeback} target=${s.comebackTarget}`);
await emit([{ type: 'comment', name: 'Wren', text: 'RALLY' },
  { type: 'comment', name: 'Wren', text: 'RALLY' }, // duplicate ignored
  { type: 'comment', name: 'Ben', text: 'RALLY' }]);
s = await state();
check('RALLY x2 distinct (duplicate ignored): comeback still open at 2/3, voters +10 XP, Ben no join',
  s.comeback === 2 && s.comebackWins === 0 && s.fanXP.Wren.xp === 32 &&
  s.fanXP.Ben.xp === 10 && s.viewerCountries.Ben === null,
  `comeback=${s.comeback} avaXP=${s.fanXP.Wren && s.fanXP.Wren.xp}`);
r = await emitAround([{ type: 'comment', name: 'Cleo', text: 'RALLY' }]); // 3rd rallies
s = r.after;
check('3rd RALLY sends weakest IN +2 runners, +10% boost, spent for this race, Cleo joins nobody',
  s.comebackWins === 1 && s.comeback === null && s.comebackUsed === true &&
  s.totalRunners === r.before.totalRunners + 2 &&
  team(s, 'IN').queued + team(s, 'IN').inFlight === 2 && team(s, 'IN').boostPct === 10 &&
  s.fanXP.Cleo.xp === 10 && s.viewerCountries.Cleo === null,
  `runners ${r.before.totalRunners}->${s.totalRunners} INboost=${team(s, 'IN').boostPct}`);
r = await emitAround([{ type: 'gift', name: 'Wren', coins: 10 }]); // gap still there, same race
check('trailing again same race: RALLY stays spent (once per race)',
  r.after.comeback === null && r.after.comebackUsed === true,
  `comeback=${r.after.comeback} used=${r.after.comebackUsed}`);
await emit([{ type: 'gift', name: 'Wren', coins: 999 }]); // BR fills cube -> ceremony -> lobby -> race 2
s = await pollUntil(st => st.round >= 2 && st.phase === 'race' && st.comebackUsed === false, 160, 250);
check('next race: RALLY re-armed (comebackUsed false)',
  s.round >= 2 && s.phase === 'race' && s.comebackUsed === false,
  `round=${s.round} phase=${s.phase} comebackUsed=${s.comebackUsed}`);
await emit([{ type: 'gift', name: 'Wren', coins: 999 }]);
s = await pollUntil(st => st.comeback !== null, 60, 250);
check('re-armed RALLY reopens when weakest trails 3+ again',
  s.comeback === 0 && s.comebackTarget === 'IN',
  `comeback=${s.comeback} target=${s.comebackTarget} BR=${team(s, 'BR').arrived} IN=${team(s, 'IN').arrived}`);

// ---- 8) XP ranks persist across reload; reset clears ----
await reset();
await emit([{ type: 'comment', name: 'Yara', text: 'Brazil' },  // +2 XP
  { type: 'share', name: 'Yara' },                              // +3 XP
  { type: 'follow', name: 'Yara' }]);                           // +5 XP = 10 -> Supporter
s = await state();
check('Yara earns 10 XP and ranks up to Supporter', s.fanXP.Yara.xp === 10 && s.fanXP.Yara.rank === 1 &&
  s.topFan.name === 'Yara' && s.topFan.rank === 'Supporter',
  `xp=${s.fanXP.Yara.xp} rank=${s.topFan.rank}`);
await page.reload({ waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Yara 10 XP Supporter on top), charge fresh',
  s.fanXP.Yara && s.fanXP.Yara.xp === 10 && s.topFan.name === 'Yara' &&
  s.topFan.rank === 'Supporter' && s.charge === 0 && s.teams.length === 0,
  `top=${JSON.stringify(s.topFan)} charge=${s.charge}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('108-run-for-country-crew'));
check('reset clears crew XP + localStorage', s.topFan === null && stored === null,
  `stored=${stored}`);

// ---- 9) flood ----
await reset();
const flood = [];
for (let i = 0; i < 40; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: 'keep running ' + i });
for (let i = 0; i < 10; i++) flood.push({ type: 'comment', name: 'CrewA' + i, text: 'Brazil' });
flood.push({ type: 'comment', name: 'Fan0', text: 'SPRINT' },
  { type: 'comment', name: 'Fan1', text: 'ENDURANCE' },
  { type: 'comment', name: 'Fan2', text: 'RAIN' },
  { type: 'comment', name: 'Fan3', text: 'RAIN' },
  { type: 'gift', name: 'Fan0', coins: 10 },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'like', name: 'Fan0', count: 100 },
  { type: 'share', name: 'Fan0' },
  { type: 'follow', name: 'Fan2' });
await emit(flood);
s = await pollUntil(st => st.totalLikes === 100 && st.charge === 54, 24, 250); // like batch lands
check('flood survived, depth state sane (charge 54 after 1 false start, BR queued 4, tactic 1-1, chant 2/3)',
  s.charge === 54 && s.overflows === 1 && s.teams.length === 1 &&
  team(s, 'BR').queued === 4 && s.viewerCountries.Fan2 === 'BR' &&
  s.sprintVotes === 1 && s.enduranceVotes === 1 && s.chantVotes === 2 && s.mode === null &&
  s.totalGifts === 2 && s.totalLikes === 100,
  `charge=${s.charge} BRq=${team(s, 'BR') && team(s, 'BR').queued} tactic=${s.sprintVotes}-${s.enduranceVotes} chant=${s.chantVotes} gifts=${s.totalGifts} likes=${s.totalLikes}`);
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '108-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-108: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
