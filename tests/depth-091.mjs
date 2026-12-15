// Depth proof for 091-ai-quiz-show: node tests/depth-091.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (audience-meter SPOTLIGHT claim 60-99 +75/50-50 / 100
// static surge floored at 100-pt milestones, SPEED/SAFETY first-to-3 studio
// vote with real doubled-speed-bonus and +25-consolation effects, STATIC
// x3 distinct vs QUIET x3 + expiry 50/50 short-out + shielded expiry, RALLY
// x3 weakest-scorer comeback re-armed per game, GOLDEN TROPHY every 5 gifts
// +shield, Contestant XP ranks persisted in localStorage), normal answer/
// duplicate/JOKER/gift-joker/like-time/banked-time flow unchanged (depth
// words intercepted before answer parsing: never answers, never read aloud,
// never enter a contestant by themselves; only a successful SPOTLIGHT/
// TROPHY benefit does), 0 pageerrors, screenshots
// tests/screenshots/depth/091-*.png. Exact accounting uses sync before/after
// snapshots; phase waits poll the intro/question/reveal loop (1.4s/3.2s/1.1s
// test timings), hazard expiry waits are the 8s counter window.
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
const URL1 = `http://127.0.0.1:${port}/games/091-ai-quiz-show/?sim=1`;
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
const comment = (name, text) => emit([{ type: 'comment', name, text }]);
const reset = async () => { await page.evaluate(() => window.__tiklive.reset()); await page.waitForTimeout(250); };
async function pollUntil(fn, maxTicks = 80, tickMs = 100) {
  let s = await state();
  for (let i = 0; i < maxTicks && !fn(s); i++) { await page.waitForTimeout(tickMs); s = await state(); }
  return s;
}
const emitAround = evs => page.evaluate((list) => {
  const before = window.__tiklive.state();
  for (const e of list) window.TikLive.emit({ ...e, viewer: { name: e.name, photoUrl: '' } });
  return { before, after: window.__tiklive.state() };
}, evs);
let pumpSeq = 0; // unique names: engine dedupes same viewer+text <1.2s across resets
const pumps = n => Array.from({ length: n }, () => ({ type: 'comment', name: 'Pump' + (pumpSeq++), text: 'SPOTLIGHT' }));

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: intro, meter 0, no votes/mode/static/rally/trophy/shield/crew, periodic static armed, no scores',
  s.phase === 'intro' && s.charge === 0 && s.spotlightClaims === 0 && s.speedVotes === 0 &&
  s.safetyVotes === 0 && s.studioMode === null && s.goldenPending === 0 && s.rally === null &&
  s.shield === false && s.staticVotes === 0 && s.topCrew === null &&
  Object.keys(s.scores).length === 0 && s.hazards === 0 &&
  s.hazardInMs > 0 && s.hazardInMs <= 50000,
  `phase=${s.phase} charge=${s.charge} mode=${s.studioMode} hazardInMs=${s.hazardInMs}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#q-header'),
    scene: r('#q-scene'), cta: document.getElementById('q-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above scene, scene 1608px (unchanged)',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1607 && rects.scene.height <= 1609,
  JSON.stringify(rects));
check('CTA teaches SPOTLIGHT/QUIET/TROPHY', /SPOTLIGHT/.test(rects.cta) && /QUIET/.test(rects.cta) && /TROPHY/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '091-idle.png') });

// ---- 2) depth words are never answers / contestants / read aloud ----
await reset();
s = await pollUntil(x => x.phase === 'question'); // Q1: Red Planet, correct B
let r = await emitAround([
  { type: 'comment', name: 'Ava', text: 'B' },        // correct answer, meter 3
  { type: 'comment', name: 'Cleo', text: 'QUIET' },   // inactive: no-op
  { type: 'comment', name: 'Dan', text: 'RALLY' },    // inactive: no-op
  { type: 'comment', name: 'Eve', text: 'trophy' },   // inactive, case-insensitive
  { type: 'comment', name: 'Fay', text: 'SPEED' },    // vote only
  { type: 'comment', name: 'Gil', text: 'SAFETY' },   // vote only
  { type: 'comment', name: 'Hal', text: 'STATIC' },   // chant 1/3 only
]);
s = r.after;
const hostLine = await page.evaluate(() => document.getElementById('q-host-line').textContent);
check('depth words mid-question: answers still 1 (Ava B), no contestant entries, meter 3 (answer chat only), votes 1-1, chant 1/3, host never reads them aloud',
  s.answers === 1 && s.answerLetters.Ava === 'B' &&
  Object.keys(s.scores).join() === 'Ava' && s.charge === 3 &&
  s.speedVotes === 1 && s.safetyVotes === 1 && s.staticVotes === 1 &&
  !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve && !s.crew.Hal &&
  s.crew.Fay.xp === 2 && s.crew.Gil.xp === 2 &&
  !/SPOTLIGHT|SPEED|SAFETY|STATIC|QUIET|RALLY|TROPHY/.test(hostLine),
  `answers=${s.answers} scores=${Object.keys(s.scores)} charge=${s.charge} host="${hostLine}"`);
r = await emitAround([
  { type: 'comment', name: 'Ida', text: 'spotlight please' }, // not exact-match: plain chat
  { type: 'comment', name: 'Ava', text: 'A' },                // duplicate answer ignored
  { type: 'comment', name: 'Liam', text: 'A' },               // wrong answer
]);
s = r.after;
check('"spotlight please" is plain chat (+3 meter, enters at 0, not an answer); duplicate ignored; Liam locks A',
  s.answers === 2 && s.answerLetters.Ava === 'B' && s.answerLetters.Liam === 'A' &&
  s.scores.Ida === 0 && s.charge === 9 && s.spotlightClaims === 0,
  `answers=${s.answers} charge=${s.charge}`);
s = await pollUntil(x => x.phase === 'reveal');
check('reveal scoring unchanged: Ava 100-150 (base+speed), Liam/Ida 0, Ava XP 6 (chat+correct), Liam XP 1',
  s.scores.Ava >= 100 && s.scores.Ava <= 150 && s.scores.Liam === 0 && s.scores.Ida === 0 &&
  s.crew.Ava.xp === 6 && s.crew.Liam.xp === 1,
  `Ava=${s.scores.Ava} crew=${JSON.stringify(s.crew.Ava)}`);

// ---- 3) normal jokers/gifts/likes/banked time exact ----
await reset();
r = await emitAround([
  { type: 'gift', name: 'Ethan', coins: 199 },  // medium between questions: banked +1s, meter 10
  { type: 'join', name: 'Ava' },                // welcomed, enters at 0
  { type: 'follow', name: 'Zoe' },              // free 50/50, meter 15
  { type: 'gift', name: 'Ava', coins: 10 },     // small: 50/50, meter 21
]);
s = r.after;
check('medium gift banks time, follow/small gift grant 50/50s, meter 21, XP Ethan 8/Zoe 5/Ava 5',
  s.bankedTimeMs === 1000 && s.fiftyHeld.Zoe === 1 && s.fiftyHeld.Ava === 1 &&
  s.charge === 21 && s.crew.Ethan.xp === 8 && s.crew.Zoe.xp === 5 && s.crew.Ava.xp === 5,
  `banked=${s.bankedTimeMs} charge=${s.charge}`);
s = await pollUntil(x => x.phase === 'question');
check('banked time consumed into Q1', s.bankedTimeMs === 0, `banked=${s.bankedTimeMs}`);
r = await emitAround([
  { type: 'comment', name: 'Ava', text: 'JOKER' },  // 50/50 used, meter 24 (chat)
  { type: 'comment', name: 'Ava', text: 'B' },      // correct (chat gated, no meter)
  { type: 'gift', name: 'Noah', coins: 999 },       // large: double armed, meter 38
  { type: 'comment', name: 'Noah', text: 'B' },     // correct, meter 41 (chat)
  { type: 'comment', name: 'Maya', text: 'C' },     // wrong, meter 44 (chat)
]);
s = r.after;
check('JOKER eliminates 2 wrong (not B), double armed for Noah, 3 answers, meter 44',
  s.eliminated.length === 2 && !s.eliminated.includes('B') && s.fiftyHeld.Ava === 0 &&
  s.doubleArmed.join() === 'Noah' && s.answers === 3 && s.charge === 44,
  `eliminated=${s.eliminated} charge=${s.charge}`);
await emit([{ type: 'like', name: 'Maya', count: 100 }]); // bucket: +time, meter +10
s = await pollUntil(x => x.totalLikes === 100, 40, 100); // 600ms bucket, load-tolerant
check('100 likes bucket: totalLikes 100, meter 54', s.totalLikes === 100 && s.charge === 54,
  `likes=${s.totalLikes} charge=${s.charge}`);
s = await pollUntil(x => x.phase === 'reveal', 80, 100);
check('reveal: Ava 100-150, Noah doubled >200, Maya 0, double spent, Zoe keeps 50/50',
  s.scores.Ava >= 100 && s.scores.Ava <= 150 && s.scores.Noah > 200 && s.scores.Maya === 0 &&
  s.doubleArmed.length === 0 && s.fiftyHeld.Zoe === 1,
  `Ava=${s.scores.Ava} Noah=${s.scores.Noah}`);

// ---- 4) SAFETY vote: switchable, first to 3, +25 consolation real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'SPEED' },
  { type: 'comment', name: 'Ben', text: 'safety' },
  { type: 'comment', name: 'Cleo', text: 'SPEED' }]);
s = await state();
check('SPEED leading 2-1 under 3: no studio mode, voters +2 XP, no contestant/meter',
  s.studioMode === null && s.speedVotes === 2 && s.safetyVotes === 1 && s.crew.Ava.xp === 2 &&
  s.charge === 0 && Object.keys(s.scores).length === 0,
  `mode=${s.studioMode} votes=${s.speedVotes}-${s.safetyVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'SAFETY' },
  { type: 'comment', name: 'Cleo', text: 'SAFETY' }]);
s = await state();
check('switching flips it 1-2, duplicate no-op, no double XP',
  s.studioMode === null && s.speedVotes === 1 && s.safetyVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.speedVotes}-${s.safetyVotes}`);
await emit([{ type: 'comment', name: 'Dave', text: 'SAFETY' }]);
s = await state();
check('first to 3: SAFETY studio ~45s, votes reset, Dave no contestant entry',
  s.studioMode === 'safety' && s.speedVotes === 0 && s.safetyVotes === 0 &&
  s.modeRemainingMs > 40000 && !('Dave' in s.scores),
  `mode=${s.studioMode} remaining=${s.modeRemainingMs}`);
s = await pollUntil(x => x.phase === 'question');
await emit([{ type: 'comment', name: 'Ava', text: 'Venus' },  // full-text wrong answer A
  { type: 'comment', name: 'Liam', text: 'B' }]);             // correct
s = await pollUntil(x => x.phase === 'reveal');
check('SAFETY effect: wrong full-text answer earns +25 consolation, correct still 100-150',
  s.scores.Ava === 25 && s.scores.Liam >= 100 && s.scores.Liam <= 150,
  `Ava=${s.scores.Ava} Liam=${s.scores.Liam}`);

// ---- 5) SPEED vote: doubled speed bonus real ----
await reset();
await emit(['Ivy', 'Jack', 'Kim'].map(name => ({ type: 'comment', name, text: 'SPEED' })));
s = await state();
check('SPEED first to 3: SPEED studio ~45s', s.studioMode === 'speed' && s.modeRemainingMs > 40000,
  `mode=${s.studioMode} remaining=${s.modeRemainingMs}`);
s = await pollUntil(x => x.phase === 'question', 60, 50);
await emit([{ type: 'comment', name: 'Ava', text: 'B' },
  { type: 'comment', name: 'Liam', text: 'A' }]);
await page.waitForTimeout(300);
await page.screenshot({ path: path.join(OUT, '091-busy.png') });
s = await pollUntil(x => x.phase === 'reveal');
check('SPEED effect: fast correct >150 (doubled bonus, impossible at base), wrong still 0',
  s.scores.Ava > 150 && s.scores.Ava <= 200 && s.scores.Liam === 0,
  `Ava=${s.scores.Ava} Liam=${s.scores.Liam}`);

// ---- 6) SPOTLIGHT boundaries 59 / 60 / 99 ----
await reset();
r = await emitAround([...pumps(9), { type: 'share', name: 'Sara' }]); // 54 + 5 = 59
s = r.after;
check('meter at 59 (9 pumps + share), no claim yet, Sara entered at 0 with 3 XP',
  s.charge === 59 && s.spotlightClaims === 0 && s.scores.Sara === 0 && s.crew.Sara.xp === 3,
  `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'NewGuy', text: 'SPOTLIGHT' }]);
s = r.after;
check('SPOTLIGHT at 59 does not claim: pumps to 65, NewGuy no contestant/XP',
  s.charge === 65 && s.spotlightClaims === 0 && !('NewGuy' in s.scores) && !s.crew.NewGuy,
  `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Vic', text: 'SPOTLIGHT' }]);
s = r.after;
check('SPOTLIGHT claim at 65: Vic +75 and a 50/50, meter spent, 10 XP',
  s.spotlightClaims === 1 && s.charge === 0 && s.scores.Vic === 75 &&
  s.fiftyHeld.Vic === 1 && s.crew.Vic.xp === 10,
  `Vic=${s.scores.Vic} charge=${s.charge}`);
await reset();
await emit(pumps(10)); // exactly 60
s = await state();
const stripDom = await page.evaluate(() => ({
  spot: document.getElementById('d-spot').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('ten pumps charge meter to exactly 60, strip shows SPOTLIGHT ready',
  s.charge === 60 && /SPOTLIGHT 60/.test(stripDom.spot) && /SPEED 0/.test(stripDom.vote) &&
  /trophy 0\/5/.test(stripDom.context) && /Contestant XP/.test(stripDom.rank),
  `charge=${s.charge} strip=${JSON.stringify(stripDom)}`);
await page.screenshot({ path: path.join(OUT, '091-feature.png') });
r = await emitAround([{ type: 'comment', name: 'Vince', text: 'SPOTLIGHT' }]);
s = r.after;
check('SPOTLIGHT claim at exactly 60 by new viewer: enters at 75 + 50/50, meter spent',
  s.spotlightClaims === 1 && s.charge === 0 && s.scores.Vince === 75 && s.fiftyHeld.Vince === 1,
  `Vince=${s.scores.Vince}`);
await reset();
r = await emitAround([...pumps(9),
  ...Array.from({ length: 14 }, (_, i) => ({ type: 'comment', name: 'Chat99_' + i, text: 'hello studio ' + i })),
  { type: 'comment', name: 'Heidi', text: 'hello studio' }]); // 54 + 15x3 = 99 (pumps would claim at 60)
s = r.after;
check('meter at 99 (9 pumps + 15 chats), no overflow yet',
  s.charge === 99 && s.overflows === 0 && s.scores.Heidi === 0, `charge=${s.charge}`);
r = await emitAround([{ type: 'comment', name: 'Wanda', text: 'SPOTLIGHT' }]);
s = r.after;
check('SPOTLIGHT claim at 99: Wanda +75 + 50/50, meter spent, no surge',
  s.spotlightClaims === 1 && s.charge === 0 && s.overflows === 0 && s.scores.Wanda === 75,
  `Wanda=${s.scores.Wanda}`);

// ---- 7) meter hitting exactly 100: static surge floored at milestone ----
await reset();
await emit([...pumps(9),
  ...Array.from({ length: 10 }, (_, i) => ({ type: 'comment', name: 'Chat98_' + i, text: 'warm up ' + i }))]); // 54 + 30 = 84
s = await pollUntil(x => x.phase === 'question', 60, 50);
await emit([{ type: 'comment', name: 'Ava', text: 'B' },   // chat +3 = 87
  { type: 'comment', name: 'Liam', text: 'A' },           // +3 = 90
  { type: 'comment', name: 'Zoe', text: 'go Ava go' }]);  // +3 = 93
await emit([{ type: 'share', name: 'Sara' }]);            // +5 = 98
s = await pollUntil(x => x.phase === 'reveal');
const avaBefore = s.scores.Ava;
check('surge setup: meter 98, Ava banked 100-150, Liam/Zoe/Sara 0',
  s.charge === 98 && avaBefore >= 100 && avaBefore <= 150 && s.scores.Liam === 0,
  `charge=${s.charge} Ava=${avaBefore}`);
await emit([{ type: 'like', name: 'Ivan', count: 20 }]); // bucket +2 = exactly 100
s = await pollUntil(x => x.overflows === 1, 30, 100);
check('meter hitting exactly 100 unspent: SURGE trims Ava by 25 floored at 100 milestone, zeros safe, nobody removed, meter spent',
  s.overflows === 1 && s.charge === 0 &&
  s.scores.Ava === Math.max(100, avaBefore - 25) && s.scores.Ava >= 100 &&
  s.scores.Liam === 0 && s.scores.Zoe === 0 && s.scores.Sara === 0 && s.scores.Ivan === 0,
  `Ava ${avaBefore}->${s.scores.Ava} charge=${s.charge}`);

// ---- 8) GOLDEN TROPHY at 5th gift; shield absorbs a surge; XP persists ----
await reset();
r = await emitAround(['Ava', 'Liam', 'Noah', 'Ethan', 'Ruby'].map(name => ({ type: 'gift', name, coins: 10 })));
s = r.after;
check('5 small gifts: each holds a 50/50 at 0 pts, meter 30, GOLDEN TROPHY pending',
  s.charge === 30 && s.giftsSeen === 5 && s.goldenPending === 1 &&
  s.fiftyHeld.Ruby === 1 && s.scores.Ruby === 0,
  `charge=${s.charge} golden=${s.goldenPending}`);
r = await emitAround([{ type: 'comment', name: 'Vic', text: 'TROPHY' }]);
s = r.after;
check('TROPHY claims golden trophy: Vic +50, double-next armed, shield up, 15 XP Regular on top',
  s.trophyClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  s.scores.Vic === 50 && s.doubleArmed.join() === 'Vic' &&
  s.crew.Vic.xp === 15 && s.crew.Vic.rank === 1 && s.topCrew.name === 'Vic',
  `Vic=${s.scores.Vic} topCrew=${JSON.stringify(s.topCrew)}`);
r = await emitAround([
  ...pumps(5),                                                              // meter 60
  ...Array.from({ length: 13 }, (_, i) => ({ type: 'comment', name: 'ShieldChat' + i, text: 'hello studio ' + i })), // +39 = 99
  { type: 'gift', name: 'Sara', coins: 10 },                                // +6 unspent -> surge, shielded
]);
s = r.after;
check('surge: golden shield absorbs it (shield spent, scores/50-50s untouched, meter spent)',
  s.overflows === 1 && s.charge === 0 && s.shield === false && s.shieldedPenalties === 1 &&
  s.scores.Vic === 50 && s.fiftyHeld.Ava === 1 && s.fiftyHeld.Sara === 1 && s.giftsSeen === 6,
  `overflows=${s.overflows} shielded=${s.shieldedPenalties} Vic=${s.scores.Vic}`);
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Vic 15 XP Regular on top), meter fresh',
  s.topCrew && s.topCrew.name === 'Vic' && s.topCrew.xp === 15 && s.topCrew.rank === 'Regular' && s.charge === 0,
  `topCrew=${JSON.stringify(s.topCrew)} charge=${s.charge}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('091-ai-quiz-show-crew'));
check('reset clears crew + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 9) STATIC x3 distinct vs QUIET x3 ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'my studio!' },
  { type: 'comment', name: 'Liam', text: 'me too' },
  { type: 'comment', name: 'Maya', text: 'quiz time!' }]); // meter 9
await emit([{ type: 'comment', name: 'Chaos1', text: 'STATIC' },
  { type: 'comment', name: 'Chaos2', text: 'STATIC' },
  { type: 'comment', name: 'Chaos1', text: 'STATIC' }]);
s = await state();
check('STATIC x2 distinct (duplicate ignored): chant 2/3, no hazard, chanters no contestant/XP',
  s.staticVotes === 2 && s.hazards === 0 && s.hazardActive === false &&
  !s.crew.Chaos1 && !('Chaos1' in s.scores),
  `static=${s.staticVotes}`);
await comment('Chaos3', 'STATIC');
s = await state();
check('3rd STATIC starts the hazard: QUIET open, chant reset',
  s.hazardActive === true && s.hazards === 1 && s.quiet === 0 && s.staticVotes === 0,
  `hazards=${s.hazards} quiet=${s.quiet}`);
await comment('Chaos4', 'STATIC');
s = await state();
check('STATIC inside cooldown is a no-op', s.hazards === 1 && s.staticVotes === 0, `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'L1', text: 'QUIET' },
  { type: 'comment', name: 'L2', text: 'QUIET' },
  { type: 'comment', name: 'L2', text: 'QUIET' }]);
s = await state();
check('QUIET x2 distinct (duplicate ignored): hazard still on at 2/3, no contestants from QUIET',
  s.quiet === 2 && s.quietWins === 0 && s.hazardActive === true && !('L1' in s.scores),
  `quiet=${s.quiet}`);
await comment('L3', 'QUIET');
s = await state();
check('3rd QUIET settles the studio: +10 meter (9->19), hazard spent, quieters +5 XP, scores untouched',
  s.quietWins === 1 && s.quiet === null && s.hazardActive === false &&
  s.charge === 19 && s.crew.L1.xp === 5 && s.scores.Ava === 0,
  `wins=${s.quietWins} charge=${s.charge}`);
// hazard screenshot in its own setup (a slow screenshot must not eat the 8s window above)
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'static coming?' },
  { type: 'comment', name: 'Liam', text: 'crackly!' },
  { type: 'comment', name: 'Maya', text: 'hold on!' }]);
await emit(['Gale1', 'Gale2', 'Gale3'].map(name => ({ type: 'comment', name, text: 'STATIC' })));
s = await pollUntil(x => x.hazardActive && x.quiet === 0, 20, 100);
await page.waitForTimeout(300);
const hazardChip = await page.evaluate(() => document.getElementById('d-context').textContent);
check('hazard strip chip shows QUIET 0/3 for the screenshot', /QUIET 0\/3/.test(hazardChip), hazardChip);
await page.screenshot({ path: path.join(OUT, '091-hazard.png') });

// ---- 10) static expiry: held 50/50s short out + meter -15 ----
await reset();
r = await emitAround([
  { type: 'gift', name: 'Maya', coins: 10 },   // 50/50, meter 6
  { type: 'gift', name: 'Ruby', coins: 10 },   // 50/50, meter 12
  { type: 'follow', name: 'Zoe' },             // 50/50, meter 17
  { type: 'comment', name: 'Ava', text: 'ready!' },  // meter 20
  { type: 'comment', name: 'Liam', text: 'ready too!' }, // meter 23
]);
s = r.after;
check('expiry setup: meter 23, Maya/Ruby/Zoe hold 50/50s',
  s.charge === 23 && s.fiftyHeld.Maya === 1 && s.fiftyHeld.Zoe === 1, `charge=${s.charge}`);
await emit(['Chaos1', 'Chaos2', 'Chaos3'].map(name => ({ type: 'comment', name, text: 'STATIC' })));
s = await state();
check('static incoming for expiry test', s.hazardActive === true && s.quiet === 0, `hazards=${s.hazards}`);
s = await pollUntil(x => x.hazardWins === 1, 110, 100); // 8s window expires uncountered
check('static expiry: bite shorts 1 held 50/50 per holder, meter 23->8, human scores safe at 0',
  s.hazardWins === 1 && s.quiet === null && s.charge === 8 &&
  s.fiftyHeld.Maya === 0 && s.fiftyHeld.Ruby === 0 && s.fiftyHeld.Zoe === 0 &&
  s.scores.Maya === 0 && s.scores.Ava === 0,
  `wins=${s.hazardWins} charge=${s.charge}`);

// ---- 11) shield blocks static expiry ----
await reset();
await emit(['Ava', 'Liam', 'Noah', 'Ethan', 'Ruby'].map(name => ({ type: 'gift', name, coins: 10 })));
await comment('Vic', 'TROPHY'); // shield up, Vic 50, meter 30
s = await state();
check('shield setup: trophy claimed, shield up, meter 30',
  s.shield === true && s.trophyClaims === 1 && s.charge === 30 && s.scores.Vic === 50,
  `charge=${s.charge} shield=${s.shield}`);
await emit(['Chaos1', 'Chaos2', 'Chaos3'].map(name => ({ type: 'comment', name, text: 'STATIC' })));
s = await pollUntil(x => x.hazardWins === 1, 110, 100);
check('static expiry shielded: shield spent, 50/50s/meter/Vic untouched',
  s.hazardWins === 1 && s.shield === false && s.shieldedPenalties === 1 &&
  s.fiftyHeld.Ava === 1 && s.fiftyHeld.Ruby === 1 && s.charge === 30 && s.scores.Vic === 50,
  `wins=${s.hazardWins} shielded=${s.shieldedPenalties} charge=${s.charge}`);

// ---- 12) RALLY x3 weakest comeback; re-arms next game ----
await reset();
s = await pollUntil(x => x.phase === 'question', 60, 50);
await emit([{ type: 'comment', name: 'Ava', text: 'B' },   // correct, meter 3
  { type: 'comment', name: 'Liam', text: 'A' },           // wrong, meter 6
  { type: 'comment', name: 'Maya', text: 'C' }]);         // wrong, meter 9
s = await pollUntil(x => x.rally !== null, 80, 100); // reveal scoring opens it
check('weakest human 100+ behind leader: RALLY opens locked on Liam (tie broken by name)',
  s.rally === 0 && s.rallyTarget === 'Liam' && s.rallyUsed === false &&
  s.scores.Ava >= 100 && s.scores.Liam === 0 && s.scores.Maya === 0,
  `rally=${s.rally}->${s.rallyTarget} Ava=${s.scores.Ava}`);
r = await emitAround([
  { type: 'comment', name: 'W1', text: 'RALLY' },
  { type: 'comment', name: 'W2', text: 'RALLY' },
  { type: 'comment', name: 'W2', text: 'RALLY' }, // duplicate ignored
  { type: 'comment', name: 'W3', text: 'RALLY' },
]);
s = r.after;
check('3rd RALLY lifts Liam 0->100 + 50/50, voters 10 XP/no contestant, comeback spent',
  s.rallyWins === 1 && s.rally === null && s.rallyUsed === true &&
  s.scores.Liam === 100 && s.fiftyHeld.Liam === 1 &&
  s.crew.W1.xp === 10 && !('W1' in s.scores),
  `wins=${s.rallyWins} Liam=${s.scores.Liam}`);
await page.screenshot({ path: path.join(OUT, '091-comeback.png') });
await page.waitForTimeout(400);
r = await emitAround([{ type: 'comment', name: 'W4', text: 'RALLY' }]);
check('RALLY spent for this game: still closed, no-op',
  r.after.rallyWins === 1 && r.after.rally === null && r.after.rallyUsed === true,
  `wins=${r.after.rallyWins} rally=${r.after.rally}`);
s = await pollUntil(x => x.gameNumber === 2, 260, 100); // Q2/Q3 + ceremony -> fresh game
check('new game re-arms RALLY: rallyUsed false, rally closed, scores wiped',
  s.gameNumber === 2 && s.rallyUsed === false && s.rally === null &&
  Object.keys(s.scores).length === 0,
  `game=${s.gameNumber} phase=${s.phase} rallyUsed=${s.rallyUsed}`);
s = await pollUntil(x => x.phase === 'question', 60, 50); // game 2 Q1: soccer, correct A
await emit([{ type: 'comment', name: 'Ava', text: 'A' },
  { type: 'comment', name: 'Liam', text: 'B' },
  { type: 'comment', name: 'Maya', text: 'C' }]);
s = await pollUntil(x => x.rally !== null, 80, 100);
check('RALLY reopens in game 2 locked on Liam again (re-arm proven, wins still 1)',
  s.rally === 0 && s.rallyTarget === 'Liam' && s.rallyWins === 1 && /soccer/.test(s.question),
  `rally=${s.rally}->${s.rallyTarget} q="${s.question}"`);

// ---- 13) flood ----
await reset();
const flood = [];
const texts = ['hello', 'SPOTLIGHT', 'SPEED', 'SAFETY', 'STATIC', 'QUIET', 'RALLY', 'TROPHY', 'A', 'B'];
for (let i = 0; i < 20; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: texts[i % texts.length] });
await emit(flood); // plain/A/B chat 6x+3 + pumps 2x+6 = 30; votes 2-2; chant 2
await emit([{ type: 'gift', name: 'Fan0', coins: 10 }]);   // meter 36
await emit([{ type: 'gift', name: 'Fan2', coins: 199 }]);  // meter 46, time banked/extended
await emit([{ type: 'gift', name: 'Fan5', coins: 999 }]);  // meter 60
await emit([{ type: 'like', name: 'Fan0', count: 100 }]);  // bucket meter 70
await pollUntil(x => x.totalLikes === 100, 40, 100);
await emit([{ type: 'share', name: 'Fan0' }]);             // meter 75
await emit([{ type: 'follow', name: 'Fan2' }]);            // meter 80
await page.waitForTimeout(300);
s = await state();
check('flood survived, depth state sane (meter 80 in SPOTLIGHT window, votes 2-2, STATIC chant 2/3, no trophy/rally/hazard)',
  s.totalGifts === 3 && s.charge === 80 && s.spotlightClaims === 0 && s.overflows === 0 &&
  s.goldenPending === 0 && s.studioMode === null && s.speedVotes === 2 && s.safetyVotes === 2 &&
  s.hazards === 0 && s.staticVotes === 2 && s.rally === null && s.totalLikes === 100,
  `gifts=${s.totalGifts} charge=${s.charge} votes=${s.speedVotes}-${s.safetyVotes} static=${s.staticVotes}`);
await page.screenshot({ path: path.join(OUT, '091-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '091-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-091: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
