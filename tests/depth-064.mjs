// Depth proof for 064-bead-charms: node tests/depth-064.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (SPARKLE TWEEZE 60-99 flurry +24 beads/glitter/+15 support
// / 100 BEAD SPILL -16 placed, PASTEL/NEON first-to-3 vote with real effects,
// studio-cat PAW vs SHOO x3 + expiry penalty -20 placed/top supporter -10,
// THREAD x3 back-of-queue comeback, GOLDEN BEAD every 5 gifts front+shield,
// Bead Crew XP ranks persisted in localStorage), normal me/gift flow
// unchanged, session-complete guard, 0 pageerrors, screenshots
// tests/screenshots/depth/064-*.png. Charms auto-place 4 beads/50ms and
// finish in ~3s, so placed/current assertions use immediate reads or
// cycle-immune observables (sparkle, XP, supporter points, counters).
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
const URL1 = `http://127.0.0.1:${port}/games/064-bead-charms/?sim=1`;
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
  await page.waitForTimeout(500); // gift queue FIFO gap 350ms + run
  return state();
}
const reset = async () => { await page.evaluate(() => window.__tiklive.reset()); await page.waitForTimeout(250); };
const qNames = s => s.queue.map(q => q.name);

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: sparkle 0, no votes/mode, no paw/thread/bead/shield/crew, periodic paw armed, decorative charm making',
  s.sparkle === 0 && s.tweezeClaims === 0 && s.pastelVotes === 0 && s.neonVotes === 0 && s.mode === null &&
  s.goldenPending === 0 && s.thread === null && s.shield === false &&
  s.topCrew === null && s.phase === 'making' && s.current && s.current.auto === true &&
  s.paws === 0 && s.pawInMs > 0 && s.pawInMs <= 50000,
  `sparkle=${s.sparkle} mode=${s.mode} pawInMs=${s.pawInMs} current=${s.current && s.current.name}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#bc-header'), scene: r('#bc-scene'),
    cta: document.getElementById('bc-cta').textContent, ctaBottom: r('#bc-cta').bottom };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above scene, scene >=890px (not shrunk), CTA bottom <=1400',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 890 && rects.ctaBottom <= 1400,
  JSON.stringify(rects));
check('CTA teaches TWEEZE/SHOO/BEAD', /TWEEZE/.test(rects.cta) && /SHOO/.test(rects.cta) && /BEAD/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '064-idle.png') });

// ---- 2) normal me/gift unchanged; inactive depth words are no-ops ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'me' },
  { type: 'comment', name: 'Liam', text: 'me' }]); // chat charge +3 each
s = await gift('Ava', 10); // small gift: sparkle +6, Ava heart upgrade, support 10
check('normal me+gift: Ava making heart charm, Liam queued, sparkle 12, Ava 6 XP, Ava 10 support, giftsSeen 1',
  s.current.name === 'Ava' && s.current.shape === 'heart' && qNames(s).includes('Liam') &&
  s.sparkle === 12 && s.crew.Ava.xp === 6 && s.supporters.Ava === 10 && s.giftsSeen === 1 && s.mode === null,
  `current=${s.current.name}/${s.current.shape} queue=${qNames(s)} sparkle=${s.sparkle}`);
await emit([ // SHOO no paw, THREAD not open, BEAD none pending, PAW <3 crew
  { type: 'comment', name: 'Cleo', text: 'SHOO' }, { type: 'comment', name: 'Dan', text: 'THREAD' },
  { type: 'comment', name: 'Eve', text: 'BEAD' }, { type: 'comment', name: 'Finn', text: 'PAW' }]);
s = await state();
check('SHOO/THREAD/BEAD/PAW with nothing active: no-op, no XP, sparkle/queue untouched',
  s.shooWins === 0 && s.threadWins === 0 && s.beadClaims === 0 && s.paws === 0 &&
  s.sparkle === 12 && qNames(s).includes('Liam') &&
  !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve && !s.crew.Finn,
  `sparkle=${s.sparkle} queue=${qNames(s)}`);
await comment('Hank', 'tweeze please'); // exact-word only: normal chat charge
s = await state();
check('"tweeze please" is not a command: Hank not queued, sparkle 15, Hank 1 XP, no flurry',
  !qNames(s).includes('Hank') && s.current.name !== 'Hank' && s.sparkle === 15 &&
  s.tweezeClaims === 0 && s.crew.Hank.xp === 1,
  `queue=${qNames(s)} sparkle=${s.sparkle}`);
await emit([{ type: 'follow', name: 'Maya' }]); // joins queue, sparkle +5
s = await state();
check('follow unchanged: Maya queued, sparkle 20, Maya 5 XP, Maya 5 support',
  qNames(s).includes('Maya') && s.sparkle === 20 && s.crew.Maya.xp === 5 && s.supporters.Maya === 5,
  `queue=${qNames(s)} sparkle=${s.sparkle}`);

// ---- 3) PASTEL/NEON vote: switchable, first to 3, both effects real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'PASTEL' },
  { type: 'comment', name: 'Ben', text: 'neon' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'PASTEL' }]);
s = await state();
check('PASTEL leading 2-1 but under 3: no finish yet, voters +2 XP, nobody queued',
  s.mode === null && s.pastelVotes === 2 && s.neonVotes === 1 && s.crew.Ava.xp === 2 && s.queueCount === 0,
  `mode=${s.mode} votes=${s.pastelVotes}-${s.neonVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'NEON' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'NEON' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no finish, no double XP',
  s.mode === null && s.pastelVotes === 1 && s.neonVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.pastelVotes}-${s.neonVotes}`);
await comment('Dave', 'NEON'); // third neon vote
s = await state();
check('first to 3: NEON finish for ~45s, votes reset',
  s.mode === 'neon' && s.pastelVotes === 0 && s.neonVotes === 0 && s.modeRemainingMs > 40000,
  `mode=${s.mode} remaining=${s.modeRemainingMs}`);
s = await gift('Eve', 10); // small gift: sparkle 6+5 neon bonus, support 10+5
check('NEON effect: small gift sparkle 11 (6+5 bonus), Eve 15 support (10+5), Eve 5 XP',
  s.sparkle === 11 && s.supporters.Eve === 15 && s.crew.Eve.xp === 5,
  `sparkle=${s.sparkle} support=${s.supporters.Eve}`);
await emit([{ type: 'comment', name: 'Ivy', text: 'PASTEL' },
  { type: 'comment', name: 'Jack', text: 'PASTEL' }, { type: 'comment', name: 'Kim', text: 'PASTEL' }]);
s = await state();
check('fresh vote first to 3: PASTEL finish replaces NEON', s.mode === 'pastel' && s.modeRemainingMs > 40000,
  `mode=${s.mode}`);
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // pastel: sparkle double +20
s = await state();
check('PASTEL effect: 200 likes charge sparkle double (+20 -> 31)',
  s.sparkle === 31, `sparkle=${s.sparkle}`);

// ---- 4) TWEEZE charges then flurries at 60; GOLDEN BEAD at 5th gift ----
await reset();
await comment('Mia', 'TWEEZE'); // under 60: taps tweezers +6, no queue join, no XP
s = await state();
check('TWEEZE under 60 adds sparkle: 6, no flurry, Mia not queued, no XP',
  s.sparkle === 6 && s.tweezeClaims === 0 && !qNames(s).includes('Mia') && !s.crew.Mia,
  `sparkle=${s.sparkle} queue=${qNames(s)}`);
await reset();
s = await gift('Ava', 10);   // sparkle 6, Ava support 10
s = await gift('Liam', 199); // sparkle 16, Liam support 30
s = await gift('Ava', 199);  // sparkle 26, Ava support 40
s = await gift('Liam', 10);  // sparkle 32, Liam support 40
check('sparkle charged to 32 (gifts), Ava/Liam 40 support each, no bead yet',
  s.sparkle === 32 && s.giftsSeen === 4 && s.goldenPending === 0 &&
  s.supporters.Ava === 40 && s.supporters.Liam === 40,
  `sparkle=${s.sparkle} supporters=${JSON.stringify(s.supporters)}`);
s = await gift('Ava', 10); // 5th gift: golden bead raised, sparkle 38, Ava 50
check('5th gift: GOLDEN BEAD pending, sparkle 38, Ava 50 support',
  s.goldenPending === 1 && s.sparkle === 38 && s.supporters.Ava === 50,
  `golden=${s.goldenPending} sparkle=${s.sparkle}`);
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // +10 sparkle = 48
await emit([{ type: 'share', name: 'Ava' }, { type: 'follow', name: 'Liam' }]); // sparkle 58, Ava 55, Liam 45
await comment('Heidi', 'so cosy!'); // chat charge +3 = 61 (TWEEZE window)
s = await state();
check('likes/share/follow/chat charge sparkle to 61 (TWEEZE window), Ava 55 Liam 45 support',
  s.sparkle === 61 && s.supporters.Ava === 55 && s.supporters.Liam === 45,
  `sparkle=${s.sparkle} supporters=${JSON.stringify(s.supporters)}`);
const stripDom = await page.evaluate(() => ({
  sparkle: document.getElementById('d-sparkle').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows TWEEZE ready/vote/bead/rank',
  /TWEEZE 61/.test(stripDom.sparkle) && /PASTEL 0/.test(stripDom.vote) &&
  /BEAD/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '064-feature.png') });
await comment('Ava', 'TWEEZE'); // flurry: +24 beads, glitter, +15 support, sparkle spent
s = await state();
check('TWEEZE at 61: flurry, sparkle spent, current charm glittered, Ava 70 support, Ava Tweezer Pro (31 XP)',
  s.tweezeClaims === 1 && s.sparkle === 0 && s.current && s.current.glitter === true &&
  s.supporters.Ava === 70 && s.crew.Ava.xp === 31 && s.crew.Ava.rank === 2,
  `claims=${s.tweezeClaims} current=${s.current && s.current.name} glitter=${s.current && s.current.glitter}`);
await comment('Vic', 'BEAD'); // claims golden bead: front/current star, +20 support, shield
s = await state();
check('BEAD claims golden bead: Vic front-or-current with star charm, shield up, Vic 20 support, Vic 15 XP',
  s.beadClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  ((s.current.name === 'Vic' && s.current.shape === 'star') ||
   (s.queue[0] && s.queue[0].name === 'Vic' && s.queue[0].shape === 'star')) &&
  s.supporters.Vic === 20 && s.crew.Vic.xp === 15,
  `claims=${s.beadClaims} current=${s.current.name}/${s.current.shape} queue=${qNames(s)}`);

// ---- 5) studio-cat PAW vs SHOO x3 ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'me' },
  { type: 'comment', name: 'Liam', text: 'me' },
  { type: 'comment', name: 'Maya', text: 'me' }]); // sparkle 9, crew 3
await comment('Chaos1', 'PAW');
s = await state();
check('PAW spotted: hazard on, SHOO open, spotter tally up',
  s.pawActive === true && s.paws === 1 && s.shoo === 0 &&
  s.topPawCaller.name === 'Chaos1',
  `paws=${s.paws} shoo=${s.shoo}`);
await page.screenshot({ path: path.join(OUT, '064-hazard.png') });
await comment('Chaos2', 'PAW'); // active / 20s cooldown
s = await state();
check('second PAW inside cooldown is a no-op', s.paws === 1, `paws=${s.paws}`);
await emit([{ type: 'comment', name: 'L1', text: 'SHOO' },
  { type: 'comment', name: 'L2', text: 'SHOO' },
  { type: 'comment', name: 'L2', text: 'SHOO' }]); // duplicate
s = await state();
check('SHOO x2 distinct (duplicate ignored): paw still raised at 2/3',
  s.shoo === 2 && s.shooWins === 0 && s.pawActive === true, `shoo=${s.shoo}`);
await comment('L3', 'SHOO');
s = await state();
check('3rd SHOO shoos the cat: +10 sparkle, shoo crew +5 XP each',
  s.shooWins === 1 && s.shoo === null && s.pawActive === false &&
  s.sparkle === 19 && s.crew.L1.xp === 5,
  `wins=${s.shooWins} sparkle=${s.sparkle}`);

// ---- 6) paw expiry penalty; THREAD x3 back-of-queue comeback ----
await reset();
await emit(['Ava', 'Liam', 'Maya'].map(n => ({ type: 'comment', name: n, text: 'cosy!' }))); // crew 3, sparkle 9
s = await gift('Ava', 199); // sparkle 19, Ava top supporter 30
await comment('Chaos1', 'PAW');
s = await state();
check('expiry setup: paw over Ava 30 support, sparkle 19',
  s.pawActive === true && s.shoo === 0 && s.supporters.Ava === 30 && s.sparkle === 19,
  `supporters=${JSON.stringify(s.supporters)} sparkle=${s.sparkle}`);
await page.waitForTimeout(8400); // 8s window expires uncountered
s = await state();
check('paw expiry: top supporter Ava knocked 30->20, paw spent',
  s.pawWins === 1 && s.pawActive === false && s.shoo === null && s.supporters.Ava === 20,
  `wins=${s.pawWins} supporters=${JSON.stringify(s.supporters)}`);
await reset();
await emit(['Ava', 'Liam', 'Maya', 'Noah', 'Eve'].map(n => ({ type: 'comment', name: n, text: 'me' })));
await page.waitForTimeout(400); // thread watch ticks at 250ms
s = await state();
check('4+ waiting: THREAD comeback opens for back-of-queue Eve',
  s.thread === 0 && s.threadTarget === 'Eve' && s.current.name === 'Ava',
  `thread=${s.thread}/${s.threadTarget} queue=${qNames(s)}`);
await emit([{ type: 'comment', name: 'W1', text: 'THREAD' },
  { type: 'comment', name: 'W2', text: 'THREAD' }, { type: 'comment', name: 'W2', text: 'THREAD' }]); // duplicate
s = await state();
check('THREAD x2 distinct (duplicate ignored): still open at 2/3',
  s.thread === 2 && s.threadWins === 0, `thread=${s.thread}`);
await comment('W3', 'THREAD');
s = await state();
check('3rd THREAD threads Eve to queue front +20 support, thread crew +10 XP, comeback spent',
  s.threadWins === 1 && s.thread === null && s.threadUsed === true &&
  s.queue[0].name === 'Eve' && s.supporters.Eve === 20 && s.crew.W1.xp === 10 && s.crew.W1.rank === 1,
  `wins=${s.threadWins} queue=${qNames(s)}`);
await page.screenshot({ path: path.join(OUT, '064-thread.png') });

// ---- 7) sparkle hitting 100 unspent: BEAD SPILL ----
await reset();
await emit(['C1', 'C2', 'C3', 'C4', 'C5'].map(n => ({ type: 'comment', name: n, text: 'cosy!' }))); // sparkle 15
await emit(['P1', 'P2', 'P3', 'P4', 'P5'].map(n => ({ type: 'comment', name: n, text: 'TWEEZE' }))); // sparkle 45
s = await gift('Ava', 10);   // sparkle 51
s = await gift('Liam', 199); // sparkle 61
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // sparkle 71
await emit([{ type: 'share', name: 'Heidi' }, { type: 'follow', name: 'Omar' }]); // sparkle 81
await emit(['D1', 'D2', 'D3', 'D4', 'D5'].map(n => ({ type: 'comment', name: n, text: 'cosy!' }))); // sparkle 96
s = await state();
check('sparkle at 96 (TWEEZE-window edge), no spill yet', s.sparkle === 96 && s.spills === 0,
  `sparkle=${s.sparkle}`);
await emit([{ type: 'like', name: 'Grace', count: 75 }]); // sparkle +3 = 99
s = await state();
check('sparkle at 99, banked for the penalty', s.sparkle === 99 && s.spills === 0, `sparkle=${s.sparkle}`);
await comment('D6', 'cosy!'); // chat charge +3 = 102 unspent -> spill
s = await state();
check('sparkle hitting 100 unspent: BEAD SPILL, sparkle spent',
  s.spills === 1 && s.sparkle === 0, `spills=${s.spills} sparkle=${s.sparkle}`);

// ---- 8) paw expiry penalty absorbed by golden-bead shield ----
await reset();
for (let i = 0; i < 5; i++) s = await gift('Ava', 10); // sparkle 30, Ava 50 support, bead pending
await comment('Vic', 'BEAD'); // front/current star + shield
await comment('Maya', 'cosy!'); // 3rd crew so PAW can be spotted, sparkle 33
s = await state();
check('shield setup: bead claimed, shield up, Ava top supporter 50',
  s.shield === true && s.beadClaims === 1 && s.supporters.Ava === 50 && s.supporters.Vic === 20,
  `supporters=${JSON.stringify(s.supporters)} current=${s.current.name} queue=${qNames(s)}`);
await comment('Chaos1', 'PAW');
s = await state();
check('paw incoming for shield test', s.pawActive === true && s.shoo === 0, `paws=${s.paws}`);
await page.waitForTimeout(8400); // 8s window expires uncountered
s = await state();
check('paw expiry: golden shield absorbs the penalty (Ava holds 50, shield spent)',
  s.pawWins === 1 && s.pawActive === false && s.shoo === null &&
  s.shield === false && s.shieldedPenalties === 1 && s.supporters.Ava === 50,
  `wins=${s.pawWins} shielded=${s.shieldedPenalties} supporters=${JSON.stringify(s.supporters)}`);

// ---- 9) Bead Crew XP persists in localStorage across reload; reset clears it ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ava 25 XP Tweezer Pro on top), sparkle fresh',
  s.topCrew && s.topCrew.name === 'Ava' && s.topCrew.xp === 25 && s.topCrew.rank === 'Tweezer Pro' && s.sparkle === 0,
  `topCrew=${JSON.stringify(s.topCrew)} sparkle=${s.sparkle}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('064-bead-charms-crew'));
check('reset clears crew + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 10) session-complete guard: depth words/gifts no-op, fresh wall after ----
await emit(['Ava', 'Liam', 'Maya', 'Noah', 'Eve'].map(n => ({ type: 'comment', name: n, text: 'me' })));
for (let i = 0; i < 160 && s.phase !== 'session-complete'; i++) { await page.waitForTimeout(250); s = await state(); }
check('gallery target reached: session-complete, sparkle 15 (5 me chats), giftsSeen 0',
  s.phase === 'session-complete' && s.sessionCharms >= 3 && s.sparkle === 15 && s.giftsSeen === 0,
  `phase=${s.phase} sessionCharms=${s.sessionCharms} sparkle=${s.sparkle}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'TWEEZE' }, { type: 'comment', name: 'Dan', text: 'PASTEL' },
  { type: 'comment', name: 'Eve', text: 'SHOO' }, { type: 'comment', name: 'Finn', text: 'BEAD' }]);
s = await gift('Leo', 10); // gift during celebration: normal queue-jump only, no depth effects
await page.screenshot({ path: path.join(OUT, '064-results.png') });
check('session-complete guard: depth words + gift are no-ops (sparkle/votes/bead frozen, no Leo XP, Leo queued normally)',
  s.phase === 'session-complete' && s.tweezeClaims === 0 && s.pastelVotes === 0 && s.mode === null &&
  s.goldenPending === 0 && s.beadClaims === 0 && s.sparkle === 15 && s.giftsSeen === 0 &&
  !s.crew.Leo && qNames(s).includes('Leo') && s.supporters.Leo === 10,
  `phase=${s.phase} sparkle=${s.sparkle} giftsSeen=${s.giftsSeen} queue=${qNames(s)}`);
for (let i = 0; i < 80 && s.phase === 'session-complete'; i++) { await page.waitForTimeout(250); s = await state(); }
check('fresh gallery wall auto-starts: session/sparkle/mode/shield/bead reset, crew XP persists (Ava 1)',
  s.phase !== 'session-complete' && s.sessionCharms === 0 && s.sparkle === 0 &&
  s.mode === null && s.shield === false && s.goldenPending === 0 && s.crew.Ava.xp === 1,
  `phase=${s.phase} sparkle=${s.sparkle} gallery=${s.galleryCount}`);

// ---- 11) flood ----
await reset();
const flood = [];
const texts = ['cosy!', 'PASTEL', 'NEON', 'TWEEZE', 'PAW', 'SHOO', 'THREAD', 'BEAD', 'me', 'PASTEL'];
for (let i = 0; i < 20; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: texts[i % texts.length] });
await emit(flood);
await emit([
  { type: 'gift', name: 'Fan0', coins: 10 },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'gift', name: 'Fan5', coins: 999 },
]);
await page.waitForTimeout(1800); // gift FIFO drains (350ms gaps)
await emit([
  { type: 'like', name: 'Fan0', count: 100 },
  { type: 'share', name: 'Fan0' },
]);
await page.waitForTimeout(1000);
await emit([{ type: 'follow', name: 'Fan2' }]);
await page.waitForTimeout(900);
s = await state();
check('flood survived, caps hold, depth state sane (sparkle 74, pastel mode, vote 1-1, paw spotted + SHOO 2/3, 12 crew, Fan18 queued)',
  s.totalGifts === 3 && s.sparkle === 74 && s.tweezeClaims === 0 && s.spills === 0 &&
  s.goldenPending === 0 && Object.keys(s.crew).length === 12 &&
  s.mode === 'pastel' && s.pastelVotes === 1 && s.neonVotes === 1 &&
  s.paws === 1 && s.shoo === 2 && s.phase !== 'session-complete' && qNames(s).includes('Fan18'),
  `gifts=${s.totalGifts} sparkle=${s.sparkle} crew=${Object.keys(s.crew).length} queue=${qNames(s)} current=${s.current && s.current.name}`);
await page.screenshot({ path: path.join(OUT, '064-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '064-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-064: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
