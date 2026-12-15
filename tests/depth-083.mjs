// Depth proof for 083-talking-host: node tests/depth-083.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (APPLAUSE charge ENCORE claim 60-99 / 100 mic feedback,
// SING/DANCE first-to-3 bit vote with real charge effects, HECKLE x3 vs
// BOO x3 distinct + expiry stealing the spotlight, SPOTLIGHT x3 queue
// comeback + re-arm on drain, GOLDEN MIC every 5 gifts +shield, Studio
// Crew XP ranks persisted in localStorage), depth words exact-match and
// never queued/read aloud, normal comment/like/gift/share/follow/banned
// flow unchanged, 0 pageerrors, screenshots tests/screenshots/depth/083-*.png.
// Speech is 190ms/word, so exact queue assertions use synchronous emit
// batches; idle filler lines may speak during long waits (hype/applause
// assertions are unaffected by them).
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
const URL1 = `http://127.0.0.1:${port}/games/083-talking-host/?sim=1`;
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
async function pollUntil(fn, maxTicks = 56, tickMs = 250) {
  let s = await state();
  for (let i = 0; i < maxTicks && !fn(s); i++) { await page.waitForTimeout(tickMs); s = await state(); }
  return s;
}

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: applause 0, no votes/mode, no heckler/spotlight/mic/shield/crew, periodic heckler armed, queue empty',
  s.applause === 0 && s.encoreClaims === 0 && s.singVotes === 0 && s.danceVotes === 0 && s.mode === null &&
  s.goldenPending === 0 && s.spotlight === null && s.shield === false && s.heckleVotes === 0 &&
  s.topCrew === null && s.queue.length === 0 && s.speaking === false && s.hazards === 0 &&
  s.hazardInMs > 0 && s.hazardInMs <= 50000,
  `applause=${s.applause} mode=${s.mode} hazardInMs=${s.hazardInMs}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#th-header'),
    scene: r('#th-scene'), cta: document.getElementById('th-cta').textContent };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE 48px row, below header, above scene, scene 1370px (baseline 1364, not shrunk)',
  rects.strip.height === 48 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1364 && rects.scene.height <= 1380,
  JSON.stringify(rects));
check('CTA teaches ENCORE/BOO/MIC/SPOTLIGHT', /ENCORE/.test(rects.cta) && /BOO/.test(rects.cta) &&
  /MIC/.test(rects.cta) && /SPOTLIGHT/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '083-idle.png') });

// ---- 2) inactive depth words are no-ops, never queued; exact-match only; waiting viewer can vote ----
await reset();
await emit([{ type: 'comment', name: 'Cleo', text: 'BOO' }, { type: 'comment', name: 'Dan', text: 'SPOTLIGHT' },
  { type: 'comment', name: 'Eve', text: 'MIC' }]); // nothing active
s = await state();
check('BOO/SPOTLIGHT/MIC with nothing active: no-op, no XP, applause untouched, nothing queued or answered',
  s.booWins === 0 && s.spotlightWins === 0 && s.micClaims === 0 && s.applause === 0 &&
  !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve && s.queue.length === 0 && s.answered === 0 &&
  s.totalComments === 3,
  `applause=${s.applause} queue=${s.queue.length}`);
await comment('Hank', 'encore please'); // exact-word only: normal comment, Nova answers it
s = await state();
check('"encore please" is not a command: applause 3, Hank 1 XP, no claim, Nova answering Hank',
  s.applause === 3 && s.encoreClaims === 0 && s.crew.Hank.xp === 1 &&
  s.speaking === true && s.currentName === 'Hank' && s.currentKind === 'comment' && s.answered === 1,
  `applause=${s.applause} current=${s.currentName}`);
await reset();
await emit([{ type: 'comment', name: 'Ben', text: 'hi Nova' },
  { type: 'comment', name: 'Ava', text: 'what is your favourite song?' },
  { type: 'comment', name: 'Ava', text: 'SING' }]); // Ava waits in queue but can still vote
s = await state();
check('waiting viewer can vote: SING counted, Ava comment still queued, applause 6, Ava 3 XP',
  s.singVotes === 1 && s.queue.length === 1 && s.queue[0].name === 'Ava' &&
  s.applause === 6 && s.crew.Ava.xp === 3,
  `votes=${s.singVotes} queue=${JSON.stringify(s.queue)} applause=${s.applause}`);

// ---- 3) normal comment/like/gift/share/follow/banned flow unchanged ----
await reset();
await emit([
  { type: 'comment', name: 'Ava', text: 'hi Nova, love the show!' },
  { type: 'comment', name: 'Liam', text: 'what is your favourite song?' },
  { type: 'comment', name: 'Maya', text: 'you are amazing!' },
  { type: 'like', name: 'Ava', count: 50 },
  { type: 'comment', name: 'Noah', text: 'tell us a joke' },
  { type: 'gift', name: 'Noah', coins: 10 },
  { type: 'gift', name: 'Maya', coins: 199 },
  { type: 'gift', name: 'Liam', coins: 999 },
  { type: 'share', name: 'Ethan' },
  { type: 'follow', name: 'Zoe' },
  { type: 'comment', name: 'Ethan', text: 'you are stupid' },
  { type: 'comment', name: 'Zoe', text: 'hello from Toronto!' },
]);
s = await state();
const feedText = await page.evaluate(() => document.getElementById('th-feed').textContent);
check('normal flow: Ava speaking, Noah gift-jumped to front, queue 9, hype 6, applause 57, look switched, banned filtered+masked',
  s.speaking === true && s.currentName === 'Ava' && s.answered === 1 &&
  s.queue.length === 9 && s.queue[0].name === 'Noah' && s.queue[0].jump === true &&
  s.hype === 6 && s.applause === 57 && s.lookIndex === 1 && s.queueJumps === 1 &&
  s.shoutOuts === 1 && s.lookSwitches === 1 && s.filtered === 1 &&
  s.totalGifts === 3 && s.totalShares === 1 && s.totalFollows === 1 &&
  s.spotlight === 0 && s.spotlightTarget === 'Zoe' && s.crew.Liam.xp === 21 &&
  feedText.includes('***') && !feedText.includes('stupid'),
  `queue=${s.queue.length} hype=${s.hype} applause=${s.applause} look=${s.lookName} spotlight=${s.spotlightTarget}`);

// ---- 4) SING/DANCE bit vote: switchable, first to 3, both effects real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'SING' },
  { type: 'comment', name: 'Ben', text: 'dance' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'SING' }]);
s = await state();
check('SING leading 2-1 but under 3: no bit yet, voters +2 XP, applause untouched, nothing queued',
  s.mode === null && s.singVotes === 2 && s.danceVotes === 1 && s.crew.Ava.xp === 2 &&
  s.applause === 0 && s.queue.length === 0,
  `mode=${s.mode} votes=${s.singVotes}-${s.danceVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'DANCE' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'DANCE' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no bit, no double XP',
  s.mode === null && s.singVotes === 1 && s.danceVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.singVotes}-${s.danceVotes}`);
await comment('Dave', 'DANCE'); // third dance vote
s = await state();
check('first to 3: DANCE bit for ~45s, votes reset',
  s.mode === 'dance' && s.singVotes === 0 && s.danceVotes === 0 && s.modeRemainingMs > 40000,
  `mode=${s.mode} remaining=${s.modeRemainingMs}`);
await emit([{ type: 'share', name: 'Eve' }]); // dance: share applause double +10
s = await state();
check('DANCE effect: share charges applause double (+10), Eve 3 XP', s.applause === 10 && s.crew.Eve.xp === 3,
  `applause=${s.applause}`);
await emit([{ type: 'follow', name: 'Finn' }]); // dance: follow applause double +10
s = await state();
check('DANCE effect: follow charges applause double (10->20)', s.applause === 20, `applause=${s.applause}`);
await emit([{ type: 'comment', name: 'Ivy', text: 'SING' },
  { type: 'comment', name: 'Jack', text: 'SING' }, { type: 'comment', name: 'Kim', text: 'SING' }]);
s = await state();
check('fresh vote first to 3: SING bit replaces DANCE', s.mode === 'sing' && s.modeRemainingMs > 40000,
  `mode=${s.mode}`);
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // sing: like applause double +20, hype +4
s = await state();
check('SING effect: 200 likes charge applause double (20->40), hype 4', s.applause === 40 && s.hype === 4,
  `applause=${s.applause} hype=${s.hype}`);

// ---- 5) ENCORE pumps then claims at 60+; GOLDEN MIC at 5th/10th gift ----
await reset();
await comment('Mia', 'ENCORE'); // under 60: pumps the crowd +6, no XP, not queued
s = await state();
check('ENCORE under 60 pumps applause: 6, no claim, no XP, nothing queued',
  s.applause === 6 && s.encoreClaims === 0 && !s.crew.Mia && s.queue.length === 0, `applause=${s.applause}`);
await reset();
await emit([{ type: 'comment', name: 'Ben', text: 'hi Nova' },
  { type: 'comment', name: 'Ava', text: 'tell us a story' }]); // Ben speaks, Ava queues, applause 6
await emit(Array.from({ length: 10 }, (_, i) => ({ type: 'gift', name: 'G' + (i + 1), coins: 10 })));
s = await state(); // applause 66, golden mics at gift 5 and 10, Ava at back of queue
check('applause charged to 66 (chat+gifts), 2 golden mics pending, Ava back of queue',
  s.applause === 66 && s.giftsSeen === 10 && s.goldenPending === 2 &&
  s.queue[s.queue.length - 1].name === 'Ava',
  `applause=${s.applause} golden=${s.goldenPending} queue=${s.queue.length}`);
const stripDom = await page.evaluate(() => ({
  applause: document.getElementById('d-applause').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
s = await pollUntil(x => x.spotlight !== null, 8); // spotlight watch ticks every 250ms
check('strip DOM shows ENCORE ready/vote/spotlight/rank',
  /ENCORE 66/.test(stripDom.applause) && /SING 0/.test(stripDom.vote) &&
  /SPOTLIGHT/.test(stripDom.context) && /XP/.test(stripDom.rank) &&
  s.spotlightTarget === 'Ava', JSON.stringify(stripDom));
await comment('Ava', 'ENCORE'); // claim: pending comment jumps front, +2 hype, Ava 11 XP
s = await state();
check('ENCORE at 66: claim lands, applause spent, Ava comment front+jump, hype 2, Ava 11 XP Regular',
  s.encoreClaims === 1 && s.applause === 0 && s.hype === 2 &&
  s.queue[0].name === 'Ava' && s.queue[0].jump === true &&
  s.crew.Ava.xp === 11 && s.crew.Ava.rank === 1,
  `claims=${s.encoreClaims} hype=${s.hype} queue0=${JSON.stringify(s.queue[0])}`);
await comment('Vic', 'MIC'); // claims a golden mic: line to front, shield, +1 hype, 15 XP
s = await state();
check('MIC claims golden mic: shield up, golden-mic line front, hype 3, Vic 15 XP on top',
  s.micClaims === 1 && s.goldenPending === 1 && s.shield === true && s.hype === 3 &&
  s.queue[0].name === 'Vic' && s.queue[0].kind === 'golden-mic' &&
  s.crew.Vic.xp === 15 && s.topCrew.name === 'Vic',
  `claims=${s.micClaims} hype=${s.hype} topCrew=${JSON.stringify(s.topCrew)}`);
// feature screenshot in its own setup (ENCORE window + spotlight + golden mics)
await reset();
await emit([{ type: 'comment', name: 'Ben', text: 'hi Nova' },
  { type: 'comment', name: 'Ava', text: 'tell us a story' }]);
await emit(Array.from({ length: 10 }, (_, i) => ({ type: 'gift', name: 'G' + (i + 1), coins: 10 })));
await page.waitForTimeout(400);
await page.screenshot({ path: path.join(OUT, '083-feature.png') });

// ---- 6) HECKLE x3 distinct vs BOO x3 ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'hello' },
  { type: 'comment', name: 'Liam', text: 'hello' }]); // applause 6
await emit([{ type: 'comment', name: 'Chaos1', text: 'HECKLE' },
  { type: 'comment', name: 'Chaos2', text: 'HECKLE' },
  { type: 'comment', name: 'Chaos1', text: 'HECKLE' }]); // duplicate chanter
s = await state();
check('HECKLE x2 distinct (duplicate ignored): chant at 2/3, no heckler yet',
  s.heckleVotes === 2 && s.hazards === 0 && s.hazardActive === false, `heckle=${s.heckleVotes}`);
await comment('Chaos3', 'HECKLE'); // 3rd distinct chanter
s = await state();
check('3rd HECKLE brings the heckler: hazard on, BOO open, chant reset',
  s.hazardActive === true && s.hazards === 1 && s.boo === 0 && s.heckleVotes === 0,
  `hazards=${s.hazards} boo=${s.boo}`);
await comment('Chaos4', 'HECKLE'); // active / 20s cooldown
s = await state();
check('HECKLE inside cooldown is a no-op', s.hazards === 1 && s.heckleVotes === 0, `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'L1', text: 'BOO' },
  { type: 'comment', name: 'L2', text: 'BOO' },
  { type: 'comment', name: 'L2', text: 'BOO' }]); // duplicate
s = await state();
check('BOO x2 distinct (duplicate ignored): heckler still on stage at 2/3',
  s.boo === 2 && s.booWins === 0 && s.hazardActive === true, `boo=${s.boo}`);
await comment('L3', 'BOO');
s = await state();
check('3rd BOO boos the heckler off: +10 applause, heckler spent, booers +5 XP each',
  s.booWins === 1 && s.boo === null && s.hazardActive === false &&
  s.applause === 16 && s.crew.L1.xp === 5,
  `wins=${s.booWins} applause=${s.applause}`);
// hazard screenshot in its own setup (a slow screenshot must not eat the 8s window above)
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'hello' },
  { type: 'comment', name: 'Liam', text: 'hello' }]);
await emit(['Chaos1', 'Chaos2', 'Chaos3'].map(name => ({ type: 'comment', name, text: 'HECKLE' })));
await page.screenshot({ path: path.join(OUT, '083-hazard.png'), animations: 'disabled' });

// ---- 7) heckler expiry penalty: spotlight stolen, hype -2 ----
await reset();
await emit([{ type: 'like', name: 'Grace', count: 100 }, // applause 5, hype 2
  { type: 'comment', name: 'Ava', text: 'hello' },
  { type: 'comment', name: 'Liam', text: 'hello' }]); // applause 11
await emit(['Chaos1', 'Chaos2', 'Chaos3'].map(name => ({ type: 'comment', name, text: 'HECKLE' })));
s = await state();
check('expiry setup: heckler on stage, hype 2, applause 11',
  s.hazardActive === true && s.boo === 0 && s.hype === 2 && s.applause === 11,
  `hype=${s.hype} applause=${s.applause}`);
s = await pollUntil(x => x.hazardWins === 1, 56); // 8s window expires uncountered
check('heckler expiry: steals the spotlight, hype 2->0, applause untouched, heckler spent',
  s.hazardWins === 1 && s.boo === null && s.hype === 0 && s.applause === 11,
  `wins=${s.hazardWins} hype=${s.hype} applause=${s.applause}`);

// ---- 8) SPOTLIGHT x3 back-of-queue comeback + re-arm on drain ----
await reset();
await emit(['Ben', 'Ava', 'Liam', 'Maya', 'Noah'].map(name =>
  ({ type: 'comment', name, text: 'hello Nova' }))); // Ben speaks, queue 4 deep, applause 15
s = await pollUntil(x => x.spotlight !== null, 12);
check('queue 4 deep: SPOTLIGHT opens for back-of-queue Noah',
  s.spotlight === 0 && s.spotlightTarget === 'Noah' && s.applause === 15,
  `spotlight=${s.spotlight} target=${s.spotlightTarget} applause=${s.applause}`);
await emit([{ type: 'comment', name: 'W1', text: 'SPOTLIGHT' },
  { type: 'comment', name: 'W2', text: 'SPOTLIGHT' },
  { type: 'comment', name: 'W2', text: 'SPOTLIGHT' }]); // duplicate
s = await state();
check('SPOTLIGHT x2 distinct (duplicate ignored): still open at 2/3',
  s.spotlight === 2 && s.spotlightWins === 0, `spotlight=${s.spotlight}`);
await comment('W3', 'SPOTLIGHT');
s = await state();
check('3rd SPOTLIGHT lifts Noah to the front: jump, +1 hype, comeback spent, spotlighters +10 XP',
  s.spotlightWins === 1 && s.spotlight === null && s.spotlightUsed === true &&
  s.queue[0].name === 'Noah' && s.queue[0].jump === true && s.hype === 1 &&
  s.crew.W1.xp === 10 && s.crew.W1.rank === 1,
  `wins=${s.spotlightWins} queue0=${JSON.stringify(s.queue[0])} hype=${s.hype}`);
await page.screenshot({ path: path.join(OUT, '083-comeback.png') });
s = await pollUntil(x => x.spotlightUsed === false, 90); // queue drains below 2
check('queue drained: SPOTLIGHT re-armed', s.spotlightUsed === false && s.queue.length < 2,
  `used=${s.spotlightUsed} queue=${s.queue.length}`);

// ---- 9) applause hitting 100 unspent: MIC FEEDBACK ----
await reset();
await emit([{ type: 'like', name: 'Grace', count: 150 }]); // applause 7, hype 3
await emit(Array.from({ length: 15 }, (_, i) => ({ type: 'gift', name: 'G' + (i + 1), coins: 10 })));
s = await state(); // applause 97
check('applause at 97 (ENCORE-window edge), no feedback yet, hype 3',
  s.applause === 97 && s.overflows === 0 && s.hype === 3, `applause=${s.applause} hype=${s.hype}`);
await emit([{ type: 'share', name: 'Eve' }]); // applause +5 = 102 unspent -> feedback
s = await state();
check('applause hitting 100 unspent: MIC FEEDBACK, applause spent, hype 3->0',
  s.overflows === 1 && s.applause === 0 && s.hype === 0,
  `overflows=${s.overflows} hype=${s.hype}`);

// ---- 10) heckler expiry penalty absorbed by golden-mic shield ----
await reset();
await comment('Ruby', 'hello Nova'); // applause 3, Ruby 1 XP, speaking
await emit(Array.from({ length: 5 }, () => ({ type: 'gift', name: 'Ruby', coins: 10 })));
await comment('Vic', 'MIC'); // golden mic: shield, +1 hype
await emit([{ type: 'like', name: 'Grace', count: 100 }]); // applause 38, hype 3
s = await state();
check('shield setup: mic claimed, shield up, applause 38, hype 3, Ruby 26 XP',
  s.shield === true && s.micClaims === 1 && s.applause === 38 && s.hype === 3 && s.crew.Ruby.xp === 26,
  `applause=${s.applause} hype=${s.hype} shield=${s.shield}`);
await emit(['Chaos1', 'Chaos2', 'Chaos3'].map(name => ({ type: 'comment', name, text: 'HECKLE' })));
s = await state();
check('heckler incoming for shield test', s.hazardActive === true && s.boo === 0, `hazards=${s.hazards}`);
s = await pollUntil(x => x.hazardWins === 1, 56); // 8s window expires uncountered
check('heckler expiry: golden shield absorbs it (shield spent, hype/applause untouched)',
  s.hazardWins === 1 && s.boo === null && s.shield === false &&
  s.shieldedPenalties === 1 && s.hype === 3 && s.applause === 38,
  `wins=${s.hazardWins} shielded=${s.shieldedPenalties} hype=${s.hype} applause=${s.applause}`);

// ---- 11) Studio Crew XP persists in localStorage across reload; reset clears it ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ruby 26 XP Front Row on top), applause fresh',
  s.topCrew && s.topCrew.name === 'Ruby' && s.topCrew.xp === 26 && s.topCrew.rank === 'Front Row' && s.applause === 0,
  `topCrew=${JSON.stringify(s.topCrew)} applause=${s.applause}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('083-talking-host-crew'));
check('reset clears crew + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 12) flood ----
await reset();
const texts = ['hello nova', 'SING', 'DANCE', 'ENCORE', 'HECKLE',
  'BOO', 'SPOTLIGHT', 'MIC', 'hi there', 'what is this?'];
const flood = [];
for (let i = 0; i < 20; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: texts[i % texts.length] });
flood.push(
  { type: 'gift', name: 'Fan0', coins: 10 },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'gift', name: 'Fan5', coins: 199 },
  { type: 'like', name: 'Fan0', count: 100 },
  { type: 'share', name: 'Fan0' },
  { type: 'follow', name: 'Fan2' },
);
await emit(flood);
await page.waitForTimeout(400);
s = await state();
check('flood survived, caps hold, depth state sane (applause 71, votes 2-2, HECKLE chant 2/3, queue 10, hype 6, 11 crew, spotlight on Fan19)',
  s.totalGifts === 3 && s.applause === 71 && s.encoreClaims === 0 && s.overflows === 0 &&
  s.goldenPending === 0 && s.queue.length === 10 && s.hype === 6 &&
  Object.keys(s.crew).length === 11 && s.mode === null &&
  s.singVotes === 2 && s.danceVotes === 2 && s.hazards === 0 && s.heckleVotes === 2 &&
  s.spotlight === 0 && s.spotlightTarget === 'Fan19',
  `gifts=${s.totalGifts} applause=${s.applause} queue=${s.queue.length} hype=${s.hype} crew=${Object.keys(s.crew).length} votes=${s.singVotes}-${s.danceVotes} heckle=${s.heckleVotes} spotlight=${s.spotlightTarget}`);
await page.screenshot({ path: path.join(OUT, '083-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '083-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-083: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
