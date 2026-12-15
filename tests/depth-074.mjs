// Depth proof for 074-slow-radio: node tests/depth-074.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (tube-WARMTH charge, GLOW claim 60-99 golden glow /
// 100 overheat, SLOW/SWING first-to-3 vote with real charge effects,
// STATIC STORM vs TUNE x3 + expiry fading the back of the easel queue,
// LIFT x3 queue pile-up comeback + re-arm next song, GOLDEN VINYL every
// 5 gifts front-of-queue gold frame+shield, Night Crew XP ranks persisted
// in localStorage), normal request/dedication/gift/follow/share flow
// unchanged, exact-word depth commands (song title "Moonlight Static"
// still requests), 0 pageerrors, screenshots tests/screenshots/depth/074-*.png.
// Songs are 9s / portraits 3.2-6s, so each section resets first and
// signal/duration assertions read synchronously around the emit.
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
const URL1 = `http://127.0.0.1:${port}/games/074-slow-radio/?sim=1`;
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
const syncEmit = ev => page.evaluate((e) => {
  const before = window.__tiklive.state();
  window.TikLive.emit({ ...e, viewer: { name: e.name, photoUrl: '' } });
  return { before, after: window.__tiklive.state() };
}, ev);

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: warmth 0, no votes/mode, no static/lift/vinyl/shield/crew, periodic static armed',
  s.warmth === 0 && s.glowClaims === 0 && s.slowVotes === 0 && s.swingVotes === 0 && s.mode === null &&
  s.goldenPending === 0 && s.lift === null && s.shield === false &&
  s.topCrew === null && s.hazards === 0 &&
  s.hazardInMs > 0 && s.hazardInMs <= 50000,
  `warmth=${s.warmth} mode=${s.mode} hazardInMs=${s.hazardInMs}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#sr-header'),
    scene: r('#sr-scene'), canvas: r('#sr-scene-canvas'),
    cta: document.getElementById('sr-cta').textContent, ctaBottom: r('#sr-cta').bottom };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above scene, scene 1013px (not shrunk), canvas 900, CTA bottom <=1400',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1010 &&
  rects.canvas.height === 900 && rects.ctaBottom <= 1400,
  JSON.stringify(rects));
check('CTA teaches GLOW/TUNE/VINYL', /GLOW/.test(rects.cta) && /TUNE/.test(rects.cta) && /VINYL/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '074-idle.png') });

// ---- 2) normal request/dedication/gift unchanged; inactive depth words are no-ops ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'Velvet Rain' },
  { type: 'comment', name: 'Liam', text: 'for Maya, happy birthday' }]); // chat charge +3 each
s = await gift('Ava', 10); // small gift: portrait drawing, warmth +6, Ava +5 XP
check('normal request+dedication+gift: Ava drawing, Velvet Rain requested, warmth 12, Ava 6 XP, giftsSeen 1',
  s.drawingNow === 'Ava' && s.requests.some(r => r.song === 'Velvet Rain' && r.count === 1) &&
  s.warmth === 12 && s.crew.Ava.xp === 6 && s.giftsSeen === 1 && s.mode === null,
  `warmth=${s.warmth} drawing=${s.drawingNow} requests=${JSON.stringify(s.requests)}`);
await emit([ // TUNE no static, LIFT not open, VINYL none pending, STATIC <3 crew
  { type: 'comment', name: 'Cleo', text: 'TUNE' }, { type: 'comment', name: 'Dan', text: 'LIFT' },
  { type: 'comment', name: 'Eve', text: 'VINYL' }, { type: 'comment', name: 'Finn', text: 'STATIC' }]);
s = await state();
check('TUNE/LIFT/VINYL/STATIC with nothing active: no-op, no XP, warmth untouched',
  s.tuneWins === 0 && s.liftWins === 0 && s.vinylClaims === 0 && s.hazards === 0 &&
  s.warmth === 12 && !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve && !s.crew.Finn,
  `warmth=${s.warmth}`);
await comment('Hank', 'glow please'); // exact-word only: plain chat charge
s = await state();
check('"glow please" is not a command: warmth 15, Hank 1 XP, no claim',
  s.warmth === 15 && s.glowClaims === 0 && s.crew.Hank.xp === 1, `warmth=${s.warmth}`);
await emit([{ type: 'follow', name: 'Maya' }, { type: 'share', name: 'Noah' }]); // warmth +5 each
s = await state();
check('follow+share unchanged: warmth 25, Maya 5 XP, Noah 3 XP',
  s.warmth === 25 && s.crew.Maya.xp === 5 && s.crew.Noah.xp === 3 &&
  s.totalFollows === 1 && s.totalShares === 1, `warmth=${s.warmth}`);
await comment('Ivy', 'Moonlight Static'); // song title containing STATIC still requests
s = await state();
check('"Moonlight Static" requests the song, no hazard: warmth 28, hazards 0',
  s.warmth === 28 && s.hazards === 0 &&
  s.requests.some(r => r.song === 'Moonlight Static' && r.count === 1),
  `warmth=${s.warmth} requests=${JSON.stringify(s.requests)}`);

// ---- 3) SLOW/SWING vote: switchable, first to 3, both effects real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'SLOW' },
  { type: 'comment', name: 'Ben', text: 'swing' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'SLOW' }]);
s = await state();
check('SLOW leading 2-1 but under 3: no tempo yet, voters +2 XP',
  s.mode === null && s.slowVotes === 2 && s.swingVotes === 1 && s.crew.Ava.xp === 2,
  `mode=${s.mode} votes=${s.slowVotes}-${s.swingVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'SWING' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'SWING' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no tempo, no double XP',
  s.mode === null && s.slowVotes === 1 && s.swingVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.slowVotes}-${s.swingVotes}`);
await comment('Dave', 'SWING'); // third swing vote
s = await state();
check('first to 3: SWING tempo for ~45s, votes reset',
  s.mode === 'swing' && s.slowVotes === 0 && s.swingVotes === 0 && s.modeRemainingMs > 40000,
  `mode=${s.mode} remaining=${s.modeRemainingMs}`);
await emit([{ type: 'share', name: 'Eve' }]); // swing: share warmth double +10
s = await state();
check('SWING effect: share charges warmth double (+10), Eve 3 XP', s.warmth === 10 && s.crew.Eve.xp === 3,
  `warmth=${s.warmth}`);
await emit([{ type: 'comment', name: 'Ivy', text: 'SLOW' },
  { type: 'comment', name: 'Jack', text: 'SLOW' }, { type: 'comment', name: 'Kim', text: 'SLOW' }]);
s = await state();
check('fresh vote first to 3: SLOW tempo replaces SWING', s.mode === 'slow' && s.modeRemainingMs > 40000,
  `mode=${s.mode}`);
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // slow: like warmth double +20
s = await state();
check('SLOW effect: 200 likes charge warmth double (10->30)', s.warmth === 30, `warmth=${s.warmth}`);

// ---- 4) GLOW taps then golden-glows at 60+; GOLDEN VINYL at 5th gift ----
await reset();
await comment('Mia', 'GLOW'); // under 60: warms the tubes +6, no XP
s = await state();
check('GLOW under 60 adds warmth: 6, no claim, no XP',
  s.warmth === 6 && s.glowClaims === 0 && !s.crew.Mia, `warmth=${s.warmth}`);
s = await gift('Ava', 999);  // warmth 20, gifts 1, Ava drawing (large, 6s)
s = await gift('Liam', 10);  // warmth 26, gifts 2, Liam queued (small)
s = await gift('Ava', 999);  // warmth 40, gifts 3
s = await gift('Liam', 10);  // warmth 46, gifts 4
check('warmth charged to 46 (tap+gifts), no vinyl yet, Liam queued',
  s.warmth === 46 && s.giftsSeen === 4 && s.goldenPending === 0 &&
  s.queue.some(q => q.name === 'Liam'), `warmth=${s.warmth} queue=${JSON.stringify(s.queue)}`);
s = await gift('Maya', 999); // 5th gift: golden vinyl dropped, warmth 60 (GLOW window)
check('5th gift: GOLDEN VINYL pending, warmth 60 (GLOW window)',
  s.goldenPending === 1 && s.warmth === 60, `golden=${s.goldenPending} warmth=${s.warmth}`);
const stripDom = await page.evaluate(() => ({
  warmth: document.getElementById('d-warmth').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows GLOW ready/vote/vinyl/rank',
  /GLOW 60/.test(stripDom.warmth) && /SLOW 0/.test(stripDom.vote) &&
  /VINYL/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '074-feature.png') });
const claim = await syncEmit({ type: 'comment', name: 'Liam', text: 'GLOW' });
s = claim.after;
const liamTier = s.drawingNow === 'Liam' ? s.drawingTier
  : (s.queue.find(q => q.name === 'Liam') || {}).tier;
check('GLOW at 60: golden glow lands, warmth spent, song +3s, Liam portrait upgraded small->medium, Liam 20 XP',
  s.glowClaims === 1 && s.warmth === 0 &&
  s.songRemainingMs >= claim.before.songRemainingMs + 2500 &&
  liamTier === 'medium' && s.crew.Liam.xp === 20,
  `claims=${s.glowClaims} songLeft ${claim.before.songRemainingMs}->${s.songRemainingMs} liamTier=${liamTier}`);
await comment('Maya', 'VINYL'); // claims golden vinyl: front of queue, gold frame + shield
s = await state();
const mayaTier = s.drawingNow === 'Maya' ? s.drawingTier
  : (s.queue.find(q => q.name === 'Maya') || {}).tier;
check('VINYL claims golden vinyl: shield up, Maya front of queue (or drawing) in large frame, Maya 35 XP',
  s.vinylClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  (s.drawingNow === 'Maya' || (s.queue[0] && s.queue[0].name === 'Maya')) &&
  mayaTier === 'large' && s.crew.Maya.xp === 35,
  `claims=${s.vinylClaims} queue=${JSON.stringify(s.queue)} drawing=${s.drawingNow}`);

// ---- 5) STATIC STORM vs TUNE x3 ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'go radio!' },
  { type: 'comment', name: 'Liam', text: 'go radio!' },
  { type: 'comment', name: 'Maya', text: 'go radio!' }]); // warmth 9, crew 3
await comment('Chaos1', 'STATIC');
s = await state();
check('STATIC spotted: hazard on, TUNE open, spotter tally up',
  s.hazardActive === true && s.hazards === 1 && s.tune === 0 &&
  s.topStaticCaller.name === 'Chaos1',
  `hazards=${s.hazards} tune=${s.tune}`);
await page.screenshot({ path: path.join(OUT, '074-hazard.png') });
// screenshot can outlast the 8s hazard window headless: fresh run for TUNE mechanics
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'go radio!' },
  { type: 'comment', name: 'Liam', text: 'go radio!' },
  { type: 'comment', name: 'Maya', text: 'go radio!' }]); // warmth 9, crew 3
await comment('Chaos1', 'STATIC');
await comment('Chaos2', 'STATIC'); // active / 20s cooldown
s = await state();
check('second STATIC inside cooldown is a no-op', s.hazards === 1, `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'L1', text: 'TUNE' },
  { type: 'comment', name: 'L2', text: 'TUNE' },
  { type: 'comment', name: 'L2', text: 'TUNE' }]); // duplicate
s = await state();
check('TUNE x2 distinct (duplicate ignored): static still crackling at 2/3',
  s.tune === 2 && s.tuneWins === 0 && s.hazardActive === true, `tune=${s.tune}`);
const tuned = await syncEmit({ type: 'comment', name: 'L3', text: 'TUNE' });
s = tuned.after;
check('3rd TUNE clears the static: +10 warmth, signal +10, tune crew +5 XP each',
  s.tuneWins === 1 && s.tune === null && s.hazardActive === false &&
  s.warmth === 19 && s.signal >= tuned.before.signal + 9 && s.crew.L1.xp === 5,
  `wins=${s.tuneWins} warmth=${s.warmth} signal ${tuned.before.signal}->${s.signal}`);

// ---- 6) static expiry penalty: back of the easel queue fades out ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'go radio!' },
  { type: 'comment', name: 'Liam', text: 'go radio!' },
  { type: 'comment', name: 'Maya', text: 'go radio!' }]); // warmth 9, crew 3
for (const n of ['G1', 'G2', 'G3', 'G4']) s = await gift(n, 999); // large: 6s draws, warmth 65
await comment('Chaos1', 'STATIC');
s = await state();
check('expiry setup: static storm crackling, easel queue 3 deep behind G1',
  s.hazardActive === true && s.tune === 0 && s.queue.length === 3,
  `queue=${JSON.stringify(s.queue)} drawing=${s.drawingNow}`);
s = await pollUntil(x => x.hazardWins === 1, 56); // 8s window expires uncountered
check('static expiry: G4 at the back of the queue fades out (leftCount 1, gone from queue/current)',
  s.hazardWins === 1 && s.tune === null && s.leftCount === 1 &&
  s.lastLeft === 'G4' && !s.queue.some(q => q.name === 'G4') && s.drawingNow !== 'G4',
  `lastLeft=${s.lastLeft} queue=${JSON.stringify(s.queue)} drawing=${s.drawingNow}`);

// ---- 7) LIFT x3 queue pile-up comeback, re-arms next song ----
await reset();
await emit(['B1', 'B2', 'B3', 'B4', 'B5'].map(name => ({ type: 'gift', name, coins: 10 }))); // one batch: B1 drawing, queue 4
s = await state();
const queueAtOpen = s.queue.length;
s = await pollUntil(x => x.lift !== null, 20); // queue 4 deep opens LIFT (queue may drain meanwhile)
check('queue 4 deep: LIFT comeback opens',
  s.lift === 0 && queueAtOpen === 4, `lift=${s.lift} queueAtOpen=${queueAtOpen} queue=${JSON.stringify(s.queue)}`);
await emit([{ type: 'comment', name: 'W1', text: 'LIFT' },
  { type: 'comment', name: 'W2', text: 'LIFT' }, { type: 'comment', name: 'W2', text: 'LIFT' }]); // duplicate
s = await state();
check('LIFT x2 distinct (duplicate ignored): still open at 2/3',
  s.lift === 2 && s.liftWins === 0, `lift=${s.lift}`);
const lifted = await syncEmit({ type: 'comment', name: 'W3', text: 'LIFT' });
s = lifted.after;
check('3rd LIFT lifts the show: signal +30, current portrait 2s sooner, comeback spent, lift crew +10 XP',
  s.liftWins === 1 && s.lift === null && s.liftUsed === true &&
  s.signal >= lifted.before.signal + 29 &&
  s.drawingDurationMs === lifted.before.drawingDurationMs - 2000 &&
  s.crew.W1.xp === 10 && s.crew.W1.rank === 1,
  `wins=${s.liftWins} signal ${lifted.before.signal}->${s.signal} dur ${lifted.before.drawingDurationMs}->${s.drawingDurationMs}`);
await page.screenshot({ path: path.join(OUT, '074-comeback.png') });
s = await pollUntil(x => x.songsPlayed >= 1, 48); // 9s song rotates
check('next song re-arms LIFT (liftUsed cleared, song rotated)',
  s.songsPlayed >= 1 && s.liftUsed === false,
  `songsPlayed=${s.songsPlayed} liftUsed=${s.liftUsed} song=${s.song}`);

// ---- 8) warmth hitting 100 unspent: OVERHEAT ----
await reset();
await comment('Ava', 'go radio!'); // warmth 3
s = await gift('Ava', 199); // medium portrait drawing, warmth 13
await emit(Array.from({ length: 28 }, (_, i) => ({ type: 'comment', name: 'C' + i, text: 'go radio!' }))); // warmth 97
await emit([{ type: 'like', name: 'Grace', count: 40 }]); // warmth +2 = 99
s = await state();
check('warmth at 99 (GLOW-window edge), no overheat yet', s.warmth === 99 && s.overflows === 0,
  `warmth=${s.warmth}`);
const spill = await syncEmit({ type: 'comment', name: 'C99', text: 'go radio!' }); // +3 = 102 unspent
check('warmth hitting 100 unspent: OVERHEAT, warmth spent, signal -25, portrait smudged +2s',
  spill.after.overflows === 1 && spill.after.warmth === 0 &&
  spill.after.signal <= spill.before.signal - 24 &&
  spill.after.drawingDurationMs === spill.before.drawingDurationMs + 2000,
  `overflows=${spill.after.overflows} signal ${spill.before.signal}->${spill.after.signal} dur ${spill.before.drawingDurationMs}->${spill.after.drawingDurationMs}`);

// ---- 9) static expiry penalty absorbed by golden-vinyl shield ----
await reset();
await comment('Ruby', 'go radio!'); // warmth 3, Ruby 1 XP
await emit(Array.from({ length: 5 }, () => ({ type: 'gift', name: 'Ruby', coins: 10 }))); // warmth 33, vinyl pending, Ruby 26 XP
await comment('Vic', 'VINYL'); // no portrait yet: free medium portrait + shield
s = await state();
check('VINYL with no portrait: free medium portrait queued, shield up',
  s.shield === true && s.vinylClaims === 1 &&
  s.queue.some(q => q.name === 'Vic' && q.tier === 'medium'),
  `queue=${JSON.stringify(s.queue)} drawing=${s.drawingNow}`);
await comment('Nina', 'go radio!'); // 3rd crew so STATIC can be spotted, warmth 36
for (const n of ['J1', 'J2', 'J3', 'J4']) s = await gift(n, 999); // warmth 92, queue deep
check('shield setup: shield up, warmth 92, Ruby 26 XP',
  s.shield === true && s.warmth === 92 && s.crew.Ruby.xp === 26,
  `warmth=${s.warmth} shield=${s.shield}`);
await comment('Chaos1', 'STATIC');
s = await state();
check('static storm incoming for shield test', s.hazardActive === true && s.tune === 0, `hazards=${s.hazards}`);
s = await pollUntil(x => x.hazardWins === 1, 56); // 8s window expires uncountered
check('static expiry: golden shield absorbs it (nobody fades, shield spent)',
  s.hazardWins === 1 && s.tune === null && s.shield === false &&
  s.shieldedPenalties === 1 && s.leftCount === 0,
  `wins=${s.hazardWins} shielded=${s.shieldedPenalties} left=${s.leftCount}`);

// ---- 10) Night Crew XP persists in localStorage across reload; reset clears it ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ruby 26 XP Request Regular on top), warmth fresh',
  s.topCrew && s.topCrew.name === 'Ruby' && s.topCrew.xp === 26 && s.topCrew.rank === 'Request Regular' && s.warmth === 0,
  `topCrew=${JSON.stringify(s.topCrew)} warmth=${s.warmth}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('074-slow-radio-crew'));
check('reset clears crew + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 11) portrait still completes into the gallery ----
await reset();
s = await gift('Ava', 10);
s = await pollUntil(x => x.portraitsCompleted >= 1, 32);
check('portrait completes into gallery unchanged',
  s.portraitsCompleted >= 1 && s.gallery.some(g => g.name === 'Ava'),
  `done=${s.portraitsCompleted} gallery=${JSON.stringify(s.gallery)}`);

// ---- 12) flood ----
await reset();
const flood = [];
const texts = ['Velvet Rain', 'go radio!', 'SLOW', 'SWING', 'GLOW', 'STATIC', 'TUNE', 'LIFT', 'VINYL', 'for Ava, hi'];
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
check('flood survived, caps hold, depth state sane (warmth 71, votes 2-2, static spotted + TUNE 2/3, 13 crew)',
  s.totalGifts === 3 && s.warmth === 71 && s.glowClaims === 0 && s.overflows === 0 &&
  s.goldenPending === 0 && Object.keys(s.crew).length === 13 &&
  s.mode === null && s.slowVotes === 2 && s.swingVotes === 2 &&
  s.hazards === 1 && s.tune === 2,
  `gifts=${s.totalGifts} warmth=${s.warmth} crew=${Object.keys(s.crew).length} votes=${s.slowVotes}-${s.swingVotes} hazards=${s.hazards} tune=${s.tune}`);
await page.screenshot({ path: path.join(OUT, '074-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '074-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-074: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
