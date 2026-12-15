// Depth proof for 112-midnight-delivery: node tests/depth-112.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (LANTERN moon-charge claim 60-99 = claimer-side benefit,
// sideless claimer auto-backs like a gift; 100 MOONBURST penalty floored,
// queued paid gifts/ghosts + banked protect effects safe; DASH/SNEAK
// first-to-3 tactic vote affecting rider speed/ghost tracking; BLACKOUT
// chant x3 vs TORCH x3 + expiry bite; MOONRISE x3 trailing-side comeback
// once per round, re-armed next round; MOONKEY every 5 gifts +shield;
// Night Crew XP ranks persisted in localStorage), HAUNT/PROTECT keyword
// join/switch/ghost/speed, gift side modes + sideless auto-back, likes/
// follow/share/join unchanged (depth words exact-match intercepted BEFORE
// HAUNT/PROTECT substring matching and none contains HAUNT/PROTECT, so a
// depth word never joins/switches a side, spawns a ghost or adds speed;
// only a successful LANTERN/MOONKEY claim auto-backs a sideless claimer,
// like a gift), 0 pageerrors, screenshots tests/screenshots/depth/112-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/112-midnight-delivery/?sim=1`;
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
const pumps = (n, pfx) => Array.from({ length: n }, (_, i) => ({ type: 'comment', name: pfx + i, text: 'LANTERN' }));
// charge to exactly 99 without a LANTERN claim (it would claim at >=60):
// 9 pumps 54 + 3 large gifts 42 + plain chat 3
const to99 = pfx => [...pumps(9, pfx),
  { type: 'gift', name: pfx + 'Big1', coins: 999 }, { type: 'gift', name: pfx + 'Big2', coins: 999 },
  { type: 'gift', name: pfx + 'Big3', coins: 999 },
  { type: 'comment', name: pfx + 'Chat', text: 'almost there ' + pfx }];
const waitChase = () => pollUntil(st => st.phase === 'chase', 40, 250);
// one full LANTERN cycle in sync: 10 pumps to 60, claimer claims
const claimCycle = (pfx, claimer) => [...pumps(10, pfx), { type: 'comment', name: claimer, text: 'LANTERN' }];

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: sidepick, charge 0, no votes/mode/blackout/comeback/moonkey/shield/XP, periodic blackout armed',
  s.phase === 'sidepick' && s.charge === 0 && s.lanternClaims === 0 &&
  s.dashVotes === 0 && s.sneakVotes === 0 && s.mode === null && s.goldenPending === 0 &&
  s.comeback === null && s.shield === false && s.chantVotes === 0 && s.topFan === null &&
  s.hazards === 0 && s.hazardInMs > 0 && s.hazardInMs <= 50000 &&
  s.depthDelta.speedMult === 1 && s.depthDelta.ghostTrackMult === 1 &&
  s.haunters === 0 && s.protectors === 0 && s.health === 100,
  `charge=${s.charge} mode=${s.mode} hazardInMs=${s.hazardInMs}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#md-header'),
    scene: r('#md-scene'), cta: document.getElementById('md-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE 48px row, below header, above scene, scene 1303px (unchanged)',
  rects.strip.height === 48 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1302 && rects.scene.height <= 1304,
  JSON.stringify(rects));
check('CTA teaches LANTERN/DASH/MOONKEY', /LANTERN/.test(rects.cta) && /DASH/.test(rects.cta) && /MOONKEY/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '112-idle.png') });

// ---- 2) inactive depth words join no side / spawn no ghost / add no speed; core unchanged ----
await reset();
let r = await emitAround([
  { type: 'comment', name: 'Cleo', text: 'TORCH' },
  { type: 'comment', name: 'Dan', text: 'MOONRISE' },
  { type: 'comment', name: 'Eve', text: 'MOONKEY' },
]);
s = r.after;
check('TORCH/MOONRISE/MOONKEY with nothing active: no side join, no ghost, no charge/XP/shield',
  !s.sides.Cleo && !s.sides.Dan && !s.sides.Eve && s.ghosts === 0 && s.ghostQueue === 0 &&
  s.charge === 0 && s.torchWins === 0 && s.comebackWins === 0 && s.moonkeyClaims === 0 &&
  s.pendingEffects === 0 && s.bankedDepth === 0 &&
  !s.fanXP.Cleo && !s.fanXP.Dan && !s.fanXP.Eve,
  `sides=${JSON.stringify(s.sides)} charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Hank', text: 'lantern please' }]); // not exact-match
s = r.after;
check('"lantern please" is not a command: plain chat charge +3, 1 XP, no side join',
  s.charge === 3 && s.lanternClaims === 0 && !s.sides.Hank && s.fanXP.Hank.xp === 1,
  `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Ivy', text: 'lantern HAUNT' }]); // substring = core keyword
s = r.after;
check('"lantern HAUNT" is core HAUNT (substring): joins haunt, ghost queued, no pump/claim',
  s.sides.Ivy === 'haunt' && s.ghostQueue === 1 && s.charge === 3 && s.lanternClaims === 0,
  `side=${s.sides.Ivy} ghostQueue=${s.ghostQueue} charge=${s.charge}`);
await reset();
r = await emitAround([
  { type: 'comment', name: 'Ava', text: 'PROTECT' },   // join + banked speed/repair
  { type: 'comment', name: 'Ben', text: 'HAUNT' },     // join + ghost queued (sidepick)
  { type: 'comment', name: 'Ben', text: 'PROTECT' },   // switch sides (effect on cooldown)
]);
s = r.after;
check('HAUNT/PROTECT unchanged: join, ghost queued, protect effect banked, switch sides, +2 XP per join/switch',
  s.sides.Ava === 'protect' && s.sides.Ben === 'protect' && s.ghostQueue === 1 &&
  s.pendingEffects === 1 && s.haunters === 0 && s.protectors === 2 &&
  s.fanXP.Ava.xp === 2 && s.fanXP.Ben.xp === 4 && s.charge === 0,
  `sides=${JSON.stringify(s.sides)} ghostQueue=${s.ghostQueue} pending=${s.pendingEffects}`);
await emit([{ type: 'gift', name: 'Ben', coins: 199 },   // protect medium: barrier banked, charge +10
  { type: 'gift', name: 'Zoe', coins: 10 }]);            // sideless: auto-back PROTECT, charge +6
s = await pollUntil(st => st.giftQueue === 0, 24, 250);
check('gifts unchanged: protect medium barrier (banked or landed), sideless Zoe auto-backs PROTECT, charge 16',
  s.sides.Zoe === 'protect' && (s.pendingEffects === 3 || s.shieldCharges >= 2) && s.charge === 16 &&
  s.fanXP.Ben.xp === 12 && s.fanXP.Zoe.xp === 5,
  `zoe=${s.sides.Zoe} pending=${s.pendingEffects} charge=${s.charge}`);
await reset();
await emit([{ type: 'comment', name: 'Ben', text: 'HAUNT' },
  { type: 'gift', name: 'Ben', coins: 10 }]);            // haunt small: big ghost queued, charge +6
s = await pollUntil(st => st.giftQueue === 0 && st.ghostQueue === 2, 24, 250);
check('haunt small gift unchanged: big ghost queued behind keyword ghost, charge 6',
  s.sides.Ben === 'haunt' && s.ghostQueue === 2 && s.charge === 6,
  `ghostQueue=${s.ghostQueue} charge=${s.charge}`);
await reset();
r = await emitAround([
  { type: 'follow', name: 'Eve' },                       // joins smaller side (haunt tie), charge +5
  { type: 'share', name: 'Fay' },                        // sideless auto-back PROTECT burst banked, +5
  { type: 'join', name: 'Gil' },                         // prompt only
  { type: 'comment', name: 'Hal', text: 'keep riding everyone' }, // plain chat +3
]);
s = r.after;
check('follow/share/join unchanged: Eve haunt (smaller), Fay auto-back protect + banked burst, Gil sideless, charge 13',
  s.sides.Eve === 'haunt' && s.sides.Fay === 'protect' && !s.sides.Gil && !s.sides.Hal &&
  s.pendingEffects === 1 && s.charge === 13 &&
  s.fanXP.Eve.xp === 5 && s.fanXP.Fay.xp === 3 && s.fanXP.Hal.xp === 1,
  `sides=${JSON.stringify(s.sides)} charge=${s.charge}`);
await emit([{ type: 'like', name: 'Ava', count: 100 }]); // streetlight banked, charge +10 after batch
s = await pollUntil(st => st.charge === 23, 24, 250);
check('100 likes: streetlight effect banked, charge +10 (likes raise charge)',
  s.totalLikes === 100 && s.charge === 23 && s.pendingEffects === 2 && s.likeProgress === 0,
  `likes=${s.totalLikes} charge=${s.charge} pending=${s.pendingEffects}`);

// ---- 3) DASH/SNEAK tactic vote: switchable, first to 3, deltas real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'DASH' },
  { type: 'comment', name: 'Ben', text: 'sneak' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'DASH' }]);
s = await state();
check('DASH leading 2-1 but under 3: no tactic, voters +2 XP, no side join/ghost/charge/speed',
  s.mode === null && s.dashVotes === 2 && s.sneakVotes === 1 && s.fanXP.Ava.xp === 2 &&
  s.charge === 0 && !s.sides.Ava && s.ghostQueue === 0 && s.depthDelta.speedMult === 1,
  `mode=${s.mode} votes=${s.dashVotes}-${s.sneakVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'SNEAK' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'SNEAK' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no tactic, no double XP, no side switch',
  s.mode === null && s.dashVotes === 1 && s.sneakVotes === 2 && s.fanXP.Cleo.xp === 2 && !s.sides.Cleo,
  `votes=${s.dashVotes}-${s.sneakVotes}`);
await emit([{ type: 'comment', name: 'Dave', text: 'SNEAK' }, // SNEAK reaches 3
  { type: 'comment', name: 'Eve', text: 'SNEAK' }]); // opens the next ballot
s = await state();
check('first to 3: SNEAK tactic ~45s, ballot resets (Eve opens next), speed x0.88/ghost-track x0.55, no joins',
  s.mode === 'sneak' && s.modeRemainingMs > 40000 && s.dashVotes === 0 && s.sneakVotes === 1 &&
  s.depthDelta.speedMult === 0.88 && s.depthDelta.ghostTrackMult === 0.55 && !s.sides.Dave,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)} remain=${s.modeRemainingMs}`);
await emit([{ type: 'comment', name: 'Gil', text: 'DASH' },
  { type: 'comment', name: 'Hal', text: 'DASH' },
  { type: 'comment', name: 'Ivy', text: 'DASH' }]); // fresh vote replaces SNEAK
s = await state();
check('fresh vote first to 3: DASH tactic replaces SNEAK, speed x1.18/ghost-track x1.25',
  s.mode === 'dash' && s.modeRemainingMs > 40000 &&
  s.depthDelta.speedMult === 1.18 && s.depthDelta.ghostTrackMult === 1.25,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)}`);

// ---- 4) moon-charge boundaries 59 / 60 / 99 / 100, claim side-aware ----
await reset();
await emit([...pumps(9, 'P'), { type: 'comment', name: 'Chat1', text: 'keep the wheels turning' }]); // 54+3=57
await emit([{ type: 'like', name: 'Liam', count: 20 }]); // +2 charge after batch
s = await pollUntil(st => st.charge === 59, 24, 250);
check('boundary setup: charge exactly 59 (9 pumps + chat + 20 likes), no claim yet',
  s.charge === 59 && s.lanternClaims === 0, `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'New1', text: 'LANTERN' }]);
check('LANTERN at 59 does not claim: pumps +6 to 65, no side join/ghost',
  r.after.charge === 65 && r.after.lanternClaims === 0 && !r.after.sides.New1 &&
  r.after.ghostQueue === 0,
  `charge=${r.after.charge}`);
await reset();
await emit([{ type: 'comment', name: 'Kira', text: 'PROTECT' }]); // pending 1, +2 XP
r = await emitAround([...pumps(10, 'Q'), { type: 'comment', name: 'Kira', text: 'LANTERN' }]);
s = r.after;
check('LANTERN claim at exactly 60 by protector: spent, barrier x2 banked (pending 2), pumpers join nobody/no XP, Kira 12 XP',
  s.lanternClaims === 1 && s.charge === 0 && s.pendingEffects === 2 && s.shieldCharges === 0 &&
  s.sides.Kira === 'protect' && !s.sides.Q0 && !s.fanXP.Q0 && s.fanXP.Kira.xp === 12,
  `pending=${s.pendingEffects} shield=${s.shieldCharges}`);
s = await waitChase();
check('banked claim lands at chase start: barrier x2 up, nerve full',
  s.phase === 'chase' && s.shieldCharges === 2 && s.health === 100 && s.pendingEffects === 0,
  `phase=${s.phase} shield=${s.shieldCharges} health=${s.health}`);
await reset();
await emit([{ type: 'comment', name: 'Ben', text: 'HAUNT' }]);
s = await waitChase();
r = await emitAround(claimCycle('R', 'Ben')); // sync: ticks cannot interleave
s = r.after;
check('LANTERN claim by haunter in chase: nerve 100->88 exact, no ghost spawned/queued by claim, Ben stays haunt, 12 XP',
  s.lanternClaims === 1 && s.charge === 0 && s.health === 88 &&
  s.ghosts === r.before.ghosts && s.ghostQueue === r.before.ghostQueue &&
  s.sides.Ben === 'haunt' && s.fanXP.Ben.xp === 12,
  `health ${r.before.health}->${s.health} ghosts=${s.ghosts} queue=${s.ghostQueue}`);
await reset();
r = await emitAround([...to99('S'), { type: 'comment', name: 'Wyn', text: 'LANTERN' }]); // 99 then claim, one sync
s = r.after;
check('charge at 99 (claim-window edge) claimed before moonburst, 3 large gifts still queued (paid, safe)',
  s.overflows === 0 && s.totalGifts === 3 && s.giftQueue === 3,
  `charge=${s.charge} giftQueue=${s.giftQueue}`);
check('LANTERN claim at 99 by sideless Wyn: auto-backs PROTECT like a gift, barrier banked, 10 XP, gifts safe',
  r.after.lanternClaims === 1 && r.after.overflows === 0 && r.after.charge === 0 &&
  r.after.sides.Wyn === 'protect' && r.after.pendingEffects === 1 &&
  r.after.giftQueue === 3 && r.after.fanXP.Wyn.xp === 10,
  `wyn=${r.after.sides.Wyn} pending=${r.after.pendingEffects} giftQueue=${r.after.giftQueue}`);
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'PROTECT' },  // pending 1
  { type: 'comment', name: 'Ben', text: 'HAUNT' }]);            // ghostQueue 1, points tied
r = await emitAround([...to99('T'), { type: 'comment', name: 'TBurst', text: 'burst the moon' }]); // 99, plain chat +3 crosses 100, one sync (no score, still tied)
check('charge hitting 100 unspent: MOONBURST nerve 100->94 (tied, floored), queued gifts/ghost + banked effects safe',
  r.after.overflows === 1 && r.after.charge === 0 && r.after.health === 94 &&
  r.after.giftQueue === 3 && r.after.ghostQueue === 1 &&
  r.after.pendingEffects === 1 &&
  r.after.series.haunt === 0 && r.after.series.protect === 0 && r.after.lanternClaims === 0,
  `health=${r.after.health} giftQueue=${r.after.giftQueue} pending=${r.after.pendingEffects}`);
await reset();
// distinct haunt claimers (engine dedupes same viewer+text 1200ms);
// 8 protectors outscore 6 haunters so PROTECT is the leading side
await emit([...Array.from({ length: 8 }, (_, i) => ({ type: 'comment', name: 'Guard' + i, text: 'PROTECT' })),
  ...Array.from({ length: 6 }, (_, i) => ({ type: 'comment', name: 'Haunt' + i, text: 'HAUNT' }))]);
s = await waitChase();
// 6 haunt claims sync: nerve 100 -> 28; then farm 99 and overflow sync
const drain6 = [0, 1, 2, 3, 4, 5].flatMap(i => claimCycle('U' + i + '_', 'Haunt' + i));
r = await emitAround(drain6);
check('haunt drain floor setup: 6 claims nerve 100->28 exact, round still chase (never a catch)',
  r.after.health === 28 && r.after.phase === 'chase' && r.after.lanternClaims === 6,
  `health=${r.after.health} phase=${r.after.phase}`);
r = await emitAround([...to99('V'), { type: 'comment', name: 'VChat2', text: 'burst it now' }]);
check('moonburst vs leading PROTECT at nerve 28: floored at 25 (not 16), round not flipped',
  r.after.overflows === 1 && r.after.health === 25 && r.after.phase === 'chase' &&
  r.after.series.protect === 0 && r.after.series.haunt === 0,
  `health=${r.after.health} phase=${r.after.phase}`);

// ---- 5) BLACKOUT hazard: chant, torch, cooldown, expiry ----
await reset();
await emit([{ type: 'comment', name: 'Ben', text: 'BLACKOUT' },
  { type: 'comment', name: 'Cleo', text: 'BLACKOUT' },
  { type: 'comment', name: 'Cleo', text: 'BLACKOUT' }]); // duplicate ignored
s = await state();
check('BLACKOUT x2 distinct (duplicate ignored): chant 2/3, no hazard, chanters no join/XP/ghost',
  s.chantVotes === 2 && s.hazards === 0 && s.hazardActive === false &&
  !s.sides.Ben && !s.fanXP.Ben && s.ghostQueue === 0,
  `chant=${s.chantVotes}`);
await emit([{ type: 'comment', name: 'Dave', text: 'BLACKOUT' }]); // 3rd starts it
s = await state();
check('3rd BLACKOUT starts the hazard: blackout on, TORCH open 0/3, chant reset',
  s.hazards === 1 && s.hazardActive === true && s.torch === 0 && s.chantVotes === 0,
  `hazards=${s.hazards} torch=${s.torch}`);
await emit([{ type: 'comment', name: 'Eve', text: 'BLACKOUT' }]);
s = await state();
check('BLACKOUT during the hazard is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'Quinn', text: 'TORCH' },
  { type: 'comment', name: 'Ben', text: 'TORCH' },
  { type: 'comment', name: 'Ben', text: 'TORCH' }]); // duplicate ignored
s = await state();
check('TORCH x2 distinct (duplicate ignored): blackout still on at 2/3, no join from TORCH, Quinn 5 XP',
  s.hazardActive === true && s.torch === 2 && !s.sides.Quinn && !s.sides.Ben && s.fanXP.Quinn.xp === 5,
  `torch=${s.torch}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'TORCH' }]); // 3rd clears
s = await state();
check('3rd TORCH relights the street: +10 charge, repair banked/landed, hazard spent, torches +5 XP',
  s.torchWins === 1 && s.hazardActive === false && s.torch === null &&
  s.charge === 10 && (s.pendingEffects === 1 || s.phase === 'chase') && s.fanXP.Cleo.xp === 5,
  `charge=${s.charge} pending=${s.pendingEffects}`);
await emit([{ type: 'comment', name: 'Dave', text: 'BLACKOUT' },
  { type: 'comment', name: 'Eve', text: 'BLACKOUT' },
  { type: 'comment', name: 'Fay', text: 'BLACKOUT' }]); // inside 15s cooldown
s = await state();
check('BLACKOUT chant inside cooldown is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await reset();
await emit([{ type: 'comment', name: 'Sara', text: 'HAUNT' },
  { type: 'comment', name: 'Tara', text: 'PROTECT' }]);
s = await waitChase();
await emit(pumps(4, 'W')); // charge 24
await emit([{ type: 'comment', name: 'Xena', text: 'BLACKOUT' },
  { type: 'comment', name: 'Yuri', text: 'BLACKOUT' },
  { type: 'comment', name: 'Zoe', text: 'BLACKOUT' }]);
s = await state();
check('expiry setup: charge 24, blackout incoming during chase',
  s.charge === 24 && s.hazardActive === true && s.torch === 0 && s.phase === 'chase',
  `charge=${s.charge} phase=${s.phase}`);
const hazardChip = await page.evaluate(() => document.getElementById('d-context').textContent);
check('hazard strip chip shows TORCH 0/3 for the screenshot', /TORCH 0\/3/.test(hazardChip), hazardChip);
await page.screenshot({ path: path.join(OUT, '112-busy.png') });
s = await pollUntil(st => st.hazardWins === 1, 48, 250); // 8s counter window
check('blackout expiry: bite costs charge 24->9, nerve floored >=20, hazard spent, no torch win',
  s.hazardWins === 1 && s.torchWins === 0 && s.hazardActive === false &&
  s.charge === 9 && s.health >= 20 && s.health < 100,
  `charge=${s.charge} health=${s.health} hazardWins=${s.hazardWins}`);

// ---- 6) MOONKEY every 5 gifts + shield vs moonburst; haunt claim banked ----
await reset();
r = await emitAround([...[0, 1, 2, 3, 4].map(i => ({ type: 'gift', name: 'Uma', coins: 10 })),
  { type: 'comment', name: 'Vera', text: 'MOONKEY' }]); // one sync: gifts still queued
s = r.after;
check('5 small gifts: charge 30, MOONKEY dropped and claimed, gifts queued safe, no comeback yet',
  s.charge === 30 && s.giftsSeen === 5 && s.giftQueue === 5 && s.comeback === null,
  `charge=${s.charge} giftQueue=${s.giftQueue}`);
s = r.after;
check('MOONKEY by sideless Vera: auto-backs PROTECT, moon shield up, benefit banked, Vera 15 XP',
  s.moonkeyClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  s.sides.Vera === 'protect' && s.pendingEffects === 1 && s.fanXP.Vera.xp === 15,
  `shield=${s.shield} vera=${s.sides.Vera} pending=${s.pendingEffects}`);
await emit([{ type: 'comment', name: 'Wyn', text: 'MOONKEY' }]); // nothing pending
s = await state();
check('MOONKEY with none pending is a no-op', s.moonkeyClaims === 1 && !s.sides.Wyn && !s.fanXP.Wyn,
  `claims=${s.moonkeyClaims}`);
r = await emitAround([{ type: 'gift', name: 'XBig1', coins: 999 }, { type: 'gift', name: 'XBig2', coins: 999 },
  { type: 'gift', name: 'XBig3', coins: 999 }, { type: 'comment', name: 'XChat', text: 'shield the street' },
  { type: 'share', name: 'XShare' }, { type: 'follow', name: 'XFollow' },
  { type: 'gift', name: 'XMed', coins: 199 }, { type: 'comment', name: 'XChat2', text: 'almost bursting' },
  { type: 'share', name: 'XShare2' }]); // 30+42+3+5+5+10+3+5 crosses 100 sync, no LANTERN claim window
check('moonburst: moonkey shield absorbs it (shield spent, nerve untouched, queued gifts safe)',
  r.after.overflows === 1 && r.after.shield === false && r.after.shieldedPenalties === 1 &&
  r.after.charge === 0 && r.after.health === 100 && r.after.giftQueue === r.before.giftQueue + 4,
  `health=${r.after.health} giftQueue=${r.after.giftQueue}`);
await reset();
await emit([{ type: 'comment', name: 'Ben', text: 'HAUNT' }]);
r = await emitAround([...[0, 1, 2, 3, 4].map(i => ({ type: 'gift', name: 'Uma', coins: 10 })),
  { type: 'comment', name: 'Ben', text: 'MOONKEY' }]);
s = r.after;
check('MOONKEY by haunter: shield up, haunt benefit banked for chase start, Ben stays haunt, 17 XP',
  s.moonkeyClaims === 1 && s.shield === true && s.bankedDepth === 1 &&
  s.sides.Ben === 'haunt' && s.health === 100 && s.fanXP.Ben.xp === 17,
  `banked=${s.bankedDepth} health=${s.health}`);

// ---- 7) MOONRISE comeback: trailing protect, once per round, re-arm ----
await reset();
// distinct haunt claimers (engine dedupes same viewer+text 1200ms)
await emit([{ type: 'comment', name: 'Ava', text: 'PROTECT' },
  ...Array.from({ length: 7 }, (_, i) => ({ type: 'comment', name: 'Haunt' + i, text: 'HAUNT' }))]);
s = await waitChase();
const drain5 = [0, 1, 2, 3, 4].flatMap(i => claimCycle('Y' + i + '_', 'Haunt' + i));
r = await emitAround([...drain5, // nerve 100 -> 40 sync, comeback opens
  { type: 'comment', name: 'Ben', text: 'MOONRISE' },
  { type: 'comment', name: 'Ben', text: 'MOONRISE' }, // duplicate ignored
  { type: 'comment', name: 'Cleo', text: 'MOONRISE' }]);
s = r.after;
check('nerve drained to 40: MOONRISE comeback opens targeting trailing PROTECT, x2 distinct (duplicate ignored)',
  s.health === 40 && s.comeback === 2 && s.comebackTarget === 'protect' && s.comebackUsed === false &&
  s.comebackWins === 0 && s.fanXP.Cleo.xp === 10 && !s.sides.Cleo,
  `health=${s.health} comeback=${s.comeback} target=${s.comebackTarget}`);
r = await emitAround([{ type: 'comment', name: 'Dave', text: 'MOONRISE' }]); // 3rd rallies, sync
s = r.after;
check('3rd MOONRISE lifts trailing PROTECT: nerve 40->58 exact, barrier +1, spent this round, Dave joins nobody',
  s.comebackWins === 1 && s.comeback === null && s.comebackUsed === true &&
  s.health === 58 && s.shieldCharges === r.before.shieldCharges + 1 &&
  s.fanXP.Dave.xp === 10 && !s.sides.Dave && s.ghostQueue === r.before.ghostQueue,
  `health ${r.before.health}->${s.health} shield=${s.shieldCharges}`);
r = await emitAround([5, 6].flatMap(i => claimCycle('Z' + i + '_', 'Haunt' + i))); // nerve 58->34, barrier stripped once
check('trailing again same round: MOONRISE stays spent (once per round)',
  r.after.health === 34 && r.after.comeback === null && r.after.comebackUsed === true,
  `health=${r.after.health} comeback=${r.after.comeback} used=${r.after.comebackUsed}`);
s = await pollUntil(st => st.round >= 2 && st.phase === 'chase' && st.comebackUsed === false, 200, 250);
check('next round: MOONRISE re-armed (comebackUsed false)',
  s.round >= 2 && s.phase === 'chase' && s.comebackUsed === false,
  `round=${s.round} phase=${s.phase} comebackUsed=${s.comebackUsed}`);
r = await emitAround([0, 1, 2, 3, 4].flatMap(i => claimCycle('AA' + i + '_', 'Haunt' + i)));
check('re-armed MOONRISE reopens when nerve trails again',
  r.after.health === 40 && r.after.comeback === 0 && r.after.comebackTarget === 'protect',
  `health=${r.after.health} comeback=${r.after.comeback} target=${r.after.comebackTarget}`);

// ---- 8) XP ranks persist across reload; reset clears ----
await reset();
await emit([{ type: 'comment', name: 'Yara', text: 'PROTECT' }, // +2 XP
  { type: 'share', name: 'Yara' },                              // +3 XP
  { type: 'follow', name: 'Yara' }]);                           // +5 XP = 10 -> Lantern Bearer
s = await state();
check('Yara earns 10 XP and ranks up to Lantern Bearer', s.fanXP.Yara.xp === 10 && s.fanXP.Yara.rank === 1 &&
  s.topFan.name === 'Yara' && s.topFan.rank === 'Lantern Bearer',
  `xp=${s.fanXP.Yara.xp} rank=${s.topFan.rank}`);
await page.reload({ waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Yara 10 XP Lantern Bearer on top), charge fresh',
  s.fanXP.Yara && s.fanXP.Yara.xp === 10 && s.topFan.name === 'Yara' &&
  s.topFan.rank === 'Lantern Bearer' && s.charge === 0,
  `top=${JSON.stringify(s.topFan)} charge=${s.charge}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('112-midnight-delivery-crew'));
check('reset clears crew XP + localStorage (fresh night)', s.topFan === null && stored === null &&
  s.charge === 0 && s.haunters === 0 && s.protectors === 0 && s.series.haunt === 0,
  `stored=${stored}`);

// ---- 9) flood ----
await reset();
const flood = [];
for (let i = 0; i < 40; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: 'keep riding ' + i });
for (let i = 0; i < 5; i++) flood.push({ type: 'comment', name: 'Haunter' + i, text: 'HAUNT' });
for (let i = 0; i < 5; i++) flood.push({ type: 'comment', name: 'Guard' + i, text: 'PROTECT' });
flood.push({ type: 'comment', name: 'Fan0', text: 'DASH' },
  { type: 'comment', name: 'Fan1', text: 'SNEAK' },
  { type: 'comment', name: 'Fan2', text: 'BLACKOUT' },
  { type: 'comment', name: 'Fan3', text: 'BLACKOUT' },
  { type: 'gift', name: 'Haunter0', coins: 10 },
  { type: 'gift', name: 'Guard0', coins: 199 },
  { type: 'like', name: 'Fan0', count: 100 },
  { type: 'share', name: 'Guard1' },
  { type: 'follow', name: 'Fan2' });
await emit(flood);
s = await pollUntil(st => st.totalLikes === 100 && st.giftQueue === 0, 40, 250);
check('flood survived, depth state sane (charge in range, sides 5v5+, tactic 1-1, chant 2/3)',
  s.charge >= 0 && s.charge <= 99 && s.haunters >= 5 && s.protectors >= 5 &&
  s.dashVotes === 1 && s.sneakVotes === 1 && s.chantVotes === 2 && s.mode === null &&
  s.totalGifts === 2 && s.totalLikes === 100 && s.health >= 20,
  `charge=${s.charge} haunters=${s.haunters} protectors=${s.protectors} tactic=${s.dashVotes}-${s.sneakVotes} chant=${s.chantVotes} gifts=${s.totalGifts} likes=${s.totalLikes} health=${s.health}`);
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '112-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-112: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
