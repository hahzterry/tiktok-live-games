// Depth proof for 104-dead-run: node tests/depth-104.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (adrenaline SURGE claim 60-99 = +25m/+3 ammo/boost, 100
// crash distance halved floored at 50m + ammo halved, hearts/armour safe;
// DASH/GUARD first-to-3 tactic vote with real speed/closing/auto-fire-range
// deltas; FOG chant x3 vs FLARE x3 + expiry bite; RALLY x3 comeback at 1
// heart or 6+ zombies re-armed per run; GOLDEN HELMET every 5 gifts
// +shield; Dead Crew XP ranks persisted in localStorage), normal RUN rail
// join, gift zombie, share aid, follow head-start, join flow unchanged
// (depth words exact-match intercepted before the RUN *prefix* join, so a
// depth word never joins the rail itself; only a successful SURGE/HELMET
// benefit joins), 0 pageerrors, screenshots
// tests/screenshots/depth/104-*.png. Exact accounting uses sync before/after
// snapshots so ticks cannot interleave.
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
const URL1 = `http://127.0.0.1:${port}/games/104-dead-run/?sim=1`;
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
const pumps = (n, pfx) => Array.from({ length: n }, (_, i) => ({ type: 'comment', name: pfx + i, text: 'SURGE' }));
// charge to exactly 99 without SURGE claim (it would claim at >=60):
// 9 pumps 54 + 3 large gifts 42 + chat 3
const to99 = pfx => [...pumps(9, pfx),
  { type: 'gift', name: pfx + 'Big1', coins: 999 }, { type: 'gift', name: pfx + 'Big2', coins: 999 },
  { type: 'gift', name: pfx + 'Big3', coins: 999 },
  { type: 'comment', name: pfx + 'Chat', text: 'almost there ' + pfx }];

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: intro, adrenaline 0, no votes/mode/fog/comeback/helmet/shield/XP, periodic fog armed',
  s.phase === 'intro' && s.charge === 0 && s.surgeClaims === 0 &&
  s.dashVotes === 0 && s.guardVotes === 0 && s.mode === null && s.goldenPending === 0 &&
  s.comeback === null && s.shield === false && s.chantVotes === 0 && s.topFan === null &&
  s.hazards === 0 && s.hazardInMs > 0 && s.hazardInMs <= 50000 &&
  s.depthDelta.speedMult === 1 && s.depthDelta.closingMult === 1 && s.depthDelta.autoFireX === 26,
  `charge=${s.charge} mode=${s.mode} hazardInMs=${s.hazardInMs}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#dr-header'),
    scene: r('#dr-scene'), cta: document.getElementById('dr-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE 48px row, below header, above scene, scene 1429px (unchanged)',
  rects.strip.height === 48 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1428 && rects.scene.height <= 1430,
  JSON.stringify(rects));
check('CTA teaches SURGE/FLARE/HELMET', /SURGE/.test(rects.cta) && /FLARE/.test(rects.cta) && /HELMET/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '104-idle.png') });

// ---- 2) inactive depth words join nobody; normal flow exact ----
await reset();
let r = await emitAround([
  { type: 'comment', name: 'Cleo', text: 'FLARE' },
  { type: 'comment', name: 'Dan', text: 'RALLY' },
  { type: 'comment', name: 'Eve', text: 'HELMET' },
]);
s = r.after;
check('FLARE/RALLY/HELMET with nothing active: no rail join, no charge/XP/shield',
  s.supporters === 0 && s.charge === 0 && s.flareWins === 0 && s.comebackWins === 0 &&
  s.helmetClaims === 0 && !s.fanXP.Cleo && !s.fanXP.Dan && !s.fanXP.Eve,
  `supporters=${s.supporters} charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Hank', text: 'surge please' }]); // not exact-match
s = r.after;
check('"surge please" is not a command: plain chat adrenaline +3, 1 XP, no join/claim',
  s.charge === 3 && s.surgeClaims === 0 && s.supporters === 0 && s.fanXP.Hank.xp === 1,
  `charge=${s.charge}`);
await reset();
r = await emitAround([
  { type: 'comment', name: 'Ava', text: 'RUN' },      // starts run, joins rail
  { type: 'comment', name: 'Ben', text: 'RUN' },      // joins rail
  { type: 'gift', name: 'Cleo', coins: 10 },          // zombie, adrenaline +6
  { type: 'share', name: 'Dan' },                     // aid ammo +3, adrenaline +5
  { type: 'follow', name: 'Eve' },                    // +25m banked, adrenaline +5
  { type: 'join', name: 'Fay' },                      // prompt only
  { type: 'comment', name: 'Gil', text: 'keep going everyone' }, // chat +3
]);
s = r.after;
check('RUN/gift/share/follow/join unchanged: adrenaline 19 exact, rail 2, zombie 1, ammo 9, bank 25',
  s.phase === 'running' && s.supporters === 2 &&
  s.supporterNames.includes('Ava') && s.supporterNames.includes('Ben') &&
  !s.supporterNames.includes('Cleo') && !s.supporterNames.includes('Fay') &&
  s.zombies === 1 && s.ammo === 9 && s.headStartBank === 25 &&
  s.charge === 19 && s.giftsSeen === 1 && s.totalGifts === 1 &&
  s.helpers.Dan === 2 && s.helpers.Eve === 1 && s.saboteurs.Cleo === 1 &&
  s.fanXP.Cleo.xp === 5 && s.fanXP.Dan.xp === 3 && s.fanXP.Eve.xp === 5 && s.fanXP.Gil.xp === 1,
  `charge=${s.charge} rail=${JSON.stringify(s.supporterNames)} ammo=${s.ammo}`);

// ---- 3) DASH/GUARD tactic vote: switchable, first to 3, deltas real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'DASH' },
  { type: 'comment', name: 'Ben', text: 'guard' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'DASH' }]);
s = await state();
check('DASH leading 2-1 but under 3: no tactic, voters +2 XP, no join/charge',
  s.mode === null && s.dashVotes === 2 && s.guardVotes === 1 && s.fanXP.Ava.xp === 2 &&
  s.charge === 0 && s.supporters === 0 && s.depthDelta.speedMult === 1,
  `mode=${s.mode} votes=${s.dashVotes}-${s.guardVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'GUARD' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'GUARD' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no tactic, no double XP',
  s.mode === null && s.dashVotes === 1 && s.guardVotes === 2 && s.fanXP.Cleo.xp === 2,
  `votes=${s.dashVotes}-${s.guardVotes}`);
await emit([{ type: 'comment', name: 'Dave', text: 'GUARD' }, // GUARD reaches 3
  { type: 'comment', name: 'Eve', text: 'GUARD' }]); // opens the next ballot
s = await state();
check('first to 3: GUARD tactic ~45s, ballot resets (Eve opens next), speed x0.8/closing x0.85/range 34, no joins',
  s.mode === 'guard' && s.modeRemainingMs > 40000 && s.dashVotes === 0 && s.guardVotes === 1 &&
  s.depthDelta.speedMult === 0.8 && s.depthDelta.closingMult === 0.85 &&
  s.depthDelta.autoFireX === 34 && s.supporters === 0,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)} remain=${s.modeRemainingMs}`);
await emit([{ type: 'like', name: 'Ava', count: 50 }]); // +5 adrenaline after batch
s = await pollUntil(st => st.charge === 5, 24, 250);
check('50 likes: adrenaline +5 (likes raise adrenaline), liker joins nobody by liking',
  s.totalLikes === 50 && s.charge === 5 && s.supporters === 0,
  `likes=${s.totalLikes} charge=${s.charge}`);
await emit([{ type: 'comment', name: 'Fay', text: 'DASH' },
  { type: 'comment', name: 'Gil', text: 'DASH' },
  { type: 'comment', name: 'Hal', text: 'DASH' }]); // fresh vote replaces GUARD
s = await state();
check('fresh vote first to 3: DASH tactic replaces GUARD, speed x1.25/closing x1.15/range 22',
  s.mode === 'dash' && s.modeRemainingMs > 40000 &&
  s.depthDelta.speedMult === 1.25 && s.depthDelta.closingMult === 1.15 &&
  s.depthDelta.autoFireX === 22,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)}`);

// ---- 4) adrenaline boundaries 59 / 60 / 99 / 100 ----
await reset();
await emit([...pumps(9, 'P'), { type: 'comment', name: 'Chat1', text: 'keep the legs moving' }]); // 54+3=57
await emit([{ type: 'like', name: 'Liam', count: 20 }]); // +2 adrenaline after batch
s = await pollUntil(st => st.charge === 59, 24, 250);
check('boundary setup: adrenaline exactly 59 (9 pumps + chat + 20 likes), no claim yet',
  s.charge === 59 && s.surgeClaims === 0, `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'New1', text: 'SURGE' }]);
check('SURGE at 59 does not claim: pumps +6 to 65, no join',
  r.after.charge === 65 && r.after.surgeClaims === 0 && !r.after.supporterNames.includes('New1'),
  `charge=${r.after.charge}`);
await reset();
await emit(pumps(10, 'Q')); // exactly 60
s = await state();
check('ten pumps raise adrenaline to exactly 60, pumpers join nobody, earn no XP',
  s.charge === 60 && s.supporters === 0 && !s.fanXP.Q0, `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Vic', text: 'SURGE' }]);
check('SURGE claim at exactly 60: run starts, Vic joins rail, +25m, ammo 9, boost stack, spent, 10 XP',
  r.after.surgeClaims === 1 && r.after.charge === 0 && r.after.phase === 'running' &&
  r.after.distance === 25 && r.after.ammo === 9 && r.after.boostStacks === 1 &&
  r.after.supporterNames.includes('Vic') && r.after.fanXP.Vic.xp === 10,
  `distance=${r.after.distance} ammo=${r.after.ammo} rail=${JSON.stringify(r.after.supporterNames)}`);
await reset();
r = await emitAround(to99('R')); // 54+42+3=99, sync so ticks cannot interleave
s = r.after;
check('adrenaline at 99 (claim-window edge), no crash yet, horde 5 out + 2 queued',
  s.charge === 99 && s.overflows === 0 && s.hp === 3 && s.zombies === 5 && s.hordeQueued === 2,
  `charge=${s.charge} zombies=${s.zombies} queued=${s.hordeQueued}`);
r = await emitAround([{ type: 'comment', name: 'Wyn', text: 'SURGE' }]);
check('SURGE claim at 99: adrenaline spent, no crash, Wyn joins rail, ammo +3, 10 XP',
  r.after.surgeClaims === 1 && r.after.overflows === 0 && r.after.charge === 0 &&
  r.after.ammo === r.before.ammo + 3 &&
  r.after.supporterNames.includes('Wyn') && r.after.fanXP.Wyn.xp === 10,
  `charge=${r.after.charge} ammo ${r.before.ammo}->${r.after.ammo}`);
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'RUN' }]);
s = await pollUntil(st => st.distance >= 80, 40, 150);
check('crash-floor setup: running past 80m (under 100m so the 50m floor binds)',
  s.phase === 'running' && s.distance >= 80 && s.distance < 100,
  `distance=${s.distance}`);
r = await emitAround(to99('S')); // 99 sync, distance frozen during emit
check('crash setup: adrenaline 99 sync', r.after.charge === 99 && r.after.overflows === 0,
  `charge=${r.after.charge} distance=${r.after.distance}`);
r = await emitAround([{ type: 'share', name: 'SShare' }]); // +5 crosses 100
check('adrenaline hitting 100 unspent: CRASH, distance floored at 50m, ammo halved, hearts/armour safe',
  r.after.overflows === 1 && r.after.charge === 0 && r.after.distance === 50 &&
  r.after.ammo === Math.floor((r.before.ammo + 3) / 2) && // share aid +3 lands, then crash halves
  r.after.hp === r.before.hp && r.after.armor === r.before.armor &&
  r.after.surgeClaims === 0,
  `distance ${r.before.distance}->${r.after.distance} ammo ${r.before.ammo}->${r.after.ammo} hp=${r.after.hp}`);

// ---- 5) FOG hazard: chant, flare, cooldown, expiry ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'RUN' },
  { type: 'comment', name: 'Ben', text: 'FOG' },
  { type: 'comment', name: 'Cleo', text: 'FOG' },
  { type: 'comment', name: 'Cleo', text: 'FOG' }]); // duplicate ignored
s = await state();
check('FOG x2 distinct (duplicate ignored): chant 2/3, no hazard, chanters no join/XP',
  s.chantVotes === 2 && s.hazards === 0 && s.hazardActive === false &&
  s.supporters === 1 && !s.fanXP.Ben,
  `chant=${s.chantVotes} supporters=${s.supporters}`);
await emit([{ type: 'comment', name: 'Dave', text: 'FOG' }]); // 3rd starts it
s = await state();
check('3rd FOG starts the hazard: fog on, FLARE open 0/3, chant reset',
  s.hazards === 1 && s.hazardActive === true && s.flare === 0 && s.chantVotes === 0,
  `hazards=${s.hazards} flare=${s.flare}`);
await emit([{ type: 'comment', name: 'Eve', text: 'FOG' }]);
s = await state();
check('FOG during the hazard is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'Ava', text: 'FLARE' },
  { type: 'comment', name: 'Ben', text: 'FLARE' },
  { type: 'comment', name: 'Ben', text: 'FLARE' }]); // duplicate ignored
s = await state();
check('FLARE x2 distinct (duplicate ignored): fog still on at 2/3, no join from FLARE, Ava 7 XP',
  s.hazardActive === true && s.flare === 2 && s.supporters === 1 && s.fanXP.Ava.xp === 7,
  `flare=${s.flare} avaXP=${s.fanXP.Ava.xp}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'FLARE' }]); // 3rd clears
s = await state();
check('3rd FLARE burns the fog off: +10 adrenaline, hazard spent, flarers +5 XP',
  s.flareWins === 1 && s.hazardActive === false && s.flare === null &&
  s.charge === 10 && s.fanXP.Cleo.xp === 5,
  `charge=${s.charge}`);
await emit([{ type: 'comment', name: 'Dave', text: 'FOG' },
  { type: 'comment', name: 'Eve', text: 'FOG' },
  { type: 'comment', name: 'Fay', text: 'FOG' }]); // inside 20s cooldown
s = await state();
check('FOG chant inside cooldown is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'RUN' },
  { type: 'comment', name: 'Ben', text: 'RUN' },
  { type: 'comment', name: 'Cleo', text: 'RUN' }]);
await emit(pumps(4, 'U')); // adrenaline 24
await emit([{ type: 'comment', name: 'UChat', text: 'fog on the road ahead' }]); // +3 = 27
await emit([{ type: 'comment', name: 'Xena', text: 'FOG' },
  { type: 'comment', name: 'Yuri', text: 'FOG' },
  { type: 'comment', name: 'Zoe', text: 'FOG' }]); // fresh names: engine dedupes repeats
s = await state();
check('expiry setup: adrenaline 27, rail 3, fog incoming',
  s.charge === 27 && s.supporters === 3 && s.hazardActive === true && s.flare === 0,
  `charge=${s.charge} supporters=${s.supporters}`);
const hazardChip = await page.evaluate(() => document.getElementById('d-context').textContent);
check('hazard strip chip shows FLARE 0/3 for the screenshot', /FLARE 0\/3/.test(hazardChip), hazardChip);
await page.screenshot({ path: path.join(OUT, '104-busy.png') });
s = await pollUntil(st => st.hazardWins === 1, 48, 250); // 8s counter window
check('fog expiry: bite costs adrenaline 27->12, hazard spent, no flare win',
  s.hazardWins === 1 && s.flareWins === 0 && s.hazardActive === false && s.charge === 12,
  `charge=${s.charge} hazardWins=${s.hazardWins} phase=${s.phase}`);

// ---- 6) GOLDEN HELMET every 5 gifts + shield vs crash ----
await reset();
r = await emitAround([0, 1, 2, 3, 4].map(i => ({ type: 'gift', name: 'G' + i, coins: 10 })));
s = r.after;
check('5 small gifts: adrenaline 30, GOLDEN HELMET pending, 5 zombies out, no comeback yet',
  s.charge === 30 && s.goldenPending === 1 && s.giftsSeen === 5 && s.zombies === 5 &&
  s.comeback === null,
  `charge=${s.charge} pending=${s.goldenPending} zombies=${s.zombies}`);
r = await emitAround([{ type: 'comment', name: 'Vic', text: 'HELMET' }]);
s = r.after;
check('HELMET claims golden helmet: shield up, +1 armour, ammo 8, Vic joins rail, 15 XP',
  s.helmetClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  s.armor === 1 && s.ammo === 8 &&
  s.supporterNames.includes('Vic') && s.fanXP.Vic.xp === 15,
  `shield=${s.shield} armor=${s.armor} ammo=${s.ammo}`);
await emit([{ type: 'comment', name: 'Wyn', text: 'HELMET' }]); // nothing pending
s = await state();
check('HELMET with none pending is a no-op', s.helmetClaims === 1 && !s.fanXP.Wyn && !s.supporterNames.includes('Wyn'),
  `claims=${s.helmetClaims}`);
r = await emitAround([...pumps(4, 'V'),
  { type: 'gift', name: 'VBig1', coins: 999 }, { type: 'gift', name: 'VBig2', coins: 999 },
  { type: 'gift', name: 'VBig3', coins: 999 },
  { type: 'comment', name: 'VChat', text: 'shield the legs' }]); // 30+24+42+3=99
check('shield setup: adrenaline 99, shield up', r.after.charge === 99 && r.after.shield === true,
  `charge=${r.after.charge}`);
r = await emitAround([{ type: 'comment', name: 'Xiu', text: 'shield crash!' }]); // chat +3 crashes into shield
check('crash: golden shield absorbs it (shield spent, distance/ammo/hearts/armour untouched)',
  r.after.overflows === 1 && r.after.shield === false && r.after.shieldedPenalties === 1 &&
  r.after.charge === 0 && r.after.distance === r.before.distance &&
  r.after.ammo === r.before.ammo && r.after.hp === r.before.hp &&
  r.after.armor === r.before.armor,
  `distance ${r.before.distance}->${r.after.distance} ammo=${r.after.ammo} hp=${r.after.hp}`);

// ---- 7) RALLY comeback: overwhelmed, target, re-arm per run ----
await reset();
r = await emitAround([0, 1, 2, 3, 4, 5].map(i => ({ type: 'gift', name: 'H' + i, coins: 10 })));
s = r.after;
const runBefore = s.runNumber;
check('6 zombies on the road: RALLY comeback opens (overwhelmed), adrenaline 36',
  s.zombies === 6 && s.comeback === 0 && s.comebackUsed === false && s.charge === 36,
  `zombies=${s.zombies} comeback=${s.comeback} charge=${s.charge}`);
await emit([{ type: 'comment', name: 'Ava', text: 'RALLY' },
  { type: 'comment', name: 'Ava', text: 'RALLY' }, // duplicate ignored
  { type: 'comment', name: 'Ben', text: 'RALLY' }]);
s = await state();
check('RALLY x2 distinct (duplicate ignored): comeback still open at 2/3, voters +10 XP',
  s.comeback === 2 && s.comebackWins === 0 && s.fanXP.Ava.xp === 10,
  `comeback=${s.comeback} avaXP=${s.fanXP.Ava && s.fanXP.Ava.xp}`);
r = await emitAround([{ type: 'comment', name: 'Cleo', text: 'RALLY' }]); // 3rd rallies
s = r.after;
check('3rd RALLY drops 2 nearest zombies, +3 ammo, spent for this run, Cleo joins nobody',
  s.comebackWins === 1 && s.comeback === null && s.comebackUsed === true &&
  s.zombies === r.before.zombies - 2 && s.ammo === r.before.ammo + 3 &&
  s.fanXP.Cleo.xp === 10 && !s.supporterNames.includes('Cleo'),
  `zombies ${r.before.zombies}->${s.zombies} ammo ${r.before.ammo}->${s.ammo}`);
r = await emitAround([{ type: 'gift', name: 'H6', coins: 10 },
  { type: 'gift', name: 'H7', coins: 10 }]); // back to 6 zombies, same run
check('overwhelmed again same run: RALLY stays spent (once per run)',
  r.after.zombies === 6 && r.after.comeback === null && r.after.comebackUsed === true,
  `zombies=${r.after.zombies} comeback=${r.after.comeback}`);
s = await pollUntil(st => st.runNumber > runBefore && st.comebackUsed === false &&
  st.phase === 'running', 160, 250);
check('next run: RALLY re-armed (comebackUsed false)',
  s.runNumber > runBefore && s.comebackUsed === false,
  `run=${s.runNumber} phase=${s.phase} comebackUsed=${s.comebackUsed}`);
r = await emitAround([0, 1, 2, 3, 4, 5].map(i => ({ type: 'gift', name: 'J' + i, coins: 10 })));
check('re-armed RALLY reopens at 6 zombies again',
  r.after.zombies === 6 && r.after.comeback === 0,
  `zombies=${r.after.zombies} comeback=${r.after.comeback} phase=${r.after.phase}`);

// ---- 8) XP ranks persist across reload; reset clears ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'DASH' },  // +2 XP
  { type: 'share', name: 'Ava' },                              // +3 XP
  { type: 'follow', name: 'Ava' }]);                           // +5 XP = 10 -> Sprinter
s = await state();
check('Ava earns 10 XP and ranks up to Sprinter', s.fanXP.Ava.xp === 10 && s.fanXP.Ava.rank === 1 &&
  s.topFan.name === 'Ava' && s.topFan.rank === 'Sprinter',
  `xp=${s.fanXP.Ava.xp} rank=${s.topFan.rank}`);
await page.reload({ waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ava 10 XP Sprinter on top), adrenaline fresh',
  s.fanXP.Ava && s.fanXP.Ava.xp === 10 && s.topFan.name === 'Ava' &&
  s.topFan.rank === 'Sprinter' && s.charge === 0,
  `top=${JSON.stringify(s.topFan)} charge=${s.charge}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('104-dead-run-crew'));
check('reset clears crew XP + localStorage', s.topFan === null && stored === null,
  `stored=${stored}`);

// ---- 9) flood ----
await reset();
const flood = [];
for (let i = 0; i < 40; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: 'keep running ' + i });
for (let i = 0; i < 10; i++) flood.push({ type: 'comment', name: 'CrewA' + i, text: 'RUN' });
flood.push({ type: 'comment', name: 'Fan0', text: 'DASH' },
  { type: 'comment', name: 'Fan1', text: 'GUARD' },
  { type: 'comment', name: 'Fan2', text: 'FOG' },
  { type: 'comment', name: 'Fan3', text: 'FOG' },
  { type: 'gift', name: 'Fan0', coins: 10 },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'like', name: 'Fan0', count: 100 },
  { type: 'share', name: 'Fan0' },
  { type: 'follow', name: 'Fan2' });
await emit(flood);
s = await pollUntil(st => st.totalLikes === 100 && st.charge === 54, 24, 250); // like batch lands
check('flood survived, depth state sane (adrenaline 54 after 1 crash, rail 10, tactic 1-1, chant 2/3)',
  s.charge === 54 && s.overflows === 1 && s.supporters === 10 &&
  s.dashVotes === 1 && s.guardVotes === 1 && s.chantVotes === 2 && s.mode === null &&
  s.totalGifts === 2 && s.totalLikes === 100 && s.zombies === 2,
  `charge=${s.charge} supporters=${s.supporters} tactic=${s.dashVotes}-${s.guardVotes} chant=${s.chantVotes} gifts=${s.totalGifts} likes=${s.totalLikes} zombies=${s.zombies}`);
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '104-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-104: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
