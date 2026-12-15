// Depth proof for 106-singing-cat: node tests/depth-106.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (harmony PURR claim 60-99 = free spotlight encore verse
// queued FIFO, 100 hairball set progress -1 floored at 0 + costume off,
// queued songs never dropped; JAZZ/POP first-to-3 tempo vote with real
// duration/request-weight/like-charge deltas; DOG BARK chant x3 vs HUSH x3
// + expiry bite scattering requests; ENCORE x3 comeback one song from the
// finale, re-armed per set; GOLDEN BELL every 5 gifts +shield; Fan XP ranks
// persisted in localStorage), normal sing-request/gift tiers/likes/follow/
// share/join flow unchanged (depth words exact-match intercepted before the
// sing-request handler and none contains "sing", so a depth word never
// triggers a request), 0 pageerrors, screenshots
// tests/screenshots/depth/106-*.png. Exact accounting uses sync before/after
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
const URL1 = `http://127.0.0.1:${port}/games/106-singing-cat/?sim=1`;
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
const pumps = (n, pfx) => Array.from({ length: n }, (_, i) => ({ type: 'comment', name: pfx + i, text: 'PURR' }));
// charge to exactly 99 without PURR claim (it would claim at >=60):
// 9 pumps 54 + 3 large gifts 42 + chat 3
const to99 = pfx => [...pumps(9, pfx),
  { type: 'gift', name: pfx + 'Big1', coins: 999 }, { type: 'gift', name: pfx + 'Big2', coins: 999 },
  { type: 'gift', name: pfx + 'Big3', coins: 999 },
  { type: 'comment', name: pfx + 'Chat', text: 'almost there ' + pfx }];

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: idle, harmony 0, no votes/mode/bark/comeback/bell/shield/XP, periodic bark armed',
  s.phase === 'idle' && s.charge === 0 && s.purrClaims === 0 &&
  s.jazzVotes === 0 && s.popVotes === 0 && s.mode === null && s.goldenPending === 0 &&
  s.comeback === null && s.shield === false && s.chantVotes === 0 && s.topFan === null &&
  s.hazards === 0 && s.hazardInMs > 0 && s.hazardInMs <= 50000 &&
  s.depthDelta.tempoMult === 1 && s.depthDelta.requestWeight === 1 && s.depthDelta.likeMult === 1,
  `charge=${s.charge} mode=${s.mode} hazardInMs=${s.hazardInMs}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#sc-header'),
    scene: r('#sc-scene'), cta: document.getElementById('sc-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE 48px row, below header, above scene, scene 944px (unchanged)',
  rects.strip.height === 48 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 943 && rects.scene.height <= 945,
  JSON.stringify(rects));
check('CTA teaches PURR/HUSH/BELL', /PURR/.test(rects.cta) && /HUSH/.test(rects.cta) && /BELL/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '106-idle.png') });

// ---- 2) inactive depth words request nothing; normal flow exact ----
await reset();
let r = await emitAround([
  { type: 'comment', name: 'Cleo', text: 'HUSH' },
  { type: 'comment', name: 'Dan', text: 'ENCORE' },
  { type: 'comment', name: 'Eve', text: 'BELL' },
]);
s = r.after;
check('HUSH/ENCORE/BELL with nothing active: no request, no charge/XP/shield/queue',
  s.requests === 0 && s.charge === 0 && s.hushWins === 0 && s.comebackWins === 0 &&
  s.bellClaims === 0 && s.queued === 0 && !s.fanXP.Cleo && !s.fanXP.Dan && !s.fanXP.Eve,
  `requests=${s.requests} charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Hank', text: 'purr please' }]); // not exact-match
s = r.after;
check('"purr please" is not a command: plain chat harmony +3, 1 XP, no claim/request',
  s.charge === 3 && s.purrClaims === 0 && s.requests === 0 && s.fanXP.Hank.xp === 1,
  `charge=${s.charge}`);
await reset();
r = await emitAround([
  { type: 'comment', name: 'Ava', text: 'sing Spanish' },  // request, harmony +3
  { type: 'comment', name: 'Liam', text: 'sing Spanish' }, // request x2, +3
  { type: 'gift', name: 'Maya', coins: 10 },               // small song (Spanish), +6
  { type: 'gift', name: 'Noah', coins: 199 },              // medium queued, +10
  { type: 'follow', name: 'Luna' },                        // welcome meow, +5
  { type: 'share', name: 'Ivy' },                          // confetti, +5
  { type: 'join', name: 'Fay' },                           // prompt only
  { type: 'comment', name: 'Gil', text: 'lovely voice' },  // plain chat +3
]);
s = r.after;
check('request/gift/follow/share/join unchanged: harmony 35 exact, Spanish playing, Noah queued, request consumed',
  s.phase === 'singing' && s.currentViewer === 'Maya' && s.currentLang === 'Spanish' &&
  s.currentTier === 'small' && s.currentDurationMs === 1500 &&
  s.queued === 1 && s.queueNames[0] === 'Noah' && s.requests === 0 &&
  s.charge === 35 && s.giftsSeen === 2 && s.totalGifts === 2 &&
  s.gifters.Maya === 10 && s.gifters.Noah === 199 && s.friends === 1 &&
  s.fanXP.Ava.xp === 2 && s.fanXP.Maya.xp === 5 && s.fanXP.Noah.xp === 8 &&
  s.fanXP.Luna.xp === 5 && s.fanXP.Ivy.xp === 3 && s.fanXP.Gil.xp === 1 && !s.fanXP.Fay,
  `charge=${s.charge} current=${s.currentViewer}/${s.currentLang} queued=${s.queued}`);
await emit([{ type: 'like', name: 'Ava', count: 100 }]); // heart-eyes + harmony +10 after batch
s = await pollUntil(st => st.reactions === 1 && st.charge === 45, 24, 250);
check('100 likes: heart-eyes reaction, harmony +10, like bank spent',
  s.totalLikes === 100 && s.reactions === 1 && s.charge === 45 && s.likeBank === 0,
  `likes=${s.totalLikes} charge=${s.charge} reactions=${s.reactions}`);
s = await pollUntil(st => st.currentViewer === 'Noah', 24, 250);
check('queue FIFO: medium gift plays next with a costume change',
  s.currentViewer === 'Noah' && s.currentTier === 'medium' && s.costume !== '' &&
  s.songsThisSet === 1,
  `current=${s.currentViewer} costume=${s.costume} songs=${s.songsThisSet}`);

// ---- 3) JAZZ/POP tempo vote: switchable, first to 3, deltas real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'JAZZ' },
  { type: 'comment', name: 'Ben', text: 'pop' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'JAZZ' }]);
s = await state();
check('JAZZ leading 2-1 but under 3: no tempo, voters +2 XP, no request/charge',
  s.mode === null && s.jazzVotes === 2 && s.popVotes === 1 && s.fanXP.Ava.xp === 2 &&
  s.charge === 0 && s.requests === 0 && s.depthDelta.tempoMult === 1,
  `mode=${s.mode} votes=${s.jazzVotes}-${s.popVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'POP' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'POP' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no tempo, no double XP',
  s.mode === null && s.jazzVotes === 1 && s.popVotes === 2 && s.fanXP.Cleo.xp === 2,
  `votes=${s.jazzVotes}-${s.popVotes}`);
await emit([{ type: 'comment', name: 'Dave', text: 'POP' }, // POP reaches 3
  { type: 'comment', name: 'Eve', text: 'POP' }]); // opens the next ballot
s = await state();
check('first to 3: POP tempo ~45s, ballot resets (Eve opens next), tempo x0.7/likes double',
  s.mode === 'pop' && s.modeRemainingMs > 40000 && s.jazzVotes === 0 && s.popVotes === 1 &&
  s.depthDelta.tempoMult === 0.7 && s.depthDelta.requestWeight === 1 &&
  s.depthDelta.likeMult === 2,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)} remain=${s.modeRemainingMs}`);
r = await emitAround([{ type: 'gift', name: 'Maya', coins: 10 }]);
check('POP tempo is real: small song runs 1050ms (1500 x0.7), harmony +6',
  r.after.currentViewer === 'Maya' && r.after.currentDurationMs === 1050 && r.after.charge === 6,
  `duration=${r.after.currentDurationMs} charge=${r.after.charge}`);
await emit([{ type: 'like', name: 'Ava', count: 50 }]); // +10 harmony (double) after batch
s = await pollUntil(st => st.charge === 16, 24, 250);
check('POP likes raise harmony double: 50 likes = +10, no heart-eyes yet',
  s.totalLikes === 50 && s.charge === 16 && s.reactions === 0,
  `likes=${s.totalLikes} charge=${s.charge}`);
await reset();
await emit([{ type: 'comment', name: 'Fay', text: 'JAZZ' },
  { type: 'comment', name: 'Gil', text: 'JAZZ' },
  { type: 'comment', name: 'Hal', text: 'JAZZ' }]);
s = await state();
check('JAZZ first to 3: tempo x1.3, requests double, likes normal',
  s.mode === 'jazz' && s.modeRemainingMs > 40000 &&
  s.depthDelta.tempoMult === 1.3 && s.depthDelta.requestWeight === 2 &&
  s.depthDelta.likeMult === 1,
  `mode=${s.mode} delta=${JSON.stringify(s.depthDelta)}`);
r = await emitAround([{ type: 'comment', name: 'Zoe', text: 'sing Japanese' }]);
check('JAZZ request counts double: Japanese x2 from one requester, harmony +3, 2 XP',
  r.after.requestCounts.Japanese === 2 && r.after.charge === 3 && r.after.fanXP.Zoe.xp === 2,
  `requests=${JSON.stringify(r.after.requestCounts)} charge=${r.after.charge}`);
r = await emitAround([{ type: 'gift', name: 'Noah', coins: 10 }]);
check('JAZZ tempo is real: small song runs 1950ms (1500 x1.3) in the requested language',
  r.after.currentViewer === 'Noah' && r.after.currentDurationMs === 1950 &&
  r.after.currentLang === 'Japanese' && r.after.charge === 9,
  `duration=${r.after.currentDurationMs} lang=${r.after.currentLang} charge=${r.after.charge}`);

// ---- 4) harmony boundaries 59 / 60 / 99 / 100 ----
await reset();
await emit([...pumps(9, 'P'), { type: 'comment', name: 'Chat1', text: 'keep the harmony going' }]); // 54+3=57
await emit([{ type: 'like', name: 'Liam', count: 20 }]); // +2 harmony after batch
s = await pollUntil(st => st.charge === 59, 24, 250);
check('boundary setup: harmony exactly 59 (9 pumps + chat + 20 likes), no claim yet',
  s.charge === 59 && s.purrClaims === 0, `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'New1', text: 'PURR' }]);
check('PURR at 59 does not claim: pumps +6 to 65, nothing queued',
  r.after.charge === 65 && r.after.purrClaims === 0 && r.after.queued === 0 &&
  r.after.currentViewer === null,
  `charge=${r.after.charge}`);
await reset();
await emit(pumps(10, 'Q')); // exactly 60
s = await state();
check('ten pumps raise harmony to exactly 60, pumpers request nothing, earn no XP',
  s.charge === 60 && s.requests === 0 && !s.fanXP.Q0, `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Vic', text: 'PURR' }]);
check('PURR claim at exactly 60: free spotlight encore verse for Vic, spent, 10 XP, no gift counted',
  r.after.purrClaims === 1 && r.after.charge === 0 && r.after.phase === 'singing' &&
  r.after.currentViewer === 'Vic' && r.after.currentTier === 'medium' &&
  r.after.currentShowstopper === true && r.after.currentDurationMs === 2000 &&
  r.after.giftsSeen === 0 && !r.after.gifters.Vic && r.after.fanXP.Vic.xp === 10,
  `current=${r.after.currentViewer} tier=${r.after.currentTier} show=${r.after.currentShowstopper}`);
await reset();
r = await emitAround(to99('R')); // 54+42+3=99, sync so ticks cannot interleave
s = r.after;
check('harmony at 99 (claim-window edge), no hairball yet, showstopper playing + 2 queued',
  s.charge === 99 && s.overflows === 0 && s.queued === 2 && s.currentShowstopper === true,
  `charge=${s.charge} queued=${s.queued}`);
r = await emitAround([{ type: 'comment', name: 'Wyn', text: 'PURR' }]);
check('PURR claim at 99: harmony spent, no hairball, encore verse queues FIFO behind, 10 XP',
  r.after.purrClaims === 1 && r.after.overflows === 0 && r.after.charge === 0 &&
  r.after.queued === 3 && r.after.queueNames[2] === 'Wyn' && r.after.fanXP.Wyn.xp === 10,
  `charge=${r.after.charge} queue=${JSON.stringify(r.after.queueNames)}`);
await reset();
await emit([{ type: 'gift', name: 'Ava', coins: 10 }]);
s = await pollUntil(st => st.songsThisSet === 1 && st.phase === 'idle', 24, 250);
await emit([{ type: 'gift', name: 'Ben', coins: 199 }]); // costume song
s = await pollUntil(st => st.songsThisSet === 2 && st.phase === 'idle', 24, 250);
check('hairball setup: 2 songs this set, costume on, ENCORE comeback open near the finale',
  s.songsThisSet === 2 && s.costume !== '' && s.comeback === 0 && s.charge === 16,
  `songs=${s.songsThisSet} costume=${s.costume} comeback=${s.comeback} charge=${s.charge}`);
// no PURR pumps here: a pumper at >=60 would claim instead of pumping
r = await emitAround([0, 1, 2, 3, 4].map(i => ({ type: 'gift', name: 'SBig' + i, coins: 999 }))
  .concat([0, 1, 2, 3].map(i => ({ type: 'comment', name: 'SChat' + i, text: 'harmony rising ' + i })))
  .concat([{ type: 'comment', name: 'SChat9', text: 'one harmony too many' }])); // 16+70+12+3=101
check('harmony hitting 100 unspent: HAIRBALL, set progress 2->1, costume off, queued songs kept, total safe',
  r.after.overflows === 1 && r.after.charge === 0 && r.after.songsThisSet === 1 &&
  r.after.costume === '' && r.after.queued === 4 &&
  r.after.songsTotal === r.before.songsTotal && r.after.purrClaims === 0,
  `songs ${r.before.songsThisSet}->${r.after.songsThisSet} costume=${JSON.stringify(r.after.costume)} queued=${r.after.queued}`);
await reset();
r = await emitAround(to99('T')); // 99 sync, set progress 0
check('hairball-floor setup: harmony 99 sync, set progress 0',
  r.after.charge === 99 && r.after.songsThisSet === 0 && r.after.overflows === 0,
  `charge=${r.after.charge}`);
r = await emitAround([{ type: 'share', name: 'TShare' }]); // +5 crosses 100
check('hairball at 0 songs: progress floored at 0 (never negative), harmony spent',
  r.after.overflows === 1 && r.after.charge === 0 && r.after.songsThisSet === 0,
  `songs=${r.after.songsThisSet} charge=${r.after.charge}`);

// ---- 5) DOG BARK hazard: chant, hush, cooldown, expiry ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'sing Spanish' },
  { type: 'comment', name: 'Ben', text: 'BARK' },
  { type: 'comment', name: 'Cleo', text: 'BARK' },
  { type: 'comment', name: 'Cleo', text: 'BARK' }]); // duplicate ignored
s = await state();
check('BARK x2 distinct (duplicate ignored): chant 2/3, no hazard, chanters no XP, request intact',
  s.chantVotes === 2 && s.hazards === 0 && s.hazardActive === false &&
  s.requestCounts.Spanish === 1 && !s.fanXP.Ben,
  `chant=${s.chantVotes} requests=${JSON.stringify(s.requestCounts)}`);
await emit([{ type: 'comment', name: 'Dave', text: 'BARK' }]); // 3rd starts it
s = await state();
check('3rd BARK starts the hazard: dog barking, HUSH open 0/3, chant reset',
  s.hazards === 1 && s.hazardActive === true && s.hush === 0 && s.chantVotes === 0,
  `hazards=${s.hazards} hush=${s.hush}`);
await emit([{ type: 'comment', name: 'Eve', text: 'BARK' }]);
s = await state();
check('BARK during the hazard is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'Ava', text: 'HUSH' },
  { type: 'comment', name: 'Ben', text: 'HUSH' },
  { type: 'comment', name: 'Ben', text: 'HUSH' }]); // duplicate ignored
s = await state();
check('HUSH x2 distinct (duplicate ignored): dog still barking at 2/3, Ava 7 XP',
  s.hazardActive === true && s.hush === 2 && s.fanXP.Ava.xp === 7,
  `hush=${s.hush} avaXP=${s.fanXP.Ava.xp}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'HUSH' }]); // 3rd settles
s = await state();
check('3rd HUSH settles the dog: +10 harmony, hazard spent, request survives, hushers +5 XP',
  s.hushWins === 1 && s.hazardActive === false && s.hush === null &&
  s.charge === 13 && s.requestCounts.Spanish === 1 && s.fanXP.Cleo.xp === 5,
  `charge=${s.charge} requests=${JSON.stringify(s.requestCounts)}`);
await emit([{ type: 'comment', name: 'Dave', text: 'BARK' },
  { type: 'comment', name: 'Eve', text: 'BARK' },
  { type: 'comment', name: 'Fay', text: 'BARK' }]); // inside 20s cooldown
s = await state();
check('BARK chant inside cooldown is a no-op', s.hazards === 1 && s.chantVotes === 0,
  `hazards=${s.hazards}`);
await reset();
r = await emitAround([
  { type: 'comment', name: 'Ava', text: 'sing French' },   // +3
  ...pumps(4, 'U'),                                        // +24 = 27
  { type: 'gift', name: 'Maya', coins: 10 },               // French song, +6 = 33
  { type: 'comment', name: 'Liam', text: 'sing German' },  // pending request, +3 = 36
  { type: 'comment', name: 'Xena', text: 'BARK' },
  { type: 'comment', name: 'Yuri', text: 'BARK' },
  { type: 'comment', name: 'Zoe', text: 'BARK' }]);        // fresh names: engine dedupes repeats
s = r.after;
check('expiry setup: harmony 36, Maya singing French, German pending, dog barking',
  s.charge === 36 && s.currentViewer === 'Maya' && s.currentLang === 'French' &&
  s.requestCounts.German === 1 && s.hazardActive === true && s.hush === 0,
  `charge=${s.charge} current=${s.currentViewer}/${s.currentLang} requests=${JSON.stringify(s.requestCounts)}`);
const hazardChip = await page.evaluate(() => document.getElementById('d-context').textContent);
check('hazard strip chip shows HUSH 0/3 for the screenshot', /HUSH 0\/3/.test(hazardChip), hazardChip);
await page.screenshot({ path: path.join(OUT, '106-busy.png') });
s = await pollUntil(st => st.hazardWins === 1, 48, 250); // 8s counter window
check('bark expiry: bite costs harmony 36->21 and scatters the pending German request',
  s.hazardWins === 1 && s.hushWins === 0 && s.hazardActive === false &&
  s.charge === 21 && s.requests === 0,
  `charge=${s.charge} hazardWins=${s.hazardWins} requests=${JSON.stringify(s.requestCounts)}`);

// ---- 6) GOLDEN BELL every 5 gifts + shield vs hairball ----
await reset();
r = await emitAround([0, 1, 2, 3, 4].map(i => ({ type: 'gift', name: 'G' + i, coins: 10 })));
s = r.after;
check('5 small gifts: harmony 30, GOLDEN BELL pending, first singing + 4 queued FIFO',
  s.charge === 30 && s.goldenPending === 1 && s.giftsSeen === 5 &&
  s.currentViewer === 'G0' && s.queued === 4,
  `charge=${s.charge} pending=${s.goldenPending} queued=${s.queued}`);
r = await emitAround([{ type: 'comment', name: 'Vic', text: 'BELL' }]);
s = r.after;
check('BELL claims golden bell: shield up, golden crown, heart-eyes, queue untouched, 15 XP',
  s.bellClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  s.costume === '👑' && s.reactions === 1 && s.queued === 4 && s.fanXP.Vic.xp === 15,
  `shield=${s.shield} costume=${s.costume} reactions=${s.reactions}`);
await emit([{ type: 'comment', name: 'Wyn', text: 'BELL' }]); // nothing pending
s = await state();
check('BELL with none pending is a no-op', s.bellClaims === 1 && !s.fanXP.Wyn,
  `claims=${s.bellClaims}`);
r = await emitAround([...pumps(4, 'V'),
  { type: 'gift', name: 'VBig1', coins: 999 }, { type: 'gift', name: 'VBig2', coins: 999 },
  { type: 'gift', name: 'VBig3', coins: 999 },
  { type: 'comment', name: 'VChat', text: 'shield the harmony' }]); // 30+24+42+3=99
check('shield setup: harmony 99, shield up', r.after.charge === 99 && r.after.shield === true,
  `charge=${r.after.charge}`);
r = await emitAround([{ type: 'comment', name: 'Xiu', text: 'shield hairball!' }]); // chat +3 crashes into shield
check('hairball: golden shield absorbs it (shield spent, crown and set progress untouched)',
  r.after.overflows === 1 && r.after.shield === false && r.after.shieldedPenalties === 1 &&
  r.after.charge === 0 && r.after.costume === '👑' &&
  r.after.songsThisSet === r.before.songsThisSet,
  `costume=${r.after.costume} songs=${r.after.songsThisSet}`);

// ---- 7) ENCORE comeback: near finale, target, re-arm per set ----
await reset();
await emit([{ type: 'gift', name: 'Ava', coins: 10 },
  { type: 'gift', name: 'Ben', coins: 10 }]);
s = await pollUntil(st => st.songsThisSet === 2 && st.phase === 'idle' && st.comeback === 0, 32, 250);
const setBefore = s.setNumber;
check('one song from the finale, stage quiet: ENCORE comeback opens, harmony 12',
  s.songsThisSet === 2 && s.comeback === 0 && s.comebackUsed === false && s.charge === 12,
  `songs=${s.songsThisSet} comeback=${s.comeback} charge=${s.charge} set=${setBefore}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'ENCORE' },
  { type: 'comment', name: 'Cleo', text: 'ENCORE' }, // duplicate ignored
  { type: 'comment', name: 'Dave', text: 'ENCORE' }]);
s = await state();
check('ENCORE x2 distinct (duplicate ignored): comeback still open at 2/3, voters +10 XP',
  s.comeback === 2 && s.comebackWins === 0 && s.fanXP.Cleo.xp === 10,
  `comeback=${s.comeback} cleoXP=${s.fanXP.Cleo && s.fanXP.Cleo.xp}`);
r = await emitAround([{ type: 'comment', name: 'Eve', text: 'ENCORE' }]); // 3rd shouts her back
s = r.after;
check('3rd ENCORE queues free spotlight song for first shouter Cleo, spent for this set, Eve 10 XP',
  s.comebackWins === 1 && s.comeback === null && s.comebackUsed === true &&
  s.currentViewer === 'Cleo' && s.currentTier === 'medium' &&
  s.currentShowstopper === true && s.charge === 12 && !s.gifters.Cleo &&
  s.fanXP.Eve.xp === 10,
  `current=${s.currentViewer} charge=${s.charge}`);
s = await pollUntil(st => st.phase === 'finale', 32, 250);
check('encore song completes the set: finale ceremony phase, 3 songs this set',
  s.phase === 'finale' && s.songsThisSet === 3,
  `phase=${s.phase} songs=${s.songsThisSet}`);
s = await pollUntil(st => st.setNumber > setBefore && st.phase === 'idle' &&
  st.comebackUsed === false, 40, 250);
check('encore set: set number advances, ENCORE re-armed (comebackUsed false)',
  s.setNumber === setBefore + 1 && s.comebackUsed === false && s.songsThisSet === 0,
  `set=${s.setNumber} phase=${s.phase} comebackUsed=${s.comebackUsed}`);
await emit([{ type: 'gift', name: 'Fay', coins: 10 },
  { type: 'gift', name: 'Gil', coins: 10 }]);
s = await pollUntil(st => st.songsThisSet === 2 && st.phase === 'idle' && st.comeback === 0, 32, 250);
check('re-armed ENCORE reopens one song from the next finale',
  s.songsThisSet === 2 && s.comeback === 0,
  `songs=${s.songsThisSet} comeback=${s.comeback} phase=${s.phase}`);

// ---- 8) XP ranks persist across reload; reset clears ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'JAZZ' },  // +2 XP
  { type: 'share', name: 'Ava' },                              // +3 XP
  { type: 'follow', name: 'Ava' }]);                           // +5 XP = 10 -> Purr Pal
s = await state();
check('Ava earns 10 XP and ranks up to Purr Pal', s.fanXP.Ava.xp === 10 && s.fanXP.Ava.rank === 1 &&
  s.topFan.name === 'Ava' && s.topFan.rank === 'Purr Pal',
  `xp=${s.fanXP.Ava.xp} rank=${s.topFan.rank}`);
await page.reload({ waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: fan XP restored from localStorage (Ava 10 XP Purr Pal on top), harmony fresh',
  s.fanXP.Ava && s.fanXP.Ava.xp === 10 && s.topFan.name === 'Ava' &&
  s.topFan.rank === 'Purr Pal' && s.charge === 0,
  `top=${JSON.stringify(s.topFan)} charge=${s.charge}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('106-singing-cat-fans'));
check('reset clears fan XP + localStorage', s.topFan === null && stored === null,
  `stored=${stored}`);

// ---- 9) flood ----
await reset();
const flood = [];
for (let i = 0; i < 40; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: 'lovely voice ' + i });
for (let i = 0; i < 10; i++) flood.push({ type: 'comment', name: 'CrewA' + i, text: 'sing Spanish' });
flood.push({ type: 'comment', name: 'Fan0', text: 'JAZZ' },
  { type: 'comment', name: 'Fan1', text: 'POP' },
  { type: 'comment', name: 'Fan2', text: 'BARK' },
  { type: 'comment', name: 'Fan3', text: 'BARK' },
  { type: 'gift', name: 'Fan0', coins: 10 },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'like', name: 'Fan0', count: 100 },
  { type: 'share', name: 'Fan0' },
  { type: 'follow', name: 'Fan2' });
await emit(flood);
s = await pollUntil(st => st.totalLikes === 100 && st.charge === 84, 24, 250); // like batch lands
check('flood survived, depth state sane (harmony 84 after 1 hairball, tempo 1-1, chant 2/3, queue FIFO)',
  s.charge === 84 && s.overflows === 1 && s.jazzVotes === 1 && s.popVotes === 1 &&
  s.chantVotes === 2 && s.mode === null && s.hazardActive === false &&
  s.totalGifts === 2 && s.totalLikes === 100 && s.reactions === 1 &&
  ((s.currentViewer === 'Fan0' && s.queued === 1 && s.queueNames[0] === 'Fan2') ||
   (s.currentViewer === 'Fan2' && s.queued === 0 && s.songsThisSet === 1)) &&
  s.fanXP.Fan0.xp === 11 && s.fanXP.Fan2.xp === 14,
  `charge=${s.charge} tempo=${s.jazzVotes}-${s.popVotes} chant=${s.chantVotes} gifts=${s.totalGifts} likes=${s.totalLikes} queued=${s.queued}`);
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '106-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-106: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
