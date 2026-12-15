// Depth proof for 072-border-control: node tests/depth-072.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (INK charge claim 60-99 gold stamp / 100 spill, SWIFT/
// CAREFUL first-to-3 vote with real charge effects, SUITCASE PILE vs
// STACK x3 + expiry sending the last queued traveller home, BOOST x3
// queue pile-up comeback +6s, GOLDEN PASSPORT every 5 gifts front-of-
// queue+shield, Booth Crew XP ranks persisted in localStorage), normal
// join/advice/comment/gift/follow flow unchanged, results celebration
// guard + next-shift restart resetting depth, 0 pageerrors, screenshots
// tests/screenshots/depth/072-*.png.
// Shift is 7.5s (setup 2.6s), so each section resets into a fresh shift
// hazard sections BOOST-extend the shift first so the 8s pile window fits.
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
const URL1 = `http://127.0.0.1:${port}/games/072-border-control/?sim=1`;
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
const resetShift = async () => { await reset(); return pollUntil(x => x.phase === 'shift', 24); };
// Queue 4+ deep opens BOOST; spend it for +6s so the 8s pile window
// (plus a slow headless screenshot) fits inside the 7.5s shift.
const boostExtend = async () => {
  await pollUntil(x => x.boost !== null, 20);
  await emit(['W1', 'W2', 'W3'].map(name => ({ type: 'comment', name, text: 'BOOST' })));
};

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: ink 0, no votes/mode, no pile/boost/passport/shield/crew, periodic pile armed, setup phase',
  s.ink === 0 && s.inkClaims === 0 && s.swiftVotes === 0 && s.carefulVotes === 0 && s.mode === null &&
  s.goldenPending === 0 && s.boost === null && s.shield === false &&
  s.topCrew === null && s.phase === 'setup' && s.hazards === 0 &&
  s.hazardInMs > 0 && s.hazardInMs <= 50000,
  `ink=${s.ink} mode=${s.mode} hazardInMs=${s.hazardInMs} phase=${s.phase}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#bc-header'),
    scene: r('#bc-scene'), cta: document.getElementById('bc-cta').textContent, ctaBottom: r('#bc-cta').bottom };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above scene, scene 991px (not shrunk), CTA bottom <=1400',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 990 && rects.ctaBottom <= 1400,
  JSON.stringify(rects));
check('CTA teaches INK/STACK/PASSPORT', /INK/.test(rects.cta) && /STACK/.test(rects.cta) && /PASSPORT/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '072-idle.png') });

// ---- 2) normal join/comment/gift unchanged; inactive depth words are no-ops ----
await resetShift();
await emit([{ type: 'comment', name: 'Ava', text: 'me' },
  { type: 'comment', name: 'Liam', text: 'Canada' },
  { type: 'comment', name: 'Ava', text: 'go booth!' }]); // plain chat charge +3
s = await gift('Ava', 10); // small gift: hint, ink +6, Ava +5 XP
check('normal join+chat+gift: Ava+Liam queued, ink 9, Ava 6 XP, giftsSeen 1',
  s.queue[0] === 'Ava' && s.queue[1] === 'Liam' && s.ink === 9 && s.crew.Ava.xp === 6 &&
  s.giftsSeen === 1 && s.mode === null,
  `ink=${s.ink} queue=${JSON.stringify(s.queue)}`);
await emit([ // STACK no pile, BOOST not open, PASSPORT none pending, PILE <3 crew
  { type: 'comment', name: 'Cleo', text: 'STACK' }, { type: 'comment', name: 'Dan', text: 'BOOST' },
  { type: 'comment', name: 'Eve', text: 'PASSPORT' }, { type: 'comment', name: 'Finn', text: 'PILE' }]);
s = await state();
check('STACK/BOOST/PASSPORT/PILE with nothing active: no-op, no XP, ink untouched',
  s.stackWins === 0 && s.boostWins === 0 && s.passportClaims === 0 && s.hazards === 0 &&
  s.ink === 9 && !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve && !s.crew.Finn,
  `ink=${s.ink}`);
await comment('Hank', 'ink please'); // exact-word only: plain chat charge
s = await state();
check('"ink please" is not a command: ink 12, Hank 1 XP, no claim',
  s.ink === 12 && s.inkClaims === 0 && s.crew.Hank.xp === 1, `ink=${s.ink}`);
await emit([{ type: 'follow', name: 'Maya' }]); // join queue, ink +5
s = await state();
check('follow unchanged: Maya queued, ink 17, Maya 5 XP',
  s.ink === 17 && s.crew.Maya.xp === 5 && s.queue.includes('Maya'), `ink=${s.ink} queue=${JSON.stringify(s.queue)}`);

// ---- 3) SWIFT/CAREFUL vote: switchable, first to 3, both effects real ----
await resetShift();
await emit([{ type: 'comment', name: 'Ava', text: 'SWIFT' },
  { type: 'comment', name: 'Ben', text: 'careful' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'SWIFT' }]);
s = await state();
check('SWIFT leading 2-1 but under 3: no style yet, voters +2 XP',
  s.mode === null && s.swiftVotes === 2 && s.carefulVotes === 1 && s.crew.Ava.xp === 2,
  `mode=${s.mode} votes=${s.swiftVotes}-${s.carefulVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'CAREFUL' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'CAREFUL' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no style, no double XP',
  s.mode === null && s.swiftVotes === 1 && s.carefulVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.swiftVotes}-${s.carefulVotes}`);
await comment('Dave', 'CAREFUL'); // third careful vote
s = await state();
check('first to 3: CAREFUL style for ~45s, votes reset',
  s.mode === 'careful' && s.swiftVotes === 0 && s.carefulVotes === 0 && s.modeRemainingMs > 40000,
  `mode=${s.mode} remaining=${s.modeRemainingMs}`);
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // careful: like ink double +20
s = await state();
check('CAREFUL effect: 200 likes charge ink double (+20)', s.ink === 20, `ink=${s.ink}`);
await emit([{ type: 'comment', name: 'Ivy', text: 'SWIFT' },
  { type: 'comment', name: 'Jack', text: 'SWIFT' }, { type: 'comment', name: 'Kim', text: 'SWIFT' }]);
s = await state();
check('fresh vote first to 3: SWIFT style replaces CAREFUL', s.mode === 'swift' && s.modeRemainingMs > 40000,
  `mode=${s.mode}`);
await emit([{ type: 'share', name: 'Eve' }]); // swift: share ink double +10
s = await state();
check('SWIFT effect: share charges ink double (20->30), Eve 3 XP', s.ink === 30 && s.crew.Eve.xp === 3,
  `ink=${s.ink}`);

// ---- 4) INK taps then gold-stamps at 60+; GOLDEN PASSPORT at 5th gift ----
await resetShift();
await comment('Mia', 'INK'); // under 60: taps the ink pad +6, no XP
s = await state();
check('INK under 60 adds ink: 6, no claim, no XP',
  s.ink === 6 && s.inkClaims === 0 && !s.crew.Mia, `ink=${s.ink}`);
s = await gift('Ava', 10);   // ink 12, gifts 1
s = await gift('Liam', 10);  // ink 18, gifts 2
s = await gift('Ava', 10);   // ink 24, gifts 3
s = await gift('Liam', 10);  // ink 30, gifts 4
check('ink charged to 30 (tap+gifts), no passport yet',
  s.ink === 30 && s.giftsSeen === 4 && s.goldenPending === 0, `ink=${s.ink}`);
s = await gift('Ava', 10); // 5th gift: golden passport dropped, ink 36
check('5th gift: GOLDEN PASSPORT pending, ink 36',
  s.goldenPending === 1 && s.ink === 36, `golden=${s.goldenPending} ink=${s.ink}`);
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // +10 ink = 46
await emit([{ type: 'share', name: 'Ava' }, { type: 'follow', name: 'Liam' }]); // ink 56
await comment('Heidi', 'go booth!'); // plain chat charge +3 = 59
await comment('Nina', 'INK'); // ink pad tap +6 = 65 (INK window)
s = await state();
check('likes/share/follow/chat/tap charge ink to 65 (INK window)',
  s.ink === 65, `ink=${s.ink}`);
const stripDom = await page.evaluate(() => ({
  ink: document.getElementById('d-ink').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows INK ready/vote/passport/rank',
  /INK 65/.test(stripDom.ink) && /SWIFT 0/.test(stripDom.vote) &&
  /PASSPORT/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '072-feature.png') });
const claim = await page.evaluate(() => { // emit + read synchronously (auto-officer stamp lands later)
  const before = window.__tiklive.state();
  window.TikLive.emit({ type: 'comment', viewer: { name: 'Vic', photoUrl: '' }, text: 'INK' });
  return { before, after: window.__tiklive.state() };
}); // gold stamp: ink spent, +2 pts, papers revealed, Vic 10 XP
s = claim.after;
check('INK at 65: gold stamp lands, ink spent, +2 pts, hype +1, papers revealed, Vic 10 XP',
  s.inkClaims === 1 && s.ink === 0 && s.score === claim.before.score + 2 && s.hype === claim.before.hype + 1 &&
  s.current && s.current.searched === true && s.crew.Vic.xp === 10,
  `claims=${s.inkClaims} score ${claim.before.score}->${s.score} current=${JSON.stringify(s.current)}`);
await comment('Vic', 'PASSPORT'); // claims golden passport: front of queue + shield
s = await state();
check('PASSPORT claims golden passport: shield up, Vic front of queue, Vic 25 XP Booth Pro',
  s.passportClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  s.queue[0] === 'Vic' && s.crew.Vic.xp === 25 && s.crew.Vic.rank === 2 &&
  s.topCrew.name === 'Vic',
  `claims=${s.passportClaims} queue=${JSON.stringify(s.queue)} topCrew=${JSON.stringify(s.topCrew)}`);

// ---- 5) SUITCASE PILE vs STACK x3 ----
await resetShift();
await emit([{ type: 'comment', name: 'Ava', text: 'go!' },
  { type: 'comment', name: 'Liam', text: 'go!' },
  { type: 'comment', name: 'Maya', text: 'go!' },
  ...['Ava', 'Liam', 'Maya', 'Noah'].map(name => ({ type: 'comment', name, text: 'me' }))]); // ink 9, crew 3, queue 4
await boostExtend();
await comment('Chaos1', 'PILE');
s = await state();
check('PILE spotted: hazard on, STACK open, spotter tally up',
  s.hazardActive === true && s.hazards === 1 && s.stack === 0 &&
  s.topPileCaller.name === 'Chaos1',
  `hazards=${s.hazards} stack=${s.stack}`);
await page.screenshot({ path: path.join(OUT, '072-hazard.png') });
await comment('Chaos2', 'PILE'); // active / 20s cooldown
s = await state();
check('second PILE inside cooldown is a no-op', s.hazards === 1, `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'L1', text: 'STACK' },
  { type: 'comment', name: 'L2', text: 'STACK' },
  { type: 'comment', name: 'L2', text: 'STACK' }]); // duplicate
s = await state();
check('STACK x2 distinct (duplicate ignored): pile still toppling at 2/3',
  s.stack === 2 && s.stackWins === 0 && s.hazardActive === true, `stack=${s.stack}`);
await comment('L3', 'STACK');
s = await state();
check('3rd STACK restacks the suitcases: +10 ink, stack crew +5 XP each',
  s.stackWins === 1 && s.stack === null && s.hazardActive === false &&
  s.ink === 19 && s.crew.L1.xp === 5,
  `wins=${s.stackWins} ink=${s.ink}`);

// ---- 6) pile expiry penalty: last queued traveller gives up and leaves ----
await resetShift();
await emit([{ type: 'comment', name: 'Ava', text: 'go!' },
  { type: 'comment', name: 'Liam', text: 'go!' },
  { type: 'comment', name: 'Maya', text: 'go!' },
  ...['J1', 'J2', 'J3', 'J4', 'J5', 'J6'].map(name => ({ type: 'comment', name, text: 'me' }))]);
await boostExtend();
await comment('Chaos1', 'PILE');
s = await state();
check('expiry setup: suitcase pile toppling, queue 5+ deep',
  s.hazardActive === true && s.stack === 0 && s.queue.length >= 5,
  `queue=${JSON.stringify(s.queue)}`);
s = await pollUntil(x => x.hazardWins === 1, 56); // 8s window expires uncountered
check('pile expiry: last queued traveller leaves (leftCount 1, gone from queue/current), pile spent',
  s.hazardWins === 1 && s.stack === null && s.leftCount === 1 &&
  /^J\d$/.test(s.lastLeft || '') && !s.queue.includes(s.lastLeft) &&
  (!s.current || s.current.name !== s.lastLeft),
  `lastLeft=${s.lastLeft} queue=${JSON.stringify(s.queue)} current=${JSON.stringify(s.current)}`);

// ---- 7) BOOST x3 queue pile-up comeback ----
await resetShift();
await emit(['B1', 'B2', 'B3', 'B4'].map(name => ({ type: 'comment', name, text: 'me' })));
s = await pollUntil(x => x.boost !== null, 20); // queue 4 deep opens BOOST
check('queue 4 deep: BOOST comeback opens',
  s.boost === 0 && s.queue.length >= 4 && s.phase === 'shift',
  `boost=${s.boost} queue=${JSON.stringify(s.queue)}`);
await emit([{ type: 'comment', name: 'W1', text: 'BOOST' },
  { type: 'comment', name: 'W2', text: 'BOOST' }, { type: 'comment', name: 'W2', text: 'BOOST' }]); // duplicate
s = await state();
check('BOOST x2 distinct (duplicate ignored): still open at 2/3',
  s.boost === 2 && s.boostWins === 0, `boost=${s.boost}`);
const tBefore = s.timeLeftSec;
await comment('W3', 'BOOST');
s = await state();
check('3rd BOOST boosts the booth: +6s on the clock, comeback spent, boost crew +10 XP',
  s.boostWins === 1 && s.boost === null && s.boostUsed === true &&
  s.timeLeftSec >= tBefore + 4 && s.crew.W1.xp === 10 && s.crew.W1.rank === 1,
  `wins=${s.boostWins} tleft ${tBefore}->${s.timeLeftSec}`);
await page.screenshot({ path: path.join(OUT, '072-comeback.png') });

// ---- 8) ink hitting 100 unspent: INK SPILL ----
await resetShift();
await comment('Ava', 'go!'); // ink 3
s = await gift('Ava', 199); // medium: luggage search, ink 13
await emit(Array.from({ length: 28 }, (_, i) => ({ type: 'comment', name: 'C' + i, text: 'go!' }))); // ink 13+84=97
await emit([{ type: 'like', name: 'Grace', count: 40 }]); // ink +2 = 99
s = await state();
check('ink at 99 (INK-window edge), no spill yet', s.ink === 99 && s.overflows === 0,
  `ink=${s.ink}`);
const spill = await page.evaluate(() => { // emit + read synchronously (auto-officer stamp lands later)
  const before = window.__tiklive.state();
  window.TikLive.emit({ type: 'comment', viewer: { name: 'C99', photoUrl: '' }, text: 'go!' });
  return { before, after: window.__tiklive.state() };
}); // plain chat charge +3 = 102 unspent -> spill
check('ink hitting 100 unspent: INK SPILL, ink spent, -1 pt',
  spill.after.overflows === 1 && spill.after.ink === 0 &&
  spill.after.score === spill.before.score - 1,
  `overflows=${spill.after.overflows} score ${spill.before.score}->${spill.after.score}`);

// ---- 9) pile expiry penalty absorbed by golden-passport shield ----
await resetShift();
await comment('Ruby', 'go!'); // ink 3, Ruby 1 XP
await emit(Array.from({ length: 5 }, () => ({ type: 'gift', name: 'Ruby', coins: 10 }))); // ink 33, passport pending, Ruby 26 XP
await comment('Vic', 'PASSPORT'); // front of queue + shield
await comment('Nina', 'go!'); // 3rd crew so PILE can be spotted, ink 36
await emit(['J1', 'J2', 'J3', 'J4'].map(name => ({ type: 'comment', name, text: 'me' })));
s = await state();
check('shield setup: passport claimed, shield up, ink 36, Ruby 26 XP',
  s.shield === true && s.passportClaims === 1 && s.ink === 36 && s.crew.Ruby.xp === 26,
  `ink=${s.ink} shield=${s.shield}`);
await boostExtend();
await comment('Chaos1', 'PILE');
s = await state();
check('suitcase pile incoming for shield test', s.hazardActive === true && s.stack === 0, `hazards=${s.hazards}`);
s = await pollUntil(x => x.hazardWins === 1, 56); // 8s window expires uncountered
check('pile expiry: golden shield absorbs it (nobody leaves, shield spent)',
  s.hazardWins === 1 && s.stack === null && s.shield === false &&
  s.shieldedPenalties === 1 && s.leftCount === 0,
  `wins=${s.hazardWins} shielded=${s.shieldedPenalties} left=${s.leftCount}`);

// ---- 10) Booth Crew XP persists in localStorage across reload; reset clears it ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ruby 26 XP Booth Pro on top), ink fresh',
  s.topCrew && s.topCrew.name === 'Ruby' && s.topCrew.xp === 26 && s.topCrew.rank === 'Booth Pro' && s.ink === 0,
  `topCrew=${JSON.stringify(s.topCrew)} ink=${s.ink}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('072-border-control-crew'));
check('reset clears crew + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 11) results celebration guard + next-shift restart resets depth ----
await resetShift();
await comment('Zoe', 'go!'); // ink 3
await emit([{ type: 'comment', name: 'Ava', text: 'SWIFT' },
  { type: 'comment', name: 'Ben', text: 'SWIFT' },
  { type: 'comment', name: 'Cleo', text: 'SWIFT' }]); // swift mode
await emit(['G1', 'G2', 'G3', 'G4', 'G5', 'G6'].map(name => ({ type: 'gift', name, coins: 999 }))); // ink 87, passport pending
s = await state();
check('guard setup: swift mode, ink 87, golden passport pending, shift 1',
  s.mode === 'swift' && s.ink === 87 && s.goldenPending === 1 && s.shift === 1,
  `mode=${s.mode} ink=${s.ink} golden=${s.goldenPending}`);
s = await pollUntil(x => x.phase === 'results', 60); // 7.5s shift timer expires
await emit([{ type: 'comment', name: 'Cleo', text: 'INK' },
  { type: 'comment', name: 'Dan', text: 'CAREFUL' },
  { type: 'comment', name: 'Eve', text: 'STACK' },
  { type: 'comment', name: 'Finn', text: 'PASSPORT' },
  { type: 'gift', name: 'Quinn', coins: 10 }]); // gift during results: hint only
s = await state();
check('results guard: depth words + gift are no-ops (ink/votes/passport frozen, no Quinn XP)',
  s.phase === 'results' && s.ink === 87 && s.inkClaims === 0 && s.carefulVotes === 0 &&
  s.mode === 'swift' && s.goldenPending === 1 && s.passportClaims === 0 && s.giftsSeen === 6 &&
  !s.crew.Quinn,
  `phase=${s.phase} ink=${s.ink} giftsSeen=${s.giftsSeen}`);
await page.screenshot({ path: path.join(OUT, '072-results.png') });
s = await pollUntil(x => x.shift === 2 && x.phase === 'shift', 90); // results 12s + setup 2.6s
check('next shift auto-starts: shift 2, ink/mode/shield/passport/boost reset, crew XP persists (G1 20)',
  s.shift === 2 && s.ink === 0 && s.mode === null &&
  s.shield === false && s.goldenPending === 0 && s.boostUsed === false &&
  s.giftsSeen === 0 && s.crew.G1.xp === 20,
  `shift=${s.shift} ink=${s.ink} crewG1=${s.crew.G1 && s.crew.G1.xp}`);

// ---- 12) flood ----
await resetShift();
const flood = [];
const texts = ['me', 'go booth!', 'SWIFT', 'CAREFUL', 'INK', 'PILE', 'STACK', 'BOOST', 'PASSPORT', 'APPROVE'];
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
check('flood survived, caps hold, depth state sane (ink 59, votes 2-2, pile spotted + STACK 2/3, 10 crew)',
  s.totalGifts === 3 && s.ink === 59 && s.inkClaims === 0 && s.overflows === 0 &&
  s.goldenPending === 0 && Object.keys(s.crew).length === 10 &&
  s.mode === null && s.swiftVotes === 2 && s.carefulVotes === 2 &&
  s.hazards === 1 && s.stack === 2 && s.phase === 'shift',
  `gifts=${s.totalGifts} ink=${s.ink} crew=${Object.keys(s.crew).length} phase=${s.phase} mode=${s.mode} votes=${s.swiftVotes}-${s.carefulVotes} hazards=${s.hazards} stack=${s.stack}`);
await page.screenshot({ path: path.join(OUT, '072-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '072-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-072: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
