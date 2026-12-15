// Depth proof for 115-territory-plus: node tests/depth-115.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (GLOSS charge claim 60-99 = claimer-country patches +
// castle polish + storm balls, unjoined claimer auto-joins weakest like a
// gift, ceremony claim banked to next lobby; 100 OVERFLOW rain-washes the
// leader floored at the runner-up + castle chip floored at 30, queued paid
// gifts/balls + banked benefits safe; WIDE/SWIFT first-to-3 brush vote
// affecting paint radius/ball speed; SEAGULLS chant x3 vs SHOO x3 + expiry
// peck; SECONDCOAT x3 weakest-country comeback once per round, re-armed
// next round; GOLDROLLER every 5 gifts +shield; Paint Crew XP ranks
// persisted in localStorage), number/team join/switch, gifts/likes/follow/
// share/join unchanged (depth words exact-match intercepted BEFORE number
// parsing and none is a number/country name, so a depth word never joins/
// switches a country or spawns a ball; only a successful GLOSS/GOLDROLLER
// claim auto-joins an unjoined claimer, like a gift), 0 pageerrors,
// screenshots tests/screenshots/depth/115-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/115-territory-plus/?sim=1`;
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
const pumps = (n, pfx) => Array.from({ length: n }, (_, i) => ({ type: 'comment', name: pfx + i, text: 'GLOSS' }));
// charge to exactly 99 without a GLOSS claim (it would claim at >=60):
// 9 pumps 54 + 3 large gifts 42 + plain chat 3
const to99 = pfx => [...pumps(9, pfx),
  { type: 'gift', name: pfx + 'Big1', coins: 999 }, { type: 'gift', name: pfx + 'Big2', coins: 999 },
  { type: 'gift', name: pfx + 'Big3', coins: 999 },
  { type: 'comment', name: pfx + 'Chat', text: 'almost there ' + pfx }];
// one full GLOSS cycle in sync: 10 pumps to 60, claimer claims
const claimCycle = (pfx, claimer) => [...pumps(10, pfx), { type: 'comment', name: claimer, text: 'GLOSS' }];
const leaderOf = cells => cells.indexOf(Math.max(...cells));
const runnerOf = cells => { const l = leaderOf(cells); return Math.max(...cells.filter((_, i) => i !== l)); };

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: lobby, charge 0, no votes/mode/flock/comeback/goldroller/shield/XP, periodic flock armed, home paint intact',
  s.phase === 'lobby' && s.charge === 0 && s.glossClaims === 0 &&
  s.wideVotes === 0 && s.swiftVotes === 0 && s.mode === null && s.goldenPending === 0 &&
  s.comeback === null && s.shield === false && s.chantVotes === 0 && s.topFan === null &&
  s.hazards === 0 && s.hazardInMs > 0 && s.hazardInMs <= 50000 &&
  s.depthDelta.paintMult === 1 && s.depthDelta.speedMult === 1 &&
  s.teams === 0 && s.balls === 0 &&
  JSON.stringify(s.cells) === '[49,49,47,39,49,49]' &&
  s.castleHp.every(h => h === 100),
  `charge=${s.charge} mode=${s.mode} hazardInMs=${s.hazardInMs} cells=${s.cells}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#tp-header'),
    scene: r('#tp-scene'), cta: document.getElementById('tp-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE 48px row, below header, above scene, scene 1432px (unchanged)',
  rects.strip.height === 48 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1431 && rects.scene.height <= 1433,
  JSON.stringify(rects));
check('CTA teaches GLOSS/WIDE/GOLDROLLER', /GLOSS/.test(rects.cta) && /WIDE/.test(rects.cta) && /GOLDROLLER/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '115-idle.png') });

// ---- 2) inactive depth words join no country / spawn no ball; core unchanged ----
await reset();
let r = await emitAround([
  { type: 'comment', name: 'Cleo', text: 'SHOO' },
  { type: 'comment', name: 'Dan', text: 'SECONDCOAT' },
  { type: 'comment', name: 'Eve', text: 'GOLDROLLER' },
]);
s = r.after;
check('SHOO/SECONDCOAT/GOLDROLLER with nothing active: no country join, no ball, no charge/XP/shield',
  s.teamOf.Cleo === undefined && s.teamOf.Dan === undefined && s.teamOf.Eve === undefined &&
  s.balls === 0 && s.spawnQueue === 0 && s.charge === 0 && s.shooWins === 0 &&
  s.comebackWins === 0 && s.goldrollerClaims === 0 && s.bankedDepth === 0 &&
  !s.fanXP.Cleo && !s.fanXP.Dan && !s.fanXP.Eve,
  `teams=${JSON.stringify(s.teamOf)} charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Hank', text: 'gloss please' }]); // not exact-match
s = r.after;
check('"gloss please" is not a command: plain chat charge +3, 1 XP, no country join',
  s.charge === 3 && s.glossClaims === 0 && s.teamOf.Hank === undefined && s.fanXP.Hank.xp === 1,
  `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Ivy', text: 'team 2' }]); // core parse
s = r.after;
check('"team 2" is core join (India), ball spawns, +2 XP, charge untouched',
  s.teamOf.Ivy === 1 && s.balls === 1 && s.charge === 3 && s.fanXP.Ivy.xp === 2,
  `team=${s.teamOf.Ivy} balls=${s.balls} charge=${s.charge}`);
await reset();
r = await emitAround([
  { type: 'comment', name: 'Ava', text: '1' },   // Brazil
  { type: 'comment', name: 'Ben', text: '2' },   // India
  { type: 'comment', name: 'Ben', text: '3' },   // switch USA
  { type: 'comment', name: 'Hank', text: '9' },  // invalid
]);
s = r.after;
check('number join/switch unchanged: Ava Brazil, Ben switched to USA, invalid 9 ignored, 2 balls, +2 XP per join/switch',
  s.teamOf.Ava === 0 && s.teamOf.Ben === 2 && s.teamOf.Hank === undefined &&
  JSON.stringify(s.joiners) === '[1,0,1,0,0,0]' && s.balls === 2 &&
  s.fanXP.Ava.xp === 2 && s.fanXP.Ben.xp === 4 && !s.fanXP.Hank && s.charge === 0,
  `teams=${JSON.stringify(s.teamOf)} joiners=${s.joiners} balls=${s.balls}`);
await reset(); // fresh names: engine dedupes same viewer+text for 1200ms
await emit([{ type: 'comment', name: 'Mia', text: '1' },
  { type: 'comment', name: 'Noah', text: '3' }]);
await emit([{ type: 'gift', name: 'Zoe', coins: 10 },    // unjoined first: auto-join weakest (Japan), charge +6
  { type: 'gift', name: 'Noah', coins: 199 }]);          // medium: 3 storm balls, charge +10
s = await pollUntil(st => st.giftQueue === 0, 24, 250);
check('gifts unchanged: Noah medium storms, unjoined Zoe auto-joins weakest (Japan), charge 16',
  s.teamOf.Zoe === 3 && s.charge === 16 && s.balls >= 5 &&
  s.fanXP.Noah.xp === 10 && s.fanXP.Zoe.xp === 5,
  `zoe=${s.teamOf.Zoe} balls=${s.balls} charge=${s.charge}`);
await reset();
r = await emitAround([
  { type: 'follow', name: 'Eve' },                       // auto-join weakest (Japan), flag ball, charge +5
  { type: 'share', name: 'Fay' },                        // auto-join next weakest (USA), bonus ball, +5
  { type: 'join', name: 'Gil' },                         // prompt only
  { type: 'comment', name: 'Hal', text: 'keep rolling everyone' }, // plain chat +3
]);
s = r.after;
check('follow/share/join unchanged: Eve Japan (weakest), Fay USA, Gil unjoined, charge 13',
  s.teamOf.Eve === 3 && s.teamOf.Fay === 2 && s.teamOf.Gil === undefined &&
  s.teamOf.Hal === undefined && s.balls === 4 && s.charge === 13 &&
  s.fanXP.Eve.xp === 5 && s.fanXP.Fay.xp === 3 && s.fanXP.Hal.xp === 1,
  `teams=${JSON.stringify(s.teamOf)} charge=${s.charge}`);
const japanBefore = s.cells[3];
await emit([{ type: 'like', name: 'Eve', count: 100 }]); // 2 paint patches, charge +4 after batch
s = await pollUntil(st => st.charge === 17, 24, 250);
check('100 likes: paint patches for Japan, charge +4 (likes raise charge)',
  s.totalLikes === 100 && s.charge === 17 && s.cells[3] >= japanBefore,
  `likes=${s.totalLikes} charge=${s.charge} japanCells=${japanBefore}->${s.cells[3]}`);

// ---- 3) WIDE/SWIFT brush vote: switchable, first to 3, deltas real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'WIDE' },
  { type: 'comment', name: 'Ben', text: 'swift' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'WIDE' }]);
s = await state();
check('WIDE leading 2-1 but under 3: no brush, voters +2 XP, no country join/ball/charge',
  s.mode === null && s.wideVotes === 2 && s.swiftVotes === 1 && s.fanXP.Ava.xp === 2 &&
  s.charge === 0 && s.teamOf.Ava === undefined && s.balls === 0 && s.depthDelta.paintMult === 1,
  `mode=${s.mode} votes=${s.wideVotes}-${s.swiftVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'SWIFT' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'SWIFT' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no brush, no double XP, no country switch',
  s.mode === null && s.wideVotes === 1 && s.swiftVotes === 2 && s.fanXP.Cleo.xp === 2 &&
  s.teamOf.Cleo === undefined,
  `votes=${s.wideVotes}-${s.swiftVotes}`);
await emit([{ type: 'comment', name: 'Dave', text: 'SWIFT' }, // SWIFT reaches 3
  { type: 'comment', name: 'Eve', text: 'SWIFT' }]); // opens the next ballot
s = await state();
check('first to 3: SWIFT brush ~45s, ballot resets (Eve opens next), speed x1.25/paint x0.75, no joins',
  s.mode === 'swift' && s.modeRemainingMs > 40000 && s.wideVotes === 0 && s.swiftVotes === 1 &&
  s.depthDelta.speedMult === 1.25 && s.depthDelta.paintMult === 0.75 && s.teamOf.Dave === undefined,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)} remain=${s.modeRemainingMs}`);
await emit([{ type: 'comment', name: 'Gil', text: 'WIDE' },
  { type: 'comment', name: 'Hal', text: 'WIDE' },
  { type: 'comment', name: 'Ivy', text: 'WIDE' }]); // fresh vote replaces SWIFT
s = await state();
check('fresh vote first to 3: WIDE brush replaces SWIFT, paint x1.6/speed x0.85',
  s.mode === 'wide' && s.modeRemainingMs > 40000 &&
  s.depthDelta.paintMult === 1.6 && s.depthDelta.speedMult === 0.85,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)}`);

// ---- 4) gloss boundaries 59 / 60 / 99 / 100, claim country-aware ----
await reset();
await emit([...pumps(9, 'P'), { type: 'comment', name: 'Chat1', text: 'keep the rollers wet' }]); // 54+3=57
await emit([{ type: 'like', name: 'Liam', count: 50 }]); // +2 charge after batch
s = await pollUntil(st => st.charge === 59, 24, 250);
check('boundary setup: charge exactly 59 (9 pumps + chat + 50 likes), no claim yet',
  s.charge === 59 && s.glossClaims === 0, `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'New1', text: 'GLOSS' }]);
check('GLOSS at 59 does not claim: pumps +6 to 65, no country join/ball',
  r.after.charge === 65 && r.after.glossClaims === 0 && r.after.teamOf.New1 === undefined &&
  r.after.balls === r.before.balls,
  `charge=${r.after.charge}`);
await reset();
await emit([{ type: 'comment', name: 'Kira', text: '1' }]); // Brazil, ball, +2 XP
r = await emitAround(claimCycle('Q', 'Kira')); // sync: ticks cannot interleave
s = r.after;
check('GLOSS claim at exactly 60 by Brazil painter: spent, 2 storm balls, patches paint, castle capped 100, pumpers join nobody/no XP, Kira 12 XP',
  s.glossClaims === 1 && s.charge === 0 && s.balls === r.before.balls + 2 &&
  s.cells[0] >= r.before.cells[0] && s.castleHp[0] === 100 &&
  s.teamOf.Kira === 0 && s.teamOf.Q0 === undefined && !s.fanXP.Q0 && s.fanXP.Kira.xp === 12,
  `balls ${r.before.balls}->${s.balls} brazilCells=${r.before.cells[0]}->${s.cells[0]}`);
await reset();
r = await emitAround([...to99('S'), { type: 'comment', name: 'Wyn', text: 'GLOSS' }]); // 99 then claim, one sync
s = r.after;
check('charge at 99 (claim-window edge) claimed before overflow, 3 large gifts still queued (paid, safe)',
  s.overflows === 0 && s.totalGifts === 3 && s.giftQueue === 3,
  `charge=${s.charge} giftQueue=${s.giftQueue}`);
check('GLOSS claim at 99 by unjoined Wyn: auto-joins weakest (Japan) like a gift, join ball + 2 storm balls, 10 XP, gifts safe',
  s.glossClaims === 1 && s.overflows === 0 && s.charge === 0 &&
  s.teamOf.Wyn === 3 && s.balls === 3 && s.giftQueue === 3 && s.fanXP.Wyn.xp === 10,
  `wyn=${s.teamOf.Wyn} balls=${s.balls} giftQueue=${s.giftQueue}`);
await reset();
await emit([{ type: 'comment', name: 'Ava', text: '1' },
  { type: 'comment', name: 'Ben', text: '2' }]);
r = await emitAround([...to99('T'), { type: 'comment', name: 'TBurst', text: 'burst the vat' }]); // 99, plain chat +3 crosses 100, one sync
{
  const lead = leaderOf(r.before.cells), runner = runnerOf(r.before.cells);
  const wash = Math.min(40, Math.max(0, r.before.cells[lead] - runner));
  check('charge hitting 100 unspent: OVERFLOW washes leader floored at runner-up, castle chip floored, queued gifts/balls safe',
    r.after.overflows === 1 && r.after.charge === 0 && r.after.lastWash === wash &&
    r.after.cells[lead] === r.before.cells[lead] - wash && r.after.cells[lead] >= runner &&
    r.after.castleHp[lead] === Math.max(30, r.before.castleHp[lead] - 10) &&
    r.after.giftQueue === 3 && r.after.balls === r.before.balls && r.after.glossClaims === 0,
    `lead=${lead} wash=${wash} cells ${r.before.cells[lead]}->${r.after.cells[lead]} runner=${runner} castleHp=${r.after.castleHp[lead]}`);
}
await reset(); // fresh name: engine dedupes same viewer+text for 1200ms
await emit([{ type: 'comment', name: 'Pia', text: '1' },
  { type: 'like', name: 'Pia', count: 500 }]); // 10 patches paint Brazil big, charge +20 after batch
s = await pollUntil(st => st.charge === 20, 24, 250);
check('painted-leader setup: 500 likes charge 20, Brazil well ahead',
  s.charge === 20 && s.cells[0] > runnerOf(s.cells) + 10,
  `charge=${s.charge} cells=${s.cells}`);
// 20 + 5 large gifts 70 + 3 plain chats 9 = 99, burst chat crosses 100, one
// sync (GLOSS pumps cannot be used here: at 60+ the word claims instead)
r = await emitAround([...[0, 1, 2, 3, 4].map(i => ({ type: 'gift', name: 'UBig' + i, coins: 999 })),
  { type: 'comment', name: 'UChat1', text: 'vat is full one' },
  { type: 'comment', name: 'UChat2', text: 'vat is full two' },
  { type: 'comment', name: 'UChat3', text: 'vat is full three' },
  { type: 'comment', name: 'UBurst', text: 'burst it now' }]);
{
  const lead = leaderOf(r.before.cells), runner = runnerOf(r.before.cells);
  const wash = Math.min(40, Math.max(0, r.before.cells[lead] - runner));
  check('overflow vs painted leader (via 99): washes exactly min(40, lead-runner), lead kept (floored), castle chip -10, gifts queued safe',
    r.before.charge === 20 && r.after.overflows === 1 && r.after.charge === 0 &&
    r.after.giftQueue === r.before.giftQueue + 5 &&
    wash > 0 && r.after.lastWash === wash &&
    r.after.cells[lead] === r.before.cells[lead] - wash && r.after.cells[lead] >= runner &&
    r.after.castleHp[lead] === Math.max(30, r.before.castleHp[lead] - 10),
    `lead=${lead} wash=${wash} cells ${r.before.cells[lead]}->${r.after.cells[lead]} runner=${runner}`);
}

// ---- 5) SEAGULLS hazard: chant, shoo, cooldown, expiry ----
await reset();
await emit([{ type: 'comment', name: 'Ben', text: 'SEAGULLS' },
  { type: 'comment', name: 'Cleo', text: 'SEAGULLS' },
  { type: 'comment', name: 'Cleo', text: 'SEAGULLS' }]); // duplicate ignored
s = await state();
check('SEAGULLS x2 distinct (duplicate ignored): chant 2/3, no flock, chanters no join/XP/ball',
  s.chantVotes === 2 && s.hazards === 0 && s.hazardActive === false &&
  s.teamOf.Ben === undefined && !s.fanXP.Ben && s.balls === 0,
  `chant=${s.chantVotes}`);
await emit([{ type: 'comment', name: 'Dave', text: 'SEAGULLS' }]); // 3rd starts it
s = await state();
check('3rd SEAGULLS starts the flock: hazard on, SHOO open 0/3, chant reset',
  s.hazards === 1 && s.hazardActive === true && s.shoo === 0 && s.chantVotes === 0,
  `hazards=${s.hazards} shoo=${s.shoo}`);
await emit([{ type: 'comment', name: 'Eve', text: 'SEAGULLS' }]);
s = await state();
check('SEAGULLS during the flock is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'Quinn', text: 'SHOO' },
  { type: 'comment', name: 'Ben', text: 'SHOO' },
  { type: 'comment', name: 'Ben', text: 'SHOO' }]); // duplicate ignored
s = await state();
check('SHOO x2 distinct (duplicate ignored): flock still on at 2/3, no join from SHOO, Quinn 5 XP',
  s.hazardActive === true && s.shoo === 2 && s.teamOf.Quinn === undefined &&
  s.teamOf.Ben === undefined && s.fanXP.Quinn.xp === 5,
  `shoo=${s.shoo}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'SHOO' }]); // 3rd clears
s = await state();
check('3rd SHOO scares the flock off: +10 charge, hazard spent, shooers +5 XP',
  s.shooWins === 1 && s.hazardActive === false && s.shoo === null &&
  s.charge === 10 && s.fanXP.Cleo.xp === 5,
  `charge=${s.charge}`);
await emit([{ type: 'comment', name: 'Dave', text: 'SEAGULLS' },
  { type: 'comment', name: 'Eve', text: 'SEAGULLS' },
  { type: 'comment', name: 'Fay', text: 'SEAGULLS' }]); // inside 15s cooldown
s = await state();
check('SEAGULLS chant inside cooldown is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await reset();
await emit([{ type: 'comment', name: 'Ava', text: '1' },
  { type: 'comment', name: 'Ben', text: '2' },
  { type: 'comment', name: 'Ava', text: 'WIDE' },
  { type: 'comment', name: 'Ben', text: 'WIDE' },
  { type: 'comment', name: 'Cleo', text: 'WIDE' }]); // WIDE brush on
await emit(pumps(4, 'W')); // charge 24
await emit([{ type: 'comment', name: 'Xena', text: 'SEAGULLS' },
  { type: 'comment', name: 'Yuri', text: 'SEAGULLS' },
  { type: 'comment', name: 'Zoe', text: 'SEAGULLS' }]);
s = await state();
check('expiry setup: charge 24, flock incoming, WIDE brush on',
  s.charge === 24 && s.hazardActive === true && s.shoo === 0 && s.mode === 'wide',
  `charge=${s.charge} mode=${s.mode}`);
const hazardChip = await page.evaluate(() => document.getElementById('d-context').textContent);
check('hazard strip chip shows SHOO 0/3 for the screenshot', /SHOO 0\/3/.test(hazardChip), hazardChip);
await page.screenshot({ path: path.join(OUT, '115-busy.png') });
s = await pollUntil(st => st.hazardWins === 1, 48, 250); // 8s counter window
{
  const lead = leaderOf(s.cells);
  check('flock expiry: peck costs charge 24->9, leading castle chipped floored at 30, hazard spent, no shoo win',
    s.hazardWins === 1 && s.shooWins === 0 && s.hazardActive === false &&
    s.charge === 9 && s.castleHp[lead] <= 88 && s.castleHp[lead] >= 30,
    `charge=${s.charge} leadCastleHp=${s.castleHp[lead]} hazardWins=${s.hazardWins}`);
}

// ---- 6) GOLDROLLER every 5 gifts + shield vs overflow; ceremony bank ----
await reset();
r = await emitAround([...[0, 1, 2, 3, 4].map(i => ({ type: 'gift', name: 'Uma', coins: 10 })),
  { type: 'comment', name: 'Vera', text: 'GOLDROLLER' }]); // one sync: gifts still queued
s = r.after;
check('5 small gifts: charge 30, GOLDROLLER dropped and claimed, gifts queued safe, no comeback yet',
  s.charge === 30 && s.giftsSeen === 5 && s.giftQueue === 5 && s.comeback === null,
  `charge=${s.charge} giftQueue=${s.giftQueue}`);
check('GOLDROLLER by unjoined Vera: auto-joins weakest (Japan), gloss shield up, join ball + storm ball, Vera 15 XP',
  s.goldrollerClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  s.teamOf.Vera === 3 && s.balls === 2 && s.fanXP.Vera.xp === 15,
  `shield=${s.shield} vera=${s.teamOf.Vera} balls=${s.balls}`);
await emit([{ type: 'comment', name: 'Wyn', text: 'GOLDROLLER' }]); // nothing pending
s = await state();
check('GOLDROLLER with none pending is a no-op', s.goldrollerClaims === 1 &&
  s.teamOf.Wyn === undefined && !s.fanXP.Wyn,
  `claims=${s.goldrollerClaims}`);
r = await emitAround([{ type: 'gift', name: 'XBig1', coins: 999 }, { type: 'gift', name: 'XBig2', coins: 999 },
  { type: 'gift', name: 'XBig3', coins: 999 }, { type: 'comment', name: 'XChat', text: 'shield the map' },
  { type: 'share', name: 'XShare' }, { type: 'follow', name: 'XFollow' },
  { type: 'gift', name: 'XMed', coins: 199 }, { type: 'comment', name: 'XChat2', text: 'almost bursting' },
  { type: 'share', name: 'XShare2' }]); // 30+42+3+5+5+10+3+5 crosses 100 sync, no GLOSS claim window
check('overflow: goldroller shield absorbs it (shield spent, no wash, queued gifts safe)',
  r.after.overflows === 1 && r.after.shield === false && r.after.shieldedPenalties === 1 &&
  r.after.charge === 0 && r.after.lastWash === 0 &&
  r.after.cells.reduce((a, b) => a + b, 0) === r.before.cells.reduce((a, b) => a + b, 0) &&
  r.after.giftQueue === r.before.giftQueue + 4,
  `cells=${r.after.cells} giftQueue=${r.after.giftQueue}`);
await reset();
await emit([{ type: 'comment', name: 'Ben', text: '2' }]);
r = await emitAround([...[0, 1, 2, 3, 4].map(i => ({ type: 'gift', name: 'Uma', coins: 10 })),
  { type: 'comment', name: 'Ben', text: 'GOLDROLLER' }]);
s = r.after;
check('GOLDROLLER by India painter: shield up, storm ball for India, Ben stays India, 17 XP',
  s.goldrollerClaims === 1 && s.shield === true && s.balls === r.before.balls + 1 &&
  s.teamOf.Ben === 1 && s.fanXP.Ben.xp === 17,
  `balls ${r.before.balls}->${s.balls}`);
await reset();
await emit(pumps(10, 'Y')); // charge 60, claim window open
s = await pollUntil(st => st.phase === 'ceremony', 80, 250);
check('ceremony bank setup: round ran to ceremony with charge 60 unspent',
  s.phase === 'ceremony' && s.charge === 60, `phase=${s.phase} charge=${s.charge} round=${s.round}`);
r = await emitAround([{ type: 'comment', name: 'Zara', text: 'GLOSS' }]);
check('GLOSS claim during ceremony: spent, benefit banked whole (only the auto-join ball spawns now)',
  r.after.glossClaims === 1 && r.after.charge === 0 && r.after.bankedDepth === 1 &&
  r.after.balls === r.before.balls + 1 && r.after.teamOf.Zara !== undefined,
  `banked=${r.after.bankedDepth} balls ${r.before.balls}->${r.after.balls} zara=${r.after.teamOf.Zara}`);
s = await pollUntil(st => st.round >= 2 && st.phase === 'lobby' && st.bankedDepth === 0, 60, 250);
check('next lobby: banked gloss benefit lands (storm balls rolling on the fresh map)',
  s.round >= 2 && s.phase === 'lobby' && s.bankedDepth === 0 && s.balls >= 2,
  `round=${s.round} phase=${s.phase} balls=${s.balls}`);

// ---- 7) SECONDCOAT comeback: weakest country, once per round, re-arm ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: '1' },
  { type: 'like', name: 'Ava', count: 500 }]); // Brazil paints big; weakest trails 5+ points
s = await state();
check('Brazil painted big: SECONDCOAT comeback opens targeting weakest Japan, x0 so far',
  s.comeback === 0 && s.comebackTargetIdx === 3 && s.comebackUsed === false &&
  s.comebackWins === 0 && s.cells[0] - s.cells[3] >= 58,
  `cells=${s.cells} target=${s.comebackTarget}`);
await emit([{ type: 'comment', name: 'Ben', text: 'SECONDCOAT' },
  { type: 'comment', name: 'Ben', text: 'SECONDCOAT' }, // duplicate ignored
  { type: 'comment', name: 'Cleo', text: 'SECONDCOAT' }]);
s = await state();
check('SECONDCOAT x2 distinct (duplicate ignored): comeback 2/3, shouters +10 XP, join nobody',
  s.comeback === 2 && s.fanXP.Ben.xp === 10 && s.fanXP.Cleo.xp === 10 &&
  s.teamOf.Ben === undefined && s.teamOf.Cleo === undefined,
  `comeback=${s.comeback}`);
r = await emitAround([{ type: 'comment', name: 'Dave', text: 'SECONDCOAT' }]); // 3rd repaints, sync
s = r.after;
check('3rd SECONDCOAT repaints trailing Japan: patches land, 2 storm balls, castle polished capped, spent this round, Dave joins nobody',
  s.comebackWins === 1 && s.comeback === null && s.comebackUsed === true &&
  s.cells[3] >= r.before.cells[3] && s.balls === r.before.balls + 2 &&
  s.castleHp[3] === 100 && s.fanXP.Dave.xp === 10 && s.teamOf.Dave === undefined,
  `japanCells ${r.before.cells[3]}->${s.cells[3]} balls ${r.before.balls}->${s.balls}`);
await emit([{ type: 'like', name: 'Ava', count: 500 },
  { type: 'comment', name: 'Eve', text: 'SECONDCOAT' },
  { type: 'comment', name: 'Fay', text: 'SECONDCOAT' },
  { type: 'comment', name: 'Gil', text: 'SECONDCOAT' }]);
s = await state();
check('trailing again same round: SECONDCOAT stays spent (once per round)',
  s.comeback === null && s.comebackUsed === true && s.comebackWins === 1,
  `comeback=${s.comeback} used=${s.comebackUsed}`);
s = await pollUntil(st => st.round >= 2 && st.comebackUsed === false, 160, 250);
check('next round: SECONDCOAT re-armed (comebackUsed false)',
  s.round >= 2 && s.comebackUsed === false,
  `round=${s.round} phase=${s.phase} comebackUsed=${s.comebackUsed}`);
await emit([{ type: 'comment', name: 'Ava', text: '1' },
  { type: 'like', name: 'Ava', count: 500 }]);
s = await state();
check('re-armed SECONDCOAT reopens when a country trails 5+ points again',
  s.comeback !== null && s.comebackUsed === false && s.comebackTargetIdx !== 0,
  `comeback=${s.comeback} target=${s.comebackTarget} cells=${s.cells}`);

// ---- 8) XP ranks persist across reload; reset clears ----
await reset();
await emit([{ type: 'comment', name: 'Yara', text: '1' }, // +2 XP
  { type: 'share', name: 'Yara' },                          // +3 XP
  { type: 'follow', name: 'Yara' }]);                       // +5 XP = 10 -> Roller
s = await state();
check('Yara earns 10 XP and ranks up to Roller', s.fanXP.Yara.xp === 10 && s.fanXP.Yara.rank === 1 &&
  s.topFan.name === 'Yara' && s.topFan.rank === 'Roller',
  `xp=${s.fanXP.Yara.xp} rank=${s.topFan.rank}`);
await page.reload({ waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Yara 10 XP Roller on top), charge fresh',
  s.fanXP.Yara && s.fanXP.Yara.xp === 10 && s.topFan.name === 'Yara' &&
  s.topFan.rank === 'Roller' && s.charge === 0,
  `top=${JSON.stringify(s.topFan)} charge=${s.charge}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('115-territory-plus-crew'));
check('reset clears crew XP + localStorage (fresh map)', s.topFan === null && stored === null &&
  s.charge === 0 && s.teams === 0 && s.balls === 0,
  `stored=${stored}`);

// ---- 9) flood ----
await reset();
const flood = [];
for (let i = 0; i < 40; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: 'keep rolling ' + i });
for (let i = 0; i < 6; i++) flood.push({ type: 'comment', name: 'Joiner' + i, text: String(i + 1) });
flood.push({ type: 'comment', name: 'Fan0', text: 'WIDE' },
  { type: 'comment', name: 'Fan1', text: 'SWIFT' },
  { type: 'comment', name: 'Fan2', text: 'SEAGULLS' },
  { type: 'comment', name: 'Fan3', text: 'SEAGULLS' },
  { type: 'gift', name: 'Joiner0', coins: 10 },
  { type: 'gift', name: 'Joiner1', coins: 199 },
  { type: 'like', name: 'Fan0', count: 100 },
  { type: 'share', name: 'Joiner0' },
  { type: 'follow', name: 'Fan2' });
await emit(flood);
s = await pollUntil(st => st.totalLikes === 100 && st.giftQueue === 0, 40, 250);
check('flood survived, depth state sane (charge in range, 6+ painters, brush 1-1, chant 2/3, castles floored)',
  s.charge >= 0 && s.charge <= 99 && s.teams >= 6 &&
  s.wideVotes === 1 && s.swiftVotes === 1 && s.chantVotes === 2 && s.mode === null &&
  s.totalGifts === 2 && s.totalLikes === 100 &&
  s.castleHp.every(h => h >= 30) && s.cells.reduce((a, b) => a + b, 0) <= 1165,
  `charge=${s.charge} teams=${s.teams} brush=${s.wideVotes}-${s.swiftVotes} chant=${s.chantVotes} gifts=${s.totalGifts} likes=${s.totalLikes} castleHp=${s.castleHp}`);
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '115-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-115: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
