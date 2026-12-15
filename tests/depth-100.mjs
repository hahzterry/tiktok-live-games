// Depth proof for 100-silent-ward: node tests/depth-100.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (candlelight CANDLE claim 60-99 = nerve +30 / progress or
// hunt energy, 100 blackout nerve -20 floored at 10 + progress halved, hits
// and rooms safe; SNEAK/SPRINT first-to-3 tactic vote with real walk/regen/
// appear-damage/RUN-energy deltas; DARKNESS chant x3 vs RELIGHT x3 + expiry
// bite; BREATHE x3 comeback at 1 hit re-armed per run; GOLDEN KEY every 5
// gifts +shield; Ward Crew XP ranks persisted in localStorage), normal
// ESCAPE/RUN join, LEFT vote, gift whisper queue, share/follow/join flow
// unchanged (depth words intercepted before join/vote and never join/vote
// themselves; only a successful CANDLE/KEY benefit joins the party; this
// game has no read-aloud/speech), 0 pageerrors, screenshots
// tests/screenshots/depth/100-*.png. Exact accounting uses sync before/after
// snapshots so queued killer events cannot interleave.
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
const URL1 = `http://127.0.0.1:${port}/games/100-silent-ward/?sim=1`;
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
const pumps = (n, pfx) => Array.from({ length: n }, (_, i) => ({ type: 'comment', name: pfx + i, text: 'CANDLE' }));
// charge to exactly 99 without CANDLE claim (it would claim at >=60):
// 9 pumps 54 + 3 large gifts 42 + chat 3
const to99 = pfx => [...pumps(9, pfx),
  { type: 'gift', name: pfx + 'Big1', coins: 999 }, { type: 'gift', name: pfx + 'Big2', coins: 999 },
  { type: 'gift', name: pfx + 'Big3', coins: 999 },
  { type: 'comment', name: pfx + 'Chat', text: 'almost there ' + pfx }];

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: intro, candle 0, no votes/mode/darkness/comeback/key/shield/XP, periodic darkness armed',
  s.phase === 'intro' && s.charge === 0 && s.candleClaims === 0 &&
  s.sneakVotes === 0 && s.sprintVotes === 0 && s.mode === null && s.goldenPending === 0 &&
  s.comeback === null && s.shield === false && s.chantVotes === 0 && s.topFan === null &&
  s.hazards === 0 && s.hazardInMs > 0 && s.hazardInMs <= 50000 &&
  s.depthDelta.walkMult === 1 && s.depthDelta.appearDamage === 25 && s.depthDelta.runEnergy === 30,
  `charge=${s.charge} mode=${s.mode} hazardInMs=${s.hazardInMs}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#sw-header'),
    scene: r('#sw-scene'), cta: document.getElementById('sw-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE 48px row, below header, above scene, scene 898px (unchanged)',
  rects.strip.height === 48 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 897 && rects.scene.height <= 899,
  JSON.stringify(rects));
check('CTA teaches CANDLE/RELIGHT/KEY', /CANDLE/.test(rects.cta) && /RELIGHT/.test(rects.cta) && /KEY/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '100-idle.png') });

// ---- 2) inactive depth words join/vote nobody; normal flow exact ----
await reset();
let r = await emitAround([
  { type: 'comment', name: 'Cleo', text: 'RELIGHT' },
  { type: 'comment', name: 'Dan', text: 'BREATHE' },
  { type: 'comment', name: 'Eve', text: 'KEY' },
]);
s = r.after;
check('RELIGHT/BREATHE/KEY with nothing active: no party join, no charge/XP/shield',
  s.partySize === 0 && s.charge === 0 && s.relightWins === 0 && s.comebackWins === 0 &&
  s.keyClaims === 0 && !s.fanXP.Cleo && !s.fanXP.Dan && !s.fanXP.Eve,
  `party=${s.partySize} charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Hank', text: 'candle please' }]); // not exact-match
s = r.after;
check('"candle please" is not a command: plain chat candle +3, 1 XP, no join/claim',
  s.charge === 3 && s.candleClaims === 0 && s.partySize === 0 && s.fanXP.Hank.xp === 1,
  `charge=${s.charge}`);
await reset();
r = await emitAround([
  { type: 'comment', name: 'Ava', text: 'ESCAPE' },   // starts run, joins
  { type: 'comment', name: 'Ben', text: 'RUN' },      // joins
  { type: 'comment', name: 'Cleo', text: 'LEFT' },    // door vote
  { type: 'gift', name: 'Dan', coins: 10 },           // whisper queued, candle +6
  { type: 'share', name: 'Eve' },                     // reveal, candle +5
  { type: 'follow', name: 'Fay' },                    // lantern survivor, candle +5
  { type: 'join', name: 'Gil' },                      // prompt only
  { type: 'comment', name: 'Hal', text: 'stay close everyone' }, // chat +3
]);
s = r.after;
check('join/vote/whisper/share/follow/join unchanged: candle 19 exact, party 3, vote 1-0',
  s.phase === 'walk' && s.partySize === 3 && s.party.includes('Ava') && s.party.includes('Fay') &&
  !s.party.includes('Cleo') && !s.party.includes('Gil') &&
  s.votes.left === 1 && s.votes.right === 0 && s.lanterns === 1 &&
  s.charge === 19 && s.giftsSeen === 1 && s.totalGifts === 1 && s.killerQueueLength === 1 &&
  s.fanXP.Dan.xp === 5 && s.fanXP.Eve.xp === 3 && s.fanXP.Fay.xp === 5 && s.fanXP.Hal.xp === 1,
  `charge=${s.charge} party=${JSON.stringify(s.party)} votes=${JSON.stringify(s.votes)}`);

// ---- 3) SNEAK/SPRINT tactic vote: switchable, first to 3, deltas real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'SNEAK' },
  { type: 'comment', name: 'Ben', text: 'sprint' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'SNEAK' }]);
s = await state();
check('SNEAK leading 2-1 but under 3: no tactic, voters +2 XP, no join/charge',
  s.mode === null && s.sneakVotes === 2 && s.sprintVotes === 1 && s.fanXP.Ava.xp === 2 &&
  s.charge === 0 && s.partySize === 0 && s.depthDelta.walkMult === 1,
  `mode=${s.mode} votes=${s.sneakVotes}-${s.sprintVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'SPRINT' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'SPRINT' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no tactic, no double XP',
  s.mode === null && s.sneakVotes === 1 && s.sprintVotes === 2 && s.fanXP.Cleo.xp === 2,
  `votes=${s.sneakVotes}-${s.sprintVotes}`);
await emit([{ type: 'comment', name: 'Dave', text: 'SPRINT' },
  { type: 'comment', name: 'Eve', text: 'SPRINT' }]); // SPRINT reaches 3
s = await state();
check('first to 3: SPRINT pace ~45s, ballot resets (Eve opens the next), walk x1.4/regen x0.5/appear 30/RUN 45, no joins',
  s.mode === 'sprint' && s.modeRemainingMs > 40000 && s.sneakVotes === 0 && s.sprintVotes === 1 &&
  s.depthDelta.walkMult === 1.4 && s.depthDelta.nerveRegenMult === 0.5 &&
  s.depthDelta.appearDamage === 30 && s.depthDelta.runEnergy === 45 && s.partySize === 0,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)} party=${JSON.stringify(s.party)} remain=${s.modeRemainingMs}`);
await emit([{ type: 'like', name: 'Ava', count: 50 }]); // +5 candle after batch
s = await pollUntil(st => st.charge === 5, 24, 250);
check('50 likes: candle +5 (likes raise candlelight), liker joins nobody by liking',
  s.totalLikes === 50 && s.charge === 5 && s.partySize === 0,
  `likes=${s.totalLikes} charge=${s.charge}`);
await emit([{ type: 'comment', name: 'Fay', text: 'SNEAK' },
  { type: 'comment', name: 'Gil', text: 'SNEAK' },
  { type: 'comment', name: 'Hal', text: 'SNEAK' }]); // fresh vote replaces SPRINT
s = await state();
check('fresh vote first to 3: SNEAK pace replaces SPRINT, walk x0.75/regen x2/appear 12/RUN 30',
  s.mode === 'sneak' && s.modeRemainingMs > 40000 &&
  s.depthDelta.walkMult === 0.75 && s.depthDelta.nerveRegenMult === 2 &&
  s.depthDelta.appearDamage === 12 && s.depthDelta.runEnergy === 30,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)}`);

// ---- 4) candle boundaries 59 / 60 / 99 / 100 ----
await reset();
await emit([...pumps(9, 'P'), { type: 'comment', name: 'Chat1', text: 'keep the light alive' }]); // 54+3=57
await emit([{ type: 'like', name: 'Liam', count: 20 }]); // +2 candle after batch
s = await pollUntil(st => st.charge === 59, 24, 250);
check('boundary setup: candle exactly 59 (9 pumps + chat + 20 likes), no claim yet',
  s.charge === 59 && s.candleClaims === 0, `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'New1', text: 'CANDLE' }]);
check('CANDLE at 59 does not claim: pumps +6 to 65, no join',
  r.after.charge === 65 && r.after.candleClaims === 0 && !r.after.party.includes('New1'),
  `charge=${r.after.charge}`);
await reset();
await emit(pumps(10, 'Q')); // exactly 60
s = await state();
check('ten pumps raise candle to exactly 60, pumpers join nobody, earn no XP',
  s.charge === 60 && s.partySize === 0 && !s.fanXP.Q0, `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Vic', text: 'CANDLE' }]);
check('CANDLE claim at exactly 60: run starts, Vic joins, progress +15, candle spent, 10 XP',
  r.after.candleClaims === 1 && r.after.charge === 0 && r.after.phase === 'walk' &&
  r.after.progress === 15 && r.after.party.includes('Vic') && r.after.fanXP.Vic.xp === 10,
  `progress=${r.after.progress} party=${JSON.stringify(r.after.party)}`);
await reset();
r = await emitAround(to99('R')); // 54+42+3=99, sync so attacks cannot interleave
s = r.after;
check('candle at 99 (claim-window edge), no blackout yet, attacks still queued',
  s.charge === 99 && s.overflows === 0 && s.hits === 3, `charge=${s.charge} hits=${s.hits}`);
r = await emitAround([{ type: 'comment', name: 'Wyn', text: 'CANDLE' }]);
check('CANDLE claim at 99: candle spent, no blackout, Wyn joins, 10 XP',
  r.after.candleClaims === 1 && r.after.overflows === 0 && r.after.charge === 0 &&
  r.after.party.includes('Wyn') && r.after.fanXP.Wyn.xp === 10,
  `charge=${r.after.charge} party=${JSON.stringify(r.after.party)}`);
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'ESCAPE' },
  { type: 'gift', name: 'M1', coins: 199 }, { type: 'gift', name: 'M2', coins: 199 },
  { type: 'gift', name: 'M3', coins: 199 }]); // 3 appears: nerve 100-75=25, candle 30
s = await pollUntil(st => st.nerve <= 28 && st.phase === 'walk' && st.progress >= 20, 80, 200);
check('blackout-floor setup: nerve worn to <=28 by appears, walking, hits intact',
  s.nerve <= 28 && s.hits === 3 && s.charge === 30,
  `nerve=${s.nerve} phase=${s.phase} progress=${s.progress} charge=${s.charge}`);
r = await emitAround([...pumps(4, 'S'),
  { type: 'gift', name: 'SBig1', coins: 999 }, { type: 'gift', name: 'SBig2', coins: 999 },
  { type: 'gift', name: 'SBig3', coins: 999 },
  { type: 'comment', name: 'SChat', text: 'one more push' },
  { type: 'share', name: 'SShare' }]); // 30+24+42+3=99, +5 crosses 100 (pumps stop under 60: past it CANDLE claims)
check('candle hitting 100 unspent: BLACKOUT, nerve floored at 10, progress halved, hits/rooms safe',
  r.after.overflows === 1 && r.after.charge === 0 && r.after.nerve === 10 &&
  r.after.progress <= Math.ceil(r.before.progress / 2) &&
  r.after.hits === r.before.hits && r.after.roomsCleared === r.before.roomsCleared &&
  r.after.candleClaims === 0,
  `nerve ${r.before.nerve}->${r.after.nerve} progress ${r.before.progress}->${r.after.progress} hits=${r.after.hits}`);

// ---- 5) DARKNESS hazard: chant, relight, cooldown, expiry ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'ESCAPE' },
  { type: 'comment', name: 'Ben', text: 'DARKNESS' },
  { type: 'comment', name: 'Cleo', text: 'DARKNESS' },
  { type: 'comment', name: 'Cleo', text: 'DARKNESS' }]); // duplicate ignored
s = await state();
check('DARKNESS x2 distinct (duplicate ignored): chant 2/3, no hazard, chanters no join/XP',
  s.chantVotes === 2 && s.hazards === 0 && s.hazardActive === false &&
  s.partySize === 1 && !s.fanXP.Ben,
  `chant=${s.chantVotes} party=${s.partySize}`);
await emit([{ type: 'comment', name: 'Dave', text: 'DARKNESS' }]); // 3rd starts it
s = await state();
check('3rd DARKNESS starts the hazard: darkness on, RELIGHT open 0/3, chant reset',
  s.hazards === 1 && s.hazardActive === true && s.relight === 0 && s.chantVotes === 0,
  `hazards=${s.hazards} relight=${s.relight}`);
await emit([{ type: 'comment', name: 'Eve', text: 'DARKNESS' }]);
s = await state();
check('DARKNESS during the hazard is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'Ava', text: 'RELIGHT' },
  { type: 'comment', name: 'Ben', text: 'RELIGHT' },
  { type: 'comment', name: 'Ben', text: 'RELIGHT' }]); // duplicate ignored
s = await state();
check('RELIGHT x2 distinct (duplicate ignored): darkness still on at 2/3, no join from RELIGHT',
  s.hazardActive === true && s.relight === 2 && s.partySize === 1 && s.fanXP.Ava.xp === 5,
  `relight=${s.relight}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'RELIGHT' }]); // 3rd clears
s = await state();
check('3rd RELIGHT relights the ward: +10 candle, hazard spent, relighters +5 XP',
  s.relightWins === 1 && s.hazardActive === false && s.relight === null &&
  s.charge === 10 && s.fanXP.Cleo.xp === 5,
  `charge=${s.charge}`);
await emit([{ type: 'comment', name: 'Dave', text: 'DARKNESS' },
  { type: 'comment', name: 'Eve', text: 'DARKNESS' },
  { type: 'comment', name: 'Fay', text: 'DARKNESS' }]); // inside 20s cooldown
s = await state();
check('DARKNESS chant inside cooldown is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'ESCAPE' },
  { type: 'comment', name: 'Ben', text: 'ESCAPE' },
  { type: 'comment', name: 'Cleo', text: 'RUN' }]);
await emit(pumps(4, 'U')); // candle 24
await emit([{ type: 'comment', name: 'UChat', text: 'the lights are guttering' }]); // +3 = 27
await emit([{ type: 'comment', name: 'Xena', text: 'DARKNESS' },
  { type: 'comment', name: 'Yuri', text: 'DARKNESS' },
  { type: 'comment', name: 'Zoe', text: 'DARKNESS' }]); // fresh names: engine dedupes repeats
s = await state();
check('expiry setup: candle 27, party 3, darkness incoming',
  s.charge === 27 && s.partySize === 3 && s.hazardActive === true && s.relight === 0,
  `charge=${s.charge} party=${JSON.stringify(s.party)}`);
const hazardChip = await page.evaluate(() => document.getElementById('d-context').textContent);
check('hazard strip chip shows RELIGHT 0/3 for the screenshot', /RELIGHT 0\/3/.test(hazardChip), hazardChip);
await page.screenshot({ path: path.join(OUT, '100-busy.png') });
s = await pollUntil(st => st.hazardWins === 1, 48, 250); // 8s counter window
check('darkness expiry: bite costs candle 27->12, nerve -15ish, hits safe, hazard spent',
  s.hazardWins === 1 && s.relightWins === 0 && s.hazardActive === false &&
  s.charge === 12 && s.nerve >= 80 && s.nerve <= 90 && s.hits === 3,
  `charge=${s.charge} nerve=${s.nerve} hazardWins=${s.hazardWins}`);

// ---- 6) GOLDEN KEY every 5 gifts + shield vs blackout ----
await reset();
r = await emitAround([0, 1, 2, 3, 4].map(i => ({ type: 'gift', name: 'G' + i, coins: 10 })));
s = r.after;
check('5 small gifts: candle 30, GOLDEN KEY pending, whispers queued not dropped',
  s.charge === 30 && s.goldenPending === 1 && s.giftsSeen === 5 && s.killerQueueLength === 5,
  `charge=${s.charge} pending=${s.goldenPending} queue=${s.killerQueueLength}`);
r = await emitAround([{ type: 'comment', name: 'Vic', text: 'KEY' }]);
s = r.after;
check('KEY claims golden key: shield up, Vic joins party, 15 XP',
  s.keyClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  s.party.includes('Vic') && s.fanXP.Vic.xp === 15,
  `shield=${s.shield} party=${JSON.stringify(s.party)}`);
await emit([{ type: 'comment', name: 'Wyn', text: 'KEY' }]); // nothing pending
s = await state();
check('KEY with none pending is a no-op', s.keyClaims === 1 && !s.fanXP.Wyn && !s.party.includes('Wyn'),
  `claims=${s.keyClaims}`);
r = await emitAround([...pumps(4, 'V'),
  { type: 'gift', name: 'VBig1', coins: 999 }, { type: 'gift', name: 'VBig2', coins: 999 },
  { type: 'gift', name: 'VBig3', coins: 999 },
  { type: 'comment', name: 'VChat', text: 'shield the flame' }]); // 30+24+42+3=99
check('shield setup: candle 99, shield up', r.after.charge === 99 && r.after.shield === true,
  `charge=${r.after.charge}`);
r = await emitAround([{ type: 'comment', name: 'Xiu', text: 'shield blackout!' }]); // chat +3 blacks out into shield
check('blackout: golden shield absorbs it (shield spent, nerve/hits untouched)',
  r.after.overflows === 1 && r.after.shield === false && r.after.shieldedPenalties === 1 &&
  r.after.charge === 0 && r.after.nerve === r.before.nerve && r.after.hits === r.before.hits,
  `nerve ${r.before.nerve}->${r.after.nerve} hits=${r.after.hits}`);

// ---- 7) BREATHE comeback: 1 hit left, target, re-arm per run ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'ESCAPE' },
  { type: 'gift', name: 'Atk1', coins: 999 },
  { type: 'gift', name: 'Atk2', coins: 999 }]); // two attacks: hits 3->1
s = await pollUntil(st => st.hits === 1 && st.comeback !== null, 60, 150);
check('party at 1 hit: BREATHE comeback opens',
  s.hits === 1 && s.comeback === 0 && s.comebackUsed === false,
  `hits=${s.hits} comeback=${s.comeback} phase=${s.phase}`);
const runBefore = s.runNumber;
await emit([{ type: 'comment', name: 'Ava', text: 'BREATHE' },
  { type: 'comment', name: 'Ava', text: 'BREATHE' }, // duplicate ignored
  { type: 'comment', name: 'Ben', text: 'BREATHE' }]);
s = await state();
check('BREATHE x2 distinct (duplicate ignored): comeback still open at 2/3, voters +10 XP',
  s.comeback === 2 && s.comebackWins === 0 && s.fanXP.Ava.xp >= 10,
  `comeback=${s.comeback} avaXP=${s.fanXP.Ava && s.fanXP.Ava.xp}`);
r = await emitAround([{ type: 'comment', name: 'Cleo', text: 'BREATHE' }]); // 3rd steadies
s = r.after;
check('3rd BREATHE restores +1 hit and nerve, spent for this run, Cleo joins nobody',
  s.comebackWins === 1 && s.comeback === null && s.comebackUsed === true &&
  s.hits === r.before.hits + 1 && s.fanXP.Cleo.xp === 10 && !s.party.includes('Cleo'),
  `hits ${r.before.hits}->${s.hits} nerve ${r.before.nerve}->${s.nerve}`);
s = await pollUntil(st => st.runNumber > runBefore && st.comebackUsed === false &&
  (st.phase === 'walk' || st.phase === 'fork'), 160, 250);
check('next run: BREATHE re-armed (comebackUsed false)',
  s.runNumber > runBefore && s.comebackUsed === false,
  `run=${s.runNumber} phase=${s.phase} comebackUsed=${s.comebackUsed}`);
await emit([{ type: 'gift', name: 'Atk3', coins: 999 },
  { type: 'gift', name: 'Atk4', coins: 999 }]);
s = await pollUntil(st => st.hits === 1 && st.comeback !== null, 60, 150);
check('re-armed BREATHE reopens at 1 hit again',
  s.hits === 1 && s.comeback === 0,
  `hits=${s.hits} comeback=${s.comeback} phase=${s.phase}`);

// ---- 8) XP ranks persist across reload; reset clears ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'SNEAK' },  // +2 XP
  { type: 'share', name: 'Ava' },                              // +3 XP
  { type: 'follow', name: 'Ava' }]);                           // +5 XP = 10 -> Lantern Bearer
s = await state();
check('Ava earns 10 XP and ranks up to Lantern Bearer', s.fanXP.Ava.xp === 10 && s.fanXP.Ava.rank === 1 &&
  s.topFan.name === 'Ava' && s.topFan.rank === 'Lantern Bearer',
  `xp=${s.fanXP.Ava.xp} rank=${s.topFan.rank}`);
await page.reload({ waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ava 10 XP Lantern Bearer on top), candle fresh',
  s.fanXP.Ava && s.fanXP.Ava.xp === 10 && s.topFan.name === 'Ava' &&
  s.topFan.rank === 'Lantern Bearer' && s.charge === 0,
  `top=${JSON.stringify(s.topFan)} charge=${s.charge}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('100-silent-ward-crew'));
check('reset clears crew XP + localStorage', s.topFan === null && stored === null,
  `stored=${stored}`);

// ---- 9) flood ----
await reset();
const flood = [];
for (let i = 0; i < 40; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: 'stay in the light ' + i });
for (let i = 0; i < 10; i++) flood.push({ type: 'comment', name: 'CrewA' + i, text: 'ESCAPE' });
for (let i = 0; i < 10; i++) flood.push({ type: 'comment', name: 'CrewB' + i, text: 'LEFT' });
flood.push({ type: 'comment', name: 'Fan0', text: 'SNEAK' },
  { type: 'comment', name: 'Fan1', text: 'SPRINT' },
  { type: 'comment', name: 'Fan2', text: 'DARKNESS' },
  { type: 'comment', name: 'Fan3', text: 'DARKNESS' },
  { type: 'gift', name: 'Fan0', coins: 10 },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'like', name: 'Fan0', count: 100 },
  { type: 'share', name: 'Fan0' },
  { type: 'follow', name: 'Fan2' });
await emit(flood);
s = await pollUntil(st => st.totalLikes === 100, 24, 250); // like batch lands
check('flood survived, depth state sane (candle <100, party 11, votes 10-0, pace 1-1, chant 2/3)',
  s.charge >= 0 && s.charge < 100 && s.partySize === 11 &&
  s.votes.left === 10 && s.votes.right === 0 &&
  s.sneakVotes === 1 && s.sprintVotes === 1 && s.chantVotes === 2 && s.mode === null &&
  s.totalGifts === 2 && s.totalLikes === 100,
  `charge=${s.charge} party=${s.partySize} votes=${JSON.stringify(s.votes)} pace=${s.sneakVotes}-${s.sprintVotes} chant=${s.chantVotes} gifts=${s.totalGifts} likes=${s.totalLikes} mode=${s.mode}`);
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '100-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-100: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
