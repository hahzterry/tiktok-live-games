// Depth proof for 117-egg-smash: node tests/depth-117.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (WINCH crane charge claim 60-99 = queued winch ball +
// shell guard, 100 WINCH SNAP patches the egg capped at 75% HP so crack
// progress is floored and queued paid hits stay safe; LANCE/MALLET
// first-to-3 tactic vote changing spike/ball/tap damage in the queue;
// HEN chant x3 vs SHOO x3 + expiry bite; RALLY x3 weakest-hitter comeback
// once per egg, re-armed next egg; golden YOLK every 5 gifts + guard;
// Shell Crew XP ranks persisted in localStorage), hit/smash + gift tiers
// + likes/follow/share/join unchanged (depth words exact-match intercepted
// BEFORE hit/smash parsing and none is hit/smash or starts with them, so
// a depth word never strikes the egg; "winch please" is plain chat),
// 0 pageerrors, screenshots tests/screenshots/depth/117-*.png.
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
const URL1 = `http://127.0.0.1:${port}/games/117-egg-smash/?sim=1`;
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
// poll while pinging join events (no charge/XP) so the idle tap stays out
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
const pumps = (n, pfx) => Array.from({ length: n }, (_, i) => ({ type: 'comment', name: pfx + i, text: 'WINCH' }));
// charge to exactly 99 without a WINCH claim (it would claim at >=60):
// 9 pumps 54 + 3 large gifts 42 + plain chat 3
const to99 = pfx => [...pumps(9, pfx),
  { type: 'gift', name: pfx + 'Big1', coins: 999 }, { type: 'gift', name: pfx + 'Big2', coins: 999 },
  { type: 'gift', name: pfx + 'Big3', coins: 999 },
  { type: 'comment', name: pfx + 'Chat', text: 'almost there ' + pfx }];

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: hanging 32HP, charge 0, no votes/mode/hen/comeback/yolk/guard/XP, periodic hen armed',
  s.phase === 'hanging' && s.hp === 32 && s.charge === 0 && s.winchClaims === 0 &&
  s.lanceVotes === 0 && s.malletVotes === 0 && s.mode === null && s.goldenPending === 0 &&
  s.comeback === null && s.shield === false && s.chantVotes === 0 && s.topFan === null &&
  s.hazards === 0 && s.hazardInMs > 0 && s.hazardInMs <= 50000 &&
  s.depthDelta.spikeDmg === 1 && s.depthDelta.ballBonus === 0 && s.depthDelta.tapBonus === 0 &&
  s.hitQueue === 0,
  `charge=${s.charge} mode=${s.mode} hazardInMs=${s.hazardInMs}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#es-header'),
    scene: r('#es-scene'), cta: document.getElementById('es-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE 48px row, below header, above scene, scene 1453px (unchanged)',
  rects.strip.height === 48 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1452 && rects.scene.height <= 1454,
  JSON.stringify(rects));
check('CTA teaches WINCH/LANCE/MALLET', /WINCH/.test(rects.cta) && /LANCE/.test(rects.cta) && /MALLET/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '117-idle.png') });

// ---- 2) inactive depth words strike nothing; core hit/gift/likes unchanged ----
await reset();
let r = await emitAround([
  { type: 'comment', name: 'Cleo', text: 'SHOO' },
  { type: 'comment', name: 'Dan', text: 'RALLY' },
  { type: 'comment', name: 'Eve', text: 'YOLK' },
]);
s = r.after;
check('SHOO/RALLY/YOLK with nothing active: no strike, no charge/XP/guard/queue',
  s.hp === 32 && s.charge === 0 && s.shooWins === 0 && s.comebackWins === 0 &&
  s.yolkClaims === 0 && s.hitQueue === 0 && s.hitsThisEgg === 0 &&
  !s.fanXP.Cleo && !s.fanXP.Dan && !s.fanXP.Eve,
  `hp=${s.hp} charge=${s.charge} queue=${s.hitQueue}`);
r = await emitAround([{ type: 'comment', name: 'Hank', text: 'winch please' }]); // not exact-match
s = r.after;
check('"winch please" is not a command: plain chat charge +3, 1 XP, no pump/strike',
  s.charge === 3 && s.winchClaims === 0 && s.hitQueue === 0 && s.fanXP.Hank.xp === 1,
  `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Ivy', text: 'hit the egg' }]); // core prefix strike
s = r.after;
check('"hit the egg" is core spike: queued spike 1, charge +2, Ivy 2 XP',
  s.charge === 5 && s.queued.length === 1 && s.queued[0].kind === 'spike' &&
  s.queued[0].dmg === 1 && s.queued[0].name === 'Ivy' && s.fanXP.Ivy.xp === 2,
  `charge=${s.charge} queued=${JSON.stringify(s.queued)}`);
await reset();
r = await emitAround([
  { type: 'comment', name: 'Ava', text: 'hit' },
  { type: 'comment', name: 'Maya', text: 'smash' },
  { type: 'comment', name: 'Ava', text: 'smash' },   // 3s cooldown: blocked, called out
  { type: 'follow', name: 'Liam' },
  { type: 'share', name: 'Zoe' },
  { type: 'gift', name: 'Ethan', coins: 10 },        // small ball 5
  { type: 'gift', name: 'Luna', coins: 199 },        // medium ball 7
  { type: 'gift', name: 'Noah', coins: 999 },        // BIG ball 10
  { type: 'join', name: 'Gil' },
]);
s = r.after;
check('core unchanged: spike/spike/blocked/welcome/shareball/ball/ball/bigball queued exact, charge 44',
  s.blockedHits === 1 && s.charge === 44 &&
  JSON.stringify(s.queued.map(q => q.kind + ':' + q.dmg)) ===
    '["spike:1","spike:1","welcome:1","shareball:5","ball:5","ball:7","bigball:10"]' &&
  s.fanXP.Ava.xp === 2 && s.fanXP.Liam.xp === 5 && s.fanXP.Zoe.xp === 3 &&
  s.fanXP.Ethan.xp === 5 && s.fanXP.Luna.xp === 8 && s.fanXP.Noah.xp === 20 && !s.fanXP.Gil,
  `charge=${s.charge} queued=${JSON.stringify(s.queued)} blocked=${s.blockedHits}`);
await reset();
await emit([{ type: 'like', name: 'Noah', count: 100 }]); // tap + charge +10 after batch
s = await pollUntil(st => st.hp === 31 && st.hitQueue === 0, 40, 250);
check('100 likes unchanged: like tap lands (32->31 HP; window resets per tap, core behavior), charge +10',
  s.totalLikes === 100 && s.charge === 10 && s.hitsThisEgg === 1 && s.damageBy.Noah === 1 && s.likeProgress === 0,
  `likes=${s.totalLikes} charge=${s.charge} hp=${s.hp}`);

// ---- 3) LANCE/MALLET tactic vote: switchable, first to 3, queue damage real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'LANCE' },
  { type: 'comment', name: 'Ben', text: 'mallet' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'LANCE' }]);
s = await state();
check('LANCE leading 2-1 but under 3: no tactic, voters +2 XP, no charge/strike',
  s.mode === null && s.lanceVotes === 2 && s.malletVotes === 1 && s.fanXP.Ava.xp === 2 &&
  s.charge === 0 && s.hitQueue === 0 && s.depthDelta.spikeDmg === 1,
  `mode=${s.mode} votes=${s.lanceVotes}-${s.malletVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'MALLET' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'MALLET' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no tactic, no double XP',
  s.mode === null && s.lanceVotes === 1 && s.malletVotes === 2 && s.fanXP.Cleo.xp === 2,
  `votes=${s.lanceVotes}-${s.malletVotes}`);
await emit([{ type: 'comment', name: 'Dave', text: 'MALLET' }, // MALLET reaches 3
  { type: 'comment', name: 'Eve', text: 'MALLET' }]); // opens the next ballot
s = await state();
check('first to 3: MALLET tactic ~45s, ballot resets (Eve opens next), ball +2/tap +1/spike 1',
  s.mode === 'mallet' && s.modeRemainingMs > 40000 && s.lanceVotes === 0 && s.malletVotes === 1 &&
  s.depthDelta.spikeDmg === 1 && s.depthDelta.ballBonus === 2 && s.depthDelta.tapBonus === 1,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)} remain=${s.modeRemainingMs}`);
r = await emitAround([{ type: 'comment', name: 'Ava', text: 'hit' },
  { type: 'gift', name: 'Ethan', coins: 10 }, { type: 'follow', name: 'Liam' }]);
s = r.after;
check('MALLET in the queue: spike 1, small ball 5->7, welcome tap 1->2',
  JSON.stringify(s.queued.map(q => q.kind + ':' + q.dmg)) === '["spike:1","ball:7","welcome:2"]',
  JSON.stringify(s.queued));
await reset();
await emit([{ type: 'comment', name: 'Gil', text: 'LANCE' },
  { type: 'comment', name: 'Hal', text: 'LANCE' },
  { type: 'comment', name: 'Ivy', text: 'LANCE' }]);
s = await state();
check('fresh vote first to 3: LANCE tactic, spike 2/ball -2/tap +0',
  s.mode === 'lance' && s.modeRemainingMs > 40000 &&
  s.depthDelta.spikeDmg === 2 && s.depthDelta.ballBonus === -2 && s.depthDelta.tapBonus === 0,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)}`);
r = await emitAround([{ type: 'comment', name: 'Kim', text: 'hit' },
  { type: 'gift', name: 'Ethan', coins: 10 }, { type: 'gift', name: 'Noah', coins: 999 }]);
s = r.after;
check('LANCE in the queue: spike 1->2, small ball 5->3, BIG ball 10->8',
  JSON.stringify(s.queued.map(q => q.kind + ':' + q.dmg)) === '["spike:2","ball:3","bigball:8"]',
  JSON.stringify(s.queued));

// ---- 4) winch-charge boundaries 59 / 60 / 99 / 100, patch capped ----
await reset();
await emit([...pumps(9, 'P'),
  { type: 'comment', name: 'Chat1', text: 'keep cranking everyone' },
  { type: 'comment', name: 'Hit1', text: 'hit' }]); // 54+3+2=59
s = await state();
check('boundary setup: charge exactly 59 (9 pumps + chat + hit), no claim yet',
  s.charge === 59 && s.winchClaims === 0, `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'New1', text: 'WINCH' }]);
check('WINCH at 59 does not claim: pumps +6 to 65, no winch ball/guard',
  r.after.charge === 65 && r.after.winchClaims === 0 && r.after.shield === false &&
  !r.after.queued.some(q => q.kind === 'winch'),
  `charge=${r.after.charge} queued=${JSON.stringify(r.after.queued)}`);
await reset();
r = await emitAround([...pumps(10, 'Q'), { type: 'comment', name: 'Kira', text: 'WINCH' }]);
s = r.after;
check('WINCH claim at exactly 60: spent, winch ball 5 queued for Kira, guard up, pumpers no XP, Kira 10 XP',
  s.winchClaims === 1 && s.charge === 0 && s.shield === true &&
  JSON.stringify(s.queued) === '[{"name":"Kira","kind":"winch","dmg":5}]' &&
  !s.fanXP.Q0 && s.fanXP.Kira.xp === 10,
  `queued=${JSON.stringify(s.queued)} shield=${s.shield}`);
await reset();
r = await emitAround([...to99('S'), { type: 'comment', name: 'Wyn', text: 'WINCH' }]); // 99 then claim, one sync
s = r.after;
check('charge at 99 (claim-window edge) claimed before snap, 3 BIG balls still queued (paid, safe)',
  s.overflows === 0 && s.totalGifts === 3 && s.hitQueue === 4 && s.hp === 32,
  `charge=${s.charge} queue=${s.hitQueue}`);
check('WINCH claim at 99 by Wyn: winch ball queued behind the gifts, guard up, 10 XP',
  s.winchClaims === 1 && s.charge === 0 && s.shield === true &&
  s.queued[3].kind === 'winch' && s.queued[3].name === 'Wyn' && s.fanXP.Wyn.xp === 10,
  `queued=${JSON.stringify(s.queued)}`);
await reset();
await emit([{ type: 'gift', name: 'Luna', coins: 199 },    // charge 10, -7 HP
  { type: 'share', name: 'Zoe' }]);                         // charge 15, -5 HP
s = await pollUntil(st => st.hp === 20 && st.hitQueue === 0, 40, 250);
check('snap setup: ball + share landed, egg 20 HP, charge 15', s.hp === 20 && s.charge === 15,
  `hp=${s.hp} charge=${s.charge}`);
r = await emitAround([...pumps(7, 'T'),                       // +42 = 57 (pumps stop before claim window)
  { type: 'gift', name: 'TBig', coins: 999 },                 // +14 = 71
  { type: 'gift', name: 'TMed', coins: 199 },                 // +10 = 81
  { type: 'share', name: 'TShare' },                          // +5 = 86
  { type: 'follow', name: 'TFollow' },                        // +5 = 91
  { type: 'comment', name: 'TChat', text: 'crank it more' },  // +3 = 94
  { type: 'comment', name: 'TChat2', text: 'nearly bursting' }, // +3 = 97
  { type: 'comment', name: 'THit', text: 'hit' },             // +2 = 99
  { type: 'comment', name: 'TBurst', text: 'burst the winch' }, // +3 crosses 100: snap patches 20->24
  ...to99('U'),                                               // rebuild to 99 in the same sync
  { type: 'comment', name: 'UBurst', text: 'burst it again' }]); // second snap at the cap
s = r.after;
check('charge hitting 100 unspent twice: WINCH SNAP patches 20->24 then stays 24 (capped 75%, cracks kept)',
  s.overflows === 2 && s.charge === 0 && s.hp === 24 && s.phase === 'hanging',
  `hp=${s.hp} overflows=${s.overflows}`);
check('snaps never drop queued paid hits: 8 queued (2 gift balls, share, follow, spike, 3 BIG balls)',
  s.winchClaims === 0 && s.hitQueue === 8,
  `queue=${s.hitQueue} queued=${JSON.stringify(s.queued)}`);

// ---- 5) MAMA HEN hazard: chant, shoo, cooldown, expiry ----
await reset();
await emit([{ type: 'comment', name: 'Ben', text: 'HEN' },
  { type: 'comment', name: 'Cleo', text: 'HEN' },
  { type: 'comment', name: 'Cleo', text: 'HEN' }]); // duplicate ignored
s = await state();
check('HEN x2 distinct (duplicate ignored): chant 2/3, no hazard, chanters no XP/strike',
  s.chantVotes === 2 && s.hazards === 0 && s.hazardActive === false &&
  s.hitQueue === 0 && !s.fanXP.Ben,
  `chant=${s.chantVotes}`);
await emit([{ type: 'comment', name: 'Dave', text: 'HEN' }]); // 3rd starts it
s = await state();
check('3rd HEN starts the hazard: mama hen on, SHOO open 0/3, chant reset',
  s.hazards === 1 && s.hazardActive === true && s.shoo === 0 && s.chantVotes === 0,
  `hazards=${s.hazards} shoo=${s.shoo}`);
await emit([{ type: 'comment', name: 'Eve', text: 'HEN' }]);
s = await state();
check('HEN during the hazard is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'Quinn', text: 'SHOO' },
  { type: 'comment', name: 'Ben', text: 'SHOO' },
  { type: 'comment', name: 'Ben', text: 'SHOO' }]); // duplicate ignored
s = await state();
check('SHOO x2 distinct (duplicate ignored): hen still on at 2/3, Quinn 5 XP, no queue yet',
  s.hazardActive === true && s.shoo === 2 && s.fanXP.Quinn.xp === 5 && s.hitQueue === 0,
  `shoo=${s.shoo}`);
r = await emitAround([{ type: 'comment', name: 'Cleo', text: 'SHOO' }]); // 3rd clears
s = r.after;
check('3rd SHOO scares her off: +10 charge, tap queued for Cleo, hazard spent, shooers +5 XP',
  s.shooWins === 1 && s.hazardActive === false && s.shoo === null &&
  s.charge === 10 && JSON.stringify(s.queued) === '[{"name":"Cleo","kind":"tap","dmg":1}]' &&
  s.fanXP.Cleo.xp === 5,
  `charge=${s.charge} queued=${JSON.stringify(s.queued)}`);
await emit([{ type: 'comment', name: 'Dave', text: 'HEN' },
  { type: 'comment', name: 'Eve', text: 'HEN' },
  { type: 'comment', name: 'Fay', text: 'HEN' }]); // inside 15s cooldown
s = await state();
check('HEN chant inside cooldown is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await reset();
await emit([{ type: 'gift', name: 'Noah', coins: 999 },   // charge 14, -10 HP
  { type: 'share', name: 'Zoe' },                          // charge 19, -5 HP
  { type: 'follow', name: 'Liam' }]);                      // charge 24, -1 HP
s = await pollUntil(st => st.hp === 16 && st.hitQueue === 0, 40, 250);
await emit([{ type: 'comment', name: 'Xena', text: 'HEN' },
  { type: 'comment', name: 'Yuri', text: 'HEN' },
  { type: 'comment', name: 'Zoe', text: 'HEN' }]);
s = await state();
check('expiry setup: egg 16 HP, charge 24, mama hen incoming',
  s.hp === 16 && s.charge === 24 && s.hazardActive === true && s.shoo === 0,
  `hp=${s.hp} charge=${s.charge}`);
const hazardChip = await page.evaluate(() => document.getElementById('d-context').textContent);
check('hazard strip chip shows SHOO 0/3 for the screenshot', /SHOO 0\/3/.test(hazardChip), hazardChip);
await page.screenshot({ path: path.join(OUT, '117-busy.png') });
s = await pollHuman(st => st.hazardWins === 1, 12); // 8s counter window, join pings keep idle tap out
check('hen expiry: bite costs charge 24->9, egg patches 16->20 HP, hazard spent, no shoo win',
  s.hazardWins === 1 && s.shooWins === 0 && s.hazardActive === false &&
  s.charge === 9 && s.hp === 20,
  `charge=${s.charge} hp=${s.hp} hazardWins=${s.hazardWins}`);

// ---- 6) golden YOLK every 5 gifts + guard vs winch snap ----
await reset();
r = await emitAround([...[0, 1, 2, 3, 4].map(i => ({ type: 'gift', name: 'Uma', coins: 10 })),
  { type: 'comment', name: 'Vera', text: 'YOLK' }]); // one sync: gifts still queued
s = r.after;
check('5 small gifts: charge 30, YOLK dropped and claimed, gifts queued safe, no comeback yet',
  s.charge === 30 && s.giftsSeen === 5 && s.hitQueue === 6 && s.comeback === null,
  `charge=${s.charge} queue=${s.hitQueue}`);
check('YOLK by Vera: golden-yolk ball 7 queued for her, guard up, Vera 15 XP',
  s.yolkClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  s.queued[5].kind === 'yolk' && s.queued[5].dmg === 7 && s.queued[5].name === 'Vera' &&
  s.fanXP.Vera.xp === 15,
  `shield=${s.shield} queued=${JSON.stringify(s.queued)}`);
await emit([{ type: 'comment', name: 'Wyn', text: 'YOLK' }]); // nothing pending
s = await state();
check('YOLK with none pending is a no-op', s.yolkClaims === 1 && !s.fanXP.Wyn,
  `claims=${s.yolkClaims}`);
r = await emitAround([...pumps(5, 'X'),                       // 30+30 = 60 (pumps stop at claim window edge)
  { type: 'gift', name: 'XBig', coins: 999 },                // +14 = 74
  { type: 'gift', name: 'XMed', coins: 199 },                // +10 = 84
  { type: 'share', name: 'XShare' },                          // +5 = 89
  { type: 'follow', name: 'XFollow' },                        // +5 = 94
  { type: 'comment', name: 'XChat', text: 'guard the winch' }, // +3 = 97
  { type: 'comment', name: 'XChat2', text: 'snap incoming' }]); // +3 crosses 100 sync
check('winch snap: shell guard absorbs it (guard spent, egg unpatched, queued gifts safe)',
  r.after.overflows === 1 && r.after.shield === false && r.after.shieldedPenalties === 1 &&
  r.after.charge === 0 && r.after.hp === r.before.hp &&
  r.after.hitQueue === r.before.hitQueue + 4,
  `hp=${r.after.hp} queue=${r.after.hitQueue}`);

// ---- 7) RALLY comeback: weakest hitter, once per egg, re-arm ----
await reset();
await emit([{ type: 'gift', name: 'Ava', coins: 999 },     // Ava 10 damage, charge 14
  { type: 'comment', name: 'Ben', text: 'hit' }]);         // Ben 1 damage, charge 16
s = await pollUntil(st => st.hitQueue === 0 && st.comeback === 0, 40, 250);
check('Ava 10 vs Ben 1 opens the gap: RALLY comeback targets weakest Ben, x0',
  s.hp === 21 && s.comeback === 0 && s.comebackTarget === 'Ben' &&
  s.comebackUsed === false && s.comebackWins === 0 && s.phase === 'hanging',
  `hp=${s.hp} comeback=${s.comeback} target=${s.comebackTarget}`);
r = await emitAround([
  { type: 'comment', name: 'Ben', text: 'RALLY' },
  { type: 'comment', name: 'Ben', text: 'RALLY' }, // duplicate ignored
  { type: 'comment', name: 'Cleo', text: 'RALLY' }]);
s = r.after;
check('RALLY x2 distinct (duplicate ignored): comeback 2/3, voters +10 XP',
  s.comeback === 2 && s.fanXP.Ben.xp === 12 && s.fanXP.Cleo.xp === 10,
  `comeback=${s.comeback} benXP=${s.fanXP.Ben.xp}`);
r = await emitAround([{ type: 'comment', name: 'Dave', text: 'RALLY' }]); // 3rd rallies, sync
s = r.after;
check('3rd RALLY lifts Ben: rally ball 5 queued in his name, spent this egg, Dave 10 XP',
  s.comebackWins === 1 && s.comeback === null && s.comebackUsed === true &&
  JSON.stringify(s.queued) === '[{"name":"Ben","kind":"rally","dmg":5}]' &&
  s.fanXP.Dave.xp === 10,
  `queued=${JSON.stringify(s.queued)}`);
await emit([{ type: 'gift', name: 'Ava', coins: 999 }]); // rally 5 + BIG 10 land: hp 21->6, gap reopens
s = await pollUntil(st => st.hitQueue === 0 && st.hp === 6, 40, 250);
check('trailing again same egg: RALLY stays spent (once per egg)',
  s.comeback === null && s.comebackUsed === true && s.damageBy.Ava === 20 && s.damageBy.Ben === 6,
  `comeback=${s.comeback} used=${s.comebackUsed} hp=${s.hp}`);
await emit([{ type: 'gift', name: 'Ava', coins: 199 }]); // medium 7 breaks it, Ava crowned
s = await pollUntil(st => st.phase === 'ceremony', 40, 250);
check('Ava breaks the egg and is crowned (core loop intact)',
  s.breaker === 'Ava' && s.eggsBroken === 1 && s.hp === 0,
  `breaker=${s.breaker} eggsBroken=${s.eggsBroken}`);
s = await pollHuman(st => st.eggNumber === 2 && st.phase === 'hanging' && st.comebackUsed === false, 12);
check('next egg: RALLY re-armed (comebackUsed false)',
  s.eggNumber === 2 && s.phase === 'hanging' && s.comebackUsed === false && s.hp === 32,
  `egg=${s.eggNumber} phase=${s.phase} comebackUsed=${s.comebackUsed}`);
s = await pollUntil(st => st.comeback === 0, 40, 250);
check('re-armed RALLY reopens for weakest Cleo (0 damage on strip) on the new egg',
  s.comeback === 0 && s.comebackTarget === 'Cleo',
  `comeback=${s.comeback} target=${s.comebackTarget}`);

// ---- 8) XP ranks persist across reload; reset clears ----
await reset();
await emit([{ type: 'share', name: 'Yara' },               // +3 XP
  { type: 'follow', name: 'Yara' },                        // +5 XP
  { type: 'comment', name: 'Yara', text: 'hit' }]);        // +2 XP = 10 -> Tapper
s = await state();
check('Yara earns 10 XP and ranks up to Tapper', s.fanXP.Yara.xp === 10 && s.fanXP.Yara.rank === 1 &&
  s.topFan.name === 'Yara' && s.topFan.rank === 'Tapper' && s.charge === 12,
  `xp=${s.fanXP.Yara.xp} rank=${s.topFan.rank} charge=${s.charge}`);
await page.reload({ waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Yara 10 XP Tapper on top), charge fresh',
  s.fanXP.Yara && s.fanXP.Yara.xp === 10 && s.topFan.name === 'Yara' &&
  s.topFan.rank === 'Tapper' && s.charge === 0,
  `top=${JSON.stringify(s.topFan)} charge=${s.charge}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('117-egg-smash-crew'));
check('reset clears crew XP + localStorage (fresh egg)', s.topFan === null && stored === null &&
  s.charge === 0 && s.hp === 32,
  `stored=${stored}`);

// ---- 9) flood ----
await reset();
const flood = [];
for (let i = 0; i < 40; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: 'egg chat ' + i });
flood.push({ type: 'comment', name: 'Fan0', text: 'LANCE' },
  { type: 'comment', name: 'Fan1', text: 'MALLET' },
  { type: 'comment', name: 'Fan2', text: 'HEN' },
  { type: 'comment', name: 'Fan3', text: 'HEN' },
  { type: 'gift', name: 'Guard0', coins: 10 },
  { type: 'gift', name: 'Pilot0', coins: 199 },
  { type: 'like', name: 'Fan0', count: 100 },
  { type: 'share', name: 'Guard1' },
  { type: 'follow', name: 'Fan2' });
await emit(flood);
s = await pollUntil(st => st.totalLikes === 100 && st.charge === 54, 40, 250);
check('flood survived, depth state sane (charge 54 after one snap, vote 1-1, chant 2/3)',
  s.charge === 54 && s.overflows === 1 &&
  s.lanceVotes === 1 && s.malletVotes === 1 && s.chantVotes === 2 && s.mode === null &&
  s.totalGifts === 2 && s.totalLikes === 100 && s.hp <= 32,
  `charge=${s.charge} vote=${s.lanceVotes}-${s.malletVotes} chant=${s.chantVotes} gifts=${s.totalGifts} likes=${s.totalLikes} hp=${s.hp}`);
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '117-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-117: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
