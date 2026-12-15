// Depth proof for 068-dish-panic: node tests/depth-068.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (SUDS charge claim 60-99 power scrub / 100 OVERFLOW power
// wiped, FOAM/STEAM first-to-3 vote with real charge effects, GREASE SLICK
// vs MOP x3 + expiry binning a waiting plate as failed, RALLY x3 conveyor
// pile-up comeback +8s, GOLDEN SPONGE every 5 gifts priority+shield,
// Sink Crew XP ranks persisted in localStorage), normal comment/gift/follow
// flow unchanged, results celebration guard + next-shift restart resetting
// depth, 0 pageerrors, screenshots tests/screenshots/depth/068-*.png.
// Shift is 18s (setup 1.8s), so each section resets into a fresh shift and
// expiry assertions track failed across the 8s hazard window.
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
const URL1 = `http://127.0.0.1:${port}/games/068-dish-panic/?sim=1`;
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
// Track failed across a hazard expiry (assist keeps stacking meanwhile,
// so pin the failed delta, not the absolute plate counts).
const trackExpiry = () => page.evaluate(async () => {
  const sleep = ms => new Promise(r => setTimeout(r, ms));
  let before = null, s = window.__tiklive.state();
  for (let i = 0; i < 160 && s.hazardWins === 0; i++) {
    before = { failed: s.failed, waiting: s.waiting };
    await sleep(100); s = window.__tiklive.state();
  }
  return { before, after: s };
});

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: suds 0, no votes/mode, no grease/rally/sponge/shield/crew, periodic grease armed, setup phase',
  s.suds === 0 && s.sudsClaims === 0 && s.foamVotes === 0 && s.steamVotes === 0 && s.mode === null &&
  s.goldenPending === 0 && s.rally === null && s.shield === false &&
  s.topCrew === null && s.phase === 'setup' && s.hazards === 0 &&
  s.hazardInMs > 0 && s.hazardInMs <= 50000,
  `suds=${s.suds} mode=${s.mode} hazardInMs=${s.hazardInMs} phase=${s.phase}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#dp-header'), kitchen: r('#dp-kitchen'),
    scene: r('#dp-scene'), cta: document.getElementById('dp-cta').textContent, ctaBottom: r('#dp-cta').bottom };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above kitchen, scene 512px (not shrunk), CTA bottom <=1400',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.kitchen.top >= rects.strip.bottom - 2 && rects.scene.height >= 512 && rects.ctaBottom <= 1400,
  JSON.stringify(rects));
check('CTA teaches SUDS/MOP/SPONGE', /SUDS/.test(rects.cta) && /MOP/.test(rects.cta) && /SPONGE/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '068-idle.png') });

// ---- 2) normal comment+gift unchanged; inactive depth words are no-ops ----
await resetShift();
await emit([{ type: 'comment', name: 'Ava', text: 'go wash!' },
  { type: 'comment', name: 'Liam', text: 'go!' }]); // chat charge +3 each
s = await gift('Ava', 10); // small gift: roaches sabotage, suds +6, Ava +5 XP
check('normal comment+gift: roaches sabotage live, suds 12, Ava 6 XP, giftsSeen 1',
  s.disastersActive.includes('roaches') && s.suds === 12 && s.crew.Ava.xp === 6 &&
  s.giftsSeen === 1 && s.mode === null,
  `suds=${s.suds} disasters=${JSON.stringify(s.disastersActive)}`);
await emit([ // MOP no grease, RALLY not open, SPONGE none pending, GREASE <3 crew
  { type: 'comment', name: 'Cleo', text: 'MOP' }, { type: 'comment', name: 'Dan', text: 'RALLY' },
  { type: 'comment', name: 'Eve', text: 'SPONGE' }, { type: 'comment', name: 'Finn', text: 'GREASE' }]);
s = await state();
check('MOP/RALLY/SPONGE/GREASE with nothing active: no-op, no XP, suds untouched',
  s.mopWins === 0 && s.rallyWins === 0 && s.spongeClaims === 0 && s.hazards === 0 &&
  s.suds === 12 && !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve && !s.crew.Finn,
  `suds=${s.suds}`);
await comment('Hank', 'suds please'); // exact-word only: normal chat charge
s = await state();
check('"suds please" is not a command: suds 15, Hank 1 XP, no claim',
  s.suds === 15 && s.sudsClaims === 0 && s.crew.Hank.xp === 1, `suds=${s.suds}`);
await emit([{ type: 'follow', name: 'Maya' }]); // auto-rinse bonus, suds +5
s = await state();
check('follow unchanged: auto-rinse bonus, suds 20, Maya 5 XP',
  s.suds === 20 && s.crew.Maya.xp === 5, `suds=${s.suds}`);

// ---- 3) FOAM/STEAM vote: switchable, first to 3, both effects real ----
await resetShift();
await emit([{ type: 'comment', name: 'Ava', text: 'FOAM' },
  { type: 'comment', name: 'Ben', text: 'steam' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'FOAM' }]);
s = await state();
check('FOAM leading 2-1 but under 3: no style yet, voters +2 XP',
  s.mode === null && s.foamVotes === 2 && s.steamVotes === 1 && s.crew.Ava.xp === 2,
  `mode=${s.mode} votes=${s.foamVotes}-${s.steamVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'STEAM' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'STEAM' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no style, no double XP',
  s.mode === null && s.foamVotes === 1 && s.steamVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.foamVotes}-${s.steamVotes}`);
await comment('Dave', 'STEAM'); // third steam vote
s = await state();
check('first to 3: STEAM style for ~45s, votes reset',
  s.mode === 'steam' && s.foamVotes === 0 && s.steamVotes === 0 && s.modeRemainingMs > 40000,
  `mode=${s.mode} remaining=${s.modeRemainingMs}`);
await emit([{ type: 'share', name: 'Eve' }]); // steam: share suds double +10
s = await state();
check('STEAM effect: share charges suds double (+10), Eve 3 XP', s.suds === 10 && s.crew.Eve.xp === 3,
  `suds=${s.suds}`);
await emit([{ type: 'comment', name: 'Ivy', text: 'FOAM' },
  { type: 'comment', name: 'Jack', text: 'FOAM' }, { type: 'comment', name: 'Kim', text: 'FOAM' }]);
s = await state();
check('fresh vote first to 3: FOAM style replaces STEAM', s.mode === 'foam' && s.modeRemainingMs > 40000,
  `mode=${s.mode}`);
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // foam: likes suds double +20
s = await state();
check('FOAM effect: 200 likes charge suds double (10->30)', s.suds === 30, `suds=${s.suds}`);

// ---- 4) SUDS taps then power-scrubs at 60+; GOLDEN SPONGE at 5th gift ----
await resetShift();
await comment('Mia', 'SUDS'); // under 60: pumps the soap +6, no XP
s = await state();
check('SUDS under 60 adds suds: 6, no claim, no XP',
  s.suds === 6 && s.sudsClaims === 0 && !s.crew.Mia, `suds=${s.suds}`);
s = await gift('Ava', 10);   // suds 12, gifts 1
s = await gift('Liam', 10);  // suds 18, gifts 2
s = await gift('Ava', 10);   // suds 24, gifts 3
s = await gift('Liam', 10);  // suds 30, gifts 4
check('suds charged to 30 (tap+gifts), no sponge yet',
  s.suds === 30 && s.giftsSeen === 4 && s.goldenPending === 0, `suds=${s.suds}`);
s = await gift('Ava', 10); // 5th gift: golden sponge dropped, suds 36
check('5th gift: GOLDEN SPONGE pending, suds 36',
  s.goldenPending === 1 && s.suds === 36, `golden=${s.goldenPending} suds=${s.suds}`);
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // +10 suds = 46
await emit([{ type: 'share', name: 'Ava' }, { type: 'follow', name: 'Liam' }]); // suds 56
await comment('Heidi', 'go washers!'); // chat charge +3 = 59
await comment('Nina', 'SUDS'); // soap pump +6 = 65 (SUDS window)
s = await state();
check('likes/share/follow/chat/tap charge suds to 65 (SUDS window)',
  s.suds === 65, `suds=${s.suds}`);
const stripDom = await page.evaluate(() => ({
  suds: document.getElementById('d-suds').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows SUDS ready/vote/sponge/rank',
  /SUDS 65/.test(stripDom.suds) && /FOAM 0/.test(stripDom.vote) &&
  /SPONGE/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '068-feature.png') });
await comment('Vic', 'SUDS'); // power scrub: suds spent, power up, Vic 10 XP
s = await state();
check('SUDS at 65: power scrub lands, suds spent, Vic 10 XP, scrub power up',
  s.sudsClaims === 1 && s.suds === 0 && s.crew.Vic.xp === 10 && s.power >= 0.7,
  `claims=${s.sudsClaims} power=${s.power}`);
await comment('Vic', 'SPONGE'); // claims golden sponge: priority + shield
s = await state();
check('SPONGE claims golden sponge: shield up, auto-rinse banked, Vic 25 XP Dish Pro',
  s.spongeClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  s.autoRinseTokens >= 1 && s.crew.Vic.xp === 25 && s.crew.Vic.rank === 2 &&
  s.topHelper === 'Vic',
  `claims=${s.spongeClaims} tokens=${s.autoRinseTokens} topHelper=${s.topHelper}`);

// ---- 5) GREASE SLICK vs MOP x3 ----
await resetShift();
await emit([{ type: 'comment', name: 'Ava', text: 'go!' },
  { type: 'comment', name: 'Liam', text: 'go!' },
  { type: 'comment', name: 'Maya', text: 'go!' }]); // suds 9, crew 3
await comment('Chaos1', 'GREASE');
s = await state();
check('GREASE spotted: hazard on, MOP open, spotter tally up',
  s.hazardActive === true && s.hazards === 1 && s.mop === 0 &&
  s.topGreaseCaller.name === 'Chaos1',
  `hazards=${s.hazards} mop=${s.mop}`);
await page.screenshot({ path: path.join(OUT, '068-hazard.png') });
await comment('Chaos2', 'GREASE'); // active / 20s cooldown
s = await state();
check('second GREASE inside cooldown is a no-op', s.hazards === 1, `hazards=${s.hazards}`);
await emit([{ type: 'comment', name: 'L1', text: 'MOP' },
  { type: 'comment', name: 'L2', text: 'MOP' },
  { type: 'comment', name: 'L2', text: 'MOP' }]); // duplicate
s = await state();
check('MOP x2 distinct (duplicate ignored): slick still spreading at 2/3',
  s.mop === 2 && s.mopWins === 0 && s.hazardActive === true, `mop=${s.mop}`);
await comment('L3', 'MOP');
s = await state();
check('3rd MOP mops the slick: +10 suds, mop crew +5 XP each',
  s.mopWins === 1 && s.mop === null && s.hazardActive === false &&
  s.suds === 19 && s.crew.L1.xp === 5,
  `wins=${s.mopWins} suds=${s.suds}`);

// ---- 6) grease expiry penalty: waiting plate binned as failed ----
await resetShift();
await emit([{ type: 'comment', name: 'Ava', text: 'go!' },
  { type: 'comment', name: 'Liam', text: 'go!' },
  { type: 'comment', name: 'Maya', text: 'go!' }]); // suds 9, crew 3
await comment('Chaos1', 'GREASE');
s = await state();
check('expiry setup: grease slick spreading, suds 9',
  s.hazardActive === true && s.mop === 0 && s.suds === 9, `suds=${s.suds}`);
const expiry = await trackExpiry(); // 8s window expires uncountered
check('grease expiry: waiting plate slips and fails (failed +1), slick spent',
  expiry.after.hazardWins === 1 && expiry.after.mop === null &&
  expiry.after.failed === expiry.before.failed + 1 && expiry.before.waiting >= 1,
  `before=${JSON.stringify(expiry.before)} after failed=${expiry.after.failed}`);

// ---- 7) RALLY x3 conveyor pile-up comeback ----
await resetShift();
s = await pollUntil(x => x.rally !== null, 60); // waiting piles to 3 deep ~9s in
check('conveyor 3+ deep: RALLY comeback opens',
  s.rally === 0 && s.waiting >= 3 && s.phase === 'shift',
  `rally=${s.rally} waiting=${s.waiting} stacked=${s.stacked}`);
await emit([{ type: 'comment', name: 'W1', text: 'RALLY' },
  { type: 'comment', name: 'W2', text: 'RALLY' }, { type: 'comment', name: 'W2', text: 'RALLY' }]); // duplicate
s = await state();
check('RALLY x2 distinct (duplicate ignored): still open at 2/3',
  s.rally === 2 && s.rallyWins === 0, `rally=${s.rally}`);
const tBefore = s.timeLeftSec;
await comment('W3', 'RALLY');
s = await state();
check('3rd RALLY rallies the washer: +8s on the clock, comeback spent, rally crew +10 XP',
  s.rallyWins === 1 && s.rally === null && s.rallyUsed === true &&
  s.timeLeftSec >= tBefore + 6 && s.crew.W1.xp === 10 && s.crew.W1.rank === 1,
  `wins=${s.rallyWins} tleft ${tBefore}->${s.timeLeftSec}`);
await page.screenshot({ path: path.join(OUT, '068-comeback.png') });

// ---- 8) suds hitting 100 unspent: SUDS OVERFLOW ----
await resetShift();
await comment('Ava', 'go!'); // suds 3
s = await gift('Ava', 199); // medium: suds 13, blackout telegraphed
await emit(Array.from({ length: 28 }, (_, i) => ({ type: 'comment', name: 'C' + i, text: 'go!' }))); // suds 13+84=97
await emit([{ type: 'like', name: 'Grace', count: 40 }]); // suds +2 = 99
s = await state();
check('suds at 99 (SUDS-window edge), no overflow yet', s.suds === 99 && s.overflows === 0,
  `suds=${s.suds}`);
s = await page.evaluate(() => { // emit + read synchronously (like-meter power lands later)
  window.TikLive.emit({ type: 'comment', viewer: { name: 'C99', photoUrl: '' }, text: 'go!' });
  return window.__tiklive.state();
}); // chat charge +3 = 102 unspent -> overflow
check('suds hitting 100 unspent: SUDS OVERFLOW, suds spent, scrub power wiped',
  s.overflows === 1 && s.suds === 0 && s.power === 0,
  `overflows=${s.overflows} power=${s.power}`);

// ---- 9) grease expiry penalty absorbed by golden-sponge shield ----
await resetShift();
await comment('Ruby', 'go!'); // suds 3, Ruby 1 XP
await emit(Array.from({ length: 5 }, () => ({ type: 'gift', name: 'Ruby', coins: 10 }))); // suds 33, sponge pending, Ruby 26 XP
await comment('Vic', 'SPONGE'); // priority + shield
await comment('Nina', 'go!'); // 3rd crew so GREASE can be spotted, suds 36
s = await state();
check('shield setup: sponge claimed, shield up, suds 36, Ruby 26 XP',
  s.shield === true && s.spongeClaims === 1 && s.suds === 36 && s.crew.Ruby.xp === 26,
  `suds=${s.suds} shield=${s.shield}`);
await comment('Chaos1', 'GREASE');
s = await state();
check('grease slick incoming for shield test', s.hazardActive === true && s.mop === 0, `hazards=${s.hazards}`);
const shielded = await trackExpiry(); // 8s window expires uncountered
check('grease expiry: golden shield absorbs the slip (failed holds, shield spent)',
  shielded.after.hazardWins === 1 && shielded.after.mop === null &&
  shielded.after.shield === false && shielded.after.shieldedPenalties === 1 &&
  shielded.after.failed === shielded.before.failed,
  `wins=${shielded.after.hazardWins} shielded=${shielded.after.shieldedPenalties} before=${shielded.before.failed} after=${shielded.after.failed}`);

// ---- 10) Sink Crew XP persists in localStorage across reload; reset clears it ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ruby 26 XP Dish Pro on top), suds fresh',
  s.topCrew && s.topCrew.name === 'Ruby' && s.topCrew.xp === 26 && s.topCrew.rank === 'Dish Pro' && s.suds === 0,
  `topCrew=${JSON.stringify(s.topCrew)} suds=${s.suds}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('068-dish-panic-crew'));
check('reset clears crew + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 11) results celebration guard + next-shift restart resets depth ----
await resetShift();
await comment('Zoe', 'go!'); // suds 3
await emit([{ type: 'comment', name: 'Ava', text: 'FOAM' },
  { type: 'comment', name: 'Ben', text: 'FOAM' },
  { type: 'comment', name: 'Cleo', text: 'FOAM' }]); // foam mode
await emit(['G1', 'G2', 'G3', 'G4', 'G5', 'G6'].map(name => ({ type: 'gift', name, coins: 999 }))); // suds 87, sponge pending
s = await state();
check('guard setup: foam mode, suds 87, golden sponge pending, shift 1',
  s.mode === 'foam' && s.suds === 87 && s.goldenPending === 1 && s.shiftNumber === 1,
  `mode=${s.mode} suds=${s.suds} golden=${s.goldenPending}`);
s = await pollUntil(x => x.phase === 'results', 140); // 18s shift timer expires
await emit([{ type: 'comment', name: 'Cleo', text: 'SUDS' },
  { type: 'comment', name: 'Dan', text: 'STEAM' },
  { type: 'comment', name: 'Eve', text: 'MOP' },
  { type: 'comment', name: 'Finn', text: 'SPONGE' },
  { type: 'gift', name: 'Quinn', coins: 10 }]); // gift during results: sabotage queues only
s = await state();
check('results guard: depth words + gift are no-ops (suds/votes/sponge frozen, no Quinn XP)',
  s.phase === 'results' && s.suds === 87 && s.sudsClaims === 0 && s.steamVotes === 0 &&
  s.mode === 'foam' && s.goldenPending === 1 && s.spongeClaims === 0 && s.giftsSeen === 6 &&
  !s.crew.Quinn,
  `phase=${s.phase} suds=${s.suds} giftsSeen=${s.giftsSeen}`);
await page.screenshot({ path: path.join(OUT, '068-results.png') });
s = await pollUntil(x => x.shiftNumber === 2 && x.phase === 'shift', 80); // results 12s + setup 1.8s
check('next shift auto-starts: shift 2, suds/mode/shield/sponge/rally reset, crew XP persists (G1 20)',
  s.shiftNumber === 2 && s.suds === 0 && s.mode === null &&
  s.shield === false && s.goldenPending === 0 && s.rallyUsed === false &&
  s.giftsSeen === 0 && s.crew.G1.xp === 20,
  `shift=${s.shiftNumber} suds=${s.suds} crewG1=${s.crew.G1 && s.crew.G1.xp}`);

// ---- 12) flood ----
await resetShift();
const flood = [];
const texts = ['go!', 'FOAM', 'STEAM', 'SUDS', 'GREASE', 'MOP', 'RALLY', 'SPONGE', 'go!', 'FOAM'];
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
check('flood survived, caps hold, depth state sane (suds 70, foam mode, vote 1-1, grease spotted + MOP 2/3, 12 crew)',
  s.totalGifts === 3 && s.suds === 70 && s.sudsClaims === 0 && s.overflows === 0 &&
  s.goldenPending === 0 && Object.keys(s.crew).length === 12 &&
  s.mode === 'foam' && s.foamVotes === 1 && s.steamVotes === 1 &&
  s.hazards === 1 && s.mop === 2 && s.phase === 'shift',
  `gifts=${s.totalGifts} suds=${s.suds} crew=${Object.keys(s.crew).length} phase=${s.phase} mode=${s.mode} votes=${s.foamVotes}-${s.steamVotes} hazards=${s.hazards} mop=${s.mop}`);
await page.screenshot({ path: path.join(OUT, '068-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '068-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-068: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
