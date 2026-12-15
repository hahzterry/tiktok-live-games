// Depth proof for 075-micro-manager: node tests/depth-075.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (COFFEE charge claim 60-99 deep-work sprint / 100 caffeine
// crash, FOCUS/HUSTLE first-to-3 vote with real charge + dismiss effects,
// REPLY-ALL STORM vs MUTE x3 + expiry raising the meltdown meter, OVERTIME
// x3 manager-crowd comeback +6s, GOLDEN KEYCARD every 5 gifts badging a
// manager out + shield, Office Crew XP ranks persisted in localStorage),
// normal sticky/gift/follow/share flow unchanged, results celebration
// guard + next-task restart resetting depth, 0 pageerrors, screenshots
// tests/screenshots/depth/075-*.png.
// Work phase is 15s (setup 1.5s), so each section resets into a fresh task;
// storm-expiry sections OVERTIME-extend the deadline first so the 8s storm
// window fits, and click-dismiss pop-ups while waiting so ignored pop-ups
// cannot melt the run down mid-assert.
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
const URL1 = `http://127.0.0.1:${port}/games/075-micro-manager/?sim=1`;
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
async function gift(name, coins) {
  await emit([{ type: 'gift', name, coins }]);
  await page.waitForTimeout(150);
  return state();
}
const reset = async () => { await page.evaluate(() => window.__tiklive.reset()); await page.waitForTimeout(250); };
async function pollUntil(fn, maxTicks = 56, tickMs = 250) {
  let s = await state();
  for (let i = 0; i < maxTicks && !fn(s); i++) { await page.waitForTimeout(tickMs); s = await state(); }
  return s;
}
const resetWork = async () => { await reset(); return pollUntil(x => x.phase === 'work', 24); };
// 4+ managers crowding the desk opens OVERTIME; spend it for +6s so the
// 8s storm window (plus a slow headless screenshot) fits the 15s deadline.
const overtimeExtend = async () => {
  await pollUntil(x => x.overtime !== null, 20);
  await emit(['W1', 'W2', 'W3'].map(name => ({ type: 'comment', name, text: 'OVERTIME' })));
};
// Wait out a storm while click-dismissing pop-ups (the streamer's job), so
// only the storm itself can move the meltdown meter.
async function waitStormExpiry() {
  let s = await state();
  for (let i = 0; i < 48 && s.hazardWins < 1; i++) {
    await page.evaluate(() => document.querySelectorAll('.mm-dismiss')
      .forEach(b => b.click()));
    await page.waitForTimeout(250);
    s = await state();
  }
  return s;
}

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: coffee 0, no votes/mode, no storm/overtime/keycard/shield/crew, periodic storm armed, setup phase',
  s.coffee === 0 && s.coffeeClaims === 0 && s.focusVotes === 0 && s.hustleVotes === 0 && s.mode === null &&
  s.goldenPending === 0 && s.overtime === null && s.shield === false &&
  s.topCrew === null && s.phase === 'setup' && s.hazards === 0 &&
  s.hazardInMs > 0 && s.hazardInMs <= 50000,
  `coffee=${s.coffee} mode=${s.mode} hazardInMs=${s.hazardInMs} phase=${s.phase}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#mm-header'),
    scene: r('#mm-scene'), cta: document.getElementById('mm-cta').textContent, ctaBottom: r('#mm-cta').bottom };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above scene, scene 886px (not shrunk), CTA bottom <=1402',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 885 && rects.scene.height <= 887 &&
  rects.ctaBottom <= 1402,
  JSON.stringify(rects));
check('CTA teaches COFFEE/MUTE/KEYCARD', /COFFEE/.test(rects.cta) && /MUTE/.test(rects.cta) && /KEYCARD/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '075-idle.png') });

// ---- 2) normal sticky/gift/follow/share unchanged; inactive depth words are no-ops ----
await resetWork();
await comment('Ava', 'per my last email…'); // sticky note + coffee charge +3
s = await gift('Liam', 10); // small gift: quick-question pop-up, coffee +6, Liam +5 XP
check('normal sticky+gift: Liam interrupting, coffee 9, Ava 1 XP, Liam 5 XP, giftsSeen 1, 1 sticky',
  s.activeInterruptions.length === 1 && s.activeInterruptions[0].name === 'Liam' &&
  s.coffee === 9 && s.crew.Ava.xp === 1 && s.crew.Liam.xp === 5 &&
  s.giftsSeen === 1 && s.stickies === 1 && s.mode === null,
  `coffee=${s.coffee} active=${JSON.stringify(s.activeInterruptions)}`);
await emit([ // MUTE no storm, OVERTIME not open, KEYCARD none pending, STORM <3 crew
  { type: 'comment', name: 'Cleo', text: 'MUTE' }, { type: 'comment', name: 'Dan', text: 'OVERTIME' },
  { type: 'comment', name: 'Eve', text: 'KEYCARD' }, { type: 'comment', name: 'Finn', text: 'STORM' }]);
s = await state();
check('MUTE/OVERTIME/KEYCARD/STORM with nothing active: no-op, no XP, coffee/stickies untouched',
  s.muteWins === 0 && s.overtimeWins === 0 && s.keycardClaims === 0 && s.hazards === 0 &&
  s.coffee === 9 && s.stickies === 1 && !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve && !s.crew.Finn,
  `coffee=${s.coffee}`);
await comment('Hank', 'coffee please'); // exact-word only: sticky + plain charge
s = await state();
check('"coffee please" is not a command: coffee 12, Hank 1 XP, no claim, 2 stickies',
  s.coffee === 12 && s.coffeeClaims === 0 && s.crew.Hank.xp === 1 && s.stickies === 2, `coffee=${s.coffee}`);
await emit([{ type: 'follow', name: 'Maya' }]); // focus boost, coffee +5
s = await state();
check('follow unchanged: focus boost on, coffee 17, Maya 5 XP',
  s.coffee === 17 && s.crew.Maya.xp === 5 && s.focusRemainingMs > 0, `coffee=${s.coffee}`);
await emit([{ type: 'share', name: 'Noah' }]); // focus boost, coffee +5
s = await state();
check('share unchanged: coffee 22, Noah 3 XP', s.coffee === 22 && s.crew.Noah.xp === 3, `coffee=${s.coffee}`);

// ---- 3) FOCUS/HUSTLE vote: switchable, first to 3, both effects real ----
await resetWork();
await emit([{ type: 'comment', name: 'Ava', text: 'FOCUS' },
  { type: 'comment', name: 'Ben', text: 'hustle' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'FOCUS' }]);
s = await state();
check('FOCUS leading 2-1 but under 3: no style yet, voters +2 XP',
  s.mode === null && s.focusVotes === 2 && s.hustleVotes === 1 && s.crew.Ava.xp === 2,
  `mode=${s.mode} votes=${s.focusVotes}-${s.hustleVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'HUSTLE' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'HUSTLE' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no style, no double XP',
  s.mode === null && s.focusVotes === 1 && s.hustleVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.focusVotes}-${s.hustleVotes}`);
await comment('Dave', 'HUSTLE'); // third hustle vote
s = await state();
check('first to 3: HUSTLE style for ~45s, votes reset',
  s.mode === 'hustle' && s.focusVotes === 0 && s.hustleVotes === 0 && s.modeRemainingMs > 40000,
  `mode=${s.mode} remaining=${s.modeRemainingMs}`);
await emit([{ type: 'share', name: 'Eve' }]); // hustle: share coffee double +10
s = await state();
check('HUSTLE effect: share charges coffee double (+10), Eve 3 XP', s.coffee === 10 && s.crew.Eve.xp === 3,
  `coffee=${s.coffee}`);
s = await gift('Finn', 10); // pop-up pauses work, coffee 16
const dismiss = await page.evaluate(() => { // click + read synchronously
  const before = window.__tiklive.state();
  document.querySelector('.mm-dismiss').click();
  return { before, after: window.__tiklive.state() };
});
check('HUSTLE effect: dismissing the manager grants +2% progress, survived 1, desk clear',
  dismiss.after.progress === dismiss.before.progress + 2 &&
  dismiss.after.interruptionsSurvived === 1 && dismiss.after.activeInterruptions.length === 0,
  `progress ${dismiss.before.progress}->${dismiss.after.progress}`);
await emit([{ type: 'comment', name: 'Ivy', text: 'FOCUS' },
  { type: 'comment', name: 'Jack', text: 'FOCUS' }, { type: 'comment', name: 'Kim', text: 'FOCUS' }]);
s = await state();
check('fresh vote first to 3: FOCUS style replaces HUSTLE', s.mode === 'focus' && s.modeRemainingMs > 40000,
  `mode=${s.mode}`);
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // focus: like coffee double +20
s = await state();
check('FOCUS effect: 200 likes charge coffee double (16->36), focus boost on',
  s.coffee === 36 && s.focusRemainingMs > 0, `coffee=${s.coffee}`);

// ---- 4) COFFEE taps then sprints at 60+; GOLDEN KEYCARD at 5th gift ----
await resetWork();
await comment('Mia', 'COFFEE'); // under 60: taps the espresso machine +6, no XP
s = await state();
check('COFFEE under 60 adds coffee: 6, no claim, no XP',
  s.coffee === 6 && s.coffeeClaims === 0 && !s.crew.Mia, `coffee=${s.coffee}`);
// Large gifts (9s patience) so the feature screenshot cannot expire the
// pop-ups into a meltdown before the claim lands.
s = await gift('Ava', 999);   // coffee 20, gifts 1
s = await gift('Liam', 999);  // coffee 34, gifts 2
s = await gift('Noah', 999);  // coffee 48, gifts 3 (queued)
s = await gift('Ethan', 999); // coffee 62, gifts 4 (queued, COFFEE window)
check('coffee charged to 62 (tap+large gifts), no keycard yet, 2 active + 2 queued',
  s.coffee === 62 && s.giftsSeen === 4 && s.goldenPending === 0 &&
  s.activeInterruptions.length === 2 && s.queuedInterruptions === 2, `coffee=${s.coffee}`);
s = await gift('Ivy', 999); // 5th gift: golden keycard dropped, coffee 76
check('5th gift: GOLDEN KEYCARD pending, coffee 76',
  s.goldenPending === 1 && s.coffee === 76, `golden=${s.goldenPending} coffee=${s.coffee}`);
const stripDom = await page.evaluate(() => ({
  coffee: document.getElementById('d-coffee').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows COFFEE ready/vote/keycard-or-overtime/rank',
  /COFFEE 76/.test(stripDom.coffee) && /FOCUS 0/.test(stripDom.vote) &&
  /KEYCARD|OVERTIME/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '075-feature.png') });
const claim = await page.evaluate(() => { // emit + read synchronously (work is popup-paused)
  const before = window.__tiklive.state();
  window.TikLive.emit({ type: 'comment', viewer: { name: 'Vic', photoUrl: '' }, text: 'COFFEE' });
  return { before, after: window.__tiklive.state() };
}); // deep-work sprint: coffee spent, +6% progress, +3s, focus, Vic 10 XP
s = claim.after;
check('COFFEE at 76: deep-work sprint lands, coffee spent, +6% progress, +3s, focus, Vic 10 XP Junior',
  s.coffeeClaims === 1 && s.coffee === 0 && s.progress === claim.before.progress + 6 &&
  s.timeLeftSec >= claim.before.timeLeftSec + 2 && s.focusRemainingMs > 5000 &&
  s.crew.Vic.xp === 10 && s.crew.Vic.rank === 1,
  `claims=${s.coffeeClaims} progress ${claim.before.progress}->${s.progress} tleft ${claim.before.timeLeftSec}->${s.timeLeftSec}`);
await comment('Vic', 'KEYCARD'); // badges oldest manager (Ava) out + shield
s = await state();
check('KEYCARD claims golden keycard: shield up, Ava badged out, survived 1, Vic 25 XP Associate on top',
  s.keycardClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  s.interruptionsSurvived === 1 &&
  !s.activeInterruptions.some(a => a.name === 'Ava') &&
  s.crew.Vic.xp === 25 && s.crew.Vic.rank === 2 && s.topCrew.name === 'Vic',
  `claims=${s.keycardClaims} active=${JSON.stringify(s.activeInterruptions)} topCrew=${JSON.stringify(s.topCrew)}`);

// ---- 5) REPLY-ALL STORM vs MUTE x3 ----
await resetWork();
await emit([{ type: 'comment', name: 'Ava', text: 'go!' },
  { type: 'comment', name: 'Liam', text: 'go!' },
  { type: 'comment', name: 'Maya', text: 'go!' }]); // coffee 9, crew 3
await comment('Chaos1', 'STORM');
s = await state();
check('STORM spotted: hazard on, MUTE open, spotter tally up',
  s.hazardActive === true && s.hazards === 1 && s.mute === 0 &&
  s.topStormCaller.name === 'Chaos1',
  `hazards=${s.hazards} mute=${s.mute}`);
await page.screenshot({ path: path.join(OUT, '075-hazard.png') });
await comment('Chaos2', 'STORM'); // active / 20s cooldown
s = await state();
check('second STORM inside cooldown is a no-op', s.hazards === 1, `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'L1', text: 'MUTE' },
  { type: 'comment', name: 'L2', text: 'MUTE' },
  { type: 'comment', name: 'L2', text: 'MUTE' }]); // duplicate
s = await state();
check('MUTE x2 distinct (duplicate ignored): storm still raging at 2/3',
  s.mute === 2 && s.muteWins === 0 && s.hazardActive === true, `mute=${s.mute}`);
await comment('L3', 'MUTE');
s = await state();
check('3rd MUTE mutes the thread: +10 coffee, mute crew +5 XP each, meter calm',
  s.muteWins === 1 && s.mute === null && s.hazardActive === false &&
  s.coffee === 19 && s.crew.L1.xp === 5 && s.ignoredStreak === 0,
  `wins=${s.muteWins} coffee=${s.coffee}`);

// ---- 6) storm expiry penalty: meltdown meter +1 ----
await resetWork();
await emit([{ type: 'comment', name: 'Ava', text: 'go!' },
  { type: 'comment', name: 'Liam', text: 'go!' },
  { type: 'comment', name: 'Maya', text: 'go!' }]);
for (const n of ['B1', 'B2', 'B3', 'B4']) s = await gift(n, 10); // crowd 4 -> OVERTIME
await overtimeExtend();
await comment('Chaos1', 'STORM');
s = await state();
check('expiry setup: reply-all storm raging, overtime spent',
  s.hazardActive === true && s.mute === 0 && s.overtimeWins === 1,
  `hazards=${s.hazards} overtimeWins=${s.overtimeWins}`);
s = await waitStormExpiry(); // 8s window expires uncountered
check('storm expiry: meltdown meter +1 (only the storm moved it), run survives',
  s.hazardWins === 1 && s.mute === null && s.ignoredStreak === 1 && s.phase === 'work',
  `wins=${s.hazardWins} streak=${s.ignoredStreak} phase=${s.phase}`);

// ---- 7) OVERTIME x3 manager-crowd comeback ----
await resetWork();
for (const n of ['B1', 'B2', 'B3', 'B4']) s = await gift(n, 10);
s = await pollUntil(x => x.overtime !== null, 20); // 2 active + 2 queued opens OVERTIME
check('4 managers crowding the desk: OVERTIME comeback opens',
  s.overtime === 0 && s.activeInterruptions.length === 2 && s.queuedInterruptions === 2 && s.phase === 'work',
  `overtime=${s.overtime} active=${s.activeInterruptions.length} queued=${s.queuedInterruptions}`);
await emit([{ type: 'comment', name: 'W1', text: 'OVERTIME' },
  { type: 'comment', name: 'W2', text: 'OVERTIME' }, { type: 'comment', name: 'W2', text: 'OVERTIME' }]); // duplicate
s = await state();
check('OVERTIME x2 distinct (duplicate ignored): still open at 2/3',
  s.overtime === 2 && s.overtimeWins === 0, `overtime=${s.overtime}`);
const tBefore = s.timeLeftSec;
await comment('W3', 'OVERTIME');
s = await state();
check('3rd OVERTIME works late: +6s on the deadline, comeback spent, meter reset, crew +10 XP Junior',
  s.overtimeWins === 1 && s.overtime === null && s.overtimeUsed === true &&
  s.timeLeftSec >= tBefore + 4 && s.ignoredStreak === 0 &&
  s.crew.W1.xp === 10 && s.crew.W1.rank === 1,
  `wins=${s.overtimeWins} tleft ${tBefore}->${s.timeLeftSec}`);
await page.screenshot({ path: path.join(OUT, '075-comeback.png') });

// ---- 8) coffee hitting 100 unspent: CAFFEINE CRASH ----
await resetWork();
await page.waitForTimeout(900); // let progress bank past 4% before the pop-up pauses it
await comment('Ava', 'go!'); // coffee 3
s = await gift('Ava', 199); // medium meeting pop-up, coffee 13
await emit(Array.from({ length: 28 }, (_, i) => ({ type: 'comment', name: 'C' + i, text: 'go!' }))); // coffee 13+84=97
await emit([{ type: 'like', name: 'Grace', count: 40 }]); // coffee +2 = 99, focus boost on
s = await state();
check('coffee at 99 (COFFEE-window edge), no crash yet, focus on',
  s.coffee === 99 && s.overflows === 0 && s.focusRemainingMs > 0, `coffee=${s.coffee}`);
const crash = await page.evaluate(() => { // emit + read synchronously (work is popup-paused)
  const before = window.__tiklive.state();
  window.TikLive.emit({ type: 'comment', viewer: { name: 'C99', photoUrl: '' }, text: 'go!' });
  return { before, after: window.__tiklive.state() };
}); // plain chat charge +3 = 102 unspent -> crash
check('coffee hitting 100 unspent: CAFFEINE CRASH, coffee spent, -4% progress, focus lost',
  crash.after.overflows === 1 && crash.after.coffee === 0 &&
  crash.after.progress === crash.before.progress - 4 && crash.after.focusRemainingMs === 0,
  `overflows=${crash.after.overflows} progress ${crash.before.progress}->${crash.after.progress}`);

// ---- 9) storm expiry penalty absorbed by golden-keycard shield ----
await resetWork();
await comment('Ruby', 'go!'); // coffee 3, Ruby 1 XP
for (const n of ['G1', 'G2', 'G3', 'G4', 'G5']) s = await gift(n, 10); // coffee 33, keycard pending
await overtimeExtend();
await comment('Vic', 'KEYCARD'); // badges a manager out + shield
s = await state();
check('shield setup: keycard claimed, shield up, coffee 33, Vic 15 XP on top',
  s.shield === true && s.keycardClaims === 1 && s.coffee === 33 &&
  s.topCrew.name === 'Vic' && s.topCrew.xp === 15,
  `coffee=${s.coffee} shield=${s.shield} topCrew=${JSON.stringify(s.topCrew)}`);
await comment('Chaos1', 'STORM');
s = await state();
check('reply-all storm incoming for shield test', s.hazardActive === true && s.mute === 0, `hazards=${s.hazards}`);
s = await waitStormExpiry(); // 8s window expires uncountered
check('storm expiry: golden shield absorbs it (meter unmoved, shield spent)',
  s.hazardWins === 1 && s.mute === null && s.shield === false &&
  s.shieldedPenalties === 1 && s.ignoredStreak === 0 && s.phase === 'work',
  `wins=${s.hazardWins} shielded=${s.shieldedPenalties} streak=${s.ignoredStreak}`);

// ---- 10) Office Crew XP persists in localStorage across reload; reset clears it ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Vic 15 XP Junior on top), coffee fresh',
  s.topCrew && s.topCrew.name === 'Vic' && s.topCrew.xp === 15 && s.topCrew.rank === 'Junior' && s.coffee === 0,
  `topCrew=${JSON.stringify(s.topCrew)} coffee=${s.coffee}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('075-micro-manager-crew'));
check('reset clears crew + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 11) results celebration guard + next-task restart resets depth ----
await resetWork();
await comment('Zoe', 'go!'); // coffee 3
await emit([{ type: 'comment', name: 'Ava', text: 'FOCUS' },
  { type: 'comment', name: 'Ben', text: 'FOCUS' },
  { type: 'comment', name: 'Cleo', text: 'FOCUS' }]); // focus mode
for (const n of ['G1', 'G2', 'G3', 'G4', 'G5', 'G6']) s = await gift(n, 10); // coffee 39, keycard pending
check('guard setup: focus mode, coffee 39, golden keycard pending, work phase',
  s.mode === 'focus' && s.coffee === 39 && s.goldenPending === 1 && s.phase === 'work',
  `mode=${s.mode} coffee=${s.coffee} golden=${s.goldenPending}`);
s = await pollUntil(x => x.phase === 'results', 48); // ignored pop-ups melt down ~5s in
await emit([{ type: 'comment', name: 'Cleo', text: 'COFFEE' },
  { type: 'comment', name: 'Dan', text: 'HUSTLE' },
  { type: 'comment', name: 'Eve', text: 'MUTE' },
  { type: 'comment', name: 'Finn', text: 'KEYCARD' },
  { type: 'gift', name: 'Quinn', coins: 10 }]); // gift during results: crowned manager only
s = await state();
check('results guard: depth words + gift are no-ops (coffee/votes/keycard frozen, no Quinn XP)',
  s.phase === 'results' && s.coffee === 39 && s.coffeeClaims === 0 && s.hustleVotes === 0 &&
  s.mode === 'focus' && s.goldenPending === 1 && s.keycardClaims === 0 && s.giftsSeen === 6 &&
  !s.crew.Quinn,
  `phase=${s.phase} coffee=${s.coffee} giftsSeen=${s.giftsSeen}`);
await page.screenshot({ path: path.join(OUT, '075-results.png') });
s = await pollUntil(x => x.phase === 'work' && x.runsCompleted === 1, 64); // results 7s + setup 1.5s
check('next task auto-starts: coffee/mode/shield/keycard/overtime reset, crew XP persists (G1 5)',
  s.phase === 'work' && s.coffee === 0 && s.mode === null &&
  s.shield === false && s.goldenPending === 0 && s.overtimeUsed === false &&
  s.giftsSeen === 0 && s.crew.G1.xp === 5,
  `phase=${s.phase} coffee=${s.coffee} crewG1=${s.crew.G1 && s.crew.G1.xp}`);

// ---- 12) flood ----
await resetWork();
const flood = [];
const texts = ['go desk!', 'FOCUS', 'HUSTLE', 'COFFEE', 'STORM', 'MUTE', 'OVERTIME', 'KEYCARD', 'synergy!', 'circle back?'];
for (let i = 0; i < 20; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: texts[i % texts.length] });
await emit(flood);
await emit([
  { type: 'gift', name: 'Fan0', coins: 10 },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'gift', name: 'Fan5', coins: 199 },
]);
await emit([
  { type: 'like', name: 'Fan0', count: 100 },
  { type: 'share', name: 'Fan0' },
]);
await emit([{ type: 'follow', name: 'Fan2' }]);
await page.waitForTimeout(400);
s = await state();
check('flood survived, caps hold, depth state sane (coffee 71, votes 2-2, storm spotted + MUTE 2/3, 12 crew)',
  s.totalGifts === 3 && s.coffee === 71 && s.coffeeClaims === 0 && s.overflows === 0 &&
  s.goldenPending === 0 && Object.keys(s.crew).length === 12 &&
  s.mode === null && s.focusVotes === 2 && s.hustleVotes === 2 &&
  s.hazards === 1 && s.mute === 2 && s.phase === 'work' &&
  s.activeInterruptions.length === 2 && s.queuedInterruptions === 1,
  `gifts=${s.totalGifts} coffee=${s.coffee} crew=${Object.keys(s.crew).length} phase=${s.phase} mode=${s.mode} votes=${s.focusVotes}-${s.hustleVotes} hazards=${s.hazards} mute=${s.mute}`);
await page.screenshot({ path: path.join(OUT, '075-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '075-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-075: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
