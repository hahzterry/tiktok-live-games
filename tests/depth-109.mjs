// Depth proof for 109-sky-squeegee: node tests/depth-109.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (foam charge FOAM claim 60-99 = whole-facade rinse + gum
// strip; 100 FOAM FLOOD re-dirt capped at starting dirt + blade gummed,
// queued paid gifts safe; POLISH/BLAST first-to-3 tactic vote, blade/
// sabotage vs help-gift multipliers; DUST chant x3 vs SEAL x3 + expiry
// bite; SHINE x3 comeback when saboteurs knock a 35%+ facade back 20+
// points, once per facade, re-armed next facade; GOLDEN SQUEEGEE every
// 5 gifts +shield; Sky Crew XP ranks persisted in localStorage), steer
// sabotage/help gifts, smudges, likes/share/follow unchanged (depth words
// exact-match intercepted BEFORE steer/smudge handling and none collides
// with MUD/PIGEON/SAND/GUM/HELP/SPONGE/WASH/RAIN, so a depth word never
// steers a gift and never leaves a smudge), 0 pageerrors, screenshots
// tests/screenshots/depth/109-*.png. Exact accounting uses sync
// before/after snapshots so ticks cannot interleave.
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
const URL1 = `http://127.0.0.1:${port}/games/109-sky-squeegee/?sim=1`;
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
const pumps = (n, pfx) => Array.from({ length: n }, (_, i) => ({ type: 'comment', name: pfx + i, text: 'FOAM' }));
// charge to exactly 99 without a FOAM claim (it would claim at >=60):
// 9 pumps 54 + 3 large gifts 42 + plain chat 3
const to99 = pfx => [...pumps(9, pfx),
  { type: 'gift', name: pfx + 'Big1', coins: 999 }, { type: 'gift', name: pfx + 'Big2', coins: 999 },
  { type: 'gift', name: pfx + 'Big3', coins: 999 },
  { type: 'comment', name: pfx + 'Chat', text: 'almost there ' + pfx }];

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: cleaning, charge 0, no votes/mode/dust/comeback/gold/shield/XP, periodic dust armed',
  s.phase === 'cleaning' && s.charge === 0 && s.foamClaims === 0 &&
  s.polishVotes === 0 && s.blastVotes === 0 && s.mode === null && s.goldenPending === 0 &&
  s.comeback === null && s.shield === false && s.chantVotes === 0 && s.topFan === null &&
  s.hazards === 0 && s.hazardInMs > 0 && s.hazardInMs <= 55000 &&
  s.depthDelta.bladeMult === 1 && s.depthDelta.giftMult === 1 && s.depthDelta.sabotageMult === 1 &&
  s.smudges === 0,
  `charge=${s.charge} mode=${s.mode} hazardInMs=${s.hazardInMs}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#ss-header'),
    scene: r('#ss-scene'), cta: document.getElementById('ss-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE 48px row, below header, above scene, scene 1463px (unchanged)',
  rects.strip.height === 48 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1462 && rects.scene.height <= 1464,
  JSON.stringify(rects));
check('CTA teaches FOAM/SEAL/SHINE/GOLD', /FOAM/.test(rects.cta) && /SEAL/.test(rects.cta) &&
  /SHINE/.test(rects.cta) && /GOLD/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '109-idle.png') });

// ---- 2) inactive depth words: no smudge/steer/XP; core loop unchanged ----
await reset();
let r = await emitAround([
  { type: 'comment', name: 'Cleo', text: 'SEAL' },
  { type: 'comment', name: 'Dan', text: 'SHINE' },
  { type: 'comment', name: 'Eve', text: 'GOLD' },
]);
s = r.after;
check('SEAL/SHINE/GOLD with nothing active: no smudge, no charge/XP/shield',
  s.smudges === 0 && s.charge === 0 && s.sealWins === 0 &&
  s.comebackWins === 0 && s.goldClaims === 0 && s.shield === false &&
  !s.fanXP.Cleo && !s.fanXP.Dan && !s.fanXP.Eve,
  `smudges=${s.smudges} charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Hank', text: 'foam please' }]); // not exact-match
s = r.after;
check('"foam please" is not a command: smudge + plain chat charge +3, 1 XP, no claim',
  s.smudges === 1 && s.charge === 3 && s.foamClaims === 0 && s.fanXP.Hank.xp === 1,
  `smudges=${s.smudges} charge=${s.charge}`);
await reset();
r = await emitAround([
  { type: 'comment', name: 'Mia', text: 'MUD' },   // steer sabotage (+ her smudge)
  { type: 'comment', name: 'Mia', text: 'SEAL' },  // inactive depth word must not clear the steer
  { type: 'gift', name: 'Mia', coins: 199 },       // medium gift, steered to mud
]);
check('MUD steer survives an inactive SEAL: gift queued, charge +10 (steer/depth words add none)',
  r.after.giftQueue === 1 && r.after.charge === 10 && r.after.smudges === 1,
  `queue=${r.after.giftQueue} charge=${r.after.charge} smudges=${r.after.smudges}`);
s = await pollUntil(st => st.dirtAddedToday > 0, 32, 250);
check('steered mud sabotage lands (budget-paced): dirt added, lastEvent gift:mud:Mia',
  s.lastEvent === 'gift:mud:Mia' && s.dirtAddedToday > 0 && s.facadeDirtAdded > 0,
  `last=${s.lastEvent} added=${s.dirtAddedToday}`);
await emit([{ type: 'gift', name: 'Zoe', coins: 10 }]); // unsteered small = sponge help
s = await pollUntil(st => st.lastEvent === 'gift:sponge:Zoe', 24, 250);
check('unsteered gift still helps: sponge applied, charge 16 exact',
  s.lastEvent === 'gift:sponge:Zoe' && s.charge === 16,
  `last=${s.lastEvent} charge=${s.charge}`);
await emit([{ type: 'comment', name: 'Zoe', text: 'HELP' },
  { type: 'gift', name: 'Zoe', coins: 999 }]); // HELP steer + large = rain
s = await pollUntil(st => st.lastEvent === 'gift:rain:Zoe', 24, 250);
check('HELP steer + large gift still rains, charge 30 exact',
  s.lastEvent === 'gift:rain:Zoe' && s.charge === 30,
  `last=${s.lastEvent} charge=${s.charge}`);

// ---- 3) POLISH/BLAST tactic vote: switchable, first to 3, deltas real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'POLISH' },
  { type: 'comment', name: 'Ben', text: 'blast' }, // case-insensitive
  { type: 'comment', name: 'Cleo2', text: 'POLISH' }]);
s = await state();
check('POLISH leading 2-1 but under 3: no tactic, voters +2 XP, no smudge/charge',
  s.mode === null && s.polishVotes === 2 && s.blastVotes === 1 && s.fanXP.Ava.xp === 2 &&
  s.charge === 0 && s.smudges === 0 && s.depthDelta.bladeMult === 1,
  `mode=${s.mode} votes=${s.polishVotes}-${s.blastVotes}`);
await emit([{ type: 'comment', name: 'Cleo2', text: 'BLAST' }, // switch sides
  { type: 'comment', name: 'Cleo2', text: 'BLAST' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no tactic, no double XP',
  s.mode === null && s.polishVotes === 1 && s.blastVotes === 2 && s.fanXP.Cleo2.xp === 2,
  `votes=${s.polishVotes}-${s.blastVotes}`);
await emit([{ type: 'comment', name: 'Dave', text: 'BLAST' }, // BLAST reaches 3
  { type: 'comment', name: 'Eve2', text: 'BLAST' }]); // opens the next ballot
s = await state();
check('first to 3: BLAST tactic ~45s, ballot resets (Eve2 opens next), blade x0.85/gift x1.5/sabotage x1.25',
  s.mode === 'blast' && s.modeRemainingMs > 40000 && s.polishVotes === 0 && s.blastVotes === 1 &&
  s.depthDelta.bladeMult === 0.85 && s.depthDelta.giftMult === 1.5 && s.depthDelta.sabotageMult === 1.25,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)} remain=${s.modeRemainingMs}`);
const dirtBeforeBlast = s.dirtUnits;
await emit([{ type: 'gift', name: 'Fay', coins: 999 }]); // large rain x1.5 reach
s = await pollUntil(st => st.lastEvent === 'gift:rain:Fay', 24, 250);
check('BLAST gift bonus real: large rain strips >850 dirt (x1.5 of the usual ~650)',
  s.lastEvent === 'gift:rain:Fay' && dirtBeforeBlast - s.dirtUnits > 850,
  `dirt ${dirtBeforeBlast}->${s.dirtUnits}`);
await emit([{ type: 'comment', name: 'Gil', text: 'POLISH' },
  { type: 'comment', name: 'Hal', text: 'POLISH' },
  { type: 'comment', name: 'Ivy', text: 'POLISH' }]); // fresh vote replaces BLAST
s = await state();
check('fresh vote first to 3: POLISH tactic replaces BLAST, blade x1.6/gift x1/sabotage x0.7',
  s.mode === 'polish' && s.modeRemainingMs > 40000 &&
  s.depthDelta.bladeMult === 1.6 && s.depthDelta.giftMult === 1 && s.depthDelta.sabotageMult === 0.7,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)}`);

// ---- 4) foam charge boundaries 59 / 60 / 99 / 100 ----
await reset();
await emit([...pumps(8, 'P'), { type: 'gift', name: 'PMed', coins: 199 }]); // 48+10=58
await emit([{ type: 'like', name: 'Liam', count: 10 }]); // +1 charge after batch
s = await pollUntil(st => st.charge === 59, 24, 250);
check('boundary setup: charge exactly 59 (8 pumps + medium gift + 10 likes), no claim yet',
  s.charge === 59 && s.foamClaims === 0 && s.totalLikes === 10, `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'New1', text: 'FOAM' }]);
check('FOAM at 59 does not claim: pumps +6 to 65, no smudge',
  r.after.charge === 65 && r.after.foamClaims === 0 && r.after.smudges === r.before.smudges,
  `charge=${r.after.charge}`);
await reset();
await emit(pumps(10, 'Q')); // exactly 60
s = await state();
check('ten pumps raise charge to exactly 60, pumpers leave no smudge, earn no XP',
  s.charge === 60 && s.smudges === 0 && !s.fanXP.Q0, `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Kira', text: 'FOAM' }]);
check('FOAM claim at exactly 60: foam cannon strips >250 dirt sync, spent, Kira 10 XP',
  r.after.foamClaims === 1 && r.after.charge === 0 &&
  r.before.dirtUnits - r.after.dirtUnits > 250 && r.after.fanXP.Kira.xp === 10,
  `dirt ${r.before.dirtUnits}->${r.after.dirtUnits}`);
await reset();
r = await emitAround(to99('R')); // 54+42+3=99, sync so ticks cannot interleave
s = r.after;
check('charge at 99 (claim-window edge), no foam flood yet, 3 large gifts queued',
  s.charge === 99 && s.overflows === 0 && s.giftQueue === 3,
  `charge=${s.charge} queue=${s.giftQueue}`);
r = await emitAround([{ type: 'comment', name: 'Wyn', text: 'FOAM' }]);
check('FOAM claim at 99: cannon strips >250 dirt sync, Wyn 10 XP, no flood',
  r.after.foamClaims === 1 && r.after.overflows === 0 && r.after.charge === 0 &&
  r.before.dirtUnits - r.after.dirtUnits > 250 && r.after.fanXP.Wyn.xp === 10,
  `dirt ${r.before.dirtUnits}->${r.after.dirtUnits}`);
await reset();
r = await emitAround(to99('S'));
check('flood setup: charge 99 sync, 3 gifts queued', r.after.charge === 99 && r.after.giftQueue === 3,
  `charge=${r.after.charge} queue=${r.after.giftQueue}`);
r = await emitAround([{ type: 'follow', name: 'Flo' }]); // +5 crosses 100
check('charge hitting 100 unspent: FOAM FLOOD, dirt floored at facade start, blade gummed, queued gifts safe',
  r.after.overflows === 1 && r.after.charge === 0 && r.after.gumActive === true &&
  r.after.giftQueue === r.before.giftQueue && r.after.giftQueue >= 2 &&
  r.after.dirtUnits > r.before.dirtUnits &&
  r.after.dirtUnits <= r.after.initialDirtUnits + 1,
  `dirt ${r.before.dirtUnits}->${r.after.dirtUnits} initial=${r.after.initialDirtUnits} queue=${r.after.giftQueue}`);
s = await pollUntil(st => st.giftQueue === 0, 48, 250);
check('queued paid gifts still apply after the flood (never dropped)',
  s.giftQueue === 0 && s.totalGifts === 3 && /^gift:rain:/.test(s.lastEvent || ''),
  `queue=${s.giftQueue} last=${s.lastEvent} phase=${s.phase}`);

// ---- 5) DUST hazard: chant, seal, cooldown, expiry ----
await reset();
await emit([...pumps(4, 'H'), // charge 24
  { type: 'comment', name: 'Hana', text: 'POLISH' },
  { type: 'comment', name: 'Hugo', text: 'POLISH' },
  { type: 'comment', name: 'Ben2', text: 'DUST' },
  { type: 'comment', name: 'Cleo3', text: 'DUST' },
  { type: 'comment', name: 'Cleo3', text: 'DUST' }]); // duplicate ignored
s = await state();
check('DUST x2 distinct (duplicate ignored): chant 2/3, no hazard, chanters no smudge/XP',
  s.chantVotes === 2 && s.hazards === 0 && s.hazardActive === false &&
  s.smudges === 0 && !s.fanXP.Ben2 && s.charge === 24,
  `chant=${s.chantVotes} charge=${s.charge}`);
await emit([{ type: 'comment', name: 'Dave2', text: 'DUST' }]); // 3rd starts it
s = await state();
check('3rd DUST starts the hazard: dust storm on, SEAL open 0/3, chant reset',
  s.hazards === 1 && s.hazardActive === true && s.seal === 0 && s.chantVotes === 0,
  `hazards=${s.hazards} seal=${s.seal}`);
await emit([{ type: 'comment', name: 'Eve3', text: 'DUST' }]);
s = await state();
check('DUST during the hazard is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'Quinn', text: 'SEAL' },
  { type: 'comment', name: 'Ben2', text: 'SEAL' },
  { type: 'comment', name: 'Ben2', text: 'SEAL' }]); // duplicate ignored
s = await state();
check('SEAL x2 distinct (duplicate ignored): storm still on at 2/3, sealers +5 XP, no smudge',
  s.hazardActive === true && s.seal === 2 && s.fanXP.Quinn.xp === 5 &&
  s.fanXP.Ben2.xp === 5 && s.smudges === 0,
  `seal=${s.seal}`);
await emit([{ type: 'comment', name: 'Cleo3', text: 'SEAL' }]); // 3rd seals
s = await state();
check('3rd SEAL seals the glass: +10 charge (24->34), hazard spent, sealer +5 XP',
  s.sealWins === 1 && s.hazardActive === false && s.seal === null &&
  s.charge === 34 && s.fanXP.Cleo3.xp === 5,
  `charge=${s.charge}`);
await emit([{ type: 'comment', name: 'Dave2', text: 'DUST' },
  { type: 'comment', name: 'Eve3', text: 'DUST' },
  { type: 'comment', name: 'Fay2', text: 'DUST' }]); // inside 20s cooldown
s = await state();
check('DUST chant inside cooldown is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
// busy screenshot on its own fresh hazard so capture time cannot eat the
// seal window asserted above
await reset();
await emit([...pumps(4, 'J'),
  { type: 'comment', name: 'Jana', text: 'POLISH' },
  { type: 'comment', name: 'Jude', text: 'POLISH' },
  { type: 'comment', name: 'Jae', text: 'DUST' },
  { type: 'comment', name: 'Jin', text: 'DUST' },
  { type: 'comment', name: 'Jo', text: 'DUST' },
  { type: 'comment', name: 'Jana', text: 'SEAL' }]);
s = await state();
const hazardChip = await page.evaluate(() => document.getElementById('d-context').textContent);
check('busy setup: dust storm on, strip chip shows SEAL 1/3 for the screenshot',
  s.hazardActive === true && s.seal === 1 && /SEAL 1\/3/.test(hazardChip), hazardChip);
await page.screenshot({ path: path.join(OUT, '109-busy.png') });
await reset();
await emit([...pumps(2, 'U'), { type: 'gift', name: 'UBig', coins: 999 }]); // 12+14=26
await emit([{ type: 'comment', name: 'Xena', text: 'DUST' },
  { type: 'comment', name: 'Yuri', text: 'DUST' },
  { type: 'comment', name: 'Zoe2', text: 'DUST' }]);
s = await state();
check('expiry setup: charge 26, dust storm incoming',
  s.charge === 26 && s.hazardActive === true && s.seal === 0,
  `charge=${s.charge}`);
s = await pollUntil(st => st.hazardWins === 1, 48, 250); // 8s counter window
check('dust expiry: bite costs charge 26->11, hazard spent, dirt floored at facade start, no seal win',
  s.hazardWins === 1 && s.sealWins === 0 && s.hazardActive === false &&
  s.charge === 11 && s.dirtUnits <= s.initialDirtUnits + 1,
  `charge=${s.charge} dirt=${s.dirtUnits}/${s.initialDirtUnits}`);

// ---- 6) GOLDEN SQUEEGEE every 5 gifts + shield vs foam flood ----
await reset();
r = await emitAround([0, 1, 2, 3, 4].map(i => ({ type: 'gift', name: 'Uma', coins: 10 })));
s = r.after;
check('5 small gifts: charge 30, GOLDEN SQUEEGEE pending, 5 gifts queued',
  s.charge === 30 && s.goldenPending === 1 && s.giftsSeen === 5 && s.giftQueue === 5,
  `charge=${s.charge} pending=${s.goldenPending} queue=${s.giftQueue}`);
r = await emitAround([{ type: 'comment', name: 'Vera', text: 'GOLD' }]);
s = r.after;
check('GOLD claims golden squeegee: shield up, polish strips >70 dirt sync, Vera 15 XP',
  s.goldClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  r.before.dirtUnits - r.after.dirtUnits > 70 && s.fanXP.Vera.xp === 15,
  `shield=${s.shield} dirt ${r.before.dirtUnits}->${r.after.dirtUnits}`);
await emit([{ type: 'comment', name: 'Wyn2', text: 'GOLD' }]); // nothing pending
s = await state();
check('GOLD with none pending is a no-op', s.goldClaims === 1 && !s.fanXP.Wyn2 && s.smudges === 0,
  `claims=${s.goldClaims}`);
r = await emitAround([
  { type: 'gift', name: 'Uma', coins: 999 }, { type: 'gift', name: 'Uma', coins: 999 },
  { type: 'gift', name: 'Uma', coins: 999 },              // +42 = 72
  { type: 'comment', name: 'VChat', text: 'shield the glass' }, // +3 = 75
  { type: 'share', name: 'VShare' },                      // +5 = 80
  { type: 'follow', name: 'VFollow' },                    // +5 = 85
  { type: 'gift', name: 'Uma', coins: 199 },              // +10 = 95
  { type: 'comment', name: 'VChat2', text: 'almost flooded' }, // +3 = 98
]);
check('shield setup: charge 98, shield up', r.after.charge === 98 && r.after.shield === true,
  `charge=${r.after.charge}`);
r = await emitAround([{ type: 'follow', name: 'Flo2' }]); // +5 crosses 100
check('foam flood: golden shield absorbs it (shield spent, dirt/gum untouched sync)',
  r.after.overflows === 1 && r.after.shield === false && r.after.shieldedPenalties === 1 &&
  r.after.charge === 0 && r.after.gumActive === false &&
  r.after.dirtUnits === r.before.dirtUnits,
  `dirt ${r.before.dirtUnits}->${r.after.dirtUnits}`);

// ---- 7) SHINE comeback: knocked back 20+, once per facade, re-arm ----
await reset();
await emit([{ type: 'gift', name: 'Wren', coins: 999 }]); // large rain
s = await pollUntil(st => st.cleanPct >= 35, 24, 250);
check('comeback setup: rain lifts facade to 35%+ clean, peak tracked, no comeback yet',
  s.cleanPct >= 35 && s.peakCleanPct >= 35 && s.comeback === null,
  `clean=${s.cleanPct} peak=${s.peakCleanPct}`);
await emit([{ type: 'comment', name: 'Wren', text: 'SAND' },
  { type: 'gift', name: 'Wren', coins: 999 }]); // steered sand storm sabotage
s = await pollUntil(st => st.comeback !== null, 32, 250);
check('sand knocks facade back 20+ points: SHINE comeback opens',
  s.comeback === 0 && s.comebackUsed === false &&
  (s.cleanPct <= s.peakCleanPct - 20 || s.facadeDirtAdded >= 250),
  `clean=${s.cleanPct} peak=${s.peakCleanPct} facadeAdded=${s.facadeDirtAdded} comeback=${s.comeback}`);
await emit([{ type: 'comment', name: 'Wren', text: 'SHINE' },
  { type: 'comment', name: 'Wren', text: 'SHINE' }, // duplicate ignored
  { type: 'comment', name: 'Ben3', text: 'SHINE' }]);
s = await state();
check('SHINE x2 distinct (duplicate ignored): comeback still open at 2/3, Ben3 +10 XP, no smudge from SHINE',
  s.comeback === 2 && s.comebackWins === 0 && s.fanXP.Ben3.xp === 10 && s.smudges === 1,
  `comeback=${s.comeback} smudges=${s.smudges}`);
r = await emitAround([{ type: 'comment', name: 'Cleo4', text: 'SHINE' }]); // 3rd shines
s = r.after;
check('3rd SHINE rinses >90 dirt sync, spent for this facade, Cleo4 +10 XP',
  s.comebackWins === 1 && s.comeback === null && s.comebackUsed === true &&
  r.before.dirtUnits - r.after.dirtUnits > 90 && s.fanXP.Cleo4.xp === 10,
  `dirt ${r.before.dirtUnits}->${r.after.dirtUnits}`);
await emit([{ type: 'comment', name: 'Dave3', text: 'SHINE' }]);
s = await state();
check('SHINE after the comeback is spent: no-op, no XP',
  s.comebackWins === 1 && s.comeback === null && !s.fanXP.Dave3,
  `wins=${s.comebackWins}`);
const facadeBefore = s.facadeNumber;
await page.evaluate(() => document.getElementById('ss-btn-new').click());
await page.waitForTimeout(300);
s = await state();
check('next facade: SHINE re-armed (comebackUsed false, peak reset)',
  s.facadeNumber === facadeBefore + 1 && s.comebackUsed === false && s.peakCleanPct < 35,
  `facade=${s.facadeNumber} used=${s.comebackUsed} peak=${s.peakCleanPct}`);
await emit([{ type: 'gift', name: 'Xan', coins: 999 }]);
s = await pollUntil(st => st.cleanPct >= 35, 24, 250);
await emit([{ type: 'comment', name: 'Xan', text: 'SAND' },
  { type: 'gift', name: 'Xan', coins: 999 }]);
s = await pollUntil(st => st.comeback !== null, 32, 250);
check('re-armed SHINE reopens when saboteurs knock the new facade back again',
  s.comeback === 0 && s.comebackUsed === false,
  `comeback=${s.comeback} clean=${s.cleanPct} peak=${s.peakCleanPct}`);

// ---- 8) XP ranks persist across reload; reset clears ----
await reset();
await emit([{ type: 'comment', name: 'Yara', text: 'POLISH' },       // +2 XP
  { type: 'share', name: 'Yara' },                                   // +3 XP
  { type: 'follow', name: 'Yara' },                                  // +5 XP
  { type: 'comment', name: 'Yara', text: 'shine on tower crew' }]);  // +1 XP = 11 -> Glass Hand
s = await state();
check('Yara earns 11 XP and ranks up to Glass Hand', s.fanXP.Yara.xp === 11 && s.fanXP.Yara.rank === 1 &&
  s.topFan.name === 'Yara' && s.topFan.rank === 'Glass Hand',
  `xp=${s.fanXP.Yara.xp} rank=${s.topFan.rank}`);
await page.reload({ waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Yara 11 XP Glass Hand on top), charge fresh',
  s.fanXP.Yara && s.fanXP.Yara.xp === 11 && s.topFan.name === 'Yara' &&
  s.topFan.rank === 'Glass Hand' && s.charge === 0,
  `top=${JSON.stringify(s.topFan)} charge=${s.charge}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('109-sky-squeegee-crew'));
check('reset clears crew XP + localStorage', s.topFan === null && stored === null,
  `stored=${stored}`);

// ---- 9) flood ----
await reset();
const flood = [];
for (let i = 0; i < 40; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: 'keep scrubbing ' + i });
for (let i = 0; i < 10; i++) flood.push({ type: 'comment', name: 'CrewA' + i, text: 'scrub crew ' + i });
flood.push({ type: 'comment', name: 'Fan0', text: 'POLISH' },
  { type: 'comment', name: 'Fan1', text: 'BLAST' },
  { type: 'comment', name: 'Fan2', text: 'DUST' },
  { type: 'comment', name: 'Fan3', text: 'DUST' },
  { type: 'gift', name: 'Fan0', coins: 10 },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'like', name: 'Fan0', count: 100 },
  { type: 'share', name: 'Fan0' },
  { type: 'follow', name: 'Fan2' });
await emit(flood);
s = await pollUntil(st => st.totalLikes === 100 && st.charge === 84, 24, 250); // like batch lands
check('flood survived, depth state sane (charge 84 after 1 foam flood, smudges capped 14, tactic 1-1, chant 2/3)',
  s.charge === 84 && s.overflows === 1 && s.smudges === 14 &&
  s.polishVotes === 1 && s.blastVotes === 1 && s.chantVotes === 2 && s.mode === null &&
  s.totalGifts === 2 && s.totalLikes === 100,
  `charge=${s.charge} smudges=${s.smudges} tactic=${s.polishVotes}-${s.blastVotes} chant=${s.chantVotes} gifts=${s.totalGifts} likes=${s.totalLikes}`);
await page.screenshot({ path: path.join(OUT, '109-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '109-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-109: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
