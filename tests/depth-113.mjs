// Depth proof for 113-mystic-tarot: node tests/depth-113.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (AURA charge claim 60-99 = queued lift / heart stamp /
// +40 energy; 100 AURA BURST penalty floored, queue/cards/queued paid
// gifts safe; DAWN/DUSK first-to-3 mood vote affecting flip pace + dusk
// reveal energy; ECLIPSE chant x3 vs CANDLE x3 + expiry bite; STARLIGHT
// x3 queue-tail comeback once per reading, re-armed next reading; AMULET
// every 5 gifts +shield; Candle Circle XP ranks persisted in
// localStorage), 🔮/? queue join, gift jump/VIP/auto-join, likes/follow/
// share/join unchanged (depth words exact-match intercepted BEFORE the
// 🔮/? join check and none contains 🔮 or ends in ?, so a depth word
// never joins the queue; "aura?" is an ordinary ask and joins), 0
// pageerrors, screenshots tests/screenshots/depth/113-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/113-mystic-tarot/?sim=1`;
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
const pumps = (n, pfx) => Array.from({ length: n }, (_, i) => ({ type: 'comment', name: pfx + i, text: 'AURA' }));
const ask = name => ({ type: 'comment', name, text: '🔮' });
const question = (name, q) => ({ type: 'comment', name, text: q || ('what does ' + name + ' need to hear?') });
// charge to exactly 99 without an AURA claim (it would claim at >=60):
// 9 pumps 54 + 3 large gifts 42 + plain chat 3
const to99 = pfx => [...pumps(9, pfx),
  { type: 'gift', name: pfx + 'Big1', coins: 999 }, { type: 'gift', name: pfx + 'Big2', coins: 999 },
  { type: 'gift', name: pfx + 'Big3', coins: 999 },
  { type: 'comment', name: pfx + 'Chat', text: 'almost there ' + pfx }];

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: charge 0, no votes/mode/eclipse/comeback/amulet/shield/XP, periodic eclipse armed',
  s.phase === 'idle' && s.charge === 0 && s.auraClaims === 0 &&
  s.dawnVotes === 0 && s.duskVotes === 0 && s.mode === null && s.goldenPending === 0 &&
  s.comeback === null && s.shield === false && s.chantVotes === 0 && s.topFan === null &&
  s.hazards === 0 && s.hazardInMs > 0 && s.hazardInMs <= 50000 &&
  s.depthDelta.flipMult === 1 && s.depthDelta.revealEnergy === 0 &&
  s.queueLength === 0 && s.energy === 0,
  `charge=${s.charge} mode=${s.mode} hazardInMs=${s.hazardInMs}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#mt-header'),
    scene: r('#mt-scene'), cta: document.getElementById('mt-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE 48px row, below header, above scene, scene ~1404px (was 1400, not shrunk)',
  rects.strip.height === 48 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1400 && rects.scene.height <= 1408,
  JSON.stringify(rects));
check('CTA teaches AURA/DAWN/AMULET', /AURA/.test(rects.cta) && /DAWN/.test(rects.cta) && /AMULET/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '113-idle.png') });

// ---- 2) inactive depth words join nothing; core queue/gifts/etc unchanged ----
await reset();
let r = await emitAround([
  { type: 'comment', name: 'Cleo', text: 'CANDLE' },
  { type: 'comment', name: 'Dan', text: 'STARLIGHT' },
  { type: 'comment', name: 'Eve', text: 'AMULET' },
]);
s = r.after;
check('CANDLE/STARLIGHT/AMULET with nothing active: no queue join, no charge/XP/shield',
  s.queueLength === 0 && s.currentAsker === null && s.charge === 0 &&
  s.candleWins === 0 && s.comebackWins === 0 && s.amuletClaims === 0 &&
  !s.fanXP.Cleo && !s.fanXP.Dan && !s.fanXP.Eve,
  `queue=${s.queueLength} charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Hank', text: 'aura please' }]); // not exact-match
s = r.after;
check('"aura please" is not a command: plain chat charge +3, 1 XP, no join',
  s.charge === 3 && s.auraClaims === 0 && s.queueLength === 0 && s.currentAsker === null && s.fanXP.Hank.xp === 1,
  `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Ivy', text: 'aura?' }]); // ? = ordinary ask
s = r.after;
check('"aura?" is an ordinary question: joins and starts her reading, charge untouched, +2 XP',
  s.currentAsker === 'Ivy' && s.charge === 3 && s.auraClaims === 0 && s.fanXP.Ivy.xp === 2,
  `current=${s.currentAsker} charge=${s.charge}`);
await reset();
r = await emitAround([
  ask('Ava'),                                  // starts reading
  question('Ben'),                             // queues
  ask('Ben'),                                  // already queued, no dup
  { type: 'comment', name: 'Cleo', text: 'lovely table tonight' }, // plain chat +3
]);
s = r.after;
check('🔮/? queue unchanged: Ava reading, Ben queued once, plain chat charge +3, ask XP +2 each',
  s.currentAsker === 'Ava' && s.queueLength === 1 && s.queue[0] === 'Ben' &&
  s.charge === 3 && s.fanXP.Ava.xp === 2 && s.fanXP.Ben.xp === 2 && s.fanXP.Cleo.xp === 1,
  `queue=${JSON.stringify(s.queue)} charge=${s.charge}`);
await reset();
await emit([ask('Gwen'), question('Hugo'), question('Ines'),
  { type: 'gift', name: 'Ines', coins: 199 },  // medium: jump to front
  { type: 'gift', name: 'Jude', coins: 999 },  // large: front + VIP
  { type: 'gift', name: 'Kira', coins: 10 }]); // small: energy + auto-join tail
s = await pollUntil(st => st.giftQueue === 0, 24, 250);
check('gifts unchanged: medium jumps, large VIP front, small auto-joins tail, energy 30, charge 30, gift XP',
  JSON.stringify(s.queue) === JSON.stringify(['Jude', 'Ines', 'Hugo', 'Kira']) &&
  s.energy === 30 && s.charge === 30 &&
  s.fanXP.Ines.xp === 10 && s.fanXP.Jude.xp === 20 && s.fanXP.Kira.xp === 5,
  `queue=${JSON.stringify(s.queue)} energy=${s.energy} charge=${s.charge}`);
await reset();
r = await emitAround([
  { type: 'follow', name: 'Fay' },             // welcome pull starts, charge +5
  { type: 'share', name: 'Gil' },              // energy +20, charge +5
  { type: 'join', name: 'Hal' },               // welcome float only
  { type: 'comment', name: 'Ida', text: 'the candles look warm' }, // plain chat +3
]);
s = r.after;
check('follow/share/join unchanged: Fay welcome reading, Gil energy 20, Hal joins nothing, charge 13',
  s.currentAsker === 'Fay' && s.energy === 20 && s.queueLength === 0 && s.charge === 13 &&
  s.fanXP.Fay.xp === 5 && s.fanXP.Gil.xp === 3 && s.fanXP.Ida.xp === 1 && !s.fanXP.Hal,
  `current=${s.currentAsker} energy=${s.energy} charge=${s.charge}`);
await emit([{ type: 'like', name: 'Ava', count: 100 }]); // energy flare + heart stamp, charge +10
s = await pollUntil(st => st.totalLikes === 100 && st.charge === 23, 24, 250);
check('100 likes: candle flare, heart stamp on Fay, energy wraps to 20, charge +10',
  s.totalLikes === 100 && s.charge === 23 && s.candleFlares === 1 &&
  s.heartStamps === 1 && s.energy === 20,
  `likes=${s.totalLikes} charge=${s.charge} flares=${s.candleFlares} hearts=${s.heartStamps} energy=${s.energy}`);

// ---- 3) DAWN/DUSK mood vote: switchable, first to 3, deltas real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'DAWN' },
  { type: 'comment', name: 'Ben', text: 'dusk' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'DAWN' }]);
s = await state();
check('DAWN leading 2-1 but under 3: no mood, voters +2 XP, no join/charge',
  s.mode === null && s.dawnVotes === 2 && s.duskVotes === 1 && s.fanXP.Ava.xp === 2 &&
  s.charge === 0 && s.queueLength === 0 && s.currentAsker === null && s.depthDelta.flipMult === 1,
  `mode=${s.mode} votes=${s.dawnVotes}-${s.duskVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'DUSK' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'DUSK' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no mood, no double XP',
  s.mode === null && s.dawnVotes === 1 && s.duskVotes === 2 && s.fanXP.Cleo.xp === 2,
  `votes=${s.dawnVotes}-${s.duskVotes}`);
await emit([{ type: 'comment', name: 'Dave', text: 'DUSK' }, // DUSK reaches 3
  { type: 'comment', name: 'Eve', text: 'DUSK' }]); // opens the next ballot
s = await state();
check('first to 3: DUSK mood ~45s, ballot resets (Eve opens next), flip x1.7 + reveal energy 8',
  s.mode === 'dusk' && s.modeRemainingMs > 40000 && s.dawnVotes === 0 && s.duskVotes === 1 &&
  s.depthDelta.flipMult === 1.7 && s.depthDelta.revealEnergy === 8,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)} remain=${s.modeRemainingMs}`);
await emit([{ type: 'comment', name: 'Gil', text: 'DAWN' },
  { type: 'comment', name: 'Hal', text: 'DAWN' },
  { type: 'comment', name: 'Ivy', text: 'DAWN' }]); // fresh vote replaces DUSK
s = await state();
check('fresh vote first to 3: DAWN mood replaces DUSK, flip x0.55, no reveal energy',
  s.mode === 'dawn' && s.modeRemainingMs > 40000 &&
  s.depthDelta.flipMult === 0.55 && s.depthDelta.revealEnergy === 0,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)}`);
await reset();
await emit([{ type: 'comment', name: 'Mia', text: 'DUSK' },
  { type: 'comment', name: 'Noah', text: 'DUSK' },
  { type: 'comment', name: 'Opal', text: 'DUSK' }, ask('Pia')]);
s = await pollUntil(st => st.cardsRevealed >= 1 && st.energy >= 8, 40, 250);
check('DUSK mechanic real: first reveal feeds +8 candle energy',
  s.mode === 'dusk' && s.currentAsker === 'Pia' && s.cardsRevealed >= 1 && s.energy >= 8,
  `revealed=${s.cardsRevealed} energy=${s.energy}`);

// ---- 4) aura boundaries 59 / 60 / 99 / 100, claim benefits ----
await reset();
await emit([...pumps(9, 'P'), { type: 'comment', name: 'Chat1', text: 'keep the candles lit' }]); // 54+3=57
await emit([{ type: 'like', name: 'Liam', count: 20 }]); // +2 charge after batch
s = await pollUntil(st => st.charge === 59, 24, 250);
check('boundary setup: charge exactly 59 (9 pumps + chat + 20 likes), no claim yet',
  s.charge === 59 && s.auraClaims === 0, `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'New1', text: 'AURA' }]);
check('AURA at 59 does not claim: pumps +6 to 65, no join',
  r.after.charge === 65 && r.after.auraClaims === 0 &&
  r.after.queueLength === 0 && r.after.currentAsker === null,
  `charge=${r.after.charge}`);
await reset();
r = await emitAround([ask('Cur'), question('Q1'), question('Q2'), question('Q3'), question('Q4'),
  ...pumps(10, 'QA'), { type: 'comment', name: 'Q4', text: 'AURA' }]); // claim at exactly 60, sync
s = r.after;
check('AURA claim at exactly 60 by queued Q4: lifted 2 spots to #2, spent, pumpers join nobody/no XP, Q4 12 XP',
  s.auraClaims === 1 && s.charge === 0 && s.currentAsker === 'Cur' &&
  JSON.stringify(s.queue) === JSON.stringify(['Q1', 'Q4', 'Q2', 'Q3']) &&
  !s.fanXP.QA0 && s.fanXP.Q4.xp === 12,
  `queue=${JSON.stringify(s.queue)}`);
await reset();
r = await emitAround([ask('Ava'), ...pumps(10, 'R'),
  { type: 'comment', name: 'Ava', text: 'AURA' }]);
s = r.after;
check('AURA claim by current reader: heart stamp on her reading, energy untouched, Ava 12 XP',
  s.auraClaims === 1 && s.charge === 0 && s.heartStamps === 1 && s.energy === 0 &&
  s.currentAsker === 'Ava' && s.fanXP.Ava.xp === 12,
  `hearts=${s.heartStamps} energy=${s.energy}`);
await reset();
r = await emitAround([...pumps(10, 'S'), { type: 'comment', name: 'WynA', text: 'AURA' }]);
s = r.after;
check('AURA claim by sideless WynA: +40 candle energy for the table, no queue join, 10 XP',
  s.auraClaims === 1 && s.charge === 0 && s.energy === 40 &&
  s.queueLength === 0 && s.currentAsker === null && s.fanXP.WynA.xp === 10,
  `energy=${s.energy}`);
await reset();
r = await emitAround([...to99('T'), { type: 'comment', name: 'WynB', text: 'AURA' }]); // 99 then claim, one sync
s = r.after;
check('charge at 99 (claim-window edge) claimed before burst, 3 large gifts still queued (paid, safe)',
  s.overflows === 0 && s.auraClaims === 1 && s.charge === 0 && s.energy === 40 &&
  s.totalGifts === 3 && s.giftQueue === 3,
  `charge=${s.charge} giftQueue=${s.giftQueue}`);
await reset();
r = await emitAround([ask('Ruth'), question('Saul'),
  { type: 'share', name: 'Sh1' }, ...pumps(8, 'U'),
  { type: 'gift', name: 'UBig1', coins: 999 }, { type: 'gift', name: 'UBig2', coins: 999 },
  { type: 'gift', name: 'UBig3', coins: 999 },
  { type: 'comment', name: 'UChat', text: 'burst the aura' },
  { type: 'share', name: 'Sh2' }]); // charge 98, share +5 crosses 100 sync; burst floors energy at 20, share +20 lands after
check('charge hitting 100 unspent: AURA BURST energy floored at 20 (share +20 lands after = 40), queue/current/queued gifts safe',
  r.after.overflows === 1 && r.after.charge === 0 && r.after.energy === 40 &&
  r.after.currentAsker === 'Ruth' && JSON.stringify(r.after.queue) === JSON.stringify(['Saul']) &&
  r.after.giftQueue === 3 && r.after.heartStamps === 0 && r.after.auraClaims === 0,
  `energy=${r.after.energy} queue=${JSON.stringify(r.after.queue)} giftQueue=${r.after.giftQueue}`);
await reset();
r = await emitAround([...to99('V'), { type: 'comment', name: 'VChat2', text: 'burst it now' }]);
check('aura burst at energy 0: floored, nothing wiped, no reading harmed',
  r.after.overflows === 1 && r.after.charge === 0 && r.after.energy === 0 &&
  r.after.currentAsker === null && r.after.giftQueue === 3,
  `energy=${r.after.energy}`);

// ---- 5) ECLIPSE hazard: chant, candle, cooldown, expiry ----
await reset();
await emit([{ type: 'comment', name: 'Ben', text: 'ECLIPSE' },
  { type: 'comment', name: 'Cleo', text: 'ECLIPSE' },
  { type: 'comment', name: 'Cleo', text: 'ECLIPSE' }]); // duplicate ignored
s = await state();
check('ECLIPSE x2 distinct (duplicate ignored): chant 2/3, no hazard, chanters no join/XP',
  s.chantVotes === 2 && s.hazards === 0 && s.hazardActive === false &&
  s.queueLength === 0 && !s.fanXP.Ben,
  `chant=${s.chantVotes}`);
await emit([{ type: 'comment', name: 'Dave', text: 'ECLIPSE' }]); // 3rd starts it
s = await state();
check('3rd ECLIPSE starts the hazard: eclipse on, CANDLE open 0/3, chant reset',
  s.hazards === 1 && s.hazardActive === true && s.candle === 0 && s.chantVotes === 0,
  `hazards=${s.hazards} candle=${s.candle}`);
await emit([{ type: 'comment', name: 'Eve', text: 'ECLIPSE' }]);
s = await state();
check('ECLIPSE during the hazard is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'Quinn', text: 'CANDLE' },
  { type: 'comment', name: 'Ben', text: 'CANDLE' },
  { type: 'comment', name: 'Ben', text: 'CANDLE' }]); // duplicate ignored
s = await state();
check('CANDLE x2 distinct (duplicate ignored): eclipse still on at 2/3, no join from CANDLE, Quinn 5 XP',
  s.hazardActive === true && s.candle === 2 && s.queueLength === 0 && s.fanXP.Quinn.xp === 5,
  `candle=${s.candle}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'CANDLE' }]); // 3rd clears
s = await state();
check('3rd CANDLE relights the parlour: +10 charge, +15 energy, hazard spent, candles +5 XP',
  s.candleWins === 1 && s.hazardActive === false && s.candle === null &&
  s.charge === 10 && s.energy === 15 && s.fanXP.Cleo.xp === 5,
  `charge=${s.charge} energy=${s.energy}`);
await emit([{ type: 'comment', name: 'Dave', text: 'ECLIPSE' },
  { type: 'comment', name: 'Eve', text: 'ECLIPSE' },
  { type: 'comment', name: 'Fay', text: 'ECLIPSE' }]); // inside 15s cooldown
s = await state();
check('ECLIPSE chant inside cooldown is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await reset();
r = await emitAround([ask('Ava'), question('Ben'), question('Cleo'),
  { type: 'share', name: 'S1' }, { type: 'follow', name: 'Fay' },
  ...pumps(2, 'W'), { type: 'comment', name: 'Ida', text: 'dimming already' },
  { type: 'comment', name: 'Xena', text: 'ECLIPSE' },
  { type: 'comment', name: 'Yuri', text: 'ECLIPSE' },
  { type: 'comment', name: 'Zoe', text: 'ECLIPSE' }]); // charge 25, energy 20, eclipse on
s = r.after;
check('expiry setup: charge 25, energy 20, eclipse incoming, queue Ben/Cleo/Fay',
  s.charge === 25 && s.energy === 20 && s.hazardActive === true && s.candle === 0 &&
  JSON.stringify(s.queue) === JSON.stringify(['Ben', 'Cleo', 'Fay']),
  `charge=${s.charge} energy=${s.energy} queue=${JSON.stringify(s.queue)}`);
const hazardChip = await page.evaluate(() => document.getElementById('d-context').textContent);
check('hazard strip chip shows CANDLE 0/3 for the screenshot', /CANDLE 0\/3/.test(hazardChip), hazardChip);
await page.screenshot({ path: path.join(OUT, '113-busy.png') });
s = await pollUntil(st => st.hazardWins === 1, 48, 250); // 8s counter window
check('eclipse expiry: bite costs charge 25->10, energy 20->10 floored, hazard spent, no candle win',
  s.hazardWins === 1 && s.candleWins === 0 && s.hazardActive === false &&
  s.charge === 10 && s.energy === 10,
  `charge=${s.charge} energy=${s.energy} hazardWins=${s.hazardWins}`);

// ---- 6) AMULET every 5 gifts + shield vs aura burst ----
await reset();
r = await emitAround([...[0, 1, 2, 3, 4].map(i => ({ type: 'gift', name: 'Uma', coins: 10 })),
  { type: 'comment', name: 'Vera', text: 'AMULET' }]); // one sync: gifts still queued
s = r.after;
check('5 small gifts: charge 30, AMULET dropped and claimed, gifts queued safe',
  s.charge === 30 && s.giftsSeen === 5 && s.giftQueue === 5 && s.comeback === null,
  `charge=${s.charge} giftQueue=${s.giftQueue}`);
check('AMULET by Vera: amulet shield up, +25 energy, no queue join, Vera 15 XP',
  s.amuletClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  s.energy === 25 && s.queueLength === 0 && s.currentAsker === null && s.fanXP.Vera.xp === 15,
  `shield=${s.shield} energy=${s.energy}`);
await emit([{ type: 'comment', name: 'Wyn', text: 'AMULET' }]); // nothing pending
s = await state();
check('AMULET with none pending is a no-op', s.amuletClaims === 1 && !s.fanXP.Wyn,
  `claims=${s.amuletClaims}`);
r = await emitAround([{ type: 'gift', name: 'XBig1', coins: 999 }, { type: 'gift', name: 'XBig2', coins: 999 },
  { type: 'gift', name: 'XBig3', coins: 999 }, { type: 'comment', name: 'XChat', text: 'shield the table' },
  { type: 'share', name: 'XShare' }, { type: 'follow', name: 'XFollow' },
  ...[0, 1, 2, 3, 4].map(i => ({ type: 'comment', name: 'XPlain' + i, text: 'glowing ' + i }))]);
  // charge 30+42+3+5+5+15 crosses 100 sync, no AURA claim window; energy 25+20=45
check('aura burst: amulet shield absorbs it (shield spent, energy only +20 share, queued gifts safe)',
  r.after.overflows === 1 && r.after.shield === false && r.after.shieldedPenalties === 1 &&
  r.after.charge === 0 && r.after.energy === r.before.energy + 20 && r.after.giftQueue === r.before.giftQueue + 3,
  `energy=${r.after.energy} giftQueue=${r.after.giftQueue}`);

// ---- 7) STARLIGHT comeback: queue tail, once per reading, re-arm ----
await reset();
r = await emitAround([ask('Cur'), question('Q1'), question('Q2'), question('Q3'), question('Q4'),
  { type: 'comment', name: 'Ben', text: 'STARLIGHT' },
  { type: 'comment', name: 'Ben', text: 'STARLIGHT' }, // duplicate ignored
  { type: 'comment', name: 'Cleo', text: 'STARLIGHT' }]);
s = r.after;
check('4 waiting: STARLIGHT comeback opens targeting tail Q4, x2 distinct (duplicate ignored)',
  s.comeback === 2 && s.comebackTarget === 'Q4' && s.comebackUsed === false &&
  s.comebackWins === 0 && s.fanXP.Cleo.xp === 10 &&
  JSON.stringify(s.queue) === JSON.stringify(['Q1', 'Q2', 'Q3', 'Q4']),
  `comeback=${s.comeback} target=${s.comebackTarget} queue=${JSON.stringify(s.queue)}`);
r = await emitAround([{ type: 'comment', name: 'Dave', text: 'STARLIGHT' }]); // 3rd lifts, sync
s = r.after;
check('3rd STARLIGHT lifts tail Q4 up 2 spots to #2, spent this reading, Dave joins nothing',
  s.comebackWins === 1 && s.comeback === null && s.comebackUsed === true &&
  JSON.stringify(s.queue) === JSON.stringify(['Q1', 'Q4', 'Q2', 'Q3']) &&
  s.fanXP.Dave.xp === 10 && s.currentAsker === 'Cur',
  `queue=${JSON.stringify(s.queue)}`);
r = await emitAround([question('Q5'), question('Q6')]); // queue grows again, same reading
check('tail waiting again same reading: STARLIGHT stays spent (once per reading)',
  r.after.queueLength === 6 && r.after.comeback === null && r.after.comebackUsed === true,
  `queue=${r.after.queueLength} comeback=${r.after.comeback} used=${r.after.comebackUsed}`);
s = await pollUntil(st => st.readingsDone >= 1 && st.comebackUsed === false && st.comeback !== null, 80, 250);
check('next reading: STARLIGHT re-armed and reopened for the new queue tail',
  s.readingsDone >= 1 && s.comebackUsed === false && s.comeback !== null &&
  s.comebackTarget === s.queue[s.queue.length - 1],
  `done=${s.readingsDone} comeback=${s.comeback} target=${s.comebackTarget} queue=${JSON.stringify(s.queue)}`);

// ---- 8) XP ranks persist across reload; reset clears ----
await reset();
await emit([ask('Yara'),                        // +2 XP, reading starts
  { type: 'share', name: 'Yara' },              // +3 XP
  { type: 'follow', name: 'Yara' }]);           // +5 XP = 10 -> Candle Keeper
s = await state();
check('Yara earns 10 XP and ranks up to Candle Keeper', s.fanXP.Yara.xp === 10 && s.fanXP.Yara.rank === 1 &&
  s.topFan.name === 'Yara' && s.topFan.rank === 'Candle Keeper',
  `xp=${s.fanXP.Yara.xp} rank=${s.topFan.rank}`);
await page.reload({ waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Yara 10 XP Candle Keeper on top), charge fresh',
  s.fanXP.Yara && s.fanXP.Yara.xp === 10 && s.topFan.name === 'Yara' &&
  s.topFan.rank === 'Candle Keeper' && s.charge === 0,
  `top=${JSON.stringify(s.topFan)} charge=${s.charge}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('113-mystic-tarot-crew'));
check('reset clears crew XP + localStorage (fresh table)', s.topFan === null && stored === null &&
  s.charge === 0 && s.queueLength === 0 && s.readingsDone === 0,
  `stored=${stored}`);

// ---- 9) flood ----
await reset();
const flood = [];
for (let i = 0; i < 40; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: 'lovely reading ' + i });
for (let i = 0; i < 5; i++) flood.push(question('Asker' + i));
flood.push({ type: 'comment', name: 'Fan0', text: 'DAWN' },
  { type: 'comment', name: 'Fan1', text: 'DUSK' },
  { type: 'comment', name: 'Fan2', text: 'ECLIPSE' },
  { type: 'comment', name: 'Fan3', text: 'ECLIPSE' },
  { type: 'gift', name: 'Asker0', coins: 10 },
  { type: 'gift', name: 'Fan4', coins: 199 },
  { type: 'like', name: 'Fan0', count: 100 },
  { type: 'share', name: 'Fan5' },
  { type: 'follow', name: 'Fan6' });
await emit(flood);
s = await pollUntil(st => st.totalLikes === 100 && st.giftQueue === 0, 40, 250);
check('flood survived, depth state sane (charge in range, queue held, mood 1-1, chant 2/3)',
  s.charge >= 0 && s.charge <= 99 && s.queueLength >= 4 &&
  s.dawnVotes === 1 && s.duskVotes === 1 && s.chantVotes === 2 && s.mode === null &&
  s.totalGifts === 2 && s.totalLikes === 100,
  `charge=${s.charge} queue=${s.queueLength} mood=${s.dawnVotes}-${s.duskVotes} chant=${s.chantVotes} gifts=${s.totalGifts} likes=${s.totalLikes}`);
await page.screenshot({ path: path.join(OUT, '113-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '113-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-113: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
