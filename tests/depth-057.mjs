// Depth proof for 057-live-concert: node tests/depth-057.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (AMP charge SOLO 60-99 shred +8% hype/+15pts/spotlight /
// 100 FEEDBACK -6% hype, BALLAD/ANTHEM first-to-3 vote with real point
// bonuses, rain shower vs UMBRELLA x3 + expiry penalty -6% hype/phone
// lights doused, LIFT x3 back-rows comeback re-armed per set, GOLDEN PICK
// every 5 gifts PICK front+spotlight+shield, Pit Crew XP ranks persisted
// in localStorage), normal join/gift/surf flow unchanged, 0 pageerrors,
// screenshots tests/screenshots/depth/057-*.png. Hype decays 0.25%/s, so
// hype assertions are deltas with slack; amp/points/XP are exact.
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
const URL1 = `http://127.0.0.1:${port}/games/057-live-concert/?sim=1`;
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
  await page.waitForTimeout(600); // moment FIFO gap 250ms + run
  return state();
}
const reset = async () => { await page.evaluate(() => window.__tiklive.reset()); await page.waitForTimeout(250); };

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: amp 0, no votes/mode, no rain/lift/pick/shield/crew, periodic rain armed, 6 AI house fans, set 1',
  s.amp === 0 && s.solos === 0 && s.balladVotes === 0 && s.anthemVotes === 0 && s.mode === null &&
  s.goldenPending === 0 && s.lift === null && s.shield === false &&
  s.topCrew === null && s.setNumber === 1 && s.realFans === 0 && s.crowd === 6 &&
  s.rains === 0 && s.rainInMs > 0 && s.rainInMs <= 50000,
  `amp=${s.amp} mode=${s.mode} rainInMs=${s.rainInMs} crowd=${s.crowd}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#lc-header'), scene: r('#lc-venue'),
    cta: document.getElementById('lc-cta').textContent, ctaBottom: r('#lc-cta').bottom };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above scene, scene >=1006px (not shrunk), CTA bottom <=1400',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1006 && rects.ctaBottom <= 1400,
  JSON.stringify(rects));
check('CTA teaches SOLO/UMBRELLA/PICK', /SOLO/.test(rects.cta) && /UMBRELLA/.test(rects.cta) && /PICK/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '057-idle.png') });

// ---- 2) normal join/gift unchanged; inactive depth words are no-ops ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'front row energy!' },
  { type: 'comment', name: 'Liam', text: 'lets gooo' }]);
s = await gift('Ava', 10); // small gift phone light
check('normal join+gift: Ava+Liam real fans, amp 12, Ava 6 XP, Ava 12 pts top, phone light on',
  s.realFans === 2 && s.amp === 12 && s.crew.Ava.xp === 6 && s.mode === null &&
  s.topContributors[0].name === 'Ava' && s.topContributors[0].points === 12 &&
  s.phoneLightNames.includes('Ava'),
  `amp=${s.amp} top=${JSON.stringify(s.topContributors[0])}`);
await emit([ // UMBRELLA no rain, LIFT not open, PICK none pending, RAIN <3 real
  { type: 'comment', name: 'Cleo', text: 'UMBRELLA' }, { type: 'comment', name: 'Dan', text: 'LIFT' },
  { type: 'comment', name: 'Eve', text: 'PICK' }, { type: 'comment', name: 'Finn', text: 'RAIN' }]);
s = await state();
check('UMBRELLA/LIFT/PICK/RAIN with nothing active: no-op, no XP, amp/fans untouched',
  s.umbrellaWins === 0 && s.liftWins === 0 && s.pickClaims === 0 && s.rains === 0 &&
  s.amp === 12 && s.realFans === 2 &&
  !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve && !s.crew.Finn,
  `amp=${s.amp} real=${s.realFans}`);
await comment('Hank', 'solo please'); // exact-word only: normal comment, joins crowd
s = await state();
check('"solo please" is not a command: Hank joined, amp 15, Hank 1 XP, no solo',
  s.realFans === 3 && s.amp === 15 && s.solos === 0 && s.crew.Hank.xp === 1,
  `real=${s.realFans} amp=${s.amp}`);
await comment('Maya', 'surf'); // existing command untouched by depth words
await page.waitForTimeout(400);
s = await state();
check('SURF still works: Maya surfing or queued, amp 18 (comment charge)',
  (s.surfing === 'Maya' || s.surfQueue.includes('Maya')) && s.amp === 18,
  `surfing=${s.surfing} queue=${s.surfQueue} amp=${s.amp}`);

// ---- 3) BALLAD/ANTHEM vote: switchable, first to 3, both effects real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'BALLAD' },
  { type: 'comment', name: 'Ben', text: 'anthem' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'BALLAD' }]);
s = await state();
check('BALLAD leading 2-1 but under 3: no vibe yet, voters +2 XP, nobody joined',
  s.mode === null && s.balladVotes === 2 && s.anthemVotes === 1 && s.crew.Ava.xp === 2 && s.realFans === 0,
  `mode=${s.mode} votes=${s.balladVotes}-${s.anthemVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'ANTHEM' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'ANTHEM' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no vibe, no double XP',
  s.mode === null && s.balladVotes === 1 && s.anthemVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.balladVotes}-${s.anthemVotes}`);
await comment('Dave', 'BALLAD'); // 2-2
await comment('Eve', 'BALLAD'); // third ballad vote
s = await state();
check('first to 3: BALLAD vibe for ~45s, votes reset',
  s.mode === 'ballad' && s.balladVotes === 0 && s.anthemVotes === 0 && s.modeRemainingMs > 40000,
  `mode=${s.mode} remaining=${s.modeRemainingMs}`);
await emit([{ type: 'share', name: 'Heidi' }, { type: 'follow', name: 'Omar' }]);
s = await state();
check('BALLAD effect: share+follow earn 15 pts each (10+5 bonus), amp 10, Omar front row',
  s.topContributors[0].points === 15 && s.amp === 10 && s.frontRowNames.includes('Omar'),
  `top=${JSON.stringify(s.topContributors)} amp=${s.amp}`);
await emit([{ type: 'comment', name: 'Ivy', text: 'ANTHEM' },
  { type: 'comment', name: 'Jack', text: 'ANTHEM' }, { type: 'comment', name: 'Kim', text: 'ANTHEM' }]);
s = await state();
check('fresh vote first to 3: ANTHEM vibe replaces BALLAD', s.mode === 'anthem' && s.modeRemainingMs > 40000,
  `mode=${s.mode}`);
s = await gift('Leo', 10); // small gift 10 pts + 10 anthem bonus
check('ANTHEM effect: small gift earns 20 pts (10+10 bonus), amp 16, Leo top',
  s.topContributors[0].name === 'Leo' && s.topContributors[0].points === 20 && s.amp === 16,
  `top=${JSON.stringify(s.topContributors[0])} amp=${s.amp}`);

// ---- 4) SOLO charges then shreds at 60; GOLDEN PICK at 5th gift ----
await reset();
await comment('Mia', 'SOLO'); // under 60: calls for solo +6, joins crowd
s = await state();
check('SOLO under 60 adds amp: 6, no solo, Mia joined, no XP',
  s.amp === 6 && s.solos === 0 && s.realFans === 1 && !s.crew.Mia,
  `amp=${s.amp} real=${s.realFans}`);
await reset();
s = await gift('Ava', 10);   // amp 6
s = await gift('Liam', 199); // amp 16
s = await gift('Ava', 199);  // amp 26
s = await gift('Liam', 10);  // amp 32
check('amp charged to 32 (gifts), 2 real fans, no golden pick yet',
  s.amp === 32 && s.realFans === 2 && s.giftsSeen === 4 && s.goldenPending === 0,
  `amp=${s.amp} real=${s.realFans}`);
s = await gift('Ava', 10); // 5th gift: golden pick flicked, amp 38
check('5th gift: GOLDEN PICK pending, amp 38', s.goldenPending === 1 && s.amp === 38,
  `golden=${s.goldenPending} amp=${s.amp}`);
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // +10 amp = 48
s = await state();
check('200 likes charge amp to 48', s.amp === 48, `amp=${s.amp}`);
await emit([{ type: 'share', name: 'Heidi' }, { type: 'follow', name: 'Omar' }]); // amp 58
await comment('Heidi', 'best show ever'); // comment charge +3 = 61 (SOLO window)
s = await state();
check('share/follow/comment charge amp to 61 (SOLO window), 4 real fans',
  s.amp === 61 && s.realFans === 4, `amp=${s.amp} real=${s.realFans}`);
const stripDom = await page.evaluate(() => ({
  amp: document.getElementById('d-amp').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows SOLO ready/vote/pick/rank',
  /SOLO 61/.test(stripDom.amp) && /BALLAD 0/.test(stripDom.vote) &&
  /PICK/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '057-feature.png') });
const hypeBeforeSolo = s.hype;
await comment('Ava', 'SOLO'); // guitarist shreds: +8% hype, +15 pts, spotlight
s = await state();
check('SOLO at 61: shreds, amp spent, hype +8ish, Ava spotlit, Ava 234 pts top, Ava Front-Row Faithful (28 XP)',
  s.solos === 1 && s.amp === 0 && s.hype >= hypeBeforeSolo + 6 &&
  s.spotlitNames.includes('Ava') &&
  s.topContributors[0].name === 'Ava' && s.topContributors[0].points === 234 &&
  s.crew.Ava.xp === 28 && s.crew.Ava.rank === 2,
  `solos=${s.solos} hype=${hypeBeforeSolo}->${s.hype} top=${JSON.stringify(s.topContributors[0])}`);
await comment('Vic', 'PICK'); // catches golden pick: front row, spotlight, shield
s = await state();
check('PICK catches golden pick: Vic front row + spotlit, shield up, Vic 15 XP',
  s.pickClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  s.frontRowNames.includes('Vic') && s.spotlitNames.includes('Vic') && s.crew.Vic.xp === 15,
  `claims=${s.pickClaims} front=${s.frontRowNames}`);
await page.screenshot({ path: path.join(OUT, '057-solo.png') });

// ---- 5) rain shower vs UMBRELLA x3 ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'lets go' },
  { type: 'comment', name: 'Liam', text: 'lets go' },
  { type: 'comment', name: 'Maya', text: 'lets go' }]); // 3 real fans, amp 9
await comment('Chaos1', 'RAIN');
s = await state();
check('RAIN spotted: hazard on, UMBRELLA open, spotter tally up',
  s.rainActive === true && s.rains === 1 && s.umbrella === 0 &&
  s.topRainCaller.name === 'Chaos1' && s.realFans === 3,
  `rains=${s.rains} umbrella=${s.umbrella}`);
await comment('Chaos2', 'RAIN'); // active / 20s cooldown
s = await state();
check('second RAIN inside cooldown is a no-op', s.rains === 1, `rains=${s.rains}`);
await emit([{ type: 'comment', name: 'L1', text: 'UMBRELLA' },
  { type: 'comment', name: 'L2', text: 'UMBRELLA' },
  { type: 'comment', name: 'L2', text: 'UMBRELLA' }]); // duplicate
s = await state();
check('UMBRELLA x2 distinct (duplicate ignored): rain still falling at 2/3',
  s.umbrella === 2 && s.umbrellaWins === 0 && s.rainActive === true, `umbrella=${s.umbrella}`);
await comment('L3', 'UMBRELLA');
s = await state();
check('3rd UMBRELLA covers the crowd: +10 amp (19), umbrella crew +5 XP each, fans intact',
  s.umbrellaWins === 1 && s.umbrella === null && s.rainActive === false &&
  s.amp === 19 && s.crew.L1.xp === 5 && s.realFans === 3,
  `wins=${s.umbrellaWins} amp=${s.amp}`);

// ---- 6) rain expiry penalty; LIFT x3 back-rows comeback ----
await reset();
s = await gift('Ava', 10);  // amp 6, phone light
s = await gift('Liam', 10); // amp 12
s = await gift('Maya', 10); // amp 18, 3 real fans, 3 phone lights
const hypeBeforeRain = s.hype;
await comment('Chaos1', 'RAIN');
s = await state();
check('expiry setup: rain incoming over 3 real fans, 3 phone lights up',
  s.rainActive === true && s.umbrella === 0 && s.phoneLightNames.length === 3,
  `rains=${s.rains} phones=${s.phoneLightNames}`);
await page.screenshot({ path: path.join(OUT, '057-hazard.png') });
await page.waitForTimeout(8400); // 8s window expires uncountered (screenshot time counts)
s = await state();
check('rain expiry: hype -6ish (plus decay), every phone light doused',
  s.rainWins === 1 && s.rainActive === false && s.umbrella === null &&
  s.hype <= hypeBeforeRain - 5 && s.phoneLightNames.length === 0,
  `rainWins=${s.rainWins} hype=${hypeBeforeRain}->${s.hype} phones=${s.phoneLightNames}`);
await reset();
await emit(['Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6'].map(n => ({ type: 'comment', name: n, text: 'standing here' })));
await page.waitForTimeout(100); // lift opens on 6th real fan
s = await state();
check('6 real fans standing: LIFT comeback opens', s.lift === 0 && s.realFans === 6,
  `lift=${s.lift} real=${s.realFans}`);
await emit([{ type: 'comment', name: 'W1', text: 'LIFT' },
  { type: 'comment', name: 'W2', text: 'LIFT' }, { type: 'comment', name: 'W2', text: 'LIFT' }]); // duplicate
s = await state();
check('LIFT x2 distinct (duplicate ignored): still open at 2/3',
  s.lift === 2 && s.liftWins === 0, `lift=${s.lift}`);
const hypeBeforeLift = s.hype;
await comment('W3', 'LIFT');
s = await state();
check('3rd LIFT brings back 3 fans (Q4,Q5,Q6) to front row, hype +4ish, lift crew +10 XP, comeback spent',
  s.liftWins === 1 && s.lift === null && s.liftUsed === true &&
  ['Q4', 'Q5', 'Q6'].every(n => s.frontRowNames.includes(n)) &&
  s.hype >= hypeBeforeLift + 2.5 && s.crew.W1.xp === 10 && s.crew.W1.rank === 1,
  `wins=${s.liftWins} front=${s.frontRowNames} hype=${hypeBeforeLift}->${s.hype}`);
await page.screenshot({ path: path.join(OUT, '057-lift.png') });

// ---- 7) amp hitting 100 unspent: FEEDBACK ----
await reset();
await emit(['C1', 'C2', 'C3', 'C4', 'C5'].map(n => ({ type: 'comment', name: n, text: 'standing here' }))); // amp 15
await emit(['P1', 'P2', 'P3', 'P4', 'P5'].map(n => ({ type: 'comment', name: n, text: 'SOLO' }))); // amp 45
s = await gift('Ava', 10);   // amp 51
s = await gift('Liam', 199); // amp 61
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // amp 71
await emit([{ type: 'share', name: 'Heidi' }, { type: 'follow', name: 'Omar' }]); // amp 81
await emit(['D1', 'D2', 'D3', 'D4', 'D5'].map(n => ({ type: 'comment', name: n, text: 'standing here' }))); // amp 96
s = await state();
check('amp at 96 (SOLO-window edge), no feedback yet', s.amp === 96 && s.feedbacks === 0,
  `amp=${s.amp}`);
await emit([{ type: 'like', name: 'Grace', count: 75 }]); // amp 99
await page.waitForTimeout(1000); // like-meter hype lands before penalty capture
s = await state();
check('amp at 99, hype banked for the penalty', s.amp === 99, `amp=${s.amp} hype=${s.hype}`);
const hypeBeforeFeedback = s.hype;
await comment('D6', 'standing here'); // comment charge +3 = 102 unspent -> feedback
s = await state();
check('amp hitting 100 unspent: FEEDBACK, hype -6ish, amp spent',
  s.feedbacks === 1 && s.amp === 0 && s.hype <= hypeBeforeFeedback - 5,
  `feedbacks=${s.feedbacks} hype=${hypeBeforeFeedback}->${s.hype}`);

// ---- 8) rain expiry penalty absorbed by golden-pick shield ----
await reset();
for (let i = 0; i < 5; i++) s = await gift('Ava', 10); // 5 small gifts, pick pending, amp 30
await comment('Vic', 'PICK'); // front row + spotlight + shield
await comment('Maya', 'standing here'); // 3rd real fan so RAIN can be spotted, amp 33
s = await state();
check('shield setup: pick claimed, shield up, Vic front row, 3 real fans, Ava phone light up',
  s.shield === true && s.pickClaims === 1 && s.frontRowNames.includes('Vic') && s.realFans === 3 &&
  s.phoneLightNames.includes('Ava'),
  `front=${s.frontRowNames} phones=${s.phoneLightNames}`);
await comment('Chaos1', 'RAIN');
s = await state();
check('rain incoming for shield test', s.rainActive === true && s.umbrella === 0, `rains=${s.rains}`);
await page.waitForTimeout(8400); // 8s window expires uncountered
s = await state();
check('rain expiry: golden-pick shield absorbs the penalty (phone light holds, Vic keeps front row, shield spent)',
  s.rainWins === 1 && s.rainActive === false && s.umbrella === null &&
  s.shield === false && s.shieldedPenalties === 1 &&
  s.phoneLightNames.includes('Ava') && s.frontRowNames.includes('Vic'),
  `rainWins=${s.rainWins} shielded=${s.shieldedPenalties}`);

// ---- 9) Pit Crew XP persists in localStorage across reload; reset clears it ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ava 25 XP Front-Row Faithful on top), amp fresh',
  s.topCrew && s.topCrew.name === 'Ava' && s.topCrew.xp === 25 &&
  s.topCrew.rank === 'Front-Row Faithful' && s.amp === 0,
  `topCrew=${JSON.stringify(s.topCrew)} amp=${s.amp}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('057-live-concert-pit-crew'));
check('reset clears crew + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 10) LIFT re-arms on the next set (songs 4s x3, hype under encore line) ----
await emit(['Q1', 'Q2', 'Q3', 'Q4', 'Q5', 'Q6'].map(n => ({ type: 'comment', name: n, text: 'standing here' })));
await emit([{ type: 'comment', name: 'W1', text: 'LIFT' },
  { type: 'comment', name: 'W2', text: 'LIFT' }, { type: 'comment', name: 'W3', text: 'LIFT' }]);
s = await state();
check('LIFT spent in set 1', s.liftWins === 1 && s.liftUsed === true && s.setNumber === 1,
  `set=${s.setNumber} liftUsed=${s.liftUsed}`);
for (let i = 0; i < 80 && (s.setNumber < 2 || s.lift === null); i++) { await page.waitForTimeout(250); s = await state(); }
check('next set auto-starts: set 2, LIFT re-armed and reopened (6 fans stay), crew XP persists (W1 10)',
  s.setNumber === 2 && s.lift === 0 && s.liftUsed === false &&
  s.crew.W1.xp === 10 && s.realFans === 6 && s.songsPlayed >= 3,
  `set=${s.setNumber} lift=${s.lift} songs=${s.songsPlayed}`);

// ---- 11) flood ----
await reset();
const flood = [];
const texts = ['standing here', 'BALLAD', 'ANTHEM', 'SOLO', 'RAIN', 'UMBRELLA', 'LIFT', 'PICK', 'ballad', 'anthem'];
for (let i = 0; i < 20; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: texts[i % texts.length] });
await emit(flood);
await emit([
  { type: 'gift', name: 'Fan0', coins: 10 },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'gift', name: 'Fan5', coins: 999 },
]);
await page.waitForTimeout(1600); // gift FIFO drains (250ms gaps)
await emit([
  { type: 'like', name: 'Fan0', count: 100 },
  { type: 'share', name: 'Fan0' },
]);
await page.waitForTimeout(400);
await emit([{ type: 'follow', name: 'Fan2' }]);
await page.waitForTimeout(500);
s = await state();
check('flood survived, caps hold, depth state sane (amp 63 SOLO-ready, ballad mode, vote 1-2, rain umbrella 1/3, lift open)',
  s.totalGifts === 3 && s.amp === 63 && s.solos === 0 && s.feedbacks === 0 &&
  s.goldenPending === 0 && Object.keys(s.crew).length === 12 &&
  s.mode === 'ballad' && s.balladVotes === 1 && s.anthemVotes === 2 &&
  s.rains === 1 && s.rainActive === true && s.umbrella === 1 && s.lift === 0 &&
  s.realFans === 6 && s.topContributors[0] && s.topContributors[0].name === 'Fan5',
  `gifts=${s.totalGifts} amp=${s.amp} crew=${Object.keys(s.crew).length} real=${s.realFans}`);
await page.screenshot({ path: path.join(OUT, '057-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '057-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-057: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
