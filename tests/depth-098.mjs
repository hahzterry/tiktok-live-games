// Depth proof for 098-push-battle: node tests/depth-098.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (magma HEAVE claim 60-99 = claimer side +6 shove / 100 lava
// surge shoves leader back 8 floored at centre, scores/power safe,
// SURGE/ANCHOR first-to-3 tactic vote with real push/decay deltas, QUAKE
// chant x3 vs BRACE x3 + expiry bite, RALLY x3 trailing-by-16 comeback
// re-armed per round, GOLDEN GLOVE every 5 gifts +shield++5 shove, Push Crew
// XP ranks persisted in localStorage), normal A/B join/lock, gift-tier
// pushes, like batches, follow/share/join flow unchanged (depth words
// intercepted before A/B joins and never join/push themselves; only a
// successful HEAVE/GLOVE benefit auto-backs the trailing side), 0
// pageerrors, screenshots tests/screenshots/depth/098-*.png. Exact
// accounting uses sync before/after snapshots so queued gift pushes and
// centre decay cannot interleave.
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
const URL1 = `http://127.0.0.1:${port}/games/098-push-battle/?sim=1`;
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
const pumps = (n, pfx) => Array.from({ length: n }, (_, i) => ({ type: 'comment', name: pfx + i, text: 'HEAVE' }));
const chats = (n, pfx) => Array.from({ length: n }, (_, i) => ({ type: 'comment', name: pfx + i, text: 'push push ' + pfx + i }));
// charge to exactly 99 without HEAVE claim (it would claim at >=60):
// 9 pumps 54 + 3 large gifts 42 + chat 3
const to99 = pfx => [...pumps(9, pfx),
  { type: 'gift', name: pfx + 'Big1', coins: 999 }, { type: 'gift', name: pfx + 'Big2', coins: 999 },
  { type: 'gift', name: pfx + 'Big3', coins: 999 },
  { type: 'comment', name: pfx + 'Chat', text: 'almost there ' + pfx }];

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: push phase 0-0, magma 0, no votes/mode/quake/rally/glove/shield/XP, periodic quake armed',
  s.phase === 'push' && s.scores.A === 0 && s.scores.B === 0 && s.charge === 0 && s.heaveClaims === 0 &&
  s.surgeVotes === 0 && s.anchorVotes === 0 && s.mode === null && s.goldenPending === 0 &&
  s.rally === null && s.shield === false && s.chantVotes === 0 && s.topFan === null &&
  s.hazards === 0 && s.hazardInMs > 0 && s.hazardInMs <= 50000 &&
  s.depthDelta.pushBonus === 0 && s.depthDelta.decayPerSec === 0.25,
  `charge=${s.charge} mode=${s.mode} hazardInMs=${s.hazardInMs}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#pb-header'),
    scene: r('#pb-scene'), cta: document.getElementById('pb-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE 48px row, below header, above scene, scene 966px (unchanged)',
  rects.strip.height === 48 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 965 && rects.scene.height <= 967,
  JSON.stringify(rects));
check('CTA teaches HEAVE/BRACE/GLOVE/RALLY', /HEAVE/.test(rects.cta) && /BRACE/.test(rects.cta) &&
  /GLOVE/.test(rects.cta) && /RALLY/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '098-idle.png') });

// ---- 2) inactive depth words join/push nobody; normal flow exact ----
await reset();
let r = await emitAround([
  { type: 'comment', name: 'Cleo', text: 'BRACE' },
  { type: 'comment', name: 'Dan', text: 'RALLY' },
  { type: 'comment', name: 'Eve', text: 'GLOVE' },
]);
s = r.after;
check('BRACE/RALLY/GLOVE with nothing active: no side join, no push, no charge/XP/shield',
  Object.keys(s.sideMap).length === 0 && s.charge === 0 && s.braceWins === 0 && s.rallyWins === 0 &&
  s.gloveClaims === 0 && s.pos === r.before.pos && !s.fanXP.Cleo && !s.fanXP.Dan && !s.fanXP.Eve,
  `sides=${JSON.stringify(s.sideMap)} charge=${s.charge} pos=${s.pos}`);
r = await emitAround([{ type: 'comment', name: 'Hank', text: 'heave please' }]); // not exact-match
s = r.after;
check('"heave please" is not a command: plain chat magma +3, 1 XP, no join/claim',
  s.charge === 3 && s.heaveClaims === 0 && !s.sideMap.Hank && s.fanXP.Hank.xp === 1,
  `charge=${s.charge}`);
await reset();
r = await emitAround([
  { type: 'comment', name: 'Ava', text: 'A' },        // joins A, +1
  { type: 'comment', name: 'Ava', text: 'B' },        // locked to A, cooldown: no push
  { type: 'comment', name: 'Ben', text: 'B' },        // joins B, -1
  { type: 'gift', name: 'Cleo', coins: 10 },          // small +3, auto A (tie), magma +6
  { type: 'gift', name: 'Dan', coins: 199 },          // medium +8 queued, auto B, magma +10
  { type: 'share', name: 'Eve' },                     // auto B +5, magma +5
  { type: 'follow', name: 'Fay' },                    // auto A +5, magma +5
  { type: 'join', name: 'Gil' },                      // prompt only
]);
s = r.after;
check('join/lock/auto-back gift/share/follow/join unchanged: magma 26 exact, power A9 B6 (medium queued)',
  s.sideMap.Ava === 'A' && s.sideMap.Ben === 'B' && s.sideMap.Cleo === 'A' && s.sideMap.Dan === 'B' &&
  s.sideMap.Eve === 'B' && s.sideMap.Fay === 'A' && !s.sideMap.Gil &&
  s.charge === 26 && s.giftsSeen === 2 && s.totalGifts === 2 &&
  s.power.A === 9 && s.power.B === 6 &&
  s.fanXP.Cleo.xp === 5 && s.fanXP.Dan.xp === 8 && s.fanXP.Eve.xp === 3 && s.fanXP.Fay.xp === 5,
  `charge=${s.charge} power=${JSON.stringify(s.power)} sides=${JSON.stringify(s.sideMap)}`);
s = await pollUntil(st => st.power.B === 14, 24, 250); // queued medium gift lands
check('queued medium gift lands: power B 14, meter swung to B side',
  s.power.B === 14 && s.pos < -4, `power=${JSON.stringify(s.power)} pos=${s.pos}`);
await emit([{ type: 'like', name: 'Ava', count: 30 }]); // magma +3, like batch +3 push for A
s = await pollUntil(st => st.power.A === 12, 24, 250);
check('30 likes: batched +3 push for A (power 12), magma +3 to 29 (likes raise magma)',
  s.totalLikes === 30 && s.power.A === 12 && s.charge === 29,
  `likes=${s.totalLikes} power=${JSON.stringify(s.power)} charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Hank', text: 'go team go' }]);
check('plain chat: magma +3 to 32, 1 XP, no join', r.after.charge === 32 &&
  r.after.fanXP.Hank.xp === 1 && !r.after.sideMap.Hank, `charge=${r.after.charge}`);

// ---- 3) SURGE/ANCHOR tactic vote: switchable, first to 3, deltas real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'SURGE' },
  { type: 'comment', name: 'Ben', text: 'anchor' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'SURGE' }]);
s = await state();
check('SURGE leading 2-1 but under 3: no tactic, voters +2 XP, no join/charge',
  s.mode === null && s.surgeVotes === 2 && s.anchorVotes === 1 && s.fanXP.Ava.xp === 2 &&
  s.charge === 0 && Object.keys(s.sideMap).length === 0 && s.depthDelta.pushBonus === 0,
  `mode=${s.mode} votes=${s.surgeVotes}-${s.anchorVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'ANCHOR' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'ANCHOR' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no tactic, no double XP',
  s.mode === null && s.surgeVotes === 1 && s.anchorVotes === 2 && s.fanXP.Cleo.xp === 2,
  `votes=${s.surgeVotes}-${s.anchorVotes}`);
await emit([{ type: 'comment', name: 'Dave', text: 'SURGE' },
  { type: 'comment', name: 'Eve', text: 'SURGE' }]); // SURGE reaches 3
s = await state();
check('first to 3: SURGE tactic ~45s, votes reset, push bonus +1, decay still 0.25, no joins',
  s.mode === 'surge' && s.modeRemainingMs > 40000 && s.surgeVotes === 0 && s.anchorVotes === 0 &&
  s.depthDelta.pushBonus === 1 && s.depthDelta.decayPerSec === 0.25 &&
  Object.keys(s.sideMap).length === 0,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)}`);
r = await emitAround([{ type: 'comment', name: 'Ava', text: 'A' }]); // join push 1+1 bonus
check('SURGE real: A join shoves +2 units (1 + 1 bonus)', Math.abs(r.after.pos - r.before.pos - 2) < 0.001 &&
  r.after.power.A - r.before.power.A === 2 && r.after.sideMap.Ava === 'A',
  `pos ${r.before.pos}->${r.after.pos} power ${JSON.stringify(r.before.power)}->${JSON.stringify(r.after.power)} side=${r.after.sideMap.Ava}`);
await emit([{ type: 'comment', name: 'Fay', text: 'ANCHOR' },
  { type: 'comment', name: 'Gil', text: 'ANCHOR' },
  { type: 'comment', name: 'Hal', text: 'ANCHOR' }]); // fresh vote replaces SURGE
s = await state();
check('fresh vote first to 3: ANCHOR replaces SURGE, bonus 0, decay paused at 0',
  s.mode === 'anchor' && s.modeRemainingMs > 40000 &&
  s.depthDelta.pushBonus === 0 && s.depthDelta.decayPerSec === 0,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)}`);
r = await emitAround([{ type: 'comment', name: 'Ben', text: 'B' }]); // join push exactly 1
check('ANCHOR real: B join shoves exactly -1 (no bonus)', r.after.pos - r.before.pos === -1,
  `pos ${r.before.pos}->${r.after.pos}`);
const posAnchor = (await state()).pos;
await page.waitForTimeout(1200);
s = await state();
check('ANCHOR holds ground: meter does not decay for 1.2s', Math.abs(s.pos - posAnchor) < 0.01,
  `pos ${posAnchor}->${s.pos}`);

// ---- 4) magma boundaries 59 / 60 / 99 / 100 (setback floored) ----
await reset();
await emit([...pumps(9, 'P'), { type: 'comment', name: 'Chat1', text: 'raise the magma!' },
  { type: 'like', name: 'Liam', count: 20 }]); // 54+3+2=59
s = await state();
check('boundary setup: magma exactly 59 (9 pumps + chat + 20 likes), no claim yet',
  s.charge === 59 && s.heaveClaims === 0, `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'New1', text: 'HEAVE' }]);
check('HEAVE at 59 does not claim: pumps +6 to 65, no join, no shove',
  r.after.charge === 65 && r.after.heaveClaims === 0 && !r.after.sideMap.New1 &&
  r.after.pos === r.before.pos, `charge=${r.after.charge}`);
await reset();
await emit(pumps(10, 'Q')); // exactly 60
s = await state();
check('ten pumps raise magma to exactly 60, pumpers join no side, earn no XP',
  s.charge === 60 && Object.keys(s.sideMap).length === 0 && !s.fanXP.Q0, `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Vic', text: 'HEAVE' }]);
check('HEAVE claim at exactly 60: +6 shove, magma spent, Vic auto-backs A, 10 XP',
  r.after.heaveClaims === 1 && r.after.charge === 0 && r.after.sideMap.Vic === 'A' &&
  r.after.pos - r.before.pos === 6 && r.after.fanXP.Vic.xp === 10,
  `pos ${r.before.pos}->${r.after.pos} side=${r.after.sideMap.Vic}`);
await reset();
await emit(to99('R')); // 54+42+3=99
s = await state();
check('magma at 99 (claim-window edge), no surge yet', s.charge === 99 && s.overflows === 0,
  `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Wyn', text: 'HEAVE' }]);
check('HEAVE claim at 99: 6-unit shove for auto-backed side, magma spent, no surge',
  r.after.heaveClaims === 1 && r.after.overflows === 0 && r.after.charge === 0 &&
  Math.abs(r.after.pos - r.before.pos) === 6 && !!r.after.sideMap.Wyn &&
  r.after.fanXP.Wyn.xp === 10,
  `pos ${r.before.pos}->${r.after.pos} side=${r.after.sideMap.Wyn}`);
await reset();
await emit([{ type: 'comment', name: 'A1', text: 'A' },
  { type: 'comment', name: 'A2', text: 'A' },
  { type: 'comment', name: 'A3', text: 'A' }, // pos +3, power A 3
  ...pumps(9, 'S'), ...chats(15, 'ChatA')]); // 54+45=99
s = await state();
check('surge-floor setup: magma 99, A leads by ~3', s.charge === 99 && s.pos > 2 && s.pos <= 3,
  `charge=${s.charge} pos=${s.pos}`);
r = await emitAround([{ type: 'comment', name: 'Trigger1', text: 'one more push!' }]); // chat +3 surges
check('magma hitting 100 unspent: LAVA SURGE back 8 floored at centre (pos 0, never crosses), scores/power safe',
  r.after.overflows === 1 && r.after.charge === 0 && r.before.pos > 0 && r.after.pos === 0 &&
  r.after.scores.A === 0 && r.after.scores.B === 0 && r.after.power.A === r.before.power.A &&
  r.after.heaveClaims === 0,
  `pos ${r.before.pos}->${r.after.pos} power=${JSON.stringify(r.after.power)}`);

// ---- 5) QUAKE hazard: chant, brace, cooldown, expiry ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'QUAKE' },
  { type: 'comment', name: 'Ben', text: 'QUAKE' },
  { type: 'comment', name: 'Ben', text: 'QUAKE' }]); // duplicate ignored
s = await state();
check('QUAKE x2 distinct (duplicate ignored): chant 2/3, no quake, chanters no join/XP',
  s.chantVotes === 2 && s.hazards === 0 && s.hazardActive === false &&
  Object.keys(s.sideMap).length === 0 && !s.fanXP.Ava, `chant=${s.chantVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'QUAKE' }]); // 3rd starts it
s = await state();
check('3rd QUAKE starts the hazard: quake on, BRACE open 0/3, chant reset',
  s.hazards === 1 && s.hazardActive === true && s.brace === 0 && s.chantVotes === 0,
  `hazards=${s.hazards} brace=${s.brace}`);
await emit([{ type: 'comment', name: 'Dave', text: 'QUAKE' }]);
s = await state();
check('QUAKE during the hazard is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'Ava', text: 'BRACE' },
  { type: 'comment', name: 'Ben', text: 'BRACE' },
  { type: 'comment', name: 'Ben', text: 'BRACE' }]); // duplicate ignored
s = await state();
check('BRACE x2 distinct (duplicate ignored): quake still on at 2/3, no join from BRACE',
  s.hazardActive === true && s.brace === 2 && Object.keys(s.sideMap).length === 0 && s.fanXP.Ava.xp === 5,
  `brace=${s.brace}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'BRACE' }]); // 3rd clears
s = await state();
check('3rd BRACE holds the platform: +10 magma, hazard spent, bracers +5 XP',
  s.braceWins === 1 && s.hazardActive === false && s.brace === null &&
  s.charge === 10 && s.fanXP.Cleo.xp === 5, `charge=${s.charge}`);
await emit([{ type: 'comment', name: 'Dave', text: 'QUAKE' },
  { type: 'comment', name: 'Eve', text: 'QUAKE' },
  { type: 'comment', name: 'Fay', text: 'QUAKE' }]); // inside 20s cooldown
s = await state();
check('QUAKE chant inside cooldown is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'A' },
  { type: 'like', name: 'Ava', count: 50 }, // magma +5, like batch +5 push for A
  ...pumps(4, 'U')]); // magma 5+24=29
s = await pollUntil(st => st.charge === 29 && st.power.A === 6, 24, 250);
check('expiry setup: magma 29, A power 6 (join + like batch), meter ~6',
  s.charge === 29 && s.power.A === 6 && s.pos > 5, `charge=${s.charge} pos=${s.pos}`);
await emit([{ type: 'comment', name: 'Xena', text: 'QUAKE' },
  { type: 'comment', name: 'Yuri', text: 'QUAKE' },
  { type: 'comment', name: 'Zoe', text: 'QUAKE' }]); // fresh names: engine dedupes repeats
s = await state();
check('quake incoming for expiry', s.hazardActive === true && s.brace === 0, `brace=${s.brace}`);
const hazardChip = await page.evaluate(() => document.getElementById('d-context').textContent);
check('hazard strip chip shows BRACE 0/3 for the screenshot', /BRACE 0\/3/.test(hazardChip), hazardChip);
await page.screenshot({ path: path.join(OUT, '098-busy.png') });
s = await pollUntil(st => st.hazardWins === 1, 48, 250); // 8s counter window
check('quake expiry: bite costs magma 29->14, meter halved toward centre, hazard spent',
  s.hazardWins === 1 && s.braceWins === 0 && s.hazardActive === false &&
  s.charge === 14 && s.pos <= 3.1 && s.pos >= 0,
  `charge=${s.charge} pos=${s.pos} hazardWins=${s.hazardWins}`);

// ---- 6) GOLDEN GLOVE every 5 gifts + shield vs lava surge ----
await reset();
r = await emitAround([0, 1, 2, 3, 4].map(i => ({ type: 'gift', name: 'G' + i, coins: 10 })));
s = r.after;
check('5 small gifts: magma 30, GOLDEN GLOVE pending, gifters auto-backed',
  s.charge === 30 && s.goldenPending === 1 && s.giftsSeen === 5 &&
  Object.keys(s.sideMap).length === 5,
  `charge=${s.charge} pending=${s.goldenPending}`);
r = await emitAround([{ type: 'comment', name: 'Vic', text: 'GLOVE' }]);
s = r.after;
check('GLOVE claims golden glove: shield up, +5 shove, Vic auto-backs a side, 15 XP',
  s.gloveClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  Math.abs(s.pos - r.before.pos) === 5 && !!s.sideMap.Vic && s.fanXP.Vic.xp === 15,
  `shield=${s.shield} pos ${r.before.pos}->${s.pos} side=${s.sideMap.Vic}`);
await emit([{ type: 'comment', name: 'Wyn', text: 'GLOVE' }]); // nothing pending
s = await state();
check('GLOVE with none pending is a no-op', s.gloveClaims === 1 && !s.fanXP.Wyn && !s.sideMap.Wyn,
  `claims=${s.gloveClaims}`);
await emit([...pumps(5, 'Vp'), // 30+30=60 (pumps stop before claim window)
  { type: 'gift', name: 'VBig1', coins: 999 }, { type: 'gift', name: 'VBig2', coins: 999 },
  { type: 'gift', name: 'VMed', coins: 199 },
  { type: 'like', name: 'VLike', count: 10 }]); // 60+14+14+10+1=99
s = await pollUntil(st => st.charge === 99, 24, 250);
check('shield setup: magma 99, shield up', s.charge === 99 && s.shield === true, `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Xiu', text: 'shield surge!' }]); // chat +3 surges into shield
check('lava surge: golden shield absorbs it (shield spent, meter unmoved, no setback)',
  r.after.overflows === 1 && r.after.shield === false && r.after.shieldedPenalties === 1 &&
  r.after.charge === 0 && r.after.pos === r.before.pos,
  `pos ${r.before.pos}->${r.after.pos}`);

// ---- 7) RALLY comeback: trailing by 16, target lock, re-arm per round ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'A' },
  { type: 'gift', name: 'Ava', coins: 999 }]); // pos 1+20=21, B trails by 21
s = await pollUntil(st => st.rally !== null, 24, 250);
check('A leads by 16+: RALLY comeback opens locked on B',
  s.pos >= 16 && s.rally === 0 && s.rallyTeam === 'B' && s.rallyUsed === false,
  `pos=${s.pos} rally=${s.rally}->${s.rallyTeam}`);
await emit([{ type: 'comment', name: 'Ava', text: 'RALLY' },
  { type: 'comment', name: 'Ava', text: 'RALLY' }, // duplicate ignored
  { type: 'comment', name: 'Ben', text: 'RALLY' }]);
s = await state();
check('RALLY x2 distinct (duplicate ignored): comeback still open at 2/3, voters +10 XP',
  s.rally === 2 && s.rallyWins === 0 && s.fanXP.Ava.xp === 30,
  `rally=${s.rally} avaXP=${s.fanXP.Ava && s.fanXP.Ava.xp}`);
r = await emitAround([{ type: 'comment', name: 'Cleo', text: 'RALLY' }]); // 3rd rallies
s = r.after;
check('3rd RALLY lifts B: +8 shove toward centre, spent for this round, Cleo no join',
  s.rallyWins === 1 && s.rally === null && s.rallyUsed === true &&
  Math.abs(r.before.pos - s.pos - 8) < 0.001 && s.fanXP.Cleo.xp === 10 && !s.sideMap.Cleo,
  `pos ${r.before.pos}->${s.pos} rallyWins=${s.rallyWins}`);
await emit([{ type: 'gift', name: 'Ava', coins: 999 }]); // pos ~13+20: B champ off the edge
s = await pollUntil(st => st.phase === 'roundend' && st.scores.A === 1, 24, 250);
check('A shoves B off the edge: round 1 to A, recap phase',
  s.phase === 'roundend' && s.scores.A === 1 && s.roundWinner.side === 'A',
  `phase=${s.phase} scores=${JSON.stringify(s.scores)}`);
s = await pollUntil(st => st.phase === 'push' && st.round === 2, 40, 250);
check('round 2 starts: RALLY re-armed (rallyUsed false), meter reset',
  s.phase === 'push' && s.round === 2 && s.rallyUsed === false && Math.abs(s.pos) < 1,
  `round=${s.round} phase=${s.phase} rallyUsed=${s.rallyUsed} pos=${s.pos}`);
await emit([{ type: 'gift', name: 'Ava', coins: 999 }]); // pos +20 again
s = await pollUntil(st => st.rally !== null, 24, 250);
check('re-armed RALLY reopens when A leads by 16+ again',
  s.pos >= 16 && s.rally === 0 && s.rallyTeam === 'B',
  `pos=${s.pos} rally=${s.rally}->${s.rallyTeam}`);

// ---- 8) XP ranks persist across reload; reset clears ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'SURGE' }, // +2 XP
  { type: 'share', name: 'Ava' },                            // +3 XP
  { type: 'follow', name: 'Ava' }]);                         // +5 XP = 10 -> Shove Crew
s = await state();
check('Ava earns 10 XP and ranks up to Shove Crew', s.fanXP.Ava.xp === 10 && s.fanXP.Ava.rank === 1 &&
  s.topFan.name === 'Ava' && s.topFan.rank === 'Shove Crew',
  `xp=${s.fanXP.Ava.xp} rank=${s.topFan.rank}`);
await page.reload({ waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: Push Crew XP restored from localStorage (Ava 10 XP Shove Crew on top), magma fresh',
  s.fanXP.Ava && s.fanXP.Ava.xp === 10 && s.topFan.name === 'Ava' &&
  s.topFan.rank === 'Shove Crew' && s.charge === 0,
  `top=${JSON.stringify(s.topFan)} charge=${s.charge}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('098-push-battle-fans'));
check('reset clears Push Crew XP + localStorage', s.topFan === null && stored === null,
  `stored=${stored}`);

// ---- 9) flood ----
await reset();
const flood = [];
for (let i = 0; i < 40; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: 'go push go ' + i });
for (let i = 0; i < 10; i++) flood.push({ type: 'comment', name: 'CrewA' + i, text: 'A' });
for (let i = 0; i < 10; i++) flood.push({ type: 'comment', name: 'CrewB' + i, text: 'B' });
flood.push({ type: 'comment', name: 'Fan0', text: 'SURGE' },
  { type: 'comment', name: 'Fan1', text: 'ANCHOR' },
  { type: 'comment', name: 'Fan2', text: 'QUAKE' },
  { type: 'comment', name: 'Fan3', text: 'QUAKE' },
  { type: 'gift', name: 'Fan0', coins: 10 },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'like', name: 'Fan0', count: 100 },
  { type: 'share', name: 'Fan0' },
  { type: 'follow', name: 'Fan2' });
await emit(flood);
s = await pollUntil(st => st.totalLikes === 100, 24, 250);
check('flood survived, depth state sane (magma 54 after one surge cycle, 22 sided fans, votes 1-1, chant 2/3)',
  s.charge === 54 && Object.keys(s.sideMap).length === 22 &&
  s.surgeVotes === 1 && s.anchorVotes === 1 && s.chantVotes === 2 && s.mode === null &&
  s.totalGifts === 2 && s.totalLikes === 100 && s.overflows === 1,
  `charge=${s.charge} sides=${Object.keys(s.sideMap).length} votes=${s.surgeVotes}-${s.anchorVotes} chant=${s.chantVotes} gifts=${s.totalGifts} likes=${s.totalLikes} overflows=${s.overflows}`);
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '098-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-098: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
