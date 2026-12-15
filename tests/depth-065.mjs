// Depth proof for 065-snake-duel: node tests/depth-065.mjs
// Drives sim events (?sim=1 + TikLive.emit) at 1080x1920, asserts the depth
// systems trigger (VENOM STRIKE 60-99 fang strike +20 pts/+2 length/orb burst
// / 100 VENOM OVERFLOW leader -10 pts/-3 length/top supporter -10, FANG/COIL
// first-to-3 vote with real effects, stadium EAGLE vs DIVE x3 + expiry
// penalty, RALLY x3 trailing-side comeback, GOLDEN EGG every 5 gifts
// golden-orb+crown+shield, Snake Crew XP ranks persisted in localStorage),
// normal A/B join + gift flow unchanged, break/duel-end celebration guard,
// 0 pageerrors, screenshots tests/screenshots/depth/065-*.png. Rounds cycle
// fast (lobby 3.5s / round 5.5s / break 2s), so segments assert in the lobby
// window or on cycle-immune observables (venom, XP, supporter points,
// counters); hazard expiry is polled (break gate may defer it to next round).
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
const URL1 = `http://127.0.0.1:${port}/games/065-snake-duel/?sim=1`;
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
  await page.waitForTimeout(380); // gift queue FIFO gap 300ms + run
  return state();
}
const reset = async () => { await page.evaluate(() => window.__tiklive.reset()); await page.waitForTimeout(250); };
async function pollUntil(fn, maxTicks = 56, tickMs = 250) {
  let s = await state();
  for (let i = 0; i < maxTicks && !fn(s); i++) { await page.waitForTimeout(tickMs); s = await state(); }
  return s;
}

// ---- 1) idle defaults + one compact strip, scene not shrunk ----
let s = await state();
check('idle defaults: venom 0, no votes/mode, no eagle/rally/egg/shield/crew, periodic eagle armed, lobby',
  s.venom === 0 && s.strikeClaims === 0 && s.fangVotes === 0 && s.coilVotes === 0 && s.mode === null &&
  s.goldenPending === 0 && s.rally === null && s.shield === false &&
  s.topCrew === null && s.phase === 'lobby' && s.eagles === 0 &&
  s.eagleInMs > 0 && s.eagleInMs <= 50000,
  `venom=${s.venom} mode=${s.mode} eagleInMs=${s.eagleInMs} phase=${s.phase}`);
const rects = await page.evaluate(() => {
  const r = sel => { const b = document.querySelector(sel).getBoundingClientRect();
    return { top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height) }; };
  return { strip: r('#depth-strip'), header: r('#sd-header'), scene: r('#sd-scene'),
    cta: document.getElementById('sd-cta').textContent, ctaBottom: r('#sd-cta').bottom };
});
console.log('RECTS', JSON.stringify(rects));
check('depth strip is ONE row <=54px, below header, above scene, scene >=1016px (not shrunk), CTA bottom <=1400',
  rects.strip.height <= 54 && rects.strip.top >= rects.header.bottom - 2 &&
  rects.scene.top >= rects.strip.bottom - 2 && rects.scene.height >= 1016 && rects.ctaBottom <= 1400,
  JSON.stringify(rects));
check('CTA teaches STRIKE/DIVE/EGG', /STRIKE/.test(rects.cta) && /DIVE/.test(rects.cta) && /EGG/.test(rects.cta), rects.cta);
await page.screenshot({ path: path.join(OUT, '065-idle.png') });

// ---- 2) normal A/B join + gift unchanged; inactive depth words are no-ops ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'A' },
  { type: 'comment', name: 'Liam', text: 'B' }]); // chat charge +3 each
s = await gift('Ava', 10); // small gift: venom +6, banked A +10, length A +1
check('normal join+gift: Ava A / Liam B, venom 12, banked A 10, length A 8, Ava 10 pts, Ava 6 XP, giftsSeen 1',
  s.supporters.A === 1 && s.supporters.B === 1 && s.venom === 12 && s.banked.A === 10 &&
  s.lengths.A === 8 && s.supporterPoints.Ava === 10 && s.crew.Ava.xp === 6 && s.giftsSeen === 1 && s.mode === null,
  `venom=${s.venom} banked=${JSON.stringify(s.banked)} lengths=${JSON.stringify(s.lengths)}`);
await emit([ // DIVE no eagle, RALLY not open, EGG none pending, EAGLE <3 crew
  { type: 'comment', name: 'Cleo', text: 'DIVE' }, { type: 'comment', name: 'Dan', text: 'RALLY' },
  { type: 'comment', name: 'Eve', text: 'EGG' }, { type: 'comment', name: 'Finn', text: 'EAGLE' }]);
s = await state();
check('DIVE/RALLY/EGG/EAGLE with nothing active: no-op, no XP, venom/banked untouched',
  s.diveWins === 0 && s.rallyWins === 0 && s.eggClaims === 0 && s.eagles === 0 &&
  s.venom === 12 && s.banked.A === 10 &&
  !s.crew.Cleo && !s.crew.Dan && !s.crew.Eve && !s.crew.Finn,
  `venom=${s.venom} banked=${JSON.stringify(s.banked)}`);
await comment('Hank', 'strike please'); // exact-word only: normal chat charge
s = await state();
check('"strike please" is not a command: Hank not a supporter, venom 15, Hank 1 XP, no strike',
  s.supporterPoints.Hank === undefined && s.venom === 15 &&
  s.strikeClaims === 0 && s.crew.Hank.xp === 1,
  `venom=${s.venom} supporters=${JSON.stringify(s.supporters)}`);
await emit([{ type: 'follow', name: 'Maya' }]); // joins smaller side (tie -> A), venom +5
s = await state();
check('follow unchanged: Maya joins A, venom 20, Maya 5 XP',
  s.supporters.A === 2 && s.venom === 20 && s.crew.Maya.xp === 5,
  `venom=${s.venom} supporters=${JSON.stringify(s.supporters)}`);

// ---- 3) FANG/COIL vote: switchable, first to 3, both effects real ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'FANG' },
  { type: 'comment', name: 'Ben', text: 'coil' }, // case-insensitive
  { type: 'comment', name: 'Cleo', text: 'FANG' }]);
s = await state();
check('FANG leading 2-1 but under 3: no style yet, voters +2 XP, nobody joined a side',
  s.mode === null && s.fangVotes === 2 && s.coilVotes === 1 && s.crew.Ava.xp === 2 &&
  s.supporters.A === 0 && s.supporters.B === 0,
  `mode=${s.mode} votes=${s.fangVotes}-${s.coilVotes}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'COIL' }, // switch sides
  { type: 'comment', name: 'Cleo', text: 'COIL' }]); // duplicate vote
s = await state();
check('switching flips it 1-2, duplicate is a no-op: still no style, no double XP',
  s.mode === null && s.fangVotes === 1 && s.coilVotes === 2 && s.crew.Cleo.xp === 2,
  `votes=${s.fangVotes}-${s.coilVotes}`);
await comment('Dave', 'COIL'); // third coil vote
s = await state();
check('first to 3: COIL style for ~45s, votes reset',
  s.mode === 'coil' && s.fangVotes === 0 && s.coilVotes === 0 && s.modeRemainingMs > 40000,
  `mode=${s.mode} remaining=${s.modeRemainingMs}`);
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // coil: venom double +20
s = await state();
check('COIL effect: 200 likes charge venom double (+20)', s.venom === 20, `venom=${s.venom}`);
await emit([{ type: 'comment', name: 'Ivy', text: 'FANG' },
  { type: 'comment', name: 'Jack', text: 'FANG' }, { type: 'comment', name: 'Kim', text: 'FANG' }]);
s = await state();
check('fresh vote first to 3: FANG style replaces COIL', s.mode === 'fang' && s.modeRemainingMs > 40000,
  `mode=${s.mode}`);
s = await gift('Eve', 10); // small gift: venom 20+6+5 fang bonus, Eve pts 10+5
check('FANG effect: small gift venom 31 (6+5 bonus), Eve 15 pts (10+5), Eve 5 XP',
  s.venom === 31 && s.supporterPoints.Eve === 15 && s.crew.Eve.xp === 5,
  `venom=${s.venom} pts=${s.supporterPoints.Eve}`);

// ---- 4) STRIKE taps then fang-strikes at 60+; GOLDEN EGG at 5th gift ----
await reset();
await comment('Mia', 'STRIKE'); // under 60: taps fangs +6, no side join, no XP
s = await state();
check('STRIKE under 60 adds venom: 6, no strike, Mia not a supporter, no XP',
  s.venom === 6 && s.strikeClaims === 0 && s.supporterPoints.Mia === undefined && !s.crew.Mia,
  `venom=${s.venom}`);
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'A' },
  { type: 'comment', name: 'Liam', text: 'B' }]); // venom 6
s = await gift('Ava', 10);   // venom 12, Ava 10 pts, banked A 10
s = await gift('Liam', 10);  // venom 18, Liam 10 pts, banked B 10
s = await gift('Ava', 10);   // venom 24, Ava 20 pts, banked A 20
s = await gift('Liam', 10);  // venom 30, Liam 20 pts, banked B 20
check('venom charged to 30 (chat+gifts), Ava/Liam 20 pts each, banked 20-20, no egg yet',
  s.venom === 30 && s.giftsSeen === 4 && s.goldenPending === 0 &&
  s.supporterPoints.Ava === 20 && s.supporterPoints.Liam === 20 &&
  s.banked.A === 20 && s.banked.B === 20,
  `venom=${s.venom} banked=${JSON.stringify(s.banked)}`);
s = await gift('Ava', 10); // 5th gift: golden egg raised, venom 36, Ava 30 pts, banked A 30 (gap 10, no rally)
check('5th gift: GOLDEN EGG pending, venom 36, Ava 30 pts',
  s.goldenPending === 1 && s.venom === 36 && s.supporterPoints.Ava === 30,
  `golden=${s.goldenPending} venom=${s.venom}`);
await emit([{ type: 'like', name: 'Grace', count: 200 }]); // +10 venom = 46
await emit([{ type: 'share', name: 'Ava' }, { type: 'follow', name: 'Liam' }]); // venom 56
await comment('Heidi', 'go snakes!'); // chat charge +3 = 59
await comment('Mia', 'STRIKE'); // fang tap +6 = 65 (STRIKE window)
s = await state();
check('likes/share/follow/chat/tap charge venom to 65 (STRIKE window)',
  s.venom === 65, `venom=${s.venom}`);
const stripDom = await page.evaluate(() => ({
  venom: document.getElementById('d-venom').textContent,
  vote: document.getElementById('d-vote').textContent,
  context: document.getElementById('d-context').textContent,
  rank: document.getElementById('d-rank').textContent,
}));
check('strip DOM shows STRIKE ready/vote/egg/rank',
  /STRIKE 65/.test(stripDom.venom) && /FANG 0/.test(stripDom.vote) &&
  /EGG/.test(stripDom.context) && /XP/.test(stripDom.rank), JSON.stringify(stripDom));
await page.screenshot({ path: path.join(OUT, '065-feature.png') });
s = await state(); // screenshot may cross lobby->round; capture length fresh
const lenBefore = s.lengths.A;
await comment('Ava', 'STRIKE'); // fang strike: +20 pts, +2 length, venom spent
s = await state();
check('STRIKE at 65: fang strike, venom spent, Ava 50 pts, length A +2, Ava Fang Trainer (29 XP)',
  s.strikeClaims === 1 && s.venom === 0 && s.supporterPoints.Ava === 50 &&
  s.lengths.A >= lenBefore + 2 && s.crew.Ava.xp === 29 && s.crew.Ava.rank === 2,
  `claims=${s.strikeClaims} lenA=${lenBefore}->${s.lengths.A} pts=${s.supporterPoints.Ava}`);
await comment('Vic', 'EGG'); // claims golden egg: joins A (tie), +20 pts, shield
s = await state();
check('EGG claims golden egg: Vic joins A, shield up, Vic 20 pts, Vic 15 XP',
  s.eggClaims === 1 && s.goldenPending === 0 && s.shield === true &&
  s.supporters.A === 2 && s.supporterPoints.Vic === 20 && s.crew.Vic.xp === 15,
  `claims=${s.eggClaims} supporters=${JSON.stringify(s.supporters)}`);

// ---- 5) stadium EAGLE vs DIVE x3 ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'A' },
  { type: 'comment', name: 'Liam', text: 'B' },
  { type: 'comment', name: 'Maya', text: 'A' }]); // venom 9, crew 3
await comment('Chaos1', 'EAGLE');
s = await state();
check('EAGLE spotted: hazard on, DIVE open, spotter tally up',
  s.eagleActive === true && s.eagles === 1 && s.dive === 0 &&
  s.topEagleCaller.name === 'Chaos1',
  `eagles=${s.eagles} dive=${s.dive}`);
await page.screenshot({ path: path.join(OUT, '065-hazard.png') });
await comment('Chaos2', 'EAGLE'); // active / 20s cooldown
s = await state();
check('second EAGLE inside cooldown is a no-op', s.eagles === 1, `eagles=${s.eagles}`);
await emit([{ type: 'comment', name: 'L1', text: 'DIVE' },
  { type: 'comment', name: 'L2', text: 'DIVE' },
  { type: 'comment', name: 'L2', text: 'DIVE' }]); // duplicate
s = await state();
check('DIVE x2 distinct (duplicate ignored): eagle still swooping at 2/3',
  s.dive === 2 && s.diveWins === 0 && s.eagleActive === true, `dive=${s.dive}`);
await comment('L3', 'DIVE');
s = await state();
check('3rd DIVE dives the snakes: +10 venom, dive crew +5 XP each',
  s.diveWins === 1 && s.dive === null && s.eagleActive === false &&
  s.venom === 19 && s.crew.L1.xp === 5,
  `wins=${s.diveWins} venom=${s.venom}`);

// ---- 6) eagle expiry penalty; RALLY x3 trailing-side comeback ----
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'A' },
  { type: 'comment', name: 'Liam', text: 'B' },
  { type: 'comment', name: 'Maya', text: 'A' }]); // venom 9, crew 3
s = await gift('Ava', 999); // venom 23, Ava top supporter 100 pts, banked A 100
await comment('Chaos1', 'EAGLE');
s = await state();
check('expiry setup: eagle over Ava 100 pts, venom 23',
  s.eagleActive === true && s.dive === 0 && s.supporterPoints.Ava === 100 && s.venom === 23,
  `venom=${s.venom} pts=${s.supporterPoints.Ava}`);
s = await pollUntil(x => x.eagleWins === 1); // 8s window expires uncountered
check('eagle expiry: top supporter Ava knocked 100->90, eagle spent',
  s.eagleWins === 1 && s.dive === null && s.supporterPoints.Ava === 90,
  `wins=${s.eagleWins} pts=${s.supporterPoints.Ava} phase=${s.phase}`);
await reset();
await emit([{ type: 'comment', name: 'Ava', text: 'A' },
  { type: 'comment', name: 'Liam', text: 'B' }]); // venom 6
s = await gift('Ava', 199); // venom 16, banked A 30 -> B trails by 30
await page.waitForTimeout(400); // rally watch ticks at 250ms
s = await state();
check('trailing by 30: RALLY comeback opens for side B',
  s.rally === 0 && s.rallyTarget === 'B' && s.banked.A === 30,
  `rally=${s.rally}/${s.rallyTarget} banked=${JSON.stringify(s.banked)}`);
await emit([{ type: 'comment', name: 'W1', text: 'RALLY' },
  { type: 'comment', name: 'W2', text: 'RALLY' }, { type: 'comment', name: 'W2', text: 'RALLY' }]); // duplicate
s = await state();
check('RALLY x2 distinct (duplicate ignored): still open at 2/3',
  s.rally === 2 && s.rallyWins === 0, `rally=${s.rally}`);
await comment('W3', 'RALLY');
s = await state();
check('3rd RALLY rallies B: +15 banked, length B 9, rally crew +10 XP, comeback spent',
  s.rallyWins === 1 && s.rally === null && s.rallyUsed === true &&
  s.banked.B === 15 && s.lengths.B === 9 && s.crew.W1.xp === 10 && s.crew.W1.rank === 1,
  `wins=${s.rallyWins} banked=${JSON.stringify(s.banked)} lengths=${JSON.stringify(s.lengths)}`);
await page.screenshot({ path: path.join(OUT, '065-comeback.png') });

// ---- 7) venom hitting 100 unspent: VENOM OVERFLOW ----
await reset();
await comment('Ava', 'A'); // venom 3
s = await gift('Ava', 199); // venom 13, banked A 30, Ava 30 pts, length A 9
await emit(Array.from({ length: 28 }, (_, i) => ({ type: 'comment', name: 'C' + i, text: 'go!' }))); // venom 13+84=97
await emit([{ type: 'like', name: 'Grace', count: 40 }]); // venom +2 = 99
s = await state();
check('venom at 99 (STRIKE-window edge), no overflow yet', s.venom === 99 && s.overflows === 0,
  `venom=${s.venom}`);
await comment('C99', 'go!'); // chat charge +3 = 102 unspent -> overflow
s = await state();
check('venom hitting 100 unspent: OVERFLOW, venom spent, leader A -10 banked/-3 length, Ava 30->20 pts',
  s.overflows === 1 && s.venom === 0 && s.banked.A === 20 && s.lengths.A === 6 &&
  s.supporterPoints.Ava === 20,
  `overflows=${s.overflows} banked=${JSON.stringify(s.banked)} lengths=${JSON.stringify(s.lengths)}`);

// ---- 8) eagle expiry penalty absorbed by golden-egg shield ----
await reset();
await comment('Ava', 'A'); // venom 3
for (let i = 0; i < 5; i++) s = await gift('Ava', 10); // venom 33, Ava 50 pts, egg pending
await comment('Vic', 'EGG'); // joins B, golden orb + crown + shield
await comment('Maya', 'B'); // 3rd crew so EAGLE can be spotted, venom 36
s = await state();
check('shield setup: egg claimed, shield up, Ava top supporter 50',
  s.shield === true && s.eggClaims === 1 && s.supporterPoints.Ava === 50 && s.supporterPoints.Vic === 20 && s.crew.Ava.xp === 26,
  `pts=${JSON.stringify(s.supporterPoints)} supporters=${JSON.stringify(s.supporters)} venom=${s.venom} crew=${JSON.stringify(s.crew)}`);
await comment('Chaos1', 'EAGLE');
s = await state();
check('eagle incoming for shield test', s.eagleActive === true && s.dive === 0, `eagles=${s.eagles}`);
s = await pollUntil(x => x.eagleWins === 1); // 8s window expires uncountered
check('eagle expiry: golden shield absorbs the penalty (Ava holds 50, shield spent)',
  s.eagleWins === 1 && s.dive === null &&
  s.shield === false && s.shieldedPenalties === 1 && s.supporterPoints.Ava === 50,
  `wins=${s.eagleWins} shielded=${s.shieldedPenalties} pts=${s.supporterPoints.Ava}`);

// ---- 9) Snake Crew XP persists in localStorage across reload; reset clears it ----
await page.goto(URL1, { waitUntil: 'load', timeout: 30000 });
await page.waitForTimeout(1100);
s = await state();
check('reload: crew XP restored from localStorage (Ava 26 XP Fang Trainer on top), venom fresh',
  s.topCrew && s.topCrew.name === 'Ava' && s.topCrew.xp === 26 && s.topCrew.rank === 'Fang Trainer' && s.venom === 0,
  `topCrew=${JSON.stringify(s.topCrew)} venom=${s.venom}`);
await reset();
s = await state();
const stored = await page.evaluate(() => localStorage.getItem('065-snake-duel-crew'));
check('reset clears crew + localStorage', s.topCrew === null && stored === null,
  `topCrew=${JSON.stringify(s.topCrew)} stored=${stored}`);

// ---- 10) celebration guard (break) + duel-end auto-restart resets depth ----
await emit([{ type: 'comment', name: 'Ava', text: 'A' },
  { type: 'comment', name: 'Liam', text: 'B' }]); // venom 6
s = await gift('Ava', 999); // venom 20, giftsSeen 1, banked A 100 -> A takes round 1
s = await pollUntil(x => x.phase === 'break', 120, 100);
check('round 1 decided: break celebration, venom 20, giftsSeen 1',
  s.phase === 'break' && s.wins.A === 1 && s.venom === 20 && s.giftsSeen === 1,
  `phase=${s.phase} wins=${JSON.stringify(s.wins)} venom=${s.venom}`);
await emit([{ type: 'comment', name: 'Cleo', text: 'STRIKE' }, { type: 'comment', name: 'Dan', text: 'FANG' },
  { type: 'comment', name: 'Eve', text: 'DIVE' }, { type: 'comment', name: 'Finn', text: 'EGG' }]);
await emit([{ type: 'gift', name: 'Leo', coins: 10 }]); // gift during celebration: normal banked feed only
await page.screenshot({ path: path.join(OUT, '065-results.png') });
await page.waitForTimeout(500);
s = await state();
check('celebration guard: depth words + gift are no-ops (venom/votes/egg frozen, no Leo XP, Leo banked normally)',
  s.strikeClaims === 0 && s.fangVotes === 0 && s.mode === null &&
  s.goldenPending === 0 && s.eggClaims === 0 && s.venom === 20 && s.giftsSeen === 1 &&
  !s.crew.Leo && s.supporterPoints.Leo === 10,
  `phase=${s.phase} venom=${s.venom} giftsSeen=${s.giftsSeen}`);
s = await pollUntil(x => x.phase === 'round', 24); // round 2
s = await gift('Ava', 999); // venom 34, giftsSeen 2, A takes the duel
s = await pollUntil(x => x.phase === 'duel-end', 40);
check('duel decided: A champion, venom 34 banked in depth',
  s.phase === 'duel-end' && s.duelWinner === 'A' && s.wins.A === 2 && s.venom === 34,
  `phase=${s.phase} winner=${s.duelWinner} venom=${s.venom}`);
s = await pollUntil(x => x.phase === 'lobby', 48); // duel-end 8s -> new lobby
check('new duel lobby auto-starts: venom/mode/shield/egg/rally reset, crew XP persists (Ava 41)',
  s.phase === 'lobby' && s.venom === 0 && s.mode === null && s.shield === false &&
  s.goldenPending === 0 && s.rallyUsed === false && s.giftsSeen === 0 && s.crew.Ava.xp === 41,
  `phase=${s.phase} venom=${s.venom} crewAva=${s.crew.Ava && s.crew.Ava.xp}`);

// ---- 11) flood ----
await reset();
const flood = [];
const texts = ['go!', 'FANG', 'COIL', 'STRIKE', 'EAGLE', 'DIVE', 'RALLY', 'EGG', 'A', 'FANG'];
for (let i = 0; i < 20; i++) flood.push({ type: 'comment', name: 'Fan' + i, text: texts[i % texts.length] });
await emit(flood);
await emit([
  { type: 'gift', name: 'Fan0', coins: 10 },
  { type: 'gift', name: 'Fan2', coins: 199 },
  { type: 'gift', name: 'Fan5', coins: 999 },
]);
await page.waitForTimeout(1200); // gift FIFO drains (300ms gaps)
await emit([
  { type: 'like', name: 'Fan0', count: 100 },
  { type: 'share', name: 'Fan0' },
]);
await emit([{ type: 'follow', name: 'Fan2' }]);
await page.waitForTimeout(400); // rally watch tick
s = await state();
check('flood survived, caps hold, depth state sane (venom 84, fang mode, vote 1-1, eagle spotted + DIVE 2/3, 12 crew, rally for A)',
  s.totalGifts === 3 && s.venom === 84 && s.strikeClaims === 0 && s.overflows === 0 &&
  s.goldenPending === 0 && Object.keys(s.crew).length === 12 &&
  s.mode === 'fang' && s.fangVotes === 1 && s.coilVotes === 1 &&
  s.eagles === 1 && s.dive === 2 && s.rallyTarget === 'A' &&
  s.supporters.A === 3 && s.supporters.B === 2 && s.phase !== 'break',
  `gifts=${s.totalGifts} venom=${s.venom} crew=${Object.keys(s.crew).length} phase=${s.phase} rally=${s.rally}/${s.rallyTarget} mode=${s.mode} votes=${s.fangVotes}-${s.coilVotes} eagles=${s.eagles} dive=${s.dive} supporters=${JSON.stringify(s.supporters)} golden=${s.goldenPending}`);
await page.screenshot({ path: path.join(OUT, '065-flood.png') });
await page.setViewportSize({ width: 390, height: 844 });
await page.waitForTimeout(700);
await page.screenshot({ path: path.join(OUT, '065-phone.png') });
await page.setViewportSize({ width: 1080, height: 1920 });
await page.close();

const realErrors = errors.filter(e => !/WebGL context|creating WebGL context/.test(e));
const webglNoise = errors.length - realErrors.length;
check('0 pageerrors (excl. headless mascot3d WebGL console noise x' + webglNoise + ')',
  realErrors.length === 0, realErrors.slice(0, 3).join(' | '));
await browser.close(); server.close();
console.log(`depth-065: ${pass} pass, ${fail} fail`);
process.exit(fail ? 1 : 0);
