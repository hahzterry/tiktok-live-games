// Depth proof for 107-ai-girl: node tests/depth-107.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (sparkle CHARM claim 60-99 = heart burst + claimer check
// to front of free queue / granted charm check, paid FIFO untouched, 100
// awkward silence likes-to-kiss halved floored + pending kiss lost, tally
// safe; SWEET/SASSY first-to-3 tone vote with real reply-tone + charge
// deltas; GLITCH chant x3 vs REBOOT x3 + expiry bite; BOOST x3 comeback
// lifting back-of-free-queue waiter, once per ceremony cycle, re-armed at
// ceremony; GOLDEN ROSE every 5 gifts +shield; Admirer XP ranks persisted),
// normal gift-check FIFO (paid before free, VIP), check-me, follow/share/
// join unchanged, verdict chance-only (weight untouched, types+nots=checks),
// depth words exact-match intercepted before chat strip / check-me / replies
// (never spoken, no speech queued, no check triggered), 0 pageerrors,
// screenshots tests/screenshots/depth/107-*.png. Exact accounting uses sync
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
const URL1 = `http://127.0.0.1:${port}/games/107-ai-girl/?sim=1`;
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
async function pollCaption(needle, maxTicks = 60) {
  let cap = '';
  for (let i = 0; i < maxTicks; i++) {
    cap = await page.evaluate(() => document.getElementById('ag-caption-text').textContent);
    if (cap.includes(needle)) break;
    await page.waitForTimeout(200);
  }
  return cap;
}
const emitAround = evs => page.evaluate((list) => {
  const before = window.__tiklive.state();
  for (const e of list) window.TikLive.emit({ ...e, viewer: { name: e.name, photoUrl: '' } });
  return { before, after: window.__tiklive.state() };
}, evs);
const pumps = (n, pfx) => Array.from({ length: n }, (_, i) => ({ type: 'comment', name: pfx + i, text: 'CHARM' }));

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: sparkle 0, no votes/mode/glitch/comeback/rose/shield/XP, periodic glitch armed, verdict weight 0.5',
  s.phase === 'idle' && s.charge === 0 && s.charmClaims === 0 &&
  s.sweetVotes === 0 && s.sassyVotes === 0 && s.mode === null && s.goldenPending === 0 &&
  s.comeback === null && s.shield === false && s.chantVotes === 0 && s.topFan === null &&
  s.hazards === 0 && s.hazardInMs > 0 && s.hazardInMs <= 50000 &&
  s.verdictTypeWeight === 0.5 && s.types === 0 && s.nots === 0 && s.checks === 0,
  `charge=${s.charge} mode=${s.mode} hazardInMs=${s.hazardInMs}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#ag-header'),
    scene: r('#ag-scene'), cta: document.getElementById('ag-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE 48px row, below header, above scene, scene 1458px (unchanged)',
  rects.strip.height === 48 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1457 && rects.scene.height <= 1459,
  JSON.stringify(rects));
check('CTA teaches CHARM/REBOOT/BOOST/ROSE',
  /CHARM/.test(rects.cta) && /REBOOT/.test(rects.cta) && /BOOST/.test(rects.cta) && /ROSE/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '107-idle.png') });

// ---- 2) inactive depth words: never spoken, no chat strip, no check ----
await reset();
let r = await emitAround([
  { type: 'comment', name: 'Cleo', text: 'REBOOT' },
  { type: 'comment', name: 'Dan', text: 'BOOST' },
  { type: 'comment', name: 'Eve', text: 'ROSE' },
]);
s = r.after;
const feedText = await page.evaluate(() => document.getElementById('ag-feed').textContent +
  '|' + document.getElementById('ag-caption-text').textContent);
check('REBOOT/BOOST/ROSE with nothing active: no speech, no queue/check, no sparkle/XP/shield',
  s.linesSpoken === r.before.linesSpoken && s.speechQueue === 0 &&
  s.queue === 0 && s.freeQueue === 0 && s.current === null && s.charge === 0 &&
  s.rebootWins === 0 && s.comebackWins === 0 && s.roseClaims === 0 &&
  !s.fanXP.Cleo && !s.fanXP.Dan && !s.fanXP.Eve,
  `lines ${r.before.linesSpoken}->${s.linesSpoken} charge=${s.charge}`);
check('depth words never enter chat strip or caption as comment/reply',
  !/💬 (Cleo|Dan|Eve):/.test(feedText) && !/REBOOT|BOOST|ROSE/.test(feedText.split('|')[1]),
  feedText.slice(0, 120));
r = await emitAround([{ type: 'comment', name: 'Hank', text: 'CHARM please' }]); // not exact-match
s = r.after;
check('"CHARM please" is not a command: plain chat sparkle +3, 1 XP, reply spoken, no claim/check',
  s.charge === 3 && s.charmClaims === 0 && s.freeQueue === 0 && s.current === null &&
  s.fanXP.Hank.xp === 1 && (s.linesSpoken > r.before.linesSpoken || s.speechQueue > 0),
  `charge=${s.charge} lines=${s.linesSpoken}`);

// ---- 3) normal loop exact: gift FIFO paid-first, VIP, check-me, welcomes ----
await reset();
r = await emitAround([
  { type: 'comment', name: 'Maya', text: 'hi Mia!' },   // chat +3
  { type: 'gift', name: 'Ava', coins: 10 },             // check starts, sparkle +6
  { type: 'comment', name: 'Liam', text: 'check me' },  // free queue, +3
  { type: 'gift', name: 'Noah', coins: 999 },           // VIP queued paid, +14
  { type: 'follow', name: 'Zoe' },                      // +5
  { type: 'share', name: 'Ethan' },                     // +5
  { type: 'join', name: 'Fay' },                        // batched greeting only
]);
s = r.after;
check('gift/check-me/VIP/follow/share/join unchanged: sparkle 36 exact, Ava checking, Noah paid-queued, Liam free',
  s.phase === 'checking' && s.current === 'Ava' &&
  JSON.stringify(s.queueNames) === '["Noah"]' &&
  JSON.stringify(s.freeQueueNames) === '["Liam"]' &&
  s.charge === 36 && s.giftsSeen === 2 && s.totalGifts === 2 &&
  s.fanXP.Ava.xp === 5 && s.fanXP.Liam.xp === 2 && s.fanXP.Noah.xp === 20 &&
  s.fanXP.Zoe.xp === 3 && s.fanXP.Ethan.xp === 3 && !s.fanXP.Fay,
  `charge=${s.charge} current=${s.current} queue=${JSON.stringify(s.queueNames)} free=${JSON.stringify(s.freeQueueNames)}`);
s = await pollUntil(st => st.checks >= 1, 48, 250);
check('first verdict delivered chance-only: types+nots=checks=1, streak 1',
  s.checks === 1 && s.types + s.nots === 1 && s.streak === 1 && s.verdictTypeWeight === 0.5,
  `types=${s.types} nots=${s.nots} streak=${s.streak}`);
s = await pollUntil(st => st.current === 'Noah' || st.checks >= 2, 48, 250);
check('paid VIP check goes before free Liam (paid-first FIFO preserved)',
  (s.current === 'Noah' || s.vipChecks >= 1) && s.freeQueueNames.includes('Liam'),
  `current=${s.current} checks=${s.checks} free=${JSON.stringify(s.freeQueueNames)}`);
s = await pollUntil(st => st.checks >= 3, 80, 250);
check('free check delivered third: checks 3, freeChecks 1, vipChecks 1, tally sums to checks',
  s.checks >= 3 && s.freeChecks === 1 && s.vipChecks === 1 && s.types + s.nots === s.checks,
  `checks=${s.checks} free=${s.freeChecks} vip=${s.vipChecks} tally=${s.types}+${s.nots}`);

// ---- 4) SWEET/SASSY tone vote: switchable, first to 3, real deltas ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'SWEET' },
  { type: 'comment', name: 'Ben', text: 'sassy' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'SWEET' }]);
s = await state();
check('SWEET leading 2-1 but under 3: no tone, voters +2 XP, no sparkle/check/speech',
  s.mode === null && s.sweetVotes === 2 && s.sassyVotes === 1 && s.fanXP.Ava.xp === 2 &&
  s.charge === 0 && s.freeQueue === 0 && s.speechQueue === 0,
  `mode=${s.mode} votes=${s.sweetVotes}-${s.sassyVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'SASSY' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'SASSY' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no tone, no double XP',
  s.mode === null && s.sweetVotes === 1 && s.sassyVotes === 2 && s.fanXP.Cleo.xp === 2,
  `votes=${s.sweetVotes}-${s.sassyVotes}`);
await emit([{ type: 'comment', name: 'Dave', text: 'SASSY' }, // SASSY reaches 3
  { type: 'comment', name: 'Eve', text: 'SASSY' }]); // opens the next ballot
s = await state();
check('first to 3: SASSY tone ~45s, ballot resets (Eve opens next)',
  s.mode === 'sassy' && s.modeRemainingMs > 40000 && s.sweetVotes === 0 && s.sassyVotes === 1,
  `mode=${s.mode} remain=${s.modeRemainingMs}`);
r = await emitAround([{ type: 'share', name: 'Fay' }]);
check('SASSY share charges sparkle double (+10), +3 XP',
  r.after.charge === 10 && r.after.fanXP.Fay.xp === 3, `charge=${r.after.charge}`);
await emit([{ type: 'comment', name: 'Gil', text: 'hi Mia' }]); // chat +3 = 13
const sassyCap = await pollCaption('Bold of you');
s = await state();
check('SASSY template reply is bold-but-kind (caption), sparkle 13 exact',
  sassyCap.includes('Bold of you') && s.charge === 13,
  `caption="${sassyCap}" charge=${s.charge}`);
await emit([{ type: 'comment', name: 'Hal', text: 'SWEET' },
  { type: 'comment', name: 'Ivy', text: 'SWEET' },
  { type: 'comment', name: 'Jay', text: 'SWEET' }]); // fresh vote replaces SASSY
s = await state();
check('fresh vote first to 3: SWEET tone replaces SASSY',
  s.mode === 'sweet' && s.modeRemainingMs > 40000, `mode=${s.mode}`);
await emit([{ type: 'like', name: 'Ava', count: 200 }]); // sweet likes double: +20
s = await pollUntil(st => st.charge === 33, 24, 250);
check('SWEET 200 likes charge sparkle double (+20 to 33), kiss pending/earned',
  s.totalLikes === 200 && s.charge === 33 && (s.pendingKiss || s.kisses >= 1),
  `likes=${s.totalLikes} charge=${s.charge} kisses=${s.kisses}`);
await emit([{ type: 'comment', name: 'Kim', text: 'hello Mia' }]);
const sweetCap = await pollCaption('so sweet');
check('SWEET template reply is sugary (caption)', sweetCap.includes('so sweet'),
  `caption="${sweetCap}"`);

// ---- 5) sparkle boundaries 59 / 60 / 99 / 100 ----
await reset();
await emit([...pumps(9, 'P'), { type: 'comment', name: 'Chat1', text: 'keep sparkling' }]); // 54+3=57
await emit([{ type: 'like', name: 'Liam', count: 40 }]); // +2 after batch
s = await pollUntil(st => st.charge === 59, 24, 250);
check('boundary setup: sparkle exactly 59 (9 pumps + chat + 40 likes), no claim yet',
  s.charge === 59 && s.charmClaims === 0, `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'New1', text: 'CHARM' }]);
check('CHARM at 59 does not claim: pumps +6 to 65, no check granted',
  r.after.charge === 65 && r.after.charmClaims === 0 && r.after.freeQueue === 0,
  `charge=${r.after.charge}`);
await reset();
await emit(pumps(10, 'Q')); // exactly 60
s = await state();
check('ten pumps raise sparkle to exactly 60, pumpers earn no XP, no checks',
  s.charge === 60 && s.freeQueue === 0 && s.current === null && !s.fanXP.Q0,
  `charge=${s.charge}`);
await reset();
r = await emitAround([
  { type: 'gift', name: 'Ava', coins: 10 },             // checking, +6
  { type: 'comment', name: 'Liam', text: 'check me' },  // free [Liam], +3
  { type: 'comment', name: 'Zoe', text: 'check me' },   // free [Liam,Zoe], +3
  ...pumps(8, 'R'),                                     // +48 = 60
]);
check('claim setup: sparkle 60, Ava checking, free queue [Liam,Zoe]',
  r.after.charge === 60 && r.after.current === 'Ava' &&
  JSON.stringify(r.after.freeQueueNames) === '["Liam","Zoe"]',
  `charge=${r.after.charge} free=${JSON.stringify(r.after.freeQueueNames)}`);
r = await emitAround([{ type: 'comment', name: 'Zoe', text: 'CHARM' }]);
check('CHARM claim at exactly 60: Zoe free check jumps to front, paid current untouched, spent, 12 XP total',
  r.after.charmClaims === 1 && r.after.charge === 0 && r.after.current === 'Ava' &&
  JSON.stringify(r.after.freeQueueNames) === '["Zoe","Liam"]' &&
  r.after.fanXP.Zoe.xp === 12 && r.after.overflows === 0,
  `free=${JSON.stringify(r.after.freeQueueNames)} charge=${r.after.charge}`);
await reset();
r = await emitAround([...pumps(9, 'S'),
  { type: 'gift', name: 'SBig1', coins: 999 }, { type: 'gift', name: 'SBig2', coins: 999 },
  { type: 'gift', name: 'SBig3', coins: 999 },
  { type: 'comment', name: 'SChat', text: 'almost there' }]); // 54+42+3=99 sync
s = r.after;
check('sparkle at 99 (claim-window edge), no awkward silence yet, VIP checks queued FIFO',
  s.charge === 99 && s.overflows === 0 && s.current === 'SBig1' &&
  JSON.stringify(s.queueNames) === '["SBig2","SBig3"]',
  `charge=${s.charge} queue=${JSON.stringify(s.queueNames)}`);
r = await emitAround([{ type: 'comment', name: 'Wyn', text: 'CHARM' }]);
check('CHARM claim at 99: granted charm free check at front, sparkle spent, no overflow, 10 XP',
  r.after.charmClaims === 1 && r.after.overflows === 0 && r.after.charge === 0 &&
  JSON.stringify(r.after.freeQueueNames) === '["Wyn"]' && r.after.fanXP.Wyn.xp === 10,
  `free=${JSON.stringify(r.after.freeQueueNames)} charge=${r.after.charge}`);
await reset();
await emit([{ type: 'like', name: 'Liam', count: 150 }]); // remainder 150, sparkle +7
s = await pollUntil(st => st.charge === 7 && st.likeRemainder === 150, 24, 250);
check('awkward-silence setup: 150 likes-to-kiss banked, sparkle 7, no kiss pending',
  s.likeRemainder === 150 && s.charge === 7 && s.pendingKiss === false,
  `remainder=${s.likeRemainder} charge=${s.charge}`);
r = await emitAround([...pumps(9, 'T'),                    // +54 = 61
  { type: 'gift', name: 'TBig1', coins: 999 },             // +14 = 75
  { type: 'gift', name: 'TBig2', coins: 999 },             // +14 = 89
  { type: 'comment', name: 'TChat', text: 'so close' },    // +3 = 92
  { type: 'comment', name: 'TChat2', text: 'nearly there' }, // +3 = 95
  { type: 'comment', name: 'TChat3', text: 'sparkle sparkle' }]); // +3 = 98, still under
check('pre-overflow sparkle 98 sync, tally untouched',
  r.after.charge === 98 && r.after.overflows === 0 && r.after.types + r.after.nots === r.after.checks,
  `charge=${r.after.charge}`);
r = await emitAround([{ type: 'comment', name: 'TChat4', text: 'one more sparkle' }]); // +3 crosses 100
check('sparkle hitting 100 unspent: AWKWARD SILENCE, likes-to-kiss 150->75 floored, tally/verdicts safe',
  r.after.overflows === 1 && r.after.charge === 0 && r.after.likeRemainder === 75 &&
  r.after.pendingKiss === false && r.after.types + r.after.nots === r.after.checks &&
  r.after.charmClaims === 0,
  `remainder=${r.after.likeRemainder} charge=${r.after.charge}`);

// ---- 6) GLITCH hazard: chant, reboot, cooldown, expiry ----
await reset();
await emit([{ type: 'gift', name: 'Ava', coins: 10 },
  { type: 'comment', name: 'Ben', text: 'GLITCH' },
  { type: 'comment', name: 'Cleo', text: 'GLITCH' },
  { type: 'comment', name: 'Cleo', text: 'GLITCH' }]); // duplicate ignored
s = await state();
check('GLITCH x2 distinct (duplicate ignored): chant 2/3, no hazard, chanters no XP/check',
  s.chantVotes === 2 && s.hazards === 0 && s.hazardActive === false &&
  s.charge === 6 && !s.fanXP.Ben && s.freeQueue === 0,
  `chant=${s.chantVotes} charge=${s.charge}`);
const hazardChip = await page.evaluate(() => document.getElementById('d-context').textContent);
check('chant strip chip shows GLITCH 2/3 for the screenshot', /GLITCH 2\/3/.test(hazardChip), hazardChip);
await page.screenshot({ path: path.join(OUT, '107-busy.png') });
await emit([{ type: 'comment', name: 'Dave', text: 'GLITCH' }]); // 3rd starts it
s = await state();
check('3rd GLITCH starts the hazard: wifi frozen, REBOOT open 0/3, chant reset',
  s.hazards === 1 && s.hazardActive === true && s.reboot === 0 && s.chantVotes === 0,
  `hazards=${s.hazards} reboot=${s.reboot}`);
await emit([{ type: 'comment', name: 'Eve', text: 'GLITCH' }]);
s = await state();
check('GLITCH during the hazard is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'Ava', text: 'REBOOT' },
  { type: 'comment', name: 'Ben', text: 'REBOOT' },
  { type: 'comment', name: 'Ben', text: 'REBOOT' }]); // duplicate ignored
s = await state();
check('REBOOT x2 distinct (duplicate ignored): glitch still on at 2/3, Ava 10 XP (gift+reboot)',
  s.hazardActive === true && s.reboot === 2 && s.fanXP.Ava.xp === 10 && s.fanXP.Ben.xp === 5,
  `reboot=${s.reboot} avaXP=${s.fanXP.Ava.xp}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'REBOOT' }]); // 3rd fixes it
s = await state();
check('3rd REBOOT fixes the wifi: +10 sparkle (6->16), hazard spent, rebooters +5 XP',
  s.rebootWins === 1 && s.hazardActive === false && s.reboot === null &&
  s.charge === 16 && s.fanXP.Cleo.xp === 5,
  `charge=${s.charge}`);
await emit([{ type: 'comment', name: 'Dave', text: 'GLITCH' },
  { type: 'comment', name: 'Eve', text: 'GLITCH' },
  { type: 'comment', name: 'Fay', text: 'GLITCH' }]); // inside 20s cooldown
s = await state();
check('GLITCH chant inside cooldown is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await reset();
await emit([...pumps(4, 'U'),
  { type: 'comment', name: 'UChat', text: 'wifi is wobbling' }]); // 24+3=27
await emit([{ type: 'comment', name: 'Xena', text: 'GLITCH' },
  { type: 'comment', name: 'Yuri', text: 'GLITCH' },
  { type: 'comment', name: 'Zoe', text: 'GLITCH' }]);
s = await state();
check('expiry setup: sparkle 27, glitch incoming',
  s.charge === 27 && s.hazardActive === true && s.reboot === 0, `charge=${s.charge}`);
s = await pollUntil(st => st.hazardWins === 1, 48, 250); // 8s counter window
check('glitch expiry: bite costs sparkle 27->12, hazard spent, no reboot win',
  s.hazardWins === 1 && s.rebootWins === 0 && s.hazardActive === false && s.charge === 12,
  `charge=${s.charge} hazardWins=${s.hazardWins}`);

// ---- 7) GOLDEN ROSE every 5 gifts + shield vs awkward silence ----
await reset();
await emit([{ type: 'like', name: 'Liam', count: 150 }]); // remainder 150, sparkle +7
s = await pollUntil(st => st.charge === 7 && st.likeRemainder === 150, 24, 250);
r = await emitAround([0, 1, 2, 3, 4].map(i => ({ type: 'gift', name: 'G' + i, coins: 10 })));
s = r.after;
check('5 small gifts: sparkle 37, GOLDEN ROSE pending, checks FIFO queued',
  s.charge === 37 && s.goldenPending === 1 && s.giftsSeen === 5 &&
  s.current === 'G0' && s.queue === 4,
  `charge=${s.charge} pending=${s.goldenPending} queue=${s.queue}`);
r = await emitAround([{ type: 'comment', name: 'Vic', text: 'ROSE' }]);
s = r.after;
check('ROSE claims golden rose: shield up, Vic 15 XP, paid FIFO untouched',
  s.roseClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  s.fanXP.Vic.xp === 15 && s.current === 'G0' && s.queue === 4,
  `shield=${s.shield} queue=${s.queue}`);
await emit([{ type: 'comment', name: 'Wyn', text: 'ROSE' }]); // nothing pending
s = await state();
check('ROSE with none pending is a no-op', s.roseClaims === 1 && !s.fanXP.Wyn,
  `claims=${s.roseClaims}`);
r = await emitAround(Array.from({ length: 19 }, (_, i) =>
  ({ type: 'comment', name: 'VChat' + i, text: 'shield the sparkle ' + i }))); // 37+57=94
check('shield setup: sparkle 94, shield up, 150 likes-to-kiss banked',
  r.after.charge === 94 && r.after.shield === true && r.after.likeRemainder === 150,
  `charge=${r.after.charge}`);
r = await emitAround([{ type: 'comment', name: 'VChat19', text: 'almost full' },
  { type: 'comment', name: 'VChat20', text: 'one too many' }]); // +3+3 hits 100
check('awkward silence: golden shield absorbs it (shield spent, kiss progress untouched)',
  r.after.overflows === 1 && r.after.shield === false && r.after.shieldedPenalties === 1 &&
  r.after.charge === 0 && r.after.likeRemainder === 150 && r.after.pendingKiss === false,
  `remainder=${r.after.likeRemainder} charge=${r.after.charge}`);

// ---- 8) BOOST comeback: back-of-free-queue, once per ceremony cycle ----
await reset();
await emit([{ type: 'gift', name: 'Ava', coins: 10 },              // checking
  { type: 'comment', name: 'Liam', text: 'check me' },
  { type: 'comment', name: 'Zoe', text: 'check me' },
  { type: 'comment', name: 'Nina', text: 'check me' },             // free back
  { type: 'gift', name: 'Noah', coins: 10 }]);                     // paid queued, total 4
s = await pollUntil(st => st.comeback === 0, 24, 250);
check('4+ waiting: BOOST comeback opens for back-of-free-queue Nina',
  s.comeback === 0 && s.comebackTarget === 'Nina' && s.comebackUsed === false &&
  JSON.stringify(s.freeQueueNames) === '["Liam","Zoe","Nina"]' &&
  JSON.stringify(s.queueNames) === '["Noah"]',
  `target=${s.comebackTarget} free=${JSON.stringify(s.freeQueueNames)}`);
await emit([{ type: 'comment', name: 'Ava', text: 'BOOST' },
  { type: 'comment', name: 'Ava', text: 'BOOST' }, // duplicate ignored
  { type: 'comment', name: 'Ben', text: 'BOOST' }]);
s = await state();
check('BOOST x2 distinct (duplicate ignored): comeback open at 2/3, Ava 15 XP (gift+boost)',
  s.comeback === 2 && s.comebackWins === 0 && s.fanXP.Ava.xp === 15,
  `comeback=${s.comeback} avaXP=${s.fanXP.Ava.xp}`);
r = await emitAround([{ type: 'comment', name: 'Cleo', text: 'BOOST' }]); // 3rd boosts
s = r.after;
check('3rd BOOST lifts Nina to front of free queue, paid Noah untouched, spent this cycle',
  s.comebackWins === 1 && s.comeback === null && s.comebackUsed === true &&
  JSON.stringify(s.freeQueueNames) === '["Nina","Liam","Zoe"]' &&
  JSON.stringify(s.queueNames) === '["Noah"]' && s.fanXP.Cleo.xp === 10,
  `free=${JSON.stringify(s.freeQueueNames)} paid=${JSON.stringify(s.queueNames)}`);
s = await pollUntil(st => st.ceremonies >= 1, 160, 250); // 4 checks -> ceremony
check('type-of-the-hour ceremony re-arms BOOST (comebackUsed false), tally sums to checks',
  s.ceremonies >= 1 && s.comebackUsed === false && s.types + s.nots === s.checks,
  `ceremonies=${s.ceremonies} checks=${s.checks} tally=${s.types}+${s.nots}`);
await emit([{ type: 'comment', name: 'Omar', text: 'check me' },
  { type: 'comment', name: 'Pam', text: 'check me' },
  { type: 'comment', name: 'Quinn', text: 'check me' },
  { type: 'gift', name: 'Ruth', coins: 10 }]);
s = await pollUntil(st => st.comeback === 0, 40, 250);
check('re-armed BOOST reopens for the new back-of-free-queue waiter',
  s.comeback === 0 && s.comebackTarget === s.freeQueueNames[s.freeQueueNames.length - 1],
  `target=${s.comebackTarget} free=${JSON.stringify(s.freeQueueNames)}`);

// ---- 9) XP ranks persist across reload; reset clears ----
await reset();
await emit([{ type: 'gift', name: 'Ava', coins: 10 },       // +5 XP
  { type: 'comment', name: 'Ava', text: 'SWEET' },          // +2 XP
  { type: 'share', name: 'Ava' }]);                         // +3 XP = 10 -> Regular
s = await state();
check('Ava earns 10 XP and ranks up to Regular', s.fanXP.Ava.xp === 10 && s.fanXP.Ava.rank === 1 &&
  s.topFan.name === 'Ava' && s.topFan.rank === 'Regular',
  `xp=${s.fanXP.Ava.xp} rank=${s.topFan.rank}`);
await page.reload({ waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: admirer XP restored from localStorage (Ava 10 XP Regular on top), sparkle fresh',
  s.fanXP.Ava && s.fanXP.Ava.xp === 10 && s.topFan.name === 'Ava' &&
  s.topFan.rank === 'Regular' && s.charge === 0,
  `top=${JSON.stringify(s.topFan)} charge=${s.charge}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('107-ai-girl-crew'));
check('reset clears admirer XP + localStorage', s.topFan === null && stored === null,
  `stored=${stored}`);

// ---- 10) flood ----
await reset();
const flood = [];
for (let i = 0; i < 40; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: 'keep checking ' + i });
for (let i = 0; i < 3; i++) flood.push({ type: 'comment', name: 'Free' + i, text: 'check me' });
flood.push({ type: 'comment', name: 'Fan0', text: 'SWEET' },
  { type: 'comment', name: 'Fan1', text: 'SASSY' },
  { type: 'comment', name: 'Fan2', text: 'GLITCH' },
  { type: 'comment', name: 'Fan3', text: 'GLITCH' },
  { type: 'gift', name: 'Fan0', coins: 10 },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'like', name: 'Fan0', count: 100 },
  { type: 'share', name: 'Fan0' },
  { type: 'follow', name: 'Fan2' });
await emit(flood);
s = await pollUntil(st => st.totalLikes === 100 && st.charge === 58 && st.comeback !== null, 32, 250);
check('flood survived, depth state sane (sparkle 58 after 1 awkward silence, vote 1-1, chant 2/3, BOOST open)',
  s.charge === 58 && s.overflows === 1 && s.sweetVotes === 1 && s.sassyVotes === 1 &&
  s.chantVotes === 2 && s.mode === null && s.totalGifts === 2 && s.totalLikes === 100 &&
  s.freeQueue === 2 && s.current === 'Free0' && s.queue === 2 && s.comebackTarget === 'Free2' && s.types + s.nots === s.checks,
  `charge=${s.charge} overflows=${s.overflows} vote=${s.sweetVotes}-${s.sassyVotes} chant=${s.chantVotes} mode=${s.mode} gifts=${s.totalGifts} likes=${s.totalLikes} free=${s.freeQueue} target=${s.comebackTarget} tally=${s.types}+${s.nots}/${s.checks}`);
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '107-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-107: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
