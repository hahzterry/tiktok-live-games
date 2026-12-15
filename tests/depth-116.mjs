// Depth proof for 116-territory-war: node tests/depth-116.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (BARRAGE artillery charge claim 60-99 = claimer-country
// frontier paint + shield + capital repair + queued squad, unenlisted
// claimer auto-enlists weakest like a gift; 100 SUPPLY COLLAPSE checks the
// leader, capital floored at 20, queued paid gifts/attacks safe;
// BLITZ/ENTRENCH first-to-3 doctrine vote affecting travel/paint/fort
// damage; BLOCKADE chant x3 vs CONVOY x3 + expiry bite; RESUPPLY x3
// weakest-country comeback once per round, re-armed next round; golden
// AIRDROP every 5 gifts + shield; War Room XP ranks persisted in
// localStorage), country name/flag/number enlist + switch + battle cry +
// invalid number, gift auto-enlist, likes/follow/share/join unchanged
// (depth words exact-match intercepted BEFORE country parsing and none
// matches a country alias, so a depth word never enlists/switches/fires a
// battle cry; only a successful BARRAGE/AIRDROP claim auto-enlists an
// unenlisted claimer, like a gift), 0 pageerrors, screenshots
// tests/screenshots/depth/116-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/116-territory-war/?sim=1`;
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
const pumps = (n, pfx) => Array.from({ length: n }, (_, i) => ({ type: 'comment', name: pfx + i, text: 'BARRAGE' }));
// charge to exactly 99 without a BARRAGE claim (it would claim at >=60):
// 9 pumps 54 + 3 large gifts 42 + plain chat 3
const to99 = pfx => [...pumps(9, pfx),
  { type: 'gift', name: pfx + 'Big1', coins: 999 }, { type: 'gift', name: pfx + 'Big2', coins: 999 },
  { type: 'gift', name: pfx + 'Big3', coins: 999 },
  { type: 'comment', name: pfx + 'Chat', text: 'almost there ' + pfx }];
const waitWar = () => pollUntil(st => st.phase === 'war', 40, 250);
// one full BARRAGE cycle in sync: 10 pumps to 60, claimer claims
const claimCycle = (pfx, claimer) => [...pumps(10, pfx), { type: 'comment', name: claimer, text: 'BARRAGE' }];
const COUNTRIES = ['Brazil', 'USA', 'India', 'Germany', 'Japan', 'Georgia'];

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: lobby, charge 0, no votes/mode/blockade/comeback/airdrop/shield/XP, periodic blockade armed',
  s.phase === 'lobby' && s.charge === 0 && s.barrageClaims === 0 &&
  s.blitzVotes === 0 && s.entrenchVotes === 0 && s.mode === null && s.goldenPending === 0 &&
  s.comeback === null && s.shield === false && s.chantVotes === 0 && s.topFan === null &&
  s.hazards === 0 && s.hazardInMs > 0 && s.hazardInMs <= 50000 &&
  s.depthDelta.travelMult === 1 && s.depthDelta.paintMult === 1 && s.depthDelta.fortDmgMult === 1 &&
  s.teams === 0,
  `charge=${s.charge} mode=${s.mode} hazardInMs=${s.hazardInMs}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#tw-header'),
    scene: r('#tw-scene'), cta: document.getElementById('tw-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE 48px row, below header, above scene, scene 1470px (unchanged)',
  rects.strip.height === 48 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1469 && rects.scene.height <= 1471,
  JSON.stringify(rects));
check('CTA teaches BARRAGE/BLITZ/ENTRENCH', /BARRAGE/.test(rects.cta) && /BLITZ/.test(rects.cta) && /ENTRENCH/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '116-idle.png') });

// ---- 2) inactive depth words enlist nobody; core enlist/gift/likes unchanged ----
await reset();
let r = await emitAround([
  { type: 'comment', name: 'Cleo', text: 'CONVOY' },
  { type: 'comment', name: 'Dan', text: 'RESUPPLY' },
  { type: 'comment', name: 'Eve', text: 'AIRDROP' },
]);
s = r.after;
check('CONVOY/RESUPPLY/AIRDROP with nothing active: no enlist, no charge/XP/shield/queue',
  s.teams === 0 && s.charge === 0 && s.convoyWins === 0 && s.comebackWins === 0 &&
  s.airdropClaims === 0 && s.attackQueue === 0 && s.giftQueue === 0 &&
  !s.fanXP.Cleo && !s.fanXP.Dan && !s.fanXP.Eve,
  `teams=${s.teams} charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Hank', text: 'barrage please' }]); // not exact-match
s = r.after;
check('"barrage please" is not a command: plain chat charge +3, 1 XP, no enlist',
  s.charge === 3 && s.barrageClaims === 0 && s.teamsByViewer.Hank === undefined && s.fanXP.Hank.xp === 1,
  `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Ivy', text: 'barrage Brazil' }]); // country name = core enlist
s = r.after;
check('"barrage Brazil" is core enlist (name): joins Brazil, no pump/claim, +2 XP',
  s.teamsByViewer.Ivy === 0 && s.charge === 3 && s.barrageClaims === 0 && s.fanXP.Ivy.xp === 2,
  `team=${s.teamsByViewer.Ivy} charge=${s.charge}`);
await reset();
r = await emitAround([
  { type: 'comment', name: 'Ava', text: 'Brazil' },     // name
  { type: 'comment', name: 'Ben', text: '🇺🇸' },          // flag
  { type: 'comment', name: 'Cleo', text: '3' },          // number -> India
  { type: 'comment', name: 'Dan', text: 'Georgia' },     // ambiguous -> 🇬🇪
  { type: 'comment', name: 'Eve', text: 'america' },     // alias -> USA
  { type: 'comment', name: 'Fay', text: '9' },           // invalid number
  { type: 'comment', name: 'Ava', text: 'Japan' },       // switch sides
  { type: 'comment', name: 'Ava', text: 'for the emperor' }, // battle cry
]);
s = r.after;
check('enlist unchanged: name/flag/number/alias/ambiguous, invalid ignored, switch, battle cry +3 charge',
  s.teamsByViewer.Ava === 4 && s.teamsByViewer.Ben === 1 && s.teamsByViewer.Cleo === 2 &&
  s.teamsByViewer.Dan === 5 && s.teamsByViewer.Eve === 1 && s.teamsByViewer.Fay === undefined &&
  JSON.stringify(s.joiners) === '[0,2,1,0,1,1]' && s.charge === 3 &&
  s.fanXP.Ava.xp === 5 && s.fanXP.Ben.xp === 2 && !s.fanXP.Fay,
  `teams=${JSON.stringify(s.teamsByViewer)} joiners=${s.joiners} charge=${s.charge}`);
await emit([{ type: 'gift', name: 'Ben', coins: 10 },     // small squad, charge +6
  { type: 'gift', name: 'Zoe', coins: 2500 }]);           // orbital, unenlisted auto-enlist weakest
s = await pollUntil(st => st.giftQueue === 0, 24, 250);
check('gifts unchanged: squad + orbital queued/launched, unenlisted Zoe auto-enlists weakest Germany, charge 23',
  s.teamsByViewer.Zoe === 3 && s.totalGifts === 2 && s.charge === 23 &&
  s.fanXP.Ben.xp === 7 && s.fanXP.Zoe.xp === 20,
  `zoe=${s.teamsByViewer.Zoe} charge=${s.charge} gifts=${s.totalGifts}`);
await reset();
r = await emitAround([
  { type: 'follow', name: 'Eve' },                       // auto-enlist weakest Germany, flag paint, +5
  { type: 'share', name: 'Fay' },                        // auto-enlist weakest Japan, bonus squad, +5
  { type: 'join', name: 'Gil' },                         // prompt only
  { type: 'comment', name: 'Hal', text: 'keep marching everyone' }, // plain chat +3
]);
s = r.after;
check('follow/share/join unchanged: Eve Germany, Fay Japan + squad queued, Gil unenlisted, charge 13',
  s.teamsByViewer.Eve === 3 && s.teamsByViewer.Fay === 4 && s.teamsByViewer.Gil === undefined &&
  s.teamsByViewer.Hal === undefined && s.attackQueue === 1 && s.charge === 13 &&
  s.fanXP.Eve.xp === 5 && s.fanXP.Fay.xp === 3 && s.fanXP.Hal.xp === 1,
  `teams=${JSON.stringify(s.teamsByViewer)} charge=${s.charge}`);
await emit([{ type: 'like', name: 'Ava', count: 100 }]); // unenlisted: likes bank, charge +10 after batch
s = await pollUntil(st => st.charge === 23, 24, 250);
check('100 likes unenlisted: no shield yet, charge +10 (likes raise charge)',
  s.totalLikes === 100 && s.charge === 23 && s.shieldsActive === 0,
  `likes=${s.totalLikes} charge=${s.charge} shields=${s.shieldsActive}`);

// ---- 3) BLITZ/ENTRENCH doctrine vote: switchable, first to 3, deltas real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'BLITZ' },
  { type: 'comment', name: 'Ben', text: 'entrench' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'BLITZ' }]);
s = await state();
check('BLITZ leading 2-1 but under 3: no doctrine, voters +2 XP, no enlist/charge',
  s.mode === null && s.blitzVotes === 2 && s.entrenchVotes === 1 && s.fanXP.Ava.xp === 2 &&
  s.charge === 0 && s.teams === 0 && s.depthDelta.travelMult === 1,
  `mode=${s.mode} votes=${s.blitzVotes}-${s.entrenchVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'ENTRENCH' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'ENTRENCH' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no doctrine, no double XP, no enlist',
  s.mode === null && s.blitzVotes === 1 && s.entrenchVotes === 2 && s.fanXP.Cleo.xp === 2 && s.teams === 0,
  `votes=${s.blitzVotes}-${s.entrenchVotes}`);
await emit([{ type: 'comment', name: 'Dave', text: 'ENTRENCH' }, // ENTRENCH reaches 3
  { type: 'comment', name: 'Eve', text: 'ENTRENCH' }]); // opens the next ballot
s = await state();
check('first to 3: ENTRENCH doctrine ~45s, ballot resets (Eve opens next), travel x1.3/paint x1.2/dmg x1.3',
  s.mode === 'entrench' && s.modeRemainingMs > 40000 && s.blitzVotes === 0 && s.entrenchVotes === 1 &&
  s.depthDelta.travelMult === 1.3 && s.depthDelta.paintMult === 1.2 && s.depthDelta.fortDmgMult === 1.3 &&
  s.teams === 0,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)} remain=${s.modeRemainingMs}`);
await emit([{ type: 'comment', name: 'Gil', text: 'BLITZ' },
  { type: 'comment', name: 'Hal', text: 'BLITZ' },
  { type: 'comment', name: 'Ivy', text: 'BLITZ' }]); // fresh vote replaces ENTRENCH
s = await state();
check('fresh vote first to 3: BLITZ doctrine replaces ENTRENCH, travel x0.7/paint x0.85/dmg x1',
  s.mode === 'blitz' && s.modeRemainingMs > 40000 &&
  s.depthDelta.travelMult === 0.7 && s.depthDelta.paintMult === 0.85 && s.depthDelta.fortDmgMult === 1,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)}`);

// ---- 4) artillery-charge boundaries 59 / 60 / 99 / 100, claim country-aware ----
await reset();
await emit([...pumps(9, 'P'), { type: 'comment', name: 'Chat1', text: 'keep the wheels turning' }]); // 54+3=57
await emit([{ type: 'like', name: 'Liam', count: 20 }]); // +2 charge after batch
s = await pollUntil(st => st.charge === 59, 24, 250);
check('boundary setup: charge exactly 59 (9 pumps + chat + 20 likes), no claim yet',
  s.charge === 59 && s.barrageClaims === 0, `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'New1', text: 'BARRAGE' }]);
check('BARRAGE at 59 does not claim: pumps +6 to 65, no enlist/queue',
  r.after.charge === 65 && r.after.barrageClaims === 0 &&
  r.after.teamsByViewer.New1 === undefined && r.after.attackQueue === 0,
  `charge=${r.after.charge}`);
await reset();
await emit([{ type: 'comment', name: 'Kira', text: 'Brazil' }]); // +2 XP
r = await emitAround([...pumps(10, 'Q'), { type: 'comment', name: 'Kira', text: 'BARRAGE' }]);
s = r.after;
check('BARRAGE claim at exactly 60 by Brazil Kira: spent, Brazil painted + shielded, squad queued, pumpers enlist nobody/no XP, Kira 12 XP',
  s.barrageClaims === 1 && s.charge === 0 && s.teamsByViewer.Kira === 0 &&
  s.territoryPct[0] > r.before.territoryPct[0] && s.shieldCountries.includes('Brazil') &&
  s.attackQueue === r.before.attackQueue + 1 &&
  s.teamsByViewer.Q0 === undefined && !s.fanXP.Q0 && s.fanXP.Kira.xp === 12,
  `brazil ${r.before.territoryPct[0]}->${s.territoryPct[0]} shields=${s.shieldCountries} queue=${s.attackQueue}`);
await reset();
r = await emitAround([...to99('S'), { type: 'comment', name: 'Wyn', text: 'BARRAGE' }]); // 99 then claim, one sync
s = r.after;
check('charge at 99 (claim-window edge) claimed before collapse, 3 large gifts still queued (paid, safe)',
  s.overflows === 0 && s.totalGifts === 3 && s.giftQueue === 3,
  `charge=${s.charge} giftQueue=${s.giftQueue}`);
check('BARRAGE claim at 99 by unenlisted Wyn: auto-enlists weakest Germany, painted + shielded, squad queued, 10 XP, gifts safe',
  s.barrageClaims === 1 && s.charge === 0 && s.teamsByViewer.Wyn === 3 &&
  s.territoryPct[3] > r.before.territoryPct[3] && s.shieldCountries.includes('Germany') &&
  s.attackQueue === 1 && s.giftQueue === 3 && s.fanXP.Wyn.xp === 10,
  `wyn=${s.teamsByViewer.Wyn} germany ${r.before.territoryPct[3]}->${s.territoryPct[3]}`);
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'Brazil' },
  { type: 'comment', name: 'Ben', text: 'USA' }]);
r = await emitAround([...to99('T'), { type: 'comment', name: 'TBurst', text: 'burst the guns' }]); // 99, plain chat +3 crosses 100, one sync
s = r.after;
check('charge hitting 100 unspent: SUPPLY COLLAPSE leader USA capital 100->88, no territory lost/flip, queued gifts safe',
  s.overflows === 1 && s.charge === 0 && s.fortHp[1] === 88 &&
  JSON.stringify(s.fortOwners) === JSON.stringify(COUNTRIES) &&
  JSON.stringify(s.territoryPct) === JSON.stringify(r.before.territoryPct) &&
  s.giftQueue === 3 && s.barrageClaims === 0 && s.phase !== 'ceremony',
  `fortHp=${s.fortHp} pct=${s.territoryPct}`);
await reset();
const drain7 = Array.from({ length: 7 }, (_, i) => i)
  .flatMap(i => [...to99('U' + i + '_'), { type: 'comment', name: 'UBurst' + i, text: 'burst it ' + i }]);
r = await emitAround(drain7); // 7 collapses sync: leader capital 100 -> floored 20
s = r.after;
check('supply-collapse floor: 7 collapses leader USA capital floored at 20 (not 16), never flips, 21 gifts queued safe',
  s.overflows === 7 && s.fortHp[1] === 20 && s.fortOwners[1] === 'USA' &&
  s.giftQueue === 21 && s.teams === 0,
  `fortHp=${s.fortHp} overflows=${s.overflows} giftQueue=${s.giftQueue}`);

// ---- 5) BLOCKADE hazard: chant, convoy, cooldown, expiry ----
await reset();
await emit([{ type: 'comment', name: 'Ben', text: 'BLOCKADE' },
  { type: 'comment', name: 'Cleo', text: 'BLOCKADE' },
  { type: 'comment', name: 'Cleo', text: 'BLOCKADE' }]); // duplicate ignored
s = await state();
check('BLOCKADE x2 distinct (duplicate ignored): chant 2/3, no hazard, chanters no enlist/XP',
  s.chantVotes === 2 && s.hazards === 0 && s.hazardActive === false &&
  s.teams === 0 && !s.fanXP.Ben,
  `chant=${s.chantVotes}`);
await emit([{ type: 'comment', name: 'Dave', text: 'BLOCKADE' }]); // 3rd starts it
s = await state();
check('3rd BLOCKADE starts the hazard: blockade on, CONVOY open 0/3, chant reset',
  s.hazards === 1 && s.hazardActive === true && s.convoy === 0 && s.chantVotes === 0,
  `hazards=${s.hazards} convoy=${s.convoy}`);
await emit([{ type: 'comment', name: 'Eve', text: 'BLOCKADE' }]);
s = await state();
check('BLOCKADE during the hazard is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'Quinn', text: 'CONVOY' },
  { type: 'comment', name: 'Ben', text: 'CONVOY' },
  { type: 'comment', name: 'Ben', text: 'CONVOY' }]); // duplicate ignored
s = await state();
check('CONVOY x2 distinct (duplicate ignored): blockade still on at 2/3, no enlist from CONVOY, Quinn 5 XP',
  s.hazardActive === true && s.convoy === 2 && s.teams === 0 && s.fanXP.Quinn.xp === 5,
  `convoy=${s.convoy}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'CONVOY' }]); // 3rd clears
s = await state();
check('3rd CONVOY breaks the blockade: +10 charge, weakest Germany shielded, hazard spent, drivers +5 XP',
  s.convoyWins === 1 && s.hazardActive === false && s.convoy === null &&
  s.charge === 10 && s.shieldCountries.includes('Germany') && s.fanXP.Cleo.xp === 5,
  `charge=${s.charge} shields=${s.shieldCountries}`);
await emit([{ type: 'comment', name: 'Dave', text: 'BLOCKADE' },
  { type: 'comment', name: 'Eve', text: 'BLOCKADE' },
  { type: 'comment', name: 'Fay', text: 'BLOCKADE' }]); // inside 15s cooldown
s = await state();
check('BLOCKADE chant inside cooldown is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'Brazil' },
  { type: 'comment', name: 'Ben', text: 'Japan' }]);
await emit(pumps(4, 'W')); // charge 24
await emit([{ type: 'comment', name: 'Xena', text: 'BLOCKADE' },
  { type: 'comment', name: 'Yuri', text: 'BLOCKADE' },
  { type: 'comment', name: 'Zoe', text: 'BLOCKADE' }]);
s = await state();
check('expiry setup: charge 24, blockade incoming',
  s.charge === 24 && s.hazardActive === true && s.convoy === 0,
  `charge=${s.charge} phase=${s.phase}`);
const hazardChip = await page.evaluate(() => document.getElementById('d-context').textContent);
check('hazard strip chip shows CONVOY 0/3 for the screenshot', /CONVOY 0\/3/.test(hazardChip), hazardChip);
await page.screenshot({ path: path.join(OUT, '116-busy.png') });
s = await pollHuman(st => st.hazardWins === 1, 12); // 8s counter window, join pings keep bots out
check('blockade expiry: bite costs charge 24->9, leader USA capital 100->92, hazard spent, no convoy win',
  s.hazardWins === 1 && s.convoyWins === 0 && s.hazardActive === false &&
  s.charge === 9 && s.fortHp[1] === 92,
  `charge=${s.charge} fortHp=${s.fortHp} hazardWins=${s.hazardWins}`);

// ---- 6) golden AIRDROP every 5 gifts + shield vs supply collapse ----
await reset();
r = await emitAround([...[0, 1, 2, 3, 4].map(i => ({ type: 'gift', name: 'Uma', coins: 10 })),
  { type: 'comment', name: 'Vera', text: 'AIRDROP' }]); // one sync: gifts still queued
s = r.after;
check('5 small gifts: charge 30, AIRDROP dropped and claimed, gifts queued safe, no comeback yet',
  s.charge === 30 && s.giftsSeen === 5 && s.giftQueue === 5 && s.comeback === null,
  `charge=${s.charge} giftQueue=${s.giftQueue}`);
check('AIRDROP by unenlisted Vera: auto-enlists weakest Germany, painted + shielded, squad queued, airdrop shield up, Vera 15 XP',
  s.airdropClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  s.teamsByViewer.Vera === 3 && s.territoryPct[3] > r.before.territoryPct[3] &&
  s.shieldCountries.includes('Germany') && s.attackQueue === 1 && s.fanXP.Vera.xp === 15,
  `shield=${s.shield} vera=${s.teamsByViewer.Vera} queue=${s.attackQueue}`);
await emit([{ type: 'comment', name: 'Wyn', text: 'AIRDROP' }]); // nothing pending
s = await state();
check('AIRDROP with none pending is a no-op', s.airdropClaims === 1 &&
  s.teamsByViewer.Wyn === undefined && !s.fanXP.Wyn,
  `claims=${s.airdropClaims}`);
r = await emitAround([{ type: 'gift', name: 'XBig1', coins: 999 }, { type: 'gift', name: 'XBig2', coins: 999 },
  { type: 'gift', name: 'XBig3', coins: 999 }, { type: 'comment', name: 'XChat', text: 'shield the guns' },
  { type: 'share', name: 'XShare' }, { type: 'follow', name: 'XFollow' },
  { type: 'gift', name: 'XMed', coins: 199 }, { type: 'comment', name: 'XChat2', text: 'almost bursting' },
  { type: 'share', name: 'XShare2' }]); // 30+42+3+5+5+10+3+5 crosses 100 sync, no BARRAGE claim window
check('supply collapse: airdrop shield absorbs it (shield spent, capitals untouched, queued gifts safe)',
  r.after.overflows === 1 && r.after.shield === false && r.after.shieldedPenalties === 1 &&
  r.after.charge === 0 && r.after.fortHp.every(h => h === 100) &&
  r.after.giftQueue === r.before.giftQueue + 4,
  `fortHp=${r.after.fortHp} giftQueue=${r.after.giftQueue}`);
await reset();
await emit([{ type: 'comment', name: 'Ben', text: 'Japan' }]);
r = await emitAround([...[0, 1, 2, 3, 4].map(i => ({ type: 'gift', name: 'Uma', coins: 10 })),
  { type: 'comment', name: 'Ben', text: 'AIRDROP' }]);
s = r.after;
check('AIRDROP by enlisted Ben: shield up, Japan painted + shielded, squad queued, Ben stays Japan, 17 XP',
  s.airdropClaims === 1 && s.shield === true && s.teamsByViewer.Ben === 4 &&
  s.shieldCountries.includes('Japan') && s.attackQueue === 1 && s.fanXP.Ben.xp === 17,
  `shield=${s.shield} ben=${s.teamsByViewer.Ben}`);

// ---- 7) RESUPPLY comeback: weakest country, once per round, re-arm ----
await reset();
// distinct Brazil claimers (engine dedupes same viewer+text 1200ms)
await emit(['Ava', 'Ava2', 'Ava3'].map(name => ({ type: 'comment', name, text: 'Brazil' })));
s = await waitWar();
const round1 = s.round;
r = await emitAround([0, 1, 2].flatMap(i => claimCycle('Y' + i + '_', 'Ava' + (i ? i + 1 : '')))); // 3 Brazil barrages sync, gap opens
s = r.after;
const weakestName = COUNTRIES[s.territoryPct.indexOf(Math.min(...s.territoryPct))];
check('Brazil barrages open the gap: RESUPPLY comeback opens targeting the weakest country, x0',
  s.barrageClaims === 3 && s.comeback === 0 && s.comebackTarget === weakestName &&
  s.comebackUsed === false && s.comebackWins === 0 && s.phase === 'war',
  `pct=${s.territoryPct} comeback=${s.comeback} target=${s.comebackTarget}`);
const targetIdx = COUNTRIES.indexOf(s.comebackTarget);
r = await emitAround([
  { type: 'comment', name: 'Ben', text: 'RESUPPLY' },
  { type: 'comment', name: 'Ben', text: 'RESUPPLY' }, // duplicate ignored
  { type: 'comment', name: 'Cleo', text: 'RESUPPLY' }]);
s = r.after;
check('RESUPPLY x2 distinct (duplicate ignored): comeback 2/3, voters +10 XP, enlist nobody',
  s.comeback === 2 && s.fanXP.Ben.xp === 10 && s.fanXP.Cleo.xp === 10 &&
  s.teamsByViewer.Ben === undefined && s.teamsByViewer.Cleo === undefined,
  `comeback=${s.comeback}`);
r = await emitAround([{ type: 'comment', name: 'Dave', text: 'RESUPPLY' }]); // 3rd rallies, sync
s = r.after;
check('3rd RESUPPLY lifts the weakest: painted + shielded, tank queued, spent this round, Dave enlists nobody',
  s.comebackWins === 1 && s.comeback === null && s.comebackUsed === true &&
  s.territoryPct[targetIdx] > r.before.territoryPct[targetIdx] &&
  s.shieldCountries.includes(COUNTRIES[targetIdx]) &&
  s.attackQueue === r.before.attackQueue + 1 &&
  s.fanXP.Dave.xp === 10 && s.teamsByViewer.Dave === undefined,
  `target ${COUNTRIES[targetIdx]} ${r.before.territoryPct[targetIdx]}->${s.territoryPct[targetIdx]} queue=${s.attackQueue}`);
r = await emitAround([{ type: 'comment', name: 'Ava4', text: 'Brazil' },
  ...claimCycle('Z_', 'Ava4')]); // trailing again, same round
check('trailing again same round: RESUPPLY stays spent (once per round)',
  r.after.comeback === null && r.after.comebackUsed === true && r.after.barrageClaims === 4,
  `comeback=${r.after.comeback} used=${r.after.comebackUsed}`);
s = await pollHuman(st => st.round > round1 && st.phase === 'war' && st.comebackUsed === false, 40);
check('next round: RESUPPLY re-armed (comebackUsed false)',
  s.round > round1 && s.phase === 'war' && s.comebackUsed === false,
  `round=${s.round} phase=${s.phase} comebackUsed=${s.comebackUsed}`);
r = await emitAround([...['Ava', 'Ava2', 'Ava3'].map(name => ({ type: 'comment', name, text: 'Brazil' })),
  ...[0, 1, 2].flatMap(i => claimCycle('AA' + i + '_', 'Ava' + (i ? i + 1 : '')))]);
s = r.after;
check('re-armed RESUPPLY reopens when the weakest trails again',
  s.comeback === 0 && s.comebackTarget ===
    COUNTRIES[s.territoryPct.indexOf(Math.min(...s.territoryPct))],
  `pct=${s.territoryPct} comeback=${s.comeback} target=${s.comebackTarget}`);

// ---- 8) XP ranks persist across reload; reset clears ----
await reset();
await emit([{ type: 'comment', name: 'Yara', text: 'Brazil' }, // +2 XP
  { type: 'share', name: 'Yara' },                              // +3 XP
  { type: 'follow', name: 'Yara' }]);                           // +5 XP = 10 -> Corporal
s = await state();
check('Yara earns 10 XP and ranks up to Corporal', s.fanXP.Yara.xp === 10 && s.fanXP.Yara.rank === 1 &&
  s.topFan.name === 'Yara' && s.topFan.rank === 'Corporal' && s.charge === 10,
  `xp=${s.fanXP.Yara.xp} rank=${s.topFan.rank} charge=${s.charge}`);
await page.reload({ waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Yara 10 XP Corporal on top), charge fresh',
  s.fanXP.Yara && s.fanXP.Yara.xp === 10 && s.topFan.name === 'Yara' &&
  s.topFan.rank === 'Corporal' && s.charge === 0,
  `top=${JSON.stringify(s.topFan)} charge=${s.charge}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('116-territory-war-crew'));
check('reset clears crew XP + localStorage (fresh war)', s.topFan === null && stored === null &&
  s.charge === 0 && s.teams === 0,
  `stored=${stored}`);

// ---- 9) flood ----
await reset();
const flood = [];
for (let i = 0; i < 40; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: 'keep marching ' + i });
for (let i = 0; i < 5; i++) flood.push({ type: 'comment', name: 'Guard' + i, text: 'Brazil' });
for (let i = 0; i < 5; i++) flood.push({ type: 'comment', name: 'Pilot' + i, text: 'Japan' });
flood.push({ type: 'comment', name: 'Fan0', text: 'BLITZ' },
  { type: 'comment', name: 'Fan1', text: 'ENTRENCH' },
  { type: 'comment', name: 'Fan2', text: 'BLOCKADE' },
  { type: 'comment', name: 'Fan3', text: 'BLOCKADE' },
  { type: 'gift', name: 'Guard0', coins: 10 },
  { type: 'gift', name: 'Pilot0', coins: 199 },
  { type: 'like', name: 'Fan0', count: 100 },
  { type: 'share', name: 'Guard1' },
  { type: 'follow', name: 'Fan2' });
await emit(flood);
s = await pollUntil(st => st.totalLikes === 100 && st.giftQueue === 0, 40, 250);
check('flood survived, depth state sane (charge 54 after one collapse, vote 1-1, chant 2/3, Brazil/Japan enlisted)',
  s.charge === 54 && s.overflows === 1 && s.joiners[0] >= 5 && s.joiners[4] >= 5 &&
  s.blitzVotes === 1 && s.entrenchVotes === 1 && s.chantVotes === 2 && s.mode === null &&
  s.totalGifts === 2 && s.totalLikes === 100 && s.fortHp.every(h => h >= 20),
  `charge=${s.charge} joiners=${s.joiners} vote=${s.blitzVotes}-${s.entrenchVotes} chant=${s.chantVotes} gifts=${s.totalGifts} likes=${s.totalLikes}`);
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '116-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-116: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
